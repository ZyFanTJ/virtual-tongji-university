"""Bake the Youyuan 2 sign atlas. The building generator supplies the shop list."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

stores = json.load(sys.stdin)
fonts = ["C:/Windows/Fonts/msyhbd.ttc", "/System/Library/Fonts/PingFang.ttc",
         "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"]
font = next((path for path in fonts if Path(path).is_file()), None)
if not font:
    raise RuntimeError("需要微软雅黑、苹方或 Noto Sans CJK 字体生成中文招牌")

w, h = 768, 112
atlas = Image.new("RGB", (w, h * len(stores)))
draw = ImageDraw.Draw(atlas)
for i, (name, color, _, kind) in enumerate(stores):
    y = i * h
    draw.rectangle((0, y, w - 1, y + h - 1), fill=color)
    title = {"coffee": "luckin coffee   瑞幸咖啡", "pancakes": "杂 粮 煎 饼"}.get(kind, name)
    face = ImageFont.truetype(font, 47 if kind == "coffee" else 61)
    ink = "#642f25" if kind == "photo" else "#f4f2e6"
    if kind == "telecom":
        draw.rectangle((0, y, 166, y + h - 1), fill="#dedddd")
        draw.text((84, y + 54), "照明", font=ImageFont.truetype(font, 52), anchor="mm", fill="#374879")
    cx = 463 if kind == "telecom" else w // 2
    draw.text((cx + 2, y + 57), title, font=face, anchor="mm", fill="#50504e")
    draw.text((cx, y + 54), title, font=face, anchor="mm", fill=ink)
    draw.line((6, y + h - 5, w - 7, y + h - 5), fill="#b5b0a2", width=2)
atlas.save(sys.argv[1], optimize=True)
