import { datasets, sources, graph } from './evidence.mjs';

const concepts = [
  { term: 'Trampa de vapor', aliases: ['trampa', 'trampas', 'purgador', 'purgadores'], data: ['trampas'], definition: 'Activo de drenaje de condensado. El catastro distingue la cantidad deficiente y el total registrado en cada sector.' },
  { term: 'Consumo específico', aliases: ['consumo especifico', 'vapor por m3', 'vapor especifico', 'kg/m3', 'intensidad de vapor'], data: ['consumo'], definition: 'Cantidad de vapor por volumen de chapa producido en el mismo período. La unidad de esta serie es kg/m³.' },
  { term: 'Dispersión', aliases: ['dispersion', 'variabilidad', 'desviacion estandar', 'estabilidad', 'recambio'], data: ['estabilidad'], definition: 'Variación de una señal alrededor de su media. El estudio compara la desviación estándar de dos ventanas.' },
  { term: 'Aislación térmica', aliases: ['aislacion', 'aislamiento', 'mantos', 'potencial termico', 'vapor recuperable'], data: ['potencial'], definition: 'En este estudio, la aislación de cañerías y los mantos de válvulas tienen un potencial anual calculado mediante un modelo.' },
  { term: 'Número kappa', aliases: ['kappa', 'deslignificacion', 'panel de sensores'], data: ['kappa'], definition: 'Indicador relacionado con la lignina residual en la pulpa. El catálogo incluye resultados de uso de una interfaz predictiva.' },
  { term: 'Cambio de medio', aliases: ['cambios de medio', 'cambio de medio', 'traspasos', 'flujo forestal', 'mapa por rol'], data: ['forestal'], definition: 'Paso entre dos medios de información en la coordinación forestal. El artículo compara dos flujos del caso austríaco.' }
];

const sourceMap = new Map(sources.map(source => [source.id, source]));
const datasetIds = new Set(datasets.map(dataset => dataset.id));
const nodeMap = new Map(graph.nodes.map(node => [node.id, node]));
const exampleQueries = [
  '¿Qué sectores concentran trampas deficientes?',
  '¿Qué evidencia conecta el secador AK2 con el recambio y el catastro?',
  '¿Cuánto ahorro medido se consiguió con la aislación?'
];
const stop = new Set('a al ante antes bajo con contra cual cuales cuanto cuantos cuanta cuantas de del desde donde despues el ella ellas ello ellos en entre era es esa ese esta este estos estas fue hay hasta la las le lo los mas me mi muy o para por porque que quien se segun si sin sobre su sus un una unos unas y como necesito dime muestra muestrame explique explicame quiero saber evidencia evidencias disponible datos dato fuente estudio documenta documentado registros registro relacion relaciona relacionan conectar conecta conectan hay planta proceso activo cmpc plywood ano'.split(' '));
const numberFormat = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 4, useGrouping: true });
function normal(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/³/g, '3').replace(/[^a-z0-9]+/g, ' ').trim();
}
function stem(word) {
  if (word.length > 5 && word.endsWith('ores')) return word.slice(0, -2);
  if (word.length > 4 && word.endsWith('s')) return word.slice(0, -1);
  return word;
}
function words(text) {
  return new Set(normal(text).split(' ').filter(t => t && !stop.has(t)).map(stem));
}
function hasPhrase(text, phrase) {
  return (' ' + text + ' ').includes(' ' + normal(phrase) + ' ');
}
function overlap(set, terms) {
  return [...terms].filter(term => set.has(term));
}
function vocabFor(q) {
  return concepts.filter(concept => concept.aliases.some(alias => hasPhrase(q, alias)));
}
function scoped(dataset, filters) {
  return ['plant', 'process', 'asset'].every(key => !filters[key] || filters[key] === dataset.context[key]) &&
    (!filters.evidenceType || filters.evidenceType === dataset.kind);
}
function rankLexical(dataset, query, conceptsFound) {
  const primary = words([dataset.title, dataset.question, dataset.id].join(' '));
  const fields = words([dataset.context.asset, dataset.context.process, dataset.definition, dataset.grain, ...dataset.rows.map(row => row.label)].join(' '));
  const matches = overlap(primary, query);
  const extra = overlap(fields, query).filter(term => !matches.includes(term));
  const conceptsMatched = conceptsFound.filter(concept => concept.data.includes(dataset.id));
  return { score: matches.length * 3 + extra.length + conceptsMatched.length * 5, terms: [...matches, ...extra], concepts: conceptsMatched.map(x => x.term) };
}

const graphIndex = new Map();
for (const edge of graph.edges) {
  if (!nodeMap.has(edge.from) || !nodeMap.has(edge.to)) continue;
  for (const id of [edge.from, edge.to]) {
    if (!graphIndex.has(id)) graphIndex.set(id, []);
    graphIndex.get(id).push(edge);
  }
}
function rankSeeds(query, raw, conceptsFound) {
  return graph.nodes.filter(node => !datasetIds.has(node.id) && !sourceMap.has(node.id)).map(node => {
    const labels = [node.label, ...(node.aliases ?? [])];
    const matches = overlap(words(labels.join(' ')), query).length;
    const phrase = labels.some(label => normal(label).length > 2 && hasPhrase(raw, label));
    const synonym = conceptsFound.some(concept => labels.some(label => normal(concept.term) === normal(label)));
    return { id: node.id, score: 2 * matches + Number(phrase) * 3 + Number(synonym) * 2 };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}
// A source is a terminal citation. Two unrelated assets sharing a paper cannot become neighbors through that citation.
function routesToDatasets(seeds, allowed) {
  const found = new Map();
  const allowedIds = new Set(allowed.map(dataset => dataset.id));
  const allowedSources = new Set(allowed.map(dataset => dataset.sourceId));
  for (const seed of seeds) {
    const queue = [{ id: seed.id, path: [] }];
    const visited = new Set([seed.id]);
    for (let i = 0; i < queue.length; i++) {
      const here = queue[i];
      if (here.path.length >= 2) continue;
      for (const edge of graphIndex.get(here.id) ?? []) {
        if (!allowedSources.has(edge.sourceId)) continue;
        const other = edge.from === here.id ? edge.to : edge.from;
        if (visited.has(other) || sourceMap.has(other)) continue;
        visited.add(other);
        const path = here.path.concat(edge);
        if (datasetIds.has(other)) {
          const bonus = seed.score / path.length;
          if (allowedIds.has(other) && bonus > (found.get(other)?.bonus ?? 0)) found.set(other, { bonus, path });
        } else {
          queue.push({ id: other, path });
        }
      }
    }
  }
  return found;
}
function filterRows(dataset, q) {
  const named = dataset.rows.filter(row => hasPhrase(q, row.label) || (row.month && hasPhrase(q, row.month)));
  if (named.length) return named;
  const t = words(q);
  const rowScore = row => overlap(words(row.label), t).length;
  const max = Math.max(0, ...dataset.rows.map(rowScore));
  if (max) return dataset.rows.filter(row => rowScore(row) === max);
  if (dataset.id === 'trampas') return [...dataset.rows].sort((a,b) => b.value-a.value);
  return dataset.rows;
}
function asksMeasuredSavings(q) {
  return /ahorr|beneficio|recuper/.test(q) && /medid|realizad|efectiv|comprob|verific|consigui|lograd|ahorro real\b|se recupero/.test(q);
}
function supportsMeasuredSavings(dataset) {
  return dataset.kind === 'Observado' && dataset.validatedClaim === 'ahorro-realizado';
}
function guard(q, eligible) {
  if (!eligible.length) return 'Los filtros o la planta solicitada dejan el catálogo sin fichas compatibles. Amplía el alcance o solicita una fuente de ese contexto.';
  const namedVariable = q.match(/\b(?:nivel|valor|medicion|concentracion) (?:de |del )(?:la |el )?([a-z0-9]+)/)?.[1];
  const catalogMetrics = new Set(['kappa', 'vapor', 'presion', 'temperatura', 'consumo', 'dispersion', 'aislacion', 'ahorro']);
  if (namedVariable && !catalogMetrics.has(namedVariable))
    return 'Las fichas de este catálogo no documentan la variable solicitada (' + namedVariable + '). El activo puede figurar en otras tablas con variables diferentes.';
  if (/\b(ahora|hoy|manana|ayer|actualmente)\b|tiempo real|proxim[oa] (turno|hora)|ultimo turno/.test(q))
    return 'Las fuentes reúnen episodios publicados. Para responder por ese turno o pronosticar otro hacen falta señales fechadas de la planta y, para un pronóstico, un modelo local validado.';
  const asksShift = /por turno|turno de (noche|dia|tarde)|turno nocturno|por hora|hora exacta|por minuto/.test(q);
  if (asksShift && !eligible.some(dataset => /hora|turno|minuto/.test(normal(dataset.grain))))
    return 'La granularidad de las fichas disponibles no permite resolver esa ventana. Identifica el turno, la marca de tiempo y la serie original que se necesitaría recuperar.';
  if (asksMeasuredSavings(q) && !eligible.some(supportsMeasuredSavings))
    return 'Se pidió un beneficio medido. El catálogo registra potencial térmico modelado y cambios observados de dispersión. Falta una comparación posterior de consumo y producción en condiciones equivalentes para cuantificar el ahorro realizado.';
  if (/\bkappa\b/.test(q) && /nivel|valor|cuanto|predice|pronostica|medicion/.test(q) && !/operador|personas|respondieron|encuesta|acuerdo|vista|interfaz/.test(q))
    return 'El estudio de kappa aporta respuestas de operadores sobre una interfaz. Para informar el valor o el pronóstico del número kappa hace falta una serie de proceso con su horizonte.';
  if (/causo|causa exacta|demuestra que|provoco|demuestra causalidad/.test(q))
    return 'El catálogo permite contrastar observaciones y escenarios. La atribución causal solicitada requeriría revisar variables de proceso y un diseño de comparación adecuado.';
  if (/presion|temperatura/.test(q) && /media|promedio|setpoint|consigna|cuantos (bar|grado)|a que (presion|temperatura)/.test(q) && !/dispersion|desviacion/.test(q))
    return 'La ficha de estabilidad contiene desviaciones estándar antes y después del recambio. Para informar el nivel medio o una consigna hay que incorporar la variable y su ventana de medición.';
  return '';
}
function policyFilter(dataset, q) {
  if (/\ben (cmpc|plywood)|\bde cmpc\b/.test(q) && dataset.context.plant !== 'CMPC Plywood') return false;
  if (/\bsanta fe\b|\bguaiba\b|\blaja\b/.test(q) && !hasPhrase(q, dataset.context.plant)) return false;
  return true;
}
function provenance(dataset, path) {
  const sourceEdge = graph.edges.find(edge => edge.from === dataset.id && edge.to === dataset.sourceId);
  return sourceEdge ? [...path, sourceEdge] : [...path];
}

export function searchKnowledge(question, filters = {}) {
  const q = normal(question);
  const method = filters.method === 'grafo' ? 'grafo' : 'texto';
  const terms = words(q);
  const matchedConcepts = vocabFor(q);
  const eligible = datasets.filter(dataset => scoped(dataset, filters) && policyFilter(dataset, q));
  const base = { method, question: String(question ?? ''), considered: eligible.length, aliases: matchedConcepts.map(concept => concept.term), results: [], related: [], abstention: '' };
  if (!q || !terms.size) return { ...base, abstention: 'Indica una variable, un activo o un hecho que quieras comprobar.' };
  const abstention = guard(q, eligible);
  if (abstention) {
    const near = eligible.map(dataset => ({ dataset, lexical: rankLexical(dataset, terms, matchedConcepts) })).filter(x => x.lexical.score > 0).sort((a,b) => b.lexical.score-a.lexical.score);
    return { ...base, abstention, related: near.slice(0, 2).map(x => x.dataset) };
  }
  const authorized = asksMeasuredSavings(q) ? eligible.filter(supportsMeasuredSavings) : eligible;
  const routes = method === 'grafo' ? routesToDatasets(rankSeeds(terms, q, matchedConcepts), authorized) : new Map();
  const ranked = authorized.map(dataset => {
    const lexical = rankLexical(dataset, terms, matchedConcepts);
    const route = routes.get(dataset.id);
    return { dataset, lexical, route, score: lexical.score + (route?.bonus ?? 0) };
  }).filter(x => x.score > 0).sort((a, b) => b.score-a.score || a.dataset.id.localeCompare(b.dataset.id));
  if (!ranked.length) return { ...base, abstention: 'No se encontró evidencia para esa pregunta dentro del alcance seleccionado. Prueba un término del vocabulario o incorpora una fuente revisada.' };
  const cutoff = Math.max(1, ranked[0].score * (method === 'grafo' ? 0.27 : 0.40));
  const results = ranked.filter(x => x.score >= cutoff && (x.route || x.score >= ranked[0].score * 0.40)).slice(0, 3).map(({dataset, lexical, route}) => ({
    dataset, source: sourceMap.get(dataset.sourceId), rows: filterRows(dataset, q),
    terms: lexical.terms, concepts: lexical.concepts,
    path: method === 'grafo' ? provenance(dataset, route?.path ?? []) : [],
    fromGraph: Boolean(route), score: lexical.score + (route?.bonus ?? 0)
  }));
  return { ...base, results };
}


const knowledgeCss = [
  '.kbase{--kb-ink:#20372c;--kb-dark:#173f30;--kb-green:#276b49;--kb-border:#d8dfd3;--kb-muted:#506457;--kb-paper:#fffef9;color:var(--kb-ink);line-height:1.48}',
  '.kbase *{box-sizing:border-box}.kbase h1,.kbase h2,.kbase h3,.kbase h4,.kbase p{margin:0}.kbase h1{font-size:clamp(2rem,4.4vw,3.65rem);line-height:1.03;letter-spacing:-.055em;color:var(--kb-dark)}.kbase h2{font-size:1.28rem;line-height:1.22;color:var(--kb-dark)}.kbase h3{font-size:1.08rem;color:var(--kb-dark)}.kbase h4{font-size:.98rem;color:var(--kb-dark)}',
  '.kbase .kb-intro{max-width:75ch;color:var(--kb-muted);margin:8px 0 22px}.kbase .kb-form,.kbase .kb-panel,.kbase .kb-answer{background:var(--kb-paper);border:1px solid var(--kb-border);border-radius:14px;padding:clamp(16px,2vw,27px)}',
  '.kbase .kb-form{display:grid;gap:15px}.kbase label{display:grid;gap:5px;color:var(--kb-muted);font-weight:600;font-size:.81rem}.kbase .kb-mode{display:flex;align-items:center;gap:4px;flex-wrap:wrap}.kbase button,.kbase select,.kbase input{font:inherit;max-width:100%}.kbase button,.kbase summary,.kbase select{cursor:pointer}.kbase button,.kbase select,.kbase input{color:var(--kb-ink);border:1px solid #b9cabb;background:#fff;border-radius:8px;padding:8px 11px}.kbase button{font-weight:600;font-size:.85rem}.kbase button:hover{border-color:var(--kb-green)}.kbase :focus-visible{outline:3px solid #a45a19;outline-offset:3px}.kbase button[aria-pressed=true],.kbase .kb-submit{background:var(--kb-dark);color:#fff;border-color:var(--kb-dark)}',
  '.kbase .kb-search{display:flex;align-items:end;gap:9px}.kbase .kb-search label{flex:1;min-width:0}.kbase .kb-search input{width:100%;font-size:1rem;min-height:44px}.kbase .kb-submit{min-height:44px}.kbase .kb-examples{display:flex;align-items:flex-start;flex-wrap:wrap;gap:7px}.kbase .kb-examples button{background:#f2f5ef;border-color:#e3e9df;font-weight:500;text-align:left}.kbase .kb-filters{display:grid;grid-template-columns:repeat(4,minmax(0,1fr)) auto;gap:10px;align-items:end}.kbase select{width:100%;font-size:.91rem;min-height:39px}.kbase .kb-clear{background:transparent;padding:8px;border-color:transparent;text-decoration:underline}.kbase .kb-methods{display:flex;gap:12px;align-items:center;flex-wrap:wrap}.kbase .kb-methods>span{font-size:.82rem;font-weight:650;color:var(--kb-muted)}',
  '.kbase .kb-columns{display:grid;grid-template-columns:minmax(0,2fr) minmax(230px,.85fr);gap:16px;margin:20px 0}.kbase .kb-side{display:flex;flex-direction:column;gap:12px;min-width:0}.kbase .kb-results{display:grid;align-content:start;gap:10px;min-width:0}.kbase .kb-status{font-size:.88rem;color:var(--kb-muted);margin-bottom:1px}.kbase .kb-answer{display:grid;gap:11px;min-width:0}.kbase .kb-kinds{display:flex;flex-wrap:wrap;gap:6px}.kbase .kb-kind{background:#e7efe4;color:var(--kb-dark);padding:2px 8px;border-radius:4px;font-weight:650;font-size:.76rem}.kbase .kb-context{font-size:.8rem;color:var(--kb-muted)}.kbase .kb-body{font-size:.98rem}.kbase .kb-note{color:var(--kb-muted);font-size:.84rem}.kbase .kb-stop{background:#fbf2df;border-color:#e6d7ad}',
  '.kbase .kb-cite{padding-top:9px;border-top:1px solid var(--kb-border);font-size:.84rem}.kbase .kb-cite a,.kbase .kb-side a,.kbase .kb-path a{color:#20573b;text-underline-offset:2px;overflow-wrap:anywhere}.kbase .kb-locator{display:block;color:var(--kb-muted);margin-top:2px}.kbase details>summary{color:var(--kb-dark);font-weight:650}.kbase details[open]>summary{margin-bottom:9px}.kbase .kb-panel summary{font-size:1rem}.kbase .kb-panel p,.kbase .kb-panel dl,.kbase .kb-panel li{font-size:.86rem}.kbase .kb-panel p+p,.kbase .kb-panel h4:not(:first-child){margin-top:10px}.kbase .kb-panel ul{margin:4px 0;padding-inline-start:18px}.kbase .kb-panel dt{font-weight:700}.kbase .kb-panel dd{margin:0 0 8px;color:var(--kb-muted)}.kbase .kb-panel dl{margin:7px 0 0}.kbase .kb-rows{font-variant-numeric:tabular-nums;display:grid;gap:4px;padding:0;list-style:none;margin:0}.kbase .kb-rows li{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #e8ece5;padding:4px 0;font-size:.87rem}.kbase .kb-rows li span:last-child{text-align:right}.kbase .kb-path{background:#edf4eb;color:var(--kb-dark);padding:10px 13px;border-radius:7px}.kbase .kb-path ul{list-style:none;margin:5px 0 0;padding:0}.kbase .kb-path li+li{margin-top:5px}.kbase .kb-path li{font-size:.84rem}.kbase .kb-path small{display:block;color:var(--kb-muted)}',
  '@media(max-width:850px){.kbase .kb-columns{grid-template-columns:1fr}.kbase .kb-filters{grid-template-columns:repeat(2,minmax(0,1fr))}.kbase .kb-clear{justify-self:start}.kbase .kb-mode button{min-height:39px}}@media(max-width:520px){.kbase .kb-search{display:grid}.kbase .kb-methods{display:grid;gap:4px}.kbase .kb-examples button{font-size:.8rem}.kbase .kb-panel,.kbase .kb-answer,.kbase .kb-form{padding:13px}.kbase .kb-columns{margin-top:15px}}'
].join('\n');
function element(tag, cls, value) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (value != null) node.textContent = value;
  return node;
}
function makeButton(label, handler, cls) {
  const button = element('button', cls, label);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}
function makeLink(text, href) {
  const link = element('a', '', text);
  if (typeof href === 'string' && href.startsWith('https://')) {
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  return link;
}
function addDetails(label, cls = '') {
  const details = element('details', cls);
  details.append(element('summary', '', label));
  return details;
}
function citation(dataset) {
  const cite = element('div', 'kb-cite');
  const source = sourceMap.get(dataset.sourceId);
  if (source) {
    const url = source.pdfUrl && dataset.pdfPage ? source.pdfUrl + '#page=' + dataset.pdfPage : source.url;
    cite.append(makeLink(source.author + ' (' + source.year + ') · Abrir fuente ↗', url));
  }
  cite.append(element('span', 'kb-locator', dataset.locator));
  return cite;
}
function rowValue(row, dataset) {
  const num = n => numberFormat.format(n);
  if ('registered' in row) return num(row.value) + ' deficientes / ' + num(row.registered) + ' registradas';
  if ('line1' in row) return 'Total ' + num(row.value) + ' · L1 ' + num(row.line1) + ' · L2 ' + num(row.line2) + ' ' + dataset.unit;
  if ('partial' in row) return num(row.value) + ' de ' + num(row.respondents) + ' totalmente de acuerdo';
  if (dataset.id === 'estabilidad') return num(row.value) + ' % de variación de la dispersión';
  return num(row.value) + ' ' + dataset.unit;
}
function pathPanel(result) {
  const panel = element('div', 'kb-path');
  panel.append(element('h4', '', result.fromGraph ? 'Camino de evidencia' : 'Procedencia de la ficha'));
  const list = element('ul');
  for (const edge of result.path) {
    const source = sourceMap.get(edge.sourceId);
    const item = element('li');
    const dest = sourceMap.get(edge.to);
    const target = dest ? dest.author + ' (' + dest.year + ')' : nodeMap.get(edge.to)?.label || edge.to;
    item.append(element('span', '', (nodeMap.get(edge.from)?.label || edge.from) + ' → ' + edge.relation.replaceAll('_', ' ') + ' → ' + target));
    if (source) {
      const ref = element('small');
      ref.append(makeLink(source.author + ' · ' + (edge.locator || result.dataset.locator), source.url));
      item.append(ref);
    }
    list.append(item);
  }
  panel.append(list);
  return panel;
}
function excerpt(dataset, rows, question) {
  const q = normal(question);
  if (dataset.id === 'trampas' && /cuant[oa]s?|total|inspeccion/.test(q) && rows.length === dataset.rows.length) {
    return 'El catastro registró ' + numberFormat.format(dataset.totals.registered) + ' trampas, de las cuales ' + numberFormat.format(dataset.totals.deficient) + ' se clasificaron como deficientes. ' + dataset.interpretation;
  }
  if (rows.length === 1 && dataset.rows.length > 1) {
    return rows[0].label + ' · ' + rowValue(rows[0], dataset) + '. ' + dataset.definition;
  }
  return dataset.interpretation || dataset.definition;
}
function resultCard(result, method, question) {
  const { dataset, rows } = result;
  const card = element('article', 'kb-answer');
  const kinds = element('div', 'kb-kinds');
  kinds.append(element('span', 'kb-kind', dataset.kind), element('span', 'kb-context', dataset.grain + ' · ' + dataset.period));
  card.append(kinds, element('h3', '', dataset.title), element('p', 'kb-context', [dataset.context.plant, dataset.context.process, dataset.context.asset].join('  /  ')),
    element('p', 'kb-body', excerpt(dataset, rows, question)));
  if (method === 'grafo' && result.path.length) card.append(pathPanel(result));
  const values = addDetails('Datos de la ficha (' + rows.length + ')');
  const list = element('ul', 'kb-rows');
  for (const row of rows) {
    const li = element('li');
    li.append(element('span', '', row.label), element('span', '', rowValue(row, dataset)));
    list.append(li);
  }
  values.append(list);
  const info = addDetails('Definición, límites y criterio de recuperación');
  info.append(element('p', 'kb-note', dataset.definition), element('p', 'kb-note', dataset.limit));
  if (result.concepts.length || result.terms.length) {
    const labels = result.concepts.length ? result.concepts.join(', ') : result.terms.join(', ');
    info.append(element('p', 'kb-note', 'Coincidencias con la pregunta · ' + labels));
  }
  card.append(values, info, citation(dataset));
  return card;
}
function referencePanel() {
  const side = element('aside', 'kb-side');
  side.setAttribute('aria-label', 'Modelo de conocimiento');
  const vocabulary = addDetails('Glosario y tesauro', 'kb-panel');
  const dl = element('dl');
  for (const concept of concepts) {
    dl.append(element('dt', '', concept.term), element('dd', '', concept.definition + ' La búsqueda también reconoce ' + concept.aliases.slice(0, 3).join(', ') + '.'));
  }
  vocabulary.append(element('p', '', 'El glosario define los conceptos. El tesauro reconoce los términos que puede usar otra persona para preguntar por lo mismo.'), dl,
    makeLink('Referencia de organización del vocabulario · W3C SKOS ↗', 'https://www.w3.org/TR/skos-primer/'));
  const taxonomy = addDetails('Taxonomía y relaciones permitidas', 'kb-panel');
  taxonomy.append(element('p', '', 'La taxonomía organiza las fichas en planta, proceso y activo. Los tres filtros de esta página reproducen ese recorrido.'));
  const tree = element('ul');
  for (const dataset of datasets) tree.append(element('li', '', [dataset.context.plant, dataset.context.process, dataset.context.asset].join('  /  ')));
  taxonomy.append(tree, element('h4', '', 'Ontología de la demo'),
    element('p', '', 'El grafo enlaza entidades tipadas con relaciones documentadas. Una línea tiene un indicador, un indicador usa un denominador y una ficha está documentada en una fuente. Cada arista identifica su tabla o sección. Compartir publicación no establece una relación causal.'));
  const metadata = addDetails('Metadatos activos', 'kb-panel');
  metadata.append(element('p', '', 'La planta y el activo limitan los datos recuperables. El tipo de evidencia bloquea solicitudes de ahorro medido sustentadas solo en un escenario. La granularidad mensual impide responder por el turno actual, y la página identifica dónde verificar el valor.'));
  const methods = addDetails('Cómo se recupera la evidencia', 'kb-panel');
  methods.append(element('h4', '', 'Por texto'), element('p', '', 'La búsqueda léxica pondera palabras del título, definiciones y alias. La respuesta muestra extractos de las fichas locales, con sus tablas de respaldo.'),
    element('h4', '', 'Por grafo'), element('p', '', 'La búsqueda identifica entidades y recorre hasta dos relaciones para recuperar fichas vecinas, incluso al leer una relación en sentido inverso. La flecha conserva el sentido declarado por la fuente. Cada ficha enlaza a su publicación.'),
    element('h4', '', 'Relación con RAG y GraphRAG'), element('p', '', 'RAG combina recuperación y generación con un modelo. Aquí se ejecuta la recuperación y se compone una respuesta extractiva sin inferencia de un LLM. GraphRAG local combina entidades, relaciones y pasajes; la búsqueda global de Microsoft sintetiza informes de comunidades. La demo recorre un grafo curado de alcance local.'));
  const links = element('ul');
  for (const [label, url] of [
    ['RAG · Lewis y colaboradores ↗', 'https://arxiv.org/abs/2005.11401'],
    ['GraphRAG · búsqueda local ↗', 'https://microsoft.github.io/graphrag/query/local_search/'],
    ['GraphRAG · búsqueda global ↗', 'https://microsoft.github.io/graphrag/query/global_search/']
  ]) {
    const li = element('li');
    li.append(makeLink(label, url));
    links.append(li);
  }
  methods.append(links);
  side.append(vocabulary, taxonomy, metadata, methods);
  return side;
}

export function mountKnowledge(container) {
  const existing = Array.from(container.children).find(node => node.classList.contains('kbase'));
  if (existing) return existing;
  if (!document.getElementById('lignia-knowledge-styles')) {
    const style = element('style', '', knowledgeCss);
    style.id = 'lignia-knowledge-styles';
    document.head.append(style);
  }
  const root = element('section', 'kbase');
  root.append(element('h1', '', 'Conocimiento de planta'), element('p', 'kb-intro', 'Consulta los estudios por términos del proceso o explora cómo se relacionan un activo, un indicador y su fuente.'));
  const form = element('form', 'kb-form');
  const searchBox = element('div', 'kb-search');
  const askLabel = element('label', '', 'Pregunta sobre las fuentes');
  const input = element('input');
  input.type = 'search';
  input.maxLength = 400;
  input.value = exampleQueries[0];
  askLabel.append(input);
  const submit = element('button', 'kb-submit', 'Consultar');
  submit.type = 'submit';
  searchBox.append(askLabel, submit);
  const examples = element('div', 'kb-examples');
  for (const question of exampleQueries) examples.append(makeButton(question, () => { input.value = question; update(); }));
  const fields = element('div', 'kb-filters');
  const selectors = {};
  const state = { method: 'texto', plant: '', process: '', asset: '', evidenceType: '' };
  const labels = { plant: 'Planta o caso', process: 'Proceso', asset: 'Activo', evidenceType: 'Tipo de evidencia' };
  for (const key of Object.keys(labels)) {
    const label = element('label', '', labels[key]);
    const select = element('select');
    selectors[key] = select;
    select.addEventListener('change', () => {
      state[key] = select.value;
      if (key === 'plant') { state.process = ''; state.asset = ''; }
      if (key === 'process') state.asset = '';
      refreshOptions();
      update();
    });
    label.append(select);
    fields.append(label);
  }
  function refreshOptions() {
    const possibilities = {
      plant: datasets.map(x => x.context.plant),
      process: datasets.filter(x => !state.plant || x.context.plant === state.plant).map(x => x.context.process),
      asset: datasets.filter(x => (!state.plant || x.context.plant === state.plant) && (!state.process || x.context.process === state.process)).map(x => x.context.asset),
      evidenceType: datasets.map(x => x.kind)
    };
    for (const key of Object.keys(labels)) {
      const select = selectors[key];
      const all = element('option', '', 'Todos');
      all.value = '';
      select.replaceChildren(all);
      for (const item of [...new Set(possibilities[key])].sort((a,b) => a.localeCompare(b,'es'))) {
        const option = element('option', '', item);
        option.value = item;
        select.append(option);
      }
      select.value = state[key];
    }
  }
  fields.append(makeButton('Limpiar filtros', () => {
    for (const key of Object.keys(labels)) state[key] = '';
    refreshOptions();
    update();
  }, 'kb-clear'));
  const methods = element('div', 'kb-methods');
  methods.append(element('span', '', 'Recuperar evidencia'));
  const modes = element('div', 'kb-mode');
  modes.setAttribute('role', 'group');
  modes.setAttribute('aria-label', 'Método de recuperación');
  const switches = {};
  for (const [key, label] of [['texto','Por texto'],['grafo','Por grafo']]) {
    switches[key] = makeButton(label, () => { state.method = key; update(); });
    modes.append(switches[key]);
  }
  methods.append(modes);
  form.append(searchBox, examples, fields, methods);
  const columns = element('div', 'kb-columns');
  const results = element('section', 'kb-results');
  results.setAttribute('aria-label', 'Evidencia encontrada');
  const heading = element('h2', '', 'Evidencia recuperada');
  const status = element('p', 'kb-status');
  status.setAttribute('role', 'status');
  const cards = element('div', 'kb-results');
  results.append(heading, status, cards);
  columns.append(results, referencePanel());
  form.addEventListener('submit', event => { event.preventDefault(); update(); });
  function update() {
    for (const [key, button] of Object.entries(switches)) button.setAttribute('aria-pressed', String(key === state.method));
    const result = searchKnowledge(input.value, state);
    const methodName = result.method === 'grafo' ? 'Grafo de entidades' : 'Coincidencia de texto';
    status.textContent = methodName + ' · ' + result.results.length + (result.results.length === 1 ? ' ficha recuperada' : ' fichas recuperadas') + ' · ' + result.considered + ' dentro del alcance';
    cards.replaceChildren();
    if (result.abstention) {
      const note = element('div', 'kb-answer kb-stop');
      note.append(element('h3', '', 'Falta evidencia para responder'), element('p', '', result.abstention));
      for (const dataset of result.related) {
        const more = addDetails('Antecedente disponible · ' + dataset.title);
        more.append(element('p', 'kb-note', dataset.kind + ' · ' + dataset.limit), citation(dataset));
        note.append(more);
      }
      cards.append(note);
    } else for (const resultCardData of result.results) {
      cards.append(resultCard(resultCardData, result.method, result.question));
    }
  }
  refreshOptions();
  root.append(form, columns);
  container.append(root);
  update();
  return root;
}
