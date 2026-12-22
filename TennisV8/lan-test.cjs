const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {createInterface}=require('node:readline')
const {Readable}=require('node:stream')
const server=spawn(process.execPath,['build.cjs','--lan'],{
 cwd:__dirname,windowsHide:true,stdio:['ignore','pipe','inherit'],
 env:{...process.env,TENNIS_LOOPBACK:'1'}
})
const signal=AbortSignal.timeout(12000)
const base='http://127.0.0.1:8787'
async function post(body){
 const r=await fetch(base+'/room',{signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 assert.equal(r.status,200)
 return r.json()
}
async function* events(key){
 const r=await fetch(base+'/events?key='+key,{signal})
 assert.equal(r.status,200)
 for await(const line of createInterface({input:Readable.fromWeb(r.body)})){
  if(line.startsWith('data: ')){yield JSON.parse(line.slice(6))}
 }
 throw Error('stream closed')
}
async function test(){
 await once(server.stdout,'data',{signal})
 const host=await post({op:'create',id:2})
 assert.match(host.code,/^\d{6}$/)
 const a=events(host.key)
 assert.ok((await a.next()).value.waiting)
 const guest=await post({op:'join',code:host.code,id:5})
 const b=events(guest.key)
 let seq=0
 for(;;){
  await Promise.all([host,guest].map(p=>post({op:'input',key:p.key,move:[0,0],seq:++seq})))
  const [x,y]=await Promise.all([a,b].map(async stream=>{
   let s
   do{s=(await stream.next()).value}while(s.hold||s.waiting)
   return s
  }))
  assert.equal(x.frame,y.frame)
  assert.equal(x.phase,y.phase)
  if(x.phase!=='live')continue
  assert.deepEqual([x.hero,y.hero],[2,5])
  assert.ok(x.ball.x===-y.ball.x && x.ball.z===-y.ball.z)
  assert.equal(x.ball.to,1-y.ball.to)
  await post({op:'leave',key:guest.key})
  console.log('Room, waiting, join and mirrored serve passed')
  break
 }
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.kill())


