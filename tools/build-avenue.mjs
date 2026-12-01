import fs from 'node:fs'
import {SphereGeometry} from 'three'
import {edit} from './edit-model.mjs'
import {batches,cut} from './campus-mesh.mjs'
import {approach,garden,boulevard,shrubBeds,fx,fz,avenuePoint,avenueStation,section} from '../src/campus/avenue.js'

const root=new URL('../public/campus/',import.meta.url)
const catalogPath=new URL('campus.json',root)
const catalog=JSON.parse(fs.readFileSync(catalogPath))
const building=id=>catalog.buildings.find(b=>b.id===id)
const Y=.14
const angle=Math.atan2(fx,fz)
function xyz(t,s,y){const [x,z]=avenuePoint(t,s);return [x,y,z]}
function ribbon(b,key,t,s,y,width,t1,s1,y1,width1=width){
  b.quad(key,xyz(t,s-width,y),xyz(t,s+width,y),xyz(t1,s1+width1,y1),xyz(t1,s1-width1,y1))
}
function avenueBox(b,key,t,s,y,w,h,d){
  const [x,z]=avenuePoint(t,s);b.box(key,x,y,z,w,h,d,angle)
}
function rect(t0,t1,s0,s1){
  const t=p=>(p[0]-116.19)*fx+(p[2]+169.55)*fz,s=p=>-(p[0]-116.19)*fz+(p[2]+169.55)*fx
  return [p=>t(p)-t0,p=>t1-t(p),p=>s(p)-s0,p=>s1-s(p)]
}
function buildGround(){
  const a=edit('ground.glb'),g=a.g
  if(g.extras?.centralAvenue===2)return
  const replacing=!!g.extras?.centralAvenue
  function mesh(name){return g.meshes[g.nodes.find(n=>n.name===name).mesh]}
  const gate=rect(-528,-493,-15.1,17.2),bridge=rect(-258,-210,-31,32)
  if(!replacing)for(const p of mesh('桥面与栏杆').primitives)cut(a,p,[gate,bridge])
  // Fill the dry entrance only. Water remains beneath the inner bridge.
  if(!replacing)for(const name of ['济海与校园水系','水岸驳岸']){
    const p=mesh(name).primitives[0]
    cut(a,p,[[-528,-499],[-499,-493]].map(([lo,hi])=>{
      const [c0,w0]=section(approach,lo),[c1,w1]=section(approach,hi)
      return [...rect(lo,hi,-1000,1000).slice(0,2),...[-1,1].map(sign=>p=>{
        const [t,s]=avenueStation(p[0],p[2]),u=(t-lo)/(hi-lo)
        return w0+u*(w1-w0)-sign*(s-c0-u*(c1-c0))
      })]
    }))
  }
  const roads=replacing?mesh('中央大道'):{}
  roads.primitives=[]
  if(!replacing){const id=g.meshes.push(roads)-1;g.scenes[0].nodes.push(g.nodes.push({name:'中央大道',mesh:id})-1)}
  const b=batches(a,roads),span=batches(a,mesh('桥面与栏杆'))
  // Carry the complete deck past both original banks; its approaches meet grade.
  const deckY=t=>t>=-260&&t<=-209?Y+.14*Math.min(1,(t+260)/4,(-209-t)/4):Y
  const oldLines=[]
  function pave(profile,lanes=true){
    for(let i=1;i<profile.length;i++){
      const [t,c,w]=profile[i-1],[end,d,v]=profile[i]
      const slope=(d-c)/(end-t),taper=(v-w)/(end-t)
      const planes=rect(t,end,-1000,1000).slice(0,2)
      oldLines.push([...planes,...[-1,1].map(sign=>p=>{
        const [station,s]=avenueStation(p[0],p[2])
        return w+(station-t)*taper-sign*(s-c-(station-t)*slope)
      })])
      const ticks=[t,...[-260,-256,-213,-209].filter(x=>x>t&&x<end),end]
      for(let j=1;j<ticks.length;j++){
        const l=ticks[j-1],r=ticks[j],cl=c+slope*(l-t),cr=c+slope*(r-t),wl=w+taper*(l-t),wr=w+taper*(r-t)
        ribbon(b,'asphalt',l,cl,deckY(l),wl,r,cr,deckY(r),wr)
        for(const sign of [-1,1]){
          ribbon(b,'paver',l,cl+sign*(wl-.71),deckY(l)+.012,.71,r,cr+sign*(wr-.71),deckY(r)+.012,.71)
        }
      }
    }
    if(!lanes)return
    for(let t=profile[0][0]+3;t<profile.at(-1)[0]-4;t+=10){
      const [c,w]=section(profile,t),[d,v]=section(profile,t+3)
      if(t< -463 || Math.abs(t)<33 || Math.abs(t+68)<14 || Math.abs(t+328)<11 || Math.abs(t-370)<8)continue
      for(const side of [-1,1])ribbon(b,'lane',t,c+side*w*.52,deckY(t)+.023,.085,t+3,d+side*v*.52,deckY(t+3)+.023)
    }
  }
  pave(approach)
  for(const side of [-1,1])pave(garden.map(([t,c,r])=>[t,c+side*r,3.15]),false)
  pave(boulevard)
  cut(a,mesh('道路标线').primitives[0],oldLines)
  // The north crossing shares one continuous deck. Keep pedestrian rails only at its outside edges.
  avenueBox(span,'slab',-234.7,.2,-.08,43.25,.50,45)
  for(const sign of [-1,1]){
    const s=.2+sign*21.35
    for(const y of [.71,1.25])avenueBox(span,'steel',-234.7,s,y,.13,.12,45)
    for(let t=-256.7;t< -211.9;t+=2.75)avenueBox(span,'steel',t,s,.75,.15,1.02,.15)
  }
  for(const [start,end] of shrubBeds){
    const [c]=section(boulevard,start),[d]=section(boulevard,end)
    ribbon(b,'#877e68',start,c,Y+.10,.91,end,d,Y+.10)
    ribbon(b,'#535d41',start+.25,c,Y+.13,.78,end-.25,d,Y+.13)
    for(let t=start+.68,i=0;t<end-.35;t+=1.08,i++){
      const [centre]=section(boulevard,t),[x,z]=avenuePoint(t,centre+.12*Math.sin(i*2.7))
      const shrub=new SphereGeometry(1,6,3).scale(.78,.31+.035*Math.sin(i),.84).rotateY(i*.7).translate(x,Y+.35,z)
      b.add(i%3?'#677a49':'#586e43',shrub)
    }
  }
  b.finish();if(!replacing)span.finish();g.extras={...g.extras,centralAvenue:2};a.write()
}

function clearTrees(){
  const file=new URL('trees.bin',root),data=fs.readFileSync(file),kept=[]
  for(let i=0;i<data.length;i+=32){
    const [t,s]=avenueStation(data.readFloatLE(i),data.readFloatLE(i+8))
    const radius=Math.min(3.2,data.readFloatLE(i+12)*.32)
    const paved=[approach,boulevard].some(profile=>{
      const r=section(profile,t);return r&&Math.abs(s-r[0])<r[1]+radius
    })
    const g=section(garden,t)
    if(!paved&&!(g&&Math.abs(Math.abs(s-g[0])-g[1])<3.15+radius))kept.push(data.subarray(i,i+32))
  }
  if(kept.length*32!==data.length)fs.writeFileSync(file,Buffer.concat(kept))
}

// Each measured connector joins the ring's occupied level to a facade, keeping
// the road and its four corner supports free at pedestrian height.
const wings=[
  ['way-384792927','way-263922903','诚楼',21.4,-22.0,-35.9,6.4],
  ['way-384792928','way-263922904','博楼',-21.7,-22.1,-38.1,7.0],
  ['way-384792929','way-266160342','复楼北翼',23,23.0,44.0,6.4],
  ['way-384792930','way-266160342','复楼南翼',-24.8,22.9,41.9,6.1],
]
function buildLinks(){
  const doors=new Map()
  for(const [id,other,name,t,edge,wall,w] of wings){
    const rec=building(id),a=edit(rec.model,true),b=batches(a,a.g.meshes[0]),[ox,,oz]=rec.position
    const sign=Math.sign(wall-edge),from=edge-sign*.65,to=wall+sign*2.7,len=Math.abs(to-from),mid=(from+to)/2
    // Local box X follows station; Z runs transversely to the boulevard.
    function part(key,dt,s,y,width,h,depth){
      const [x,z]=avenuePoint(t+dt,s)
      b.box(key,x-ox,y,z-oz,width,h,depth,Math.atan2(-fz,fx))
    }
    part('#aba89e',0,mid,10.06,w,.44,len)
    part('#c9c8c0',0,mid,15.57,w+.38,.32,len)
    for(const side of [-1,1]){
      part('#a09f94',side*(w/2-.10),mid,10.73,.20,.92,len)
      part('#6b8487',side*(w/2-.12),mid,13.25,.15,4.04,len)
      part('#d1cebf',side*(w/2-.08),mid,13.30,.20,.14,len)
      const n=Math.ceil(len/2.55)
      for(let i=0;i<=n;i++)part('#b7b8b0',side*(w/2-.08),from+(to-from)*i/n,13.25,.22,4.39,.11)
    }
    part('#c4bfb0',0,to,12.77,w,5.0,.15)
    b.finish();a.write()
    rec.name='仰望星空至'+name+'连廊';rec.aliases=['仰望星空连廊',name+'连廊'];rec.style='connector'
    rec.height=15.73;rec.levels=1;rec.grade='照片比例估算'
    rec.note='架空连廊连接天井环体与教学楼，沿原连接位置布置。廊宽、标高和窗格按模型推定。';rec.surface='浅色楼板与金属窗框的架空玻璃连廊'
    for(const [target,s] of [['yangwangxingkong',edge],[other,wall]]){
      if(!doors.has(target))doors.set(target,[])
      doors.get(target).push({t,s,w})
    }
  }
  for(const [id,openings] of doors){
    const rec=building(id),a=edit(rec.model),g=a.g
    if(g.extras?.linkedGallery)continue
    const [x,,z]=rec.position,volumes=openings.map(({t,s,w})=>{
      const planes=rect(t-w/2+.30,t+w/2-.30,s-.95,s+.95)
      return [...planes.map(fn=>p=>fn([p[0]+x,p[1],p[2]+z])),p=>p[1]-10.26,p=>15.40-p[1]]
    })
    for(const p of g.meshes[0].primitives)cut(a,p,volumes)
    if(id==='yangwangxingkong'){
      // The original ring has a soffit. Reuse its roof outline, including the
      // oculus, for a walkable upper face at the four door thresholds.
      const roof=g.meshes[0].primitives.find(p=>g.materials[p.material].name==='roofMetal')
      const positions=a.read(roof.attributes.POSITION).slice()
      for(let i=1;i<positions.length;i+=3)positions[i]=10.28
      const old=g.accessors[roof.attributes.POSITION]
      g.meshes[0].primitives.push({...roof,attributes:{...roof.attributes,POSITION:a.accessor(positions,'VEC3',{min:[old.min[0],10.28,old.min[2]],max:[old.max[0],10.28,old.max[2]]})},
        material:g.materials.findIndex(m=>m.name==='stone')})
    }
    g.extras={...g.extras,linkedGallery:true};a.write()
  }
  building('yangwangxingkong').note='四角支脚承托天井环体。架空层四条玻璃连廊分别接入诚楼、博楼和复楼两翼；底层保留道路。'
}
function halls(){
  for(const [id,name,tilt] of [['way-263930549','友园13–14号楼宿舍入口',.332],['way-263930553','友园14–15号楼宿舍入口',.281]]){
    const rec=building(id),a=edit(rec.model,true),b=batches(a,a.g.meshes[0])
    const rot=Math.PI/2-tilt,sin=Math.sin(rot),cos=Math.cos(rot),w=rec.size[1],d=rec.size[0],h=rec.height
    // The short west end faces the approach. Local +Z leads into the hall.
    function part(key,x,y,z,width,height,depth){b.box(key,cos*x+sin*z,y,-sin*x+cos*z,width,height,depth,rot)}
    const pale='#dedbd0',frame='#787c76',glazing='#8aa3a2',wood='#a07b58'
    part('#bcb8ab',0,.055,0,w,.11,d);part(pale,0,h-.15,0,w+.45,.30,d+.45)
    part(pale,0,h/2,d/2-.11,w,h,.22)
    for(const side of [-1,1]){
      part(pale,side*(w/2-.10),3.5,0,.20,7,d)
      part(wood,side*(w/2-.23),.65,0,.10,1.3,d-.15)
      const strip=(w-1.78)/2,x=side*(.89+strip/2)
      part(glazing,x,1.48,-d/2,strip,2.9,.13)
      for(let j=0;j<=2;j++)part(frame,side*(.89+strip*j/2),1.47,-d/2-.06,.085,2.94,.14)
      part(frame,x,1.00,-d/2-.09,strip,.09,.10)
    }
    part(frame,0,2.63,-d/2,w,.33,.20);part(pale,0,(h+2.78)/2,-d/2,w,h-2.78,.21)
    part('#aaa99d',0,3.02,-d/2-.69,w+.35,.21,1.7)
    part(wood,2.5,.57,2.6,3.2,1.14,.85);part('#e5dfd1',2.5,1.17,2.6,3.28,.12,.91)
    for(const z of [-2.5,2.5]){part(wood,-w/2+1,.49,z,.78,.16,3.3);for(const dz of [-1.2,1.2])part(frame,-w/2+1,.25,z+dz,.65,.5,.12)}
    part('#75867b',w/2-.23,2.0,-3,.10,1.12,2.2)
    b.finish();a.write()
    rec.name=name;rec.style='entrance';rec.aliases=['宿舍大厅','友园入口',name.replace('–','、')]
    rec.surface='临路玻璃门、值班台、等候座椅和常亮顶灯';rec.note='按宿舍间现有轮廓重建入口大厅，室内布置按用途估算。'
    rec.entryHall={door:[-sin*d/2,0,-cos*d/2],angle:-rot,width:w,depth:d}
  }
}
buildGround();clearTrees()
if(!process.argv.includes('--roads-only')){buildLinks();halls();fs.writeFileSync(catalogPath,JSON.stringify(catalog,null,1)+'\n')}
