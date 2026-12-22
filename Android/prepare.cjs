const fs=require("fs")
let page=fs.readFileSync("../TennisV8/index.html","utf8")
const menu='<button class="localPlay" onclick="lanMenu()">局域网对战</button>'
if(!page.includes(menu))throw Error('Lobby changed')
page=page.replace('<div class="brand">热浪','<button class="quitApp" onclick="PhoneCourt.quit()">退出</button><div class="brand">热浪')
 .replace('热浪巡回赛 V10.0.6','热浪巡回赛 V10.0.6 · 安卓体验版')
 .replace('height:100dvh','height:100vh;height:100dvh')
 .replace('width:min(100vw,56.25dvh)','width:min(100vw,56.25vh);width:min(100vw,56.25dvh)')
 .replace('</html>',`<script>
unlockAudio()
function freezeMatch(){
 if(mode==='play'&&!net)pauseGame()
}
function gameBack(){
 if(document.querySelector('.tips103')){close103();return true}
 if(mode==='home')return false
 if(mode==='play')pauseGame()
 else if(mode==='pause'&&document.querySelector('.profile'))settings(true)
 else if(mode==='pause')play(false)
 else home()
 return true
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)freezeMatch()})
if(!CSS.supports('width','1cqw')){
 const style=document.querySelector('style')
 style.textContent=style.textContent.replace(/([0-9.]+)cqw/g,'calc(var(--unit) * $1)')
 function resize(){document.documentElement.style.setProperty('--unit',Math.min(innerWidth,innerHeight*9/16)/100+'px')}
 resize();window.addEventListener('resize',resize)
}
</script></html>`)
fs.writeFileSync("out/assets/index.html",page)
