import {body,overlap,touchesCircle} from '../viewer/contacts.js'
import {fadeNearCamera} from '../viewer/near-camera-fade.js'
import {resident} from './residents.js'
import {residentConversation} from '../ui/resident-conversation.js'
import {residentRoutine,greetPassingResident} from './resident-life.js'
import {keyName} from '../ui/keymap.js'
import {touchLayout} from '../ui/touch-input.js'
import {figure,armAngle} from '../viewer/figure.js'
import { BoxGeometry, DynamicDrawUsage, InstancedMesh, MeshLambertMaterial, Object3D, TorusGeometry } from 'three'

import {routes,residentPath} from './resident-routes.js'
import {residentMover} from './resident-motion.js'

const kinds = {
  student: { names:['背书包的同学','散步的同学','刚下课的同学'], greetings:['嗨！我刚下课，准备去吃点东西。','你好呀，要一起走一段吗？','今天想换条路回宿舍。你也在逛校园？'] },
  bike: { names:['骑车的同学'], greetings:['等一下，我扶稳车。你想问路吗？'] },
  cart: { names:['校园车司机'], greetings:['你好，我停一下。你要去哪儿？'] },
}
export function addCampusTraffic(viewer,shops,street,characters,player,dialogueController) {
  const actors = []
  const start = performance.now()
  for (const spec of routes) {
    spec.kinds.forEach(kind => {
      const id=actors.length,type=kinds[kind],path=residentPath(spec,id,kind)
      actors.push({kind,path,place:spec.place,name:type.names[id%type.names.length],
        greeting:type.greetings[id%type.greetings.length],pieces:figure(kind,id),pausedAt:null,
        routeTime:0,direction:1,x:0,z:0,yaw:0})
    })
  }
  for(const clerk of shops.clerks){
    actors.push({...clerk,kind:'clerk',counter:{x:clerk.x,z:clerk.z,yaw:clerk.yaw},pausedAt:null,pieces:figure('student',actors.length)})
  }
  actors.push({kind:'guard',place:'front',pausedAt:null,
    x:-185.3,z:279.6,yaw:2.5,pieces:figure('guard',0),greeting:'你好，第一次来嘉定校区？',
    get reply(){return '你现在在嘉定校区正门。'+(touchLayout.matches?'点左上角地图':'按 '+keyName('Tab')+' 打开全图')+'，选 4 就到满天星广场。橘猫和小黄狗常在广场入口溜达。'}})
  const counts={}
  for(const [id,actor] of actors.entries()){
    const i=counts[actor.kind]??0
    const profile=resident(actor.kind,i,actor.shop?.name??actor.place)
    const skills=actor.kind==='guard'?['patrol']:actor.shop?(actor.shop.kind==='print'?['bind','service']:['service']):[]
    actor.character=characters.register({...profile,controller:'resident',skills})
    actor.person=actor.character
    actor.character.position=actor
    actor.collider=body(actor.kind==='guard'?'student':actor.kind);actor.proposal=body(actor.kind==='guard'?'student':actor.kind)
    actor.appearance=id;counts[actor.kind]=i+1
    actor.travelled=0
  }
  const {walls}=viewer.explorer
  const trafficHit=(x,z,low,high,r)=>actors.some(a=>touchesCircle(a.collider,x,z,low,high,r))
  walls.addObstacle(trafficHit)
  let lastFrame=performance.now()
  function obstructed(proposal,actor){
    if(viewer.explorer.blocksActor(proposal)||actors.some(b=>b!==actor&&overlap(proposal,b.collider)))return true
    const {x,y,z,r,dx,dz}=proposal
    for(const s of (proposal.half?[-1,0,1]:[0])){
      if(walls.blocked(x+dx*s,z+dz*s,y+.32,y+proposal.height,r,trafficHit))return true
    }
    return false
  }
  const advance=residentMover(walls,obstructed)
  const cube=new BoxGeometry(), tyre=new TorusGeometry(1,.095,4,10).rotateY(Math.PI/2)
  const material=fadeNearCamera(new MeshLambertMaterial())
  function batch(geometry,capacity) {
    const mesh=new InstancedMesh(geometry,material,capacity)
    mesh.count=0; mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    viewer.scene.add(mesh)
    return mesh
  }
  const boxes=batch(cube,actors.reduce((n,a)=>n+a.pieces.length,0)), wheels=batch(tyre,actors.length*2)
  const root=new Object3D(), part=new Object3D()
  street.attach(actors)
  const conversation=residentConversation(viewer,street,characters,player,dialogueController)
  let nextEncounter=0,wasWaving=false
  document.addEventListener('campusbell',()=>{
    const feet=viewer.explorer.position,yaw=viewer.explorer.yaw,speaking=conversation.speaker
    for(const a of actors){
      if(a.kind!=='student'||a===speaking||a.asleep)continue
      const dx=a.x-feet.x,dz=a.z-feet.z,d=Math.hypot(dx,dz)
      if(d>10 || -dx*Math.sin(yaw)-dz*Math.cos(yaw)<d*.45 || !street.sight(a,feet,10))continue
      const side=dx*Math.cos(yaw)-dz*Math.sin(yaw)<0?-1:1
      a.yielding={start:performance.now(),x:Math.cos(yaw)*side,z:-Math.sin(yaw)*side,yaw:Math.atan2(-dx,-dz)}
    }
  })
  viewer.onAnimationFrame(now=>{
    const elapsedFrame=Math.max(0,(now-lastFrame)/1000),dt=Math.min(.25,elapsedFrame);lastFrame=now
    boxes.count=wheels.count=0
    const eye=viewer.camera.position, feet=viewer.explorer.position
    const mayTalk=viewer.explorer.active && viewer.explorer.drivingSpeed===null && !viewer.explorer.flying && !document.querySelector('dialog[open]')
    const inside=shops.localShop(feet),speaking=conversation.speaker
    const {active,ending,finished,seconds}=street.state
    const context={active,ending,finished,seconds,minutes:viewer.clock.minutes}
    const waving=viewer.explorer.networkState()?.doing==='wave'
    const waveStarted=waving&&!wasWaving
    wasWaving=waving
    let closest=null, best=3.6**2, animate=false
    for (const actor of actors) {
      const path=actor.path
      const scheduled=street.pose(actor)
      const together=actor.companyUntil>now
      const paused=viewer.pausedResidents?.has(actor.person.name)
      const occupied=together||actor===speaking||paused
      const elapsed=((actor.pausedAt??now)-start)*.001-(actor.rested??0)
      if(path&&!scheduled&&!occupied)actor.routeTime+=(actor.collider.active?dt:elapsedFrame)*actor.direction
      if(actor.asleep || eye.y>85 || (!scheduled && path && Math.hypot(eye.x-path.cx,eye.z-path.cz)>path.reach+96)){actor.collider.active=false;continue}
      if(path&&!scheduled)path.sample(actor.routeTime,actor)
      if(!paused)actor.pausePoint=null
      if(actor.counter&&!occupied){
        const shift=elapsed+actor.appearance*3.7,period=27+actor.appearance%7,t=shift%period
        const fraction=Math.max(0,Math.min(1,(t-6)/2.8,(period-3-t)/2.8))
        const side=Math.floor(shift/period)%2?-.73:.88
        const {x,z,yaw}=actor.counter
        actor.x=x+fraction*(side*Math.cos(yaw)+.24*Math.sin(yaw))
        actor.z=z+fraction*(-side*Math.sin(yaw)+.24*Math.cos(yaw))
        actor.yaw=yaw
      }
      if(actor.kind==='guard' && !occupied){
        const phase=elapsed%52,progress=Math.min(1,Math.max(0,(phase-9)/7),Math.max(0,(37-phase)/7))
        actor.x=-185.3+progress*2.5;actor.z=279.6-progress*1.4
        actor.yaw=progress>0&&progress<1?(phase<20?2.08:-1.06):2.5
        actor.walking=progress>0&&progress<1
      }

      if((together||actor===speaking&&!scheduled)&&actor.collider.active){
        actor.detour=null;actor.x=actor.collider.x;actor.z=actor.collider.z;actor.walking=false
      }
      if ((actor.x-eye.x)**2+(actor.z-eye.z)**2>95**2 && (!actor.collider.active||(actor.collider.x-eye.x)**2+(actor.collider.z-eye.z)**2>95**2)){actor.collider.active=false;continue}
      if(path)animate=true
      if(paused){
        actor.pausePoint??=actor.collider.active?{x:actor.collider.x,z:actor.collider.z}:{x:actor.x,z:actor.z}
        actor.x=actor.pausePoint.x;actor.z=actor.pausePoint.z;actor.detour=null;actor.yielding=null
      }
      if(actor.yielding){
        const y=actor.yielding,t=(now-y.start)/1000
        if(t>=2.7)actor.yielding=null
        else{
          const offset=Math.min(1,t*3,(2.7-t)*2)*.82,nx=actor.x+y.x*offset,nz=actor.z+y.z*offset
          if(!viewer.explorer.walls.blocked(nx,nz)){actor.x=nx;actor.z=nz}
          actor.yaw=y.yaw;animate=true
        }
      }
      const speed=scheduled?2.65:path?path.speed*1.22:actor.counter ? .72 : 1.1
      if(!advance(actor,dt,now,speed))continue
      if(path&&!scheduled){
        if(actor.blockedFor>3.5){
          actor.direction*=-1
          actor.routeTime=actor.lastClearTime??actor.routeTime
          actor.detour=null;actor.blockedFor=0
        }else if(!actor.held&&!actor.detour?.length&&actor.walked>.003)actor.lastClearTime=actor.routeTime
      }
      actor.travelled+=actor.walked
      if(actor===speaking&&Math.hypot(actor.x-feet.x,actor.z-feet.z)>4.6)conversation.leaveForMeeting()
      const moving=actor.walked>.002&&!together&&actor!==speaking
      if(actor!==speaking)characters.routine(actor.character,paused?'wait':residentRoutine(actor,context,moving))
      const d2=(actor.x-feet.x)**2+(actor.z-feet.z)**2
      const knowsPlayer=actor.character.relationships[player.id]>0||actor.person.visits>0
      const greetsOnArrival=!actor.greeted&&now>=(actor.nextGreeting??0)&&(knowsPlayer||actor.kind==='guard')
      if(mayTalk&&d2<6**2&&(waveStarted||greetsOnArrival)&&street.sight(actor,feet,6)){
        if(characters.act(actor.character,'wave',{target:player,range:6,duration:1900})){
          actor.greeted=true;actor.nextGreeting=now+90000
        }
      }else if(d2>15**2)actor.greeted=false
      if(mayTalk && feet.y<2.2 && d2<best && (actor.shop??shops.localShop({x:actor.x,y:.12,z:actor.z}))===inside) { closest=actor; best=d2 }
      const kind=actor.waveUntil>now?'wave':characters.current(actor.character)
      if(actor.kind==='guard'||actor.shop||actor.character.action)animate=true
      root.position.set(actor.x,actor.collider.y,actor.z)
      const facing=together&&actor.companion?actor.companion:feet
      let heading=(actor===speaking||kind==='wave'&&actor.character.action?.target===player.id||together) && (actor.kind==='student'||actor.kind==='guard'||actor.shop) ? Math.atan2(facing.x-actor.x,facing.z-actor.z) : actor.yaw
      if(actor.counter&&!moving&&!occupied&&kind!=='wave')heading=actor.counter.yaw
      if(kind==='point'&&actor.kind==='guard')heading=Math.atan2(285-actor.x,-293-actor.z)
      if(actor.justAppeared||actor.drawYaw===undefined)actor.drawYaw=heading
      const turn=Math.atan2(Math.sin(heading-actor.drawYaw),Math.cos(heading-actor.drawYaw))
      actor.drawYaw+=Math.max(-5*dt,Math.min(5*dt,turn))
      root.rotation.y=actor.drawYaw
      root.updateMatrix()
      const swing=moving?Math.sin(actor.travelled*(kind==='jog'?3.4:4.3))*(kind==='jog'?1.45:1):0
      for (const p of actor.pieces) {
        if(p.showFor&&!p.showFor.includes(kind))continue
        const mesh=p.wheel?wheels:boxes, i=mesh.count++
        const arm=p.arm?armAngle(kind,Math.sign(p.x),now*.001):0
        const pivot=p.arm||p.motion ? (p.y < .7 ? .72 : 1.26)-p.y : 0
        const angle=arm||swing*p.motion*.48
        part.position.set(p.x,p.y+pivot*(1-Math.cos(angle)),p.z-pivot*Math.sin(angle))
        part.rotation.x=p.tilt+angle+(p.roll?actor.travelled/.34:0)
        part.scale.set(p.w,p.h,p.d); part.updateMatrix()
        part.matrix.premultiply(root.matrix)
        mesh.setMatrixAt(i,part.matrix); mesh.setColorAt(i,p.color)
      }
    }
    if(now>=nextEncounter){
      nextEncounter=now+1700
      greetPassingResident(actors,characters,now,street.sight,a=>a===speaking||
        street.active&&['江澈','林栀'].includes(a.person.name)&&(!context.ending||context.seconds<context.finished+70),street.story)
    }
    for (const mesh of [boxes,wheels]) {
      mesh.visible=mesh.count>0
      if (mesh.visible) { mesh.instanceMatrix.needsUpdate=true; mesh.instanceColor.needsUpdate=true }
    }
    conversation.select(closest)
    return animate
  })
  return actors
}
