const cp=require('child_process'),fs=require('fs')
const seeds=[7432,202612,81265,54721,81021,19683,61322,85910,42755,17801,91824,100913,753125,154101,83991,307244,278151,925510,35,451948,5253,476247,781921,424282]
const [file,name=file,N=6,offset=0]=process.argv.slice(2)
function sum(a,b){return a.map((v,i)=>Array.isArray(v)?sum(v,b[i]):v+b[i])}
async function run(){
const jobs=seeds.slice(+offset,+N+(+offset)),data=[]
async function go(){while(jobs.length){
const s=jobs.shift()
await new Promise((ok,fail)=>cp.execFile(process.execPath,['run.cjs',file,name],{env:{...process.env,SEED:s,IDX:seeds.indexOf(s)},windowsHide:true},(e)=>e?fail(e):ok()))
data.push(JSON.parse(fs.readFileSync(name+'-'+s+'.json')))
}}
await Promise.all(Array.from({length:12},go))
const out=data.reduce((a,b)=>Object.fromEntries(Object.keys(a).map(k=>[k,k==="mx"?a[k].map((v,i)=>Math.max(v,b[k][i])):sum(a[k],b[k])])))
fs.writeFileSync(name+'.json',JSON.stringify(out))
const t=out.table,n=N*+(process.env.ROUNDS||96),p=x=>+(x*100).toFixed(2),r=a=>a.reduce((s,t)=>s+t,0)
console.log(name,t.map(a=>p(r(a)/n/5)),p(Math.max(...t.flat())/n),r(out.shots)/r(out.points),p(r(out.totals)/r(out.points)),p(r(out.early)/r(out.points)))
console.log(t.map(a=>a.map(x=>p(x/n))))
 out.points.forEach((v,i)=>console.log(i,(out.shots[i]/v).toFixed(2),p(out.early[i]/v),out.wins[i].map(x=>p(x*2.4/n)),out.pw[i].slice(0,6).map((x,j)=>p(x/out.pw[i][j+6]))))
}run()