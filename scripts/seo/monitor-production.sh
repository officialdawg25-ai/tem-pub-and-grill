#!/usr/bin/env bash
# Production checks: availability, canonical, robots, sitemap, real 404s,
# private-route noindex and TLS certificate expiry. Read-only; submits nothing.
set -uo pipefail
SITE="${SITE_URL%/}"
HOST="${SITE#https://}"
fail=0
check() { if eval "$2"; then echo "✔ $1"; else echo "✖ $1"; fail=1; fi; }
code() { curl -s -o /dev/null -w "%{http_code}" -L --max-time 30 "$1"; }

html="$(curl -sL --max-time 30 "$SITE/")"
check "homepage returns 200" '[ "$(code "$SITE/")" = 200 ]'
check "canonical points at $SITE/" 'grep -q "<link rel=\"canonical\" href=\"$SITE/\"" <<<"$html"'
check "homepage is not noindex" '! grep -qi "name=\"robots\" content=\"[^\"]*noindex" <<<"$html"'
check "homepage has no noindex header" '! curl -sI --max-time 30 "$SITE/" | grep -qi "^x-robots-tag:.*noindex"'
check "http:// redirects to https://" '[ "$(curl -s -o /dev/null -w "%{redirect_url}" --max-time 30 "http://$HOST/" | cut -c1-8)" = "https://" ]'
check "robots.txt declares the sitemap" 'curl -s --max-time 30 "$SITE/robots.txt" | grep -q "^Sitemap: $SITE/sitemap.xml"'
check "sitemap.xml returns 200 XML" 'curl -s --max-time 30 "$SITE/sitemap.xml" | head -1 | grep -q "<?xml"'
check "unknown URL returns 404" '[ "$(code "$SITE/tem-monitor-$(date +%s)")" = 404 ]'
check "/admin is noindex" 'curl -sI --max-time 30 "$SITE/admin" | grep -qi "^x-robots-tag:.*noindex"'
expiry="$(echo | openssl s_client -servername "$HOST" -connect "$HOST:443" 2>/dev/null | openssl x509 -noout -enddate | cut -d= -f2)"
days=$(( ( $(date -d "$expiry" +%s) - $(date +%s) ) / 86400 ))
check "TLS certificate valid for >21 days ($days days left)" '[ "$days" -gt 21 ]'
exit $fail
