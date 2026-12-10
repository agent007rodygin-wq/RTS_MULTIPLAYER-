#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$root"
outdir=${1:?Pass a staging output directory}
mkdir -p "$outdir"
node scripts/bundle_server_domain.mjs railway "$outdir/railway_domain.cjs"
