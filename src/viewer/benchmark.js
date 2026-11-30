import { Vector3 } from 'three'

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const up = new Vector3(0, 1, 0)

function measure(viewer, signal) {
  const { camera, controls, renderer } = viewer
  const startTarget = controls.target.clone()
  const offset = camera.position.clone().sub(startTarget)
  const target = new Vector3(), direction = new Vector3()
  const samples = []
  let first, last
  return new Promise((resolve, reject) => {
    function stop() { off(); signal.removeEventListener('abort', cancel) }
    function cancel() { stop(); reject(Error('测试已中止，请保持页面在前台再试。')) }
    const off = viewer.onFrame(now => {
      first ??= now
      const elapsed = now - first
      if (last !== undefined && last - first >= 1100) samples.push(now - last)
      last = now
      if (elapsed >= 5100 && samples.length) {
        stop()
        const sum = samples.reduce((a, b) => a + b)
        samples.sort((a, b) => a - b)
        const p95 = samples[Math.ceil(samples.length * 0.95) - 1]
        resolve((1000 * samples.length / sum).toFixed(1) + ' FPS · P95 ' + p95.toFixed(1) +
          ' ms · ' + renderer.domElement.width + ' × ' + renderer.domElement.height)
        return
      }
      const phase = 2 * Math.PI * elapsed / 4000
      target.copy(startTarget)
      target.x += Math.min(80, offset.length() * 0.16) * Math.sin(phase)
      direction.copy(offset).applyAxisAngle(up, 0.45 * Math.sin(phase))
      viewer.fly(target, direction, 0)
      viewer.invalidate()
    })
    signal.addEventListener('abort', cancel)
    viewer.invalidate()
  })
}

export async function runBenchmark(viewer, nav, ready, output) {
  if (document.hidden) throw Error('请在前台运行测试。')
  const abort = new AbortController()
  const cancel = () => { if (document.hidden) abort.abort() }
  const results = []
  document.addEventListener('visibilitychange', cancel)
  try {
    for (const [view, name] of [['qiu', '秋谷苑'], ['all', '全校鸟瞰']]) {
      output.textContent = [...results, '测试中 · ' + name].join('\n')
      nav.go(view, false)
      await wait(500)
      const deadline = performance.now() + 20000
      while (!ready() && !abort.signal.aborted) {
        if (performance.now() > deadline) throw Error('场景尚未加载完成，请稍后重试。')
        await wait(100)
      }
      if (abort.signal.aborted) throw Error('测试已中止，请保持页面在前台再试。')
      results.push(name + ' · ' + await measure(viewer, abort.signal))
    }
    output.textContent = results.join('\n')
  } finally {
    document.removeEventListener('visibilitychange', cancel)
    nav.go('qiu', false)
  }
}
