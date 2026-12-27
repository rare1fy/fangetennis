"""Run python tools/events-fusion-report.py current after node tools/events-next-fusion.cjs current."""
import sys,pathlib,json,gzip,csv,hashlib,math,itertools,io
sys.stdout=io.TextIOWrapper(sys.stdout.buffer,encoding='utf8')
root=pathlib.Path(__file__).resolve().parent.parent
out=root/'review-next/balance'/('fusion-'+(sys.argv[1] if len(sys.argv)>1 else 'current'))
meta=json.loads((out/'manifest.json').read_text(encoding='utf8'))
digest=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
for file,h in meta['files'].items():
    if digest(root/meta['source'].replace('\\','/')/file)!=h: print('CORE CHANGED:',file)
assert digest(root/'tools/events-next-fusion.cjs')==meta['auditHash']
names=meta['names']
groups={}
for f in sorted(out.glob('rows-*.json.gz')):
    for d in json.load(gzip.open(f)):
        assert len(d['rows'])==936*meta['blocks']
        groups[d['solo'],d['mode'],d['pair']]=d
assert len(groups)==130
modes=['普通','满能量','星璃反大招']
ais=['脚本','电脑']
def calc(rows):
    n=len(rows)
    paired=[r for r in rows if min(r[a][0] for a in (6,7,8))>=0]
    def pct(a,k=0):
        sample=rows if k else paired
        return 100*sum(r[a][k] for r in sample)/len(sample)
    diffs=[r[8][0]-r[7][0] for r in paired]
    delta=pct(8)-pct(7)
    ci=196*math.sqrt(max(0,sum(x*x for x in diffs)/len(paired)-(delta/100)**2)/(len(paired)-1))
    return [n,n-len(paired),*(round(x,2) for x in [pct(6),pct(7),pct(8),delta,ci,pct(8)-pct(6),pct(6,1),pct(7,1),pct(8,1),pct(8,1)-pct(7,1),pct(7,3),pct(8,3),pct(7,2),pct(8,2)]),diffs.count(1),diffs.count(-1)]
heads=['对手','类型','主角','导师','招名','样本','未决组','无导师得分%','未融合得分%','融合得分%','净增百分点','单组合近似95%半宽','比无导师增幅','无导师直得%','未融合直得%','融合直得%','直得增幅','未融合3拍内得分%','融合3拍内得分%','未融合对手完美回击%','融合对手完美回击%','由败转胜','由胜转败']
def dump(file,body):
    with (out/file).open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f); w.writerow(heads);w.writerows(body)
def detail(key,d):
    ai,m,p=key
    return [ais[ai],modes[m],names[int(p[0])],names[int(p[1])],d['name'],*calc(d['rows'])]
pairs={k:detail(k,d) for k,d in sorted(groups.items())}
dump('pairs.csv',pairs.values())
summary=[];context=[]
for ai,m in itertools.product(range(2),range(3)):
    rows=[r for (a,b,p),d in groups.items() if (a,b)==(ai,m) for r in d['rows']]
    def roll(rows,id='全体',label='全部'):
        result=[ais[ai],modes[m],id,'全体',label,*calc(rows)]
        result[11]=''
        return result
    summary.append(roll(rows))
    for i in range(6):
        h=[r for (a,b,p),d in groups.items() if (a,b,p[0])==(ai,m,str(i)) for r in d['rows']]
        if h:summary.append(roll(h,names[i]))
    for k,conditions in [(1,enumerate('对阵'+n for n in names)),(2,meta['events']),(3,enumerate(['快反应','中反应','慢反应'])),(4,[(1,'良好'),(2,'完美')]),(5,enumerate(['5比4','8比7']))]:
        for value,label in conditions:
            filt=[r for r in rows if r[k]==value]
            if filt:context.append(roll(filt,label=label))
dump('heroes.csv',summary);dump('conditions.csv',context)
for a in summary:print(*a[:3],a[5:7],a[8:11],a[14:16])
for m in range(3):
    both=[(p,d[4],d[10],pairs[1,m,p][10],d[15],pairs[1,m,p][15]) for (ai,j,p),d in pairs.items() if ai==0 and j==m]
    for row in sorted(both,key=lambda x:x[2]+x[3]):print(m,*row)

strata=[]
for key,d in sorted(groups.items()):
    ai,m,p=key
    for k,conditions in [(2,meta['events']),(3,enumerate(['快反应','中反应','慢反应'])),(4,[(1,'良好'),(2,'完美')]),(5,enumerate(['5比4','8比7']))]:
        for val,label in conditions:
            rows=[r for r in d['rows'] if r[k]==val]
            if rows:strata.append(pairs[key][:4]+[d['name']+' / '+label]+calc(rows))
dump('strata.csv',strata)
