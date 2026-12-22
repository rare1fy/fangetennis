const fs=require('fs'),{execFile}=require('child_process')
for(const seed of [81021,19683,61322,85910])execFile(process.execPath,['audit95.cjs'],{env:{...process.env,SEED:String(seed)},windowsHide:true},(e,out,err)=>console.log(seed,e?err.slice(0,300):out))


