import React, { useEffect, useMemo, useRef, useState, useContext, createContext } from 'react';
import { A2uiSurface, createComponentImplementation as implement } from '@a2ui/react';
import { Catalog, MessageProcessor } from '@a2ui/web_core';
import { CommonSchemas as C } from '@a2ui/web_core/v1_0';
import { z } from 'zod';
import * as echarts from 'echarts/core';
import { LineChart, BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, MarkLineComponent, AriaComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import { BASE, PLY as PRO, FORE as SENS } from './contract';
echarts.use([
  LineChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  AriaComponent,
  MarkLineComponent,
  SVGRenderer,
]);
const fmt = (x, d = 0) =>
  new Intl.NumberFormat('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d }).format(x);
const usd = (x, d = 2) => 'US$' + fmt(x, d);
const names = { line1: 'Línea 1', line2: 'Línea 2', value: 'Planta' };
const Series = createContext(null);
function Select({ label, value, items, onChange, k = '' }) {
  return (
    <label className={'sel ' + k}>
      <span>{label}</span>
      <select
        aria-label={label}
        disabled={k === 'fixed'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {Object.entries(items).map(([id, v]) => (
          <option key={id} value={id}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
function Caption({ children }) {
  return <div className="caption">{children}</div>;
}
function Question({ children, onClick, disabled = false, kind = '', ...rest }) {
  return (
    <button className={'btn ' + kind} disabled={disabled} onClick={onClick} {...rest}>
      {children}
    </button>
  );
}
function Dialog({ title, children, close, wide = false }) {
  const modal = useRef();
  useEffect(() => {
    modal.current.showModal();
    let d = modal.current;
    return () => d.close();
  }, []);
  return (
    <dialog
      className={wide ? 'wide' : ''}
      ref={modal}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label={title}
    >
      <div className="dialog-header">
        <h2>{title}</h2>
        <button type="button" className="x" aria-label="Cerrar" onClick={close}>
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
function Chart({ options, label, height = 231 }) {
  const el = useRef();
  useEffect(() => {
    let c = echarts.init(el.current, null, { renderer: 'svg' });
    c.setOption({
      animation: false,
      textStyle: { fontFamily: 'DM Sans Variable, sans-serif' },
      aria: { enabled: true },
      ...options,
    });
    const ob = new ResizeObserver(() => c.resize());
    ob.observe(el.current);
    return () => {
      ob.disconnect();
      c.dispose();
    };
  }, [JSON.stringify(options)]);
  return <div ref={el} className="cv-chart" style={{ height }} aria-label={label} />;
}
const D = C.DynamicString,
  N = C.DynamicNumber,
  A = C.Action;
const mk = (name, shape, render, desc) =>
  implement({ name, schema: z.object(shape).describe(desc || name) }, render);
const list = z
  .array(z.object({ label: D, line1: N.optional(), line2: N.optional(), value: N.optional() }))
  .min(1)
  .max(500);
const frame = mk('Panel', { children: C.ChildList }, ({ props, buildChild }) => (
  <div className="surface">
    {props.children.map((id) => (
      <React.Fragment key={id}>{buildChild(id)}</React.Fragment>
    ))}
  </div>
));
function Trend({ props: p }) {
  const { line, showSkill, threshold } = useContext(Series);
  const keys = Object.keys(names).filter((k) => Number.isFinite(p.rows[0][k]));
  const shown = [...keys.filter((k) => k !== line), line];
  let map = { line1: '#798f96', line2: '#047f68', value: '#a76023' };
  const option = {
    grid: { top: 20, right: 28, left: 55, bottom: 36 },
    color: keys.map((k) => map[k]),
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: p.rows.map((x) => x.label.slice(0, 3)),
      axisLabel: { fontSize: 13, color: '#47635c', margin: 14 },
      axisTick: { show: false },
      axisLine: { show: false },
    },
    yAxis: {
      type: 'value',
      min: 800,
      max: 1200,
      interval: 100,
      axisLabel: { formatter: (v) => fmt(v), color: '#607e78', fontSize: 12 },
      splitLine: { lineStyle: { color: '#dce6e1' } },
    },
    tooltip: { trigger: 'axis', renderMode: 'richText' },
    series: shown.map((k) => ({
      name: names[k],
      data: p.rows.map((x) => x[k]),
      type: 'line',
      symbolSize: k === line ? 9 : 6,
      symbol: k === line ? 'circle' : k === 'value' ? 'diamond' : 'emptyCircle',
      lineStyle: { width: k === line ? 3.7 : 2, type: k === 'value' ? 'dashed' : 'solid' },
      itemStyle: { color: map[k] },
      emphasis: { focus: 'series' },
      ...(k === line && showSkill
        ? {
            markLine: {
              silent: true,
              symbol: 'none',
              label: {
                show: true,
                position: 'insideStartTop',
                formatter: 'Mi referencia ' + fmt(threshold),
                color: '#004935',
              },
              lineStyle: { color: '#0c6651', type: 'dotted' },
              data: [{ yAxis: threshold }],
            },
          }
        : {}),
    })),
  };
  return (
    <>
      <div className="legend">
        {keys.map((k) => (
          <span key={k} style={{ color: map[k] }}>
            <b>{k === 'value' ? '┄' : '━'}</b> {names[k]}
          </span>
        ))}
      </div>
      <Chart
        label="Historial mensual de consumo específico"
        options={option}
        height={window.innerHeight <= 820 ? 158 : 186}
      />
    </>
  );
}
const curve = mk(
  'SteamTrend',
  { rows: list },
  Trend,
  'Comparar series históricas que tienen la misma unidad y frecuencia.',
);
const dataTable = mk(
  'DataTable',
  { rows: list, unit: D },
  ({ props: p }) => {
    const { line } = useContext(Series);
    const keys = Object.keys(names).filter((k) => Number.isFinite(p.rows[0][k]));
    return (
      <div className="overflow">
        <table className="numbers">
          <caption>Consumo específico en {p.unit}</caption>
          <thead>
            <tr>
              <th>Mes</th>
              {keys.map((k) => (
                <th key={k}>{names[k]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {p.rows.map((r, i) => (
              <tr key={i}>
                <th scope="row">{r.label}</th>
                {keys.map((k) => (
                  <td className={k === line ? 'hi' : ''} key={k}>
                    {fmt(r[k])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  },
  'Usar con valores exactos y unidades comparables. No mezclar simulaciones con observaciones.',
);
const alert = mk(
  'Alert',
  { message: D },
  ({ props }) => (
    <div className="advice" role="note">
      {props.message}
    </div>
  ),
  'Indicar límites de los datos. La alerta no activa equipos.',
);
const viewLink = mk(
  'DashboardLink',
  { title: D, action: A },
  ({ props }) => (
    <Question kind="line" onClick={() => props.action()}>
      {props.title}
    </Question>
  ),
  'Navegar con filtros validados por el anfitrión a un destino registrado.',
);
const actionButton = mk(
  'ActionButton',
  { text: D, action: A },
  ({ props }) => (
    <Question kind="mainbutton" onClick={() => props.action()}>
      {props.text}
    </Question>
  ),
  'Proponer una revisión para el propietario de la sesión.',
);
function Confirmation({ props: p }) {
  const { actor, proposal, busy } = useContext(Series);
  if (!proposal) return null;
  return (
    <Dialog title="Confirmar revisión" close={() => p.no()}>
      <p>{p.effect}</p>
      <p>
        Perfil de {actor} · Vence a las {new Date(proposal.expires).toLocaleTimeString('es-CL')}.
      </p>
      <p className="advice">
        El acuse queda registrado en esta simulación. El sensor y los equipos siguen sin cambios.
      </p>
      <div className="actions">
        <Question disabled={busy} onClick={() => p.no()}>
          Cancelar
        </Question>
        <Question disabled={busy} kind="mainbutton" onClick={() => p.yes()}>
          Confirmar acuse
        </Question>
      </div>
    </Dialog>
  );
}
const review = mk(
  'ConfirmationCard',
  { effect: D, yes: A, no: A },
  Confirmation,
  'Pedir una decisión informada con efecto, responsable y vencimiento visibles.',
);
const reading = mk('Reading', { time: D, now: N, limit: N }, ({ props: p }) => (
  <div className="reading">
    <h2>
      S31 podría superar {p.limit} puntos a las {p.time}
    </h2>
    <p>
      Lectura simulada a medianoche de {fmt(p.now, 1)} puntos. La estimación corresponde al escenario base.
    </p>
  </div>
));
const cross = mk('Crossing', { before: D, center: D, after: D }, ({ props: p }) => (
  <div className="escenarios">
    {[
      [p.before, 'Temprano'],
      [p.center, 'Central'],
      [p.after, 'Tardío'],
    ].map(([v, k]) => (
      <div key={v}>
        <Caption>{k}</Caption>
        <strong>{v}</strong>
      </div>
    ))}
  </div>
));
const base = new Catalog(BASE, '1.0', [frame, dataTable, alert, viewLink, actionButton, review, reading], []);
const ext = new Catalog(PRO, '1.0', [curve], []),
  sensorCat = new Catalog(SENS, '1.0', [cross], []);
function Official({ wire, onAction }) {
  const ref = useRef(onAction);
  ref.current = onAction;
  const proc = useMemo(() => {
    const p = new MessageProcessor([base, ext, sensorCat]);
    p.model.onAction.subscribe((a) => ref.current(a.name, a.context?.proposalId));
    p.model.onError.subscribe((e) => console.error(e.code, e.message));
    p.processMessages(wire.messages);
    return p;
  }, [JSON.stringify(wire)]);
  const surface = Array.from(proc.model.surfacesMap.values())[0];
  return surface ? <A2uiSurface surface={surface} key={surface.id} /> : <p>Panel no disponible</p>;
}
export function Surface({ wire, onAction, line, threshold, showSkill, actor, busy }) {
  if (!wire.messages.length) {
    const f = wire.facts;
    return (
      <section className="cv-text">
        <Caption>Texto verificado</Caption>
        <p>
          {f.product === 'plywood'
            ? f.rows
                .map(
                  (r) =>
                    r.label +
                    ' · ' +
                    Object.keys(names)
                      .filter((k) => Number.isFinite(r[k]))
                      .map((k) => names[k] + ' ' + fmt(r[k]) + ' ' + f.unit)
                      .join(', ') +
                    '.',
                )
                .join(' ')
            : 'S31 marca ' +
              fmt(f.now, 1) +
              ' puntos. El cruce de ' +
              f.limit +
              ' puntos se estima a las ' +
              f.p50 +
              ' con un rango de ' +
              f.p10 +
              ' a ' +
              f.p90 +
              '.'}
        </p>
        <p className="advice">{f.notice}</p>
      </section>
    );
  }
  return (
    <Series.Provider value={{ line, showSkill, threshold, actor, proposal: wire.incident?.proposal, busy }}>
      <Official wire={wire} onAction={onAction} />
    </Series.Provider>
  );
}
export { Chart, Dialog, Select, Caption, Question, fmt };
