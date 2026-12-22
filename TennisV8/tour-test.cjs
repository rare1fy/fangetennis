const fs=require('fs'),a=require('node:assert/strict'),noop=()=>{},div={style:{},getContext:()=>({})}
global.document={addEventListener:noop,querySelector:()=>div,querySelectorAll:()=>[]};global.requestAnimationFrame=noop;global.setTimeout=f=>f()
// Verify the archived progression systems with the feature enabled in memory only.
eval(fs.readFileSync('source.html','utf8').replace('const GEAR_CHESTS_ENABLED=false','const GEAR_CHESTS_ENABLED=true').split('<script>')[1].split('</script>')[0]+';('+checks.toString()+')()')
function checks(){
 let count=0
 for(const b of tour.bag){b.q=3;b.l=20}
 for(hero=0;hero<6;hero++)for(let r=hero*4;r<hero*4+4;r++)for(let s=0;s<8;s++)for(let id=0;id<13;id++)if(id!==4){
 tour.slots[hero]=[r,24+3*s,25+3*s,26+3*s];home();play();score=[6,6];eventId=id;ready();phase='live';time=5
 a.equal(eq10.three,s);a.equal(eq10.r,r);a.ok(zone10()<=1.06)
 growth[0].combo10=2;growth[0].links=1;ball.z=9;ball.to=0
 fire(0,2,.5);a.equal(ball.r10,r);a.ok(ball.boostPush<=.15)
 for(let f=0;f<120&&phase==='live'&&ball.to===1;f++){
 time+=1/60;advance(1/60,0,0);a.ok(Number.isFinite(ball.x+ball.z+ball.h+ai+x+energy[0]))
 }
 count++
 }
 tour=fresh10();hero=1;home();play();for(let i=0;i<6;i++)award10(true)
 a.equal(tour.box.length,4);a.ok(tour.elo[1]>1000);a.equal(tour.wins[1],6)
 box10(0);box10(1);a.equal(tour.box[1].end,0)
 tour.box[0].end=1;tour.pity=39;box10(0);a.equal(tour.pity,0);a.ok(tour.bag.some(b=>b.q===3))
 inspect10(0,5);act10('buy');act10('equip');act10('up');a.equal(tour.bag[5].l,2);act10('reset');a.equal(tour.bag[5].l,1)
 console.log(count,'shots + economy checks passed')
}
