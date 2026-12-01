import { assetURL } from '../campus/assets.js'

export function showStatus(viewer) {
  const hud = document.getElementById('liveStatus')
  const position = hud.querySelector('[data-position]')
  const fps = hud.querySelector('[data-fps]')
  const connection = hud.querySelector('[data-connection]')
  const clock = hud.querySelector('[data-clock]')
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
  let probing = false
  async function probe() {
    if (probing || document.hidden) return
    probing = true
    const abort = new AbortController()
    const timeout = setTimeout(() => abort.abort(), 3500)
    const start = performance.now()
    try {
      const response = await fetch(assetURL('campus.json'), {method:'HEAD', cache:'no-store', signal:abort.signal})
      if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw Error()
      connection.textContent = '服务已连接 · ' + Math.round(performance.now()-start) + ' ms'
      connection.dataset.state = 'up'
    } catch {
      connection.textContent = '服务未连接'
      connection.dataset.state = 'down'
    } finally { clearTimeout(timeout); probing = false }
  }
  paint(); probe()
  setInterval(() => { if (!document.hidden) sample() }, 800)
  setInterval(probe, 10000)
  window.addEventListener('online', probe)
  window.addEventListener('offline', probe)
  document.addEventListener('visibilitychange', () => {
    since = performance.now(); frames = 0
    if (!document.hidden) probe()
  })
}
