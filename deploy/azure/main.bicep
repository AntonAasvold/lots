targetScope = 'resourceGroup'

@description('Short name prefix for Azure resources (letters/digits).')
param namePrefix string = 'lots'

@description('Azure region.')
param location string = resourceGroup().location

@description('GHCR image repository prefix, e.g. ghcr.io/antonaasvold.')
param imageRepository string = 'ghcr.io/antonaasvold'

@description('Image tag shared by api/worker/web/migrate.')
param imageTag string = 'main'

@description('Entra ID / OIDC issuer URL for the API.')
param oidcIssuer string

@secure()
@description('OIDC audience (API app id / api://…).')
param oidcAudience string = 'lots-api'

@secure()
@description('Postgres administrator password.')
param postgresAdminPassword string

@description('Postgres administrator login.')
param postgresAdminLogin string = 'lotsadmin'

@description('Postgres SKU name.')
param postgresSkuName string = 'Standard_B2s'

module network 'modules/network.bicep' = {
  name: 'network'
  params: {
    namePrefix: namePrefix
    location: location
  }
}

module postgres 'modules/postgres.bicep' = {
  name: 'postgres'
  params: {
    namePrefix: namePrefix
    location: location
    subnetId: network.outputs.postgresSubnetId
    privateDnsZoneId: network.outputs.privateDnsZoneId
    administratorLogin: postgresAdminLogin
    administratorPassword: postgresAdminPassword
    skuName: postgresSkuName
  }
}

module storage 'modules/storage.bicep' = {
  name: 'storage'
  params: {
    namePrefix: namePrefix
    location: location
  }
}

resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: '${namePrefix}-mi'
  location: location
}

var databaseUrl = 'postgres://${postgresAdminLogin}:${postgresAdminPassword}@${postgres.outputs.fqdn}:5432/lots?sslmode=require'

// Connection string for Blob SAS signing (account key).
resource storageAccount 'Microsoft.Storage/storageAccounts@2024-01-01' existing = {
  name: storage.outputs.storageAccountName
}

var storageKeys = listKeys(storageAccount.id, storageAccount.apiVersion)
var storageConnectionString = 'DefaultEndpointsProtocol=https;AccountName=${storage.outputs.storageAccountName};AccountKey=${storageKeys.keys[0].value};EndpointSuffix=${environment().suffixes.storage}'

module keyvault 'modules/keyvault.bicep' = {
  name: 'keyvault'
  params: {
    namePrefix: namePrefix
    location: location
    identityPrincipalId: identity.properties.principalId
    databaseUrl: databaseUrl
    storageConnectionString: storageConnectionString
    oidcAudience: oidcAudience
  }
}

module apps 'modules/containerApps.bicep' = {
  name: 'containerApps'
  params: {
    namePrefix: namePrefix
    location: location
    subnetId: network.outputs.containerAppsSubnetId
    identityId: identity.id
    apiImage: '${imageRepository}/lots-api:${imageTag}'
    workerImage: '${imageRepository}/lots-worker:${imageTag}'
    webImage: '${imageRepository}/lots-web:${imageTag}'
    migrateImage: '${imageRepository}/lots-migrate:${imageTag}'
    oidcIssuer: oidcIssuer
    blobContainerName: storage.outputs.blobContainerName
    databaseUrlSecretUri: keyvault.outputs.databaseUrlSecretUri
    storageConnectionSecretUri: keyvault.outputs.storageConnectionSecretUri
    oidcAudienceSecretUri: keyvault.outputs.oidcAudienceSecretUri
  }
}

output apiFqdn string = apps.outputs.apiFqdn
output webFqdn string = apps.outputs.webFqdn
output migrateJobName string = apps.outputs.migrateJobName
output postgresFqdn string = postgres.outputs.fqdn
output storageAccountName string = storage.outputs.storageAccountName
output keyVaultUri string = keyvault.outputs.vaultUri
output managedIdentityId string = identity.id
