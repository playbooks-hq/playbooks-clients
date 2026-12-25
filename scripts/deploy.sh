#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
exec node ../playbooks-scripts/src/delivery.mjs clients deploy "$@"
