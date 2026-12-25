import { months, lines } from '../src/plant.ts';

// Plywood publishes monthly aggregates. Resolve the entity before planning
// either a filter or a rule, including when a remote model is configured.
const numbers = [
  'cero',
  'uno',
  'dos',
  'tres',
  'cuatro',
  'cinco',
  'seis',
  'siete',
  'ocho',
  'nueve',
  'diez',
  'once',
  'doce',
  'trece',
  'catorce',
  'quince',
  'dieciseis',
  'diecisiete',
  'dieciocho',
  'diecinueve',
  'veinte',
];
const number = '(?:\\d+|una|' + numbers.join('|') + ')';
const entity = new RegExp('\\b(?:lineas?\\s*(?:n(?:ro|umero)?[º°.]*\\s*)?|l[-\\s]*)(' + number + ')\\b', 'g');
// Accept lists such as "líneas 1, 2 y 3", but never interpret the day in
// "línea 2 de abril" as a daily reading or a number in a threshold as an ID.
const continuation = new RegExp(
  '^\\s*(,\\s+|(?:o|u|y|vs\\.?|versus|con)\\s+)(?:la\\s+)?(?:(?:linea|l)\\s*)?(' + number + ')\\b',
);
function lineReferences(n) {
  const ids = new Set();
  let alternative = false;
  const timeQuery = n.replace(
    new RegExp(entity.source + '(?:' + continuation.source.slice(1) + ')*', 'g'),
    (phrase, first) => {
      ids.add(toNumber(first));
      let tail = phrase.slice(phrase.match(new RegExp(entity.source))[0].length);
      while (tail) {
        const more = tail.match(continuation);
        if (!more) break;
        if (['o', 'u'].includes(more[1].trim())) alternative = true;
        ids.add(toNumber(more[2]));
        tail = tail.slice(more[0].length);
      }
      return 'linea';
    },
  );
  return { ids: [...ids], alternative, timeQuery };
}
const toNumber = (word) => (word === 'una' ? 1 : /^\d+$/.test(word) ? Number(word) : numbers.indexOf(word));
const monthName = new RegExp('\\b(' + months.join('|').toLowerCase() + ')\\b', 'g');
const unavailable = /\b(?:julio|agosto|se[p]?tiembre|octubre|noviembre|diciembre|20(?!26)\d\d)\b/;
const granular =
  /\b(?:anoche|ayer|anteayer|hoy|madrugada|esta (?:noche|manana|tarde|semana)|turnos?|por (?:dia|hora|minuto|semana)|diari[oa]s?|horari[oa]s?|semanal(?:es)?|ultimas? (?:\d+ |[a-z]+ )?(?:horas?|semanas?)|a las? (?:\d+|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)|\d{1,2}:\d{2}|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|\d{4}-\d{2}-\d{2}|\d{1,2} de (?:enero|febrero|marzo|abril|mayo|junio))\b/;
const option = (label, question) => ({ label, question });
const stop = (code, text, choices = []) => ({ blocked: true, code, text, choices, source: 'udec' });

export function resolveSteam(n, state, projection) {
  const calendar = [...n.matchAll(monthName)].map(([name]) => name);
  const { ids, alternative, timeQuery } = lineReferences(n);
  const total =
    /\b(?:total(?: de(?: la)?)? planta|total de la planta|vapor total|consumo total|(?:el |solo )total|planta completa|todo el recinto)\b/.test(
      n,
    ) ||
    (!ids.length &&
      /\b(?:la planta|de planta|total)\b/.test(n) &&
      /\b(?:vapor|consum\w*|gast\w*|valor|total)\b/.test(n));
  const other =
    /\b(?:ahorr\w*|s\s*\d+|sensor(?:es)?|agua|bomba|horizonte|vecinos|tpm|formacion|recambio|trampas?|aislacion|mantos|produjo)\b/.test(
      n,
    );
  const steam =
    /\b(?:vapor|chapa|plywood|consum\w*|linea|lineas|semestre)\b/.test(n) ||
    ids.length ||
    total ||
    calendar.length ||
    state.view === 'consumo';
  if (!steam || (other && !/\b(?:plywood|chapa)\b/.test(n))) return {};
  if (
    /\b(?:mes (?:pasado|actual)|este mes|este ano|ano pasado)\b/.test(n) ||
    (unavailable.test(n) && (!projection || unavailable.test(n.replace(/\bjulio\b/g, ''))))
  )
    return {
      stop: stop(
        'NO_DATA',
        'Solo hay consumos mensuales publicados de enero a junio de 2026. Puedes revisar el último mes disponible.',
        [
          option(
            'Ver junio de 2026',
            'Muestra el consumo de vapor de junio de 2026' +
              (ids.length === 1 && [1, 2].includes(ids[0])
                ? ' de la línea ' + ids[0]
                : total
                  ? ' total de planta'
                  : ' de ambas líneas'),
          ),
        ],
      ),
    };
  if (
    granular.test(timeQuery) &&
    !/\b(recuerdame|recordatorio|avisame en|avisa al turno|responsable de turno|para el turno|con el turno)\b/.test(
      n,
    )
  )
    return {
      stop: stop(
        'GRAIN',
        'Solo hay datos mensuales de vapor de enero a junio de 2026. Faltan lecturas del turno para analizar ese intervalo o explicar la causa.',
        [option('Ver histórico mensual', 'Muestra el consumo de vapor del semestre completo')],
      ),
    };
  if (
    calendar.length > 1 &&
    months.findIndex((m) => m.toLowerCase() === calendar[0]) >
      months.findIndex((m) => m.toLowerCase() === calendar.at(-1)) &&
    /\b(?:desde|de)\b.+\b(?:hasta|a)\b/.test(n)
  )
    return {
      stop: stop(
        'INVALID_PERIOD',
        'El mes inicial debe ser anterior al final. Revisa el período de enero a junio de 2026.',
      ),
    };
  const either =
    (ids.length > 1 && /\b(?:o|u)\b/.test(n)) ||
    alternative ||
    /\b(?:una de (?:las )?(?:dos )?lineas|una u otra|cualquiera de las (?:dos )?lineas)\b/.test(n) ||
    (ids.length && /\bo (?:el )?total\b/.test(n));
  const both =
    /\b(?:ambas|dos lineas|las dos|compar\w* (?:las )?lineas|entre lineas|brecha)\b/.test(n) ||
    (ids.length > 1 && !either);
  const absent =
    ids.some((id) => ![1, 2].includes(id)) ||
    /\blinea\s+(?:[a-z](?=\s+(?:de|en|para|durante)\b|$)|-\d+|\d+[.,]\d+|veinti\w+|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien)\b/.test(
      n,
    );
  const missing =
    !ids.length &&
    !total &&
    !both &&
    !/\b(?:brecha|diferencia|promedio|ponderad\w*|acumulad\w*|volumen|fuente|semestr\w*|origen|ayuda)\b/.test(
      n,
    ) &&
    (/\b(?:la linea|esa linea|esta linea|una linea|que linea|linea seleccionada)\b/.test(n) ||
      (!projection &&
        /\b(?:cuant\w*|valor|registro|consumio|gasto|midio|subio|bajo|avisame si|si (?:el )?vapor)\b/.test(
          n,
        )) ||
      (calendar.length > 0 &&
        (/\b(?:consumo|vapor|dame|dime|dato)\b/.test(n) || /[¿?]/.test(n)) &&
        !/\b(?:grafico|tabla|todas|todas las series|amplia\w*|zoom)\b/.test(n)));
  const single = state.view === 'consumo' && state.lines.length === 1;
  if (absent || either || (missing && !single)) {
    const span =
      calendar.length > 1
        ? ' de ' + calendar[0] + ' a ' + calendar.at(-1)
        : calendar.length
          ? ' en ' + calendar[0]
          : /\btrimestre\b/.test(n)
            ? /\bprimer/.test(n)
              ? ' del primer trimestre'
              : ' del último trimestre'
            : '';
    const filter =
      /\b(?:muestr\w*|mostra\w*|dame|ver|abre|filtra\w*|selecciona\w*|amplia\w*|zoom|solo|compara\w*)\b/.test(
        n,
      );
    const watch = /\b(?:avisame|notificame|alertame|crea.*aviso)\b/.test(n);
    const condition = n.match(
      /\b(?:super\w*|mayor|menor|baj\w*|sobre|inferior|al menos|por (?:encima|debajo))\b.+/,
    )?.[0];
    const choose = (label, target) => {
      const phrase = 'el consumo de vapor ' + (target === 'total de planta' ? target : 'de ' + target) + span;
      if (watch && condition) return option(label, 'Avísame si ' + phrase + ' ' + condition);
      return option(
        label,
        filter
          ? 'Muestra ' +
              phrase +
              (/\btabla\b/.test(n) ? ' en tabla' : '') +
              (/\b(?:amplia\w*|zoom)\b/.test(n) ? ' con zoom' : '')
          : '¿Cuánto fue ' + phrase + '?',
      );
    };
    const choices = [choose(lines.line1, 'la línea 1'), choose(lines.line2, 'la línea 2')];
    if (!either || total) choices.push(choose('Total planta', 'total de planta'));
    if (either && !watch) choices.push(choose('Comparar ambas', 'ambas líneas'));
    const message = absent
      ? 'En Plywood solo hay líneas 1 y 2. ¿Cuál quieres consultar' + span + '?'
      : either
        ? '¿Quieres ver una línea o comparar las dos' + span + '?'
        : '¿Qué quieres consultar' + span + ', la línea 1, la línea 2 o el total de planta?';
    return { stop: stop(absent ? 'OUT_OF_CATALOG' : 'NEEDS_LINE', message, choices) };
  }
  const selected = both
    ? ['line1', 'line2']
    : ids.length
      ? ['line' + ids[0]]
      : total
        ? ['value']
        : missing && single
          ? state.lines
          : undefined;
  if (selected && !selected.includes('value') && total && /\b(?:y|con|versus|vs)\b/.test(n))
    selected.push('value');
  return { selected, compare: (selected?.length ?? 0) > 1 };
}
