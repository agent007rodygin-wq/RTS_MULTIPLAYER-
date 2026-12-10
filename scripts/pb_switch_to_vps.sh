#!/usr/bin/env bash
set -euo pipefail

VPS_HOST="130.61.108.45"
VPS_USER="ubuntu"
VPS_PB_DATA="/opt/basingsecryptocity/pocketbase/pb_data/"
LOCAL_PB_DATA="/home/uro/basingse-local-pb/pb_data/"

echo "=== [1/4] Остановка локального PocketBase и таймера зеркалирования ==="
systemctl --user stop basingse-pb-mirror.timer || true
systemctl --user stop basingse-local-pb.service || true
ssh -o BatchMode=yes "${VPS_USER}@${VPS_HOST}" "sudo systemctl stop basingse-failover-watchdog.service || true"

echo "=== [2/4] Загрузка актуальной pb_data с ПК на VPS ==="
ssh -o BatchMode=yes "${VPS_USER}@${VPS_HOST}" "sudo systemctl stop basingsecryptocity-pocketbase.service && sudo rm -f ${VPS_PB_DATA}*.db-wal ${VPS_PB_DATA}*.db-shm"
rsync -az --info=progress2 \
  --rsync-path="sudo rsync" \
  --chown=basingse:basingse \
  --exclude='data_pre_restore*' \
  --exclude='data_2026*' \
  --exclude='*-wal' \
  --exclude='*-shm' \
  "$LOCAL_PB_DATA" "${VPS_USER}@${VPS_HOST}:${VPS_PB_DATA}"

echo "=== [3/4] Запуск PocketBase на VPS и проверка /api/health ==="
ssh -o BatchMode=yes "${VPS_USER}@${VPS_HOST}" '
  sudo systemctl start basingsecryptocity-pocketbase.service &&
  for i in $(seq 1 30); do
    if curl -sf http://127.0.0.1:8090/api/health >/dev/null 2>&1; then exit 0; fi
    sleep 0.5
  done;
  exit 1
'

echo "=== [4/4] Переключение Caddy обратно на VPS (127.0.0.1:8090) и остановка туннеля ==="
ssh -o BatchMode=yes "${VPS_USER}@${VPS_HOST}" '
  printf "reverse_proxy 127.0.0.1:8090 {\n\tflush_interval -1\n}\n" | sudo tee /etc/caddy/pb_api_upstream.caddy >/dev/null &&
  printf "reverse_proxy 127.0.0.1:8090\n" | sudo tee /etc/caddy/pb_snapshot_upstream.caddy >/dev/null &&
  sudo systemctl reload caddy
'
systemctl --user stop basingse-pb-tunnel.service || true

echo "✅ ГОТОВО! Сервер снова работает полностью на VPS (можно выключать ПК или запускать тяжёлые модели)."
curl -s https://basingsecryptocity.duckdns.org/api/basingse/server-stats && echo ""
