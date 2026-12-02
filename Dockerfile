# Lots container images. Build targets:
#   docker build --target api -t lots-api .
#   docker build --target worker -t lots-worker .
#   docker build --target web -t lots-web .
#   docker build --target migrate -t lots-migrate .

FROM node:24.22.2-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps ./apps
COPY modules ./modules
COPY tsconfig.json eslint.config.js ./
COPY db ./db
COPY contracts ./contracts
COPY docs/anvandare/handbok.md ./docs/anvandare/handbok.md
RUN npm ci --no-audit --no-fund
# Demo/Proxmox builds pass the public issuer; local/CI keep the Keycloak default.
ARG VITE_API_BASE_URL=
ARG VITE_OIDC_ISSUER=http://127.0.0.1:8081/realms/lots
ARG VITE_OIDC_CLIENT_ID=lots-web
ARG VITE_OIDC_SCOPE=openid profile email
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_OIDC_ISSUER=$VITE_OIDC_ISSUER \
    VITE_OIDC_CLIENT_ID=$VITE_OIDC_CLIENT_ID \
    VITE_OIDC_SCOPE=$VITE_OIDC_SCOPE
RUN npm run build -w @lots/web

FROM node:24.22.2-bookworm-slim AS runtime-deps
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/worker/package.json ./apps/worker/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY modules/common/package.json ./modules/common/package.json
COPY modules/identity/package.json ./modules/identity/package.json
COPY modules/customers/package.json ./modules/customers/package.json
COPY modules/tickets/package.json ./modules/tickets/package.json
COPY modules/integrations/package.json ./modules/integrations/package.json
RUN npm ci --omit=dev --no-audit --no-fund --workspaces --include-workspace-root && npm cache clean --force

FROM runtime-deps AS api
COPY tsconfig.json ./
COPY apps/api ./apps/api
COPY modules ./modules
COPY scripts ./scripts
USER node
ENV API_HOST=0.0.0.0
ENV API_PORT=8080
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.API_PORT??8080)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--import", "tsx", "apps/api/src/server.ts"]

FROM runtime-deps AS worker
COPY tsconfig.json ./
COPY apps/worker ./apps/worker
COPY modules ./modules
USER node
CMD ["node", "--import", "tsx", "apps/worker/src/main.ts"]

FROM runtime-deps AS migrate
COPY db ./db
USER node
CMD ["dbmate", "--wait", "--no-dump-schema", "up"]

FROM caddy:2.11.7-alpine AS web
COPY deploy/web/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/web/dist /srv
EXPOSE 8080
