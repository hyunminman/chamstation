# 참을역

[참을역 바로 열기](https://hyunminman.github.io/chamstation/) · 서울 2호선 강남 → 잠실 방면 · 회원가입 없이 이용 가능

강남에서 2호선을 타고 잠실 쪽으로 갈 때, 갑자기 화장실이 급해질까 걱정되는 사람을 위한 모바일 웹입니다. GenRank.com API에서 찾은 장소를 누르면 이용 역까지의 경로에서 어느 역에 내리더라도 계단과의 문 간격이 되도록 작은 탑승 위치를 계산합니다. 이미 탔다면 **지금 급해요**에서 역과 현재 문을 선택하세요.

## 실행

1. Python 3.9 이상을 설치한 PC에서 압축을 전부 풉니다. 별도 패키지는 필요 없습니다.
2. 기존 check_genrank.py로 받은 실제 places_날짜_시간.json이 있다면 build.py 옆에 복사합니다. 파일이 여러 개면 파일명 기준 마지막 것을 사용합니다. 이 과정은 생략할 수 있습니다.
3. Windows에서는 start.cmd를 더블클릭합니다. 터미널에서는 이 폴더에서 `python -X utf8 build.py`를 실행합니다. macOS는 `python3 build.py`를 사용합니다.
4. 기존 파일이 없으면 [GenRank](https://www.genrank.com/data/api)에서 발급받은 키만 붙여넣고 Enter를 누릅니다. 입력은 보이지 않습니다. 환경 변수 GENRANK_API_KEY도 지원합니다. 소스나 공개 파일에 키를 적지 마세요.
5. 완료 메시지와 docs/index.html을 확인하세요. 첫 화면에서 실제 장소 이름과 측정 주가 보이고 장소를 누르면 역이 바뀌는지 확인합니다. 같은 역에 있는 장소는 결과가 같습니다.

## 데이터와 계산

- 출처: GenRank.com
- [강남 카페](https://www.genrank.com/ko-kr/q/places-cafes--seoul-gangnam) · GET /api/v2/questions/places-cafes--seoul-gangnam/results?language=ko
- [실내 명소](https://www.genrank.com/ko-kr/q/travel-attractions-best-general-2) · GET /api/v2/questions/travel-attractions-best-general-2/results?language=ko
- 공식 API의 정상 응답에서 장소별로 언급한 모델을 중복 제거한 뒤 질문별로 셉니다. 역과 연결한 이름만 표시합니다. 공식 순위가 아니며 같은 시설도 다른 이름으로 표시될 수 있습니다. 구간과 장소의 대응은 직접 지정한 예시로 최단 경로를 보장하지 않습니다.
- 10칸 × 4개 문에서 강남 출발 후 목적지까지 각 역의 계단 근처 문과의 최소 간격을 구합니다. 역별 간격 중 최대가 가장 작은 문을 고릅니다. 동점이면 총 간격과 문 번호 순입니다. 모든 후보를 비교할 때는 같은 진행 방향이므로 가장 먼 목적지까지 계산합니다.
- [서울교통공사 화장실 자료](https://www.data.go.kr/data/15044453/fileData.do), [2호선 자료](https://www.data.go.kr/data/15041255/fileData.do), K지하철의 빠른 하차 정보와 [2147번 열차 예시](https://meis.kr/m/mTimetable.jsp?AFC=211&Sel=0&Tno=2147&Week=0&line=102)를 참고해 필요한 항목을 정리했습니다. 역별 링크는 화면 아래에 있습니다. 도보는 사용자가 가정한 값이며 계단에서 화장실까지의 실제 동선, 개방 상태와 대기 시간은 확인하지 않았습니다.
- 브라우저는 생성된 HTML만 읽습니다. 주간 갱신 시 기존 places_ 파일을 폴더 밖으로 이동한 뒤 다시 실행하고 docs/index.html을 교체해 커밋하세요. 한 질문만 성공해도 일치한 장소를 표시합니다. 결과가 전혀 없으면 기존 사이트를 유지하며 실패를 알립니다. 401은 키, 429는 호출 한도를 확인하세요.

## 배포와 제작 과정

GitHub Pages에서 main 브랜치의 docs 폴더를 배포합니다. API 키와 원본 JSON 파일은 커밋하지 않습니다.

참가자가 지하철 화장실 시간 비교 아이디어를 제안했습니다. ChatGPT와 Codex를 활용해 기능 구체화, 화면 설계, 코드 작성, 테스트, 문구 작성 및 배포를 진행했습니다.
