// Two SDK handlers run in this process. Product agents receive typed, read-only
// selections. They never receive a transcript, a device token or an action.
import { randomUUID } from 'node:crypto';
import { AgentCard, SendMessageRequest, Message } from '@a2a-js/sdk';
import { AgentEvent, DefaultRequestHandler, InMemoryTaskStore, ServerCallContext } from '@a2a-js/sdk/server';
import { readRendererCapabilities } from '@a2ui/agent';
import { AgentToRendererMessageSchema } from '@a2ui/web_core/v1_0';
import { sameData, matchesTurn } from '../src/canvasContract.ts';
import { canAcknowledge, destination, resolveLink } from '../src/dashboardLinks.ts';
import {
  compatible,
  present,
  productRegistry,
  readFacts,
  studioState,
  initialCanvas,
} from '../src/workshop/contract.ts';
import { catalog } from './catalog.mjs';
import { check, canvas } from './store.mjs';

const key = (...p) => JSON.stringify(p);
const ms = (t) => +(performance.now() - t).toFixed(2);
function boundedSet(map, id, val, capacity = 384) {
  if (!map.has(id) && map.size >= capacity) map.delete(map.keys().next().value);
  map.set(id, val);
}

function service(view, pack) {
  const card = AgentCard.fromJSON({
    name: pack.id,
    description: 'Lectura interna del taller',
    version: pack.packageVersion,
    defaultInputModes: ['text/plain'],
    defaultOutputModes: ['application/json'],
    skills: [{ id: pack.query, name: pack.query, description: 'Consulta autorizada', tags: [pack.id] }],
  });
  return new DefaultRequestHandler(card, new InMemoryTaskStore(), {
    async execute(ctx, bus) {
      const { role, selection } = ctx.context.state.get('access') || {};
      const data = ctx.userMessage.metadata;
      check(
        ctx.context.user?.isAuthenticated && data?.selection === selection && data.version === pack.version,
      );
      check(ctx.userMessage.parts[0]?.content?.value === pack.query);
      const target = resolveLink(selection, role);
      check(target.code === 'OK' && target.patch.view === view);
      const state = studioState({ ...initialCanvas, ...target.patch });
      check(destination(state) === selection);
      const facts = readFacts(state, catalog);
      bus.publish(
        AgentEvent.message(
          Message.fromJSON({
            messageId: randomUUID(),
            contextId: ctx.contextId,
            role: 'ROLE_AGENT',
            parts: [{ mediaType: 'application/json', data: { version: pack.version, facts } }],
          }),
        ),
      );
    },
    async cancelTask() {
      throw Error('La lectura es unaria.');
    },
  });
}
const handlers = new Map(Object.entries(productRegistry).map(([view, pack]) => [view, service(view, pack)]));
export async function productRead({ state, pack, principal, contextId }) {
  const selection = destination(state);
  const request = SendMessageRequest.fromJSON({
    message: {
      messageId: randomUUID(),
      contextId,
      role: 'ROLE_USER',
      parts: [{ text: pack.query }],
      metadata: { version: pack.version, selection },
    },
  });
  const serverCall = new ServerCallContext({
    requestedVersion: '1.0',
    tenant: 'workshop',
    user: { isAuthenticated: true, userName: principal.owner },
    state: new Map([['access', { role: principal.role, selection }]]),
  });
  const result = await handlers.get(state.view).sendMessage(request, serverCall);
  const body = result.parts?.find((p) => p.content?.$case === 'data')?.content.value;
  check(
    result.contextId === contextId && body?.version === pack.version,
    'El producto no conservó el turno.',
  );
  return body.facts;
}

// Each result is private and immutable. Clients never supply the effective owner.
export function createCanvasRuntime({ read = productRead, now = Date.now, ttl = 30000 } = {}) {
  const cache = new Map(),
    pending = new Map(),
    links = new Map(),
    incidents = new Map();
  function forget(owner, thread) {
    for (const [id, v] of cache) if (v.owner === owner) cache.delete(id);
    for (const [id, v] of pending) if (v.owner === owner) pending.delete(id);
    for (const [id, v] of links) if (v.owner === owner && (!thread || v.thread === thread)) links.delete(id);
  }
  function occurrence(info, fresh = false) {
    check(info?.canvas && canAcknowledge(info.role), 'Este perfil solo puede leer.');
    let item = incidents.get(info.owner);
    if (fresh || !item) {
      item = { id: 'lab-' + randomUUID(), sensor: 'S31', createdAt: new Date(now()).toISOString() };
      boundedSet(incidents, info.owner, item);
    }
    return item;
  }
  async function render(info, data, permitted, scenario) {
    const started = performance.now();
    check(
      info?.canvas && info.owner && permitted() && ['operator', 'manager', 'viewer'].includes(info.role),
      'Perfil sin permiso para el Canvas.',
    );
    const state = canvas(data.state),
      context = data.context;
    check(
      sameData(state, studioState(state)) && matchesTurn(context, state, catalog),
      'La selección o la revisión del turno no coincide.',
    );
    const pack = productRegistry[state.view];
    const { owner, role } = info;
    const projection = key(
      'workshop',
      owner,
      role,
      context.boardVersion,
      pack.id,
      pack.packageVersion,
      pack.version,
    );
    const linkId = key(owner, role, context.contextId, pack.id, pack.packageVersion);
    if (!links.has(linkId))
      boundedSet(links, linkId, { owner, thread: context.contextId, ref: randomUUID() });
    const link = links.get(linkId);
    // Data versions, selection and policy are part of the key. Surface id and
    // capabilities are not. They always produce a new response envelope.
    const k = key(projection, destination({ ...state, table: false }), context.locale, context.period.zone);
    const allowed = () =>
      permitted() && info.owner === owner && info.role === role && links.get(linkId) === link;
    let status = 'hit',
      old = cache.get(k),
      facts;
    if (old && old.expires > now()) {
      facts = old.facts;
    } else {
      cache.delete(k);
      let flight = pending.get(k);
      status = flight ? 'joined' : 'miss';
      if (!flight) {
        check(pending.size < 128, 'El servicio está ocupado. Vuelve a intentar.');
        const entry = { owner };
        entry.promise = Promise.resolve()
          .then(() => read({ state, pack, principal: { owner, role }, contextId: link.ref }))
          .then((f) => {
            check(sameData(f, readFacts(state, catalog)), 'El dato recibido no coincide con la referencia.');
            if (pending.get(k) === entry && allowed())
              boundedSet(cache, k, { owner, expires: now() + ttl, facts: structuredClone(f) });
            return f;
          })
          .finally(() => {
            if (pending.get(k) === entry) pending.delete(k);
          });
        pending.set(k, entry);
        flight = entry;
      }
      facts = await flight.promise;
    }
    const lookupMs = ms(started);
    check(allowed(), 'Cambió el perfil, la vista o la autorización. Repite la lectura.');
    let ids = [];
    try {
      const offered = readRendererCapabilities(data.metadata, '1.0')?.['1.0']?.supportedCatalogIds;
      if (Array.isArray(offered)) ids = compatible(data.metadata, state.view);
    } catch {
      /* No UI without a valid offer on this turn. */
    }
    const messages = present(state, facts, ids, context.turnId, role, scenario);
    for (const m of messages) AgentToRendererMessageSchema.parse(m);
    return structuredClone({
      facts,
      context,
      ids,
      messages,
      ...(scenario ? { incident: scenario } : {}),
      trace: {
        status,
        lookupMs,
        product: pack.id,
        version: pack.packageVersion,
        context: link.ref,
        turn: context.turnId,
        bytes: messages.length ? Buffer.byteLength(JSON.stringify(messages)) : 0,
        elapsedMs: ms(started),
        calls: status === 'miss' ? 1 : 0,
      },
    });
  }
  return { render, forget, occurrence };
}

// One active provider call per owner. Pending owners take turns, even if a
// single person has multiple tabs. Local rules and product reads never wait here.
export function createAdmission(slots = 4) {
  const running = new Set(),
    queues = new Map();
  let count = 0,
    last;
  function pump() {
    while (running.size < slots) {
      const eligible = [...queues.keys()].filter((id) => !running.has(id));
      const owner = eligible.find((id) => id !== last) ?? eligible[0];
      if (!owner) break;
      const q = queues.get(owner);
      queues.delete(owner);
      const item = q.shift();
      count--;
      if (q.length) queues.set(owner, q);
      item.signal.removeEventListener('abort', item.abort);
      last = owner;
      running.add(owner);
      const release = () => {
        running.delete(owner);
        pump();
      };
      Promise.resolve()
        .then(() => {
          item.signal.throwIfAborted();
          return item.work(ms(item.start));
        })
        .then(item.resolve, item.reject)
        .finally(release);
    }
  }
  return (owner, signal, work) =>
    new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const q = queues.get(owner) ?? [];
      check(count < 32 && q.length < 3, 'El modelo está ocupado. Reintenta o usa la lectura local.');
      const item = {
        work,
        signal,
        start: performance.now(),
        resolve,
        reject,
        abort() {
          const pos = q.indexOf(item);
          if (pos < 0) return;
          q.splice(pos, 1);
          count--;
          if (!q.length) queues.delete(owner);
          reject(signal.reason);
        },
      };
      signal.addEventListener('abort', item.abort, { once: true });
      q.push(item);
      count++;
      queues.set(owner, q);
      pump();
    });
}
