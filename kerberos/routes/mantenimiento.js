const fs = require('fs');
const path = require('path');
const express = require('express');

// Única acción de ESCRITURA de todo Kerberos (punto en curso, pedido
// explícito del usuario — antes de esto, dockerClient.js bloqueaba
// cualquier método que no fuera GET y el socket de Docker se montaba
// :ro, "requisito explícito del usuario: no se pueden apagar, solo es
// lectura"). Esta ruta NUNCA toca el socket de Docker ni el ciclo de
// vida de ningún contenedor — esa garantía sigue 100% intacta. Solo
// crea/borra un archivo bandera dentro de un volumen compartido con
// `frontend` (ver docker-compose.yml), que `mantenimiento-gate.conf`
// ya revisa en cada location de nginx. El mecanismo manual existente
// (SSH + `docker exec ... touch/rm` sobre
// /usr/share/nginx/html/.mantenimiento, ver VULTR/README-VULTR.md)
// sigue funcionando exactamente igual — las 2 vías son aditivas,
// nunca se reemplaza una por la otra.
const GATE_DIR = process.env.MANTENIMIENTO_GATE_DIR || '/mantenimiento-gate';
const SENTINEL_PATH = path.join(GATE_DIR, '.activo');

function estadoActual() {
  try {
    const stats = fs.statSync(SENTINEL_PATH);
    return { activo: true, desde: stats.mtime.toISOString() };
  } catch (err) {
    return { activo: false, desde: null };
  }
}

module.exports = function mantenimientoRouter() {
  const router = express.Router();

  router.get('/mantenimiento', (req, res) => {
    res.json({ ok: true, ...estadoActual() });
  });

  router.post('/mantenimiento', (req, res) => {
    const activar = req.body && req.body.activo === true;
    try {
      fs.mkdirSync(GATE_DIR, { recursive: true });
      if (activar) {
        fs.writeFileSync(SENTINEL_PATH, '');
      } else if (fs.existsSync(SENTINEL_PATH)) {
        fs.unlinkSync(SENTINEL_PATH);
      }
    } catch (err) {
      console.error('Kerberos /mantenimiento:', err.message);
      return res.status(500).json({ ok: false, error: 'No se pudo actualizar el modo mantenimiento.' });
    }
    // Bitácora mínima en stdout (docker logs) — no hay tabla de
    // auditoría nueva a propósito, el estado real siempre se lee del
    // propio archivo (su mtime ya responde "desde cuándo").
    console.log(
      `Kerberos: modo mantenimiento ${activar ? 'ACTIVADO' : 'DESACTIVADO'} por ${req.kerberosUser || 'desconocido'}`
    );
    res.json({ ok: true, ...estadoActual() });
  });

  return router;
};
