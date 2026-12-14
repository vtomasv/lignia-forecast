import { isLine } from '../skills';
import { exact, num } from '../data';
import { lines, showOutlook, steamOutlook } from '../plant';
import type { Line, Row } from '../types';
import type { DashboardProps } from './Canvas';
import { Pivot, PlotFoot, polyline, probeLeft, usePlotSize, useProbe } from './Plot';

type TimelineProps = Pick<DashboardProps, 'app' | 'ask'> & { rows: Row[] };
const seriesDash = ['', '8 3', '2 3'];
const unit = 'kg/m³';

function ticks(low: number, high: number, count: number) {
  const step = (high - low) / count;
  const scale = Math.pow(10, Math.floor(Math.log10(step)));
  const delta = scale * ([1, 2, 2.5, 5, 10].find((n) => n >= step / scale) || 10);
  const start = Math.floor(low / delta) * delta,
    end = Math.ceil(high / delta) * delta;
  return Array.from({ length: Math.round((end - start) / delta) + 1 }, (_, i) => start + i * delta);
}

export function Timeline(props: TimelineProps) {
  const s = props.app.state;
  return (
    <MonthlyPlot key={[s.start, s.end, s.lines.join(), s.chartType, s.showProjection].join('-')} {...props} />
  );
}

function MonthlyPlot({ app, rows, ask }: TimelineProps) {
  const { state: s, catalog } = app;
  const wall = app.profile.role === 'display';
  const activeSeries = app.skill?.entry.spec.series;
  const skill =
    activeSeries && isLine(activeSeries) && app.skill ? { ...app.skill, series: activeSeries } : null;
  const forecast = showOutlook(s) ? steamOutlook(s, catalog) : null;
  const previous = s.showTrackRecord ? forecast?.backtest : null;
  const bars = s.chartType === 'bar',
    keys = s.lines,
    key = keys[0];
  const { ref, width: W, height: H } = usePlotSize();
  const last = rows.length - 1;
  const left = W < 480 ? 38 : 47,
    right = W < 480 ? 17 : 25,
    top = 36,
    end = H - 32;
  const values = rows.flatMap((r) => keys.map((k) => r[k]!));
  if (forecast) values.push(forecast.low, forecast.high);
  if (previous) values.push(previous.estimate);
  if (s.goal !== null) values.push(s.goal);
  const min = Math.min(...values),
    max = Math.max(...values);
  const delta = Math.max(max - min, 40);
  const scale = ticks(
    bars ? Math.min(0, min) : min - delta * 0.04,
    max + delta * 0.04,
    end - top > 280 ? 6 : 5,
  );
  const low = scale[0],
    high = scale.at(-1)!;
  const y = (v: number) => end - ((v - low) * (end - top)) / (high - low);
  // Each gap is exactly one month, including the step into the illustrative scenario.
  // A single observation stands at the centre of its own column.
  const step = (W - left - right) / Math.max(1, bars ? rows.length : last + Number(!!forecast));
  const x = (i: number) => left + step * (i + (bars || !last ? 0.5 : 0));
  const band = Math.min(148, step * 0.74),
    col = band / keys.length;
  const probe = useProbe({
    min: 0,
    max: last + (forecast ? 1 : 0),
    initial: last,
    width: W,
    x,
    disabled: wall,
  });
  const i = probe.focus;
  const vLast = rows[last][key]!;
  const month = i === null ? null : i <= last ? rows[i].label : forecast!.targetMonth;
  const plotRight = W - right;
  const final = x(last);
  const tipW = Math.min(W - 12, 198);
  const tipX = i === null ? 0 : probeLeft(x(i), W, tipW, forecast ? final : undefined, 50);
  const over = i !== null && i > last;
  const actual = x(last) - x(0);
  const small = W < 540;
  const labelFor = (k: Line) => (k === 'line2' ? 'L2' : k === 'line1' ? 'L1' : 'Total');
  const spoken = month + ' · ' + exact(over ? forecast!.central : rows[i ?? last][key]!) + ' ' + unit;
  const inline = W < 540;
  const detail = i !== null && (
    <div
      className={inline ? 'probe-card probe-inline' : 'probe-card'}
      style={inline ? undefined : { left: tipX, top: 10, width: tipW }}
    >
      <span>
        {month} · {over ? 'Escenario' : 'Observado'}
      </span>
      {over ? (
        <>
          <strong>{exact(forecast!.central)} kg/m³</strong>
          <small>
            {forecast!.name} · {exact(forecast!.low)}–{exact(forecast!.high)}
          </small>
        </>
      ) : (
        keys.map((k) => (
          <div key={k}>
            {lines[k]} <b>{num(rows[i][k]!, 0)} kg/m³</b>
          </div>
        ))
      )}
    </div>
  );
  return (
    <>
      <div ref={ref} className="plot timeline">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          {...probe.events}
          aria-label={
            'Consumo específico de vapor. ' +
            keys
              .map((k) => lines[k] + ', ' + rows[last].label + ' ' + num(rows[last][k]!, 0) + ' ' + unit)
              .join('. ') +
            (forecast
              ? '. Proyección ilustrativa de ' +
                forecast.name +
                ' para ' +
                forecast.targetMonth +
                ', ' +
                exact(forecast.central) +
                ' ' +
                unit +
                '.'
              : '')
          }
          aria-valuetext={wall ? undefined : i === null ? rows[last].label : spoken}
        >
          <g className="grid">
            {scale.map((v) => (
              <g key={v}>
                <line x1={left} x2={plotRight} y1={y(v)} y2={y(v)} />
                <text className="axis-text" x={left - 8} y={y(v) + 4} textAnchor="end">
                  {exact(v)}
                </text>
              </g>
            ))}
          </g>
          {forecast && (
            <g className="outlook">
              <path
                className="forecast-band"
                d={
                  polyline([
                    [final, y(vLast)],
                    [plotRight, y(forecast.high)],
                    [plotRight, y(forecast.low)],
                  ]) + 'Z'
                }
                fill="var(--band)"
                opacity=".78"
              />
              <path
                className="forecast-line"
                d={polyline([
                  [final, y(vLast)],
                  [plotRight, y(forecast.central)],
                ])}
              />
              <line
                x1={plotRight}
                x2={plotRight}
                y1={y(forecast.high)}
                y2={y(forecast.low)}
                stroke="var(--future)"
                opacity=".7"
              />
              {[forecast.low, forecast.high].map((v, j) => (
                <path key={j} d={`M${plotRight - 5},${y(v)}h10`} stroke="var(--future)" />
              ))}
              <circle
                cx={plotRight}
                cy={y(forecast.central)}
                r={4}
                fill="var(--future)"
                stroke="white"
                strokeWidth="1.5"
              />
              <text
                className="chart-note future-text halo"
                x={plotRight - 6}
                textAnchor="end"
                y={y(forecast.central) - 11}
              >
                {exact(forecast.central)}
              </text>
              <text className="axis-text future-text" x={plotRight} y={H - 8} textAnchor="middle">
                {small ? forecast.targetMonth.slice(0, 3) + '*' : forecast.targetMonth + '*'}
              </text>
              <Pivot
                x={final}
                y={top - 6}
                end={end + 3}
                label={small ? 'Corte' : 'Último dato'}
                wide={small ? 52 : 85}
              />
              {previous && (
                <>
                  <path
                    d={polyline([
                      [x(last - 1), y(rows[last - 1][key]!)],
                      [final, y(previous.estimate)],
                    ])}
                    className="previous-line"
                  />
                  <circle
                    cx={final}
                    cy={y(previous.estimate)}
                    r={4}
                    fill="white"
                    stroke="var(--blue)"
                    strokeWidth="1.7"
                  />
                </>
              )}
            </g>
          )}
          {keys
            .map((k, j) => ({ k, j }))
            .reverse()
            .map(({ k, j }) => {
              const color = j === 0 ? 'var(--history)' : j === 1 ? 'var(--secondary)' : 'var(--alternative)';
              return (
                <g key={k} data-line={k}>
                  {!bars && (
                    <path
                      d={polyline(rows.map((r, n) => [x(n), y(r[k]!)]))}
                      stroke={color}
                      strokeWidth={j ? 1.7 : 2.6}
                      strokeDasharray={seriesDash[j]}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      fill="none"
                    />
                  )}
                  {rows.map((r, n) => {
                    const a = x(n),
                      b = y(r[k]!);
                    const active = n === i;
                    if (bars)
                      return (
                        <rect
                          key={r.label}
                          x={a - band / 2 + j * col + 1}
                          width={Math.max(2, col - 2)}
                          y={b}
                          height={y(0) - b}
                          rx={Math.min(3, col / 6)}
                          fill={color}
                          opacity={i !== null && !active ? 0.58 : 1}
                        />
                      );
                    return (
                      <g key={r.label}>
                        {j === 2 ? (
                          <rect
                            x={a - 3}
                            y={b - 3}
                            width={6}
                            height={6}
                            fill={color}
                            stroke="white"
                            strokeWidth="1.1"
                            transform={`rotate(45 ${a} ${b})`}
                          />
                        ) : (
                          <circle
                            cx={a}
                            cy={b}
                            r={active || n === last ? 4.5 : 2.7}
                            stroke={active || n === last ? 'white' : color}
                            fill={active || n === last ? color : 'white'}
                            strokeWidth={1.5}
                          />
                        )}
                        {(!forecast || (!previous && step > 60)) && n === last && j === 0 && (
                          <text
                            textAnchor={last ? 'end' : 'middle'}
                            className="chart-note halo"
                            x={a - (last ? 6 : 0)}
                            y={b - 12}
                          >
                            {exact(r[k]!)}
                          </text>
                        )}
                        {forecast &&
                          j > 0 &&
                          n === last &&
                          step >= 106 &&
                          keys.every((o) => o === k || Math.abs(y(r[o]!) - b) > 17) &&
                          b > y(Math.min(forecast.low, vLast)) + 15 && (
                            <text className="axis-text" x={a + 9} y={b + 4}>
                              {labelFor(k)} · {exact(r[k]!)}
                            </text>
                          )}
                      </g>
                    );
                  })}
                </g>
              );
            })}
          {skill && skill.reading.marks > 0 && (
            <g data-skill={skill.entry.id} pointerEvents="none" aria-hidden="true">
              {rows.slice(-skill.reading.marks).map((r, n) => {
                const j = keys.indexOf(skill.series);
                const a =
                  x(rows.length - skill.reading.marks + n) + (bars ? -band / 2 + j * col + col / 2 : 0);
                const b = y(r[skill.series]!);
                const recent = n === skill.reading.marks - 1;
                const crowded =
                  previous && Math.abs(a - final) < 14 && Math.abs(y(previous.estimate) - b) < 16;
                const direction = previous && y(previous.estimate) > b ? -1 : 1;
                const radius = recent ? 9 : 7;
                return (
                  <g
                    key={r.label}
                    data-month={r.label}
                    fill="none"
                    stroke="var(--history)"
                    strokeWidth={recent ? 2 : 1.6}
                    strokeDasharray={recent ? undefined : '3 2'}
                  >
                    {crowded ? (
                      <path
                        d={
                          'M' +
                          (a - radius) +
                          ',' +
                          b +
                          ' a' +
                          radius +
                          ',' +
                          radius +
                          ' 0 0,' +
                          (direction === 1 ? 0 : 1) +
                          ' ' +
                          radius * 2 +
                          ',0'
                        }
                        strokeLinecap="round"
                      />
                    ) : (
                      <circle cx={a} cy={b} r={radius} />
                    )}
                  </g>
                );
              })}
            </g>
          )}
          {previous && actual > 245 && (
            <text
              x={final - 11}
              textAnchor="end"
              y={Math.max(
                top - 6,
                y(Math.max(previous.estimate, ...rows.slice(-3).flatMap((r) => keys.map((k) => r[k]!)))) - 17,
              )}
              className="chart-note agent-text halo"
            >
              Previsión anterior · {exact(previous.estimate)}
            </text>
          )}
          {s.goal !== null && (
            <g>
              <line x1={left} x2={plotRight} y1={y(s.goal)} y2={y(s.goal)} className="limit-line" />
              <text x={left + 5} y={y(s.goal) - 7} className="chart-note risk-text halo">
                Meta {exact(s.goal)}
              </text>
            </g>
          )}
          {skill && skill.reading.marks > 0 && (
            <g pointerEvents="none" aria-hidden="true">
              {rows.slice(-skill.reading.marks).map((r, n) => {
                const a = x(rows.length - skill.reading.marks + n),
                  width = Math.min(step - 2, step < 73 ? 38 : 64);
                return (
                  <rect
                    key={r.label}
                    x={a - width / 2}
                    y={H - 22}
                    width={width}
                    height={21}
                    rx={5}
                    fill="var(--blue-wash)"
                  />
                );
              })}
            </g>
          )}
          {rows.map((r, n) => (
            <text
              className={'axis-text month-tick ' + (n === last ? 'now-axis' : '')}
              key={r.label}
              textAnchor="middle"
              x={x(n)}
              y={H - 8}
            >
              {step < 73 ? r.label.slice(0, 3) : r.label}
            </text>
          ))}
          {i !== null && (
            <g className="probe">
              <line x1={x(i)} x2={x(i)} y1={top} y2={end} />
            </g>
          )}
        </svg>
        {!inline && detail}
      </div>
      {inline && detail}
      {skill && skill.reading.marks > 0 && (
        <button className="skill-caption" onClick={() => ask('Mi lectura')}>
          <span aria-hidden="true">◎</span>{' '}
          <b>
            {skill.entry.spec.name} · {lines[skill.series]}
          </b>
          <span>
            {skill.reading.marks === 2 ? 'Dos meses destacados' : 'Último dato destacado'} · Solo en tu vista
          </span>
        </button>
      )}
      <PlotFoot
        reset={probe.reset}
        wall={wall}
        unit={forecast ? '* Escenario ilustrativo · ' + forecast.name : 'kg de vapor por m³ de chapa'}
        text={probe.pinned ? spoken : undefined}
        ask={() =>
          ask(
            over
              ? 'Explica la proyección para el mes siguiente'
              : '¿Qué registró ' + lines[key] + ' en ' + month + '?',
          )
        }
      />
    </>
  );
}
