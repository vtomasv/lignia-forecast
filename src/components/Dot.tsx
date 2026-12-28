import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { Ref } from 'react';
import {
  ArrowUp,
  Blocks,
  Mic2,
  ChevronRight,
  ShieldCheck,
  ArrowUpRight,
  BellPlus,
  HelpCircle,
  Check,
  ClipboardPlus,
  Mic,
  RotateCcw,
  Settings2,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { isReadingRequest, isSkillRequest, parseSpec, skillDescription, type SkillProposal } from '../skills';
import { joining } from '../useLignia';
import {
  capabilities,
  originLabel,
  rendererIds,
  sameData,
  turnContext,
  verifiedPanel,
} from '../canvasContract';
import { destination } from '../dashboardLinks';
import { loadThread, saveThread, newId, followUp, type Message } from '../turnHistory';
import { Rating, Waiting } from './TurnControls';
import { MobileRemote } from './MobileRemote';
import { Preview } from './Steam';
import { Orb } from './Orb';
import { askAgent, getAgentStatus, subscribeAgentStatus, warmupAgent } from '../ai/agent';
import { months, nextStep, roles, roleSummary, titles, related, steamOutlook } from '../plant';
import type { AppSession } from '../useLignia';
import type { Reply, Rule } from '../types';

function preference(key: string) {
  try {
    return localStorage.getItem('dot.' + key) === '1';
  } catch {
    return false;
  }
}
function storePreference(key: string, value: boolean) {
  try {
    localStorage.setItem('dot.' + key, value ? '1' : '0');
  } catch {
    /* Only persist for this visit. */
  }
}
export type Conversation = { ask: (q: string) => void; beginSkill: () => void };
type Props = {
  ref: Ref<Conversation>;
  app: AppSession;
  rule: (draft?: Partial<Rule>) => void;
  decision: () => void;
  source: (id?: string) => void;
  close: () => void;
  open: boolean;
  manage: () => void;
  inbox: () => void;
  skills: (proposal?: SkillProposal) => void;
};

function prompts(app: AppSession) {
  const { state } = app;
  if (state.view === 'consumo')
    return [
      ...(state.lines.length > 1 ? ['Consultar consumo en ' + months[state.end].toLowerCase()] : []),
      state.lines.length === 1 ? 'Comparar ambas líneas' : 'Mostrar solo Línea 2',
      state.start === 0 ? 'Ampliar de abril a junio' : 'Ver el semestre completo',
    ];
  if (state.view === 'forecast')
    return [
      state.showNeighbors ? 'Ocultar sensores vecinos' : 'Agregar sensores vecinos',
      state.sensor !== 'S31'
        ? 'Ver el pronóstico de S31'
        : state.scenario === 'baseline'
          ? 'Comparar escenarios de S31'
          : 'Volver al escenario base',
    ];
  if (state.view === 'pulse') return ['Ver el pronóstico de S31', 'Mostrar los 48 sensores'];
  if (state.view === 'trampas') return ['Ver estabilidad tras el recambio', 'Mostrar el catastro en tabla'];
  return ['¿Qué debería revisar?', 'Ver consumo de vapor'];
}
function Team({
  app,
  ask,
  rule,
  source,
}: {
  app: AppSession;
  ask: (q: string) => void;
  rule: Props['rule'];
  source: Props['source'];
}) {
  const [active, setActive] = useState(-1);
  const s = app.state;
  const forecast = s.view === 'forecast';
  const steam = s.view === 'consumo';
  const out = steamOutlook(s, app.catalog);
  const roles = [
    {
      name: 'Vigía',
      info: 'Sigue la señal que elijas y te avisa cuando se cumple una condición.',
      label: 'Preparar aviso',
      action: () => rule(),
    },
    {
      name: 'Pronosticador',
      info: forecast
        ? 'Compara la trayectoria central y la incertidumbre del sensor.'
        : steam
          ? 'Estima el mes siguiente con los cambios del período visible.'
          : 'Explora el pronóstico simulado de la línea 2.',
      label: steam ? 'Ver proyección' : 'Ver pronóstico',
      action: () =>
        steam
          ? app.change({
              start: out ? s.start : 0,
              end: out ? s.end : 5,
              chartType: 'line',
              table: false,
              showProjection: true,
            })
          : app.change({ view: 'forecast', scenario: 'baseline' }),
    },
    {
      name: 'Diseñador',
      info: 'Ajusta el período, los sensores y el tamaño del gráfico a partir de tu pregunta.',
      label: s.zoom ? 'Restaurar tamaño' : 'Ampliar el gráfico',
      action: () => app.change({ zoom: !s.zoom }),
    },
    {
      name: 'Explicador',
      info: 'Relaciona la evidencia de tu vista con las prioridades de tu rol.',
      label: 'Explicar esta vista',
      action: () => ask('Analiza la vista y explícame qué conviene revisar'),
    },
    {
      name: 'Guardián',
      info: 'Distingue las mediciones de los supuestos y te muestra su procedencia.',
      label: 'Revisar evidencia',
      action: () => source(),
    },
  ];
  return (
    <div className="agent-team">
      <div>
        {roles.map(({ name }, i) => (
          <button
            aria-label={name}
            key={name}
            title={name}
            aria-pressed={active === i}
            onClick={() => setActive(active === i ? -1 : i)}
          >
            {name[0]}
          </button>
        ))}
        <span>{active === -1 ? '5 roles · una decisión' : roles[active].name}</span>
      </div>
      {active !== -1 && (
        <div className="team-info">
          <p>{roles[active].info}</p>
          <button className="link" onClick={roles[active].action}>
            {roles[active].label}
            <ArrowUpRight size={13} />
          </button>
        </div>
      )}
    </div>
  );
}

function Initiative({ app }: { app: AppSession }) {
  const [more, setMore] = useState(false);
  if (app.control) return null;
  return (
    <div className="initiative">
      <button className="label" aria-expanded={more} onClick={() => setMore(!more)}>
        Proactividad del vigía
        <HelpCircle size={14} />
      </button>
      {more && (
        <p>
          En baja, Dot espera tu pregunta. En media, sugiere una revisión. En alta, también ofrece vigilar la
          señal.
        </p>
      )}
      <div className="segmented spread">
        {(['low', 'medium', 'high'] as const).map((level, i) => (
          <button
            key={level}
            className={app.state.proactivity === level ? 'selected' : ''}
            aria-pressed={app.state.proactivity === level}
            onClick={() => app.change({ proactivity: level })}
          >
            {['Baja', 'Media', 'Alta'][i]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Dot({ ref, app, rule, decision, source, close, open, manage, inbox, skills }: Props) {
  const { state, profile, sharing, catalog } = app;
  const [thread] = useState(() => loadThread(app.threadScope));
  const [messages, setMessages] = useState<Message[]>(thread.messages);
  const threadId = useRef(thread.id);
  const activeTurn = useRef('');
  const revision = useRef(1);
  useEffect(() => {
    saveThread(app.threadScope, threadId.current, messages);
  }, [app.threadScope, messages]);
  const [input, setInput] = useState(''),
    [busy, setBusy] = useState(false);
  const [voice, setVoice] = useState<'idle' | 'listening' | 'processing' | 'starting'>('idle');
  const [read, setRead] = useState(() => preference('read'));
  const [local, setLocal] = useState(() => preference('local'));
  const [devModel, setDevModel] = useState(false);
  const available = import.meta.env.DEV ? devModel : app.access.localModel;
  const [designing, setDesigning] = useState(false);
  const [settings, setSettings] = useState(false),
    [help, setHelp] = useState('');
  const [ai, setAi] = useState(getAgentStatus);
  const list = useRef<HTMLDivElement>(null),
    recorder = useRef<MediaRecorder | null>(null),
    audioFile = useRef<HTMLInputElement>(null),
    composer = useRef<HTMLTextAreaElement>(null);
  const audioActive = useRef(false),
    life = useRef(0),
    timer = useRef<number | undefined>(undefined),
    next = useRef((thread.messages.at(-1)?.id ?? 0) + 1);
  const current = useRef(state);
  const currentApp = useRef(app);
  if (
    current.current !== state ||
    currentApp.current.sharing !== sharing ||
    currentApp.current.control !== app.control ||
    currentApp.current.connected !== app.connected
  )
    revision.current++;
  currentApp.current = app;
  current.current = state;
  const model = app.access.online && !local;
  const ruleFound = app.personal.decisions.find((d) => related(d, state, profile.role, catalog));
  const greeting = roleSummary(state, catalog, profile.role);
  const tasks = app.personal.inbox.filter((item) => item.task && !item.done).length;
  const unread = app.personal.inbox.filter((item) => !item.task && !item.read).length;
  const outstanding = [
    tasks ? tasks + (tasks === 1 ? ' tarea pendiente' : ' tareas pendientes') : '',
    unread ? unread + (unread === 1 ? ' mensaje nuevo' : ' mensajes nuevos') : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const currentGuidance = (item: Message) =>
    item.precedent &&
    app.personal.decisions.find((d) => d.id === item.precedent!.id && d.status === 'approved')?.guidance;
  const advice = ruleFound?.guidance || nextStep(state, profile.role);
  const risk = state.view === 'forecast' && state.sensor === 'S31';
  const baseline = risk && state.scenario === 'baseline';
  const [why, setWhy] = useState(false);
  const [dismissed, setDismissed] = useState('');
  const topic = [
    state.view,
    state.sensor,
    state.scenario,
    state.start,
    state.end,
    state.lines.join(),
    state.proactivity,
    ruleFound?.id,
  ].join('-');
  useEffect(() => subscribeAgentStatus(setAi), []);
  const activeSkill = app.skill?.entry.id;
  useEffect(() => {
    if (!app.personal.skills) return;
    setMessages((log) =>
      log.some((item) => item.privateSkill) ? log.filter((item) => !item.privateSkill) : log,
    );
  }, [activeSkill, topic]);
  useEffect(() => {
    if (import.meta.env.DEV && settings)
      fetch('/models/lignia-model.json')
        .then((r) => r.json())
        .then(() => setDevModel(true))
        .catch(() => setDevModel(false));
  }, [settings]);
  useEffect(() => {
    if (list.current) list.current.scrollTop = messages.length ? list.current.scrollHeight : 0;
  }, [messages, busy, settings, open]);
  useEffect(() => {
    const id = ++life.current;
    return () => {
      if (life.current === id) life.current++;
      audioActive.current = false;
      clearTimeout(timer.current);
      if (recorder.current?.state === 'recording') recorder.current.stop();
      window.speechSynthesis?.cancel();
    };
  }, []);
  function speak(text: string) {
    if (!window.speechSynthesis) {
      setHelp('Este navegador no ofrece lectura en voz alta.');
      return;
    }
    speechSynthesis.cancel();
    const msg = new SpeechSynthesisUtterance(text);
    msg.lang = 'es-CL';
    msg.rate = 1;
    msg.onerror = (e) => {
      if (!['interrupted', 'canceled'].includes(e.error))
        setHelp('No pudimos reproducir la voz del dispositivo.');
    };
    speechSynthesis.speak(msg);
  }
  const add = (item: Omit<Message, 'id'>) => {
    const entry = { ...item, id: next.current++ };
    setMessages((m) => [...m.slice(-29), entry]);
  };
  function cancelTurn(announce = true) {
    const turnId = activeTurn.current;
    if (!turnId) return;
    activeTurn.current = '';
    setBusy(false);
    void app.send('dot:cancel', { turnId }).catch(() => {});
    if (announce) add({ engine: 'Dot', text: 'Consulta cancelada. Conservé tu selección.' });
  }
  async function ask(q: string, fixed = false) {
    if (busy || voice !== 'idle' || !q.trim()) return;
    const text = q.trim(),
      id = life.current;
    setHelp('');
    setInput('');
    setSettings(false);
    if (
      !designing &&
      app.personal.skills &&
      /^(?:dot[, ]+)?(?:(?:abre|ver|muestra|muéstrame) )?(?:mis skills|mis habilidades|gobierno de skills)[.!?]*$/i.test(
        text,
      )
    ) {
      skills();
      return;
    }
    if (!designing && app.personal.skills && isReadingRequest(text)) {
      const reading = app.skill?.reading;
      const answer =
        reading?.text ||
        (!app.connected
          ? 'Se necesita conexión para validar tu skill.'
          : sharing
            ? 'Vuelve a tu vista personal para usar esta lectura.'
            : app.personal.skills?.enabled
              ? 'Activa una skill en Mis skills para personalizar tu lectura.'
              : 'Las skills están en pausa.');
      add({ text, engine: '', user: true, privateSkill: true });
      add({
        text: answer,
        engine: 'Skill local' + (app.skill ? ' · v' + app.skill.entry.version : ''),
        reason: reading?.matched ? reading.reason : undefined,
        source: reading?.matched && app.skill?.entry.spec.source === 'consumo' ? 'udec' : undefined,
        privateSkill: true,
      });
      if (read) speak(answer);
      return;
    }
    if (designing || isSkillRequest(text)) {
      const book = app.personal.skills;
      setDesigning(true);
      if (!book?.enabled || app.control || !model) {
        setInput(text);
        setHelp(
          !book
            ? 'Elige un perfil de operario, subgerente o administrador.'
            : app.control
              ? 'Devuelve el control de planta antes de crear tu skill.'
              : !book.enabled
                ? 'Administración pausó las skills.'
                : app.access.online
                  ? 'Activa OpenAI en Opciones de Dot o usa el editor de skills.'
                  : 'La creación por voz requiere OpenAI. Puedes usar el editor manual.',
        );
        return;
      }
      setBusy(true);
      try {
        const focus =
          state.view === 'consumo' ? state.lines[0] : state.view === 'forecast' ? state.sensor : null;
        const { proposal } = await app.send<{ ok: boolean; proposal: SkillProposal }>('skill:propose', {
          text,
          focus,
          epoch: book.epoch,
        });
        if (id !== life.current) return;
        if (
          !parseSpec(proposal?.spec) ||
          !currentApp.current.connected ||
          currentApp.current.personal.skills?.epoch !== proposal.epoch ||
          currentApp.current.control
        )
          throw new Error('La política o sesión cambió. Vuelve a pedir la skill.');
        const summary =
          'Preparé un borrador. ' +
          skillDescription(proposal.spec) +
          '. Revisa y confirma antes de activarlo.';
        add({ text, engine: '', user: true, privateSkill: true });
        add({ text: summary, engine: 'OpenAI · Borrador', privateSkill: true });
        setDesigning(false);
        skills(proposal);
        if (read) speak(summary);
      } catch (error) {
        if (id === life.current) {
          setInput(text);
          setHelp((error as Error).message);
        }
      } finally {
        if (id === life.current) setBusy(false);
      }
      return;
    }
    const turnId = newId();
    activeTurn.current = turnId;
    const context = turnContext(state, catalog, {
      turnId,
      contextId: threadId.current,
      revision: revision.current,
      boardVersion: app.version,
    });
    const follow = followUp(messages.at(-1), text, context.selection);
    const label = originLabel(state);
    const currentTurn = () => life.current === id && activeTurn.current === turnId;
    const stale = () =>
      current.current !== state ||
      !currentApp.current.connected ||
      currentApp.current.sharing !== sharing ||
      revision.current !== context.revision ||
      (sharing && currentApp.current.version !== context.boardVersion);
    setBusy(true);
    add({ text, engine: '', user: true, issuedFor: context.selection });
    try {
      const history = messages
        .filter((m) => !m.privateSkill && !m.draft && !m.decision && m.issuedFor === context.selection)
        .slice(-4)
        .map((m) => (m.user ? 'Usuario: ' : 'Dot: ') + m.text);
      const { reply } = await app.send<{ ok: boolean; reply: Reply & { unknown?: boolean } }>('dot:ask', {
        text: follow || text,
        state,
        context,
        metadata: capabilities(),
        privateView: app.adminPrivate,
        local: local || fixed || !!follow,
        history,
      });
      if (!currentTurn()) return;
      if (!sameData(reply.context, context)) {
        add({ engine: 'Dot', text: 'La respuesta corresponde a otro turno. Repite la consulta.' });
        return;
      }
      if (reply.unknown && ai.state === 'ready' && !reply.code && !stale()) {
        const intent = await askAgent(text, state);
        if (intent.engine === 'transformers' && intent.intent !== 'unknown') Object.assign(reply, intent);
      }
      if (!currentTurn()) return;
      if (stale()) {
        add({
          label,
          target: destination(state),
          engine: 'Vista anterior',
          text: 'La vista cambió durante la consulta. Vuelve al origen para repetirla.',
        });
        return;
      }
      const target = { ...state, ...(reply.selection || reply.patch) };
      const panel = reply.panel && verifiedPanel(reply.panel, target, catalog, rendererIds, turnId);
      if (
        reply.panel &&
        (!panel || (reply.patch && destination({ ...state, ...reply.patch }) !== panel.target))
      ) {
        add({ label, engine: 'Dot', text: 'No pude verificar los datos del panel. Conservé tu selección.' });
        return;
      }
      if (reply.patch && !(await app.change(reply.patch, context.boardVersion))) {
        if (currentTurn())
          add({ label, engine: 'Dot', text: 'La vista cambió. Repite el pedido con la selección actual.' });
        return;
      }
      if (!currentTurn()) return;
      add({
        ...reply,
        panel: undefined,
        context: undefined,
        turnId,
        issuedFor: context.selection,
        changed: !!reply.patch,
        label:
          panel?.title ||
          (reply.code && reply.source === 'udec' && !reply.reason
            ? 'Plywood · Histórico mensual'
            : reply.code === 'OUT_OF_CATALOG' && !reply.source
              ? 'Forecast · Simulación'
              : originLabel(target)),
        target: panel?.target,
        retry:
          ['UNAVAILABLE', 'TIMEOUT', 'INVALID_RESPONSE'].includes(reply.code ?? '') &&
          !reply.patch &&
          !reply.draft &&
          !reply.decision
            ? text
            : undefined,
      });
      if (read) speak(reply.text + (reply.precedent ? ' Pauta aprobada. ' + reply.precedent.guidance : ''));
    } catch (error) {
      if (currentTurn()) add({ label, text: (error as Error).message, engine: 'Sin respuesta' });
    } finally {
      if (currentTurn()) {
        activeTurn.current = '';
        setBusy(false);
      }
    }
  }
  function beginSkill() {
    if (busy || voice !== 'idle') return;
    setSettings(false);
    setDesigning(true);
    setHelp('');
    if (!input) void listen();
    else composer.current?.focus();
  }
  useImperativeHandle(ref, () => ({ ask, beginSkill }));
  async function transcribe(blob: Blob) {
    if (blob.size === 0 || blob.size > 6 * 1024 * 1024) {
      setVoice('idle');
      setHelp('Elige un audio de hasta 6 MB.');
      return;
    }
    setVoice('processing');
    try {
      const response = await fetch('/api/dot/voice', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + app.voice.current },
        body: blob,
        signal: AbortSignal.timeout(30000),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setInput(result.text);
      setHelp('Revisa el dictado y pulsa enviar.');
      composer.current?.focus();
    } catch (error) {
      setHelp((error as Error).message || 'Revisa la conexión y repite el dictado.');
    } finally {
      setVoice('idle');
    }
  }
  useEffect(() => {
    if (open || !matchMedia('(max-width:980px)').matches) return;
    audioActive.current = false;
    if (recorder.current?.state === 'recording') recorder.current.stop();
  }, [open]);
  async function listen() {
    setHelp('');
    if (voice === 'listening') {
      recorder.current?.stop();
      clearTimeout(timer.current);
      return;
    }
    if (!model) {
      setHelp('Activa OpenAI en las opciones de Dot o usa el dictado del teclado.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      composer.current?.focus();
      setHelp(
        'Usa el micrófono del teclado o adjunta una nota de voz para transcribirla en OpenAI. Para grabar aquí necesitas HTTPS de confianza o localhost.',
      );
      return;
    }
    setVoice('starting');
    window.speechSynthesis?.cancel();
    let stream: MediaStream | undefined;
    const id = life.current;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (
        life.current !== id ||
        (!document.querySelector('.dot-panel.open') && matchMedia('(max-width:980px)').matches)
      ) {
        setVoice('idle');
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const capture = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.current = capture;
      capture.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      capture.onstop = () => {
        clearTimeout(timer.current);
        stream?.getTracks().forEach((t) => t.stop());
        if (audioActive.current && life.current === id)
          void transcribe(new Blob(chunks, { type: capture.mimeType || chunks[0]?.type || 'audio/webm' }));
        else setVoice('idle');
      };
      audioActive.current = true;
      capture.start();
      setVoice('listening');
      timer.current = window.setTimeout(() => {
        if (capture.state === 'recording') capture.stop();
      }, 30000);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      setVoice('idle');
      setHelp('Revisa el permiso del micrófono. También puedes adjuntar un audio o escribir.');
    }
  }
  const header = (
    <>
      <span className="dot-mark">
        <Orb active={busy || voice !== 'idle'} />
      </span>
      <div>
        <h2>Dot</h2>
        <span>Tu equipo de agentes</span>
      </div>
    </>
  );
  return (
    <section className={'panel dot-panel' + (open ? ' open' : '')} aria-label="Asistente Dot">
      <div className="dot-head">
        {header}
        <button
          className={'icon-button ' + (read ? 'enabled' : '')}
          aria-pressed={read}
          aria-label={read ? 'Desactivar lectura' : 'Activar lectura en voz alta'}
          title="Leer respuestas en voz alta"
          onClick={() => {
            setRead(!read);
            storePreference('read', !read);
            if (!read)
              speak(
                messages.filter((m) => !m.user).at(-1)?.text ||
                  greeting +
                    (state.proactivity === 'low' ? '' : ' ' + advice) +
                    (outstanding ? ' ' + outstanding : ''),
              );
            else window.speechSynthesis?.cancel();
          }}
        >
          {read ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>
        <button
          className="icon-button"
          aria-expanded={settings}
          aria-label="Opciones de Dot"
          onClick={() => setSettings(!settings)}
        >
          <Settings2 size={17} />
        </button>
        <button className="icon-button mobile" aria-label="Volver al panel" onClick={close}>
          <X size={20} />
        </button>
      </div>
      <div className="dot-context">
        <span className={sharing ? 'scope on' : app.following ? 'scope following' : 'scope'}>
          {sharing ? 'Control de planta' : app.following ? 'Siguiendo planta' : 'Vista personal'}
        </span>
        {joining && profile.role !== 'viewer' && messages.length > 0 && !settings ? (
          <button className="link remote-jump" onClick={() => list.current?.scrollTo({ top: 0 })}>
            Ver controles
          </button>
        ) : (
          <span>{titles[state.view]}</span>
        )}
      </div>
      {app.personal.skills && (
        <div className="skill-shortcuts">
          <button
            className="skill-launch"
            disabled={busy || voice !== 'idle'}
            onClick={() => skills()}
            aria-label={profile.role === 'admin' ? 'Gobierno de skills' : 'Mis skills'}
          >
            {profile.role === 'admin' ? <ShieldCheck size={17} /> : <Blocks size={16} />}
            <span>{profile.role === 'admin' ? 'Gobierno de skills' : 'Mis skills'}</span>
            <small>
              {!app.connected
                ? 'Sin red'
                : !app.personal.skills.enabled
                  ? 'En pausa'
                  : profile.role === 'admin'
                    ? app.personal.skills.entries.filter((e) => e.stage === 'pending').length + ' por revisar'
                    : app.skill
                      ? '1 activa'
                      : app.control
                        ? 'En control'
                        : 'Personalizar'}
            </small>
            <ChevronRight size={14} />
          </button>
          {app.personal.skills.enabled && model && !app.control && (
            <button
              className="skill-voice"
              disabled={busy || voice !== 'idle' || !app.connected || designing}
              onClick={beginSkill}
              aria-label="Crear skill con la voz"
              title="Crear una skill con la voz"
            >
              <Mic2 size={16} />
              <span>Crear</span>
            </button>
          )}
        </div>
      )}
      {settings ? (
        <div className="dot-settings">
          <h3>Preferencias de Dot</h3>
          <label className="check">
            <input
              type="checkbox"
              disabled={!app.access.online}
              checked={model}
              onChange={(e) => {
                setLocal(!e.target.checked);
                storePreference('local', !e.target.checked);
              }}
            />{' '}
            Usar OpenAI
          </label>
          <p>
            {app.access.online
              ? 'Al enviar una pregunta se comparten el texto, hasta cuatro mensajes recientes y los datos de la selección. La voz se transcribe en OpenAI.'
              : 'Falta la clave de OpenAI en el servidor. Puedes usar los comandos locales.'}
          </p>
          <button
            className="secondary"
            disabled={!available || ai.state === 'ready' || ai.state === 'loading'}
            onClick={() => void warmupAgent()}
          >
            {ai.state === 'ready'
              ? 'Modelo local activo'
              : ai.state === 'loading'
                ? 'Cargando…'
                : 'Activar IA del navegador'}
          </button>
          <p>
            {!available
              ? 'Modelo local opcional. Se prepara en el servidor con npm run prepare:ai.'
              : ai.state === 'idle'
                ? 'Interpretación semántica local para el simulador.'
                : ai.message}
          </p>
          <button
            className="link"
            onClick={() => {
              cancelTurn(false);
              void app.run('dot:clear', { contextId: threadId.current });
              threadId.current = newId();
              setMessages([]);
              setSettings(false);
              setHelp('');
              window.speechSynthesis?.cancel();
            }}
          >
            <RotateCcw size={15} />
            Borrar conversación
          </button>
        </div>
      ) : (
        <>
          <div className="dot-dialog" ref={list} role="log" aria-label="Conversación con Dot">
            {joining && profile.role !== 'viewer' && <MobileRemote app={app} manage={manage} close={close} />}
            <Team app={app} ask={ask} rule={rule} source={source} />
            {app.skill && (
              <article className="skill-dot">
                <h3>
                  <span>{app.skill.entry.spec.name}</span>
                  <small>v{app.skill.entry.version} · Personal</small>
                </h3>
                <p>{app.skill.reading.text}</p>
                {app.skill.reading.matched && <small>{app.skill.reading.reason}</small>}
                <button className="link" onClick={() => ask('Mi lectura')}>
                  Mi lectura <ArrowUpRight size={13} />
                </button>
              </article>
            )}
            <article className="brief">
              <h3>
                <span className="agent-name">Vigía</span>
                <span className="role-summary">
                  {profile.role === 'manager'
                    ? 'Resumen ejecutivo'
                    : profile.role === 'operator'
                      ? 'Prioridad del turno'
                      : profile.role === 'admin'
                        ? 'Resumen de planta'
                        : 'Tu resumen'}
                </span>
              </h3>
              <p className={'personal-summary' + (baseline ? ' mobile-fact' : '')}>{greeting}</p>
              {baseline && (
                <p className="drift-summary">
                  Detecté una deriva sostenida en S31 desde las 14:20. El resto de la línea permanece estable.
                </p>
              )}
              {state.proactivity !== 'low' && (
                <p className={ruleFound ? 'expert-advice' : 'advice'}>
                  {ruleFound && <b>Pauta revisada · </b>}
                  {advice}
                </p>
              )}
              {outstanding && (
                <button className="link" onClick={inbox}>
                  <ClipboardPlus size={15} />
                  {outstanding}
                </button>
              )}
              {state.proactivity === 'high' && (
                <button className="link" onClick={() => rule()}>
                  <BellPlus size={15} />
                  Vigilar esta señal
                </button>
              )}
            </article>
            {risk && (
              <article className="agent-note">
                <h3>Explicador</h3>
                <p>
                  {baseline
                    ? 'El pronóstico de las 20:00 sobreestimó la subida en 3,7 puntos. El cruce podría ocurrir más tarde de lo previsto.'
                    : 'Las alternativas suponen que se detiene la deriva. Intervenir ahora deja 1,7 puntos más de margen que esperar hasta la 01:00.'}
                </p>
              </article>
            )}
            {state.proactivity !== 'low' && dismissed !== topic && !messages.length && (
              <article className="agent-note proposal">
                <h3>
                  Vigía · Sugerencia
                  <button
                    className="icon-button"
                    aria-label="Descartar sugerencia"
                    onClick={() => setDismissed(topic)}
                  >
                    <X size={13} />
                  </button>
                </h3>
                <p>
                  {baseline
                    ? '¿Comparamos intervenir ahora con esperar hasta la 01:00?'
                    : risk
                      ? 'Revisa cómo cambia el margen al elegir otro escenario.'
                      : state.view === 'consumo'
                        ? 'Compara el último mes con el escenario de tendencia.'
                        : '¿Qué evidencia respalda esta lectura?'}
                </p>
                <div>
                  <button
                    className="link"
                    onClick={() =>
                      risk
                        ? app.change({ scenario: state.scenario === 'now' ? 'later' : 'now' })
                        : state.view === 'consumo'
                          ? ask('Explica la proyección del mes siguiente')
                          : source()
                    }
                  >
                    {baseline
                      ? 'Ver escenarios'
                      : risk
                        ? 'Cambiar escenario'
                        : state.view === 'consumo'
                          ? 'Explicar proyección'
                          : 'Ver evidencia'}
                    <ArrowUpRight size={13} />
                  </button>
                  <button className="why" aria-expanded={why} onClick={() => setWhy(!why)}>
                    ¿Por qué?
                  </button>
                </div>
                {why && (
                  <p>
                    {risk
                      ? 'La trayectoria base alcanza 85 a la 01:50. La prueba permite comparar el margen antes de elegir.'
                      : nextStep(state, profile.role)}
                  </p>
                )}
              </article>
            )}
            {!messages.length && <Initiative app={app} />}
            {!messages.length && (
              <div className="mobile-tools">
                <Preview app={app} close={close} />
                <div>
                  <button onClick={manage}>
                    <Settings2 size={16} />
                    {profile.role === 'admin'
                      ? 'Gestionar planta'
                      : app.control
                        ? 'Control activo'
                        : 'Solicitar control'}
                  </button>
                  <button onClick={decision}>
                    <ClipboardPlus size={16} />
                    Registrar decisión
                  </button>
                </div>
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={'bubble' + (m.user ? ' mine' : '')}>
                {m.label && <div className="turn-origin">{m.label}</div>}
                <p>{m.text}</p>
                {m.choices?.length && messages.at(-1) === m && m.issuedFor === destination(state) ? (
                  <div className="turn-options" role="group" aria-label="Precisar consulta">
                    {m.choices.map((choice) => (
                      <button
                        disabled={busy || !app.connected}
                        key={choice.label}
                        onClick={() => void ask(choice.question, true)}
                      >
                        {choice.label}
                      </button>
                    ))}
                  </div>
                ) : null}
                {m.retry && messages.at(-1) === m && m.issuedFor === destination(state) && (
                  <button
                    className="link"
                    disabled={busy || !app.connected}
                    onClick={() => void ask(m.retry!)}
                  >
                    <RotateCcw size={13} /> Reintentar lectura
                  </button>
                )}
                {m.target && (!m.changed || m.target !== destination(state)) && (
                  <button
                    className="link turn-target"
                    disabled={!app.connected || !!app.control}
                    onClick={async () => {
                      if (await app.openDashboard(m.target!)) close();
                    }}
                  >
                    {m.engine === 'Vista anterior' ? 'Volver al origen' : 'Abrir en mi panel'}{' '}
                    <ArrowUpRight size={14} />
                  </button>
                )}
                {m.changed && (!m.target || m.target === destination(state)) && (
                  <button
                    className="changed"
                    onClick={() => {
                      close();
                      if (m.patch?.showNeighbors)
                        requestAnimationFrame(() =>
                          document.querySelector('.neighbor-panel')?.scrollIntoView({ block: 'nearest' }),
                        );
                    }}
                  >
                    <Check size={14} />
                    {sharing ? 'Pantalla actualizada' : 'Vista actualizada'}
                    <ArrowUpRight size={13} />
                  </button>
                )}
                {currentGuidance(m) && (
                  <p className="precedent">
                    <b>Pauta aprobada · </b>
                    {currentGuidance(m)}
                  </p>
                )}
                {m.draft && (
                  <button className="link" onClick={() => rule(m.draft)}>
                    <BellPlus size={15} />
                    Revisar aviso
                  </button>
                )}
                {m.decision && (
                  <button className="link" onClick={decision}>
                    <ClipboardPlus size={16} />
                    Registrar decisión
                  </button>
                )}
                {m.reason && <small className="turn-reason">{m.reason}</small>}
                <Rating
                  app={app}
                  message={m}
                  saved={(score, voteReason) =>
                    setMessages((log) =>
                      log.map((item) => (item.id === m.id ? { ...item, score, voteReason } : item)),
                    )
                  }
                />
                {!m.user && (
                  <footer>
                    {m.engine}
                    {m.source && <button onClick={() => source(m.source!)}>Fuente</button>}
                    <button aria-label="Leer respuesta" onClick={() => speak(m.text)}>
                      <Volume2 size={14} />
                    </button>
                  </footer>
                )}
              </div>
            ))}
            {busy &&
              (activeTurn.current ? (
                <Waiting cancel={() => cancelTurn()} />
              ) : (
                <div className="thinking" role="status">
                  Preparando el borrador…
                </div>
              ))}
          </div>
          {!messages.length && !designing && (
            <div className="suggestions">
              {prompts(app).map((q) => (
                <button key={q} onClick={() => ask(q, true)}>
                  {q}
                  <ArrowUpRight size={15} />
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <div className="composer">
        {designing && (
          <div className="skill-prompt">
            <div>
              <b>Crear skill con Dot</b>
              <button
                type="button"
                className="icon-button"
                disabled={busy || voice !== 'idle'}
                aria-label="Cancelar creación de skill"
                onClick={() => {
                  setDesigning(false);
                  setInput('');
                  setHelp('');
                }}
              >
                <X size={14} />
              </button>
            </div>
            {!help && voice === 'idle' && (
              <span>
                {busy
                  ? 'Preparando una propuesta con OpenAI…'
                  : state.view === 'forecast'
                    ? '«Si ' + state.sensor + ' supera 80 puntos, resalta el último valor».'
                    : '«Si Línea 2 supera 1.100, destaca los dos últimos meses».'}
              </span>
            )}
          </div>
        )}
        {help && (
          <div className="voice-help" role="status">
            {help}
            {model && !input && voice === 'idle' && !busy && (
              <button className="link" onClick={() => audioFile.current?.click()}>
                Adjuntar audio
              </button>
            )}
          </div>
        )}
        {voice === 'listening' && (
          <div className="voice-help">
            Grabando hasta 30 s · Toca detener para transcribir en OpenAI.{' '}
            <button
              className="link"
              onClick={() => {
                audioActive.current = false;
                recorder.current?.stop();
              }}
            >
              Cancelar
            </button>
          </div>
        )}
        <input
          type="file"
          hidden
          ref={audioFile}
          aria-label="Adjuntar nota de voz"
          accept="audio/*"
          capture="user"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void transcribe(file);
            e.target.value = '';
          }}
        />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(input);
          }}
        >
          <textarea
            ref={composer}
            rows={input.length > 35 ? 3 : 1}
            maxLength={1200}
            disabled={voice !== 'idle' || busy}
            placeholder={
              voice === 'listening'
                ? 'Escuchando…'
                : voice === 'processing'
                  ? 'Transcribiendo…'
                  : designing
                    ? 'Describe tu skill…'
                    : 'Pregúntale a Dot…'
            }
            aria-label="Mensaje para Dot"
            value={input}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void ask(input);
              }
            }}
            onChange={(e) => setInput(e.target.value)}
          />
          <button
            type="button"
            className={'icon-button mic ' + (voice === 'listening' ? 'listening' : '')}
            onClick={listen}
            disabled={busy || ['processing', 'starting'].includes(voice)}
            title="Dictar con OpenAI"
            aria-label={voice === 'listening' ? 'Detener y transcribir' : 'Hablar con Dot'}
          >
            {voice === 'listening' ? <Square size={16} /> : <Mic size={19} />}
          </button>
          <button
            className="send"
            type="submit"
            aria-label="Enviar a Dot"
            title={designing ? 'Generar borrador de skill' : 'Enviar a Dot'}
            disabled={busy || !input.trim() || voice !== 'idle'}
          >
            <ArrowUp size={19} />
          </button>
        </form>
        <div className="composer-bottom">
          <span>
            {model ? 'OpenAI' : 'Modo local'} · {roles[profile.role]}
          </span>
          <button onClick={() => rule()}>
            <BellPlus size={14} />
            Crear aviso
          </button>
        </div>
      </div>
    </section>
  );
}
