from pathlib import Path
import json
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

out = Path(__file__).resolve().parents[1] / 'public/campus/textures'
rng = np.random.default_rng(32)
size = 384
grain = rng.normal(0, 7.4, (size, size))
for spacing, strength in [(48, 3.2), (12, 2.0)]:
    noise = rng.normal(0, strength, (size // spacing, size // spacing))
    # Interpolation wraps across the image edges so adjacent tiles line up.
    coords = np.arange(size) / spacing
    ix = coords.astype(int)
    frac = coords - ix
    xnoise = noise[:, ix] * (1-frac) + noise[:, (ix+1) % len(noise)] * frac
    grain += xnoise[ix] * (1-frac[:, None]) + xnoise[(ix+1) % len(noise)] * frac[:, None]
sand = np.clip(np.array([201, 178, 135]) + grain[:, :, None], 0, 255).astype('uint8')
Image.fromarray(sand).save(out / 'fitness-sand.jpg', quality=83)

names = json.load(sys.stdin)
row = 192
im = Image.new('RGB', (768, row*len(names)), '#246056')
draw = ImageDraw.Draw(im)
title = ImageFont.truetype('msyhbd.ttc', 80)
latin = ImageFont.truetype('arialbd.ttf', 28)
for i, (name, roman) in enumerate(names):
    y = i * row
    draw.rounded_rectangle((8, y+8, 759, y+row-9), radius=12, outline='#eeeed8', width=4)
    heading = title if draw.textlength(name, font=title) < 715 else ImageFont.truetype('msyhbd.ttc', 50)
    subtitle = latin if roman.isascii() else ImageFont.truetype('msyhbd.ttc', 29)
    draw.text((384, y+69), name, font=heading, fill='#fff9e6', anchor='mm')
    draw.text((384, y+146), roman, font=subtitle, fill='#dce7cf', anchor='mm')
im.save(out / 'road-names.png', optimize=True)
