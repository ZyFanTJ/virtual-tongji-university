import {parseShanghaiInput,shanghaiInput,weatherNames} from '../campus/world-settings.js'
import {observingTargets,skyBearing} from '../campus/astronomy.js'
import {wardrobe} from './wardrobe.js'
import {profile,rename} from '../campus/player-profile.js'
import {commands,keyName,rebind,resetKeys} from './keymap.js'
import {touchLayout} from './touch-input.js'
const storageKey='jiading.movement.v1'
const defaults={sensitivity:1,speed:1,volume:.5,music:.24}
const limits={sensitivity:[.25,3],speed:[.5,2.5],volume:[0,1],music:[0,1]}
export const movement={...defaults}
try{
  const saved=JSON.parse(localStorage.getItem(storageKey))
  for(const [key,[min,max]] of Object.entries(limits)){
    if(Number.isFinite(saved?.[key]))movement[key]=Math.min(max,Math.max(min,saved[key]))
  }
}catch{}
export function bindMovementSettings(viewer,viewCourtyardSky){
  const $=id=>document.getElementById(id), dialog=$('movementSettings')
  const openWardrobe=wardrobe(dialog)
  const sceneMenu=$('touchSceneMenu'),sceneEntry=$('sceneMenuEntry')
  let page='root',capture=null,openedAt=-1000
  const names={root:'游戏菜单',scene:'视角与建筑',wardrobe:'更衣橱',player:'玩家名称',input:'操作参数',keys:'键位设置',time:'世界时间与星空'}
  $('nameForm').onsubmit=e=>{
    e.preventDefault()
    const ok=rename($('playerName').value)
    if(ok)$('playerName').value=profile.name
    $('nameFeedback').textContent=ok?'名称已保存':'请输入玩家名称'
  }
  function paint(){
    viewer.controls.rotateSpeed=movement.sensitivity
    for(const key of Object.keys(limits)){
      $(key).value=movement[key]
      dialog.querySelector('output[for="'+key+'"]').textContent=(key==='volume'||key==='music')?Math.round(movement[key]*100)+'%':movement[key].toFixed(2)+'×'
    }
  }
  function save(){paint();document.dispatchEvent(new Event('campusvolume'));try{localStorage.setItem(storageKey,JSON.stringify(movement))}catch{}}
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
    $('menuClock').textContent=viewer.clock.label()
    if(page!=='time')return
    const clock=viewer.clock,{sky,conditions}=clock
    $('worldHour').textContent=shanghaiInput(clock.instant).replace('T',' ')
    $('clockMode').textContent=(viewer.clock.mode==='real'?'上海实时':viewer.clock.rate===0?'管理员固定时间':'管理员调时 · '+viewer.clock.rate+' 倍速')+' · '+weatherNames[viewer.clock.weather]
    $('followSky').disabled=clock.preview===null
    $('skyState').textContent=clock.preview===null?'正在跟随校园时间':'本机预览 · '+shanghaiInput(sky.instant).replace('T',' ')
    const moon=sky.moon
    $('skyMoon').textContent='月面照亮 '+Math.round(moon.fraction*100)+'% · '+(moon.direction.y>=0?skyBearing(moon.direction):'月亮在地平线下')
    const targets=observingTargets(sky,conditions)
    const rows=targets.map(body=>body.name+' · '+skyBearing(body.direction))
    if(!rows.length)rows.push(!conditions.transmission?'当前天气遮蔽星光':!conditions.dark?'白昼，星光隐没':'当前天光下暂无显眼亮星')
    $('skyTargets').replaceChildren(...rows.map(text=>{const li=document.createElement('li');li.textContent=text;return li}))
  }
  const skyDate=$('skyDate')
  skyDate.oninput=()=>skyDate.setCustomValidity('')
  $('skyForm').onsubmit=e=>{
    e.preventDefault()
    const instant=parseShanghaiInput(skyDate.value)
    if(!Number.isFinite(instant)){skyDate.setCustomValidity('请输入有效的四位年份、日期和时间');skyDate.reportValidity();return}
    viewer.clock.observe(instant)
  }
  $('followSky').onclick=()=>{viewer.clock.observe(null);skyDate.value=shanghaiInput(viewer.clock.instant);skyDate.setCustomValidity('')}
  $('viewCourtyardSky').onclick=()=>{dialog.close();viewCourtyardSky()}
  document.addEventListener('campustime',time)
  function show(p){
    if(p==='time'){skyDate.value=shanghaiInput(viewer.clock.preview??viewer.clock.instant);skyDate.setCustomValidity('')}
    if(p==='player'){$('playerName').value=profile.name;$('nameFeedback').textContent=''}
    page=p;capture=null;$('settingsTitle').textContent=p==='keys'&&touchLayout.matches?'触屏操作':names[p];$('menuBack').hidden=p==='root'
    sceneEntry.hidden=document.body.classList.contains('worldMap')
    for(const button of sceneMenu.querySelectorAll('[data-control]'))button.textContent=$(button.dataset.control).textContent
    $('inspectAhead').hidden=!viewer.explorer.active
    dialog.querySelector('[data-menu=keys]').firstChild.textContent=touchLayout.matches?'触屏操作 ':'键位设置 '
    for(const el of dialog.querySelectorAll('[data-page]'))el.hidden=el.dataset.page!==p
    if(p==='wardrobe')openWardrobe()
    $('keyFeedback').textContent='';paintKeys();time()
  }
  function open(initialPage='root'){
    if(dialog.open||document.querySelector('dialog[open]'))return
    viewer.explorer.pauseForMenu();show(initialPage);openedAt=performance.now()
    dialog.showModal()
    if(document.pointerLockElement)document.exitPointerLock()
  }
  function back(){if(capture){capture=null;paintKeys();$('keyFeedback').textContent=''}else if(page!=='root')show('root');else dialog.close()}
  $('menuBack').onclick=back;$('resumeGame').onclick=()=>dialog.close()
  for(const b of dialog.querySelectorAll('[data-menu]'))b.onclick=()=>show(b.dataset.menu)
  $('settings').onclick=()=>open();$('showKeys').onclick=()=>open('keys')
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(performance.now()-openedAt>180)back()})
  dialog.addEventListener('close',()=>{capture=null;if(!document.querySelector('dialog[open],#searchPanel:not(.hidden)'))viewer.renderer.domElement.focus({preventScroll:true});viewer.invalidate()})
  document.addEventListener('keydown',e=>{
    if($('album').open||$('photoStudio').open||$('social').open)return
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
