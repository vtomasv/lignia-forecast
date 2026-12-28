import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AppSession } from '../useLignia';
import type { AlertProposal, CanvasState, Receipt } from '../types';
import { canAcknowledge, destination } from '../dashboardLinks';
import { turnContext } from '../canvasContract';
import { newId } from '../turnHistory';
import { isView, offer, verifiedFrame, type Frame, type Mode, type Scenario } from './contract';

type EventResponse = { ok: boolean; incident: Scenario; receipt: Receipt | null };
type ActionResult = {
  ok: boolean;
  proposal?: AlertProposal;
  receipt?: Receipt;
  created?: boolean;
  canceled?: boolean;
};
type Snapshot = { key: string; frame?: Frame; error?: string };
type Occurrence = { incident?: Scenario; receipt?: Receipt | null; error?: string; version: number };

export function useSurface(
  app: AppSession,
  state: CanvasState,
  mode: Mode,
  revision: number,
  contextId: string,
) {
  const { send, version, catalog, connected } = app,
    role = app.profile.role;
  const [event, setEvent] = useState<Occurrence>({ version: 0 });
  const [reading, setReading] = useState<Snapshot>({ key: '' });
  const [run, refresh] = useState(0);
  const [message, notify] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const enabled = canAcknowledge(role);
  const needsIncident = enabled && state.view === 'forecast';
  const listener = useRef(0);
  const current = useRef('');
  const currentProfile = useRef(true);
  useLayoutEffect(() => {
    currentProfile.current = true;
    return () => {
      currentProfile.current = false;
      listener.current++;
    };
  }, []);
  const loadEvent = useCallback(
    async (renew = false) => {
      const generation = ++listener.current;
      setEvent({ version: 0 });
      try {
        const { incident, receipt } = await send<EventResponse>('canvas:incident', { renew });
        if (listener.current === generation) setEvent({ incident, receipt, version });
      } catch (error) {
        if (listener.current === generation) setEvent({ version, error: (error as Error).message });
      }
    },
    [send, version],
  );
  useEffect(() => {
    if (enabled && connected) void loadEvent();
    else setEvent({ version: 0 });
    return () => {
      listener.current++;
    };
  }, [enabled, connected, loadEvent]);
  const { incident, receipt } = event;
  const effective = needsIncident && event.version === version ? incident : undefined;
  const key = JSON.stringify([
    contextId,
    revision,
    version,
    run,
    mode,
    destination(state),
    effective,
    connected,
  ]);
  useLayoutEffect(() => {
    current.current = key;
  }, [key]);
  useEffect(() => {
    if (!connected || !isView(state.view) || (needsIncident && !effective)) return;
    let done = false;
    const context = turnContext(state, catalog, {
      turnId: newId(),
      contextId,
      revision,
      boardVersion: version,
    });
    const metadata = offer(mode, state.view);
    send<{ ok: boolean; frame: Frame }>('canvas:read', { state, context, metadata })
      .then(({ frame }) => {
        if (done || current.current !== key) return;
        if (!verifiedFrame(frame, state, catalog, context, metadata, role, effective))
          throw Error(
            'El panel no coincide con la fuente, el catálogo o la selección. Vuelve a leer los datos.',
          );
        setReading({ frame, key });
      })
      .catch((error) => {
        if (!done && current.current === key) setReading({ key, error: error.message });
      });
    return () => {
      done = true;
    };
  }, [
    send,
    state,
    catalog,
    role,
    version,
    key,
    connected,
    mode,
    contextId,
    revision,
    needsIncident,
    effective,
  ]);
  const frame = key === reading.key ? reading.frame : undefined;
  const error = (needsIncident ? event.error : undefined) || (key === reading.key && reading.error);
  function reload() {
    if (event.error && enabled) void loadEvent();
    refresh((n) => n + 1);
  }
  async function action(name: string, proposalId?: string) {
    if (lock.current || !currentProfile.current || !connected || current.current !== key) return;
    if (name === 'navigate') {
      if (frame?.ids.length) {
        const model = frame.messages.find((m) => m.updateDataModel)?.updateDataModel?.value;
        if (typeof model?.target === 'string') await app.openDashboard(model.target);
      }
      return;
    }
    if (!incident || !enabled || !needsIncident) return;
    lock.current = true;
    setBusy(true);
    notify('');
    const id = incident.alertId;
    try {
      if (name === 'renew') {
        await loadEvent(true);
        notify('Nueva ocurrencia de S31. El acuse anterior sigue registrado.');
        return;
      }
      if (name === 'status') {
        const result = await send<ActionResult>('alert:status', { id });
        if (result.receipt) {
          const receipt = result.receipt;
          setEvent({
            version,
            receipt,
            incident: { alertId: id, observed: incident.observed, receiptId: receipt.id },
          });
          notify('Comprobante verificado en el servidor.');
        } else notify('Esta ocurrencia aún no tiene acuse.');
        return;
      }
      if (!frame?.ids.length || frame.incident?.alertId !== id || receipt) return;
      if (name === 'propose' || name === 'expired') {
        const result = await send<ActionResult>('alert:prepare', {
          id,
          ...(name === 'expired' ? { exercise: 'expired' } : {}),
        });
        if (!currentProfile.current || key !== current.current) return;
        if (
          result.proposal?.alertId === id &&
          result.proposal.sensor === 'S31' &&
          result.proposal.observed === incident.observed
        ) {
          setEvent({ version, incident: { ...incident, proposal: result.proposal } });
        } else await loadEvent();
        return;
      }
      if (!['yes', 'no'].includes(name) || !proposalId || incident.proposal?.id !== proposalId) return;
      const result = await send<ActionResult>('alert:ack', {
        id,
        proposalId,
        decision: name === 'yes' ? 'confirm' : 'cancel',
      });
      if (!currentProfile.current) return;
      if (result.receipt && result.receipt.alertId === id) {
        setEvent({
          version,
          receipt: result.receipt,
          incident: { alertId: id, observed: incident.observed, receiptId: result.receipt.id },
        });
        notify(result.created ? 'Acuse registrado.' : 'Esta lectura ya tenía comprobante.');
      } else {
        await loadEvent();
        notify('Revisión cancelada. La alerta sigue pendiente.');
      }
    } catch (e) {
      if (!currentProfile.current) return;
      notify((e as Error).message);
      await loadEvent();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return {
    frame,
    incident,
    receipt,
    busy,
    action,
    message,
    notify,
    enabled,
    renew: () => (enabled ? loadEvent(true) : undefined),
    reload,
    error,
    reading: !frame && !error && connected,
  };
}
export type SurfaceModel = ReturnType<typeof useSurface>;
