#!/usr/bin/env bash
# Build and release to a host whose Caddy serves the site straight from /srv/sites/denghe: the build is sent into a new
# timestamped release, `current` is swapped to it atomically and older releases are removed. Caddy resolves `current` on
# every request, so nothing restarts and a page already open keeps what it has loaded.
# GATEWAY_FRAGMENT names the site block (deploy/gateway.caddy.example shows its shape). When FRAGMENT_INSTALLER is set and
# the block differs from the installed one, the host runs `$FRAGMENT_INSTALLER install denghe <block>`, which validates the
# whole configuration, reloads it, and restores the previous block on failure.
# The target comes from the environment or from deploy/local.conf (not committed):
#   HOST=user@host   KEY=/path/to/ssh-key   SITE=https://your.host/ (checked after the release)
#   GATEWAY_FRAGMENT=deploy/local/gateway.caddy   FRAGMENT_INSTALLER=/path/on/host/install_gateway_site_fragment.sh
# The host user needs passwordless sudo. DIST=<folder> releases a build already made (and tested) instead of making one.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f deploy/local.conf ] && . deploy/local.conf
: "${HOST:?set HOST (user@host) in the environment or in deploy/local.conf}"
: "${KEY:?set KEY (ssh key file) in the environment or in deploy/local.conf}"
: "${GATEWAY_FRAGMENT:?set GATEWAY_FRAGMENT to the site block (see deploy/gateway.caddy.example)}"
STAMP=$(date +%Y%m%d-%H%M%S)
NAME=denghe
R=/srv/sites/$NAME

if [ -z "${DIST:-}" ]; then npm run build; DIST=dist; fi
# what must be there, and what must not
for f in index.html assets og.jpg favicon.svg; do [ -e "$DIST/$f" ] || { echo "the build has no $f"; exit 1; }; done
if grep -qE '127\.0\.0\.1|localhost:[0-9]' "$DIST/index.html"; then echo "the page names a local address"; exit 1; fi
if find "$DIST" \( -name '*.map' -o -name '*.wav' -o -name '*.blend' \) | grep -q .; then echo "the build carries working files"; exit 1; fi
# Vite stamps its copy of public/ with new mtimes; put the originals back so unchanged files keep their ETag and link to
# the previous release. The hashed bundles are named by their content: a fixed mtime lets an unchanged one link too
rsync -a --exclude .DS_Store public/ "$DIST/"
find "$DIST/assets" -maxdepth 1 -type f -exec touch -t 200001010000 {} +
PREV=$(ssh -i "$KEY" "$HOST" "sudo install -d -o root -g root -m 0755 $R/releases && (readlink -e $R/current || true)")
rsync -rlptz --exclude .DS_Store --rsync-path="sudo rsync" ${PREV:+--link-dest="$PREV/"} -e "ssh -i $KEY" "$DIST/" "$HOST:$R/releases/$STAMP/"
rsync -z -e "ssh -i $KEY" "$GATEWAY_FRAGMENT" "$HOST:$NAME-site.caddy"
ssh -i "$KEY" "$HOST" "STAMP=$STAMP NAME=$NAME R=$R FRAGMENT_INSTALLER=${FRAGMENT_INSTALLER:-} bash -s" <<'REMOTE'
set -euo pipefail
sudo chmod -R a+rX "$R/releases/$STAMP"
# a rename is atomic, so no request finds `current` missing
sudo ln -sfn "releases/$STAMP" "$R/current.next"
sudo mv -T "$R/current.next" "$R/current"
for old in "$R"/releases/*; do
  [ "$(basename "$old")" = "$STAMP" ] || sudo rm -rf -- "$old"
done
if [ -n "$FRAGMENT_INSTALLER" ]; then
  installed=$("$FRAGMENT_INSTALLER" status "$NAME" 2>/dev/null | awk 'length($1) == 64 { print $1 }' || true)
  wanted=$(sha256sum < ~/"$NAME"-site.caddy | cut -d' ' -f1)
  [ "$wanted" = "$installed" ] || "$FRAGMENT_INSTALLER" install "$NAME" ~/"$NAME"-site.caddy
fi
rm -f ~/"$NAME"-site.caddy
echo "released $STAMP"
REMOTE
# (the first release of a hostname waits for its certificate)
if [ -n "${SITE:-}" ]; then curl -fsS --retry 24 --retry-delay 5 --retry-all-errors -o /dev/null -w "live %{http_code}\n" "$SITE"; fi
