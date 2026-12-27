"""빌드한 정적 사이트를 오프라인 미리보기 한 파일로 묶는다."""
import re
from pathlib import Path

root=Path(__file__).resolve().parent
docs=root/'docs'
html=(docs/'index.html').read_text(encoding='utf8')
html=re.sub(r'<script defer src="(?:routes|app)\.js[^"]*"></script>', '',html)
html=html.replace('<body data-key','<body data-preview="1" data-key')
scripts='\n'.join((docs/name).read_text(encoding='utf8') for name in ['routes.js','app.js'])
html=html.replace('</body>', '<script>'+scripts+'</script></body>')
(root/'chamstation-v3-1.html').write_text(html,encoding='utf8')
