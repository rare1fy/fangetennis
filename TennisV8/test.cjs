const fs=require("fs"),assert=require("assert"),stub=()=>{},ctx=new Proxy({measureText:s=>({width:String(s).length*27}),createRadialGradient:()=>({addColorStop:stub}),createLinearGradient:()=>({addColorStop:stub})},{get:(o,k)=>o[k]||stub}),can={style:{},getContext:()=>ctx},div={};
global.document={addEventListener:stub,querySelector:s=>s==="canvas"?can:div,querySelectorAll:()=>[]};global.requestAnimationFrame=stub;global.setTimeout=f=>f()
let html=fs.readFileSync("source.html","utf8")
eval(html.split("<script>")[1].split("</script>")[0]+
`for(let sk=9;sk<14;sk++){training=sk;hero=0;play();for(let j=0;j<110;j++){tick(last+16);if(phase==="live"&&ball.to===0){assert(ball.skill===sk);assert(isFinite(ball.x+ball.z+ball.h));if(ball.split)assert(isFinite(ball.ghost))}}assert(mode==="play");console.log("practice",sk,ball.skill)}home();for(hero=0;hero<6;hero++){home();roster();play();for(let j=0;j<20000&&mode!=='end';j++){
assert(mode==='play')
keys.ArrowRight=hero%2&&x<ball.tx-.15;keys.ArrowLeft=hero%2&&x>ball.tx+.15;tick(last+32)
}
console.log(hero,score,hits,stage);assert(stage===0&&mode==='end')}
hero=0;play();score=[10,10];stage=3;won(0);assert(mode!=='end');won(0);assert(mode==='end');`)
