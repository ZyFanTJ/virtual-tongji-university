import fs from 'node:fs'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {BoxGeometry,Color} from 'three'
import {edit} from './edit-model.mjs'
import {roomLayout,storeyType} from '../src/campus/room-layout.js'

const root=new URL('../public/campus/',import.meta.url)
const catalog=JSON.parse(fs.readFileSync(new URL('campus.json',root)))
const labels=['现炒','面点','套餐','汤粥','二楼餐区','取餐区','值班室','楼梯','收银','冷藏饮品','更衣室','淋浴区','游泳馆','用餐区']
const sig=spawnSync('python',[fileURLToPath(new URL('bake-room-signs.py',import.meta.url))],{input:JSON.stringify(labels)})
if(sig.status)throw Error(sig.stderr.toString())
const unit=new BoxGeometry(),v=unit.attributes.position,n=unit.attributes.normal
for(const b of catalog.buildings.filter(b=>b.rooms)){
  const a=edit(b.model),g=a.g,p=b.rooms
  const revision=p.upperEntry!==undefined||['market','pool'].includes(p.kind)?2:1
  const previous=Number(g.extras?.roomsBaked)||0
  if(previous>=revision)continue
  g.images??=[];g.textures??=[]
  const oldImage=g.images.findIndex(i=>i.uri==='../textures/indoor-signs.png')
  const image=oldImage>=0?oldImage:g.images.push({uri:'../textures/indoor-signs.png'})-1
  const oldTexture=g.textures.findIndex(t=>t.source===image)
  const texture=oldTexture>=0?oldTexture:g.textures.push({source:image})-1
  const material=(name,pbr,extra={})=>g.materials.some(m=>m.name===name)?g.materials.findIndex(m=>m.name===name):g.materials.push({name,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.92,...pbr},...extra})-1
  const solid=material('室内陈设',{}, {emissiveFactor:[.033,.032,.028]})
  const luminous=material('室内灯带',{}, {emissiveFactor:[.95,.83,.59]})
  const lettering=material('室内指引',{baseColorTexture:{index:texture}},{doubleSided:true,emissiveFactor:[.13,.13,.13],emissiveTexture:{index:texture}})
  const cache=new Map(),angle=Math.atan2(p.axis[1],p.axis[0])
  for(let level=0;level<p.levels;level++){
    const key=storeyType(p,level)
    if(!cache.has(key)){
      const {boxes,signs}=roomLayout(p,level),primitives=[]
      function addMesh(positions,normals,indices,mat,extra){
        if(!indices.length)return
        const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
        positions.forEach((n,i)=>{const k=i%3;min[k]=Math.min(min[k],n);max[k]=Math.max(max[k],n)})
        primitives.push({attributes:{POSITION:a.accessor(Float32Array.from(positions),'VEC3',{min,max}),NORMAL:a.accessor(Float32Array.from(normals),'VEC3'),...extra},
          indices:a.accessor(Uint16Array.from(indices),'SCALAR'),material:mat})
      }
      for(const lit of [false,true]){
        const pos=[],normal=[],color=[],ix=[]
        for(const box of boxes.filter(b=>b.lit===lit)){
          const tint=new Color(box.color),start=pos.length/3
          for(let j=0;j<v.count;j++){
            pos.push(box.u+v.getX(j)*box.w,box.y+(v.getY(j)+.5)*box.h,box.v+v.getZ(j)*box.d)
            normal.push(n.getX(j),n.getY(j),n.getZ(j));color.push(tint.r,tint.g,tint.b)
          }
          for(const i of unit.index.array)ix.push(start+i)
        }
        if(ix.length)addMesh(pos,normal,ix,lit?luminous:solid,{COLOR_0:a.accessor(Float32Array.from(color),'VEC3')})
      }
      const pos=[],norm=[],uv=[],ix=[]
      for(const sign of signs){
        const idx=pos.length/3,{u,v,y,width}=sign,label=labels.indexOf(sign.label),height=Math.min(.54,width*.25)
        for(const [x,h,tx,ty] of [[1,0,0,1],[-1,0,1,1],[-1,1,1,0],[1,1,0,0]]){
          pos.push(u+x*width/2,y+h*height,v);norm.push(0,0,-1);uv.push(tx,(label+.02+.96*ty)/labels.length)
        }
        ix.push(idx,idx+1,idx+2,idx,idx+2,idx+3)
      }
      if(ix.length)addMesh(pos,norm,ix,lettering,{TEXCOORD_0:a.accessor(Float32Array.from(uv),'VEC2')})
      const old=g.nodes.find(n=>n.extras?.roomStorey===level)
      if(old){g.meshes[old.mesh].primitives=primitives;cache.set(key,old.mesh)}
      else cache.set(key,g.meshes.push({name:b.name+'室内'+key,primitives})-1)
    }
    if(previous)continue
    const node=g.nodes.push({mesh:cache.get(key),name:b.name+'室内'+(level+1),translation:[p.anchor[0],p.base+level*p.rise,p.anchor[1]],
      rotation:[0,-Math.sin(angle/2),0,Math.cos(angle/2)],extras:{roomStorey:level}})-1
    g.scenes[g.scene??0].nodes.push(node)
  }
  g.extras.roomsBaked=revision;a.write()
}
