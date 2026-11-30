import { BoxGeometry, BufferAttribute, Color, Group, Mesh, MeshLambertMaterial, TorusGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { figure } from './figure.js'

export const activities=[
  {id:'walk',label:'步行',icon:'🥾'},
  {id:'bike',label:'骑车',icon:'🚲'},
  {id:'meal',label:'用餐',icon:'🍱'},
]
function coloredPart(geo,color) {
  const values=new Float32Array(geo.attributes.position.count*3)
  for(let i=0;i<values.length;i+=3)color.toArray(values,i)
  return geo.setAttribute('color',new BufferAttribute(values,3))
}
export function playerGear(scene,camera){
  const material=new MeshLambertMaterial({vertexColors:true})
  const rider=[],cycle=[]
  for(const p of figure('bike',0)){
    const geometry=p.wheel?new TorusGeometry(1,.095,4,12).rotateY(Math.PI/2):new BoxGeometry()
    geometry.scale(p.w,p.h,p.d).rotateX(p.tilt).translate(p.x,p.y,p.z)
    ;(p.vehicle?cycle:rider).push(coloredPart(geometry,p.color))
  }
  const ride=new Group(),body=new Mesh(mergeGeometries(rider),material)
  ride.add(body,new Mesh(mergeGeometries(cycle),material));scene.add(ride)
  const trayParts=[]
  for(const [x,y,z,w,h,d,color] of [
    [0,0,0,.28,.06,.19,0x87573c],[-.057,.046,0,.137,.045,.16,0xf5e5c3],
    [.078,.048,.04,.075,.04,.06,0xb96c35],[.076,.055,-.036,.086,.05,.063,0x6e904d],
    [.088,.089,0,.009,.009,.24,0xd5ae77],[.111,.089,0,.009,.009,.24,0xd5ae77],
  ])trayParts.push(coloredPart(new BoxGeometry(w,h,d).translate(x,y,z),new Color(color)))
  const tray=new Mesh(mergeGeometries(trayParts),material)
  const hand=tray.clone()
  scene.add(camera,tray);camera.add(hand)
  function hide(){ride.visible=tray.visible=hand.visible=false}
  hide()
  return {hide,pose(feet,yaw,third,riding,eating,progress){
    ride.visible=riding;body.visible=third
    if(riding){ride.position.copy(feet);ride.rotation.y=yaw+Math.PI}
    hand.visible=eating&&!third;tray.visible=eating&&third
    if(eating){
      const lift=Math.sin(progress*Math.PI*3)**2
      hand.position.set(.23-lift*.06,-.23+lift*.10,-.42+lift*.075);hand.rotation.x=.12+lift*.13
      tray.position.set(feet.x-.2*Math.sin(yaw),feet.y+1.04+lift*.25,feet.z-.2*Math.cos(yaw))
      tray.rotation.y=yaw
    }
  }}
}
