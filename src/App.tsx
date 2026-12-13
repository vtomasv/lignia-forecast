import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  Droplets,
  Leaf,
  TrendingUp,
  Wind,
  Thermometer,
  Gauge,
  Flame,
  GraduationCap,
  Ellipsis,
  ChevronDown,
  ChevronRight,
  Database,
  ExternalLink,
  Sprout,
  Layers3,
  LayoutDashboard,
  LogOut,
  Maximize2,
  Minimize2,
  Monitor,
  MonitorSmartphone,
  QrCode,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { joining, useLignia } from './useLignia';
import type { View, Rule } from './types';
import { dataset, roles, simulated, titles } from './plant';
import { Steam } from './components/Steam';
import { Simulator } from './components/Simulator';
import { Dot, type Conversation } from './components/Dot';
import { Orb } from './components/Orb';
import { Share } from './components/Share';
import { CanvasLead, ModelRail } from './components/Canvas';
import {
  Profile,
  Library,
  Customize,
  Period,
  Modal,
  ModalNotice,
  type DialogProps,
} from './components/Dialogs';
import { RecordDecision, Memory, NewRule, Inbox } from './components/Memory';

type WindowName =
  | 'profile'
  | 'period'
  | 'customize'
  | 'share'
  | 'chart'
  | 'library'
  | 'activity'
  | 'memory'
  | 'record'
  | 'rule'
  | 'inbox'
  | 'views'
  | null;
const icons = {
  forecast: TrendingUp,
  pulse: Activity,
  production: Layers3,
  water: Droplets,
  consumo: Wind,
  trampas: Gauge,
  estabilidad: Thermometer,
  potencial: Flame,
  formacion: GraduationCap,
};
const simViews: View[] = ['forecast', 'pulse', 'water', 'production'];
const home: View[] = ['consumo', 'trampas', 'estabilidad', 'potencial'];
const names = { ...titles, forecast: 'Forecast', pulse: 'Pulso de sensores', trampas: 'Trampas' };
function DashboardViews({ app, close }: DialogProps) {
  return (
    <Modal title="Cambiar de vista" close={close}>
      <div className="stack">
        {[false, true].map((sim) => (
          <section key={String(sim)}>
            <h3>{sim ? 'Simulaciones de Lignia' : 'Estudios de CMPC'}</h3>
            <div className="options">
              {(Object.keys(titles) as View[])
                .filter((v) => simulated(v) === sim)
                .map((v) => (
                  <button
                    key={v}
                    className={app.state.view === v ? 'chosen' : ''}
                    onClick={async () => {
                      if (await app.change({ view: v, zoom: false, table: false })) close();
                    }}
                  >
                    {sim ? <Activity size={19} /> : <Layers3 size={19} />}
                    <span>
                      <b>{titles[v]}</b>
                      {sim
                        ? 'Datos sintéticos'
                        : v === 'formacion'
                          ? 'Biopackaging · 2021'
                          : 'Plywood · 2026'}
                    </span>
                    <ChevronRight size={17} />
                  </button>
                ))}
            </div>
          </section>
        ))}
      </div>
    </Modal>
  );
}
function Sessions({ app, close }: DialogProps) {
  const [code, setCode] = useState('');
  useEffect(() => {
    if (!code) return;
    const timer = setTimeout(() => setCode(''), 30000);
    return () => clearTimeout(timer);
  }, [code]);
  const admin = app.profile.role === 'admin';
  return (
    <Modal title="Pantalla de planta" close={close}>
      <p>
        {admin
          ? 'Diriges la vista compartida. Puedes prestar el control de navegación durante cinco minutos.'
          : 'Tus ajustes son privados. Pide autorización para dirigir la pantalla compartida.'}
      </p>
      <div className="stack">
        {app.request && admin && (
          <p className="notice">
            {app.request.name} solicita el control de la pantalla. Elige «Dar control» junto a su nombre para
            permitirle navegar.
          </p>
        )}
        {admin ? (
          <>
            <a className="primary" href="/?role=display" target="_blank" rel="noreferrer">
              Abrir pantalla en otra pestaña <ExternalLink size={16} />
            </a>
            {app.access.localAdmin && (
              <div className="notice">
                <p>
                  Usa el PIN privado de la sesión para entrar como administrador en tu móvil. Ocúltalo antes
                  de proyectar.
                </p>
                {code && <strong>PIN de administración · {code}</strong>}
                <button
                  className="link"
                  onClick={async () => setCode(code ? '' : (await app.run('profile:admin-code'))?.code || '')}
                >
                  {code ? 'Ocultar PIN' : 'Ver PIN de administrador móvil'}
                </button>
              </div>
            )}
            <div>
              <h3>Enviar alerta simulada de S31</h3>
              <div className="chips">
                {[0, 5, 10, 15].map((delay) => (
                  <button
                    className="secondary"
                    key={delay}
                    onClick={async () => {
                      if (
                        await app.run(
                          'alert:simulate',
                          { delay, sensor: 'S31' },
                          delay ? 'Alerta programada.' : 'Alerta enviada.',
                        )
                      )
                        close();
                    }}
                  >
                    <Bell size={15} />
                    {delay ? delay + ' s' : 'Ahora'}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <button
              className="primary"
              disabled={!!app.control}
              onClick={async () => {
                if (await app.run('control:request', {}, 'Solicitud enviada a administración.')) close();
              }}
            >
              {app.control ? 'Control activo' : 'Solicitar control de planta'}
            </button>
            {!app.control && (
              <button
                className="secondary"
                onClick={() => {
                  app.follow(!app.following);
                  close();
                }}
              >
                {app.following ? 'Dejar de seguir la planta' : 'Seguir la pantalla de planta'}
              </button>
            )}
          </>
        )}
        <div>
          <h3>{app.clients.length} dispositivos conectados</h3>
          {app.clients.map((c) => (
            <div className="item" key={c.id}>
              <div>
                <b>{c.name}</b>
                <small>{roles[c.role]}</small>
              </div>
              {admin && ['operator', 'manager'].includes(c.role) && (
                <div className="chips">
                  <button
                    className="link"
                    onClick={() => app.run('control:grant', { id: c.id, grant: true }, 'Control concedido.')}
                  >
                    Dar control
                  </button>
                  <button
                    className="link"
                    onClick={() => app.run('control:grant', { id: c.id, grant: false }, 'Control retirado.')}
                  >
                    Retirar
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
        {app.activity.length > 0 && (
          <div>
            <h3>Actividad de la sesión</h3>
            {app.activity.slice(0, 8).map((a) => (
              <p key={a.id}>
                <b>{a.actor}</b> · {a.message}
              </p>
            ))}
          </div>
        )}
        {admin && (
          <details className="disclosure">
            <summary>Restablecer el panel</summary>
            <p>
              Quita las alertas compartidas y devuelve la pantalla a su estado inicial. Conserva decisiones y
              preferencias personales.
            </p>
            <button
              className="secondary"
              onClick={async () => {
                if (await app.run('demo:reset', {}, 'Panel restablecido.')) close();
              }}
            >
              <RotateCcw size={15} />
              Restablecer pantalla
            </button>
          </details>
        )}
      </div>
    </Modal>
  );
}

export default function App() {
  const app = useLignia();
  const { profile, state, change, personal, catalog } = app;
  const [modal, setModal] = useState<WindowName>(joining ? 'profile' : null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Partial<Rule>>(),
    [paper, setPaper] = useState('');
  const [allScreen, setAllScreen] = useState(false);
  const conversation = useRef<Conversation>(null);
  const wall = profile.role === 'display';
  const admin = profile.role === 'admin';
  const sim = simulated(state.view);
  const d = dataset(state, catalog);
  const unread = personal.inbox.filter((m) => !m.read).length + Number(Boolean(app.incoming));
  const pending = personal.decisions.filter((x) => x.status === 'pending').length;
  const close = () => setModal(null);
  const source = (id = '') => {
    setPaper(id);
    setModal('library');
  };
  const rule = (proposal?: Partial<Rule>) => {
    setDraft(proposal);
    setModal('rule');
  };
  const decision = () => setModal('record');
  const ask = (text: string) => {
    if (wall) return;
    setOpen(true);
    conversation.current?.ask(text);
  };
  const bindings = { app, close };
  const dashboard = { app, ask, source, decision, share: () => setModal('chart') };
  const link = (
    <a
      className="workshop-entry"
      href={'/workshop/?desde=forecast&rol=' + (wall ? 'projection' : admin ? 'admin' : 'viewer')}
    >
      Taller CMPC <ArrowUpRight size={14} />
    </a>
  );
  useEffect(() => {
    const update = () => setAllScreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  useEffect(() => {
    if (!modal && app.ready && app.request && admin) setModal('activity');
  }, [app.request, app.ready, admin, modal]);
  useEffect(() => {
    if (!modal && open) {
      const esc = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setOpen(false);
      };
      window.addEventListener('keydown', esc);
      return () => window.removeEventListener('keydown', esc);
    }
  }, [modal, open]);
  if (!app.ready)
    return (
      <main className="loading">
        <Orb active />
        <h2>Lignia Forecast</h2>
        <p role="status">{app.notice || 'Conectando con la planta…'}</p>
        {link}
      </main>
    );
  const active = sim
    ? simViews
    : state.view === 'formacion'
      ? (['formacion', 'consumo', 'trampas'] as View[])
      : home;
  const plant = d?.context.plant || 'Planta simulada';
  const other = sim ? 'consumo' : 'forecast';
  const nav = (small = false) => (
    <nav
      className={small ? 'bottom-nav' : 'top-nav'}
      aria-label={small ? 'Navegación móvil' : 'Navegación principal'}
    >
      <button
        className={(!modal && !open) || (!small && !modal) ? 'active' : ''}
        onClick={() => {
          setOpen(false);
          close();
          window.scrollTo(0, 0);
        }}
      >
        <LayoutDashboard />
        Panel
      </button>
      <button
        aria-label="Bitácora"
        onClick={() => setModal('memory')}
        className={modal === 'memory' ? 'active' : ''}
      >
        <BookOpen />
        Bitácora{admin && pending > 0 && <i>{pending}</i>}
      </button>
      <button className="assistant-link" onClick={() => setOpen(true)}>
        <Orb /> Dot
      </button>
      <button
        aria-label="Avisos"
        onClick={() => setModal('inbox')}
        className={modal === 'inbox' ? 'active' : ''}
      >
        <Bell />
        Avisos{unread > 0 && <i>{unread}</i>}
      </button>
      <button onClick={() => source()} className={modal === 'library' ? 'active' : ''}>
        <Database />
        Fuentes
      </button>
    </nav>
  );
  return (
    <div
      data-version={app.version}
      className={
        'shell' + (wall ? ' wall' : '') + (state.zoom ? ' zoomed' : '') + (open ? ' mobile-dot' : '')
      }
    >
      <header className="topbar">
        <div className="container top">
          <a className="brand" href={wall ? '/?role=display' : '/'}>
            <span className="brand-symbol">
              <Leaf size={20} strokeWidth={1.75} />
            </span>
            <b>LIGNIA</b>
            <span>Forecast</span>
          </a>
          <div className="crumbs">
            {plant}
            <ChevronRight size={13} />
            {sim ? 'Línea 2' : d?.context.process}
          </div>
          <div className="head-actions">
            <button
              className={'connection' + (app.connected ? '' : ' offline')}
              onClick={() => !wall && setModal('activity')}
              aria-label="Sesiones y control de planta"
              title="Sesiones y control de planta"
            >
              {app.connected ? <Radio size={14} /> : <WifiOff size={14} />}
              <span>
                {app.connected
                  ? wall
                    ? 'Pantalla sincronizada'
                    : app.control
                      ? 'Control activo'
                      : admin
                        ? 'En línea'
                        : app.following
                          ? 'Siguiendo planta'
                          : 'Vista personal'
                  : 'Reconectando'}
              </span>
            </button>
            {wall ? (
              <>
                <button
                  className="icon-button"
                  title="Pantalla completa"
                  aria-label="Pantalla completa"
                  onClick={() =>
                    allScreen ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()
                  }
                >
                  {allScreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                </button>
                <a
                  className="icon-button"
                  title="Salir de modo planta"
                  aria-label="Salir de modo planta"
                  href="/"
                >
                  <LogOut size={18} />
                </a>
              </>
            ) : (
              <>
                <button
                  className="icon-button qr-access"
                  aria-label="Mostrar QR"
                  title="Mostrar QR"
                  onClick={() => setModal('share')}
                >
                  <QrCode size={17} />
                  <span>Conectar celular</span>
                </button>
                <button
                  className="profile"
                  onClick={() => setModal('profile')}
                  aria-label={'Cambiar perfil · ' + roles[profile.role]}
                >
                  <span className="avatar">
                    {profile.name
                      .split(' ')
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase()}
                  </span>
                  <span>
                    {profile.name}
                    <small>{roles[profile.role]}</small>
                  </span>
                  <ChevronDown size={15} />
                </button>
              </>
            )}
          </div>
        </div>
        <div className="subbar">
          <div className="container">
            {wall && state.note ? (
              <div className="shift-note">
                <Radio size={15} />
                <strong>Turno</strong>
                <span>{state.note}</span>
              </div>
            ) : (
              <span className="session-title">
                <i />
                Centro de decisiones <b>/</b> {sim ? 'Turno noche' : plant}
              </span>
            )}
            {!wall && nav()}
            <span className="data-kind">
              {sim ? 'Datos simulados' : d?.kind === 'Modelado' ? 'Estimación' : 'Datos históricos'}
            </span>
            {!wall && (
              <>
                <button className="visitors" onClick={() => setModal('activity')}>
                  <Users size={14} />
                  {app.clients.length} {app.clients.length === 1 ? 'conectado' : 'conectados'}
                </button>
                {!app.control && (
                  <button
                    className="personalize"
                    aria-label="Personalizar"
                    onClick={() => setModal('customize')}
                  >
                    <SlidersHorizontal size={15} />
                    <span>Personalizar</span>
                  </button>
                )}
                {admin ? (
                  <a className="mode" href="/?role=display" aria-label="Modo planta">
                    <Monitor size={16} />
                    <span>Modo planta</span>
                  </a>
                ) : (
                  <button
                    className="mode"
                    onClick={() => setModal('activity')}
                    aria-label="Control de planta"
                  >
                    <MonitorSmartphone size={16} />
                    <span>Control de planta</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </header>
      <main className="container layout">
        {!wall && (
          <aside className="agent-rail" aria-label="Equipo de agentes">
            <Dot
              inbox={() => {
                app.setMail(null);
                setModal('inbox');
              }}
              manage={() => setModal('activity')}
              key={app.identity}
              ref={conversation}
              app={app}
              close={() => {
                setOpen(false);
                window.scrollTo(0, 0);
              }}
              open={open}
              decision={decision}
              rule={rule}
              source={source}
            />
          </aside>
        )}
        <fieldset className="dashboard" disabled={wall} aria-label="Panel de planta">
          {!wall && (
            <nav className="tabs" aria-label="Vistas de planta">
              <div className="views">
                {active.map((v) => {
                  const Icon = icons[v];
                  return (
                    <button
                      key={v}
                      aria-label={names[v]}
                      className={v === state.view ? 'selected' : ''}
                      aria-pressed={v === state.view}
                      onClick={() => change({ view: v, table: false, zoom: false })}
                    >
                      <Icon size={15} />
                      <span className="tab-full">{names[v]}</span>
                      <span className="tab-narrow">
                        {v === 'consumo'
                          ? 'Vapor'
                          : v === 'pulse'
                            ? 'Sensores'
                            : v === 'water'
                              ? 'Agua'
                              : v === 'potencial'
                                ? 'Potencial'
                                : v === 'formacion'
                                  ? 'TPM'
                                  : names[v]}
                      </span>
                      {v === 'pulse' && <small>{state.subset.length || 48}</small>}
                    </button>
                  );
                })}
              </div>
              <button
                className="switch-view"
                aria-label={sim ? titles.consumo : 'Forecast'}
                title={sim ? 'Ver consumo de vapor en Plywood' : 'Ver el pronóstico de la línea 2'}
                onClick={() => change({ view: other, table: false, zoom: false })}
              >
                {sim ? <Sprout size={15} /> : <TrendingUp size={15} />}
                <span>{sim ? 'Plywood' : 'Forecast'}</span>
              </button>
              <button
                className="more icon-button framed"
                onClick={() => setModal('views')}
                aria-label="Más vistas"
                title="Todas las vistas"
              >
                <Ellipsis size={17} />
              </button>
            </nav>
          )}
          {!wall && state.note && (
            <div className="shift-note">
              <Radio size={16} />
              <strong>Turno</strong>
              {state.note}
            </div>
          )}
          <CanvasLead app={app} dates={() => setModal('period')} />
          {sim ? <Simulator {...dashboard} /> : <Steam {...dashboard} />}
          {!wall && (
            <footer className="page-foot">
              <span>
                {sim
                  ? 'Modelo ilustrativo · Sin conexión a equipos'
                  : 'Estudio histórico · Sin telemetría en vivo'}
              </span>
              {link}
            </footer>
          )}
        </fieldset>
        <ModelRail
          app={app}
          source={() => source()}
          decision={decision}
          open={() => setModal('share')}
          alert={() => setModal('activity')}
        />
      </main>
      {!wall && nav(true)}
      <ModalNotice value={app.notice}>
        {modal === 'profile' && (
          <Profile
            {...bindings}
            enter={() => {
              close();
              setOpen(true);
            }}
          />
        )}
        {(modal === 'share' || modal === 'chart') && <Share chart={modal === 'chart'} {...bindings} />}
        {modal === 'customize' && <Customize {...bindings} />}
        {modal === 'period' && <Period {...bindings} />}
        {modal === 'library' && <Library {...bindings} focus={paper} />}
        {modal === 'views' && <DashboardViews {...bindings} />}
        {modal === 'memory' && <Memory {...bindings} add={decision} />}
        {modal === 'record' && <RecordDecision {...bindings} close={() => setModal('memory')} />}
        {modal === 'inbox' && <Inbox {...bindings} add={() => rule()} />}
        {modal === 'rule' && (
          <NewRule
            {...bindings}
            draft={draft}
            close={() => {
              app.setMail(null);
              setModal('inbox');
            }}
          />
        )}
        {modal === 'activity' && (
          <Sessions
            {...bindings}
            close={() => {
              app.setRequest(null);
              close();
            }}
          />
        )}
      </ModalNotice>
      {!modal && (app.incoming || app.mail) && (
        <div className="toast alert" role="status">
          <Bell size={18} />
          <div>
            <b>{app.mail?.title || app.incoming?.title}</b>
            <p>{app.mail?.body || app.incoming?.message}</p>
            {!wall && (
              <button
                className="link"
                onClick={() => {
                  if (app.mail) {
                    setModal('inbox');
                    app.setMail(null);
                  } else if (app.incoming) {
                    void change({ view: 'forecast', sensor: app.incoming.sensor, scenario: 'baseline' });
                    void app.run('alert:ack', { id: app.incoming.id });
                    app.setIncoming(null);
                    setOpen(false);
                  }
                }}
              >
                {app.mail ? 'Abrir bandeja' : 'Ver pronóstico'} <ArrowRight size={14} />
              </button>
            )}
          </div>
          <button
            className="icon-button"
            aria-label="Cerrar alerta"
            onClick={() => (app.mail ? app.setMail(null) : app.setIncoming(null))}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {app.notice && !modal && !app.mail && !app.incoming && (
        <div role="status" className="toast">
          {app.notice}
          <button className="icon-button" aria-label="Cerrar mensaje" onClick={() => app.setNotice('')}>
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
