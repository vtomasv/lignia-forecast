import { useEffect, useState } from 'react';
import { ThumbsDown, ThumbsUp, X } from 'lucide-react';
import type { AppSession } from '../useLignia';
import type { Message } from '../turnHistory';
import type { Score } from '../types';

export function Waiting({ cancel }: { cancel: () => void }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="thinking turn-wait">
      <span role="status">Esperando respuesta de Dot</span>
      <span role="timer" aria-live="off">
        {seconds} s
      </span>
      <button className="link" onClick={cancel}>
        <X size={14} /> Cancelar consulta
      </button>
    </div>
  );
}

export function Rating({
  app,
  message,
  saved,
}: {
  app: AppSession;
  message: Message;
  saved: (vote: Score, reason?: string) => void;
}) {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const { score, responseId, turnId } = message;
  if (!responseId || !turnId) return null;
  async function vote(next: Score, reason?: string) {
    if (pending) return;
    setPending(true);
    try {
      await app.send('dot:rate', { responseId, turnId, score: next, reason });
      saved(next, reason);
      setNotice('Valoración guardada');
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="rating" role="group" aria-label="Valorar respuesta">
      <span role="status">{notice || (score ? 'Valoración guardada' : '¿Fue útil?')}</span>
      <button
        aria-label="Respuesta útil"
        title="Útil"
        aria-pressed={score === 'up'}
        disabled={pending || !app.connected}
        onClick={() => void vote('up')}
      >
        <ThumbsUp size={14} />
      </button>
      <button
        aria-label="Respuesta poco útil"
        title="Poco útil"
        aria-pressed={score === 'down'}
        disabled={pending || !app.connected}
        onClick={() => void vote('down')}
      >
        <ThumbsDown size={14} />
      </button>
      {score === 'down' && (
        <select
          aria-label="Motivo opcional"
          disabled={pending || !app.connected}
          value={message.voteReason ?? ''}
          onChange={(e) => void vote('down', e.target.value || undefined)}
        >
          <option value="">Motivo opcional</option>
          <option value="data">Dato incorrecto</option>
          <option value="selection">Otra selección</option>
          <option value="clarity">Falta claridad</option>
          <option value="other">Otro motivo</option>
        </select>
      )}
    </div>
  );
}
