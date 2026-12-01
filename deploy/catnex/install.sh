#!/usr/bin/env bash
set -euo pipefail
umask 022
domain=tongji.zyfan.zone
app=/opt/virtual-tongji
unit=/etc/systemd/system/virtual-tongji.service
marker='# Managed by virtual-tongji-university'
die() { echo "$*" >&2; exit 1; }
cd "$(dirname "$0")/../.."
src=$PWD
mkdir -p "$app/releases"
exec 9>"$app/deploy.lock"
flock -n 9 || die 'Another campus deployment is running.'
if [[ -e "$unit" || -L "$unit" ]]; then
    grep -Fxq "$marker" "$unit" || die "$unit belongs to another service."
fi
[[ ! -e "$app/current" || -L "$app/current" ]] || die "$app/current is not a release symlink."
listeners=$(ss -H -lntp 'sport = :6000')
if [[ -n "$listeners" ]]; then
    pid=$(systemctl show virtual-tongji.service -p MainPID --value 2>/dev/null || true)
    [[ -f "$unit" && "$pid" =~ ^[1-9][0-9]*$ && "$listeners" == *"pid=$pid,"* ]] ||
        die "Port 6000 is already occupied: $listeners"
fi

release=$(mktemp -d "$app/releases/release-XXXXXXXX")
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
runtime=$(command -v node || true)
usable() { [[ -x "$1" ]] && "$1" -e 'process.exit(+process.versions.node.split(".")[0] >= 18 ? 0 : 1)'; }
if usable "$runtime"; then
    case "$(readlink -f "$runtime")" in
        /home/*|/root/*)
            install -D -m 755 "$(readlink -f "$runtime")" "$app/runtime/bin/node"
            runtime=$app/runtime/bin/node
            ;;
    esac
fi
if ! usable "$runtime"; then
    runtime="$app/runtime/bin/node"
    if ! usable "$runtime"; then
        case "$(uname -m)" in x86_64) arch=x64;; aarch64|arm64) arch=arm64;; *) die 'Unsupported Node.js CPU architecture.';; esac
        base=https://nodejs.org/dist
        curl -fsSL --retry 2 --connect-timeout 10 --max-time 60 "$base/latest-v22.x/SHASUMS256.txt" -o "$work/sums"
        read -r digest filename < <(awk -v arch="$arch" '$2 ~ ("^node-v22[.][0-9]+[.][0-9]+-linux-" arch "[.]tar[.]xz$") {print $1, $2; exit}' "$work/sums")
        [[ "$digest" =~ ^[[:xdigit:]]{64}$ ]] || die 'Invalid Node.js checksum manifest.'
        version=${filename#node-}; version=${version%-linux-*}
        curl -fsSL --retry 2 --connect-timeout 10 --max-time 180 "$base/$version/$filename" -o "$work/$filename"
        (cd "$work"; echo "$digest  $filename" | sha256sum -c -; tar -xJf "$filename" "${filename%.tar.xz}/bin/node")
        install -d "$app/runtime/bin"
        install -m 755 "$work/${filename%.tar.xz}/bin/node" "$runtime"
        usable "$runtime" || die 'The downloaded Linux Node.js runtime could not start.'
    fi
fi
cp -R "$src/dist" "$src/deploy" "$src/tools" "$src/src" "$src/package.json" "$release/"
chmod -R a+rX "$release"
prev=$(readlink "$app/current" || true)
was_enabled=$(systemctl is-enabled virtual-tongji.service 2>/dev/null || true)
was_active=$(systemctl is-active virtual-tongji.service 2>/dev/null || true)
[[ ! -f "$unit" ]] || cp -p "$unit" "$work/previous.service"
rollback() {
    code=$?
    if (( code )); then
        set +e
        echo 'Origin failed its startup checks. Restoring the previous origin.' >&2
        systemctl stop virtual-tongji.service
        [[ "$was_enabled" == enabled ]] || systemctl disable virtual-tongji.service
        if [[ -n "$prev" ]]; then ln -sfnT "$prev" "$app/current"; else rm -f "$app/current"; fi
        if [[ -f "$work/previous.service" ]]; then cp -p "$work/previous.service" "$unit"; else rm -f "$unit"; fi
        systemctl daemon-reload
        [[ "$was_active" != active ]] || systemctl start virtual-tongji.service
    fi
    rm -rf -- "$work"
    exit "$code"
}
trap rollback EXIT
ln -s "$release" "$release.next"
mv -Tf "$release.next" "$app/current"
cat >"$unit" <<EOF
$marker
[Unit]
Description=Virtual Tongji campus
After=network.target

[Service]
DynamicUser=yes
WorkingDirectory=$app/current
ExecStart=$runtime $app/current/deploy/catnex/channels.mjs
Restart=on-failure
RestartSec=2
NoNewPrivileges=yes

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable virtual-tongji.service
systemctl restart virtual-tongji.service
curl --noproxy '*' -fsS --retry 8 --retry-connrefused --max-time 5 http://127.0.0.1:6000/ -o "$work/home"
cmp "$work/home" "$release/dist/index.html"
stream=$(curl --noproxy '*' -sSN --max-time 2 -H 'Accept: text/event-stream' http://127.0.0.1:6000/__campus/chat 2>/dev/null || true)
grep -Fq 'event: welcome' <<<"$stream" || die 'Origin did not stream the multiplayer welcome event.'
trap 'rm -rf -- "$work"' EXIT
echo 'Campus origin is running on port 6000 (homepage and multiplayer verified).'
bash "$release/deploy/catnex/ingress.sh"
