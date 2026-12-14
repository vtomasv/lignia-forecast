/// <reference types="vite/client" />
import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { initialState, validPatch } from './plant';
import { runSkill, skillView, type SkillSpec } from './skills';
import type { Activity, AlertItem, CanvasState, Catalog, Client, Mail, Personal, Role } from './types';

type NetworkInfo = { preferredUrl: string; localUrl?: string; urls: { url: string; name: string }[] };
// Vite proxies only /api and Socket.IO. A phone opening an auto-detected API
// port would get an older production build, or a 404 before the first build.
function browserNetwork(info: NetworkInfo): NetworkInfo {
  if (!import.meta.env.DEV) return info;
  const atVitePort = (url: string) => {
    const result = new URL(url);
    result.port = location.port;
    result.protocol = location.protocol;
    return result.origin;
  };
  const detected =
    info.preferredUrl === info.localUrl || info.urls.some((item) => item.url === info.preferredUrl);
  return {
    ...info,
    preferredUrl: detected ? atVitePort(info.preferredUrl) : info.preferredUrl,
    urls: info.urls.map((item) => ({ ...item, url: atVitePort(item.url) })),
  };
}
const params = new URLSearchParams(location.search);
export const joining = params.has('join');
// A demonstration link opens an independent canvas. It neither replaces the
// saved login nor sends a state:change to anyone watching the shared board.
const previewView = params.get('preview');
const preview = !joining && validPatch({ view: previewView }) ? (previewView as CanvasState['view']) : null;
const requested = preview ? 'viewer' : params.get('role');
const fromLink = (): Partial<CanvasState> => {
  const link: Record<string, unknown> = {};
  for (const [key, v] of params) {
    if (!Object.hasOwn(initialState, key) || ['widgets', 'note', 'heading', 'proactivity'].includes(key))
      continue;
    const original = initialState[key as keyof CanvasState];
    link[key] = Array.isArray(original)
      ? v
        ? v.split(',')
        : []
      : typeof original === 'boolean'
        ? v === 'true'
        : typeof original === 'number' || key === 'goal'
          ? Number(v)
          : v;
  }
  return validPatch(link) ? link : {};
};
function skillBrowser() {
  const fresh = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, '0')).join('');
  try {
    const old = localStorage.getItem('lignia.skill.browser');
    if (old && /^[a-f0-9]{32}$/.test(old)) return old;
    const id = fresh();
    localStorage.setItem('lignia.skill.browser', id);
    return id;
  } catch {
    return fresh();
  }
}
const empty: Personal = { views: [], rules: [], inbox: [], decisions: [] };
type Profile = { role: Role; name: string; pin?: string; pair?: string; device?: string };
type Response = { ok: boolean; error?: string; device?: string; code?: string };
const deviceKey = (p: Profile) => 'lignia.dot.' + p.role + '.' + p.name.trim().toLowerCase();
export const profileStored = (): Profile | null => {
  try {
    const saved = JSON.parse(localStorage.getItem('lignia.profile') || 'null');
    if (
      saved &&
      typeof saved.name === 'string' &&
      ['manager', 'admin', 'viewer', 'operator'].includes(saved.role)
    )
      return saved;
  } catch {
    /* A browser may have disabled storage. */
  }
  return null;
};
function personalBoard(board: CanvasState, role: Role): CanvasState {
  const widgets: CanvasState['widgets'] =
    role === 'manager' && !board.widgets.includes('comparison')
      ? [...board.widgets, 'comparison']
      : board.widgets;
  return { ...board, widgets, zoom: false };
}
export function useLignia() {
  const [identity, setIdentity] = useState(0);
  const [profile, setProfile] = useState<Profile>({ role: 'operator', name: 'Visitante' });
  const [access, setAccess] = useState({
    localAdmin: false,
    managerPin: false,
    online: false,
    skillDemo: false,
  });
  const browser = useRef<string | undefined>(undefined);
  const [ready, setReady] = useState(false),
    [connected, setConnected] = useState(false);
  const [catalog, setCatalog] = useState<Catalog>({ datasets: [], papers: [] });
  const [personal, setPersonal] = useState<Personal>(empty);
  const [clients, setClients] = useState<Client[]>([]),
    [activity, setActivity] = useState<Activity[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]),
    [incoming, setIncoming] = useState<AlertItem | null>(null);
  const [mail, setMail] = useState<Mail | null>(null);
  const [request, setRequest] = useState<Client | null>(null);
  const [control, setControl] = useState(0);
  const [following, setFollowing] = useState(false);
  const [adminPrivate, setAdminPrivate] = useState(false);
  const inPrivate = useRef(false);
  const beforeControl = useRef<CanvasState | null>(null);
  const track = useRef(false);
  function followMode(active: boolean) {
    track.current = active;
    setFollowing(active);
  }
  const [network, setNetwork] = useState<NetworkInfo>({
    preferredUrl: '',
    urls: [],
  });
  const [notice, setNotice] = useState('');
  const [state, setState] = useState<CanvasState>(initialState);
  const currentSelection = useRef(state);
  currentSelection.current = state;
  const [board, setBoard] = useState<CanvasState>(initialState);
  const [version, setVersion] = useState(1);
  const sock = useRef<Socket | null>(null),
    voice = useRef(''),
    login = useRef<Profile | null>(null),
    changeProfile = useRef<Profile | null>(null);
  const controlled = useRef(false),
    currentBoard = useRef(initialState);
  const send = useCallback(async <T extends Response = Response>(event: string, payload: unknown = {}) => {
    if (!sock.current?.connected)
      throw new Error('Sin conexión. Vuelve a intentar cuando se conecte la pantalla.');
    let result: T;
    try {
      result = await sock.current
        .timeout(['dot:ask', 'decision:distill', 'skill:propose'].includes(event) ? 26000 : 5000)
        .emitWithAck(event, payload);
    } catch {
      throw new Error('Se agotó el tiempo de espera. Revisa tu conexión.');
    }
    if (!result.ok) throw new Error(result.error || 'No se pudo aplicar el cambio.');
    return result;
  }, []);
  const run = useCallback(
    async (event: string, payload: unknown = {}, message?: string) => {
      try {
        const result = await send(event, payload);
        if (message) setNotice(message);
        return result;
      } catch (error) {
        setNotice((error as Error).message);
        return null;
      }
    },
    [send],
  );
  const join = useCallback(
    async (p: Profile) => {
      let device = p.device;
      try {
        device ||= localStorage.getItem(deviceKey(p)) || undefined;
      } catch {
        /* Session only. */
      }
      const payload = { ...p, device, ...(browser.current && { browser: browser.current }) };
      changeProfile.current = payload;
      try {
        const result = await send('session:join', payload);
        login.current = { ...p, pair: undefined, device: result.device };
        try {
          if (result.device) localStorage.setItem(deviceKey(p), result.device);
          if (p.role !== 'display' && p.name !== 'Visitante')
            localStorage.setItem('lignia.profile', JSON.stringify({ name: p.name, role: p.role }));
        } catch {
          setNotice(
            'El navegador no permite guardar este perfil. La sesión seguirá abierta en esta pestaña.',
          );
        }
      } finally {
        changeProfile.current = null;
      }
    },
    [send],
  );
  const refreshNetwork = useCallback(() => {
    fetch('/api/network')
      .then((r) => r.json())
      .then(browserNetwork)
      .then(setNetwork)
      .catch(() =>
        setNetwork((previous) =>
          previous.preferredUrl ? previous : { ...previous, preferredUrl: location.origin },
        ),
      );
  }, []);
  useEffect(() => {
    const s = io({ reconnection: true, reconnectionDelay: 800, autoConnect: false });
    sock.current = s;
    s.on('connect', async () => {
      try {
        const info = await fetch('/api/access').then((r) => r.json());
        if (sock.current !== s) return;
        setAccess(info);
        const saved = profileStored();
        browser.current ||= skillBrowser();
        const demo = info.skillDemo && !joining && !requested ? params.get('skills') : null;
        const role: Role =
          demo === 'operator' || demo === 'manager'
            ? demo
            : demo === 'review' && info.localAdmin
              ? 'admin'
              : requested === 'display'
                ? 'display'
                : requested === 'viewer'
                  ? 'viewer'
                  : joining
                    ? 'operator'
                    : saved?.role || (info.localAdmin ? 'admin' : 'operator');
        const name =
          demo === 'operator'
            ? 'Operación demo'
            : demo === 'manager'
              ? 'Gestión demo'
              : demo === 'review' && role === 'admin'
                ? 'Revisión demo'
                : role === 'display'
                  ? 'Planta'
                  : joining || preview
                    ? 'Visitante'
                    : saved?.name || (role === 'admin' ? 'Ana Silva' : 'Visitante');
        try {
          await join(login.current || { role, name });
        } catch {
          await join({ role: 'operator', name: 'Visitante' });
          setNotice('Elige tu perfil para volver a entrar con PIN.');
        }
        refreshNetwork();
      } catch {
        if (sock.current === s) setNotice('No se pudo iniciar la sesión. Recarga la página.');
      }
    });
    s.on('disconnect', () => {
      setConnected(false);
      if (controlled.current && beforeControl.current) setState(beforeControl.current);
      beforeControl.current = null;
      setControl(0);
      controlled.current = false;
    });
    s.on('session:init', (data) => {
      const p = changeProfile.current || login.current;
      if (!p) return;
      const fresh = p.device !== login.current?.device || p.role !== login.current?.role || !!p.pair;
      if (fresh) {
        setIdentity((old) => old + 1);
        inPrivate.current = false;
        beforeControl.current = null;
        setAdminPrivate(false);
      }
      setProfile({ role: p.role, name: p.name });
      voice.current = data.voice || '';
      setPersonal(data.personal || empty);
      setCatalog(data.catalog);
      currentBoard.current = data.state;
      setBoard(data.state);
      setVersion(data.version);
      setAlerts(data.alerts);
      setClients(data.clients);
      setActivity(data.activity);
      if (fresh || p.role === 'display' || (p.role === 'admin' && !inPrivate.current)) {
        const publicRole = p.role === 'display' || p.role === 'admin';
        const linked = fromLink();
        const hasSelection = Object.keys(linked).length > 0;
        const personal: Personal = data.personal || empty;
        const home = personal.views.find((v) => v.home)?.state;
        // Scanning a QR always starts at the screen being visited. A personal
        // home view only applies to a direct visit without a shared selection.
        followMode(!publicRole && joining && !hasSelection);
        const initial = publicRole
          ? data.state
          : preview && p.role === 'viewer'
            ? { ...initialState, view: preview, ...linked }
            : !joining && !hasSelection && home
              ? { ...initialState, ...home }
              : { ...personalBoard(data.state, p.role), ...linked };
        setState(initial);
        setMail(null);
        setRequest(null);
        setIncoming(null);
        setControl(0);
        controlled.current = false;
      } else if (track.current) setState(personalBoard(data.state, p.role));
      setConnected(true);
      setReady(true);
    });
    s.on('state:update', (data) => {
      currentBoard.current = data.state;
      setBoard(data.state);
      setVersion(data.version);
      const active = changeProfile.current || login.current;
      if (
        (active?.role === 'admin' && !inPrivate.current) ||
        active?.role === 'display' ||
        controlled.current
      )
        setState(data.state);
      else if (track.current && active) setState(personalBoard(data.state, active.role));
    });
    s.on('personal:update', setPersonal);
    s.on('personal:mail', (m) => {
      setMail(m);
      navigator.vibrate?.(120);
    });
    s.on('session:clients', setClients);
    s.on('activity:update', setActivity);
    s.on('alert:new', (a) => {
      setAlerts((prev) => [a, ...prev].slice(0, 20));
      setIncoming(a);
      navigator.vibrate?.([120, 70, 120]);
    });
    s.on('demo:reset', () => {
      setAlerts([]);
      setIncoming(null);
    });
    s.on('control:request', setRequest);
    s.on('control:status', (until) => {
      if (until > Date.now() && !controlled.current) beforeControl.current = currentSelection.current;
      if (!until && beforeControl.current) {
        setState(beforeControl.current);
        beforeControl.current = null;
      }
      setControl(until);
      controlled.current = until > Date.now();
      if (controlled.current) {
        followMode(false);
        setState(currentBoard.current);
      }
      setNotice(
        until
          ? 'Control de planta activo durante 5 minutos.'
          : 'Control finalizado. Volviste a tu vista personal.',
      );
    });
    s.connect();
    const interval = setInterval(refreshNetwork, 30000);
    return () => {
      clearInterval(interval);
      s.removeAllListeners();
      s.disconnect();
      sock.current = null;
    };
  }, [join, refreshNetwork]);
  useEffect(() => {
    if (!control) return;
    const t = setTimeout(
      () => {
        controlled.current = false;
        setControl(0);
        if (beforeControl.current) setState(beforeControl.current);
        beforeControl.current = null;
        setNotice('Terminó el control de planta. Estás en tu vista personal.');
      },
      Math.max(0, control - Date.now()),
    );
    return () => clearTimeout(t);
  }, [control]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(t);
  }, [notice]);
  const sharing = (profile.role === 'admin' && !adminPrivate) || !!control;
  // Private skills must never call change(), which can publish to the wall.
  const personalView = (spec?: SkillSpec) => {
    if (controlled.current || profile.role === 'display' || profile.role === 'viewer') return;
    if (profile.role === 'admin') {
      inPrivate.current = true;
      setAdminPrivate(true);
    }
    followMode(false);
    if (spec) setState((old) => ({ ...old, ...skillView(spec, old) }));
  };
  const directWall = () => {
    if (profile.role !== 'admin') return;
    inPrivate.current = false;
    setAdminPrivate(false);
    setState(currentBoard.current);
  };
  const change = useCallback(
    async (patch: Partial<CanvasState>, expected?: number) => {
      if (!validPatch(patch, state)) {
        setNotice('Revisa el período o la configuración.');
        return false;
      }
      if (profile.role === 'display') return false;
      if (sharing) {
        if (control)
          patch = Object.fromEntries(
            Object.entries(patch).filter(
              ([k]) => !['widgets', 'heading', 'note', 'proactivity', 'goal', 'indicator'].includes(k),
            ),
          );
        return Boolean(await run('state:change', { patch, version: expected }));
      }
      followMode(false);
      setState((old) => ({ ...old, ...patch }));
      return true;
    },
    [run, sharing, control, state, profile.role],
  );
  const follow = (live = true) => {
    followMode(live);
    if (live) setState(personalBoard(currentBoard.current, profile.role));
    setNotice(
      live
        ? 'Sigues la planta. Al cambiar un filtro pasarás a una vista personal.'
        : 'Conservaste la selección para explorar en privado.',
    );
  };
  return {
    profile,
    identity,
    join,
    access,
    state,
    change,
    ready,
    connected,
    version,
    board,
    adminPrivate,
    personalView,
    directWall,
    sharing,
    clients,
    activity,
    personal,
    skill: runSkill(personal.skills, state, catalog, profile.role, connected, sharing),
    catalog,
    request,
    setRequest,
    control,
    network,
    refreshNetwork,
    voice,
    alerts,
    incoming,
    setIncoming,
    notice,
    setNotice,
    mail,
    setMail,
    send,
    run,
    follow,
    following,
  };
}
export type AppSession = ReturnType<typeof useLignia>;
