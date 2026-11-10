export type IntentCommand = { intent: string; sensor?: string; horizon?: 3 | 6 | 12; history?: 6 | 12 | 24; waterTarget?: number; proactivity?: 'low' | 'medium' | 'high' };
export type AgentContext = { sensor: string; view: string; scenario: string };
export type AgentResult = { agent: 'Diseñador' | 'Pronosticador' | 'Explicador' | 'Vigía' | 'Guardián'; text: string; patch?: { sensor?: string; view?: 'forecast' | 'pulse' | 'water' | 'production'; scenario?: 'baseline' | 'now' | 'later'; showNeighbors?: boolean; showTrackRecord?: boolean; horizon?: 3 | 6 | 12; history?: 6 | 12 | 24; waterTarget?: number; pulseMode?: 'anomaly' | 'neutral'; proactivity?: 'low' | 'medium' | 'high' }; suggestion?: string; engine: 'rules' | 'transformers'; intent: string };
export const COMMAND_EXAMPLES: Array<{ intent: string; text: string }>;
export function normalize(text: string): string;
export function parseExplicitIntent(text: string, context?: Partial<AgentContext>): IntentCommand | null;
export function buildResponse(command: IntentCommand | null, context?: Partial<AgentContext>, engine?: 'rules' | 'transformers'): AgentResult;
