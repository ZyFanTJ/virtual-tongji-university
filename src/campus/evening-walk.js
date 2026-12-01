import {rememberStreetEvent} from './street-memories.js'
import {BoxGeometry, BufferAttribute, CanvasTexture, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  PlaneGeometry, SRGBColorSpace, Vector3} from 'three'
import {command,editing,keyName} from '../ui/keymap.js'
import {touchLayout} from '../ui/touch-input.js'
import {anchors,departureTime,host,itemNames,itemPoint,recipient,rider,streetEnd,streetPosition,waitingForGuests} from './street-day.js'
import {streetSession} from './street-session.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

export function eveningWalk(viewer,shops,worldMap,characters,player){
  let storage
  try{storage=window.localStorage}catch{}
  const day=streetSession(storage,event),explorer=viewer.explorer
  let state=day.data
  const print=shops.locations.find(s=>s.kind==='print')
  const root=new Group(),cube=new BoxGeometry(),materials=new Map()
  root.position.copy(print.root.position);root.rotation.y=Math.PI+print.root.rotation.y
  root.name='友四骑行社摊位';viewer.scene.add(root);root.updateMatrixWorld()
  function world(uv,y=0){return root.localToWorld(new Vector3(uv[0],y,uv[1]))}
  function local(x,z){const p=root.worldToLocal(new Vector3(x,.12,z));return [p.x,p.z]}
  function box(parent,color,x,y,z,w,h,d){
    if(!materials.has(color))materials.set(color,new MeshLambertMaterial({color}))
    const m=new Mesh(cube,materials.get(color));m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m
  }
  function sign(parent,title,subtitle,x,y,z,w,h){
    const c=document.createElement('canvas');c.width=512;c.height=192
    const ctx=c.getContext('2d');ctx.fillStyle='#193d37';ctx.fillRect(0,0,512,192)
    ctx.fillStyle='#edba75';ctx.fillRect(0,0,12,192);ctx.font='bold 56px sans-serif';ctx.fillText(title,34,84)
    ctx.fillStyle='#f4eedc';ctx.font='31px sans-serif';ctx.fillText(subtitle,35,150)
    const texture=new CanvasTexture(c);texture.colorSpace=SRGBColorSpace
    const m=new Mesh(new PlaneGeometry(w,h),new MeshBasicMaterial({map:texture}))
    m.position.set(x,y,z);parent.add(m)
  }
  function table(uv,w){
    const [x,z]=uv
    box(root,'#b79569',x,.82,z,w,.1,.73)
    for(const dx of [-1,1])for(const dz of [-1,1])box(root,'#53665d',x+dx*(w/2-.09),.39,z+dz*.27,.065,.78,.065)
  }
  table(anchors.stall,2.6);table(anchors.print,1.1)
  box(root,'#42655b',45,1.33,7.23,2.45,.95,.09)
  const furniture=[]
  for(const part of [...root.children]){
    if(part.geometry!==cube)continue
    part.updateMatrix()
    const geo=cube.clone().applyMatrix4(part.matrix),count=geo.attributes.position.count
    const colors=new Float32Array(count*3)
    for(let i=0;i<count;i++)part.material.color.toArray(colors,i*3)
    geo.setAttribute('color',new BufferAttribute(colors,3));furniture.push(geo);root.remove(part)
  }
  root.add(new Mesh(mergeGeometries(furniture),new MeshLambertMaterial({vertexColors:true})))
  // Keep the player's cylinder off tabletops while leaving a clear approach from every side.
  explorer.walls.addObstacle((x,z,low,high,r)=>{
    if(low>.99||high<.15||Math.abs(x-print.root.position.x)>65||Math.abs(z-print.root.position.z)>65)return false
    const uv=local(x,z)
    return [[anchors.stall,1.3],[anchors.print,.55]].some(([at,half])=>Math.abs(uv[0]-at[0])<half+r&&Math.abs(uv[1]-at[1])<.365+r)
  })
  sign(root,'骑行社','秋夜环校 · 集合点',45,1.33,7.29,2.39,.89)
  const props={}
  for(const id of Object.keys(itemNames)){props[id]=new Group();root.add(props[id])}
  box(props.poster,'#eee0bc',0,.035,0,.61,.05,.42)
  box(props.poster,'#b35040',-.15,.068,0,.16,.015,.36)
  box(props.poster,'#4e7770',.05,.069,-.04,.17,.016,.23)
  box(props.meal,'#eddbc0',0,.07,0,.35,.14,.23)
  box(props.meal,'#be7653',0,.146,0,.36,.028,.24)
  box(props.keys,'#e5a044',0,.04,0,.16,.07,.12)
  box(props.keys,'#869a9f',.115,.04,0,.16,.04,.065)
  const carried=new Group(),handItems={}
  for(const [id,model] of Object.entries(props)){
    handItems[id]=model.clone();carried.add(handItems[id])
  }
  viewer.scene.add(carried)
  const boothPoster=props.poster.clone();boothPoster.position.set(45,1.06,7.36)
  boothPoster.rotation.x=Math.PI/2;root.add(boothPoster)
  const prompt=document.getElementById('carryPrompt'),notice=document.getElementById('streetNotice')
  let actors=[],sharing=null,last=performance.now(),action=null,noticeTimer
  let starting=false,checkingArrival=false,nextArrival=0,nextStart=0
  function say(line){
    clearTimeout(noticeTimer);notice.textContent=line;notice.hidden=false
    noticeTimer=setTimeout(()=>{notice.hidden=true},6200)
  }
  function sight(actor,point,max){
    const dx=point.x-actor.x,dz=point.z-actor.z,d=Math.hypot(dx,dz)
    if(d>max)return false
    for(let k=.65;k<d-.45;k+=.8){
      if(explorer.walls.cameraBlocked(actor.x+dx*k/d,actor.z+dz*k/d,1.31,1.45,.04))return false
    }
    return true
  }
  function event(e,owner,historical){
    const scene=day.data,point=world(e.uv),atEvent={...scene,seconds:e.seconds}
    if(e.seconds<scene.finished)atEvent.ending=''
    const line=rememberStreetEvent(characters,player,actors,e,owner,day.story,a=>{
      const uv=streetPosition(a.person.name,e.minute??viewer.clock.minutes,atEvent,e.wallSeconds)
      if(a.asleep||(!uv&&!a.shop&&(historical||!a.collider.active)))return false
      return sight(uv?world(uv):a,point,15)
    })
    visitLabel()
    if(!historical&&line&&(e.by===owner||(['posted','returned','found'].includes(e.kind)&&explorer.active&&point.distanceTo(explorer.position)<18)))say(line)
  }
  function pose(actor){
    const p=streetPosition(actor.person.name,viewer.clock.preciseMinutes??viewer.clock.minutes,state,day.wallSeconds)
    if(!p)return false
    const onDuty=state.active&&(actor.person.name===rider||actor.person.name===host)&&(!state.ending||state.seconds<streetEnd(state))
    actor.asleep=(viewer.clock.minutes<340||viewer.clock.minutes>=1400)&&!onDuty
    if(actor===sharing&&(!day.shared||!onDuty)){
      actor.detour=null;actor.walking=false
      return true
    }
    const next=world(p),dx=next.x-actor.x,dz=next.z-actor.z
    if(!actor.collider.active)actor.yaw=root.rotation.y
    else if(Number.isFinite(actor.lastStreetX) && Math.hypot(next.x-actor.lastStreetX,next.z-actor.lastStreetZ)>.001)
      actor.yaw=Math.atan2(next.x-actor.lastStreetX,next.z-actor.lastStreetZ)
    actor.walking=Number.isFinite(actor.lastStreetX)&&Math.abs(dx)+Math.abs(dz)>.001
    actor.x=actor.lastStreetX=next.x;actor.z=actor.lastStreetZ=next.z
    // Leave the sliding door open while a scheduled pedestrian is in its path.
    if(p[1]>-1.05&&p[1]<1.05){
      const door=shops.locations.find(s=>Math.abs(s.localX(next.x,next.z))<.7&&Math.abs(s.localZ(next.x,next.z))<1.1)
      if(door)door.open=true
    }
    return true
  }
  function nearActor(name,feet){
    const actor=actors.find(a=>a.person.name===name)
    if(!actor?.collider.active||actor.asleep||Math.abs(feet.y-actor.collider.y)>1.5||Math.hypot(actor.x-feet.x,actor.z-feet.z)>3.3 || !sight(actor,feet,3.3))return null
    return actor
  }
  function interaction(){
    if(!explorer.active||explorer.flying||!['idle','walk','meal'].includes(player.routine)||document.querySelector('dialog[open]'))return null
    const p=explorer.position,uv=local(p.x,p.z),held=day.held()
    if(held){
      const name=recipient[held]
      if(nearActor(name,p))return {kind:'give',id:held,name,text:'把'+itemNames[held]+'交给'+name}
      if(held==='poster' && Math.abs(p.y-.12)<1.6 && Math.hypot(uv[0]-45,uv[1]-7.5)<3)
        return {kind:'stall',id:held,text:'把海报送到骑行社摊位'}
      return {kind:'drop',id:held,text:'放下'+itemNames[held]}
    }
    let nearest=null,best=2.7
    for(const id of Object.keys(props)){
      if(id==='poster'&&!state.active)continue
      const at=itemPoint(state,id);if(!at)continue
      const spot=world(at,at[2]),dist=spot.distanceTo(p)
      if(dist<best && shops.localShop(p)===shops.localShop(spot)){
        best=dist;nearest={id,kind:'pick',text:'拿起'+itemNames[id]}
      }
    }
    return nearest
  }
  function issue(cmd){
    const p=explorer.position
    return day.command(cmd,[...local(p.x,p.z),p.y-root.position.y+.025],player.name,viewer.clock.minutes)
  }
  async function use(){
    const a=interaction();if(!a)return
    if(await issue({kind:a.kind,id:a.id})){
      if(a.kind==='pick')say(a.id==='poster'?'海报上写着「骑行社 · 面馆旁集合」。':a.id==='meal'?'袋子上订着小票：陆舟，打包。':'钥匙扣背面写着「陶然 · 修车」。')
    }else{
      say('这次没能交接，请靠近物品或收件人再试。')
    }
    viewer.invalidate()
  }
  prompt.onclick=use
  document.addEventListener('keydown',e=>{
    if(!e.repeat&&!e.metaKey&&!e.altKey&&!e.ctrlKey&&!editing(e)&&command(e.code)==='KeyG'&&interaction()){e.preventDefault();use()}
  })
  document.addEventListener('visibilitychange',()=>{last=performance.now();if(document.hidden)day.save()})
  window.addEventListener('pagehide',day.save)
  async function begin(replay=false){
    if(starting||state.active&&!replay||!replay&&performance.now()<nextStart)return
    nextStart=performance.now()+1500
    starting=true
    try{
      if(await issue({kind:replay?'replay':'start'})){say('打印店门口 ·「同学，骑行社的海报落这儿了！」')}
    }finally{starting=false}
  }
  const visit=document.getElementById('visitEvening');visit.hidden=false
  function visitLabel(){visit.textContent=waitingForGuests(state)?'友四 · 去骑行社集合':state.ending?'友四 · 重玩海报事件':'友四 · 傍晚散步'}
  visitLabel()
  visit.onclick=()=>{
    worldMap.close()
    const meeting=waitingForGuests(state)
    const p=world(meeting?[42,9]:anchors.visit),target=world(meeting?anchors.meet:anchors.print)
    explorer.enterAt(p,Math.atan2(p.x-target.x,p.z-target.z));if(!meeting)begin(!!state.ending)
  }
  viewer.onAnimationFrame(now=>{
    const dt=Math.max(0,(now-last)/1000);last=now
    const ending=state.ending,waiting=waitingForGuests(state)
    if(!document.hidden&&(day.shared||sharing?.person.name!==rider))day.tick(dt)
    if(ending!==state.ending||waiting!==waitingForGuests(state))visitLabel()
    const feet=explorer.position
    if(day.attendance==='expected'&&state.items.poster==='stallOwner'&&state.seconds<=departureTime(state)&&
        explorer.active&&!checkingArrival&&now>=nextArrival&&world(anchors.meet).distanceToSquared(feet)<25){
      checkingArrival=true;nextArrival=now+1500
      issue({kind:'arrive'}).finally(()=>{checkingArrival=false})
    }
    const held=day.held()
    carried.visible=!!held&&explorer.active&&!explorer.flying
    if(carried.visible){
      const third=explorer.thirdPerson,parent=third?viewer.scene:viewer.camera
      if(carried.parent!==parent)parent.add(carried)
      for(const [id,model] of Object.entries(handItems))model.visible=id===held
      if(third){
        const yaw=explorer.yaw
        carried.position.set(feet.x-.31*Math.cos(yaw)-.18*Math.sin(yaw),feet.y+.89,feet.z+.31*Math.sin(yaw)-.18*Math.cos(yaw))
        carried.rotation.set(.12,yaw,0,'YXZ');carried.scale.setScalar(.78)
      }else{
        carried.position.set(-.21,-.19,-.45);carried.rotation.set(.46,.14,-.09);carried.scale.setScalar(.58)
      }
    }
    if(explorer.active&&!explorer.flying&&feet.y<3 && viewer.clock.minutes>=17*60 && viewer.clock.minutes<21*60 &&
       world(anchors.print).distanceToSquared(feet)<17**2)begin()
    root.visible=viewer.camera.position.distanceToSquared(print.root.position)<250**2
    if(root.visible){
      for(const [id,m] of Object.entries(props)){
        const at=itemPoint(state,id);m.visible=!!at && (id!=='poster'||state.active)
        if(m.visible)m.position.set(at[0],at[2],at[1])
      }
      boothPoster.visible=state.items.poster==='stallOwner'
      if(state.items.poster===rider){
        const a=actors.find(a=>a.person.name===rider)
        if(a?.collider.active){
          const at=local(a.x,a.z);props.poster.position.set(at[0],1.1,at[1]);props.poster.visible=true
        }
      }
    }
    action=interaction();prompt.hidden=!action
    if(action){const label=(touchLayout.matches?'':keyName('KeyG')+' · ')+action.text;if(prompt.textContent!==label)prompt.textContent=label}
    return state.active && !state.ending && root.visible
  })
  return {pose,heldBy(id){return Object.keys(itemNames).find(key=>state.items[key]===id)},
    carriedModel(id){return handItems[id].clone()},
    canInvite(name){return state.active&&!state.ending&&!day.attendance&&(name===rider||name===host)},
    joinRide(name){return issue({kind:'joinRide',organizer:name})},
    attach(list){
      actors=list
      for(const a of list){
        const line=state.favors[a.person.name]
        if(line&&!characters.recall(a.character,player.id,'favor'))characters.observe(a.character,{kind:'favor',subject:player.id,line,weight:3})
      }
    },speaking(a){sharing=a},get story(){return day.story},get state(){return state},
    connect(id,request,packet){day.connect(id,request,packet);state=day.data;visitLabel();viewer.invalidate()},
    sync(packet){day.sync(packet);visitLabel();viewer.invalidate()},disconnect:day.disconnect,
    witnessReply(actor){
    return characters.recall(actor.character,day.story,'poster')?.line??state.witness[actor.person.name]?.at(-1)??'那段我没看见。打印店的薛宁可能知道。'
  },get active(){return state.active},favor(name){
    const a=actors.find(a=>a.person.name===name)
    return (a&&characters.recall(a.character,player.id,'favor')?.line)??state.favors[name]
  },
  getActors:()=>actors,nearStreet(p){return p.distanceToSquared(print.root.position)<75**2},sight}
}
