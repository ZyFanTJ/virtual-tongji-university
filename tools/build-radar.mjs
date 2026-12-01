import fs from 'node:fs'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {edit} from './edit-model.mjs'

const root=new URL('../public/campus/',import.meta.url)
const ground=edit('ground.glb'),overview=edit('overview.glb')
const catalog=JSON.parse(fs.readFileSync(new URL('campus.json',root)))
const records=new Map(catalog.buildings.map(b=>[b.id,b.position]))
const palette=['#40594d','#305965','#5c7061','#85877a','#b9b6a7','#928674','#65806c','#8b9288','#c8ad7b']
const layers=new Map([
  ['济海与校园水系',1],['建筑四周铺装',2],['停车场',3],['步行道与广场',3],['车行道',4],
  ['桥面与栏杆',4],['中央大道',4],['南门拱形通道',4],['田径跑道',5],['足球场',6],['网球场',6],['篮球场',6],['室外运动场',6],['沙地健身区',8]
])
// Two source pixels per metre. The in-game radar reads a small crop of this image.
const groups=palette.map(()=>[])
function rasterize(asset,node,color,offset=[0,0,0]){
  for(const prim of asset.g.meshes[node.mesh].primitives){
    const xyz=asset.read(prim.attributes.POSITION),indices=asset.read(prim.indices)
    for(let i=0;i<indices.length;i+=3){
      const xy=[]
      for(let j=0;j<3;j++){
        const p=indices[i+j]*3
        xy.push(Math.round((xyz[p]+offset[0]+840)*2),Math.round((xyz[p+2]+offset[2]+805)*2))
      }
      if(Math.abs((xy[2]-xy[0])*(xy[5]-xy[1])-(xy[3]-xy[1])*(xy[4]-xy[0]))>2)groups[color].push(...xy)
    }
  }
}
for(const n of ground.g.nodes){const c=layers.get(n.name);if(c!==undefined)rasterize(ground,n,c)}
for(const n of overview.g.nodes){const p=records.get(n.extras?.buildingId);if(p)rasterize(overview,n,7,p)}
const chunks=groups.map(a=>Buffer.from(Int16Array.from(a).buffer))
const python=`from PIL import Image, ImageDraw
import sys,struct,json
size,colors,counts,destination=json.loads(sys.argv[1])
im=Image.new("RGB",size,colors[0])
draw=ImageDraw.Draw(im)
for col,num in zip(colors,counts):
    for tri in struct.iter_unpack("<6h",sys.stdin.buffer.read(num)):
        draw.polygon(tri,fill=col)
im.save(destination,optimize=True)`
const result=spawnSync('python',['-c',python,JSON.stringify([[3360,3220],palette,chunks.map(b=>b.length),fileURLToPath(new URL('radar.png',root))])],{input:Buffer.concat(chunks)})
if(result.status!==0)throw Error(result.stderr?.toString()||'radar bake failed')

