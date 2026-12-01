import {CanvasTexture,Group,Mesh,BoxGeometry,MeshLambertMaterial,SRGBColorSpace,Sprite,SpriteMaterial,Vector3} from 'three'
import {playerInteractions} from '../ui/social.js'
import {profile} from '../campus/player-profile.js'
import {createStudent} from './student.js'
import {bicycle} from './player-gear.js'
import {carModel,fitSedan} from './car.js'
import {loadSedan} from './sedan.js'
import {body,place,touchesCircle} from './contacts.js'

function nameplate(){
  const mat=new SpriteMaterial({transparent:true,depthWrite:false})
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
  },size(distance){const h=Math.min(.95,.25+distance*.012);sprite.scale.set(h*aspect,h,1)},
  dispose(){texture?.dispose();mat.dispose()}}
}
const tray=new Mesh(new BoxGeometry(.28,.09,.2),new MeshLambertMaterial({color:0xc7a274}))
function remotePlayer(scene){
  const student=createStudent(),root=new Group(),ride=bicycle(),meal=tray.clone(),label=nameplate()
  root.add(student.body,ride,meal,label.sprite);scene.add(root)
  ride.rotation.y=Math.PI
  const walker=body('student'),cyclist=body('bike')
  let hull=walker,gesture=null
  let latest,from=new Vector3(),to=new Vector3(),yaw0=0,start=0,yawDelta=0,span=90,stride=0,lastTime=0
  function sample(now){
    const t=Math.min(1,Math.max(0,(now-start)/span))
    root.position.lerpVectors(from,to,t);root.rotation.y=yaw0+yawDelta*t
    hull=latest?.action==='bike'?cyclist:walker
    place(hull,root.position.x,root.position.y,root.position.z,root.rotation.y)
    if(latest?.action==='car')hull.active=false
    return t
  }
  return {root,get state(){return latest},play(g){gesture=g},get hull(){return hull},update(state,now){
    if(latest)sample(now)
    const snap=!latest||Math.hypot(state.x-root.position.x,state.z-root.position.z,state.y-root.position.y)>22
    to.set(state.x,state.y,state.z)
    from.copy(snap?to:root.position);yaw0=snap?state.yaw:root.rotation.y
    yawDelta=Math.atan2(Math.sin(state.yaw-yaw0),Math.cos(state.yaw-yaw0))
    span=Math.min(155,Math.max(65,now-start));start=now;latest=state
    if(state.look)student.dress(state.look)
    label.set(state.name);sample(now)
  },draw(now,camera){
    const t=sample(now),s=latest,a=s.action
    if(gesture&&(now>=gesture.end||!['idle','walk'].includes(a)||s.gait>.25))gesture=null
    if(gesture?.yaw!==undefined)root.rotation.y=gesture.yaw
    const distance=camera.position.distanceTo(root.position)
    root.visible=distance<380
    const dt=Math.min(.12,(now-lastTime)/1000);lastTime=now
    // A background tab may pause mid-stride. Hold its last confirmed pose.
    const gait=now-start<500?s.gait:0
    if(!root.visible)return false
    stride+=dt*gait*4
    student.body.visible=a!=='car';ride.visible=a==='bike';ride.children[0].visible=false
    const lift=a==='eat'?.76+.20*Math.sin(now*.022):0
    student.pose((a==='walk'||a==='meal'||a==='swim')&&gait>.05?Math.sin(stride)*.48:0,a==='meal'||a==='eat',lift,a==='jump'?1:0,gesture,now,a==='bike')
    meal.visible=a==='eat'||a==='meal';meal.position.set(.27-.12*lift,.95+.44*lift,-.23-.15*lift)
    label.sprite.visible=distance<65&&!document.getElementById('photoStudio').open;label.sprite.position.y=a==='car'?1.85:a==='bike'?2.03:1.93
    if(label.sprite.visible)label.size(distance)
    return t<1||gait>.05||a==='eat'||(student.radiant&&student.body.visible&&distance<65)||!!gesture
  },dispose(){root.removeFromParent();student.dispose();label.dispose()}}
}

// One authenticated seat per connection. Movement and seat changes use the same
// ordered POST queue, and share the existing SSE connection with campus chat.
export function bindWorld(viewer,stream,url){
  const {explorer,scene,camera}=viewer,peers=new Map(),cars=new Map(),status=document.querySelector('#playerCount')
  const selfLabel=nameplate();scene.add(selfLabel.sprite);selfLabel.sprite.visible=false
  let session=null,seq=0,sending=false,queue=Promise.resolve(),lastPacket='',lastSent=0
  let parkedTemplate,sedanTemplate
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
      if(!peers.has(id))peers.set(id,remotePlayer(scene))
      peers.get(id).update(s,now)
    }
    for(const [id,data] of packet.cars){
      if(!data){cars.get(id)?.mesh.removeFromParent();cars.delete(id);continue}
      if(!cars.has(id))cars.set(id,remoteCar())
      const c=cars.get(id)
      c.data={...data,id};place(c.hull,data.x,data.y,data.z,data.yaw)
      c.mesh.position.set(data.x,data.y,data.z);c.mesh.rotation.y=data.yaw;c.mesh.visible=data.driver!==session.id
    }
    status.textContent='在线 '+(peers.size+(explorer.networkState()?1:0))+' 人'
    viewer.invalidate()
  }
  function reset(){
    socialPanel.clear();explorer.playGesture(null)
    session=null;seq=0;lastPacket='';lastSent=0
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
    session={id:packet.id,token:packet.token};explorer.setFleet(fleet);apply(packet);publish()
  })
  stream.addEventListener('world',e=>apply(JSON.parse(e.data)))
  stream.addEventListener('error',()=>{
    if(session)reset()
    status.textContent='联机重连中';viewer.invalidate()
  })
  function publish(){
    if(sending||!session||!explorer.networkState())return
    sending=true;request('move').finally(()=>{sending=false})
  }
  const timer=setInterval(publish,85)
  document.addEventListener('campusprofile',publish)
  window.addEventListener('pagehide',e=>{if(!e.persisted)clearInterval(timer)})
  viewer.onAnimationFrame(now=>{
    let animate=false
    for(const p of peers.values())if(p.draw(now,camera))animate=true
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
      selfLabel.size(camera.position.distanceTo(selfLabel.sprite.position))
    }
    return animate
  })
}
