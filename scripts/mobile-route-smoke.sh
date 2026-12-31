#!/usr/bin/env bash
# Isolated mobile route capture. A process timeout gets one fresh-profile retry;
# normal browser failures and empty DOM never get a retry.
set -euo pipefail
if [[ $# != 3 ]]; then
  echo "Usage: $0 CHROME ROUTE OUTPUT_DIRECTORY" >&2
  exit 2
fi
chrome=$1
route=$2
output_dir=$3
if [[ ! -d "$output_dir" ]]; then
  echo "Output directory unavailable" >&2
  exit 2
fi
case "$route" in
  home|learn|earn|order|club|refer|merchants|sponsors|privacy|terms|contact|merchant|admin) ;;
  *) echo "Invalid mobile smoke route: $route" >&2; exit 2 ;;
esac
if [[ ! -x "$chrome" ]]; then
  echo "Chrome executable unavailable" >&2
  exit 2
fi
output="$output_dir/$route.html"
profile=''
trap 'if [[ -n "$profile" ]]; then rm -rf -- "$profile"; fi' EXIT
rm -f -- "$output"
for attempt in 1 2; do
  profile="$(mktemp -d "/tmp/tamao-mobile-$route.XXXXXX")"
  temporary="$profile/capture.html"
  log="$output_dir/chrome-$route-attempt-$attempt.log"
  echo "Browser smoke: $route (attempt $attempt/2)"
  if timeout --kill-after=10s 90s "$chrome" \
    --headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage \
    --window-size=360,800 --virtual-time-budget=1200 --user-data-dir="$profile" \
    --dump-dom "http://127.0.0.1:4173/#$route" > "$temporary" 2> "$log"; then
    if [[ ! -s "$temporary" ]]; then
      echo "::error::Browser smoke returned an empty DOM for $route"
      tail -n 40 "$log" || true
      exit 1
    fi
    mv -- "$temporary" "$output"
    exit 0
  else
    code=$?
  fi
  tail -n 40 "$log" || true
  rm -rf -- "$profile"
  profile=''
  if [[ "$attempt" = 1 && ( "$code" = 124 || "$code" = 137 ) ]]; then
    echo "::warning::Chrome route $route timed out or was terminated (exit $code); retrying once in a fresh profile"
    continue
  fi
  echo "::error::Browser smoke failed for route $route (exit $code)"
  exit "$code"
done
