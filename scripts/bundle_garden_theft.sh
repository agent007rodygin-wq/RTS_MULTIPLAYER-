#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
node scripts/bundle_server_domain.mjs garden "${1:-pb_hooks/garden_theft_domain.cjs}"
./node_modules/.bin/esbuild src/game/farming/gardenTheft.ts \
  --bundle --platform=neutral --format=cjs --target=es2019 \
  --outfile="$(dirname -- "${1:-pb_hooks/garden_theft_domain.cjs}")/garden_stage_rules.cjs"
