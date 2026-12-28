import { PrivateQueue } from './AlertReview';
import {
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  ChartNoAxesColumn,
  LineChart,
  Maximize2,
  Minimize2,
  QrCode,
  Table2,
  TrendingUp,
  Radio,
  CalendarDays,
  ChevronDown,
  Clock3,
} from 'lucide-react';
import { current, exact, num, prediction, priorCheck } from '../data';
import {
  changePercent,
  dataset,
  lines,
  nextStep,
  period,
  rowsFor,
  showOutlook,
  steamOutlook,
  summary,
  titles,
} from '../plant';
import type { AppSession } from '../useLignia';
import { Pocket, QR } from './Share';

export type DashboardProps = {
  app: AppSession;
  ask: (q: string) => void;
  source: () => void;
  decision: () => void;
  share: () => void;
};

function caption(app: AppSession): [string, string, string] {
  const { state: s, catalog } = app;
  const d = dataset(s, catalog);
  const wall = app.profile.role === 'display';
  const context = d?.context;
  const selected = s.subset.length && !s.subset.includes('S31');
  switch (s.view) {
    case 'forecast': {
      const tag = 'Línea 2 · Sensor ' + s.sensor + ' · Pronóstico a ' + s.horizon + ' horas';
      if (s.sensor !== 'S31')
        return [
          tag,
          s.sensor + ' se mantiene bajo el límite en las próximas ' + s.horizon + ' horas.',
          'El índice actual es ' +
            num(current(s.sensor)) +
            ' puntos. La trayectoria central llega a ' +
            num(prediction(s.sensor, s.horizon)) +
            ' a las ' +
            String(s.horizon).padStart(2, '0') +
            ':00.',
        ];
      return [
        tag,
        s.scenario === 'baseline'
          ? 'Si seguimos así, S31 cruza el límite a la 01:50.'
          : s.scenario === 'now'
            ? 'Intervenir ahora conserva 3 puntos de margen.'
            : 'Esperar hasta la 01:00 deja 1,3 puntos de margen.',
        s.scenario === 'baseline'
          ? 'Rango probable de 01:10 a 02:50 en 8 de cada 10 escenarios. 19 de 20 cruzan antes de las 03:00.'
          : 'Sin intervenir, el cruce central ocurre a la 01:50. Ambas intervenciones evitan el cruce en la simulación.',
      ];
    }
    case 'pulse':
      return [
        'Línea 2 · ' + (s.subset.length || 48) + ' sensores · Últimas 12 horas',
        s.pulseMode === 'neutral'
          ? '¿Qué señal se aleja del patrón?'
          : selected
            ? 'Las señales seleccionadas están estables.'
            : 'S31 es la única señal con una deriva sostenida.',
        wall
          ? 'Escala común de 65 a 95 puntos. Desde el móvil puedes consultar el pronóstico de cada señal.'
          : 'Cada sensor usa la misma escala de 65 a 95 puntos. Selecciona una señal para ver su pronóstico.',
      ];
    case 'water':
      return [
        'Línea 2 · Agua por tonelada · Horizonte 2030',
        'Faltan ' + num(82.5 - s.waterTarget) + ' puntos para la meta de ' + exact(s.waterTarget) + '.',
        wall
          ? 'El consumo bajó de 100 a 82,5 puntos. La meta original para 2030 era de 75 puntos.'
          : 'El consumo bajó de 100 a 82,5. Mueve la meta para comparar el esfuerzo pendiente con el de la meta original.',
      ];
    case 'production':
      return [
        'Línea 2 · Producción · Turno noche',
        'La bomba 3 se detuvo 40 minutos durante el turno.',
        'La disponibilidad bajó a 88,9 % en ese equipo. La caída de producción simulada del turno fue de 6,4 %.',
      ];
    case 'consumo': {
      const k = s.lines[0],
        rows = rowsFor(s, catalog),
        pct = changePercent(s, rows, k);
      const tag = 'Plywood · Vapor por m³ de chapa · ' + period(s);
      const outlook = showOutlook(s) ? steamOutlook(s, catalog) : null;
      const fact =
        rows.length === 1
          ? summary(s, catalog)
          : (k === 'value'
              ? 'El consumo total de la planta '
              : 'El consumo de ' + lines[k].replace(' ', '\u00a0') + ' ') +
            (pct > 0 ? 'subió' : pct < 0 ? 'bajó' : 'se mantuvo') +
            (pct ? ' un ' + num(Math.abs(pct), 2) + ' %' : '') +
            '.';
      const explanation = outlook
        ? 'Si se repite el cambio mensual mediano, ' +
          outlook.targetMonth.toLowerCase() +
          ' llegaría a ' +
          exact(outlook.central) +
          ' kg/m³. Escenario ilustrativo entre ' +
          exact(outlook.low) +
          ' y ' +
          exact(outlook.high) +
          ' kg/m³.'
        : rows.length < 3
          ? wall
            ? 'Se necesitan al menos tres meses para estimar el mes siguiente.'
            : 'Elige al menos tres meses para estimar el mes siguiente.'
          : 'Compara los meses con una receta, humedad y carga similares antes de atribuir una causa.';
      return [tag, fact, explanation];
    }
    default:
      return [
        (context?.plant ?? 'CMPC') + ' · ' + (context?.process || titles[s.view]),
        summary(s, catalog),
        d?.period || '',
      ];
  }
}

export function CanvasLead({
  app,
  dates,
  connect,
}: {
  app: AppSession;
  dates: () => void;
  connect: () => void;
}) {
  const { state, sharing, following, profile } = app;
  const [tag, title, explanation] = caption(app);
  const wall = profile.role === 'display';
  return (
    <header className="canvas-lead">
      {state.zoom && !wall && !app.access.skillDemo && (
        <button
          type="button"
          className="zoom-qr"
          onClick={connect}
          aria-label="Conectar celular por QR en zoom"
        >
          <QR url={app.network.preferredUrl + '/?join=1'} size={92} />
          <span>Dot en tu móvil</span>
        </button>
      )}
      <div className="canvas-meta">
        <span className="label">{tag}</span>
        {state.view === 'consumo' && !wall ? (
          <button className="period secondary" onClick={dates} aria-label="Elegir período">
            <CalendarDays size={14} />
            {period(state)}
            <ChevronDown size={13} />
          </button>
        ) : (
          !wall && (
            <span className="context-tag">
              <Radio size={13} />
              {sharing ? 'Compartiendo cambios' : following ? 'Siguiendo planta' : 'Vista personal'}
            </span>
          )
        )}
      </div>
      <h1 aria-live="polite">{state.heading || title}</h1>
      {!state.zoom && (
        <p>
          {state.heading ? title + ' ' : ''}
          {explanation}
        </p>
      )}
    </header>
  );
}
export function ChartTools({
  app,
  share,
  steam = false,
  canTable = true,
}: Pick<DashboardProps, 'app' | 'share'> & { steam?: boolean; canTable?: boolean }) {
  const { state, change } = app;
  if (app.profile.role === 'display') return null;
  const formats = [
    {
      title: steam ? 'Gráfico de líneas' : 'Ver gráfico',
      icon: steam ? LineChart : ChartNoAxesColumn,
      active: !state.table && (!steam || state.chartType === 'line'),
      patch: { table: false, chartType: 'line' } as const,
    },
    ...(steam
      ? [
          {
            title: 'Gráfico de barras',
            icon: ChartNoAxesColumn,
            active: !state.table && state.chartType === 'bar',
            patch: { table: false, chartType: 'bar' } as const,
          },
        ]
      : []),
    { title: 'Ver tabla', icon: Table2, active: state.table, patch: { table: true } },
  ];
  return (
    <div className="chart-tools">
      {canTable && (
        <div className="segmented">
          {formats.map(({ title, icon: Icon, active, patch }) => (
            <button
              key={title}
              title={title}
              aria-label={title}
              aria-pressed={active}
              className={active ? 'selected' : ''}
              onClick={() => change(patch)}
            >
              <Icon size={16} />
            </button>
          ))}
        </div>
      )}
      {!app.access.skillDemo && (
        <button
          className="icon-button"
          aria-label="QR de esta vista"
          title="Compartir esta vista por QR"
          onClick={share}
        >
          <QrCode size={17} />
        </button>
      )}
      <button
        className="icon-button framed"
        aria-label={state.zoom ? 'Salir del zoom' : 'Ampliar gráfico'}
        title={state.zoom ? 'Salir del zoom' : 'Ampliar gráfico'}
        onClick={() => change({ zoom: !state.zoom })}
      >
        {state.zoom ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
      </button>
    </div>
  );
}

type Mark = [string, string, string];
function guide(app: AppSession): Mark[] {
  const s = app.state;
  if (s.view === 'forecast') {
    const marks: Mark[] = [
      ['history', 'Historia observada', 'Un punto cada 10 minutos'],
      ['future', 'Pronóstico central', 'Si las condiciones se mantienen'],
      ['band', 'Rango de escenarios', '8 de cada 10 caen en esta banda'],
      ['limit', 'Límite operacional', 'Umbral ilustrativo de 85 puntos'],
    ];
    if (s.sensor === 'S31' && s.showTrackRecord)
      marks.push(['prior', 'Pronóstico anterior', 'Estimación emitida a las 20:00']);
    if (s.sensor === 'S31' && s.scenario !== 'baseline')
      marks.push(['choice', 'Intervención elegida', 'Trayectoria simulada']);
    return marks;
  }
  if (s.view === 'consumo') {
    const out = showOutlook(s) ? steamOutlook(s, app.catalog) : null;
    const marks: Mark[] = [['history', 'Consumo observado', 'Mensual por m³ de chapa']];
    if (out) {
      marks.push(
        ['future', 'Escenario de ' + out.targetMonth.toLowerCase(), 'Se repite el cambio mediano'],
        ['band', 'Rango ilustrativo', 'Se repiten los cambios extremos'],
      );
      if (out.backtest && s.showTrackRecord)
        marks.push(['prior', 'Prueba retrospectiva', 'Sin usar el último dato']);
    }
    if (s.goal !== null) marks.push(['limit', 'Meta de consumo', exact(s.goal) + ' kg/m³']);
    return marks;
  }
  if (s.view === 'water')
    return [
      ['history', 'Historia', 'Índice base de 100'],
      ['future', 'Trayectoria a 2030', 'Escenario para la meta elegida'],
      ['limit', 'Meta elegida', exact(s.waterTarget) + ' puntos'],
    ];
  if (s.view === 'production')
    return [
      ['history', 'Equipo disponible', 'Línea horizontal superior'],
      ['risk', 'Detención', 'Franja inferior de 40 minutos'],
    ];
  if (s.view === 'pulse')
    return [
      ['history', 'Señales observadas', 'Escala común de 65 a 95'],
      ...(s.pulseMode === 'anomaly'
        ? [['risk', 'Deriva sostenida', 'Señal con cambio de tendencia'] as Mark]
        : []),
    ];
  return [];
}

export function ModelRail({
  app,
  source,
  open,
  decision,
  alert,
  inbox,
}: Pick<DashboardProps, 'app' | 'source' | 'decision'> & {
  open: () => void;
  alert: () => void;
  inbox: () => void;
}) {
  const { state: s, profile, catalog } = app;
  const wall = profile.role === 'display';
  const d = dataset(s, catalog);
  const forecast = s.view === 'forecast';
  const risk = forecast && s.sensor === 'S31';
  const out = showOutlook(s) ? steamOutlook(s, catalog) : null;
  const test = out?.backtest;
  const score = forecast ? (risk ? priorCheck.mae : 0.4) : test?.absoluteError;
  const marks = guide(app);
  const name = forecast
    ? risk
      ? 'Deriva S31'
      : 'Estabilidad'
    : out
      ? 'Cambio mensual'
      : d?.context.plant || titles[s.view];
  const model = forecast
    ? (risk
        ? 'Tendencia ajustada a las lecturas desde las 14:20.'
        : 'La proyección sigue el nivel actual con pequeñas oscilaciones.') +
      ' Horizonte de ' +
      s.horizon +
      ' horas.'
    : out
      ? out.method
      : d
        ? d.definition
        : 'Escenario de aprendizaje con datos sintéticos de la línea 2.';
  return (
    <aside className="model-rail" aria-label="Contexto y modelo">
      {!wall && <PrivateQueue app={app} open={inbox} />}
      {!wall && !app.access.skillDemo && <Pocket app={app} open={open} />}
      {wall && !app.access.skillDemo && (
        <section className="wall-qr">
          <QR url={app.network.preferredUrl + '/?join=1'} size={220} />
          <div>
            <h2>Dot en tu móvil</h2>
            <p>Escanea y elige tu perfil para controlar el panel.</p>
          </div>
        </section>
      )}
      <section className="model-data">
        <span className="model-symbol">
          {forecast || out ? <TrendingUp size={19} /> : <BookOpen size={18} />}
        </span>
        <div className="label">
          {forecast
            ? 'Ficha del pronóstico'
            : out
              ? 'Proyección ilustrativa'
              : d
                ? 'Ficha de la fuente'
                : 'Ficha de simulación'}
        </div>
        <h2>
          {name}
          {forecast && <small>v1</small>}
        </h2>
        <p>{model}</p>
        {out && (
          <p>El rango usa los cambios extremos de {out.observations} meses. Sin probabilidad asignada.</p>
        )}
        <div className="model-link">
          <span className="tag">
            {forecast
              ? 'Pronóstico ' + s.horizon + ' h'
              : out
                ? out.name + ' · ' + out.targetMonth
                : d?.kind || 'Simulación'}
          </span>
          {!wall && (
            <button className="link" onClick={source}>
              {forecast ? 'Inspeccionar modelo y datos' : 'Revisar fuente y alcance'}
              <ArrowUpRight size={13} />
            </button>
          )}
        </div>
      </section>
      {score !== undefined && (
        <section className="backtest">
          <div className="label">
            {forecast ? 'Historial de aciertos' : 'Error al estimar ' + test!.month.toLowerCase()}{' '}
            {forecast && (
              <span>
                <Clock3 size={11} />4 h
              </span>
            )}
          </div>
          <strong>
            {num(score)} <small>{forecast ? 'pts' : 'kg/m³'}</small>
          </strong>
          <p>
            {forecast
              ? risk
                ? 'Error medio del pronóstico de las 20:00 en las 24 lecturas siguientes.'
                : 'Error medio del modelo estable en las 4 horas anteriores.'
              : 'Una única prueba con el último mes reservado. La precisión futura puede variar.'}
          </p>
          {(test || risk) && (
            <div className="pair">
              <span>
                Pronosticado <b>{risk ? num(priorCheck.estimate) : exact(test!.estimate)}</b>
              </span>
              <span>
                Observado <b>{risk ? num(priorCheck.actual) : exact(test!.actual)}</b>
              </span>
            </div>
          )}
        </section>
      )}
      {!wall && app.access.skillDemo && (
        <section className="sk-pilot">
          <h3>Piloto de skills</h3>
          <p>Prueba la misma vista con otros roles. Las preferencias son individuales.</p>
          <button className="link" onClick={open}>
            Probar otro perfil <ArrowUpRight size={14} />
          </button>
        </section>
      )}
      {marks.length > 0 && (!wall || !d) && (
        <section className="guide">
          <h3 className="label">Cómo leer el gráfico</h3>
          {marks.map(([type, label, help]) => (
            <div key={type}>
              <i className={'mark ' + type} />
              <span>
                {label}
                <small>{help}</small>
              </span>
            </div>
          ))}
        </section>
      )}
      {d && (!wall || !out) && (
        <section className="source-limit">
          <h3 className="label">Alcance del estudio</h3>
          <p>{d.limit}</p>
          {!wall && s.view === 'consumo' && (
            <p>
              {s.start === 0 && s.end === 5
                ? 'La variación semestral usa los valores sin redondear del estudio. El total de planta se pondera por volumen de chapa.'
                : 'Los valores mensuales están redondeados. El estudio solo publica el acumulado del semestre completo.'}
            </p>
          )}
          {!wall && <small>{d.locator}</small>}
        </section>
      )}
      {!wall && (
        <section className="rail-actions">
          <h3 className="label">Acciones</h3>
          {risk && (
            <button
              className="primary"
              onClick={() => app.change({ scenario: s.scenario === 'baseline' ? 'now' : 'baseline' })}
            >
              {s.scenario === 'baseline' ? 'Simular intervención' : 'Volver al pronóstico'}
              <ArrowRight size={15} />
            </button>
          )}
          {risk && profile.role === 'admin' && (
            <button className="secondary" onClick={alert}>
              Avisar al turno
            </button>
          )}
          <button className="secondary" onClick={decision}>
            Registrar decisión
          </button>
          <small>
            {!d ? 'Datos simulados para el taller.' : 'Consulta los supuestos en la fuente.'}{' '}
            {nextStep(s, profile.role)}
          </small>
        </section>
      )}
    </aside>
  );
}
