const residents={
 student:[
 ['乔禾','建筑系学生','细致','下课会绕去看店门口的光影。','大一速写本的第一页，我画的就是仰望星空的天井。'],
 ['陆舟','机械系学生','爽快','食堂人少的时候，我喜欢最后一个去打饭。','以前修模型车总跑偏，后来才知道是车架歪了半毫米。'],
 ['林栀','摄影社成员','安静','每天走同一段路，看看树影换了什么位置。','刚入社时没相机，第一组校园照片都是用手机拍的。'],
 ['方圆','材料系学生','健谈','我习惯把当天的实验现象画在便签上。','之前把一张晶体照片寄回家，我妈以为那是窗花。'],
 ['徐晴','湖边的晨跑者','开朗','我绕湖一圈才肯买早饭。','第一次跑五公里时，同宿舍的人骑车陪了我一路。'],
 ['叶冬','图书馆志愿者','耐心','还书之前会检查里面有没有人忘了书签。','上学期捡到一张写满公式的车票，失主找了我三天。'],
 ['唐弦','校乐队键盘手','随和','走路时老在心里数四拍。','我们的第一场演出只有十来个观众，有人从头听到尾。'],
 ['沈墨','设计课助教','慢热','包里常年装着两支削好的铅笔。','我最早给同学改图，只敢在透明纸上描。']],
 bike:[
 ['江澈','骑行社领骑','利落','出发前一定捏两下刹车。','我刚来嘉定时也迷路，后来自己骑出了一张小地图。'],
 ['陶然','宿舍修车志愿者','热心','听链条的声音就知道该不该上油。','工具包是上一届学长留下来的，扳手上还有他的刻字。'],
 ['许音','广播站编辑','健谈','我喜欢骑慢点，收集校园里的声音。','第一段广播间奏，就是我录下来的自行车铃。'],
 ['温野','羽毛球队队员','直爽','没课就骑车去球场占场地。','车筐里的球拍套旧得发白，还是高中校队发的。'],
 ['周禾','生态观察员','温和','过桥时总会停下来看看水鸟。','我的校园鸟类笔记从一只灰喜鹊开始。'],
 ['苏芒','研究生','好奇','我常绕远一点，换个角度想实验的问题。','第一篇组会报告，是我在这条路上背熟的。'],
 ['程砚','模型社成员','谨慎','载模型时我连小坎都绕开。','有次风吹走了机翼，幸好被路过的同学接住。'],
 ['顾青','校报学生记者','敏锐','车前包里永远有一支录音笔。','我第一次采访的是食堂师傅，他比我还紧张。']],
 cart:[
 ['陈师傅','校园车司机','沉稳','到路口先看两眼后视镜。','刚开校园车的时候，我用小本子记每一个弯。'],
 ['邱姐','校园车司机','爽朗','最喜欢第一班车，空气特别清。','每年开学，总有新同学把行李箱落在站牌旁边。'],
 ['高师傅','校园车司机','细心','下车之前总提醒最后一排看看座位。','我曾沿原路开回去，给一个学生送丢下的画筒。'],
 ['罗师傅','校园车司机','幽默','我认得不少人，是靠他们的早餐袋。','有个学生连续四年坐我的车，毕业那天专程来合影。'],
 ['严姐','校园车司机','干练','收班前要把每排座椅擦一遍。','当初学这条线路，我走路把它走了一遍。'],
 ['孟师傅','校园车司机','随和','天气好就提早到车库看看轮胎。','我最喜欢接运动会散场那一班，车上总是很热闹。']],
 guard:[['周师傅','校门保安','随和','我在校名石旁值班。来，地图上指给你看。','以前新生报到，我在这儿帮人指了一整天的路。']],
 clerk:[
 ['薛宁','打印店店员','认真','装订前，我会把书脊在台面上轻轻磕齐。','最厚的一本毕业设计分了上下册，学生后来送了我一本。'],
 ['秦阿姨','便利店店员','热情','常卖的点心，我都摆在伸手够得到的那一层。','刚开张时总记不住价签，现在连谁爱哪种口味都记得。'],
 ['阿岳','面馆师傅','爽快','我下第一碗面前，自己先尝一口汤。','以前是跟着舅舅学压面，练了半个月才切得一般宽。'],
   ['小夏','全家店员','细心','换班前，我会把冷柜里的牛奶按日期排好。','来这里上班以后，我认得好几个每天早课前来买饭团的同学。']],
}
const key='jiading.residents.v1'
let memory={}
try{memory=JSON.parse(localStorage.getItem(key))||{}}catch{}
export function resident(kind,index,place){
  const [name,role,trait,habit,past]=residents[kind][index]
  const id=kind+'-'+name
  const old=memory[id]??{}
  return {id,name,role,trait,habit,past,place,visits:Number(old.visits)||0,topics:{...old.topics},
    history:Array.isArray(old.history)?old.history.slice(-10):[]}
}
function remember(person,topic,line,minutes){
  person.topics[topic]=(person.topics[topic]??0)+1
  person.history.push({topic,line,minutes})
  person.history=person.history.slice(-10)
  memory[person.id]={visits:person.visits,topics:person.topics,history:person.history}
  try{localStorage.setItem(key,JSON.stringify(memory))}catch{}
  return line
}
function localReply(person,topic,context){
  const hour=Math.floor(context.minutes/60)
  const time=hour<5?'这么晚还在校园里呀':hour<10?'早啊':hour<14?'中午好':hour<18?'下午好':'晚上好'
  const count=person.topics[topic]??0
  let line
  if(topic==='hello'){
    const lastTopic=person.history.at(-1)?.topic
    if(context.favor)line=time+'！'+context.favor
    else if(!person.visits)line=time+'。'+(context.shop?context.greeting:person.habit)
    else if(lastTopic==='past')line=time+'，上次和你说起以前的事，回来还想了一阵。'
    else if(lastTopic==='nearby' && context.shop)line='又来了！上次给你介绍的还合意吗？'
    else line=person.visits%2===1?time+'，又见面了。'+context.greeting:'又是你呀。'+person.habit
  }else if(topic==='poster'){
    line=context.witnessed
  }else if(topic==='life'){
    line=[context.greeting,(hour>=18?'天色暗下来了。':'今天还挺顺利。')+person.habit,person.past][count%3]
  }else if(topic==='past'){
    line=count%2===0?person.past:'你还记得我说的那件事？说起来，'+person.habit
  }else line=context.nearby
  return line
}
// An optional asynchronous controller receives the resident's own memories and
// current observation. Only the game applies effects such as handing out food.
export async function respond(person,topic,context,controller,signal){
  let line=localReply(person,topic,context)
  if(controller){
    try{
      const reply=await controller({resident:structuredClone(person),topic,world:context},signal)
      if(typeof reply==='string' && reply.trim())line=reply.trim()
    }catch{ /* Local dialogue remains available while the controller is offline. */ }
  }
  if(signal.aborted)return
  if(topic==='hello')person.visits++
  return remember(person,topic,line,context.minutes)
}
export function portrait(canvas,index){
  const ctx=canvas.getContext('2d')
  canvas.width=canvas.height=16
  const block=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  block(0,0,16,16,'#34453c')
  block(2,13,12,3,['#546f83','#bb805a','#65846c','#827095','#b39455'][index%5])
  block(6,11,4,3,'#bb9275')
  block(4,4,8,8,['#d9ae8c','#c99c7c','#dfb99d'][index%3])
  block(3,3,10,3,'#433b35');block(4,6,2,2,'#44382f')
  block(6,8,1,1,'#373334');block(10,8,1,1,'#373334');block(8,10,2,1,'#ac745d')
}
