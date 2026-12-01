import fs from 'node:fs'
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, PlaneGeometry, Quaternion, Vector3 } from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { edit } from './edit-model.mjs'
const root = new URL('../public/campus/', import.meta.url)
const file = name => new URL(name,root)
const catalog = JSON.parse(fs.readFileSync(file('campus.json')))
const finishes={
  plaster:'#e8dfcc',stone:'#bcb4a0',ledge:'#e4dac2',glass:'#69858c',trim:'#f1e9d7',
  tile:'#8f5647',ridge:'#78493f',door:'#5d6259',cross:'#bc2533',iron:'#505b59',
  metal:'#b1b9ba',brass:'#c7a359',green:'#698051',pink:'#a67592',yellow:'#cca770',
  border:'#706e68',granite:'#997e66',entryStone:'#946e65',joints:'#705854',awning:'#3a56a1',
  roof:'#b7b6ab',white:'#edece3',dark:'#3d4447',red:'#b44038',
  sign:['clinic-sign.png','#e2d7c3'], rock:['gate-boulder.jpg','#a4754d'], inscription:['gate-inscription.jpg','#d0ad82'],
  national:['flag-national.png','#d12637'], school:['flag-tongji.png','#ecebe5']
}
function geometry(pts,idx,uv) {
  const geo=new BufferGeometry()
  geo.setAttribute('position',new BufferAttribute(new Float32Array(pts.flat()),3))
  geo.setAttribute('uv',new BufferAttribute(new Float32Array(uv?.flat()??new Array(pts.length*2).fill(0)),2))
  geo.setIndex(idx);geo.computeVertexNormals();return geo
}
function builder(asset,angle=0) {
  const batches=new Map()
  function add(f,geo,x=0,y=0,z=0) {
    geo.translate(x,y,z).rotateY(angle)
    if(!batches.has(f))batches.set(f,[])
    batches.get(f).push(geo)
  }
  const box=(f,x,y,z,w,h,d)=>add(f,new BoxGeometry(w,h,d),x,y,z)
  const cyl=(f,x,y,z,top,base,h,n=16)=>add(f,new CylinderGeometry(top,base,h,n),x,y,z)
  const face=(f,a,b,c,d)=>add(f,geometry([a,b,c,d],[0,1,2,0,2,3],[[0,0],[1,0],[1,1],[0,1]]))
  const sign=(f,x,y,z,w,h)=>add(f,new PlaneGeometry(w,h),x,y,z)
  function beam(f,a,b,w,depth=w) {
    const start=new Vector3(...a), end=new Vector3(...b),v=end.clone().sub(start)
    const geo=new BoxGeometry(w,v.length(),depth)
    geo.applyQuaternion(
      new Quaternion().setFromUnitVectors(new Vector3(0,1,0),v.normalize()))
    const mid=start.lerp(end,.5); add(f,geo,mid.x,mid.y,mid.z)
  }
  function finish() {
    const {g,accessor}=asset
    for(const [f,parts] of batches){
      const def=finishes[f]
      const textured=Array.isArray(def), tint=textured?'#ffffff':def
      const pbr={baseColorFactor:[...new Color(tint).toArray(),1],metallicFactor:f==='metal'?.36:0,roughnessFactor:f==='glass'?.43:.9}
      if(textured) {
        g.images??=[];g.textures??=[]
        pbr.baseColorTexture={index:g.textures.push({source:g.images.push({uri:'../textures/'+def[0]})-1})-1}
      }
      const material=g.materials.push({name:f,pbrMetallicRoughness:pbr,doubleSided:true,
        ...(textured?{extras:{overviewTint:new Color(def[1]).toArray()}}:{})})-1
      const result=mergeVertices(mergeGeometries(parts.map(p=>p.index?p.toNonIndexed():p)))
      const at=result.attributes
      result.computeBoundingBox()
      const attributes={POSITION:accessor(at.position.array,'VEC3',{min:result.boundingBox.min.toArray(),max:result.boundingBox.max.toArray()}),NORMAL:accessor(at.normal.array,'VEC3')}
      if(textured){
        const uv=at.uv.array.slice()
        for(let j=1;j<uv.length;j+=2)uv[j]=1-uv[j]
        attributes.TEXCOORD_0=accessor(uv,'VEC2')
      }
      g.meshes[0].primitives.push({material,attributes,indices:accessor(result.index.array,'SCALAR')})
    }
    asset.write()
  }
  return {add,box,cyl,face,sign,beam,finish}
}

function hipRoof(b,x,z,w,d,y,h) {
  const a=[x-w/2,y,z+d/2],c=[x+w/2,y,z+d/2],e=[x+w/2,y,z-d/2],f=[x-w/2,y,z-d/2]
  const ridge=Math.max(.4,(w-d*.75)/2),l=[x-ridge,y+h,z],r=[x+ridge,y+h,z]
  b.face('tile',a,c,r,l); b.face('tile',e,f,l,r)
  b.add('tile',geometry([c,e,r],[0,1,2])); b.add('tile',geometry([f,a,l],[0,1,2]))
  for(const [from,to] of [[a,l],[c,r],[e,r],[f,l],[l,r]])b.beam('ridge',from,to,.18)
  b.box('ledge',x,y-.12,z,w,.25,d)
}
function clinic(){
  const b=builder(edit('buildings/campus-clinic.glb',true),.96)
  b.box('stone',0,.32,0,24.5,.64,12.1)
  b.box('plaster',0,3.93,0,24,6.65,11.8)
  for(const y of [3.72,7.18])b.box('ledge',0,y,0,24.4,.23,12.1)
  hipRoof(b,0,0,25.5,13,7.38,2.65)
  for(const side of [-1,1]){
    const z=side*5.94
    for(const x of [-9.6,-6.4,-3.2,0,3.2,6.4,9.6])for(const y of [2.15,5.54]){
      if(side===1 && x===0 && y<3)continue
      b.box('trim',x,y,z,1.86,2.13,.16);b.box('glass',x,y,z+side*.11,1.54,1.85,.09)
      b.box('trim',x,y,z+side*.18,.065,1.85,.06);b.box('ledge',x,y-.99,z+side*.1,2.03,.12,.3)
    }
    for(const z of [-3,1.9])for(const y of [2.15,5.54]){
      b.box('trim',12.07*side,y,z,.17,2.1,1.73);b.box('glass',12.18*side,y,z,.08,1.8,1.48)
    }
  }
  b.box('door',0,1.78,5.99,2.7,2.52,.16)
  b.box('glass',0,1.82,6.11,2.4,2.21,.08); b.box('trim',0,1.82,6.17,.08,2.3,.05)
  for(let i=0;i<3;i++)b.box('stone',0,.1+i*.13,7.43-i*.31,5.6,.19+i*.22,3.1-i*.49)
  for(const x of [-2.45,2.45]){
    b.cyl('trim',x,2.12,8.1,.22,.29,3.24,12); b.box('ledge',x,.75,8.1,.78,.44,.78)
  }
  b.box('ledge',0,3.8,7.13,6,.42,3.33);hipRoof(b,0,7.13,6.27,3.48,4.03,.83)
  b.sign('sign',0,3.79,8.82,3,.59)
  b.box('trim',0,6.05,6.02,2.05,2.03,.17)
  b.box('cross',0,6.05,6.14,.49,1.62,.12);b.box('cross',0,6.05,6.16,1.62,.49,.13)
  b.finish()
}
function pavilion(){
  const a=edit('buildings/yangwangxingkong.glb'),g=a.g
  if(g.extras?.fourCornerFeet)return
  for(const p of g.meshes[0].primitives){
    const f=g.materials[p.material].name
    if(!['Reveal','Architectural glass','Aluminium','Mullion'].includes(f))continue
    const v=a.read(p.attributes.POSITION),idx=a.read(p.indices),keep=[]
    for(let i=0;i<idx.length;i+=3){
      const tri=idx.subarray(i,i+3)
      if(tri.every(k=>v[k*3+1]>9.8))keep.push(...tri)
    }
    p.indices=a.accessor(new Uint16Array(keep),'SCALAR')
  }
  // The surveyed wing ends supply the four positions under the original ring.
  const angle=-Math.atan2(.556,.831), cs=Math.cos(angle),sn=Math.sin(angle)
  const b=builder(a,angle)
  for(const [wx,wz] of [[-30.68,12.27],[-1.32,-31.65],[.94,33.42],[30.31,-10.51]]){
    const x=cs*wx-sn*wz,origZ=sn*wx+cs*wz,z=origZ-Math.sign(origZ)*3.8
    b.box('stone',x,.30,z,6.4,.6,7.8)
    b.box('glass',x,5.2,z,5.95,9.3,7.35)
    for(const dx of [-2.99,2.99])for(const dz of [-3.69,0,3.69])b.box('metal',x+dx,5.2,z+dz,.21,9.5,.21)
    for(const dz of [-3.70,3.70])b.box('metal',x,5.2,z+dz,.14,9.5,.16)
    for(const y of [3.55,6.65,9.94])b.box('metal',x,y,z,6.27,y>9?.52:.14,7.61)
  }
  g.extras={...g.extras,fourCornerFeet:true};b.finish()
}
function flags(){
  const b=builder(edit('buildings/ceremonial-flags.glb',true),-.71)
  b.box('stone',0,.16,0,11.8,.32,2.7); b.box('ledge',0,.38,0,11.4,.14,2.34)
  for(const [x,h,f] of [[-4.3,10.8,'school'],[0,12.2,'national'],[4.3,10.8,null]]){
    b.cyl('metal',x,.74,0,.23,.3,.62)
    b.cyl('metal',x,h/2+.43,0,.058,.107,h,12)
    b.cyl('brass',x,h+.49,0,.106,.106,.14,10)
    if(!f)continue
    const pts=[],uv=[],idx=[]
    for(let i=0;i<=12;i++){
      const u=i/12,z=.34*Math.sin(u*7)*u,top=h+.22-.25*u
      pts.push([x+.075+u*3.03,top-2.02,z],[x+.075+u*3.03,top,z])
      uv.push([u,0],[u,1]);if(i) {const j=i*2;idx.push(j-2,j,j-1,j,j+1,j-1)}
    }
    b.add(f,geometry(pts,idx,uv))
  }
  b.finish()
}
function stone(){
  const b=builder(edit('buildings/gate-stone.glb',true),-.72)
  b.cyl('border',0,.16,0,10.5,10.5,.32,68)
  b.cyl('stone',0,.37,0,10.04,10.16,.13,68)
  b.cyl('green',0,.52,0,9.45,9.83,.33,64)
  // Front silhouette and side facets follow the supplied gate-side photograph.
  const outline=[[-3.21,.65],[-3.65,1.23],[-3.90,2.26],[-3.14,3.97],[-2.26,5.16],
    [-.92,4.98],[1.45,4.30],[3.18,4.04],[3.83,2.46],[3.52,1.68],[2.67,.69]]
  const front=outline.map(([x,y],i)=>[x*.93,y,1.10+(.12*Math.sin(i*1.7))])
  const back=outline.map(([x,y],i)=>[x*(.9+.07*Math.sin(i)),y*.89+.05,-1.45+.37*Math.cos(i*2)])
  function rockFace(points) {
    const uv=points.map(([x,y,z])=>[.5+(x+z*.6)/9,.05+y/6])
    b.add('rock',geometry(points,points.length===3?[0,1,2]:[0,1,2,0,2,3],uv))
  }
  for(let i=0;i<front.length;i++){
    const j=(i+1)%front.length
    rockFace([front[j],front[i],[.17,2.48,1.27]])
    rockFace([back[i],back[j],[.22,2.48,-1.66]])
    rockFace([front[i],front[j],back[j],back[i]])
  }
  b.sign('inscription',.12,3.08,1.29,4.83,1.28)
  // Low groundcover and flowers, all combined by material at build time.
  for(let i=0;i<190;i++){
    const r=9.2*Math.sqrt((i+.5)/190), a=i*2.399963
    const x=r*Math.cos(a),z=r*Math.sin(a)
    if(Math.abs(x)<3.9 && Math.abs(z)<1.7)continue
    b.cyl('green',x,.68,z,.35,.46,.21,5)
    if(i%3===0)b.cyl(i%5===0?'yellow':'pink',x,.82,z,.12,.13,.08,5)
  }
  for(const x of [-5.6,0,5.6]){
    const z=Math.sqrt(8.6**2-x*x)
    b.box('iron',x,.83,z,.4,.35,.30);b.box('white',x,1.01,z-.04,.32,.09,.22)
  }
  b.finish()
}
function southGate(){
  const b=builder(edit('buildings/south-gate.glb',true),-.72)
  for(const side of [-1,1]){
    const span=13.0,x=side*19.5
    // Direct street view: low reddish wings, taller outer end piers.
    b.box('entryStone',x,3.87,0,span,1.34,2.10)
    b.box('entryStone',side*25.7,2.70,-.2,.85,5.4,3.5)
    b.box('ledge',x,4.58,0,span,.13,2.15)
    b.box('entryStone',side*14.3,1.60,-.61,.85,3.2,2.55)
    b.box('stone',side*20.7,.17,-.5,8.2,.34,3.7)
    b.box('entryStone',side*20.7,1.74,-.6,7.9,2.84,3.05)
    b.box('iron',side*20.7,2.06,.97,6.63,1.75,.12)
    for(let k=-2;k<=2;k++)b.box('glass',side*20.7+k*1.27,2.14,1.06,1.12,1.39,.07)
    for(let i=0;i<14;i++)b.box('joints',side*(13.15+i*.93),3.85,1.056,.022,1.29,.02)
    for(const y of [3.47,3.94,4.38])b.box('joints',x,y,1.06,span,.022,.024)
    for(const dx of [4.6,11.9]){
      b.box('white',side*dx,2.37,-1,.19,4.74,.20)
      b.box('white',side*dx,2.22,-3.25,.19,4.44,.20)
      b.box('white',side*dx,4.37,-2.12,.17,.19,2.5)
    }
    b.box('white',side*9.43,4.75,-1,10.0,.24,.29)
    b.box('white',side*9.43,3.51,-1,10.0,.14,.19)
    b.box('roof',side*8.75,2.67,-3.3,2.3,.18,2.05)
    b.box('stone',side*8.75,1.24,-3.3,1.96,2.48,1.75)
    b.box('glass',side*8.75,1.71,-2.4,1.77,1.18,.08)
    // Straight awning on the right, short shelter on the left.
    const aw=side===1?11.5:3.8,ax=side*(side===1?18.4:12.4)
    for(const dx of [-aw/2+.22,aw/2-.22]){
      b.cyl('metal',ax+dx,1.46,2.96,.057,.064,2.92,8)
      b.cyl('metal',ax+dx,1.46,1.10,.057,.064,2.92,8)
    }
    b.face('awning',[ax-aw/2,2.9,3.13],[ax+aw/2,2.9,3.13],[ax+aw/2,3.35,1.91],[ax-aw/2,3.35,1.91])
    b.face('awning',[ax-aw/2,3.35,1.91],[ax+aw/2,3.35,1.91],[ax+aw/2,2.92,.92],[ax-aw/2,2.92,.92])
    b.box('awning',ax,2.80,3.13,aw,.21,.11)
  }
  b.finish()
}
function garden(){
  const a=edit('ground.glb'), g=a.g
  if(g.extras?.southGardenDry)return
  // The garden's isolated water polygon is completely inside these bounds.
  // Its original tessellation fills the corresponding hole in the terrain.
  const inside=(x,z)=>x>=-121 && x<=-80 && z>=140 && z<=189
  for(const node of g.nodes.filter(n=>['济海与校园水系','水岸驳岸'].includes(n.name))){
    const prim=g.meshes[node.mesh].primitives[0], coords=a.read(prim.attributes.POSITION), idx=a.read(prim.indices)
    const keep=[], lawn=[], pos=[]
    for(let i=0;i<idx.length;i+=3){
      const tri=idx.subarray(i,i+3)
      if(!tri.every(k=>inside(coords[3*k],coords[3*k+2]))) {keep.push(...tri);continue}
      if(node.name==='济海与校园水系')for(const k of tri){lawn.push(lawn.length);pos.push(coords[3*k],.025,coords[3*k+2])}
    }
    if(keep.length===idx.length)throw Error('Garden polygon was not found in '+node.name)
    prim.indices=a.accessor(new Uint16Array(keep),'SCALAR')
    if(lawn.length){
      const bounds=new BufferGeometry().setAttribute('position',new BufferAttribute(new Float32Array(pos),3))
      bounds.computeBoundingBox()
      const normals=Float32Array.from(pos,(_,i)=>i%3===1?1:0)
      const attributes={POSITION:a.accessor(bounds.attributes.position.array,'VEC3',{min:bounds.boundingBox.min.toArray(),max:bounds.boundingBox.max.toArray()}),NORMAL:a.accessor(normals,'VEC3')}
      const mesh=g.meshes.push({primitives:[{attributes,indices:a.accessor(new Uint16Array(lawn),'SCALAR'),material:g.materials.findIndex(m=>m.name==='grass')}]})-1
      g.scenes[0].nodes.push(g.nodes.push({name:'南门半弧花园草坪',mesh})-1)
    }
  }
  g.extras={...g.extras,southGardenDry:true};a.write()
}
function pruneTrees(){
  const src=fs.readFileSync(file('trees.bin')),keep=[]
  const cs=Math.cos(.96),sn=Math.sin(.96)
  for(let i=0;i<src.length;i+=32){
    const x=src.readFloatLE(i),z=src.readFloatLE(i+8),dx=x-96,dz=z+397
    if(Math.hypot(x+147.1,z-229.75)<14.52)continue
    if(Math.abs(cs*dx-sn*dz)<14 && Math.abs(sn*dx+cs*dz)<9.6)continue
    const gx=x+194,gz=z-291.5,localX=gx*Math.cos(-.72)-gz*Math.sin(-.72),localZ=gx*Math.sin(-.72)+gz*Math.cos(-.72)
    if(Math.abs(localX)>4 && Math.abs(localX)<27 && Math.abs(localZ)<4)continue
    if(Math.hypot(x+65.7,z-103.92)<6)continue
    keep.push(src.subarray(i,i+32))
  }
  fs.writeFileSync(file('trees.bin'),Buffer.concat(keep))
}
function record(id,name,x,z,height,size,levels,style,aliases,note,refs=[]){
  const data={id,name,oid:id,position:[x,0,z],center:[x,-z],height,size,area:size[0]*size[1],levels,style,
    grade:'照片比例估算',aliases,refs,note,surface:note,facadeDescription:note,model:'buildings/'+id+'.glb'}
  const current=catalog.buildings.find(b=>b.id===id)
  if(current)Object.assign(current,data);else catalog.buildings.push(data)
}
clinic();flags();stone();southGate();pavilion();garden();pruneTrees()
Object.assign(catalog.sources,{clinic:'https://www.tongji.edu.cn/info/1214/21227.htm'})
record('campus-clinic','嘉定校区校医院',96,-397,10.03,[25.5,16.6],2,'service',['校医院','医院','医务室'],'按现场圈图定位于操场西侧、河岸与球场之间。两层洋房形制和红十字按现场描述，屋顶、开窗及尺寸为估算。',['clinic'])
record('ceremonial-flags','校前区旗杆',-65.7,103.92,12.8,[11.8,2.7],0,'landmark',['三根旗杆','升旗台','国旗','校旗'],'同德楼与济人楼之间的三杆旗台。国旗居中，校旗采用简化字样，第三杆暂空。')
record('gate-stone','南门校名石',-147.1,229.75,5.16,[21,21],0,'landmark',['正门石头','同济大学校名石','景观石'],'按正门现场照片还原斜顶独石、浅色刻字面和环形低花坛。')
record('south-gate','嘉定校区正门',-194,291.5,5.4,[52.3,7.5],1,'gate',['南门','正门','校门'],'按正门街景还原两侧红褐色低门房、白色构架与蓝色雨棚。位置对齐南入口道路中线，尺寸按照片估算。')
const star=catalog.buildings.find(b=>b.id==='yangwangxingkong')
star.position=[116.19,0,-169.55]
star.center=[116.19,169.55]
if(!star.note?.includes('连廊'))star.note='上部环体、露天天井沿用原轮廓。底部由四个独立角部支脚承托，四侧地面贯通，支脚断面按比例估算。'
star.surface=star.facadeDescription='四角支承的跨路架空环体、圆形天井、内圈玻璃分格。'
fs.writeFileSync(file('campus.json'),JSON.stringify(catalog,null,1)+'\n')
