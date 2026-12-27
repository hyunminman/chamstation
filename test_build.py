import json, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
import build

class TestPages(unittest.TestCase):
    def setUp(self):
        self.data=json.loads((build.ROOT/'snapshot.json').read_text(encoding='utf8'))
    def test_public(self):
        pages=list(build.OUT.glob('*.html'))
        for group in self.data.values():
            self.assertTrue(group['counts'])
        for page in pages:
            s=page.read_text(encoding='utf8')
            if '지난 주 참을역' in s: continue
            for v in ('og:image','출처:', 'GenRank.com','canonical','description','추천 탑승 문'):
                self.assertIn(v,s)
            self.assertNotIn('@@',s)
            self.assertNotIn('Bearer ',s)
        for image in ('cafe','indoor'):
            self.assertTrue((build.OUT/(image+'.png')).is_file())
    def test_cached_results(self):
        with patch.object(build,'fetch') as fetch,patch.object(build.sys,'argv',['build.py']):
            for r in self.data.values(): r['week']='2099-01-04'
            build.refresh(self.data,'test')
            fetch.assert_not_called()
    def test_fallback(self):
        slug=build.SLUGS[1]
        old=self.data[slug]
        with patch.object(build.sys,'argv',['build.py','--force']),tempfile.TemporaryDirectory() as tmp,patch.object(build,'OUT',Path(tmp)):
            for error,label in [(TimeoutError(),'시간이 초과'),(HTTPError('url',429,'',{},None),'API 요청 실패'),(lambda *_:dict(counts={}), '장소가 없어요')]:
                with patch.object(build,'fetch',side_effect=error):
                    notices=build.refresh(self.data,'test')
                    build.build(self.data,notices)
                    self.assertIn(label,(Path(tmp)/'index.html').read_text(encoding='utf8'))
                    self.assertEqual(old,self.data[slug])
    def test_models_once(self):
        r=dict(status='ok',model_id='a',entities=[dict(name='코엑스',id='1')])
        row=build.extract(dict(question=dict(text='test'),week_start='2026-12-27',responses=[r,r]),'test')
        self.assertEqual(row['places'][0]['models'],['a'])

    def test_same_weights_for_both_candidates(self):
        # 2026-12-27 실내 명소 집계의 회귀 테스트. 주별 갱신과 무관한 고정 입력.
        fixture={build.SLUGS[1]:dict(week='2026-12-27',question='비 오는 날',
                                     counts={'코엑스':12,'롯데월드':5})}
        with tempfile.TemporaryDirectory() as tmp,patch.object(build,'OUT',Path(tmp)):
            build.build(fixture,[])
            text=(Path(tmp)/'index.html').read_text(encoding='utf8')
            self.assertIn('3-2 · (12×1 + 5×4) ÷ 17 = 1.88',text)
            self.assertIn('7-3 · (12×1 + 5×3) ÷ 17 = 1.59',text)
            self.assertIn('17문 차이',text)
            self.assertIn('@media(max-width:365px)',text)
            self.assertNotIn('@@',text)

    def test_all_weights(self):
        def distance(d,st):
            return min(abs(d-(4*(v//10-1)+v%10-1)) for v in st)
        gaps=[[distance(d,s) for s in build.line['stairs'][1:]] for d in range(40)]
        def winner(j):
            def cost(d):
                g=gaps[d]
                return ((17-j)*max(g[:3])+j*max(g),
                        (17-j)*sum(g[:3])+j*sum(g),d)
            return min(range(40),key=cost)
        self.assertEqual([winner(n) for n in range(18)], [9]+[26]*8+[27]*9)

    def test_only_door_close_at_five_stops(self):
        doors=[car*10+pos for car in range(1,11) for pos in range(1,5)]
        gaps={d:[min(abs(i-doors.index(v)) for v in stair)
                 for stair in build.line['stairs'][1:]] for i,d in enumerate(doors)}
        self.assertEqual(gaps[73],[1,1,1,0,3,0])
        self.assertEqual(gaps[32],[0,1,1,2,1,4])
        self.assertEqual([d for d,row in gaps.items() if sum(g<=1 for g in row)>=5],[73])

    def test_equal_vs_observed(self):
        doors=[car*10+pos for car in range(1,11) for pos in range(1,5)]
        def cost(door,a,b):
            gap=[min(abs(doors.index(door)-doors.index(v)) for v in stair)
                 for stair in build.line['stairs'][1:]]
            return a*max(gap[:3])+b*max(gap),a*sum(gap[:3])+b*sum(gap)
        self.assertEqual(cost(73,1,1),(4,9))
        self.assertEqual(cost(74,1,1),(4,8))
        self.assertEqual(min(doors,key=lambda d:cost(d,1,1)),74)
        self.assertEqual(min(doors,key=lambda d:cost(d,12,5)),73)
