// Add the fitness-walk kiosks and the market-facing elevation of Youyuan 2.
// Both are independent assets so the fitted dorm entrance and rooms remain usable.
import fs from 'node:fs'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {BoxGeometry, Color, CylinderGeometry, PlaneGeometry} from 'three'
import {edit} from './edit-model.mjs'
import {batches} from './campus-mesh.mjs'

const campus = new URL('../public/campus/', import.meta.url)
const index = new URL('campus.json', campus)
const catalog = JSON.parse(fs.readFileSync(index, 'utf8'))
const dorm = catalog.buildings.find(b => b.id === 'way-266163791')
const shops = [
  ['杂粮煎饼','#347d40',7,'pancakes'], ['电信话吧','#514583',7,'telecom'],
  ['理发室','#292a31',6.5,'barber'], ['柯达 express','#df9d38',6.2,'photo'],
  ['水果店','#419d4e',5.7,'fruit'], ['瑞幸咖啡','#24292c',5.8,'coffee'],
  ['蜜雪冰城','#ac353a',6,'tea'],
]
const atlas = 'you2-backstreet-signs.png'
const python = spawnSync('python', [fileURLToPath(new URL('bake-backstreet-signs.py',import.meta.url)),
  fileURLToPath(new URL('textures/'+atlas,campus))], {
  input:JSON.stringify(shops), encoding:'utf8', env:{...process.env,PYTHONUTF8:'1'},
})
if (python.error || python.status !== 0) throw Error(python.error?.message || python.stderr || '招牌生成失败')

function model(id, rotation) {
  const asset=edit('buildings/'+id+'.glb',true), batch=batches(asset,asset.g.meshes[0],true)
  function add(material,geometry,x,y,z) {
    batch.add(material,geometry.translate(x,y,z).rotateY(rotation))
  }
  function box(material,x,y,z,w,h,d) {add(material,new BoxGeometry(w,h,d),x,y,z)}
  function cylinder(material,x,y,z,top,bottom,h,sides=10) {
    add(material,new CylinderGeometry(top,bottom,h,sides),x,y,z)
  }
  function texture(name,file,tint) {
    const g=asset.g
    g.images??=[]; g.textures??=[]
    const source=g.images.push({uri:'../textures/'+file})-1
    const index=g.textures.push({source})-1
    g.materials.push({name,pbrMetallicRoughness:{baseColorTexture:{index},metallicFactor:0,roughnessFactor:.78},
      extras:{overviewTint:new Color(tint).toArray()}})
  }
  texture('街窗玻璃','front-hall-glazing.jpg','#526b74')
  return {add,box,cylinder,texture,finish(){batch.finish();asset.write()}}
}

function register(id,name,position,size,height,levels,description,aliases,extra={}) {
  const [x,z]=position
  const record={id,name,oid:id,position:[x,0,z],center:[x,-z],size,height,levels,
    area:size[0]*size[1],grade:'照片比例估算',style:'service',model:'buildings/'+id+'.glb',
    note:description,surface:description,facadeDescription:description,refs:[],aliases,...extra}
  const i=catalog.buildings.findIndex(b=>b.id===id)
  if(i<0)catalog.buildings.push(record)
  else catalog.buildings[i]={...catalog.buildings[i],...record}
}

function glazing(b,x,y,z,w,h) {
  b.box('街窗玻璃',x,y+h/2,z,w,h,.09)
  for(const u of [-w/2,-.78,0,.78,w/2])b.box('#adb7b1',x+u,y+h/2,z+.075,.066,h,.09)
  b.box('#a0aca9',x,y+h*.76,z+.08,w,.075,.09)
  for(const u of [-.11,.11])b.box('#c8ccc2',x+u,y+.93,z+.15,.033,.47,.05)
}

function planter(b,x,z,w) {
  b.box('#c1bbaa',x,.34,z,w,.58,.91)
  const count=Math.ceil(w/.63)
  for(let i=0;i<count;i++){
    const px=x-w/2+(i+.5)*w/count
    b.cylinder(i%3===1?'#874e55':'#667a47',px,.77,z,.34,.42,.46,8)
  }
}

function buildKiosks() {
  const id='fitness-walk-kiosks', position=[137,-262], rotation=Math.PI+.17
  const b=model(id,rotation),c=Math.cos(rotation),s=Math.sin(rotation)
  const row=[[121.2,-259.3,7.8,4.5,3.62],[137,-262,6.3,4.6,3.46],[153.6,-265,6.2,4.5,3.46]]
  for(const [i,[wx,wz,w,d,h]] of row.entries()){
    const dx=wx-position[0],dz=wz-position[1],x=c*dx-s*dz,z=s*dx+c*dz,front=z+d/2
    b.box('#8f8e81',x,.18,z,w+.24,.32,d+.30)
    b.box('#c19d73',x,h/2+.12,z,w,h,d)
    b.box('#a36f43',x,h+.17,z,w+.48,.15,d+.50)
    b.box('#bfaa87',x,h+.27,z,w+.40,.08,d+.43)
    glazing(b,x,.34,front+.057,w-.90,h-.91)
    b.box('#888979',x,.19,front+.38,w-.62,.24,.85)
    b.box('#969283',x,.115,front+.98,w-.84,.13,.49)
    b.box('街窗玻璃',x+w/2+.055,1.72,z,.07,2.24,d-1.10)
    b.box('#b8beb6',x+w/2+.095,1.72,z,.06,2.24,.07)
    if(i>0)planter(b,x-w/2-1.45,front-.35,2.1)
    if(i===1){
      const tx=x+w/2+2.35,tz=front-.50
      b.cylinder('#726d60',tx,1.47,tz,.046,.046,2.73)
      b.cylinder('#dbd5c2',tx,2.69,tz,.10,1.44,.47,8)
      b.cylinder('#7b8177',tx,.81,tz,.62,.62,.09,12)
      for(const side of [-1,1]){
        b.box('#73766c',tx+side*.86,.46,tz,.46,.13,.46)
        b.box('#4c534e',tx+side*.86,.24,tz,.15,.42,.15)
        b.box('#73766c',tx+side*1.06,.72,tz,.09,.45,.47)
      }
    }
  }
  b.finish()
  register(id,'沙地健身区旁服务亭',position,[40.5,7.3],3.93,1,
    '依圈图与街景布置三座独立浅褐色平顶小屋，面向步道设落地玻璃门、台阶、花箱和阳伞。间距和尺寸按照片估算。',
    ['服务亭','街亭','健身区旁小屋'])
}

function displays(b,x,w,kind) {
  if(kind==='telecom'||kind==='pancakes'){
    const fx=x-w*.32
    b.box('#a93438',fx,1.12,.90,.78,1.77,.64)
    b.box('#495e58',fx,1.14,1.24,.66,1.47,.04)
    for(let r=0;r<4;r++){
      b.box('#bdc5bb',fx,.50+r*.31,1.28,.62,.033,.04)
      for(let col=0;col<4;col++)b.box(['#94af69','#b46241','#c7af5b','#6d8993'][col],
        fx-.23+col*.15,.62+r*.31,1.28,.087,.16,.048)
    }
  }else if(kind==='fruit'){
    for(let i=0;i<3;i++){
      const px=x-w*.36+i*.72
      b.box('#86715b',px,.44,.96,.65,.42,.64)
      b.box(['#e2a655','#a4ad57','#bb7954'][i],px,.69,.96,.57,.10,.52)
    }
  }else if(kind==='barber'){
    for(let i=0;i<7;i++)b.cylinder(i%2?'#ab4749':'#ded9c9',x-w*.43,1.17+i*.13,.34,.075,.075,.13)
  }else if(kind==='coffee'||kind==='tea'){
    b.box('#4d4d45',x-w*.31,.64,1.06,.53,.85,.22)
    b.box('#e3d9c2',x-w*.31,.67,1.19,.43,.64,.045)
  }
}

function buildShops() {
  const id='you2-backstreet',plan=dorm.rooms
  const length=Math.hypot(...plan.axis), c=plan.axis[0]/length, s=plan.axis[1]/length
  // u increases southeast along the dorm. The shop row ends before the dorm doorway.
  const centerU=14.2,v=8.91,position=[dorm.position[0]+c*centerU+s*v,dorm.position[2]+s*centerU-c*v]
  const b=model(id,Math.atan2(s,-c)),span=shops.reduce((sum,shop)=>sum+shop[2],0)
  b.texture('街铺招牌',atlas,'#a8a18b')
  let left=-span/2
  for(const [row,[,color,w,kind]] of shops.entries()){
    const x=left+w/2
    b.box('#a6a194',x,.14,.67,w,.15,1.73)
    b.box('#49494b',x,2.99,.30,w-.02,.81,.68)
    b.box(color,x,3,.64,w-.045,.74,.05)
    const face=new PlaneGeometry(w-.12,.69),uv=face.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setY(i,(row+.014+(1-uv.getY(i))*.972)/shops.length)
    b.add('街铺招牌',face,x,3,.68)
    b.box('#c3afa0',left+.12,1.46,.025,.24,2.85,.37)
    glazing(b,x,.22,.11,w-.37,2.31)
    displays(b,x,w,kind)
    for(let floor=1;floor<plan.levels;floor++){
      const y=plan.base+floor*plan.rise
      b.box('#e0dfd8',x,y+.04,-.32,w,.24,2.64)
      b.box('#e0dfd8',left+.19,y+.56,.86,.36,1.07,.27)
      b.box('#b8876a',left+.16,y+1.62,-.16,.29,3.13,.31)
      for(const railY of [.31,.50,.69,.88,1.06])b.box('#424a50',x,y+railY,.94,w-.29,.078,.085)
      for(const shift of [-w*.24,w*.24])b.box('#424a50',x+shift,y+.59,.90,.049,.98,.061)
    }
    left+=w
  }
  b.finish()
  const names=shops.map(([name])=>name)
  register(id,'友园2号楼底商',position,[span,3.2],19.8,6,
    '满天星背街的连续门头、玻璃店面与楼上白色阳台按街景重建。部分铺名以可辨认的业态标记，铺宽、间距为照片估算。',
    ['友二底商','友2底商','满天星背街'],{shops:names})
  dorm.facadeDescription='满天星背街一侧为连续商铺，楼上为白色挑阳台、深灰横栏和砖色立柱。'
}

buildKiosks()
buildShops()
fs.writeFileSync(index,JSON.stringify(catalog,null,1)+'\n')
