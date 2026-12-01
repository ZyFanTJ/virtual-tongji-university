export const commands={
  KeyW:'向前',KeyS:'向后',KeyA:'向左',KeyD:'向右',ShiftLeft:'快跑 / 飞行下降',
  AltLeft:'按住飞行',Space:'跳跃 / 飞行上升 / 刹车',Tab:'全览地图',KeyV:'切换人称',KeyM:'局部俯瞰',
  KeyH:'玩家互动',KeyT:'聊天频道',KeyR:'停车加油',KeyB:'自行车铃',KeyG:'拾取、交付或放下物品',KeyP:'拍照',
  KeyE:'建筑互动',KeyF:'与玩家、NPC、车辆、门和开关互动',Digit1:'步行',Digit2:'自行车',Digit3:'餐盒',Digit4:'呼叫汽车',
}
const storage='jiading.keys.v1', defaults=Object.fromEntries(Object.keys(commands).map(k=>[k,k]))
export const bindings={...defaults}
function validBinding(action,code){
  if(!allowed(code))return false
  return !['ShiftLeft','ControlLeft','AltLeft'].includes(code)||['ShiftLeft','AltLeft'].includes(action)
}
function family(code){return code.replace(/^(Alt|Shift|Control)Right$/,'$1Left')}
function allowed(code){return /^(Key[A-Z]|Digit[0-9]|ShiftLeft|ControlLeft|AltLeft|Tab|Space|Backquote|Minus|Equal|BracketLeft|BracketRight|Comma|Period|Slash|Semicolon|Quote)$/.test(code)}
try{
  const stored=JSON.parse(localStorage.getItem(storage))
  const used=new Set()
  for(const action of Object.keys(commands)){
    const code=stored?.[action]
    if(typeof code==='string'&&validBinding(action,code)&&!used.has(code)){bindings[action]=code;used.add(code)}
    else delete bindings[action]
  }
  for(const action of Object.keys(commands).filter(action=>!bindings[action])){
    const free=[action,...'BGPQRXYJKLNTUZHIOC'.split('').map(letter=>'Key'+letter)]
      .find(code=>!used.has(code)&&(code===action||!Object.hasOwn(commands,code)))
    if(free){bindings[action]=free;used.add(free)}
  }
}catch{}
export function command(code){code=family(code);return Object.keys(bindings).find(k=>bindings[k]===code)??(Object.hasOwn(commands,code)?'':code)}
export function keyName(key){
  const code=bindings[key]
  return ({Space:'空格',AltLeft:'Alt',ControlLeft:'Ctrl',ShiftLeft:'Shift',Backquote:'`',Minus:'−',Equal:'=',BracketLeft:'[',BracketRight:']',Comma:',',Period:'.',Slash:'/',Semicolon:';',Quote:"'"})[code]??code.replace(/^(Key|Digit)/,'')
}
export function heldModifier(event,key){const m={AltLeft:'altKey',ControlLeft:'ctrlKey',ShiftLeft:'shiftKey'}[bindings[key]];return m?event[m]:undefined}
export function rebind(key,code){
  code=family(code)
  if(!allowed(code))return '请选择字母、数字、标点或修饰键'
  if(!validBinding(key,code))return 'Alt、Ctrl 和 Shift 可绑定为飞行或加速键'
  if(Object.keys(bindings).some(k=>k!==key&&bindings[k]===code))return '这个按键已用于其他操作'
  bindings[key]=code;save();return ''
}
function save(){try{localStorage.setItem(storage,JSON.stringify(bindings))}catch{}document.dispatchEvent(new Event('campuskeys'))}
export function resetKeys(){Object.assign(bindings,defaults);save()}
export const editing=e=>Boolean(e.target.closest?.('input,textarea,select,[contenteditable=true]'))
