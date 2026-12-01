from PIL import Image,ImageDraw
from pathlib import Path
# One court and its run-off space. UVs tile this same court exactly at each pair of baskets.
w,h=768,1368
im=Image.new('RGB',(w,h),'#779487')
d=ImageDraw.Draw(im)
def uv(x,z):return (round((x+9.55)*w/19.1),round((z+17.1)*h/34.2))
def rect(x,z,X,Z,**kw):d.rectangle([uv(x,z),uv(X,Z)],**kw)
def ring(x,z,r,color):d.ellipse([uv(x-r,z-r),uv(x+r,z+r)],outline=color,width=4)
white='#f0ede0'
rect(-7.5,-14,7.5,14,fill='#648980',outline=white,width=5)
d.line([uv(-7.5,0),uv(7.5,0)],fill=white,width=4)
ring(0,0,1.8,white)
import math
for s in [-1,1]:
    z=14*s
    rect(-2.45,min(z,z-5.8*s),2.45,max(z,z-5.8*s),fill='#9a8067',outline=white,width=4)
    ring(0,z-5.8*s,1.8,white)
    def arc(r,edge):
        a=math.acos(edge/r)
        return [uv(r*math.cos(a+(math.pi-2*a)*i/110),z-1.575*s-s*r*math.sin(a+(math.pi-2*a)*i/110)) for i in range(111)]
    line=arc(6.75,6.60)
    d.line([uv(6.60,z),*line,uv(-6.60,z)],fill=white,width=4)
    d.line(arc(1.25,1.25),fill=white,width=4)
im.save(Path(__file__).resolve().parents[1]/'public/campus/textures/basketball-court.png',optimize=True)
