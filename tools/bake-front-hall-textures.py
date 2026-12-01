"""Shared, metre-scaled finishes for the two buildings beside the entrance plaza."""
from pathlib import Path
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFont

out = Path(__file__).resolve().parents[1] / "public/campus/textures"


def save(name, values):
    image = Image.fromarray(np.uint8(np.clip(values, 0, 255)))
    image.save(out / name, quality=91, subsampling=0, optimize=True)


def ceramic(w, h, metres_w, metres_h):
    rng = np.random.default_rng(263925946)
    yy, xx = np.mgrid[:h, :w]
    rows, cols = round(metres_h / .115), round(metres_w / .50)
    v = (yy + .5) * rows / h
    u = (xx + .5) * cols / w + (v.astype(int) % 2) * .5
    stones = rng.normal(0, 2.7, (rows, cols))
    value = stones[v.astype(int) % rows, u.astype(int) % cols]
    value -= 26 * np.exp(-((v % 1 - .055) / .092) ** 2)
    value += 11 * np.exp(-((v % 1 - .20) / .09) ** 2)
    value -= 14 * np.exp(-((u % 1 - .015) / .028) ** 2)
    value += rng.normal(0, 1.9, (h, w))
    return np.array([186, 187, 180]) + value[:, :, None]


save("front-hall-ceramic.jpg", ceramic(512, 512, 4, 3.68))

# One pair of alternating pressed-metal panels. The geometry supplies the separators.
y, x = np.mgrid[:256, :512]
slope = np.where(x < 256, x, 511 - x)
rib = 9 * np.sin((y - slope * .88) * np.pi / 3.2) + np.where(x < 256, 2, -2)
save("front-hall-frieze.jpg", np.array([194, 195, 190]) + rib[:, :, None])

# One uninterrupted reflection across each curtain wall. Keep it subdued so the
# external blades, room divisions and the actual mullions catch the daylight.
rng = np.random.default_rng(135405204)
y, x = np.mgrid[:512, :1024]
u, v = x / 1024, y / 512
noise = Image.fromarray(rng.integers(0, 256, (14, 32), dtype=np.uint8))
haze = np.asarray(noise.resize((1024, 512), Image.Resampling.BICUBIC)) / 255
sky = (1 - v) * .69 + .20 * haze
glass = np.array([38, 60, 69]) + sky[:, :, None] * np.array([63, 75, 84])
horizon = .76 + .055 * np.sin(8 * u + 1) + .033 * np.sin(35 * u) + .033 * haze
silhouette = np.clip((v - horizon) * 70, 0, 1)
glass -= silhouette[:, :, None] * np.array([14, 19, 19])
for i in range(32):
    # Neighbouring panes tilt by slightly different amounts in their frames.
    glass[:, i * 32:(i + 1) * 32] += rng.uniform(-4, 4)
save("front-hall-glazing.jpg", glass)

# The entire face is opaque ceramic, including the relief lettering and its shadow.
w, h = 512, 1152
blade = Image.fromarray(np.uint8(np.clip(ceramic(w, h, 8.61, 19.2) * .92, 0, 255)))
font_dir = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"
face = ImageFont.truetype(str(font_dir / "simkai.ttf"), 65)
draw = ImageDraw.Draw(blade)
for i, char in enumerate("同德楼"):
    cx, cy = 318, 202 + 91 * i
    draw.text((cx + 2, cy + 3), char, font=face, anchor="mm", fill="#555852", stroke_width=1)
    draw.text((cx - 1, cy - 1), char, font=face, anchor="mm", fill="#e3e1d3", stroke_width=1)
    draw.text((cx, cy), char, font=face, anchor="mm", fill="#c6c6bc")
blade.resize((384, 864), Image.Resampling.LANCZOS).save(
    out / "tongde-name-wall.jpg", quality=83, subsampling=0, optimize=True)
