import { useState, useEffect } from 'react';
import { Maximize2, Minimize2, Monitor, MonitorSmartphone, PanelTop, ShieldCheck, Undo2 } from 'lucide-react';
import type { AppSession } from '../useLignia';
import { titles, lines } from '../plant';
import { sensors } from '../data';
import type { Line } from '../types';

// A QR connects a session to the same board. It carries no PIN, role or command.
export function MobileRemote({
  app,
  manage,
  close,
}: {
  app: AppSession;
  manage: () => void;
  close: () => void;
}) {
  const [clock, setClock] = useState(Date.now);
  const { profile, state, sharing, following, control } = app;
  const admin = profile.role === 'admin';
  const steam = state.view === 'consumo';
  const signal = state.view === 'forecast';
  const locked = sharing && !app.connected;
  const selected = state.lines.length === 3 ? 'all' : state.lines.length === 1 ? state.lines[0] : 'mixed';
  const delegate = admin ? app.clients.find((c) => c.controlUntil) : undefined;
  const expires = control || delegate?.controlUntil || 0;
  useEffect(() => {
    if (!expires) return;
    setClock(Date.now());
    const t = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(t);
  }, [expires]);
  const seconds = Math.max(0, Math.ceil((expires - clock) / 1000));
  const remaining = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  return (
    <article className="dot-remote" aria-label="Control desde el móvil">
      <h3>
        <MonitorSmartphone size={16} />
        {sharing ? 'Diriges la planta' : following ? 'Sigues la planta' : 'Vista privada'}
        {control > 0 && <time>{remaining}</time>}
      </h3>
      <p>
        {sharing
          ? 'Los cambios se verán en la pantalla compartida.'
          : 'Explora en tu móvil. La pantalla compartida conserva su vista.'}
      </p>
      {delegate && (
        <button className="remote-delegate" onClick={manage}>
          <ShieldCheck size={15} />
          Control de {delegate.name}
          <time>{remaining}</time>
        </button>
      )}
      <div className="remote-actions">
        <button className="secondary" onClick={close} aria-label="Abrir panel del móvil">
          <PanelTop size={15} />
          Ver panel
        </button>
        <button
          className="secondary"
          disabled={locked}
          aria-label={state.zoom ? 'Restaurar zoom desde el móvil' : 'Ampliar desde el móvil'}
          onClick={async () => {
            if (await app.change({ zoom: !state.zoom }, app.version))
              app.setNotice(
                (state.zoom ? 'Tamaño restaurado' : 'Vista ampliada') +
                  ' · ' +
                  (sharing ? 'Planta' : 'Solo en el móvil'),
              );
          }}
        >
          {state.zoom ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          {state.zoom ? 'Restaurar' : 'Ampliar'}
        </button>
      </div>
      <div className={'remote-filters' + (signal || steam ? ' has-signal' : '')}>
        <label>
          Vista {sharing ? 'de planta' : 'del móvil'}
          <select
            value={state.view}
            aria-label="Vista desde el móvil"
            disabled={locked}
            onChange={(e) =>
              app.change(
                { view: e.target.value as typeof state.view, zoom: false, table: false },
                app.version,
              )
            }
          >
            {Object.entries(titles).map(([k, name]) => (
              <option key={k} value={k}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {signal && (
          <label>
            Sensor
            <select
              aria-label="Sensor desde el móvil"
              value={state.sensor}
              disabled={locked}
              onChange={(e) => app.change({ sensor: e.target.value, scenario: 'baseline' }, app.version)}
            >
              {sensors.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
        )}
        {steam && (
          <label>
            Serie
            <select
              aria-label="Serie de vapor desde el móvil"
              value={selected}
              disabled={locked}
              onChange={(e) =>
                app.change(
                  {
                    lines:
                      e.target.value === 'all' ? (Object.keys(lines) as Line[]) : [e.target.value as Line],
                  },
                  app.version,
                )
              }
            >
              <option value="all">Todas</option>
              {selected === 'mixed' && (
                <option disabled value="mixed">
                  Selección
                </option>
              )}
              {Object.entries(lines).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="remote-switch">
        {admin ? (
          <button className="link" onClick={() => (app.adminPrivate ? app.directWall() : app.personalView())}>
            <Monitor size={15} />
            {app.adminPrivate ? 'Dirigir la planta' : 'Explorar en privado'}
          </button>
        ) : control ? (
          <button className="link" onClick={() => app.run('control:release')}>
            <Undo2 size={15} />
            Devolver control
          </button>
        ) : (
          <button className="link" onClick={() => app.follow(!following)}>
            {following ? 'Explorar en privado' : 'Seguir la planta'}
          </button>
        )}
        {!control && (
          <button className="link" onClick={manage}>
            <ShieldCheck size={15} />
            {admin ? 'Permisos' : 'Pedir control'}
          </button>
        )}
      </div>
    </article>
  );
}
