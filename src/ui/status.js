import {keyName} from './keymap.js'
import {shanghaiInput} from '../campus/world-settings.js'

export function showStatus(viewer) {
  const hud = document.getElementById('liveStatus')
  const position = hud.querySelector('[data-position]')
  const fps = hud.querySelector('[data-fps]')
  const connection = hud.querySelector('[data-connection]')
  const clock = hud.querySelector('[data-clock]')
  const observation=document.createElement('span')
  observation.hidden=true;clock.after(observation)
  function showObservation(){
    const selected=viewer.clock.preview
    observation.hidden=selected===null
    observation.textContent=selected===null?'':'星空预览 · '+shanghaiInput(selected).replace('T',' ')
  }
  showObservation();document.addEventListener('campustime',showObservation)
  function hints(){hud.querySelector('[data-fly]').textContent=keyName('AltLeft');hud.querySelector('[data-map]').textContent=keyName('Tab')}
  hints();document.addEventListener('campuskeys',hints)
  function showClock() { const seconds=Math.floor(viewer.clock.preciseMinutes*60);clock.textContent=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':'); clock.dateTime = clock.textContent }
  showClock();setInterval(()=>{if(!document.hidden)showClock()},250)
  document.addEventListener('campustime', showClock)
  let frames = 0, since = performance.now()
  viewer.onFrame(() => { frames++ })
  function paint() {
    const walking = viewer.explorer.active
    const p = walking ? viewer.explorer.position : viewer.camera.position
    position.textContent = (walking ? '玩家' : '相机') + '  X ' + p.x.toFixed(1) + '  Y ' + p.y.toFixed(1) + '  Z ' + p.z.toFixed(1) + ' m'
  }
  let painted = -Infinity
  viewer.onFrame(now => {
    if (now-painted < 180) return
    paint(); painted = now
  })
  function sample() {
    const now = performance.now()
    fps.textContent = frames ? Math.round(frames*1000/(now-since)) + ' FPS' : 'FPS 待机'
    frames = 0; since = now
  }
  paint()
  setInterval(() => { if (!document.hidden) sample() }, 800)
  document.addEventListener('visibilitychange', () => {
    since = performance.now(); frames = 0
  })
  const count=document.getElementById('playerCount'),label=connection.querySelector('[role=status]')
  const latency=connection.querySelector('[data-latency]')
  const labels={connecting:'连接中',online:'已联机',reconnecting:'重连中',offline:'单机游览'}
  return function setConnection(state,rtt){
    if(connection.dataset.state!==state){
      connection.dataset.state=state
      label.textContent=labels[state]
      count.hidden=state!=='online'
      latency.textContent=''
    }
    if(Number.isFinite(rtt))latency.textContent=' · '+Math.round(rtt)+' ms'
  }
}
