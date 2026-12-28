import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, Check, MessageCircle, RotateCcw, Square, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
import type { AppSession } from '../useLignia';
import type { CanvasState, Reply, Score } from '../types';
import { destination } from '../dashboardLinks';
import { followUp, loadThread, newId, saveThread, type Message } from '../turnHistory';
import { sameData, turnContext } from '../canvasContract';
import { isView, offer, studioState, initialCanvas, type Mode } from './contract';
import { Dialog } from './Surface';

type Exercise = 'late' | 'down' | undefined;
export const questions = {
  clarify: '¿Cuánto consumió la línea en junio?',
  compare: 'Compara ambas líneas en junio',
  single: 'Muestra solo la línea 2 de abril a junio',
  grain: '¿Por qué subió el vapor anoche?',
  missing: 'Muestra la línea 3 de mayo a junio',
  forecast: '¿Cuándo cruza el sensor S31 su límite?',
};
type Answer = Reply & { queueMs?: number };
type Ticket = { revision: number; boardVersion: number; contextId: string };
export function useConversation(app: AppSession, state: CanvasState, mode: Mode, revision: number) {
  const { threadScope, send } = app;
  const [thread, set] = useState(() => loadThread(threadScope));
  const [pending, setPending] = useState('');
  const [external, allowExternal] = useState(false);
  const [route, routeInfo] = useState<{ engine: string; queueMs?: number }>();
  const active = useRef(''),
    counter = useRef(Math.max(Date.now(), ...thread.messages.map((m) => m.id)));
  const ticket: Ticket = { revision, boardVersion: app.version, contextId: thread.id };
  const current = useRef(ticket);
  useLayoutEffect(() => {
    current.current = ticket;
  });
  useEffect(
    () => () => {
      active.current = '';
    },
    [],
  );
  useEffect(() => {
    saveThread(threadScope, thread.id, thread.messages);
  }, [thread, threadScope]);
  function append(m: Omit<Message, 'id'>) {
    const message = { ...m, id: ++counter.current };
    set((t) => ({ ...t, messages: [...t.messages, message].slice(-30) }));
  }
  async function ask(input: string, exercise?: Exercise) {
    const value = input.trim();
    if (!value || active.current || !app.connected || !isView(state.view) || !threadScope) return;
    const origin = destination(state);
    const selection = origin + '#' + revision;
    const text = followUp(thread.messages.at(-1), value, selection) ?? value;
    const turnId = newId(),
      context = turnContext(state, app.catalog, { ...ticket, turnId });
    active.current = turnId;
    setPending(turnId);
    append({ user: true, text: value, engine: app.profile.name });
    const expired = () => !sameData(ticket, current.current);
    const old = () =>
      append({
        text: 'La selección cambió. Descarté la respuesta anterior y conservé el panel actual.',
        target: origin,
        engine: 'Dot',
        label: 'Volver al origen',
      });
    try {
      const request = send<{ ok: boolean; reply: Answer }>('dot:ask', {
        state,
        context,
        text,
        exercise,
        privateView: true,
        metadata: offer(mode, state.view),
        local: !external || !!exercise || !app.access.online,
        history: external
          ? thread.messages
              .filter((m) => m.user || m.responseId)
              .slice(-4)
              .map((m) => m.text)
          : [],
      });
      if (exercise === 'late')
        void app.openDashboard(
          destination({ ...initialCanvas, view: state.view === 'consumo' ? 'forecast' : 'consumo' }),
        );
      const { reply } = await request;
      if (active.current !== turnId) return;
      if (expired() || !sameData(context, reply.context)) {
        old();
        return;
      }
      let target: string | undefined;
      if (reply.selection) {
        try {
          const next = studioState({ ...state, ...reply.selection });
          if (destination(next) !== origin) target = destination(next);
        } catch {
          /* The rest of the dashboard can have additional products. */
        }
      }
      routeInfo({ engine: reply.engine, queueMs: reply.queueMs });
      append({
        text: reply.text,
        engine: reply.engine,
        reason: reply.reason,
        code: reply.code,
        choices: reply.choices,
        responseId: reply.responseId,
        turnId,
        target,
        issuedFor: selection,
      });
    } catch (e) {
      if (active.current !== turnId) return;
      if (expired()) {
        old();
        return;
      }
      append({ engine: 'Dot', text: (e as Error).message, retry: text, issuedFor: selection });
    } finally {
      if (active.current === turnId) {
        active.current = '';
        setPending('');
      }
    }
  }
  async function clear() {
    if (active.current) return;
    if (await app.run('dot:clear', { contextId: thread.id })) {
      set({ id: newId(), messages: [] });
      routeInfo(undefined);
      allowExternal(false);
      return true;
    }
    return false;
  }
  async function rate(m: Message, score: Score, reason?: string) {
    if (!m.responseId || !m.turnId) return;
    const result = await app.run('dot:rate', { turnId: m.turnId, responseId: m.responseId, score, reason });
    if (result)
      set((t) => ({
        ...t,
        messages: t.messages.map((item) =>
          item.id === m.id ? { ...item, score, voteReason: reason } : item,
        ),
      }));
  }
  function stop() {
    const turnId = active.current;
    if (!turnId) return;
    active.current = '';
    setPending('');
    void app.run('dot:cancel', { turnId });
    append({ engine: 'Dot', text: 'Consulta detenida. El panel se mantiene.' });
  }
  return {
    thread,
    ask,
    stop,
    pending,
    rate,
    clear,
    selection: destination(state) + '#' + revision,
    allowExternal,
    external,
    route,
  };
}
type Chat = ReturnType<typeof useConversation>;
export function Conversation({ chat, app }: { chat: Chat; app: AppSession }) {
  const [input, write] = useState(''),
    [dialog, open] = useState<'clear' | 'api' | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const { thread, pending, ask, external } = chat;
  const [slow, wait] = useState(false);
  const disabled = !app.connected || !!pending;
  useEffect(() => {
    wait(false);
    if (pending) {
      const t = setTimeout(() => wait(true), 1400);
      return () => clearTimeout(t);
    }
  }, [pending]);
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thread.messages, pending, slow]);
  const list =
    app.state.view === 'forecast'
      ? [questions.forecast]
      : [questions.clarify, questions.compare, questions.grain];
  return (
    <aside className="talk" aria-label="Conversación con Dot">
      <div className="dot-title">
        <MessageCircle size={19} aria-hidden />
        <h2>Dot</h2>
        <span>Chat privado</span>
        <button
          title="Borrar conversación"
          aria-label="Borrar conversación"
          className="cv-icon"
          disabled={disabled || !thread.messages.length}
          onClick={() => open('clear')}
        >
          <Trash2 size={16} />
        </button>
      </div>
      <div ref={log} className="messages" role="log" aria-label="Mensajes" aria-live="polite">
        {!thread.messages.length && (
          <>
            <p>
              Hola, {app.profile.name}. Puedo ayudarte a leer{' '}
              {app.state.view === 'forecast' ? 'el pronóstico de S31.' : 'el consumo de vapor de Plywood.'}
            </p>
            <div className="caption">Prueba una consulta</div>
            {list.map((q) => (
              <button className="btn suggest" disabled={disabled} key={q} onClick={() => void ask(q)}>
                {q}
              </button>
            ))}
          </>
        )}
        {thread.messages.map((m, i) => {
          const latest = i === thread.messages.length - 1 && m.issuedFor === chat.selection;
          return m.user ? (
            <div key={m.id} className="usertext">
              {m.text}
            </div>
          ) : (
            <article key={m.id} className="utterance">
              <div className="caption">{m.engine === 'local' ? 'Dot · local' : m.engine}</div>
              <p>{m.text}</p>
              {m.reason && <p className="cv-muted">{m.reason}</p>}
              {latest &&
                m.choices?.map((c) => (
                  <button
                    className="btn cv-choice"
                    key={c.label}
                    disabled={disabled}
                    onClick={() => void ask(c.question)}
                  >
                    {c.label}
                  </button>
                ))}
              {m.target && (
                <button
                  className="btn line"
                  disabled={!app.connected}
                  onClick={() => void app.openDashboard(m.target!)}
                >
                  {m.label || 'Abrir en mi panel'}
                </button>
              )}
              {latest && m.retry && (
                <button disabled={disabled} className="btn" onClick={() => void ask(m.retry!)}>
                  <RotateCcw size={13} /> Reintentar
                </button>
              )}
              {m.responseId && (
                <div className="feedback">
                  <button
                    aria-label="Me sirvió"
                    aria-pressed={m.score === 'up'}
                    disabled={!app.connected}
                    onClick={() => void chat.rate(m, 'up')}
                  >
                    <ThumbsUp size={14} />
                  </button>
                  <button
                    aria-label="No me sirvió"
                    aria-pressed={m.score === 'down'}
                    disabled={!app.connected}
                    onClick={() => void chat.rate(m, 'down')}
                  >
                    <ThumbsDown size={14} />
                  </button>
                  {m.score && (
                    <span>
                      <Check size={12} /> Guardado
                    </span>
                  )}
                </div>
              )}
              {m.score === 'down' && (
                <select
                  className="cv-reason"
                  aria-label="Motivo de la evaluación"
                  value={m.voteReason || ''}
                  onChange={(e) => void chat.rate(m, 'down', e.target.value || undefined)}
                >
                  <option value="">Motivo opcional</option>
                  <option value="data">Cifra o fuente</option>
                  <option value="selection">Selección</option>
                  <option value="clarity">Claridad</option>
                  <option value="other">Otro</option>
                </select>
              )}
            </article>
          );
        })}
        {pending && (
          <div className="smallnote" role="status">
            {slow ? 'La consulta sigue en curso…' : 'Consultando…'}
          </div>
        )}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!disabled && input.trim()) {
            void ask(input);
            write('');
          }
        }}
      >
        <input
          aria-label="Preguntar a Dot"
          placeholder="Pregunta a Dot…"
          maxLength={1200}
          value={input}
          onChange={(e) => write(e.target.value)}
        />
        {pending ? (
          <button type="button" className="go" onClick={chat.stop} aria-label="Detener consulta">
            <Square size={16} />
          </button>
        ) : (
          <button
            className="go"
            type="submit"
            aria-label="Enviar consulta"
            disabled={disabled || !input.trim()}
          >
            <ArrowUp size={18} />
          </button>
        )}
      </form>
      <div className="cv-model">
        <span>{external && app.access.online ? 'OpenAI' : 'Motor local'}</span>
        {app.access.online && (
          <button disabled={disabled} onClick={() => (external ? chat.allowExternal(false) : open('api'))}>
            {external ? 'Usar local' : 'Usar OpenAI'}
          </button>
        )}
      </div>
      {dialog === 'clear' && (
        <Dialog title="Borrar conversación" close={() => open(null)}>
          <p>
            Se eliminarán los mensajes de este hilo en la pestaña y sus valoraciones en el servidor. Los
            acuses se conservan.
          </p>
          <div className="actions">
            <button className="btn" onClick={() => open(null)}>
              Cancelar
            </button>
            <button
              className="btn mainbutton"
              onClick={() => {
                open(null);
                void chat.clear();
              }}
            >
              Borrar hilo
            </button>
          </div>
        </Dialog>
      )}
      {dialog === 'api' && (
        <Dialog title="Usar OpenAI" close={() => open(null)}>
          <p>
            Las próximas consultas pueden enviar al proveedor la pregunta, el rol, las lecturas y hasta cuatro
            mensajes recientes. Pueden generar consumo de API. Evita incluir datos sensibles.
          </p>
          <div className="actions">
            <button className="btn" onClick={() => open(null)}>
              Cancelar
            </button>
            <button
              className="btn mainbutton"
              onClick={() => {
                open(null);
                chat.allowExternal(true);
              }}
            >
              Activar en este perfil
            </button>
          </div>
        </Dialog>
      )}
    </aside>
  );
}
