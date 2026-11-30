import { Group, Scene } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { downloadBlob, loadModel, releaseModel } from './assets.js'

export async function exportCampus(catalog, ground, forest) {
  const scene = new Scene()
  scene.name = '同济大学嘉定校区'
  const { buildings, ...metadata } = catalog
  scene.userData = metadata
  scene.add(ground.clone())
  const vegetation = forest.exportInstances()
  vegetation.name = '植被'
  scene.add(vegetation)
  const group = new Group()
  group.name = '建筑'
  scene.add(group)
  const loaded = []
  try {
    // Export from the authoritative models, independent of the current view and LOD.
    for (const building of buildings) {
      const model = await loadModel(building.model)
      loaded.push(model)
      model.position.fromArray(building.position)
      model.name = building.name
      model.userData = { ...building }
      group.add(model)
    }
    const bytes = await new GLTFExporter().parseAsync(scene, { binary: true })
    downloadBlob(new Blob([bytes], { type: 'model/gltf-binary' }), 'Jiading-Campus.glb')
  } finally {
    for (const model of loaded) releaseModel(model)
    for (const mesh of vegetation.children) mesh.dispose()
  }
}
