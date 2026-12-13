import { useState } from 'react';
import {
  Sparkles,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BellPlus,
  Check,
  ClipboardCheck,
  History,
  Pause,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  dataset,
  metricNames,
  roles,
  summary,
  titles,
  simulated,
  comparisons,
  describeTrigger,
  measure,
  matches,
  months,
} from '../plant';
import type { Rule, Comparison, ExpertContext } from '../types';
import { Modal, type DialogProps } from './Dialogs';
const date = (value: string | number) =>
  new Date(value).toLocaleString('es-CL', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
const localDate = (due: number) =>
  new Date(due - new Date(due).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
function ComparisonFields({
  op,
  setOp,
  threshold,
  setThreshold,
}: {
  op: Comparison;
  setOp: (v: Comparison) => void;
  threshold: string;
  setThreshold: (v: string) => void;
}) {
  return (
    <div className="fields">
      <label>
        Condición
        <select value={op} onChange={(e) => setOp(e.target.value as Comparison)}>
          {Object.entries(comparisons).map(([key, value]) => (
            <option key={key} value={key}>
              {value.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Umbral
        <input
          type="number"
          required
          min="-100000"
          max="100000"
          step="any"
          value={threshold}
          onChange={(e) => setThreshold(e.target.value)}
        />
      </label>
    </div>
  );
}
const expertQuestions = [
  ['signal', 'Señal que cambió la interpretación', 'Qué observó el equipo para revisar su primera hipótesis'],
  ['alternative', 'Explicación alternativa', 'Qué otra causa sería compatible con lo observado'],
  [
    'verification',
    'Evidencia que falta contrastar',
    'Qué registro, período o medición permitiría distinguirlas',
  ],
] as const;
export function RecordDecision({ app, close }: DialogProps) {
  const [action, setAction] = useState(''),
    [outcome, setOutcome] = useState(''),
    [guidance, setGuidance] = useState('');
  const [expert, setExpert] = useState<ExpertContext>({});
  const [audience, setAudience] = useState('operator');
  const [state] = useState(app.state);
  const [repeat, setRepeat] = useState(false);
  const [metric, setMetric] = useState<string>(state.lines[0]);
  const [op, setOp] = useState<Comparison>('gte');
  const [threshold, setThreshold] = useState(String(measure(state, app.catalog, metric) ?? ''));
  const trigger = repeat ? { metric, op, threshold: Number(threshold) } : undefined;
  const observed = measure(state, app.catalog, metric);
  const mismatch = trigger && (observed === undefined || threshold === '' || !matches(observed, trigger));
  const candidates = [
    ...state.lines,
    ...(state.lines.includes('line1') && state.lines.includes('line2') ? ['gap'] : []),
  ];
  const [busy, setBusy] = useState(false),
    [proposal, setProposal] = useState('');
  async function suggest() {
    setError('');
    setBusy(true);
    try {
      const value = await app.send<{ ok: boolean; guidance: string }>('decision:distill', {
        state,
        action,
        outcome,
        expert,
        audience,
      });
      setProposal(value.guidance);
    } catch {
      setError('No se pudo proponer una pauta. Puedes escribirla o intentarlo de nuevo.');
    } finally {
      setBusy(false);
    }
  }
  const [error, setError] = useState('');
  async function submit() {
    try {
      await app.send('decision:add', { state, action, outcome, expert, guidance, audience, trigger });
      app.setNotice('Decisión guardada para revisión.');
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Modal title="Registrar decisión" close={close}>
      <p>Conserva lo que se observó, el resultado y qué conviene revisar si se repite el caso.</p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="reference">
          <span className="label">
            {titles[state.view]} ·{' '}
            {simulated(state.view)
              ? 'Simulación'
              : dataset(state, app.catalog)?.kind === 'Modelado'
                ? 'Estimación'
                : 'Histórico'}
          </span>
          <p>{summary(state, app.catalog)}</p>
          <small>{dataset(state, app.catalog)?.locator}</small>
        </div>
        <label>
          Decisión tomada
          <textarea
            required
            maxLength={280}
            placeholder="Qué decidió el equipo y por qué"
            value={action}
            onChange={(e) => setAction(e.target.value)}
          />
        </label>
        <label>
          Resultado observado
          <textarea
            required
            maxLength={280}
            placeholder="Qué ocurrió después o qué falta verificar"
            value={outcome}
            onChange={(e) => setOutcome(e.target.value)}
          />
        </label>
        <details className="disclosure">
          <summary>Registrar el criterio del experto</summary>
          <div className="stack">
            <p>
              Opcional. Anota lo que se sabía al decidir. Al aprobar la pauta, quienes tengan el rol elegido
              podrán leer este caso.
            </p>
            {expertQuestions.map(([name, label, placeholder]) => (
              <label key={name}>
                {label}
                <textarea
                  maxLength={280}
                  placeholder={placeholder}
                  value={expert[name] || ''}
                  onChange={(e) => setExpert({ ...expert, [name]: e.target.value })}
                />
              </label>
            ))}
          </div>
        </details>
        <label>
          Destinatarios
          <select value={audience} onChange={(e) => setAudience(e.target.value)}>
            <option value="operator">Operarios</option>
            <option value="manager">Subgerentes</option>
            <option value="admin">Administradores</option>
            <option value="all">Todos los perfiles y API de lectura</option>
          </select>
        </label>
        {state.view === 'consumo' && (
          <>
            <label className="check">
              <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
              Reutilizar en otros meses si se cumple una condición
            </label>
            {repeat && (
              <div className="reference stack">
                <label>
                  Señal de referencia
                  <select
                    value={metric}
                    onChange={(e) => {
                      const name = e.target.value;
                      setMetric(name);
                      setThreshold(String(measure(state, app.catalog, name)));
                    }}
                  >
                    {candidates.map((key) => (
                      <option key={key} value={key}>
                        {metricNames[key]}
                      </option>
                    ))}
                  </select>
                </label>
                <ComparisonFields {...{ op, setOp, threshold, setThreshold }} />
                <p>
                  {months[state.end]} de 2026 · {observed} kg/m³. La pauta se sugerirá para el último mes del
                  período cuando la señal esté visible y se cumpla la condición.
                </p>
                {mismatch && (
                  <p className="error" role="alert">
                    Ajusta el umbral para que incluya el caso observado.
                  </p>
                )}
              </div>
            )}
          </>
        )}
        {app.access.online && (
          <details className="disclosure">
            <summary>Destilar una pauta con Dot</summary>
            <p>
              Al pulsar el botón, OpenAI recibe el resumen, la decisión, el resultado, el criterio del experto
              y el rol destinatario. Omite datos sensibles.
            </p>
            <button
              type="button"
              className="secondary"
              onClick={suggest}
              disabled={!action.trim() || !outcome.trim() || busy}
            >
              <Sparkles size={15} />
              {busy ? 'Preparando propuesta…' : 'Proponer pauta con OpenAI'}
            </button>
            {proposal && (
              <div className="reference">
                <p>{proposal}</p>
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    setGuidance(proposal);
                    setProposal('');
                  }}
                >
                  Usar y editar propuesta
                </button>
              </div>
            )}
          </details>
        )}
        <label>
          Pauta para el próximo turno
          <textarea
            required
            maxLength={600}
            placeholder="Qué debe sugerir Dot ante esta misma señal"
            value={guidance}
            onChange={(e) => setGuidance(e.target.value)}
          />
        </label>
        <small>
          Administración revisa la decisión antes de que Dot la sugiera al rol elegido. Omite información
          sensible.
        </small>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy || !!mismatch}>
          <ClipboardCheck size={17} />
          Guardar para revisión
        </button>
      </form>
    </Modal>
  );
}
export function Memory({ app, close, add }: DialogProps & { add: () => void }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const { personal, profile } = app;
  const notes = personal.decisions.filter(
    (d) =>
      (filter === 'all' ||
        d.status === filter ||
        (filter === 'current' && d.state.view === app.state.view)) &&
      [
        d.actor,
        d.action,
        d.observation,
        d.guidance,
        d.outcome,
        ...Object.values(d.expert || {}),
        titles[d.state.view],
      ]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  async function review(id: string, status: string) {
    await app.run(
      'decision:review',
      { id, status },
      status === 'approved' ? 'Pauta aprobada para futuras consultas.' : 'Pauta retirada.',
    );
  }
  return (
    <Modal title="Bitácora de decisiones" close={close} wide>
      <p>Dot recupera pautas aprobadas cuando coinciden el rol, la señal y el contexto de la vista.</p>
      <div className="stack">
        <div className="tools">
          <button className="primary" onClick={add}>
            <Plus size={16} />
            Registrar decisión
          </button>
          <select aria-label="Filtrar decisiones" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">Todas las decisiones</option>
            <option value="current">Vista actual</option>
            <option value="pending">Pendientes</option>
            <option value="approved">Aprobadas</option>
            <option value="rejected">Retiradas</option>
          </select>
        </div>
        <input
          type="search"
          placeholder="Buscar por señal, acción o responsable"
          aria-label="Buscar decisiones"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {notes.length === 0 && (
          <div className="empty">
            <History size={30} />
            <h3>{personal.decisions.length ? 'Sin coincidencias' : 'Aún no hay decisiones'}</h3>
            <p>Registra una decisión con su evidencia y una pauta para la próxima vez.</p>
          </div>
        )}
        {notes.map((d) => (
          <article key={d.id} className="entry">
            <div className="item">
              <b>{titles[d.state.view]}</b>
              <span className={'status ' + d.status}>
                {{ approved: 'Aprobada', pending: 'Pendiente de revisión', rejected: 'Retirada' }[d.status]}
              </span>
            </div>
            <small>
              {d.actor} · {roles[d.role]} · {date(d.createdAt)} · Para{' '}
              {d.audience === 'all' ? 'todos' : roles[d.audience]}
            </small>
            <p>{d.observation}</p>
            <h4>Decisión</h4>
            <p>{d.action}</p>
            <h4>Resultado</h4>
            <p>{d.outcome}</p>
            {d.expert && (
              <details className="disclosure">
                <summary>Criterio del experto</summary>
                {expertQuestions.map(
                  ([name, label]) =>
                    d.expert?.[name] && (
                      <div key={name}>
                        <h4>{label}</h4>
                        <p>{d.expert[name]}</p>
                      </div>
                    ),
                )}
              </details>
            )}
            <div className="reference">
              <h4>Pauta para Dot</h4>
              <small>
                {d.trigger
                  ? describeTrigger(d.trigger) + ' · Último mes del período'
                  : 'Misma selección de datos'}
              </small>
              <p>{d.guidance}</p>
            </div>
            {d.reviewer && (
              <small>
                Revisó {d.reviewer} · {date(d.reviewedAt!)}
              </small>
            )}
            <div className="tools">
              <button
                className="link"
                onClick={async () => {
                  if (await app.change(d.state)) close();
                }}
              >
                {app.sharing ? 'Mostrar en planta' : 'Recuperar la vista'} <ArrowUpRight size={15} />
              </button>
              {profile.role === 'admin' && d.status !== 'rejected' && (
                <div className="chips">
                  <button className="secondary" onClick={() => review(d.id, 'rejected')}>
                    Retirar
                  </button>
                  {d.status === 'pending' && (
                    <button className="primary" onClick={() => review(d.id, 'approved')}>
                      <Check size={15} />
                      Aprobar pauta
                    </button>
                  )}
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
    </Modal>
  );
}
const draftMetric = { consumo: 'line2', trampas: 'traps', water: 'water', forecast: 'sensor' } as Record<
  string,
  string
>;
const defaults: Record<string, number> = {
  value: 1000,
  line1: 950,
  line2: 1100,
  gap: 100,
  traps: 10,
  water: 75,
  sensor: 85,
};
export function NewRule({ app, close, draft }: DialogProps & { draft?: Partial<Rule> }) {
  const [metric, setMetric] = useState(
    draft?.metric ||
      (app.state.view === 'consumo' ? app.state.lines[0] : draftMetric[app.state.view] || 'view'),
  );
  const [op, setOp] = useState(draft?.op || 'gte'),
    [threshold, setThreshold] = useState(String(draft?.threshold ?? defaults[metric] ?? 0));
  const [view, setView] = useState(draft?.view || app.state.view),
    [due, setDue] = useState(draft?.due || Date.now() + 3600000);
  const [action, setAction] = useState(draft?.action || 'notify');
  const [text, setText] = useState(
    draft?.text || 'Revisar ' + titles[app.state.view].toLowerCase() + ' con el turno.',
  );
  const [error, setError] = useState('');
  const numeric = !['timer', 'view', 'alert'].includes(metric);
  async function submit() {
    try {
      await app.send('rule:add', { metric, op, view, threshold: Number(threshold), due, action, text });
      app.setNotice('Seguimiento guardado en tu Dot.');
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Modal title="Crear aviso personal" close={close}>
      <p>
        Dot vigila la pantalla compartida y guarda los mensajes en tu bandeja, incluso si cierras el
        navegador.
      </p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label>
          Qué debe vigilar Dot
          <select
            value={metric}
            onChange={(e) => {
              setMetric(e.target.value);
              setThreshold(String(defaults[e.target.value] ?? 0));
            }}
          >
            {Object.entries(metricNames).map(([k, n]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {numeric && <ComparisonFields {...{ op, setOp, threshold, setThreshold }} />}
        {metric === 'view' && (
          <label>
            Cuando se muestre
            <select value={view} onChange={(e) => setView(e.target.value as Rule['view'])}>
              {Object.entries(titles).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        )}
        {metric === 'timer' && (
          <>
            <label>
              Fecha y hora local
              <input
                type="datetime-local"
                required
                value={Number.isFinite(due) ? localDate(due) : ''}
                onChange={(e) => setDue(new Date(e.target.value).getTime())}
              />
            </label>
            <div className="chips">
              {[5, 15, 60].map((m) => (
                <button
                  type="button"
                  key={m}
                  className="secondary"
                  onClick={() => setDue(Date.now() + 60000 * m)}
                >
                  En {m} min
                </button>
              ))}
            </div>
          </>
        )}
        <p className="notice">
          {metric === 'timer'
            ? 'Recordatorio único, guardado en el servidor local.'
            : metric === 'alert'
              ? 'Se enviará cada vez que el administrador simule una alerta de S31.'
              : (metric === 'sensor'
                  ? 'Se usa el valor final del horizonte de S31 en el escenario simulado. '
                  : numeric && metric !== 'water' && metric !== 'traps'
                    ? 'Se usa el último mes visible del panel histórico de vapor. '
                    : '') +
                'Si se cumple ahora, recibirás un aviso de inmediato y otro cuando vuelva a cumplirse.'}
        </p>
        <label>
          Acción de Dot
          <select value={action} onChange={(e) => setAction(e.target.value as Rule['action'])}>
            <option value="notify">Enviarme un mensaje</option>
            <option value="task">Crear una tarea para mí</option>
            <option value="brief">Preparar un análisis para mi rol</option>
          </select>
        </label>
        {action === 'brief' && (
          <small>
            Al cumplirse la regla, Dot calculará el resumen y añadirá la fuente y una pauta aplicable a tu
            rol. Se prepara localmente.
          </small>
        )}
        <label>
          Mensaje o actividad
          <textarea maxLength={180} required value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button className="primary">
          <BellPlus size={17} />
          Activar aviso
        </button>
      </form>
    </Modal>
  );
}
export function Inbox({ app, close, add }: DialogProps & { add: () => void }) {
  const [tab, setTab] = useState('mail');
  const { personal, alerts } = app;
  const entries = personal.inbox.filter((m) => tab !== 'tasks' || m.task);
  const approved = new Map(
    personal.decisions.filter((d) => d.status === 'approved').map((d) => [d.id, d.guidance]),
  );
  return (
    <Modal title="Mis avisos" close={close} wide>
      <div className="stack">
        <div className="tools">
          <p>Mensajes y tareas de tu Dot.</p>
          <button className="primary" onClick={add}>
            <Plus size={15} />
            Crear aviso
          </button>
        </div>
        <div className="segmented spread">
          {[
            ['mail', 'Bandeja'],
            ['tasks', 'Tareas'],
            ['rules', 'Reglas'],
            ['team', 'Turno'],
          ].map(([k, label]) => (
            <button key={k} className={tab === k ? 'selected' : ''} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </div>
        {tab === 'rules'
          ? personal.rules.map((r) => (
              <div key={r.id} className="entry">
                <h3>
                  {metricNames[r.metric]}{' '}
                  {r.metric === 'view'
                    ? titles[r.view]
                    : r.metric === 'timer'
                      ? date(r.due)
                      : r.metric === 'alert'
                        ? ''
                        : comparisons[r.op].symbol + ' ' + r.threshold}
                </h3>
                <p>{r.text}</p>
                <div className="tools">
                  <small>
                    {r.action === 'task' ? 'Tarea' : r.action === 'brief' ? 'Análisis' : 'Aviso'} ·{' '}
                    {r.enabled ? 'Activo' : r.due && r.due < Date.now() ? 'Finalizado' : 'En pausa'}
                  </small>
                  <div className="chips">
                    {(!r.due || r.due > Date.now()) && (
                      <button
                        className="secondary"
                        onClick={() => app.run('rule:toggle', { id: r.id, enabled: !r.enabled })}
                      >
                        {r.enabled ? <Pause size={15} /> : <Play size={15} />}
                        {r.enabled ? 'Pausar' : 'Reanudar'}
                      </button>
                    )}
                    <button
                      className="icon-button"
                      aria-label="Eliminar regla"
                      onClick={() => app.run('rule:remove', { id: r.id })}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </div>
              </div>
            ))
          : tab === 'team'
            ? alerts.map((a) => (
                <div key={a.id} className="entry">
                  <h3>{a.title}</h3>
                  <p>{a.message}</p>
                  <button
                    className="link"
                    onClick={async () => {
                      await app.run('alert:ack', { id: a.id });
                      app.setIncoming(null);
                      await app.change({ view: 'forecast', sensor: a.sensor, scenario: 'baseline' });
                      close();
                    }}
                  >
                    Ver pronóstico <ArrowRight size={15} />
                  </button>
                </div>
              ))
            : entries.map((m) => (
                <article key={m.id} className={'entry ' + (!m.read ? 'unread' : '')}>
                  <small>
                    {m.task
                      ? m.done
                        ? 'Tarea completada'
                        : 'Tarea pendiente'
                      : m.brief
                        ? 'Análisis de Dot'
                        : 'Dot'}{' '}
                    · {date(m.createdAt)}
                  </small>
                  <h3>{m.title}</h3>
                  <p>{m.body}</p>
                  {m.brief && (
                    <div className="reference">
                      <p>{m.brief.observation}</p>
                      <p>
                        {m.brief.decisionId && approved.has(m.brief.decisionId) ? (
                          <>
                            <b>Pauta aprobada</b>
                            {approved.get(m.brief.decisionId)}
                          </>
                        ) : (
                          m.brief.advice
                        )}
                      </p>
                      <small>{m.brief.source}</small>
                    </div>
                  )}
                  <div className="tools">
                    <button
                      className="link"
                      onClick={async () => {
                        await app.run('mail:read', { id: m.id });
                        await app.change(m.state);
                        close();
                      }}
                    >
                      {app.sharing ? 'Mostrar en planta' : 'Abrir vista'} <ArrowUpRight size={15} />
                    </button>
                    {(m.task || !m.read) && (
                      <button
                        className="secondary"
                        onClick={() => app.run('mail:read', { id: m.id, done: !m.done })}
                      >
                        <Check size={15} />
                        {m.task ? (m.done ? 'Reabrir' : 'Completar') : 'Marcar leído'}
                      </button>
                    )}
                  </div>
                </article>
              ))}
        {!(tab === 'rules' ? personal.rules.length : tab === 'team' ? alerts.length : entries.length) && (
          <div className="empty">
            <Bell size={28} />
            <h3>{tab === 'rules' ? 'Sin reglas' : tab === 'tasks' ? 'Sin tareas' : 'Sin mensajes'}</h3>
            <p>Configura tus condiciones o pide a Dot que te recuerde una revisión.</p>
          </div>
        )}
        <small>
          Los mensajes se reciben en la aplicación. Los avisos del turno son simulaciones compartidas.
        </small>
      </div>
    </Modal>
  );
}
