import {Group} from 'three'
import {loadModel, releaseModel} from './assets.js'
import {groundLayers} from './ground-layers.js'
import {waterLevel, waterMask, animateWater} from './water.js'

const solidNames = ['桥面与栏杆','中央大道','南门拱形通道','操场铁护栏','篮球场围栏','篮球架','网球场围栏','健身器材','路牌立柱']
const waterName = '济海与校园水系'

export async function createGround(viewer) {
  const arrival = await loadModel('arrival.glb')
  for (const name of solidNames) {
    arrival.getObjectByName(name)?.traverse(part => {
      if (part.isMesh) viewer.explorer.walls.addGeometry(part.geometry,part.position)
    })
  }
  function positionWater(mesh) {
    mesh.position.y = waterLevel - mesh.geometry.attributes.position.getY(0)
  }
  const water = arrival.getObjectByName(waterName)
  positionWater(water)
  const contains = waterMask(water.geometry)
  viewer.explorer.setWater(contains)
  viewer.scene.add(arrival)
  viewer.invalidate(true)

  const pending = new Map()
  function loadLayer(file) {
    if (pending.has(file)) return pending.get(file)
    const task = loadModel(file).then(source => {
      const water = source.getObjectByName(waterName)
      if (water) positionWater(water)
      const display = source.clone()
      if (viewer.software) display.traverse(part => {
        if (part.isMesh) part.material = viewer.displayMaterial(part.material)
      })
      if (water) animateWater(viewer,display.getObjectByName(waterName),contains)
      const proxy = arrival.children.find(layer => layer.userData.groundLayer === file)
      viewer.scene.add(display)
      proxy.removeFromParent()
      releaseModel(proxy)
      if (!arrival.children.length) arrival.removeFromParent()
      viewer.invalidate(true)
      return source
    }).catch(error => { pending.delete(file); throw error })
    pending.set(file,task)
    return task
  }
  return {
    async fullModel() {
      const layers = await Promise.all(groundLayers.map(loadLayer))
      return new Group().add(...layers.map(layer => layer.clone()))
    },
    enhance() {
      for (const file of groundLayers) loadLayer(file).catch(error => console.warn(file,error))
    },
  }
}
