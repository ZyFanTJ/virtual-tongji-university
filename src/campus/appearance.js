export const choices={
  build:['标准','纤长','健壮'],skin:['暖瓷','麦色','深棕','浅桃'],hair:['短碎发','齐肩发','高马尾','银色短发','卷发'],
  suit:['青灰卫衣','海军蓝校队服','实验白大褂','橙色志愿马甲','复古摄影工装','鎏金礼服','星夜长袍','霓虹骑行服'],
  accessory:['无','帆布书包','圆框眼镜','挎肩相机','棒球帽','星冠','晶光蝶翼','耳机'],
  aura:['无','流萤','紫晶星屑','金色星环','冰蓝极光']
}
export const defaultLook={build:0,skin:0,hair:0,suit:0,accessory:1,aura:0}
export const outfits=[
  ['校园漫游',{}],['校队队员',{build:2,skin:1,suit:1,accessory:4}],['实验室研究员',{suit:2,hair:2,accessory:2}],
  ['迎新志愿者',{suit:3,hair:1,accessory:4}],['街头摄影师',{skin:2,suit:4,accessory:3}],
  ['星夜舞者',{build:1,suit:6,hair:3,accessory:6,aura:2}],['金辉司仪',{suit:5,hair:4,accessory:5,aura:3}],
  ['极光骑手',{suit:7,hair:3,accessory:7,aura:4}]
]
export function lookOf(raw={}){
  return Object.fromEntries(Object.keys(choices).map(k=>[k,Number.isInteger(raw?.[k])&&raw[k]>=0&&raw[k]<choices[k].length?raw[k]:defaultLook[k]]))
}
export function lookKey(look){return Object.keys(choices).map(k=>look[k]).join('.')}
