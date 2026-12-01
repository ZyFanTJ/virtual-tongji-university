import fs from 'node:fs'
import {edit} from './edit-model.mjs'
import {cut} from './campus-mesh.mjs'

const file=new URL('../public/campus/campus.json',import.meta.url)
const catalog=JSON.parse(fs.readFileSync(file))
const norm=(x,z)=>{const l=Math.hypot(x,z);return [x/l,z/l]}
const round=n=>Math.round(n*10000)/10000
function plan(kind,anchor,axis,width,depth,base,rise,levels,entry=0){
  return {kind,anchor:anchor.map(round),axis:norm(...axis).map(round),width,depth,base,rise,levels,entry}
}
function roofTriangles(asset){
  const prim=asset.g.meshes[0].primitives.find(p=>/roof|zinc/i.test(asset.g.materials[p.material].name))
  const xyz=asset.read(prim.attributes.POSITION),index=asset.read(prim.indices),triangles=[],edges=new Map()
  const vertex=i=>[xyz[i*3],xyz[i*3+2]],key=p=>p.map(n=>n.toFixed(2)).join('/')
  for(let i=0;i<index.length;i+=3){
    const points=[vertex(index[i]),vertex(index[i+1]),vertex(index[i+2])]
    const [a,b,c]=points
    if(Math.abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))<.01)continue
    triangles.push(points)
    for(let j=0;j<3;j++){
      const a=points[j],b=points[(j+1)%3],id=[key(a),key(b)].sort().join('|')
      if(edges.has(id))edges.delete(id);else edges.set(id,[a,b])
    }
  }
  function contains(p){
    return triangles.some(t=>{
      const signs=t.map(([x,z],i)=>(t[(i+1)%3][0]-x)*(p[1]-z)-(t[(i+1)%3][1]-z)*(p[0]-x))
      return Math.min(...signs)>=-.01||Math.max(...signs)<=.01
    })
  }
  return {triangles,edges:[...edges.values()],contains}
}
function fit(building,asset){
  const {edges,contains}=roofTriangles(asset),dorm=building.style!=='canteen'
  let best
  for(const [a,b] of edges){
    const length=Math.hypot(b[0]-a[0],b[1]-a[1])
    if(length<2.8)continue
    for(const fraction of [.5,.3,.7]){
      const anchor=a.map((v,i)=>v+(b[i]-v)*fraction)
      let [x,z]=norm(b[0]-a[0],b[1]-a[1])
      if(!contains([anchor[0]-.35*z,anchor[1]+.35*x])){x=-x;z=-z}
      const inside=(u,v)=>contains([anchor[0]+x*u-z*v,anchor[1]+z*u+x*v])
      if(!inside(0,.6)||inside(0,-.55))continue
      for(const width of (dorm?[25,19,14,10,8]:[36,30,23])){
        const maxDepth=dorm?14:26
        let depth=0
        for(let v=.5;v<=maxDepth;v+=.5){
          let ok=true
          for(let u=-width/2;u<=width/2+.01;u+=.5)if(!inside(u,v)){ok=false;break}
          if(!ok)break
          depth=v
        }
        if(depth<(dorm?6:12))continue
        const score=width*depth+Math.min(35,length)*.24
        if(!best||score>best.score)best={score,anchor,axis:[x,z],width,depth}
      }
    }
  }
  if(!best)throw Error('No interior footprint fits '+building.name)
  const {anchor,axis,width,depth}=best
  const rise=(building.height-(dorm ? .45 : .50))/building.levels
  return plan(dorm?'dorm':'dining',anchor,axis,width,depth,.14,round(rise),building.levels)
}
function choose(b,a){
  if(b.id==='way-1560972528')return plan('dining',[24.35,-17.8],[51.1,35],31,19,.14,4.2,2)
  if(b.id==='way-266165630'){
    const [c,s]=norm(.854,.52)
    return plan('dorm',[4*c-8.81*s,4*s+8.81*c],[-c,-s],19,6.45,.14,3.28,b.levels)
  }
  // The east and northeast edges touch the other dining wing. Put this entrance
  // on the open south frontage facing the shops.
  if(b.id==='way-266233209')return plan('dining',[-8.255,26.61],[-28.53,3.08],20,17,.14,4.31,2)
  if(b.id==='chunheyuan')return plan('dining',[9.66,17.0],[-1,.09],24,23,.44,4.53,2)
  if(b.id==='qiuguyuan')return {...plan('dining',[-.7,20.54],[-1,.10],30.6,20,.14,3.91,3,13.5),upperEntry:-10}
  if(b.id==='way-266233207'){
    const [x,z]=norm(1,-.11)
    return plan('market',[-33*x+2.34*z,3.7-33*z-2.34*x],[-x,-z],5.55,5.05,.14,3.35,1)
  }
  if(b.style==='sports')return plan('pool',[-36.7,45.66],[-1,0],32.4,65,.55,7.65,1,11.3)
  return fit(b,a)
}
function doorway(p,offset,bottom,head,width,exterior=1.05){
  const [x,z]=p.axis,[ax,az]=p.anchor
  const u=q=>(q[0]-ax)*x+(q[2]-az)*z-offset
  const d=q=>-(q[0]-ax)*z+(q[2]-az)*x
  return [q=>width/2-u(q),q=>width/2+u(q),q=>d(q)+exterior,q=>1.12-d(q),q=>q[1]-bottom,q=>head-q[1]]
}
for(const b of catalog.buildings){
  if(!(b.style==='canteen'||b.style==='sports'||b.id==='way-266233207'||/^(友园\d+号楼|朋园\d+号公寓)$/.test(b.name)))continue
  const asset=edit(b.model),g=asset.g
  let p=g.extras?.rooms
  if(!p){
    p=choose(b,asset)
    const volumes=[doorway(p,p.entry,-.03,p.base+(p.kind==='market'?2.38:2.64),p.kind==='market'?1.76:2.24)]
    if(p.upperEntry!==undefined)volumes.push(doorway(p,p.upperEntry,4.04,6.8,2.5,.4))
    // The Pengyuan dining podium and tower 7 share a mapped footprint. Leave the
    // overlapping part to the tower, including its facade opening and stair headroom.
    if(b.id==='way-1560972528'){
      const tower=catalog.buildings.find(t=>t.id==='way-1540669969'),src=edit(tower.model)
      const roof=roofTriangles(src)
      for(const tri of roof.triangles){
        const world=tri.map(([x,z])=>[x+tower.position[0]-b.position[0],z+tower.position[2]-b.position[2]])
        const center=world.reduce((s,p)=>[s[0]+p[0]/3,s[1]+p[1]/3],[0,0])
        volumes.push(world.map(([x,z],i)=>{
          const [bx,bz]=world[(i+1)%3],len=Math.hypot(bx-x,bz-z)
          const cross=(a,d)=>((bx-x)*(d-z)-(bz-z)*(a-x))/len
          const sign=Math.sign(cross(...center));return q=>sign*cross(q[0],q[2])+.23
        }))
      }
    }
    if(b.id==='chunheyuan')volumes.push([q=>q[1]-9.125])
    for(const prim of g.meshes[0].primitives)cut(asset,prim,volumes)
    g.meshes[0].primitives=g.meshes[0].primitives.filter(prim=>g.accessors[prim.indices].count>0)
    g.extras={...g.extras,rooms:p};asset.write()
  }
  b.rooms=p
  const alias={chunheyuan:'大食堂',qiuguyuan:'小食堂','way-266233207':'全家便利店','way-1456432428':'游泳馆'}[b.id]
  if(alias)b.aliases=[...new Set([...(b.aliases??[]),alias])]
  if(b.id==='chunheyuan')Object.assign(b,{levels:2,height:9.12,note:'按现场补充建模为两层。模型保留两层窗带和入口雨棚；9.12 米取既有模型主体檐口。原工程公告的 12.8 米为总高度。'})
  if(p.kind==='market'){
    b.interiors=[{kind:'grocery',name:'全家便利店',angle:Math.atan2(p.axis[1],p.axis[0]),door:[p.anchor[0],0,p.anchor[1]],width:p.width,depth:p.depth,clerkDepth:3.85,clerkSide:-1.65}]
  }
}
fs.writeFileSync(file,JSON.stringify(catalog,null,1)+'\n')
