import express from 'express';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { Server } from 'socket.io';

import { initialState as DEFAULT_STATE, validPatch } from '../src/plant.ts';
import { sensors } from '../src/data.ts';
import { configuration } from './config.mjs';
import { openStore } from './store.mjs';
import { readApi, sourceType } from './api.mjs';
import { installSessions } from './sessions.mjs';
import { createServer as createSecureServer } from 'node:https';
import { readFileSync } from 'node:fs';
export { DEFAULT_STATE };

function defaultInterface() {
  if (process.platform !== 'darwin') return '';
  try {
    const result = spawnSync('/sbin/route', ['-n', 'get', 'default'], { encoding: 'utf8', timeout: 1000 });
    return result.stdout?.match(/interface:\s*(\S+)/)?.[1] || '';
  } catch {
    return '';
  }
}

/** URLs are evaluated on every request so joining a hotspot needs no restart. */
export function getNetworkInfo(port, publicUrl = process.env.PUBLIC_URL) {
  const primary = defaultInterface();
  const entries = Object.entries(networkInterfaces()).flatMap(([name, addresses]) =>
    (addresses || [])
      .filter((item) => (item.family === 'IPv4' || item.family === 4) && !item.internal)
      .map((item) => ({ name, address: item.address, url: `http://${item.address}:${port}` })),
  );
  const score = (item) =>
    (item.name === primary ? 100 : 0) +
    (item.name === 'en0' ? 20 : 0) +
    (/^en\d+$|^eth\d+$|^wlan\d+$/.test(item.name) ? 10 : 0) -
    (/utun|tun|docker|veth|vmnet|bridge|awdl|llw/.test(item.name) ? 80 : 0);
  entries.sort((a, b) => score(b) - score(a));
  const override = publicUrl?.trim().replace(/\/$/, '');
  const preferredUrl = override || entries[0]?.url || `http://localhost:${port}`;
  return { urls: entries, preferredUrl, port };
}

const copy = (value) => JSON.parse(JSON.stringify(value));
const now = () => new Date().toISOString();

export function createLigniaServer({
  port = Number(process.env.PORT || 4173),
  host = process.env.HOST || '0.0.0.0',
  config = configuration(),
  dbPath = port === 0 ? ':memory:' : config.path,
  staticDir = resolve(dirname(fileURLToPath(import.meta.url)), '../dist'),
} = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (Boolean(config.cert) !== Boolean(config.tlsKey))
    throw new Error('Para HTTPS configura LIGNIA_TLS_CERT y LIGNIA_TLS_KEY juntos.');
  const tls = Boolean(config.cert && config.tlsKey);
  const httpServer = tls
    ? createSecureServer({ cert: readFileSync(config.cert), key: readFileSync(config.tlsKey) }, app)
    : createServer(app);
  if (config.skillDemo && host !== '127.0.0.1')
    throw new Error('El laboratorio de skills requiere acceso local.');
  const store = openStore(dbPath);
  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
    });
    next();
  });
  const network = () => {
    const info = getNetworkInfo(boundPort, config.publicUrl);
    if (['127.0.0.1', '::1', 'localhost'].includes(host)) {
      info.urls = [];
      if (!config.publicUrl) info.preferredUrl = 'http://localhost:' + boundPort;
    }
    info.localUrl = (tls ? 'https' : 'http') + '://localhost:' + boundPort;
    if (tls) {
      if (!config.publicUrl) info.preferredUrl = info.preferredUrl.replace('http:', 'https:');
      info.urls = info.urls.map((u) => ({ ...u, url: u.url.replace('http:', 'https:') }));
    }
    return info;
  };
  const io = new Server(httpServer, {
    maxHttpBufferSize: 32_768,
    allowRequest(req, done) {
      try {
        done(null, !req.headers.origin || new URL(req.headers.origin).host === req.headers.host);
      } catch {
        done(null, false);
      }
    },
  });
  let { state, version } = store.load();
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
    if (typeof ack !== 'function') return false;
    if (!session) {
      ack({ ok: false, error: 'Primero elige un perfil para esta sesión.' });
      return false;
    }
    if (admin && session.role !== 'admin') {
      ack({ ok: false, error: 'Solo el perfil administrador puede cambiar la pantalla compartida.' });
      return false;
    }
    return session;
  }

  app.get('/api/health', (_req, res) =>
    res.json({
      ok: true,
      app: 'Lignia Forecast',
      simulated: true,
      live: false,
      activeView: state.view,
      sourceType: sourceType(state),
      version,
      clients: sessions.size,
    }),
  );
  app.get('/api/network', (_req, res) => res.json(network()));
  const getBoard = () => ({ state, version });
  readApi(app, getBoard, store, config);
  const hub = installSessions({ app, io, config, store, sessions, getSnapshot, getBoard, record });
  function committed() {
    store.persist(state, version);
    hub.evaluate();
  }
  if (existsSync(staticDir)) app.use(express.static(staticDir, { maxAge: 0 }));
  app.use((req, res) => {
    const indexPath = resolve(staticDir, 'index.html');
    if (
      req.method === 'GET' &&
      !req.path.startsWith('/api/') &&
      req.accepts('html') &&
      existsSync(indexPath)
    ) {
      return res.sendFile(indexPath);
    }
    return res.status(404).json({
      error: existsSync(indexPath)
        ? 'Recurso no encontrado'
        : 'Ejecuta npm run build para preparar la aplicación.',
    });
  });

  io.on('connection', (socket) => {
    hub.attach(socket);
    socket.on('state:change', (payload = {}, ack = () => {}) => {
      if (typeof ack !== 'function') return;
      const session = authorized(socket, ack, false);
      if (!session) return;
      const patch = payload?.patch;
      if (!validPatch(patch, state)) {
        ack({ ok: false, error: 'Parámetros de vista no válidos.' });
        return;
      }
      if (
        session.role !== 'admin' &&
        (!hub.canDirect(socket.id) ||
          ['heading', 'note', 'goal', 'indicator', 'widgets', 'proactivity'].some((k) =>
            Object.hasOwn(patch, k),
          ))
      ) {
        ack({
          ok: false,
          error: 'Solo administración puede configurar la pantalla. Solicita control para explorar.',
        });
        return;
      }
      if (payload.version !== undefined && payload.version !== version) {
        ack({ ok: false, error: 'La pantalla cambió. Revisa la vista y repite el pedido.' });
        return;
      }
      const changedKeys = Object.keys(patch).filter(
        (key) => JSON.stringify(state[key]) !== JSON.stringify(patch[key]),
      );
      if (changedKeys.length) {
        state = { ...state, ...patch };
        version += 1;
        committed();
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
      if (!sensors.includes(sensor) || ![0, 5, 10, 15].includes(delay)) {
        ack({ ok: false, error: 'Sensor o demora no válidos.' });
        return;
      }
      const id = randomUUID();
      const scheduled = {
        id,
        sensor,
        delay,
        scheduledFor: new Date(Date.now() + delay * 1000).toISOString(),
      };
      const deliver = () => {
        timers.delete(id);
        const alert = {
          id,
          sensor,
          severity: 'high',
          createdAt: now(),
          title: `${sensor} necesita tu atención`,
          message:
            sensor === 'S31'
              ? 'Deriva sostenida: el escenario central cruza el límite 85 a la 01:50. Revisa el pronóstico antes de la 01:00.'
              : `Se detectó una desviación simulada en ${sensor}. Abre el gráfico para revisar su evolución.`,
        };
        alerts = [alert, ...alerts].slice(0, 20);
        io.emit('alert:new', copy(alert));
        hub.evaluate(sensor);
        record('alert', `Vigía emitió una alerta simulada de ${sensor}.`, session.name);
      };
      io.emit('alert:scheduled', scheduled);
      record(
        'schedule',
        delay
          ? `Programó una alerta de ${sensor} en ${delay} segundos.`
          : `Solicitó una alerta de ${sensor}.`,
        session.name,
      );
      if (delay) timers.set(id, setTimeout(deliver, delay * 1000));
      else deliver();
      ack({ ok: true, scheduled });
    });

    socket.on('alert:ack', (payload = {}, ack = () => {}) => {
      const session = authorized(socket, ack, false);
      if (!session) return;
      const alert = alerts.find((item) => item.id === payload?.id);
      if (!alert) {
        ack({ ok: false, error: 'La alerta ya no está disponible.' });
        return;
      }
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
      committed();
      io.emit('state:update', {
        state: copy(state),
        version,
        actor: session.name,
        changedKeys: Object.keys(state),
      });
      record('reset', 'Reinició la demostración.', session.name);
      io.emit('demo:reset', getSnapshot());
      ack({ ok: true, state: copy(state), version });
    });

    socket.on('disconnect', () => {
      if (sessions.delete(socket.id)) io.emit('session:clients', [...sessions.values()]);
    });
  });

  async function start() {
    if (started) return network();
    await new Promise((resolveStart, reject) => {
      httpServer.once('error', reject);
      httpServer.listen(port, host, () => {
        httpServer.removeListener('error', reject);
        resolveStart();
      });
    });
    started = true;
    boundPort = httpServer.address().port;
    return network();
  }

  async function stop() {
    hub.stop();
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
    await new Promise((resolveStop) => io.close(resolveStop));
    if (httpServer.listening)
      await new Promise((resolveStop, reject) =>
        httpServer.close((error) => (error ? reject(error) : resolveStop())),
      );
    store.close();
    started = false;
  }

  return {
    app,
    io,
    httpServer,
    start,
    stop,
    getSnapshot,
    announcement: config.adminPin
      ? 'PIN de administración configurado.'
      : 'PIN de administración móvil (privado) ' + hub.adminPin,
  };
}

const directlyExecuted = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (directlyExecuted) {
  const server = createLigniaServer();
  server
    .start()
    .then((info) => {
      console.log(server.announcement);
      console.log(
        `\nLignia Forecast · históricos y simulaciones\nNotebook: ${info.localUrl}\nCelular:  ${info.preferredUrl}\n`,
      );
    })
    .catch((error) => {
      console.error(
        error.code === 'EADDRINUSE' ? 'El puerto está ocupado. Prueba PORT=4174 npm start.' : error.message,
      );
      process.exitCode = 1;
    });
  const shutdown = () => server.stop().finally(() => process.exit(0));
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
