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

def get_rows():
    files = sorted(ROOT.glob('places_*.json'))
    if files:
        print('기존 연결 확인 결과를 사용합니다.', files[-1].name)
        return json.loads(files[-1].read_text(encoding='utf-8-sig'))
    warnings.simplefilter('error',getpass.GetPassWarning)
    key = os.environ.get('GENRANK_API_KEY') or getpass.getpass('GenRank API 키를 붙여넣고 Enter (입력은 보이지 않아요) > ')
    key = key.strip()
    if not key or not key.isascii() or not key.isprintable() or ' ' in key:
        raise SystemExit('키만 붙여넣으세요. Bearer 문구는 제외합니다.')
    rows = []
    for slug in SLUGS:
        print('질문을 불러오는 중 …', slug)
        req = Request(BASE+'/api/v2/questions/'+slug+'/results?language=ko',
                      headers={'Authorization':'Bearer '+key,'Accept':'application/json'})
        try:
            with build_opener(NoRedirect()).open(req,timeout=15) as r:
                rows.append(extract(json.load(r),slug))
        except HTTPError as err:
            print('HTTP',err.code,{401:'키 확인',403:'권한 확인',429:'호출 한도 확인'}.get(err.code,'질문 조회 실패'))
            if err.code in (401,403,429):
                break
        except (URLError,OSError,KeyError,ValueError,TypeError,AttributeError):
            print('연결 지연 또는 응답 오류. 네트워크와 API 문서를 확인하세요.')
    return rows

def build(rows):
    found, notices = [], []
    for j,slug in enumerate(SLUGS):
        url = BASE+'/ko-kr/q/'+slug
        row = next((x for x in rows if x.get('source') == url),None)
        label = ['강남 카페','실내 명소'][j]
        if not row:
            notices.append(label+' 질문은 결과를 받지 못해 제외했어요.')
            continue
        week = date.fromisoformat(row['week']).isoformat()
        hits = {}
        for item in row['places']:
            name = item['name'].strip()
            n = normalize(name)
            if n not in DIRECTORY or not item.get('models'):
                continue
            hits.setdefault(n, [name, set()])[1].update(item['models'])
        if not hits:
            notices.append(label+' 질문에서 시범 구간과 일치하는 장소가 없어요.')
        for n,(name,models) in hits.items():
            found.append((name,DIRECTORY[n],url,week,len(models),row['question']))
    if not found:
        raise SystemExit('연결된 장소가 없어 새로 만들지 않았습니다. 기존 JSON을 폴더 밖으로 옮긴 후 키로 다시 실행하거나 API 결과를 확인하세요.')
    found.sort(key=lambda x:(-x[4],x[1],x[0]))
    template = (ROOT/'template.html').read_text(encoding='utf-8')
    cards = []
    for i,(name,s,url,week,count,question) in enumerate(found):
        cards.append(f'<article><button data-pick="{i}" aria-pressed="false">{escape(name)} <b>{STATIONS[s]}역</b></button>'
                     f'<small>{count}개 AI 언급 · <a href="{url}" title="{escape(question)}">{week} 주 원문 ↗</a></small></article>')
    content = {'CARDS':''.join(cards),'NOTICE':' '.join(notices),
               'ENDS':json.dumps([p[1] for p in found]),'COUNT':str(len(found)),
               'SOURCE':found[0][2],'WEEK':found[0][3],
               'FIRST':escape(found[0][0]),'LAST':STATIONS[found[0][1]]}
    output = re.sub(r'@@([A-Z]+)@@',lambda m:content[m[1]],template)
    out = ROOT/'docs'
    out.mkdir(exist_ok=True)
    tmp = out/'index.tmp'
    tmp.write_text(output,encoding='utf-8')
    tmp.replace(out/'index.html')
    print('완료 | 장소',len(found),'개 | docs/index.html')

if __name__ == '__main__':
    try:
        build(get_rows())
    except (getpass.GetPassWarning,KeyboardInterrupt,EOFError):
        raise SystemExit('일반 터미널에서 다시 실행하세요.')
    except (KeyError,TypeError,ValueError,AttributeError,OSError):
        raise SystemExit('파일 형식이나 쓰기 권한을 확인하세요. 문제가 계속되면 places_ 파일을 옮기고 다시 실행하세요.')
