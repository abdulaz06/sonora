"""Candidate dance clips for Echo's 1.2.2 expansion (D108): whole CMU trials converted like convert-cmu.py
(world joints, 30 fps, floor at y = 0, drift re-centred), plus a sidecar with what the filters need that the move
file can't hold: per-frame partner contact for the salsa couple (subjects 60 and 61 were captured together, so a
frame where either dancer's hand is near the partner's hands or upper body is a partner moment, not solo dance).

  python scripts/echo/convert-candidates.py <cmu dir> <out.bin> <out.json> [trial ...]

Trials default to every downloaded AMC of the dance subjects. Data: CMU Graphics Lab Motion Capture Database,
mocap.cs.cmu.edu ("free for all uses"; may be included in products, not resold as data); funded by NSF EIA-0196217.
"""
import importlib.util
import json
import struct
import sys
from pathlib import Path

import numpy as np

spec = importlib.util.spec_from_file_location('convert_cmu', Path(__file__).with_name('convert-cmu.py'))
cc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cc)

# Source frame rates (the salsa sessions were captured at 60 fps, the rest at 120).
FPS_IN = {'60': 60, '61': 60}
# Partner contact: a hand within this of the partner's hands, head, chest or shoulders (m).
PARTNER_NEAR = 0.3
HANDS = [cc.JOINTS.index(n) for n in ('lhand', 'rhand', 'lwrist', 'rwrist')]
BODY = [cc.JOINTS.index(n) for n in ('lhand', 'rhand', 'lwrist', 'rwrist', 'head', 'thorax', 'lhumerus', 'rhumerus', 'upperback')]


def world(src, trial):
    """World joint positions (frames × joints × 3, metres) at 30 fps, not re-centred."""
    subj = trial.split('_')[0]
    bones, hierarchy, parent = cc.parse_asf(src / f'{subj}.asf')
    frames = cc.parse_amc(src / f'{trial}.amc')
    step = FPS_IN.get(subj, 120) / cc.FPS_OUT
    idx = np.arange(0, len(frames), step).astype(int)
    J = np.array([[cc.pose(bones, hierarchy, frames[i])[n] for n in cc.JOINTS] for i in idx])
    bones_out = [(cc.JOINTS.index(parent[n]), cc.JOINTS.index(n)) for n in cc.JOINTS if n in parent and parent[n] in cc.JOINTS]
    return J, bones_out


def finish(J):
    """As convert-cmu.py: slow re-centring of the root's x/z, feet on the floor at y = 0."""
    J = J.copy()
    k = int(cc.FPS_OUT * 3)
    root = J[:, 0, :].copy()
    pad = np.pad(root, ((k, k), (0, 0)), mode='edge')
    avg = np.array([pad[i:i + 2 * k + 1].mean(axis=0) for i in range(len(root))])
    J[:, :, 0] -= avg[:, None, 0]
    J[:, :, 2] -= avg[:, None, 2]
    J[:, :, 1] -= np.percentile(J[:, [21, 26], 1], 2)
    return J


def partner_contact(A, B):
    """Per frame: is any of A's hands near B's hands / upper body, or B's near A's (both in the same world)."""
    n = min(len(A), len(B))
    near = np.zeros(n, dtype=bool)
    for f in range(n):
        a, b = A[f], B[f]
        d1 = np.linalg.norm(a[HANDS][:, None, :] - b[BODY][None, :, :], axis=2).min()
        d2 = np.linalg.norm(b[HANDS][:, None, :] - a[BODY][None, :, :], axis=2).min()
        near[f] = min(d1, d2) < PARTNER_NEAR
    return near


def main():
    src, out_bin, out_json = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
    trials = sys.argv[4:] or sorted(p.stem for p in src.glob('*.amc') if p.stem.split('_')[0] in {'05', '49', '55', '60', '61', '141'})
    raw, side, bones_out = {}, {}, None
    for t in trials:
        J, bo = world(src, t)
        bones_out = bones_out or bo
        raw[t] = J
        print(f'{t}: {len(J)} frames ({len(J) / cc.FPS_OUT:.1f} s)', flush=True)
    # The couple: partner moments for both dancers of each salsa trial.
    for t in trials:
        s, n = t.split('_')
        mate = f"{'61' if s == '60' else '60'}_{n}" if s in ('60', '61') else None
        info = {'subject': int(s), 'trial': int(n)}
        if mate and mate in raw:
            near = partner_contact(raw[t], raw[mate])
            info['partner'] = near.astype(int).tolist()
            info['partnerShare'] = round(float(near.mean()), 3)
        side[t] = info
    clips = []
    for t in trials:
        J = finish(raw[t])
        period, first = cc.beat_period(J, cc.FPS_OUT)
        side[t].update({'period': round(period, 4), 'first': round(first, 3), 'seconds': round(len(J) / cc.FPS_OUT, 2)})
        clips.append((t, J, period, first))
    with out_bin.open('wb') as f:
        f.write(b'ECHO')
        f.write(struct.pack('<IIII', 1, len(clips), len(cc.JOINTS), len(bones_out)))
        for a, b in bones_out:
            f.write(struct.pack('<BB', a, b))
        for label, J, period, first in clips:
            nb = label.encode()
            f.write(struct.pack('<B', len(nb)))
            f.write(nb)
            f.write(struct.pack('<fIff', cc.FPS_OUT, len(J), period, first))
            f.write(np.clip(np.round(J * 1000), -32767, 32767).astype('<i2').tobytes())
    out_json.write_text(json.dumps(side))
    print(f'wrote {out_bin} ({out_bin.stat().st_size / 1048576:.1f} MB) and {out_json}')


if __name__ == '__main__':
    main()
