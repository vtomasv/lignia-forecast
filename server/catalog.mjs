import { datasets, sources } from '../public/workshop/evidence.mjs';

// Índice de lectura. Solo las tablas verificadas de CMPC alimentan las vistas históricas.
const papers = [
  {
    id: 'ciclo',
    author: 'Kaniappan Chinnathai y Alkan · 2023',
    title: 'Gestión digital del ciclo de vida industrial',
    pages: '1, 9–13',
    scope: 'Método',
    finding:
      'La demostración de mecanizado vincula eventos, simulación e indicadores. Aquí cada decisión conserva la vista que la originó.',
    files: ['1-s2.0-S0959652623024174-main.pdf'],
  },
  {
    id: 'pacifico',
    author: 'Ayerra Lazo · 2026',
    title: 'Control avanzado y energía en Planta Pacífico',
    pages: '1, 4–6',
    scope: 'Proyección corporativa',
    finding:
      'La tabla 2 proyecta 2–5 % de mejora del rendimiento, 3 % de aumento de producción y 10 % de reducción del consumo energético en el programa de CMPC. Falta validación local en Pacífico.',
    files: ['2026-10-0612166.0AyerraLazoCatalinaAlejandraInformeS04.pdf'],
  },
  {
    id: 'udec',
    author: 'Fernández Cea · 2026',
    title: 'Vapor y condensado en Planta Plywood de CMPC',
    pages: '49, 64–65, 67, 130–132',
    scope: 'CMPC · Plywood',
    finding:
      '181 días de base histórica, 128 trampas y una comparación antes y después del recambio del 28 de julio. Las dos copias tienen el mismo texto en sus 159 páginas.',
    files: [
      'Análisis y propuestas de mejora de la eficiencia del sistema de vapor y condensado en la Planta Plywood de CMPC.pdf',
      'fernandez_c_m_2026_ING_CIV_MEC.pdf',
    ],
  },
  {
    id: 'arauco',
    author: 'Almonacid y De Matheus · 2026',
    title: 'Estrategias territoriales de Celulosa Arauco',
    pages: '1–5, 19–24',
    scope: 'Contexto',
    finding:
      'La comparación entre el sur de Chile y el Cerrado brasileño da contexto territorial. El objeto de estudio es Arauco.',
    files: ['Fabián+Almonacid.pdf'],
  },
  {
    id: 'lignina',
    author: 'Nicolau · 2026',
    title: 'Lignina y resinas fenólicas circulares',
    pages: '1, 3–5',
    scope: 'Innovación',
    finding:
      'Distingue ensayos y validación industrial. CMPC y HUBTEC impulsan el desafío de innovación. Los ensayos de resinas pertenecen a otro contexto industrial.',
    files: ['PIIS3051294826002288.pdf'],
  },
  {
    id: 'capacity',
    author: 'Pérez Vásquez · 2023',
    title: 'Capacity para aserrío y remanufactura de CMPC',
    pages: '2, 51–53',
    scope: 'CMPC · Planificación',
    finding:
      'En junio de 2023 se evaluó el esquematizador de cortes. Las sugerencias llevaron a agregar un glosario y corregir la visualización de patrones. La validación cubre ese módulo.',
    files: ['Pérez Vásquez_Cristián  Tesis.pdf'],
  },
  {
    id: 'formin',
    author: 'Medel del Solar · 2020',
    title: 'Gestión de transporte forestal de FORMIN',
    pages: '6, 45–52',
    scope: 'Transporte',
    finding:
      'Separa el seguimiento preventivo y los resultados en empresas de servicio. La bitácora vincula la observación con un responsable y un resultado.',
    files: [
      'Planificación estratégica, propuesta de mejora en la gestión de salud y seguridad ocupacional en transporte forestal de Formin.pdf',
    ],
  },
  {
    id: 'retos',
    author: 'Mishra y Singh · 2023',
    title: 'Sostenibilidad en la industria de celulosa y papel',
    pages: '1, 10–11',
    scope: 'Revisión sectorial',
    finding:
      'El análisis bibliométrico organiza retos de agua, energía y materiales. El ejercicio de agua del simulador mantiene su propia escala ilustrativa.',
    files: ['Sustainable_Operations_in_Paper_and_Pulp.pdf'],
  },
  {
    id: 'tpm',
    author: 'Quezada Figueroa · 2021',
    title: 'Educación y entrenamiento TPM en CMPC Biopackaging',
    pages: '3, 50–51, 60',
    scope: 'CMPC · Formación',
    finding:
      'El anexo 8 presenta el logro tras las mejoras por sistema y planta en escala de 0 a 4. En Train the Trainers el informe describe un avance del 25 % al 50 %.',
    files: ['TD001367.pdf'],
  },
  {
    id: 'operaciones',
    author: 'Akter y Kudapa · 2024',
    title: 'IA integrada en tableros de operaciones',
    pages: '1, 12, 24–27',
    scope: 'Revisión',
    finding:
      'Los autores declaran revisar 96 trabajos. La revisión orienta la interacción y la latencia. Aquí se identifica cuándo responde el modelo o el motor local.',
    files: ['a-comparative-analysis-of-artificial-intelligence-integrated-xvnqp2829uwp.pdf'],
  },
  {
    id: 'retail',
    author: 'Pinto · 2025',
    title: 'Pronóstico en ventas minoristas',
    pages: '3, 13, 16–19',
    scope: 'Prototipo',
    finding:
      'La comparación de Prophet, XGBoost y LSTM corresponde al sector minorista. Motiva separar la vista del rol y el error del modelo.',
    files: ['alfonsoarmandopintoelchiver.pdf'],
  },
  {
    id: 'atzl',
    author: 'Atzl y colaboradores · 2019',
    title: 'Tableros por rol en la cadena forestal',
    pages: '15–21',
    scope: 'Estudio en Austria',
    finding:
      'El escenario de coordinación reduce los cambios de medio previstos de 10 a 2 en el caso austríaco. Motiva la continuidad entre pantalla y móvil.',
    files: ['ijgi-08-00041.pdf'],
  },
  {
    id: 'tolvanen',
    author: 'Tolvanen · 2019',
    title: 'BI para compras en un taller papelero',
    pages: '2, 55–57',
    scope: 'Estudio de caso',
    finding:
      'El caso de Savonlinna integra varias fuentes y señala las limitaciones de la retroalimentación de usuarios durante el desarrollo.',
    files: ['masters_thesis_tolvanen_arttu.pdf'],
  },
  {
    id: 'bi',
    author: 'Bordeleau, Mosconi y De Santa-Eulalia · 2018',
    title: 'Business intelligence en Industria 4.0',
    pages: '1, 7–8',
    scope: 'Revisión',
    finding:
      'Separa capacidad operativa y valor estratégico. Dot distingue el seguimiento de turno y la evaluación de resultados.',
    files: ['paper0496.pdf'],
  },
  {
    id: 'zhang',
    author: 'Zhang y colaboradores · 2026',
    title: 'IA explicable para pronóstico en celulosa',
    pages: '12–14, 17–20',
    scope: 'Estudio de usuarios',
    finding:
      'Siete de ocho participantes usaron principalmente la vista de sensores. La evaluación informa el diseño del simulador y no aporta mediciones de kappa de CMPC.',
    files: ['s10796-026-10697-4.pdf'],
  },
  {
    id: 'santafe',
    author: 'Andrade y colaboradores · 2026',
    title: 'Secado de películas de nanofibrillas',
    pages: '1–2, 10–11',
    scope: 'Laboratorio',
    finding:
      'Santa Fe de CMPC suministró pulpa de eucalipto. Los resultados sobre rugosidad corresponden a películas experimentales.',
    files: ['s41598-026-36984-3.pdf'],
  },
  {
    id: 'textil',
    author: 'Ahmad y colaboradores · 2020',
    title: 'Adopción de BI en la cadena textil',
    pages: '1, 17–19',
    scope: 'Entrevistas',
    finding:
      'Las entrevistas en doce empresas textiles describen barreras de integración y capacitación. Orientan la evaluación del flujo por persona.',
    files: ['sustainability-12-02632-v2.pdf'],
  },
];
for (const p of papers) {
  const source = sources.find((s) => s.id === p.id);
  if (source) p.url = source.url;
}

const training = {
  id: 'formacion',
  title: 'Logro del plan de entrenamiento',
  grain: 'Por planta',
  period: 'Evaluación publicada en 2021',
  kind: 'Observado',
  unit: '%',
  context: {
    plant: 'CMPC Biopackaging',
    process: 'Educación y entrenamiento',
    asset: 'Plan de entrenamiento',
  },
  definition:
    'Porcentaje de logro del sistema de gestión tras las mejoras. Cada punto de la escala de 0 a 4 equivale a 25 puntos porcentuales.',
  limit:
    'Una evaluación histórica de gestión. El porcentaje no corresponde a la proporción de personas capacitadas.',
  interpretation: 'Cordillera alcanzó 3,5 de 4 puntos y las otras cuatro plantas alcanzaron 3 de 4.',
  sourceId: 'tpm',
  pdfPage: 60,
  locator: 'Anexo 8, plan de entrenamiento (PDF 60). Método y conclusiones en PDF 50–51.',
  rows: ['Cordillera', 'Moldeados', 'Buin', 'Til Til', 'Osorno'].map((label, i) => ({
    label,
    value: i === 0 ? 87.5 : 75,
    score: i === 0 ? 3.5 : 3,
  })),
};
export const catalog = { datasets: [...datasets.filter((d) => d.sourceId === 'udec'), training], papers };
