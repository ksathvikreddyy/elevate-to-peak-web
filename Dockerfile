# syntax=docker/dockerfile:1

# ---- build: static files ----
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# ---- serve: nginx with the app and a proxy to Supabase ----
FROM nginx:1.27-alpine
COPY docker/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --chmod=755 docker/40-app-config.sh /docker-entrypoint.d/40-app-config.sh
COPY --from=build /app/dist /usr/share/nginx/html

# Runtime settings (see deploy/.env.example)
ENV SUPABASE_UPSTREAM=http://api-gw:8000 \
    SUPABASE_URL= \
    SUPABASE_ANON_KEY=

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1/healthz || exit 1