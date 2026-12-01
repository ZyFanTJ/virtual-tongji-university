import fs from 'node:fs'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {BufferGeometry,Float32BufferAttribute,Vector3,Quaternion,CylinderGeometry,TorusGeometry} from 'three'
import {edit} from './edit-model.mjs'
import {batches} from './campus-mesh.mjs'
import {avenuePoint,fx,fz} from '../src/campus/avenue.js'

const root=new URL('../public/campus/',import.meta.url)
const roads=[['中央大道','ZHONGYANG DADAO'],['同嘉大道','TONGJIA DADAO'],['曹安公路','CAOAN GONGLU'],['嘉三路','JIASAN LU'],['嘉园路','JIAYUAN LU'],['八步路','BABU LU'],['嘉二路 · 同乙路 · 栋梁路','图书馆路口']]
const textures=spawnSync('python',['-X','utf8',fileURLToPath(new URL('bake-amenity-textures.py',import.meta.url))],{input:JSON.stringify(roads)})
if(textures.status!==0)throw Error(String(textures.stderr))

function perimeter(asset,prim){
  const xyz=asset.read(prim.attributes.POSITION),ix=asset.read(prim.indices),edges=new Map()
  const point=i=>new Vector3(xyz[i*3],0,xyz[i*3+2])
  for(let i=0;i<ix.length;i+=3){
    for(let j=0;j<3;j++){
      const a=point(ix[i+j]),b=point(ix[i+(j+1)%3]),key=[a,b].map(p=>p.x+','+p.z).sort().join('|')
      if(edges.has(key))edges.delete(key);else edges.set(key,[a,b])
    }
  }
  return [...edges.values()]
}

const catalogPath=new URL('campus.json',root),catalog=JSON.parse(fs.readFileSync(catalogPath))
const wing=catalog.buildings.find(b=>b.id==='way-266233209'),model=edit(wing.model)
if(!model.g.extras?.diningWing){
  const mesh=model.g.meshes[0],materials=model.g.materials
  const outline=perimeter(model,mesh.primitives.find(p=>materials[p.material].name==='roof'))
  for(const prim of mesh.primitives){
    const name=materials[prim.material].name
    if(name==='foundation')continue
    const pos=Float32Array.from(model.read(prim.attributes.POSITION)),bounds=model.g.accessors[prim.attributes.POSITION]
    const height=y=>y<17.05?y*8.88/17.05:8.88+(y-17.05)*.24/.45
    for(let i=1;i<pos.length;i+=3)pos[i]=height(pos[i])
    prim.attributes.POSITION=model.accessor(pos,'VEC3',{min:[bounds.min[0],height(bounds.min[1]),bounds.min[2]],max:[bounds.max[0],height(bounds.max[1]),bounds.max[2]]})
    if(name==='sand')materials[prim.material]={name:'Dining limestone',pbrMetallicRoughness:{baseColorFactor:[.64,.59,.50,1],roughnessFactor:.91,metallicFactor:0}}
  }
  const facade=batches(model,mesh)
  for(const [a,b] of outline){
    const distance=a.distanceTo(b)
    if(distance<2.2)continue
    const angle=-Math.atan2(b.z-a.z,b.x-a.x),bays=Math.max(1,Math.floor(distance/3.3))
    for(let i=0;i<bays;i++){
      const p=a.clone().lerp(b,(i+.5)/bays),width=distance/bays-.48
      for(const y of [2.15,6.55]){
        facade.box('#496269',p.x,y,p.z,width,2.36,.17,angle)
        facade.box('#a6afa9',p.x,y,p.z,.08,2.38,.21,angle)
        facade.box('#c0b7a3',p.x,y-1.22,p.z,width+.16,.12,.28,angle)
      }
    }
  }
  facade.finish();model.g.nodes[0].name='春禾苑餐厅西翼'
  model.g.extras={...model.g.extras,diningWing:true};model.write()
}
Object.assign(wing,{name:'春禾苑餐厅（西翼）',style:'canteen',levels:2,height:9.12,grade:'照片比例估算',
  aliases:['大食堂西翼','全家后楼'],note:'全家后方为春禾苑两层餐厅。西翼按原有平面轮廓建模，檐口与相邻餐厅主体对齐。',surface:'浅色石材横带及两层餐厅外窗'})
delete wing.rs
fs.writeFileSync(catalogPath,JSON.stringify(catalog,null,1)+'\n')

const ground=edit('ground.glb')
function parcel(osm){
  const node=ground.g.nodes.find(n=>n.extras?.osm===osm)
  return {node,prim:ground.g.meshes[node.mesh].primitives[0]}
}
const sand=parcel('263914853')
if(sand.node.name!=='沙地健身区'){
  const g=ground.g,v=ground.read(sand.prim.attributes.POSITION),uv=[]
  for(let i=0;i<v.length;i+=3)uv.push(v[i]/4,v[i+2]/4)
  const source=g.images.push({uri:'textures/fitness-sand.jpg'})-1
  const texture=g.textures.push({source})-1
  sand.prim.material=g.materials.push({name:'健身区细沙',pbrMetallicRoughness:{baseColorTexture:{index:texture},roughnessFactor:1,metallicFactor:0}})-1
  sand.prim.attributes.TEXCOORD_0=ground.accessor(Float32Array.from(uv),'VEC2')
  sand.node.name='沙地健身区';ground.write()
}
const asset=edit('campus-amenities.glb',true),scene=asset.g
scene.nodes=[];scene.meshes=[];scene.scenes[0].nodes=[]
scene.images=[{uri:'textures/track-mesh.png'},{uri:'textures/road-names.png'}]
scene.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497},{magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071}]
scene.textures=[{source:0,sampler:0},{source:1,sampler:1}]
scene.materials.push({name:'tennis-netting',doubleSided:true,alphaMode:'MASK',alphaCutoff:.38,pbrMetallicRoughness:{baseColorTexture:{index:0},baseColorFactor:[.19,.36,.27,1],roughnessFactor:.94,metallicFactor:0}},
  {name:'street-name',pbrMetallicRoughness:{baseColorTexture:{index:1},metallicFactor:0,roughnessFactor:.82}})
function group(name){
  const mesh={primitives:[]},index=scene.meshes.push(mesh)-1
  scene.scenes[0].nodes.push(scene.nodes.push({name,mesh:index})-1)
  return batches(asset,mesh,true)
}
const fence=group('网球场围栏'),equipment=group('健身器材'),poles=group('路牌立柱'),boards=group('路名牌面')
const v=(x,y,z)=>new Vector3(x,y,z)
function tube(batch,color,a,b,r){
  const dir=b.clone().sub(a),mid=a.clone().lerp(b,.5)
  const geometry=new CylinderGeometry(r,r,dir.length(),8).applyQuaternion(new Quaternion().setFromUnitVectors(v(0,1,0),dir.normalize()))
  batch.add(color,geometry.translate(mid.x,mid.y,mid.z))
}
function panel(batch,material,points,uv){
  const geo=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(points.flatMap(p=>p.toArray()),3))
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2));geo.setIndex([0,1,2,0,2,3]);geo.computeVertexNormals();batch.add(material,geo)
}
function fenceRun(a,b){
  const d=a.distanceTo(b),up=(p,y)=>v(p.x,y,p.z)
  const spans=Math.ceil(d/3.5)
  for(let i=0;i<=spans;i++){
    const p=a.clone().lerp(b,i/spans)
    tube(fence,'#3d6655',up(p,.13),up(p,3.83),.052)
  }
  for(const y of [.29,3.70])tube(fence,'#597b65',up(a,y),up(b,y),.037)
  panel(fence,'tennis-netting',[up(a,.29),up(b,.29),up(b,3.7),up(a,3.7)],[0,0,d/.5,0,d/.5,6.82,0,6.82])
}
const boundary=perimeter(ground,parcel('263914852').prim)
const gate=boundary.reduce((best,line)=>line[0].z+line[1].z>best[0].z+best[1].z?line:best)
for(const edge of boundary){
  const [a,b]=edge
  if(edge!==gate){fenceRun(a,b);continue}
  const half=1.6/a.distanceTo(b)
  fenceRun(a,a.clone().lerp(b,.5-half));fenceRun(a.clone().lerp(b,.5+half),b)
}

// Local axes follow the basketball-side edge of the sand parcel.
const point=(u,y,s)=>v(148.4+.826*u-.564*s,y,-327.1+.564*u+.826*s)
const blue='#397a86',gold='#e7b64d',foot='#62645e',deck='#647976'
function steel(color,u,y,s,x,h,z,r=.052){tube(equipment,color,point(u,y,s),point(x,h,z),r)}
function post(u,s,h){
  steel(foot,u,.13,s,u,.25,s,.18);steel(blue,u,.23,s,u,h,s,.079)
}
for(const [u,s,h] of [[8,9,2.35],[8,13,2.05],[8,17,1.74]]){
  for(const x of [u,u+2.1])post(x,s,h)
  steel(gold,u,h,s,u+2.1,h,s,.045)
}
for(const s of [25,33]){
  for(const u of [7,7.76]){
    for(const z of [s,s+2.8])post(u,z,1.30)
    steel(gold,u,1.32,s-.20,u,1.32,s+3,.048)
  }
}
for(const u of [19,24,29]){
  const s=10
  for(const x of [u-.82,u+.82])post(x,s,1.62)
  steel(gold,u-.82,1.6,s,u+.82,1.6,s)
  for(const dx of [-.36,.36]){
    steel(blue,u+dx,1.51,s,u+dx,.48,s+.18,.037)
    const p=point(u+dx,.46,s+.22)
    equipment.box(deck,p.x,p.y,p.z,.27,.095,.51,-Math.atan2(.564,.826))
  }
}
for(const s of [21,27]){
  const u=17;post(u,s,1.64)
  for(const side of [-1,1]){
    const hub=point(u,1.45,s+side*.37)
    const axis=point(u,0,s+1).sub(point(u,0,s)).normalize()
    const ring=new TorusGeometry(.40,.036,6,24).applyQuaternion(new Quaternion().setFromUnitVectors(v(0,0,1),axis))
    equipment.add(gold,ring.translate(hub.x,hub.y,hub.z))
    steel(blue,u,1.45,s,u,1.45,s+side*.37)
    for(let j=0;j<3;j++){const a=j*2*Math.PI/3;steel(gold,u,1.45,s+side*.37,u+.4*Math.cos(a),1.45+.4*Math.sin(a),s+side*.37,.022)}
  }
}

// Sources for road alignments: Tongji naming announcement (2011-10-11),
// https://www.tongji.edu.cn/info/1031/2512.htm
// https://wenque.tongji.edu.cn/jtzn/list.htm (library junction)
// https://www.sohu.com/a/923389948_121124306 (Jiayuan and Babu roads)
// https://czb.tongji.edu.cn/sggl/cgw/zbggNews.jsp?gglx=1&type=B&wid=202501200134864333 (Jiasan Road)
function roadSign(x,z,items){
  tube(poles,'#80928b',v(x,.14,z),v(x,3.80,z),.078)
  tube(poles,'#6d7871',v(x,.14,z),v(x,.36,z),.16)
  for(const [i,[idx,dx,dz]] of items.entries()){
    const y=3.77-i*.64,width=2.46,height=.595,angle=-Math.atan2(dz,dx)
    boards.box('#55746c',x,y,z,width+.035,height+.035,.105,angle)
    for(const side of [-1,1]){
      const normal=v(-dz*side,0,dx*side),right=v(dx*side,0,dz*side)
      const corner=(h,k)=>v(x,y+k,z).addScaledVector(right,h).addScaledVector(normal,.058)
      const lo=(idx+.012)/roads.length,hi=(idx+.988)/roads.length
      panel(boards,'street-name',[corner(-width/2,-height/2),corner(width/2,-height/2),corner(width/2,height/2),corner(-width/2,height/2)],[0,hi,1,hi,1,lo,0,lo])
    }
  }
}
const axial=[0,fx,fz],cross=[1,-fz,fx]
for(const [station,side,labels] of [[-563.52,15.35,[axial,[2,-fz,fx]]],[-487.14,23.20,[axial,cross]],[-468.59,-20.28,[axial,cross]],[-75.54,-26.99,[axial]],[145.45,10.87,[axial]],[340.14,-13.89,[axial]]]){
  roadSign(...avenuePoint(station,side),labels)
}
roadSign(...avenuePoint(-451.42,31.28),[[4,.54,-.842]])
roadSign(...avenuePoint(-399.45,-29.98),[[4,.74,-.673]])
roadSign(122.5,-404.3,[[5,.578,-.816]]);roadSign(182.5,-485.5,[[5,.578,-.816]])
roadSign(-205,-294.9,[[6,.826,.564]])
roadSign(432,-3,[[3,.817,.577]]);roadSign(574,76.8,[[3,.817,.577]])
for(const batch of [fence,equipment,poles,boards])batch.finish()
asset.write()
