#!/bin/sh
# Writes /config.js, which the app reads before it starts (src/lib/client.ts).
set -eu

if [ -z "${SUPABASE_ANON_KEY:-}" ]; then
  echo "40-app-config: SUPABASE_ANON_KEY is not set - the app will not be able to reach Supabase" >&2
fi

escape() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'; }

cat > /usr/share/nginx/html/config.js <<EOF
window.__APP_CONFIG__ = { supabaseUrl: "$(escape "${SUPABASE_URL:-}")", supabaseAnonKey: "$(escape "${SUPABASE_ANON_KEY:-}")" }
EOF
echo "40-app-config: wrote config.js (Supabase URL: ${SUPABASE_URL:-same origin, proxied to ${SUPABASE_UPSTREAM}})"