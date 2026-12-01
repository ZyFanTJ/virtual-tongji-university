import { readFile, writeFile } from 'node:fs/promises'
import { Color, ShapeUtils, Vector2, Vector3 } from 'three'
import { pack } from './glb.mjs'

// Original OSM footprints in building-local metres (east, south).
const north = [[40.64,-9.08],[34.76,-8.42],[34.86,-7.39],[-37.92,-0.47],[-40.71,3.07],[-40.24,5.55],[-36.36,8.02],[-28.94,7.15],[-4.73,4.32],[-4.43,6.32],[5.34,5.08],[5.04,3.23],[38.78,0.02],[38.63,-3.06],[41.27,-3.37]]
const south = [[-47.01,4.86],[-34.29,12.89],[-30.57,12.74],[-31.35,4.86],[-13.51,3.17],[-13.36,7.65],[3.08,16.9],[9.74,6.25],[3.08,2.55],[4.16,0.54],[17.28,-0.82],[21.19,-1.23],[38.43,8.88],[41.84,2.7],[32.84,-2.39],[44.16,-3.01],[43.7,-10.1],[41.52,-9.79],[41.37,-12.11],[15.99,-9.38],[1.89,-7.88],[1.79,-9],[-12.14,-7.6],[-11.95,-6.19],[-31.06,-3.94],[-31.06,-4.88],[-37.46,-4.32],[-37.36,-3.29],[-41.89,-2.39]]
const root = new URL('../public/campus/', import.meta.url)
const catalogFile = new URL('campus.json', root)
const catalog = JSON.parse(await readFile(catalogFile))
const finishes = [
  ['Grey tile','#ffffff',0], ['Limestone','#ffffff',1], ['Stacked stone','#ffffff',2],
  ['Lettering','#ffffff',3], ['Steel','#343b3c'], ['Glazing','#718c90'], ['Concrete','#c4bdb0'],
  ['Soffit','#827468'], ['Louvers','#655046'], ['Window trim','#aab4af'], ['Shop interior','#504944'],
  ['Red enamel','#ba422c'], ['Green enamel','#39614d'], ['Paint','#ffffff'], ['granite','#b4ada1']
]
const names = ['罗森','吉祥馄饨','动感地带','粤兴发茶餐厅','肥锅港式米线','L’ORÉAL HAIRCUT','梦飨','学子书店','学子书店门楼','同济大学主题邮局','潮汕粿条','全家','面霸','FA','AI云电脑','晨光文具']
function model(id, outline, side, frontZ, bays) {
  const record = catalog.buildings.find(b => b.id === id)
  const streetName = '满天星广场商业街（' + (side === 1 ? '北' : '南') + '侧）'
  const tx = 1 / Math.hypot(1, 0.11), tz = -0.11 * tx
  const nx = -tz * side, nz = tx * side
  const local = outline.map(([x,z]) => [x * tx + (z-frontZ)*tz, x*nx + (z-frontZ)*nz])
  const groups = finishes.map(() => ({ positions:[], normals:[], uv:[], colors:[], indices:[] }))
  function xyz([u,y,v]) { return new Vector3(tx*u+nx*v,y,frontZ+tz*u+nz*v) }
  function face(mat, pts, wanted, uvs, tint = '#ffffff') {
    const g=groups[mat], vertices=pts.map(xyz), start=g.positions.length/3
    const [a,b,c]=vertices, n=b.clone().sub(a).cross(c.clone().sub(a)).normalize()
    const worldNormal=new Vector3(tx*wanted[0]+nx*wanted[2],wanted[1],tz*wanted[0]+nz*wanted[2])
    const reverse=n.dot(worldNormal)<0
    if (reverse) n.negate()
    const rgb=new Color(tint).toArray()
    for (let i=0;i<pts.length;i++) {
      g.positions.push(...vertices[i].toArray()); g.normals.push(...n.toArray())
      g.uv.push(...uvs[i]); g.colors.push(...rgb)
    }
    for(let i=1;i<pts.length-1;i++) g.indices.push(start,start+(reverse?i+1:i),start+(reverse?i:i+1))
  }
  function quad(mat, pts, normal, w, h, tint) {
    face(mat,pts,normal,[[0,h],[w,h],[w,0],[0,0]],tint)
  }
  function box(mat,u,y,v,w,h,d,tint) {
    const a=u-w/2,b=u+w/2,l=v-d/2,r=v+d/2,t=y+h
    quad(mat,[[a,y,r],[b,y,r],[b,t,r],[a,t,r]],[0,0,1],w/2,h/2,tint)
    quad(mat,[[b,y,l],[a,y,l],[a,t,l],[b,t,l]],[0,0,-1],w/2,h/2,tint)
    quad(mat,[[a,y,l],[a,y,r],[a,t,r],[a,t,l]],[-1,0,0],d/2,h/2,tint)
    quad(mat,[[b,y,r],[b,y,l],[b,t,l],[b,t,r]],[1,0,0],d/2,h/2,tint)
    for(const [at,dir] of [[y,-1],[t,1]]) quad(mat,[[a,at,l],[b,at,l],[b,at,r],[a,at,r]],[0,dir,0],w/2,d/2,tint)
  }
  function prism(poly, y, height, mat) {
    const area=ShapeUtils.area(poly.map(p=>new Vector2(...p)))
    for(const [i,a] of poly.entries()) {
      const b=poly[(i+1)%poly.length],dx=b[0]-a[0],dv=b[1]-a[1]
      quad(mat,[[a[0],y,a[1]],[b[0],y,b[1]],[b[0],y+height,b[1]],[a[0],y+height,a[1]]],
        [dv*Math.sign(area),0,-dx*Math.sign(area)],Math.hypot(dx,dv)/2,height/2)
    }
    const cap=ShapeUtils.triangulateShape(poly.map(p=>new Vector2(...p)),[])
    for(const tri of cap) for(const [at,dir] of [[y,-1],[y+height,1]]) {
      const p=tri.map(i=>poly[i])
      face(6,p.map(([u,v])=>[u,at,v]),[0,dir,0],p)
    }
  }
  function inset(edge) {
    const out=[]
    for(const [i,b] of local.entries()) {
      const a=local[(i+local.length-1)%local.length]
      if ((b[1]<=edge)!==(a[1]<=edge)) out.push([a[0]+(b[0]-a[0])*(edge-a[1])/(b[1]-a[1]),edge])
      if(b[1]<=edge)out.push(b)
    }
    return out
  }
  function sign(index,u,y,v,w,h) {
    if(index===null || index===undefined)return
    const a=u-w/2,b=u+w/2
    // Fronts face opposite compass directions. Keep signs readable from the street.
    const left=side===1?a:b,right=side===1?b:a
    const x=(index%4)*512,y0=Math.floor(index/4)*128
    const u0=(x+2)/2048,u1=(x+510)/2048,v0=(y0+2)/512,v1=(y0+126)/512
    face(3,[[left,y,v],[right,y,v],[right,y+h,v],[left,y+h,v]],[0,0,1],[[u0,v1],[u1,v1],[u1,v0],[u0,v0]])
  }
  function arch(u,w) {
    const base=5.95,top=8.85
    for(let i=0;i<14;i++) {
      const profile=t=>[u+(t-.5)*w,base+.93*Math.sin(Math.PI*t)]
      const [a,ay]=profile(i/14),[b,by]=profile((i+1)/14)
      quad(1,[[a,ay,.25],[b,by,.25],[b,top,.25],[a,top,.25]],[0,0,1],(b-a)/2,1.4)
      quad(7,[[a,ay,-.35],[b,by,-.35],[b,by,.25],[a,ay,.25]],[0,-1,0],(b-a)/2,.3)
    }
  }
  prism(inset(-2.45),0,3.65,0)
  prism(local,3.63,.32,6)
  prism(inset(-3.25),3.94,3.1,1)
  prism(inset(-3.12),7.04,.18,7)
  const left=bays[0][0]-2.85,right=bays.at(-1)[0]+2.85
  const upperY=3.95, run=.38, count=11, rise=(upperY-.11)/(count*2)
  // Two parallel flights share a full-width half landing. U runs along the facade.
  function stair(u,dir,highV,straight=false){
    const far=u+dir*run*count,lowV=highV+1.75,w=straight?3.28:1.64
    if(straight){
      const foot=u+dir*run*count*2
      for(let i=0;i<count*2;i++)box(14,foot-dir*(i+.5)*run,.04,highV,run+.002,.07+(i+1)*rise,w)
      box(14,u-dir*.8,upperY-.18,highV,1.60,.18,w)
      for(const side of [-1,1])balustrade(foot,u,highV+side*w/2,.11+rise,upperY)
      return
    }
    for(let i=0;i<count;i++){
      box(14,u+dir*(i+.5)*run,.04,lowV,run+.002,.07+(i+1)*rise,w)
      const top=.11+(count+i+1)*rise
      box(14,far-dir*(i+.5)*run,top-.22,highV,run+.002,.22,w)
    }
    const midY=.11+count*rise
    box(14,far+dir*.86,midY-.20,(lowV+highV)/2,1.72,.20,lowV-highV+w)
    box(14,u-dir*.80,upperY-.18,highV,1.60,.18,w)
    function balustrade(x0,x1,v,y0,y1){
      const lo=v-.045,hi=v+.045
      for(const offset of [.56,1.0]){
        const a=y0+offset,b=y1+offset
        quad(4,[[x0,a,hi],[x1,b,hi],[x1,b+.075,hi],[x0,a+.075,hi]],[0,0,1],1,1)
        quad(4,[[x0,a,lo],[x1,b,lo],[x1,b+.075,lo],[x0,a+.075,lo]],[0,0,-1],1,1)
        quad(4,[[x0,a+.075,lo],[x1,b+.075,lo],[x1,b+.075,hi],[x0,a+.075,hi]],[0,1,0],1,1)
      }
      const n=Math.ceil(Math.abs(x1-x0)/1.12)
      for(let i=0;i<=n;i++)box(4,x0+(x1-x0)*i/n,y0+(y1-y0)*i/n,v,.075,1.04,.075)
    }
    for(const sign of [-1,1]){
      balustrade(u,far,lowV+sign*w/2,.11+rise,midY)
      balustrade(far,u,highV+sign*w/2,midY+rise,upperY)
    }
    balustrade(far,far+dir*1.68,lowV+w/2,midY,midY)
    balustrade(far,far+dir*1.68,highV-w/2,midY,midY)
    box(4,far+dir*1.68,midY+.98,(lowV+highV)/2,.09,.09,lowV-highV+w)
    for(const v of [highV-w/2,(lowV+highV)/2,lowV+w/2])box(4,far+dir*1.68,midY,v,.075,1.02,.075)
  }
  // The avenue is to the west. Only the southwest stair sits on the rear elevation.
  const endEast=side===1?42.2:45.4
  function gallery(a,b,v,width=1.8){
    box(14,(a+b)/2,upperY-.18,v,Math.abs(b-a),.18,width)
  }
  stair(endEast,1,-1.42);gallery(right-.3,endEast,-1.42)
  if(side===1){
    stair(-42.3,-1,-1.42,true);gallery(-42.3,left+.3,-1.42,3.28)
  }else{
    // Two flights run along the back. The west-end gallery connects to the shop balcony.
    const rear=-19.7,west=-48.6
    stair(-41.8,1,rear);gallery(west-.9,-41.8,rear)
    box(14,west,upperY-.18,(rear-1.42)/2,1.8,.18,-1.42-rear)
    box(4,west-.85,upperY+.51,(rear-1.42)/2,.075,.085,-1.42-rear)
    for(let v=rear;v< -1.4;v+=1.8)box(4,west-.85,upperY,v,.075,1.02,.075)
    gallery(west-.9,left+.3,-1.42)
  }
  box(14,(left+right)/2,3.77,-1.53,right-left,.18,3.10)
  for(const [u,lower,upper,feature] of bays) {
    const w=6
    box(10,u,.08,-2.40,w-.20,3.46,.12)
    for(let j=0;j<4;j++) {
      const x=u+(j-1.5)*1.34
      box(5,x,.18,-2.29,1.26,2.53,.075)
      box(4,x-.65,.12,-2.21,.065,2.69,.09)
      box(9,x,2.04,-2.20,1.30,.045,.07)
    }
    box(4,u,2.76,-2.22,w-.16,.76,.19)
    sign(lower,u,2.79,-2.10,w-.22,.70)
    box(0,u-w/2,0,-.10,.56,6.08,.68)
    box(6,u-w/2,.63,-.10,.63,.11,.73)
    box(0,u,3.94,-.04,w,.91,.20)
    box(6,u,4.84,-.04,w,.08,.25)
    box(9,u,5.13,-.03,w,.06,.06)
    for(let j=0;j<4;j++) box(4,u+(j-1.5)*1.45,4.92,-.03,.04,.22,.04)
    for(let j=0;j<4;j++) box(8,u,5.36+j*.22,-.22,w-.6,.115,.10)
    box(5,u,4.57,-3.16,w-.34,2.16,.09)
    box(4,u-w/2,6.05,-.10,.31,1.89,.37)
    box(4,u,7.63,-.12,w,.22,.25)
    // A continuous steel ledger bears on the masonry roof edge. Both ends
    // of every rafter overlap the longitudinal beams.
    box(4,u,7.10,-3.44,w,.74,.32)
    box(4,u,7.63,-3.36,w,.25,.46)
    for(let j=0;j<5;j++)box(4,u+(j-2)*1.14,7.76,-1.64,.13,.20,4.12)
    if(feature==='arch') arch(u,w-.52)
    if(feature==='stone') {
      for(const dx of [-2.57,2.57]) box(2,u+dx,0,.04,.85,5.37,.52)
      box(2,u,3.12,.03,w,2.24,.55)
      box(11,u,2.65,.05,4.35,.42,.62)
      sign(lower,u,3.46,.32,4.7,1.36)
      box(1,u,5.38,-.08,w,3.26,.33)
    }
    if(upper!=null) sign(upper,u,feature==='arch'?7.20:feature==='stone'?6.32:5.36,
      feature? .34:-.14,w-.65,feature==='stone'?1.48:.81)
    if(upper===6) for(const [j,color] of ['#f59955','#299f8c','#d34380','#9a82af'].entries()) {
      const x=u+(j-1.5)*.77
      const points=Array.from({length:16},(_,i)=>[x+.28*Math.cos(i*Math.PI/8),6.58+(j%2)*.22+.28*Math.sin(i*Math.PI/8),-.02])
      face(13,points,[0,0,1],points.map(()=>[0,0]),color)
    }
  }
  const g={asset:{version:'2.0',generator:'Tongji storefront reconstruction'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{name:streetName,mesh:0}],meshes:[{name:streetName,primitives:[]}],accessors:[],bufferViews:[],buffers:[],
    images:['brick.jpg','limestone.jpg','stackstone.jpg','signs.png'].map(f=>({uri:'../textures/mantianxing-'+f})),
    textures:[0,1,2,3].map(source=>({source})),materials:finishes.map(([name,color,tex])=>({name,doubleSided:true,
      ...(tex==null?{}:{extras:{overviewTint:[[.15,.15,.16],[.61,.54,.44],[.32,.22,.15],[.23,.20,.18]][tex]}}),
      pbrMetallicRoughness:{baseColorFactor:[...new Color(color).toArray(),1],metallicFactor:0,roughnessFactor:.86,
        ...(tex==null?{}:{baseColorTexture:{index:tex}})}}))}
  const chunks=[];let length=0
  function accessor(array,type,dim,bounds={}) {
    const pad=(4-length%4)%4
    chunks.push(Buffer.alloc(pad)); length+=pad
    const bytes=Buffer.from(array.buffer)
    const view=g.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length})-1
    chunks.push(bytes); length+=bytes.length
    return g.accessors.push({bufferView:view,componentType:array instanceof Uint32Array?5125:5126,
      type,count:array.length/dim,...bounds})-1
  }
  for(const [material,group] of groups.entries()) {
    if(!group.indices.length)continue
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
    group.positions.forEach((v,i)=>{ const k=i%3; min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v) })
    const attributes={POSITION:accessor(new Float32Array(group.positions),'VEC3',3,{min,max}),
      NORMAL:accessor(new Float32Array(group.normals),'VEC3',3)}
    if(material<=3)attributes.TEXCOORD_0=accessor(new Float32Array(group.uv),'VEC2',2)
    if(material===13)attributes.COLOR_0=accessor(new Float32Array(group.colors),'VEC3',3)
    g.meshes[0].primitives.push({attributes,indices:accessor(new Uint32Array(group.indices),'SCALAR',1),material})
  }
  g.buffers.push({byteLength:length})
  const shops=[...new Set(bays.flatMap(([,a,b])=>[a,b]).filter(i=>i!=null).map(i=>names[i]))]
  Object.assign(record,{name:streetName,osmName:'',style:'retail',levels:2,height:side===1?7.96:8.85,grade:'照片比例估算',
    shops,surface:(side===1?'全家旁为宽直跑楼梯，东端为折返梯':'两端设折返楼梯')+'，通往二楼沿街外廊；钢格棚与主体屋檐相连',
    facadeDescription:'贴砖柱、门头灯箱、百叶和挑梁；按现场照片重建。',
    refs:['osm','marketMap'],note:'沿街商户：'+shops.join('、')+'。轮廓来自 OSM，两层由现场照片确认；门宽、高度和未标注铺位按照片估算。'})
  delete record.rs
  return writeFile(new URL(record.model,root),pack(g,Buffer.concat(chunks)))
}
const northBays = Array.from({length:12},(_,i)=>[-33+i*6,null,null])
northBays[0][1]=11; northBays[4][1]=13; northBays[6][1]=12
const southBays = Array.from({length:13},(_,i)=>[-37+i*6,null,null])
southBays[0]=[-37,2,4,'stone'];southBays[1]=[-31,1,3]
southBays[2]=[-25,null,6];southBays[3]=[-19,0,5,'arch']
southBays[4]=[-13,null,null];southBays[5]=[-7,9,null]
southBays[6]=[-1,10,null];southBays[7]=[5,7,8,'arch']
southBays[8]=[11,15,null]
await model('way-266233207',north,1,3.7,northBays)
await model('way-266233212',south,-1,-7.45,southBays)
catalog.sources.marketMap='https://www.openstreetmap.org/#map=19/31.289024/121.212775'
await writeFile(catalogFile,JSON.stringify(catalog,null,1)+'\n')
