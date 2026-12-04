#!/bin/sh
set -eu

DOMAIN="${APP_DOMAIN:-quocnhu.online}"
LAN_IP="${LAN_IP:-}"
LIVE="/etc/letsencrypt/live/$DOMAIN"
SSL="/etc/nginx/ssl"

mkdir -p "$SSL"

if [ -f "$LIVE/fullchain.pem" ] && [ -f "$LIVE/privkey.pem" ]; then
  cp "$LIVE/fullchain.pem" "$SSL/fullchain.pem"
  cp "$LIVE/privkey.pem" "$SSL/privkey.pem"
  echo "nginx: using certificate from $LIVE"
else
  if ! command -v openssl >/dev/null 2>&1; then
    apk add --no-cache openssl >/dev/null 2>&1 || true
  fi
  SAN="DNS:$DOMAIN,DNS:www.$DOMAIN,IP:127.0.0.1"
  if [ -n "$LAN_IP" ]; then
    SAN="$SAN,IP:$LAN_IP"
  fi
  openssl req -x509 -nodes -newkey rsa:2048 -days 30 \
    -subj "/CN=$DOMAIN" \
    -addext "subjectAltName=$SAN" \
    -keyout "$SSL/privkey.pem" \
    -out "$SSL/fullchain.pem" >/dev/null 2>&1
  echo "nginx: created self-signed certificate ($SAN)"
fi

(
  LAST=""
  while :; do
    if [ -f "$LIVE/fullchain.pem" ] && [ -f "$LIVE/privkey.pem" ]; then
      NEW="$(sha256sum "$LIVE/fullchain.pem" | awk '{print $1}')"
      if [ "$NEW" != "$LAST" ]; then
        cp "$LIVE/fullchain.pem" "$SSL/fullchain.pem"
        cp "$LIVE/privkey.pem" "$SSL/privkey.pem"
        nginx -t >/dev/null 2>&1 && nginx -s reload || true
        LAST="$NEW"
      fi
    fi
    sleep 30
  done
) &

exec nginx -g 'daemon off;'
