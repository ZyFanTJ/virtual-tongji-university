"""Seamless brick, ceramic roof and aggregate bands from the clinic street view."""
from pathlib import Path
import numpy as np
from PIL import Image

out = Path(__file__).resolve().parents[1] / "public/campus/textures"
rng = np.random.default_rng(21227)


def save(name, pixels):
    Image.fromarray(np.uint8(np.clip(pixels, 0, 255))).save(out / name, quality=86, optimize=True)


y, x = np.mgrid[:384, :512]
row = y // 16
palette = np.array([[130, 89, 76], [150, 100, 82], [113, 83, 76],
                    [146, 111, 96], [157, 121, 103], [124, 92, 82]])
# Ten stretchers per repeat, with the half-bond wrapping at the tile edge.
u = (x * 10 / 512 + (row % 2) / 2) % 1
col = ((x * 10 / 512 + (row % 2) / 2).astype(int)) % 10
colors = palette[rng.integers(0, len(palette), (24, 10))[row, col]].astype(float)
grout = (y % 16 < 1.5) | (u < .033)
colors[grout] = [151, 136, 123]
save("clinic-brick.jpg", colors + rng.normal(0, 8, (384, 512, 1)))

y, x = np.mgrid[:256, :384]
pan = (x % 32) / 32
v = 12 * np.cos(2*np.pi*(pan-.16)) - 16*np.exp(-((pan-.08)/.07)**2)
v -= 23*np.exp(-(((y % 64)-61)/3.2)**2)
save("clinic-roof.jpg", np.array([155, 91, 84]) + v[:,:,None] + rng.normal(0, 3, (256,384,1)))

y, x = np.mgrid[:48, :512]
band = np.full((48,512,3), [192,183,166], dtype=float)
for _ in range(240):
    cx, cy, size = rng.uniform(0,512), rng.uniform(6,42), rng.uniform(.6,3.7)
    dots = ((x-cx)/size)**2 + ((y-cy)/(size*.70))**2 < 1
    band[dots] -= rng.uniform(25,83)
save("clinic-aggregate.jpg", band + rng.normal(0, 3, (48,512,1)))
