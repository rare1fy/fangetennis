"""Create an offline, curated tour of the real review captures, with no save access."""
from pathlib import Path
import json

base = Path(__file__).resolve().parents[1] / 'qa-output' / 'm3'
groups = [
 ('大厅与换人','沿球场向左后方退，返回时靠近','切换使用同一个球员，脚底和阴影一起朝球网移动。中间一张在切换进度 60% 取样。',[
   ('polish16/final/@-lobby','大厅','进度与领奖共用一行，宝箱留在右侧。'),
   ('polish16/final/@-step3','换人途中','球员和阴影同步缩小。'),
   ('polish16/final/@-pick','选择球员','点左上角勋章查看熟练度。')]),
 ('头像进阶','六位球员，每人三档头像','原款沿用原条件。获得原款并达到 30 熟练度可用主力头像，达到 250 可用王牌头像。',[
   ('profile18/pass3/@-new','初始状态','选中锁定头像可以看进度。'),
   ('profile18/pass3/@-master','主力','蓝紫闪电。'),
   ('profile18/pass3/@-full','王牌','金色皇冠。')]),
 ('海图与奖励','从海图进入奇遇','三张图来自隔离测试档，关卡和领奖状态已预置。',[
   ('polish16/final/@-map','海岛巡回赛','金底快艇进入奇遇。'),
   ('polish16/final/@-encounter','海上挑战','图文居中显示风向规则。'),
   ('polish16/final/@-rewards','星级奖励','已领、锁定共用一行中线。')]),
 ('场地特效','熔岩会减速，冰面会打滑','观察地面变化，绕开危险区域再回击。',[
   ('../m2/court/surface2/@-01-熔岩预警','裂缝预警','0.62 秒后喷发。'),
   ('../m2/court/surface2/@-02-熔岩喷发','绕开喷发区','踩中会减速 1 秒。'),
   ('../m2/court/surface2/@-06-冰面','冰面反光','反向拖动可刹车。')]),
 ('球拍与拖尾','拍框和轨迹细节','拖尾沿实际球路绘制，落地后从反弹点重新开始。',[
   ('trails/final/@-preview-trail-surf','基础拍','双色拍框和缠带握柄。'),
   ('trails/final/@-match-trail-surf','近场','按球在画面中的大小限制尾长。'),
   ('trails/final/@-far','远场','球飞远时尾迹一起缩短。')]),
 ('剧情与联机','新事件在发球前讲解','首遇规则共用发球倒计时。联机画面来自两端真实连接的隔离测试房间。',[
   ('hall/pass4/@-intro','首次遇见火山喷发','比赛前先看普通球落点会怎样变化。'),
   ('hall/pass4/@-replay','再次挑战','同一条规则不再占用场地。'),
   ('night12/render/final16/@-other','联机必杀','摇杆和横幅重合时淡化圆点，保留方向。')]),
 ('球员入队','第 3 关起，队友逐一加入','赤焰开局。雷影、霜月、风铃、夜瞳和星璃在第 3、10、20、30、40 关入队。点锁定头像可看还差几关。',[
   ('night9/route/pass3/@-one','下一位队友','结算时能看到还差几关。'),
   ('night9/route/pass3/@-joined','雷影入队','过第 3 关后可以立即换人。'),
   ('night10/ops/pass2/@-locked','星璃还差 13 关','角色条件按累计关数显示。')]),
 ('海岛回访','集齐六人后，再回第 39 关','带新队友回到旧球场，用另一种打法拿印章。第 1、3、5 枚分别解锁月潮拖尾、飞鱼快艇和海王球拍。',[
   ('night11/reunion/pass1/@-visit-award','从风铃岛领奖页出发','左侧看回访，右侧继续领奖或启程。'),
   ('night11/reunion/pass1/@-visit-preview','星夜逆风','遇到风球时要接住一次，还要赢下比赛。'),
   ('night11/reunion/pass1/@-visit-start','风铃岛第 9 关','即使本关已经满星，也可以赢回访印章。')]),
 ('单指对战','拖动跑位，自动回球','第四馆双屏脚本从前三馆通关的隔离档出发。两端各打十关、换星璃、打每日。摇杆脚本能读取落点，结果不代表真人难度。',[
   ('night11/fourth/baseline/@/lv39-1-wind','横风球场','留意风向和落点变化。'),
   ('night11/fourth/baseline/@/lv40-1-result','打赢馆主','箱满时已主动选择本局不掉箱。'),
   ('night11/fourth/baseline/@/sail','下一站，幻影岛','队伍齐了，通关目标接着换成新玩法。')]),
 ('日常挑战','出海时顺便接一封战书','雷霆岛通关后开放每日，幻影岛通关后开放馆主复仇。蓝色按钮先看对手和球场规则，返回后还能继续领奖。',[
   ('night11/invite/pass1/@-special-preview','每日挑战','每天一种球场规则，首胜 5 球。'),
   ('night11/ops/pass2/@-urgent','限次奇遇','再打一场主线就会替换的奇遇给出提醒。'),
   ('night11/invite/pass1/@-revenge-preview','馆主复仇','两种场地规则按分交替。')]),
 ('冠军擂台','先打三场，再争六场冠军','通关冰晶岛解锁三场，通关星辉岛解锁六场。对局内依旧单指操作，局间三选一。每周三胜、六场夺冠各奖 12 球。',[
   ('night10/arena/pass2/@-trial','初次进擂台','三场体验赛也能拿到本周三胜奖励。'),
   ('night10/arena/pass2/@-pick','局间选能力','选完继续，回合内不用按额外按钮。'),
   ('night11/arena/pass2/@-loss-confirm','换到六场赛制','确认重开前看清进度、卡片和新赛程。')]),
 ('开箱与贴纸','不看广告也能拿贴纸','木箱等 5 分钟、银箱 30 分钟、金箱 2 小时。箱满可放弃本场掉箱继续主线。新手初始零贴纸，凭券或冠军网球抽取。',[
   ('night9/ops/pass2/@-return','开箱后回宝箱页','收下奖励后可接着看其他箱子。'),
   ('night10/ops/pass2/@-empty','初始零贴纸','未抽中的图案只供预览。'),
   ('night10/ops/pass2/@-worn','选触发时机','可以换槽、替换或卸下。')]),
 ('满星重赛','打完一百关，还能回来补星','收藏册可查看缺星位置。重赛能保留已取得的技巧星，集齐 300 星后仍可再战冠军。',[
   ('album/night5/@-grand','巡回赛总览','查看十馆征服进度。'),
   ('album/night5/@-missing-star','寻找缺星关','通过奖杯页返回对应球场。'),
   ('album/night5/@-all-stars','满星之后','可以再次挑战决赛。')]),
]
for _,_,_,items in groups:
    for pattern,_,_ in items:
        for size in ('640','800'):
            path = base / (pattern.replace('@',size)+'.png')
            assert path.is_file(), path

html="""<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>热浪网球 · 海岛巡回赛试玩导览</title>
<style>
*{box-sizing:border-box}body{margin:0;font:16px/1.6 "Microsoft YaHei",system-ui,sans-serif;background:#041731;color:#f4fbff}
main{max-width:1140px;margin:auto;padding:24px clamp(12px,3vw,40px) 56px}
header,.tools,nav,.sizes{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
header,.tools{justify-content:space-between}header{padding-bottom:16px;border-bottom:1px solid #295079}
b{font-size:21px;font-weight:950;color:#ffdf57}a{color:#a3ebff;text-underline-offset:4px}
.live,button{border:1px solid #537ba9;padding:8px 14px;border-radius:11px;color:white;background:#143763;cursor:pointer;font:inherit;font-weight:700;text-decoration:none;min-height:44px}
.live{color:#062147;background:#ffdc53;border-color:#f3bc21}
nav{padding:21px 0}nav button{flex:auto}button:hover{border-color:#d7faff}button[aria-pressed=true]{color:#05234c;background:#8ee9ff;border-color:#b5f1ff}
h1{font-size:clamp(23px,3vw,32px);margin:0;line-height:1.35}p{margin:10px 0 16px;color:#c6ddf6}
small{color:#96c0df}#deck{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}
article{display:flex;flex-direction:column}article p{font-size:14px;margin:4px 0 0}
article img{width:100%;height:auto;display:block;border-radius:17px;border:1px solid #5387c2}
article h2{font-size:18px;margin:12px 0 0;color:#ffdf57}
footer{margin-top:30px;padding-top:18px;border-top:1px solid #295079}footer p{font-size:14px}
@media(max-width:690px){main{padding-top:14px}nav{display:grid;grid-template-columns:repeat(2,1fr);padding:14px 0}button{font-size:14px;padding:6px}#deck{grid-template-columns:1fr;max-width:385px;margin:auto}.tools{align-items:start;flex-direction:column}article h2{margin-top:6px}b{font-size:17px}.live{font-size:14px}article img{border-radius:12px}}
</style>
<main><header><b>热浪网球 / 海岛巡回赛</b><a class="live" href="http://127.0.0.1:8787/" target="_blank" rel="noopener">本机试玩 ↗</a></header>
<nav aria-label="试玩路线"></nav><section aria-live="polite"><div class="tools"><h1></h1>
<div class="sizes" aria-label="屏幕尺寸"><button data-height="640">短屏 640</button><button data-height="800">长屏 800</button></div></div>
<p id="story"></p><div id="deck"></div></section>
<footer><a href="index.html">打开历次截图与搜索</a><p>截图来自多轮 Edge 触控模拟，包含预置解锁和隔离存档。点击画面查看原图。各次测试的分数、球员和星数可能不同。本机试玩打开正常游戏，测试档不会随之加载。</p>
<small>2026.12.29　M3 / M4　仅供本机验收</small></footer></main>
<script>
const sets=DATA,nav=document.querySelector('nav'),sizes=document.querySelectorAll('[data-height]');
let height='640',active=0;
sets.forEach(([label],i)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{active=i;render()};nav.append(b)});
sizes.forEach(b=>b.onclick=()=>{height=b.dataset.height;render()});
function render(){
 const [,heading,story,items]=sets[active];
 document.querySelector('h1').textContent=heading;
 document.querySelector('#story').textContent=story;
 [...nav.children].forEach((b,i)=>b.setAttribute('aria-pressed',i===active));
 sizes.forEach(b=>b.setAttribute('aria-pressed',b.dataset.height===height));
 const deck=document.querySelector('#deck');deck.replaceChildren();
 items.forEach(([path,title,desc])=>{
  const article=document.createElement('article'),a=document.createElement('a'),img=new Image(),h=document.createElement('h2'),p=document.createElement('p');
  img.src=path.replace('@',height)+'.png';img.alt=title;img.width=360;img.height=Number(height);
  a.href=img.src;a.target='_blank';a.rel='noopener';a.append(img);
  h.textContent=title;p.textContent=desc;article.append(a,h,p);deck.append(article);
 });
}render();
</script></html>"""
(base/'试玩导览.html').write_text(html.replace('DATA',json.dumps(groups,ensure_ascii=False)),encoding='utf-8')
