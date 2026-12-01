"""Make repeating close-up surface maps for the entrance walks and the sports fences."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

textures=Path(__file__).resolve().parents[1]/'public/campus/textures'
rng=np.random.default_rng(271)
size=512
y,x=np.mgrid[:size,:size]
dist=np.full((size,size),1000.0)
second=dist.copy()
shade=np.zeros_like(dist)
for py in np.arange(0,size,19):
    for px in np.arange(0,size,19):
        cx=(px+rng.uniform(-7,7))%size;cy=(py+rng.uniform(-7,7))%size
        ys=np.arange(int(cy)-27,int(cy)+28);xs=np.arange(int(cx)-27,int(cx)+28)
        loc=np.ix_(ys%size,xs%size)
        dx,dy=np.meshgrid(xs-cx,ys-cy)
        value=np.sqrt((dx*rng.uniform(.80,1.12))**2+(dy*rng.uniform(.86,1.22))**2)
        first=dist[loc];near=value<first
        second[loc]=np.minimum(second[loc],np.maximum(first,value))
        dist[loc]=np.minimum(first,value)
        shade[loc]=np.where(near,rng.uniform(-28,27),shade[loc])
edge=np.clip((second-dist)/3,0,1)
v=109+edge*(39+shade)-dist*.32+rng.normal(0,3,(size,size))
Image.fromarray(np.uint8(np.clip(np.stack([v*1.04,v*1.015,v*.96],axis=2),0,255))).save(textures/'gate-pebbles.jpg',quality=85)
im=Image.new('RGBA',(128,128),(65,79,75,0));d=ImageDraw.Draw(im)
for sign in [-1,1]:
    for k in range(-9,10):
        x=k*32
        d.line((x,0,x+sign*128,128),fill=(113,128,120,255),width=3)
        d.line((x+1,0,x+1+sign*128,128),fill=(62,77,70,255),width=1)
im.save(textures/'track-mesh.png',optimize=True)
