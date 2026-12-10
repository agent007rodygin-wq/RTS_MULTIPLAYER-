#!/usr/bin/env bash
set -euo pipefail

VPS_HOST="130.61.108.45"
VPS_USER="ubuntu"
VPS_PB_DATA="/opt/basingsecryptocity/pocketbase/pb_data/"
LOCAL_PB_DATA="/home/uro/basingse-local-pb/pb_data/"

echo "=== [1/5] Проверка текущего режима ==="
CURRENT_UPSTREAM="$(ssh -o BatchMode=yes "${VPS_USER}@${VPS_HOST}" "cat /etc/caddy/pb_api_upstream.caddy")"
if [[ "$CURRENT_UPSTREAM" == *"18090"* ]] && systemctl --user is-active --quiet basingse-local-pb.service; then
  echo "Игра УЖЕ работает на вашем ПК (127.0.0.1:18090)."
  exit 0
fi

echo "=== [2/5] Предварительная копия pb_data пока VPS работает ==="
mkdir -p "$LOCAL_PB_DATA"
rsync -az --info=progress2 \
  --rsync-path="sudo rsync" \
  --exclude='data_pre_restore*' \
  --exclude='data_2026*' \
  "${VPS_USER}@${VPS_HOST}:${VPS_PB_DATA}" "$LOCAL_PB_DATA" || true

echo "=== [3/5] Короткое тех-окно: остановка VPS и досинхронизация финальной дельты ==="
ssh -o BatchMode=yes "${VPS_USER}@${VPS_HOST}" "sudo systemctl stop basingsecryptocity-pocketbase.service"
rsync -az \
  --rsync-path="sudo rsync" \
  --exclude='data_pre_restore*' \
  --exclude='data_2026*' \
  "${VPS_USER}@${VPS_HOST}:${VPS_PB_DATA}" "$LOCAL_PB_DATA"

echo "=== [4/5] Запуск локального PocketBase (i9-13900F) и обратного туннеля ==="
systemctl --user start basingse-local-pb.service
for i in $(seq 1 30); do
  if curl -sf http://127.0.0.1:18090/api/health >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done
curl -sf http://127.0.0.1:18090/api/health >/dev/null

systemctl --user start basingse-pb-tunnel.service
for i in $(seq 1 20); do
  if ssh -o BatchMode=yes "${VPS_USER}@${VPS_HOST}" "curl -sf http://127.0.0.1:18090/api/health >/dev/null 2>&1"; then
    break
  fi
  sleep 0.5
done
ssh -o BatchMode=yes "${VPS_USER}@${VPS_HOST}" "curl -sf http://127.0.0.1:18090/api/health >/dev/null"

echo "=== [5/5] Переключение Caddy на ПК (127.0.0.1:18090) и запуск авто-защиты ==="
ssh -o BatchMode=yes "${VPS_USER}@${VPS_HOST}" '
  printf "reverse_proxy 127.0.0.1:18090 {\n\tflush_interval -1\n}\n" | sudo tee /etc/caddy/pb_api_upstream.caddy >/dev/null &&
  printf "reverse_proxy 127.0.0.1:18090\n" | sudo tee /etc/caddy/pb_snapshot_upstream.caddy >/dev/null &&
  sudo systemctl reload caddy &&
  sudo systemctl start basingse-failover-watchdog.service
'
systemctl --user start basingse-pb-mirror.timer || true

echo "✅ ГОТОВО! База и PocketBase теперь работают на вашем ПК (i9-13900F)."
curl -s https://basingsecryptocity.duckdns.org/api/basingse/server-stats && echo ""
