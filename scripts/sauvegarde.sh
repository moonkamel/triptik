#!/usr/bin/env bash
# Sauvegarde chiffrée : données de l'outil et comptes. Demande Docker.
# DATABASE_URL (connexion « Session pooler » de Supabase) et CLE_SAUVEGARDE viennent de l'environnement.
set -euo pipefail
: "${DATABASE_URL:?à renseigner}" "${CLE_SAUVEGARDE:?à renseigner}"
sortie="${1:-triptik-$(date +%Y-%m-%d-%H%M).sql.enc}"
umask 077
trap 'rm -f "$sortie.partiel"' EXIT
docker run --rm --network host -e DATABASE_URL postgres:17-alpine sh -c 'pg_dump "$DATABASE_URL" --data-only --no-owner --no-privileges -t "public.*" -t auth.users -t auth.identities -t auth.mfa_factors' \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:CLE_SAUVEGARDE -out "$sortie.partiel"
mv "$sortie.partiel" "$sortie"
echo "Sauvegarde écrite : $sortie"
