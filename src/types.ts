export type View = 'forecast'|'pulse'|'water'|'production';
export type Role = 'admin'|'viewer'|'display';
export interface CanvasState {sensor:string;view:View;scenario:'baseline'|'now'|'later';showNeighbors:boolean;showTrackRecord:boolean;horizon:number;history:number;waterTarget:number;pulseMode:'anomaly'|'neutral';proactivity:'low'|'medium'|'high'}
export const initialState:CanvasState={sensor:'S31',view:'forecast',scenario:'baseline',showNeighbors:false,showTrackRecord:true,horizon:6,history:12,waterTarget:75,pulseMode:'anomaly',proactivity:'medium'};
export interface AlertItem {id:string;sensor:string;title:string;message:string;createdAt:string;severity:string}
export interface Client {id:string;role:Role;name:string}
export interface Activity {id?:string;message?:string;type?:string;actor?:string;createdAt?:string;[key:string]:unknown}
