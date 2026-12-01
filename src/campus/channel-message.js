export const channels={campus:'校园',nearby:'附近 · 45 m',cycling:'骑行社'}
export function validMessage(m){
  return m&&Object.hasOwn(channels,m.channel)&&['player','npc'].includes(m.role)&&
    typeof m.id==='string'&&m.id.length<=90&&typeof m.sender==='string'&&m.sender.length>0&&m.sender.length<=32&&
    typeof m.text==='string'&&m.text.trim().length>0&&m.text.length<=280&&Number.isFinite(m.x)&&Number.isFinite(m.z)
}

