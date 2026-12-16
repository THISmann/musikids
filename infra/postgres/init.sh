#!/bin/sh
# Premier démarrage de Postgres : une base et un rôle par microservice.
# Chaque service ne peut se connecter qu'à sa propre base (cloisonnement des
# données : une faille dans un service n'expose pas les autres).
set -eu

create_service_db() {
  name="$1"
  password="$2"
  if [ -z "$password" ]; then
    echo "Mot de passe manquant pour la base $name" >&2
    exit 1
  fi
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
    -v name="$name" -v password="$password" <<'SQL'
CREATE ROLE :"name" LOGIN PASSWORD :'password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE DATABASE :"name" OWNER :"name";
REVOKE ALL ON DATABASE :"name" FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE :"name" TO :"name";
\connect :"name"
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO :"name";
SQL
}

create_service_db identity "$IDENTITY_DB_PASSWORD"
create_service_db content "$CONTENT_DB_PASSWORD"
create_service_db classroom "$CLASSROOM_DB_PASSWORD"
create_service_db progress "$PROGRESS_DB_PASSWORD"
create_service_db audit "$AUDIT_DB_PASSWORD"
