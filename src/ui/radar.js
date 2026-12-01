import {placeOnRadar} from './place-labels.js'
import {assetURL} from '../campus/assets.js'
import {keyName} from './keymap.js'

export function bindRadar(viewer,actors,places){
  const canvas=document.querySelector('#radar canvas'),ctx=canvas.getContext('2d')
  const compass=document.querySelector('#radar output'),panel=document.querySelector('#instruments')
  const speed=panel.querySelector('strong'),gear=panel.querySelector('[data-gear]'),fuel=panel.querySelector('meter')
  const fuelLabel=panel.querySelector('[data-fuel]'),rpm=panel.querySelector('[data-rpm]'),mode=panel.querySelector('[data-kind]')
  const help=panel.querySelector('[data-controls]')
  let lastKind=''
  document.addEventListener('campuskeys',()=>{lastKind=''})
  const image=new Image();image.src=assetURL('radar.png');image.onload=()=>viewer.invalidate()
  const resolution=Math.min(2,devicePixelRatio||1)
  canvas.width=canvas.height=Math.round(176*resolution)
  let last=-Infinity
  viewer.onFrame(now=>{
    const player=viewer.explorer
    if(!player.active||now-last<80)return
    last=now
    const vehicle=player.instruments,car=vehicle?.kind==='car'
    panel.hidden=!vehicle
    if(vehicle){
      if(lastKind!==vehicle.kind){
        help.textContent=car?keyName('Space')+' 刹车 · '+keyName('KeyR')+' 停车加油':keyName('Space')+' 刹车 · '+keyName('KeyB')+' 车铃'
        lastKind=vehicle.kind
      }
      mode.textContent=car?'SPORT SEDAN':'自行车'
      speed.textContent=String(Math.round(vehicle.kmh)).padStart(2,'0')
      panel.style.setProperty('--speed',Math.min(1,vehicle.kmh/(car?112:36))*245+'deg')
      gear.textContent=car?(vehicle.gear==='R'?'R':'D'+vehicle.gear):'骑行'
      rpm.textContent=car?Math.round(vehicle.rpm/10)*10+' RPM':'自行车码表'
      fuelLabel.hidden=!car
      if(car){fuel.value=vehicle.fuel;fuelLabel.querySelector('b').textContent=Math.ceil(vehicle.fuel)+'%';fuelLabel.title=keyName('KeyR')+' · 停车加油'}
    }
    const {x,z}=player.position,yaw=player.travelYaw
    const range=(car?79:53)+(vehicle?.kmh??0)*.48,scale=86/range
    ctx.setTransform(resolution,0,0,resolution,0,0)
    ctx.fillStyle='#40594d';ctx.fillRect(0,0,176,176)
    ctx.save();ctx.translate(88,88);ctx.rotate(yaw)
    if(image.complete&&image.naturalWidth){
      const span=range*1.5
      ctx.drawImage(image,(x-span+840)*2,(z-span+805)*2,span*4,span*4,-span*scale,-span*scale,2*span*scale,2*span*scale)
    }
    for(const a of actors){
      if(!a.collider.active||Math.hypot(a.x-x,a.z-z)>range)continue
      ctx.fillStyle=a.kind==='cart'?'#f3d07e':'#d0e9df';ctx.beginPath();ctx.arc((a.x-x)*scale,(a.z-z)*scale,1.8,0,Math.PI*2);ctx.fill()
    }
    ctx.restore()
    ctx.save();ctx.translate(88,88);ctx.rotate(yaw-player.yaw)
    ctx.fillStyle='rgba(217,246,230,.15)';ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,49,-2.12,-1.02);ctx.closePath();ctx.fill();ctx.restore()
    ctx.fillStyle='#fbf6cf';ctx.strokeStyle='#183730';ctx.lineWidth=2.5
    ctx.beginPath();ctx.moveTo(88,79);ctx.lineTo(94,95);ctx.lineTo(88,92);ctx.lineTo(82,95);ctx.closePath();ctx.stroke();ctx.fill()
    placeOnRadar(ctx,places,x,z,yaw,scale)
    const deg=((Math.round(-yaw*180/Math.PI)%360)+360)%360
    compass.value=['北','东北','东','东南','南','西南','西','西北'][Math.round(deg/45)%8]+' '+String(deg).padStart(3,'0')+'°'
    const nx=88+74*Math.sin(yaw),ny=88-74*Math.cos(yaw)
    ctx.fillStyle='#1a3029';ctx.beginPath();ctx.arc(nx,ny,8,0,Math.PI*2);ctx.fill()
    ctx.fillStyle='#fff5d8';ctx.font='bold 11px sans-serif';ctx.textAlign='center';ctx.fillText('N',nx,ny+4)
  })
}

