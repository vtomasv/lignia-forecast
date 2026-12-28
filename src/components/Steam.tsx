import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowRight,
  ArrowUpRight,
  FileText,
  Lightbulb,
  Plus,
  ClipboardCheck,
} from 'lucide-react';
import type { AppSession } from '../useLignia';
import { exact, forecastQuantile, num, prediction, series as historyFor } from '../data';
import type { CanvasState, Dataset, Line, Row, Widget } from '../types';
import {
  calculated,
  changePercent,
  dataset,
  titles,
  lines,
  nextStep,
  period,
  related,
  rowsFor,
  summary,
  showOutlook,
  steamOutlook,
} from '../plant';
import { ChartTools, type DashboardProps } from './Canvas';
import { Timeline } from './Timeline';
import { polyline } from './Plot';

const series: Line[] = ['line2', 'line1', 'value'];
const valueString = (n: number) => num(n, Number.isInteger(n) ? 0 : 2);
function MicroChart({ data, lo, hi }: { data: number[]; lo: number; hi: number }) {
  if (data.length <= 1) return null;
  const pts = data.map((v, i) => [
    3 + (i * 94) / (data.length - 1),
    32 - ((v - lo) / Math.max(30, hi - lo)) * 28,
  ]);
  return (
    <svg viewBox="0 0 100 36" aria-hidden="true" className="micro">
      <polyline
        points={pts.map((p) => p.join(',')).join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx={97} cy={pts.at(-1)![1]} r="2.9" fill="currentColor" />
    </svg>
  );
}

function Metrics({ app, rows, choose }: { app: AppSession; rows: Row[]; choose: (key: Line) => void }) {
  const { state: s, catalog } = app;
  const outlook = showOutlook(s) ? steamOutlook(s, catalog) : null;
  const values = rows.flatMap((r) => s.lines.map((k) => r[k]!));
  return (
    <div
      className="metrics monthly-metrics"
      style={{ '--count': s.lines.length + Number(Boolean(outlook)) } as React.CSSProperties}
    >
      {s.lines.map((k, i) => {
        const pct = changePercent(s, rows, k);
        const val = rows.at(-1)![k]!;
        const exceeds = s.goal !== null && val > s.goal && i === 0;
        return (
          <button
            className={'panel metric' + (exceeds ? ' at-risk' : '')}
            key={k}
            onClick={() => choose(k)}
            title={s.lines.length > 1 ? 'Aislar ' + lines[k] : 'Ver todas las series'}
          >
            <span>
              {lines[k]} · {rows.at(-1)!.label}
            </span>
            <strong>
              {num(val, 0)} <small>kg/m³</small>
            </strong>
            <span>
              {exceeds
                ? 'Sobre la meta por ' + exact(val - s.goal!)
                : rows.length === 1
                  ? 'Dato publicado'
                  : (pct > 0 ? '+' : '') +
                    num(pct, 2) +
                    ' % vs. ' +
                    rows[0].label.slice(0, 3).toLowerCase() +
                    '.'}
            </span>
            <MicroChart data={rows.map((r) => r[k]!)} lo={Math.min(...values)} hi={Math.max(...values)} />
          </button>
        );
      })}
      {outlook && (
        <div className="panel metric projected">
          <span>{outlook.targetMonth} · Escenario</span>
          <strong>
            {exact(outlook.central)} <small>kg/m³</small>
          </strong>
          <span>
            {outlook.name} · {exact(outlook.low)}–{exact(outlook.high)}
          </span>
        </div>
      )}
    </div>
  );
}

function Bars({ rows, d, wall, app }: { rows: Row[]; d: Dataset; wall: boolean; app: AppSession }) {
  const rate = app.state.showRates;
  const setRate = (showRates: boolean) => app.change({ showRates });
  const traps = d.id === 'trampas',
    diverging = d.id === 'estabilidad',
    percent = d.id === 'formacion';
  const percentage = traps && rate;
  const value = (r: Row) => (percentage ? (100 * r.value) / r.registered! : r.value);
  const max = percentage || percent || diverging ? 100 : Math.max(...rows.map(value));
  const zero = diverging ? 75 : 0;
  const length = (v: number) => (Math.abs(v) / max) * (diverging ? 75 : 100);
  const peak = Math.max(...rows.map(value));
  const label = diverging
    ? 'Cambio en la desviación estándar'
    : traps
      ? percentage
        ? 'Porcentaje de trampas deficientes'
        : 'Trampas deficientes / registradas'
      : percent
        ? 'Porcentaje de logro'
        : 'Toneladas equivalentes anuales';
  return (
    <div className={'bars bars-' + d.id + (percentage ? ' rates' : '')}>
      <div className="bars-title">
        <span>{label}</span>
        {traps && !wall && (
          <div className="segmented">
            <button className={!rate ? 'selected' : ''} aria-pressed={!rate} onClick={() => setRate(false)}>
              Cantidad
            </button>
            <button className={rate ? 'selected' : ''} aria-pressed={rate} onClick={() => setRate(true)}>
              Proporción
            </button>
          </div>
        )}
      </div>
      {diverging && (
        <div className="bar-row bar-axis">
          <span />
          <span>
            <small>−100 %</small>
            <b>0</b>
            <small>+33 %</small>
          </span>
          <span />
        </div>
      )}
      {rows.map((row) => {
        const v = value(row);
        const highlight = traps ? v === peak : diverging && v > 0;
        return (
          <div key={row.label} className={'bar-row' + (highlight ? ' exception' : '')}>
            <div>
              {row.label}
              {row.sdUnit && (
                <small>
                  {String(row.priorSD).replace('.', ',')} → {String(row.laterSD).replace('.', ',')}{' '}
                  {row.sdUnit}
                </small>
              )}
            </div>
            <div className="bar-track">
              <span style={{ width: length(v) + '%', left: (v >= 0 ? zero : zero - length(v)) + '%' }} />
              {diverging && <i />}
            </div>
            <b>
              {diverging && v > 0 ? '+' : ''}
              {percentage ? num(v) : d.id === 'potencial' ? num(v, 2) : exact(v)}
              {percent || diverging || percentage ? ' %' : ''}
              {traps && (
                <small>
                  {percentage ? ' (' + row.value + '/' + row.registered + ')' : ' / ' + row.registered}
                </small>
              )}
            </b>
          </div>
        );
      })}
      {traps && (
        <p>
          El alto porcentaje de un sector pequeño puede corresponder a pocas trampas. Revisa siempre el total
          registrado.
        </p>
      )}
      {diverging && (
        <p>
          Hacia la izquierda disminuye la dispersión. Hacia la derecha aumenta. Las cifras bajo cada variable
          muestran el antes y el después.
        </p>
      )}
      {d.id === 'potencial' && (
        <p>
          Estimación teórica a 8.400 horas al año. Para confirmar ahorro se necesita una medición posterior.
        </p>
      )}
    </div>
  );
}

function DataTable({ rows, state, d, wall }: { rows: Row[]; state: CanvasState; d: Dataset; wall: boolean }) {
  const steam = state.view === 'consumo';
  const [sort, setSort] = useState<{ field: Line | 'month'; descending: boolean }>({
    field: 'month',
    descending: false,
  });
  const ordered =
    steam && !wall
      ? [...rows].sort((a, b) => {
          const order =
            sort.field === 'month' ? a.month!.localeCompare(b.month!) : a[sort.field]! - b[sort.field]!;
          return sort.descending ? -order : order;
        })
      : rows;
  function column(field: Line | 'month') {
    const label = field === 'month' ? 'Mes' : lines[field];
    const active = sort.field === field;
    const Icon = !active ? ArrowUpDown : sort.descending ? ArrowDown : ArrowUp;
    if (wall || rows.length < 2)
      return (
        <th key={field} scope="col">
          {label}
        </th>
      );
    return (
      <th
        key={field}
        scope="col"
        aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : undefined}
      >
        <button
          className="column-order"
          aria-label={'Ordenar por ' + label}
          onClick={() => setSort({ field, descending: active && !sort.descending })}
        >
          {label}
          <Icon size={13} aria-hidden="true" />
        </button>
      </th>
    );
  }
  return (
    <div className="table-scroll">
      <table aria-label={steam ? 'Vapor en kg/m³ de chapa · ' + period(state) + ' · Tabla 3.27' : d.title}>
        <thead>
          <tr>
            {steam ? column('month') : <th scope="col">Indicador</th>}
            {steam ? (
              state.lines.map(column)
            ) : (
              <>
                <th>{d.id === 'trampas' ? 'Deficientes' : d.unit}</th>
                {rows[0]?.registered !== undefined && (
                  <>
                    <th>Registradas</th>
                    <th>% deficientes</th>
                  </>
                )}
                {rows[0]?.sdUnit && (
                  <>
                    <th>DE antes</th>
                    <th>DE después</th>
                  </>
                )}
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {ordered.map((r) => (
            <tr key={r.label} className={r === rows.at(-1) ? 'latest-row' : ''}>
              <th scope="row">{r.label}</th>
              {steam ? (
                state.lines.map((k) => <td key={k}>{num(r[k]!, 0)}</td>)
              ) : (
                <>
                  <td>{valueString(r.value)}</td>
                  {r.registered !== undefined && (
                    <>
                      <td>{r.registered}</td>
                      <td>{r.registered ? num((r.value / r.registered) * 100) + ' %' : 'Sin dato'}</td>
                    </>
                  )}
                  {r.sdUnit && (
                    <>
                      <td>
                        {String(r.priorSD).replace('.', ',')} {r.sdUnit}
                      </td>
                      <td>
                        {String(r.laterSD).replace('.', ',')} {r.sdUnit}
                      </td>
                    </>
                  )}
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
// A condensed reading of the same curves as the wall. It is a single large
// touch target that takes the visitor back to the interactive canvas.
export function Preview({ app, close }: { app: AppSession; close: () => void }) {
  const s = app.state;
  const signal = s.view === 'forecast';
  const monthly = s.view === 'consumo';
  const outlook = showOutlook(s) ? steamOutlook(s, app.catalog) : null;
  const history = signal
    ? historyFor(s.sensor, s.history).map((p) => p.value)
    : monthly
      ? rowsFor(s, app.catalog).map((r) => r[s.lines[0]]!)
      : [];
  const current = history.at(-1)!;
  const target = signal ? prediction(s.sensor, s.horizon, s.scenario) : outlook?.central;
  const low = signal ? forecastQuantile(s.sensor, s.horizon, 0.1) : outlook?.low;
  const high = signal ? forecastQuantile(s.sensor, s.horizon, 0.9) : outlook?.high;
  const all = [...history, low ?? current, high ?? current, target ?? current];
  if (signal) all.push(85);
  const lo = Math.min(...all),
    hi = Math.max(...all);
  const y = (v: number) => 78 - ((v - lo) * 65) / Math.max(5, hi - lo);
  // The miniature uses the time proportions of the chart it opens.
  const pivot = signal
    ? 6 + (294 * s.history) / (s.history + s.horizon)
    : outlook
      ? 300 - 294 / history.length
      : 300;
  const marks = signal
    ? Array.from(
        { length: 61 },
        (_, i) =>
          [pivot + (i / 60) * (300 - pivot), y(prediction(s.sensor, (i / 60) * s.horizon, s.scenario))] as [
            number,
            number,
          ],
      )
    : ([
        [pivot, y(current)],
        [300, y(target ?? current)],
      ] as [number, number][]);
  const risk = signal && s.sensor === 'S31' && s.scenario === 'baseline';
  const future = outlook
    ? outlook.targetMonth + ' · ' + exact(outlook.central) + ' kg/m³'
    : signal
      ? 'En ' + s.horizon + ' h · ' + num(target!) + ' pts'
      : '';
  return (
    <button className="mobile-preview" title="Abrir panel" onClick={close}>
      <span>
        <b>
          {titles[s.view]}
          {signal ? ' · ' + s.sensor : ''}
        </b>
        <small>
          {monthly ? period(s) : dataset(s, app.catalog)?.kind || 'Simulación'} ·{' '}
          {outlook
            ? 'Escenario ilustrativo'
            : signal && s.sensor === 'S31' && s.scenario !== 'baseline'
              ? s.scenario === 'now'
                ? 'Intervenir ahora'
                : 'Intervenir a la 01:00'
              : s.zoom
                ? 'Ampliado'
                : 'Abrir panel'}
        </small>
      </span>
      <ArrowRight size={17} />
      {history.length > 1 && (
        <>
          <svg viewBox="0 0 310 86" aria-hidden="true" className="mini-preview">
            {[17, 48, 78].map((t) => (
              <line x1={6} x2={300} key={t} y1={t} y2={t} stroke="var(--grid)" />
            ))}
            <path
              d={polyline(history.map((v, i) => [6 + (i / (history.length - 1)) * (pivot - 6), y(v)]))}
              className="observed-line"
            />
            {target !== undefined && (
              <>
                {(!signal || s.scenario === 'baseline') && (
                  <path
                    d={
                      polyline([
                        [pivot, y(current)],
                        [300, y(low!)],
                        [300, y(high!)],
                      ]) + 'Z'
                    }
                    fill="var(--band)"
                  />
                )}
                <path className="forecast-line" d={polyline(marks)} />
                <line x1={pivot} x2={pivot} y1={5} y2={82} stroke="var(--history)" />
              </>
            )}
            {signal && <line x1={6} x2={300} y1={y(85)} y2={y(85)} className="limit-line" />}
            <circle cx={pivot} cy={y(current)} r={4.5} className="current-point" />
            {risk && (
              <circle
                cx={pivot + (11 / 6 / s.horizon) * (300 - pivot)}
                cy={y(85)}
                r={5}
                className="risk-point"
              />
            )}
          </svg>
          {future && (
            <span className="preview-label">
              <small>
                <i className="mark history" />
                {signal ? 'Ahora' : lines[s.lines[0]]} · {signal ? num(current) : exact(current)}
              </small>
              <small>
                <i className="mark future" />
                {future}
              </small>
            </span>
          )}
        </>
      )}
    </button>
  );
}
export function Steam({ app, ask, share, source, decision }: DashboardProps) {
  const { state, change, catalog, profile } = app;
  const d = dataset(state, catalog)!;
  const rows = rowsFor(state, catalog);
  const steam = state.view === 'consumo';
  const wall = profile.role === 'display';
  const relatedNotes = app.personal.decisions.filter((item) => related(item, state, profile.role, catalog));
  const toggle = (key: Line) =>
    change({
      lines: state.lines.includes(key)
        ? state.lines.length === 1
          ? series
          : state.lines.filter((l) => l !== key)
        : [...state.lines, key],
    });
  const derived = calculated(state, catalog);
  const projection = showOutlook(state);
  const outlook = steamOutlook(state, catalog);
  const totals = d.totals;
  const components: Record<Widget, React.ReactNode> = {
    metrics: steam ? (
      <>
        <Metrics
          app={app}
          rows={rows}
          choose={(key) => change({ lines: state.lines.length === 1 ? series : [key] })}
        />
        {derived && (
          <div className="calculated panel">
            <div>
              <h3>{derived.label}</h3>
              <p>
                {derived.formula} · {rows.at(-1)?.label} 2026
              </p>
            </div>
            <strong>
              {valueString(derived.values.at(-1)!.value)} {derived.unit}
            </strong>
          </div>
        )}
      </>
    ) : null,
    chart: (
      <section className="panel chart-card main-chart">
        <div className="chart-heading">
          <div>
            <h2>{steam ? 'Consumo específico de vapor' : d.title}</h2>
            <p>{steam ? 'kg de vapor por m³ de chapa · ' + period(state) : d.unit + ' · ' + d.grain}</p>
          </div>
          <ChartTools app={app} share={share} steam={steam} />
        </div>
        {steam && (
          <div className="legend">
            {(wall ? state.lines : series).map((k) => (
              <button
                key={k}
                disabled={wall}
                onClick={() => toggle(k)}
                aria-pressed={state.lines.includes(k)}
                className={state.lines.includes(k) ? '' : 'off'}
              >
                <span
                  className={'line-key series-' + state.lines.indexOf(k)}
                  style={{ opacity: state.lines.indexOf(k) > 0 ? 0.68 : 1 }}
                />
                {lines[k]}
              </button>
            ))}
            {wall && outlook && projection && (
              <span className="wall-band">
                <i className="mark band" /> Rango mensual
              </span>
            )}
            {!wall && (
              <button
                className="projection-toggle"
                disabled={!outlook}
                title={outlook ? 'Escenario a un mes' : 'Elige al menos tres meses'}
                aria-pressed={projection && !!outlook}
                onClick={() => change({ showProjection: !projection, chartType: 'line', table: false })}
              >
                <i className="mark future" />
                Proyección
              </button>
            )}
          </div>
        )}
        {state.table ? (
          <DataTable
            key={[state.view, state.lines.join(), state.start, state.end].join('/')}
            rows={rows}
            state={state}
            d={d}
            wall={wall}
          />
        ) : steam ? (
          <Timeline rows={rows} app={app} ask={ask} />
        ) : (
          <Bars rows={rows} d={d} wall={wall} app={app} />
        )}
        {!wall && outlook && projection && (
          <div className="filter-row outlook-row">
            <span>
              <i className="mark band" />
              Rango de cambios mensuales
            </span>
            {outlook.backtest && !wall && (
              <label className="check track">
                <input
                  type="checkbox"
                  checked={state.showTrackRecord}
                  onChange={(e) => change({ showTrackRecord: e.target.checked })}
                />
                Previsión anterior
              </label>
            )}
          </div>
        )}
        <div className="chart-source">
          <span>
            <FileText size={14} />
            {d.sourceId === 'udec' ? 'Fernández Cea, 2026' : 'Quezada Figueroa, 2021'} ·{' '}
            {d.locator.split(',')[0]}
          </span>
          {!wall && (
            <button className="link" onClick={() => source()}>
              Ver fuente <ArrowUpRight size={14} />
            </button>
          )}
        </div>
      </section>
    ),
    insight: (!wall || steam) && (
      <section className="panel insight">
        <span className="mini-icon">
          <Lightbulb size={18} />
        </span>
        <div>
          <h3>{summary(state, catalog)}</h3>
          <p>{wall ? d.limit : nextStep(state, profile.role)}</p>
        </div>
        {!wall && (
          <button className="link" onClick={() => ask('Analiza estos datos y dime qué decisión revisar')}>
            Analizar <ArrowRight size={15} />
          </button>
        )}
      </section>
    ),
    records: !wall && (
      <section className="panel decisions-brief">
        <div className="panel-title">
          <h2>Decisiones relacionadas</h2>
          <button className="link" onClick={decision}>
            <Plus size={15} />
            Registrar decisión
          </button>
        </div>
        {relatedNotes.length ? (
          relatedNotes.slice(0, 3).map((item) => (
            <p key={item.id}>
              <ClipboardCheck size={16} />
              {item.guidance} <small>Revisó {item.reviewer}</small>
            </p>
          ))
        ) : (
          <p>Aún no hay pautas aprobadas para esta selección.</p>
        )}
      </section>
    ),
    comparison: steam && state.lines.length === 3 && state.start === 0 && state.end === 5 && (
      <section className="panel totals">
        <h2>Acumulado de planta · Ene – Jun 2026</h2>
        <p>Vapor y chapa del semestre completo, según la tabla 3.28.</p>
        <div>
          {[
            ['Vapor registrado', num(Number(totals?.steamTonnes)) + ' t'],
            ['Chapa producida', num(Number(totals?.volumeM3)) + ' m³'],
            ['Consumo ponderado', num(Number(totals?.weightedKgPerM3), 0) + ' kg/m³'],
          ].map(([title, value]) => (
            <div key={title}>
              {title}
              <b>{value}</b>
            </div>
          ))}
        </div>
      </section>
    ),
  };
  return (
    <>
      {(state.zoom ? ['chart' as Widget] : state.widgets).map((k) =>
        components[k] ? (
          <div className={'widget widget-' + k} key={k}>
            {components[k]}
          </div>
        ) : null,
      )}
    </>
  );
}
