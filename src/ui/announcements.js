export function bindAnnouncements(stream){
  const bar=document.getElementById('worldNotice'),reader=document.getElementById('noticeReader')
  const badge=bar.querySelector('b'),track=bar.querySelector('div'),line=track.querySelector('span')
  const queue=[],seen=new Set(),motion=matchMedia('(prefers-reduced-motion: reduce)')
  let busy=false
  function play(){
    if(busy||!queue.length||document.hidden||document.body.classList.contains('arriving'))return
    const {kind,text}=queue.shift()
    busy=true;bar.hidden=false;badge.textContent=kind==='admin'?'管理员公告':'系统公告'
    line.textContent=text;reader.textContent=badge.textContent+'，'+text
    const reduced=motion.matches
    line.classList.toggle('still',reduced)
    const length=line.offsetWidth,width=track.clientWidth
    const ms=reduced?Math.max(5500,Array.from(text).length*180):Math.max(6800,(width+length)/94*1000)
    const animation=reduced?null:line.animate([{transform:'translateX('+width+'px)'},{transform:'translateX(-'+length+'px)'}],{duration:ms,fill:'both'})
    setTimeout(()=>{animation?.cancel();bar.hidden=true;busy=false;play()},ms)
  }
  function add(m){
    if(!m||!['system','admin'].includes(m.kind)||typeof m.text!=='string'||seen.has(m.id))return
    seen.add(m.id);if(seen.size>128)seen.delete(seen.values().next().value)
    if(queue.length>=20)queue.shift()
    queue.push(m);play()
  }
  stream.addEventListener('announcement',e=>add(JSON.parse(e.data)))
  document.addEventListener('campusarrival',()=>add({id:'arrival',kind:'system',text:'欢迎来到同济大学嘉定校区。'}))
  document.addEventListener('visibilitychange',play)
}
