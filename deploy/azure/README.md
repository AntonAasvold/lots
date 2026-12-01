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

## GitHub Actions (F7-03)

Workflow: `.github/workflows/azure-deploy.yml`. Efter lyckad `Images` på `main` (eller manuellt) loggar den in via OIDC, kör migrate-jobbet och uppdaterar `api`/`worker`/`web`.

### Entra-app (federerad identitet)

1. Skapa app registration + service principal med Contributor på resursgruppen.
2. Federated credential:
   - Issuer: `https://token.actions.githubusercontent.com`
   - Subject: `repo:<org>/lots:ref:refs/heads/main`
   - Audience: `api://AzureADTokenExchange`
3. GitHub secrets: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`
4. GitHub variables: `AZURE_RESOURCE_GROUP`, valfritt `AZURE_NAME_PREFIX` (default `lots`), `IMAGE_REPOSITORY`
