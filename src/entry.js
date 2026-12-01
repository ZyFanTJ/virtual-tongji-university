import {initMobileLayout} from './ui/mobile-layout.js'
import {spawnPoints} from './campus/spawns.js'
import {readLastVisit} from './campus/last-visit.js'
import {profile,hasSavedName,randomName,rename} from './campus/player-profile.js'

const $=id=>document.getElementById(id)
initMobileLayout()
const curtain=$('loading'),status=$('status'),form=$('arrivalForm'),nameField=$('arrivalName'),place=$('arrivalPlace')
const query=new URLSearchParams(location.search)
const linked=Boolean(query.get('view')||query.get('building'))
const visit=readLastVisit()
const destination=linked?'link':visit?'resume':'0'
// A fresh document can safely rebuild the renderer after a partial startup failure.
const retry=history.state?.arrivalRetry
if(retry){const state={...history.state};delete state.arrivalRetry;history.replaceState(state,'')}
let world,choice,failed=false
for(const [i,[label]] of spawnPoints.entries())place.add(new Option((i+1)+'　'+label,String(i)))
place.add(new Option('从全图选择','map'))
if(linked)place.add(new Option('链接指定的位置','link',true,true))
if(visit)place.add(new Option('继续游览 · '+visit.place,'resume'))
place.value=destination
if(retry && [...place.options].some(option=>option.value===retry.place))place.value=retry.place
nameField.value=retry?.name??profile.name
function leave(){
  if(!world||choice===undefined||failed)return
  curtain.close();document.body.classList.remove('arriving')
  if(choice==='link')world.openLink()
  else if(choice==='resume'&&visit)world.resume(visit)
  else if(choice==='map')world.open(true)
  else world.spawn(Number(choice))
  document.dispatchEvent(new Event('campusarrival'))
}
function select(value){
  if(failed||choice!==undefined)return
  choice=value
  $('startJourney').disabled=true;$('arrivalRename').disabled=true
  form.querySelector('[type=submit]').disabled=true
  status.textContent='正在进入校园…'
  leave()
}
function showName(){
  $('arrivalHome').hidden=true;form.hidden=false
  nameField.focus()
}
if(retry?.choice!==undefined)choice=[...place.options].some(option=>option.value===retry.choice)?retry.choice:destination
else if(linked&&hasSavedName)choice='link'
document.body.classList.add('arriving')
curtain.showModal()
curtain.oncancel=e=>e.preventDefault()
if(choice!==undefined)$('arrivalHome').hidden=true
else{
  $('startJourney').textContent=visit&&!linked?'继续游览 · '+visit.place+'　→':'进入校园　→'
  $('startJourney').onclick=()=>{rename(profile.name);select(destination)}
  $('arrivalRename').onclick=showName
  if(retry?.customizing)showName()
  $('rollName').onclick=()=>{nameField.value=randomName();nameField.setCustomValidity('');nameField.focus()}
  nameField.oninput=()=>nameField.setCustomValidity('')
  form.onsubmit=e=>{
    e.preventDefault()
    if(!rename(nameField.value)){nameField.setCustomValidity('请输入有效的名称');nameField.reportValidity();return}
    select(place.value)
  }
  performance.mark('campus-arrival-menu')
}
$('arrivalRetry').onclick=()=>{
  history.replaceState({...history.state,arrivalRetry:{choice,name:nameField.value,place:place.value,customizing:!form.hidden}},'')
  location.reload()
}
import('./main.js').then(m=>m.start()).then(map=>{
  world=map
  performance.mark('campus-world-ready')
  if(choice!==undefined){leave();return}
  world.aerial()
  curtain.classList.add('sceneReady')
  status.textContent=''
}).catch(error=>{
  failed=true;console.error(error)
  if(!curtain.open){document.body.classList.add('arriving');curtain.showModal()}
  status.textContent='校园场景加载失败，请重试。'
  $('startJourney').disabled=true;form.querySelector('[type=submit]').disabled=true
  $('arrivalRetry').hidden=false
})
