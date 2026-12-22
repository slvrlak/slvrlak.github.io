# SILVERLAKE 사이트 관리 지침

공개 주소: https://slvrlak.github.io · 비용 0원 유지 · 답변은 한국어, 화면 문구는 영어.

## 무엇을 어디서 고치나
| 구분 | 위치 | 이런 요청 |
|---|---|---|
| 콘텐츠 | `content.json`, `assets/` | 링크, 앨범, 곡, 커버 |
| 디자인 | `src/styles.css` | 색, 간격, 글자, 배경 |
| 제작과 검사 | `build.mjs`, `tests/` | 새 기능이 필요할 때만 |
| 배포와 복구 | `.github/` | 배포 방식이 바뀔 때만 |

한 요청에서는 해당 구분의 파일만 고친다.

## 자주 하는 요청
- **커버 변경:** `python tools/cover.py "원본 파일"`. 커버, 공유 이미지, 아이콘이 함께 바뀐다. `cover.alt`도 새 그림에 맞게 영어로 고친다.
- **새 대표 앨범:** `album.title`, 네 곳의 `album_url`, 커버를 바꾼다. 이전 앨범은 `more_releases`로 옮긴다.
- **곡이나 앨범 추가:** `more_releases`에 `{"title": "...", "url": "..."}`를 넣는다.
- **링크 변경:** 해당 `album_url`, `artist_url`, `url`만 고친다. 받은 주소가 본인 작품인지 페이지 제목과 곡으로 확인한다. Silver Lake라는 동명 아티스트가 있으므로 이름만으로 판단하지 않는다.
- **이전 버전 복구:** `gh workflow run site.yml --ref main -f restore=previous`, 또는 `live-` 태그 이름. 이 명령이 막힌 환경에서는 `gh api -X POST repos/slvrlak/slvrlak.github.io/actions/workflows/site.yml/dispatches -f ref=main -f 'inputs[restore]=previous'`.

## 순서
1. `git pull` 후 수정
2. `python tests/rules.py`, `node build.mjs`, `node preview.mjs`를 켠 채 `python tests/site.py http://localhost:4173`
3. 화면(`shots/`)을 직접 보고 커밋, `main`에 푸시
4. Actions의 "공개 주소 검사"까지 통과한 것을 확인하고 나서야 완료라고 말한다. 확인하지 못한 것은 미검증이라고 말한다.

## 금지
- 유료 서비스, 결제 등록, 추적 스크립트, 생성형 AI 이미지와 영상
- 비밀키, 토큰, 음원 원본, 미공개 자료, 출처가 확인되지 않은 이미지와 영상을 저장소에 넣는 것
- 검사를 끄거나 느슨하게 고쳐서 통과시키는 것
- `git push --force`, `live-` 태그 삭제
- 사용자가 고르지 않은 로고나 심볼을 새로 만드는 것
