const candidate=s=>s
 .replace('guarded?.35:quality===2?0:quality===1?.91:1.32','guarded?.50:quality===2?.16:quality===1?1.12:1.55')
 .replace('guarded?.16:quality===2?.10:quality===1?.24:.29','guarded?.18:quality===2?.10:quality===1?.26:.32')
 .replace('if(incoming.mix===0)d.push=',"if(incoming.element===0&&incoming.mix!==0)d.push=(quality===0?.62:.36)*(id===2?.5:1);if(incoming.mix===0)d.push=")
 .replace('[0,.72,0,.22,.47,0]','[0,.84,0,.22,.47,0]')
 .replace('[.29,0,0,0,0,.35]','[.29,0,0,0,0,.50]')
 .replace('[0,.17,.78,.15,0,.12]','[0,.17,.87,.15,0,.12]')
module.exports=candidate
