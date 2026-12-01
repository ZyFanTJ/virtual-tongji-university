import {Vector3} from 'three'
import {photoStudio} from './photo-studio.js'

function photoDatabase(){
  let opening
  function open(){
    if(!opening)opening=new Promise((resolve,reject)=>{
      const req=indexedDB.open('jiading.photos',1)
      req.onupgradeneeded=()=>req.result.createObjectStore('photos',{keyPath:'id',autoIncrement:true})
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
    })
    return opening
  }
  return async (mode,fn)=>{
    const db=await open()
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('photos',mode),request=fn(tx.objectStore('photos'))
      tx.oncomplete=()=>resolve(request.result);tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error)
    })
  }
}
export function campusAlbum(viewer,street,catalog){
  const store=photoDatabase(),dialog=document.getElementById('album'),entries=document.getElementById('albumEntries')
  const urls=[],projected=new Vector3()
  function inFrame(){
    const eye=viewer.camera.position
    return street.getActors().filter(a=>{
      if(a.asleep||Math.hypot(a.x-eye.x,a.z-eye.z)>14)return false
      projected.set(a.x,1.48,a.z).project(viewer.camera)
      return Math.abs(projected.x)<.94&&Math.abs(projected.y)<.9&&Math.abs(projected.z)<1&&street.sight(a,eye,15)
    })
  }
  async function take(filter){
      for(const a of inFrame())if(street.favor(a.person.name)){a.waveUntil=performance.now()+1600;a.yaw=Math.atan2(viewer.camera.position.x-a.x,viewer.camera.position.z-a.z)}
      viewer.invalidate()
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      viewer.renderCapture()
      const src=viewer.renderer.domElement,photo=document.createElement('canvas')
      photo.width=Math.min(2560,src.width);photo.height=Math.max(1,Math.round(src.height*photo.width/src.width))
      const ctx=photo.getContext('2d');ctx.filter=filter;ctx.drawImage(src,0,0,photo.width,photo.height)
      const p=viewer.camera.position,time=viewer.clock.label(),names=inFrame().map(a=>a.person.name)
      const place=street.nearStreet(p)?'友园四号楼商铺':catalog.buildings.reduce((best,b)=>{
        const distance=(p.x-b.position[0])**2+(p.z-b.position[2])**2
        return distance<best.distance?{name:b.name,distance}:best
      },{name:'嘉定校区',distance:110**2}).name
      const image=await new Promise((resolve,reject)=>photo.toBlob(b=>b?resolve(b):reject(Error('图片编码失败')),'image/jpeg',.94))
      return {image,time,place,names}
  }
  const openCamera=photoStudio(viewer,take,shot=>store('readwrite',s=>s.add(shot)))
  async function show(){
    dialog.showModal();entries.textContent='正在翻开相册…'
    try{
      const photos=await store('readonly',s=>s.getAll())
      if(!dialog.open)return
      entries.replaceChildren()
      if(!photos.length){entries.textContent='还没有照片。拍摄后选择「收入相册」，就能在这里查看。';return}
      for(const p of photos.reverse()){
        const fig=document.createElement('figure'),img=document.createElement('img'),caption=document.createElement('figcaption')
        const link=document.createElement('a'),url=URL.createObjectURL(p.image);urls.push(url)
        img.src=url;img.alt=p.place+' '+p.time;img.loading='lazy'
        link.href=url;link.download=p.place+'-'+p.time.replace(':','')+'.jpg';link.title='下载照片';link.append(img)
        caption.textContent=p.time+' · '+p.place+(p.names.length?' · '+p.names.join('、'):'')
        fig.append(link,caption);entries.append(fig)
      }
    }catch{entries.textContent='当前浏览器无法读取相册。'}
  }
  document.getElementById('openAlbum').onclick=show
  dialog.addEventListener('close',()=>{entries.replaceChildren();for(const url of urls.splice(0))URL.revokeObjectURL(url)})
  return openCamera
}
