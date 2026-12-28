import { randomUUID } from 'node:crypto';
import { canAcknowledge } from '../src/dashboardLinks.ts';

// Each record is scoped to the verified workshop profile. Neither a socket ID
// nor the name typed by a visitor is an identity. No raw chat content is stored.
export function createWorkshopLedger(db, check) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS alert_proposals (' +
      'id TEXT PRIMARY KEY, owner TEXT NOT NULL, role TEXT NOT NULL, alertId TEXT NOT NULL, ' +
      'sensor TEXT NOT NULL, observed TEXT NOT NULL, revision INTEGER NOT NULL, expires INTEGER NOT NULL, ' +
      "status TEXT NOT NULL CHECK(status IN ('pending','canceled','confirmed')));" +
      'CREATE TABLE IF NOT EXISTS alert_receipts (' +
      'id TEXT PRIMARY KEY, owner TEXT NOT NULL, alertId TEXT NOT NULL, sensor TEXT NOT NULL, ' +
      'createdAt TEXT NOT NULL, UNIQUE(owner,alertId));' +
      'CREATE TABLE IF NOT EXISTS dot_responses (' +
      'id TEXT PRIMARY KEY, owner TEXT NOT NULL, turnId TEXT NOT NULL, contextId TEXT NOT NULL, ' +
      'revision INTEGER NOT NULL, contract TEXT NOT NULL, dataset TEXT NOT NULL, route TEXT NOT NULL, ' +
      'score TEXT, reason TEXT, createdAt TEXT NOT NULL);' +
      'CREATE INDEX IF NOT EXISTS dot_response_owner ON dot_responses(owner,createdAt);',
  );

  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function permit(actor) {
    check(actor?.owner && canAcknowledge(actor.role), 'Tu perfil no permite registrar un acuse.');
  }
  const columns = 'SELECT id,alertId,sensor,createdAt FROM alert_receipts WHERE owner=? ';
  const receipts = (owner) => db.prepare(columns + 'ORDER BY rowid DESC LIMIT 30').all(owner);
  function status(actor, alertId) {
    permit(actor);
    check(typeof alertId === 'string');
    return db.prepare(columns + 'AND alertId=?').get(actor.owner, alertId);
  }
  function prepare(actor, alert, revision, now = Date.now()) {
    permit(actor);
    check(alert, 'La alerta ya no está disponible.');
    const receipt = status(actor, alert.id);
    if (receipt) return { receipt };
    const id = randomUUID(),
      expires = now + 120_000;
    db.prepare("DELETE FROM alert_proposals WHERE status!='confirmed' AND expires<?").run(now);
    db.prepare("INSERT INTO alert_proposals VALUES(?,?,?,?,?,?,?,?,'pending')").run(
      id,
      actor.owner,
      actor.role,
      alert.id,
      alert.sensor,
      alert.createdAt,
      revision,
      expires,
    );
    return {
      proposal: {
        id,
        alertId: alert.id,
        sensor: alert.sensor,
        observed: alert.createdAt,
        revision,
        expires,
        status: 'INPUT_REQUIRED',
      },
    };
  }
  function decide(actor, data, alert, revision, now = Date.now()) {
    permit(actor);
    check(
      data &&
        Object.keys(data).length === 3 &&
        typeof data.id === 'string' &&
        typeof data.proposalId === 'string' &&
        ['confirm', 'cancel'].includes(data.decision),
      'Abre la revisión y confirma o cancela el acuse.',
    );
    return transaction(() => {
      const p = db
        .prepare('SELECT * FROM alert_proposals WHERE id=? AND owner=? AND role=? AND alertId=?')
        .get(data.proposalId, actor.owner, actor.role, data.id);
      check(p, 'La propuesta no corresponde a esta sesión o alerta.');
      if (p.status === 'confirmed') {
        check(data.decision === 'confirm', 'El acuse ya se registró.');
        return { receipt: status(actor, data.id), created: false };
      }
      if (data.decision === 'cancel') {
        db.prepare("UPDATE alert_proposals SET status='canceled' WHERE id=?").run(p.id);
        return { canceled: true };
      }
      check(p.status === 'pending', 'La revisión se canceló. Abre otra propuesta.');
      check(now < p.expires, 'La propuesta venció. Vuelve a revisar la alerta.');
      check(
        alert &&
          alert.id === p.alertId &&
          alert.sensor === p.sensor &&
          alert.createdAt === p.observed &&
          revision === p.revision,
        'La pantalla o la alerta cambió. Vuelve a revisarla.',
      );
      const result = db
        .prepare('INSERT INTO alert_receipts VALUES(?,?,?,?,?) ON CONFLICT(owner,alertId) DO NOTHING')
        .run(randomUUID(), actor.owner, alert.id, alert.sensor, new Date(now).toISOString());
      db.prepare("UPDATE alert_proposals SET status='confirmed' WHERE id=?").run(p.id);
      return { receipt: status(actor, data.id), created: result.changes === 1 };
    });
  }
  function response(owner, turn, dataset, route) {
    const id = randomUUID();
    db.prepare('INSERT INTO dot_responses VALUES(?,?,?,?,?,?,?,?,NULL,NULL,?)').run(
      id,
      owner,
      turn.turnId,
      turn.contextId,
      turn.revision,
      turn.version,
      dataset,
      route,
      new Date().toISOString(),
    );
    db.prepare(
      'DELETE FROM dot_responses WHERE owner=? AND id NOT IN ' +
        '(SELECT id FROM dot_responses WHERE owner=? ORDER BY rowid DESC LIMIT 100)',
    ).run(owner, owner);
    return id;
  }
  function rate(owner, { responseId, turnId, score, reason = null }) {
    check(
      typeof responseId === 'string' &&
        typeof turnId === 'string' &&
        ['up', 'down'].includes(score) &&
        [null, 'data', 'selection', 'clarity', 'other'].includes(reason),
      'Revisa la valoración.',
    );
    const result = db
      .prepare('UPDATE dot_responses SET score=?, reason=? WHERE id=? AND turnId=? AND owner=?')
      .run(score, reason, responseId, turnId, owner);
    check(result.changes === 1, 'Esta respuesta no está disponible para tu perfil.');
    return { score, reason };
  }
  function clear(owner, contextId) {
    check(typeof contextId === 'string');
    db.prepare('DELETE FROM dot_responses WHERE owner=? AND contextId=?').run(owner, contextId);
  }
  return { prepare, decide, status, receipts, response, rate, clear };
}
