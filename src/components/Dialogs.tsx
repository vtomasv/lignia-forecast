import { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Code2,
  ExternalLink,
  LayoutDashboard,
  Link2,
  Star,
  ShieldCheck,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { dataset, evidence, initialState, lines, months, roles, simulated, titles, widgets } from '../plant';
import type { CanvasState, Indicator, Line, Role, View, Widget } from '../types';
import { profileStored, type AppSession } from '../useLignia';

export const ModalNotice = createContext('');
export type Close = () => void;
export type DialogProps = { app: AppSession; close: Close };
export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string;
  children: React.ReactNode;
  close: Close;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const notice = useContext(ModalNotice);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-label={title}
    >
      <div className="modal">
        <header>
          <h2>{title}</h2>
          <button aria-label="Cerrar ventana" className="icon-button" onClick={close}>
            <X size={20} />
          </button>
        </header>
        {notice && (
          <div className="modal-notice" role="status">
            {notice}
          </div>
        )}
        {children}
      </div>
    </dialog>
  );
}
export function Profile({ app, close, enter }: { enter: Close } & DialogProps) {
  const previous = profileStored();
  const visitor = app.profile.name === 'Visitante';
  const [role, setRole] = useState<Role>(
    visitor && previous?.role ? previous.role : app.profile.role === 'viewer' ? 'operator' : app.profile.role,
  );
  const [name, setName] = useState(visitor ? previous?.name || '' : app.profile.name);
  const [pin, setPin] = useState(''),
    [pair, setPair] = useState(''),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const needsPin =
    (role === 'admin' && !app.access.localAdmin) || (role === 'manager' && app.access.managerPin);
  async function submit() {
    setBusy(true);
    setErr('');
    try {
      await app.join({ role, name: name.trim() || roles[role], pin, pair: pair.trim() });
      enter();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Tu perfil en Lignia" close={close}>
      <p>Elige tu rol para conectar Dot con esta pantalla.</p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label>
          Nombre para esta sesión
          <input
            autoComplete="given-name"
            placeholder="Tu nombre"
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="options">
          {(
            [
              ['operator', 'Explora en privado, crea skills y pide control por 5 minutos.', UserRound],
              ['manager', 'Compara resultados y guarda tus propias vistas.', LayoutDashboard],
              ['admin', 'Dirige el panel, concede control y revisa las skills.', ShieldCheck],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              type="button"
              className={role === key ? 'chosen' : ''}
              aria-pressed={role === key}
              key={key}
              onClick={() => {
                setRole(key);
                setPin('');
                setErr('');
              }}
            >
              <Icon size={20} />
              <span>
                <b>{roles[key]}</b>
                {label}
              </span>
              {role === key && <Check size={18} />}
            </button>
          ))}
        </div>
        {needsPin && (
          <label>
            PIN de {roles[role].toLowerCase()}
            <input
              type="password"
              required
              autoComplete="off"
              value={pin}
              maxLength={128}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Código privado de acceso"
            />
          </label>
        )}
        <details className="disclosure">
          <summary>Vincular mi Dot de otro dispositivo</summary>
          <p>
            Usa el mismo rol en ambos equipos. El vínculo sincroniza vistas, tareas, mensajes y tu catálogo de
            skills. La activación es por navegador.
          </p>
          <label>
            Código del otro equipo
            <input
              inputMode="numeric"
              value={pair}
              onChange={(e) => setPair(e.target.value)}
              maxLength={8}
              placeholder="8 dígitos"
            />
          </label>
          {!visitor && (
            <button
              type="button"
              className="link"
              onClick={async () => {
                const r = await app.run('profile:pair');
                setCode(r?.code || '');
              }}
            >
              <Link2 size={16} />
              Generar código para mi perfil actual
            </button>
          )}
          {code && (
            <p className="notice">
              Código personal <b>{code}</b> · un solo uso en 2 minutos. No lo compartas con otras personas.
            </p>
          )}
        </details>
        {err && (
          <p role="alert" className="error">
            {err}
          </p>
        )}
        <button className="primary full" disabled={busy}>
          Entrar como {roles[role].toLowerCase()} <ArrowRight size={16} />
        </button>
        <small>Perfiles de taller. Evita datos sensibles y usa un dispositivo personal.</small>
      </form>
    </Modal>
  );
}
export function Period({ app, close }: DialogProps) {
  const [start, setStart] = useState(app.state.start),
    [end, setEnd] = useState(app.state.end);
  return (
    <Modal title="Período de análisis" close={close}>
      <p>El estudio de Plywood reúne 181 días, agregados por mes de enero a junio de 2026.</p>
      <div className="stack">
        <div className="fields">
          {(['Desde', 'Hasta'] as const).map((label, i) => (
            <label key={label}>
              {label}
              <select
                value={i ? end : start}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (i) {
                    setEnd(v);
                    if (v < start) setStart(v);
                  } else {
                    setStart(v);
                    if (v > end) setEnd(v);
                  }
                }}
              >
                {months.map((m, j) => (
                  <option key={j} value={j}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <div className="chips">
          {['Ene – Mar', 'Abr – Jun', 'Semestre completo'].map((s, i) => (
            <button
              className="secondary"
              key={s}
              onClick={() => {
                setStart(i === 1 ? 3 : 0);
                setEnd(i === 0 ? 2 : 5);
              }}
            >
              {s}
            </button>
          ))}
        </div>
        <button
          className="primary"
          onClick={async () => {
            if (await app.change({ start, end })) close();
          }}
        >
          Aplicar período
        </button>
      </div>
    </Modal>
  );
}
export function Customize({ app, close }: DialogProps) {
  const [draft, setDraft] = useState(app.state);
  const [version] = useState(app.version);
  const [name, setName] = useState('');
  const { personal, sharing } = app;
  const edit = (patch: Partial<CanvasState>) => setDraft((s) => ({ ...s, ...patch }));
  const order = draft.widgets;
  const indicator = draft.indicator;
  const setIndicator = (p: Partial<Indicator>) => {
    if (indicator) edit({ indicator: { ...indicator, ...p } });
  };
  const incompatible =
    indicator &&
    (indicator.left === indicator.right ||
      !indicator.label.trim() ||
      ![indicator.left, indicator.right].every((l) => draft.lines.includes(l)));
  const invalid =
    draft.goal !== null && (!Number.isInteger(draft.goal) || draft.goal < 1 || draft.goal > 5000);
  const move = (k: Widget, step: number) => {
    const next = [...order],
      i = order.indexOf(k);
    next.splice(i, 1);
    next.splice(i + step, 0, k);
    edit({ widgets: next });
  };
  async function apply() {
    if (name.trim() && !(await app.run('view:save', { name, state: draft }))) return;
    if (await app.change(draft, version)) {
      app.setNotice(
        name.trim()
          ? 'Vista guardada y aplicada.'
          : sharing
            ? 'Pantalla actualizada.'
            : 'Vista personal actualizada.',
      );
      close();
    }
  }
  return (
    <Modal title={sharing ? 'Personalizar pantalla' : 'Personalizar mi vista'} close={close}>
      <p>
        {sharing
          ? 'Los cambios se verán en la pantalla de planta. Las vistas con nombre son privadas.'
          : 'Tu configuración y tus vistas guardadas son privadas.'}
      </p>
      <div className="stack">
        {personal.views.length > 0 && (
          <div className="saved">
            <h3>Mis vistas</h3>
            {!sharing && (
              <p>
                Marca con una estrella la vista que se abrirá al entrar directamente. Los QR respetan la
                pantalla escaneada.
              </p>
            )}
            {personal.views.map((v) => (
              <div className="item" key={v.id}>
                <button
                  className="link"
                  onClick={async () => {
                    if (await app.change(v.state)) close();
                  }}
                >
                  <LayoutDashboard size={16} />
                  {v.name}
                </button>
                <div className="chips">
                  {!sharing && (
                    <button
                      className="icon-button"
                      aria-label={(v.home ? 'Quitar de inicio ' : 'Usar al inicio ') + v.name}
                      title={v.home ? 'Quitar de inicio' : 'Usar al inicio'}
                      aria-pressed={!!v.home}
                      onClick={() =>
                        app.run(
                          'view:home',
                          { id: v.id },
                          v.home ? 'Vista de inicio desactivada.' : 'Vista de inicio actualizada.',
                        )
                      }
                    >
                      <Star
                        fill={v.home ? 'currentColor' : 'none'}
                        color={v.home ? '#294b37' : undefined}
                        size={17}
                      />
                    </button>
                  )}
                  <button
                    className="icon-button"
                    aria-label={'Eliminar ' + v.name}
                    onClick={() => app.run('view:remove', { id: v.id }, 'Vista eliminada.')}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <label>
          Vista principal
          <select value={draft.view} onChange={(e) => edit({ view: e.target.value as View, zoom: false })}>
            {Object.entries(titles).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
                {simulated(v as View) ? ' · Simulación' : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          Título del panel
          <input
            maxLength={60}
            value={draft.heading}
            placeholder="Deja vacío para mostrar la conclusión"
            onChange={(e) => edit({ heading: e.target.value })}
          />
        </label>
        <label>
          Mensaje para el turno
          <textarea
            maxLength={180}
            placeholder="Qué debe saber el equipo al revisar este panel"
            value={draft.note}
            onChange={(e) => edit({ note: e.target.value })}
          />
        </label>
        {draft.view === 'forecast' && (
          <div className="stack">
            <label className="check">
              <input
                type="checkbox"
                checked={draft.widgets.includes('metrics')}
                onChange={(e) =>
                  edit({
                    widgets: e.target.checked ? ['metrics', ...order] : order.filter((w) => w !== 'metrics'),
                  })
                }
              />
              Indicadores del pronóstico
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={draft.showNeighbors}
                onChange={(e) => edit({ showNeighbors: e.target.checked })}
              />
              Mostrar sensores vecinos
            </label>
            {draft.sensor === 'S31' && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={draft.showTrackRecord}
                  onChange={(e) => edit({ showTrackRecord: e.target.checked })}
                />
                Mostrar pronóstico anterior
              </label>
            )}
          </div>
        )}
        {draft.view === 'consumo' && (
          <>
            <div>
              <h3>Series visibles</h3>
              <div className="chips">
                {(Object.keys(lines) as Line[]).map((k) => (
                  <label className="check" key={k}>
                    <input
                      type="checkbox"
                      checked={draft.lines.includes(k)}
                      disabled={draft.lines.includes(k) && draft.lines.length === 1}
                      onChange={(e) =>
                        edit({
                          lines: e.target.checked ? [...draft.lines, k] : draft.lines.filter((l) => l !== k),
                        })
                      }
                    />
                    {lines[k]}
                  </label>
                ))}
              </div>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={draft.showProjection}
                onChange={(e) => edit({ showProjection: e.target.checked, chartType: 'line', table: false })}
              />
              Proyectar un mes para {lines[draft.lines[0]]}
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={!!indicator}
                onChange={(e) =>
                  edit({
                    widgets: order.includes('metrics') ? order : ['metrics', ...order],
                    indicator: e.target.checked
                      ? { label: 'Brecha entre líneas', left: 'line2', right: 'line1', formula: 'gap' }
                      : null,
                  })
                }
              />
              Añadir indicador calculado
            </label>
            {indicator && (
              <div className="reference stack">
                <label>
                  Nombre del indicador
                  <input
                    maxLength={48}
                    value={indicator.label}
                    onChange={(e) => setIndicator({ label: e.target.value })}
                  />
                </label>
                <label>
                  Cálculo
                  <select
                    value={indicator.formula}
                    onChange={(e) => setIndicator({ formula: e.target.value as Indicator['formula'] })}
                  >
                    <option value="gap">Diferencia en kg/m³</option>
                    <option value="percent">Diferencia porcentual sobre la referencia</option>
                  </select>
                </label>
                <div className="fields">
                  {(['left', 'right'] as const).map((k) => (
                    <label key={k}>
                      {k === 'left' ? 'Serie' : 'Referencia'}
                      <select value={indicator[k]} onChange={(e) => setIndicator({ [k]: e.target.value })}>
                        {Object.entries(lines).map(([id, label]) => (
                          <option key={id} value={id}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                {incompatible ? (
                  <p className="error">Elige dos series visibles distintas y escribe un nombre.</p>
                ) : (
                  <p>
                    Se calcula con los datos publicados redondeados. Se oculta al filtrar una de sus series.
                  </p>
                )}
              </div>
            )}
            <label>
              Meta propia de vapor en kg/m³
              <input
                type="number"
                min="1"
                max="5000"
                step="1"
                placeholder="Opcional"
                value={draft.goal ?? ''}
                onChange={(e) => edit({ goal: e.target.value ? Number(e.target.value) : null })}
              />
            </label>
          </>
        )}
        {!simulated(draft.view) && (
          <div>
            <h3>Contenido y orden</h3>
            {[...order, ...(Object.keys(widgets) as Widget[]).filter((k) => !order.includes(k))]
              .filter((k) => draft.view === 'consumo' || !['metrics', 'comparison'].includes(k))
              .map((k) => (
                <div key={k} className="item">
                  <label className="check">
                    <input
                      type="checkbox"
                      disabled={k === 'chart'}
                      checked={order.includes(k)}
                      onChange={(e) =>
                        edit({ widgets: e.target.checked ? [...order, k] : order.filter((w) => w !== k) })
                      }
                    />
                    {widgets[k]}
                  </label>
                  {order.includes(k) && (
                    <div>
                      <button
                        className="icon-button"
                        disabled={order.indexOf(k) === 0}
                        aria-label={'Subir ' + widgets[k]}
                        onClick={() => move(k, -1)}
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        className="icon-button"
                        disabled={order.indexOf(k) === order.length - 1}
                        aria-label={'Bajar ' + widgets[k]}
                        onClick={() => move(k, 1)}
                      >
                        <ArrowDown size={15} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
          </div>
        )}
        {invalid && <p className="error">Indica una meta entera entre 1 y 5.000 kg/m³.</p>}
        <label>
          Iniciativa de Dot
          <select
            value={draft.proactivity}
            onChange={(e) => edit({ proactivity: e.target.value as CanvasState['proactivity'] })}
          >
            <option value="low">Baja · Solo datos</option>
            <option value="medium">Media · Sugerir próximos pasos</option>
            <option value="high">Alta · Proponer seguimiento</option>
          </select>
        </label>
        <label>
          Guardar como vista privada
          <input
            maxLength={48}
            value={name}
            placeholder="Nombre opcional, p. ej. Revisión semanal"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {personal.views.some((v) => v.name === name.trim()) && (
          <p className="notice">Esto actualizará la vista guardada con el mismo nombre.</p>
        )}
        <button className="link" onClick={() => setDraft(initialState)}>
          Restaurar configuración inicial
        </button>
        <div className="dialog-actions">
          <button className="secondary" onClick={close}>
            Cancelar
          </button>
          <button className="primary" disabled={!!incompatible || invalid} onClick={apply}>
            {name.trim() ? 'Guardar y aplicar' : 'Aplicar cambios'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
export function Library({ app, close, focus }: { focus: string } & DialogProps) {
  const [query, setQuery] = useState('');
  const { state, catalog } = app;
  const d = dataset(state, catalog);
  const focused = focus || d?.sourceId;
  const papers = catalog.papers.filter((p) =>
    JSON.stringify(p)
      .toLocaleLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .includes(
        query
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, ''),
      ),
  );
  papers.sort((a, b) => Number(b.id === focused) - Number(a.id === focused));
  return (
    <Modal title="Biblioteca de evidencia" wide close={close}>
      <div className="stack">
        <div className="reference">
          <span className="label">{d?.kind || 'Datos simulados'}</span>
          <h3>{d?.title || titles[state.view]}</h3>
          <p>
            {d?.definition ||
              'Caso ilustrativo generado por Lignia. Sin conexión a equipos ni telemetría real.'}
          </p>
          {state.view === 'forecast' && (
            <>
              <h3>{state.sensor === 'S31' ? 'Deriva S31 · v1' : 'Estabilidad · v1'}</h3>
              <p>
                {state.sensor === 'S31'
                  ? 'La deriva simulada comienza a las 14:20. El valor central parte de 80,9 y sube 4,1 puntos en una hora y 50 minutos. Los extremos de la banda alcanzan el límite a la 01:10 y a las 02:50. El modelo de las 20:00 anticipó 84,6 frente a 80,9 observados. El error absoluto medio de 3,7 puntos se calcula con las 24 lecturas entre las 20:10 y las 00:00.'
                  : 'Se simulan oscilaciones alrededor de la lectura actual y una banda que se ensancha con el horizonte.'}
              </p>
              <p>
                La simulación reproduce la lámina 107 de «El poder de ver». Los percentiles, la frecuencia y
                el error anterior forman parte del ejercicio. Su interpretación requiere datos de planta antes
                de tomar decisiones reales.
              </p>
            </>
          )}
          {d && (
            <>
              <b>{d.locator}</b>
              <p>{d.limit}</p>
              {state.view === 'consumo' && (
                <p>
                  La variación de enero a junio usa los cocientes sin redondear publicados en la pág. 48. Para
                  los períodos parciales e indicadores propios, Lignia usa los valores redondeados de la tabla
                  3.27. Para proyectar el mes siguiente, Lignia suma el cambio mensual mediano al último valor
                  visible. El mínimo y el máximo ilustran escenarios sin probabilidad asignada. Con cuatro o
                  más meses, Lignia repite el cálculo reservando el último dato para medir el error.
                </p>
              )}
            </>
          )}
          <details>
            <summary>
              <Code2 size={15} />
              Datos para otra IA
            </summary>
            <pre>{JSON.stringify(evidence(state, catalog), null, 2)}</pre>
            <p>La API muestra la pantalla compartida. La selección privada solo aparece arriba.</p>
            <div className="chips">
              <a className="link" href="/api/v1/dashboard" target="_blank" rel="noreferrer">
                Pantalla JSON <ExternalLink size={14} />
              </a>
              <a className="link" href="/api/openapi.json" target="_blank" rel="noreferrer">
                OpenAPI <ExternalLink size={14} />
              </a>
            </div>
          </details>
        </div>
        <div>
          <h3>17 trabajos · 18 documentos</h3>
          <p>Dos archivos corresponden a la misma memoria de Plywood.</p>
        </div>
        <input
          type="search"
          aria-label="Buscar en las fuentes"
          placeholder="Buscar por tema, autor o planta"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="papers">
          {papers.length === 0 && <p>Sin resultados para esa búsqueda.</p>}
          {papers.map((p) => (
            <details key={p.id} open={focused === p.id || papers.length === 1}>
              <summary>
                <span>
                  {p.title}
                  <small>
                    {p.author} · {p.scope}
                  </small>
                </span>
              </summary>
              <p>{p.finding}</p>
              <b>PDF · págs. {p.pages}</b>
              {p.files.map((f) => (
                <small key={f}>{f}</small>
              ))}
              {p.url && (
                <a className="link" href={p.url} target="_blank" rel="noreferrer">
                  Abrir publicación <ExternalLink size={14} />
                </a>
              )}
            </details>
          ))}
        </div>
      </div>
    </Modal>
  );
}
