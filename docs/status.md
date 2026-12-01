# Status

Läses i början och uppdateras i slutet av varje arbetspass. Här står bara det senaste passet, med nästa steg och det som är öppet.

## 2026-12-01 (pass 35)

**Gjort**
- F4-05: `@lots/storage` med S3/MinIO- och Azure Blob-implementationer, MIME/storleksvalidering.
- Signerade uppladdnings-URL:er (10 min) på agent- och integrations-API; `download_url` för `ready`-bilagor.

**Nästa steg**
1. Merga öppna PR:er (F4-02–F4-05).
2. F4-06 Admin: API-klienter.

**Öppet**
- Statusövergångsmatrisen är föreslagen – granska gärna.
- `minio/minio` pull-begränsning; `cleanstart/minio` lokalt.
- Bilagor skapas som `pending`; markering till `ready` efter lyckad PUT saknas ännu (ingen complete-endpoint i kontraktet).
- Nya beroenden: `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `@azure/storage-blob` (motiverat: objektlagring enligt SPEC/NFR-05).
