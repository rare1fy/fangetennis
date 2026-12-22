const fs=require('fs')
const a=fs.readFileSync('../audit991.cjs','utf8')
.replace("'source.html'","process.argv[2]+'.html'")
.replace('const agg={}', 'const agg={},points=Array(13).fill(0),shots=points.slice(),totals=points.slice(),early=points.slice(),wins=points.map(()=>Array(6).fill(0)),pw=points.map(()=>Array(12).fill(0))')
.replace('eventId=pair%4','const event=eventId=[0,1,2,3,5,6,7,8,9,10,11,12][(pair+(+process.env.IDX))%12]')
.replace('if(old.combo&&old!==ball',`if(phase==='point'&&!old.got){old.got=true;points[eventId]++;shots[eventId]+=turns;totals[eventId]+=turns>=10;early[eventId]+=turns<=2;pw[eventId][lastWin?rival:hero]++;pw[eventId][6+hero]++;pw[eventId][6+rival]++}
if(old.combo&&old!==ball`)
.replace('table[hero][rival]',"wins[event][score[0]>score[1]?hero:rival]++;table[hero][rival]")
.replace("'v991-'","process.argv[3]+'-'").replace('{agg,blades,table}','{points,shots,totals,early,table,wins,pw}').replace('table.forEach((r,i)=>console.log','if(false)table.forEach((r,i)=>console.log')
eval(a)

