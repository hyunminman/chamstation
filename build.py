"""참을역 | GenRank API 결과로 정적 사이트 만들기. Python 3.9 이상."""
import getpass
import json
from pathlib import Path
from datetime import datetime
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError, URLError
import warnings

SLUGS = ("places-cafes--seoul-gangnam", "travel-attractions-best-general-2")
BASE = "https://www.genrank.com"

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def extract(data, slug):
    places = {}
    for reply in data["responses"]:
        if reply.get("status") != "ok":
            continue
        for item in reply.get("entities", []):
            if not item.get("name") or not item.get("id"):
                continue
            uid = item["id"]
            place = places.setdefault(uid, {"id":uid, "name":item["name"], "models":[]})
            model = reply["model_id"]
            if model not in place["models"]:
                place["models"].append(model)
    return {"question":data["question"]["text"], "week":data["week_start"],
            "source":BASE + "/ko-kr/q/" + slug,
            "places":sorted(places.values(), key=lambda p:-len(p["models"]))}

import os, re
from html import escape
from datetime import date
ROOT = Path(__file__).resolve().parent
STATIONS = ['강남','역삼','선릉','삼성','종합운동장','잠실새내','잠실']
# 사전은 장소와 이용 역을 연결할 때만 사용한다. API에 없는 후보는 표시하지 않는다.
LOOKUP = {
    2: ['노크 커피바 선릉','노크커피바 선릉점'],
    3: ['별마당도서관','코엑스 별마당도서관','스타필드 코엑스몰 별마당도서관',
        '코엑스','삼성동 코엑스','스타필드 코엑스몰','코엑스몰','코엑스 아쿠아리움',
        '씨라이프 코엑스 아쿠아리움','서울 코엑스 아쿠아리움','스타필드 코엑스'],
    6: ['롯데월드 어드벤처','롯데월드 어드벤처 서울','잠실 롯데월드','롯데월드','롯데월드 아쿠아리움',
        '롯데월드몰','롯데월드타워','롯데월드타워 서울스카이','서울스카이','잠실 롯데월드몰']
}
def normalize(s):
    s = re.sub(r'\s+', '', s).lower()
    return re.sub(r'\((?:[a-z.]+|쇼핑몰|잠실|서울|삼성동|코엑스|서울잠실)\)$','', s)

DIRECTORY = {normalize(n):i for i, names in LOOKUP.items() for n in names}

import sys, hashlib, socket
from datetime import timezone,timedelta
from urllib.parse import quote
from time import monotonic

SITE = 'https://hyunminman.github.io/chamstation/'
OUT = ROOT/'docs'
line = json.loads((ROOT/'line.json').read_text(encoding='utf8'))
LABELS = {SLUGS[1]:'비 오는 날 실내 명소',SLUGS[0]:'강남 카페'}
def dump(data):
    return json.dumps(data,ensure_ascii=False,indent=2).replace('<',r'\u003c')
def write(f,text):
    tmp=f.with_suffix('.tmp')
    tmp.write_text(text,encoding='utf8')
    tmp.replace(f)
def fetch(slug,key):
    req=Request(BASE+'/api/v2/questions/'+slug+'/results?language=ko',
                headers={'Authorization':'Bearer '+key,'Accept':'application/json'})
    with build_opener(NoRedirect()).open(req,timeout=12) as res:
        data=extract(json.load(res),slug)
    week=date.fromisoformat(data['week']).isoformat()
    hits={}
    for p in data['places']:
        n=p['name'].strip()
        if normalize(n) in DIRECTORY and p['models']:
            hits.setdefault(n,set()).update(p['models'])
    return dict(week=week,question=str(data['question']),counts={k:len(v) for k,v in hits.items()})

def refresh(cache,key):
    # KST 일요일부터 같은 측정 주는 재요청하지 않는다.
    today=datetime.now(timezone(timedelta(hours=9))).date()
    target=(today-timedelta(days=(today.weekday()+1)%7)).isoformat()
    msgs=[]
    for slug,label in LABELS.items():
        old=cache.get(slug,{}).get('week','')
        if old>=target and '--force' not in sys.argv: continue
        prefix=label+' · '
        t=monotonic()
        try:
            row=fetch(slug,key)
            if not row['counts']:
                msgs.append(prefix+'이번 응답에 구간과 맞는 장소가 없어요.')
            elif row['week']<old:
                msgs.append(prefix+'이전 주 응답이 돌아왔어요.')
            else:
                cache[slug]=row
                if row['week']<target: msgs.append(prefix+'새 측정 결과를 기다리고 있어요.')
                if monotonic()-t>5: msgs.append(prefix+'응답이 늦어졌지만 불러왔어요.')
        except HTTPError as e:
            msgs.append(prefix+'API 요청 실패 ('+str(e.code)+').')
        except (URLError,OSError) as e:
            slow=isinstance(getattr(e,'reason',e),socket.timeout)
            msgs.append(prefix+('응답 시간이 초과됐어요.' if slow else 'API 연결에 실패했어요.'))
        except (KeyError,ValueError,TypeError,AttributeError):
            msgs.append(prefix+'응답 형식이 바뀌었어요.')
    return msgs

def key_for(slug,n):
    return 'p-'+hashlib.sha256((slug+n).encode()).hexdigest()[:12]
def explain(weights,group,score,pick):
    # 전체 여정의 최대 간격은 계단까지의 실제 거리와 다르다.
    def label(n):
        return f'{n//4+1}-{n%4+1}'
    def gaps(n,last):
        return [min(abs(n-((v//10-1)*4+v%10-1)) for v in a)
                for a in line['stairs'][1:last+1]]
    def only(last):
        return min(range(40),key=lambda n:(max(gaps(n,last)),sum(gaps(n,last)),n))
    def terms(n):
        return ' + '.join(f'{count}×{max(gaps(n,i))}' for i,count in weights.items())
    lead=max(weights,key=weights.get)
    solo=only(lead)
    total=sum(weights.values())
    if solo==pick:
        limit=max(gaps(pick,max(weights)))
        return f'{STATIONS[max(weights)]}역까지 계단 쪽 문과 최대 {limit}문 간격', ''
    finding=f'{STATIONS[lead]}역만 보면 {label(solo)}. 후보를 합치면 {label(pick)}. 두 위치는 {abs(pick-solo)}문 차이예요.'
    last=max(weights)
    reach=[sum(g<=1 for g in gaps(d,last)) for d in range(40)]
    if reach.count(max(reach))==1 and reach[pick]==max(reach):
        finding+=f' {label(pick)}은 {last}개 역 중 {reach[pick]}곳에서 계단 쪽 문과 한 문 이내인 유일한 문입니다.'
    detail=''.join(f'<p>{label(d)} · ({terms(d)}) ÷ {total} = {score(d)[0]/total:.2f}</p>' for d in [solo,pick])
    return finding,(f'<h2>{finding}</h2><p>40개 문을 비교한 경로별 최대 간격의 가중평균입니다. 작을수록 유리해요.</p>'
                    +detail+f'<small>출처: <a href="{group["src"]}">GenRank.com · {group["week"]} 주</a></small>')

def cap_evidence(g,items,pick,k=2):
    """JS 없이 첫 HTML에서 읽을 수 있는 검산표. 언급 건수의 합과 문 개수는 별개다."""
    def label(n):return f'{n//4+1}-{n%4+1}'
    total=sum(p['count'] for p in items)
    passed=[]
    for n in range(40):
        gaps=[min(abs(n-(v//10*4+v%10-5)) for v in s) for s in line['stairs'][1:]]
        passed.append(sum(p['count'] for p in items if max(gaps[:p['end']])<=k))
    wins=[label(i) for i,v in enumerate(passed) if v==total]
    exact=' · '.join(wins) if len(wins)<=4 else ', '.join(wins[:4])+' 외'
    return (f'<h2>모든 경유역에서 계단 쪽 문과 {k}문 이내라면?</h2>'
            f'<p>평균 우선 {label(pick)}에서는 AI 언급 {total}건 중 {passed[pick]}건의 경로가 조건을 충족해요. '
            f'전체 {total}건의 경로가 조건에 맞는 문은 40개 중 {len(wins)}개예요. {exact}</p>'
            f'<small>출처: <a href="{g["src"]}">GenRank.com · {g["week"]} 주</a> · 강남 출발, 목적지 역 포함</small>')

def build(cache,msgs):
    OUT.mkdir(exist_ok=True)
    template=(ROOT/'template.html').read_text(encoding='utf8')
    css=(ROOT/'docs/app.css').read_text(encoding='utf8')
    groups=[]
    for slug,label in LABELS.items():
        if slug not in cache: continue
        row=cache[slug]
        items=[dict(name=n,end=DIRECTORY[normalize(n)],count=c,id=key_for(slug,n))
               for n,c in row['counts'].items() if normalize(n) in DIRECTORY and type(c)==int and c>0]
        if items:
            groups.append(dict(label=label,slug=slug,src=BASE+'/ko-kr/q/'+slug,week=row['week'],
                               question=row['question'],items=sorted(items,key=lambda x:-x['count'])))
    if not groups: raise SystemExit('유효한 스냅샷이 없습니다. 기존 배포를 보존합니다.')
    pages=[]
    for group in groups:
        pages.append((group,None,group['slug']+'.html'))
        pages.extend((group,p,p['id']+'.html') for p in group['items'])
    pages.insert(0,(groups[0],None,'index.html'))
    full=dict(groups=groups,**line)
    write(OUT/'routes.js','const DATA = '+dump(full)+';\n')
    data_hash=hashlib.sha256((OUT/'routes.js').read_bytes()).hexdigest()[:10]
    code_hash=hashlib.sha256((ROOT/'docs/app.js').read_bytes()).hexdigest()[:10]
    for g,item,page in pages:
        target=item['name']+' · '+STATIONS[item['end']]+'역' if item else g['label']
        title=escape('참을역 | 강남부터 잠실까지 2호선 화장실과 탑승 문' if page=='index.html' else target+' | 참을역 · 2호선 화장실과 탑승 문')
        context='강남역에서 '+target+'까지' if item else target+' 추천 장소로 가는 길'
        if page=='index.html': context='2호선 강남역에서 잠실역으로 가는 길'
        desc=escape(context+', 중간에 내려도 계단과 가까운 탑승 문을 찾고 개찰구 안팎과 화장실 위치를 확인하세요.')
        url=SITE+('' if page=='index.html' else page)
        items=[item] if item else g['items']
        weights={i:sum(p['count'] for p in items if p['end']==i) for i in sorted({p['end'] for p in items})}
        def score(d):
            gap=[min(abs(d-((v//10-1)*4+v%10-1)) for v in a) for a in line['stairs'][1:]]
            return (sum(w*max(gap[:i]) for i,w in weights.items()),sum(w*sum(gap[:i]) for i,w in weights.items()),d)
        pick=min(range(40),key=score)
        door=str(pick//4+1)+'-'+str(pick%4+1)
        caption=' · '.join(STATIONS[i]+'역 '+str(w)+'건' for i,w in weights.items())
        links=''.join(f'<li><a href="{p["id"]}.html">{escape(p["name"])} · {STATIONS[p["end"]]}역</a> <small>{p["count"]}개 AI 언급 · <a href="{g["src"]}">{g["week"]} 주 원문 ↗</a></small></li>' for p in g['items'])
        finding,proof=explain(weights,g,score,pick)
        rescue=''.join(f'<div><b>{n} · 개찰구 {"밖" if i else "안"}</b><br>{escape(line["signs"][i])}</div>' for i,n in enumerate(STATIONS))
        buttons=''.join(f'<button data-quick="{i}" aria-pressed="false">{n}</button>' for i,n in enumerate(STATIONS))
        contents=dict(RESCUE=rescue,STOPS=buttons,LIMITS=cap_evidence(g,items,pick),DATAHASH=data_hash,CODEHASH=code_hash,CSS=css,FINDING=finding,PROOF=proof,TITLE=title,DESC=desc,URL=url,IMAGE=SITE+('cafe.png' if g['slug']==SLUGS[0] else 'indoor.png'),
            KEY=item['id'] if item else g['slug'],TARGET=escape(target),NAME=escape(g['label']),WEEK=g['week'],SOURCE=g['src'],
            LIST=links,DOOR=door,CAPTION=caption,NOTICE=escape(' '.join(msgs)+(' 표시된 측정 주를 확인하세요.' if msgs else '')),
            QUESTIONS=''.join(f'<a href="{q["slug"]}.html">{q["label"]}</a>' for q in groups))
        html=re.sub(r'@@([A-Z]+)@@',lambda m:contents[m[1]],template)
        write(OUT/page,html)
    valid={p for g,i,p in pages}
    for p in OUT.glob('p-*.html'):
        if p.name not in valid:
            write(p,'<!doctype html><html lang="ko"><meta charset="utf-8"><title>지난 주 참을역</title><p>이 장소는 최신 후보에 없어요. <a href="index.html">이번 주 탑승 문 찾기</a></p></html>')
    write(OUT/'sitemap.xml','<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join(
        '<url><loc>'+SITE+('' if page=='index.html' else page)+'</loc></url>' for g,p,page in pages)+'</urlset>')
    print('정적 페이지',len(pages),'개',*msgs)

if __name__=='__main__':
    f=ROOT/'snapshot.json'
    cache=json.loads(f.read_text(encoding='utf8'))
    messages=[]
    if '--refresh' in sys.argv:
        warnings.simplefilter('error',getpass.GetPassWarning)
        key=(os.environ.get('GENRANK_API_KEY') or getpass.getpass('GenRank API 키 > ')).strip()
        if not key or not key.isascii() or not key.isprintable() or ' ' in key: raise SystemExit('키를 확인하세요.')
        messages=refresh(cache,key)
        write(f,dump(cache)+'\n')
    build(cache,messages)
