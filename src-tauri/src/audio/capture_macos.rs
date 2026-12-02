//! macOS system audio: a Core Audio process tap (macOS 14.2+).
//!
//! A tap hears what apps play, before it reaches the output device, without a
//! virtual driver and without changing playback (`CATapUnmuted`). The tap is
//! read through a private aggregate device (visible to this process only)
//! that holds the tap and nothing else; its IO proc feeds the same ring buffer and
//! capture clock as the Windows loopback.
//!
//! - Following the system default: a global stereo tap (every process except
//!   sonora). The pipeline rebuilds it when the default output changes.
//! - A pinned device: a tap of what plays to that device (its first stream).
//! - Recovery: listeners flag the stream as failed when the output device dies
//!   or the aggregate's sample rate changes (AirPods switching profiles); the
//!   pipeline's watchdog reopens a stream that stops delivering (sleep / wake).
//! - Permission: the first tap asks for "System Audio Recording"
//!   (`NSAudioCaptureUsageDescription`). There is no public API to read that
//!   permission; a denied tap delivers silence, which the app spots through
//!   capture health and explains.
//!
//! Every Core Audio object made here is owned by `Stream` and destroyed in
//! `Drop`, in reverse order, including after a partial start.

use std::ffi::c_void;
use std::mem::{size_of, MaybeUninit};
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::ptr::{null, NonNull};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use objc2::rc::Retained;
use objc2::runtime::AnyObject;
use objc2::AllocAnyThread;
use objc2_core_audio::{
    kAudioAggregateDeviceIsPrivateKey, kAudioAggregateDeviceIsStackedKey,
    kAudioAggregateDeviceNameKey, kAudioAggregateDeviceTapAutoStartKey,
    kAudioAggregateDeviceTapListKey, kAudioAggregateDeviceUIDKey, kAudioDevicePropertyDeviceIsAlive,
    kAudioDevicePropertyDeviceUID, kAudioDevicePropertyNominalSampleRate, kAudioDevicePropertyStreams,
    kAudioHardwarePropertyDefaultOutputDevice, kAudioHardwarePropertyDevices,
    kAudioHardwarePropertyTranslatePIDToProcessObject, kAudioObjectPropertyElementMain, kAudioObjectPropertyName,
    kAudioObjectPropertyScopeGlobal, kAudioObjectPropertyScopeOutput, kAudioObjectSystemObject, kAudioObjectUnknown,
    kAudioSubTapDriftCompensationKey, kAudioSubTapUIDKey, kAudioTapPropertyFormat,
    AudioDeviceCreateIOProcID, AudioDeviceDestroyIOProcID, AudioDeviceIOProcID, AudioDeviceStart, AudioDeviceStop,
    AudioHardwareCreateAggregateDevice, AudioHardwareCreateProcessTap, AudioHardwareDestroyAggregateDevice,
    AudioHardwareDestroyProcessTap, AudioObjectAddPropertyListener, AudioObjectGetPropertyData,
    AudioObjectGetPropertyDataSize, AudioObjectID, AudioObjectPropertyAddress, AudioObjectPropertyListenerProc,
    AudioObjectPropertyScope, AudioObjectPropertySelector, AudioObjectRemovePropertyListener, CATapDescription,
    CATapMuteBehavior,
};
use objc2_core_audio_types::{AudioBufferList, AudioStreamBasicDescription, AudioTimeStamp};
use objc2_core_foundation::{CFDictionary, CFRetained, CFString};
use objc2_foundation::{NSArray, NSDictionary, NSNumber, NSString, NSUUID};
use parking_lot::Mutex;
use sonora_dsp::AudioBuffer;

use super::frames::{downmix, interleave, os_status};
pub use super::devices::DeviceInfo;

/// Our private aggregate devices carry this UID prefix (and are left out of the device list).
const AGGREGATE_UID_PREFIX: &str = "com.abdul.sonora.tap.";
/// Interleave scratch reserved up front (frames × channels): larger IO buffers grow it once.
const SCRATCH_SAMPLES: usize = 8192 * 8;

type OSStatus = i32;

/// A capture target: an output device by object id and UID.
#[derive(Clone, Debug)]
pub struct Device {
    id: AudioObjectID,
    uid: String,
    /// Pinned by the user (a tap of this device), or the default (a global tap).
    pinned: bool,
}

// ── HAL property helpers ─────────────────────────────────────────────

fn address(selector: AudioObjectPropertySelector, scope: AudioObjectPropertyScope) -> AudioObjectPropertyAddress {
    AudioObjectPropertyAddress { mSelector: selector, mScope: scope, mElement: kAudioObjectPropertyElementMain }
}

const SYSTEM: AudioObjectID = kAudioObjectSystemObject as AudioObjectID;

/// A fixed-size property value (`None` on any error or a size mismatch).
fn get<T: Copy>(object: AudioObjectID, selector: AudioObjectPropertySelector, scope: AudioObjectPropertyScope) -> Option<T> {
    let addr = address(selector, scope);
    let mut value = MaybeUninit::<T>::zeroed();
    let mut size = size_of::<T>() as u32;
    // SAFETY: `value` has room for `size` bytes; the HAL writes at most that many.
    let status = unsafe {
        AudioObjectGetPropertyData(
            object,
            NonNull::from(&addr),
            0,
            null(),
            NonNull::from(&mut size),
            NonNull::new_unchecked(value.as_mut_ptr().cast()),
        )
    };
    // SAFETY: the HAL filled exactly size_of::<T>() bytes.
    (status == 0 && size as usize == size_of::<T>()).then(|| unsafe { value.assume_init() })
}

/// A variable-length array property (e.g. the device list).
fn get_array<T: Copy + Default>(object: AudioObjectID, selector: AudioObjectPropertySelector, scope: AudioObjectPropertyScope) -> Vec<T> {
    let addr = address(selector, scope);
    let mut size = 0u32;
    // SAFETY: valid address and out-pointer.
    let status = unsafe { AudioObjectGetPropertyDataSize(object, NonNull::from(&addr), 0, null(), NonNull::from(&mut size)) };
    let n = size as usize / size_of::<T>();
    if status != 0 || n == 0 {
        return Vec::new();
    }
    let mut out = vec![T::default(); n];
    let mut size = (n * size_of::<T>()) as u32;
    // SAFETY: `out` holds `size` bytes.
    let status = unsafe {
        AudioObjectGetPropertyData(
            object,
            NonNull::from(&addr),
            0,
            null(),
            NonNull::from(&mut size),
            NonNull::new_unchecked(out.as_mut_ptr().cast()),
        )
    };
    if status != 0 {
        return Vec::new();
    }
    out.truncate(size as usize / size_of::<T>());
    out
}

/// A CFString property (name, UID) as a Rust string.
fn get_string(object: AudioObjectID, selector: AudioObjectPropertySelector) -> Option<String> {
    let raw: *const CFString = get(object, selector, kAudioObjectPropertyScopeGlobal)?;
    // SAFETY: the HAL returns a +1 CFString the caller releases; CFRetained releases it.
    let s = unsafe { CFRetained::from_raw(NonNull::new(raw as *mut CFString)?) };
    Some(s.to_string())
}

fn has_output(device: AudioObjectID) -> bool {
    let addr = address(kAudioDevicePropertyStreams, kAudioObjectPropertyScopeOutput);
    let mut size = 0u32;
    // SAFETY: valid address and out-pointer.
    let status = unsafe { AudioObjectGetPropertyDataSize(device, NonNull::from(&addr), 0, null(), NonNull::from(&mut size)) };
    status == 0 && size > 0
}

fn describe(id: AudioObjectID) -> Option<DeviceInfo> {
    let uid = get_string(id, kAudioDevicePropertyDeviceUID)?;
    if uid.starts_with(AGGREGATE_UID_PREFIX) || !has_output(id) {
        return None;
    }
    let name = get_string(id, kAudioObjectPropertyName).unwrap_or_else(|| uid.clone());
    Some(DeviceInfo { id: uid, name })
}

// ── Devices ──────────────────────────────────────────────────────────

/// The system default output device and its name.
pub fn default_output_device() -> Option<(Device, String)> {
    let id: AudioObjectID = get(SYSTEM, kAudioHardwarePropertyDefaultOutputDevice, kAudioObjectPropertyScopeGlobal)?;
    if id == kAudioObjectUnknown {
        return None;
    }
    let info = describe(id)?;
    Some((Device { id, uid: info.id, pinned: false }, info.name))
}

/// Every output device (UID and name) for the device picker.
pub fn list_output_devices() -> Vec<DeviceInfo> {
    get_array::<AudioObjectID>(SYSTEM, kAudioHardwarePropertyDevices, kAudioObjectPropertyScopeGlobal)
        .into_iter()
        .filter_map(describe)
        .collect()
}

/// A pinned device: by UID first, then by its saved name.
pub fn find_pinned_device(id: &str, name: &str) -> Option<(Device, String)> {
    let ids = get_array::<AudioObjectID>(SYSTEM, kAudioHardwarePropertyDevices, kAudioObjectPropertyScopeGlobal);
    let all: Vec<(AudioObjectID, DeviceInfo)> = ids.into_iter().filter_map(|d| describe(d).map(|i| (d, i))).collect();
    let hit = all
        .iter()
        .find(|(_, i)| i.id == id)
        .or_else(|| all.iter().find(|(_, i)| !name.is_empty() && i.name == name))?;
    Some((Device { id: hit.0, uid: hit.1.id.clone(), pinned: true }, hit.1.name.clone()))
}

// ── Capture ──────────────────────────────────────────────────────────

/// What the IO proc reads (owned by `Stream`, freed after the IO proc is gone).
struct IoContext {
    buffer: Arc<Mutex<AudioBuffer>>,
    scratch: Mutex<Vec<f32>>,
}

/// What the property listeners read.
struct Watch {
    failed: Arc<AtomicBool>,
    aggregate: AudioObjectID,
    /// The aggregate's rate at start.
    aggregate_rate: f64,
    tap: AudioObjectID,
    /// The tap's rate at start (what the analyser runs at).
    tap_rate: f64,
}

/// A running tap: the tap, its private aggregate device, the IO proc and the
/// listeners. Dropping it stops capture and destroys all of them.
pub struct Stream {
    tap: AudioObjectID,
    aggregate: AudioObjectID,
    main: AudioObjectID,
    proc_id: AudioDeviceIOProcID,
    started: bool,
    io: *mut IoContext,
    watch: *mut Watch,
    listening: Vec<(AudioObjectID, AudioObjectPropertySelector)>,
}

impl Stream {
    fn empty(main: AudioObjectID) -> Self {
        Self {
            tap: kAudioObjectUnknown,
            aggregate: kAudioObjectUnknown,
            main,
            proc_id: None,
            started: false,
            io: std::ptr::null_mut(),
            watch: std::ptr::null_mut(),
            listening: Vec::new(),
        }
    }
}

impl Drop for Stream {
    fn drop(&mut self) {
        // SAFETY: each id / pointer was created by `start_capture_on` and is
        // released exactly once, in reverse order of creation. AudioDeviceStop
        // from a non-IO thread returns after the last IO proc call.
        unsafe {
            for (object, selector) in self.listening.drain(..) {
                let addr = address(selector, kAudioObjectPropertyScopeGlobal);
                AudioObjectRemovePropertyListener(object, NonNull::from(&addr), LISTENER, self.watch.cast());
            }
            if self.started {
                AudioDeviceStop(self.aggregate, self.proc_id);
            }
            if self.proc_id.is_some() {
                AudioDeviceDestroyIOProcID(self.aggregate, self.proc_id);
            }
            if self.aggregate != kAudioObjectUnknown {
                AudioHardwareDestroyAggregateDevice(self.aggregate);
            }
            if self.tap != kAudioObjectUnknown {
                AudioHardwareDestroyProcessTap(self.tap);
            }
            if !self.io.is_null() {
                drop(Box::from_raw(self.io));
            }
            if !self.watch.is_null() {
                drop(Box::from_raw(self.watch));
            }
        }
    }
}

/// The IO proc: the tap's input buffers → the mono ring and the capture clock.
/// Runs on Core Audio's real-time thread: no allocation once warmed up, and a
/// panic never unwinds into Core Audio.
unsafe extern "C-unwind" fn io_proc(
    _device: AudioObjectID,
    _now: NonNull<AudioTimeStamp>,
    input: NonNull<AudioBufferList>,
    _input_time: NonNull<AudioTimeStamp>,
    _output: NonNull<AudioBufferList>,
    _output_time: NonNull<AudioTimeStamp>,
    client: *mut c_void,
) -> OSStatus {
    let _ = catch_unwind(AssertUnwindSafe(|| {
        // SAFETY: `client` is the IoContext this proc was registered with; it
        // outlives the proc (freed in Drop after AudioDeviceDestroyIOProcID).
        let ctx = unsafe { &*(client as *const IoContext) };
        // SAFETY: Core Audio passes a valid list of `mNumberBuffers` buffers.
        let list = unsafe { input.as_ref() };
        let n = list.mNumberBuffers as usize;
        if n == 0 {
            return;
        }
        let buffers = unsafe { std::slice::from_raw_parts(list.mBuffers.as_ptr(), n) };
        let slice = |i: usize| -> &[f32] {
            let b = &buffers[i];
            if b.mData.is_null() {
                return &[];
            }
            // SAFETY: the tap delivers native Float32 samples, mDataByteSize bytes.
            unsafe { std::slice::from_raw_parts(b.mData as *const f32, b.mDataByteSize as usize / size_of::<f32>()) }
        };
        // The aggregate holds only the tap, so these are the tap's buffers: one
        // interleaved buffer (the usual case), or one mono buffer per channel.
        let planar = n > 1 && buffers.iter().all(|b| b.mNumberChannels == 1);
        if !planar {
            // Interleaved: one buffer, every channel (anything after it is ignored).
            let channels = buffers[0].mNumberChannels.max(1) as usize;
            let data = slice(0);
            let mut ring = ctx.buffer.lock();
            downmix(data, channels, |x| ring.write_one(x));
            crate::out::record::on_capture(data, channels);
        } else {
            // Non-interleaved: one buffer per channel → interleave in scratch.
            let Some(mut scratch) = ctx.scratch.try_lock() else { return };
            let mut planes: [&[f32]; 8] = [&[]; 8];
            let used = n.min(planes.len());
            for (i, p) in planes.iter_mut().enumerate().take(used) {
                *p = slice(i);
            }
            interleave(&planes[..used], &mut scratch);
            let mut ring = ctx.buffer.lock();
            downmix(&scratch, used, |x| ring.write_one(x));
            crate::out::record::on_capture(&scratch, used);
        }
    }));
    0
}

/// Property listener: flags the stream when its device dies or its rate changes.
unsafe extern "C-unwind" fn on_property(
    object: AudioObjectID,
    count: u32,
    addresses: NonNull<AudioObjectPropertyAddress>,
    client: *mut c_void,
) -> OSStatus {
    let _ = catch_unwind(AssertUnwindSafe(|| {
        // SAFETY: `client` is the Watch registered with this listener; it is
        // freed only after the listener is removed.
        let watch = unsafe { &*(client as *const Watch) };
        let changed = unsafe { std::slice::from_raw_parts(addresses.as_ptr(), count as usize) };
        for a in changed {
            let fail = match a.mSelector {
                s if s == kAudioDevicePropertyDeviceIsAlive => get::<u32>(object, s, kAudioObjectPropertyScopeGlobal).unwrap_or(0) == 0,
                s if s == kAudioDevicePropertyNominalSampleRate => {
                    let now = get::<f64>(watch.aggregate, s, kAudioObjectPropertyScopeGlobal).unwrap_or(0.0);
                    now > 0.0 && watch.aggregate_rate > 0.0 && (now - watch.aggregate_rate).abs() > 0.5
                }
                s if s == kAudioTapPropertyFormat => {
                    let now = get::<AudioStreamBasicDescription>(watch.tap, s, kAudioObjectPropertyScopeGlobal).map(|f| f.mSampleRate).unwrap_or(0.0);
                    now > 0.0 && (now - watch.tap_rate).abs() > 0.5
                }
                _ => false,
            };
            if fail {
                watch.failed.store(true, Ordering::Relaxed);
            }
        }
    }));
    0
}

const LISTENER: AudioObjectPropertyListenerProc = Some(on_property);

fn ns(key: &std::ffi::CStr) -> Retained<NSString> {
    NSString::from_str(key.to_str().unwrap_or_default())
}

/// sonora's own process object, left out of the tap (empty if it can't be read).
fn own_process() -> Retained<NSArray<NSNumber>> {
    let pid = std::process::id() as i32;
    let addr = address(kAudioHardwarePropertyTranslatePIDToProcessObject, kAudioObjectPropertyScopeGlobal);
    let mut object: AudioObjectID = kAudioObjectUnknown;
    let mut size = size_of::<AudioObjectID>() as u32;
    // SAFETY: qualifier is the pid (i32), output one AudioObjectID.
    let status = unsafe {
        AudioObjectGetPropertyData(
            SYSTEM,
            NonNull::from(&addr),
            size_of::<i32>() as u32,
            (&pid as *const i32).cast(),
            NonNull::from(&mut size),
            NonNull::from(&mut object).cast(),
        )
    };
    if status == 0 && object != kAudioObjectUnknown {
        NSArray::from_retained_slice(&[NSNumber::new_u32(object)])
    } else {
        NSArray::new()
    }
}

/// The private aggregate device's description (a CFDictionary by toll-free bridging).
fn aggregate_description(uid: &str, tap_uid: &str) -> Retained<NSDictionary<NSString, AnyObject>> {
    let tap = NSDictionary::<NSString, AnyObject>::from_retained_objects(
        &[&*ns(kAudioSubTapUIDKey), &*ns(kAudioSubTapDriftCompensationKey)],
        &[Retained::into_super(Retained::into_super(NSString::from_str(tap_uid))), Retained::into_super(Retained::into_super(Retained::into_super(NSNumber::new_bool(true))))],
    );
    let keys: Vec<Retained<NSString>> = vec![
        ns(kAudioAggregateDeviceNameKey),
        ns(kAudioAggregateDeviceUIDKey),
        ns(kAudioAggregateDeviceIsPrivateKey),
        ns(kAudioAggregateDeviceIsStackedKey),
        ns(kAudioAggregateDeviceTapAutoStartKey),
        ns(kAudioAggregateDeviceTapListKey),
    ];
    let values: Vec<Retained<AnyObject>> = vec![
        Retained::into_super(Retained::into_super(NSString::from_str("sonora system audio"))),
        Retained::into_super(Retained::into_super(NSString::from_str(uid))),
        Retained::into_super(Retained::into_super(Retained::into_super(NSNumber::new_bool(true)))),
        Retained::into_super(Retained::into_super(Retained::into_super(NSNumber::new_bool(false)))),
        // No auto-start: IO runs through silence (zeros), so the watchdog only
        // fires on a real stall, and the permission prompt comes at start.
        Retained::into_super(Retained::into_super(Retained::into_super(NSNumber::new_bool(false)))),
        Retained::into_super(Retained::into_super(NSArray::from_retained_slice(&[tap]))),
    ];
    let key_refs: Vec<&NSString> = keys.iter().map(|k| &**k).collect();
    NSDictionary::from_retained_objects(&key_refs, &values)
}

fn create_aggregate(uid: &str, tap_uid: &str) -> Result<AudioObjectID, OSStatus> {
    let desc = aggregate_description(uid, tap_uid);
    // SAFETY: NSDictionary is toll-free bridged with CFDictionary.
    let cf: &CFDictionary = unsafe { &*(Retained::as_ptr(&desc) as *const CFDictionary) };
    let mut id: AudioObjectID = kAudioObjectUnknown;
    // SAFETY: valid dictionary and out-pointer.
    let status = unsafe { AudioHardwareCreateAggregateDevice(cf, NonNull::from(&mut id)) };
    if status == 0 && id != kAudioObjectUnknown { Ok(id) } else { Err(status) }
}

/// Start capturing system audio for `device`. Returns the stream and the
/// sample rate the IO proc delivers. `failed` is set when the device dies or
/// the rate changes; the pipeline then reopens capture.
pub fn start_capture_on(device: &Device, buffer: Arc<Mutex<AudioBuffer>>, failed: Arc<AtomicBool>) -> Result<(Stream, u32), String> {
    let mut s = Stream::empty(device.id);

    // 1. The tap: what every app (but sonora) plays, unmuted, private to us.
    let exclude = own_process();
    // SAFETY: plain Objective-C object construction and setters on a fresh object.
    let desc: Retained<CATapDescription> = unsafe {
        let d = if device.pinned {
            CATapDescription::initExcludingProcesses_andDeviceUID_withStream(
                CATapDescription::alloc(),
                &exclude,
                &NSString::from_str(&device.uid),
                0,
            )
        } else {
            CATapDescription::initStereoGlobalTapButExcludeProcesses(CATapDescription::alloc(), &exclude)
        };
        d.setName(&NSString::from_str("sonora"));
        // Private: required for a private aggregate; visible to sonora only.
        d.setPrivate(true);
        d.setMuteBehavior(CATapMuteBehavior::Unmuted);
        d
    };
    // SAFETY: `desc` is a valid tap description; out-pointer valid.
    let status = unsafe { AudioHardwareCreateProcessTap(Some(&desc), &mut s.tap) };
    if status != 0 || s.tap == kAudioObjectUnknown {
        s.tap = kAudioObjectUnknown;
        return Err(format!("couldn't create the system audio tap: {}", os_status(status)));
    }
    // SAFETY: the description's UUID is the tap's UID.
    let tap_uid = unsafe { desc.UUID() }.UUIDString().to_string();
    let format: Option<AudioStreamBasicDescription> = get(s.tap, kAudioTapPropertyFormat, kAudioObjectPropertyScopeGlobal);

    // 2. A private aggregate device that holds only the tap. The output device
    //    is deliberately not a sub-device: that would also open its inputs
    //    (the AirPods / headset microphone, which turns on the mic indicator
    //    and drops AirPods to call quality) and put mic buffers in the IO proc.
    let uid = format!("{AGGREGATE_UID_PREFIX}{}", NSUUID::new().UUIDString());
    s.aggregate = create_aggregate(&uid, &tap_uid).map_err(|status| format!("couldn't create the capture device: {}", os_status(status)))?;

    // 3. The rate the IO proc runs at: the tap's format, else the aggregate's.
    let aggregate_rate = get::<f64>(s.aggregate, kAudioDevicePropertyNominalSampleRate, kAudioObjectPropertyScopeGlobal).unwrap_or(0.0);
    let rate = format
        .map(|f| f.mSampleRate)
        .filter(|r| *r > 0.0)
        .or(Some(aggregate_rate).filter(|r| *r > 0.0))
        .ok_or("couldn't read the capture sample rate")?;
    if aggregate_rate > 0.0 && (aggregate_rate - rate).abs() > 0.5 {
        eprintln!("Audio: tap format {rate} Hz, capture device {aggregate_rate} Hz (using the tap's)");
    }
    let sample_rate = rate.round() as u32;
    crate::out::record::RATE.store(sample_rate, Ordering::Relaxed);

    // 4. Listeners: the output device dying, the aggregate dying or changing
    //    rate, the tap's format changing (the output switched rate: AirPods).
    s.watch = Box::into_raw(Box::new(Watch { failed, aggregate: s.aggregate, aggregate_rate, tap: s.tap, tap_rate: rate }));
    for (object, selector) in [
        (s.main, kAudioDevicePropertyDeviceIsAlive),
        (s.aggregate, kAudioDevicePropertyDeviceIsAlive),
        (s.aggregate, kAudioDevicePropertyNominalSampleRate),
        (s.tap, kAudioTapPropertyFormat),
    ] {
        let addr = address(selector, kAudioObjectPropertyScopeGlobal);
        // SAFETY: `s.watch` lives until the listener is removed in Drop.
        if unsafe { AudioObjectAddPropertyListener(object, NonNull::from(&addr), LISTENER, s.watch.cast()) } == 0 {
            s.listening.push((object, selector));
        }
    }

    // 5. The IO proc, then start.
    s.io = Box::into_raw(Box::new(IoContext { buffer, scratch: Mutex::new(Vec::with_capacity(SCRATCH_SAMPLES)) }));
    // SAFETY: `s.io` outlives the IO proc (freed in Drop after it is destroyed).
    let status = unsafe { AudioDeviceCreateIOProcID(s.aggregate, Some(io_proc), s.io.cast(), NonNull::from(&mut s.proc_id)) };
    if status != 0 || s.proc_id.is_none() {
        s.proc_id = None;
        return Err(format!("couldn't attach to the capture device: {}", os_status(status)));
    }
    // SAFETY: valid device and IO proc id.
    let status = unsafe { AudioDeviceStart(s.aggregate, s.proc_id) };
    if status != 0 {
        return Err(format!("couldn't start capture: {}", os_status(status)));
    }
    s.started = true;
    if let Some(f) = format {
        eprintln!(
            "Audio tap: {} Hz, {} ch (tap format {} Hz, {} ch{})",
            sample_rate,
            f.mChannelsPerFrame,
            f.mSampleRate,
            f.mChannelsPerFrame,
            if f.mFormatFlags & objc2_core_audio_types::kAudioFormatFlagIsNonInterleaved != 0 { ", planar" } else { "" }
        );
    }
    Ok((s, sample_rate))
}
