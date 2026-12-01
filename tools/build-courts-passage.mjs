import {BoxGeometry,TorusGeometry,CylinderGeometry,BufferGeometry,BufferAttribute,Vector3,Quaternion} from 'three'
import {edit} from './edit-model.mjs'
import {batches,cut} from './campus-mesh.mjs'

const dorm=edit('buildings/way-263914726.glb')
if(!dorm.g.extras.portalRoad){
  const {g}=dorm,m=g.meshes[0],len=Math.hypot(.8197,.5729),c=.8197/len,s=.5729/len
  const u=q=>q[0]*c+q[2]*s
  const v=q=>-q[0]*s+q[2]*c
  const center=-41.65,width=6.65,clear=4.45
  // Road and curb edges are at u = -44.8 and -38.5 in building-local metres.
  for(const p of m.primitives)cut(dorm,p,[[q=>u(q)-center+width/2,q=>center+width/2-u(q),q=>clear-q[1],q=>v(q)+16,q=>11-v(q)]])
  const b=batches(dorm,m),angle=-Math.atan2(s,c)
  const box=(mat,x,y,z,w,h,d)=>b.box(mat,c*x-s*z,y,s*x+c*z,w,h,d,angle)
  for(const side of [-1,1])box('#a49c91',center+side*(width/2+.065),clear/2,-2.6,.14,clear,20.48)
  box('#d6cfc1',center,clear+.07,-2.6,width+.25,.14,20.48)
  for(const z of [-12.94,7.62]){
    for(const side of [-1,1])box('#bcafa4',center+side*(width/2+.15),clear/2,z,.31,clear,.23)
    box('#c0b3a8',center,clear+.15,z,width+.60,.30,.24)
  }
  b.finish();g.extras.portalRoad=true;dorm.write()
}
const ground=edit('ground.glb'),g=ground.g
const node=g.nodes.find(n=>n.name==='篮球场'),prim=g.meshes[node.mesh].primitives[0]
const xyz=ground.read(prim.attributes.POSITION)
const pts=Array.from({length:xyz.length/3},(_,i)=>[xyz[i*3],xyz[i*3+2]])
const a=pts.reduce((a,b)=>a[0]<b[0]?a:b),east=pts.reduce((a,b)=>a[1]>b[1]?a:b),north=pts.reduce((a,b)=>a[1]<b[1]?a:b)
const ux=east[0]-a[0],uz=east[1]-a[1],vx=north[0]-a[0],vz=north[1]-a[1],det=ux*vz-uz*vx
const U=Math.hypot(ux,uz),V=Math.hypot(vx,vz),angle=-Math.atan2(uz,ux)
const P=(u,y,v)=>new Vector3(a[0]+ux*u/U+vx*v/V,y,a[1]+uz*u/U+vz*v/V)
if(!node.extras.courts){
  const uv=pts.flatMap(([x,z])=>[(x-a[0])*vz-(z-a[1])*vx,ux*(z-a[1])-uz*(x-a[0])]).map((n,i)=>n/det*(i%2?2:5))
  const source=g.images.push({uri:'textures/basketball-court.png'})-1
  const sampler=g.samplers.push({magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497})-1
  prim.material=g.materials.push({name:'basketball-courts',pbrMetallicRoughness:{baseColorTexture:{index:g.textures.push({source,sampler})-1},metallicFactor:0,roughnessFactor:.96}})-1
  prim.attributes.TEXCOORD_0=ground.accessor(Float32Array.from(uv),'VEC2')
  node.extras.courts=[5,2];ground.write()
}
const asset=edit('basketball-fittings.glb',true),scene=asset.g
scene.nodes=[];scene.meshes=[];scene.scenes[0].nodes=[]
scene.images=[{uri:'textures/track-mesh.png'}];scene.textures=[{source:0}]
scene.materials.push({name:'wireMesh',pbrMetallicRoughness:{baseColorFactor:[.22,.34,.27,1],baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.93},doubleSided:true,alphaMode:'MASK',alphaCutoff:.38})
function group(name){
  const mesh={primitives:[]},idx=scene.meshes.push(mesh)-1
  scene.scenes[0].nodes.push(scene.nodes.push({name,mesh:idx})-1)
  return batches(asset,mesh,true)
}
const fence=group('篮球场围栏'),hoops=group('篮球架')
function beam(b,mat,p,q,w){
  const dir=q.clone().sub(p),mid=p.clone().add(q).multiplyScalar(.5)
  const geo=new BoxGeometry(w,dir.length(),w).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,1,0),dir.normalize()))
  b.add(mat,geo.translate(...mid.toArray()))
}
function fenceLine(u,v,x,z){
  const p=P(u,.16,v),q=P(x,.16,z),len=p.distanceTo(q),steps=Math.ceil(len/3.6)
  for(let i=0;i<=steps;i++){
    const k=i/steps,pole=P(u+(x-u)*k,1.87,v+(z-v)*k)
    fence.box('#465c53',...pole.toArray(),.09,3.45,.09,angle)
  }
  for(const y of [.25,3.48])beam(fence,'#596f62',P(u,y,v),P(x,y,z),.065)
  const pos=[P(u,.25,v),P(x,.25,z),P(x,3.48,z),P(u,3.48,v)].flatMap(p=>p.toArray())
  const geo=new BufferGeometry().setAttribute('position',new BufferAttribute(Float32Array.from(pos),3))
  geo.setAttribute('uv',new BufferAttribute(Float32Array.from([0,0,len/.49,0,len/.49,3.23/.49,0,3.23/.49]),2))
  geo.setIndex([0,1,2,0,2,3]);geo.computeVertexNormals();fence.add('wireMesh',geo)
}
fenceLine(0,0,U,0);fenceLine(0,V,U,V);fenceLine(0,0,0,V)
fenceLine(U,0,U,V/2-1.9);fenceLine(U,V/2+1.9,U,V)
function box(mat,u,y,v,w,h,d){hoops.box(mat,...P(u,y,v).toArray(),w,h,d,angle)}
for(let col=0;col<5;col++)for(let row=0;row<2;row++){
  const u=U*(col+.5)/5,mid=V*(row+.5)/2
  for(const s of [-1,1]){
    const end=mid+14*s,bv=end-s*1.20,rv=end-s*1.575
    box('#38574e',u,1.48,end+s*1.00,.19,2.68,.20)
    beam(hoops,'#647f71',P(u,2.72,end+s*1.00),P(u,3.59,bv),.13)
    box('#b4c8be',u,3.61,bv,1.80,1.05,.085)
    for(const dx of [-.29,.29])box('#f7f4de',u+dx,3.47,bv-s*.057,.045,.43,.025)
    for(const y of [3.26,3.68])box('#f7f4de',u,y,bv-s*.057,.62,.045,.025)
    const ctr=P(u,3.18,rv)
    hoops.add('#ca612b',new TorusGeometry(.228,.025,6,22).rotateX(Math.PI/2).translate(...ctr.toArray()))
    for(let j=0;j<8;j++){
      const t=j*Math.PI/4
      beam(hoops,'#e1dfcd',P(u+.22*Math.cos(t),3.16,rv+.22*Math.sin(t)),P(u+.13*Math.cos(t+.42),2.81,rv+.13*Math.sin(t+.42)),.014)
    }
  }
}
fence.finish();hoops.finish();asset.write()
