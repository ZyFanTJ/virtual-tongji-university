import {Color, MathUtils, Vector3} from 'three'
import {skyAt,skyConditions} from './astronomy.js'
import {campusSky} from './sky-renderer.js'
import {worldMinutes,worldTimestamp,clockLabel,realClock} from './world-settings.js'

export const outdoorTint={value:new Color(1,1,1)}
export const solarDirection={value:new Vector3()}
export const localLamp={value:new Vector3(0,-500,0)}, lampStrength={value:0}
export function worldTime(scene,sun,hemi,renderer,invalidate){
  let clock=realClock(),offset=0,weather='clear',preview=null,sky,conditions,lastWorldMinute
  const fogColor=new Color('#84999f')
  const current=()=>worldMinutes(clock,Date.now()+offset)
  const instant=()=>worldTimestamp(clock,Date.now()+offset)
  const direction=solarDirection.value,top=new Color(),horizon=new Color()
  const paintSky=campusSky(scene,top,horizon,direction)
  let night=false
  function apply(time){
    sky=skyAt(time);conditions=skyConditions(sky,weather)
    direction.copy(sky.sun.direction)
    const alt=direction.y,day=MathUtils.smoothstep(alt,-.18,.26)
    const dusk=(1-Math.min(1,Math.abs(alt)/.42))*day
    top.set('#101a30').lerp(new Color('#74a9d1'),day).lerp(new Color('#888bb8'),dusk)
    horizon.set('#26324b').lerp(new Color('#e0e8e5'),day).lerp(new Color('#f4ab80'),dusk*.95)
    const cloud=({clear:0,cloudy:.55,rain:.77,fog:.66})[weather]??0
    fogColor.set(day<.25?'#293849':'#9caaae')
    top.lerp(fogColor,cloud);horizon.lerp(fogColor,cloud)
    scene.fog.density=({clear:.000185,cloudy:.00036,rain:.0019,fog:.0055})[weather]
    paintSky(sky,conditions)
    scene.background.copy(horizon);scene.fog.color.copy(horizon)
    sun.color.set('#fff0dc').lerp(new Color('#ffac70'),dusk)
    sun.intensity=day*(.9+1.5*Math.max(0,alt))*(1-cloud)
    hemi.intensity=.37+1.05*day;hemi.color.set('#8caae8').lerp(new Color('#f2f5f4'),day)
    hemi.groundColor.set('#495268').lerp(new Color('#a9afa1'),day)
    scene.environmentIntensity=.07+.45*day
    outdoorTint.value.set('#637ba6').lerp(new Color('#ffffff'),day).lerp(new Color('#efc5ad'),dusk*.55)
    sun.position.copy(sun.target.position).addScaledVector(direction,3900)
    renderer.shadowMap.needsUpdate=true;night=alt<.13
    document.body.classList.toggle('campusNight',night)
    invalidate()
  }
  function update(force=false){
    const world=instant(),time=preview??world,worldMinute=Math.floor(world/60000)
    const step=clock.rate>1?10000:60000
    if(force||!sky||Math.floor(time/step)!==Math.floor(sky.instant/step))apply(time)
    if(force||worldMinute!==lastWorldMinute){
      lastWorldMinute=worldMinute;document.dispatchEvent(new Event('campustime'))
    }
  }
  setInterval(()=>{if(!document.hidden)update()},250)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)update(true)})
  update(true)
  return {direction,get night(){return night},get minutes(){return Math.floor(current())},get rate(){return clock.rate},
    get preciseMinutes(){return current()},get mode(){return clock.mode},get weather(){return weather},
    get instant(){return instant()},get sky(){return sky},get conditions(){return conditions},get preview(){return preview},
    observe(time){if(time===null||Number.isFinite(time)){preview=time;update(true)}},
    label(){return clockLabel(current())},
    sync(settings){
      clock=settings.clock;weather=settings.weather;offset=settings.serverTime-Date.now()
      update(true)
    }}
}
