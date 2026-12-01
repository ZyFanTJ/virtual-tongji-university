import {randomBytes} from 'node:crypto'
import {campusWorld} from './world-server.mjs'
import {validMessage} from '../src/campus/channel-message.js'

export function campusChannels(){
  function install(server){
    let key=process.env.CAMPUS_ADMIN_KEY
    if(!key&&server.config?.command==='serve'&&!server.config.isPreview){
      key=randomBytes(18).toString('base64url')
      console.info('校园管理员临时密钥（仅本次启动有效） '+key)
    }
    const clients=new Set(),history=new Map(),connect=campusWorld(server.middlewares,{key})
    server.middlewares.use('/__campus/chat',async(req,res,next)=>{
      if(req.url.split('?')[0]!=='/')return next()
      if(req.method==='GET'&&req.headers.accept?.includes('text/event-stream')){
        res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','Connection':'keep-alive'})
        res.write(': ready\n\n')
        for(const line of history.values())res.write(line)
        clients.add(res);connect(res,new URL(req.url,'http://local').searchParams.get('instance'))
        const heartbeat=setInterval(()=>res.write(': ping\n\n'),25000)
        res.on('close',()=>{clients.delete(res);clearInterval(heartbeat)})
        return
      }
      if(req.method!=='POST'){res.writeHead(405).end();return}
      try{
        if(!req.headers.origin||new URL(req.headers.origin).host!==req.headers.host){res.writeHead(403).end();return}
        const chunks=[];let bytes=0
        for await(const chunk of req){
          bytes+=chunk.length
          if(bytes>3500){res.writeHead(413).end();return}
          chunks.push(chunk)
        }
        const m=JSON.parse(Buffer.concat(chunks).toString('utf8'))
        if(!validMessage(m)){res.writeHead(400).end();return}
        if(!history.has(m.id)){
          const line='data: '+JSON.stringify({...m,at:Date.now()})+'\n\n'
          history.set(m.id,line)
          if(history.size>100)history.delete(history.keys().next().value)
          for(const client of clients)client.write(line)
        }
        res.writeHead(204).end()
      }catch{if(!res.headersSent)res.writeHead(400);res.end()}
    })
  }
  return {name:'campus-channels',configureServer:install,configurePreviewServer:install}
}

