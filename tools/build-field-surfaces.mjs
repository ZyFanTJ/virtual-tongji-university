import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {edit} from './edit-model.mjs'

const ground=edit('ground.glb'), {g,read,accessor}=ground
const scene=g.scenes[g.scene].nodes
function bake(track,field,id) {
  const node=g.nodes[track]
  // Keep the source mesh for future re-bakes without reprojecting a texture.
  node.extras??={}
  const source=node.extras.paintSource??node.mesh
  const surface=g.meshes[source].primitives
  const parts=[...surface,...(field==null?[]:g.meshes[g.nodes[field].mesh].primitives)]
  const base=parts[0],points=read(base.attributes.POSITION)
  let sx=0,sz=0,xx=0,xz=0,zz=0
  const n=points.length/3
  for(let i=0;i<points.length;i+=3){sx+=points[i]/n;sz+=points[i+2]/n}
  for(let i=0;i<points.length;i+=3){const x=points[i]-sx,z=points[i+2]-sz;xx+=x*x;xz+=x*z;zz+=z*z}
  const angle=Math.atan2(2*xz,xx-zz)/2, c=Math.cos(angle),s=Math.sin(angle)
  function project(coords){
    const result=[]
    for(let i=0;i<coords.length;i+=3){
      const x=coords[i]-sx,z=coords[i+2]-sz
      result.push(c*x+s*z,-s*x+c*z)
    }
    return result
  }
  const xy=project(points),us=xy.filter((_,i)=>!(i%2)),vs=xy.filter((_,i)=>i%2)
  const left=Math.min(...us)-.4,top=Math.min(...vs)-.4
  const w=Math.max(...us)-left+.4,h=Math.max(...vs)-top+.4
  function uv(prim){return project(read(prim.attributes.POSITION)).map((v,i)=>i%2?(v-top)/h:(v-left)/w)}
  const texture='textures/'+id+'.png'
  const layers=parts.map(p=>({uv:uv(p),indices:Array.from(read(p.indices)),color:g.materials[p.material].pbrMetallicRoughness.baseColorFactor}))
  const job={layers,field:field!=null,size:[2048,Math.max(256,Math.round(2048*h/w))],
    output:fileURLToPath(new URL('../public/campus/'+texture,import.meta.url))}
  const proc=spawnSync('python',[fileURLToPath(new URL('bake-sports-paint.py',import.meta.url))],{input:JSON.stringify(job),encoding:'utf8'})
  if(proc.status!==0)throw Error(proc.stderr||String(proc.error))
  if(node.extras.paintSource!==undefined){
    const surfaceMaterial=g.materials[g.meshes[node.mesh].primitives[0].material]
    const map=g.textures[surfaceMaterial.pbrMetallicRoughness.baseColorTexture.index]
    g.images[map.source].uri=texture
    return
  }
  node.extras.paintSource=source
  const img=g.images.push({uri:texture})-1
  const tex=g.textures.push({source:img,sampler:g.samplers.push({magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071})-1})-1
  const material=g.materials.push({name:id,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:1,baseColorTexture:{index:tex}}})-1
  node.mesh=g.meshes.push({primitives:[{...base,attributes:{...base.attributes,TEXCOORD_0:accessor(new Float32Array(uv(base)),'VEC2')},material}]})-1
  if(field!=null)scene.splice(scene.indexOf(field),1)
}
const tracks=g.nodes.flatMap((n,i)=>n.name==='田径跑道'?[i]:[])
const pitches=g.nodes.flatMap((n,i)=>n.name==='足球场'?[i]:[])
for(const [i,id] of tracks.entries())bake(id,pitches[i],'athletics-'+(i+1))
for(const [name,id] of [['网球场','tennis'],['篮球场','basketball']])bake(g.nodes.findIndex(n=>n.name===name),null,id)

// Match the ring of paving to the corrected oculus centre.
if(!g.extras.centeredPavilionPaving){
  const prim=g.meshes[g.nodes.find(n=>n.name==='建筑四周铺装').mesh].primitives[0]
  const pos=read(prim.attributes.POSITION).slice(), idx=read(prim.indices), move=new Set()
  for(let i=0;i<idx.length;i+=3){
    const tri=idx.subarray(i,i+3)
    if(tri.every(k=>{const r=Math.hypot(pos[k*3]-107.94,pos[k*3+2]+171.06);return r>12.5 && r<15.6}))for(const k of tri)move.add(k)
  }
  for(const k of move){pos[3*k]+=7.86;pos[3*k+2]+=5.25}
  const {min,max}=g.accessors[prim.attributes.POSITION]
  prim.attributes.POSITION=accessor(pos,'VEC3',{min,max})
  g.extras.centeredPavilionPaving=true
}
ground.write()
// The ground model already contains both carriageways and their centre strip.
const star=edit('buildings/yangwangxingkong.glb'), mesh=star.g.meshes[0]
mesh.primitives=mesh.primitives.filter(p=>!['asphalt','ochre'].includes(star.g.materials[p.material].name))
star.write()
