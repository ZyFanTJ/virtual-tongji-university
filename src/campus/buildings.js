import * as T from 'three'
import { loadModel, releaseModel } from './assets.js'
import { grades } from './presets.js'
import { facadeMaterial } from './far-facades.js'
import { addNightLights } from './night-lights.js'

function makeTile(records, material) {
  const vertices = records.reduce((sum, r) => sum + r.proxy.attributes.position.count, 0)
  const count = records.reduce((sum, r) => sum + r.proxy.index.count, 0)
  const positions = new Float32Array(vertices * 3)
  const uvs=new Float32Array(vertices*2), layers=new Uint8Array(vertices)
  const colors = new Uint8Array(vertices * 3), gradeColors = new Uint8Array(vertices * 3)
  const full = new Uint32Array(count)
  let vertex = 0, cursor = 0
  for (const r of records) {
    const pos = r.proxy.attributes.position, color = r.proxy.attributes.color, idx = r.proxy.index
    const uv=r.proxy.attributes.uv,layer=r.proxy.attributes._facade
    const grade = new T.Color(grades[r.data.grade] ?? '#aaaaaa')
    for (let i = 0; i < pos.count; i++) {
      const at = (vertex + i) * 3
      positions[at] = pos.getX(i) + r.data.position[0]
      positions[at + 1] = pos.getY(i) + r.data.position[1]
      positions[at + 2] = pos.getZ(i) + r.data.position[2]
      colors[at] = color.getX(i) * 255
      colors[at + 1] = color.getY(i) * 255
      colors[at + 2] = color.getZ(i) * 255
      gradeColors[at] = grade.r * 255
      gradeColors[at + 1] = grade.g * 255
      gradeColors[at + 2] = grade.b * 255
      const j=vertex+i
      uvs[j*2]=uv.getX(i); uvs[j*2+1]=uv.getY(i); layers[j]=layer.getX(i)
    }
    r.first = cursor; r.count = idx.count
    for (let i = 0; i < idx.count; i++) full[cursor++] = idx.getX(i) + vertex
    vertex += pos.count
    delete r.proxy
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  geometry.setAttribute('uv',new T.BufferAttribute(uvs,2))
  geometry.setAttribute('facadeLayer',new T.BufferAttribute(layers,1))
  const normalColors = new T.BufferAttribute(colors, 3, true)
  const thematic = new T.BufferAttribute(gradeColors, 3, true)
  geometry.setAttribute('color', normalColors)
  const visibleIndices = new T.BufferAttribute(full.slice(), 1).setUsage(T.DynamicDrawUsage)
  geometry.setIndex(visibleIndices)
  if (material.isMeshBasicMaterial) geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  const mesh = new T.Mesh(geometry, material)
  mesh.receiveShadow = mesh.castShadow = true
  const tile = {
    mesh, ranges: [],
    refresh() {
      let end = 0
      tile.ranges = []
      for (const r of records) {
        if (r.visible) continue
        visibleIndices.array.set(full.subarray(r.first, r.first + r.count), end)
        end += r.count
        tile.ranges.push([end, r.data])
      }
      visibleIndices.needsUpdate = true
      geometry.setDrawRange(0, end)
      mesh.visible = end > 0
    },
    setGrades(enabled) { geometry.setAttribute('color', enabled ? thematic : normalColors) },
  }
  mesh.userData.tile = tile
  for (const r of records) r.tile = tile
  tile.refresh()
  return tile
}

export async function createBuildings(viewer, catalog) {
  const group = new T.Group()
  viewer.scene.add(group)
  const far = await loadModel('overview.glb')
  const proxies = new Map()
  far.traverse(m => { if (m.isMesh) proxies.set(m.userData.buildingId, m) })
  const cells = new Map()
  const records = catalog.buildings.map(data => {
    const node = proxies.get(data.id), pos = new T.Vector3(...data.position)
    const proxy = node.geometry
    viewer.explorer.walls.addGeometry(proxy, pos)
    proxy.computeBoundingSphere()
    const sphere = proxy.boundingSphere.clone()
    sphere.center.add(pos)
    const record = { data, pos, sphere, proxy, version: node.userData.sourceHash,
      visible: false, model: null, pending: false, used: 0, retryAfter: 0 }
    const cell = Math.floor(pos.x / 260) + '/' + Math.floor(pos.z / 260)
    if (!cells.has(cell)) cells.set(cell, [])
    cells.get(cell).push(record)
    return record
  })
  addNightLights(viewer,records)
  const farMaterial = viewer.displayMaterial(new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.94, side: T.DoubleSide }))
  let gradeMode = false, showGrades
  facadeMaterial(farMaterial,far.userData.facadeAtlas,viewer.renderer).then(toggle => {
    showGrades=toggle
    toggle(gradeMode)
    viewer.invalidate()
  }).catch(error => console.warn('远景立面贴图加载失败',error))
  const tiles = [...cells.values()].map(cell => makeTile(cell, farMaterial))
  for (const tile of tiles) group.add(tile.mesh)
  releaseModel(far)
  const thematic = new Map(Object.entries(grades).map(([key, color]) =>
    [key, new T.MeshStandardMaterial({ color, roughness: 0.93 })]))
  const normal = new WeakMap()
  let loading = 0, pinned, fastTravel = false
  const matrix = new T.Matrix4(), frustum = new T.Frustum(), ray = new T.Raycaster()
  function paint(r, mode) {
    r.model.traverse(m => {
      if (m.isMesh) m.material = viewer.displayMaterial((mode && thematic.get(r.data.grade)) || normal.get(m))
    })
  }
  async function fetchDetail(r) {
    r.pending = true; loading++
    try {
      const obj = await loadModel(r.data.model + '?v=' + r.version)
      obj.position.copy(r.pos)
      obj.traverse(m => {
        if (!m.isMesh) return
        normal.set(m, m.material); m.userData.buildingId = r.data.id; m.castShadow = true
      })
      r.rooms=[];obj.traverse(node=>{if(node.userData.roomStorey!==undefined)r.rooms.push(node)})
      r.model = obj
      r.used = performance.now()
      if (gradeMode || viewer.software) paint(r, gradeMode)
    } catch (e) {
      r.retryAfter = performance.now() + 30000
      console.warn('建筑精模暂未加载：' + r.data.name, e)
    } finally {
      r.pending = false; loading--; viewer.invalidate()
    }
  }
  function update() {
    const cam = viewer.camera, now = performance.now()
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    const candidates = []
    const focalPixels=viewer.viewport.height/(2*Math.tan(cam.fov*Math.PI/360))
    for (const r of records) {
      const d = Math.max(0, r.sphere.center.distanceTo(cam.position) - r.sphere.radius)
      // Keep details when the building still covers a substantial part of the screen.
      const limit = Math.max(120,Math.min(550,r.sphere.radius*(focalPixels/92-1)))
      if (frustum.intersectsSphere(r.sphere) && d < limit * (r.visible ? 1.25 : 1)) {
        const activeRoom=viewer.explorer.active&&r.data.rooms&&(r.sphere.containsPoint(viewer.explorer.position)||r.sphere.containsPoint(cam.position))
        candidates.push({ r, score: (r.data.id === pinned ? -10000 : 0) + (activeRoom?-500:0) + d / Math.max(18, r.sphere.radius) * (r.visible ? 0.85 : 1) })
      }
    }
    candidates.sort((a, b) => a.score - b.score)
    const speed = viewer.explorer.drivingSpeed ?? 0
    fastTravel = speed > (fastTravel ? 18 : 28)
    const wanted = new Set(candidates.slice(0, fastTravel ? 5 : 10).map(c => c.r))
    const dirty = new Set()
    for (const r of records) {
      const show = !!r.model && wanted.has(r)
      if(show){
        r.used=now
        const plan=r.data.rooms
        if(plan)for(const floor of r.rooms){
          const level=floor.userData.roomStorey,bottom=plan.base+level*plan.rise
          floor.visible=Math.abs(cam.position.y-bottom-plan.rise/2)<plan.rise+9&&
            Math.hypot(cam.position.x-r.pos.x,cam.position.z-r.pos.z)<Math.max(...r.data.size)+48
        }
      }
      if (show === r.visible) continue
      if (show) group.add(r.model)
      else group.remove(r.model)
      r.visible = show; dirty.add(r.tile)
    }
    for (const tile of dirty) tile.refresh()
    if (dirty.size) viewer.renderer.shadowMap.needsUpdate = true
    for (const r of wanted) {
      if (loading >= (fastTravel ? 1 : 2)) break
      if (!r.pending && !r.model && now >= r.retryAfter) void fetchDetail(r)
    }
    const cached = records.filter(r => r.model && !r.visible).sort((a, b) => b.used - a.used)
    for (const r of cached.slice(8)) {
      r.model.traverse(m => { if (m.isMesh) m.material = normal.get(m) })
      releaseModel(r.model); r.model = null
    }
  }
  viewer.onSettledFrame(update)
  return {
    get loading() { return loading },
    setGrades(enabled) {
      gradeMode = enabled
      showGrades?.(enabled)
      for (const tile of tiles) tile.setGrades(enabled)
      for (const r of records) if (r.model) paint(r, enabled)
      viewer.invalidate()
    },
    pin(id) { pinned = id; viewer.invalidate() },
    pick(x, y) {
      ray.setFromCamera(new T.Vector2(x, y), viewer.camera)
      const candidates = []
      for (const tile of tiles) if (tile.mesh.visible) candidates.push(tile.mesh)
      for (const r of records) if (r.visible && ray.ray.intersectsSphere(r.sphere)) candidates.push(r.model)
      const hit = ray.intersectObjects(candidates, true)[0]
      if (!hit) return
      if (hit.object.userData.tile) {
        const index = hit.faceIndex * 3
        return hit.object.userData.tile.ranges.find(([end]) => end > index)?.[1]
      }
      return records.find(r => r.data.id === hit.object.userData.buildingId)?.data
    },
  }
}
