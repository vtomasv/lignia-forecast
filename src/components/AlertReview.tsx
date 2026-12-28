import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ClipboardCheck, ReceiptText } from 'lucide-react';
import { canAcknowledge, destination } from '../dashboardLinks';
import { initialState, roles } from '../plant';
import type { AlertItem, AlertProposal, Receipt } from '../types';
import type { AppSession } from '../useLignia';
import { Modal } from './Dialogs';

const stamp = (date: string | number) =>
  new Date(date).toLocaleString('es-CL', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
type Result = { ok: boolean; proposal?: AlertProposal; receipt?: Receipt; canceled?: boolean };
type Props = { app: AppSession; alert: AlertItem; close?: () => void };

export function AlertActions({ app, alert, close }: Props) {
  const [proposal, setProposal] = useState<AlertProposal>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  const locked = useRef(false);
  const receipt = app.personal.receipts?.find((r) => r.alertId === alert.id);
  const stale = proposal && (proposal.revision !== app.version || proposal.alertId !== alert.id);
  const clear = () => {
    if (app.incoming?.id === alert.id) app.setIncoming(null);
  };
  useEffect(() => {
    if (!proposal) return;
    const timeout = setTimeout(() => setExpired(true), Math.max(0, proposal.expires - Date.now()));
    return () => clearTimeout(timeout);
  }, [proposal]);
  async function request(action: 'prepare' | 'confirm' | 'cancel') {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const result =
        action === 'prepare'
          ? await app.send<Result>('alert:prepare', { id: alert.id })
          : await app.send<Result>('alert:ack', { id: alert.id, proposalId: proposal?.id, decision: action });
      if (result.receipt) {
        app.setNotice('Revisión registrada · Comprobante ' + result.receipt.id.slice(0, 8));
        clear();
      }
      setExpired(false);
      setProposal(result.proposal);
    } catch (e) {
      // A lost acknowledgement is not evidence that the operation failed.
      // Query the authenticated ledger before offering any retry.
      if (action === 'confirm') {
        const recovered = await app.send<Result>('alert:status', { id: alert.id }).catch(() => null);
        if (recovered?.receipt) {
          app.setNotice('Comprobante recuperado · ' + recovered.receipt.id.slice(0, 8));
          setProposal(undefined);
          clear();
          return;
        }
      }
      if (action === 'cancel') setProposal(undefined);
      setError((e as Error).message);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const cancel = () => {
    if (!busy) void request('cancel');
  };
  return (
    <>
      <div className="review-actions">
        <button
          className="link"
          disabled={!app.connected || !!app.control || busy}
          onClick={async () => {
            if (await app.openDashboard(destination({ ...initialState, sensor: alert.sensor }))) {
              clear();
              close?.();
            }
          }}
        >
          Ver pronóstico <ArrowRight size={14} />
        </button>
        {receipt ? (
          <span className="reviewed">
            <Check size={14} /> Revisada · {receipt.id.slice(0, 8)}
          </span>
        ) : (
          canAcknowledge(app.profile.role) && (
            <button
              className="link"
              disabled={busy || !app.connected}
              onClick={() => void request('prepare')}
            >
              <ClipboardCheck size={15} /> Revisar alerta
            </button>
          )
        )}
      </div>
      {!!app.control && <small>Devuelve el control para abrir el pronóstico en privado.</small>}
      {error && !proposal && <p role="alert">{error}</p>}
      {proposal && (
        <Modal title="Confirmar revisión" close={cancel}>
          <div className="stack review-details">
            <div className="entry">
              <span className="label">Alerta simulada · {proposal.sensor}</span>
              <h3>{alert.title}</h3>
              <p>{alert.message}</p>
              <small>Emitida el {stamp(proposal.observed)}</small>
            </div>
            <p>
              Se registrará que {app.profile.name} ({roles[app.profile.role]}) revisó esta alerta. El
              comprobante quedará en Mis avisos. Los equipos de planta seguirán sin cambios.
            </p>
            <small>
              Válida hasta {stamp(proposal.expires)} · Revisión {proposal.revision}
            </small>
            {(stale || expired || error || !app.connected) && (
              <p role="alert">
                {stale
                  ? 'La pantalla cambió. Cancela y revisa la alerta otra vez.'
                  : expired
                    ? 'La propuesta venció. Vuelve a revisar la alerta.'
                    : !app.connected
                      ? 'Sin conexión. Vuelve a comprobar la alerta.'
                      : error}
              </p>
            )}
            <div className="tools">
              <button className="secondary" disabled={busy} onClick={cancel}>
                Cancelar
              </button>
              <button
                className="primary"
                disabled={busy || stale || expired || !app.connected || !!receipt}
                onClick={() => void request('confirm')}
              >
                Confirmar revisión
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

export function ReceiptList({ receipts }: { receipts: Receipt[] }) {
  if (!receipts.length) return null;
  return (
    <section className="receipt-list">
      <h3>Mis comprobantes</h3>
      {receipts.map((r) => (
        <div className="entry" key={r.id}>
          <b>
            <ReceiptText size={15} /> {r.sensor} · Revisión registrada
          </b>
          <p>{stamp(r.createdAt)} · Alerta simulada</p>
          <small>{r.id}</small>
        </div>
      ))}
    </section>
  );
}

export function PrivateQueue({ app, open }: { app: AppSession; open: () => void }) {
  if (app.profile.role === 'display') return null;
  const receipts = app.personal.receipts ?? [];
  const pending = canAcknowledge(app.profile.role)
    ? app.alerts.filter((a) => !receipts.some((r) => r.alertId === a.id)).length
    : 0;
  const tasks = app.personal.inbox.filter((item) => item.task && !item.done).length;
  if (!pending && !tasks && !receipts.length) return null;
  return (
    <section className="private-queue" aria-label="Pendientes y comprobantes">
      <h3 className="label">Mi turno</h3>
      {pending > 0 && (
        <p>
          {pending} {pending === 1 ? 'alerta por revisar' : 'alertas por revisar'}
        </p>
      )}
      {tasks > 0 && (
        <p>
          {tasks} {tasks === 1 ? 'tarea pendiente' : 'tareas pendientes'}
        </p>
      )}
      {receipts.length > 0 && (
        <small>
          Último acuse · {receipts[0].sensor} · {receipts[0].id.slice(0, 8)}
        </small>
      )}
      <button className="link" onClick={open}>
        Abrir mis avisos <ArrowRight size={14} />
      </button>
    </section>
  );
}
