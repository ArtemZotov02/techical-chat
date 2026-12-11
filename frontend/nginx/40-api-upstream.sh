#!/bin/sh
# Generates the `api` upstream from API_UPSTREAM ("host:port [host:port ...]").
# One server in the default setup; two in the scale demo (nginx round-robins new connections).
set -eu
: "${API_UPSTREAM:=backend:3000}"
{
  echo "upstream api {"
  for server in $API_UPSTREAM; do echo "  server $server;"; done
  echo "}"
} > /etc/nginx/conf.d/upstream.conf
