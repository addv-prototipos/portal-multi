#!/bin/sh
set -e

# Arranca como root (ver Dockerfile: ya no hay `USER appuser` estático)
# SOLO para poder arreglar el dueño del punto de montaje del volumen de
# "modo mantenimiento" (docker-compose.yml / VULTR/docker-stack.yml,
# `mantenimiento_gate`) antes de soltar privilegios — un volumen nombrado
# vacío hereda el dueño/permisos de ESTA ruta tal como esté al momento de
# su primer montaje, y Swarm/Compose no garantizan en qué orden arrancan
# los servicios (Swarm ni siquiera soporta `depends_on`), así que no se
# puede confiar en que Kerberos "gane la carrera" contra `frontend` (que
# también monta el mismo volumen, en otra ruta, solo para leer). Arreglar
# el dueño aquí, en cada arranque, es la única forma 100% determinista.
mkdir -p /mantenimiento-gate
chown appuser:appgroup /mantenimiento-gate

exec su-exec appuser "$@"
