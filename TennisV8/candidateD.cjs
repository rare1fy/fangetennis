const candidate=s=>s
 .replace('d.push=guarded?.35:quality===2?0:quality===1?.91:1.32','d.push=id===2?(guarded?.35:quality===2?0:quality===1?.91:1.32):guarded?.43:quality===2?.08:quality===1?1.01:1.44')
 .replace('if(incoming.mix===0)d.push=',"if(incoming.element===0&&incoming.mix!==0&&id!==2)d.push=quality===0?.45:.25;if(incoming.mix===0)d.push=")
 .replace('[0,.72,0,.22,.47,0]','[0,.80,0,.22,.47,0]')
 .replace('[.29,0,0,0,0,.35]','[.29,0,0,0,0,.60]')
 .replace('[0,.17,.78,.15,0,.12]','[0,.17,.84,.15,0,.12]')
 .replace('[0,0,.38,0,0,0]','[0,0,.38,0,.08,0]')
.replace('[0,.41,0,.54,0,0]','[0,.41,-.10,.54,0,0]')
module.exports=candidate

