import { useState } from 'react';
import type { PointerEvent } from 'react';
import { ArrowUpRight, Check, MoveRight } from 'lucide-react';
import { clamp, polyline, usePlotSize, Pivot } from './Plot';
import { current, exact, num, sensors, series } from '../data';
import type { CanvasState } from '../types';

export function Sparkline({
  sensor,
  highlight = false,
  commonScale = false,
}: {
  sensor: string;
  highlight?: boolean;
  commonScale?: boolean;
}) {
  const data = series(sensor, 12);
  const lo = commonScale ? 65 : Math.min(...data.map((p) => p.value)) - 1;
  const hi = commonScale ? 95 : Math.max(...data.map((p) => p.value)) + 1;
  const points = data
    .map((p, i) => `${(i / (data.length - 1)) * 240},${58 - ((p.value - lo) / (hi - lo)) * 52}`)
    .join(' ');
  return (
    <svg
      viewBox="0 0 240 64"
      preserveAspectRatio={commonScale ? 'none' : 'xMidYMid meet'}
      className="sparkline"
      aria-label={`${sensor}, ${sensor === 'S31' ? 'deriva sostenida' : 'estable'}, últimas 12 horas`}
      role="img"
    >
      <polyline
        points={points}
        fill="none"
        stroke={highlight ? 'var(--orange)' : 'var(--history)'}
        strokeWidth={highlight ? 2.4 : 1.6}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function PulseView({
  state,
  onChange,
  wall = false,
}: {
  state: CanvasState;
  onChange: (p: Partial<CanvasState>) => void;
  wall?: boolean;
}) {
  return (
    <div className="pulse-panel">
      <div className="section-heading">
        <div>
          <h3>
            {state.subset.length
              ? 'Selección de ' + state.subset.length + ' señales'
              : '48 señales de planta'}
          </h3>
          <p>Historial simulado en una escala común.</p>
        </div>
        <div className="segmented">
          <button
            className={state.pulseMode === 'neutral' ? 'active' : ''}
            onClick={() => onChange({ pulseMode: 'neutral' })}
          >
            Sin acento
          </button>
          <button
            className={state.pulseMode === 'anomaly' ? 'active' : ''}
            onClick={() => onChange({ pulseMode: 'anomaly' })}
          >
            Resaltar deriva
          </button>
        </div>
      </div>
      <div className={'sensor-grid' + (state.subset.length && state.subset.length <= 8 ? ' filtered' : '')}>
        {(state.subset.length ? state.subset : sensors).map((s) => (
          <button
            key={s}
            className={`sensor-tile ${s === 'S31' && state.pulseMode === 'anomaly' ? 'anomaly' : ''}`}
            onClick={() => onChange({ sensor: s, view: 'forecast', scenario: 'baseline' })}
          >
            <div>
              <b>{s}</b>
              <span>
                {s === 'S31' && state.pulseMode === 'anomaly' ? (
                  <>
                    <ArrowUpRight size={12} /> Deriva
                  </>
                ) : (
                  num(current(s))
                )}
              </span>
            </div>
            <Sparkline sensor={s} highlight={s === 'S31' && state.pulseMode === 'anomaly'} commonScale />
          </button>
        ))}
      </div>
      <div className="insight-strip">
        {state.pulseMode === 'anomaly' && (!state.subset.length || state.subset.includes('S31')) && (
          <span className="risk-dot" />
        )}
        <b>
          {state.pulseMode === 'anomaly'
            ? state.subset.length && !state.subset.includes('S31')
              ? 'La selección permanece estable.'
              : 'S31 se desvía desde las 14:20.'
            : '¿Puedes encontrar el sensor distinto?'}
        </b>
        {!wall && (
          <span>
            {state.pulseMode === 'anomaly'
              ? 'Selecciona una señal para ver su pronóstico.'
              : 'Activa el acento y observa cómo cambia la velocidad de lectura.'}
          </span>
        )}
      </div>
    </div>
  );
}
export function WaterView({
  state,
  onChange,
  wall = false,
}: {
  state: CanvasState;
  onChange: (p: Partial<CanvasState>) => void;
  wall?: boolean;
}) {
  const { ref, width: W, height: H } = usePlotSize();
  const [drag, setDrag] = useState<number | null>(null);
  const target = drag ?? state.waterTarget;
  const left = W < 450 ? 29 : 39,
    right = W < 450 ? 20 : 31,
    end = H - 35,
    top = 34;
  const x = (year: number) => left + ((year - 2022) * (W - left - right)) / 8;
  const y = (v: number) => end - ((v - 68) * (end - top)) / 32;
  const amount = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return clamp(
      Math.round(10 * (68 + ((end - ((e.clientY - rect.top) * H) / rect.height) * 32) / (end - top))) / 10,
      70,
      82,
    );
  };
  const projection = (goal: number) =>
    polyline([0, 0.29, 0.57, 0.8, 1].map((share, i) => [x(2026 + i), y(82.5 + (goal - 82.5) * share)]));
  return (
    <div className="water-panel">
      <div className="section-heading">
        <div className="mini-key">
          <span>
            <i className="mark history" />
            Historia
          </span>
          <span>
            <i className="mark future" />
            Escenario
          </span>
          {target !== 75 && (
            <span>
              <i className="mark alt" />
              Meta original
            </span>
          )}
        </div>
        <span className="tag green">70 % de avance hacia la meta original</span>
      </div>
      <div className="water-chart" ref={ref}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Agua por tonelada. Hoy 82,5. Meta seleccionada ${exact(target)} en 2030. Trayectoria simulada.`}
          onPointerDown={(e) => {
            if (wall || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setDrag(amount(e));
          }}
          onPointerMove={(e) => {
            if (!wall && e.currentTarget.hasPointerCapture(e.pointerId)) setDrag(amount(e));
          }}
          onPointerUp={(e) => {
            if (!wall && e.currentTarget.hasPointerCapture(e.pointerId)) {
              setDrag(null);
              onChange({ waterTarget: amount(e) });
            }
          }}
          onPointerCancel={() => setDrag(null)}
        >
          {[70, 75, 80, 85, 90, 95, 100].map((v) => (
            <g className="grid" key={v}>
              <line x1={left} x2={W - right} y1={y(v)} y2={y(v)} />
              <text className="axis-text" x={left - 9} y={y(v) + 4} textAnchor="end">
                {v}
              </text>
            </g>
          ))}
          <Pivot x={x(2026)} y={top - 7} label="Hoy" wide={45} end={end + 4} />
          <path
            className="observed-line"
            d={polyline([100, 95.2, 90.4, 85.7, 82.5].map((v, i) => [x(2022 + i), y(v)]))}
          />
          {target !== 75 && <path d={projection(75)} className="alternative-line" />}
          <path className="forecast-line" d={projection(target)} />
          <line x1={left} x2={W - right} y1={y(target)} y2={y(target)} className="limit-line" />
          <circle cx={x(2026)} cy={y(82.5)} r={5} className="current-point" />
          <text className="chart-note halo" x={x(2026) + 9} y={y(82.5) - 12}>
            82,5
          </text>
          <circle cx={x(2030)} cy={y(target)} r={12} fill="var(--risk-wash)" />
          <circle cx={x(2030)} cy={y(target)} r={6.5} className="risk-point" />
          <text className="chart-note risk-text halo" x={left + 4} y={y(target) - 8}>
            Meta {exact(target)}
          </text>
          {['Base', '2024', '2026', '2028', '2030'].map((label, i) => (
            <text key={label} className="axis-text" textAnchor="middle" x={x(2022 + i * 2)} y={H - 10}>
              {label}
            </text>
          ))}
        </svg>
      </div>
      {!wall && (
        <label className="target-slider">
          <span>
            Arrastra la meta de agua por tonelada{' '}
            <b>
              {exact(target)} · −{exact(100 - target)} %
            </b>
          </span>
          <input
            aria-label="Meta de agua por tonelada"
            type="range"
            min="70"
            max="82"
            step="0.1"
            value={target}
            onChange={(e) => onChange({ waterTarget: Number(e.target.value) })}
          />
          <span className="slider-labels">
            <span>Más ambiciosa · 70</span>
            <span>Menor esfuerzo · 82</span>
          </span>
        </label>
      )}
      <div className="levers">
        {[
          ['01', 'Recircular agua de proceso', '−3,2 pts', 'Costo bajo'],
          ['02', 'Detectar fugas en línea 2', '−2,5 pts', 'Costo medio'],
          ['03', 'Optimizar lavado de pulpa', '−1,8 pts', 'Costo medio'],
        ].map(([n, t, v, c]) => (
          <div className="lever" key={n}>
            <small>{n}</small>
            <div>
              <b>{t}</b>
              <span>{c} · efecto ilustrativo ±0,8 pts</span>
            </div>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <p className="muted small">
        Trayectorias y palancas simuladas. El objetivo no representa un compromiso operativo real.
      </p>
    </div>
  );
}
export function ProductionView() {
  return (
    <div className="production-panel">
      <div className="section-heading">
        <div>
          <h3>Disponibilidad por equipo</h3>
          <p>Seis horas de operación en la misma escala.</p>
        </div>
        <span className="tag orange">40 min de detención</span>
      </div>
      <div className="equipment-grid">
        {['Bomba 1', 'Bomba 2', 'Bomba 3', 'Secador'].map((t, i) => (
          <div key={t} className={`equipment ${i === 2 ? 'equipment-risk' : ''}`}>
            <div>
              <b>{t}</b>
              <span>{i === 2 ? '03:10–03:50' : 'Sin interrupciones'}</span>
            </div>
            <svg
              viewBox="0 0 300 80"
              role="img"
              aria-label={i === 2 ? 'Detención simulada de bomba 3 durante 40 minutos' : 'Equipo estable'}
            >
              <line x1="5" x2="295" y1="57" y2="57" stroke="var(--grid)" />
              {i === 2 && (
                <rect x={5 + (290 * 190) / 360} y={6} width={(290 * 40) / 360} height={51} fill="#f9e9d8" />
              )}
              <path
                d="M5,10H295"
                fill="none"
                stroke="var(--secondary)"
                strokeWidth="2"
                strokeDasharray={i === 2 ? '152.9 32.3 104.8' : undefined}
              />
              {i === 2 && (
                <path
                  d={`M${5 + (290 * 190) / 360},10V57H${5 + (290 * 230) / 360}V10`}
                  fill="none"
                  stroke="var(--orange)"
                  strokeWidth="2.5"
                />
              )}
              {['00:00', '02:00', '04:00', '06:00'].map((t, j) => (
                <text
                  key={t}
                  x={5 + (290 * j) / 3}
                  y={76}
                  textAnchor={j === 0 ? 'start' : j === 3 ? 'end' : 'middle'}
                  fill="var(--muted)"
                  fontSize={10}
                >
                  {t}
                </text>
              ))}
            </svg>
            <div className="equipment-metric">
              {i === 2 ? '88,9%' : '100%'} <small>disponibilidad</small>
            </div>
          </div>
        ))}
      </div>
      <div className="insight-strip">
        <Check size={17} />
        <b>Revisa el registro de detenciones del turno.</b>
        <span>La causa requiere verificación.</span>
      </div>
      <div className="process-flow">
        <span>Vigía detecta</span>
        <MoveRight size={18} />
        <span>Explicador confirma</span>
        <MoveRight size={18} />
        <span>La persona decide</span>
      </div>
    </div>
  );
}
