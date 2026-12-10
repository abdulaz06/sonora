"""A small reader for binary FBX skeleton animation (Mixamo exports: "FBX Binary", "Without Skin").

Reads the node tree, the skeleton (Model / LimbNode with Lcl Translation, Lcl Rotation, PreRotation, PostRotation,
RotationOrder, Lcl Scaling), the animation curves (AnimationCurveNode T / R / S → AnimationCurve), the connections,
and evaluates world joint positions per frame:

  world = parent · T · Rpre · R · Rpost⁻¹ · S    (rotation order XYZ unless RotationOrder says otherwise)

  python scripts/echo/fbx.py <file.fbx>     prints the bones, the take length and the first frame's positions

Only what Mixamo writes is supported (no rotation / scaling pivots or offsets, which it leaves at zero).
"""
import struct
import sys
import zlib
from pathlib import Path

import numpy as np

TICKS = 46186158000  # FBX time units per second


class Node:
    __slots__ = ('name', 'props', 'children')

    def __init__(self, name, props, children):
        self.name, self.props, self.children = name, props, children

    def find(self, name):
        return next((c for c in self.children if c.name == name), None)

    def all(self, name):
        return [c for c in self.children if c.name == name]


def _read_prop(b, o):
    t = chr(b[o]); o += 1
    if t == 'Y': return struct.unpack_from('<h', b, o)[0], o + 2
    if t == 'C': return bool(b[o]), o + 1
    if t == 'I': return struct.unpack_from('<i', b, o)[0], o + 4
    if t == 'F': return struct.unpack_from('<f', b, o)[0], o + 4
    if t == 'D': return struct.unpack_from('<d', b, o)[0], o + 8
    if t == 'L': return struct.unpack_from('<q', b, o)[0], o + 8
    if t in 'fdlib':
        n, enc, clen = struct.unpack_from('<III', b, o); o += 12
        raw = b[o:o + clen]; o += clen
        if enc == 1: raw = zlib.decompress(raw)
        dt = {'f': '<f4', 'd': '<f8', 'l': '<i8', 'i': '<i4', 'b': 'u1'}[t]
        return np.frombuffer(raw, dtype=dt, count=n), o
    if t in 'SR':
        n = struct.unpack_from('<I', b, o)[0]; o += 4
        raw = bytes(b[o:o + n]); o += n
        return (raw.decode('utf-8', 'replace') if t == 'S' else raw), o
    raise ValueError(f'unknown FBX property type {t!r} at {o}')


def _read_node(b, o, wide):
    if wide:
        end, nprops, _plen = struct.unpack_from('<QQQ', b, o); o += 24
    else:
        end, nprops, _plen = struct.unpack_from('<III', b, o); o += 12
    if end == 0:
        return None, o
    nl = b[o]; o += 1
    name = bytes(b[o:o + nl]).decode('ascii', 'replace'); o += nl
    props = []
    for _ in range(nprops):
        p, o = _read_prop(b, o)
        props.append(p)
    children = []
    null = 25 if wide else 13
    while o < end - null + 1 and o < end:
        if end - o == null and not any(b[o:end]):
            break
        c, o = _read_node(b, o, wide)
        if c is None:
            break
        children.append(c)
    return Node(name, props, children), end


def read(path):
    b = memoryview(Path(path).read_bytes())
    if bytes(b[:20]) != b'Kaydara FBX Binary  ':
        raise ValueError(f'{path}: not a binary FBX')
    version = struct.unpack_from('<I', b, 23)[0]
    wide = version >= 7500
    o, top = 27, []
    while o < len(b):
        n, o = _read_node(b, o, wide)
        if n is None:
            break
        top.append(n)
    return Node('', [], top), version


def _p70(node):
    """Properties70 → {name: values}."""
    out = {}
    p70 = node.find('Properties70')
    if p70:
        for p in p70.all('P'):
            out[p.props[0]] = p.props[4:]
    return out


def _rot(axis, deg):
    a = np.radians(deg)
    c, s = np.cos(a), np.sin(a)
    one, zero = np.ones_like(a), np.zeros_like(a)
    if axis == 0:
        m = [[one, zero, zero], [zero, c, -s], [zero, s, c]]
    elif axis == 1:
        m = [[c, zero, s], [zero, one, zero], [-s, zero, c]]
    else:
        m = [[c, -s, zero], [s, c, zero], [zero, zero, one]]
    return np.moveaxis(np.array(m), [0, 1], [-2, -1])


# FBX RotationOrder enum → axes applied first..last (eEulerXYZ = 0: X first, so R = Rz · Ry · Rx)
ORDERS = {0: (0, 1, 2), 1: (0, 2, 1), 2: (1, 2, 0), 3: (1, 0, 2), 4: (2, 0, 1), 5: (2, 1, 0)}


def euler(deg, order=0):
    """deg: (..., 3) in degrees → (..., 3, 3)."""
    ax = ORDERS.get(order, (0, 1, 2))
    R = _rot(ax[0], deg[..., ax[0]])
    for a in ax[1:]:
        R = _rot(a, deg[..., a]) @ R
    return R


class Skeleton:
    """Bones (name → parent, rest transform) and their animation curves, from a Mixamo FBX."""

    def __init__(self, path):
        root, self.version = read(path)
        objs = root.find('Objects')
        conns = root.find('Connections')
        self.models, curvenodes, curves = {}, {}, {}
        for n in objs.children:
            if n.name == 'Model' and len(n.props) >= 3 and n.props[2] in ('LimbNode', 'Root', 'Null'):
                nm = n.props[1].split('\x00')[0].replace('mixamorig:', '').split(':')[-1]
                p = _p70(n)
                self.models[n.props[0]] = {
                    'name': nm, 'kind': n.props[2],
                    'T': np.array(p.get('Lcl Translation', (0, 0, 0)), float),
                    'R': np.array(p.get('Lcl Rotation', (0, 0, 0)), float),
                    'S': np.array(p.get('Lcl Scaling', (1, 1, 1)), float),
                    'pre': np.array(p.get('PreRotation', (0, 0, 0)), float),
                    'post': np.array(p.get('PostRotation', (0, 0, 0)), float),
                    'order': int(p.get('RotationOrder', (0,))[0]) if 'RotationOrder' in p else 0,
                    'parent': None, 'anim': {},
                }
            elif n.name == 'AnimationCurveNode':
                p = _p70(n)
                curvenodes[n.props[0]] = {'kind': n.props[1].split('\x00')[0], 'default': [p.get(k, (0,))[0] for k in ('d|X', 'd|Y', 'd|Z')], 'curves': {}}
            elif n.name == 'AnimationCurve':
                kt, kv = n.find('KeyTime'), n.find('KeyValueFloat')
                curves[n.props[0]] = (np.asarray(kt.props[0], np.int64) / TICKS, np.asarray(kv.props[0], float))
        for c in conns.all('C'):
            kind, child, parent = c.props[0], c.props[1], c.props[2]
            if kind == 'OO' and child in self.models and parent in self.models:
                self.models[child]['parent'] = parent
            elif kind == 'OP' and child in curves and parent in curvenodes:
                curvenodes[parent]['curves'][c.props[3]] = curves[child]
            elif kind == 'OP' and child in curvenodes and parent in self.models:
                prop = c.props[3]
                key = {'Lcl Translation': 'T', 'Lcl Rotation': 'R', 'Lcl Scaling': 'S'}.get(prop)
                if key:
                    self.models[parent]['anim'][key] = curvenodes[child]
        self.byname = {m['name']: k for k, m in self.models.items()}
        ends = [t[-1] for cn in curvenodes.values() for t, _ in cn['curves'].values() if len(t)]
        self.duration = max(ends) if ends else 0.0

    def channel(self, m, key, times):
        """(frames, 3) values of a bone's T / R / S at times (s), linear between keys, held outside."""
        rest = m[key]
        cn = m['anim'].get(key)
        out = np.tile(rest, (len(times), 1))
        if cn is None:
            return out
        for i, ax in enumerate(('d|X', 'd|Y', 'd|Z')):
            if ax in cn['curves']:
                t, v = cn['curves'][ax]
                out[:, i] = np.interp(times, t, v) if len(t) > 1 else v[0]
            else:
                out[:, i] = cn['default'][i]
        return out

    def world(self, fps=30.0, t0=0.0, t1=None):
        """World positions of every bone, {name: (frames, 3)} in the file's units (Mixamo: cm), and the times."""
        t1 = self.duration if t1 is None else t1
        times = np.arange(t0, t1 + 1e-9, 1.0 / fps)
        mats = {}

        def get(k):
            if k in mats:
                return mats[k]
            m = self.models[k]
            T = self.channel(m, 'T', times)
            R = euler(self.channel(m, 'R', times), m['order'])
            S = self.channel(m, 'S', times)
            pre = euler(m['pre'][None, :], 0)[0]
            post = euler(m['post'][None, :], 0)[0]
            L = np.zeros((len(times), 4, 4))
            L[:, :3, :3] = pre[None] @ R @ np.linalg.inv(post)[None] * S[:, None, :]
            L[:, :3, 3] = T
            L[:, 3, 3] = 1
            mats[k] = L if m['parent'] is None else get(m['parent']) @ L
            return mats[k]

        return {m['name']: get(k)[:, :3, 3] for k, m in self.models.items()}, times


if __name__ == '__main__':
    sk = Skeleton(sys.argv[1])
    print(f'FBX {sk.version}, {len(sk.models)} bones, {sk.duration:.2f} s')
    W, times = sk.world(30.0)
    for k, m in sk.models.items():
        par = sk.models[m['parent']]['name'] if m['parent'] in sk.models else '-'
        print(f"  {m['name']:<22} ← {par:<18} anim {''.join(m['anim'])} pre {m['pre'].round(1)} f0 {W[m['name']][0].round(1)}")
