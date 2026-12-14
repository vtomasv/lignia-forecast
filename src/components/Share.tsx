import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, ExternalLink, ArrowUpRight, RefreshCw } from 'lucide-react';
import type { CanvasState } from '../types';
import type { AppSession } from '../useLignia';
import { Modal, type DialogProps } from './Dialogs';

export function chartLink(base: string, state: CanvasState) {
  const query = new URLSearchParams({ join: '1', view: state.view });
  // Share only the filters relevant to this chart. Do not encode a private
  // heading, a shift note, a custom formula or filters from another view.
  const fields: Record<CanvasState['view'], (keyof CanvasState)[]> = {
    consumo: ['start', 'end', 'lines', 'table', 'chartType', 'showProjection', 'showTrackRecord'],
    forecast: ['sensor', 'scenario', 'history', 'horizon', 'showTrackRecord', 'showNeighbors'],
    pulse: ['pulseMode', 'subset'],
    water: ['waterTarget'],
    production: [],
    trampas: ['showRates', 'table'],
    estabilidad: ['lines', 'table'],
    potencial: ['table'],
    formacion: ['table'],
  };
  query.set('zoom', String(state.zoom));
  for (const key of fields[state.view]) {
    const value = state[key];
    if (value !== undefined) query.set(key, String(value));
  }
  return base + '/?' + query.toString();
}
export function QR({ url, size = 112 }: { url: string; size?: number }) {
  const [data, setData] = useState('');
  useEffect(() => {
    let current = true;
    setData('');
    if (!/^https?:\/\//i.test(url)) return;
    QRCode.toDataURL(url, {
      width: Math.max(400, size * 3),
      margin: 4,
      errorCorrectionLevel: 'M',
      color: { dark: '#203c30', light: '#ffffff' },
    })
      .then((d) => {
        if (current) setData(d);
      })
      .catch(() => {
        if (current) setData('');
      });
    return () => {
      current = false;
    };
  }, [url, size]);
  return data ? (
    <img src={data} alt="Código QR para conectar el móvil con Dot" width={size} height={size} />
  ) : (
    <div style={{ width: size, height: size }} />
  );
}
export function Pocket({ app, open }: { app: AppSession; open: () => void }) {
  return (
    <button className="panel pocket" onClick={open} aria-label="Conectar celular por QR">
      <QR url={app.network.preferredUrl + '/?join=1'} size={116} />
      <span>
        <strong>Dot en tu móvil</strong>
        <span>Escanea y elige tu perfil para controlar el panel.</span>
        <b>
          Ampliar QR <ArrowUpRight size={15} />
        </b>
      </span>
    </button>
  );
}
export function Share({ app, close, chart = false }: DialogProps & { chart?: boolean }) {
  const [mode, setMode] = useState(chart ? 'chart' : 'join'),
    [manual, setManual] = useState(''),
    [copied, setCopied] = useState(false);
  let base = app.network.preferredUrl;
  try {
    const url = new URL(manual);
    if (['http:', 'https:'].includes(url.protocol)) base = url.origin;
  } catch {}
  const url =
    mode === 'chart'
      ? chartLink(base, app.state)
      : base + (mode === 'display' ? '/?role=display' : '/?join=1');
  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      const input = document.querySelector<HTMLInputElement>('#share-url');
      input?.select();
      ok = document.execCommand('copy');
    }
    setCopied(ok);
  }
  return (
    <Modal title="Conecta tu móvil" close={close}>
      <p>
        En la misma red, escanea el código y elige tu perfil. Como operario puedes explorar en privado o pedir
        el control de la pantalla. Para administrar desde el móvil, usa el PIN de «Sesiones y control de
        planta» en la consola local.
      </p>
      <div className="stack">
        <div className="segmented spread">
          {[
            ['join', 'Mi Dot'],
            ['chart', 'Esta vista'],
            ['display', 'Modo planta'],
          ].map(([v, t]) => (
            <button
              key={v}
              className={mode === v ? 'selected' : ''}
              onClick={() => {
                setMode(v);
                setCopied(false);
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="qr-stage">
          <QR url={url} size={228} />
          <strong>
            {mode === 'display'
              ? 'Pantalla de solo lectura'
              : mode === 'chart'
                ? 'Copia privada de tus filtros'
                : 'Acceso personal a Dot'}
          </strong>
        </div>
        <div className="url-line">
          <input id="share-url" value={url} readOnly aria-label="Enlace de conexión" />
          <button className="icon-button" aria-label="Copiar enlace" onClick={copy}>
            {copied ? <Check size={17} /> : <Copy size={17} />}
          </button>
          <a className="icon-button" target="_blank" rel="noreferrer" href={url} aria-label="Abrir enlace">
            <ExternalLink size={17} />
          </a>
        </div>
        <details className="disclosure">
          <summary>Dirección de red y acceso por voz</summary>
          <p>
            Para el micrófono directo usa HTTPS de confianza. En una red HTTP puedes adjuntar audios o usar el
            dictado del teclado.
          </p>
          <button className="link" onClick={app.refreshNetwork}>
            <RefreshCw size={15} />
            Actualizar red
          </button>
          {app.network.urls.map((item) => (
            <button className="link" key={item.url} onClick={() => setManual(item.url)}>
              {item.name} · {item.url}
            </button>
          ))}
          <label>
            Dirección manual
            <input
              type="url"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="https://planta.ejemplo.cl"
            />
          </label>
        </details>
      </div>
    </Modal>
  );
}
