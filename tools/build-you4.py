"""Add the photograph-guided plaza frontage to the original Youyuan 4 GLB."""
import json
import math
import struct
from pathlib import Path
from copy import deepcopy

import numpy as np
from PIL import Image, ImageDraw, ImageFont

CAMPUS = Path(__file__).resolve().parents[1] / "public" / "campus"
MODEL = CAMPUS / "buildings" / "way-266165630.glb"
raw = MODEL.read_bytes()
end = 20 + struct.unpack_from("<I", raw, 12)[0]
g = json.loads(raw[20:end])
base = g.setdefault("extras", {}).setdefault("you4Source", {
    "length": g["buffers"][0]["byteLength"],
    "primitives": len(g["meshes"][0]["primitives"]),
    **{k: len(g[k]) for k in ("materials", "textures", "images", "bufferViews", "accessors")}
})
for k in ("materials", "textures", "images", "bufferViews", "accessors"):
    del g[k][base[k]:]
primitives = g["meshes"][0]["primitives"]
del primitives[base["primitives"]:]
source_primitives = g["extras"].setdefault("originalYou4Primitives", deepcopy(primitives))
primitives[:] = deepcopy(source_primitives)
binary = bytearray(raw[end+8:end+8+base["length"]])

# Left to right when viewed from the plaza.
front_shops = [
    ("打印店", "#41414a"), ("王子理发", "#657078"), ("隆江猪脚饭", "#922e36"),
    ("零食多杂货铺", "#5b7553"), ("热火功夫", "#9a4b3e"), ("飞牛便利店", "#476758"),
    ("水果店", "#657c47"), ("蛮小犊粉面馆", "#787675"), ("天然果汁吧", "#6b7761"),
]
shops = front_shops + [("乐惠", "#ae3738")]
shelf_row = len(shops)
atlas = Image.new("RGB", (1024, 128*(shelf_row+1)), "#515956")
draw = ImageDraw.Draw(atlas)
font = ImageFont.truetype("C:/Windows/Fonts/msyhbd.ttc", 80)
for row, (name, color) in enumerate(shops):
    y = row*128
    draw.rectangle((0,y,1023,y+127), fill=color)
    draw.line((0,y+124,1023,y+124), fill="#cec6af", width=3)
    draw.text((509,y+66), name, fill="#323630", anchor="mm", font=font)
    draw.text((506,y+62), name, fill="#f0e9da", anchor="mm", font=font)
    if row == len(front_shops):
        for x in (100,145,188,835,879,925):
            for dy in (32,61,90): draw.ellipse((x,y+dy,x+5,y+dy+5), fill="#dfad8f")
shelf_y = 128*shelf_row
draw.rectangle((0,shelf_y,1023,shelf_y+127),fill="#35403c")
for row in range(3):
    for i in range(43):
        x=i*24+3; y=shelf_y+5+row*40
        draw.rectangle((x,y+6+(i%4)*2,x+15,y+31),fill=["#b58e51","#8eab78","#ae5640","#c2b391","#678993"][(i*7+row)%5])
    draw.rectangle((0,shelf_y+37+row*40,1023,shelf_y+40+row*40),fill="#c3b39d")
texture = "you4-shopfronts.png"
atlas.save(CAMPUS / "textures" / texture, optimize=True)
tex = len(g["textures"])
g["textures"].append({"source":len(g["images"])})
g["images"].append({"uri":"../textures/"+texture})

palette = {"stucco":"ebeae5","trim":"d8dbd7","glass":"6a8085","recess":"49524e","rail":"434d4e",
           "stone":"b1a69a","wood":"92765b","green":"768554","red":"90534b","atlas":"ffffff"}
palette.update(tile="d8cbb7", cream="f2e6cf", amber="dfa555", blue="6189a4", paper="f3efdf", charcoal="394546")
interiors = {8: "print", 3: "grocery", 1: "noodles"}
groups = {}
for name, color in palette.items():
    srgb = [int(color[i:i+2],16)/255 for i in (0,2,4)]
    pbr = {"baseColorFactor":[*((v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4) for v in srgb),1],
           "metallicFactor":0,"roughnessFactor":.88}
    if name == "atlas": pbr["baseColorTexture"]={"index":tex}
    groups[name] = (len(g["materials"]), [], [], [], [])
    g["materials"].append({"name":"You4 "+name, "pbrMetallicRoughness":pbr})

# Along the long facade u increases southeast. v points outward toward Qiuguyuan.
angle = math.atan2(.52,.854)
c,s = math.cos(angle),math.sin(angle)
def world(u,y,v): return [c*u+s*v,y,s*u-c*v]

def quad(mat, corners, uv=None):
    _,pos,norm,uvs,idx = groups[mat]
    points = [world(*p) for p in corners]
    n = np.cross(np.subtract(points[1],points[0]),np.subtract(points[2],points[0]))
    n = (n/np.linalg.norm(n)).tolist()
    off = len(pos)
    pos.extend(points); norm.extend([n]*4)
    uvs.extend(uv or [(0,1),(1,1),(1,0),(0,0)])
    idx.extend(off+i for i in (0,1,2,0,2,3))

def box(mat,u,y,v,w,h,d):
    a,b=u-w/2,u+w/2; l,r=v-d/2,v+d/2; t=y+h
    # Local axes are reflected in world space.
    quad(mat,[(b,y,r),(a,y,r),(a,t,r),(b,t,r)])
    quad(mat,[(a,y,l),(b,y,l),(b,t,l),(a,t,l)])
    quad(mat,[(a,y,r),(a,y,l),(a,t,l),(a,t,r)])
    quad(mat,[(b,y,l),(b,y,r),(b,t,r),(b,t,l)])
    quad(mat,[(a,t,l),(b,t,l),(b,t,r),(a,t,r)])
    quad(mat,[(a,y,r),(b,y,r),(b,y,l),(a,y,l)])

def panel(row, left, right, y, h):
    a,b=left,right
    top=(row*128+2)/atlas.height
    bottom=((row+1)*128-2)/atlas.height
    quad("atlas",[(a[0],y,a[1]),(b[0],y,b[1]),(b[0],y+h,b[1]),(a[0],y+h,a[1])],
         [(.002,bottom),(.998,bottom),(.998,top),(.002,top)])

# Ground-floor glazing, recessed door panels, signs and shop displays.
for i in range(9):
    u=-21.8+i*5.36
    if i not in interiors:
        box("recess",u,.10,9.42,5.32,3.22,.22)
        for j in range(4):
            x=u+(j-1.5)*1.25
            box("glass" if j!=2 else "recess",x,.16,9.56,1.19,2.36,.06)
            box("rail",x-.60,.14,9.62,.055,2.46,.09)
        box("rail",u,2.06,9.62,5.05,.055,.08)
    else:
        # The sliding leaf is animated at runtime. Leave a true 1.70 m doorway.
        for off,width in [(-1.74,1.78),(1.74,1.78)]:
            box("glass",u+off,.14,9.57,width,2.39,.10)
            box("rail",u+off,.91,9.65,width,.06,.05)
        box("rail",u,2.49,9.58,5.29,.12,.2)
        box("tile",u,.06,5.80,5.18,.08,7.48)
        box("cream",u,3.01,5.80,5.24,.17,7.54)
        box("cream",u,.06,2.06,5.24,3.10,.16)
        for side in [-1,1]:
            box("cream",u+side*2.56,.06,5.79,.13,3.10,7.54)
        for v in [4.5,7.3]: box("paper",u,2.92,v,1.45,.08,.38)
        box("wood",u,.14,4.04,2.34,.93,.66)
        box("paper",u,1.07,4.04,2.45,.09,.74)
        box("charcoal",u-.61,1.16,4.03,.43,.32,.10)
        if interiors[i]=="print":
            for v in [5.6,7.2]:
                box("charcoal",u+1.83,.14,v,.93,.14,1.10)
                box("trim",u+1.83,.28,v,.90,.79,1.05)
                box("charcoal",u+1.83,1.07,v,.83,.16,.98)
                box("paper",u+1.81,.79,v+.54,.66,.065,.19)
            for j in range(4):box("paper",u+1.75,.14+j*.15,3.06,.52,.13,.68)
        elif interiors[i]=="grocery":
            for side in [-1,1]:
                for h in [.24,.87,1.50]:
                    box("wood",u+side*2.04,h,6.42,.68,.09,3.95)
                    for j in range(12):
                        box(["red","green","amber","blue"][j%4],u+side*2.04,h+.09,4.65+j*.31,.40,.24+(j%3)*.055,.20)
        else:
            for v in [5.75,7.72]:
                box("wood",u+1.63,.83,v,1.18,.095,.77)
                box("rail",u+1.63,.14,v,.17,.69,.18)
                for off in [-.62,.62]:box("red",u+1.63,.14,v+off,.47,.42,.42)
                box("paper",u+1.64,.93,v,.29,.10,.27)
            box("rail",u+1.75,.14,2.78,1.14,1.05,.73)
    box("stone",u-2.60,.08,9.59,.21,3.17,.32)
    box(["rail","rail","stone","green","red","trim","rail","green","stone"][i],u,2.58,9.72,5.28,.68,.26)
    panel(len(front_shops)-1-i,(u+2.58,9.86),(u-2.58,9.86),2.60,.64)
    if i in (0,2,5):
        box("wood",u+.94,.1,9.96,1.38,.80,.54)
        panel(shelf_row,(u+1.60,10.24),(u+.28,10.24),.23,.56)
    box("trim",u,3.26,9.58,5.38,.18,.88)

# The red Lehui board turns onto the northwest end, to the right in the photo.
box("recess",-25.08,.08,2.05,.46,3.17,10.25)
for j in range(7):
    v=-2.15+j*1.37
    box("glass",-25.36,.17,v,.08,2.36,1.29)
    box("rail",-25.41,.15,v-.66,.09,2.42,.052)
box("red",-25.43,2.58,2.05,.21,.71,10.25)
panel(len(front_shops),(-25.55,7.13),(-25.55,-3.03),2.60,.67)
box("trim",-25.21,3.28,2.05,.89,.17,10.42)

# A projecting balcony for each room stack. Thin rails are batched by finish.
for level in range(1,7):
    y=3.36+(level-1)*3.27
    for i in range(7):
        u=-20.5+i*6.82
        box("stucco",u,y,9.25,6.73,3.24,.35)
        box("trim",u,y+.45,9.46,3.87,2.46,.10)
        box("glass",u,y+.53,9.54,3.66,2.25,.08)
        box("trim",u+.16,y+.51,9.61,.09,2.29,.07)
        box("stucco",u,y,10.02,4.95,.21,1.66)
        for sign in (-1,1):
            box("trim",u+sign*2.39,y+.20,10.04,.16,.94,1.52)
        for j in range(5): box("rail",u,y+.30+j*.16,10.83,4.65,.082,.07)
        for dx in (-2.23,0,2.23): box("rail",u+dx,y+.22,10.79,.052,.87,.06)
        if (i+level)%3==0:
            box("trim",u+2.86,y+.64,9.72,.69,.51,.42)
            box("rail",u+2.86,y+.72,9.94,.49,.30,.025)

# Low stone screen with a genuine opening at the plaza corner.
for u in (-25.55,-21.72): box("stone",u,.10,10.56,.55,1.86,.54)
box("stone",-23.64,.10,10.56,3.43,.56,.51)
box("stone",-23.64,1.72,10.56,3.93,.24,.54)

def accessor(data, dtype, gltype, kind, bounds=False):
    arr=np.asarray(data,dtype=dtype)
    binary.extend(b'\0'*(-len(binary)%4))
    view=len(g["bufferViews"])
    g["bufferViews"].append({"buffer":0,"byteOffset":len(binary),"byteLength":arr.nbytes})
    binary.extend(arr.tobytes())
    a={"bufferView":view,"componentType":gltype,"count":len(arr),"type":kind}
    if bounds: a.update(min=arr.min(axis=0).tolist(),max=arr.max(axis=0).tolist())
    g["accessors"].append(a)
    return len(g["accessors"])-1

# Cut the original dormitory shell behind each open shop. Clip intersected
# triangles in shop coordinates, interpolating the source normals and UVs.
def read_array(index):
    a=g["accessors"][index]; v=g["bufferViews"][a["bufferView"]]
    dtype={5123:"<u2",5125:"<u4",5126:"<f4"}[a["componentType"]]
    dim={"SCALAR":1,"VEC2":2,"VEC3":3}[a["type"]]
    return np.frombuffer(binary,dtype,count=a["count"]*dim,
                         offset=v.get("byteOffset",0)+a.get("byteOffset",0)).reshape(-1,dim).copy()

def subtract_room(poly, planes):
    distances=[poly@normal-offset for normal,offset in planes]
    if any(np.all(d<=0) for d in distances): return [poly]
    outside=[]
    for normal,offset in planes:
        d=poly@normal-offset
        if np.all(d>=0): continue
        if np.all(d<=0): return outside+[poly]
        inside,edge=[],[]
        for j,p in enumerate(poly):
            q=poly[j-1]
            if (d[j]>0)!=(d[j-1]>0):
                crossing=q+(p-q)*(d[j-1]/(d[j-1]-d[j]))
                inside.append(crossing);edge.append(crossing)
            (inside if d[j]>0 else edge).append(p)
        if len(edge)>=3: outside.append(np.array(edge))
        if len(inside)<3: return outside
        poly=np.array(inside)
    return outside

rooms=[]
for i in interiors:
    u=-21.8+i*5.36
    axes=np.pad([[c,0,s],[0,1,0],[s,0,-c]],((0,0),(0,5)))
    rooms.append([(n,lo) for n,lo in zip(axes,[u-2.59,-.2,2.01])]+
                 [(-n,-hi) for n,hi in zip(axes,[u+2.59,3.14,12.0])])
for prim in primitives:
    attr=prim["attributes"]
    vertices=np.concatenate([read_array(attr[k]) for k in ("POSITION","NORMAL","TEXCOORD_0")],axis=1)
    faces=read_array(prim["indices"]).reshape(-1,3)
    pieces=[vertices[face] for face in faces]
    for planes in rooms:
        pieces=[fragment for p in pieces for fragment in subtract_room(p,planes)]
    if not pieces: continue
    arr=np.concatenate(pieces); indices=[]; offset=0
    for p in pieces:
        for j in range(1,len(p)-1): indices.extend((offset,offset+j,offset+j+1))
        offset+=len(p)
    attr.update(POSITION=accessor(arr[:,:3],"<f4",5126,"VEC3",True),
                NORMAL=accessor(arr[:,3:6],"<f4",5126,"VEC3"),
                TEXCOORD_0=accessor(arr[:,6:8],"<f4",5126,"VEC2"))
    prim["indices"]=accessor(indices,"<u2",5123,"SCALAR")

for name,(material,pos,norm,uv,idx) in groups.items():
    if not idx: continue
    attr={"POSITION":accessor(pos,"<f4",5126,"VEC3",True),"NORMAL":accessor(norm,"<f4",5126,"VEC3")}
    if name=="atlas": attr["TEXCOORD_0"]=accessor(uv,"<f4",5126,"VEC2")
    primitives.append({"attributes":attr,"indices":accessor(idx,"<u2",5123,"SCALAR"),"material":material})
g["buffers"][0]["byteLength"]=len(binary)
j=json.dumps(g,ensure_ascii=False,separators=(",",":")).encode()
j+=b' '*(-len(j)%4); binary.extend(b'\0'*(-len(binary)%4))
MODEL.write_bytes(struct.pack("<4sIIII",b"glTF",2,28+len(j)+len(binary),len(j),0x4e4f534a)+j+
                  struct.pack("<II",len(binary),0x004e4942)+binary)

catalog_path = CAMPUS / "campus.json"
catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
building = next(b for b in catalog["buildings"] if b["id"] == MODEL.stem)
building["shops"] = [name for name, _ in shops]
building["interiors"] = [{"kind":kind,"name":front_shops[8-i][0],"angle":angle,
                          "door":world(-21.8+i*5.36,0,9.66)} for i,kind in interiors.items()]
building["note"] = "一层正面九家商铺按现场补充的顺序排列，乐惠位于右侧转角。门宽、招牌配色和阳台间距按照片估算。"
catalog_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
