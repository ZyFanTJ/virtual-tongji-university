import { Vector3 } from 'three'

const shots = {
  qiu: [[370, 6, -315], [-19, 7, 41]], chun: [[327.7, 3.9, -319.4], [2.5, 0.05, 6.2]],
  star: [[115.8, 9, -165.81], [-22, 1, 34]], sky: [[115.8, 17, -165.81], [0, -13, .01]],
  southgate: [[-194, 2.3, 291.5], [-27, 3.7, 32]],
  clinic: [[96, 5.5, -397], [13.1, -2.1, 25.0]],
  stone: [[-147.1, 2.2, 229.75], [-14, 1.6, 17]],
  flags: [[-65.7, 6, 103.92], [-18, 1, 22]],
  jiren: [[-21, 8.8, 159], [-63, -5.0, -33]],
  tongde: [[-108, 10, 94], [35, -6.3, 34]],
  'you2-backstreet': [[284.6, 2.9, -246.5], [16.6, 1.05, .5]],
  'fitness-walk-kiosks': [[137, 2, -262], [-18, 1.4, -12]],
  gate: [[-158, 13, 83], [-27, 5, 70]],
}
const places = {
  lake: ['嘉定校区图书馆', [-182, 59, 128], 20], front: ['同心楼', [185, 112, 197], 9],
  academic: ['博楼', [-180, 140, 209], 11], sports: ['嘉定同济体育中心', [222, 128, 135], 8],
}
export function navigation(viewer, catalog) {
  const { camera, controls } = viewer
  let active
  function activate(view) {
    active = view
    for (const button of document.querySelectorAll('[data-view]')) {
      button.classList.toggle('active', button.dataset.view === active)
    }
  }
  function overview(plan) {
    const target = new Vector3(-5, 1, -60)
    const direction = (plan ? new Vector3(0, 1, 0.002) : new Vector3(-0.82, 1.05, 1.10)).normalize()
    const right = new Vector3().crossVectors(new Vector3(0, 1, 0), direction).normalize()
    const up = new Vector3().crossVectors(direction, right).normalize()
    const half = Math.tan(camera.fov * Math.PI / 360)
    let size = 0
    for (const [x, n] of catalog.outline) {
      const p = new Vector3(x, 18, -n).sub(target)
      size = Math.max(size, p.dot(direction) + Math.abs(p.dot(right)) / (half * camera.aspect),
        p.dot(direction) + Math.abs(p.dot(up)) / half)
    }
    return [target, direction.multiplyScalar(Math.min(size * 1.1, 4520))]
  }
  function toggleOverhead() {
    if (!viewer.explorer.active) {
      const target = controls.target.clone()
      activate('walk')
      viewer.explorer.enterAt(target)
      return
    }
    const target = viewer.explorer.groundPosition()
    const yaw = viewer.explorer.yaw
    activate('overhead')
    camera.fov = 48
    camera.updateProjectionMatrix()
    controls.maxPolarAngle = Math.PI * .485
    viewer.fly(target,new Vector3(32*Math.sin(yaw),110,32*Math.cos(yaw)),0)
  }
  function go(name, animate = true) {
    if (name === 'market' || name === 'you4') {
      activate(name)
      viewer.explorer.enter(undefined, name)
      return
    }
    const view = Object.hasOwn(shots, name) || Object.hasOwn(places, name) || ['all', 'plan'].includes(name) ? name : 'qiu'
    activate(view)
    camera.fov = view === 'chun' ? 77 : view === 'sky' ? 99 : view === 'you2-backstreet' ? 62 : 43
    camera.updateProjectionMatrix()
    controls.maxPolarAngle = Math.PI * (view === 'sky' ? 0.99 : ['jiren','tongde','clinic'].includes(view) ? 0.57 : 0.485)
    let target, offset
    if (shots[view]) [target, offset] = shots[view].map(a => new Vector3(...a))
    else if (places[view]) {
      const [building, delta, elevation] = places[view]
      const b = catalog.buildings.find(item => item.name === building)
      target = new Vector3(...b.position); target.y += elevation; offset = new Vector3(...delta)
    } else [target, offset] = overview(view === 'plan')
    viewer.fly(target, offset, animate ? 750 : 0)
  }
  function focus(b, animate = true) {
    if (b.id === 'way-266163791') { go('you2-backstreet', animate); return }
    if (b.id === 'you2-backstreet' || b.id === 'fitness-walk-kiosks') { go(b.id, animate); return }
    const landmark = { 'south-gate':'southgate', 'campus-clinic':'clinic', 'gate-stone':'stone', 'ceremonial-flags':'flags', jiren:'jiren', tongde:'tongde' }[b.id]
    if (landmark) { go(landmark, animate); return }
    if (b.id === 'way-266165630') { go('you4', false); return }
    if (b.style === 'retail' && b.shops) {
      activate('market')
      viewer.explorer.enter(undefined, b.id === 'way-266233207' ? 'north' : 'south')
      return
    }
    activate('object')
    camera.fov = 43; camera.updateProjectionMatrix(); controls.maxPolarAngle = Math.PI * 0.485
    const base = Math.max(68, b.size[0] * 0.9, b.height * 1.25)
    const target = new Vector3(...b.position); target.y += b.height * 0.4
    viewer.fly(target, new Vector3(-0.67, 0.58, 1.22).multiplyScalar(base), animate ? 690 : 0)
  }
  window.addEventListener('resize', () => { if (!viewer.explorer.active && (active === 'all' || active === 'plan')) go(active, false) })
  function aerial(){
    activate('arrival')
    camera.fov=49;camera.updateProjectionMatrix()
    const target=new Vector3(62,3,-104)
    viewer.fly(target,new Vector3(-164,134,217),0)
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      viewer.fly(new Vector3(84,4,-132),new Vector3(-125,102,172),15000)
  }
  return { go, focus, aerial, restore:activate, toggleOverhead, get active() { return active } }
}
