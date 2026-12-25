#!/usr/bin/env bash
set -euo pipefail
cd -P "$(dirname "${BASH_SOURCE[0]}")/.."
[[ "$(git rev-parse --show-toplevel)" == "$PWD" ]] || { echo "Expected the project repository root." >&2; exit 1; }
if [[ $# != 1 || -z "${1//[[:space:]]/}" ]]; then
  echo 'Usage: npm run commit -- "Commit message"' >&2
  exit 2
fi
git symbolic-ref --quiet HEAD >/dev/null || { echo 'Check out a branch first.' >&2; exit 1; }
git commit -m "$1"
