#!/usr/bin/env bash
set -euo pipefail
umask 022
domain=tongji.zyfan.zone
app=/opt/virtual-tongji
edge=/etc/systemd/system/virtual-tongji-edge.service
marker='# Managed by virtual-tongji-university'
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
pending() { echo "Origin healthy on 6000. HTTPS pending: $*" >&2; exit 0; }
current() {
    curl -fsS --connect-timeout 3 --max-time 6 "$@" "https://$domain/" -o "$work/index" 2>/dev/null &&
        cmp -s "$work/index" "$app/current/dist/index.html"
}
if current || current --noproxy '*' --resolve "$domain:443:127.0.0.1"; then
    echo "Existing HTTPS route serves this campus release."
    exit 0
fi
ports=$(ss -H -lntp '( sport = :80 or sport = :443 )')
published=''
if command -v docker >/dev/null; then
    published=$(docker ps --format '{{.Names}} {{.Image}} {{.Ports}}' 2>/dev/null | grep -E ':(80|443)->' || true)
fi

if [[ -e "$edge" ]] && grep -Fxq "$marker" "$edge"; then
    systemctl start virtual-tongji-edge
elif systemctl is-active --quiet caddy && [[ -f /etc/caddy/Caddyfile ]] &&
        [[ "$(systemctl show caddy -p ExecStart --value)" == *'/etc/caddy/Caddyfile'* ]]; then
    config=/etc/caddy/Caddyfile
    # A manually configured host can also be in an imported site file.
    caddy adapt --config "$config" >"$work/active.json"
    if ! grep -Fq "\"$domain\"" "$work/active.json"; then
        cp -p "$config" "$work/original"
        { cat "$work/original"; printf '\nimport %s/current/deploy/catnex/Caddyfile\n' "$app"; } >"$work/Caddyfile"
        # Validate relative imports at their original location.
        candidate=$(mktemp /etc/caddy/tongji-XXXXXXXX)
        cat "$work/Caddyfile" >"$candidate"
        if ! caddy validate --config "$candidate" --adapter caddyfile; then
            rm -f "$candidate"; pending 'Existing Caddy configuration could not be extended.'
        fi
        cat "$candidate" >"$config"
        rm -f "$candidate"
        if ! systemctl reload caddy; then
            cat "$work/original" >"$config"; systemctl reload caddy
            pending 'Caddy reload failed. Previous configuration restored.'
        fi
    fi
elif systemctl is-active --quiet nginx && command -v nginx >/dev/null; then
    public=/etc/nginx/conf.d/virtual-tongji-domain.conf
    cert=/etc/letsencrypt/live/$domain
    nginx -T >"$work/nginx" 2>/dev/null || pending 'Existing Nginx configuration failed its syntax check.'
    if [[ ! -e "$public" ]] && awk -v site="$domain" '$1=="server_name" {for(i=2;i<=NF;i++){sub(/;$/, "", $i); if($i==site) found=1}} END {exit !found}' "$work/nginx"; then
        pending "Existing Nginx host for $domain needs upstream http://127.0.0.1:6000."
    fi
    grep -Eq 'include[[:space:]]+/etc/nginx/conf\.d/\*\.conf;' "$work/nginx" || pending 'Nginx uses a custom configuration directory.'
    if [[ -e "$public" ]]; then
        grep -Fxq "$marker" "$public" || pending "$public is managed externally."
        cp -p "$public" "$work/original"
    fi
    restore_nginx() {
        if [[ -f "$work/original" ]]; then cp -p "$work/original" "$public"; else rm -f "$public"; fi
        nginx -t && systemctl reload nginx
    }
    if [[ ! -s "$cert/fullchain.pem" || ! -s "$cert/privkey.pem" ]]; then
        command -v certbot >/dev/null || pending 'Existing Nginx needs a certificate or Certbot.'
        install -d -m 755 /var/lib/virtual-tongji/acme
        install -m 644 http.conf "$public"
        if ! nginx -t || ! systemctl reload nginx || ! certbot certonly --non-interactive --webroot \
            -w /var/lib/virtual-tongji/acme --cert-name "$domain" -d "$domain" --deploy-hook 'systemctl reload nginx'; then
            restore_nginx; pending 'Could not provision the Nginx HTTPS certificate.'
        fi
    fi
    cat http.conf https.conf >"$public"
    if ! nginx -t || ! systemctl reload nginx; then restore_nginx; pending 'Nginx reload failed.'; fi
elif [[ -z "$ports" && -z "$published" ]]; then
    [[ ! -e "$edge" ]] || pending "$edge belongs to an existing service."
    binary=$(command -v caddy || true)
    if [[ -z "$binary" ]]; then
        case "$(uname -m)" in x86_64) arch=amd64;; aarch64|arm64) arch=arm64;; *) pending 'Unsupported Caddy CPU architecture.';; esac
        curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "https://caddyserver.com/api/download?os=linux&arch=$arch" -o "$work/caddy" || pending 'Could not download Caddy.'
        binary=$app/bin/caddy
        install -d "$app/bin"
        install -m 755 "$work/caddy" "$binary"
        "$binary" version
    fi
    install -d "$app/edge"
    { printf '{\n    admin off\n}\n'; cat Caddyfile; } >"$app/edge/Caddyfile"
    "$binary" adapt --config "$app/edge/Caddyfile" >/dev/null
    cat >"$edge" <<EOF
$marker
[Unit]
Description=Virtual Tongji HTTPS
After=network-online.target virtual-tongji.service
[Service]
DynamicUser=yes
StateDirectory=virtual-tongji-edge
Environment=HOME=/var/lib/virtual-tongji-edge
ExecStart=$binary run --config $app/edge/Caddyfile
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
NoNewPrivileges=yes
Restart=on-failure
[Install]
WantedBy=multi-user.target
EOF
    systemctl daemon-reload
    systemctl enable --now virtual-tongji-edge.service
else
    printf '%s\n' "$ports" "$published"
    pending "The existing gateway must route $domain to the CatNex host on port 6000."
fi
echo 'HTTPS gateway configured. Checking the public domain from the deploying machine next.'
