#!/usr/bin/env bash
set -euo pipefail

: "${BACKUP_PREFIX:?BACKUP_PREFIX is required}"
ALLOW_EMPTY_BOOTSTRAP="${ALLOW_EMPTY_BOOTSTRAP:-false}"

rm -rf dump
mkdir -p dump/storage

supabase db dump --remote --role-only --file dump/roles.sql
supabase db dump --remote --file dump/schema.sql

# public holds the app data. From auth keep only users and identities. The other
# auth tables (sessions, tokens, MFA, OAuth, SSO, audit log) are rebuilt on sign-in,
# and their columns change between Supabase versions, which breaks a restore into a
# different version. A new auth table added by Supabase is included until listed here.
skip_auth=""
for t in audit_log_entries custom_oauth_providers flow_state instances oauth_clients \
  sessions mfa_amr_claims mfa_factors mfa_challenges mfa_recovery_code_sets \
  mfa_recovery_codes oauth_authorizations oauth_client_states oauth_consents \
  one_time_tokens refresh_tokens sso_providers saml_providers saml_relay_states \
  scim_tokens scim_users sso_domains webauthn_challenges webauthn_credentials; do
  skip_auth="${skip_auth:+$skip_auth,}auth.$t"
done

supabase db dump --remote --data-only --use-copy --schema public,auth \
  --exclude "$skip_auth" --file dump/data.sql

ls -l dump

if [ "$ALLOW_EMPTY_BOOTSTRAP" = "true" ] && [ "$(wc -c < dump/schema.sql)" -le 5000 ]; then
  echo "BACKUP_CREATED=false" >> "$GITHUB_ENV"
  echo "Initial prod bootstrap detected (empty public schema); skipping pre-deploy backup." | tee -a "$GITHUB_STEP_SUMMARY"
  rm -rf dump
  exit 0
fi

# A near-empty dump means something went wrong. Fail instead of uploading it.
test "$(wc -c < dump/schema.sql)" -gt 5000
test "$(wc -c < dump/data.sql)" -gt 500

# Back up invoice-assets Storage objects alongside the DB dump.
if ! supabase --experimental storage ls --remote -r --output-format json ss:///invoice-assets > dump/storage-manifest.json; then
  cat dump/storage-manifest.json >&2
  exit 1
fi
if jq -e '(if type == "object" then .paths // [] elif type == "array" then . else [] end) | any(type == "string" and (endswith("/") | not))' dump/storage-manifest.json > /dev/null; then
  supabase --experimental storage cp --remote -r ss:///invoice-assets dump/storage
fi

: "${AGE_PUBLIC_KEY:?AGE_PUBLIC_KEY is required}"
stamp=$(date -u +%Y-%m-%dT%H%MZ)
file="${BACKUP_PREFIX}-${stamp}.tar.gz.age"

# Compress first: encrypted data cannot be compressed afterwards.
tar -C dump -czf - . | age --recipient "$AGE_PUBLIC_KEY" --output "$file"
rm -rf dump

echo "BACKUP_CREATED=true" >> "$GITHUB_ENV"
echo "BACKUP_FILE=$file" >> "$GITHUB_ENV"
echo "BACKUP_NAME=${BACKUP_PREFIX}-${stamp}" >> "$GITHUB_ENV"
