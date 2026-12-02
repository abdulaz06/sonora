//! System tray (the menu bar icon on macOS): Show, Menu, Set Mode (checkable),
//! Controller, Record, Export, Fullscreen, Quit. Record and Export appear only
//! where the platform has them (`platform::CAPABILITIES`). Left-click toggles
//! the window on Windows; on macOS a click opens the menu, as menu bar items do. Actions the web side owns (menu, Set Mode,
//! fullscreen) are sent to it as `tray` events; `set_tray_set_mode` keeps the
//! Set Mode check in sync when it changes in the app.

use parking_lot::Mutex;
use tauri::{
    image::Image,
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, Wry,
};

/// The 32 px brand tile (hand-tuned small optical weight).
#[cfg(not(target_os = "macos"))]
const TRAY_ICON: &[u8] = include_bytes!("../icons/tray-32.png");
/// macOS: the mark as a template image, tinted by the menu bar
/// (`scripts/brand/tray-template.mjs`).
#[cfg(target_os = "macos")]
const TRAY_ICON: &[u8] = include_bytes!("../icons/tray-template.png");

pub struct TrayState {
    set_mode: Mutex<Option<CheckMenuItem<Wry>>>,
    record: Mutex<Option<MenuItem<Wry>>>,
}

pub fn state() -> TrayState {
    TrayState { set_mode: Mutex::new(None), record: Mutex::new(None) }
}

fn show(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Bring the main window back (the Dock icon on macOS, the tray).
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub fn show_main(app: &AppHandle) {
    show(app);
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let show_i = MenuItem::with_id(app, "show", "Show sonora", true, None::<&str>)?;
    let menu_i = MenuItem::with_id(app, "menu", "Menu", true, None::<&str>)?;
    let set_i = CheckMenuItem::with_id(app, "setmode", "Set Mode", true, false, None::<&str>)?;
    let ctl_i = MenuItem::with_id(app, "controller", "Controller (second screen)", true, None::<&str>)?;
    let caps = crate::platform::CAPABILITIES;
    let exp_i = MenuItem::with_id(app, "export", "Export a video…", true, None::<&str>)?;
    let rec_i = MenuItem::with_id(app, "record", "Record", true, None::<&str>)?;
    let fs_i = MenuItem::with_id(app, "fullscreen", "Fullscreen", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_i = MenuItem::with_id(app, "quit", if cfg!(target_os = "macos") { "Quit sonora" } else { "Quit" }, true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show_i, &menu_i, &set_i, &ctl_i])?;
    if caps.live_recording {
        menu.append(&rec_i)?;
    }
    if caps.video_export {
        menu.append(&exp_i)?;
    }
    menu.append_items(&[&fs_i, &sep, &quit_i])?;
    *app.state::<TrayState>().set_mode.lock() = Some(set_i);
    if caps.live_recording {
        *app.state::<TrayState>().record.lock() = Some(rec_i);
    }

    TrayIconBuilder::with_id("sonora-tray")
        .icon(Image::from_bytes(TRAY_ICON)?)
        .icon_as_template(cfg!(target_os = "macos"))
        .tooltip("sonora")
        .menu(&menu)
        .show_menu_on_left_click(cfg!(target_os = "macos"))
        .on_menu_event(move |app, event| match event.id.as_ref() {
            "show" => show(app),
            // Never forwarded where the platform lacks them (they aren't in the menu either).
            "export" if !caps.video_export => {}
            "record" if !caps.live_recording => {}
            "menu" | "setmode" | "fullscreen" | "export" | "record" => {
                show(app);
                let _ = app.emit("tray", event.id.as_ref());
            }
            "controller" => {
                // The output decides where (the display it isn't on): it opens the window.
                let _ = app.emit("tray", "controller");
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            // Windows: left click toggles the window. macOS: the click opens the menu (above), nothing else.
            if cfg!(target_os = "macos") {
                return;
            }
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                let app = tray.app_handle();
                if let Some(w) = app.get_webview_window("main") {
                    if w.is_visible().unwrap_or(false) {
                        let _ = w.hide();
                    } else {
                        show(app);
                    }
                }
            }
        })
        .build(app)?;
    Ok(())
}

/// Keep the tray's Set Mode check in sync with the app.
#[tauri::command]
pub fn set_tray_set_mode(state: tauri::State<TrayState>, on: bool) {
    if let Some(item) = state.set_mode.lock().as_ref() {
        let _ = item.set_checked(on);
    }
}

/// Keep the tray's Record item in step with the app ("Stop recording" while one runs).
#[tauri::command]
pub fn set_tray_recording(state: tauri::State<TrayState>, on: bool) {
    if let Some(item) = state.record.lock().as_ref() {
        let _ = item.set_text(if on { "Stop recording" } else { "Record" });
    }
}
