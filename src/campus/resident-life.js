import {activities} from './characters.js'
import {host,rider} from './street-day.js'

const interests={
  '乔禾':'sketch','陆舟':'read','林栀':'photo','方圆':'sketch','徐晴':'rest','叶冬':'read','唐弦':'look','沈墨':'sketch',
}
const outgoing=trait=>['健谈','热情','开朗','热心'].includes(trait)
const work={print:'bind',noodles:'service',grocery:'service'}
const company={sketch:'一起画速写',photo:'一起拍照',inspect:'一起看看车况',look:'一起看看周围',read:'一起翻笔记',wait:'一起等一会儿'}
const lines={
  sketch:'我想把这边的轮廓画完。你看楼檐下面那道影子。',photo:'等一下，刚好有人走进画面了。',
  read:'我在翻今天随手记的东西。',service:'我正把台面腾出来，等会儿方便接下一单。',bind:'这叠纸还差最后一道装订。',
  inspect:'我捏两下刹车，确认好了再走。',patrol:'我沿门口走一圈，看看进出的车。',checkTime:'我看一眼时间，和人约好了。',
  stretch:'刚跑完一段，拉拉肩膀再出发。',jog:'我在跑圈，今天打算跑得轻松一点。',
  wait:'我在这里等人，碰了头再走。',rest:'我在这儿歇会儿，等下接着走。',look:'我停下来看看周围。',
}
export function residentRoutine(a,{minutes,seconds,active,ending,finished},moving){
  const name=a.person.name
  if(active && (!ending||seconds<finished+23)){
    if(name===host)return Math.floor(seconds/6)%3===1?'photo':'wait'
    if(name===rider&&!moving)return seconds<8?'inspect':seconds<110?'checkTime':'wait'
  }
  if(moving)return a.kind==='cart'?'car':a.kind==='bike'?'bike':a.place==='field'?'jog':'walk'
  const phase=Math.floor(minutes/8+a.appearance)%4
  if(a.kind==='guard')return phase===1?'checkTime':'patrol'
  if(a.shop)return phase===2?'look':(work[a.shop.kind]??'service')
  if(a.stopActivity&&a.stopActivity!=='interest')return a.stopActivity
  if(a.kind==='cart')return 'wait'
  if(a.kind==='bike')return 'inspect'
  if(minutes>=675&&minutes<805&&['陆舟','徐晴'].includes(name))return 'eat'
  return a.person.interest??interests[name]??'look'
}
// Bus and bike stops are tied to fixed places on the loop. The route resumes from the
// same point after dwelling, regardless of the render frame rate.
export function stopOnRoute(elapsed,offset,perimeter,speed,dwell){
  const leg=perimeter/2,travel=leg/speed,cycle=travel+dwell
  const clock=elapsed+offset/speed,loops=Math.floor(clock/cycle),t=clock-loops*cycle
  return {distance:loops*leg+Math.min(travel,t)*speed,waiting:t>=travel}
}
export const companyLabel=kind=>company[kind]
export const activityLine=kind=>lines[kind]??('我刚才在'+(activities[kind]??'散步')+'。')

// A low-frequency decision. Characters turn towards each other, stop briefly, then resume
// their own route. Crowds outside the active view do not run pairwise perception checks.
export function shareObservation(world,from,to,story){
  if(!story)return
  const sighting=world.recall(from,story,'poster'),known=world.recall(to,story,'poster')
  if(!sighting||sighting.source==='heard'||known&&known.order>=sighting.order)return
  world.observe(to,{kind:'poster',subject:story,source:'heard',order:sighting.order,
    line:from.name+'刚才跟我说，'+sighting.line,occasion:'heard/'+sighting.occasion})
}
export function greetPassingResident(actors,world,now,visible,storyBusy,story){
  const free=a=>['student','clerk','guard'].includes(a.kind)&&a.collider.active&&!a.asleep&&!a.character.action&&
    !(a.socialAgain>now)&&!storyBusy(a)
  for(let i=0;i<actors.length;i++){
    const a=actors[i]
    if(!free(a))continue
    for(let j=i+1;j<actors.length;j++){
      const b=actors[j]
      if(!free(b)||!world.canReach(a.character,b.character,3.1)||!visible(a,b,3.1))continue
      if(!a.character.relationships[b.character.id]&&!b.character.relationships[a.character.id]){
        if(!(outgoing(a.person.trait)||outgoing(b.person.trait))||a.introductionAfter>now||b.introductionAfter>now)continue
        a.introductionAfter=b.introductionAfter=now+90000
        if(Math.random()>.10)continue
      }
      for(const [self,other] of [[a,b],[b,a]]){
        const familiar=!!self.character.relationships[other.character.id]
        world.act(self.character,'wave',{target:other.character,duration:2000})
        self.socialAgain=now+65000;self.companion=other;self.companyUntil=now+2000
        const line=familiar?'刚才又碰到了'+other.person.name+'，聊了两句。':'刚才路过时和'+other.person.name+'打了个招呼。'
        world.observe(self.character,{kind:'sighting',subject:other.character.id,line,weight:1})
      }
      shareObservation(world,a.character,b.character,story)
      shareObservation(world,b.character,a.character,story)
      return [a,b]
    }
  }
}
