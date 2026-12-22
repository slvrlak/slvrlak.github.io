#!/usr/bin/env bash
# Installs the test browsers. A stalled download is stopped and tried again.
for n in 1 2 3; do
  if timeout -k 10 200 bash -c 'pip install -q -r tests/requirements.txt && playwright install --with-deps chromium webkit'; then exit 0; fi
  echo "설치 $n번째 시도가 끝나지 않아 다시 시도합니다."
  sudo pkill -9 apt-get 2>/dev/null; sudo dpkg --configure -a >/dev/null 2>&1; sleep 10
done
echo "::error::검사용 브라우저를 설치하지 못했습니다. 사이트 문제가 아니라 GitHub 서버 문제일 수 있습니다."; exit 1
