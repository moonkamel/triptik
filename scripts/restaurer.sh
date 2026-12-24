#!/usr/bin/env bash
# Restaure une sauvegarde dans un projet NEUF, une fois les migrations appliquées.
# Refuse de toucher une base qui contient déjà des candidats ou des comptes.
set -euo pipefail
: "${DATABASE_URL:?à renseigner}" "${CLE_SAUVEGARDE:?à renseigner}"
fichier="${1:?Usage : scripts/restaurer.sh <fichier>}"
pg() { docker run --rm -i --network host -e DATABASE_URL postgres:17-alpine sh -c 'psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -qAt "$@"' sh "$@"; }
reste=$(pg -c 'select (select count(*) from public.candidats) + (select count(*) from auth.users)' </dev/null)
[ "$reste" = 0 ] || { echo "Cette base n'est pas vide. Restauration refusée." >&2; exit 1; }
clair=$(mktemp); trap 'rm -f "$clair"' EXIT
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass env:CLE_SAUVEGARDE -in "$fichier" -out "$clair"
{
  # Efface les réglages de départ posés par les migrations, puis charge sans déclencheurs.
  echo "do \$\$ begin execute (select 'truncate ' || string_agg(format('public.%I', tablename), ', ') || ' cascade' from pg_tables where schemaname = 'public'); end \$\$;"
  echo "set session_replication_role = replica;"
  cat "$clair"
} | pg --single-transaction -f - >/dev/null
echo "Restauration terminée : $(pg -c "select (select count(*) from public.candidats) || ' candidats, ' || (select count(*) from auth.users) || ' comptes'" </dev/null)"
