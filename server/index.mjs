import express from 'express';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { Server } from 'socket.io';

export const DEFAULT_STATE = Object.freeze({
  sensor: 'S31', view: 'forecast', scenario: 'baseline', showNeighbors: false,
  showTrackRecord: true, horizon: 6, history: 12, waterTarget: 75,
  pulseMode: 'anomaly', proactivity: 'medium',
});

const VALIDATORS = {
  sensor: value => typeof value === 'string' && /^S(0[1-9]|[1-3]\d|4[0-8])$/.test(value),
  view: value => ['forecast', 'pulse', 'water', 'production'].includes(value),
  scenario: value => ['baseline', 'now', 'later'].includes(value),
  showNeighbors: value => typeof value === 'boolean',
  showTrackRecord: value => typeof value === 'boolean',
  horizon: value => [3, 6, 12].includes(value),
  history: value => [6, 12, 24].includes(value),
  waterTarget: value => typeof value === 'number' && Number.isFinite(value) && value >= 65 && value <= 90,
  pulseMode: value => ['anomaly', 'neutral'].includes(value),
  proactivity: value => ['low', 'medium', 'high'].includes(value),
};

function defaultInterface() {
  if (process.platform !== 'darwin') return '';
  try {
    const result = spawnSync('/sbin/route', ['-n', 'get', 'default'], { encoding: 'utf8', timeout: 1000 });
    return result.stdout?.match(/interface:\s*(\S+)/)?.[1] || '';
  } catch { return ''; }
}

/** URLs are evaluated on every request so joining a hotspot needs no restart. */
export function getNetworkInfo(port, publicUrl = process.env.PUBLIC_URL) {
  const primary = defaultInterface();
  const entries = Object.entries(networkInterfaces()).flatMap(([name, addresses]) =>
    (addresses || []).filter(item => (item.family === 'IPv4' || item.family === 4) && !item.internal)
      .map(item => ({ name, address: item.address, url: `http://${item.address}:${port}` })),
  );
  const score = item => (item.name === primary ? 100 : 0) + (item.name === 'en0' ? 20 : 0)
    + (/^en\d+$|^eth\d+$|^wlan\d+$/.test(item.name) ? 10 : 0)
    - (/utun|tun|docker|veth|vmnet|bridge|awdl|llw/.test(item.name) ? 80 : 0);
  entries.sort((a, b) => score(b) - score(a));
  const override = publicUrl?.trim().replace(/\/$/, '');
  const preferredUrl = override || entries[0]?.url || `http://localhost:${port}`;
  return { urls: entries, preferredUrl, port };
}

const copy = value => JSON.parse(JSON.stringify(value));
const now = () => new Date().toISOString();

export function createLigniaServer({
  port = Number(process.env.PORT || 4173),
  host = process.env.HOST || '0.0.0.0',
  staticDir = resolve(dirname(fileURLToPath(import.meta.url)), '../dist'),
} = {}) {
  const app = express();
  app.disable('x-powered-by');
  const httpServer = createServer(app);
  const io = new Server(httpServer, { maxHttpBufferSize: 32_768 });
  let state = { ...DEFAULT_STATE };
  let version = 1;
  let alerts = [];
  let activity = [];
  const sessions = new Map();
  const timers = new Map();
  let boundPort = port;
  let started = false;

  function getSnapshot() {
    return copy({ state, version, alerts, activity, clients: [...sessions.values()] });
  }

  function record(type, message, actor = 'Lignia') {
    activity = [{ id: randomUUID(), type, message, actor, createdAt: now() }, ...activity].slice(0, 30);
    io.emit('activity:update', copy(activity));
  }

  function authorized(socket, ack, admin = true) {
    const session = sessions.get(socket.id);
    if (!session) { ack({ ok: false, error: 'Primero elige un perfil para esta sesión.' }); return false; }
    if (admin && session.role !== 'admin') {
      ack({ ok: false, error: 'Solo el perfil administrador puede cambiar la pantalla compartida.' });
      return false;
    }
    return session;
  }

  app.get('/api/health', (_req, res) => res.json({ ok: true, app: 'Lignia Forecast', simulated: true, version, clients: sessions.size }));
  app.get('/api/network', (_req, res) => res.json(getNetworkInfo(boundPort)));
  app.get('/api/card/:sensor', (req, res) => {
    if (!VALIDATORS.sensor(req.params.sensor)) return res.status(404).json({ error: 'Sensor desconocido' });
    const isS31 = req.params.sensor === 'S31';
    const sensorNumber = Number(req.params.sensor.slice(1));
    const currentValue = isS31 ? 80.9 : 68 + ((sensorNumber * 17) % 140) / 10
      + Math.sin(sensorNumber) * .4 + Math.sin(sensorNumber * 2) * .16 + Math.sin(sensorNumber) * .09;
    res.json({
      card: `forecast.${req.params.sensor}`, simulated: true,
      model: isS31 ? 'Deriva lineal · demo v1' : 'Señal estable · demo v1',
      trend: isS31 ? 'drift' : 'stable',
      sensor: req.params.sensor, now: { time: '00:00', value: currentValue },
      limit: 85, crossing: isS31 ? { p10: '01:10', p50: '01:50', p90: '02:50' } : null,
      scenarios: isS31 ? [{ action: 'now', maximum: 82 }, { action: 'later', maximum: 83.7 }] : [],
      trackRecord: isS31 ? { meanAbsoluteError: 3.7, horizonHours: 4 } : null,
      source: 'Datos sintéticos para la charla CMPC · no conectados a una planta real',
    });
  });
  if (existsSync(staticDir)) app.use(express.static(staticDir, { maxAge: 0 }));
  app.use((req, res) => {
    const indexPath = resolve(staticDir, 'index.html');
    if (req.method === 'GET' && !req.path.startsWith('/api/') && req.accepts('html') && existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
    return res.status(404).json({ error: existsSync(indexPath) ? 'Recurso no encontrado' : 'Ejecuta npm run build para preparar la aplicación.' });
  });

  io.on('connection', socket => {
    socket.on('session:join', (payload = {}, ack = () => {}) => {
      if (!payload || !['admin', 'viewer', 'display'].includes(payload.role)) {
        ack({ ok: false, error: 'Elige un perfil válido.' }); return;
      }
      const name = typeof payload.name === 'string' ? payload.name.replace(/[<>\x00-\x1f]/g, '').trim().slice(0, 48) : '';
      const session = {
        id: socket.id, role: payload.role,
        name: name || ({ admin: 'Ana · Administradora', viewer: 'Visualizador', display: 'Pantalla compartida' }[payload.role]),
        joinedAt: sessions.get(socket.id)?.joinedAt || now(),
      };
      sessions.set(socket.id, session);
      socket.emit('session:init', getSnapshot());
      io.emit('session:clients', [...sessions.values()]);
      ack({ ok: true });
    });

    socket.on('state:change', (payload = {}, ack = () => {}) => {
      const session = authorized(socket, ack);
      if (!session) return;
      const patch = payload?.patch;
      if (!patch || typeof patch !== 'object' || Array.isArray(patch) || !Object.keys(patch).length) {
        ack({ ok: false, error: 'El cambio debe incluir al menos una opción.' }); return;
      }
      const invalid = Object.entries(patch).find(([key, value]) => !Object.hasOwn(VALIDATORS, key) || !VALIDATORS[key](value));
      if (invalid) { ack({ ok: false, error: `Opción no válida: ${invalid[0]}` }); return; }
      const changedKeys = Object.keys(patch).filter(key => state[key] !== patch[key]);
      if (changedKeys.length) {
        state = { ...state, ...patch };
        version += 1;
        io.emit('state:update', { state: copy(state), version, actor: session.name, changedKeys });
        record('view', `Actualizó ${changedKeys.join(', ')} en la pantalla compartida.`, session.name);
      }
      ack({ ok: true, state: copy(state), version });
    });

    socket.on('alert:simulate', (payload = {}, ack = () => {}) => {
      const session = authorized(socket, ack);
      if (!session) return;
      const sensor = payload?.sensor || 'S31';
      const delay = payload?.delay ?? 0;
      if (!VALIDATORS.sensor(sensor) || ![0, 5, 10, 15].includes(delay)) {
        ack({ ok: false, error: 'Sensor o demora no válidos.' }); return;
      }
      const id = randomUUID();
      const scheduled = { id, sensor, delay, scheduledFor: new Date(Date.now() + delay * 1000).toISOString() };
      const deliver = () => {
        timers.delete(id);
        const alert = {
          id, sensor, severity: 'high', createdAt: now(),
          title: `${sensor} necesita tu atención`,
          message: sensor === 'S31'
            ? 'Deriva sostenida: el escenario central cruza el límite 85 a la 01:50. Revisa el pronóstico antes de la 01:00.'
            : `Se detectó una desviación simulada en ${sensor}. Abre el gráfico para revisar su evolución.`,
        };
        alerts = [alert, ...alerts].slice(0, 20);
        io.emit('alert:new', copy(alert));
        record('alert', `Vigía emitió una alerta simulada de ${sensor}.`, session.name);
      };
      io.emit('alert:scheduled', scheduled);
      record('schedule', delay ? `Programó una alerta de ${sensor} en ${delay} segundos.` : `Solicitó una alerta de ${sensor}.`, session.name);
      if (delay) timers.set(id, setTimeout(deliver, delay * 1000));
      else deliver();
      ack({ ok: true, scheduled });
    });

    socket.on('alert:ack', (payload = {}, ack = () => {}) => {
      const session = authorized(socket, ack, false);
      if (!session) return;
      const alert = alerts.find(item => item.id === payload?.id);
      if (!alert) { ack({ ok: false, error: 'La alerta ya no está disponible.' }); return; }
      record('acknowledgement', `Revisó la alerta de ${alert.sensor}.`, session.name);
      ack({ ok: true });
    });

    socket.on('demo:reset', (...args) => {
      const ack = typeof args.at(-1) === 'function' ? args.at(-1) : () => {};
      const session = authorized(socket, ack);
      if (!session) return;
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      state = { ...DEFAULT_STATE };
      alerts = [];
      activity = [];
      version += 1;
      io.emit('state:update', { state: copy(state), version, actor: session.name, changedKeys: Object.keys(state) });
      record('reset', 'Reinició la demostración.', session.name);
      io.emit('demo:reset', getSnapshot());
      ack({ ok: true, state: copy(state), version });
    });

    socket.on('disconnect', () => {
      if (sessions.delete(socket.id)) io.emit('session:clients', [...sessions.values()]);
    });
  });

  async function start() {
    if (started) return getNetworkInfo(boundPort);
    await new Promise((resolveStart, reject) => {
      httpServer.once('error', reject);
      httpServer.listen(port, host, () => { httpServer.removeListener('error', reject); resolveStart(); });
    });
    started = true;
    boundPort = httpServer.address().port;
    return getNetworkInfo(boundPort);
  }

  async function stop() {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
    await new Promise(resolveStop => io.close(resolveStop));
    if (httpServer.listening) await new Promise((resolveStop, reject) => httpServer.close(error => error ? reject(error) : resolveStop()));
    started = false;
  }

  return { app, io, httpServer, start, stop, getSnapshot };
}

const directlyExecuted = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (directlyExecuted) {
  const server = createLigniaServer();
  server.start().then(info => {
    console.log(`\nLignia Forecast · datos simulados\nNotebook: http://localhost:${info.port}\nCelular:  ${info.preferredUrl}\n`);
  }).catch(error => {
    console.error(error.code === 'EADDRINUSE' ? 'El puerto 4173 ya está en uso. Cierra la otra instancia o usa PORT=4174 npm start.' : error.message);
    process.exitCode = 1;
  });
  const shutdown = () => server.stop().finally(() => process.exit(0));
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
