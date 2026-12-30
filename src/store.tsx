import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { db, DEFAULTS, explain, rpc, type Game, type Item, type Settings } from './lib';

export const useRoute = () => {
  const read = () => location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  const [route, set] = useState(read);
  useEffect(() => {
    const on = () => { set(read()); window.scrollTo({ top: 0, behavior: 'instant' }); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
};
export const nav = (path: string) => { location.hash = '#/' + path; };

type Store = {
  user: User | null; name: string; admin: boolean; ready: boolean; settings: Settings; games: Game[]; loaded: boolean; loadError: string;
  items: Item[]; cart: string[]; alerts: string[];
  reload: () => Promise<void>; reloadMine: () => Promise<void>; add: (id: string) => void; remove: (id: string) => void; clear: () => void; toggleAlert: (id: string) => Promise<void>;
};
const Ctx = createContext<Store>(null!);
export const useStore = () => useContext(Ctx);

const readCart = (): string[] => { try { const v = JSON.parse(localStorage.getItem('panier') || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };

export function Provider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [name, setName] = useState('');
  const [admin, setAdmin] = useState(false);
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState(DEFAULTS);
  const [games, setGames] = useState<Game[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [alerts, setAlerts] = useState<string[]>([]);
  const [cart, setCart] = useState(readCart);
  const uid = user?.id;

  useEffect(() => { localStorage.setItem('panier', JSON.stringify(cart)); }, [cart]);
  useEffect(() => {
    db.auth.getSession().then(({ data }) => { setUser(data.session?.user ?? null); if (!data.session) setReady(true); });
    const { data } = db.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  const reload = useCallback(async () => {
    const [g, s] = await Promise.all([
      db.from('games').select('*').in('status', ['published', 'upcoming']).order('published_at', { ascending: false }),
      db.from('settings').select('*').single(),
    ]);
    if (g.error) return setLoadError(explain(g.error));
    setLoadError(''); setGames(g.data as Game[]); setLoaded(true);
    if (s.data) setSettings(s.data as Settings);
  }, []);
  const reloadMine = useCallback(async () => {
    if (!uid) { setItems([]); setAlerts([]); setName(''); setAdmin(false); return; }
    const [p, i, a, m] = await Promise.all([
      db.from('profiles').select('display_name').eq('id', uid).maybeSingle(),
      db.from('order_items').select('*, games(*)').eq('buyer_id', uid).order('created_at', { ascending: false }),
      db.from('release_alerts').select('game_id'),
      rpc<boolean>('am_i_admin').catch(() => false),
    ]);
    setName(p.data?.display_name ?? ''); setItems((i.data ?? []) as Item[]);
    setAlerts((a.data ?? []).map((x) => x.game_id)); setAdmin(m); setReady(true);
  }, [uid]);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => { void reloadMine(); }, [reloadMine]);

  const value = useMemo<Store>(() => ({
    user, name, admin, ready, settings, games, loaded, loadError, items, cart, alerts, reload, reloadMine,
    add: (id) => setCart((c) => (c.includes(id) ? c : [...c, id])),
    remove: (id) => setCart((c) => c.filter((x) => x !== id)),
    clear: () => setCart([]),
    toggleAlert: async (id) => {
      if (!uid) return nav('connexion');
      const has = alerts.includes(id);
      const { error } = has ? await db.from('release_alerts').delete().eq('game_id', id).eq('user_id', uid) : await db.from('release_alerts').insert({ game_id: id });
      if (!error) setAlerts((a) => (has ? a.filter((x) => x !== id) : [...a, id]));
    },
  }), [user, name, admin, ready, settings, games, loaded, loadError, items, cart, alerts, reload, reloadMine, uid]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Lance une action, garde le bouton bloqué pendant l'attente et affiche l'erreur en clair. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError(explain(e)); } finally { setBusy(false); }
  };
  return { busy, error, setError, run };
}
