import {body,place,overlap,touchesCircle} from '../viewer/contacts.js'
import {resident,respond,portrait} from './residents.js'
import {command,keyName} from '../ui/keymap.js'
import { figure } from '../viewer/figure.js'
import { BoxGeometry, DynamicDrawUsage, InstancedMesh, MeshLambertMaterial, Object3D, TorusGeometry } from 'three'

// Endpoints follow the paved strips of the campus ground mesh (metres, X/Z).
// Two parallel lanes and round ends keep traffic circulating without reversing.
const routes = [
  { ends: [257,-291.4,397,-306.1], width: .64, place: 'market', traffic: ['student','student','bike','student','student'] },
  { ends: [407,-353,417,-294], width: .92, place: 'market', traffic: ['cart','bike'] },
  { ends: [263,-379,198,-282], width: .94, place: 'market', traffic: ['bike','cart'] },
  { ends: [146,-224,94,-143], width: .94, place: 'star', traffic: ['cart','bike'] },
  { ends: [-163,5,-157.5,114], width: .65, place: 'lake', traffic: ['student','bike','student'] },
  { ends: [-162,116,-202,130.6], width: .9, place: 'lake', traffic: ['cart'] },
  { ends: [-225,161,-162,216], width: .9, place: 'academic', traffic: ['cart','bike'] },
  { ends: [235,226,309,226], width: .6, place: 'front', traffic: ['student','student','bike'] },
  { ends: [241,2,344,74], width: .94, place: 'front', traffic: ['cart','bike'] },
]
const nearbyLines = {
  market: '想找吃的？秋谷苑小食堂就在友园 4 号楼底商对面。沿着门头走，还能看到粉面馆和天然果汁吧。',
  star: '你也来看仰望星空？抬头看看，站近和站远看起来很不一样。',
  lake: '我喜欢沿济海散步。想去图书馆的话，可以先到湖边认认方向。',
  academic: '这一带是教学区。我第一次来还绕了一圈才找到要去的楼。',
  front: '这边靠近校前区，换到俯瞰视角就很好认路了。',
}
const kinds = {
  student: { names:['背书包的同学','散步的同学','刚下课的同学'], greetings:['嗨！我刚下课，准备去吃点东西。','你好呀，要一起走一段吗？','今天想换条路回宿舍。你也在逛校园？'], speed:1.18 },
  bike: { names:['骑车的同学'], greetings:['等一下，我扶稳车。你想问路吗？'], speed:3.5 },
  cart: { names:['校园车司机'], greetings:['你好，我停一下。你要去哪儿？'], speed:4.2 },
}
function loop(spec) {
  const [x,z,bx,bz] = spec.ends, radius = spec.width
  const length = Math.hypot(bx-x,bz-z), arc = Math.PI*radius
  const dx = (bx-x)/length, dz = (bz-z)/length
  const perimeter = 2*(length+arc)
  return {
    perimeter, cx:(x+bx)/2, cz:(z+bz)/2, reach:length/2+radius,
    sample(distance, actor) {
      let s = distance%perimeter, along, side, turn
      if (s<length) { along=s; side=radius; turn=0 }
      else if ((s-=length)<arc) {
        turn=s/radius; along=length+radius*Math.sin(turn); side=radius*Math.cos(turn)
      } else if ((s-=arc)<length) { along=length-s; side=-radius; turn=Math.PI }
      else {
        turn=Math.PI+(s-length)/radius; along=radius*Math.sin(turn); side=radius*Math.cos(turn)
      }
      actor.x=x+along*dx+side*dz; actor.z=z+along*dz-side*dx
      actor.yaw=Math.atan2(dx,dz)-turn
    },
  }
}

export function addCampusTraffic(viewer,shops,street,dialogueController) {
  const actors = []
  const start = performance.now()
  for (const spec of routes) {
    const path=loop(spec)
    spec.traffic.forEach((kind,i) => {
      const id=actors.length, type=kinds[kind]
      const offset=((i+.49)/spec.traffic.length)*path.perimeter
      actors.push({kind, type, path, place:spec.place, name:type.names[id%type.names.length],
        greeting:type.greetings[id%type.greetings.length], pieces:figure(kind,id), offset, pausedAt:null, x:0,z:0,yaw:0})
    })
  }
  for(const clerk of shops.clerks){
    actors.push({...clerk,kind:'clerk',type:{speed:0},offset:0,pausedAt:null,pieces:figure('student',actors.length)})
  }
  actors.push({kind:'guard',place:'front',type:{speed:0},offset:0,pausedAt:null,
    x:-185.3,z:279.6,yaw:2.5,pieces:figure('guard',0),greeting:'你好，第一次来嘉定校区？',
    reply:'这里是正门校名石。按 Tab 打开全图，可以找到满天星广场和图书馆。'})
  const counts={}
  for(const [id,actor] of actors.entries()){
    const i=counts[actor.kind]??0
    actor.person=resident(actor.kind,i,actor.shop?.name??actor.place)
    actor.collider=body(actor.kind==='guard'?'student':actor.kind);actor.proposal=body(actor.kind==='guard'?'student':actor.kind)
    actor.appearance=id;counts[actor.kind]=i+1
    actor.speed=actor.type.speed*(.90+(id*7%16)*.016)
    actor.stroll=actor.kind==='student'?{period:32+(id*7%19),pause:3+id%5}:null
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
  function advance(actor,dt,scheduled){
    const b=actor.collider,p=actor.proposal,oldYaw=actor.bodyYaw
    const dx=actor.x-b.x,dz=actor.z-b.z,d=Math.hypot(dx,dz)
    // The timetable may change abruptly. Move a visible resident continuously.
    const maxDistance=scheduled?Math.min(d,Math.max(.035,dt*2.6)):d
    const fresh=!b.active, travel=fresh?0:maxDistance
    const steps=Math.min(96,Math.max(1,Math.ceil(travel/.18)))
    const fromX=b.x,fromZ=b.z
    let held=false
    for(let i=1;i<=steps;i++){
      const k=d?travel/d*i/steps:0,x=fresh?actor.x:fromX+dx*k,z=fresh?actor.z:fromZ+dz*k
      const y=walls.floorAt(x,z,Math.max(.65,(b.active?b.y:0)+.34))
      place(p,x,y,z,actor.yaw)
      if(y<-.4||obstructed(p,actor)){held=true;break}
      place(b,x,y,z,actor.yaw);actor.bodyYaw=actor.yaw
    }
    if(!b.active)return false
    if(held){
      if(!scheduled&&actor.pausedAt===null)actor.rested=(actor.rested??0)+dt
      actor.yaw=actor.bodyYaw??oldYaw??actor.yaw
    }
    actor.x=b.x;actor.z=b.z;actor.held=held
    return true
  }
  const cube=new BoxGeometry(), tyre=new TorusGeometry(1,.095,4,10).rotateY(Math.PI/2)
  const material=new MeshLambertMaterial()
  function batch(geometry,capacity) {
    const mesh=new InstancedMesh(geometry,material,capacity)
    mesh.count=0; mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    viewer.scene.add(mesh)
    return mesh
  }
  const boxes=batch(cube,actors.reduce((n,a)=>n+a.pieces.length,0)), wheels=batch(tyre,actors.length*2)
  const root=new Object3D(), part=new Object3D()
  const dialog=document.getElementById('conversation')
  const ask=document.getElementById('askNearby'), speech=document.getElementById('speech')
  street.attach(actors)
  const poster=document.getElementById('askPoster')
  const topics=[ask,document.getElementById('askLife'),document.getElementById('askPast'),poster]
  let nearest=null, speaking=null, turn=null
  viewer.explorer.addInteraction(()=>{
    if(!nearest)return null
    const p=viewer.explorer.position,distance=Math.hypot(nearest.x-p.x,nearest.z-p.z)
    return distance<=3.6?{distance,label:'与'+nearest.person.name+'交谈',use:talk}:null
  })
  function talk() {
    if (!nearest || !viewer.explorer.active || viewer.explorer.flying || document.querySelector('dialog[open]')) return
    speaking=nearest; speaking.pausedAt=performance.now();street.speaking(speaking)
    dialog.querySelector('form[method=dialog] button').textContent=keyName('KeyF')+' · 再见'
    const person=speaking.person
    document.getElementById('speaker').textContent=person.name
    document.getElementById('npcRole').textContent=person.role
    document.getElementById('npcMood').textContent=person.trait
    portrait(document.querySelector('#npcPortrait canvas'),speaking.appearance)
    ask.hidden=false
    poster.hidden=!street.active
    ask.textContent=speaking.shop ? speaking.shop.kind==='print'?'问问打印服务':'打包一份' : '问问附近'
    nearest=null; viewer.explorer.pauseInput()
    if (document.pointerLockElement) document.exitPointerLock()
    dialog.showModal(); reply('hello'); viewer.invalidate()
  }
  async function reply(topic){
    if(!speaking||turn)return
    const request=new AbortController()
    turn=request
    for(const button of topics)button.disabled=true
    speech.textContent='…'
    const observation={minutes:viewer.clock.minutes,position:{x:speaking.x,z:speaking.z},
      witnessed:street.witnessReply(speaking),favor:street.favor(speaking.person.name),
      greeting:speaking.greeting,shop:speaking.shop?.name,nearby:speaking.reply??nearbyLines[speaking.place]}
    const reply=await respond(speaking.person,topic,observation,dialogueController,request.signal)
    if(request.signal.aborted||!dialog.open)return
    speech.textContent=reply
    if(topic==='nearby' && speaking.shop && speaking.shop.kind!=='print'){
      viewer.explorer.addMeal();ask.hidden=true
    }
    turn=null
    for(const button of topics)button.disabled=false
  }
  ask.onclick=()=>reply('nearby')
  poster.onclick=()=>reply('poster')
  document.getElementById('askLife').onclick=()=>reply('life')
  document.getElementById('askPast').onclick=()=>reply('past')
  dialog.addEventListener('close',()=>{
    turn?.abort();turn=null
    if (!speaking) return
    speaking.rested=(speaking.rested??0)+(performance.now()-speaking.pausedAt)*.001
    speaking.pausedAt=null; speaking=null;street.speaking(null)
    viewer.renderer.domElement.focus({preventScroll:true}); viewer.invalidate()
  })
  document.addEventListener('keydown',e=>{
    if (e.defaultPrevented||command(e.code)!=='KeyF'||e.repeat||e.altKey||e.ctrlKey||e.metaKey||
        e.target.closest?.('input,textarea,[contenteditable=true]')) return
    if (dialog.open) { e.preventDefault(); dialog.close() }
  })
  document.addEventListener('campusbell',()=>{
    const feet=viewer.explorer.position,yaw=viewer.explorer.yaw
    for(const a of actors){
      if(a.kind!=='student'||a===speaking||a.asleep)continue
      const dx=a.x-feet.x,dz=a.z-feet.z,d=Math.hypot(dx,dz)
      if(d>10 || -dx*Math.sin(yaw)-dz*Math.cos(yaw)<d*.45 || !street.sight(a,feet,10))continue
      const side=dx*Math.cos(yaw)-dz*Math.sin(yaw)<0?-1:1
      a.yielding={start:performance.now(),x:Math.cos(yaw)*side,z:-Math.sin(yaw)*side,yaw:Math.atan2(-dx,-dz)}
    }
  })
  viewer.onAnimationFrame(now=>{
    const dt=Math.min(.25,Math.max(0,(now-lastFrame)/1000));lastFrame=now
    boxes.count=wheels.count=0
    const eye=viewer.camera.position, feet=viewer.explorer.position
    const mayTalk=viewer.explorer.active && viewer.explorer.drivingSpeed===null && !viewer.explorer.flying && !document.querySelector('dialog[open]')
    const inside=shops.localShop(feet)
    let closest=null, best=3.6**2, animate=false
    for (const actor of actors) {
      const path=actor.path
      const scheduled=street.pose(actor)
      if(actor.asleep || eye.y>85 || (!scheduled && path && Math.hypot(eye.x-path.cx,eye.z-path.cz)>path.reach+95)){actor.collider.active=false;continue}
      if(path && !scheduled)animate=true
      let elapsed=((actor.pausedAt??now)-start)*.001-(actor.rested??0), resting=false
      if(actor.stroll){
        const {period,pause}=actor.stroll,phase=(elapsed+actor.appearance)%period
        resting=phase>=period-pause
        elapsed-=Math.floor((elapsed+actor.appearance)/period)*pause+Math.max(0,phase-(period-pause))
      }
      const distance=actor.offset+elapsed*actor.speed
      if(!scheduled)path?.sample(distance,actor)
      if ((actor.x-eye.x)**2+(actor.z-eye.z)**2>95**2){actor.collider.active=false;continue}
      if(scheduled&&path)animate=true
      if(actor.yielding){
        const y=actor.yielding,t=(now-y.start)/1000
        if(t>=2.7)actor.yielding=null
        else{
          const offset=Math.min(1,t*3,(2.7-t)*2)*.82,nx=actor.x+y.x*offset,nz=actor.z+y.z*offset
          if(!viewer.explorer.walls.blocked(nx,nz)){actor.x=nx;actor.z=nz}
          actor.yaw=y.yaw;animate=true
        }
      }
      if(!advance(actor,dt,scheduled))continue
      const d2=(actor.x-feet.x)**2+(actor.z-feet.z)**2
      if(mayTalk&&d2<6**2&&actor.kind==='student'&&street.favor(actor.person.name)&&!actor.greeted){
        actor.waveUntil=now+1900;actor.greeted=true
      }else if(d2>15**2)actor.greeted=false
      if(mayTalk && feet.y<2.2 && d2<best && (actor.shop??shops.localShop({x:actor.x,y:.12,z:actor.z}))===inside) { closest=actor; best=d2 }
      root.position.set(actor.x,actor.collider.y,actor.z)
      root.rotation.y=(actor===speaking || actor.waveUntil>now) && (actor.kind==='student'||actor.kind==='guard'||actor.shop) ? Math.atan2(feet.x-actor.x,feet.z-actor.z) : actor.yaw
      root.updateMatrix()
      const swing=actor===speaking||actor.held||resting||(scheduled&&!actor.walking)?0:Math.sin(distance*4.3)
      for (const p of actor.pieces) {
        const mesh=p.wheel?wheels:boxes, i=mesh.count++
        const waving=actor.waveUntil>now&&p.x>.25&&p.motion
        const stride=waving?-3.5+.25*Math.sin(now*.009):swing*p.motion
        const pivot=p.motion ? (p.y < .7 ? .72 : 1.26)-p.y : 0
        const angle=stride*.48
        part.position.set(p.x,p.y+pivot*(1-Math.cos(angle)),p.z-pivot*Math.sin(angle))
        part.rotation.x=p.tilt+angle+(p.roll?distance/.34:0)
        part.scale.set(p.w,p.h,p.d); part.updateMatrix()
        part.matrix.premultiply(root.matrix)
        mesh.setMatrixAt(i,part.matrix); mesh.setColorAt(i,p.color)
      }
    }
    for (const mesh of [boxes,wheels]) {
      mesh.visible=mesh.count>0
      if (mesh.visible) { mesh.instanceMatrix.needsUpdate=true; mesh.instanceColor.needsUpdate=true }
    }
    nearest=closest
    return animate
  })
  return actors
}
