import {assetURL} from './assets.js'
import {movement} from '../ui/movement-settings.js'

export function campusAudio(viewer){
  const music=new Audio();music.loop=true;music.preload='none'
  music.src=assetURL('audio/campus-music.ogg')
  const clips={campusshutter:['switch-006',.95],campusdooropen:['dooropen-1',.72],campusdoorclose:['doorclose-2',.72],campusswitch:['switch-006',.58],
    campusimpact:['impactsoft-medium-002',.92],campusfootstep:['footstep-concrete-003',.40]}
  let unlocked=false,ctx,engine,gain,filter
  const pools=new Map()
  for(const [event,[name,volume]] of Object.entries(clips)){
    document.addEventListener(event,()=>{
      if(!unlocked||document.hidden||!movement.volume)return
      const pool=pools.get(name)??[]
      let clip=pool.find(a=>a.paused||a.ended)
      if(!clip&&pool.length<3){clip=new Audio(assetURL('audio/'+name+'.ogg'));pool.push(clip);pools.set(name,pool)}
      if(!clip)return
      clip.volume=movement.volume*volume;clip.currentTime=0
      if(event==='campusfootstep')clip.playbackRate=.92+Math.random()*.16
      clip.play().catch(()=>{})
    })
  }
  function sync(){
    music.volume=movement.music*.72
    if(unlocked&&!document.hidden&&movement.music>0){if(music.paused)music.play().catch(()=>{})}
    else music.pause()
    if(document.hidden&&ctx)ctx.suspend().catch(()=>{})
  }
  function unlock(){unlocked=true;sync();if(ctx?.state==='suspended')ctx.resume().catch(()=>{})}
  document.addEventListener('pointerdown',unlock,{passive:true})
  document.addEventListener('keydown',unlock,{passive:true})
  document.addEventListener('visibilitychange',sync);document.addEventListener('campusvolume',sync)
  window.addEventListener('pagehide',()=>{music.pause();ctx?.suspend().catch(()=>{})})
  // Only one filtered voice, driven by measured engine speed.
  viewer.onFrame(()=>{
    const dash=viewer.explorer.instruments,active=unlocked&&dash?.kind==='car'&&movement.volume&&!document.hidden
    if(active&&!ctx&&typeof AudioContext==='function'){
      ctx=new AudioContext();engine=ctx.createOscillator();engine.type='sawtooth';gain=ctx.createGain()
      gain.gain.value=0;filter=ctx.createBiquadFilter();filter.type='lowpass';filter.Q.value=.55
      engine.connect(filter).connect(gain).connect(ctx.destination);engine.start()
    }
    if(!ctx)return
    gain.gain.setTargetAtTime(active ? .035*movement.volume : 0,ctx.currentTime,.08)
    if(active){engine.frequency.setTargetAtTime(24+dash.rpm/64,ctx.currentTime,.09);filter.frequency.setTargetAtTime(95+dash.rpm*.037,ctx.currentTime,.12)}
  })
}

