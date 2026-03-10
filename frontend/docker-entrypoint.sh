#!/bin/sh

# Generate nginx config from template (only substitute BACKEND_URL,
# leaving nginx variables like $uri and $host untouched).
envsubst '${BACKEND_URL}' < /etc/nginx/templates/nginx.conf.template \
  > /etc/nginx/conf.d/default.conf

# Inject runtime JS config so the frontend can read env vars
# that weren't available at build time.
cat <<EOF > /usr/share/nginx/html/config.js
window.__CONFIG__ = {
  VITE_API_URL: "${VITE_API_URL:-}"
};
EOF

exec nginx -g 'daemon off;'
