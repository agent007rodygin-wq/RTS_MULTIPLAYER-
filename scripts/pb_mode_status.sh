#!/usr/bin/env bash
set -euo pipefail

VPS_HOST="130.61.108.45"
VPS_USER="ubuntu"

UPSTREAM="$(ssh -o BatchMode=yes "${VPS_USER}@${VPS_HOST}" "cat /etc/caddy/pb_api_upstream.caddy")"
if [[ "$UPSTREAM" == *"18090"* ]]; then
  echo "Режим: 🖥️  ДОМАШНИЙ ПК (i9-13900F, 127.0.0.1:18090)"
else
  echo "Режим: ☁️  VPS (Oracle 2 vCPU, 127.0.0.1:8090)"
fi
echo "Локальный PocketBase: $(systemctl --user is-active basingse-local-pb.service || true)"
echo "Обратный туннель SSH: $(systemctl --user is-active basingse-pb-tunnel.service || true)"
echo "Зеркало БД (раз в 60с): $(systemctl --user is-active basingse-pb-mirror.timer || true)"
echo "Failover watchdog (VPS): $(ssh -o BatchMode=yes "${VPS_USER}@${VPS_HOST}" "sudo systemctl is-active basingse-failover-watchdog.service || true")"
echo -n "Live /api/basingse/server-stats: "
curl -s https://basingsecryptocity.duckdns.org/api/basingse/server-stats && echo ""
