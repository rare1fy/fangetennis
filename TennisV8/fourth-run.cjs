const fs=require('fs'),{execFile}=require('child_process')
for(const seed of [7432,202612,81265,54721])execFile(process.execPath,['fourth.cjs'],{env:{...process.env,SEED:String(seed)},windowsHide:true},(e,out,err)=>console.log(seed,e?err.slice(0,300):out))



