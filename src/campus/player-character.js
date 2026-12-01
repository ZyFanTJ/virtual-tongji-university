import {personalGestures} from './characters.js'

export function bindPlayerCharacter(world,viewer,profile){
  const player=world.register({id:'player',name:profile.name,role:'校园访客',controller:'player'})
  player.position=viewer.explorer.position
  document.addEventListener('campusprofile',()=>{player.name=profile.name})
  let shown=null
  viewer.onAnimationFrame(()=>{
    const state=viewer.explorer.networkState()
    const social=state?.doing
    world.routine(player,['wave','shake','dance'].includes(social)?social:state?.action??'idle')
    if(state?.gait>.32 && player.action?.priority===1)world.stop(player,player.action.kind)
    world.current(player)
    if(player.action!==shown){
      if(player.action&&personalGestures.includes(player.action.kind)){
        viewer.explorer.playGesture({kind:player.action.kind,start:performance.now(),end:player.action.until})
      }
      shown=player.action
    }
    return !!player.action&&Number.isFinite(player.action.until)
  })
  return player
}
