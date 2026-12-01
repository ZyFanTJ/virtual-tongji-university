import {BoxGeometry, BufferAttribute, CanvasTexture, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  PlaneGeometry, SRGBColorSpace, Vector3} from 'three'
import {command,editing,keyName} from '../ui/keymap.js'
import {anchors,host,itemNames,rider,streetDay,streetPosition} from './street-day.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

export function eveningWalk(viewer,shops,worldMap){
  let storage
  try{storage=window.localStorage}catch{}
  const day=streetDay(storage),state=day.data,explorer=viewer.explorer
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
  let actors=[],sharing=null,last=performance.now(),action=null,noticeTimer,arrivalAnnounced=false
  const targetMeal='陆舟',targetKeys='陶然'
  function say(line){
    clearTimeout(noticeTimer);notice.textContent=line;notice.hidden=false
    noticeTimer=setTimeout(()=>{notice.hidden=true},6200)
  }
  function sight(actor,point,max){
    const dx=point.x-actor.x,dz=point.z-actor.z,d=Math.hypot(dx,dz)
    if(d>max)return false
    for(let k=.65;k<d-.45;k+=.8){
      if(explorer.walls.blocked(actor.x+dx*k/d,actor.z+dz*k/d,1.31,1.45,.04))return false
    }
    return true
  }
  function witness(line,uv,participants=[]){
    const p=world(uv)
    const nearby=actors.filter(a=>{
      const uv=streetPosition(a.person.name,viewer.clock.minutes,state)
      return !a.asleep&&sight(uv?world(uv):a,p,15)
    }).map(a=>a.person.name)
    day.remember(new Set([...nearby,...participants]),line)
  }
  const notices={left:'我看见江澈从打印店门口往面馆那头骑走了。',arrived:'我刚看到江澈停在面馆过去一点的街角。',returned:'我看见江澈自己折回打印店，把海报取走了。'}
  function event(kind,uv){witness(notices[kind],uv,[rider]);if(kind==='returned'&&world(uv).distanceTo(explorer.position)<18)say('江澈折回来，拿走了落下的海报。')}
  function pose(actor){
    const p=streetPosition(actor.person.name,viewer.clock.preciseMinutes??viewer.clock.minutes,state)
    if(!p)return false
    actor.asleep=(viewer.clock.minutes<340||viewer.clock.minutes>=1400)&&(!state.active||!!state.ending)
    if(actor===sharing)return true
    const next=world(p),dx=next.x-actor.x,dz=next.z-actor.z
    if(Number.isFinite(actor.lastStreetX) && Math.hypot(next.x-actor.lastStreetX,next.z-actor.lastStreetZ)>.001)
      actor.yaw=Math.atan2(next.x-actor.lastStreetX,next.z-actor.lastStreetZ)
    else if(!Number.isFinite(actor.lastStreetX))actor.yaw=root.rotation.y
    actor.walking=Number.isFinite(actor.lastStreetX)&&Math.abs(dx)+Math.abs(dz)>.001
    actor.x=actor.lastStreetX=next.x;actor.z=actor.lastStreetZ=next.z
    // Leave the sliding door open while a scheduled pedestrian is in its path.
    if(p[1]>-1.05&&p[1]<1.05){
      const door=shops.locations.find(s=>Math.abs(s.localX(next.x,next.z))<.7&&Math.abs(s.localZ(next.x,next.z))<1.1)
      if(door)door.open=true
    }
    return true
  }
  function locate(id){
    const owner=state.items[id]
    if(owner==='ground')return state.dropped[id]
    if(id==='poster'&&owner==='print')return [...anchors.print,.88]
    if(owner==='lunch')return [anchors.lunch[0]-1.6,-1.94,.83]
    if(owner==='lost')return [...anchors.lost,.025]
    return null
  }
  function nearActor(name,feet){
    const actor=actors.find(a=>a.person.name===name)
    if(!actor || actor.asleep || Math.hypot(actor.x-feet.x,actor.z-feet.z)>3.3 || !sight(actor,feet,3.3))return null
    return actor
  }
  function interaction(){
    if(!explorer.active||explorer.flying||document.querySelector('dialog[open]'))return null
    const p=explorer.position,uv=local(p.x,p.z),held=day.held()
    if(held){
      const name=held==='poster'?rider:held==='meal'?targetMeal:targetKeys
      if(nearActor(name,p))return {kind:'give',id:held,name,text:'把'+itemNames[held]+'交给'+name}
      if(held==='poster' && Math.abs(p.y-.12)<1.6 && Math.hypot(uv[0]-45,uv[1]-7.5)<3)
        return {kind:'stall',id:held,text:'把海报送到骑行社摊位'}
      return {kind:'drop',id:held,text:'放下'+itemNames[held]}
    }
    let nearest=null,best=2.7
    for(const id of Object.keys(props)){
      if(id==='poster'&&!state.active)continue
      const at=locate(id);if(!at)continue
      const spot=world(at,at[2]),dist=spot.distanceTo(p)
      if(dist<best && shops.localShop(p)===shops.localShop(spot)){
        best=dist;nearest={id,kind:'pick',text:'拿起'+itemNames[id]}
      }
    }
    return nearest
  }
  function use(){
    const a=interaction();if(!a)return
    const p=explorer.position,uv=local(p.x,p.z),id=a.id
    if(a.kind==='pick'&&day.move(id,state.items[id],'player')){
      say(id==='poster'?'海报上写着「骑行社 · 面馆旁集合」。':id==='meal'?'袋子上订着小票：陆舟，打包。':'钥匙扣背面写着「陶然 · 修车」。')
      if(id==='poster')witness('我看到有人拿起了骑行社的海报。',uv)
    }else if(a.kind==='drop'){
      const atPrint=id==='poster'&&Math.hypot(uv[0]-anchors.print[0],uv[1]-anchors.print[1])<2.5
      day.move(id,'player',atPrint?'print':'ground',[...uv,p.y-root.position.y+.025])
      say(atPrint?'海报放回了打印店门口的桌子。':'已放下'+itemNames[id])
    }else if(a.kind==='stall'||a.kind==='give'){
      if(id==='poster'){
        const at=streetPosition(rider,viewer.clock.minutes,state)
        if(day.finish(a.kind==='stall'?'stall':'rider',at,'player')){
          const line=a.kind==='stall'?'海报已经送到摊位，今晚从这里集合。':'江澈接过了海报，准备送到集合点。'
          witness(line,uv,[a.kind==='stall'?host:rider]);say(line)
        }
      }else if(day.move(id,'player',a.name)){
        state.favors[a.name]=id==='meal'?'谢谢你捎来的晚饭！面还热着。':'原来是你捡到我的钥匙。我的工具柜总算能打开了！'
        day.save();say(a.name+'：'+state.favors[a.name])
      }
    }
    viewer.invalidate()
  }
  prompt.onclick=use
  document.addEventListener('keydown',e=>{
    if(!e.repeat&&!e.metaKey&&!e.altKey&&!e.ctrlKey&&!editing(e)&&command(e.code)==='KeyG'&&interaction()){e.preventDefault();use()}
  })
  document.addEventListener('visibilitychange',()=>{last=performance.now();if(document.hidden)day.save()})
  window.addEventListener('pagehide',day.save)
  function begin(){
    if(day.start())witness('江澈把海报落在打印店门口的桌上了。',anchors.print,['薛宁',rider])
    if(!arrivalAnnounced && !state.ending){arrivalAnnounced=true;say('打印店门口 ·「同学，骑行社的海报落这儿了！」')}
  }
  const visit=document.getElementById('visitEvening');visit.hidden=false
  function visitLabel(){visit.textContent=state.ending?'友四 · 重玩海报事件':'友四 · 傍晚散步'}
  visitLabel()
  visit.onclick=()=>{
    if(day.replay()){arrivalAnnounced=false;day.remember(['薛宁',rider],'江澈把海报落在打印店门口的桌上了。');visitLabel()}
    worldMap.close();viewer.clock.setTime(17*60+40);if(!viewer.clock.rate)viewer.clock.setRate(30)
    const p=world([-.55,3.72]),target=world(anchors.print)
    explorer.enterAt(p,Math.atan2(p.x-target.x,p.z-target.z));begin()
  }
  viewer.onAnimationFrame(now=>{
    const dt=Math.max(0,(now-last)/1000);last=now
    const ending=state.ending
    if(sharing?.person.name!==rider&&!document.hidden)day.tick(dt,event)
    if(ending!==state.ending || (state.ending&&!visit.textContent.includes('重玩')))visitLabel()
    const feet=explorer.position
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
        const at=locate(id);m.visible=!!at && (id!=='poster'||state.active)
        if(m.visible)m.position.set(at[0],at[2],at[1])
      }
      boothPoster.visible=state.ending==='stall'||(!!state.ending&&state.seconds>=state.finished+23)
    }
    action=interaction();prompt.hidden=!action
    if(action){const label=keyName('KeyG')+' · '+action.text;if(prompt.textContent!==label)prompt.textContent=label}
    return state.active && !state.ending && root.visible
  })
  return {pose,attach(list){actors=list},speaking(a){sharing=a},witnessReply(actor){
    return state.witness[actor.person.name]?.at(-1)??'那段我没看见。打印店的薛宁可能知道。'
  },get active(){return state.active},favor(name){return state.favors[name]},
  getActors:()=>actors,nearStreet(p){return p.distanceToSquared(print.root.position)<75**2},sight}
}
