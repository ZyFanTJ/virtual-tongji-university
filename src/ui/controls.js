import {command} from './keymap.js'
import { Vector3 } from 'three'
import { assetURL, download, downloadBlob } from '../campus/assets.js'
import { grades, refsLabel } from '../campus/presets.js'

const $ = id => document.getElementById(id)
function link(url, title) {
  const a = document.createElement('a')
  a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = title
  return a
}
export function bindControls(viewer, catalog, nav, layers) {
  const { camera, controls, renderer } = viewer
  const canvas = renderer.domElement
  const panels = [$('searchPanel'), $('infoPanel')]
  const hide = () => panels.forEach(el => el.classList.add('hidden'))
  const close = () => { hide(); $('card').classList.add('hidden') }
  function open(panel) {
    const show = panel.classList.contains('hidden')
    hide(); panel.classList.toggle('hidden', !show)
    if (show && panel === panels[0]) $('query').focus()
  }
  $('find').onclick = () => open(panels[0]); $('layers').onclick = () => open(panels[1])
  function overhead() { close(); layers.pin(null); nav.toggleOverhead() }
  $('overhead').onclick = overhead
  document.querySelectorAll('.dismiss').forEach(btn => { btn.onclick = () => btn.parentElement.classList.add('hidden') })
  document.querySelectorAll('[data-view]').forEach(btn => {
    btn.onclick = () => { close(); layers.pin(null); nav.go(btn.dataset.view) }
  })
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return
    if (command(e.code) === 'KeyM' && !e.repeat && !e.altKey && !e.metaKey &&
        (!e.ctrlKey || viewer.explorer.flying) && !document.querySelector('dialog[open]') &&
        !e.target.closest?.('input,textarea,select,[contenteditable=true]')) {
      e.preventDefault(); overhead(); return
    }
    if (e.key === 'Escape') close()
    if (e.key === 'Home' && e.target.tagName !== 'INPUT') { close(); nav.go('all') }
  })
  const info=$('card'),inspection=$('buildingInspect'),home=info.parentNode
  info.querySelector('.dismiss').onclick=()=>{if(inspection.open)inspection.close();else info.classList.add('hidden')}
  inspection.addEventListener('close',()=>{home.insertBefore(info,inspection);info.classList.add('hidden');viewer.explorer.resumeMouseLook()})
  inspection.addEventListener('keydown',e=>{if(command(e.code)==='KeyE'&&!e.repeat){e.preventDefault();e.stopPropagation();inspection.close()}})
  const uses={dorm:'学生公寓',newdorm:'学生公寓',canteen:'学生食堂',sports:'体育场馆',retail:'商业街',front:'教学楼',academic:'教学科研',library:'图书馆',gate:'校园入口',entrance:'宿舍入口',landmark:'校园地标'}
  const interior={dorm:'入口门厅、走廊、寝室和楼梯',dining:'就餐区、取餐窗口和楼梯',market:'全家便利店 · 货架、冷柜和收银台',pool:'一层泳池、更衣区和淋浴区，室外楼梯通二层'}
  function card(b) {
    info.classList.remove('hidden');info.querySelector('details').open=false
    layers.listShops(b)
    if(viewer.explorer.active&&!inspection.open){
      inspection.append(info);viewer.explorer.pauseInput();inspection.showModal()
      if(document.pointerLockElement)document.exitPointerLock()
    }
    $('bKind').textContent=uses[b.style]??'校园建筑'
    $('bFloors').textContent=b.levels>0?b.levels+' 层':'—'
    const areas=interior[b.rooms?.kind];$('bInterior').hidden=!areas
    if(areas)$('bInterior').textContent=areas
    $('bName').textContent = b.name; $('bGrade').textContent = b.grade
    const unit = document.createElement('small'); unit.textContent = 'm'
    $('bHeight').replaceChildren(String(b.height) + ' ', unit)
    $('bSize').textContent = b.size.map(Math.round).join(' × ') + ' m'
    $('bNote').textContent = b.note || b.surface || ''; $('bNote').hidden=!$('bNote').textContent
    const source = $('bSource')
    source.replaceChildren();if(b.surface&&b.surface!==$('bNote').textContent)source.append(b.surface,document.createElement('br'))
    if (b.rs) source.append('CNBH 栅格中位数 ' + b.rs.median + ' m，有效像元 ' + b.rs.n + ' 个。', document.createElement('br'))
    const refs = new Set(b.refs)
    if (b.grade === '遥感估高') refs.add('cnbh')
    for (const key of refs) {
      const url = key === 'osm' ? b.geometrySource : catalog.sources[key] || key
      if (url?.startsWith('https://')) source.append(link(url, refsLabel[key] || '楼层资料'), document.createElement('br'))
    }
  }
  function select(b, animate = true) { hide(); card(b); layers.pin(b.id); nav.focus(b, animate) }
  function list() {
    const q = $('query').value.trim().toLowerCase()
    const results = catalog.buildings.filter(b => [b.name, b.osmName, b.oid, b.id, ...(b.aliases || []), ...(b.shops || [])].join(' ').toLowerCase().includes(q))
    $('list').replaceChildren(...results.map(b => {
      const btn = document.createElement('button'); btn.textContent = b.name; btn.onclick = () => select(b)
      return btn
    }))
    if (!results.length) $('list').textContent = '未找到匹配建筑'
  }
  $('query').oninput = list; list()
  let down
  canvas.addEventListener('pointerdown', e => { down = e.isPrimary ? {id:e.pointerId, x:e.clientX, y:e.clientY} : null })
  canvas.addEventListener('pointercancel', () => { down = null })
  canvas.addEventListener('pointerup', e => {
    if (viewer.explorer.active || document.body.classList.contains('worldMap')) return
    if (e.pointerId !== down?.id || e.button !== 0 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return
    const rect = canvas.getBoundingClientRect()
    const b = layers.pick((e.clientX - rect.left) / rect.width * 2 - 1, 1 - (e.clientY - rect.top) / rect.height * 2)
    if (b) card(b)
  })
  function inspectAhead() {
    const building = layers.pick(0,0)
    if (building) card(building)
    else viewer.explorer.tell('请将屏幕中心对准建筑')
  }
  document.addEventListener('keydown', e => {
    if (!viewer.explorer.active || command(e.code) !== 'KeyE' || e.repeat || e.ctrlKey || e.metaKey ||
        e.target.closest?.('input,textarea,select,[contenteditable=true]') || document.querySelector('dialog[open]')) return
    if (layers.useDoor()) { e.preventDefault(); return }
    inspectAhead()
  })
  for (const [grade, color] of Object.entries(grades)) {
    const row = document.createElement('div'), swatch = document.createElement('i')
    swatch.className = 'swatch'; swatch.style.background = color
    row.append(swatch, grade + ' · ' + catalog.buildings.filter(b => b.grade === grade).length + ' 个')
    $('legend').append(row)
  }
  $('stats').textContent = catalog.buildings.length + ' 处建筑与地标，平面范围约 1.51 km²。15 个配准点的拟合均方根残差为 ' + catalog.planFit.fitRMS_m + ' m。'
  for (const k of ['campus', 'sat', 'cnbh']) $('referenceLinks').append(link(catalog.sources[k], refsLabel[k]), document.createElement('br'))
  function toggle(id, initial, fn) {
    const btn = $(id)
    let state = initial
    function paint() { btn.setAttribute('aria-pressed', String(state)); btn.classList.toggle('activeBtn', state) }
    paint(); btn.onclick = () => { state = !state; paint(); fn(state); viewer.invalidate() }
  }
  toggle('toggleTrees', true, layers.setTrees)
  toggle('toggleGrades', false, value => { $('legend').classList.toggle('hidden', !value); layers.setGrades(value) })
  const names = new Set(['嘉定校区校医院', '南门校名石', '嘉定校区正门', '校前区旗杆', '秋谷苑餐厅', '春禾苑餐厅', '仰望星空', '同德楼', '济人楼', '济事楼', '嘉定校区图书馆', '同心楼', '嘉定同济体育中心', '宁远馆', '惟新馆', '艺嘉楼', '友园18号楼', '朋园6号公寓', '开物馆'])
  const labels = catalog.buildings.filter(b => names.has(b.name)).map(b => {
    const el = document.createElement('div'); el.className = 'label hidden'; el.textContent = b.name
    document.body.append(el)
    const pos = new Vector3(...b.position); pos.y += b.height + 5
    return { el, pos }
  })
  let showLabels = false
  toggle('toggleLabels', false, value => {
    showLabels = value
    if (!value) labels.forEach(mark => mark.el.classList.add('hidden'))
  })
  function zoom(scale) {
    const offset = camera.position.clone().sub(controls.target).multiplyScalar(scale)
    viewer.fly(controls.target.clone(), offset.clampLength(controls.minDistance, controls.maxDistance), 320)
  }
  $('plus').onclick = () => zoom(0.7); $('minus').onclick = () => zoom(1.43)
  $('north').onclick = () => {
    const v = camera.position.clone().sub(controls.target)
    viewer.fly(controls.target.clone(), new Vector3(0, v.y, Math.hypot(v.x, v.z)), 800)
  }
  const projected = new Vector3()
  const needle = $('needle'), scaleNum = $('scaleNum'), scaleBar = $('scale')
  let lastMetres, lastWidth, lastAngle
  viewer.onFrame(() => {
    const { width, height } = viewer.viewport
    const angle = Math.round(-(viewer.explorer.active ? viewer.explorer.yaw : controls.getAzimuthalAngle()) * 180 / Math.PI)
    if (lastAngle !== angle) { needle.style.transform = 'rotate(' + angle + 'deg)'; lastAngle = angle }
    const scale = camera.position.distanceTo(controls.target) * Math.tan(camera.fov * Math.PI / 360) * 2 / height
    const metres = [2, 5, 10, 20, 50, 100, 200, 500, 1000].filter(x => x / scale <= 93).pop() || 1
    const pixels = Math.round(metres / scale)
    if (metres !== lastMetres) { scaleNum.textContent = metres + ' m'; lastMetres = metres }
    if (pixels !== lastWidth) { scaleBar.style.width = pixels + 'px'; lastWidth = pixels }
    if (!showLabels) return
    const occupied = []
    for (const { el, pos } of labels) {
      projected.copy(pos).project(camera)
      const x = (projected.x * 0.5 + 0.5) * width, y = (0.5 - projected.y * 0.5) * height
      const visible = Math.abs(projected.z) < 1 && Math.abs(projected.x) < 0.95 && y > 28 && y < height - 60 &&
        !occupied.some(([a, b]) => Math.abs(x - a) < 83 && Math.abs(y - b) < 22)
      el.classList.toggle('hidden', !visible)
      if (visible) { occupied.push([x, y]); el.style.left = x + 'px'; el.style.top = y + 'px' }
    }
  })
  $('showProof').onclick = () => {
    $('renderProof').querySelector('img').src = assetURL('preview.jpg'); $('renderProof').showModal()
  }
  $('blendExport').onclick = () => download(assetURL('downloads/Jiading-Landmarks.blend'), 'Jiading-Landmarks.blend')
  $('capture').onclick = () => {
    viewer.renderCapture()
    canvas.toBlob(blob => { if (blob) downloadBlob(blob, 'Jiading-' + nav.active + '.png') })
  }
  $('export').onclick = async () => {
    const btn = $('export')
    btn.disabled = true; btn.textContent = '正在生成 GLB…'
    try { await layers.exportAll(); btn.textContent = '导出 GLB 模型' }
    catch (e) { console.error(e); btn.textContent = '导出失败，点击重试' }
    finally { btn.disabled = false }
  }
  return { select, inspectAhead }
}
