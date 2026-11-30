import {command,keyName,heldModifier} from '../ui/keymap.js'
import { BoxGeometry, Group, Mesh, MeshLambertMaterial, Vector3, MathUtils } from 'three'
import { createWallIndex } from './walls.js'
import { movement } from '../ui/movement-settings.js'
import { activities, playerGear } from './player-gear.js'

function createStudent() {
  const body = new Group(), cube = new BoxGeometry()
  const palette = new Map()
  function part(parent, color, x, y, z, w, h, d) {
    if (!palette.has(color)) palette.set(color, new MeshLambertMaterial({ color }))
    const mesh = new Mesh(cube, palette.get(color))
    mesh.position.set(x,y,z); mesh.scale.set(w,h,d); parent.add(mesh)
  }
  part(body, 0x486766, 0,1.04,0, .46,.59,.26)
  part(body, 0xd8af91, 0,1.50,0, .32,.34,.31)
  part(body, 0x392f2c, 0,1.67,.012, .34,.12,.32)
  part(body, 0x302c29, 0,1.56,.14, .33,.18,.065)
  part(body, 0xbc8455, 0,1.06,.18, .32,.42,.18)
  part(body, 0x916442, 0,.99,.28, .23,.17,.045)
  const legs = [], arms = []
  for (const side of [-1,1]) {
    const leg = new Group(), arm = new Group()
    leg.position.set(side*.115,.75,0); arm.position.set(side*.29,1.29,0)
    part(leg, 0x35404b, 0,-.34,0, .194,.68,.21)
    part(leg, 0xede9dc, 0,-.70,-.028, .205,.10,.27)
    part(arm, 0x486766, 0,-.19,0, .135,.38,.17)
    part(arm, 0xd8af91, 0,-.43,0, .12,.15,.14)
    body.add(leg,arm); legs.push(leg); arms.push(arm)
  }
  body.visible = false
  return { body, pose(swing) {
    legs[0].rotation.x = arms[1].rotation.x = swing
    legs[1].rotation.x = arms[0].rotation.x = -swing
  } }
}

export function createExplorer({ canvas, scene, camera, controls, invalidate, cameraChanged, cancelFlight }) {
  const walls = createWallIndex(), keys = new Set(), student = createStudent()
  scene.add(student.body)
  const gear=playerGear(scene,camera)
  const spawn = new Vector3(286, .11, -294)
  const feet = spawn.clone(), eye = new Vector3(), gaze = new Vector3(), desired = new Vector3()
  const boom = new Vector3(), lookAt = new Vector3(), wish = new Vector3(), velocity = new Vector3()
  const walkKeys = new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','Space',
    'ArrowUp','ArrowLeft','ArrowDown','ArrowRight'])
  const groundY = spawn.y, takeoff = spawn.clone()
  let flying = false, climbTo = groundY, checkModifierOnReturn = false
  const hint = document.querySelector('.hint'), orbitHint = hint.textContent
  const modeButton = document.getElementById('perspective')
  let mode = 'orbit', yaw = 2.22, pitch = .025, last = 0, stride = 0, drag
  let pendingLook = false, ready = false, lastMode = 'first'
  let fallingSpeed = 0, cameraFootY = spawn.y
  let landing=null, activity='walk', meals=3, eating=0
  const toolbar=document.getElementById('hotbar'),feedback=document.getElementById('itemFeedback')
  let feedbackTimer
  function tell(message){
    feedback.textContent=message
    clearTimeout(feedbackTimer);feedbackTimer=setTimeout(()=>{feedback.textContent=''},2300)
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
    eating=1.65;meals--;paintItems();tell('用餐中');invalidate()
  }
  function equip(id){
    if(mode==='orbit'||flying||landing)return
    if(eating){tell('正在用餐');return}
    if(activity===id && id==='meal'){eat();return}
    activity=id;paintItems();refreshUI();pendingLook=true;invalidate()
  }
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
    if (walls.canLand(x,z)) return new Vector3(x,walls.floorAt(x,z,groundY+.29),z)
    for (let radius=1; radius<=100; radius+=1) {
      const count=Math.ceil(2*Math.PI*radius/2)
      for (let i=0;i<count;i++) {
        const angle=i*2*Math.PI/count
        const nx=x+radius*Math.cos(angle), nz=z+radius*Math.sin(angle)
        if (walls.canLand(nx,nz)) return new Vector3(nx,walls.floorAt(nx,nz,groundY+.29),nz)
      }
    }
    return fallback.clone()
  }
  function endFlight() {
    if (!flying) return
    flying=false; checkModifierOnReturn=false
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
  function pauseInput() { keys.clear(); velocity.set(0,0,0); last = 0; drag = null; invalidate() }
  function stop() { endFlight(); pauseInput() }
  // Pointer capture and window focus can change independently of the physical
  // flight key. Keep altitude until a release or a current modifier report.
  function syncAfterFocus(e) {
    if (!checkModifierOnReturn || !document.hasFocus()) return
    checkModifierOnReturn=false
    if (!heldModifier(e,'AltLeft')) endFlight()
  }
  function suspend() {
    checkModifierOnReturn=flying
    pauseInput()
  }
  function refreshUI() {
    const walking = mode !== 'orbit'
    modeButton.title='切换玩家视角（'+keyName('KeyV')+'）'
    document.getElementById('overhead').title='切换当前位置俯瞰或落地（'+keyName('KeyM')+'）'
    document.body.classList.toggle('walking', walking)
    document.getElementById('overhead').textContent = walking ? '俯瞰当前位置' : '在此落地'
    modeButton.textContent = mode === 'orbit' ? '返回步行' : mode === 'first' ? '切到第三人称' : '切到第一人称'
    hint.textContent=flying ? '飞行中 · 方向键移动 · '+keyName('Space')+' 上升 · '+keyName('ShiftLeft')+' 下降 · 松开 '+keyName('AltLeft')+' 落地' :
      landing ? '正在降落' : walking ?
      (activity==='bike'?'骑行':activity==='meal'?keyName('Space')+' 用餐':'步行')+' · '+keyName('AltLeft')+' 飞行 · '+keyName('Tab')+' 全图 · '+keyName('KeyV')+' 换人称 · '+keyName('KeyE')+' 互动 · '+keyName('KeyF')+' 对话' : orbitHint
    student.body.visible = mode === 'third'
    if(!walking)gear.hide()
  }
  function enter(next = lastMode, market = false) {
    cancelFlight()
    stop()
    if (market) {
      landing=null
      feet.copy(spawn); yaw = 2.22; pitch = .025
      if (market === 'north') { feet.set(271,.11,-291); yaw = .92 }
      if (market === 'you4') { feet.set(362.8,.11,-296.5); yaw = -2.42; pitch = .05 }
    }
    if (mode === 'orbit') {
      // Consume residual orbit damping before handing the camera to the player.
      controls.enableDamping = false; controls.update(); controls.enableDamping = true
    }
    mode = lastMode = next
    fallingSpeed=0; cameraFootY=feet.y
    controls.enabled = false
    camera.fov = 68; camera.near = .06; camera.updateProjectionMatrix()
    pendingLook = true; refreshUI(); invalidate()
  }
  function leave() {
    if (mode === 'orbit') return
    if (document.pointerLockElement === canvas) document.exitPointerLock()
    mode = 'orbit'; stop(); refreshUI(); controls.enabled = true
    camera.near = .48; camera.updateProjectionMatrix()
  }
  function toggle() {
    if (mode === 'orbit') { enter(); return }
    mode = lastMode = mode === 'first' ? 'third' : 'first'
    pendingLook = true; refreshUI(); invalidate()
  }
  modeButton.onclick = toggle
  function turn(dx,dy) {
    const gain = .0022 * movement.sensitivity
    yaw -= dx*gain
    pitch = MathUtils.clamp(pitch-dy*gain,-1.42,1.42)
    pendingLook = true; invalidate()
  }
  canvas.addEventListener('pointerdown', e => {
    if (mode === 'orbit' || e.button !== 0) return
    canvas.focus({preventScroll:true})
    drag = { id:e.pointerId, x:e.clientX, y:e.clientY }
    if (e.pointerType === 'mouse' && document.pointerLockElement !== canvas) {
      try { canvas.requestPointerLock?.()?.catch?.(() => {}) } catch { /* Drag still works without capture permission. */ }
    }
    if (document.pointerLockElement !== canvas) canvas.setPointerCapture(e.pointerId)
  })
  document.addEventListener('mousemove', e => {
    syncAfterFocus(e)
    if (document.querySelector('dialog[open]')) return
    if (mode !== 'orbit' && document.pointerLockElement === canvas) turn(e.movementX,e.movementY)
  })
  canvas.addEventListener('pointermove', e => {
    if (mode === 'orbit' || drag?.id !== e.pointerId || document.pointerLockElement === canvas) return
    turn(e.clientX-drag.x,e.clientY-drag.y); drag.x=e.clientX; drag.y=e.clientY
  })
  for (const name of ['pointerup','pointercancel']) canvas.addEventListener(name, () => { drag = null })
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== canvas) pauseInput() })
  document.addEventListener('campuskeys',()=>{pauseInput();refreshUI();paintItems()})
  document.addEventListener('keydown', e => {
    syncAfterFocus(e)
    if (mode==='orbit'||e.metaKey||document.querySelector('dialog[open]')||
        e.target.closest?.('input,textarea,select,[contenteditable=true]'))return
    const code=command(e.code)
    if(code==='AltLeft'){
      if(!ready||eating)return
      e.preventDefault()
      if(!flying){
        if(!landing)takeoff.copy(feet)
        landing=null;flying=true;fallingSpeed=0;climbTo=feet.y+12
        refreshUI();invalidate()
      }
      return
    }
    if((e.ctrlKey||e.altKey)&&!flying&&!heldModifier(e,'ShiftLeft'))return
    const slot=/^Digit[1-3]$/.test(code)?activities[Number(code.slice(-1))-1]:null
    if(slot && !e.repeat){e.preventDefault();equip(slot.id);return}
    if(code==='Space' && activity==='meal' && !flying){e.preventDefault();if(!e.repeat)eat();return}
    if(code==='KeyV'&&!e.repeat){e.preventDefault();toggle();return}
    if(!walkKeys.has(code)||(!flying&&(code==='Space'||code.startsWith('Arrow'))))return
    e.preventDefault();keys.add(code);invalidate()
  })
  document.addEventListener('keyup',e=>{
    const code=command(e.code)
    keys.delete(code)
    if(code==='AltLeft' && !heldModifier(e,'AltLeft')){e.preventDefault();endFlight()}
    else syncAfterFocus(e)
  })
  window.addEventListener('blur', suspend)
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend() })
  for (const button of document.querySelectorAll('[data-walk]')) {
    button.onpointerdown = e => {
      e.preventDefault(); button.setPointerCapture(e.pointerId); keys.add(button.dataset.walk); invalidate()
    }
    button.onlostpointercapture = () => keys.delete(button.dataset.walk)
  }
  let lastWheel=-Infinity
  canvas.addEventListener('wheel',e=>{
    if(mode==='orbit'||e.ctrlKey||!e.deltaY)return
    e.preventDefault()
    if(performance.now()-lastWheel<160)return
    lastWheel=performance.now()
    const i=activities.findIndex(item=>item.id===activity)
    const next=activities[(i+Math.sign(e.deltaY)+activities.length)%activities.length]
    equip(next.id)
  },{passive:false})
  function update(now) {
    const dt = last ? Math.min(.05,(now-last)/1000) : 1/60
    last = now
    const forward = Number(keys.has('KeyW') || (flying && keys.has('ArrowUp')))-Number(keys.has('KeyS') || (flying && keys.has('ArrowDown')))
    const side = Number(keys.has('KeyD') || (flying && keys.has('ArrowRight')))-Number(keys.has('KeyA') || (flying && keys.has('ArrowLeft')))
    const riding=activity==='bike'&&!flying&&!landing
    if(riding && side){yaw-=side*1.8*dt;pendingLook=true}
    const sin = Math.sin(yaw), cos = Math.cos(yaw)
    const shift = keys.has('ShiftLeft') || keys.has('ShiftRight')
    const speed = (flying ? 40 : riding ? (forward<0?2:shift?10:7.2) : shift ? 5.6 : 2.9) * movement.speed
    const strafe=riding?0:side
    wish.set(strafe*cos-forward*sin,0,-strafe*sin-forward*cos).normalize().multiplyScalar(ready&&!eating&&!landing ? speed : 0)
    velocity.lerp(wish,1-Math.exp(-(riding?4:16)*dt))
    if(eating){eating=Math.max(0,eating-dt);if(!eating)tell('吃好了')}
    if (velocity.lengthSq() < .0004) velocity.set(0,0,0)
    const oldX = feet.x, oldZ = feet.z
    const oldY = feet.y
    if (flying) {
      climbTo = MathUtils.clamp(climbTo+(Number(keys.has('Space'))-Number(shift))*24*movement.speed*dt,groundY+1,260)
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
    } else {
      const dx=velocity.x*dt, dz=velocity.z*dt
      const substeps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.16))
      for(let i=0;i<substeps;i++){
        if(dx)walls.moveAxis(feet,feet.x+dx/substeps,feet.z)
        if(dz)walls.moveAxis(feet,feet.x,feet.z+dz/substeps)
      }
      const floor=walls.floorAt(feet.x,feet.z,feet.y+.035)
      if(feet.y>floor+.001) {
        fallingSpeed+=16*dt
        feet.y=Math.max(floor,feet.y-fallingSpeed*dt)
      } else fallingSpeed=0
      cameraFootY=MathUtils.damp(cameraFootY,feet.y,16,dt)
    }
    const distance = Math.hypot(feet.x-oldX,feet.z-oldZ)
    stride += distance*4
    student.body.position.copy(feet); student.body.rotation.y = yaw
    student.pose(distance && !flying ? Math.sin(stride)*Math.min(.55,distance/dt*.15) : 0)
    eye.copy(feet); eye.y = cameraFootY+1.65
    gaze.set(-sin*Math.cos(pitch),Math.sin(pitch),-cos*Math.cos(pitch))
    camera.position.copy(eye)
    student.body.visible=mode==='third'&&!riding
    let showThird=mode==='third'
    if (showThird) {
      desired.copy(eye).addScaledVector(gaze,-3.35)
      desired.y = MathUtils.clamp(desired.y+.51,feet.y+.35,feet.y+3.44)
      boom.subVectors(desired,eye)
      const length = boom.length()
      boom.normalize()
      let reach = 0
      for (let d = .13; d <= length; d += .13) {
        const y=eye.y+boom.y*d
        if (!flying && !landing && walls.blocked(eye.x+boom.x*d,eye.z+boom.z*d,y-.12,y+.12,.14)) break
        reach = d
      }
      camera.position.addScaledVector(boom,reach)
      showThird=reach>.45;student.body.visible = showThird&&!riding
    }
    gear.pose(feet,yaw,showThird,riding,activity==='meal'&&!flying&&!landing,eating?1-eating/1.65:0)
    lookAt.copy(eye).addScaledVector(gaze,5)
    controls.target.copy(lookAt); camera.lookAt(lookAt)
    if (distance || Math.abs(feet.y-oldY)>.0001 || pendingLook) cameraChanged()
    pendingLook = false
    if (landing || eating || velocity.lengthSq() || fallingSpeed || Math.abs(cameraFootY-feet.y)>.001 || (ready && (side || forward)) ||
        (flying && (Math.abs(feet.y-climbTo)>.002 || shift || keys.has('Space')))) invalidate()
    else last = 0
  }
  return { walls, enter, leave, update, pauseInput, pauseForMenu:stop, get active() { return mode !== 'orbit' },
    get position() { return feet },
    get flying() { return flying||!!landing },
    addMeal(){meals++;paintItems()},
    groundPosition() { return new Vector3(feet.x,groundY,feet.z) },
    enterAt(target,heading) {
      const fallback=feet.clone()
      enter();landing=null
      feet.copy(landingPoint(target.x,target.z,fallback));cameraFootY=feet.y
      if(heading!==undefined){yaw=heading;pitch=.015;activity='walk';eating=0;paintItems()}
      refreshUI();invalidate()
    },
    get yaw() { return yaw }, setReady() { ready=true; invalidate() } }
}
