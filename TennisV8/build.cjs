const fs=require('fs'),read=p=>fs.readFileSync(p,'utf8')
let html=read('source.html').replace('url(players.png)','url(data:image/png;base64,'+fs.readFileSync('players.png').toString('base64')+')')
for(const name of ['icons.png','lobby.png','badges.png'])html=html.replace(name,'data:image/png;base64,'+fs.readFileSync(name).toString('base64'))
const pcm={}
for(const path of fs.readdirSync('sounds').filter(p=>p.endsWith('.wav'))){
 const wav=fs.readFileSync('sounds/'+path)
 if(wav.readUInt32LE(24)!==24000||wav.readUInt16LE(22)!==1||wav.readUInt16LE(34)!==16||wav.toString('ascii',36,40)!=='data')throw Error('Expected mono PCM16 24kHz: '+path)
 pcm[path.slice(0,-4)]=wav.subarray(44).toString('base64')
}
let libs=['tools/three.min.js','athletes.js','court.js','audio.js'].map(p=>'<script>\n'+read(p).replace('/*PCM*/{}',()=>JSON.stringify(pcm))+'\n</script>').join('\n')
html=html.replace('<script>',()=>libs+'<script>')
fs.writeFileSync('index.html',html)
fs.writeFileSync('tools/preview.html',html.replace('home();requestAnimationFrame(tick)','play();requestAnimationFrame(tick)'))
// Run node build.cjs --lan to host the bundled page and room API.
function hostLan(){
 const http=require('node:http'),crypto=require('node:crypto'),os=require('node:os')
 const port=8787,rooms=new Map(),clients=new Map()
 const ips=process.env.TENNIS_LOOPBACK==='1'?[]:Object.values(os.networkInterfaces()).flat().filter(i=>i.family==='IPv4'&&!i.internal&&/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(i.address)).map(i=>i.address)
 const hosts=new Set([...ips,'127.0.0.1','localhost'].map(ip=>ip+':'+port))
 const game=read('source.html').split('<script>')[1].split('</script>')[0]
 const noop=()=>{},stub={style:{},getContext:()=>({})}
 const make=new Function('document','requestAnimationFrame','players','first',game+'\nreturn roomEngine(players,first)')
 function start(room){
  room.engine=make({querySelector:()=>stub,querySelectorAll:()=>[],addEventListener:noop},noop,room.p.map(p=>p.id),crypto.randomInt(2))
  room.clock=performance.now()+600;room.live=false;room.sent=0
  for(let p of room.p){p.input=[0,0];p.rematch=false}
 }
 function send(p,obj){
  if(p.out&&!p.out.destroyed&&p.out.writableLength<48000)p.out.write('data: '+JSON.stringify(obj)+'\n\n')
 }
 function close(room,msg){
  for(const p of room.p){send(p,{msg});p.out?.end();clients.delete(p.token)}
  rooms.delete(room.code)
 }
 async function handle(req,res){
  const respond=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))}
  res.setHeader('Cache-Control','no-store')
  if(!hosts.has(req.headers.host)||req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)return respond({error:'地址无效'},403)
  try{
   const url=new URL(req.url,'http://localhost')
   if(req.method==='GET'&&url.pathname==='/'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'no-referrer'});return res.end(html)
   }
   if(req.method==='GET'&&url.pathname==='/events'){
    const p=clients.get(url.searchParams.get('key'))
    if(!p)return respond({error:'房间已关闭'},404)
    p.out?.end();p.out=res;p.last=Date.now()
    res.writeHead(200,{'Content-Type':'text/event-stream','X-Accel-Buffering':'no'})
    res.write(': connected\n\n');res.on('close',()=>{if(p.out===res)p.out=null});return
   }
   if(req.method!=='POST'||url.pathname!=='/room'||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return respond({},404)
   let raw=''
   req.setEncoding('utf8')
   for await(const chunk of req){raw+=chunk;if(raw.length>512)return respond({},413)}
   const {op,id,key,code,move,seq}=JSON.parse(raw)
   if(op==='create'||op==='join'){
    if(!Number.isInteger(id)||id<0||id>=6)return respond({error:'请选择球员'},400)
    const roomCode=String(code??'').normalize('NFKC').replace(/[\s\u200b-\u200d\ufeff-]/g,'')
    if(op==='join'&&!/^\d{6}$/.test(roomCode))return respond({error:'请输入六位数字'},400)
    let room=rooms.get(roomCode)
    if(op==='create'){
     if(rooms.size>=12)return respond({error:'房间已满'},429)
     let name;do{name=String(crypto.randomInt(100000,1000000))}while(rooms.has(name))
     room={code:name,p:[]};rooms.set(name,room)
    }
    if(!room)return respond({error:'此主机未找到房间，请用房主的邀请链接打开。'},404)
    if(room.p.length===2)return respond({error:'房间已满，请房主确认是否已有对手。'},409)
    const p={id,room,token:crypto.randomBytes(20).toString('hex'),last:Date.now(),input:[0,0],seq:0}
    room.p.push(p);clients.set(p.token,p)
    if(room.p.length===2){
     try{start(room)}catch(error){room.p.pop();clients.delete(p.token);console.error(error);return respond({error:'开赛失败，请重新加入。'},500)}
    }
    return respond({key:p.token,code:room.code,urls:[...new Set([req.socket.localAddress,...ips])].filter(a=>ips.includes(a)).map(ip=>'http://'+ip+':'+port+'/')})
   }
   const p=clients.get(key)
   if(!p)return respond({error:'房间已关闭'},404)
   const r=p.room;p.last=Date.now()
   if(op==='leave')close(r,'对方已离开')
   if(op==='again'&&r.done){p.rematch=true;if(r.p.every(q=>q.rematch)){r.done=false;start(r)}}
   if(op==='input'&&Array.isArray(move)&&move.length===2&&move.every(Number.isFinite)&&Number.isSafeInteger(seq)&&seq>p.seq){
    const len=Math.max(1,Math.hypot(...move));p.input=move.map(v=>v/len);p.seq=seq;p.moved=Date.now()
   }
   respond({})
  }catch{respond({error:'请求无效'},400)}
 }
 setInterval(()=>{
  for(const room of rooms.values()){
   try{
    const now=performance.now(),ps=room.p
    if(ps.some(p=>Date.now()-p.last>(!room.engine?300000:room.live?16000:60000))){close(room,'连接超时');continue}
    if(!room.engine&&ps[0].out&&(!room.keep||now-room.keep>8000)){room.keep=now;send(ps[0],{waiting:true})}
    if(!room.engine||room.done)continue
    if(!ps.every(p=>p.out&&Date.now()-p.last<2800)){
     if(room.live||now-(room.keep||0)>1500){room.keep=now;ps.forEach(p=>send(p,{hold:true}))}
     room.live=false;room.clock=now+300;continue
    }
    if(now<room.clock)continue
    room.live=true
    const input=ps.map(p=>Date.now()-p.moved>650?[0,0]:p.input)
    let n=0
    while(room.clock<=now&&n++<5){room.engine.step(input);room.clock+=1000/60}
    if(room.clock<now-100)room.clock=now
    if(now-room.sent<30)continue
    room.sent=now
    ps.forEach((p,i)=>{const snap=room.engine.state(i);send(p,snap);if(snap.done)room.done=true})
   }catch(e){console.error(e);close(room,'比赛中断')}
  }
 },8)

 for(const ip of ['127.0.0.1',...new Set(ips)]){
  const listener=http.createServer(handle);listener.on('error',e=>{console.error(e.message);process.exit(1)});listener.listen(port,ip,()=>console.log('V8 LAN http://'+ip+':'+port+'/'))
 }
}
if(process.argv.includes('--lan'))hostLan()

