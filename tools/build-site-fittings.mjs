import {edit} from './edit-model.mjs'
import {batches} from './campus-mesh.mjs'
import {avenuePoint,approach,section} from '../src/campus/avenue.js'
import {BufferAttribute,BufferGeometry} from 'three'
const source=edit('ground.glb'),a=edit('site-fittings.glb',true),g=a.g
g.scenes[0].nodes=[];g.nodes=[];g.meshes=[]
function group(name){const m={primitives:[]},index=g.meshes.push(m)-1;g.scenes[0].nodes.push(g.nodes.push({name,mesh:index})-1);return batches(a,m,true)}
function textured(name,uri,alpha=false){
  g.images??=[];g.textures??=[]
  g.materials.push({name,doubleSided:alpha,alphaMode:alpha?'MASK':'OPAQUE',...(alpha?{alphaCutoff:.42}:{}),pbrMetallicRoughness:{baseColorTexture:{index:g.textures.push({source:g.images.push({uri})-1})-1},metallicFactor:alpha?.32:0,roughnessFactor:.9}})
}
textured('gatePebbles','textures/gate-pebbles.jpg')
const asphalt=source.g.materials.find(m=>m.name==='asphalt')
textured('gateAsphalt',source.g.images[source.g.textures[asphalt.pbrMetallicRoughness.baseColorTexture.index].source].uri)
textured('wireMesh','textures/track-mesh.png',true)
function quad(b,k,pts,uv){
  const geo=new BufferGeometry().setAttribute('position',new BufferAttribute(new Float32Array(pts.flat()),3))
  geo.setIndex([0,1,2,0,2,3]);geo.computeVertexNormals()
  geo.setAttribute('uv',new BufferAttribute(new Float32Array(uv.flat()),2));b.add(k,geo)
}
const entry=group('南门拱形通道')
const first=-552,last=-491
function row(t){
  const k=(t-first)/(last-first),hump=Math.sin(k*Math.PI)**2
  const [center,w]=section(approach,t),lane=w-3.5+.80*hump,edge=w+1.60*hump
  return [-edge,-lane-.14,-lane,lane,lane+.14,edge].map((s,i)=>{
    const [x,z]=avenuePoint(t,center+s)
    return [x,.158+1.43*hump+(i===0||i===5?.045:0),z]
  })
}
for(let t=first;t<last;t++){
  const p=row(t),q=row(t+1)
  for(let i=0;i<5;i++){
    const mat=['gatePebbles','#afa799','gateAsphalt','#afa799','gatePebbles'][i]
    const points=[p[i],p[i+1],q[i+1],q[i]],repeat=i===2?9:.99
    quad(entry,mat,points,points.map(([x,,z])=>[x/repeat,z/repeat]))
  }
  for(const i of [0,5]){
    const p0=[p[i][0],-.10,p[i][2]],q0=[q[i][0],-.10,q[i][2]]
    const points=i===0?[p[i],q[i],q0,p0]:[q[i],p[i],p0,q0]
    entry.quad('#9e998a',...points)
  }
}
entry.finish()
function boundary(p){
  const v=source.read(p.attributes.POSITION),ix=source.read(p.indices),edges=new Map()
  for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
    const u=ix[i+j],w=ix[i+(j+1)%3],key=Math.min(u,w)+'/'+Math.max(u,w)
    if(edges.has(key))edges.delete(key);else edges.set(key,[u,w])
  }
  const next=new Map([...edges.values()]),start=next.keys().next().value,points=[]
  let k=start;do{points.push([v[k*3],v[k*3+2]]);k=next.get(k)}while(k!==start&&k!=null&&points.length<=edges.size)
  if(points.length!==edges.size)throw Error('田径场边界未闭合')
  const area=points.reduce((sum,[x,z],i)=>{const [a,b]=points[(i+1)%points.length];return sum+x*b-z*a},0)
  if(area<0)points.reverse()
  return points.map((p,i)=>{
    const prev=points[(i+points.length-1)%points.length],next=points[(i+1)%points.length]
    const normal=(a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);return [dz/l,-dx/l]}
    const a=normal(prev,p),b=normal(p,next),scale=1.05/Math.max(.44,1+a[0]*b[0]+a[1]*b[1])
    return [p[0]+(a[0]+b[0])*scale,p[1]+(a[1]+b[1])*scale]
  })
}
const fence=group('操场铁护栏')
function panel(p,q,gate=false){
  const dx=q[0]-p[0],dz=q[1]-p[1],l=Math.hypot(dx,dz),x=(p[0]+q[0])/2,z=(p[1]+q[1])/2
  for(const y of [.34,2.16])fence.box('#596b60',x,y,z,l,.07,.08,-Math.atan2(dz,dx))
  const height=1.82
  quad(fence,'wireMesh',[[p[0],.34,p[1]],[q[0],.34,q[1]],[q[0],2.16,q[1]],[p[0],2.16,p[1]]],[[0,0],[l/.49,0],[l/.49,height/.49],[0,height/.49]])
  const n=Math.ceil(l/3.3)
  for(let i=0;i<=n;i++)fence.box('#445a50',p[0]+dx*i/n,1.19,p[1]+dz*i/n,.085,2.16,.085)
  if(gate)fence.box('#a0aa99',q[0],1.24,q[1],.14,2.24,.14)
}
const tracks=source.g.nodes.filter(n=>n.name==='田径跑道')
for(const [j,node] of tracks.entries()){
  const pts=boundary(source.g.meshes[node.mesh].primitives[0])
  const target=j?[344,-632]:[246,-389]
  let selected=-1,best=Infinity
  for(const [i,p] of pts.entries()){
    const q=pts[(i+1)%pts.length],distance=Math.hypot((p[0]+q[0])/2-target[0],(p[1]+q[1])/2-target[1])
    if(Math.hypot(q[0]-p[0],q[1]-p[1])>=10&&distance<best){selected=i;best=distance}
  }
  for(const [i,p] of pts.entries()){
    const q=pts[(i+1)%pts.length];if(i!==selected){panel(p,q);continue}
    const dx=q[0]-p[0],dz=q[1]-p[1],l=Math.hypot(dx,dz),mid=[(q[0]+p[0])/2,(q[1]+p[1])/2]
    const hinges=[-1,1].map(s=>[mid[0]+s*dx/l*2.25,mid[1]+s*dz/l*2.25])
    panel(p,hinges[0]);panel(hinges[1],q)
    for(const h of hinges)panel(h,[h[0]-dz/l*2.05,h[1]+dx/l*2.05],true)
  }
}
fence.finish();a.write()
