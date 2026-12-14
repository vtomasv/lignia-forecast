import { current, forecastQuantile, hourLabel, num, prediction, priorS31, reading, series } from '../data';
import type { CanvasState } from '../types';
import type { AppSession } from '../useLignia';
import { clamp, Pivot, PlotFoot, polyline, probeLeft, usePlotSize, useProbe } from './Plot';

// Preserve a linear time scale. At narrow widths the two end points and the
// change of day take precedence over intermediate labels.
function clockTicks(history: number, horizon: number, span: number) {
  const step = span / (history + horizon);
  const ticks = [-history, horizon];
  if (Math.min(history, horizon) * step >= 46) ticks.push(0);
  const interval = [1, 2, 3, 4, 6, 12].find((i) => i * step >= 78) || 12;
  for (let i = -Math.floor(history / interval) * interval; i < horizon; i += interval) {
    if (ticks.every((t) => Math.abs(i - t) * step >= 48)) ticks.push(i);
  }
  return ticks.sort((a, b) => a - b);
}

type Props = { state: CanvasState; onAsk: (q: string) => void; wall: boolean; skill?: AppSession['skill'] };
export function ForecastChart(props: Props) {
  const { sensor, history, horizon, scenario } = props.state;
  return <SignalPlot key={[sensor, history, horizon, scenario].join('-')} {...props} />;
}
function SignalPlot({ state: s, onAsk, wall, skill }: Props) {
  const { ref, width: W, height: H } = usePlotSize();
  const { sensor, history, horizon } = s;
  const risk = sensor === 'S31';
  const compare = risk && s.scenario !== 'baseline';
  const prior = risk && s.showTrackRecord;
  const left = W < 460 ? 26 : 36,
    right = W < 460 ? 19 : 26,
    top = 36,
    end = H - (wall && W > 1000 ? 40 : 32);
  const span = W - left - right;
  const x = (h: number) => left + ((h + history) * span) / (history + horizon);
  const high = Math.max(risk ? 95 : 90, Math.ceil(forecastQuantile(sensor, horizon, 0.9) / 5) * 5);
  const y = (v: number) => end - ((v - 65) * (end - top)) / (high - 65);
  const onDay = (v: number) => (v === -24 ? '−24 h' : hourLabel(v));
  const hist = series(sensor, history);
  // Include the exact simulated crossing, peak and intervention times in every curve.
  const hours = [
    ...new Set([...Array.from({ length: horizon * 12 + 1 }, (_, i) => i / 12), 7 / 6, 11 / 6, 17 / 6]),
  ].sort((a, b) => a - b);
  const curve = (f: (h: number) => number) => polyline(hours.map((h) => [x(h), y(f(h))]));
  const band =
    curve((h) => forecastQuantile(sensor, h, 0.9)) +
    polyline([...hours].reverse().map((h) => [x(h), y(forecastQuantile(sensor, h, 0.1))])).replace('M', 'L') +
    'Z';
  const pointAt = (h: number) =>
    h < 0 ? reading(sensor, h) : prediction(sensor, h, compare ? s.scenario : 'baseline');
  const probe = useProbe({
    min: -history * 6,
    max: horizon * 6,
    initial: 0,
    x: (i) => x(i / 6),
    width: W,
    disabled: wall,
  });
  const time = probe.focus === null ? null : probe.focus / 6;
  const value = pointAt(time ?? 0);
  const selected = time === null ? undefined : onDay(time) + ' · ' + num(value) + ' pts';
  const previous = prior && time !== null && time >= -4 && time <= 0 ? priorS31(time) : null;
  const comparison =
    previous !== null ? 'Anterior ' + num(previous) + ' · +' + num(previous - value) + ' pts' : '';
  const crossing = x(11 / 6);
  const futureSpace = W - right - x(0);
  const spaceForNote = futureSpace >= 117;
  const noteX = clamp(crossing + 10, x(0) + 6, W - right - 98);
  const noteY = y(85) + Math.max(23, y(81) - y(85) + 7);
  const priorWidth = x(0) - left;
  const minGrid = ((end - top) * 5) / (high - 65) < 20 ? 10 : 5;
  const finalY = y(prediction(sensor, horizon));
  const compareNotes = compare && futureSpace > 152;
  const tipW = Math.min(187, W - 12);
  const tipX = time === null ? 0 : probeLeft(x(time), W, tipW, x(0));
  const tipY = y(value) < H * 0.5 ? H - 118 : 14;
  const inline = W < 540;
  const detail = time !== null && (
    <div
      className={inline ? 'probe-card probe-inline' : 'probe-card'}
      style={inline ? undefined : { left: tipX, top: tipY, width: tipW }}
    >
      <span>
        {onDay(time)} ·{' '}
        {time <= 0
          ? 'Historia'
          : !compare
            ? 'Pronóstico'
            : s.scenario === 'now'
              ? 'Intervenir ahora'
              : 'A la 01:00'}
      </span>
      <strong>{num(value)} pts</strong>
      <small>
        {time > 0 && !compare
          ? '80 % entre ' +
            num(forecastQuantile(sensor, time, 0.1)) +
            ' y ' +
            num(forecastQuantile(sensor, time, 0.9))
          : (value > 85 ? 'Sobre el límite por ' : 'Margen de ') + num(Math.abs(85 - value)) + ' pts'}
      </small>
      {comparison && <small className="previous-reading">{comparison}</small>}
    </div>
  );
  return (
    <>
      <div className="plot forecast-viz" ref={ref}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          {...probe.events}
          aria-label={`Historia y pronóstico de ${sensor}. Valor actual ${num(current(sensor))}. Límite 85. ${risk ? 'Cruce central 01:50, rango 01:10 a 02:50.' : 'Sin cruce previsto.'} Usa las flechas para explorar.`}
          aria-valuetext={
            wall
              ? undefined
              : selected
                ? selected + (comparison ? '. ' + comparison : '')
                : 'Ahora, ' + num(current(sensor)) + ' puntos'
          }
        >
          <defs>
            <linearGradient id="forecast-band" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--band)" stopOpacity=".96" />
              <stop offset="100%" stopColor="var(--band)" stopOpacity=".45" />
            </linearGradient>
          </defs>
          <g className="grid">
            {Array.from({ length: (high - 65) / 5 + 1 }, (_, i) => 65 + 5 * i)
              .filter((v) => minGrid === 5 || v % 10 === 5)
              .map((v) => (
                <g key={v}>
                  <line x1={left} x2={W - right} y1={y(v)} y2={y(v)} />
                  <text className="axis-text" x={left - 9} y={y(v) + 4} textAnchor="end">
                    {v}
                  </text>
                </g>
              ))}
          </g>
          {risk && (
            <rect
              className="crossing-window"
              x={x(7 / 6)}
              width={x(17 / 6) - x(7 / 6)}
              y={top}
              height={end - top}
              fill="var(--risk-wash)"
            />
          )}
          <path className="forecast-band" d={band} fill="url(#forecast-band)" opacity={compare ? 0.58 : 1} />
          <path className="observed-line" d={polyline(hist.map((p) => [x(p.hour), y(p.value)]))} />
          <line className="limit-line" x1={left} x2={W - right} y1={y(85)} y2={y(85)} />
          <text className="chart-note risk-text halo" x={left + 5} y={y(85) - 8}>
            Límite 85
          </text>
          {prior && (
            <>
              <path
                d={polyline([
                  [x(-4), y(priorS31(-4))],
                  [x(0), y(priorS31(0))],
                ])}
                className="previous-line"
              />
              <circle
                cx={x(0)}
                cy={y(priorS31(0))}
                r="3.2"
                fill="white"
                stroke="var(--blue)"
                strokeWidth="1.65"
              />
              {priorWidth > 157 && (
                <g>
                  <path
                    d={polyline([
                      [x(-1.5), y(priorS31(-1.5)) - 3],
                      [x(-1.5), y(85) - 35],
                      [x(-1.5) - 7, y(85) - 35],
                    ])}
                    stroke="var(--blue)"
                    opacity=".7"
                    fill="none"
                  />
                  <text
                    textAnchor="end"
                    className="chart-note agent-text halo"
                    x={x(-1.5) - 10}
                    y={y(85) - 32}
                  >
                    {priorWidth < 218 ? 'Anterior · 20:00' : 'Pronóstico de las 20:00'}
                  </text>
                </g>
              )}
            </>
          )}
          <path
            d={curve((h) => prediction(sensor, h))}
            className="forecast-line"
            opacity={compare ? 0.67 : 1}
          />
          {futureSpace > 70 && (!compare || futureSpace > 95) && (
            <text
              className="chart-note future-text"
              x={W - right - 3}
              y={Math.max(25, finalY - 10)}
              textAnchor="end"
            >
              {compare ? 'Seguir así' : 'Central'}
            </text>
          )}
          {compare &&
            (['now', 'later'] as const).map((k) => {
              const chosen = s.scenario === k;
              const yEnd = y(prediction(sensor, horizon, k));
              const labelY =
                k === 'now'
                  ? y(prediction(sensor, horizon, 'now')) + 18
                  : Math.max(y(85) + 17, y(prediction(sensor, horizon, 'later')) - 15);
              return (
                <g key={k} data-scenario={k}>
                  <path
                    d={curve((h) => prediction(sensor, h, k))}
                    className={chosen ? 'chosen-line' : 'alternative-line'}
                  />
                  <circle
                    cx={W - right}
                    cy={yEnd}
                    r={chosen ? 3.4 : 2.4}
                    fill={chosen ? 'var(--future)' : 'var(--alternative)'}
                  />
                  {compareNotes && (
                    <text
                      className={'chart-note halo ' + (chosen ? 'future-text' : 'secondary-text')}
                      x={W - right - 5}
                      y={labelY}
                      textAnchor="end"
                    >
                      {k === 'now' ? 'Intervenir ahora' : 'A la 01:00'}
                    </text>
                  )}
                </g>
              );
            })}
          <Pivot x={x(0)} y={top - 6} end={end + 4} label="Ahora" wide={Math.min(54, (W - x(0)) * 2 - 3)} />
          <circle cx={x(0)} cy={y(current(sensor))} r={5} className="current-point" />
          {!wall && skill && skill.reading.marks > 0 && (
            <g
              data-skill={skill.entry.id}
              pointerEvents="none"
              aria-hidden="true"
              fill="none"
              stroke="var(--history)"
              strokeWidth={1.8}
            >
              <circle data-hour="0" cx={x(0)} cy={y(current(sensor))} r={9} />
              {skill.reading.marks === 2 && (
                <circle
                  data-hour="-1"
                  cx={x(-1)}
                  cy={y(reading(sensor, -1))}
                  r={clamp((x(0) - x(-1)) / 2 - 3, 3, 7)}
                  strokeDasharray="3 2"
                />
              )}
            </g>
          )}
          {risk && (
            <g className="crossing">
              <circle cx={crossing} cy={y(85)} r="10" fill="var(--orange)" opacity=".13" />
              <circle cx={crossing} cy={y(85)} r="5.1" className="risk-point" />
              {!compare && spaceForNote && (
                <>
                  <path
                    d={polyline([
                      [crossing, y(85) + 8],
                      [crossing, noteY - 17],
                      [noteX + 4, noteY - 17],
                    ])}
                    stroke="var(--orange)"
                    fill="none"
                    opacity=".7"
                  />
                  <text x={noteX} y={noteY} className="chart-note risk-text">
                    Cruce 01:50
                  </text>
                  <text x={noteX} y={noteY + 21} className="axis-text">
                    01:10–02:50
                  </text>
                </>
              )}
              {(!spaceForNote || compare) && (
                <text
                  x={Math.min(W - right, crossing + 19)}
                  y={compare ? Math.max(24, horizon === 3 ? finalY - 37 : y(85) - 22) : noteY + 8}
                  className="chart-note risk-text halo"
                  textAnchor="end"
                >
                  01:50
                </text>
              )}
            </g>
          )}
          {clockTicks(history, horizon, span).map((h) => (
            <text
              key={h}
              x={x(h)}
              y={H - 7}
              textAnchor="middle"
              className={'axis-text ' + (h === 0 ? 'now-axis' : '')}
            >
              {onDay(h)}
            </text>
          ))}
          {time !== null && (
            <g className="probe" aria-hidden="true">
              <line x1={x(time)} x2={x(time)} y1={top} y2={end} />
              <circle cx={x(time)} cy={y(value)} r={5} className="current-point" />
              {previous !== null && (
                <circle
                  cx={x(time)}
                  cy={y(previous)}
                  r={3.2}
                  fill="white"
                  stroke="var(--blue)"
                  strokeWidth="1.65"
                />
              )}
            </g>
          )}
        </svg>
        {!inline && detail}
      </div>
      {inline && detail}
      {!wall && skill && skill.reading.marks > 0 && (
        <button className="skill-caption" onClick={() => onAsk('Mi lectura')}>
          <span aria-hidden="true">◎</span>
          <b>
            {skill.entry.spec.name} · {sensor}
          </b>
          <span>
            {skill.reading.marks === 2 ? 'Ahora y hace una hora' : 'Lectura actual'} · Simulación · Solo en tu
            vista
          </span>
        </button>
      )}
      <PlotFoot
        wall={wall}
        unit="Índice operacional · Simulación"
        text={probe.pinned ? selected : undefined}
        reset={probe.reset}
        ask={() =>
          onAsk(
            'Explica el punto de ' +
              sensor +
              ' a las ' +
              hourLabel(time!) +
              ' en ' +
              (time! < 0 ? 'historia' : 'proyección'),
          )
        }
      />
    </>
  );
}
