import fs from 'node:fs'
import {spawnSync} from 'node:child_process'
import {ShapeUtils,Vector2} from 'three'
import {edit} from './edit-model.mjs'
import {avenuePoint,garden} from '../src/campus/avenue.js'

const root=new URL('../public/campus/',import.meta.url),a=edit('ground.glb'),g=a.g
if(g.extras?.wideMainRoads)process.exit(0)
const catalog=JSON.parse(fs.readFileSync(new URL('campus.json',root)))
const road=g.meshes[g.nodes.find(n=>n.name==='车行道').mesh].primitives[0]
function triangles(p){
  const v=a.read(p.attributes.POSITION),ix=a.read(p.indices),out=[]
  for(let i=0;i<ix.length;i+=3)out.push([0,1,2].map(k=>[v[3*ix[i+k]],v[3*ix[i+k]+2]]))
  return out
}
const reserved=[...garden.map(([t,c,r])=>avenuePoint(t,c-r-5)),...garden.toReversed().map(([t,c,r])=>avenuePoint(t,c+r+5))]
const keep=[reserved]
for(const n of g.nodes.filter(n=>/水系|停车场|篮球场|足球场|网球场|田径跑道|沙地健身区|建筑四周铺装/.test(n.name)))
  for(const p of g.meshes[n.mesh].primitives)keep.push(...triangles(p))
const treesPath=new URL('trees.bin',root),trees=fs.readFileSync(treesPath),origins=[]
for(let i=0;i<trees.length;i+=32)origins.push([trees.readFloatLE(i),trees.readFloatLE(i+8)])
// Union the original asphalt triangles before expanding, so adjacent strips and
// intersections have one shared outline. Export vector contours back to glTF.
const py=`import cv2,json,numpy as np,sys
data=json.load(sys.stdin)
scale=4
def xy(p):return np.rint((np.asarray(p)+[900,850])*scale).astype(np.int32)
def mask():return np.zeros((6600,7300),np.uint8)
def paint(m,polys,value):
 for p in polys:cv2.fillPoly(m,[xy(p)],value)
original=mask();paint(original,data['roads'],255)
allowed=mask();paint(allowed,[data['outline']],255);paint(allowed,data['keep'],0)
wide=cv2.dilate(original,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(21,21)))
extra=cv2.bitwise_and(wide,allowed);combined=cv2.bitwise_or(original,extra)
paths,hierarchy=cv2.findContours(combined,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
def poly(c):
 v=cv2.approxPolyDP(c,1.4,True).reshape(-1,2)
 return (v/scale-[900,850]).tolist()
groups={}
for i,c in enumerate(paths):
 if cv2.contourArea(c)<12:continue
 p=poly(c)
 if len(p)<3:continue
 parent=hierarchy[0,i,3]
 if parent<0:groups.setdefault(i,[None,[]])[0]=p
 else:groups.setdefault(int(parent),[None,[]])[1].append(p)
remove=[]
for i,(x,y) in enumerate(xy(data['trees'])):
 if 0<=x<extra.shape[1] and 0<=y<extra.shape[0] and extra[y,x] and not original[y,x]:remove.append(i)
print(json.dumps([[v for v in groups.values() if v[0]],remove]))`
const run=spawnSync('python',['-c',py],{input:JSON.stringify({roads:triangles(road),keep,outline:catalog.outline,trees:origins}),maxBuffer:48e6})
if(run.status)throw Error(String(run.stderr))
const [polygons,removed]=JSON.parse(run.stdout),pos=[],norm=[],uv=[],ix=[]
const y=g.accessors[road.attributes.POSITION].min[1],min=[Infinity,y,Infinity],max=[-Infinity,y,-Infinity]
for(const [outer,inner] of polygons){
  const points=p=>p.map(([x,z])=>new Vector2(x,z)),start=pos.length/3
  const tris=ShapeUtils.triangulateShape(points(outer),inner.map(points))
  for(const [x,z] of [outer,...inner].flat()){
    pos.push(x,y,z);norm.push(0,1,0);uv.push(x/10,z/10)
    min[0]=Math.min(min[0],x);min[2]=Math.min(min[2],z);max[0]=Math.max(max[0],x);max[2]=Math.max(max[2],z)
  }
  for(const [i,j,k] of tris)ix.push(start+k,start+j,start+i)
}
road.attributes={POSITION:a.accessor(Float32Array.from(pos),'VEC3',{min,max}),NORMAL:a.accessor(Float32Array.from(norm),'VEC3'),TEXCOORD_0:a.accessor(Float32Array.from(uv),'VEC2')}
road.indices=a.accessor(Uint32Array.from(ix),'SCALAR');g.extras={...g.extras,wideMainRoads:1}
const drop=new Set(removed)
fs.writeFileSync(treesPath,Buffer.concat(origins.flatMap((_,i)=>drop.has(i)?[]:[trees.subarray(i*32,i*32+32)])))
a.write()
