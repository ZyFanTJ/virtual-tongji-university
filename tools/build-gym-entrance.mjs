import fs from 'node:fs'
import {BoxGeometry} from 'three'
import {edit} from './edit-model.mjs'
import {batches,cut} from './campus-mesh.mjs'

const catalogFile=new URL('../public/campus/campus.json',import.meta.url)
const catalog=JSON.parse(fs.readFileSync(catalogFile))
const gym=catalog.buildings.find(b=>b.id==='way-1456432428')
const asset=edit(gym.model),mesh=asset.g.meshes[0]
if(!asset.g.extras?.poolEntrance){
  const length=Math.hypot(4.69,21.17),sin=4.69/length,cos=21.17/length
  const angle=Math.atan2(sin,cos), floor=8.2
  const u=([x,,z])=>(x-9.44)*cos-(z-63.81)*sin
  const v=([x,,z])=>-(x-9.44)*sin-(z-63.81)*cos
  const point=(a,h,d)=>[9.44+a*cos-d*sin,h,63.81-a*sin-d*cos]
  const width=d=>14.8-.18*Math.max(0,Math.min(22,d))
  // Remove the mapped stair outline from the one-storey extrusion, including its roof.
  for(const p of mesh.primitives)cut(asset,p,[
    [pt=>v(pt)+1.8,pt=>22.25-v(pt),pt=>8.15-.09*v(pt)-u(pt),pt=>8.15-.09*v(pt)+u(pt)],
    [pt=>v(pt)-21,pt=>34-v(pt),pt=>3.7-u(pt),pt=>3.7+u(pt),pt=>pt[1]-8.05,pt=>11.85-pt[1]]
  ])
  asset.g.materials.push({name:'granite',pbrMetallicRoughness:{baseColorFactor:[.48,.48,.46,1],metallicFactor:0,roughnessFactor:.91}})
  const b=batches(asset,mesh)
  const box=(mat,a,h,d,w,height,depth)=>b.box(mat,...point(a,h,d),w,height,depth,angle)
  const count=44,rise=(floor-.11)/count,tread=.414
  let d=-.6
  const flights=[]
  for(let i=0;i<count;i++){
    if(i===15||i===30){const h=.11+i*rise;box('granite',0,h/2,d+.66,width(d),h,1.32);d+=1.32}
    const h=.11+(i+1)*rise
    box('granite',0,h/2,d+tread/2,width(d),h,tread+.003)
    flights.push([d+tread/2,h]);d+=tread
  }
  box('granite',0,floor-.17,(d+33.7)/2,10.55,.34,33.7-d)
  // Portal closes the building envelope around a recessed upper entrance.
  box('#b0b6b3',0,2.95,22.12,10.65,5.9,.22)
  box('#67969d',0,7.02,22.12,10.65,2.15,.22)
  for(const side of [-1,1])box('#adb8b9',side*4.72,10.15,22.18,2.0,3.9,.24)
  box('#aab3b5',0,12.02,22.18,10.6,.38,.28)
  box('#4b7582',0,10,33.45,9.8,3.6,.18)
  for(const a of [-4.85,-2.45,0,2.45,4.85])box('#505e62',a,10,33.25,.09,3.6,.14)
  for(const side of [-1,1]){
    for(let i=0;i<flights.length;i+=3){
      const [d0,h0]=flights[i]
      box('#5d6b6d',side*(width(d0)/2-.18),h0+.51,d0,.075,1.02,.075)
    }
    const marks=[...flights,[d,floor]]
    for(let i=1;i<marks.length;i++){
      const [d0,h0]=marks[i-1],[d1,h1]=marks[i],len=Math.hypot(d1-d0,h1-h0)
      b.add('#566366',new BoxGeometry(.085,.085,len+.018).rotateX(Math.atan2(h1-h0,d1-d0)).rotateY(angle)
        .translate(...point(side*(width((d0+d1)/2)/2-.18),(h0+h1)/2+1.02,(d0+d1)/2)))
    }
  }
  b.finish();asset.g.extras={...asset.g.extras,poolEntrance:true};asset.write()
}
// West wing: the high pool windows expose the water and lane ropes below the upper slab.
const hall=edit(gym.model)
if(!hall.g.extras.poolHall){
  const m=hall.g.meshes[0],b=batches(hall,m),floor=8.2
  const lite='泳馆外窗'
  hall.g.materials.push({name:lite,doubleSided:true,alphaMode:'BLEND',pbrMetallicRoughness:{baseColorFactor:[.32,.61,.65,.22],metallicFactor:0,roughnessFactor:.32}})
  const sin=4.69/Math.hypot(4.69,21.17),cos=21.17/Math.hypot(4.69,21.17),angle=Math.atan2(sin,cos)
  const u=([x,,z])=>(x-9.44)*cos-(z-63.81)*sin
  const v=([x,,z])=>-(x-9.44)*sin-(z-63.81)*cos
  const foyer=(key,a,y,d,w,h,length)=>b.box(key,9.44+a*cos-d*sin,y,63.81-a*sin-d*cos,w,h,length,angle)
  for(const p of m.primitives)cut(hall,p,[
    [pt=>pt[0]+50.6,pt=>-21.3-pt[0],pt=>pt[2]-45.2,pt=>46.1-pt[2],pt=>pt[1]-1.25,pt=>7.64-pt[1]],
    [pt=>u(pt)+1.55,pt=>1.55-u(pt),pt=>v(pt)-32.9,pt=>34-v(pt),pt=>pt[1]-8.14,pt=>11.04-pt[1]]
  ])
  // Tall glazing, the second-floor spandrel and clerestory read as two separate levels.
  b.box(lite,-35.95,4.45,45.64,29.3,6.4,.045)
  for(let i=0;i<=10;i++)b.box('#607376',-50.6+i*2.93,4.45,45.71,.11,6.45,.12)
  for(const y of [1.25,5.65,7.64])b.box('#607376',-35.95,y,45.71,29.42,.12,.12)
  b.box('#b5b5a9',-36.4,8.18,45.71,35.9,.48,.31)
  b.box('#566e73',-36.25,10.29,45.71,31.8,2.35,.12)
  for(let i=0;i<=10;i++)b.box('#a1a9a7',-52.15+i*3.18,10.29,45.82,.14,2.35,.14)
  b.box('granite',-36.7,7.99,11,33,.42,68)
  b.box('#6ba3ae',-36.2,.25,19.05,20,.15,40)
  for(const side of [-1,1]){
    b.box('#d6d3c0',-36.2+side*11.4,.33,19.05,2.8,.45,45.6)
    b.box('#d6d3c0',-36.2,.33,19.05+side*21.4,20,.45,2.8)
  }
  for(let lane=1;lane<8;lane++)b.box(lane%2?'#e1cd70':'#97b5c6',-46.2+lane*2.5,.346,19.05,.105,.05,40)
  foyer('granite',0,floor-.18,39,14,.36,12)
  foyer('#83989b',0,10.0,45,14,3.6,.15)
  for(const side of [-1,1])foyer('#83989b',side*7,10,39,.15,3.6,12)
  b.finish();hall.g.extras.poolHall=true;hall.write()
}
Object.assign(gym,{levels:2,surface:'一层为高层高游泳馆，室外宽阶梯接二层入口。',note:'依据现场标注调整南侧大台阶和二层入口；8.2 米平台标高为估算。'})
fs.writeFileSync(catalogFile,JSON.stringify(catalog,null,1)+'\n')

