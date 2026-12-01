export const weatherNames={clear:'晴天',cloudy:'阴天',fog:'雾天',rain:'雨天'}
export const realClock=()=>({mode:'real',rate:1})
const minuteMs=60000, dayMs=86400000, shanghaiOffset=480*minuteMs

export function worldTimestamp(clock,now=Date.now()){
  if(clock.mode==='real')return now
  // Earlier snapshots store only the Shanghai minute on the day of the anchor.
  const midnight=Math.floor((clock.since+shanghaiOffset)/dayMs)*dayMs-shanghaiOffset
  return (clock.instant??(midnight+clock.minute*minuteMs))+(now-clock.since)*clock.rate
}
export function customClock(instant,rate,since){
  return {mode:'custom',instant,minute:worldMinutes(realClock(),instant),rate,since}
}
export function worldMinutes(clock,now=Date.now()){
  const time=worldTimestamp(clock,now)+shanghaiOffset
  return ((time%dayMs)+dayMs)%dayMs/minuteMs
}
export function shanghaiInput(instant){
  return new Date(instant+shanghaiOffset).toISOString().slice(0,16)
}
export function parseShanghaiInput(value){
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value))return NaN
  const time=Date.parse(value+':00+08:00')
  return Number.isFinite(time)&&shanghaiInput(time)===value?time:NaN
}
export function clockLabel(minutes){
  const m=Math.floor(minutes)
  return [Math.floor(m/60),m%60].map(v=>String(v).padStart(2,'0')).join(':')
}
