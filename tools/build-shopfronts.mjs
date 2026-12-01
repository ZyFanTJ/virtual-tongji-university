import fs from 'node:fs'
import {edit} from './edit-model.mjs'

// Extract the sign rectangles and their original lettering from the detailed models.
// The street can then draw the same signs at every building level of detail.
const root=new URL('../public/campus/',import.meta.url)
const catalog=JSON.parse(fs.readFileSync(new URL('campus.json',root),'utf8'))
const marketNames=['罗森','吉祥馄饨','动感地带','粤兴发茶餐厅','肥锅港式米线','L’ORÉAL HAIRCUT','梦飨','学子书店','学子书店','同济大学主题邮局','潮汕粿条','全家','面霸','FA','AI云电脑','晨光文具']
const round=n=>Number(n.toFixed(5))
const rows=[]
for(const b of catalog.buildings.filter(b=>b.shops)){
  const {g,read}=edit(b.model)
  for(const p of g.meshes[0].primitives){
    const material=g.materials[p.material]
    if(!['Lettering','You4 atlas','街铺招牌'].includes(material.name))continue
    const market=material.name==='Lettering',you4=material.name==='You4 atlas'
    const names=market?marketNames:b.shops
    const columns=market?4:1, tiers=market?4:names.length+(you4?1:0)
    const texture=g.textures[material.pbrMetallicRoughness.baseColorTexture.index]
    const atlas=g.images[texture.source].uri.split('/').pop()
    const pos=read(p.attributes.POSITION),uv=read(p.attributes.TEXCOORD_0)
    for(let i=0;i<pos.length/3;i+=4){
      const corners=Array.from({length:4},(_,j)=>({
        x:pos[3*(i+j)],y:pos[3*(i+j)+1],z:pos[3*(i+j)+2],u:uv[2*(i+j)],v:uv[2*(i+j)+1],
      })).sort((a,b)=>a.u-b.u||a.v-b.v)
      const [left,,right,bottom]=corners
      const bounds=[left.u,left.v,right.u,bottom.v]
      const cell=Math.floor((left.v+bottom.v)*.5*tiers)*columns+Math.floor((left.u+right.u)*.5*columns)
      const name=names[cell]
      if(!name)continue // Merchandise shelves share the last row of the Youyuan 4 atlas.
      const dx=right.x-left.x,dz=right.z-left.z
      const center=[(left.x+right.x)/2,(left.y+bottom.y)/2,(left.z+right.z)/2]
      rows.push({building:b.id,name,atlas,center:center.map(round),yaw:round(Math.atan2(-dz,dx)),
        width:round(Math.hypot(dx,dz)),height:round(left.y-bottom.y),uv:bounds.map(round)})
    }
  }
}
const output=new URL('../src/campus/shopfronts.json',import.meta.url)
const json='[\n'+rows.map(row=>'  '+JSON.stringify(row)).join(',\n')+'\n]\n'
if(!fs.existsSync(output)||fs.readFileSync(output,'utf8')!==json)fs.writeFileSync(output,json)
console.log('店面招牌：'+rows.length+' 面')
