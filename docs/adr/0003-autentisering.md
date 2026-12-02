# 0003. Autentisering

- Status: Föreslagen
- Datum: 2026-12-01

## Sammanhang

Handläggare, källsystem och kundportaler når Lots på olika sätt. Samma kod ska köra lokalt (Keycloak), på Proxmox (Keycloak) och i Azure (Entra ID) utan särskilda grenar per miljö.

## Beslut

Tre autentiseringsmodeller, en per yta:

1. **Agent-API (`/agent/v1`):** OIDC bearer-token. API:t validerar mot issuerns JWKS och slår upp agenten på `issuer` + `subject`. Lit-appen använder Authorization Code + PKCE. Issuer och audience sätts via miljövariabler (Keycloak lokalt/Proxmox, Entra i Azure).
2. **Integrations-API (`/api/v1`):** API-nyckel per klient (`tk_live_<prefix>_<hemlighet>`), lagrad hashad, med scopes.
3. **Kund-API (`/customer/v1`):** samma nyckelmodell plus kundreferens. Portalen äger kundens inloggning.

Behörighet avgörs i policyfunktioner per modul, aldrig i route-handlers eller frontend. Annan klients eller kunds resurs ger **404**, inte 403.

## Konsekvenser

Samma images i alla miljöer; bara issuer/nycklar skiljer. Inga lösenord i Lots för handläggare. Kräver Keycloak i lokal compose och tydliga scopes på API-nycklar.

## Alternativ

Egen användarkatalog med e-post/lösenord: strider mot OIDC-beslutet och skapar glömt-lösenord-flöde i appen. Gemensam auth för alla ytor: blandar aktörer och riskerar läckage.

## Källor

- Petvold ADR 0016 (behörighet; omfång → 404)
- `docs/SPEC.md` (aktörer, OIDC, API-nycklar)
