import {meetPet} from './pet-life.js'
import {fadeNearCamera} from '../viewer/near-camera-fade.js'
import {command,keyName} from '../ui/keymap.js'
import {touchLayout} from '../ui/touch-input.js'
import {DynamicDrawUsage, InstancedMesh, BoxGeometry, Color, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshLambertMaterial, Vector3} from 'three'

const fur = new IcosahedronGeometry(1,1), block = new BoxGeometry(1,1,1)
const ear = new ConeGeometry(1,1,3), bowl = new CylinderGeometry(1,.78,1,10)
const palette = new Map()
function part(parent,geometry,color,x,y,z,w,h,d){
  if(!palette.has(color))palette.set(color,new MeshLambertMaterial({color:new Color(color),flatShading:true}))
  const mesh=new Mesh(geometry,palette.get(color))
  mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh)
  return mesh
}
function animal(cat,x,z){
  const root=new Group(),body=new Group(),head=new Group(),tail=new Group()
  root.name=cat?'满天星 · 橘猫':'满天星 · 小黄狗'
  root.add(body);body.add(head,tail)
  root.position.set(x,.11,z)
  const coat=cat?'#d7924f':'#ad774b',cream='#f0ddbc',dark='#423730'
  const height=cat?.27:.41,length=cat?.23:.31
  part(body,fur,coat,0,height,0,cat?.13:.18,cat?.14:.20,length)
  head.position.set(0,height+.12,length*.74)
  part(head,fur,coat,0,0,0,.145,.13,.13)
  for(const side of [-1,1]){
    if(cat){
      part(head,ear,coat,side*.085,.132,-.02,.069,.15,.065).rotation.z=-side*.13
      part(head,ear,'#c98a7a',side*.086,.137,.014,.038,.092,.027)
    }else part(head,fur,dark,side*.14,-.015,-.02,.055,.14,.087)
    part(head,fur,dark,side*.063,.016,.115,.017,.02,.014)
  }
  part(head,fur,cream,0,-.047,.11,.086,.057,cat?.05:.11)
  part(head,fur,dark,0,-.022,cat?.151:.202,.032,.021,.021)
  if(cat)for(const side of [-1,1])part(body,block,'#ad6a3e',0,height+.115,side*.065,.13,.035,.037)
  else part(body,fur,'#45736d',0,height+.065,.17,.148,.134,.052)
  const legs=[]
  for(const side of [-1,1])for(const end of [-1,1]){
    const leg=new Group();leg.position.set(side*(cat?.08:.115),height,end*length*.58);body.add(leg)
    part(leg,fur,coat,0,-height*.42,0,.047,height*.48,.052)
    part(leg,fur,cream,0,-height*.85,.018,.049,height*.15,.060)
    legs.push(leg)
  }
  tail.position.set(0,height+.045,-length*.8)
  part(tail,fur,coat,0,.12,-.068,.046,.17,.048).rotation.x=-.44
  part(tail,fur,cat?cream:dark,0,.257,-.105,.041,.068,.041)
  const toy=part(root,fur,'#bd5845',0,.058,.46,.06,.06,.06)
  const dish=part(root,bowl,'#617e76',0,.034,.42,.105,.068,.105)
  part(dish,fur,'#926d48',0,.5,0,.68,.35,.68)
  toy.visible=dish.visible=false
  return {root,body,head,legs,tail,toy,dish,cat,x,z,phase:cat?0:2,action:'',since:0}
}
export function addMarketPets(viewer,world,player){
  const pets=[animal(true,285.1,-293.45),animal(false,281.2,-292.6)]
  for(const pet of pets){
    pet.character=world.register({id:pet.cat?'market-cat':'market-dog',name:pet.cat?'橘猫':'小黄狗',controller:'resident',species:'animal'})
    pet.character.position=pet.root.position
  }
  const {explorer}=viewer, {walls}=explorer
  // Animate the joints individually, but draw both animals in one batch per shape.
  const counts=new Map(),batches=new Map(),paint=fadeNearCamera(new MeshLambertMaterial({flatShading:true}))
  for(const pet of pets)pet.root.traverse(part=>{
    if(part.isMesh)counts.set(part.geometry,(counts.get(part.geometry)??0)+1)
  })
  for(const [geometry,count] of counts){
    const batch=new InstancedMesh(geometry,paint,count)
    batch.count=0;batch.frustumCulled=false
    batch.instanceMatrix.setUsage(DynamicDrawUsage)
    batches.set(geometry,batch);viewer.scene.add(batch)
  }
  const dialog=document.getElementById('petVisit'),line=dialog.querySelector('output')
  let visiting=null,last=0
  function open(pet){
    visiting=pet; pet.root.rotation.y=Math.atan2(explorer.position.x-pet.root.position.x,explorer.position.z-pet.root.position.z)
    dialog.querySelector('h2').textContent=pet.cat?'满天星的橘猫':'满天星的小黄狗'
    line.textContent=(pet.character.relationships[player.id]??0)>=2?'它认出了你，主动凑过来。':pet.cat?'它停下来，抬头看着你。':'它朝你摇了摇尾巴。'
    explorer.pauseInput();if(document.pointerLockElement)document.exitPointerLock()
    dialog.querySelector('form button').textContent=touchLayout.matches?'离开':keyName('KeyF')+' · 离开'
    dialog.showModal();viewer.invalidate()
  }
  dialog.addEventListener('click',e=>{
    const action=e.target.closest('[data-pet-action]')?.dataset.petAction
    if(!visiting||!action)return
    line.textContent=meetPet(world,player,visiting.character,action,visiting.cat)
    if(visiting.character.action!==visiting.lastAction){
      visiting.lastAction=visiting.character.action;visiting.since=performance.now()
    }
    viewer.invalidate()
  })
  dialog.addEventListener('keydown',e=>{
    if(command(e.code)==='KeyF'&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
      e.preventDefault();e.stopPropagation();dialog.close()
    }
  })
  dialog.addEventListener('close',()=>{visiting=null;explorer.resumeMouseLook();viewer.invalidate()})
  explorer.addInteraction(()=>{
    let nearest=null,best=2.7
    for(const pet of pets){
      const p=pet.root.position,me=explorer.position,d=Math.hypot(p.x-me.x,p.z-me.z)
      if(d>=best||Math.abs(p.y-me.y)>1.05)continue
      let clear=true
      for(let t=.25;t<d;t+=.25)if(walls.cameraBlocked(me.x+(p.x-me.x)*t/d,me.z+(p.z-me.z)*t/d,p.y+.35,p.y+.49,.06)){clear=false;break}
      if(clear){nearest=pet;best=d}
    }
    return nearest?{distance:best,label:nearest.cat?'和橘猫互动':'和小黄狗互动',use:()=>open(nearest)}:null
  })
  const target=new Vector3()
  viewer.onAnimationFrame(now=>{
    const dt=Math.min(.08,(now-last)/1000);last=now
    for(const batch of batches.values())batch.count=0
    let visible=false
    for(const pet of pets){
      const {root,head,body,legs,tail,toy,dish,cat}=pet,p=root.position
      root.visible=viewer.camera.position.distanceToSquared(p)<65**2
      if(!root.visible)continue
      visible=true
      const elapsed=(now-pet.since)*.001
      const tired=(pet.character.needs.restUntil??0)>world.date()
      world.routine(pet.character,tired?'rest':'watch')
      const behavior=world.current(pet.character)
      pet.action=pet.character.action?.kind??''
      let stride=0
      const me=explorer.position,dxToPlayer=me.x-p.x,dzToPlayer=me.z-p.z
      const greeting=explorer.active&&explorer.drivingSpeed===null&&Math.abs(me.y-p.y)<.8&&dxToPlayer**2+dzToPlayer**2<1.4**2
      if(greeting&&!pet.action)root.rotation.y=Math.atan2(dxToPlayer,dzToPlayer)
      const follows=!tired && (pet.character.relationships[player.id]??0)>=2 && explorer.active && !explorer.flying &&
        explorer.drivingSpeed===null && Math.abs(me.y-p.y)<.8 && Math.hypot(me.x-pet.x,me.z-pet.z)<4.5
      if(visiting!==pet&&!pet.action&&!greeting&&!tired){
        pet.phase+=dt*.43
        target.set(pet.x+1.25*Math.sin(pet.phase),p.y,pet.z+.65*Math.sin(2*pet.phase))
        if(follows)target.set(me.x,p.y,me.z)
        const dx=target.x-p.x,dz=target.z-p.z,d=Math.hypot(dx,dz)
        if(d>.015 && (follows||Math.cos(pet.phase*.7)>-.55)){
          const step=Math.min(d,dt*(cat?.55:.75)),x=p.x+step*dx/d,z=p.z+step*dz/d
          const y=walls.floorAt(x,z,p.y+.21)
          if(Math.abs(y-p.y)<.22&&!walls.blocked(x,z,y+.09,y+.45,.16)){
            p.set(x,y,z);root.rotation.y=Math.atan2(dx,dz);stride=Math.sin(now*.012)*.39
          }
        }
      }
      const wave=Math.sin(elapsed*8),play=behavior==='chase'
      const leap=play?Math.max(0,wave):0
      body.scale.y=behavior==='rest'?.70:1
      body.position.set(0,leap*.12,leap*.21)
      head.rotation.x=behavior==='eat'?.64+.12*wave:play?.25:behavior==='sniff'?.42:0
      head.rotation.z=behavior==='nuzzle'?.27*Math.sin(elapsed*4):0
      tail.rotation.z=Math.sin(now*(cat?.004:.008))*(behavior==='nuzzle'?.68:.30)
      for(let i=0;i<legs.length;i++)legs[i].rotation.x=(i===0||i===3?1:-1)*stride+leap*.34
      toy.visible=play;toy.position.z=.48+leap*.32;dish.visible=behavior==='eat'
      root.updateMatrixWorld()
      root.traverseVisible(part=>{
        if(!part.isMesh)return
        const batch=batches.get(part.geometry),slot=batch.count++
        batch.setMatrixAt(slot,part.matrixWorld);batch.setColorAt(slot,part.material.color)
      })
    }
    for(const batch of batches.values()){
      batch.visible=batch.count>0
      if(batch.visible){batch.instanceMatrix.needsUpdate=true;batch.instanceColor.needsUpdate=true}
    }
    return visible
  })
  return pets
}
