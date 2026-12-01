import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PointLight, Vector3 } from 'three'
import {localLamp,lampStrength} from './world-time.js'
import {keyName} from '../ui/keymap.js'
import {shopChime} from './shop-chime.js'
import {shopProfile,shopIsOpen} from './shop-directory.js'

const staff = {
  print: ['打印店店员','你好，要打印论文还是装订资料？','黑白打印、彩印和装订都在这里，复印机在旁边。'],
  grocery: ['便利店店员','欢迎进来逛逛。骑车之前要带份点心吗？','货架上有饮料和零食。我帮你装好一份点心了。'],
  noodles: ['面馆师傅','面刚下锅。来一份打包，还是在这儿坐坐？','这份面给你装好了。选快捷栏里的餐盒就可以吃。'],
}
export function addShops(viewer,buildings,halls) {
  const unit=new BoxGeometry()
  const chime=shopChime()
  document.addEventListener('campusbell',()=>chime('bell'))
  const light=new PointLight(0xffd6a6,0,10,1.6)
  viewer.scene.add(light)
  const metal=new MeshLambertMaterial({color:0x394747})
  const glass=new MeshLambertMaterial({color:0x8fb2ae,transparent:true,opacity:.4,depthWrite:false})
  const entrances=[...buildings.flatMap(building=>building.interiors.map(record=>({...record,building}))),
    ...halls.map(b=>({...b.entryHall,kind:'hall',name:b.name,building:b}))]
  const shops=entrances.map(record=>{
    const {angle,door,kind,name}=record, c=Math.cos(angle),s=Math.sin(angle)
    const [x,,z]=door
    const root=new Group(),leaf=new Group()
    root.position.set(record.building.position[0]+x,.12,record.building.position[2]+z)
    root.rotation.y=-angle
    root.add(leaf);viewer.scene.add(root)
    const glow=new MeshBasicMaterial({color:0xffeac3,toneMapped:false})
    const hall=kind==='hall',lampHeight=hall?record.building.height-.48:2.76
    const panel=new Mesh(unit,glow),toggle=new Mesh(unit,glow)
    panel.position.set(0,lampHeight,3.35);panel.scale.set(hall?3.3:1.5,.09,.40)
    toggle.position.set(1.04,1.20,.19);toggle.scale.set(.20,.28,.09);root.add(panel)
    if(hall){
      for(const depth of [record.depth*.5,record.depth-3.2]){
        const strip=panel.clone();strip.position.z=depth;root.add(strip)
      }
    }else root.add(toggle)
    function part(mat,x,y,z,w,h,d){
      const m=new Mesh(unit,mat);m.scale.set(w,h,d);m.position.set(x,y,z);leaf.add(m)
    }
    part(glass,0,1.16,0,1.62,2.30,.055)
    for(const x of [-.82,.82])part(metal,x,1.17,0,.055,2.36,.10)
    for(const y of [.05,1.01,2.32])part(metal,0,y,0,1.68,.055,.10)
    part(metal,.61,1.12,-.09,.045,.39,.08)
    const profile=shopProfile(name,record.building.id)
    const shop={name,kind,root,leaf,open:false,slide:0,glow,manualLight:null,lastChime:-Infinity,profile,
      get trading(){return !profile||shopIsOpen(profile,viewer.clock.minutes)},
      lampPosition:root.localToWorld(new Vector3(0,hall?3.6:2.52,hall?record.depth*.44:3.35)),
      localX(x,z){return (x-root.position.x)*c+(z-root.position.z)*s},
      localZ(x,z){return -(x-root.position.x)*s+(z-root.position.z)*c},
      contains(x,y,z){return y<(hall?record.building.height:3.04) && y>=-.1 && Math.abs(this.localX(x,z))<(record.width?record.width/2-.10:2.57) &&
        this.localZ(x,z)>.10 && this.localZ(x,z)<(record.depth?record.depth-.12:7.65)},
    }
    const depth=record.clerkDepth??6.68,side=record.clerkSide??0
    if(!hall)shop.clerk={x:root.position.x-depth*s+side*c,z:root.position.z+depth*c+side*s,yaw:Math.PI-angle,
      name:staff[kind][0],greeting:staff[kind][1],reply:staff[kind][2],shop}
    return shop
  })
  const {explorer}=viewer,prompt=document.getElementById('doorPrompt'),insideLabel=document.getElementById('insideShop')
  let nearby=null, nearSwitch=false, interactionDistance=Infinity, previousInside, last=0
  function localShop(p){return shops.find(s=>s.contains(p.x,p.y,p.z))}
  function inDoor(shop,x,z,r){return Math.abs(shop.localX(x,z)-shop.leaf.position.x)<.85+r && Math.abs(shop.localZ(x,z))<.065+r}
  explorer.walls.addObstacle((x,z,low,high,r)=>high>.12&&low<2.46&&shops.some(s=>inDoor(s,x,z,r)))
  function useDoor(){
    if(!explorer.active||explorer.flying||!nearby||document.querySelector('dialog[open]'))return false
    if(nearSwitch){document.dispatchEvent(new Event('campusswitch'));nearby.manualLight=!(nearby.manualLight??nearby.trading);viewer.invalidate();return true}
    if(nearby.open && Math.abs(nearby.localX(explorer.position.x,explorer.position.z))<1.19 &&
        Math.abs(nearby.localZ(explorer.position.x,explorer.position.z))<.42)return true
    nearby.open=!nearby.open;document.dispatchEvent(new Event(nearby.open?'campusdooropen':'campusdoorclose'));viewer.invalidate();return true
  }
  function actionName(){return nearSwitch?((nearby.manualLight??nearby.trading)?'关灯':'开灯'):(nearby.open?'关门':'开门')}
  explorer.addInteraction(()=>nearby?{distance:interactionDistance,door:true,label:actionName()+' · '+nearby.name,use:useDoor}:null)
  prompt.onclick=useDoor
  viewer.onAnimationFrame(now=>{
    const dt=Math.min(.05,(now-last)/1000);last=now
    nearby=null;nearSwitch=false;interactionDistance=Infinity
    const p=explorer.position
    const active=explorer.active&&!explorer.flying&&!document.querySelector('dialog[open]')
    let animating=false
    let nearestLamp=null,minDistance=20**2
    for(const shop of shops){
      shop.root.visible=viewer.camera.position.distanceToSquared(shop.root.position)<190**2
      const on=shop.manualLight??shop.trading
      shop.glow.color.setHex(on?0xffe4ae:0x8b8f86)
      const lampDistance=viewer.camera.position.distanceToSquared(shop.lampPosition)
      if(on&&lampDistance<minDistance){nearestLamp=shop;minDistance=lampDistance}
      if(active&&p.y<1.7){
        const x=shop.localX(p.x,p.z),z=shop.localZ(p.x,p.z)
        const atSwitch=shop.kind!=='hall'&&shop.contains(p.x,p.y,p.z)&&Math.hypot(x-1.04,z-.32)<.76
        const distance=atSwitch?Math.hypot(x-1.04,z-.32):Math.hypot(x,z)
        if(distance<2.15&&distance<interactionDistance){nearby=shop;nearSwitch=atSwitch;interactionDistance=distance}
      }
      const target=shop.open?1:0
      if(shop.slide!==target){
        // Do not close onto someone who stepped into the threshold.
        if(!shop.open && inDoor(shop,p.x,p.z,.38))shop.open=true
        shop.slide=shop.open?Math.min(1,shop.slide+dt*2.2):Math.max(0,shop.slide-dt*2.2)
        shop.leaf.position.x=-1.75*shop.slide*shop.slide*(3-2*shop.slide)
        animating=true
      }
    }
    if(nearestLamp){
      light.position.copy(nearestLamp.lampPosition);localLamp.value.copy(light.position)
    }
    light.intensity=nearestLamp?11:0;lampStrength.value=nearestLamp?1.1:0
    const occupied=explorer.active&&!explorer.flying?localShop(p):undefined
    if(explorer.active && occupied!==previousInside){
      if(occupied && occupied.kind!=='hall' && now-occupied.lastChime>3500){chime(occupied.kind);occupied.lastChime=now}
      previousInside=occupied
    }
    const inside=active&&localShop(p)
    insideLabel.hidden=!inside
    if(inside&&insideLabel.textContent!==inside.name)insideLabel.textContent=inside.name
    prompt.hidden=!nearby
    if(nearby){
      const label=keyName('KeyE')+' · '+actionName()+' · '+nearby.name
      if(prompt.textContent!==label)prompt.textContent=label
    }
    return animating
  })
  return {useDoor,localShop,clerks:shops.map(s=>s.clerk).filter(Boolean),locations:shops.filter(s=>s.clerk)}
}
