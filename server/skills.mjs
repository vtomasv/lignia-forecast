import { createHash, randomUUID } from 'node:crypto';
import { allowedStyle, parseSpec } from '../src/skills.ts';
import { roles } from '../src/plant.ts';

const digest = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const consumer = (role) => role === 'operator' || role === 'manager';
const keyFor = (info) => digest(['actor', info.token]);
const browserFor = (info) => digest(['browser', info.browser]);
const actor = (role, owner) => roles[role] + ' · ' + owner.slice(0, 8);
const month = 30 * 24 * 60 * 60 * 1000;
const current =
  'SELECT v.*, s.stage,s.audience,s.proposal,s.reason,s.until FROM skill_versions v JOIN skill_states s ON s.id=v.id';
function material({ id, family, version, owner, role, spec }) {
  return digest({ id, family, version, owner, role, spec });
}
function unpack(row) {
  try {
    const spec = parseSpec(JSON.parse(row.spec));
    return spec && material({ ...row, spec }) === row.digest ? spec : null;
  } catch {
    return null;
  }
}

// The server owns the catalog, grants and pins. The browser only interprets a
// single authorized recipe. Nothing in this registry accepts a canvas patch.
export function createSkillRegistry(db, check) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS skill_policy(id INTEGER PRIMARY KEY CHECK(id=1), enabled INTEGER, epoch INTEGER);
    INSERT OR IGNORE INTO skill_policy VALUES(1,1,1);
    CREATE TABLE IF NOT EXISTS skill_charts(role TEXT PRIMARY KEY, enabled INTEGER NOT NULL);
    INSERT OR IGNORE INTO skill_charts VALUES('operator',1),('manager',1);
    CREATE TABLE IF NOT EXISTS skill_versions(
      id TEXT PRIMARY KEY, family TEXT NOT NULL, version INTEGER NOT NULL,
      owner TEXT NOT NULL, role TEXT NOT NULL, author_key TEXT NOT NULL,
      spec TEXT NOT NULL, digest TEXT UNIQUE NOT NULL, UNIQUE(family,version));
    CREATE INDEX IF NOT EXISTS skill_owner ON skill_versions(owner);
    CREATE TABLE IF NOT EXISTS skill_states(
      id TEXT PRIMARY KEY REFERENCES skill_versions(id), stage TEXT NOT NULL,
      audience TEXT, proposal TEXT, reason TEXT, until INTEGER);
    CREATE INDEX IF NOT EXISTS skill_status ON skill_states(stage,until);
    CREATE TABLE IF NOT EXISTS skill_pins(
      owner TEXT, browser TEXT, id TEXT REFERENCES skill_versions(id), PRIMARY KEY(owner,browser));
    CREATE TABLE IF NOT EXISTS skill_audit(
      seq INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, who TEXT, target TEXT,
      actor TEXT NOT NULL, event TEXT NOT NULL, digest TEXT, version INTEGER,
      audience TEXT, reason TEXT, governance INTEGER NOT NULL);
    CREATE TRIGGER IF NOT EXISTS skill_history_update BEFORE UPDATE ON skill_versions
      BEGIN SELECT RAISE(ABORT,'immutable recipe'); END;
    CREATE TRIGGER IF NOT EXISTS skill_history_delete BEFORE DELETE ON skill_versions
      BEGIN SELECT RAISE(ABORT,'immutable recipe'); END;
    CREATE TRIGGER IF NOT EXISTS skill_log_update BEFORE UPDATE ON skill_audit
      BEGIN SELECT RAISE(ABORT,'immutable event'); END;
    CREATE TRIGGER IF NOT EXISTS skill_log_delete BEFORE DELETE ON skill_audit
      BEGIN SELECT RAISE(ABORT,'immutable event'); END;
  `);
  // A pilot started with the previous schema keeps its existing events.
  if (
    !db
      .prepare('PRAGMA table_info(skill_audit)')
      .all()
      .some((c) => c.name === 'epoch')
  )
    db.exec('ALTER TABLE skill_audit ADD COLUMN epoch INTEGER');
  const columns = db
    .prepare('PRAGMA table_info(skill_versions)')
    .all()
    .map((c) => c.name);
  if (!columns.includes('author_browser'))
    db.exec('ALTER TABLE skill_versions ADD COLUMN author_browser TEXT');
  if (!columns.includes('origin'))
    db.exec("ALTER TABLE skill_versions ADD COLUMN origin TEXT NOT NULL DEFAULT 'manual'");
  const independent = (row, info) =>
    row.owner !== info.owner && row.author_key !== keyFor(info) && row.author_browser !== browserFor(info);
  const policy = () => db.prepare('SELECT enabled,epoch FROM skill_policy WHERE id=1').get();
  const permissions = () =>
    Object.fromEntries(
      db
        .prepare('SELECT role,enabled FROM skill_charts')
        .all()
        .map((r) => [r.role, !!r.enabled]),
    );
  function checkStyle(spec, role) {
    check(
      allowedStyle(spec, role, permissions()),
      'Para este rol solo se permiten versiones de lectura sin marcas.',
    );
  }
  const trace = db.prepare(
    'INSERT INTO skill_audit(at,who,target,actor,event,digest,version,audience,reason,governance,epoch) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
  );
  const pin = db.prepare('INSERT OR REPLACE INTO skill_pins VALUES (?,?,?)');
  const unpin = db.prepare('DELETE FROM skill_pins WHERE id=?');
  function audit(info, event, row, reason, governance = false) {
    trace.run(
      Date.now(),
      info?.owner || null,
      governance ? row?.owner || null : null,
      info ? actor(info.role, info.owner) : 'Lignia',
      event,
      row?.digest || null,
      row?.version || null,
      row?.audience || null,
      reason || null,
      Number(governance),
      policy().epoch,
    );
  }
  function transact(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  function expire() {
    const stale = db.prepare(current + " WHERE s.stage='published' AND s.until<=?").all(Date.now());
    if (!stale.length) return false;
    return transact(() => {
      for (const row of stale) {
        db.prepare("UPDATE skill_states SET stage='expired' WHERE id=?").run(row.id);
        unpin.run(row.id);
        audit(null, 'expired', row, 'Fin de vigencia', true);
      }
      return true;
    });
  }
  const available = (v, info) =>
    (v.stage === 'published' &&
      v.until > Date.now() &&
      (v.audience === info.role || v.owner === info.owner)) ||
    (v.owner === info.owner && ['private', 'pending'].includes(v.stage));
  function snapshot(info) {
    const { owner, role } = info,
      admin = role === 'admin';
    if (!admin && !consumer(role)) return;
    const { enabled, epoch } = policy(),
      charts = permissions();
    const rows = admin
      ? db.prepare(current + ' WHERE s.audience IS NOT NULL OR v.owner=? ORDER BY v.rowid DESC').all(owner)
      : db
          .prepare(
            current +
              " WHERE v.owner=? OR (s.audience=? AND s.stage='published' AND s.until>?) ORDER BY v.rowid DESC",
          )
          .all(owner, role, Date.now());
    const id =
      enabled &&
      db.prepare('SELECT id FROM skill_pins WHERE owner=? AND browser=?').get(owner, browserFor(info))?.id;
    let active = null;
    const entries = [];
    for (const row of rows) {
      const spec = unpack(row);
      if (!spec) continue;
      const mine = row.owner === owner;
      if (row.id === id && available(row, info) && allowedStyle(spec, role, charts)) active = row.id;
      entries.push({
        id: row.id,
        family: row.family,
        version: row.version,
        digest: row.digest,
        author: actor(row.role, row.owner),
        spec,
        mine,
        stage: row.stage,
        audience: row.audience,
        proposal: mine || admin ? row.proposal : undefined,
        reason: mine || admin ? row.reason : undefined,
        until: row.until || undefined,
        canReview: admin && row.stage === 'pending' && independent(row, info),
        origin: row.origin,
      });
    }
    const auditRows = db
      .prepare(
        `SELECT seq,at,actor,event,digest,version,audience,reason,epoch FROM skill_audit
      WHERE who=? OR target=? OR (?=1 AND governance=1) OR event IN ('pause','resume')
      OR (event IN ('allowCharts','blockCharts') AND audience=?)
      ORDER BY seq DESC LIMIT 50`,
      )
      .all(owner, owner, Number(admin), role);
    return { role, enabled: !!enabled, epoch, charts, entries, active, audit: auditRows };
  }
  function act(info, data) {
    try {
      return transact(() => {
        const { owner, role } = info,
          admin = role === 'admin';
        const { action } = data,
          { enabled, epoch } = policy();
        const fields = (...names) => {
          const allowed = ['action', 'epoch', ...names];
          check(
            Object.keys(data).length === allowed.length && allowed.every((k) => Object.hasOwn(data, k)),
            'La solicitud tiene campos no admitidos.',
          );
        };
        const reason = () => {
          check(
            typeof data.reason === 'string' &&
              data.reason.trim().length >= 6 &&
              data.reason.length <= 180 &&
              !/[<>\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(data.reason),
            'Incluye un motivo de 6 a 180 caracteres.',
          );
          return data.reason.trim();
        };
        const lookup = (id) => {
          check(typeof id === 'string');
          const row = db.prepare(current + ' WHERE v.id=?').get(id);
          check(row && unpack(row), 'Versión no disponible.');
          return row;
        };
        const match = (row) => check(row.digest === data.digest, 'La versión cambió. Abre la ficha actual.');
        const privateUser = () =>
          check(
            (admin || consumer(role)) && !(info.controlUntil > Date.now()),
            'Devuelve el control de planta antes de editar tus skills.',
          );
        check(admin || consumer(role), 'Este perfil no tiene acceso a las skills.');
        check(data.epoch === epoch, 'La política cambió. Actualiza la vista antes de continuar.');
        if (action === 'charts') {
          fields('enabled', 'audience', 'reason');
          const role = data.audience;
          check(
            admin &&
              consumer(role) &&
              typeof data.enabled === 'boolean' &&
              permissions()[role] !== data.enabled,
          );
          const why = reason();
          db.prepare('UPDATE skill_charts SET enabled=? WHERE role=?').run(Number(data.enabled), role);
          db.exec('UPDATE skill_policy SET epoch=epoch+1 WHERE id=1');
          if (!data.enabled) {
            // The creator may have published to a different role. A device's
            // effective role follows the owner for a private pin, audience otherwise.
            db.prepare(
              `DELETE FROM skill_pins AS p WHERE EXISTS (
              SELECT 1 FROM skill_versions v JOIN skill_states s ON s.id=v.id
              WHERE v.id=p.id AND json_extract(v.spec,'$.paint') != 'off' AND
              (CASE WHEN v.owner=p.owner THEN v.role ELSE s.audience END)=?)`,
            ).run(role);
          }
          audit(info, data.enabled ? 'allowCharts' : 'blockCharts', { audience: role }, why, true);
          return;
        }
        if (action === 'policy') {
          fields('enabled', 'reason');
          check(admin && typeof data.enabled === 'boolean' && data.enabled !== Boolean(enabled));
          db.prepare('UPDATE skill_policy SET enabled=?,epoch=epoch+1 WHERE id=1').run(Number(data.enabled));
          db.exec('DELETE FROM skill_pins');
          audit(info, data.enabled ? 'resume' : 'pause', null, reason(), true);
          return;
        }
        check(
          enabled || ['withdraw', 'reject', 'archive', 'clear'].includes(action),
          'Las skills están en pausa.',
        );
        if (action === 'clear') {
          fields();
          privateUser();
          const old = db
            .prepare('SELECT id FROM skill_pins WHERE owner=? AND browser=?')
            .get(owner, browserFor(info));
          if (old) {
            db.prepare('DELETE FROM skill_pins WHERE owner=? AND browser=?').run(owner, browserFor(info));
            audit(info, 'clear', lookup(old.id));
          }
          return;
        }
        if (action === 'save') {
          const assisted = Object.hasOwn(data, 'proposal');
          fields('base', 'spec', ...(assisted ? ['proposal'] : []));
          privateUser();
          const spec = parseSpec(data.spec);
          check(spec, 'Revisa el nombre, la referencia y las opciones de la skill.');
          checkStyle(spec, role);
          let origin = 'manual';
          if (assisted) {
            const draft = info.proposal;
            check(
              draft && draft.id === data.proposal && draft.epoch === epoch && draft.expiresAt > Date.now(),
              'El borrador de Dot venció o la política cambió. Pídelo otra vez.',
            );
            origin = digest(spec) === digest(draft.spec) ? 'openai' : 'edited';
          }
          const base = data.base === null ? null : lookup(data.base);
          check(!base || base.owner === owner, 'Solo el autor puede crear una versión.');
          const family = base?.family || randomUUID();
          const last =
            db.prepare('SELECT MAX(version) AS v FROM skill_versions WHERE family=?').get(family).v || 0;
          check(!base || last === base.version, 'Ya existe una versión más reciente. Ábrela para editar.');
          check(
            db.prepare('SELECT COUNT(*) AS n FROM skill_versions WHERE owner=?').get(owner).n < 100,
            'Llegaste al máximo de 100 versiones por perfil.',
          );
          const row = { id: randomUUID(), family, version: last + 1, owner, role, spec };
          row.digest = material(row);
          db.prepare(
            'INSERT INTO skill_versions(id,family,version,owner,role,author_key,spec,digest,author_browser,origin) VALUES(?,?,?,?,?,?,?,?,?,?)',
          ).run(
            row.id,
            family,
            row.version,
            owner,
            role,
            keyFor(info),
            JSON.stringify(spec),
            row.digest,
            browserFor(info),
            origin,
          );
          db.prepare("INSERT INTO skill_states(id,stage) VALUES(?,'private')").run(row.id);
          pin.run(owner, browserFor(info), row.id);
          audit(info, 'save', row);
          audit(info, 'activate', row);
          return { id: row.id };
        }
        const row = lookup(data.id);
        match(row);
        if (action === 'activate') {
          fields('id', 'digest');
          privateUser();
          check(available(row, info), 'Esta versión no está disponible para tu perfil.');
          checkStyle(unpack(row), role);
          pin.run(owner, browserFor(info), row.id);
          audit(info, action, row);
          return;
        }
        if (action === 'submit') {
          fields('id', 'digest', 'audience', 'reason');
          privateUser();
          check(
            row.owner === owner && row.stage === 'private' && consumer(data.audience),
            'Solo el autor puede proponer una versión privada.',
          );
          checkStyle(unpack(row), data.audience);
          const why = reason();
          db.prepare("UPDATE skill_states SET stage='pending', audience=?, proposal=? WHERE id=?").run(
            data.audience,
            why,
            row.id,
          );
          audit(info, action, { ...row, audience: data.audience }, why, true);
          return;
        }
        if (action === 'approve' || action === 'reject') {
          fields('id', 'digest', 'audience', 'reason');
          check(
            admin && row.stage === 'pending' && row.audience === data.audience && consumer(data.audience),
            'La propuesta o su audiencia cambió.',
          );
          check(independent(row, info), 'La revisión requiere otra identidad en un navegador independiente.');
          const publish = action === 'approve',
            why = reason();
          if (publish) checkStyle(unpack(row), row.audience);
          db.prepare('UPDATE skill_states SET stage=?,reason=?,until=? WHERE id=?').run(
            publish ? 'published' : 'rejected',
            why,
            publish ? Date.now() + month : null,
            row.id,
          );
          if (!publish) unpin.run(row.id);
          audit(info, action, row, why, true);
          return;
        }
        if (action === 'withdraw' || action === 'archive') {
          fields('id', 'digest', 'reason');
          const archive = action === 'archive';
          check(
            archive
              ? row.owner === owner && ['private', 'pending'].includes(row.stage)
              : admin && row.stage === 'published',
            'No puedes retirar esta versión.',
          );
          const why = reason();
          db.prepare("UPDATE skill_states SET stage='withdrawn',reason=? WHERE id=?").run(why, row.id);
          unpin.run(row.id);
          audit(info, action, row, why, !!row.audience);
          return;
        }
        check(false, 'Acción no admitida.');
      });
    } catch (error) {
      audit(info, 'denied', null, 'Solicitud rechazada', true);
      throw error;
    }
  }
  function draftPolicy(info, epoch) {
    const current = policy();
    check(
      (consumer(info.role) || info.role === 'admin') && !(info.controlUntil > Date.now()),
      'Crea la skill en tu vista personal.',
    );
    check(
      current.enabled && current.epoch === epoch,
      'La política cambió o las skills están en pausa. Revisa los permisos.',
    );
    return { charts: info.role === 'admin' || permissions()[info.role] === true };
  }
  return { act, snapshot, expire, draftPolicy };
}
