"""Ferro (1.3): packs the steel (ambientCG, CC0) for the app (D142).

    python -I scripts/build-ferro-tex.py

From the git-ignored local-media/ferro-src/ writes to src/assets/ferro/ (RGB, linear, JPEG without colour subsampling):
  plates-n.jpg   the riveted sheets on the walls: R, G the OpenGL normal's x and y, B roughness
  plates-a.jpg   grey: how light they are, their ambient occlusion in it
  steel-n.jpg    pitted, scratched steel (ribs, the machine): the same packing, its relief doubled
  grain-n.jpg    the fine grain of satin metal, for the liquid: the relief of its height, B roughness, stretched to use the whole range
Credits in ASSETS.md.
"""
import os

import numpy as np
from PIL import Image, ImageFile

Image.MAX_IMAGE_PIXELS = None
ImageFile.MAXBLOCK = 1 << 25
SRC, OUT = os.path.join('local-media', 'ferro-src'), os.path.join('src', 'assets', 'ferro')
os.makedirs(OUT, exist_ok=True)


def load(m, kind, size, mode='RGB'):
    return np.asarray(Image.open(os.path.join(SRC, m, f'{m}_4K-JPG_{kind}.jpg')).convert(mode).resize((size, size), Image.LANCZOS)).astype(np.float32) / 255


def save(name, a, q):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, name), quality=q, subsampling=0, optimize=True)
    print(name, f'{os.path.getsize(os.path.join(OUT, name)) / 1e6:.2f} MB')


def stretch(a, lo=0.5, hi=99.5):
    x, y = np.percentile(a, [lo, hi])
    return np.clip((a - x) / (y - x), 0, 1)


n, r = load('MetalPlates014', 'NormalGL', 2048), load('MetalPlates014', 'Roughness', 2048, 'L')
save('plates-n.jpg', np.dstack([n[..., 0], n[..., 1], r]), 86)
c, ao = load('MetalPlates014', 'Color', 1024, 'L'), load('MetalPlates014', 'AmbientOcclusion', 1024, 'L')
save('plates-a.jpg', stretch(c, 0.2, 99.8) * 0.75 + 0.25 * ao, 86)
n, r = load('Metal046A', 'NormalGL', 2048), load('Metal046A', 'Roughness', 2048, 'L')
xy = n[..., :2] * 2 - 1
xy -= xy.mean((0, 1))
save('steel-n.jpg', np.dstack([xy[..., 0] + 0.5, xy[..., 1] + 0.5, stretch(r)]), 86)
h, r = load('Metal063', 'Displacement', 1024, 'L'), load('Metal063', 'Roughness', 1024, 'L')
gx, gy = np.roll(h, -1, 1) - np.roll(h, 1, 1), np.roll(h, 1, 0) - np.roll(h, -1, 0)
k = 0.16 / max(gx.std(), gy.std())
save('grain-n.jpg', np.dstack([0.5 - gx * k, 0.5 - gy * k, stretch(r)]), 88)
