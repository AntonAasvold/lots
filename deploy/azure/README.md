# Lots i Azure (F7-02)

Bicep för Container Apps, Postgres Flexible Server, Blob, Key Vault och managed identity. Pipelinen (F7-03) kör migrationsjobbet och uppdaterar revisioner.

## Resurser

| Resurs | Syfte |
| --- | --- |
| VNet + private DNS | Privat åtkomst till Postgres |
| Container Apps Environment | `api`, `worker`, `web`, jobbet `migrate` |
| PostgreSQL Flexible Server | Databas `lots` |
| Storage Account | Bilagor (Blob) |
| Key Vault | Databas-URL, OIDC-hemligheter om behövs |
| User-assigned identity | Läser Key Vault, skriver till Blob |

## Förutsättningar

- Azure-prenumeration och resursgrupp
- Images i GHCR (`ghcr.io/<org>/lots-api|worker|web|migrate:<tag>`)
- Entra ID-app för SPA + API (issuer/audience som parametrar)
- `az` inloggad med rätt behörighet

## Deploy

```sh
az deployment group create \
  --resource-group lots-rg \
  --template-file main.bicep \
  --parameters parameters/main.example.bicepparam \
  --parameters \
    postgresAdminPassword='…' \
    oidcIssuer='https://login.microsoftonline.com/<tenant>/v2.0' \
    imageTag='main'
```

Efter första deploy: kör migrationsjobbet (eller vänta på F7-03-pipelinen), sätt `VITE_OIDC_ISSUER` via ombyggnad av `web` med samma issuer, och peka domännamn mot Container Apps-ingress.

## Parametrar att byta

Se `parameters/main.example.bicepparam`. Hemligheter skickas som säkra parametrar, lagras i Key Vault av mallen.
