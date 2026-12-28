import { setTimeout as pause } from 'node:timers/promises';
import { createCanvasRuntime, createAdmission } from './canvas-runtime.mjs';
import { canAcknowledge } from '../src/dashboardLinks.ts';
import { randomBytes, randomInt } from 'node:crypto';
import express from 'express';
import { same, hash } from './api.mjs';
import { check, InputError, canvas } from './store.mjs';
import { askDot, transcribe, distill } from './dot.mjs';
import { catalog } from './catalog.mjs';
import { proposeSkill } from './skill-draft.mjs';
import { isSkillRequest } from '../src/skills.ts';
import { roles } from '../src/plant.ts';
import { resolveLink } from '../src/dashboardLinks.ts';
import { studioState } from '../src/workshop/contract.ts';
import { matchesTurn, productFor } from '../src/canvasContract.ts';

export function installSessions({
  app,
  io,
  config,
  store,
  sessions,
  getSnapshot,
  getBoard,
  record,
  localModel,
}) {
  const room = createCanvasRuntime();
  const admit = createAdmission();
  const identities = new Map(),
    limits = new Map(),
    pairs = new Map();
  const random = () => randomBytes(32).toString('hex');
  const loopback = (req) =>
    ['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host || '') &&
    !req.headers['x-forwarded-for'];
  const localAdmin = (req) => !config.adminPin && loopback(req);
  const adminPin = config.adminPin || String(randomInt(100000, 1000000));
  function allowance(key, max) {
    const now = Date.now();
    const bucket = limits.get(key);
    if (!bucket || bucket.end < now) {
      limits.set(key, { count: 1, end: now + 60000 });
      return true;
    }
    return ++bucket.count <= max;
  }
  function personal(info) {
    const base = store.personal(info.owner, info.role);
    return { ...base, skills: store.skills.snapshot(info) };
  }
  function update(owner) {
    for (const [id, info] of identities) {
      if (!owner || owner === info.owner) io.to(id).emit('personal:update', personal(info));
    }
  }
  function evaluate(event) {
    const changes = store.evaluate(getBoard().state, event);
    for (const { owner, item } of changes) {
      for (const [id, info] of identities) if (info.owner === owner) io.to(id).emit('personal:mail', item);
      update(owner);
    }
  }
  function report(error) {
    return error instanceof InputError ? error.message : 'No se completó la operación. Vuelve a intentar.';
  }
  const timer = setInterval(() => {
    evaluate('timer');
    if (store.skills.expire()) update();
    for (const [id, info] of identities) {
      if (info.proposal?.expiresAt <= Date.now()) delete info.proposal;
      if (info.controlUntil && info.controlUntil <= Date.now()) {
        setControl(id, info, 0);
        record('permission', 'Venció el control temporal.', sessions.get(id).name);
      }
    }
    for (const [code, pair] of pairs) if (pair.expiry < Date.now()) pairs.delete(code);
    for (const [key, b] of limits) if (b.end < Date.now()) limits.delete(key);
  }, 1000);
  timer.unref();
  app.get('/api/access', (req, res) =>
    res.set('Cache-Control', 'no-store').json({
      localAdmin: localAdmin(req),
      localModel: localModel(),
      managerPin: !!config.managerPin,
      online: !!config.key,
      ...(config.skillDemo === true && { skillDemo: true }),
    }),
  );
  app.post(
    '/api/dot/voice',
    (req, res, next) => {
      const token = req.get('Authorization')?.replace(/^Bearer /, '');
      if (!config.key || ![...identities.values()].some((info) => same(info.voice, token)))
        return res.status(403).json({ error: 'Vuelve a conectar tu perfil con Dot.' });
      if (!allowance('voice:' + req.ip, 10) || !allowance('global-ai', 60))
        return res.status(429).json({ error: 'Espera un minuto para volver a grabar.' });
      next();
    },
    express.raw({ type: ['audio/*', 'video/mp4', 'video/webm'], limit: '6mb' }),
    async (req, res) => {
      try {
        const text = await transcribe(config, req.body, req.get('content-type')?.split(';')[0]);
        res.set('Cache-Control', 'no-store').json({ text });
      } catch {
        res
          .status(422)
          .json({ error: 'No pude transcribir este audio. Prueba otra grabación o escribe el pedido.' });
      }
    },
  );
  app.use('/api/dot/voice', (_err, _req, res, _next) =>
    res.status(413).json({ error: 'Usa una grabación de hasta 6 MB.' }),
  );
  function setControl(id, info, until) {
    info.controlUntil = until;
    info.draftSequence = (info.draftSequence || 0) + 1;
    delete info.proposal;
    const session = sessions.get(id);
    if (until) session.controlUntil = until;
    else delete session.controlUntil;
    io.to(id).emit('control:status', until);
    io.emit('session:clients', [...sessions.values()]);
  }
  const trainingEvents = new Set([
    'view:resolve',
    'canvas:incident',
    'canvas:read',
    'alert:prepare',
    'alert:status',
    'alert:ack',
    'dot:rate',
    'dot:clear',
    'dot:cancel',
    'dot:ask',
  ]);
  function attach(socket) {
    const fallbackBrowser = random();
    const ip = socket.handshake.address;
    const on = (event, handler, join = false) =>
      socket.on(event, async (payload = {}, ack) => {
        if (typeof ack !== 'function') ack = () => {};
        try {
          check(payload && typeof payload === 'object' && !Array.isArray(payload));
          const identity = identities.get(socket.id);
          if (!join) check(identity, 'Elige un perfil personal para continuar.');
          if (!join && identity?.canvas)
            check(trainingEvents.has(event), 'Ese comando no pertenece al Canvas de demostración.');
          const value = await handler(payload, identity, sessions.get(socket.id));
          ack({ ok: true, ...value });
        } catch (error) {
          ack({ ok: false, error: report(error) });
        }
      });
    on(
      'session:join',
      (data) => {
        const { role, pin } = data;
        const training = data.canvas === true;
        if (training)
          check(
            ['operator', 'viewer', 'manager', 'display'].includes(role) && !data.pair,
            'Elige un perfil de la demostración.',
          );
        check(typeof role === 'string' && Object.hasOwn(roles, role), 'Elige un perfil válido.');
        if ((role === 'admin' && !localAdmin(socket.request)) || (role === 'manager' && config.managerPin)) {
          check(allowance('pin:' + ip, 8), 'Espera un minuto antes de volver a intentar.');
          check(
            same(pin, role === 'admin' ? adminPin : config.managerPin),
            'PIN incorrecto. Usa el código de tu perfil.',
          );
          limits.delete('pin:' + ip);
        }
        const name =
          typeof data.name === 'string'
            ? data.name
                .replace(/[<>\x00-\x1f]/g, '')
                .trim()
                .slice(0, 48)
            : '';
        const session = {
          id: socket.id,
          role,
          name: name || roles[role],
          joinedAt: sessions.get(socket.id)?.joinedAt || new Date().toISOString(),
        };
        let identity;
        if (role !== 'display') {
          let token = data.device;
          if (data.pair) {
            check(allowance('pair:' + ip, 8), 'Espera un minuto antes de volver a intentar.');
            const paired = pairs.get(data.pair);
            check(
              paired && paired.expiry > Date.now() && paired.role === role,
              'El vínculo venció o pertenece a otro rol.',
            );
            token = paired.token;
            pairs.delete(data.pair);
          }
          if (typeof token !== 'string' || !/^([a-f0-9]{64})$/.test(token)) token = random();
          identity = {
            owner: hash((training ? 'canvas:' : '') + role + ':' + token).toString('hex'),
            token,
            role,
            voice: random(),
            canvas: training,
          };
          identity.browser =
            typeof data.browser === 'string' && /^[a-f0-9]{32}$/.test(data.browser)
              ? data.browser
              : fallbackBrowser;
        }
        identities.get(socket.id)?.activeTurn?.controller.abort();
        identities.delete(socket.id);
        if (identity) identities.set(socket.id, identity);
        sessions.set(socket.id, session);
        const threadScope = identity
          ? hash('dot-thread:' + identity.owner)
              .toString('hex')
              .slice(0, 32)
          : undefined;
        const destination = data.search
          ? resolveLink(data.search, role, config.skillDemo === true)
          : undefined;
        const previous =
          destination?.code === 'INVALID_LINK' && threadScope && data.previous?.scope === threadScope
            ? resolveLink(data.previous.search, role)
            : undefined;
        socket.emit('session:init', {
          ...getSnapshot(),
          catalog,
          device: identity?.token,
          voice: identity?.voice,
          threadScope,
          destination,
          previous,
          personal: identity ? personal(identity) : undefined,
          online: Boolean(config.key),
        });
        io.emit('session:clients', [...sessions.values()]);
        return { device: identity?.token };
      },
      true,
    );
    on('view:resolve', (data, info) => ({ destination: resolveLink(data.search, info.role) }));
    const currentAlert = (id, info) => {
      if (!info.canvas) return getSnapshot().alerts.find((item) => item.id === id);
      const event = room.occurrence(info);
      return id === event.id ? event : undefined;
    };
    // Practice incidents are scoped to one profile and are never emitted to the wall.
    on('canvas:incident', (data, info) => {
      check(info.canvas && canAcknowledge(info.role) && allowance('practice:' + info.owner, 80));
      const event = room.occurrence(info, data.renew === true);
      delete info.card;
      if (data.renew === true) delete info.review;
      const receipt = store.ledger.status(info, event.id);
      return {
        incident: {
          alertId: event.id,
          observed: event.createdAt,
          ...(receipt ? { receiptId: receipt.id } : {}),
        },
        receipt: receipt ?? null,
      };
    });
    on('canvas:read', async (data, info) => {
      check(
        info.canvas && data.context && allowance('render:' + info.owner, 180),
        'Espera un momento y vuelve a leer.',
      );
      const version = getBoard().version;
      check(data.context.boardVersion === version, 'Cambió el tablero. Vuelve a leer.');
      if (
        data.state?.view !== 'forecast' ||
        info.review?.context !== data.context.contextId ||
        info.review?.revision !== data.context.revision
      )
        delete info.card;
      const turn = Symbol();
      info.readTurn = turn;
      delete info.review;
      const occurrence =
        data.state?.view === 'forecast' && canAcknowledge(info.role) ? room.occurrence(info) : null;
      const authorized = () =>
        identities.get(socket.id) === info &&
        info.readTurn === turn &&
        getBoard().version === version &&
        (!occurrence || room.occurrence(info) === occurrence);
      let incident;
      if (occurrence) {
        const receipt = store.ledger.status(info, occurrence.id);
        incident = {
          alertId: occurrence.id,
          observed: occurrence.createdAt,
          ...(receipt
            ? { receiptId: receipt.id }
            : info.card?.alertId === occurrence.id
              ? { proposal: info.card }
              : {}),
        };
      }
      const frame = await room.render(info, data, authorized, incident);
      check(authorized(), 'Cambió el turno. Repite la lectura.');
      if (incident && !incident.receiptId && frame.ids.length) {
        info.review = {
          id: incident.alertId,
          context: data.context.contextId,
          revision: data.context.revision,
          version,
        };
      } else delete info.card;
      return { frame };
    });
    on('alert:prepare', (data, info) => {
      check(allowance('review:' + info.owner, 30), 'Espera un minuto antes de abrir otra revisión.');
      if (info.canvas)
        check(
          info.review?.id === data.id && info.review.version === getBoard().version,
          'Abre una lectura vigente de S31 con componentes de acción.',
        );
      const when = Date.now() - (info.canvas && data.exercise === 'expired' ? 120001 : 0);
      const value = store.ledger.prepare(info, currentAlert(data.id, info), getBoard().version, when);
      if (info.canvas) info.card = value.proposal;
      return value;
    });
    on('alert:status', (data, info) => ({ receipt: store.ledger.status(info, data.id) ?? null }));
    on('alert:ack', (data, info) => {
      if (info.canvas)
        check(
          (info.card?.id === data.proposalId && info.review?.id === data.id) ||
            store.ledger.status(info, data.id),
          'La propuesta cambió. Vuelve a revisar la alerta.',
        );
      let result;
      try {
        result = store.ledger.decide(info, data, currentAlert(data.id, info), getBoard().version);
      } finally {
        if (info.canvas && info.card?.id === data.proposalId) delete info.card;
      }
      if (result.created) {
        // Activity contains no profile identifier or private receipt.
        if (!info.canvas)
          record('acknowledgement', 'Se revisó la alerta simulada de ' + result.receipt.sensor + '.');
        update(info.owner);
      }
      return result;
    });
    on('dot:rate', (data, info) => store.ledger.rate(info.owner, data));
    on('dot:clear', (data, info) => {
      if (info.activeTurn?.thread === data.contextId) info.activeTurn.controller.abort();
      const result = store.ledger.clear(info.owner, data.contextId);
      room.forget(info.owner, data.contextId);
      if (info.canvas) {
        delete info.review;
        delete info.card;
        delete info.readTurn;
      }
      return result;
    });
    on('dot:cancel', (data, info) => {
      const active = info.activeTurn;
      if (active && data.turnId === active.id) active.controller.abort();
    });
    on('skill:act', (data, info) => {
      check(allowance('skills:' + ip, 80), 'Espera un minuto antes de editar más versiones.');
      const result = store.skills.act(info, data);
      if (data.action === 'save') delete info.proposal;
      if (data.action === 'charts' || data.action === 'policy') {
        for (const session of identities.values()) delete session.proposal;
      }
      update(['save', 'activate', 'clear'].includes(data.action) ? info.owner : undefined);
      return result;
    });
    on('skill:discard', (data, info) => {
      if (info.proposal && info.proposal.id === data.id) delete info.proposal;
    });
    on('skill:propose', async (data, info) => {
      check(
        Object.keys(data).length === 3 && ['text', 'epoch', 'focus'].every((k) => Object.hasOwn(data, k)),
      );
      const policy = store.skills.draftPolicy(info, data.epoch);
      check(
        allowance('draft:' + ip, 12) && allowance('global-ai', 60),
        'Espera un minuto antes de crear otro borrador.',
      );
      const sequence = (info.draftSequence = (info.draftSequence || 0) + 1);
      const spec = await proposeSkill(config, data, policy);
      check(
        identities.get(socket.id) === info && info.draftSequence === sequence,
        'Sesión o petición modificada. Vuelve a pedir la skill.',
      );
      store.skills.draftPolicy(info, data.epoch);
      const proposal = { id: random(), spec, epoch: data.epoch, expiresAt: Date.now() + 15 * 60 * 1000 };
      info.proposal = proposal;
      return { proposal };
    });
    on('profile:admin-code', (_, info) => {
      check(
        localAdmin(socket.request) && info.role === 'admin',
        'Solo la administración local puede consultar el PIN generado.',
      );
      return { code: adminPin };
    });
    on('profile:pair', (_, identity) => {
      check(!identity.canvas, 'Los perfiles de demostración son privados de la pestaña.');
      let code;
      do {
        code = String(randomInt(10000000, 100000000));
      } while (pairs.has(code));
      for (const [key, pair] of pairs) if (pair.token === identity.token) pairs.delete(key);
      pairs.set(code, { token: identity.token, role: identity.role, expiry: Date.now() + 120000 });
      return { code };
    });
    on('dot:ask', async (data, info, session) => {
      check(
        typeof data.text === 'string' && !isSkillRequest(data.text),
        'Abre Crear skill en Dot para revisar una propuesta privada.',
      );
      if (info.canvas)
        check(data.context && data.privateView === true, 'El Canvas requiere un contexto privado.');
      check(
        allowance('chat:' + (info.canvas ? info.owner : ip), info.canvas ? 80 : 24),
        'Demasiadas consultas. Espera un minuto.',
      );
      if (!data.local && config.key)
        check(allowance('global-ai', 60), 'Se alcanzó el límite de consultas por minuto.');
      const state = canvas(data.state);
      if (info.canvas) studioState(state);
      const { context } = data;
      const shared = (info.role === 'admin' && !data.privateView) || info.controlUntil > Date.now();
      if (context !== undefined) {
        check(matchesTurn(context, state, catalog), 'El contexto de la consulta no coincide con la vista.');
        check(
          (!shared && !info.canvas) || getBoard().version === context.boardVersion,
          'La pantalla cambió. Repite la consulta.',
        );
      }
      info.activeTurn?.controller.abort();
      const turn = { id: context?.turnId, thread: context?.contextId, controller: new AbortController() };
      info.activeTurn = turn;
      try {
        const signal = AbortSignal.any([turn.controller.signal, AbortSignal.timeout(23500)]);
        const ask = (queueMs = 0) => {
          check(
            identities.get(socket.id) === info && info.activeTurn === turn && !signal.aborted,
            'Consulta cancelada.',
          );
          if (shared)
            check(
              (info.role === 'admin' || info.controlUntil > Date.now()) &&
                (!context || context.boardVersion === getBoard().version),
              'Cambió el permiso o la pantalla.',
            );
          return askDot(
            config,
            { ...session, shared, canvas: info.canvas },
            { ...data, state, signal },
            store.decisions(info.owner, info.role),
          ).then((reply) => (info.canvas ? { ...reply, queueMs } : reply));
        };
        if (info.canvas && data.exercise === 'late') await pause(1550, undefined, { signal });
        if (info.canvas && data.exercise === 'down')
          throw new InputError(
            'El producto de prueba no respondió. Se mantiene la última lectura verificada.',
          );
        const reply = !data.local && config.key ? await admit(info.owner, signal, ask) : await ask();
        check(identities.get(socket.id) === info, 'Cambiaste de perfil. Repite la consulta.');
        check(info.activeTurn === turn && !turn.controller.signal.aborted, 'Consulta cancelada.');
        if (context) {
          check(!signal.aborted, 'Se agotó la espera. Repite tu consulta.');
          const sameScope =
            shared === ((info.role === 'admin' && !data.privateView) || info.controlUntil > Date.now());
          check(
            sameScope && ((!shared && !info.canvas) || getBoard().version === context.boardVersion),
            'La pantalla o el permiso cambió. Repite la consulta.',
          );
          const version = productFor(reply.selection?.view ?? state.view)?.version ?? 'workshop-v1';
          reply.responseId = store.ledger.response(info.owner, context, version, reply.engine);
          reply.context = context;
        }
        return { reply };
      } finally {
        if (info.activeTurn === turn) delete info.activeTurn;
      }
    });
    on('view:save', (data, { owner }) => {
      store.saveView(owner, data);
      update(owner);
    });
    on('view:home', (data, { owner, role }) => {
      check(
        ['operator', 'manager', 'viewer'].includes(role),
        'La pantalla compartida conserva su propia vista de inicio.',
      );
      store.homeView(owner, data.id);
      update(owner);
    });
    on('view:remove', (data, { owner }) => {
      store.remove(data.id, 'view', owner);
      update(owner);
    });
    on('decision:distill', async (data, info) => {
      check(
        allowance('distill:' + ip, 8) && allowance('global-ai', 60),
        'Espera un minuto antes de repetir.',
      );
      const guidance = await distill(config, { ...data, state: canvas(data.state) });
      check(identities.get(socket.id) === info);
      return { guidance };
    });
    on('decision:add', (data, { owner }, session) => {
      store.addDecision(owner, session, data);
      update();
    });
    on('decision:review', (data, _, session) => {
      store.review(data.id, session, data.status);
      update();
    });
    on('rule:add', (data, { owner, role }) => {
      store.rule(owner, data, role);
      evaluate();
      update(owner);
    });
    on('rule:toggle', (data, { owner }) => {
      store.toggle(owner, data.id, data.enabled);
      evaluate();
      update(owner);
    });
    on('rule:remove', (data, { owner }) => {
      store.remove(data.id, 'rule', owner);
      update(owner);
    });
    on('mail:read', (data, { owner }) => {
      store.read(owner, data.id, data.done);
      update(owner);
    });
    on('control:request', (_, info, session) => {
      check(!info.canvas && ['manager', 'operator'].includes(info.role) && allowance('request:' + ip, 5));
      const admins = [...sessions.values()].filter((s) => s.role === 'admin');
      check(admins.length, 'No hay administradores conectados.');
      for (const admin of admins) io.to(admin.id).emit('control:request', session);
    });
    on('control:grant', (data, info) => {
      const target = identities.get(data.id);
      check(
        info.role === 'admin' &&
          target &&
          ['operator', 'manager'].includes(target.role) &&
          typeof data.grant === 'boolean',
      );
      if (data.grant)
        for (const [id, previous] of identities) {
          if (id !== data.id && previous.controlUntil) {
            setControl(id, previous, 0);
            record(
              'permission',
              'Se transfirió el control de ' + sessions.get(id).name,
              sessions.get(socket.id).name,
            );
          }
        }
      setControl(data.id, target, data.grant ? Date.now() + 300000 : 0);
      record(
        'permission',
        (data.grant ? 'Autorizó el control por 5 minutos a ' : 'Retiró el control de ') +
          sessions.get(data.id).name,
        sessions.get(socket.id).name,
      );
    });
    on('control:release', (_, info, session) => {
      check(info.controlUntil > Date.now(), 'El control ya finalizó.');
      setControl(socket.id, info, 0);
      record('permission', 'Devolvió el control de planta.', session.name);
    });
    socket.on('disconnect', () => {
      identities.get(socket.id)?.activeTurn?.controller.abort();
      identities.delete(socket.id);
    });
  }
  return {
    attach,
    evaluate,
    adminPin,
    canDirect: (id) => identities.get(id)?.controlUntil > Date.now(),
    stop: () => clearInterval(timer),
  };
}
