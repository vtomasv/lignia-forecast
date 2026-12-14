import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  CirclePause,
  Clock3,
  Eye,
  FileCheck2,
  GitBranch,
  ListFilter,
  LockKeyhole,
  Monitor,
  Mic,
  Pencil,
  Power,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { sensors } from '../data';
import { initialState, lines, roles } from '../plant';
import {
  allowedStyle,
  balance,
  format,
  interpret,
  isLine,
  skillLabels,
  skillUnit,
  skillLabel,
  skillView,
  monitorSkill,
  parseSpec,
  relevo,
  skillDescription,
  visibleInput,
} from '../skills';
import type {
  Audience,
  Reading,
  SkillBook,
  SkillInput,
  SkillSpec,
  SkillVersion,
  SkillProposal,
  SkillSeries,
} from '../skills';

import { Modal, type DialogProps } from './Dialogs';
import { Orb } from './Orb';

const status = {
  private: 'Privada',
  pending: 'En revisión',
  published: 'Publicada',
  withdrawn: 'Retirada',
  rejected: 'Devuelta',
  expired: 'Vencida',
};
const logLabels: Record<string, string> = {
  allowCharts: 'Habilitó marcas',
  blockCharts: 'Restringió a solo lectura de Dot',
  save: 'Guardó una versión',
  activate: 'Activó en su navegador',
  clear: 'Restauró la vista base',
  submit: 'Propuso al equipo',
  approve: 'Aprobó la publicación',
  reject: 'Devolvió al autor',
  withdraw: 'Retiró la versión',
  archive: 'Archivó su versión',
  pause: 'Pausó todas las skills',
  resume: 'Habilitó las skills',
  denied: 'Solicitud denegada',
  expired: 'Venció la publicación',
};
type Page = 'edit' | 'mine' | 'team' | 'review' | 'policy' | 'log';
type Action =
  | 'allowCharts'
  | 'blockCharts'
  | 'approve'
  | 'reject'
  | 'submit'
  | 'archive'
  | 'withdraw'
  | 'pause'
  | 'resume';
const labels: Record<Action, string> = {
  allowCharts: 'Habilitar marcas',
  blockCharts: 'Restringir a solo Dot',
  approve: 'Aprobar y publicar',
  reject: 'Devolver al autor',
  submit: 'Proponer al equipo',
  archive: 'Archivar versión',
  withdraw: 'Retirar versión',
  pause: 'Pausar todas las skills',
  resume: 'Habilitar skills',
};
const notes: Record<Action, string> = {
  allowCharts: 'El rol podrá usar marcas personales. Cada usuario elegirá si vuelve a activar su versión.',
  blockCharts:
    'Las versiones con marcas se desactivarán para ese rol. Las versiones de solo lectura de Dot seguirán disponibles.',
  approve: 'La versión estará disponible durante 30 días. Cada usuario deberá activarla en su navegador.',
  reject: 'La lectura se desactivará. El autor podrá crear una nueva versión con tus comentarios.',
  submit:
    'El revisor verá esta versión y tu justificación. Los usuarios del rol elegido podrán activarla después de la aprobación.',
  archive: 'Se desactivará donde esté en uso y se conservará su historial.',
  withdraw:
    'Todos los usuarios de esta versión volverán a la vista base. Podrán elegir una versión anterior que siga publicada.',
  pause: 'Todas las vistas volverán al diseño base. Las versiones y el registro se conservarán.',
  resume: 'Cada usuario tendrá que volver a activar la versión que prefiera.',
};
const stamp = (n: number) =>
  new Date(n).toLocaleString('es-CL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
const idOf = (v: SkillVersion) => ({ id: v.id, digest: v.digest });
const activeStage = (v: SkillVersion) => ['private', 'pending', 'published'].includes(v.stage);

function MiniPlot({ input, reading }: { input: SkillInput; reading: Reading }) {
  const { points, chart } = input;
  if (chart === 'none') return <p>La tabla conserva sus datos. Las marcas se verán al volver al gráfico.</p>;
  const sensor = !isLine(input.series);
  const bars = chart === 'bar',
    values = points.map((p) => p.value);
  const min = bars ? 0 : Math.min(...values) - (sensor ? 1 : 12),
    max = Math.max(...values) + (sensor ? 1 : 12);
  const x = (i: number) => (points.length === 1 ? 158 : 26 + (264 * i) / (points.length - 1));
  const y = (v: number) => 99 - ((v - min) * 70) / (max - min);
  return (
    <svg
      className="sk-mini"
      viewBox="0 0 316 126"
      role="img"
      aria-label={points
        .map((p) => p.label + ' ' + format(p.value) + (sensor ? ' puntos' : ' kg/m³'))
        .join(', ')}
    >
      {[29, 64, 99].map((t) => (
        <line key={t} x1="12" x2="304" y1={t} y2={t} stroke="var(--line)" />
      ))}
      {!bars && (
        <polyline
          fill="none"
          stroke="var(--history)"
          strokeWidth="2.2"
          strokeLinejoin="round"
          points={points.map((p, i) => x(i) + ',' + y(p.value)).join(' ')}
        />
      )}
      {points.map(({ label, value }, i) => {
        const a = x(i),
          b = y(value),
          last = i === points.length - 1;
        return (
          <g key={label}>
            {bars ? (
              <rect x={a - 12} y={b} width="24" height={99 - b} fill="var(--history)" rx="2" />
            ) : (
              <circle
                cx={a}
                cy={b}
                r={last ? 4 : 3}
                fill={last ? 'var(--history)' : 'white'}
                stroke="var(--history)"
                strokeWidth="1.5"
              />
            )}
            {i >= points.length - reading.marks && (
              <circle
                cx={a}
                cy={b}
                r={last ? 9 : 7}
                stroke="var(--history)"
                strokeWidth="1.8"
                strokeDasharray={last ? undefined : '3 2'}
                fill="none"
              />
            )}
            {(last || i === points.length - 2) && (
              <text x={a} y={b - 14} textAnchor="middle" fontWeight="700">
                {format(value)}
              </text>
            )}
            <text x={a} y="118" textAnchor="middle" fill="var(--muted)">
              {sensor ? label : label.slice(0, 3)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Preview({
  app,
  spec,
  audience,
  review = false,
}: {
  app: DialogProps['app'];
  spec: SkillSpec;
  audience?: Audience | null;
  review?: boolean;
}) {
  const [previous, setPrevious] = useState(false);
  const role = review ? audience || 'operator' : app.profile.role;
  const book = app.personal.skills!;
  if (!app.connected || !book.enabled || app.control || !allowedStyle(spec, role, book.charts))
    return (
      <aside className="sk-preview">
        <h3>
          <LockKeyhole size={16} />
          Vista previa suspendida
        </h3>
        <p>
          {!allowedStyle(spec, role, book.charts)
            ? 'Este rol tiene habilitada solo la lectura de Dot.'
            : 'La prueba requiere una sesión autorizada con la política vigente.'}
        </p>
      </aside>
    );
  const simulation = spec.source === 'forecast';
  const selection = review ? { ...initialState, ...skillView(spec, initialState) } : app.state;
  const actual = visibleInput(selection, app.catalog, spec, role);
  const canCompare = !!actual && actual.points.length > 1;
  const input = previous && canCompare ? { ...actual!, points: actual!.points.slice(0, -1) } : actual;
  const reading = interpret(spec, input);
  return (
    <aside className="sk-preview">
      <div className="sk-flex">
        <h3>
          <Eye size={16} />
          {review ? 'Prueba de revisión' : 'Vista previa'}
        </h3>
        <span className={'sk-tag' + (reading.matched ? ' current' : '')}>
          {reading.matched ? 'Se activa' : 'Sin efecto'}
        </span>
      </div>
      <p>
        {review ? 'Prueba como ' + roles[role].toLowerCase() : 'Tu selección'} · {skillLabel(spec)} ·{' '}
        {skillUnit(spec)}
      </p>
      {input && <MiniPlot input={input} reading={reading} />}
      {canCompare && (
        <label className="check sk-try">
          <input type="checkbox" checked={previous} onChange={(e) => setPrevious(e.target.checked)} />
          {simulation ? 'Probar sin la última hora' : 'Probar sin el último mes'}
        </label>
      )}
      <div className="sk-example" aria-live="polite">
        <h3>
          <Orb />
          Dot · {roles[role]}
        </h3>
        <p>{reading.text}</p>
        {reading.matched && <small>{reading.reason}</small>}
      </div>
      {input ? (
        <small>
          {simulation ? 'Simulación · Seis muestras horarias' : 'Solo histórico · Tabla 3.27 · PDF 64'}
          <br />
          La proyección conserva su banda y su escala.
        </small>
      ) : (
        !review &&
        parseSpec(spec) && (
          <button className="link" onClick={() => app.personalView(spec)}>
            Abrir esta serie en mi vista <ArrowRight size={14} />
          </button>
        )
      )}
    </aside>
  );
}

function Log({ book }: { book: SkillBook }) {
  return (
    <div className="sk-log">
      <p>Últimos 50 eventos visibles para tu perfil. La huella identifica la versión revisada.</p>
      {book.audit.length === 0 && <p>Aún no hay actividad.</p>}
      {book.audit.map((e) => (
        <article key={e.seq}>
          <Clock3 size={16} />
          <div>
            <b>
              {logLabels[e.event]}
              {e.audience ? ' · ' + roles[e.audience] : ''}
            </b>
            <small>
              {e.actor}
              {e.epoch ? ' · Política ' + e.epoch : ''}
              {e.digest ? ' · v' + e.version + ' · ' + e.digest.slice(0, 12) : ''}
            </small>
            {e.reason && <p>{e.reason}</p>}
          </div>
          <small>
            #{e.seq} · {stamp(e.at)}
          </small>
        </article>
      ))}
    </div>
  );
}

export function Skills({
  app,
  close,
  finish,
  proposal,
  startVoice,
}: DialogProps & { finish: () => void; proposal?: SkillProposal; startVoice: () => void }) {
  const book = app.personal.skills!;
  const { entries, enabled, active } = book;
  const admin = app.profile.role === 'admin';
  const mine = entries.filter((v) => v.mine);
  const pending = entries.filter((v) => v.stage === 'pending');
  const team = entries.filter((v) => v.stage === 'published' && (admin || v.audience === app.profile.role));
  const mayRun = enabled && app.connected && !app.control;
  const [suggestion, setSuggestion] = useState(proposal);
  const [invalidated, setInvalidated] = useState(false);
  useEffect(() => {
    if (!suggestion) return;
    if (!app.connected || app.control) {
      setInvalidated(true);
      return;
    }
    const timer = window.setTimeout(
      () => setInvalidated(true),
      Math.max(0, suggestion.expiresAt - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [suggestion, app.connected, app.control]);
  const staleProposal = !!suggestion && (suggestion.epoch !== book.epoch || invalidated);
  function discardProposal() {
    if (!suggestion) return;
    // This can only invalidate the matching draft of this socket, never a saved skill.
    void app.send('skill:discard', { id: suggestion.id }).catch(() => {
      /* expires independently on the server */
    });
    setSuggestion(undefined);
  }
  const [page, setPage] = useState<Page>(() =>
    proposal
      ? 'edit'
      : admin
        ? new URLSearchParams(location.search).get('tab') === 'policy'
          ? 'policy'
          : 'review'
        : mine.length || active
          ? 'mine'
          : 'edit',
  );
  const [base, setBase] = useState<SkillVersion | null>(null);
  const starting = (s: SkillSpec): SkillSpec =>
    allowedStyle(s, app.profile.role, book.charts) ? s : { ...s, paint: 'off' };
  const [spec, setSpec] = useState<SkillSpec>(
    () =>
      proposal?.spec ||
      starting(
        app.state.view === 'forecast'
          ? {
              ...monitorSkill,
              name: 'Seguimiento de ' + app.state.sensor,
              series: app.state.sensor as SkillSeries,
            }
          : app.profile.role === 'manager'
            ? balance
            : relevo,
      ),
  );
  const { paints, triggers, styles } = skillLabels(spec);
  const sensor = spec.source === 'forecast';
  const allowed = (s: SkillSpec) => allowedStyle(s, app.profile.role, book.charts);
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState<{
    action: Action;
    version?: SkillVersion;
    role?: Audience;
    epoch: number;
  } | null>(null);
  const [reason, setReason] = useState('');
  const [audience, setAudience] = useState<Audience>(app.profile.role === 'manager' ? 'manager' : 'operator');
  const [error, setError] = useState('');
  const [detail, setDetail] = useState('');
  const tabs: [Page, string][] = admin
    ? [
        ['review', 'Propuestas · ' + pending.length],
        ['edit', base ? 'Nueva versión' : 'Crear'],
        ['mine', 'Mis skills · ' + mine.length],
        ['team', 'Publicadas · ' + team.length],
        ['policy', 'Gobierno'],
        ['log', 'Registro'],
      ]
    : [
        ['edit', base ? 'Nueva versión' : 'Crear'],
        ['mine', 'Mis skills · ' + mine.length],
        ['team', 'Equipo · ' + team.length],
        ['log', 'Registro'],
      ];
  const change = (patch: Partial<SkillSpec>) => setSpec({ ...spec, ...patch });
  const scroll = () => document.querySelector('dialog:has(.sk-body)')?.scrollTo({ top: 0 });
  function go(to: Page) {
    setPage(to);
    setTarget(null);
    setReason('');
    setError('');
    setDetail('');
    app.setNotice('');
    scroll();
    if (to !== 'edit') setBase(null);
  }
  const request = (action: Action, version?: SkillVersion, role?: Audience) => {
    setReason('');
    setError('');
    app.setNotice('');
    setTarget({ action, version, role, epoch: book.epoch });
    scroll();
  };
  async function apply(data: Record<string, unknown>, message: string, after: () => void = finish) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await app.send('skill:act', { ...data, epoch: target?.epoch ?? book.epoch });
      if (data.action === 'save' || data.action === 'activate') {
        const selection = data.action === 'save' ? spec : entries.find((v) => v.id === data.id)?.spec;
        if (selection) app.personalView(selection);
      }
      after();
      app.setNotice(message);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function confirm() {
    if (!target) return;
    const { action, version } = target;
    const command = target.role
      ? { action: 'charts', audience: target.role, enabled: action === 'allowCharts', reason }
      : version
        ? {
            action,
            ...idOf(version),
            reason,
            ...(action === 'submit'
              ? { audience }
              : action === 'approve' || action === 'reject'
                ? { audience: version.audience }
                : {}),
          }
        : { action: 'policy', enabled: action === 'resume', reason };
    const messages: Record<Action, string> = {
      allowCharts: 'Marcas habilitadas. Cada usuario puede volver a activarlas.',
      blockCharts: 'Solo Dot. Se desactivaron las versiones con marcas para el rol.',
      approve: 'Publicada por 30 días. La activación es individual.',
      reject: 'La versión se devolvió al autor.',
      submit: 'Propuesta enviada a revisión.',
      archive: 'Versión archivada.',
      withdraw: 'Versión retirada en todos los navegadores.',
      resume: 'Skills disponibles. La activación vuelve a ser individual.',
      pause: 'Skills en pausa. Las vistas recuperaron su diseño base.',
    };
    void apply(command, messages[action], () => go(action === 'approve' ? 'team' : page));
  }
  const tabContent = page === 'review' ? pending : page === 'team' ? team : mine;
  const errorLine = error && (
    <p className="sk-warning" role="alert">
      {error}
    </p>
  );
  const detailFor = (v: SkillVersion) => (
    <div className="sk-detail">
      <h3>
        {v.spec.name} · v{v.version}
      </h3>
      <p>{skillDescription(v.spec)}</p>
      <p>
        <b>Dot</b> · {skillLabels(v.spec).styles[v.spec.dot]}
        <br />
        <b>Gráfico</b> · {skillLabels(v.spec).paints[v.spec.paint]}
      </p>
      <p>
        Origen ·{' '}
        {v.origin === 'edited'
          ? 'OpenAI y edición personal'
          : v.origin === 'openai'
            ? 'Borrador de OpenAI'
            : 'Editor manual'}
        <br />
        Autor · {v.author}
        {v.audience && (
          <>
            <br />
            Audiencia · {roles[v.audience]}
          </>
        )}
      </p>
      {v.proposal && (
        <p>
          <b>Motivo del autor</b>
          <br />
          {v.proposal}
        </p>
      )}
      {v.reason && (
        <p>
          <b>Última decisión</b>
          <br />
          {v.reason}
        </p>
      )}
      {v.until && v.stage === 'published' && <small>Vigente hasta {stamp(v.until)}</small>}
      <details>
        <summary>Permisos y huella</summary>
        <p>
          Solo lectura de la serie visible, resumen de Dot
          {v.spec.paint !== 'off' ? ' y marcas personales' : ''}. Sin cambios en planta.
        </p>
        <code>SHA-256 · {v.digest}</code>
      </details>
    </div>
  );
  const permissions = (
    <div className="sk-permissions">
      <ShieldCheck size={17} />
      <span>
        <b>Solo en tu vista.</b> La skill puede leer la serie visible y personalizar Dot y el gráfico. Los
        límites, las alertas y la pantalla compartida quedan protegidos.
      </span>
    </div>
  );
  const targetVersion = target?.version;
  return (
    <Modal
      title={admin ? 'Gobierno de skills' : 'Skills de Dot'}
      close={() => {
        discardProposal();
        close();
      }}
      wide
    >
      <div className="sk-body">
        {!target ? (
          <nav aria-label="Secciones de skills" className="sk-tabs">
            {tabs.map(([id, label]) => (
              <button key={id} aria-pressed={page === id} onClick={() => go(id)}>
                {label}
              </button>
            ))}
          </nav>
        ) : (
          <button className="link sk-back" onClick={() => go(page)}>
            <ChevronLeft size={15} />
            Volver
          </button>
        )}
        {!app.connected ? (
          <p className="sk-warning">
            Sin conexión. La personalización se suspendió hasta verificar los permisos.
          </p>
        ) : !enabled ? (
          <p className="sk-warning">Administración pausó las skills. El panel usa la vista base.</p>
        ) : app.control ? (
          <p className="sk-warning">Durante el control de planta la personalización está suspendida.</p>
        ) : null}
        {target ? (
          <div className="sk-form">
            <h3>
              {labels[target.action]}
              {target.role && ' · ' + roles[target.role]}
            </h3>
            <p>{notes[target.action]}</p>
            {targetVersion && (
              <div className="sk-grid">
                {detailFor(targetVersion)}
                <Preview
                  app={app}
                  spec={targetVersion.spec}
                  audience={target.action === 'submit' ? audience : targetVersion.audience}
                  review={admin && page !== 'mine'}
                />
              </div>
            )}
            {target.action === 'submit' && (
              <label>
                Rol que podrá activarla
                <select value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>
                  <option value="operator">Operario</option>
                  <option value="manager">Subgerente</option>
                </select>
              </label>
            )}
            <label>
              Motivo para el registro
              <input
                placeholder="Explica tu decisión sin datos personales"
                maxLength={180}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            {target.epoch !== book.epoch && (
              <p className="sk-warning">Cambió la política. Vuelve a revisar esta operación.</p>
            )}
            {targetVersion &&
              target.action === 'submit' &&
              !allowedStyle(targetVersion.spec, audience, book.charts) && (
                <p className="sk-warning">El rol elegido solo admite versiones sin marcas gráficas.</p>
              )}
            {errorLine}
            <div className="sk-actions">
              <button className="secondary" onClick={() => go(page)}>
                Cancelar
              </button>
              <button
                className="primary"
                disabled={
                  busy ||
                  !app.connected ||
                  target.epoch !== book.epoch ||
                  reason.trim().length < 6 ||
                  !!(
                    targetVersion &&
                    target.action === 'submit' &&
                    !allowedStyle(targetVersion.spec, audience, book.charts)
                  )
                }
                onClick={confirm}
              >
                {labels[target.action]}
              </button>
            </div>
          </div>
        ) : page === 'edit' ? (
          <>
            {suggestion ? (
              <div className="sk-voice-note">
                <div>
                  <b>Borrador de OpenAI</b>
                  <p>Revisa la señal y la referencia. Tienes 15 minutos para editar y guardar en privado.</p>
                </div>
                <button
                  className="link"
                  onClick={() => {
                    discardProposal();
                    setSpec(starting(app.state.view === 'forecast' ? monitorSkill : relevo));
                  }}
                >
                  Descartar
                </button>
              </div>
            ) : (
              app.access.online && (
                <div className="sk-voice-note">
                  <div>
                    <b>Describe tu skill a Dot</b>
                    <p>OpenAI transcribe tu voz y prepara un borrador para revisar.</p>
                  </div>
                  <button disabled={busy || !mayRun} className="secondary" onClick={startVoice}>
                    <Mic size={15} />
                    Crear hablando
                  </button>
                </div>
              )
            )}
            {staleProposal && (
              <p role="alert" className="sk-warning">
                Este borrador venció o cambió el acceso. Descártalo y vuelve a pedir la skill a Dot.
              </p>
            )}
            {admin && app.sharing && (
              <p>Al activar esta skill pasarás a tu vista privada. El muro conservará su selección.</p>
            )}
            <div className="sk-grid">
              <div className="sk-form">
                <div className="sk-flex">
                  <h3>{base ? 'Desde v' + base.version : 'Personaliza tu lectura'}</h3>
                  {!base ? (
                    <select
                      aria-label="Plantilla de partida"
                      className="sk-preset"
                      value={
                        spec.name === monitorSkill.name
                          ? 'sensor'
                          : spec.name === balance.name
                            ? 'balance'
                            : spec.name === relevo.name
                              ? 'relevo'
                              : 'custom'
                      }
                      onChange={(e) => {
                        discardProposal();
                        setSpec(
                          starting(
                            e.target.value === 'sensor'
                              ? monitorSkill
                              : e.target.value === 'balance'
                                ? balance
                                : relevo,
                          ),
                        );
                      }}
                    >
                      <option value="relevo">Mi relevo</option>
                      <option value="balance">Balance de planta</option>
                      <option value="sensor">Seguimiento de S31</option>
                      <option hidden value="custom">
                        Personalizada
                      </option>
                    </select>
                  ) : (
                    <button
                      className="link"
                      onClick={() => {
                        setBase(null);
                        setSpec(starting(relevo));
                      }}
                    >
                      Crear otra
                    </button>
                  )}
                </div>
                <label>
                  Nombre de la skill
                  <input
                    value={spec.name}
                    maxLength={48}
                    onChange={(e) => change({ name: e.target.value })}
                  />
                </label>
                <label>
                  Señal y fuente
                  <select
                    aria-label="Señal y fuente"
                    value={spec.series}
                    onChange={(e) => {
                      const series = e.target.value as SkillSeries;
                      const source = isLine(series) ? 'consumo' : 'forecast';
                      change({
                        series,
                        source,
                        ...(source === spec.source ? {} : { when: 'visible', threshold: null }),
                      });
                    }}
                  >
                    <optgroup label="Consumo de vapor · Histórico">
                      {Object.entries(lines).map(([key, name]) => (
                        <option key={key} value={key}>
                          {name} · Vapor
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Forecast · Simulación">
                      {sensors.map((id) => (
                        <option key={id} value={id}>
                          {id} · Sensor simulado
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>
                <div className={'sk-condition' + (spec.when === 'above' ? ' split' : '')}>
                  <label>
                    Activar
                    <select
                      value={spec.when}
                      onChange={(e) =>
                        change({
                          when: e.target.value as SkillSpec['when'],
                          threshold: e.target.value === 'above' ? (sensor ? 80 : 1100) : null,
                        })
                      }
                    >
                      {Object.entries(triggers).map(([key, name]) => (
                        <option key={key} value={key}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {spec.when === 'above' && (
                    <label>
                      {skillUnit(spec)}
                      <input
                        type="number"
                        aria-label={'Referencia personal en ' + skillUnit(spec)}
                        min={sensor ? 0 : 1}
                        step={sensor ? 0.1 : 1}
                        max={sensor ? 100 : 5000}
                        value={spec.threshold ?? ''}
                        onChange={(e) =>
                          change({ threshold: e.target.value ? Number(e.target.value) : null })
                        }
                      />
                    </label>
                  )}
                </div>
                <label>
                  Qué me cuenta Dot
                  <select
                    value={spec.dot}
                    onChange={(e) => change({ dot: e.target.value as SkillSpec['dot'] })}
                  >
                    {Object.entries(styles).map(([key, name]) => (
                      <option key={key} value={key}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Cómo se dibuja el gráfico
                  <select
                    value={spec.paint}
                    onChange={(e) => change({ paint: e.target.value as SkillSpec['paint'] })}
                  >
                    {Object.entries(paints).map(([key, name]) => (
                      <option
                        key={key}
                        value={key}
                        disabled={!allowed({ ...spec, paint: key as SkillSpec['paint'] })}
                      >
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <Preview app={app} spec={spec} />
            </div>
            {allowed({ ...spec, paint: 'last' }) ? (
              permissions
            ) : (
              <p className="sk-permissions">
                <LockKeyhole size={15} />
                Tu rol solo admite la lectura de Dot. Selecciona «Solo lectura de Dot» en el gráfico.
              </p>
            )}
            {!parseSpec(spec) && (
              <p className="sk-warning">
                Revisa el nombre (2 a 48 caracteres) y la referencia{' '}
                {sensor ? 'de 0 a 100 con un decimal como máximo.' : 'entera de 1 a 5.000.'}
              </p>
            )}
            {errorLine}
            <div className="sk-actions">
              <span>
                <LockKeyhole size={14} />
                Versión privada · Una activa por navegador
              </span>
              <button
                className="primary"
                disabled={busy || !mayRun || staleProposal || !allowed(spec) || !parseSpec(spec)}
                onClick={() =>
                  apply(
                    {
                      action: 'save',
                      base: base?.id || null,
                      spec,
                      ...(suggestion ? { proposal: suggestion.id } : {}),
                    },
                    'Skill activa. Pídele «Mi lectura» a Dot.',
                  )
                }
              >
                <Check size={16} />
                {admin && app.sharing ? 'Activar en mi vista privada' : 'Guardar y activar'}
              </button>
            </div>
          </>
        ) : page === 'policy' ? (
          <>
            <div className="sk-policy">
              <div className="sk-flex">
                <h3>
                  <Power size={18} />
                  Control de skills
                </h3>
                <span className="sk-tag current">{enabled ? 'Habilitado' : 'En pausa'}</span>
              </div>
              <p>
                La pausa quita todas las personalizaciones. Para volver a usarlas, cada persona debe elegir y
                activar una versión.
              </p>
              <button
                className="secondary"
                onClick={() => request(enabled ? 'pause' : 'resume')}
                disabled={!app.connected}
              >
                <CirclePause size={16} />
                {enabled ? labels.pause : labels.resume}
              </button>
            </div>
            <div className="sk-role-matrix">
              <h3>Permisos por rol · Política {book.epoch}</h3>
              {(['operator', 'manager'] as const).map((role) => (
                <div className="sk-flex" key={role}>
                  <div>
                    <b>{roles[role]}</b>
                    <small>{book.charts[role] ? 'Dot y marcas en gráficos' : 'Solo lectura de Dot'}</small>
                  </div>
                  <button
                    className="secondary"
                    disabled={!app.connected}
                    aria-label={
                      (book.charts[role] ? labels.blockCharts : labels.allowCharts) + ' · ' + roles[role]
                    }
                    onClick={() =>
                      request(book.charts[role] ? 'blockCharts' : 'allowCharts', undefined, role)
                    }
                  >
                    {book.charts[role] ? labels.blockCharts : labels.allowCharts}
                  </button>
                </div>
              ))}
            </div>
            <div className="sk-policy-items">
              <article>
                <ListFilter size={17} />
                <div>
                  <h3>Capacidades autorizadas</h3>
                  <p>
                    La skill lee una serie visible de vapor o de sensores simulados y adapta la respuesta de
                    Dot y las marcas. No accede a la red, a los avisos ni al control de planta.
                  </p>
                </div>
              </article>
              <article>
                <GitBranch size={17} />
                <div>
                  <h3>Revisión por versión</h3>
                  <p>
                    Otro perfil revisa la serie, el umbral, la audiencia y la huella. Las publicaciones vencen
                    en 30 días. La actualización es voluntaria.
                  </p>
                </div>
              </article>
              <article>
                <Monitor size={17} />
                <div>
                  <h3>Identidad y revisión</h3>
                  <p>
                    {app.access.skillDemo
                      ? 'Este piloto local simula los roles.'
                      : 'En el taller, el administrador móvil entra con PIN.'}{' '}
                    Para publicar se exige otro perfil en otro navegador. En producción se necesitan identidad
                    corporativa y auditoría externa.
                  </p>
                </div>
              </article>
            </div>
            {errorLine}
          </>
        ) : page === 'log' ? (
          <Log book={book} />
        ) : (
          <>
            <div className="sk-flex sk-copy">
              <p>
                {page === 'review'
                  ? 'Comprueba la lectura y compárala con otro período antes de publicar.'
                  : page === 'team'
                    ? admin
                      ? 'Retira una versión para devolver sus usuarios a la vista base.'
                      : 'Versiones aprobadas para tu rol. Tú eliges cuál usar.'
                    : 'Tus versiones personales. Solo las que propongas pasarán a revisión.'}
              </p>
              {active && (!admin || page === 'mine') && (
                <button
                  className="secondary"
                  disabled={busy || !app.connected}
                  onClick={() => apply({ action: 'clear' }, 'Volviste al diseño base.')}
                >
                  <RotateCcw size={15} />
                  Usar vista base
                </button>
              )}
            </div>
            {errorLine}
            {!tabContent.length && (
              <div className="sk-empty">
                <FileCheck2 size={30} />
                <h3>
                  {page === 'review'
                    ? 'Sin propuestas pendientes'
                    : page === 'team'
                      ? 'Sin versiones publicadas'
                      : 'Aún no creaste una skill'}
                </h3>
                <p>
                  {admin && page !== 'mine'
                    ? 'Aquí aparecerán las versiones que los autores envíen a revisión o que se publiquen para un rol.'
                    : 'Puedes partir de Mi relevo y ajustar la serie, el resumen y las marcas.'}
                </p>
                {(!admin || page === 'mine') && (
                  <button className="secondary" onClick={() => go('edit')}>
                    Crear skill <ArrowRight size={15} />
                  </button>
                )}
              </div>
            )}
            {tabContent.map((v) => (
              <article key={v.id} className={'sk-item' + (active === v.id ? ' chosen' : '')}>
                <div className="sk-flex">
                  <h3>
                    {v.spec.name} <small>v{v.version}</small>
                  </h3>
                  <span className={'sk-tag' + (active === v.id ? ' current' : '')}>
                    {active === v.id ? (app.sharing ? 'En espera · ' : 'Activa · ') : ''}
                    {status[v.stage]}
                  </span>
                </div>
                <p>
                  {skillDescription(v.spec)} · {v.audience ? roles[v.audience] : 'Personal'}
                </p>
                <small>
                  {skillLabels(v.spec).styles[v.spec.dot]} · {skillLabels(v.spec).paints[v.spec.paint]}
                </small>
                {activeStage(v) &&
                  !allowedStyle(
                    v.spec,
                    admin && page !== 'mine' ? v.audience || 'operator' : app.profile.role,
                    book.charts,
                  ) && <p className="sk-warning">El rol solo admite versiones sin marcas gráficas.</p>}
                {detail === v.id && (
                  <div className="sk-grid">
                    {detailFor(v)}
                    <Preview app={app} spec={v.spec} audience={v.audience} review={admin} />
                  </div>
                )}
                <div className="sk-row">
                  <button
                    className="link"
                    aria-expanded={detail === v.id}
                    onClick={() => setDetail(detail === v.id ? '' : v.id)}
                  >
                    <Eye size={15} />
                    {detail === v.id ? 'Ocultar detalle' : 'Ver detalle'}
                  </button>
                  {v.mine && !mine.some((m) => m.family === v.family && m.version > v.version) && (
                    <button
                      className="link"
                      onClick={() => {
                        discardProposal();
                        setBase(v);
                        setSpec(v.spec);
                        go('edit');
                      }}
                    >
                      <Pencil size={14} />
                      Nueva versión
                    </button>
                  )}
                  {v.mine && ['private', 'pending'].includes(v.stage) && (
                    <button className="link" onClick={() => request('archive', v)}>
                      Archivar
                    </button>
                  )}
                  {admin && v.stage === 'published' && (
                    <button className="secondary" onClick={() => request('withdraw', v)}>
                      Retirar versión
                    </button>
                  )}
                  {admin &&
                    v.stage === 'pending' &&
                    (v.canReview ? (
                      <>
                        <button className="secondary" onClick={() => request('reject', v)}>
                          <X size={15} />
                          Devolver
                        </button>
                        <button
                          className="primary"
                          disabled={!enabled || !allowedStyle(v.spec, v.audience || 'operator', book.charts)}
                          onClick={() => request('approve', v)}
                        >
                          Revisar publicación <ArrowRight size={15} />
                        </button>
                      </>
                    ) : (
                      <small>La revisión requiere otro perfil y otro navegador.</small>
                    ))}
                  {v.mine && v.stage === 'private' && (
                    <button
                      className="secondary"
                      disabled={!enabled || !app.connected}
                      onClick={() => request('submit', v)}
                    >
                      Proponer al equipo
                    </button>
                  )}
                  {(!admin || v.mine) && (active !== v.id || (admin && app.sharing)) && activeStage(v) && (
                    <button
                      className="primary"
                      disabled={!mayRun || busy || !allowed(v.spec)}
                      onClick={() =>
                        apply({ action: 'activate', ...idOf(v) }, 'Versión activa en tu navegador.')
                      }
                    >
                      Activar v{v.version}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </>
        )}
        {app.access.skillDemo && (
          <div className="sk-foot">
            <span>Piloto local · Roles de prueba</span>
            <a
              target="_blank"
              rel="noreferrer"
              href={
                admin
                  ? 'http://localhost:' + location.port + '/?view=consumo&skills=operator'
                  : 'http://127.0.0.1:' + location.port + '/?skills=review'
              }
            >
              {admin ? 'Probar como operario' : 'Abrir revisión'}
              <ArrowUpRight size={13} />
            </a>
          </div>
        )}
      </div>
    </Modal>
  );
}
