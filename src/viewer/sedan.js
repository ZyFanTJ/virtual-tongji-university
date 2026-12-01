import {loadModel} from '../campus/assets.js'
import {fadeNearCamera} from './near-camera-fade.js'

let template
export function loadSedan(){
  template??=loadModel('vehicles/sedan-sports.glb').then(model=>{
    const materials=new Set()
    model.traverse(node=>{if(node.isMesh)for(const material of [].concat(node.material))materials.add(material)})
    for(const material of materials)fadeNearCamera(material)
    return model
  }).catch(error=>{template=null;throw error})
  return template.then(model=>model.clone(true))
}
