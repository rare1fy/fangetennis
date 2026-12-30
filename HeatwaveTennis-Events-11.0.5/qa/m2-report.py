# Run from the game root after generating the two matched traces and the four route samples.
import csv,collections,ast
def put(path,s):
 path.write_text(s,encoding='utf-8')
from urllib.parse import quote
from pathlib import Path
o=Path('qa-output/m2')
def rows(name):
 with (o/(name+'.csv')).open(encoding='utf-8-sig') as f:
  data=csv.reader(f);next(data)
  return {tuple(r[:5]):r for r in data}
a,b=[rows(n) for n in ('reference','after')]
assert a.keys()==b.keys() and len(a)==86400
assert not any(a[key][:32]!=r[:32] for key,r in b.items() if not r[32])
def table(by):
 groups=collections.defaultdict(list)
 for k,r in b.items():groups[by(r)].append(k)
 result=['| 分组 | 样本 | 原版胜率 | M2 胜率 | 原版三星 | M2 三星 | 融合 | 大招 | 合体 | 二阶可用 |','| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |']
 for name,keys in sorted(groups.items()):
  scores=[f'{sum(int(x[k][i])==n for k in keys)/len(keys):.2%}' for i,n in [(5,1),(35,7)] for x in (a,b)]
  counts=[str(sum(int(b[k][i]) for k in keys)) for i in (11,13,15,17)]
  result.append('| '+' | '.join([name,str(len(keys))]+scores+counts)+' |')
 return '\n'.join(result)
report="""# T18 · 海岛机制平衡复测

读取 698baa4 和本次比赛源码，分别用相同脚本、种子、角色、配装和输入模型跑完 86,400 场。每关 6 名角色 × 12 套配置 × 12 个种子，反应水平分为三档。模拟器能直接读取预测落点，胜率只用于版本间比较。融合、大招、合体、二阶为新版我方计数。三星指单场达成。

"""+table(lambda r:'全部')+'\n\n'+table(lambda r:'道馆 %02d'%((int(r[2])-1)//10+1))+'\n\n'+table(lambda r:['赤焰','雷影','霜月','风铃','夜瞳','星璃'][int(r[1])])+'\n\n'+table(lambda r:r[0])+'\n\n'+table(lambda r:['慢响应','中响应','快响应'][int(r[3])])+'\n\n'+table(lambda r:r[32] or '无新增机制')+"""

60 个未加机制的关卡共 51,840 场，逐场核对前 32 列全部一致。40 个专项关共 34,560 场，全部记录至少一次机制机会。100 关均有一次完赛拿满三星的样本。三星率下降意味着原本的追球路线不一定满足专项条件，后续应关注玩家能否理解绕行或收集。

## 路线对照

另跑一组相同种子的四种策略，每种 7,200 场。每种单机制取 4 关 × 6 人 × 12 配装，表中为至少成功处理一次的场数，分母 288。误判策略只对危险区与幻影改变路线。接错假球后可能在后续回合补回。

| 机制 | 普通路线 | 绕行 | 收集 | 误判 |
| --- | ---: | ---: | ---: | ---: |
"""
sets=[rows(x) for x in ['normal','avoid','collect','wrong']]
for m in ['lava','boost','ice','wind','phantom','star']:
 keys=[k for k,r in sets[0].items() if r[32]==m]
 report+='| '+m+' | '+' | '.join(str(sum(int(s[k][34])>0 for k in keys)) for s in sets)+' |\n'
assert len({r[2] for r in b.values() if int(r[35]) == 7}) == 100
assert all(int(r[33]) > 0 for r in b.values() if r[32])
def array(file,name):
 return ast.literal_eval(Path('src/core/'+file+'.ts').read_text(encoding='utf8').split('const '+name+' = ',1)[1].split(';',1)[0])
gyms=array('islandTour','gyms')
events=[e[0] for e in array('data','events')]+['常规场']
report+='\n## 原有球场事件\n\n'+table(lambda r:events[gyms[(int(r[2])-1)//10][(int(r[2])-1)%10]])+'\n'
report+="""
## 专项关的丢分方式

只统计 40 个专项关。按对手最后一拍的类型统计直接得分，剩余为普通球、发球等。该口径不能把某分直接归因于踩冰、跑偏或反应慢。

| 版本 | 对手得分 | 融合直得 | 大招直得 | 合体直得 | 其他 | 我方套装反馈 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
"""
for name,source in [('698baa4',a),('M2',b)]:
 points,fusion,ult,united,gear=[sum(int(source[k][i]) for k,r in b.items() if r[32]) for i in (7,23,25,27,10)]
 report+='| '+name+' | '+' | '.join(map(str,[points,fusion,ult,united,points-fusion-ult-united,gear]))+' |\n'
report+='\n## 逐关对照\n\n'+table(lambda r:'第%03d关'%int(r[2]))+'\n'
put(o/'百关平衡.md',report)
print(report[:320],report[report.index('| lava |',report.index('路线对照')):][:179])
cards=[]
for path in sorted((o/'ui-2').glob('*.png'))+sorted((o/'court'/'surface2').glob('*.png')):
 title=path.stem
 if 'ui-2' in str(path):
  labels=dict(story='序章',stage1='首关',stage3='机制目标',map='奇遇入口',map2='挑战入口',encounter='奇遇',daily='每日',revenge='复仇',locked='解锁条件',versus='开赛',reward='奖励',claimed='下次奇遇',tray='连续开箱',empty='空宝箱栏')
  title=title[:4]+labels[title[4:]]
 img=quote(path.relative_to(o).as_posix())
 cards.append(f'<figure data-height="{title[:3]}"><a href="{img}"><img src="{img}" alt="{title}" loading="lazy"></a><figcaption>{title}</figcaption></figure>')
put(o/'画面验收.html',"""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>热浪网球 · M2 实景复核</title>
<style>body{background:#08162e;color:white;font:16px system-ui;margin:4vw}h1{font-size:26px}p{color:#bddbff}main{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(245px,1fr))}figure{margin:0}figcaption{padding:8px 0 20px}img{width:100%;border-radius:14px}button{border:0;background:#c4e7ff;color:#072864;border-radius:8px;padding:10px 17px;margin:0 10px 20px 0;font-weight:bold}button:focus{background:#ffdf42}</style>
<h1>热浪网球 · M2 实景复核</h1><p>场内展示新版熔岩和冰面。海图与挑战页最新画面请看<a style="color:#ffe477" href="../m3/试玩导览.html">双屏试玩导览</a>。Edge 模拟触屏，部分场景预设存档、比分或星数。点图查看原图。</p>
<button onclick="pick('')">全部画面</button><button onclick="pick('640')">360 × 640</button><button onclick="pick('800')">360 × 800</button><main>"""+''.join(cards)+"""</main><script>function pick(h){for(const el of document.querySelectorAll('figure'))el.hidden=!!h&&el.dataset.height!==h}</script></html>""")
print(len(cards))