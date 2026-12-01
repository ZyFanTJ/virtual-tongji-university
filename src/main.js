import {indoorCollisions} from './campus/room-collision.js'
import {mapPlaces} from './ui/place-labels.js'
import {bindRadar} from './ui/radar.js'
import {bindChannels} from './ui/channels.js'
import {campusAudio} from './campus/audio.js'
import {waterLevel,waterMask,animateWater} from './campus/water.js'
import { createViewer } from './viewer/viewer.js'
import { getCatalog, loadModel } from './campus/assets.js'
import { createBuildings } from './campus/buildings.js'
import { createForest } from './campus/vegetation.js'
import { navigation } from './campus/navigation.js'
import { bindControls } from './ui/controls.js'
import { bindMovementSettings } from './ui/movement-settings.js'
import { addCampusTraffic } from './campus/traffic.js'
import { showStatus } from './ui/status.js'
import { bindWorldMap } from './ui/world-map.js'
import { addShops } from './campus/shops.js'
import { eveningWalk } from './campus/evening-walk.js'
import { campusAlbum } from './ui/album.js'

async function start() {
  const catalogRequest = getCatalog()
  const viewer = createViewer(document.querySelector('#canvas'))
  campusAudio(viewer)
  showStatus(viewer)
  bindMovementSettings(viewer)
  const groundRequest = Promise.all([loadModel('ground.glb'),loadModel('site-fittings.glb'),loadModel('basketball-fittings.glb')]).then(([model,fittings,courts]) => {
    model.add(fittings,courts)
    for(const name of ['桥面与栏杆','中央大道','南门拱形通道','操场铁护栏','篮球场围栏','篮球架']){
      model.getObjectByName(name)?.traverse(part=>{
        if(part.isMesh)viewer.explorer.walls.addGeometry(part.geometry,part.position)
      })
    }
    const water=model.getObjectByName('济海与校园水系')
    const contains=waterMask(water.geometry)
    water.position.y=waterLevel-water.geometry.attributes.position.getY(0)
    viewer.explorer.setWater(contains)
    const display = model.clone()
    if (viewer.software) display.traverse(m => { if (m.isMesh) m.material = viewer.displayMaterial(m.material) })
    animateWater(viewer,display.getObjectByName('济海与校园水系'),contains)
    viewer.scene.add(display); viewer.invalidate(true); return model
  })
  const catalog = await catalogRequest
  viewer.explorer.walls.setRooms(indoorCollisions(catalog.buildings))
  const nav = navigation(viewer, catalog)
  const places=mapPlaces(catalog),worldMap=bindWorldMap(viewer,nav,places)
  const shops=addShops(viewer,catalog.buildings.filter(b=>b.interiors?.length),catalog.buildings.filter(b=>b.entryHall))
  let buildings, forest, forestRequest, treesVisible = true, gradeMode = false, pinned
  const ui = bindControls(viewer, catalog, nav, {
    useDoor:shops.useDoor,
    pick: (x, y) => buildings?.pick(x, y),
    pin: id => { pinned = id; buildings?.pin(id) },
    setTrees: value => { treesVisible = value; forest?.setVisible(value) },
    setGrades: value => { gradeMode = value; buildings?.setGrades(value) },
    exportAll: async () => {
      const { exportCampus } = await import('./campus/export.js')
      await exportCampus(catalog, await groundRequest, await forestRequest)
    },
  })
  const query = new URLSearchParams(location.search)
  {
    const overlay = query.get('perf') === '1'
    const panel = document.getElementById('infoPanel')
    const gpu = (viewer.software ? '软件渲染 · ' : '') + viewer.device
    const meter = document.createElement('div')
    meter.className = overlay ? 'perfMeter' : 'perfPanel'
    const values = document.createElement('div')
    const test = document.createElement('button')
    const report = document.createElement('div')
    test.textContent = '测试旋转与平移帧率'
    test.onclick = async () => {
      test.disabled = true
      try {
        const { runBenchmark } = await import('./viewer/benchmark.js')
        await runBenchmark(viewer, nav, () => !!forest && buildings?.loading === 0, report)
      } catch (e) { report.textContent = e.message }
      finally { test.disabled = false }
    }
    meter.append(values, test, report)
    if (overlay) document.body.append(meter)
    else panel.querySelector('.actions').after(meter)
    let start, frames = 0, timing = '拖动查看帧率'
    viewer.onFrame((now, moving) => {
      if (!overlay && panel.classList.contains('hidden')) { start = undefined; frames = 0; return }
      if (moving) {
        if (start === undefined) start = now
        else {
          frames++
          if (now - start < 400) return
          timing = Math.round(frames * 1000 / (now - start)) + ' FPS'
          start = now
          frames = 0
        }
      } else { start = undefined; frames = 0 }
      const { width, height } = viewer.renderer.domElement
      values.textContent = timing + ' · ' + width + ' × ' + height + ' · ' + viewer.renderer.info.render.calls + ' 次绘制\n' + gpu
    })
  }
  const building = catalog.buildings.find(b => b.id === query.get('building'))
  if (building) ui.select(building, false)
  else if(query.get('view'))nav.go(query.get('view'),false)
  else worldMap.open(true)
  const buildingsRequest = createBuildings(viewer, catalog).then(layer => {
    buildings = layer; layer.pin(pinned); layer.setGrades(gradeMode)
  })
  await Promise.all([groundRequest, buildingsRequest])
  viewer.explorer.setReady()
  const street=eveningWalk(viewer,shops,worldMap)
  const actors=addCampusTraffic(viewer,shops,street)
  bindRadar(viewer,actors,places);bindChannels(viewer,actors)
  campusAlbum(viewer,street,catalog)
  document.querySelector('#loading').classList.add('hidden')
  forestRequest = createForest(viewer).then(layer => {
    forest = layer; layer.setVisible(treesVisible); return layer
  })
  forestRequest.catch(error => console.warn('植被资源加载失败', error))
  viewer.invalidate(true)
  if (import.meta.env.DEV) {
    // Live renderer counters for profiling the actual active camera in DevTools.
    window.campusStats = () => ({ ...viewer.renderer.info.render, ...viewer.renderer.info.memory,
      position: viewer.camera.position.toArray(), view: nav.active })
  }
}
start().catch(error => {
  console.error(error)
  document.querySelector('#status').textContent = '校园未能加载，请检查 WebGL 2 和本地服务。' + error.message
})
