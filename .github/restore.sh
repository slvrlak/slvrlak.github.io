#!/usr/bin/env bash
# Brings the site files of an earlier good version back onto main as a new commit. History is never rewritten.
set -euo pipefail
want="$1"
mapfile -t tags < <(git tag -l 'live-*' | sort -r)
if [ "$want" = previous ]; then
  now=$(git rev-parse "${tags[0]:-HEAD}^{commit}"); want=""
  for t in "${tags[@]}"; do [ "$(git rev-parse "$t^{commit}")" != "$now" ] && { want="$t"; break; }; done
fi
if ! [[ "$want" =~ ^live-[0-9]{8}-[0-9]{6}-[0-9a-f]{7}$ ]] || ! git rev-parse -q --verify "refs/tags/$want" >/dev/null; then
  echo "::error::되돌릴 버전을 찾지 못했습니다. 쓸 수 있는 버전: ${tags[*]:-없음}"; exit 1
fi
paths=(content.json build.mjs preview.mjs src assets tests tools)
git rm -rq --ignore-unmatch -- "${paths[@]}"
for p in "${paths[@]}"; do if git cat-file -e "$want:$p" 2>/dev/null; then git checkout "$want" -- "$p"; fi; done
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git commit -q --allow-empty -m "복구: $want"
git push -q origin HEAD:main
echo "sha=$(git rev-parse HEAD)" >> "${GITHUB_OUTPUT:-/dev/stdout}"
