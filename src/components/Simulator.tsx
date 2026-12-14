import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Clock3, Minus, Plus, ShieldCheck } from 'lucide-react';
import { current, neighborsOf, num, sensors, prediction } from '../data';
import { titles } from '../plant';
import type { CanvasState } from '../types';
import { ProductionView, PulseView, Sparkline, WaterView } from './Charts';
import { ForecastChart } from './ForecastChart';
import { ChartTools, type DashboardProps } from './Canvas';

function Metrics({ state: s }: { state: CanvasState }) {
  const risk = s.sensor === 'S31';
  const reading = current(s.sensor),
    margin = 85 - reading;
  const baseline = s.scenario === 'baseline';
  const maximum = s.scenario === 'now' ? 82 : 83.7;
  return (
    <div className="forecast-metrics metrics">
      <div className="panel metric">
        <span>Valor actual</span>
        <strong>
          {num(reading)} <small>pts</small>
        </strong>
        <span>Límite operacional de 85</span>
        <Sparkline sensor={s.sensor} />
      </div>
      <div className="panel metric">
        <span>Margen disponible</span>
        <strong>
          {num(margin)} <small>pts</small>
        </strong>
        <span>Hasta el límite</span>
        <div className="gauge" aria-hidden="true">
          <i style={{ width: Math.min(100, (margin / 20) * 100) + '%' }} />
        </div>
      </div>
      <div className={'panel metric ' + (risk && baseline ? 'at-risk' : 'projected')}>
        <span>{!risk || baseline ? 'Cruce central del límite' : 'Máximo del escenario'}</span>
        <strong>{!risk ? 'Sin cruce' : baseline ? '01:50' : num(maximum)}</strong>
        <span>
          {!risk
            ? 'En las próximas ' + s.horizon + ' h'
            : baseline
              ? 'Entre 01:10 y 02:50'
              : 'Margen de ' + num(85 - maximum) + ' pts'}
        </span>
        {risk && baseline && <Clock3 className="metric-clock" size={30} strokeWidth={1.65} />}
      </div>
      <div className="panel metric">
        <span>{risk ? 'Riesgo sin intervenir' : 'Al final del horizonte'}</span>
        <strong>
          {risk ? (
            <>
              19 <small>de 20</small>
            </>
          ) : (
            <>
              {num(prediction(s.sensor, s.horizon))} <small>pts</small>
            </>
          )}
        </strong>
        <span>{risk ? 'Cruzan antes de las 03:00' : 'Pronóstico central'}</span>
        {risk && (
          <div className="tally" aria-hidden="true">
            {Array.from({ length: 20 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Neighbors({ app }: { app: DashboardProps['app'] }) {
  const { state: s, change } = app;
  const [seen, setSeen] = useState(s.showNeighbors);
  const wall = app.profile.role === 'display';
  const section = useRef<HTMLElement>(null);
  const previous = useRef(s.showNeighbors);
  useEffect(() => {
    if (s.showNeighbors) {
      setSeen(true);
      if (!previous.current && !wall && !app.following) section.current?.scrollIntoView({ block: 'nearest' });
    }
    previous.current = s.showNeighbors;
  }, [s.showNeighbors, wall, app.following]);
  const set = neighborsOf(s.sensor);
  if (wall && !s.showNeighbors) return null;
  return (
    <section className="neighbor-panel" ref={section}>
      <div className="neighbors-head">
        <button
          aria-label="Sensores vecinos"
          aria-expanded={s.showNeighbors}
          onClick={() => change({ showNeighbors: !s.showNeighbors })}
        >
          {s.showNeighbors ? <Minus size={14} /> : <Plus size={14} />}Sensores vecinos
        </button>
        {!seen && !s.showNeighbors ? (
          <small>Aún sin revisar en esta sesión</small>
        ) : (
          <span>Misma escala · 12 horas</span>
        )}
      </div>
      {s.showNeighbors && (
        <div className="neighbors">
          {set.map((id) => (
            <button className="panel" key={id} onClick={() => change({ sensor: id, scenario: 'baseline' })}>
              <span>
                <b>{id}</b>
                <small>{id === 'S31' ? 'Deriva' : 'Estable'}</small>
              </span>
              <Sparkline commonScale sensor={id} highlight={id === 'S31'} />
              <span>{num(current(id))} pts</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
const scenarios = [
  ['baseline', 'Seguir así', 'Cruce a la 01:50'],
  ['now', 'Intervenir ahora', 'Máx. 82,0 · Margen 3,0'],
  ['later', 'Esperar a la 01:00', 'Máx. 83,7 · Margen 1,3'],
] as const;

function Forecast({ app, ask, share }: DashboardProps) {
  const { state: s, change } = app;
  const risk = s.sensor === 'S31';
  const compare = risk && s.scenario !== 'baseline';
  const wall = app.profile.role === 'display';
  const [reviewed, setReviewed] = useState(false);
  return (
    <>
      {!s.zoom && s.widgets.includes('metrics') && <Metrics state={s} />}
      <section className="panel chart-card forecast-card">
        <div className="chart-heading">
          <div>
            <h2>
              <b>{s.sensor}</b> · Historia y pronóstico
            </h2>
            <div className="mini-key">
              <span>
                <i className="mark history" />
                Historia
              </span>
              <span>
                <i className="mark future" />
                Futuro
              </span>
              <span>
                <i className="mark band" />
                Rango del 80 %
              </span>
            </div>
          </div>
          {!wall && (
            <div className="forecast-tools">
              {risk && (
                <div className="segmented" aria-label="Comparar escenarios">
                  <button
                    aria-pressed={!compare}
                    className={compare ? '' : 'selected'}
                    onClick={() => change({ scenario: 'baseline' })}
                  >
                    Pronóstico
                  </button>
                  <button
                    aria-pressed={compare}
                    className={compare ? 'selected' : ''}
                    onClick={() => change({ scenario: compare ? s.scenario : 'now' })}
                  >
                    Escenarios
                  </button>
                </div>
              )}
              <ChartTools app={app} share={share} canTable={false} />
            </div>
          )}
        </div>
        {risk && !compare && !wall && !reviewed && !s.zoom && (
          <button
            className="finding"
            title="Marcar como revisado"
            aria-label="Marcar hallazgo de S31 como revisado"
            onClick={() => setReviewed(true)}
          >
            <i />
            El escenario central cruza el límite de 85 puntos.
            <Check size={13} />
          </button>
        )}
        {compare && (
          <div className="scenario">
            {scenarios.map(([key, t, detail]) => (
              <button
                key={key}
                onClick={() => change({ scenario: key })}
                className={s.scenario === key ? 'chosen' : ''}
                aria-pressed={s.scenario === key}
              >
                <span>
                  <i
                    className={
                      'mark ' + (key === 'baseline' ? 'future' : key === s.scenario ? 'choice' : 'alt')
                    }
                  />
                  {t}
                </span>
                <small>{detail}</small>
              </button>
            ))}
          </div>
        )}
        <ForecastChart state={s} wall={wall} onAsk={ask} skill={app.skill} />
        {!wall && (
          <div className="filter-row">
            <label>
              Sensor
              <select
                aria-label="Sensor"
                value={s.sensor}
                onChange={(e) => change({ sensor: e.target.value, scenario: 'baseline' })}
              >
                {sensors.map((id) => (
                  <option key={id}>{id}</option>
                ))}
              </select>
              <ChevronDown size={12} />
            </label>
            <label>
              Historia
              <select
                aria-label="Historia"
                value={s.history}
                onChange={(e) => change({ history: Number(e.target.value) })}
              >
                {[6, 12, 24].map((n) => (
                  <option key={n} value={n}>
                    {n} h
                  </option>
                ))}
              </select>
              <ChevronDown size={12} />
            </label>
            <label>
              Horizonte
              <select
                aria-label="Horizonte"
                value={s.horizon}
                onChange={(e) => change({ horizon: Number(e.target.value) })}
              >
                {[3, 6, 12].map((n) => (
                  <option key={n} value={n}>
                    {n} h
                  </option>
                ))}
              </select>
              <ChevronDown size={12} />
            </label>
            {risk && (
              <label className="check track">
                <input
                  type="checkbox"
                  checked={s.showTrackRecord}
                  onChange={(e) => change({ showTrackRecord: e.target.checked })}
                />
                Pronóstico anterior
              </label>
            )}
          </div>
        )}
      </section>
      {!s.zoom && <Neighbors app={app} />}
    </>
  );
}
export function Simulator(props: DashboardProps) {
  const { app, source, decision, share } = props;
  const { state: s, change } = app;
  const wall = app.profile.role === 'display';
  return (
    <div className="simulator">
      {s.view === 'forecast' ? (
        <Forecast {...props} />
      ) : (
        <section className="panel chart-card sim-content">
          <div className="chart-heading">
            <h2>{titles[s.view]}</h2>
            <ChartTools app={app} share={share} canTable={false} />
          </div>
          {s.view === 'water' ? (
            <WaterView state={s} onChange={change} wall={wall} />
          ) : s.view === 'pulse' ? (
            <>
              {s.subset.length > 0 && !wall && (
                <button className="link" onClick={() => change({ subset: [] })}>
                  Mostrar los 48 sensores
                </button>
              )}
              <PulseView state={s} onChange={change} wall={wall} />
            </>
          ) : (
            <ProductionView />
          )}
        </section>
      )}
      {!wall && !s.zoom && (
        <div className="tools">
          <span>
            <ShieldCheck size={14} />
            El agente propone. La persona decide.
          </span>
          <button className="link" onClick={() => source()}>
            Datos del simulador
            <ArrowRight size={14} />
          </button>
          <button className="link" onClick={decision}>
            Registrar decisión
            <Plus size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
