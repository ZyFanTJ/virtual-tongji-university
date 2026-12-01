import {loadSedan} from './sedan.js'
import {profile} from '../campus/player-profile.js'
import {createStudent} from './student.js'
import {campusCar} from './car.js'
import {body,place,overlap} from './contacts.js'
import {waterLevel,riverbed} from '../campus/water.js'
import {command,keyName,heldModifier} from '../ui/keymap.js'
import { Vector3, MathUtils } from 'three'
import { createWallIndex } from './walls.js'
import { clearCameraReach } from './follow-camera.js'
import { movement } from '../ui/movement-settings.js'
import {bindTouchControls} from '../ui/touch-controls.js'
import {touchLayout} from '../ui/touch-input.js'
import { activities, playerGear, mealSeconds, biteNumber, eatingPose } from './player-gear.js'

export function createExplorer({ canvas, scene, camera, controls, invalidate, cameraChanged, cancelFlight }) {
  const walls = createWallIndex(), keys = new Set(), student = createStudent(profile.look)
  scene.add(student.body)
  let photoMode=false,gesture=null
  document.addEventListener('campusprofile',()=>{student.dress(profile.look);invalidate()})
  const gear=playerGear(scene,camera),car=campusCar(scene,walls,loadSedan,invalidate),walker=body('student'),cyclist=body('bike')
  let waterAt=()=>false,swimming=false
  const spawn = new Vector3(286, .11, -294)
  const feet = spawn.clone(), eye = new Vector3(), gaze = new Vector3(), desired = new Vector3()
  const boom = new Vector3(), lookAt = new Vector3(), wish = new Vector3(), velocity = new Vector3()
  const walkKeys = new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','Space',
    'ArrowUp','ArrowLeft','ArrowDown','ArrowRight'])
  const groundY = spawn.y, takeoff = spawn.clone()
  let flying = false, touchFlight = false, climbTo = groundY, checkModifierOnReturn = false
  const hint = document.querySelector('.hint'), orbitHint = hint.textContent
  const modeButton = document.getElementById('perspective')
  let mode = 'orbit', yaw = 2.22, pitch = .025, last = 0, stride = 0, drag
  let pendingLook = false, ready = false, lastMode = 'third'
  let cameraReach=0,thirdPersonBlend=0,externalView=false,firstLockedMove=false
  let followUnlockedMouse=false
  let fallingSpeed = 0, cameraFootY = spawn.y, jumping=false, spawned=false, gait=0
  let fleet=null,vehicleId=null,changingSeat=false,lastPrompt=null
  const vehiclePrompt=document.getElementById('vehiclePrompt')
  let landing=null, activity='walk', meals=3, eating=0,bikeSpeed=0,lastRing=-Infinity
  let bikeHeading=0,bikeSteer=0,lastLook=-Infinity,walkDistance=0
  const toolbar=document.getElementById('hotbar'),feedback=document.getElementById('itemFeedback')
  let feedbackTimer
  function tell(message){
    feedback.textContent=message
    clearTimeout(feedbackTimer);feedbackTimer=setTimeout(()=>{feedback.textContent=''},2300)
  }
  function carHint(action) {
    return touchLayout.matches ? '点「'+action+'」' : '按 '+keyName('KeyF')+' '+action
  }
  function paintItems(){
    for(const button of toolbar.querySelectorAll('button')){
      button.setAttribute('aria-pressed',String(button.dataset.item===activity))
      const k='Digit'+(activities.findIndex(item=>item.id===button.dataset.item)+1);button.querySelector('kbd').textContent=keyName(k);button.title=keyName(k)+' · '+button.querySelector('b').textContent
      if(button.dataset.item==='meal')button.querySelector('small').textContent='×'+meals
    }
  }
  function eat(){
    if(eating || flying || landing)return
    if(!meals){tell('餐盒已空，可向面馆或便利店店员领取');return}
    eating=mealSeconds;meals--;paintItems();tell('用餐中');invalidate()
  }
  function equip(id){
    if(mode==='orbit'||flying||landing)return
    if(swimming&&id!=='walk'){tell('上岸后可以切换物品');return}
    if(eating){tell('正在用餐');return}
    if(activity===id && id==='meal'){eat();return}
    if(changingSeat||jumping)return
    if(activity==='car'){tell('停车后'+carHint('下车'));return}
    if(id==='car'){summon();return}
    if(activity==='bike'&&id!=='bike'){bikeSpeed=0;velocity.set(0,0,0)}
    if(id==='bike'&&activity!==id){bikeHeading=yaw;bikeSteer=0}
    activity=id;paintItems();refreshUI();pendingLook=true;invalidate()
  }
  function nearbyCar(){
    if(mode==='orbit'||!ready||flying||landing||swimming||jumping||eating)return null
    if(fleet)return fleet.nearest(feet,car.visibleFrom)
    const spot=car.spot
    return spot&&Math.hypot(feet.x-spot.x,feet.z-spot.z)<=3.8&&car.visibleFrom(feet,spot)?spot:null
  }
  async function summon(){
    if(changingSeat||activity==='car'||!ready)return
    if(nearbyCar()){tell('走到车旁'+carHint('驾驶汽车'));return}
    const spot=car.parkingSpot(feet,yaw)
    if(!spot){tell('附近空间不足，请到开阔路面叫车');return}
    changingSeat=true
    try{
      if(fleet){if(!await fleet.request('park',null,spot)){tell('车辆暂不可用');return}}
      else car.showParked(spot)
      tell('汽车已停在附近，'+carHint('驾驶汽车'))
    }finally{changingSeat=false;invalidate()}
  }
  const interactionSources=[]
  let nextPromptAt=0
  function interaction(){
    if(mode==='orbit'||flying||landing||changingSeat||photoMode||document.querySelector('dialog[open]'))return null
    if(activity==='car')return {label:'下车',use:useCar}
    const spot=nearbyCar()
    let best=spot?{distance:Math.hypot(spot.x-feet.x,spot.z-feet.z),label:'驾驶汽车',use:useCar}:null
    for(const source of interactionSources){
      const candidate=source()
      if(candidate&&(!best||candidate.distance<best.distance))best=candidate
    }
    return best
  }
  function activateInteraction(){
    const candidate=interaction()
    if(candidate)candidate.use()
    nextPromptAt=0
    return Boolean(candidate)
  }
  async function useCar(){
    if(changingSeat)return
    const service=fleet
    if(activity==='car'){
      if(car.kmh>5){tell('请先减速到 5 km/h 以下');return}
      const exit=car.exitPoint(feet)
      if(!exit){tell('车门被挡住了，请挪车后再下车');return}
      changingSeat=true;car.stop()
      try{
        if(service&&!await service.request('exit',vehicleId,car.spot)){tell('下车未完成，请重试');return}
        car.park();if(service)car.hide()
        vehicleId=null;feet.set(exit.x,exit.y,exit.z);activity='walk';velocity.set(0,0,0)
      }finally{changingSeat=false;paintItems();refreshUI();invalidate()}
      return
    }
    let spot=nearbyCar()
    if(!spot)return
    changingSeat=true;velocity.set(0,0,0);bikeSpeed=0
    try{
      if(service){
        const assigned=await service.request('enter',spot.id)
        if(!assigned){tell('车辆已被占用或离开');return}
        spot={...assigned,id:spot.id}
      }
      if(service!==fleet)return
      car.mount(feet,spot)
      vehicleId=spot.id??null;activity='car';yaw=car.heading;pitch=-.048
    }finally{changingSeat=false;paintItems();refreshUI();invalidate()}
  }
  vehiclePrompt.onclick=activateInteraction
  function jump(){
    if(!ready||changingSeat||jumping||flying||landing||swimming||activity==='car'||activity==='bike')return
    const floor=walls.floorAt(feet.x,feet.z,feet.y+.035)
    if(Math.abs(feet.y-floor)>.05||walls.blocked(feet.x,feet.z,feet.y+1.71,feet.y+1.79))return
    jumping=true;fallingSpeed=-6.1;invalidate()
  }
  function bell(){
    if(activity!=='bike'||performance.now()-lastRing<=700)return
    lastRing=performance.now();document.dispatchEvent(new Event('campusbell'));tell('叮铃');invalidate()
  }
  function fuel(){if(activity==='car'){tell(car.refuel()?'油箱已加满':'请停车后再加油');invalidate()}}
  const touch=bindTouchControls({jump,fly:()=>beginFlight(true),land:endFlight,bell,fuel,eat,invalidate})
  const lookHint=document.getElementById('touchLookHint')
  for(const [i,item] of activities.entries()){
    const button=document.createElement('button')
    button.dataset.item=item.id;button.title=(i+1)+' · '+item.label
    const key=document.createElement('kbd'),icon=document.createElement('span'),label=document.createElement('b'),count=document.createElement('small')
    key.textContent=String(i+1);icon.textContent=item.icon;icon.ariaHidden='true';label.textContent=item.label
    button.append(key,icon,label,count);toolbar.append(button);button.onclick=()=>equip(item.id)
  }
  paintItems()
  function landingPoint(x,z,fallback) {
    if (Math.hypot(x-fallback.x,z-fallback.z)<.25) return fallback.clone()
    if (walls.canLand(x,z)) return new Vector3(x,Math.max(waterLevel+.12,walls.floorAt(x,z,groundY+1.65)),z)
    for (let radius=1; radius<=100; radius+=1) {
      const count=Math.ceil(2*Math.PI*radius/2)
      for (let i=0;i<count;i++) {
        const angle=i*2*Math.PI/count
        const nx=x+radius*Math.cos(angle), nz=z+radius*Math.sin(angle)
        if (walls.canLand(nx,nz)) return new Vector3(nx,Math.max(waterLevel+.12,walls.floorAt(nx,nz,groundY+1.65)),nz)
      }
    }
    return fallback.clone()
  }
  function beginFlight(byTouch=false) {
    if(!ready||eating||flying||mode==='orbit')return
    if(activity==='car'||changingSeat){tell('停车下车后可以飞行');return}
    jumping=false;swimming=false;bikeSpeed=0
    if(!landing)takeoff.copy(feet)
    landing=null;flying=true;touchFlight=byTouch;fallingSpeed=0;climbTo=feet.y+12
    refreshUI();invalidate()
  }
  function endFlight() {
    if (!flying) return
    flying=false; touchFlight=false; checkModifierOnReturn=false
    const floor=walls.floorAt(feet.x,feet.z,feet.y+.02)
    const clearRoof=floor>groundY+.3 && !walls.blocked(feet.x,feet.z,floor+.04,floor+1.75)
    const to=clearRoof?new Vector3(feet.x,floor,feet.z):landingPoint(feet.x,feet.z,takeoff)
    const lateral=Math.hypot(to.x-feet.x,to.z-feet.z)
    let cruise=feet.y
    for(let d=0;lateral>.3 && d<lateral;d+=1){
      const k=d/lateral
      cruise=Math.max(cruise,walls.floorAt(feet.x+(to.x-feet.x)*k,feet.z+(to.z-feet.z)*k,Infinity)+.4)
    }
    landing={from:feet.clone(),to,elapsed:0,cruise,
      align:lateral>.3?Math.max(.45,lateral/14,(cruise-feet.y)/12):0,
      descend:Math.min(7,Math.max(.55,Math.sqrt(Math.abs(cruise-to.y))*.44))}
    fallingSpeed=0
    velocity.set(0,0,0); pendingLook=true; refreshUI(); invalidate()
  }
  function pauseInput() { touch.reset();keys.clear();car.stop();bikeSpeed=0; velocity.set(0,0,0); last = 0; drag = null; invalidate() }
  function stop() { endFlight(); pauseInput() }
  // Pointer capture and window focus can change independently of the physical
  // flight key. Keep altitude until a release or a current modifier report.
  function syncAfterFocus(e) {
    if (!checkModifierOnReturn || !document.hasFocus()) return
    checkModifierOnReturn=false
    if (!heldModifier(e,'AltLeft')) endFlight()
  }
  function suspend() {
    checkModifierOnReturn=flying&&!touchFlight
    pauseInput()
  }
  function refreshUI() {
    const walking = mode !== 'orbit'
    modeButton.title='切换玩家视角（'+keyName('KeyV')+'）'
    document.getElementById('overhead').title='切换当前位置俯瞰或落地（'+keyName('KeyM')+'）'
    document.body.classList.toggle('walking', walking)
    touch.setState(activity,flying,Boolean(landing),swimming)
    document.getElementById('overhead').textContent = walking ? '俯瞰当前位置' : '在此落地'
    modeButton.textContent = mode === 'orbit' ? '返回步行' : mode === 'first' ? '切到第三人称' : '切到第一人称'
    hint.textContent=flying ? '飞行中 · 方向键移动 · '+keyName('Space')+' 上升 · '+keyName('ShiftLeft')+' 下降 · 松开 '+keyName('AltLeft')+' 落地' :
      landing ? '正在降落' : walking ?
      (swimming?'游泳':activity==='car'?keyName('KeyW')+'/'+keyName('KeyS')+' 加速／制动倒车 · '+keyName('Space')+' 急刹 · '+keyName('KeyR')+' 停车加油':activity==='bike'?keyName('Space')+' 刹车 · '+keyName('KeyB')+' 车铃':activity==='meal'?keyName('Digit3')+' 用餐':keyName('Space')+' 跳跃')+' · '+keyName('Tab')+' 全图 · '+keyName('KeyE')+' 建筑 · '+keyName('KeyF')+' 互动 · '+keyName('KeyH')+' 动作 · '+keyName('KeyP')+' 拍照' : orbitHint
    student.body.visible = mode === 'third'
    if(!walking){gear.hide();vehiclePrompt.hidden=true;lastPrompt=null}
  }
  function enter(next = lastMode, market = false) {
    cancelFlight()
    stop()
    if(market&&activity==='car'){market=false;tell('停车下车后可以切换地点')}
    spawned=true
    if (market) {
      jumping=false;car.park();activity='walk';swimming=false;eating=0;paintItems();landing=null
      feet.copy(spawn); yaw = 2.22; pitch = .025
      if (market === 'north') { feet.set(271,.11,-291); yaw = .92 }
      if (market === 'you4') { feet.set(362.8,.11,-296.5); yaw = -2.42; pitch = .05 }
    }
    if (mode === 'orbit') {
      // Consume residual orbit damping before handing the camera to the player.
      controls.enableDamping = false; controls.update(); controls.enableDamping = true
    }
    if(mode==='orbit'){cameraReach=0;thirdPersonBlend=0;externalView=false}
    mode = lastMode = next
    if(!jumping)fallingSpeed=0; cameraFootY=feet.y
    controls.enabled = false
    camera.fov = 68; camera.near = .06; camera.updateProjectionMatrix()
    pendingLook = true; refreshUI(); invalidate()
  }
  function leave() {
    if (mode === 'orbit') return
    followUnlockedMouse=false
    if (document.pointerLockElement === canvas) document.exitPointerLock()
    mode = 'orbit';car.view(true);stop(); refreshUI(); controls.enabled = true
    camera.near = .48; camera.updateProjectionMatrix()
  }
  function toggle() {
    if (mode === 'orbit') { enter(); return }
    mode = lastMode = mode === 'first' ? 'third' : 'first'
    pendingLook = true; refreshUI(); invalidate()
  }
  modeButton.onclick = toggle
  function requestMouseLock(){
    try { canvas.requestPointerLock?.()?.catch?.(()=>{}) } catch { /* The unlocked mouse handler remains available. */ }
  }
  function resumeMouseLook(){
    if(document.querySelector('dialog[open]')||document.hidden||!document.hasFocus())return
    canvas.focus({preventScroll:true})
    if(mode==='orbit'||!matchMedia('(any-pointer: fine)').matches)return
    followUnlockedMouse=true
    if(document.pointerLockElement!==canvas)requestMouseLock()
  }
  function turn(dx,dy) {
    if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dx)>Math.max(220,canvas.clientWidth*.42)||Math.abs(dy)>Math.max(180,canvas.clientHeight*.42))return
    const gain = .0022 * movement.sensitivity
    lastLook=performance.now();yaw -= dx*gain
    pitch = MathUtils.clamp(pitch-dy*gain,-1.42,1.42)
    pendingLook = true; invalidate()
  }
  canvas.addEventListener('pointerdown', e => {
    if (mode === 'orbit' || drag || e.button !== 0) return
    canvas.focus({preventScroll:true})
    drag = { id:e.pointerId, x:e.clientX, y:e.clientY }
    if (e.pointerType === 'mouse' && document.pointerLockElement !== canvas) {
      requestMouseLock()
    }
    if (document.pointerLockElement !== canvas) canvas.setPointerCapture(e.pointerId)
  })
  document.addEventListener('mousemove', e => {
    syncAfterFocus(e)
    if (document.querySelector('dialog[open]')) return
    if(mode==='orbit')return
    if(document.pointerLockElement!==canvas && !(followUnlockedMouse && e.target===canvas && !drag && document.hasFocus()))return
    if(firstLockedMove){firstLockedMove=false;return}
    turn(e.movementX,e.movementY)
  })
  canvas.addEventListener('pointermove', e => {
    if (mode === 'orbit' || drag?.id !== e.pointerId || document.pointerLockElement === canvas) return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(e.pointerType!=='mouse' && Math.abs(dx)+Math.abs(dy)>1)lookHint.hidden=true
    turn(dx,dy); drag.x=e.clientX; drag.y=e.clientY
  })
  for (const name of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(name, e => { if(drag?.id===e.pointerId)drag=null })
  document.addEventListener('pointerlockchange',()=>{drag=null;firstLockedMove=document.pointerLockElement===canvas;if(firstLockedMove)followUnlockedMouse=false;else pauseInput()})
  document.addEventListener('campuskeys',()=>{pauseInput();refreshUI();paintItems()})
  document.addEventListener('keydown', e => {
    syncAfterFocus(e)
    if (mode==='orbit'||e.metaKey||document.querySelector('dialog[open]')||
        e.target.closest?.('input,textarea,select,[contenteditable=true]'))return
    const code=command(e.code)
    if(code==='AltLeft'){
      if(!ready||eating)return
      e.preventDefault()
      beginFlight()
      return
    }
    if((e.ctrlKey||e.altKey)&&!flying&&!heldModifier(e,'ShiftLeft'))return
    const slot=/^Digit[1-4]$/.test(code)?activities[Number(code.slice(-1))-1]:null
    if(code==='KeyF'){if(!e.repeat&&activateInteraction())e.preventDefault();return}
    if(slot && !e.repeat){e.preventDefault();equip(slot.id);return}
    if((activity==='bike'||activity==='car')&&!flying&&!landing){
      if(activity==='car'&&code==='KeyR'&&!e.repeat){e.preventDefault();fuel();return}
      if(code==='Space'){e.preventDefault();keys.add(code);invalidate();return}
      if(activity==='bike'&&code==='KeyB'&&!e.repeat){e.preventDefault();bell();return}
    }
    if(code==='Space'&&!flying){e.preventDefault();if(!e.repeat)jump();return}
    if(code==='KeyV'&&!e.repeat){e.preventDefault();toggle();return}
    if(!walkKeys.has(code)||(!flying&&(code==='Space'||code.startsWith('Arrow'))))return
    e.preventDefault();keys.add(code);invalidate()
  })
  document.addEventListener('keyup',e=>{
    const code=command(e.code)
    keys.delete(code)
    if(code==='AltLeft' && !touchFlight && !heldModifier(e,'AltLeft')){e.preventDefault();endFlight()}
    else syncAfterFocus(e)
  })
  window.addEventListener('blur', suspend)
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend() })
  let wheelAt=-Infinity,wheelAmount=0,wheelUsed=false
  canvas.addEventListener('wheel',e=>{
    if(mode==='orbit'||e.ctrlKey||!e.deltaY)return
    e.preventDefault()
    const now=performance.now(),delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1)
    if(now-wheelAt>170||Math.sign(delta)!==Math.sign(wheelAmount)){wheelAmount=0;wheelUsed=false}
    wheelAt=now;wheelAmount+=delta
    if(wheelUsed||Math.abs(wheelAmount)<48)return
    wheelUsed=true
    const i=activities.findIndex(item=>item.id===activity)
    const next=activities[(i+Math.sign(wheelAmount)+activities.length)%activities.length]
    equip(next.id)
  },{passive:false})
  function update(now) {
    const dt = last ? Math.min(activity==='car'?.12:.065,(now-last)/1000) : 1/60
    last = now
    const stick=touch.state
    const forward = MathUtils.clamp(stick.forward + Number(keys.has('KeyW') || (flying && keys.has('ArrowUp')))-Number(keys.has('KeyS') || (flying && keys.has('ArrowDown'))),-1,1)
    const side = MathUtils.clamp(stick.side + Number(keys.has('KeyD') || (flying && keys.has('ArrowRight')))-Number(keys.has('KeyA') || (flying && keys.has('ArrowLeft'))),-1,1)
    const riding=activity==='bike'&&!flying&&!landing
    const driving=activity==='car'&&!flying&&!landing
    if(riding){
      bikeSteer=MathUtils.damp(bikeSteer,side,7,dt)
      const turn=-bikeSpeed*Math.tan(bikeSteer*.58/(1+.16*Math.abs(bikeSpeed)))*dt/1.08
      bikeHeading+=turn;yaw+=turn
    }
    if((riding||driving)&&now-lastLook>1000&&(riding?Math.abs(bikeSpeed)>.3:car.moving)){
      const heading=riding?bikeHeading:car.heading
      yaw+=Math.atan2(Math.sin(heading-yaw),Math.cos(heading-yaw))*(1-Math.exp(-3.8*dt))
    }
    const sin = Math.sin(yaw), cos = Math.cos(yaw)
    const shift = keys.has('ShiftLeft') || keys.has('ShiftRight')
    const sprint = shift ? 1 : MathUtils.smoothstep(Math.hypot(stick.forward,stick.side),.72,1)
    const brake = keys.has('Space') || stick.brake || changingSeat
    const speed = (flying ? 40 : swimming ? 1.5 : riding ? (forward<0?2:MathUtils.lerp(7.2,10,sprint)) : MathUtils.lerp(2.9,5.6,sprint)) * movement.speed
    const strafe=riding?0:side
    wish.set(strafe*cos-forward*sin,0,-strafe*sin-forward*cos).clampLength(0,1).multiplyScalar(ready&&!eating&&!landing&&!changingSeat ? speed : 0)
    if(driving)velocity.set(0,0,0)
    else if(riding){
      const target=ready&&!brake?forward*speed:0
      const rate=brake?8:forward?(bikeSpeed*forward<0?6:2.7/(1+.12*Math.abs(bikeSpeed))):.22+.018*bikeSpeed*bikeSpeed
      bikeSpeed+=MathUtils.clamp(target-bikeSpeed,-rate*dt,rate*dt)
      velocity.set(-Math.sin(bikeHeading)*bikeSpeed,0,-Math.cos(bikeHeading)*bikeSpeed)
    }else velocity.lerp(wish,1-Math.exp(-16*dt))
    if(eating){
      const oldBite=biteNumber(mealSeconds-eating)
      eating=Math.max(0,eating-dt)
      if(biteNumber(mealSeconds-eating)>oldBite)document.dispatchEvent(new Event('campusbite'))
      if(!eating){document.dispatchEvent(new Event('campusswallow'));tell('吃好了')}
    }
    const mealTime=eating?mealSeconds-eating:0,holdingMeal=activity==='meal'&&!flying&&!landing
    if (velocity.lengthSq() < .0004) velocity.set(0,0,0)
    const oldX = feet.x, oldZ = feet.z
    const oldY = feet.y
    if (flying) {
      climbTo = MathUtils.clamp(climbTo+(Number(keys.has('Space')||stick.up)-Number(shift||stick.down))*24*movement.speed*dt,groundY+1,260)
      feet.y = MathUtils.damp(feet.y,climbTo,5,dt)
    }
    if(landing){
      const l=landing;l.elapsed+=dt
      const k=l.align?MathUtils.smoothstep(l.elapsed,0,l.align):1
      const drop=MathUtils.smoothstep(l.elapsed,l.align,l.align+l.descend)
      feet.lerpVectors(l.from,l.to,k)
      feet.y=MathUtils.lerp(MathUtils.lerp(l.from.y,l.cruise,k),l.to.y,drop)
      cameraFootY=feet.y
      if(drop===1){feet.copy(l.to);landing=null;refreshUI()}
    } else if (flying) {
      feet.addScaledVector(velocity,dt)
      cameraFootY=feet.y
    } else if(driving){
      yaw+=car.step(feet,dt,ready&&!changingSeat?forward:0,side,brake,movement.speed)
      cameraFootY=MathUtils.damp(cameraFootY,feet.y,14,dt)
    } else {
      const dx=velocity.x*dt, dz=velocity.z*dt
      const substeps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.16))
      for(let i=0;i<substeps;i++){
        if(dx)move(feet.x+dx/substeps,feet.z)
        if(dz)move(feet.x,feet.z+dz/substeps)
      }
      const floor=walls.floorAt(feet.x,feet.z,feet.y+.035)
      const wet=floor<=riverbed+.01&&waterAt(feet.x,feet.z)
      if(wet&&feet.y<=waterLevel+.05){
        if(!swimming){jumping=false;swimming=true;fallingSpeed=Math.min(3.3,Math.max(0,fallingSpeed));eating=0;activity='walk';bikeSpeed=0;paintItems();refreshUI();tell('进入水中 · 向岸边游可上岸')}
        const surface=waterLevel-1.03+.095*Math.sin(now*.0028+feet.x*.06)+.032*Math.cos(now*.005)
        fallingSpeed+=((feet.y-surface)*15-fallingSpeed*3.5)*dt
        feet.y-=fallingSpeed*dt
      } else if(jumping||feet.y>floor+.001) {
        fallingSpeed+=16*dt
        const next=feet.y-fallingSpeed*dt
        if(next>feet.y&&walls.blocked(feet.x,feet.z,feet.y+1.72,next+1.72))fallingSpeed=0
        else feet.y=Math.max(floor,next)
        if(feet.y<=floor+.001&&fallingSpeed>=0){jumping=false;fallingSpeed=0}
      } else fallingSpeed=0
      if(swimming&&!wet){swimming=false;refreshUI()}
      cameraFootY=MathUtils.damp(cameraFootY,feet.y,swimming?8:16,dt)
    }
    const distance = Math.hypot(feet.x-oldX,feet.z-oldZ)
    if(riding&&distance<.001&&Math.abs(bikeSpeed)*dt>.01){bikeSpeed=0;velocity.set(0,0,0)}
    else if(riding&&distance>.001){const slope=MathUtils.clamp((feet.y-oldY)/distance,-.32,.32);bikeSpeed=Math.sign(bikeSpeed)*Math.max(0,Math.abs(bikeSpeed)-9.8*slope*dt)}
    if(!riding&&!driving&&!flying&&!landing&&!swimming&&distance&&fallingSpeed===0){
      walkDistance+=distance;if(walkDistance>.83){walkDistance%=.83;document.dispatchEvent(new Event('campusfootstep'))}
    }
    gait=distance/dt
    if(now>=nextPromptAt){
      const target=interaction(),prefix=touchLayout.matches?'':(target?.door?keyName('KeyF')+' / '+keyName('KeyE'):keyName('KeyF'))+' · '
      const label=target?prefix+target.label:''
      vehiclePrompt.toggleAttribute('data-door',Boolean(target?.door))
      if(label!==lastPrompt){lastPrompt=label;vehiclePrompt.hidden=!label;vehiclePrompt.textContent=label}
      nextPromptAt=now+100
    }
    stride += distance*4
    student.body.position.copy(feet); student.body.rotation.y = riding?bikeHeading:yaw
    if(gesture&&(now>=gesture.end||driving||riding||flying||jumping||eating||distance>.012))gesture=null
    if(gesture?.yaw!==undefined)student.body.rotation.y=gesture.yaw
    student.pose(distance && !flying ? Math.sin(stride)*Math.min(.55,distance/dt*.15) : 0,holdingMeal,eatingPose(mealTime),jumping?1:0,gesture,now,riding)
    eye.copy(feet); eye.y = cameraFootY+(driving?1.28:1.65)
    gaze.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))
    camera.position.copy(eye)
    lookAt.copy(gaze).multiplyScalar(5)
    let cameraSettling=false
    if (mode==='third'||cameraReach>0||thirdPersonBlend>0) {
      desired.copy(eye).addScaledVector(gaze,driving?-5.8-car.kmh*.014:riding?-3.85:-3.35)
      desired.y = MathUtils.clamp(desired.y+(driving?1.35:.51),feet.y+.35,feet.y+(driving?4.3:3.44))
      boom.subVectors(desired,eye)
      const length = boom.length()
      boom.normalize()
      const reach=flying||landing?length:clearCameraReach(eye,boom,length,walls.cameraBlocked)
      const target=mode==='third'?reach:0
      cameraReach=Math.min(reach,MathUtils.damp(cameraReach,target,target<cameraReach?17:5.8,dt))
      cameraSettling=Math.abs(cameraReach-target)>.014
      if(!cameraSettling)cameraReach=target
      camera.position.addScaledVector(boom,cameraReach)

      // Preserve the open-space framing. Only a deliberate perspective change
      // blends back to eye-level aim; a pillar cannot tilt the view.
      const framing=mode==='third'?1:0
      thirdPersonBlend=MathUtils.damp(thirdPersonBlend,framing,framing?5.8:17,dt)
      if(Math.abs(thirdPersonBlend-framing)<.004)thirdPersonBlend=framing
      cameraSettling ||= thirdPersonBlend!==framing
      lookAt.addScaledVector(boom,-length*thirdPersonBlend)
    }
    externalView=cameraReach > (externalView ? .45 : .65)
    student.body.visible=(externalView||photoMode)&&!driving
    car.view(externalView||photoMode)
    gear.pose(feet,riding?bikeHeading:yaw,externalView||photoMode,riding,holdingMeal,mealTime,bikeSteer*Math.min(.24,Math.abs(bikeSpeed)*.03))
    lookAt.add(camera.position)
    controls.target.copy(lookAt); camera.lookAt(lookAt)
    if (distance || Math.abs(feet.y-oldY)>.0001 || pendingLook) cameraChanged()
    pendingLook = false
    if (gesture || cameraSettling || jumping || swimming || car.moving || landing || eating || velocity.lengthSq() || fallingSpeed || Math.abs(cameraFootY-feet.y)>.001 || (ready && (side || forward)) ||
        (flying && (Math.abs(feet.y-climbTo)>.002 || shift || keys.has('Space') || stick.up || stick.down))) invalidate()
    else last = 0
  }
  function move(x,z){
    if(swimming&&!waterAt(x,z)){
      const y=walls.floorAt(x,z,groundY+.29)
      if(!walls.blocked(x,z,y+.29,y+1.72)){feet.set(x,y,z);fallingSpeed=0}
      return
    }
    if(activity==='bike')for(const along of [-.5,.5]){
      if(walls.blocked(x+along*Math.sin(bikeHeading),z+along*Math.cos(bikeHeading),feet.y+.29,feet.y+1.7,.32))return
    }
    if(jumping){
      if(!walls.blocked(x,z,feet.y+.025,feet.y+1.72)){feet.x=x;feet.z=z}
    }else walls.moveAxis(feet,x,z)
  }
  return { walls,
    setPhotoMode(on){photoMode=on;pauseInput();pendingLook=true;invalidate()},
    playGesture(g){gesture=g;invalidate()},
    get animateOutfit(){return mode!=='orbit'&&student.radiant&&student.body.visible},
    addInteraction(source){interactionSources.push(source)},
    setFleet(service){
      // A new session must acquire its own seat before driving online.
      if(!service&&activity==='car'){
        vehicleId=null;fleet=null;invalidate();return
      }
      if(service&&activity==='car'){
        const out=car.exitPoint(feet)
        if(out)feet.set(out.x,out.y,out.z)
        activity='walk';paintItems();refreshUI();tell('已重新连接，可在快捷栏重新叫车')
      }
      vehicleId=null;car.hide();fleet=service;invalidate()
    },
    networkState(){
      if(!spawned)return null
      const action=activity==='car'?'car':mode==='orbit'?(activity==='walk'?'idle':activity):flying||landing?'fly':swimming?'swim':jumping?'jump':eating?'eat':activity==='walk'?(gait>.08?'walk':'idle'):activity
      return {x:feet.x,y:feet.y,z:feet.z,yaw:activity==='car'?car.heading:activity==='bike'?bikeHeading:yaw,action,gait:mode==='orbit'?0:Math.min(32,gait),doing:gesture?.kind}
    },setWater(fn){waterAt=fn;walls.setBaseFloor((x,z)=>fn(x,z)?riverbed:groundY,fn.hasCell)},
    get instruments(){if(mode==='orbit'||flying||landing)return null
      if(activity==='car')return car.instruments
      if(activity==='bike')return {kind:'bike',kmh:Math.abs(bikeSpeed)*3.6}
      return null},
    get travelYaw(){return activity==='car'?car.heading:activity==='bike'?bikeHeading:yaw},
    get swimming(){return swimming},get drivingSpeed(){return mode!=='orbit'&&activity==='car'?car.kmh:null},
    blocksActor(actor){
      if(overlap(car.hull,actor))return true
      if(mode==='orbit'||flying||activity==='car')return false
      return overlap(place(activity==='bike'?cyclist:walker,feet.x,feet.y,feet.z,activity==='bike'?bikeHeading:yaw),actor)
    },enter, leave, update, pauseInput, resumeMouseLook, pauseForMenu:stop, get active() { return mode !== 'orbit' },
    get position() { return feet },
    get flying() { return flying||!!landing },
    get avatarVisible(){return mode==='third'&&cameraReach>.85},get thirdPerson(){return mode==='third'},tell,addMeal(){meals++;paintItems()},
    groundPosition() { return new Vector3(feet.x,groundY,feet.z) },
    safeGroundPose() {
      if(!ready||!spawned||mode==='orbit'||flying||landing||jumping||swimming||changingSeat||activity==='car')return null
      const {x,y,z}=feet, floor=walls.floorAt(x,z,y+.035)
      if(floor<-.3||Math.abs(y-floor)>.06||walls.cameraBlocked(x,z,floor+.29,floor+1.72))return null
      return {x,y:floor,z,yaw}
    },
    enterAt(target,heading) {
      if(changingSeat||activity==='car'){enter();tell('停车后'+carHint('下车')+'，再切换地点');return}
      jumping=false;fallingSpeed=0
      const fallback=feet.clone()
      enter();car.park();if(activity==='car')activity='walk';swimming=false;paintItems();landing=null
      feet.copy(landingPoint(target.x,target.z,fallback));cameraFootY=feet.y
      if(heading!==undefined){yaw=heading;pitch=.015;activity='walk';eating=0;paintItems()}
      refreshUI();invalidate()
    },
    teleportTo(target,{sameFloor=false}={}){
      if(changingSeat||activity==='car'||!ready)return null
      // Prefer a walkable floor on the requested storey; allow room around a player.
      for(const radius of [0,1.2,2.4,4,6]){
        for(let i=0;i<(radius?12:1);i++){
          const angle=i*Math.PI/6,x=target.x+radius*Math.cos(angle),z=target.z+radius*Math.sin(angle)
          const y=walls.floorAt(x,z,target.y+.45)
          if(y<-.3||(sameFloor&&Math.abs(y-target.y)>.3)||walls.blocked(x,z,y+.25,y+1.75))continue
          enter();landing=null;flying=false;jumping=false;fallingSpeed=0;swimming=false
          activity='walk';vehicleId=null;bikeSpeed=0;eating=0;gesture=null
          feet.set(x,y,z);yaw=target.yaw;pitch=.015;cameraFootY=y;cameraReach=0;pendingLook=true
          paintItems();refreshUI();invalidate()
          return {x,y,z}
        }
      }
      return null
    },
    get yaw() { return yaw }, setReady() { ready=true; invalidate() } }
}
