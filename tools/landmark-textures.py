"""Small, reproducible surface textures for the clinic and south entrance."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math
import numpy as np

root = Path(__file__).resolve().parents[1] / 'public/campus/textures'
fonts = Path('C:/Windows/Fonts')
def lettering(draw, text, center, size, color, font='simkai.ttf'):
    draw.text(center, text, fill=color, font=ImageFont.truetype(str(fonts/font),size),anchor='mm')

# The direct site photograph shows a buff inscription panel cut into ochre rock.
rng=np.random.default_rng(72)
def granite(w,h,colors,scale):
    def noise(x,y):
        tiny=Image.fromarray(rng.integers(0,256,(y,x),dtype=np.uint8))
        return (np.asarray(tiny.resize((w,h),Image.Resampling.BICUBIC)).astype(float)-128)/55
    yy,xx=np.mgrid[:h,:w]
    v=noise(9,7)*11+noise(36,28)*7+noise(120,95)*4+rng.normal(0,5,(h,w))
    seam=np.maximum(0,1-np.abs(np.sin(xx*.009+yy*.014+noise(5,4)*1.6))*14)*23
    return Image.fromarray(np.stack([base+scale*(v-seam) for base in colors],axis=-1).clip(0,255).astype('uint8'))
granite(512,512,[164,117,77],1).save(root/'gate-boulder.jpg',quality=84)
stone=granite(1024,260,[217,184,140],.47)
d=ImageDraw.Draw(stone)
d.line([(0,258),(0,0),(1023,0)],fill='#70533b',width=11)
d.line([(1023,0),(1023,259),(0,259)],fill='#ead4ad',width=7)
for i,ch in enumerate('同济大学'):
    lettering(d,ch,(144+i*248,132+[3,-4,2,0][i]),198,'#522e29')
stone.save(root/'gate-inscription.jpg',quality=88)

flag=Image.new('RGB',(600,400),'#df1924'); d=ImageDraw.Draw(flag)
def star(cx,cy,r,angle):
    points=[]
    for i in range(10):
        a=angle+i*math.pi/5
        radius=r if i%2==0 else .382*r
        points.append((cx+math.cos(a)*radius,cy+math.sin(a)*radius))
    d.polygon(points,fill='#ffdd42')
star(100,100,60,-math.pi/2)
for x,y in [(200,40),(240,80),(240,140),(200,180)]:
    star(x,y,20,math.atan2(100-y,100-x))
flag.save(root/'flag-national.png')
flag=Image.new('RGB',(600,400),'#f4f2e9'); d=ImageDraw.Draw(flag)
lettering(d,'同济大学',(300,177),98,'#234b85')
d.text((300,253),'TONGJI UNIVERSITY',font=ImageFont.truetype(str(fonts/'arial.ttf'),30),anchor='mm',fill='#234b85')
flag.save(root/'flag-tongji.png')

sign=Image.new('RGB',(512,100),'#f3f0e3');d=ImageDraw.Draw(sign)
d.rectangle((32,34,87,52),fill='#bc2936'); d.rectangle((50,16,69,71),fill='#bc2936')
lettering(d,'校 医 院',(290,49),59,'#504c46','msyhbd.ttc')
sign.save(root/'clinic-sign.png')
