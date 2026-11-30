import {commands,keyName,rebind,resetKeys} from './keymap.js'
const storageKey='jiading.movement.v1'
const defaults={sensitivity:1,speed:1,volume:.5}
const limits={sensitivity:[.25,3],speed:[.5,2.5],volume:[0,1]}
export const movement={...defaults}
try{
  const saved=JSON.parse(localStorage.getItem(storageKey))
  for(const [key,[min,max]] of Object.entries(limits)){
    if(Number.isFinite(saved?.[key]))movement[key]=Math.min(max,Math.max(min,saved[key]))
  }
}catch{}
export function bindMovementSettings(viewer){
  const $=id=>document.getElementById(id), dialog=$('movementSettings')
  let page='root',capture=null,openedAt=-1000
  const names={root:'游戏菜单',input:'操作参数',keys:'键位设置',time:'世界时间'}
  function paint(){
    viewer.controls.rotateSpeed=movement.sensitivity
    for(const key of Object.keys(limits)){
      $(key).value=movement[key]
      dialog.querySelector('output[for="'+key+'"]').textContent=key==='volume'?Math.round(movement[key]*100)+'%':movement[key].toFixed(2)+'×'
    }
  }
  function save(){paint();try{localStorage.setItem(storageKey,JSON.stringify(movement))}catch{}}
  for(const key of Object.keys(limits))$(key).oninput=e=>{movement[key]=e.target.valueAsNumber;save()}
  $('resetMovement').onclick=()=>{Object.assign(movement,defaults);save()}
  function paintKeys(){for(const b of $('keyList').querySelectorAll('button'))b.textContent=b.dataset.bind===capture?'按下新键…':keyName(b.dataset.bind)}
  for(const [id,name] of Object.entries(commands)){
    const row=document.createElement('div'),label=document.createElement('span'),btn=document.createElement('button')
    label.textContent=name;btn.dataset.bind=id;btn.setAttribute('aria-label','修改'+name+'的按键');btn.onclick=()=>{capture=id;$('keyFeedback').textContent='按下新键，Esc 取消';paintKeys()}
    row.append(label,btn);$('keyList').append(row)
  }
  $('resetKeys').onclick=()=>{capture=null;resetKeys();paintKeys();$('keyFeedback').textContent='已恢复默认键位'}
  function time(){
    $('worldHour').textContent=$('menuClock').textContent=viewer.clock.label()
    $('timeSlider').value=viewer.clock.minutes;$('clockRate').value=viewer.clock.rate
  }
  document.addEventListener('campustime',time)
  $('timeSlider').oninput=e=>viewer.clock.setTime(e.target.value)
  $('clockRate').onchange=e=>viewer.clock.setRate(e.target.value)
  for(const b of dialog.querySelectorAll('[data-hour]'))b.onclick=()=>viewer.clock.setTime(Number(b.dataset.hour)*60)
  function show(p){
    page=p;capture=null;$('settingsTitle').textContent=names[p];$('menuBack').hidden=p==='root'
    for(const el of dialog.querySelectorAll('[data-page]'))el.hidden=el.dataset.page!==p
    $('keyFeedback').textContent='';paintKeys();time()
  }
  function open(){
    if(dialog.open||document.querySelector('dialog[open]'))return
    viewer.explorer.pauseForMenu();show('root');openedAt=performance.now()
    dialog.showModal()
    if(document.pointerLockElement)document.exitPointerLock()
  }
  function back(){if(capture){capture=null;paintKeys();$('keyFeedback').textContent=''}else if(page!=='root')show('root');else dialog.close()}
  $('menuBack').onclick=back;$('resumeGame').onclick=()=>dialog.close()
  for(const b of dialog.querySelectorAll('[data-menu]'))b.onclick=()=>show(b.dataset.menu)
  $('settings').onclick=open
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(performance.now()-openedAt>180)back()})
  dialog.addEventListener('close',()=>{capture=null;viewer.renderer.domElement.focus({preventScroll:true});viewer.invalidate()})
  document.addEventListener('keydown',e=>{
    if(dialog.open&&capture && e.key!=='Escape'){
      e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return
      const problem=rebind(capture,e.code)
      $('keyFeedback').textContent=problem||'已保存';if(!problem)capture=null
      paintKeys();return
    }
    if(e.key!=='Escape'||e.repeat || (!dialog.open&&document.querySelector('dialog[open]')))return
    e.preventDefault();e.stopImmediatePropagation()
    if(!dialog.open)open();else if(performance.now()-openedAt>180)back()
  },true)
  document.addEventListener('pointerlockchange',()=>{
    if(!document.pointerLockElement && viewer.explorer.active && !document.hidden&&document.hasFocus())open()
  })
  const fullscreen=$('flightFullscreen');fullscreen.hidden=!document.fullscreenEnabled
  fullscreen.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}}
  paint();time()
}
