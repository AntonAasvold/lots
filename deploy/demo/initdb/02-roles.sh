#!/bin/sh
# Ensure module roles exist (migrations also create them with fixed passwords).
# Runs as docker-entrypoint init and as the one-shot `roles` service before migrate.
set -eu
for role in identity_service customers_service tickets_service integrations_service; do
  psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
    -v role="$role" -v pw="$role" <<'SQL'
select format('create role %I login password %L', :'role', :'pw')
where not exists (select from pg_roles where rolname = :'role')
\gexec
SQL
done
