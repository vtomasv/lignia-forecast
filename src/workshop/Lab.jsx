import { useEffect, useState } from 'react';
import { Chart, Caption, Select, Question, fmt } from './Surface';
import bench from './evidence.json';
import refs from './references.json';
import pages from './guide.json';
import { admission, defaults, effort, costs } from './calculo.mjs';
const usd = (x, d = 2) => 'US$' + fmt(x, d);
const initial = (key, fallback) => {
  try {
    return JSON.parse(sessionStorage.getItem('lignia.lab.' + key)) ?? fallback;
  } catch {
    return fallback;
  }
};
function stored(key, value) {
  const [v, set] = useState(() => initial(key, value));
  useEffect(() => {
    try {
      sessionStorage.setItem('lignia.lab.' + key, JSON.stringify(v));
    } catch {}
  }, [key, v]);
  return [v, set];
}
function Table({ head, body, num = [] }) {
  return (
    <div className="overflow">
      <table className="generic">
        <thead>
          <tr>
            {head.map((v, i) => (
              <th key={i} className={num.includes(i) ? 'rightNumber' : ''}>
                {v}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j} className={num.includes(j) ? 'rightNumber' : ''}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Overview({ title, sub, children }) {
  return (
    <div className="overview">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      {children}
    </div>
  );
}
function Range({ label, unit = '', value, onChange, min = 0, max = 100, step = 1, d = 0 }) {
  return (
    <label className="threshold sim">
      <span>
        {label}
        <b>
          {fmt(value, d)}
          {unit}
        </b>
      </span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
      />
    </label>
  );
}
function Bars({ cats, vals, unit = 'ms', height = 210 }) {
  const option = {
    grid: { left: 147, right: 89, bottom: 16, top: 12 },
    xAxis: { type: 'value', show: false },
    yAxis: {
      type: 'category',
      data: cats,
      inverse: true,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: '#184c41', fontSize: 12 },
    },
    series: [
      {
        type: 'bar',
        barMaxWidth: 30,
        label: {
          show: true,
          position: 'right',
          fontWeight: 700,
          color: '#194038',
          fontSize: 12,
          formatter: (o) => fmt(o.value, unit === 'ms' ? 2 : 2) + ' ' + unit,
        },
        data: vals.map((v, i) => ({
          value: v,
          itemStyle: { color: ['#7b908d', '#277a6a', '#005041', '#cc7c3a'][i] },
        })),
      },
    ],
  };
  return (
    <Chart height={height} options={option} label={cats.map((c, i) => c + ' ' + vals[i] + unit).join(', ')} />
  );
}
function Bench() {
  const [pattern, set] = useState('repeated'),
    [slots, update] = useState(4);
  const titles = ['Sin caché', 'Privada con TTL', 'Privada agrupada', 'Por alcance común'];
  const filtered = bench.summary.filter((r) => r.pattern === pattern);
  const f = admission(false, slots),
    rr = admission(true, slots),
    rate = (x) => fmt(x / 1000, 1) + ' s';
  return (
    <section className="content">
      <Overview
        title="Inferencia multiusuario"
        sub="Compara el coordinador del dashboard con un ensayo de dos servidores y una simulación de cola. El tráfico es sintético. Ninguna de estas mediciones incluye el tiempo de un modelo generativo."
      >
        <Select
          label="Tráfico observado en el ensayo"
          value={pattern}
          onChange={set}
          items={{ repeated: 'Consultas repetidas', unique: 'Consultas distintas' }}
        />
      </Overview>
      <div className="paper">
        <Caption>Dashboard · Coordinador A2A en memoria</Caption>
        <h2>
          {pattern === 'repeated'
            ? 'La caché privada evita 192 de 240 lecturas'
            : 'Con fechas distintas se mantienen las 240 lecturas'}
        </h2>
        <Table
          head={[
            'Ejecución',
            'Lecturas sin y con caché',
            'p95 con TTL de 0 s',
            'p95 con TTL de 30 s',
            'Pares con menor p95',
          ]}
          num={[1, 2, 3, 4]}
          body={bench.coordinator.map((group, i) => {
            const data = group.find(
              (item) => item.pattern === (pattern === 'repeated' ? 'repeated' : 'distinct'),
            );
            return [
              i === 0 ? 'Inicial' : 'Réplica',
              data.off.loads + ' → ' + data.private.loads,
              fmt(data.off.p95[1], 3) + ' ms',
              fmt(data.private.p95[1], 3) + ' ms',
              data.faster + ' de 20',
            ];
          })}
        />
        <p>
          Mediana de 20 tandas por política en cada ejecución. Cada tanda alterna las ofertas de interfaz con
          24 perfiles en diez ráfagas. La versión del tablero cambia a mitad del ensayo. Las fechas{' '}
          {pattern === 'repeated' ? 'se repiten.' : 'cambian en cada ráfaga.'}
        </p>
        <p className="smallnote">
          Se mide desde la entrada al coordinador hasta que devuelve los datos y la interfaz. La prueba
          excluye Socket.IO, el navegador y el proveedor. Dos procesos en el mismo Mac con Apple M3 Max y Node
          26.10.0. Para reproducir, ejecuta <code>npm run bench:room</code>.
        </p>
      </div>
      <div className="double space">
        <div className="paper">
          <Caption>Dos servidores HTTP de prueba / {filtered[0].runs} repeticiones por política</Caption>
          <h2>Latencia p95 por turno</h2>
          <Bars vals={filtered.map((r) => r.p95[1])} cats={titles} />
          <p className="smallnote">
            Mediana inferior del p95 de cada tanda. Un turno incluye viaje A2A al coordinador y, cuando
            corresponde, al producto. El servicio de prueba espera 12 ms y admite cuatro lecturas en paralelo.
          </p>
        </div>
        <div className="paper">
          <Caption>24 usuarios / 5 ráfagas de 48 turnos</Caption>
          <h2>Lecturas por cada 240 turnos</h2>
          <Table
            head={['Política', 'Origen', 'Unidas', 'Aciertos']}
            body={filtered.map((r, i) => [titles[i], r.loads[1], r.joined[1], r.hits[1]])}
            num={[1, 2, 3]}
          />
          <p>
            {pattern === 'repeated'
              ? 'Una solicitud puede unirse a otra en curso. El producto vuelve a leer al cambiar la versión de datos o de permisos.'
              : 'Al cambiar cada clave, desaparece la reutilización. La diferencia de tiempos incluye el ruido de ejecución.'}
          </p>
        </div>
      </div>
      <details>
        <summary>Método, dispersión y límites de la muestra</summary>
        <p>
          La secuencia repite las mismas personas en dos organizaciones de prueba con dos líneas por
          organización. Las ráfagas 1, 3 y 4 empiezan respectivamente con caché fría, datos actualizados y
          política actualizada. Una ejecución inicial por modalidad de tráfico queda fuera. Las políticas
          rotan de orden. En el control sin repeticiones cada turno tiene un identificador de escenario
          distinto.
        </p>
        <Table
          head={['Política', 'p50 mediano', 'p95 mínimo', 'p95 máximo', 'p99 mediano']}
          body={filtered.map((r, i) => [
            titles[i],
            fmt(r.p50[1], 2),
            fmt(r.p95[0], 2),
            fmt(r.p95[2], 2),
            fmt(r.p99[1], 2),
          ])}
          num={[1, 2, 3, 4]}
        />
        <p>
          Valores en ms. Los extremos resumen las repeticiones y no son intervalos de confianza. La política
          compartida recibe del servidor una proyección idéntica de lectura. No se comparte texto, historial
          ni acuses. La pertenencia y la revisión se verifican de nuevo al entregar.
        </p>
      </details>
      <div className="paper space">
        <Caption>Simulación discreta / cola de la aplicación</Caption>
        <h2>¿Quién espera durante una ráfaga?</h2>
        <div className="double">
          <div>
            <p>
              El equipo A envía 24 trabajos de dos segundos al inicio. El B envía 12 de 400 ms una décima de
              segundo después. Un trabajo conserva su lugar hasta completar. Cada política recibe exactamente
              la misma carga.
            </p>
            <Range label="Plazas en paralelo" min={1} max={16} value={slots} onChange={update} />
          </div>
          <div>
            <Table
              head={['Admisión', 'p95 de A', 'p95 de B', 'Fin']}
              body={[
                ['Por llegada', rate(f.a95), rate(f.b95), rate(f.end)],
                ['Alternada', rate(rr.a95), rate(rr.b95), rate(rr.end)],
              ]}
              num={[1, 2, 3]}
            />
            <p className="smallnote">
              El p95 mide la espera antes del servicio. Fin mide el tiempo hasta completar la última
              solicitud. Alternar equipos no implementa VTC ni modela la GPU.
            </p>
          </div>
        </div>
      </div>
      <div className="paper space">
        <Caption>Composición local / SDK de A2UI</Caption>
        <h2>La representación que genera el modelo</h2>
        <Table
          head={['Filas', 'JSON en tokens', 'Express en tokens', 'Enlaces', 'Compilación inversa']}
          num={[0, 1, 2, 3]}
          body={bench.series.map((x) => [
            x.n,
            fmt(x.direct.tokens),
            fmt(x.express.tokens),
            x.bindings,
            'Igual',
          ])}
        />
        <p>
          Contador o200k_base. Solo se compara la estructura que recibe el compilador con el JSON compacto que
          produce. Los datos, la entrada y los reintentos quedan fuera. Una plantilla elegida por código evita
          generar esta estructura.
        </p>
      </div>
    </section>
  );
}
function Models() {
  const [x, set] = stored('costes', defaults);
  const c = costs(x),
    range = (k, label, min, max, step = 1, unit = '', d = 0) => (
      <Range
        key={k}
        value={x[k]}
        label={label}
        min={min}
        max={max}
        step={step}
        unit={unit}
        d={d}
        onChange={(val) => set({ ...x, [k]: val })}
      />
    );
  return (
    <section className="content">
      <Overview
        title="Costo y capacidad del piloto"
        sub="Escenario editable en dólares de EE. UU. para dimensionar el trabajo. Todas las tasas de uso y dedicación son supuestos."
      >
        <Question onClick={() => set(defaults)}>Restablecer</Question>
      </Overview>
      <div className="cost-grid">
        <div className="paper">
          <Caption>Supuestos de demanda</Caption>
          {range('people', 'Usuarios', 50, 5000, 50)}
          {range('turns', 'Turnos por usuario y día', 1, 100)}
          {range('days', 'Días de uso por mes', 1, 31)}
          {range('modelShare', 'Turnos que usan modelo', 0, 100, 1, ' %')}
          {range('calls', 'Llamadas por turno con modelo', 1, 4, 0.1, '', 1)}
          <hr />
          <Caption>Media de tokens por llamada</Caption>
          {range('input', 'Entrada total', 1000, 12000, 100)}
          {range('prefix', 'Prefijo elegible, limitado a la entrada', 0, 8000, 100)}
          {range('readPct', 'Lecturas sobre ese prefijo', 0, 100, 0.01, ' %', 1)}
          {range('output', 'Salida facturable', 100, 3500, 50)}
          <details>
            <summary>Tarifas, GPU y operación</summary>
            {['normal', 'read', 'write', 'gen', 'gpu', 'hours', 'replicas', 'infra', 'ops', 'rate'].map(
              (k, i) => (
                <label key={k} className="field">
                  {
                    [
                      'Entrada / millón',
                      'Reutilización / millón',
                      'Escritura / millón',
                      'Salida / millón',
                      'USD por GPU y hora',
                      'Horas por mes',
                      'Réplicas',
                      'Plataforma mensual',
                      'Días de operación',
                      'USD por jornada',
                    ][i]
                  }
                  <input
                    type="number"
                    min={k === 'replicas' ? 1 : 0}
                    value={x[k]}
                    step="any"
                    onChange={(e) => set({ ...x, [k]: Math.max(k === 'replicas' ? 1 : 0, +e.target.value) })}
                  />
                </label>
              ),
            )}
          </details>
        </div>
        <div>
          <div className="paper darkpaper">
            <Caption>API de texto / {fmt(c.ext)} llamadas por mes</Caption>
            <div className="principal">{usd(c.infer)}</div>
            <p>
              Para {fmt(c.total)} turnos al mes. El costo unitario de inferencia es {usd(c.unit, 7)} por
              llamada.
            </p>
          </div>
          <div className="paper space">
            <h2>Comparación mensual</h2>
            <Table
              head={['Escenario', 'USD al mes']}
              num={[1]}
              body={[
                ['Una llamada por turno, sin caché', usd(c.all)],
                ['Ruta selectiva sin prefijo', usd(c.routed)],
                ['Ruta selectiva con prefijo', usd(c.infer)],
                ['Alquiler de GPU', usd(c.gpu)],
                ['Operación y plataforma comunes', usd(c.common)],
                ['Total con API', usd(c.spend)],
                ['Total con GPU y un día adicional de soporte', usd(c.gpuTotal)],
              ]}
            />
            <p className="smallnote">
              {c.breakEven !== null
                ? 'El cómputo se igualaría al alcanzar ' + fmt(c.breakEven) + ' llamadas mensuales.'
                : 'Con tarifa unitaria nula no hay umbral de equilibrio.'}{' '}
              Falta comprobar calidad, capacidad y redundancia.
            </p>
          </div>
        </div>
        <div className="paper">
          <Caption>Carga en una hora punta</Caption>
          {range('active', 'Usuarios activos', 10, 2000, 10)}
          {range('interval', 'Pausa entre inicios', 5, 120, 1, ' s')}
          {range('mean', 'Duración media del turno', 1, 30, 1, ' s')}
          {range('context', 'Tokens por secuencia', 1024, 16384, 1024)}
          <Table
            head={['Medida', 'Valor']}
            body={[
              ['Turnos/s', fmt(c.rate, 1)],
              ['Turnos simultáneos', fmt(c.means, 1)],
              ['Llamadas/s al modelo', fmt(c.modelRate, 1)],
              ['KV por secuencia', fmt(c.kvMiB) + ' MiB'],
              ['KV con 32 secuencias', fmt(c.kvGiB32, 1) + ' GiB'],
            ]}
            num={[1]}
          />
          <p className="smallnote">
            La ley de Little usa medias en régimen estable. La KV de Qwen3-8B se estima a dos bytes por
            elemento. Sumar pesos, espacio de trabajo y margen. La demanda de punta es independiente del
            volumen mensual.
          </p>
        </div>
      </div>
      <details>
        <summary>Cálculo completo y fuentes de precio</summary>
        <p>
          La referencia de API usa las tarifas de texto de GPT-6 Luna y la de GPU usa una A100 de 40 GB en
          Lambda. El modelo configurado en el servidor puede ser distinto. Cada llamada usa en promedio{' '}
          {fmt(x.input - c.hit - c.write)} tokens normales, {fmt(c.hit)} reutilizados, {fmt(c.write)} de
          escritura y {fmt(x.output)} de salida. Se multiplica cada cantidad por su tarifa por millón. Los
          tramos de entrada son excluyentes. El prefijo declarado es la media elegible sobre todas las
          llamadas, no una regla para forzar que una solicitud sea almacenable.
        </p>
        <p>
          La base mensual incluye US$150 de servicios, US$120 de base de datos, US$40 de caché y US$60 de
          observabilidad, más dos jornadas de soporte por defecto. Son provisiones internas ilustrativas. La
          alternativa con GPU añade una jornada. Excluye voz, impuestos, integraciones corporativas nuevas y
          transferencia de datos. La comparación presupone capacidad y calidad equivalentes, que deben
          medirse.
        </p>
        <Sources ids="price pp gpuprice qwen little" />
      </details>
      <div className="paper space">
        <Caption>Estimación de ingeniería</Caption>
        <h2>
          {c.days.join(' a ')} jornadas, de {usd(c.build[0], 0)} a {usd(c.build[1], 0)}
        </h2>
        <Table head={['Alcance', 'Responsable', 'Trabajo', 'Mín.', 'Máx.']} body={effort} num={[3, 4]} />
        <p>
          Solo lectura consume {c.readDays.join(' a ')} jornadas. Los dos últimos renglones requieren
          verificar la identidad y la escritura. Con la opción de API, la construcción y doce meses de
          operación sumarían {usd(c.year[0])} a {usd(c.year[1])}.
        </p>
      </div>
    </section>
  );
}
function Sources({ ids }) {
  return (
    <div className="sourceLinks">
      {ids
        .split(' ')
        .filter((id) => refs[id])
        .map((id) => (
          <a key={id} href={refs[id].url} target="_blank" rel="noreferrer">
            {refs[id].title}
          </a>
        ))}
    </div>
  );
}
function References() {
  const [v, set] = useState(''),
    [t, type] = useState('all');
  const categories = [...new Set(Object.values(refs).map((r) => r.type))];
  const matches = Object.entries(refs).filter(
    ([k, r]) =>
      (t === 'all' || t === r.type) && Object.values(r).join(' ').toLowerCase().includes(v.toLowerCase()),
  );
  return (
    <section className="content">
      <Overview
        title="Bibliografía comentada"
        sub="Corte al 28 de diciembre de 2026. Se distingue el aporte de cada referencia de su aplicabilidad a Lignia."
      />
      <div className="toolbar">
        <input
          type="search"
          aria-label="Buscar fuente"
          value={v}
          placeholder="Buscar por tema, autor o tecnología"
          onChange={(e) => set(e.target.value)}
        />
        <Select
          label="Tipo de evidencia"
          items={Object.fromEntries([['all', 'Todos'], ...categories.map((c) => [c, c])])}
          onChange={type}
          value={t}
        />
        <b className="right">{matches.length} referencias</b>
      </div>
      <div className="paper">
        {matches.map(([k, r]) => (
          <div key={k} id={'ref-' + k} className="ref">
            <div>
              <Caption>{r.type}</Caption>
              <a href={r.url} target="_blank" rel="noreferrer">
                {r.title}
              </a>
            </div>
            <div>
              <p>{r.note}</p>
              <p className="smallnote">{r.limit}</p>
            </div>
          </div>
        ))}
        {!matches.length && <p>Sin coincidencias. Prueba con otra palabra.</p>}
      </div>
    </section>
  );
}
function Research() {
  const [active, set] = useState(0);
  const tab = pages[active] || pages[0];
  if (!tab) return null;
  return (
    <section className="content">
      <Overview
        title="Guía de la reunión"
        sub="Siete recorridos para comprobar la arquitectura en el Canvas. Cambiar de sección conserva el hilo."
      />
      <div className="toc">
        <nav>
          {pages.map((p, i) => (
            <button key={i} aria-current={i === active ? 'page' : undefined} onClick={() => set(i)}>
              {p.name}
            </button>
          ))}
        </nav>
        <div className="paper readingText">
          {pages.map((p, i) => (
            <article key={p.name} className={active === i ? 'current' : ''}>
              <Caption>{p.name}</Caption>
              <h1>{p.title}</h1>
              <p className="lead">{p.intro}</p>
              {p.items.map(([label, body], j) => (
                <div key={j}>
                  <h3>{label}</h3>
                  {Array.isArray(body) ? (
                    <Table head={body[0]} body={body.slice(1)} />
                  ) : body.startsWith('~~~') ? (
                    <pre>{body.slice(3)}</pre>
                  ) : (
                    body.split('\n').map((v, n) => <p key={n}>{v}</p>)
                  )}
                </div>
              ))}
              <h3>Fuentes y código</h3>
              <Sources ids={p.refs} />
              <div className="actions end">
                <Question
                  disabled={i === 0}
                  onClick={() => {
                    set(i - 1);
                    window.scrollTo(0, 0);
                  }}
                >
                  Anterior
                </Question>
                <Question
                  disabled={i === pages.length - 1}
                  onClick={() => {
                    set(i + 1);
                    window.scrollTo(0, 0);
                  }}
                >
                  Siguiente
                </Question>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
function Minutes({ scope }) {
  const ds = pages.filter((p) => p.name.match(/^D[1-7] /));
  const [act, set] = stored('acta.' + scope, {});
  function change(k, a, v) {
    set({ ...act, [k]: { ...(act[k] || {}), [a]: v } });
  }
  const row = (r, i) => [
    r.name,
    r.motion,
    act[i]?.status || 'Pendiente',
    act[i]?.owner || '',
    act[i]?.date || '',
    act[i]?.note || '',
  ];
  function download() {
    const list = [
      ['Decisión', 'Propuesta', 'Dictamen', 'Responsable', 'Fecha', 'Condición u objeción'],
      ...ds.map(row),
    ];
    const csv = list
      .map((r) =>
        r
          .map(
            (v) =>
              '"' + (/^(?:\s*[=+@\-]|[\t\r\n])/.test(v) ? "'" : '') + String(v).replace(/"/g, '""') + '"',
          )
          .join(';'),
      )
      .join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Acta_Lignia.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  return (
    <section className="content">
      <Overview
        title="Registro de acuerdos"
        sub="Cada decisión parte pendiente. Los cambios permanecen en la pestaña si el navegador permite guardarlos. Descarga el acta antes de cerrar."
      >
        <Question kind="mainbutton" onClick={download}>
          Descargar CSV
        </Question>
      </Overview>
      <div className="paper">
        {ds.map((p, i) => (
          <div key={p.name} className="act">
            <div>
              <h3>{p.name}</h3>
              <p>{p.motion}</p>
            </div>
            <Select
              label="Dictamen"
              value={act[i]?.status || 'Pendiente'}
              items={Object.fromEntries(
                ['Pendiente', 'Aprobada', 'Condicionada', 'Revisar', 'Descartada'].map((s) => [s, s]),
              )}
              onChange={(v) => change(i, 'status', v)}
            />
            <label className="sel">
              Responsable
              <input
                type="text"
                value={act[i]?.owner || ''}
                onChange={(e) => change(i, 'owner', e.target.value)}
              />
            </label>
            <label className="sel">
              Fecha
              <input
                type="date"
                value={act[i]?.date || ''}
                onChange={(e) => change(i, 'date', e.target.value)}
              />
            </label>
            <label className="sel">
              Condición u objeción
              <textarea
                rows={2}
                value={act[i]?.note || ''}
                onChange={(e) => change(i, 'note', e.target.value)}
              />
            </label>
          </div>
        ))}
      </div>
    </section>
  );
}
export { Bench, Models, References, Research, Minutes };
