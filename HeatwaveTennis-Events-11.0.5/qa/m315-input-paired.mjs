// Pair the two client builds with exactly the same input phase and link delay.
// This is a deterministic transport model, separate from m315-input.mjs's real sockets.
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root='qa-output/m3/online-final/input';
const require=createRequire(import.meta.url);
const baseline=require(resolve(root,'before/room.cjs'));
const candidate=require(resolve(root,'after/room.cjs'));
const real={setTimeout,clearTimeout,setInterval,clearInterval,WebSocket:globalThis.WebSocket,location:globalThis.location};
const wall=Date.now;
const round=x=>Math.round(x*100)/100;
const reports={};
const profiles={hz60:1000/60,hz30:1000/30,hz15:1000/15,hz10:100,noDraw:Infinity,blocked:112};
const percentile=(list,p)=>list.length?round(list.slice().sort((a,b)=>a-b)[Math.ceil(p*list.length)-1]):null;
function scenario({Match,createRooms},profile){
  let serial=0,clock=0,socket;
  const queue=new Map(),sent=[];
  const schedule=(fn,delay,repeat)=>{queue.set(++serial,{at:clock+delay,fn,repeat});return serial};
  globalThis.setTimeout=(fn,delay)=>schedule(fn,delay,0);
  globalThis.setInterval=(fn,delay)=>schedule(fn,delay,delay);
  globalThis.clearTimeout=globalThis.clearInterval=id=>queue.delete(id);
  Date.now=()=>1000000+Math.floor(clock);
  globalThis.location=new URL('http://127.0.0.1/');
  globalThis.WebSocket=class {
    static OPEN=1;
    constructor(){socket=this;this.readyState=1}
    send(raw){const q=JSON.parse(raw);if(q.op==='input')sent.push({at:clock,move:q.move})}
    close(){this.readyState=3}
  };
  function advance(target){
    while(true){
      let first;
      for(const entry of queue)if(entry[1].at<=target&&(!first||entry[1].at<first[1].at))first=entry;
      if(!first)break;
      const [id,t]=first;
      clock=Math.max(t.at,clock);
      if(t.repeat)t.at+=t.repeat;else queue.delete(id);
      t.fn();
    }
    clock=target;
  }
  const g=new Match(),rooms=createRooms(g),rows=[];
  rooms.join();
  socket.onopen();
  socket.onmessage({data:'{"code":"123456","token":"test"}'});
  g.reset('play');g.net=true;
  const move=offset=>{
    if(!offset)g.joy=null;
    else{
      g.joy??=[450,1240,0,0,1];
      g.steer(450+offset[0],1240+offset[1]);
    }
    const [x,z]=g.joy?g.joy.slice(2,4):[0,0];
    rooms.move(x,z,!g.joy);
    return [round(x),round(z)];
  };
  for(let i=0;i<120;i++){
    // Vary phase relative to server steps without changing the input between builds.
    const t=i*220+32+i%17,centre=i%2===1,final=centre?[0,0]:[45,60];
    advance(t);
    // The isolated socket has no snapshots. Keep it alive without altering the player's state.
    socket.onmessage({data:'{"waiting":true}'});
    move([75,0]);
    if(centre){advance(t+4);move([-75,0])}
    advance(t+9);const target=move(final);
    const period=profiles[profile];
    if(profile==='blocked')clock=t+period; // neither timer nor render can run before then
    for(let at=t+period;at<t+145;at+=period){advance(at);move(final)}
    advance(t+145);move([75,0]);
    advance(t+151);move(null);
    const arrival=(at,actual)=>{
      if(actual===undefined)return null;
      const up=28+(7*i)%11,step=1000/60;
      return Math.ceil((actual+up)/step)*step-at;
    };
    const matched=sent.find(m=>m.at>=t+9&&m.at<t+145&&m.move.every((x,i)=>x===target[i]));
    const released=sent.find(m=>m.at>=t+151&&m.move.every(v=>!v));
    assert.equal(released?.at,t+151);
    rows.push({kind:centre?'centre':'adjust',dispatch:matched?matched.at-t-9:null,modelTick:arrival(t+9,matched?.at),
      releaseDispatch:released.at-t-151,releaseTick:arrival(t+151,released.at)});
  }
  rooms.leave();assert.equal(queue.size,0);
  return rows;
}
try{
  for(const profile of Object.keys(profiles)){
    const old=scenario(baseline,profile),fresh=scenario(candidate,profile);
    assert.deepEqual(old.map(r=>r.releaseTick),fresh.map(r=>r.releaseTick));
    reports[profile]={releaseTickP95:percentile(fresh.map(r=>r.releaseTick),.95)};
    for(const [build,rows] of Object.entries({before:old,after:fresh})){
      const by=reports[profile][build]={};
      for(const kind of ['centre','adjust']){
        const samples=rows.filter(r=>r.kind===kind&&r.dispatch!==null);
        by[kind]={received:samples.length,dispatchP95:percentile(samples.map(r=>r.dispatch),.95),modelTickP95:percentile(samples.map(r=>r.modelTick),.95)};
      }
    }
  }
}finally{Object.assign(globalThis,real);Date.now=wall}
await writeFile(root+'/paired.json',JSON.stringify(reports,null,2));
console.log(JSON.stringify(reports));
