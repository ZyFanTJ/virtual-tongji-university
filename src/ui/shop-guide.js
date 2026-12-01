import {shopIsOpen} from '../campus/shop-directory.js'
import {command} from './keymap.js'

export function bindShopGuide(viewer,signs){
  const dialog=document.getElementById('shopGuide'),list=document.getElementById('buildingShops')
  const status=dialog.querySelector('output'),{explorer}=viewer
  const listings=new Map()
  for(const s of signs){
    if(!listings.has(s.building))listings.set(s.building,new Map())
    const stores=listings.get(s.building),existing=stores.get(s.name)
    if(!existing||s.floor<existing.floor)stores.set(s.name,s)
  }
  let selected=null
  function refresh(){
    if(!dialog.open||!selected)return
    const open=shopIsOpen(selected.profile,viewer.clock.minutes)
    status.dataset.open=String(open);status.textContent=open?'营业中':'已打烊'
  }
  function show(sign){
    selected=sign
    const {profile}=sign
    dialog.querySelector('h2').textContent=profile.name
    dialog.querySelector('[data-category]').textContent=profile.category
    dialog.querySelector('[data-services]').textContent=profile.services
    dialog.querySelector('[data-hours]').textContent=profile.hours==='全天'?'24 小时营业':profile.hours
    dialog.querySelector('[data-address]').textContent=sign.building.name+' · '+sign.floor+' 楼'
    explorer.pauseInput();dialog.showModal();refresh()
    if(document.pointerLockElement)document.exitPointerLock()
  }
  dialog.addEventListener('close',()=>{selected=null;explorer.resumeMouseLook()})
  dialog.addEventListener('keydown',e=>{
    if(command(e.code)==='KeyF'&&!e.repeat){e.preventDefault();e.stopPropagation();dialog.close()}
  })
  document.addEventListener('campustime',refresh)
  explorer.addInteraction(()=>{
    const p=explorer.position
    let nearest=null,best=4.5
    for(const s of signs){
      const height=s.floor===1?0:3.95
      if(Math.abs(p.y-height)>1.25)continue
      const dx=p.x-s.x,dz=p.z-s.z,front=dx*s.nx+dz*s.nz,side=dx*s.nz-dz*s.nx
      // The upper gallery runs behind its parapet-mounted signs.
      if(front<(s.floor===2?-3.25:-.22)||Math.abs(side)>s.width*.55)continue
      const distance=Math.hypot(front,side)
      if(distance<best){best=distance;nearest=s}
    }
    return nearest?{distance:best+.45,label:'查看店铺 · '+nearest.name,use:()=>show(listings.get(nearest.building).get(nearest.name))}:null
  })
  return function listShops(building){
    const entries=Array.from(listings.get(building)?.values()??[])
    list.replaceChildren(...entries.map(s=>{
      const button=document.createElement('button')
      button.type='button';button.textContent=s.name;button.onclick=()=>show(s)
      return button
    }))
    list.hidden=!entries.length
  }
}
