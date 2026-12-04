#!/bin/sh
set -eu
DOMAIN="${APP_DOMAIN:-quocnhu.online}"
CERT="/etc/letsencrypt/live/$DOMAIN/fullchain.pem"
KEY="/etc/letsencrypt/live/$DOMAIN/privkey.pem"
SSL="/etc/nginx/ssl"
mkdir -p "$SSL"
if [ -f "$CERT" ] && [ -f "$KEY" ]; then
  cp "$CERT" "$SSL/fullchain.pem"; cp "$KEY" "$SSL/privkey.pem"
else
  apk add --no-cache openssl >/dev/null 2>&1 || true
  openssl req -x509 -nodes -newkey rsa:2048 -days 10 -subj "/CN=$DOMAIN" \
    -keyout "$SSL/privkey.pem" -out "$SSL/fullchain.pem" >/dev/null 2>&1
fi
nginx -g 'daemon off;' & PID=$!
trap 'nginx -s quit 2>/dev/null||true; kill $PID 2>/dev/null||true; exit 0' TERM INT
FP=$(sha256sum "$SSL/fullchain.pem"|awk '{print $1}')
while kill -0 $PID 2>/dev/null; do
  sleep 10
  if [ -f "$CERT" ] && [ -f "$KEY" ]; then cp "$CERT" "$SSL/fullchain.pem"; cp "$KEY" "$SSL/privkey.pem"; fi
  NFP=$(sha256sum "$SSL/fullchain.pem"|awk '{print $1}')
  [ "$NFP" != "$FP" ] && FP=$NFP && nginx -t && nginx -s reload
done
wait $PID
