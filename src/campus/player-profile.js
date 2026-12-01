import {lookOf} from './appearance.js'
const key='jiading.player.name'
const pick=list=>list[Math.floor(Math.random()*list.length)]
function clean(s){return Array.from(String(s).normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/gu,'').trim()).slice(0,16).join('')}
let saved=''
try{saved=clean(localStorage.getItem(key)||'')}catch{}
export const randomName=()=>pick(['晴天','拂晓','微风','晚霞','星夜','薄荷'])+pick(['水獭','橘猫','松鼠','文鸟','白鹭','小鹿'])+String(Math.floor(Math.random()*1000)).padStart(3,'0')
export const hasSavedName=Boolean(saved)
export const profile={name:saved||randomName()}
try{profile.look=lookOf(JSON.parse(localStorage.getItem('jiading.look')))}catch{profile.look=lookOf()}
export function dress(value){
  profile.look=lookOf(value)
  try{localStorage.setItem('jiading.look',JSON.stringify(profile.look))}catch{}
  document.dispatchEvent(new Event('campusprofile'))
}
export function rename(value){
  const name=clean(value)
  if(!name)return false
  profile.name=name
  try{localStorage.setItem(key,name)}catch{}
  document.dispatchEvent(new Event('campusprofile'));return true
}
