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
  // A short filtered noise burst follows each bite; the last swallow falls in pitch.
  let crunch
  function foodSound(swallow){
    if(ctx?.state!=='running'||!movement.volume)return
    const now=ctx.currentTime,gain=ctx.createGain()
    const source=swallow?ctx.createOscillator():ctx.createBufferSource()
    let filter
    if(swallow){
      source.type='sine';source.frequency.setValueAtTime(250,now)
      source.frequency.exponentialRampToValueAtTime(86,now+.15)
      source.connect(gain)
    }else{
      if(!crunch){
        crunch=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.14),ctx.sampleRate)
        const samples=crunch.getChannelData(0)
        for(let i=0;i<samples.length;i++)samples[i]=(Math.random()*2-1)*(.32+.68*Math.abs(Math.sin(i*.0017)))
      }
      source.buffer=crunch;source.playbackRate.value=.9+Math.random()*.16
      filter=ctx.createBiquadFilter();filter.type='bandpass'
      filter.frequency.setValueAtTime(1650+Math.random()*550,now)
      filter.frequency.exponentialRampToValueAtTime(630,now+.11)
      source.connect(filter);filter.connect(gain)
    }
    const duration=swallow?.17:.13
    gain.gain.setValueAtTime(.0001,now)
    gain.gain.exponentialRampToValueAtTime((swallow?.12:.48)*movement.volume+.0001,now+.009)
    gain.gain.exponentialRampToValueAtTime(.0001,now+duration)
    gain.connect(ctx.destination);source.start(now);source.stop(now+duration+.01)
    source.onended=()=>{source.disconnect();filter?.disconnect();gain.disconnect()}
  }
  document.addEventListener('campusbite',()=>foodSound(false))
  document.addEventListener('campusswallow',()=>foodSound(true))
  const themes={print:[64,71,76,73],grocery:[67,71,74,79,76],noodles:[62,66,69,73,69],bell:[89,96]}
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
