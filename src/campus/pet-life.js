const responses={
  pet:['橘猫眯起眼睛，用脸颊蹭了蹭你的手。','小黄狗把头凑过来，尾巴摇了起来。'],
  play:['橘猫压低身子，扑向滚动的小球。','小黄狗追着小球扑了两步。'],
  feed:['橘猫低下头，嚼起碗里的猫粮。','小黄狗嗅了嗅碗，低头吃起狗粮。'],
}
export function meetPet(world,player,animal,kind,cat){
  const now=world.date(),needs=animal.needs
  if(!Object.hasOwn(responses,kind)||!world.canReach(player,animal,2.8))return '它已经走开了。'
  if(world.current(animal)!==animal.routine&&animal.action)return '它还在忙着呢，等它一会儿。'
  if(kind==='feed'&&now<(needs.fullUntil??0)){
    world.act(animal,'sniff');return '它凑过来闻了闻，又把头转开了。刚才那份已经吃饱了。'
  }
  if(kind==='play'&&now<(needs.restUntil??0)){
    world.act(animal,'rest');return '它趴下来喘口气，把球留在了爪子旁。'
  }
  if(!world.act(player,kind,{target:animal,range:2.8}))return '等手里的事做完，再陪它一会儿。'
  const reaction={feed:'eat',play:'chase',pet:'nuzzle'}[kind]
  world.act(animal,reaction,{target:player,range:2.8,duration:2600})
  if(kind==='feed')needs.fullUntil=now+6*60000
  if(kind==='play'){
    needs.rounds=now-(needs.lastPlay??0)>90000?1:(needs.rounds??0)+1;needs.lastPlay=now
    if(needs.rounds>=2){needs.restUntil=now+60000;needs.rounds=0}
  }
  const line=responses[kind][cat?0:1]
  world.observe(animal,{kind,subject:player.id,line,weight:1})
  world.observe(player,{kind,subject:animal.id,line})
  return line
}
