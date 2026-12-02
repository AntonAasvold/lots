# Caddy with the DuckDNS module for DNS-01 when ports 80/443 are elsewhere.
ARG CADDY_VERSION=2.11.7

FROM caddy:${CADDY_VERSION}-builder-alpine AS build
# Pinned commit: the module has no release tags.
RUN xcaddy build --with github.com/caddy-dns/duckdns@86ea11d23d37c85f3900a8c3093405e2bcd68d2e

FROM caddy:${CADDY_VERSION}-alpine
COPY --from=build /usr/bin/caddy /usr/bin/caddy
