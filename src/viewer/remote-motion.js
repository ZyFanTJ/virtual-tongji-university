import {Vector3} from 'three'

// Render between confirmed poses. A late car/bike packet can coast briefly,
// then holds position until the next authoritative update.
export function remoteMotion(root) {
  const from=new Vector3(),to=new Vector3(),velocity=new Vector3()
  let latest,stamp,arrived=0,span=85,yaw=0,turn=0,turnRate=0,coast=0
  function sample(now) {
    const age=Math.max(0,now-arrived),t=Math.min(1,age/span)
    const ahead=Math.min(coast,Math.max(0,age-span))
    root.position.lerpVectors(from,to,t).addScaledVector(velocity,ahead)
    root.rotation.y=yaw+turn*t+turnRate*ahead
    return age<span+coast
  }
  function update(state,now) {
    if(latest)sample(now)
    const time=Number.isFinite(state.stamp)?state.stamp:now
    const gap=time-stamp
    const snap=!latest||root.position.distanceToSquared(state)>22**2||
      latest.vehicle!==state.vehicle||((latest.action==='car')!==(state.action==='car'))
    velocity.set(0,0,0)
    turnRate=coast=0
    if(!snap&&gap>=25&&gap<=400&&(state.action==='car'||state.action==='bike')&&
        latest.action===state.action&&state.gait>.1) {
      velocity.set(state.x-latest.x,state.y-latest.y,state.z-latest.z).divideScalar(gap)
      // Do not extrapolate jumps between spawns or a stationary rider rotating in place.
      const speed=velocity.length()
      if(speed>0 && speed<=.065){
        const delta=state.yaw-latest.yaw
        turnRate=Math.max(-.003,Math.min(.003,Math.atan2(Math.sin(delta),Math.cos(delta))/gap))
        coast=Math.min(140,2/speed)
      }else velocity.set(0,0,0)
    }
    to.set(state.x,state.y,state.z)
    from.copy(snap?to:root.position)
    yaw=snap?state.yaw:root.rotation.y
    turn=Math.atan2(Math.sin(state.yaw-yaw),Math.cos(state.yaw-yaw))
    span=snap?1:Math.min(140,Math.max(65,Number.isFinite(gap)?gap:85))
    latest=state;stamp=time;arrived=now
    sample(now)
  }
  return {update,sample}
}
