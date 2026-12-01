from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import json, sys
labels=json.load(sys.stdin)
im=Image.new('RGB',(512,64*len(labels)), '#315a52')
draw=ImageDraw.Draw(im)
font=ImageFont.truetype('msyhbd.ttc',39)
for i,label in enumerate(labels):
    cy=64*i+32
    draw.rectangle((0,64*i,511,64*i+3),fill='#d9bc82')
    draw.text((256,cy),label,font=font,fill='#fffbeb',anchor="mm")
im.save(Path(__file__).resolve().parents[1]/'public/campus/textures/indoor-signs.png')
