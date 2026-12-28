import { DatabaseSync } from 'node:sqlite';
import { createWorkshopLedger } from './workshop-ledger.mjs';
import { createSkillRegistry } from './skills.mjs';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  validPatch,
  initialState,
  titles,
  metricNames,
  summary,
  months,
  matches,
  validTrigger,
  triggerVisible,
  measure,
  steamSignals,
  roleSummary,
  nextStep,
  dataset,
  related,
} from '../src/plant.ts';
import { num } from '../src/data.ts';
import { catalog } from './catalog.mjs';

const date = () => new Date().toISOString();
export function check(ok, message = 'Los datos no son válidos.') {
  if (!ok) throw new InputError(message);
}
export class InputError extends Error {}
export function field(v, max = 280, min = 1) {
  check(
    typeof v === 'string' && v.trim().length >= min && v.length <= max,
    'Revisa los campos obligatorios y su extensión.',
  );
  const safe = v.replace(/[<>\x00-\x1f]/g, ' ').trim();
  check(safe.length >= min, 'Falta texto en un campo obligatorio.');
  return safe;
}
export function expertContext(data) {
  if (!data) return;
  check(typeof data === 'object' && !Array.isArray(data));
  const values = {};
  for (const name of ['signal', 'alternative', 'verification']) {
    if (data[name]) values[name] = field(data[name], 280, 0);
  }
  if (Object.values(values).some(Boolean)) return values;
}
export function canvas(data) {
  check(validPatch(data), 'La vista contiene parámetros no válidos.');
  return { ...initialState, ...data };
}

export function matchRule(r, s, event, now) {
  if (r.metric === 'timer') return now >= r.due ? 'Recordatorio programado' : null;
  if (r.metric === 'alert') return event === 'S31' ? 'Alerta simulada de S31' : null;
  if (r.metric === 'view') return s.view === r.view ? 'Pantalla de planta · ' + titles[s.view] : null;
  const value = measure(s, catalog, r.metric);
  if (value === undefined || !matches(value, r)) return null;
  const detail = steamSignals.includes(r.metric)
    ? ' · ' + months[s.end] + ' 2026'
    : r.metric === 'sensor'
      ? ' · simulación a ' + s.horizon + ' h'
      : '';
  return metricNames[r.metric] + ' · ' + num(value, 1) + detail;
}

export function openStore(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL;
   PRAGMA busy_timeout=3000;
   CREATE TABLE IF NOT EXISTS board (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS entries (
     id TEXT PRIMARY KEY,owner TEXT NOT NULL,kind TEXT NOT NULL,body TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS owner_kind ON entries(owner,kind);
   CREATE INDEX IF NOT EXISTS kind ON entries(kind);
 `);
  const ledger = createWorkshopLedger(db, check);
  const upsert = db.prepare(
    'INSERT INTO entries(id,owner,kind,body) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body',
  );
  function save(owner, kind, data) {
    upsert.run(data.id, owner, kind, JSON.stringify(data));
    return data;
  }
  function list(owner, kind, limit = 100) {
    return db
      .prepare('SELECT body FROM entries WHERE owner=? AND kind=? ORDER BY rowid DESC LIMIT ?')
      .all(owner, kind, limit)
      .map((it) => JSON.parse(it.body));
  }
  function get(id, kind, owner) {
    check(typeof id === 'string');
    const row = db.prepare('SELECT * FROM entries WHERE kind=? AND id=?').get(kind, id);
    check(row && (!owner || row.owner === owner), 'Registro no disponible.');
    return { owner: row.owner, item: JSON.parse(row.body) };
  }
  function remove(id, kind, owner) {
    get(id, kind, owner);
    db.prepare('DELETE FROM entries WHERE id=? AND owner=? AND kind=?').run(id, owner, kind);
  }
  function decisions(owner, role) {
    if (role === 'display') return [];
    const all = role === 'admin';
    return db
      .prepare(
        `SELECT body FROM entries WHERE kind='decision' AND
     (? OR owner=? OR (json_extract(body,'$.status')='approved' AND json_extract(body,'$.audience') IN (?, 'all')))
     ORDER BY rowid DESC LIMIT 200`,
      )
      .all(Number(all), owner, role)
      .map((row) => JSON.parse(row.body));
  }
  function personal(owner, role) {
    return {
      views: list(owner, 'view').map((v) => ({ ...v, state: canvas(v.state) })),
      inbox: list(owner, 'mail'),
      receipts: ledger.receipts(owner),
      rules: list(owner, 'rule'),
      decisions: decisions(owner, role),
    };
  }
  function saveView(owner, data) {
    const name = field(data.name, 48);
    const views = list(owner, 'view');
    const found = views.find((v) => v.name === name);
    check(found || views.length < 24, 'Puedes guardar hasta 24 vistas. Elimina una para continuar.');
    return save(owner, 'view', {
      id: found?.id || randomUUID(),
      name,
      state: canvas(data.state),
      home: found?.home || false,
    });
  }
  function homeView(owner, id) {
    const { item } = get(id, 'view', owner);
    const current = list(owner, 'view').find((v) => v.home);
    db.exec('BEGIN IMMEDIATE');
    try {
      if (current) save(owner, 'view', { ...current, home: false });
      if (current?.id !== item.id) save(owner, 'view', { ...item, home: true });
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function addDecision(owner, session, data) {
    const state = canvas(data.state);
    // Do not promote personal notes, presentation labels or goals into shared evidence.
    Object.assign(state, { note: '', heading: '', indicator: null, goal: null });
    let trigger;
    if (data.trigger) {
      const { metric, threshold, op } = data.trigger;
      trigger = { metric, threshold, op };
      check(
        validTrigger(trigger) && triggerVisible(trigger, state),
        'Elige una señal de vapor visible y un umbral válido.',
      );
      const value = measure(state, catalog, metric);
      check(
        value !== undefined && matches(value, trigger),
        'El caso registrado debe cumplir la condición que se quiere reutilizar.',
      );
    }
    check(['operator', 'admin', 'manager', 'all', 'viewer'].includes(data.audience));
    return save(owner, 'decision', {
      id: randomUUID(),
      createdAt: date(),
      actor: session.name,
      role: session.role,
      state,
      observation: summary(state, catalog),
      action: field(data.action),
      outcome: field(data.outcome),
      expert: expertContext(data.expert),
      guidance: field(data.guidance, 600),
      audience: data.audience,
      trigger,
      status: 'pending',
    });
  }
  function review(id, session, status) {
    check(
      session.role === 'admin' && ['approved', 'rejected'].includes(status),
      'Se necesita revisión de administración.',
    );
    const { owner, item } = get(id, 'decision');
    check(item.status !== 'rejected' && status !== item.status, 'Esa revisión ya está cerrada.');
    return save(owner, 'decision', { ...item, status, reviewer: session.name, reviewedAt: date() });
  }
  function rule(owner, data, role = 'operator') {
    check(list(owner, 'rule').length < 32, 'Elimina una regla antes de crear otra.');
    check(Object.hasOwn(metricNames, data.metric) && ['task', 'notify', 'brief'].includes(data.action));
    const timer = data.metric === 'timer';
    if (timer) check(Number.isSafeInteger(data.due) && data.due > Date.now(), 'Elige una fecha futura.');
    if (data.metric === 'view') check(Object.hasOwn(titles, data.view));
    if (!['timer', 'view', 'alert'].includes(data.metric)) check(validTrigger(data), 'Umbral no válido.');
    return save(owner, 'rule', {
      id: randomUUID(),
      metric: data.metric,
      threshold: data.threshold ?? 0,
      op: data.op || 'gte',
      view: data.view || 'consumo',
      due: timer ? data.due : 0,
      action: data.action,
      role,
      text: field(data.text, 180),
      enabled: true,
      matched: false,
    });
  }
  function toggle(owner, id, enabled) {
    const { item } = get(id, 'rule', owner);
    check(typeof enabled === 'boolean');
    check(!enabled || !item.due || item.due > Date.now(), 'Este recordatorio ya venció.');
    return save(owner, 'rule', { ...item, enabled, matched: false });
  }
  function read(owner, id, done) {
    const { item } = get(id, 'mail', owner);
    return save(owner, 'mail', {
      ...item,
      read: true,
      done: item.task && typeof done === 'boolean' ? done : item.done,
    });
  }
  // A scheduled analysis is deterministic and runs offline. Keep the approved
  // reference by id so a withdrawn recommendation disappears from past reports.
  function brief(owner, r, state) {
    const role = r.role || 'operator';
    const scope =
      steamSignals.includes(r.metric) && r.metric !== 'gap' && state.lines[0] !== r.metric
        ? { ...state, lines: [r.metric] }
        : state;
    const data = dataset(scope, catalog);
    const note = decisions(owner, role).find((d) => related(d, scope, role, catalog));
    const observation =
      r.metric === 'gap'
        ? 'La brecha entre Línea 2 y Línea 1 fue de ' +
          num(measure(scope, catalog, 'gap'), 0) +
          ' kg/m³ en ' +
          months[scope.end].toLowerCase() +
          '.'
        : roleSummary(scope, catalog, role);
    return {
      observation,
      advice: nextStep(scope, role),
      decisionId: note?.id,
      source: data ? data.kind + ' · ' + data.locator : 'Simulador de Lignia · Datos sintéticos',
    };
  }
  // Evaluate on shared dashboard events, including while the owner is offline. The
  // edge latch and delivery share one transaction, so reconnects cannot duplicate a task.
  function evaluate(state, event = '', now = Date.now()) {
    const delivered = [];
    const timersOnly = event === 'timer';
    const rules = db
      .prepare(
        `SELECT owner,body FROM entries WHERE kind='rule' AND json_extract(body,'$.enabled')=1
      AND (?=0 OR (json_extract(body,'$.metric')='timer' AND json_extract(body,'$.due')<=?))`,
      )
      .all(Number(timersOnly), now);
    if (!rules.length) return delivered;
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const { owner, body } of rules) {
        const r = JSON.parse(body);
        const title = matchRule(r, state, event, now);
        const alert = r.metric === 'alert';
        if (!alert && !!title === r.matched) continue;
        if (!alert) save(owner, 'rule', { ...r, matched: !!title, enabled: !r.due || !title });
        if (!title) continue;
        const context = alert ? { ...state, view: 'forecast', sensor: 'S31', scenario: 'baseline' } : state;
        const item = save(owner, 'mail', {
          id: randomUUID(),
          createdAt: date(),
          title,
          body: r.text,
          brief: r.action === 'brief' ? brief(owner, r, context) : undefined,
          state: context,
          read: false,
          task: r.action === 'task',
          done: false,
        });
        delivered.push({ owner, item });
      }
      db.exec('COMMIT');
      return delivered;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function load() {
    const saved = db.prepare('SELECT body FROM board WHERE id=1').get();
    const data = saved ? JSON.parse(saved.body) : { state: initialState, version: 1 };
    return { ...data, state: canvas(data.state) };
  }
  function persist(state, version) {
    db.prepare('INSERT OR REPLACE INTO board(id,body) VALUES(1,?)').run(JSON.stringify({ state, version }));
  }
  return {
    ledger,
    skills: createSkillRegistry(db, check),
    load,
    persist,
    personal,
    saveView,
    homeView,
    remove,
    addDecision,
    review,
    decisions,
    rule,
    toggle,
    read,
    evaluate,
    close: () => db.close(),
  };
}
