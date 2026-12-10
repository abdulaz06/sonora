"""Mixamo animations → Echo candidate clips (1.3), in the move-file format of convert-candidates.py.

  python scripts/echo/convert-mixamo.py <mixamo dir> <out.bin> <out.json>

Abdul downloads the files himself (FBX Binary, Without Skin, 30 fps, no keyframe reduction) into local-media/mixamo/.
Adobe allows Mixamo animations in projects but not redistributing the files, so nothing this writes is ever committed
or shipped in the web build: the private move file reaches the desktop app at build time from a private store (D110).

Each file is read with fbx.py, retargeted by joint position onto Echo's 27 CMU joints (scaled to the CMU dancers' leg
length), and written at 30 fps with the floor at y = 0. A file that loops (its first and last poses match)
is repeated to at least LOOP_S seconds so a short groove can still fill whole bars; its travel per loop carries on.
Poses (two-frame files) are written as one held second. The sidecar records the kind each file is meant for (poses,
slow, grooves, hype, standout: Abdul's sorting, by name) and how it was built.
"""
import importlib.util
import json
import struct
import sys
from pathlib import Path

import numpy as np

here = Path(__file__).parent
sys.path.insert(0, str(here))
import fbx  # noqa: E402

spec = importlib.util.spec_from_file_location('convert_cmu', here / 'convert-cmu.py')
cc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cc)

FPS = cc.FPS_OUT
LEG = 0.83             # m, hip-to-ankle leg length the dancer is scaled to (the CMU dancers': 0.82–0.85)
LOOP_S = 16.0          # a looping file is repeated to at least this long
LOOP_MATCH = 0.02      # m: mean pose difference between the first and last frames that counts as a loop

# Echo joint ← Mixamo bone (or a blend of two: (a, b, t) = a + (b - a) · t). CMU joints sit at the far end of their
# bone (convert-cmu.py pose()): 'lhumerus' is the elbow, 'lradius' the wrist, 'lfemur' the knee, 'ltibia' the ankle.
MAP = {
    'root': 'Hips', 'lowerback': 'Spine', 'upperback': 'Spine1', 'thorax': 'Spine2',
    'lowerneck': 'Neck', 'upperneck': ('Neck', 'Head', 0.5), 'head': ('Head', 'HeadTop_End', 0.45),
    'lclavicle': 'LeftArm', 'lhumerus': 'LeftForeArm', 'lradius': 'LeftHand',
    'lwrist': ('LeftHand', 'LeftHandMiddle1', 0.35), 'lhand': 'LeftHandMiddle1',
    'rclavicle': 'RightArm', 'rhumerus': 'RightForeArm', 'rradius': 'RightHand',
    'rwrist': ('RightHand', 'RightHandMiddle1', 0.35), 'rhand': 'RightHandMiddle1',
    'lhipjoint': 'LeftUpLeg', 'lfemur': 'LeftLeg', 'ltibia': 'LeftFoot', 'lfoot': 'LeftToeBase', 'ltoes': 'LeftToe_End',
    'rhipjoint': 'RightUpLeg', 'rfemur': 'RightLeg', 'rtibia': 'RightFoot', 'rfoot': 'RightToeBase', 'rtoes': 'RightToe_End',
}

# Abdul's sorting of his 73 files (the brief), by name: poses → freeze holds; slow → slow songs and half time; hype →
# drops and high-energy sections; standout → rare feature moments; everything else is a groove.
def kind_of(name):
    n = name.lower()
    if 'pose' in n:
        return 'pose'
    if any(k in n for k in ('rumba', 'belly')):
        return 'slow'
    if any(k in n for k in ('moonwalk', 'northern soul spin')):
        return 'standout'
    if any(k in n for k in ('uprock', 'bboy', 'samba dancing (3)', 'booty')):
        return 'hype'
    return 'groove'


def vibe_of(name):
    n = name.lower()
    if any(k in n for k in ('salsa', 'samba', 'rumba', 'belly')):
        return 'latin'
    if any(k in n for k in ('swing', 'jazz', 'northern soul', 'maraschino')):
        return 'swing'
    if 'pose' in n:
        return 'pose'
    return 'grooves'


def joints(W):
    out = []
    for n in cc.JOINTS:
        m = MAP[n]
        out.append(W[m[0]] + (W[m[1]] - W[m[0]]) * m[2] if isinstance(m, tuple) else W[m])
    return np.stack(out, axis=1) / 100.0  # cm → m


def convert(path):
    sk = fbx.Skeleton(path)
    W, _ = sk.world(FPS)
    J = joints(W)
    info = {'file': path.name, 'kind': kind_of(path.stem), 'vibe': vibe_of(path.stem), 'seconds': round(len(J) / FPS, 2)}
    if len(J) <= 3:
        # A pose: hold it for a second (the engine flows into it and breathes on it).
        J = np.repeat(J[:1], int(FPS), axis=0)
        info['pose'] = True
    else:
        rel = J - J[:, :1, :]
        loop = float(np.linalg.norm(rel[0] - rel[-1], axis=1).mean()) < LOOP_MATCH
        info['loop'] = loop
        if loop and len(J) / FPS < LOOP_S:
            reps = int(np.ceil(LOOP_S * FPS / (len(J) - 1)))
            step = J[-1, 0, [0, 2]] - J[0, 0, [0, 2]]
            parts = []
            for r in range(reps):
                P = J[:-1].copy()
                P[:, :, 0] += step[0] * r
                P[:, :, 2] += step[1] * r
                parts.append(P)
            J = np.concatenate(parts)
            info['repeats'] = reps
    # Scale to the reference leg length (bone lengths don't change, so a crouched pose scales like a standing one),
    # floor at y = 0.
    leg = np.median(np.linalg.norm(J[:, 17] - J[:, 18], axis=1) + np.linalg.norm(J[:, 18] - J[:, 19], axis=1))
    k = LEG / float(leg)
    J *= k
    J[:, :, 1] -= np.percentile(J[:, [20, 21, 25, 26], 1], 2) if not info.get('pose') else J[:, [19, 20, 21, 24, 25, 26], 1].min()
    info['scale'] = round(k, 3)
    # Centre the start (travel is kept: segmenting judges it).
    J[:, :, 0] -= J[0, 0, 0]
    J[:, :, 2] -= J[0, 0, 2]
    period, first = cc.beat_period(J, FPS) if len(J) > FPS * 1.5 else (0.5, 0.0)
    info.update({'period': round(period, 4), 'first': round(first, 3), 'frames': len(J)})
    return J, period, first, info


def main():
    src, out_bin, out_json = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
    bones = [(cc.JOINTS.index(p), cc.JOINTS.index(c)) for p, c in BONES]
    clips, side = [], {}
    for p in sorted(src.glob('*.fbx')):
        J, period, first, info = convert(p)
        label = 'mx-' + p.stem.lower().replace(' (', '-').replace(')', '').replace(' ', '-')
        side[label] = info
        clips.append((label, J, period, first))
        print(f"{label:<34} {info['kind']:<8} {info['vibe']:<8} {len(J) / FPS:6.1f} s beat {period:.3f} scale {info['scale']}", flush=True)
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
    print(f'wrote {out_bin} ({out_bin.stat().st_size / 1048576:.1f} MB, {len(clips)} clips) and {out_json}')


# The CMU skeleton's bones (parent, child), as convert-candidates.py writes them.
BONES = [('root', 'lowerback'), ('lowerback', 'upperback'), ('upperback', 'thorax'), ('thorax', 'lowerneck'),
         ('lowerneck', 'upperneck'), ('upperneck', 'head'), ('thorax', 'lclavicle'), ('lclavicle', 'lhumerus'),
         ('lhumerus', 'lradius'), ('lradius', 'lwrist'), ('lwrist', 'lhand'), ('thorax', 'rclavicle'),
         ('rclavicle', 'rhumerus'), ('rhumerus', 'rradius'), ('rradius', 'rwrist'), ('rwrist', 'rhand'),
         ('root', 'lhipjoint'), ('lhipjoint', 'lfemur'), ('lfemur', 'ltibia'), ('ltibia', 'lfoot'), ('lfoot', 'ltoes'),
         ('root', 'rhipjoint'), ('rhipjoint', 'rfemur'), ('rfemur', 'rtibia'), ('rtibia', 'rfoot'), ('rfoot', 'rtoes')]

if __name__ == '__main__':
    main()
