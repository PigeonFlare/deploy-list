#!/bin/sh
# Tag stylesheet and script links with the commit so each deploy shows up on the next
# page load even where browsers cache assets. Used by GitHub Actions and Cloudflare Pages.
set -eu
python3 -B scripts/check_public.py
python3 -B scripts/build_seo.py
VERSION=$(printf %.8s "${1:?usage: version-assets.sh <commit-sha>}")
# BSD sed needs an explicit empty backup suffix. Keep backups out of site/.
if [ "$(uname -s)" = Darwin ]; then set -- -i ''; else set -- -i; fi
find site -name '*.html' -exec sed -E "$@" "s#(assets/[a-z]+\.(css|js))\"#\1?v=${VERSION}\"#g" {} +
grep -rho --include='*.html' 'assets/[a-z]*\.[a-z]*?v=[0-9a-f]*' site | sort | uniq -c
