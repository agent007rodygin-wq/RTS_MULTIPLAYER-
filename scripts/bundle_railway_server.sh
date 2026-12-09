#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$root"
outdir=${1:?Pass a staging output directory}
mkdir -p "$outdir"
./node_modules/.bin/esbuild src/game/railway/railServerDomain.ts \
  --bundle --platform=neutral --format=cjs --target=es2019 \
  --define:import.meta.env.DEV=false \
  --outfile="$outdir/railway_domain.cjs"
