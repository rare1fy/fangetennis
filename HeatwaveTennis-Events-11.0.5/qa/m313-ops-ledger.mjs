import {createServer} from 'vite';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const dir='qa-output/m3/night11/ops';
await mkdir(dir,{recursive:true});
const server=await createServer({server:{middlewareMode:true,watch:null,hmr:false},cacheDir:dir+'/ledger-cache',logLevel:'error'});
const system=Date.now;
try{
 const core=name=>server.ssrLoadModule('/src/core/'+name+'.ts');
 const {Match}=await core('match');
 const {voyageBoard,openVoyage}=await core('m2Voyage');
 const {openArena,nextArena,arenaSlot,arenaLength,pickCard,choices}=await core('m3Arena');
 const {canField}=await core('m3Career');
 const {buyLook,drawStickerPack}=await core('m1Cosmetics');
 const {tourFrom}=await core('islandTour');
 const logs=[];
 for(const route of ['prompt','delayed','skip','short']){
   const short=route==='short';
   const disk=new Map();
   const store={readStore:key=>disk.get(key)??null,writeStore:(key,value)=>disk.set(key,value)};
   let clock=Date.UTC(2026,11,28,4);
   Date.now=()=>clock;
   const read=()=>new Match(store);
   let g=read();
   g.islands=tourFrom({cleared:[10,10,10],m1:{chestSeq:4,stars:Array(30).fill(5)},boxes:[1,2,3,4].map(seq=>({seq,items:[seq],readyAt:clock+300000}))});
   g.saveIsland();g=read();
   const snapshot=()=>({wallet:g.islands.m1.balls,tickets:g.islands.m1.tickets,slots:g.islands.boxes.length,stickers:g.islands.m1.stickers.length,used:g.islands.offers.used,roster:g.names.filter((name,i)=>canField(g,i)),arena:arenaLength(g.islands),revenge:!!voyageBoard(g.islands).revenge});
   const start=snapshot();
   assert.equal(start.roster.length,5);
   const days=[];
   for(let d=0;d<14;d++){
     clock=Date.UTC(2026,11,28+d,4);
     openVoyage(g); openArena(g);
     const before=snapshot(),events=[];
     const play=(kind,slot,side=0)=>{
       const balance=g.islands.m1.balls;
       g.beginActivity(kind,slot,false,kind==='island');
       assert.equal(g.mode,'play');assert.equal(g.activity,kind);
       g.score[side]=g.target-1;
       g.ready();g.won(side);g.showResult(side);
       const post=g.islands.m1.balls;
       g=read();
       assert.equal(g.islands.m1.balls,post);
       const board=voyageBoard(g.islands);
       events.push({kind,slot,won:!side,balls:post-balance,open:board.encounter?.slot,count:board.count,remaining:board.remaining});
       return post-balance;
     };
     const run=(kind,side=0)=>play(kind,voyageBoard(g.islands)[kind].slot,side);
     if(!short)assert.equal(run('special',1),0);
     assert.equal(run('special'),5);
     if(!short)assert.equal(run('special'),0);
     for(let i=0;i<(short?1:12);i++){
       const slot=short?30+d:d<10&&i<3?30+d*3+i:0;
       assert.equal(play('island',slot,i===3?1:0),0);
       if((short||route==='prompt')&&voyageBoard(g.islands).encounter){
         if(!short)assert.equal(run('encounter',1),0);
         assert.equal(run('encounter'),3);
       }
     }
     if(!short)assert.equal(voyageBoard(g.islands).count,3);
     if(route==='delayed')assert.equal(run('encounter'),3);
     if(voyageBoard(g.islands).revenge){
       assert.equal(run('revenge'),5);assert.equal(run('revenge'),0);
     }
     for(let i=0;i<(short?Number(d%7<3):arenaLength(g.islands));i++){
       const a=g.islands.arena;
       if(a.phase==='pick')assert.equal(pickCard(g,a,choices(a)[0]),true);
       play('arena',arenaSlot(nextArena(g)));
     }
     const after=snapshot();
     const earned=kind=>events.filter(e=>e.kind===kind).reduce((n,e)=>n+e.balls,0);
     const income={daily:earned('special'),encounter:earned('encounter'),revenge:earned('revenge'),weekly:earned('arena')};
     if(short)assert.deepEqual(income,{daily:5,encounter:[3,8,12].includes(d)?3:0,revenge:0,weekly:[2,9].includes(d)?12:0});
     else assert.deepEqual(income,{daily:5,encounter:route==='prompt'?9:route==='delayed'?3:0,revenge:d>=6?5:0,weekly:[0,7,9].includes(d)?12:0});
     assert.equal(after.wallet-before.wallet,Object.values(income).reduce((n,m)=>n+m,0));
     assert.equal(after.roster.length,d>=(short?9:3)?6:5);assert.equal(after.arena,!short&&d>=9?6:3);
     assert.equal(after.slots,4);assert.equal(after.stickers,0);assert.equal(after.used,0);
     days.push({day:new Date(clock).toISOString().slice(0,10),stage:g.islands.cleared.reduce((n,m)=>n+m,0),income,after,events});
   }
   const earnings=snapshot(),redeemed=[];
   // Optional claims and purchases take place only after the daily/weekly audit.
   for(let gym=3;gym<6;gym++)for(const stars of [5,15]){
     if(g.claimPrize(gym,stars)){
       g=read();assert.equal(g.claimPrize(gym,stars),false);
       redeemed.push({gym:gym+1,stars});
     }
   }
   const available=snapshot(),draws=[];
   assert.equal(earnings.tickets,short?1:2);
   assert.equal(available.wallet-earnings.wallet,short?30:90);
   assert.equal(available.tickets,short?3:5);
   for(let i=0;i<30;i++){
     const item=buyLook(g,drawStickerPack.id,()=>0.4);
     if(!item)break;
     g=read();
     assert.equal(g.islands.m1.stickers.length,i+1);
     draws.push({id:item.sticker,balls:g.islands.m1.balls,tickets:g.islands.m1.tickets});
   }
   assert.equal(draws.length,available.tickets+Math.floor(available.wallet/30));
   const spent=snapshot();
   assert.equal(spent.wallet,available.wallet%30);
   assert.equal(spent.tickets,0);assert.equal(spent.used,0);
   logs.push({route,start,days,earnings,redeemed,available,draws,spent});
   console.log(route,days.reduce((n,d)=>n+d.events.length,0),earnings.wallet,redeemed,available.wallet,available.tickets,draws.length,spent.wallet);
 }
 await writeFile(dir+'/ledger.json',JSON.stringify(logs,null,2));
}finally{Date.now=system;await server.close()}
