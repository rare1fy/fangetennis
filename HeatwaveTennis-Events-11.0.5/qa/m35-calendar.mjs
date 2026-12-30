import {buildSync} from "esbuild";
import {mkdirSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
const out='qa-output/m3/night3/calendar';
mkdirSync(out,{recursive:true});
buildSync({entryPoints:['qa/m35-calendar.ts'],platform:'node',format:'cjs',bundle:true,outfile:out+'/test.cjs',define:{'import.meta.env.DEV':'false','import.meta.env.VITE_WX_REWARDED_ID':'undefined'}});
const data=execFileSync(process.execPath,[out+'/test.cjs'],{encoding:"utf8",env:{...process.env,TZ:"Asia/Shanghai"}});
writeFileSync(out+'/'+(process.argv[2]||'latest')+'.json',data);
console.log(data);
