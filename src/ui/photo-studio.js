import {Euler,Quaternion,Vector3,MathUtils} from 'three'
import {command,keyName,editing} from './keymap.js'
import {movement} from './movement-settings.js'
import {bindStick,capturePointer,touchLayout,watchInputLoss} from './touch-input.js'

const looks=['none','sepia(.19) saturate(.88) contrast(1.08)','grayscale(1) contrast(1.12)']
export function photoStudio(viewer,capture,save){
  const $=id=>document.getElementById(id),dialog=$('photoStudio'),frame=$('viewfinder'),proof=$('photoProof')
  const camera=viewer.camera,canvas=viewer.renderer.domElement,keys=new Set(),position=new Vector3(),step=new Vector3()
  const euler=new Euler(0,0,0,'YXZ'),rotation=new Quaternion()
  let fov=50,original=68,originalFilter='',last=0,draft=null,url=null,taking=false,version=0
  let side=0,forward=0,up=false,down=false
  const releases=[bindStick($('cameraStick'),(x,y)=>{side=x;forward=y;viewer.invalidate()})]
  for(const button of dialog.querySelectorAll('[data-lift]')){
    function hold(on){if(button.dataset.lift==='1')up=on;else down=on;button.classList.toggle('engaged',on);viewer.invalidate()}
    releases.push(capturePointer(button,{start:()=>hold(true),end:()=>hold(false)}))
  }
  function resetInput(){keys.clear();for(const release of releases)release()}
  function lens(){ $('lensReadout').textContent=Math.round(fov)+'°';viewer.invalidate() }
  function zoom(delta){fov=MathUtils.clamp(fov+delta,18,88);lens()}
  $('zoomInPhoto').onclick=()=>zoom(-6);$('zoomOutPhoto').onclick=()=>zoom(6)
  function move(now){
    const dt=last?Math.min(.06,(now-last)/1000):0;last=now
    rotation.setFromEuler(euler)
    if(proof.hidden&&!taking){
      const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
      step.set(axis('KeyD','KeyA')+side,0,axis('KeyS','KeyW')-forward).applyQuaternion(rotation)
      step.y+=axis('KeyE','KeyQ')+Number(up)-Number(down)
      position.addScaledVector(step.clampLength(0,1),(keys.has('ShiftLeft')?27:5.4)*dt)
      position.y=MathUtils.clamp(position.y,.20,480)
      if(keys.size||side||forward||up||down)viewer.invalidate()
    }
    camera.position.copy(position);camera.quaternion.copy(rotation)
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    viewer.controls.target.set(0,0,-12).applyQuaternion(rotation).add(position)
  }
  function discard(){
    version++;if(url)URL.revokeObjectURL(url)
    url=draft=null;proof.querySelector('img').removeAttribute('src');$('downloadShot').removeAttribute('href');proof.hidden=true;proof.querySelector('output').textContent=''
  }
  function open(){
    if(!viewer.explorer.active||dialog.open||document.querySelector('dialog[open]'))return
    position.copy(camera.position);euler.setFromQuaternion(camera.quaternion,'YXZ');euler.z=0
    original=camera.fov;fov=camera.fov;originalFilter=canvas.style.filter
    discard();resetInput();labelControls();last=0;dialog.showModal();viewer.setCameraRig(move)
    if(document.pointerLockElement)document.exitPointerLock()
    $('photoLook').value='0';canvas.style.filter='none';lens();frame.focus()
  }
  async function shoot(){
    if(taking||!proof.hidden)return
    resetInput();taking=true;const token=++version
    $('shutter').disabled=true
    try{
      const captureLook=looks[Number($('photoLook').value)]
      const promise=capture(captureLook)
      document.dispatchEvent(new Event('campusshutter'))
      $('photoFlash').animate([{opacity:.96},{opacity:.1,offset:.40},{opacity:0}],{duration:280})
      const photo=await promise
      if(token!==version||!dialog.open)return
      draft=photo;url=URL.createObjectURL(photo.image)
      proof.querySelector('img').src=url;$('downloadShot').href=url
      $('downloadShot').download=photo.place+'-'+photo.time.replaceAll(':','')+'.jpg'
      $('keepPhoto').disabled=false;proof.hidden=false;$('keepPhoto').focus()
    }catch{if(dialog.open)viewer.explorer.tell('拍摄失败，请重试')}
    finally{taking=false;$('shutter').disabled=false}
  }
  $('keepPhoto').onclick=async()=>{
    const shot=draft;if(!shot||$('keepPhoto').disabled)return
    $('keepPhoto').disabled=true
    try{await save(shot);if(draft===shot)proof.querySelector('output').textContent='已收入校园相册'}
    catch{if(draft===shot){$('keepPhoto').disabled=false;proof.querySelector('output').textContent='相册存储不可用，可直接下载 JPG'}}
  }
  $('retake').onclick=()=>{discard();frame.focus();viewer.invalidate()}
  $('shutter').onclick=shoot;$('leaveCamera').onclick=$('finishPhoto').onclick=()=>dialog.close()
  $('photoLook').onchange=e=>{canvas.style.filter=looks[Number(e.target.value)];frame.focus()}
  let previousX=0,previousY=0
  releases.push(capturePointer(frame,{
    start(e){previousX=e.clientX;previousY=e.clientY;frame.focus()},
    move(e){
      if(taking)return
      euler.y-=(e.clientX-previousX)*.003*movement.sensitivity
      euler.x=MathUtils.clamp(euler.x-(e.clientY-previousY)*.003*movement.sensitivity,-1.55,1.55)
      previousX=e.clientX;previousY=e.clientY;viewer.invalidate()
    }
  }))
  frame.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.sign(e.deltaY)*3)},{passive:false})
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return
    const k=command(e.code)
    if(!dialog.open){if(k==='KeyP'&&!editing(e)&&!e.repeat){open();if(dialog.open)e.preventDefault()}return}
    if(k==='Escape'||e.key==='Escape')return
    if(!proof.hidden||editing(e))return
    if(k==='KeyP'||e.code==='Space'&&e.target===frame){e.preventDefault();if(!e.repeat)shoot();return}
    const code=['KeyQ','KeyE'].includes(e.code)?e.code:k
    if(['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','ShiftLeft'].includes(code)){e.preventDefault();keys.add(code);viewer.invalidate()}
  },true)
  document.addEventListener('keyup',e=>{keys.delete(command(e.code));keys.delete(e.code)})
  watchInputLoss(resetInput)
  dialog.addEventListener('close',()=>{
    discard();resetInput();viewer.setCameraRig(null);camera.fov=original;camera.updateProjectionMatrix();canvas.style.filter=originalFilter;canvas.focus({preventScroll:true})
  })
  function labelControls(){
    const keys=['KeyW','KeyA','KeyS','KeyD'].map(keyName).join(' / ')
    dialog.querySelector('.photoInfo span').textContent=keys+' 移动 · Q 降 / E 升 · '+keyName('ShiftLeft')+' 加速 · 拖动转向 · 滚轮变焦'
    $('shutter').textContent=touchLayout.matches?'拍摄':keyName('KeyP')+' / 空格 拍摄'
  }
  labelControls();document.addEventListener('campuskeys',labelControls)
  touchLayout.addEventListener('change',labelControls)
  return open
}
