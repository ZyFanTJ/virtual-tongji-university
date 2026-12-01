import {loadModel} from '../campus/assets.js'

let template
export function loadSedan(){
  template??=loadModel('vehicles/sedan-sports.glb').catch(error=>{template=null;throw error})
  return template.then(model=>model.clone(true))
}
