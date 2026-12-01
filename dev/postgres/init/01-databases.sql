-- Körs en gång när den lokala databasen skapas (docker-entrypoint-initdb.d).
-- Bara för utveckling och CI. Modulroller skapas i migreringar (F0-03).

create database lots_test owner lots;
create database keycloak owner lots;
