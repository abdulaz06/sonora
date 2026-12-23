"""Oculus plan (1.3): grades the blockout stills (linear light from blockout.mjs) the way the style's finish should.

    python scripts/oculus/develop.py [--raw verify/oculus-plan/raw] [--out verify/oculus-plan]

A filmic curve with a tight highlight shoulder, bloom and a little halation on the brightest sources only, a light grain.
Prints how much of each frame is truly black and how much is clipped.
"""
import argparse, glob, json, os, re
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom

ap = argparse.ArgumentParser()
ap.add_argument('--raw', default='verify/oculus-plan/raw'); ap.add_argument('--out', default='verify/oculus-plan')
ap.add_argument('--only', default=''); ap.add_argument('--ev', type=float, default=0.0)
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
rng = np.random.default_rng(3)
stats = {}


def curve(x):
    """Toe that keeps black black, straight middle, shoulder that never quite reaches white."""
    x = np.maximum(x, 0)
    toe = x * x / (x + 0.03)
    y = toe * (1 + toe / 14.0) / (1 + toe * 0.95)
    return np.clip(y, 0, 1)


for f in sorted(glob.glob(os.path.join(a.raw, '*.f32'))):
    name, w, h = re.match(r'(.+)-(\d+)x(\d+)$', os.path.basename(f)[:-4]).groups()
    if a.only and not any(name.startswith(o) for o in a.only.split(',')):
        continue
    w, h = int(w), int(h)
    d = np.fromfile(f, np.float32).reshape(h, w, 4)[::-1]
    lum = d[..., 0] / np.maximum(d[..., 3], 1) * 2.0 ** (a.ev + json.load(open(os.path.join(a.raw, name + '.json')))['ev'])
    # Bloom: what is brighter than the wall in full sun, spread over a few sizes; halation: a warm fringe.
    hot = np.minimum(np.maximum(lum - 2.2, 0), 8)
    s = h / 1080
    small = zoom(hot, 0.25, order=1)
    bl = sum(k * gaussian_filter(small, r * s / 4) for r, k in ((6, 0.10), (24, 0.05), (90, 0.03)))
    ha = gaussian_filter(small, 12 * s / 4) * 0.035
    up = lambda q: zoom(q, (h / q.shape[0], w / q.shape[1]), order=1)
    bl, ha = up(bl), up(ha)
    rgb = np.stack([lum + bl + ha, lum + bl + ha * 0.35, lum + bl], -1) * np.array([1.0, 0.985, 0.955])
    y, x = np.mgrid[0:h, 0:w]
    r2 = (((x / w - 0.5) * 2) ** 2 + ((y / h - 0.5) * 2) ** 2)
    rgb *= (1 - 0.13 * r2)[..., None]
    out = curve(rgb) ** (1 / 2.2)
    g = gaussian_filter(rng.standard_normal((h, w)), 0.6) * 1.7
    m = out.mean(-1)
    out = out + (g * 0.010 * (0.3 + 1.6 * m * (1 - m)))[..., None]
    im = (np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(im).save(os.path.join(a.out, f'{name}.jpg'), quality=92)
    v = im.max(-1)
    lit = np.percentile(lum, 98); dark = np.percentile(lum, 20)
    stats[name] = {'black': round(float(np.mean(v < 16)) * 100), 'clipped': round(float(np.mean(v >= 250)) * 100, 1), 'ratio': round(float(lit / max(dark, 1e-5)))}
    print(f'{name}: black (<16/255) {np.mean(v < 16) * 100:.0f}%  clipped (>=250) {np.mean(v >= 250) * 100:.1f}%  key:shadow {lit / max(dark, 1e-5):.0f}:1')
old = json.load(open(os.path.join(a.out, 'stats.json'))) if os.path.exists(os.path.join(a.out, 'stats.json')) else {}
json.dump({**old, **stats}, open(os.path.join(a.out, 'stats.json'), 'w'), indent=1)
