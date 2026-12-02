using '../main.bicep'

param namePrefix = 'lots'
param location = 'swedencentral'
param imageRepository = 'ghcr.io/antonaasvold'
param imageTag = 'main'
param oidcIssuer = 'https://login.microsoftonline.com/00000000-0000-0000-0000-000000000000/v2.0'
// Set at deploy time:
//   az deployment group create ... --parameters postgresAdminPassword=... oidcAudience=api://lots-api
param postgresAdminLogin = 'lotsadmin'
param postgresSkuName = 'Standard_B2s'
