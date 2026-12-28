import { useState } from 'react';
import { Activity, ChevronRight, CheckCircle2, Eye, EyeOff, RefreshCw } from 'lucide-react';
import type { Frame, Mode, ProductView } from './contract';
import { offer, productRegistry } from './contract';
import { Dialog } from './Surface';
import { format, interpret, relevo, visibleSteam } from '../skills';
import { cardData } from '../data';
import { lines } from '../plant';
import { destination } from '../dashboardLinks';
import type { AppSession } from '../useLignia';
import type { CanvasState, Line } from '../types';
import type { SurfaceModel } from './useSurface';

export const cacheLabel = { hit: 'Acierto privado', miss: 'Lectura de origen', joined: 'Consulta agrupada' };
export function Inspector({
  frame,
  mode,
  close,
  reload,
  route,
}: {
  frame: Frame;
  mode: Mode;
  close: () => void;
  reload: () => void;
  route?: { engine: string; queueMs?: number };
}) {
  const { trace, context } = frame,
    view = context.view as ProductView;
  const metadata = offer(mode, view);
  const [tab, select] = useState('Ruta');
  const tabs = ['Ruta', 'Contexto', 'Catálogo', 'Mensajes', 'Datos'];
  return (
    <Dialog title="Inspector del turno" close={close} wide>
      <div className="cv-route">
        <div>
          <b>
            {trace.product === 'plywood' ? 'Plywood' : 'Forecast'} · {trace.version}
          </b>
          <p>
            {cacheLabel[trace.status]} · {trace.calls} {trace.calls === 1 ? 'llamada' : 'llamadas'} A2A ·{' '}
            {format(trace.bytes)} B de interfaz
          </p>
        </div>
        <button className="btn" onClick={reload}>
          <RefreshCw size={15} /> Repetir lectura
        </button>
      </div>
      <nav className="cv-tabs" aria-label="Inspector">
        {tabs.map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => select(t)}>
            {t}
          </button>
        ))}
      </nav>
      {tab === 'Ruta' ? (
        <>
          <ol className="cv-flow">
            <li>
              <b>Navegador</b>
              <span>
                Hilo {context.contextId.slice(0, 8)} · Turno {context.turnId.slice(0, 8)} · Revisión{' '}
                {context.revision}
              </span>
            </li>
            <li>
              <b>Coordinador</b>
              <span>Perfil de la sesión, selección comprobada y tablero v{context.boardVersion}.</span>
            </li>
            <li>
              <b>Caché privada</b>
              <span>
                {cacheLabel[trace.status]} · Vida de 30 s. La clave incluye permisos, versión de datos y
                filtros.
              </span>
            </li>
            <li>
              <b>Producto A2A</b>
              <span>
                {productRegistry[view].query} · Contexto {trace.context.slice(0, 8)} ·{' '}
                {trace.calls ? 'SDK en el servidor local' : 'Sin lectura adicional'}.
              </span>
            </li>
            <li>
              <b>Interfaz A2UI</b>
              <span>
                {frame.ids.length
                  ? frame.ids.length === 2
                    ? 'Base y extensión compatibles.'
                    : 'Solo base compatible.'
                  : 'Sin catálogo compatible. Se muestra texto.'}{' '}
                Se verifican rutas y valores antes de mostrar la vista.
              </span>
            </li>
          </ol>
          <div className="advice">
            Tiempo del servidor {format(trace.elapsedMs)} ms. La búsqueda y lectura tomaron{' '}
            {format(trace.lookupMs)} ms. No se mide el recorrido por la red ni el tiempo de dibujo.
          </div>
          <p className="smallnote">
            Los datos del panel se obtienen sin un modelo generativo.{' '}
            {route
              ? 'Última respuesta de Dot por ' +
                route.engine +
                (route.queueMs ? ' con ' + format(route.queueMs) + ' ms en cola.' : '.')
              : 'Dot aún no ha recibido una pregunta en esta sesión.'}
          </p>
        </>
      ) : (
        <pre>
          {JSON.stringify(
            tab === 'Contexto'
              ? context
              : tab === 'Catálogo'
                ? { metadata, accepted: frame.ids, package: productRegistry[view] }
                : tab === 'Mensajes'
                  ? frame.messages
                  : frame.facts,
            null,
            2,
          )}
        </pre>
      )}
    </Dialog>
  );
}
export function Headline({ frame, line }: { frame: Pick<Frame, 'facts'>; line: Line }) {
  const f = frame.facts;
  if (f.product === 'forecast')
    return (
      <>
        <div className="caption">Forecast · Simulación de 6 horas</div>
        <h1>Pronóstico del sensor S31</h1>
        <div className="metric">
          <strong>{format(f.now)}</strong>
          <div>
            puntos
            <br />
            <span className="smallnote">Lectura a las 00:00</span>
          </div>
          <div className="delta">
            {format(f.limit)}
            <div className="smallnote">Umbral simulado</div>
          </div>
        </div>
      </>
    );
  const last = f.rows.at(-1)!,
    prior = f.rows.at(-2);
  const amount = Number(last[line]),
    difference = prior ? Number((amount - Number(prior[line])).toFixed(2)) : null;
  return (
    <>
      <div className="caption">Plywood · {f.period} · Observado</div>
      <h1>Consumo específico de vapor</h1>
      <div className="metric">
        <strong>{format(amount)}</strong>
        <div>
          {f.unit}
          <br />
          <span className="smallnote">
            {lines[line]} · {last.label}
          </span>
        </div>
        {difference !== null && (
          <div className="delta">
            {difference > 0 ? '+' : ''}
            {format(difference)} {f.unit}
            <div className="smallnote">frente a {prior!.label.toLowerCase()}</div>
          </div>
        )}
      </div>
    </>
  );
}
export function Follow({
  app,
  state,
  line,
  model,
  threshold,
  setThreshold,
  muted,
  mute,
  forecast,
}: {
  app: AppSession;
  state: CanvasState;
  line: Line;
  model: SurfaceModel;
  threshold: number;
  setThreshold: (n: number) => void;
  muted: boolean;
  mute: (v: boolean) => void;
  forecast: CanvasState;
}) {
  const { receipt, incident, action, enabled, busy } = model,
    steam = state.view === 'consumo';
  const skill =
    enabled && steam && model.frame
      ? interpret(
          { ...relevo, series: line, threshold },
          visibleSteam(state, app.catalog, line, app.profile.role),
        )
      : null;
  const disabled = busy || !app.connected || !incident;
  return (
    <aside className="rail" aria-label="Seguimiento">
      <div className="dot-title">
        <Activity size={19} />
        <h2>{enabled ? 'Mi seguimiento' : 'Seguimiento'}</h2>
      </div>
      {!enabled ? (
        <>
          <p>
            Este perfil tiene acceso de lectura. Puede consultar a Dot y explorar los datos de ambos
            productos.
          </p>
          <div className="advice">
            Las referencias privadas, las propuestas y los acuses se reservan a Operación y Gestión.
          </div>
        </>
      ) : (
        <>
          {steam && (
            <section className="cv-skill">
              <div className="meta">
                <div className="caption">Skill local · {lines[line]}</div>
                <button
                  className="cv-icon"
                  title={muted ? 'Reactivar seguimiento' : 'Silenciar seguimiento'}
                  aria-label={muted ? 'Reactivar seguimiento' : 'Silenciar seguimiento'}
                  onClick={() => mute(!muted)}
                >
                  {muted ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              <label className="threshold">
                <span>Mi referencia</span>
                <strong>{format(threshold)} kg/m³</strong>
                <input
                  aria-label="Referencia personal"
                  step={5}
                  type="range"
                  min={850}
                  max={1200}
                  value={threshold}
                  onChange={(e) => setThreshold(+e.target.value)}
                  disabled={muted}
                />
              </label>
              {muted ? (
                <p>
                  Seguimiento en pausa.{' '}
                  <button className="btn line" onClick={() => mute(false)}>
                    Reactivar
                  </button>
                </p>
              ) : (
                skill && (
                  <div aria-live="polite" className={skill.matched ? 'cv-alert' : ''}>
                    {skill.matched && (
                      <b>
                        Supera tu referencia en{' '}
                        {format(
                          Number(
                            visibleSteam(state, app.catalog, line, app.profile.role)!.points.at(-1)!.value,
                          ) - threshold,
                        )}{' '}
                        kg/m³
                      </b>
                    )}
                    <p>{skill.text}</p>
                  </div>
                )
              )}
              <span className="smallnote">Cálculo sobre los meses visibles en esta pestaña.</span>
            </section>
          )}
          <section className="railsection">
            <div className="caption">Alerta de prueba · S31</div>
            {receipt ? (
              <>
                <h3>
                  <CheckCircle2 size={17} /> Lectura registrada
                </h3>
                <div className="cv-receipt">
                  <span>Comprobante</span>
                  <code>{receipt.id}</code>
                  <time>{new Date(receipt.createdAt).toLocaleString('es-CL')}</time>
                </div>
              </>
            ) : (
              <>
                <h3>Cruce previsto</h3>
                <p>
                  El escenario central estima que S31 superará el umbral de{' '}
                  {cardData('S31', 6, 'baseline').limit} puntos.
                </p>
              </>
            )}
            {steam ? (
              <button
                className="btn line"
                disabled={!app.connected}
                onClick={() => void app.openDashboard(destination(forecast))}
              >
                Abrir S31 <ChevronRight size={14} />
              </button>
            ) : (
              <div className="actions">
                <button className="btn" disabled={disabled} onClick={() => void action('status')}>
                  Consultar comprobante
                </button>
                <button className="btn line" disabled={disabled} onClick={() => void action('renew')}>
                  Nueva ocurrencia
                </button>
              </div>
            )}
          </section>
        </>
      )}
      {!steam && (
        <div className="railsection">
          <div className="caption">Cómo leer el pronóstico</div>
          <p>
            El escenario central usa la mediana. Los escenarios temprano y tardío representan los percentiles
            10 y 90 de la hora de cruce simulada.
          </p>
        </div>
      )}
    </aside>
  );
}
