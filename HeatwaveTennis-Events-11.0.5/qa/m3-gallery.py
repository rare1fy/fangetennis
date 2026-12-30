"""Build a local, dependency-free screenshot index from the M3 and M4 playtests."""
from pathlib import Path
from html import escape

base = Path(__file__).resolve().parents[1] / 'qa-output/m3'
groups = [
    ('当前大厅和选人切换','polish16/final','lobby step1 step2 step3 step4 step5 pick medal finish'),
    ('当前巡回赛和奖励','polish16/final','map rewards ready encounter daily revenge'),
    ('球员头像进阶','profile18/pass3','new legacy locked prerequisite master lobby almost ace reload full'),
    ('基础拍与对打轨迹','trails/final','preview-trail-surf match-trail-surf match-trail-tide match-party mid far impact lift'),
    ('双端实战复查','night12/render/final16','match skill own other'),
    ('大厅与球员徽章','hall/pass4','lobby pick album returned hero0 hero2 hero3 hero4 hero5 finish'),
    ('我的球场与剧情首遇','hall/pass4','trail trail2 trail3 balls rackets tide map level intro replay'),
    ('联机成包双端对打','night12/render/final15','match rally skill own other'),
    ('联机输入与抬指','online-final/input/rally','turn drag released'),
    ('第四馆单指全程与星璃入队','night11/fourth/baseline/@','home map stage start lv31-1-result lv32-1-wind lv32-consent lv36-1-wind lv38-1-result lv39-1-wind lv39-consent lv40-1-wind lv40-1-result boss master sail next events daily daily-1-result restart'),
    ('新队友回访与第五馆','night11/reunion/pass1','visit-award visit-preview visit-back visit-start'),
    ('星璃回访返回颁奖','night11/reunion/pass2','visit-award visit-preview visit-back visit-onward'),
    ('颁奖页预览新挑战','night11/invite/pass1','special-award special-preview special-back special-start revenge-award revenge-preview revenge-back revenge-start'),
    ('颁奖后继续主线','night11/invite/pass2','special-award special-preview special-onward revenge-award revenge-preview revenge-onward'),
    ('第四馆日常与每周奖励','night11/ops/pass2','locked first urgent last paid done weekly near open receipt tomorrow crown'),
    ('三场转六场及换人','night11/arena/pass2','trial-award trial-entry trial-confirm trial-reload trial-restore trial-retire trial-stay won-entry won-six won-result won-ready won-away won-restore loss-entry loss-confirm loss-cancel loss-reload loss-six loss-result loss-ready loss-away loss-restore'),
    ('星璃首场与周奖','night11/arena/live','award entry six result-point result next ready away restore'),
    ('双端实战与必杀（独显）','night11/render/gpuArt','match own other skill'),
    ('双端实战与必杀（软件）','night11/render/softA','match own other skill'),
    ('摇杆底盘调整前','night11/stick/before','other angled'),
    ('摇杆底盘调整后','night11/stick/after','other angled'),
    ('夜瞳回访与下一位队友', 'night10/stamps/pass{phase}/@', 'home album stage consent stamp-point stamp-result fourth locked map restart'),
    ('星璃集齐印章后换拍', 'night10/stamps/final-pass{phase}/@', 'home album stage consent stamp-point stamp-result preview worn map restart'),
    ('第三馆全程单指（复跑）', 'night9/third/after/@', 'home map stage start lv24-consent lv25-1-ice lv25-1-result lv28-1-result lv29-1-ice lv29-1-result lv29-consent lv30-1-ice lv30-1-result boss sail next events daily daily-1-result restart'),
    ('三张免费券与贴纸搭配','night10/ops/pass2','empty first cancelled second worn removed-draft after-removal third switched replaced'),
    ('入队进度与传奇试戴','night10/ops/pass2','locked shared elite legend preview double using double-back fielded'),
    ('三场擂台与跨周','night10/arena/pass2','award trial quit loss restart first pick ready retire retire-double replay again second result-monday monday reload new-run'),
    ('单指擂台实玩','night10/arena/live','first-point first pick second-point second next final third-point third finished monday reload new-run'),
    ('硬件双端实房原画','night10/render/gpuBaseA','dual'),
    ('硬件双端实房蒙皮测试','night10/render/gpuMaskA','dual'),
    ('软件双端实房原画','night10/render/baseA','dual'),
    ('软件双端实房蒙皮测试','night10/render/maskA','dual'),
    ('必杀条头像改前', 'night11/portrait/before','atlas0 atlas1 timing0 timing1'),
    ('必杀条头像取景', 'night11/portrait/pass2','atlas0 atlas1 timing0 timing1'),
    ('角色转身近景（高清）','night10/render/gpuTurn','angle6-reference angle6-candidate angle15-reference angle15-candidate'),
    ('换装与残影对照','night10/render/softPlay','echo-reference echo-candidate'),
    ('下一位球员与各馆新目标', 'night9/route/pass3', 'first one joined half normal ice nine ten mid consent seven eight last boss next event league trail ice-elite rotation cup replay'),
    ('首通结算旧画面', 'night9/route/before', 'ice nine ten mid seven eight last cup'),
    ('冰面提示与进度', 'night9/ice/pass2', 'live first done owned'),
    ('第三馆全程单指（改前）', 'night9/third/baseline/@', 'home map stage start lv24-consent lv25-1-ice lv25-1-result lv29-1-ice lv29-1-result lv29-consent lv30-1-ice lv30-1-result boss sail next events daily daily-1-result restart'),
    ('补星重赛和选关', 'night9/chain/pass3', 'free-again free-again-next full-again full-again-next full-again-consent free-won free-won-next full-won full-won-next full-won-consent'),
    ('颁奖进擂台','night9/arena/ceremony','gym3-award gym3-double gym3-return gym3-start gym6-award gym6-double gym6-return gym6-start'),
    ('双端角色负载基线', 'night9/render/baseA', 'dual'),
    ('角色背面剔除候选（对照）', 'night9/render/maskA', 'dual'),
    ('角色背面剔除反序（对照）', 'night9/render/maskB', 'dual'),
    ('角色转身同帧复核', 'night9/render/safeTurn', 'angle5-reference angle5-candidate angle12-reference angle12-candidate'),
    ('角色跑动同帧复核', 'night9/render/safePlay', 'dash-reference dash-candidate return-reference return-candidate'),
    ('擂台晋级与夺冠换人', 'night9/arena/pass2', 'entry-double semi-in semi-pick semi-ready final-in final-pick final-ready final-loss loss last-loss out-double restart crown crown-double winner switch-double switch-reload new-run replay-pick all'),
    ('开箱回流与首张贴纸', 'night9/ops/pass2', 'full tray loot return star-reward ticket empty draw receipt first entry restart stage playing five second-receipt keep preserved'),
    ('错过一星，找回闪电摩托艇', 'night8/return/pass2/@', 'home album cup prizes stage consent boost-point boost-result remaining granted dock restart'),
    ('初次满星，换船出海', 'night8/return/sail-equip-jet/@', 'win boss master sail next'),
    ('球拍试用期间领满星外观', 'night8/return/trial/@', 'loss master road'),
    ('风铃回访后预览下一枚', 'night8/return/stamp3/@', 'consent stamp-result appearance wear preview next restart'),
    ('风铃回访与印章', 'night8/return/stamp2/@', 'home album stage consent stamp-point stamp-result appearance wear main restart'),
    ('球场背面剔除，正序双端', 'night8/render/maskA', 'dual'),
    ('球场背面剔除，反序双端', 'night8/render/maskB', 'dual'),
    ('首次合击高清复核', 'night8/render/gpuMask', 'dual'),
    ('球场自动画质复核', 'night8/render/faceAuto', 'opening-candidate rally-candidate left-candidate outside-candidate rain-candidate'),
    ('球场高清复核', 'night8/render/faceHD', 'opening-candidate rally-candidate left-candidate outside-candidate rain-candidate'),
    ('擂台周奖、复活与重开', 'night8/arena/pass2', 'first-win second-win paid advance pick ready end-confirm cancel-end final loss-result loss unavailable video aborted restart-confirm cancel-restart revived out exhausted free-restart'),
    ('三场借装与视频回流', 'night8/offers/pass2', 'free same-set part player stage playing restored permanent permanent-set video busy cancel error retry paid video-back'),
    ('放弃激励后继续道馆', 'night8/offers/zero', 'free declined stage playing won restored'),
    ('第二馆整程触控（复跑）', 'night7/second/after/@', 'home map stage start lv12-consent lv13-1-result lv19-consent lv20-1-result boss sail next events daily daily-1-result restart'),
    ('满箱连战与补星', 'night7/brief/pass2', 'first recruit boost boost-win crowd retry boss stamp replay elite final legacy'),
    ('第二馆整程触控（改前）', 'night7/second/baseline/@', 'home map stage start lv12-consent lv13-1-result lv19-consent lv20-1-result boss sail next events daily daily-1-result restart'),
    ('窄屏活动与跨年', 'night7/events/pass2', 'map stage stage-double map-double day1-win held-result practice-midnight day2-offer day2-win restored rollback'),
    ('跨周防误触与决赛', 'night7/arena/pass2', 'pick pick-near pick-reload final final-reload expired expired-reload cards-0 cards-1 cards-2 cards-3 cards-4 cards-5 cards-6'),
    ('双端初次合击', 'night7/render/finalA', 'dual'),
    ('日夜合击复验（高清）', 'night7/render/finalHD', '10 21 32 43 54 45'),
    ('大厅进度与旧岛奖励', 'night6/hub/pass3', 'late current current-back road claimed claimed-back cooldown ready-map ready-home stage route elite elite-reward'),
    ('四箱倒计时与免费开箱', 'night6/hub/pass3', 'full boxes tray-back silver-first silver-tray silver-drop silver-back silver-home'),
    ('海上活动与跨日恢复', 'night6/events/pass2', 'stage daily back-stage loss won return paid practice restart paid-stage nextday surprise surprise-win surprise-return'),
    ('擂台晋级与换回队长', 'night6/arena/pass2', 'entry pick next mismatch restore ready final-pick double end-confirm back champion failed loss-mismatch revive-ready restart new-round'),
    ('双端回环实战', 'night6/render/finalgpu', 'dual'),
    ('双端导师登场压力测试', 'night6/render/finalgrow', 'dual'),
    ('软件双端实战', 'night6/render/finalsw', 'dual'),
    ('导师形象高清复核', 'night6/render/fullHD', '10-primary 21-primary 32-primary 43-primary 45-primary 54-primary'),
    ('首馆单指实玩', 'night5/debut/after/@', '00-home intro-1 intro-4 stage1 lv3-1-result lv4-consent lv9-consent lv10-1-result boss choice gift sail restart stage11'),
    ('新队友与下一岛', 'night5/team/pass2', 'hero-1 hero-2 hero-3 hero-4 hero-5 sail-2 sail-3 sail-4 sail-5 restart'),
    ('最后一球怎么接', 'night5/learn/pass1', 'first short third trial middle'),
    ('首通自选与金箱顺延', 'night5/boxes/pass2', 'gift reward select earned cabinet full-stage full-dialog ready stage paid'),
    ('实战地景（自动画质）', 'night5/render/finalProof', 'ready live return'),
    ('实战地景（高清画质）', 'night5/render/finalHD', 'ready live return'),
    ('通关后再挑战', 'night4/tour/pass3', 'lobby album stage map chain-result chain-next retry-result retry-next full-result full-next full-confirm'),
    ('奖杯与回流', 'night4/tour/pass3', 'prizes prize-pick prize-road prize-receipt prize-return prize-back rematch-result rematch-next final-result master final-cup final-next final-again'),
    ('最后一球与免费借装', 'night4/late/screens', 'before after free'),
    ('合击搭档（自动画质）', 'night4/render/proof2', '10-primary 21-primary 43-primary'),
    ('合击搭档（高清画质）', 'night4/render/proof3', '32-primary 45-primary 54-primary'),
    ('巡回赛与黄金椰子', 'night3/chapters/night4', 'grand souvenir almost perfect-result perfect-ceremony perfect-receipt golden replay'),
    ('十站旅程与回访', 'night3/chapters/pass5', 'vs-3 vs-7 vs-15 vs-16 vs-28 vs-39 vs-50 vs-83 vs-100'),
    ('关键分与试用', 'night3/pace/pass2', 'preview-89 preview-100 tie-5 tie-7 tie-11 lead-11'),
    ('回访补章与满箱确认', 'returns/pass3', 'invite card stage close lost won main four consent open-slot back-to-stage'),
    ('贴纸抽取与领取', 'returns/shop/review-2', '01-locked 02-safe 03-receipt 04-focus 05-equipped 06-reserved 07-pending 08-box 09-back 10-opened 11-complete'),
    ('成长与回访', 'album/night5', 'lobby roster locked stamps stamped collected member legend frame trail-wear boat-wear racket-wear grand missing-star all-stars'),
    ('入队与晋级', 'album/night5', 'recruit details'),
    ('六个后程节点', 'album/release', 'before-50 cup-50 sail-50 cup-60 sail-60 cup-70 sail-70 cup-80 sail-80 cup-90 sail-90 cup-100 sail-100'),
    ('领奖直达擂台', 'arena/entry', '30-@-trophy 30-@-schedule 60-@-trophy 60-@-schedule'),
    ('冠军擂台', 'arena/polished', 'locked trial schedule versus skill choice second paused resume-ready loss revive out final crown all-champions daily-limit free-restart restart-confirm retire-confirm retired'),
    ('满箱与激励', 'offers/review-3', 'full gold silver part loan trial extra return-full return-stamped safety'),
    ('后程补星', 'offers/late-b', 'new-prize new-prize-road new-prize-received near-prize final-prize'),
    ('击球与胜利动作', 'render/art-verified', 'court drive backhand contact partner finish fist salute legend tide tide-back'),
    ('新档前五关触控（早期对照）', 'offers/first-five-night2', '00-home 01-intro-1 01-intro-2 01-intro-3 01-intro-4 02-stage1 03-level1-try1-result 03-level2-try1-result 03-level3-try1-result 03-level4-try1-result 03-level5-try1-result 08-no-drop 12-replay-result'),
]
html = ["""<!doctype html><html lang=zh-CN><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>热浪网球 · 夜间试玩</title>
<style>
body{margin:0 auto;max-width:1500px;background:#071b37;color:#e4f6ff;font:16px/1.6 "Microsoft YaHei",sans-serif;padding:4vw}
h1{margin:0;font-size:clamp(26px,4vw,42px);color:#ffda53}p{max-width:52em}header{position:sticky;top:0;padding:.7em 0;background:#071b37ee;z-index:1}
details{scroll-margin-top:6em}header{display:flex;flex-wrap:wrap;gap:.4em}button,summary{cursor:pointer;font:inherit;font-weight:700}button{margin-right:0;border-radius:.6em;border:0;padding:.5em 1em;background:#17437b;color:white}
button[aria-pressed=true]{color:#061937;background:#ffda53}details{margin:1em 0}summary{font-size:1.25em;padding:.6em;background:#0e3159;border-radius:.5em}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(275px,100%),1fr));gap:1.25em;padding:1em 0}figure{margin:0;max-width:380px}
@media(max-width:610px){button{font-size:13px;padding:.55em}summary{font-size:16px}}img{display:block;width:100%;border-radius:.7em}figcaption{padding:.4em;color:#a4dbfc}a{color:#7be9ff}
header{align-items:center}input{font:inherit;box-sizing:border-box;min-width:0;flex:1 1 16em;border-radius:.6em;padding:.46em .8em;background:#eff8ff;color:#082448;border:1px solid #6daae6}
output{color:#a3dfff;font-weight:600}input:focus-visible,button:focus-visible,summary:focus-visible{outline:3px solid #66efff;outline-offset:2px}
@media(max-width:580px){header button{padding:.5em .65em;font-size:14px}input{flex-basis:65%}output{font-size:14px}details{scroll-margin-top:9em}}
</style>
<h1>热浪网球 · 夜间试玩</h1>
<p>单手竖屏 · M3 / M4。点图可看原始截图。首馆从新档开始，第二至四馆预设此前道馆已通关。两种屏幕下都用脚本读取落点、单指拖动摇杆。专题验证另用预设进度和赛果，动作取自固定模拟帧。保留早期对照画面，版本以最新迭代记录为准。</p>
<header><button data-view="" aria-pressed=true>全部</button><button data-view="640">短屏 640 / 568</button><button data-view="800">长屏 800 / 730</button><input type=search aria-label="筛选主题或截图名称" placeholder="搜索擂台、补星或 lv29"><output aria-live=polite></output></header>
<p id=empty hidden>没有匹配的画面。请换用“回访”“擂台”或“贴纸”等关键词。</p>"""]
count=0
for i,(title,folder,keys) in enumerate(groups):
    entries=[]
    for key in keys.split():
        for height in ([''] if 'first-five' in folder else ['640','800']):
            if folder=='night8/return/stamp2/@' and ((height=='640' and key=='main') or (height=='800' and key in ('appearance','wear'))):
                continue
            if folder=='arena/polished':
                if height=='800' and key in ('paused','resume-ready','final','crown','all-champions'): continue
                if height=='640' and key in ('daily-limit','free-restart','restart-confirm','retire-confirm','retired'): continue
            path_folder=folder.replace('@',height)
            if '{phase}' in folder:
                first = (height == '640') != ('final-' in folder)
                path_folder=path_folder.replace('{phase}', '1' if first else '2')
            name=key.replace('@',height) if '@' in key or not height or '@' in folder else height+'-'+key
            if key=='dual':
                name='dual1' if height=='640' else 'dual2'
            if 'night7/events' in folder or 'night8/offers' in folder:
                name=('568' if height=='640' else '730')+'-'+key
            path=base/path_folder/(name+'.png')
            if not path.is_file():
                print('Missing:',path)
                continue
            link=escape(path.relative_to(base).as_posix())
            if '@' in folder or key=='dual':
                name=height+'-'+name
            entries.append(f'<figure data-size="{height or 640}"><a href="{link}"><img loading="lazy" src="{link}" alt="{escape(name)}"></a><figcaption>{escape(name)}</figcaption></figure>')
    count+=len(entries)
    html.append('<details'+(' open' if i==0 else '')+'><summary>'+title+' · '+str(len(entries))+'</summary><section>'+''.join(entries)+'</section></details>')
html.append("""<script>
const filters=document.querySelectorAll('[data-view]')
const query=document.querySelector('input')
const groups=Array.from(document.querySelectorAll('details'), d=>{
 const title=d.querySelector('summary')
 const name=title.textContent.replace(/ · [0-9]+$/, '')
 const images=Array.from(d.querySelectorAll('figure'), f=>({f,key:(name+' '+f.textContent).toLowerCase()}))
 return {d,name,title,images}
})
let size=''
function update(){
 const text=query.value.trim().toLowerCase()
 let count=0
 for(const {d,name,title,images} of groups){
  let n=0
  for(const {f,key} of images){
   f.hidden=(size!==''&&f.dataset.size!==size)||!key.includes(text)
   if(!f.hidden)n++
  }
  d.hidden=!n
  title.textContent=name+' · '+n
  count+=n
 }
 document.querySelector('output').textContent=count+' 张'
 document.querySelector('#empty').hidden=count!==0
}
filters.forEach(b=>b.onclick=()=>{
 size=b.dataset.view
 filters.forEach(t=>t.setAttribute('aria-pressed',String(t===b)))
 update()
})
query.oninput=update
update()
</script></html>""")
(base/'index.html').write_text(''.join(html), encoding='utf-8')
print(count, 'images')
