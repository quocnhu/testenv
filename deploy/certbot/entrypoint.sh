#!/bin/sh
set -eu

DOMAIN="${APP_DOMAIN:-quocnhu.online}"
EMAIL="${CERTBOT_EMAIL:-}"
TOKEN="${CF_API_TOKEN:-}"
CREDENTIALS="/tmp/cloudflare.ini"
LIVE_DIR="/etc/letsencrypt/live/$DOMAIN"
CERT_FILE="$LIVE_DIR/fullchain.pem"
KEY_FILE="$LIVE_DIR/privkey.pem"

umask 077

if [ -z "$TOKEN" ] || [ -z "$EMAIL" ]; then
  echo "certbot: CF_API_TOKEN/CERTBOT_EMAIL not set; skipping Let's Encrypt issuance and renewal"
  echo "certbot: nginx keeps serving the self-signed fallback certificate"
  while :; do
    sleep 3600
  done
fi

printf 'dns_cloudflare_api_token = %s\n' "$TOKEN" > "$CREDENTIALS"
chmod 600 "$CREDENTIALS"

# Bootstrap cert so nginx can start before the first real Let's Encrypt issuance.
if [ ! -f "$CERT_FILE" ] || [ ! -f "$KEY_FILE" ]; then
  mkdir -p "$LIVE_DIR"
  if ! command -v openssl >/dev/null 2>&1; then
    apk add --no-cache openssl >/dev/null
  fi
  openssl req -x509 -nodes -newkey rsa:2048 -days 10 \
    -subj "/CN=$DOMAIN" \
    -keyout "$KEY_FILE" \
    -out "$CERT_FILE" >/dev/null 2>&1
  echo "certbot: created bootstrap self-signed certificate"
fi

if [ ! -L "$CERT_FILE" ]; then
  # Only attempt real issuance when the current cert is the bootstrap (not a LE symlink).
  certbot certonly \
    --dns-cloudflare \
    --dns-cloudflare-credentials "$CREDENTIALS" \
    --dns-cloudflare-propagation-seconds 30 \
    --cert-name "$DOMAIN" \
    -d "$DOMAIN" \
    -d "www.$DOMAIN" \
    --email "$EMAIL" \
    --agree-tos \
    --no-eff-email \
    --non-interactive || echo "certbot: initial issuance failed; will retry on renew loop"
fi

trap 'rm -f "$CREDENTIALS"; exit 0' TERM INT

while :; do
  certbot renew \
    --dns-cloudflare \
    --dns-cloudflare-credentials "$CREDENTIALS" \
    --quiet || true

  sleep 43200 &
  wait $!
done
