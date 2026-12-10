"""DeepDance (Wallace, Nymoen, Martin & Tørresen 2022, CC BY 4.0, doi:10.5281/zenodo.5838179) → Echo candidate clips.

  python scripts/echo/convert-deepdance.py <DeepDance_v01/mocap> <out.bin> <out.json>

162 one-minute captures of improvised solo dance by nine dancers (Qualisys, 22 markers, 30 fps, mm, z up). The dataset
sets the root marker at the origin in every frame, so the dancer's own travel and bounce are gone; they are rebuilt here:
the floor is the lowest foot point each frame (the pelvis rises and sinks with the legs), and the travel follows the
supporting foot (the lower one is held still on the floor, so the body moves over it), slowly re-centred like the CMU
clips. Surface markers become joint centres by fixed offsets (the pelvis between the hip and sacrum markers, the hip
joints below and inside the hip markers, the spine in front of the back markers). Scaled to the CMU dancers' leg length
so moves of different dancers join without limbs changing length.
"""
import importlib.util
import json
import struct
import sys
from pathlib import Path

import numpy as np

here = Path(__file__).parent
spec = importlib.util.spec_from_file_location('convert_cmu', here / 'convert-cmu.py')
cc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cc)
spec2 = importlib.util.spec_from_file_location('convert_mixamo', here / 'convert-mixamo.py')
cm = importlib.util.module_from_spec(spec2)
spec2.loader.exec_module(cm)

FPS = 30.0
LEG = cm.LEG
MARKERS = ['Head', 'neck', 'lsho', 'lelb', 'lwri', 'lhan', 'rsho', 'relb', 'rwri', 'rhan', 't10', 'root',
           'lhip', 'lknee', 'lank', 'lfoot', 'ltoe', 'rhip', 'rknee', 'rank', 'rfoot', 'rtoe']


def read_tsv(path):
    lines = Path(path).read_text().splitlines()
    names, start = None, 0
    for i, l in enumerate(lines):
        if l.startswith('MARKER_NAMES'):
            names = l.split('\t')[1:]
            names = [n for n in names if n]
            start = i + 1
            break
    rows = [list(map(float, l.split('\t')[:len(names) * 3])) for l in lines[start:] if l.strip()]
    M = np.array(rows).reshape(len(rows), len(names), 3) / 1000.0
    # z up, facing -y → Echo: y up, facing +z (x stays: left is +x in both).
    M = np.stack([M[..., 0], M[..., 2], -M[..., 1]], axis=-1)
    return {n: M[:, i] for i, n in enumerate(names)}


def joints(m):
    up = np.array([0.0, 1.0, 0.0])
    hips = (m['lhip'] + m['rhip']) / 2
    fwd = hips - m['root']
    fwd[:, 1] = 0
    pelvis = hips - fwd * 0.4 - up * 0.02
    side = (m['lhip'] - m['rhip']) / 2
    chest_off = fwd * 0.5            # the spine sits in front of the back markers
    J = {
        'root': pelvis,
        'lowerback': pelvis + (m['t10'] + chest_off - pelvis) * 0.45,
        'upperback': m['t10'] + chest_off,
        'thorax': m['t10'] + chest_off + (m['neck'] - m['t10'] - chest_off) * 0.55,
        'lowerneck': m['neck'],
        'upperneck': m['neck'] + (m['Head'] - m['neck']) * 0.45,
        'head': m['neck'] + (m['Head'] - m['neck']) * 0.9,
        'lclavicle': m['lsho'] - up * 0.04, 'lhumerus': m['lelb'], 'lradius': m['lwri'],
        'lwrist': m['lwri'] + (m['lhan'] - m['lwri']) * 0.35, 'lhand': m['lhan'],
        'rclavicle': m['rsho'] - up * 0.04, 'rhumerus': m['relb'], 'rradius': m['rwri'],
        'rwrist': m['rwri'] + (m['rhan'] - m['rwri']) * 0.35, 'rhand': m['rhan'],
        'lhipjoint': pelvis + side * 0.6 - up * 0.07, 'lfemur': m['lknee'], 'ltibia': m['lank'], 'lfoot': m['lfoot'], 'ltoes': m['ltoe'],
        'rhipjoint': pelvis - side * 0.6 - up * 0.07, 'rfemur': m['rknee'], 'rtibia': m['rank'], 'rfoot': m['rfoot'], 'rtoes': m['rtoe'],
    }
    return np.stack([J[n] for n in cc.JOINTS], axis=1)


def rebuild_root(J):
    """Floor under the lowest foot point; travel from the supporting foot."""
    F = len(J)
    feet = [[19, 20, 21], [24, 25, 26]]
    low = np.stack([J[:, f, 1].min(axis=1) for f in feet], axis=1)          # (F, 2) lowest point per foot
    floor = low.min(axis=1)
    # Smooth the floor a little (marker noise), never letting a foot sink more than a centimetre.
    k = 2
    pad = np.pad(floor, k, mode='edge')
    floor = np.minimum(np.array([pad[i:i + 2 * k + 1].mean() for i in range(F)]), floor + 0.01)
    J = J.copy()
    J[:, :, 1] -= floor[:, None]
    # Support foot (with hysteresis: switch when the other foot is clearly lower).
    sup = np.zeros(F, dtype=int)
    s = int(low[0, 1] < low[0, 0])
    for f in range(F):
        if low[f, 1 - s] < low[f, s] - 0.015:
            s = 1 - s
        sup[f] = s
    pos = np.zeros((F, 2))
    for f in range(1, F):
        a = feet[sup[f]][0]
        if sup[f] == sup[f - 1]:
            d = J[f, a, [0, 2]] - J[f - 1, a, [0, 2]]
            pos[f] = pos[f - 1] - d
        else:
            pos[f] = pos[f - 1]
    J[:, :, 0] += pos[:, None, 0]
    J[:, :, 2] += pos[:, None, 1]
    # Re-centre slowly (as convert-cmu.py), feet on the floor.
    kk = int(FPS * 3)
    root = J[:, 0, :].copy()
    pad = np.pad(root, ((kk, kk), (0, 0)), mode='edge')
    avg = np.array([pad[i:i + 2 * kk + 1].mean(axis=0) for i in range(F)])
    J[:, :, 0] -= avg[:, None, 0]
    J[:, :, 2] -= avg[:, None, 2]
    return J


def song_beats(clips):
    """One beat per song: every dancer heard the same track, so pool their motion autocorrelations (one dancer's
    improvisation follows the beat only loosely; nine of them together find it)."""
    lo, hi = int(0.35 * FPS), int(1.3 * FPS)
    pooled = {}
    for label, J in clips:
        v = np.linalg.norm(np.diff(J, axis=0), axis=2).sum(axis=1) * FPS
        v = v - np.convolve(v, np.ones(31) / 31, mode='same')      # high-pass: drop the slow swell of effort
        ac = np.correlate(v, v, mode='full')[len(v) - 1:]
        ac = ac / ac[0]
        song = label.split('-')[2][0]
        pooled[song] = pooled.get(song, 0) + ac[:hi + 2]
    out = {}
    for song, ac in pooled.items():
        peaks = [k for k in range(lo, hi) if ac[k] > ac[k - 1] and ac[k] >= ac[k + 1]]
        out[song] = max(peaks or range(lo, hi), key=lambda k: ac[k]) / FPS
    return out


def first_beat(J, period):
    """Phase of the beat in this take: the offset whose beat grid collects the most motion speed."""
    v = np.linalg.norm(np.diff(J, axis=0), axis=2).sum(axis=1) * FPS
    lag = period * FPS
    best, arg = -1, 0
    for k in range(int(round(lag))):
        idx = np.arange(k, len(v), lag).astype(int)
        sc = v[idx].sum()
        if sc > best:
            best, arg = sc, k
    k0 = arg
    while k0 < 0.5 * FPS:
        k0 += lag
    return k0 / FPS


def main():
    src, out_bin, out_json = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
    bones = [(cc.JOINTS.index(p), cc.JOINTS.index(c)) for p, c in cm.BONES]
    clips, side = [], {}
    for p in sorted(src.glob('*.tsv')):
        m = read_tsv(p)
        J = joints(m)
        leg = np.median(np.linalg.norm(J[:, 17] - J[:, 18], axis=1) + np.linalg.norm(J[:, 18] - J[:, 19], axis=1))
        J *= LEG / leg
        J = rebuild_root(J)
        label = 'dd-' + p.stem.lower().replace('subject', 's').replace('_', '-')
        side[label] = {'file': p.name, 'subject': p.stem.split('_')[0], 'song': p.stem.split('_')[1][0], 'scale': round(float(LEG / leg), 3), 'seconds': round(len(J) / FPS, 1)}
        clips.append([label, J])
    beats = song_beats(clips)
    print('song beats:', {k: f'{v:.3f} s ({60 / v:.0f} bpm)' for k, v in sorted(beats.items())})
    for c in clips:
        label, J = c
        period = beats[label.split('-')[2][0]]
        first = first_beat(J, period)
        side[label].update(period=round(period, 4), first=round(first, 3))
        c.extend([period, first])
    with out_bin.open('wb') as f:
        f.write(b'ECHO')
        f.write(struct.pack('<IIII', 1, len(clips), len(cc.JOINTS), len(bones)))
        for a, b in bones:
            f.write(struct.pack('<BB', a, b))
        for label, J, period, first in clips:
            nb = label.encode()
            f.write(struct.pack('<B', len(nb)))
            f.write(nb)
            f.write(struct.pack('<fIff', FPS, len(J), period, first))
            f.write(np.clip(np.round(J * 1000), -32767, 32767).astype('<i2').tobytes())
    out_json.write_text(json.dumps(side, indent=1))
    print(f'wrote {out_bin} ({out_bin.stat().st_size / 1048576:.1f} MB, {len(clips)} clips)')


if __name__ == '__main__':
    main()
