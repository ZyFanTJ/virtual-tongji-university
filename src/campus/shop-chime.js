import {movement} from '../ui/movement-settings.js'

// Unlock audio on the first player gesture. Play once on an outside-to-inside
// crossing, never for camera flyovers or for someone waiting in the doorway.
export function shopChime(){
  let ctx
  function unlock(){
    if(!movement.volume)return
    const Audio=window.AudioContext??window.webkitAudioContext
    if(!Audio)return
    try{ctx??=new Audio();if(ctx.state==='suspended')void ctx.resume().catch(()=>{})}catch{}
  }
  document.addEventListener('pointerdown',unlock,{passive:true})
  document.addEventListener('keydown',unlock)
  const themes={print:[64,71,76,73],grocery:[67,71,74,79,76],noodles:[62,66,69,73,69]}
  return kind=>{
    if(!ctx||ctx.state!=='running'||!movement.volume)return
    const now=ctx.currentTime
    themes[kind].forEach((note,i)=>{
      const osc=ctx.createOscillator(),gain=ctx.createGain(),start=now+.16*i
      osc.type='sine';osc.frequency.value=440*2**((note-69)/12)
      gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(.12*movement.volume+.0001,start+.018)
      gain.gain.exponentialRampToValueAtTime(.0001,start+.47)
      osc.connect(gain);gain.connect(ctx.destination);osc.start(start);osc.stop(start+.5)
      osc.onended=()=>{gain.disconnect();osc.disconnect()}
    })
  }
}
