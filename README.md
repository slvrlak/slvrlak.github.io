# SILVERLAKE

https://slvrlak.github.io

## 내용 바꾸기

1. [`content.json`](content.json)을 열고 연필 아이콘을 누릅니다. 휴대폰에서도 됩니다.
2. 고친 뒤 **Commit changes**를 누릅니다.
3. 검사 → 공개 → 실제 주소 검사가 자동으로 진행됩니다. 결과는 [Actions](../../actions)에 나옵니다.

| 바꾸고 싶은 것 | 고칠 곳 |
|---|---|
| 앨범 제목 | `album.title` |
| 음악 링크 | `album_url`, `artist_url`. `use`가 `album`이면 앨범, `artist`면 아티스트 페이지로 연결 |
| 다른 곡이나 앨범 추가 | `more_releases`에 `{ "title": "제목", "url": "주소" }` |
| 링크 숨기기 | `"public": false` |
| 플랫폼 로고 끄기 | `"icons": false` |
| 커버 | PC에서 `python tools/cover.py "커버 파일"`. 공유 이미지와 아이콘도 함께 바뀜 |

- 검사에 실패하면 공개하지 않고, 지금 사이트를 그대로 둡니다.
- 공개한 뒤 실제 주소에서 문제가 나오면 마지막 정상 버전으로 자동 복구합니다.

## 이전 버전으로 되돌리기

[Actions → 사이트 배포](../../actions/workflows/site.yml) → **Run workflow** → `restore`에 `previous`를 넣고 실행합니다. 더 예전 버전은 [태그 목록](../../tags)의 `live-` 이름을 그대로 넣습니다.

## GitHub CLI

```
gh workflow run site.yml --ref main -f restore=previous   # 바로 전 정상 버전으로
gh workflow run site.yml --ref main                 # 지금 내용 다시 배포
gh run watch                                   # 진행 상황 보기
```

## PC에서 미리 보기

Node.js 18 이상에서 `build.cmd`, `preview.cmd`를 차례로 실행합니다.

글꼴 Albert Sans는 SIL Open Font License 1.1입니다. 각 플랫폼 로고의 상표권은 해당 회사에 있습니다.
