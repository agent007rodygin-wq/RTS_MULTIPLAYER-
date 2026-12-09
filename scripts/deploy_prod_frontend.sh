#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REMOTE_HOST="${DEPLOY_HOST:-130.61.108.45}"
REMOTE_USER="${DEPLOY_USER:-ubuntu}"
SSH_KEY="${DEPLOY_KEY:-$HOME/.ssh/oracle_worldless.key}"
REMOTE_FRONT="/opt/basingsecryptocity/frontend"
PROD_URL="${PROD_URL:-https://basingsecryptocity.duckdns.org/}"
STAMP="$(date +%Y%m%d_%H%M%S)"

cd "$PROJECT_DIR"

echo "[1/4] Typecheck & production build..."
npx tsc --noEmit
npm run build

BUNDLE_JS="$(grep -oE 'assets/index-[^"]+\.js' dist/index.html | head -n 1)"
BUNDLE_CSS="$(grep -oE 'assets/index-[^"]+\.css' dist/index.html | head -n 1)"
if [[ -z "$BUNDLE_JS" || -z "$BUNDLE_CSS" ]]; then
  echo "ERROR: Could not locate built index JS/CSS in dist/index.html" >&2
  exit 1
fi

echo "[2/4] Uploading $BUNDLE_JS, $BUNDLE_CSS, index.html to $REMOTE_USER@$REMOTE_HOST..."
scp -i "$SSH_KEY" "dist/$BUNDLE_JS" "dist/$BUNDLE_CSS" "dist/index.html" "$REMOTE_USER@$REMOTE_HOST:/tmp/"

echo "[3/4] Backing up index.html and swapping assets first, index.html last..."
JS_BASE="$(basename "$BUNDLE_JS")"
CSS_BASE="$(basename "$BUNDLE_CSS")"
ssh -i "$SSH_KEY" "$REMOTE_USER@$REMOTE_HOST" "
  sudo cp '$REMOTE_FRONT/index.html' '$REMOTE_FRONT/index.html.bak_$STAMP' &&
  sudo cp '/tmp/$JS_BASE' '/tmp/$CSS_BASE' '$REMOTE_FRONT/assets/' &&
  sudo cp '/tmp/index.html' '$REMOTE_FRONT/index.html' &&
  rm -f '/tmp/$JS_BASE' '/tmp/$CSS_BASE' '/tmp/index.html'
"

echo "[4/4] Verifying live $PROD_URL..."
curl -s -w "\nHTTP:%{http_code}\n" "$PROD_URL" | grep -E "index-.*\.js|HTTP:"
echo "Deploy complete ($JS_BASE)."
