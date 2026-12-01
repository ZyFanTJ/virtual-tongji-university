import {bindRain} from './viewer/rain.js'
import {indoorCollisions} from './campus/room-collision.js'
import {mapPlaces} from './ui/place-labels.js'
import {bindRadar} from './ui/radar.js'
import {bindChannels} from './ui/channels.js'
import {campusAudio} from './campus/audio.js'
import {createGround} from './campus/ground.js'
import { createViewer } from './viewer/viewer.js'
import { getCatalog } from './campus/assets.js'
import { createBuildings } from './campus/buildings.js'
import { createForest } from './campus/vegetation.js'
import { navigation } from './campus/navigation.js'
import { bindControls } from './ui/controls.js'
import { bindMovementSettings } from './ui/movement-settings.js'
import { addCampusTraffic } from './campus/traffic.js'
import { showStatus } from './ui/status.js'
import { bindWorldMap } from './ui/world-map.js'
import { addShops } from './campus/shops.js'
import {addStorefronts} from './campus/storefronts.js'
import {bindShopGuide} from './ui/shop-guide.js'
import { eveningWalk } from './campus/evening-walk.js'
import {addMarketPets} from './campus/market-pets.js'
import {createCharacters} from './campus/characters.js'
import {bindPlayerCharacter} from './campus/player-character.js'
import {profile} from './campus/player-profile.js'
import {saveVisits} from './campus/last-visit.js'
import { campusAlbum } from './ui/album.js'
import {bindMobileMenus} from './ui/mobile-layout.js'

export async function start() {
  const catalogRequest = getCatalog()
  const viewer = createViewer(document.querySelector('#canvas'))
  campusAudio(viewer)
  const setConnection=showStatus(viewer)
  bindRain(viewer)
  const groundRequest = createGround(viewer)
  const catalog = await catalogRequest
  viewer.explorer.walls.setRooms(indoorCollisions(catalog.buildings))
  const nav = navigation(viewer, catalog)
  bindMovementSettings(viewer,()=>nav.go('sky',false))
  const places=mapPlaces(catalog),worldMap=bindWorldMap(viewer,nav,places)
  saveVisits(viewer,places)
  const shops=addShops(viewer,catalog.buildings.filter(b=>b.interiors?.length),catalog.buildings.filter(b=>b.entryHall))
  const listShops=bindShopGuide(viewer,addStorefronts(viewer,catalog.buildings))
  let buildings, forest, forestRequest, treesVisible = true, gradeMode = false, pinned
  const ui = bindControls(viewer, catalog, nav, {
    listShops,
    useDoor:shops.useDoor,
    pick: (x, y) => buildings?.pick(x, y),
    pin: id => { pinned = id; buildings?.pin(id) },
    setTrees: value => { treesVisible = value; forest?.setVisible(value) },
    setGrades: value => { gradeMode = value; buildings?.setGrades(value) },
    exportAll: async () => {
      const { exportCampus } = await import('./campus/export.js')
      const [ground, trees] = await Promise.all([groundRequest.then(layer => layer.fullModel()), getForest()])
      await exportCampus(catalog, ground, trees)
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
  function openLink(){
    if(building)ui.select(building,false)
    else nav.go(query.get('view')||'all',false)
  }
  nav.go('all',false)
  const buildingsRequest = createBuildings(viewer, catalog).then(layer => {
    buildings = layer; layer.pin(pinned); layer.setGrades(gradeMode)
  })
  const [ground] = await Promise.all([groundRequest, buildingsRequest])
  viewer.explorer.setReady()
  let storage
  try{storage=window.localStorage}catch{}
  const characters=createCharacters({storage})
  const player=bindPlayerCharacter(characters,viewer,profile)
  const street=eveningWalk(viewer,shops,worldMap,characters,player)
  const actors=addCampusTraffic(viewer,shops,street,characters,player)
  const pets=addMarketPets(viewer,characters,player)
  bindRadar(viewer,actors,places);bindChannels(viewer,actors,street,pets,characters,setConnection)
  const openCamera=campusAlbum(viewer,street,catalog)
  bindMobileMenus(viewer,openCamera,ui.inspectAhead)
  function getForest() {
    return forestRequest ??= createForest(viewer).then(layer => {
      forest = layer; layer.setVisible(treesVisible); return layer
    }).catch(error => { forestRequest = null; throw error })
  }
  requestAnimationFrame(() => requestAnimationFrame(() => {
    ground.enhance()
    getForest().catch(error => console.warn('植被资源加载失败', error))
  }))
  viewer.invalidate(true)
  if (import.meta.env.DEV) {
    // Live renderer counters for profiling the actual active camera in DevTools.
    window.campusStats = () => ({ ...viewer.renderer.info.render, ...viewer.renderer.info.memory,
      position: viewer.camera.position.toArray(), view: nav.active })
  }
  return {...worldMap,openLink,aerial:nav.aerial}
}
