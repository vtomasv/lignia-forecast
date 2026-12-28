import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, CodeXml, Leaf, RefreshCw, Users } from 'lucide-react';
import { useLignia, type AppSession } from '../useLignia';
import { lines, months } from '../plant';
import type { CanvasState, Line, Role } from '../types';
import { destination } from '../dashboardLinks';
import {
  initialCanvas,
  BASE,
  PLY,
  readFacts,
  modes,
  present,
  series,
  studioState,
  type Mode,
} from './contract';
import { Conversation, questions, useConversation } from './Conversation';
import { Inspector, Headline, Follow, cacheLabel } from './Details';
import { Surface, Dialog } from './Surface';
import { useSurface } from './useSurface';
import { Bench, Models, References, Research, Minutes } from './Lab';
import './studio.css';

const tabs = ['Canvas', 'Inferencia', 'Costos', 'Guía', 'Referencias', 'Acta'];
const profiles = {
  operator: 'Ana · Operación',
  manager: 'Luis · Gestión',
  viewer: 'Visita · Lectura',
  display: 'Muro · Público',
};
const forecast: CanvasState = { ...initialCanvas, view: 'forecast' };
function Header({ app, tab, show }: { app: AppSession; tab: string; show: (v: string) => void }) {
  const [pin, code] = useState(''),
    [prompt, ask] = useState(false),
    [waiting, wait] = useState(false);
  async function switchTo(role: Role) {
    if (role === 'admin' || waiting) return;
    if (role === 'manager' && app.access.managerPin && !pin) {
      ask(true);
      return;
    }
    wait(true);
    try {
      await app.join({
        role,
        name: profiles[role].split(' · ')[0],
        ...(role === 'manager' && pin ? { pin } : {}),
      });
    } catch (e) {
      app.setNotice((e as Error).message);
    } finally {
      code('');
      ask(false);
      wait(false);
    }
  }
  return (
    <header className="mast">
      <a className="cv-brand" href="/" title="Volver al dashboard de CMPC">
        <Leaf size={23} strokeWidth={1.8} />
        <strong>LIGNIA</strong>
        <span>CMPC</span>
      </a>
      {app.profile.role !== 'display' ? (
        <nav aria-label="Secciones del taller">
          {tabs
            .filter((t) => t !== 'Acta' || app.profile.role !== 'viewer')
            .map((t) => (
              <button
                key={t}
                onClick={() => {
                  show(t);
                  window.scrollTo(0, 0);
                }}
                aria-current={tab === t ? 'page' : undefined}
              >
                {t}
              </button>
            ))}
        </nav>
      ) : (
        <b className="cv-public">Proyección pública · Plywood</b>
      )}
      <label className="cv-profile">
        <Users size={17} />
        <select
          value={app.profile.role}
          aria-label="Perfil de demostración"
          disabled={!app.connected || waiting}
          onChange={(e) => void switchTo(e.target.value as Role)}
        >
          {Object.entries(profiles).map(([role, title]) => (
            <option key={role} value={role}>
              {title}
            </option>
          ))}
        </select>
        <ChevronDown size={15} />
      </label>
      {prompt && (
        <Dialog
          title="Acceso de Gestión"
          close={() => {
            ask(false);
            code('');
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void switchTo('manager');
            }}
          >
            <label className="sel">
              PIN de Gestión
              <input type="password" autoComplete="off" value={pin} onChange={(e) => code(e.target.value)} />
            </label>
            <button className="btn mainbutton" disabled={!pin || waiting}>
              Entrar
            </button>
          </form>
        </Dialog>
      )}
    </header>
  );
}
function Wall({ app }: { app: AppSession }) {
  const facts = readFacts(initialCanvas, app.catalog);
  const wire = { messages: present(initialCanvas, facts, [BASE, PLY], 'wall', 'display'), facts };
  return (
    <main>
      <section className="stage wall">
        <article className="workarea">
          <Headline frame={wire} line="line2" />
          <Surface
            wire={wire}
            line="line2"
            threshold={0}
            showSkill={false}
            onAction={() => {}}
            actor=""
            busy={false}
          />
          <footer className="source">{facts.source}</footer>
        </article>
      </section>
    </main>
  );
}
function usePreference<T>(scope: string, key: string, defaultValue: T, valid: (v: T) => boolean) {
  const id = 'lignia.cv.' + scope + '.' + key;
  const [value, set] = useState<T>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(id) || 'null');
      if (valid(saved)) return saved;
    } catch {
      /* Optional session storage. */
    }
    return defaultValue;
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(id, JSON.stringify(value));
    } catch {
      /* Keep in memory. */
    }
  }, [value, id]);
  return [value, set] as const;
}
function Desk({ app, active }: { app: AppSession; active: boolean }) {
  const [mode, setMode] = usePreference<Mode>(
    app.threadScope,
    'mode',
    'full',
    (v) => typeof v === 'string' && Object.hasOwn(modes, v),
  );
  const manager = app.profile.role === 'manager';
  const [reset, requestReset] = useState(false);
  const [inspect, open] = useState(false);
  const [pane, switchPane] = useState('Panel');
  const [picked, pick] = usePreference<Line>(app.threadScope, 'series', manager ? 'value' : 'line2', (v) =>
    series.includes(v),
  );
  const [threshold, setThreshold] = usePreference(
    app.threadScope,
    'threshold',
    manager ? 1030 : 1100,
    (v) => Number.isInteger(v) && v >= 850 && v <= 1200,
  );
  const [muted, mute] = usePreference(app.threadScope, 'paused', manager, (v) => typeof v === 'boolean');
  const state = useMemo(() => studioState(app.state), [app.state]);
  const steam = state.view === 'consumo',
    line = state.lines.includes(picked) ? picked : state.lines[0];
  const previous = useRef(initialCanvas);
  useLayoutEffect(() => {
    if (steam) previous.current = state;
  }, [steam, state]);
  const signature = JSON.stringify([app.version, destination(state), mode, line, app.connected]);
  const last = useRef({ signature, revision: 1 });
  if (last.current.signature !== signature) last.current = { signature, revision: last.current.revision + 1 };
  const revision = last.current.revision;
  const chat = useConversation(app, state, mode, revision);
  const model = useSurface(app, state, mode, revision, chat.thread.id);
  const { frame, busy, action, message, enabled } = model;
  useEffect(() => {
    if (!active) open(false);
  }, [active]);
  const change = (patch: Partial<CanvasState>) => void app.change(patch);
  const go = (selection: CanvasState) => void app.openDashboard(destination(selection));
  useEffect(() => {
    switchPane('Panel');
  }, [state]);
  useEffect(() => {
    if (chat.pending) switchPane('Dot');
  }, [chat.pending]);
  useEffect(() => {
    if (model.receipt && !steam) switchPane('Seguimiento');
  }, [model.receipt, steam]);
  const blocked = !app.connected || busy;
  async function restart() {
    requestReset(false);
    if (!(await chat.clear())) return;
    pick(manager ? 'value' : 'line2');
    mute(manager);
    setThreshold(manager ? 1030 : 1100);
    setMode('full');
    await model.renew();
    model.notify('Panel restablecido para ' + app.profile.name + '.');
    previous.current = initialCanvas;
    go(initialCanvas);
  }
  const options = steam
    ? { clarify: 'Pregunta ambigua', grain: 'Límite horario', missing: 'Línea inexistente' }
    : {};
  function exercise(item: string) {
    if (item === 'bad') void app.openDashboard('?view=consumo&lines=line9');
    else if (item === 'expired') {
      switchPane('Panel');
      void action('expired');
    } else if (item === 'late' || item === 'down')
      void chat.ask(steam ? questions.single : questions.forecast, item);
    else if (Object.hasOwn(questions, item)) void chat.ask(questions[item as keyof typeof questions]);
  }
  return (
    <div hidden={!active}>
      <section className="toolbar full" aria-label="Controles de la vista">
        <div className="switch" role="group" aria-label="Producto">
          <button
            disabled={blocked}
            aria-pressed={steam}
            onClick={() => go(steam ? initialCanvas : previous.current)}
          >
            Plywood
          </button>
          <button disabled={blocked} aria-pressed={!steam} onClick={() => go(forecast)}>
            Forecast
          </button>
        </div>
        {steam && (
          <>
            <label className="sel">
              <span>Serie destacada</span>
              <select value={line} disabled={blocked} onChange={(e) => pick(e.target.value as Line)}>
                {state.lines.map((k) => (
                  <option key={k} value={k}>
                    {lines[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="sel">
              <span>Desde</span>
              <select
                value={state.start}
                disabled={blocked}
                onChange={(e) => change({ start: +e.target.value })}
              >
                {months.map((m, i) => (
                  <option key={m} value={i} disabled={i > state.end}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label className="sel">
              <span>Hasta</span>
              <select value={state.end} disabled={blocked} onChange={(e) => change({ end: +e.target.value })}>
                {months.map((m, i) => (
                  <option key={m} value={i} disabled={i < state.start}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            {(state.lines.length < 3 || state.start > 0 || state.end < 5 || state.table) && (
              <button className="btn line cv-reset" disabled={blocked} onClick={() => go(initialCanvas)}>
                Ver semestre
              </button>
            )}
          </>
        )}
        <label className="sel cv-offer">
          <span>Oferta A2UI</span>
          <select value={mode} disabled={blocked} onChange={(e) => setMode(e.target.value as Mode)}>
            {Object.entries(modes).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="sel">
          <span>Ensayar</span>
          <select disabled={blocked || !!chat.pending} value="" onChange={(e) => exercise(e.target.value)}>
            <option value="" disabled>
              Elegir caso
            </option>
            {Object.entries(options).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
            <option value="late">Respuesta tardía</option>
            <option value="bad">Enlace inválido</option>
            <option value="down">Producto sin respuesta</option>
            {!steam && enabled && (
              <option value="expired" disabled={!!model.receipt || !frame?.ids.length}>
                Propuesta vencida
              </option>
            )}
          </select>
        </label>
        <button className="btn cv-inspect" disabled={!frame || blocked} onClick={() => open(true)}>
          <CodeXml size={17} /> Inspector
        </button>
      </section>
      {app.linkError && (
        <div role="alert" className="state cv-warn">
          <span>{app.linkError} Se conserva el panel.</span>
          <button aria-label="Cerrar aviso de enlace" onClick={app.dismissLink}>
            ×
          </button>
        </div>
      )}
      {message && (
        <div role="status" className="state">
          {message}
          <button aria-label="Cerrar aviso" onClick={() => model.notify('')}>
            ×
          </button>
        </div>
      )}
      <div role="group" aria-label="Espacio visible" className="cv-panes">
        {['Dot', 'Panel', 'Seguimiento'].map((p) => (
          <button key={p} aria-pressed={pane === p} onClick={() => switchPane(p)}>
            {p}
            {p === 'Dot' && chat.pending ? ' …' : ''}
          </button>
        ))}
      </div>
      <section className="stage" data-pane={pane}>
        <Conversation app={app} chat={chat} />
        <article className="workarea" aria-label="Panel de producto" aria-busy={model.reading}>
          {model.error ? (
            <div role="alert">
              <p>{model.error}</p>
              <button className="btn" onClick={model.reload}>
                Reintentar lectura
              </button>
            </div>
          ) : !frame ? (
            <div role="status">{app.connected ? 'Validando la selección…' : 'Esperando reconexión…'}</div>
          ) : (
            <>
              <Headline frame={frame} line={line} />
              {mode !== 'full' && (
                <p className="cv-muted">
                  {mode === 'none'
                    ? 'Sin catálogo. Dot conserva la lectura en texto.'
                    : mode === 'previous'
                      ? 'La extensión anterior es incompatible. Se usa la base.'
                      : 'Solo se muestran los componentes de la base.'}
                </p>
              )}
              <Surface
                wire={frame}
                onAction={action}
                line={line}
                threshold={threshold}
                showSkill={enabled && !muted && steam}
                actor={app.profile.name}
                busy={busy}
              />
              <footer className="source">{frame.facts.source}</footer>
            </>
          )}
        </article>
        <Follow
          app={app}
          state={state}
          model={model}
          line={line}
          threshold={threshold}
          setThreshold={setThreshold}
          muted={muted}
          mute={mute}
          forecast={forecast}
        />
      </section>
      <div className="cv-meta">
        <span>
          {frame ? cacheLabel[frame.trace.status] : 'Sin lectura'} · {frame?.trace.calls ?? 0}{' '}
          {frame?.trace.calls === 1 ? 'llamada' : 'llamadas'} A2A
        </span>
        <span>
          Revisión {revision} ·{' '}
          {frame?.ids.length === 2 ? 'Base y extensión' : frame?.ids.length === 1 ? 'Base' : 'Texto'}
        </span>
        <button disabled={blocked || !!chat.pending} onClick={() => requestReset(true)}>
          Reiniciar mi ejemplo
        </button>
        <button disabled={blocked} onClick={model.reload}>
          <RefreshCw size={14} /> Repetir lectura
        </button>
      </div>
      {reset && (
        <Dialog title="Reiniciar mi ejemplo" close={() => requestReset(false)}>
          <p>
            Volverás a Plywood con los filtros y la referencia iniciales. Se eliminará tu hilo y sus
            valoraciones. Se conservarán el acta, los demás perfiles y los comprobantes anteriores.
          </p>
          <div className="actions">
            <button className="btn" onClick={() => requestReset(false)}>
              Cancelar
            </button>
            <button className="btn mainbutton" onClick={() => void restart()}>
              Reiniciar perfil
            </button>
          </div>
        </Dialog>
      )}
      {inspect && frame && (
        <Inspector
          frame={frame}
          mode={mode}
          close={() => open(false)}
          reload={model.reload}
          route={chat.route}
        />
      )}
    </div>
  );
}
function Session({ app }: { app: AppSession }) {
  const [tab, show] = useState('Canvas');
  return (
    <div className="studio">
      <Header app={app} tab={tab} show={show} />
      {(!app.connected || app.notice) && (
        <div role="status" className="cv-notice">
          {!app.connected ? 'Sin conexión. Intentando recuperar la sesión…' : app.notice}
        </div>
      )}
      {app.profile.role === 'display' ? (
        <Wall app={app} />
      ) : (
        <main>
          <Desk app={app} active={tab === 'Canvas'} />
          {tab === 'Inferencia' ? (
            <Bench />
          ) : tab === 'Costos' ? (
            <Models />
          ) : tab === 'Guía' ? (
            <Research />
          ) : tab === 'Referencias' ? (
            <References />
          ) : tab === 'Acta' && app.profile.role !== 'viewer' ? (
            <Minutes scope={app.threadScope} />
          ) : null}
        </main>
      )}
      <footer className="bottom">
        <a href="/">
          <ArrowLeft size={14} /> Volver al dashboard
        </a>
        <span>CMPC · Lignia · Entorno de demostración sin conexión a equipos de planta</span>
      </footer>
    </div>
  );
}
export default function Room() {
  const app = useLignia();
  useEffect(() => {
    document.title = 'Lignia · Canvas de CMPC';
  }, []);
  if (!app.ready)
    return (
      <p className="cv-notice" role="status">
        {app.notice || 'Conectando con el dashboard de CMPC…'}
      </p>
    );
  return <Session key={app.identity + '-' + app.threadScope} app={app} />;
}
