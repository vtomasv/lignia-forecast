export type View =
  | 'consumo'
  | 'trampas'
  | 'estabilidad'
  | 'potencial'
  | 'formacion'
  | 'forecast'
  | 'pulse'
  | 'water'
  | 'production';
export type Role = 'admin' | 'operator' | 'manager' | 'viewer' | 'display';
export type Line = 'line1' | 'line2' | 'value';
export type Widget = 'metrics' | 'chart' | 'insight' | 'records' | 'comparison';
export interface Indicator {
  label: string;
  left: Line;
  right: Line;
  formula: 'gap' | 'percent';
}
export interface CanvasState {
  sensor: string;
  view: View;
  scenario: 'baseline' | 'now' | 'later';
  showNeighbors: boolean;
  showTrackRecord: boolean;
  showProjection: boolean;
  showRates: boolean;
  horizon: number;
  history: number;
  waterTarget: number;
  pulseMode: 'anomaly' | 'neutral';
  proactivity: 'low' | 'medium' | 'high';
  start: number;
  end: number;
  lines: Line[];
  zoom: boolean;
  table: boolean;
  subset: string[];
  widgets: Widget[];
  heading: string;
  note: string;
  chartType: 'line' | 'bar';
  goal: number | null;
  indicator: Indicator | null;
}
export interface Row {
  label: string;
  value: number;
  line1?: number;
  line2?: number;
  registered?: number;
  priorSD?: number;
  laterSD?: number;
  sdUnit?: string;
  line?: string;
  variable?: string;
  month?: string;
}
export interface Dataset {
  id: string;
  title: string;
  rows: Row[];
  grain: string;
  definition: string;
  period: string;
  limit: string;
  interpretation: string;
  unit: string;
  locator: string;
  sourceId: string;
  kind: string;
  pdfPage: number;
  context: { plant: string; process: string; asset: string };
  totals?: Record<string, unknown>;
}
export interface Paper {
  id: string;
  title: string;
  author: string;
  pages: string;
  scope: string;
  finding: string;
  files: string[];
  url?: string;
}
export interface Catalog {
  datasets: Dataset[];
  papers: Paper[];
}
export interface AlertItem {
  id: string;
  sensor: string;
  title: string;
  message: string;
  createdAt: string;
  severity: string;
}
export interface Client {
  id: string;
  controlUntil?: number;
  role: Role;
  name: string;
}
export interface Activity {
  id?: string;
  message?: string;
  type?: string;
  actor?: string;
  createdAt?: string;
  [key: string]: unknown;
}
export type Comparison = 'gt' | 'gte' | 'lt' | 'lte';
export interface Trigger {
  metric: string;
  op: Comparison;
  threshold: number;
}
export interface ExpertContext {
  signal?: string;
  alternative?: string;
  verification?: string;
}
export interface Decision {
  expert?: ExpertContext;
  trigger?: Trigger;
  id: string;
  createdAt: string;
  actor: string;
  role: Role;
  state: CanvasState;
  observation: string;
  action: string;
  outcome: string;
  guidance: string;
  audience: Role | 'all';
  status: 'pending' | 'approved' | 'rejected';
  reviewer?: string;
  reviewedAt?: string;
}
export interface SavedView {
  home?: boolean;
  id: string;
  name: string;
  state: CanvasState;
}
export interface Rule extends Trigger {
  id: string;
  due: number;
  action: 'task' | 'notify' | 'brief';
  text: string;
  enabled: boolean;
  matched: boolean;
  view: View;
}
export interface Mail {
  brief?: { observation: string; advice: string; source: string; decisionId?: string };
  id: string;
  createdAt: string;
  title: string;
  body: string;
  state: CanvasState;
  read: boolean;
  task: boolean;
  done: boolean;
}
export type Receipt = { id: string; alertId: string; sensor: string; createdAt: string };
export type AlertProposal = {
  id: string;
  alertId: string;
  sensor: string;
  observed: string;
  revision: number;
  expires: number;
  status: 'INPUT_REQUIRED';
};
export interface Personal {
  receipts?: Receipt[];
  skills?: import('./skills').SkillBook;
  views: SavedView[];
  rules: Rule[];
  inbox: Mail[];
  decisions: Decision[];
}
export type Score = 'up' | 'down';
export interface Reply {
  code?: string;
  choices?: { label: string; question: string }[];
  context?: import('./canvasContract').TurnContext;
  responseId?: string;
  selection?: Partial<CanvasState>;
  panel?: import('./canvasContract').Panel;
  text: string;
  engine: string;
  patch?: Partial<CanvasState>;
  source?: string;
  draft?: Partial<Rule>;
  decision?: boolean;
  reason?: string;
  precedent?: Pick<Decision, 'id' | 'guidance'>;
}
