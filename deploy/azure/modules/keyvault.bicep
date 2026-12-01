param namePrefix string
param location string = resourceGroup().location
param tenantId string = tenant().tenantId
param identityPrincipalId string

@secure()
param databaseUrl string

@secure()
param storageConnectionString string

@secure()
param oidcAudience string = 'lots-api'

resource vault 'Microsoft.KeyVault/vaults@2024-11-01' = {
  name: take('${namePrefix}-kv-${uniqueString(resourceGroup().id)}', 24)
  location: location
  properties: {
    tenantId: tenantId
    sku: {
      family: 'A'
      name: 'standard'
    }
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 7
  }
}

resource databaseUrlSecret 'Microsoft.KeyVault/vaults/secrets@2024-11-01' = {
  parent: vault
  name: 'database-url'
  properties: {
    value: databaseUrl
  }
}

resource storageSecret 'Microsoft.KeyVault/vaults/secrets@2024-11-01' = {
  parent: vault
  name: 'storage-connection-string'
  properties: {
    value: storageConnectionString
  }
}

resource oidcAudienceSecret 'Microsoft.KeyVault/vaults/secrets@2024-11-01' = {
  parent: vault
  name: 'oidc-audience'
  properties: {
    value: oidcAudience
  }
}

resource kvSecretsUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(vault.id, identityPrincipalId, 'Key Vault Secrets User')
  scope: vault
  properties: {
    roleDefinitionId: subscriptionResourceId(
      'Microsoft.Authorization/roleDefinitions',
      '4633458b-17de-408a-b874-0445c86b69e6'
    )
    principalId: identityPrincipalId
    principalType: 'ServicePrincipal'
  }
}

output vaultId string = vault.id
output vaultUri string = vault.properties.vaultUri
output databaseUrlSecretUri string = '${vault.properties.vaultUri}secrets/database-url'
output storageConnectionSecretUri string = '${vault.properties.vaultUri}secrets/storage-connection-string'
output oidcAudienceSecretUri string = '${vault.properties.vaultUri}secrets/oidc-audience'
