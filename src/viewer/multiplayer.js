import {CanvasTexture,Group,Mesh,BoxGeometry,MeshLambertMaterial,SRGBColorSpace,Sprite,SpriteMaterial} from 'three'
import {remoteMotion} from './remote-motion.js'
import {fadeNearCamera} from './near-camera-fade.js'
import {playerInteractions} from '../ui/social.js'
import {touchLayout} from '../ui/touch-input.js'
import {profile} from '../campus/player-profile.js'
import {createStudent} from './student.js'
import {bicycle} from './player-gear.js'
import {carModel,fitSedan} from './car.js'
import {loadSedan} from './sedan.js'
import {body,place,touchesCircle} from './contacts.js'

function nameplate(){
  const mat=fadeNearCamera(new SpriteMaterial({transparent:true,depthWrite:false}))
  let texture
  const sprite=new Sprite(mat);sprite.center.set(.5,0)
  let last='',aspect=1
  return {sprite,set(name){
    if(last===name)return
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
    last=name;const font='600 40px system-ui, sans-serif'
    ctx.font=font;canvas.width=Math.ceil(ctx.measureText(name).width)+32;canvas.height=60
    ctx.font=font;ctx.fillStyle='rgba(19,28,33,.80)';ctx.fillRect(0,0,canvas.width,60)
    ctx.fillStyle='#fff';ctx.textBaseline='middle';ctx.fillText(name,16,31)
    const previous=texture;texture=new CanvasTexture(canvas);texture.colorSpace=SRGBColorSpace
    mat.map=texture;mat.needsUpdate=true;previous?.dispose();aspect=canvas.width/60
  },size(distance,heightLimit=Infinity){const h=Math.min(heightLimit,.95,.25+distance*.012);sprite.scale.set(h*aspect,h,1)},
  dispose(){texture?.dispose();mat.dispose()}}
}
const tray=new Mesh(new BoxGeometry(.28,.09,.2),fadeNearCamera(new MeshLambertMaterial({color:0xc7a274})))
function remotePlayer(scene,id,street){
  const student=createStudent(),root=new Group(),ride=bicycle(),meal=tray.clone(),label=nameplate()
  root.add(student.body,ride,meal,label.sprite);scene.add(root)
  ride.rotation.y=Math.PI
  const walker=body('student'),cyclist=body('bike')
  let hull=walker,gesture=null,heldId,heldModel
  const motion=remoteMotion(root)
  let latest,start=0,stride=0,lastTime=0
  function sample(now){
    const moving=motion.sample(now)
    hull=latest?.action==='bike'?cyclist:walker
    place(hull,root.position.x,root.position.y,root.position.z,root.rotation.y)
    if(latest?.action==='car')hull.active=false
    return moving
  }
  return {root,get state(){return latest},play(g){gesture=g},get hull(){return hull},update(state,now){
    if(state.doing&&state.doing!==latest?.doing)gesture={kind:state.doing,start:now,end:now+7000,personal:true}
    if(!state.doing&&gesture?.personal)gesture=null
    motion.update(state,now);start=now;latest=state
    if(state.look)student.dress(state.look)
    label.set(state.name);sample(now)
  },draw(now,camera,invalidate){
    const moving=sample(now),s=latest,a=s.action
    if(gesture&&(now>=gesture.end||!['idle','walk'].includes(a)||s.gait>.25))gesture=null
    if(gesture?.yaw!==undefined)root.rotation.y=gesture.yaw
    const distance=camera.position.distanceTo(root.position)
    root.visible=distance<380
    const dt=Math.min(.12,(now-lastTime)/1000);lastTime=now
    // A background tab may pause mid-stride. Hold its last confirmed pose.
    const gait=now-start<500?s.gait:0
    if(!root.visible)return false
    const held=street.heldBy(id)
    if(held!==heldId){
      heldModel?.removeFromParent();heldModel=null;heldId=held
      if(held){
        heldModel=street.carriedModel(held);root.add(heldModel);heldModel.visible=true
        heldModel.position.set(-.31,.89,-.18);heldModel.scale.setScalar(.78)
      }
    }
    stride+=dt*gait*4
    student.body.visible=a!=='car';ride.visible=a==='bike';ride.children[0].visible=false
    const lift=a==='eat'?.76+.20*Math.sin(now*.022):0
    student.pose((a==='walk'||a==='meal'||a==='swim')&&gait>.05?Math.sin(stride)*.48:0,a==='meal'||a==='eat',lift,a==='jump'?1:0,gesture,now,a==='bike')
    meal.visible=a==='eat'||a==='meal';meal.position.set(.27-.12*lift,.95+.44*lift,-.23-.15*lift)
    label.sprite.visible=distance<65&&!document.getElementById('photoStudio').open;label.sprite.position.y=a==='car'?1.85:a==='bike'?2.03:1.93
    if(label.sprite.visible)label.size(distance)
    if(moving && distance<120 && (a==='car'||a==='bike') && !document.hidden)invalidate()
    return moving||gait>.05||a==='eat'||(student.radiant&&student.body.visible&&distance<65)||!!gesture
  },dispose(){root.removeFromParent();student.dispose();label.dispose()}}
}

// One authenticated seat per connection. Movement and seat changes use the same
// ordered POST queue, and share the existing SSE connection with campus chat.
export function bindWorld(viewer,stream,url,street,onConnection){
  const {explorer,scene,camera}=viewer,peers=new Map(),cars=new Map(),status=document.querySelector('#playerCount')
  const selfLabel=nameplate();scene.add(selfLabel.sprite);selfLabel.sprite.visible=false
  let session=null,seq=0,sending=false,queue=Promise.resolve(),lastPacket='',lastSent=0
  let nextLatency=0
  onConnection(navigator.onLine?'connecting':'offline')
  let parkedTemplate,sedanTemplate
  const adminURL=new URL('admin',url)
  async function admin(body){
    const link=session
    if(!link)return {text:'联机服务尚未连接。'}
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8500)
    try{
      const response=await fetch(adminURL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,...link}),signal:controller.signal})
      const reply=await response.json()
      return link===session?reply:{text:'联机会话已更换，请重新登录。'}
    }catch{return {text:'未收到服务端回复，请检查联机状态。'}}
    finally{clearTimeout(timer)}
  }
  function environment(settings){
    viewer.pausedResidents=new Set(settings.paused)
    viewer.clock.sync(settings);viewer.invalidate()
  }
  stream.addEventListener('environment',e=>{if(session)environment(JSON.parse(e.data))})
  stream.addEventListener('teleport',e=>{
    if(!session)return
    const {ticket,dest}=JSON.parse(e.data)
    const landed=explorer.teleportTo(dest)
    if(landed){
      for(const dialog of document.querySelectorAll('dialog[open]'))if(dialog.id!=='channels')dialog.close()
      explorer.tell('管理员传送 · 已抵达');lastPacket='';publish()
    }
    admin({ack:ticket,landed})
  })
  function remoteCar(){
    if(!parkedTemplate){
      const visual=carModel(null);parkedTemplate=visual.car
      loadSedan().then(model=>{
        sedanTemplate=fitSedan(model)
        for(const c of cars.values())upgrade(c)
        viewer.invalidate()
      }).catch(()=>{})
    }
    const mesh=parkedTemplate.clone(true);scene.add(mesh)
    const c={mesh,hull:body('car'),data:null};upgrade(c);return c
  }
  function upgrade(c){
    if(!sedanTemplate||c.upgraded)return
    c.mesh.clear();c.mesh.add(sedanTemplate.clone(true));c.upgraded=true
  }
  explorer.walls.addObstacle((x,z,lo,hi,r)=>{
    for(const c of cars.values())if(c.data.driver!==session?.id&&touchesCircle(c.hull,x,z,lo,hi,r))return true
    for(const peer of peers.values()){
      const h=peer.hull
      if(!touchesCircle(h,x,z,lo,hi,r))continue
      // Two walkers may select exactly the same spawn. Let them separate.
      const p=explorer.position
      if(r<=.34&&explorer.drivingSpeed===null&&touchesCircle(h,p.x,p.z,p.y+.25,p.y+1.72,.34))continue
      return true
    }
    return false
  })
  function apply(packet){
    if(!session)return
    const now=performance.now()
    for(const [id,s] of packet.players){
      if(id===session.id)continue
      if(!s){peers.get(id)?.dispose();peers.delete(id);continue}
      if(!peers.has(id))peers.set(id,remotePlayer(scene,id,street))
      peers.get(id).update(s,now)
    }
    for(const [id,data] of packet.cars){
      if(!data){cars.get(id)?.mesh.removeFromParent();cars.delete(id);continue}
      if(!cars.has(id))cars.set(id,remoteCar())
      const c=cars.get(id)
      c.data={...data,id};place(c.hull,data.x,data.y,data.z,data.yaw)
      c.mesh.position.set(data.x,data.y,data.z);c.mesh.rotation.y=data.yaw;c.mesh.visible=data.driver!==session.id
    }
    updateCount()
    viewer.invalidate()
  }
  function updateCount(){
    const label='在线 '+(peers.size+(explorer.networkState()?1:0))+' 人'
    if(status.textContent!==label)status.textContent=label
  }
  function reset(){
    socialPanel.clear();explorer.playGesture(null)
    session=null;seq=0;lastPacket='';lastSent=0;nextLatency=0
    for(const p of peers.values())p.dispose()
    for(const c of cars.values())c.mesh.removeFromParent()
    peers.clear();cars.clear();explorer.setFleet(null)
  }
  function request(op,vehicle,spot,gesture){
    const link=session
    const perform=async()=>{
      const state=explorer.networkState()
      if(!link||session!==link||!state)return false
      for(const key of ['x','y','z','yaw','gait'])state[key]=Math.round(state[key]*1000)/1000
      state.name=profile.name;state.look=profile.look
      const data=JSON.stringify(state),now=performance.now()
      if(op==='move'&&data===lastPacket&&now-lastSent<4000)return true
      const body=JSON.stringify({...link,seq:++seq,op,vehicle,spot,gesture,state})
      for(let attempt=0;attempt<(op==='move'?1:2)&&link===session;attempt++){
        const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),2500)
        try{
          const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body,signal:controller.signal})
          if(!response.ok||link!==session)return false
          lastPacket=op==='move'?data:'';lastSent=now
          if(op==='move'&&now>=nextLatency){
            onConnection('online',performance.now()-now)
            nextLatency=now+2000
          }
          return op==='enter'?await response.json():true
        }catch{}finally{clearTimeout(timeout)}
      }
      return false
    }
    const result=queue.then(perform,perform);queue=result.catch(()=>false);return result
  }
  const fleet={request,nearest(p,visible){
    let best=3.8,found=null
    for(const {data} of cars.values()){
      if(data.driver)continue
      const d=Math.hypot(data.x-p.x,data.z-p.z)
      if(d<=best&&visible(p,data)){found=data;best=d}
    }
    return found
  }}
  function people(){
    const list=[],me=explorer.position
    for(const [id,p] of peers){
      const s=p.state,distance=Math.hypot(s.x-me.x,s.z-me.z)
      if(distance>8||Math.abs(me.y-s.y)>.75||!['idle','walk'].includes(s.action))continue
      let wall=false
      for(let i=.3;i<distance;i+=.4){
        const t=i/distance,h=me.y+(s.y-me.y)*t+1.2
        if(explorer.walls.cameraBlocked(me.x+(s.x-me.x)*t,me.z+(s.z-me.z)*t,h,h+.1,.08)){wall=true;break}
      }
      if(!wall)list.push({id,name:s.name,distance})
    }
    return list.sort((a,b)=>a.distance-b.distance)
  }
  const socialPanel=playerInteractions(viewer,people,async cmd=>{
    const actor=explorer.networkState()
    if(!actor||!['idle','walk'].includes(actor.action))return false
    if(session)return request('social',null,null,cmd)
    if(cmd.command!=='act'||cmd.kind==='shake'||cmd.target)return false
    const now=performance.now()
    explorer.playGesture({kind:cmd.kind,start:now,end:now+(cmd.kind==='dance'?8200:2300)});return true
  })
  stream.addEventListener('social',e=>{
    if(!session)return
    const data=JSON.parse(e.data)
    if(!['start','stop'].includes(data.type)){socialPanel.receive(data);return}
    const now=performance.now()
    for(const m of data.members){
      const pose=data.type==='stop'?null:{kind:data.kind,start:now-data.elapsed,end:now+data.remaining,yaw:m.yaw,distance:m.distance}
      if(m.id===session.id)explorer.playGesture(pose)
      else peers.get(m.id)?.play(pose)
    }
    viewer.invalidate()
  })
  stream.addEventListener('welcome',e=>{
    const packet=JSON.parse(e.data);reset()
    session={id:packet.id,token:packet.token};explorer.setFleet(fleet);apply(packet);if(packet.environment)environment(packet.environment);publish()
    if(packet.street)street.connect(packet.id,cmd=>request('street',null,null,cmd),packet.street)
    onConnection('online')
  })
  stream.addEventListener('street',e=>{if(session)street.sync(JSON.parse(e.data))})
  stream.addEventListener('world',e=>apply(JSON.parse(e.data)))
  stream.addEventListener('error',()=>{
    if(session){street.disconnect();reset()}
    onConnection(stream.readyState===EventSource.CLOSED||!navigator.onLine?'offline':'reconnecting')
    viewer.invalidate()
  })
  let timer,stopped=false
  async function publish(){
    if(sending||stopped)return
    clearTimeout(timer)
    const start=performance.now()
    sending=true
    try{
      if(session&&explorer.networkState()){
        updateCount()
        await request('move')
      }
    }finally{
      sending=false
      if(!stopped)timer=setTimeout(publish,Math.max(0,85-(performance.now()-start)))
    }
  }
  publish()
  document.addEventListener('campusprofile',publish)
  window.addEventListener('pagehide',e=>{if(!e.persisted){stopped=true;clearTimeout(timer)}})
  viewer.onAnimationFrame(now=>{
    let animate=false
    for(const p of peers.values())if(p.draw(now,camera,viewer.invalidate))animate=true
    for(const c of cars.values()){
      if(!c.data.driver||c.data.driver===session?.id)continue
      const driver=peers.get(c.data.driver)
      if(driver){
        c.mesh.position.copy(driver.root.position);c.mesh.rotation.y=driver.root.rotation.y
        const p=c.mesh.position;place(c.hull,p.x,p.y,p.z,c.mesh.rotation.y)
      }
    }
    selfLabel.sprite.visible=explorer.avatarVisible&&!document.getElementById('photoStudio').open
    if(selfLabel.sprite.visible){
      selfLabel.set(profile.name);selfLabel.sprite.position.copy(explorer.position);selfLabel.sprite.position.y+=1.97
      const distance=camera.position.distanceTo(selfLabel.sprite.position)
      const cap=touchLayout.matches?24*2*distance*Math.tan(camera.fov*Math.PI/360)/viewer.viewport.height:Infinity
      selfLabel.size(distance,cap)
    }
    return animate
  })
  return admin
}
