#!/bin/bash
# Run from a private staging directory containing the checked release and SHA256SUMS.
set -euo pipefail
cd "$(dirname "$0")"
sha256sum -c SHA256SUMS
test "$(id -u)" = 0
base=/opt/fangetennis
cfg=/etc/caddy/Caddyfile
confhash=$(sha256sum "$cfg" | cut -d' ' -f1)
release=$(sha256sum SHA256SUMS | cut -c1-16)
dir=$base/releases/$release
unit=/etc/systemd/system/fangetennis.service
install -d -m 755 "$base" "$base/releases" "$dir"
install -m 644 tennis.cjs index.html.gz "$dir/"
gzip -dc "$dir/index.html.gz" > "$dir/index.html"
chmod 644 "$dir/index.html"
node --check "$dir/tennis.cjs"
old=$(readlink -f "$base/current" || true)
if [ ! -L "$base/current" ]; then
  test ! -e "$base/current"
  test ! -e "$unit"
  test -z "$(ss -H -lnt 'sport = :18867')"
  old=""
fi
if [ -e "$unit" ]; then cmp "$unit" fangetennis.service; fi
backup="$base/Caddyfile.before-$release"
candidate="$base/Caddyfile.candidate-$release"
new_route=0
if ! grep -qF 'handle_path /fangetennis/*' "$cfg"; then
  ! grep -qF '/fangetennis' "$cfg" || exit 1
  test "$(grep -cF '    redir /hajimi-duel /hajimi-duel/ 308' "$cfg")" = 1
  cp -a "$cfg" "$backup"
  chmod 600 "$backup"
  python3 - "$cfg" "$candidate" <<'PY'
import sys, pathlib
orig=pathlib.Path(sys.argv[1]).read_bytes()
anchor=b'    redir /hajimi-duel /hajimi-duel/ 308'
snippet=pathlib.Path('Caddyfile.fragment').read_bytes().replace(b'\r\n',b'\n')
assert orig.count(anchor)==1 and orig.index(b'save.sanplay.asia {')<orig.index(anchor)
pathlib.Path(sys.argv[2]).write_bytes(orig.replace(anchor,snippet+b'\n'+anchor))
PY
  chmod 600 "$candidate"
  caddy validate --adapter caddyfile --config "$candidate" >/dev/null
  new_route=1
else
  grep -qF 'reverse_proxy 127.0.0.1:18867' "$cfg"
fi
swapped=0
switch_release(){
  ln -sfn "$1" "$base/upcoming"
  mv -Tf "$base/upcoming" "$base/current"
}
rollback(){
  trap - ERR
  if [ "$swapped" = 1 ] && cmp -s "$cfg" "$candidate"; then
    cat "$backup" > "$cfg"
    systemctl reload caddy || true
  fi
  if [ -n "$old" ]; then
    switch_release "$old"
    systemctl restart fangetennis
  else
    systemctl disable --now fangetennis || true
    if cmp -s "$unit" fangetennis.service; then mv "$unit" "$base/failed-$release.service"; systemctl daemon-reload; fi
    if [ "$(readlink "$base/current")" = "$dir" ]; then unlink "$base/current"; fi
  fi
  exit 1
}
trap rollback ERR
switch_release "$dir"
if [ ! -f "$unit" ]; then
  install -m 644 fangetennis.service "$unit"
  systemctl daemon-reload
fi
systemctl restart fangetennis
curl -fsS --retry 6 --retry-connrefused --retry-delay 1 http://127.0.0.1:18867/health
if [ "$new_route" = 1 ]; then
  test "$confhash" = "$(sha256sum "$cfg" | cut -d' ' -f1)"
  cp -a "$cfg" "$cfg.fangetennis-new"
  cat "$candidate" > "$cfg.fangetennis-new"
  mv -T "$cfg.fangetennis-new" "$cfg"
  swapped=1
  systemctl reload caddy
fi
curl -fsS --retry 3 --resolve save.sanplay.asia:443:127.0.0.1 https://save.sanplay.asia/fangetennis/health
systemctl enable fangetennis
systemctl is-active caddy fangetennis
sha256sum "$dir/index.html"
echo "Active tennis release $release"
