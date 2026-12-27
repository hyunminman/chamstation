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
