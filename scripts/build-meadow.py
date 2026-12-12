"""Meadow (1.3): builds each place's assets from its source photo (D119).

    python -I scripts/build-meadow.py <id> <source.jpg> --field-top 0.30 [--ramp 0.04] [--width 3840] [--quality 86]

Writes src/assets/meadow/<id>.jpg (the photo, at most --width wide) and <id>-h.png (half that size, RGB; no alpha,
so nothing in the browser premultiplies it):
  R  height: how far up the grass a pixel sits. Flower heads and lit blade tips are high, the dark gaps between them
     low (a high-pass of brightness, plus how bright and saturated: petals). The warp moves high pixels more, so tips
     sway and flowers bob while the ground beneath barely moves.
  G  field: 1 on the meadow, 0 on sky, trees and hedges above --field-top (image y, 0 = top), with a soft --ramp.
     (Telling sky by its colour was tried: it took white and pale blue flowers with it.)
Sources live in local-media/meadow-src (git-ignored); credits in ASSETS.md.
"""
import argparse
import os

import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument('id')
ap.add_argument('src')
ap.add_argument('--field-top', type=float, default=0.0)
ap.add_argument('--ramp', type=float, default=0.04)
ap.add_argument('--width', type=int, default=3840)
ap.add_argument('--quality', type=int, default=86)
a = ap.parse_args()

out = os.path.join('src', 'assets', 'meadow')
os.makedirs(out, exist_ok=True)
im = ImageOps.exif_transpose(Image.open(a.src)).convert('RGB')
if im.width > a.width:
    im = im.resize((a.width, round(im.height * a.width / im.width)), Image.LANCZOS)
im.save(os.path.join(out, f'{a.id}.jpg'), quality=a.quality, optimize=True, progressive=True)

hw = im.width // 2
small = np.asarray(im.resize((hw, round(im.height * hw / im.width)), Image.LANCZOS)).astype(np.float32) / 255.0
r, g, b = small[..., 0], small[..., 1], small[..., 2]
lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
mx, mn = small.max(axis=2), small.min(axis=2)
sat = (mx - mn) / np.maximum(mx, 1e-3)
# High-pass brightness: what stands up out of the shade.
hp = lum - ndimage.gaussian_filter(lum, 4.0)
hp = hp / (np.percentile(np.abs(hp), 98) + 1e-4)
# Petals: bright and saturated, or bright and white.
petal = np.clip((mx - 0.45) * 2.5, 0, 1) * np.clip(np.maximum(sat - 0.35, 0) * 2.5 + np.clip((mn - 0.6) * 3, 0, 1), 0, 1)
h = np.clip(0.5 + 0.45 * hp + 0.5 * petal, 0, 1)
h = ndimage.gaussian_filter(h, 0.7)
# Field mask: below the field line.
H = h.shape[0]
y = (np.arange(H) / H)[:, None]
field = np.clip((y - a.field_top) / max(a.ramp, 1e-3) + 0.5, 0, 1) * np.ones_like(h)
field = ndimage.gaussian_filter(field, 2.0)
la = np.stack([np.clip(h * 255, 0, 255), np.clip(field * 255, 0, 255), np.zeros_like(h)], axis=-1).astype(np.uint8)
Image.fromarray(la, 'RGB').save(os.path.join(out, f'{a.id}-h.png'), optimize=True)
for f in (f'{a.id}.jpg', f'{a.id}-h.png'):
    print(f, f'{os.path.getsize(os.path.join(out, f)) / 1e6:.2f} MB')
print('size', im.size)
