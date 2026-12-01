import {overlaps} from './place-labels.js'
import {Vector3} from 'three'
import {command,keyName,editing} from './keymap.js'
import {touchLayout} from './touch-input.js'

import {spawnPoints as points} from '../campus/spawns.js'

// Fan out nearby portals in screen space. Keep each touch target clear of the map sheets.
function mobilePin(anchorX,anchorY,width,height,occupied) {
  for(const radius of [0,50,92,132]){
    for(let i=0;i<(radius?8:1);i++){
      const angle=i*Math.PI/4
      const x=Math.max(24,Math.min(width-24,anchorX+radius*Math.cos(angle)))
      const y=Math.max(24,Math.min(height-24,anchorY+radius*Math.sin(angle)))
      const rect={x:x-24,y:y-24,w:48,h:48}
      if(!overlaps(rect,occupied)){occupied.push(rect);return {x,y}}
    }
  }
  return {x:anchorX,y:anchorY}
}
function bounds(el){
  const r=el.getBoundingClientRect()
  return {x:r.left-3,y:r.top-2,w:r.width+6,h:r.height+4}
}
export function bindWorldMap(viewer,nav,places){
  const panel=document.getElementById('spawnPanel'),list=document.getElementById('spawnList')
  const pins=document.getElementById('mapPins'),you=document.createElement('span')
  const button=document.getElementById('worldMap'),title=panel.querySelector('h2')
  const destinations=document.getElementById('touchDestination')
  destinations.onchange=()=>{if(destinations.value!=='')spawn(Number(destinations.value))}
  you.className='mapYou';you.textContent='你';pins.append(you)
  const labels=places.map(p=>{
    const el=document.createElement('span');el.className='placeLabel';el.textContent=p.name;el.hidden=true;pins.append(el)
    return {el,point:new Vector3(p.x,1,p.z),rank:p.rank,width:0}
  })
  let session=null,labelTime=-Infinity
  function close(){
    session=null;document.body.classList.remove('worldMap')
    button.textContent='全图';viewer.renderer.domElement.focus({preventScroll:true})
  }
  function spawn(i){
    close()
    const [,x,z,heading]=points[i]
    viewer.explorer.enterAt(new Vector3(x,.11,z),heading)
    viewer.invalidate()
  }
  function resume(visit){
    close()
    if(viewer.explorer.teleportTo(visit,{sameFloor:true}))return
    const distances=points.map(([,x,z])=>Math.hypot(visit.x-x,visit.z-z))
    const nearest=distances.indexOf(Math.min(...distances))
    spawn(nearest)
    viewer.explorer.tell('上次的落脚点暂不可用，已抵达'+points[nearest][0])
  }
  const marks=points.map(([label,x,z],i)=>{
    const pin=document.createElement('button'),entry=document.createElement('button')
    const leader=document.createElement('i');leader.className='mapLeader';leader.hidden=true;pins.append(leader)
    pin.className='mapPin portalPin';pin.textContent=String(i+1);pin.title=label;pin.setAttribute('aria-label','传送到'+label)
    entry.textContent=(i+1)+'　'+label
    destinations.add(new Option(entry.textContent,String(i)))
    pin.onclick=entry.onclick=()=>spawn(i);pins.append(pin);list.append(entry)
    return {pin,leader,point:new Vector3(x,1,z)}
  })
  function open(initial=false){
    destinations.value='';labelTime=-Infinity;session={view:nav.active,walking:viewer.explorer.active, initial,target:viewer.controls.target.clone(),
      offset:viewer.camera.position.clone().sub(viewer.controls.target),fov:viewer.camera.fov,polar:viewer.controls.maxPolarAngle}
    document.body.classList.add('worldMap')
    for(const id of ['searchPanel','infoPanel','card'])document.getElementById(id).classList.add('hidden')
    title.textContent=initial?'选择出生点':'校园全图'
    button.textContent=initial?'从正门进入':'返回';you.hidden=!session.walking
    nav.go('plan',false)
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
  }
  function toggle(){
    if(!session){open();return}
    const old=session
    if(old.initial){spawn(0);return}
    close()
    if(old.walking)viewer.explorer.enter()
    else{
      nav.restore(old.view??'object')
      viewer.controls.maxPolarAngle=old.polar;viewer.camera.fov=old.fov;viewer.camera.updateProjectionMatrix()
      viewer.fly(old.target,old.offset,0)
    }
  }
  button.onclick=toggle
  document.addEventListener('keydown',e=>{
    if(editing(e)||document.querySelector('dialog[open]')||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return
    if(command(e.code)==='Tab'&&!e.repeat){if(session?.initial && e.code==='Tab')return;e.preventDefault();toggle();return}
    if(session&&!e.repeat&&/^[1-5]$/.test(e.key)){e.preventDefault();spawn(+e.key-1)}
  })
  const projected=new Vector3()
  const sheets=[panel,document.querySelector('.top'),document.getElementById('liveStatus')]
  let sheetBounds=[]
  function locate(el,p){
    projected.copy(p).project(viewer.camera)
    el.style.left=((projected.x+1)*50)+'%';el.style.top=((1-projected.y)*50)+'%'
  }
  viewer.onFrame(now=>{
    if(!session)return
    if(viewer.explorer.active||nav.active!=='plan'){close();return}
    const {width,height}=viewer.viewport
    const mobile=touchLayout.matches,layoutLabels=now-labelTime>=85
    if(layoutLabels)sheetBounds=sheets.map(bounds)
    const placed=[],occupied=[...sheetBounds],gap=width<=700?36:42
    for(const m of marks){
      const p=projected.copy(m.point).project(viewer.camera)
      const ax=(p.x+1)*width/2,ay=(1-p.y)*height/2
      let x=ax,y=ay
      m.pin.hidden=mobile&&(x<0||x>width||y<0||y>height)
      m.leader.hidden=true
      if(m.pin.hidden)continue
      if(mobile){
        const point=mobilePin(ax,ay,width,height,occupied)
        x=point.x;y=point.y
        const length=Math.hypot(x-ax,y-ay)
        if(length>16){
          m.leader.hidden=false
          Object.assign(m.leader.style,{left:ax+'px',top:ay+'px',width:length+'px',transform:'rotate('+Math.atan2(y-ay,x-ax)+'rad)'})
        }
      }else{
        while(placed.some(q=>Math.abs(x-q.x)<gap&&Math.abs(y-q.y)<gap))y-=gap
        placed.push({x,y})
      }
      m.pin.style.left=x+'px';m.pin.style.top=y+'px'
    }
    if(session.walking)locate(you,viewer.explorer.position)
    if(!layoutLabels)return
    labelTime=now
    if(!mobile)occupied.push(...marks.map(m=>bounds(m.pin)))
    if(session.walking)occupied.push(bounds(you))
    const metresPerPixel=2*viewer.camera.position.distanceTo(viewer.controls.target)*Math.tan(viewer.camera.fov*Math.PI/360)/height
    for(const label of labels){
      if(mobile&&metresPerPixel>2&&label.rank>2){label.el.hidden=true;continue}
      const pos=projected.copy(label.point).project(viewer.camera)
      const x=(1+pos.x)*width/2,y=(1-pos.y)*height/2
      const el=label.el,w=label.width||(label.width=Array.from(el.textContent).reduce((n,c)=>n+(c.charCodeAt(0)>128?14:7),14))
      let visible=false
      if(Math.abs(pos.z)<1&&x>0&&x<width&&y>0&&y<height)for(const [ox,oy] of [[0,0],[0,17],[0,-17],[w*.48,16],[-w*.48,-16]]){
        const r={x:x+ox-w/2,y:y+oy-9,w,h:20}
        if(r.x<1||r.y<1||r.x+w>width-1||r.y+20>height-1||overlaps(r,occupied))continue
        el.style.left=r.x+'px';el.style.top=r.y+'px';occupied.push(r);visible=true;break
      }
      el.hidden=!visible
    }
  })
  function hint(){button.title='全览地图（'+keyName('Tab')+'）'}
  hint();document.addEventListener('campuskeys',hint)
  return {open,close,spawn,resume}
}
