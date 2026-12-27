"""Rebuild the two-seed comparison after running the next win-rate and fusion tools."""
import csv, json, hashlib, statistics
from pathlib import Path

root = Path(__file__).resolve().parent.parent
old, out = root/'balance-review', root/'review-next/balance'
load = lambda f: json.loads(f.read_text(encoding='utf8'))
def signature(folder):
    h=hashlib.sha256()
    for f in sorted(folder.glob('*.ts')):
        h.update(f.name.encode())
        h.update(f.read_bytes())
    return h.hexdigest()

def games(folder, core):
    batches=[load(folder/f'winrate-{version}.json') for version in ('final','repeat')]
    assert [x['seed'] for x in batches]==[7432,451830]
    assert all(x['hash']==signature(core) and x['matches']==12960 for x in batches)
    return batches[0]['names'], batches[0]['events'], batches[0]['hash'], batches[0]['runs']+batches[1]['runs']
names,events,new_hash,new = games(out,root/'src/core')
_,_,old_hash,prev = games(old,out/'base-core')
for a,b in zip(prev,new):
    assert all(a[k]==b[k] for k in a if k!='games')
    if not {2,4}.intersection([a['i'],a['j']]): assert a==b
def win(rows,i):
    return [sum(g['winner']==i for g in r['games'])*50 for r in rows]
def stats(i,condition=lambda q:True):
    def selected(rows):
        return [r for r in rows if i in [r['i'],r['j']] and condition(r)]
    x,y=win(selected(prev),i),win(selected(new),i)
    ci=lambda v:1.96*statistics.stdev(v)/len(v)**.5
    d=[b-a for a,b in zip(x,y)]
    return [len(x)*2,*[round(v,2) for v in [statistics.mean(x),statistics.mean(y),ci(y),statistics.mean(d),ci(d)]]]
def group(folder,file):
    with (folder/(file+'.csv')).open(encoding='utf-8-sig') as f:
        rows=list(csv.reader(f))[1:]
    return {tuple(row[:4]):row for row in rows}
a,b=[group(f,'pairs') for f in [old/'fusion-current',out/'fusion-final']]
assert len(a)==len(b)==130 and a.keys()==b.keys()
headers=['范围','球员','对阵或条件','比赛数','原胜率%','新胜率%','新胜率95%半宽','差值百分点','差值95%半宽']
styles=['底线','守中','抢网']
with (out/'comparison.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f)
    w.writerow(headers)
    for i,name in enumerate(names):
        w.writerow(['总计',name,'全体',*stats(i)])
        for j,other in enumerate(names):
            if i!=j: w.writerow(['对阵',name,other,*stats(i,lambda r:j in (r['i'],r['j']))])
        for j,mode in enumerate(styles):w.writerow(['策略',name,mode,*stats(i,lambda r:j==r['style'])])
        for j,event in enumerate(events):
            if j!=4:w.writerow(['开局事件',name,event,*stats(i,lambda r:j==r['event'])])
with (out/'balance-report.md').open('w',encoding='utf8') as f:
    put=lambda x: print(x,file=f)
    put('# 夜瞳与冰电融合调整复核\n')
    put('夜瞳在两轮独立测试中分别赢下 49.31% 和 50.46% 的比赛。六人胜率跨度从 20.46 缩至 8.73 个百分点。')
    put('普通移速、时钟、事件和分身揭晓时机均未改动。\n')
    put('## 六人整场胜率\n')
    put('|球员|原版|新版及约 95% 半宽|变化（百分点）|\n|---|---:|---:|---:|')
    for i,name in enumerate(names):
        n,x,y,c,d,e=stats(i)
        put(f'|{name}|{x:.2f}%|{y:.2f}% ±{c:.2f}|{d:+.2f}|')
    put('\n每版 25,920 场 11 分制比赛，每人 8,640 场。两批种子 7432 和 451830，12 种开局事件，保留局末事件、随机导师和融合。三种对称脚本各占三分之一，同种子交换角色和场地，按换边组计算近似误差。调参使用第一批的子集，第二批独立复核。脚本结果不代表真人胜率。')
    put('\n## 夜瞳\n')
    put('19 号基础横向落点由 2.35–3.10 改为 2.65–3.40 米，保留原有空位修正。9 号基础值不变。上一次分身揭晓时，若对手距中线不足 1.22 米，下次符合条件的常规回球按原方向压至横向 5.55 米、纵向 10.1 米，触地后外旋。机会仅保留至下一拍，特殊招式优先，每分清空。训练和教学不触发。\n')
    put('|策略|原版|新版|\n|---|---:|---:|')
    for j,mode in enumerate(styles):
        n,x,y,*_=stats(4,lambda r:j==r['style'])
        put(f'|{mode}|{x:.2f}%|{y:.2f}%|')
    put('\n策略间极差从 61.25 降到 31.25 个百分点。仍有克制关系，夜瞳对雷影胜率 64.47%，对赤焰 35.53%。雷影总胜率下降较多。排除夜瞳与霜月后，其余四人之间的 10,368 场比赛逐场比分、帧数及逐分记录均未改变。详见 [各对阵和事件](comparison.csv)。')
    put('\n## 霜月主攻 × 雷影导师\n')
    put('保留网前 1.95 米的短落点，横向朝空位展开至 4.70 / 4.82 米。拦网、反射和防蹲处理沿用原规则。净增按同导师、同场景下融合与未融合的最终得分率相减，单位为百分点。\n')
    put('|对手|招式|原净增|新净增及约 95% 半宽|新未融合→融合得分率|直得率原→新|\n|---|---|---:|---:|---:|---:|')
    for k,r in b.items():
        if k[2:]==('霜月','雷影'):
            put(f'|{r[0]}|{r[4]}|{float(a[k][10]):+.2f}|{float(r[10]):+.2f} ±{float(r[11]):.2f}|{r[8]}% → {r[9]}%|{a[k][15]}% → {r[15]}%|')
    put('\n130 组，每组 1,872 个起始场景，分别跑无导师、同导师未融合与融合。未决场景排除于最终得分对比，直得率使用全部样本。旧版冰电脚本两招未决 13 / 14 组，新版均为 0。对内置电脑时未融合本就约 96% 得分，当前电脑防斜短球较弱，需真人和实机复核。净增只能在各版内比较，夜瞳改动也会影响同场后续回合。')
    put('\n[全部组合](fusion-final/pairs.csv) · [按球员汇总](fusion-final/heroes.csv) · [分情境](fusion-final/strata.csv)\n')
    put('## 复现\n')
    put('从工程根目录执行，保留 balance-review 原始结果和 review-next/balance/base-core 快照。\n')
    put('~~~\nnode tools/events-next-winrate.cjs final 12 7432\nnode tools/events-next-winrate.cjs repeat 12 451830\nnode tools/events-next-fusion.cjs final 2 5\npython -X utf8 tools/events-next-fusion-report.py final\npython -X utf8 tools/events-next-report.py\n~~~')
    put(f'\n核心版本摘要 SHA-256 由 {old_hash[:12]} 变为 {new_hash[:12]}。')
