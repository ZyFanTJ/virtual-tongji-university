import * as T from 'three'
import { assetURL, loadModel } from './assets.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const cellSize = 160
function distantTree() {
  const trunk = new T.CylinderGeometry(0.035, 0.065, 0.60, 3, 1, true).toNonIndexed()
  trunk.translate(0, 0.30, 0)
  // Match the radius, shoulder and height of the near broadleaf crowns.
  const crown = new T.IcosahedronGeometry(1)
  crown.scale(0.56, 0.45, 0.54).translate(0, 0.68, 0)
  for (const [geo, tint] of [[trunk, '#776b51'], [crown, '#68864c']]) {
    geo.deleteAttribute('uv')
    const color = new T.Color(tint)
    const colors = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i)
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
  }
  const tree = mergeGeometries([trunk, crown])
  trunk.dispose(); crown.dispose()
  return tree
}
async function readForest() {
  const response = await fetch(assetURL('trees.bin'))
  if (!response.ok) throw Error('植被分布 ' + response.status)
  return new Float32Array(await response.arrayBuffer())
}
export async function createForest(viewer) {
  const [prototypes, data] = await Promise.all([loadModel('trees.glb'), readForest()])
  const variants = prototypes.children.map(node => {
    const parts = []
    node.traverse(m => { if (m.isMesh) parts.push(m) })
    return parts
  })
  const transform = new T.Object3D(), matrix = new T.Matrix4()
  function compose(row) {
    const i = row * 8
    transform.position.fromArray(data, i)
    transform.scale.fromArray(data, i + 3)
    transform.rotation.y = data[i + 6]
    transform.updateMatrix()
    return transform.matrix
  }
  const cells = new Map(), all = new T.Group()
  all.name = '植被'
  const unit = distantTree()
  const farMat = viewer.displayMaterial(new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }))
  const crownBase=new T.Color('#68864c')
  const shades=variants.map(parts=>{
    const leaf=parts.find(p=>p.material.userData.overviewTint)?.material
    if(!leaf)return new T.Color(1,1,1)
    const c=new T.Color().fromArray(leaf.userData.overviewTint).multiply(leaf.color)
    return c.setRGB(c.r/crownBase.r,c.g/crownBase.g,c.b/crownBase.b)
  })
  for (let row = 0; row < data.length / 8; row++) {
    const x = Math.floor(data[row * 8] / cellSize), z = Math.floor(data[row * 8 + 2] / cellSize)
    const key = x + '/' + z
    if (!cells.has(key)) cells.set(key, { rows: [], near: null })
    cells.get(key).rows.push(row)
  }
  const local = new T.Group()
  const canopy = new T.Box3()
  const overview = new T.InstancedMesh(unit, farMat, data.length / 8)
  overview.instanceColor = new T.InstancedBufferAttribute(new Float32Array(overview.count * 3), 3)
  let offset = 0
  for (const cell of cells.values()) {
    const mesh = new T.InstancedMesh(unit, farMat, cell.rows.length)
    cell.rows.forEach((row, i) => {
      mesh.setMatrixAt(i, compose(row))
      const variant = data[row * 8 + 7]
      mesh.setColorAt(i, shades[variant])
    })
    mesh.computeBoundingBox()
    canopy.union(mesh.boundingBox)
    overview.instanceMatrix.array.set(mesh.instanceMatrix.array, offset * 16)
    overview.instanceColor.array.set(mesh.instanceColor.array, offset * 3)
    offset += mesh.count
    cell.far = mesh; local.add(mesh)
  }
  overview.boundingSphere = canopy.getBoundingSphere(new T.Sphere())
  overview.visible = false
  all.add(overview, local)
  function detailed(rows, shadow) {
    const group = new T.Group(), buckets = variants.map(() => [])
    for (const row of rows) buckets[data[row * 8 + 7]].push(row)
    buckets.forEach((bucket, id) => {
      if (!bucket.length) return
      for (const part of variants[id]) {
        const mesh = new T.InstancedMesh(part.geometry, shadow ? viewer.displayMaterial(part.material) : part.material, bucket.length)
        mesh.name = 'tree_' + id + '_' + part.material.name
        bucket.forEach((row, i) => mesh.setMatrixAt(i, matrix.copy(compose(row)).multiply(part.matrixWorld)))
        mesh.castShadow = shadow; mesh.computeBoundingSphere(); group.add(mesh)
      }
    })
    return group
  }
  viewer.scene.add(all)
  viewer.onSettledFrame(() => {
    if (!all.visible) return
    const eye = viewer.camera.position
    const aboveCanopy = eye.y - canopy.max.y > (overview.visible ? 350 : 420)
    if (aboveCanopy !== overview.visible) {
      overview.visible = aboveCanopy
      local.visible = !aboveCanopy
      viewer.renderer.shadowMap.needsUpdate = true
    }
    if (aboveCanopy) return
    for (const cell of cells.values()) {
      const distance = cell.far.boundingBox.distanceToPoint(eye)
      const near = distance < (cell.near?.visible ? 145 : 115)
      if (near && !cell.near) {
        cell.near = detailed(cell.rows, true); local.add(cell.near)
      }
      if (cell.far.visible === near) viewer.renderer.shadowMap.needsUpdate = true
      cell.far.visible = !near
      if (cell.near) {
        cell.near.visible = near
        if (distance > 350) {
          local.remove(cell.near)
          for (const mesh of cell.near.children) mesh.dispose()
          cell.near = null
        }
      }
    }
  })
  viewer.invalidate(true)
  return {
    setVisible(enabled) { all.visible = enabled; viewer.invalidate(true) },
    exportInstances: () => detailed(Array.from({ length: data.length / 8 }, (_, i) => i), false),
  }
}
