import { useCallback, useEffect, useState } from 'react';
import { AI, cover, date, db, euro, explain, GENRES, MAX_UPLOAD, net, parsePrice, price, rpc, size, TIERS, type Game } from './lib';
import { nav, useAction, useStore } from './store';

export function Sell() {
  const { user, name, settings } = useStore();
  const [f, setF] = useState({ title: '', genre: 'Aventure', price: '', platform: 'Windows', desc: '' });
  const [ai, setAi] = useState<string[]>([]);
  const [image, setImage] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [rights, setRights] = useState(false);
  const [adult, setAdult] = useState(false);
  const [free, setFree] = useState(0);
  useEffect(() => { rpc<number>('free_deposits_left').then(setFree, () => setFree(0)); }, [user]);
  const { busy, error, setError, run } = useAction();
  useEffect(() => { if (!image) return setUrl(''); const u = URL.createObjectURL(image); setUrl(u); return () => URL.revokeObjectURL(u); }, [image]);
  const cents = parsePrice(f.price), tier = TIERS.find((t) => (file?.size ?? 0) <= t.max)!;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setError(''); };
  const submit = () => {
    const problem = Number.isNaN(cents) ? 'Écris un prix comme 1,49, ou 0 pour un jeu gratuit.' : cents > 0 && cents < settings.min_price_cents ? 'Le prix minimum est de 1 €. Mets 0 si ton jeu est gratuit.' : cents > 10000 ? 'Le prix maximum est de 100 €.'
      : !image ? 'Choisis une image de couverture.' : image.size > 5 * 1024 ** 2 ? 'L’image dépasse 5 Mo. Choisis-en une plus légère.' : !file ? 'Choisis le fichier de ton jeu.' : !/\.zip$/i.test(file.name) ? 'Envoie ton jeu dans un fichier .zip.' : file.size > MAX_UPLOAD ? 'Le fichier dépasse 50 Mo, la limite pendant les tests.'
      : !rights || !adult ? 'Coche les deux cases pour continuer.' : '';
    if (problem) return setError(problem);
    void run(async () => {
      const folder = `${user!.id}/${crypto.randomUUID()}`, ext = { 'image/png': 'png', 'image/webp': 'webp' }[image!.type] ?? 'jpg';
      const c = `${folder}/couverture.${ext}`, z = `${folder}/jeu.zip`;
      const up = async (bucket: string, path: string, blob: File, contentType: string) => { const { error } = await db.storage.from(bucket).upload(path, blob, { contentType }); if (error) throw error; };
      try {
        await up('covers', c, image!, image!.type); await up('game-files', z, file!, 'application/zip');
        await rpc('submit_game', { p_title: f.title, p_description: f.desc, p_genre: f.genre, p_price_cents: cents, p_platform: f.platform, p_ai: ai, p_cover_path: c, p_file_path: z, p_rights: rights, p_adult: adult });
      } catch (e) { await Promise.allSettled([db.storage.from('covers').remove([c]), db.storage.from('game-files').remove([z])]); throw e; }
      nav('createur/merci');
    });
  };
  return <div className="wrap page"><div><h1>Mets ton jeu en vente</h1><p className="muted" style={{ fontSize: 18 }}>Remplis ta fiche, envoie ton fichier, et nous vérifions ton jeu avant la mise en vente.</p></div>
    <div className="two"><form noValidate={false} onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <label><b>Titre du jeu</b><input required minLength={2} maxLength={50} value={f.title} onChange={set('title')} /></label>
      <div className="row" style={{ alignItems: 'flex-start' }}><label className="grow"><b>Genre</b><select value={f.genre} onChange={set('genre')}>{GENRES.map((g) => <option key={g}>{g}</option>)}</select></label>
        <label className="grow"><b>Prix de vente, en euros</b><input required inputMode="decimal" placeholder="1,49" value={f.price} onChange={set('price')} /><span className="fine">Minimum 1 €, ou 0 pour un jeu gratuit.</span></label></div>
      <label><b>Où se joue-t-il ?</b><input required minLength={3} maxLength={60} value={f.platform} onChange={set('platform')} placeholder="Windows, Mac" /></label>
      <label><b>Description</b><textarea required rows={4} minLength={20} maxLength={600} value={f.desc} onChange={set('desc')} /><span className="fine">De 20 à 600 caractères.</span></label>
      <label><b>Image de couverture</b><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setImage(e.target.files?.[0] ?? null)} /><span className="fine">Une vraie image du jeu, 5 Mo maximum.</span></label>
      <label><b>Fichier du jeu</b><input type="file" accept=".zip" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /><span className="fine">Un fichier .zip, 50 Mo maximum pendant les tests.</span></label>
      <div className="col" role="group" aria-label="Ce que l’IA a créé"><strong>Ce que l’IA a créé dans ton jeu</strong><div className="row">{AI.map((a) => <button type="button" key={a} className="c" aria-pressed={ai.includes(a)} onClick={() => setAi(ai.includes(a) ? ai.filter((x) => x !== a) : [...ai, a])}>{a}</button>)}</div></div>
      <label className="check"><input type="checkbox" checked={rights} onChange={(e) => { setRights(e.target.checked); setError(''); }} /><span>J’ai le droit de vendre ce jeu et son contenu ne copie pas une œuvre existante.</span></label>
      <label className="check"><input type="checkbox" checked={adult} onChange={(e) => { setAdult(e.target.checked); setError(''); }} /><span>J’ai 18 ans ou plus et j’accepte les <a href="#/conditions" target="_blank" rel="noreferrer">règles de vente</a>.</span></label>
      {error && <p className="err" role="alert">{error}</p>}
      {user ? <button className="b" disabled={busy}>{busy ? 'Envoi du jeu…' : free ? 'Envoyer, dépôt offert' : `Simuler le paiement de ${euro(tier.fee)} et envoyer`}</button> : <a className="b" href="#/connexion/vendre">Se connecter pour déposer un jeu</a>}</form>
      <aside className="col" style={{ gap: 24 }}>
        <div className="box col"><h2>Aperçu dans la boutique</h2>{url ? <img className="cov" src={url} alt="Couverture de ton jeu" /> : <div className="cov" style={{ background: '#2a2c33', display: 'grid', placeItems: 'center' }}><span className="muted">Ton image ici</span></div>}
          <div className="row between"><strong className="wide" style={{ fontSize: 22 }}>{f.title.trim() || 'Titre de ton jeu'}</strong><strong className="p">{Number.isNaN(cents) ? 'Prix ?' : price(cents)}</strong></div><p className="muted">{f.genre}, par {name || 'toi'}</p></div>
        <div className="col"><h2>Prix du dépôt, selon la taille</h2>{free > 0 && <p className="note"><strong>Ton premier dépôt est offert.</strong> {free === 1 ? 'Il reste 1 place' : `Il reste ${free} places`} sur les 50 premières.</p>}{TIERS.map((t) => <div key={t.fee} className={'tier' + (t === tier ? ' on' : '')}><span>{t.label}</span><strong style={{ fontSize: 22 }}>{euro(t.fee)}</strong></div>)}<p className="fine">Payé une seule fois, puis 10 % de commission sur chaque vente.</p></div>
        <div className="box"><h2>Ce que tu touches par vente</h2><strong style={{ fontSize: 32 }}>{Number.isNaN(cents) ? 'Prix ?' : cents > 0 && cents < settings.min_price_cents ? 'Prix trop bas' : 'Environ ' + price(net(cents, settings)).replace('Gratuit', '0\u00a0€')}</strong><p className="fine">Avant TVA, après 10 % de commission et environ 1,5 % + 0,25 € de frais bancaires, pour un jeu acheté seul.</p></div>
      </aside></div></div>;
}

const STATUS: Record<Game['status'], string> = { pending: 'En cours de vérification', published: 'En vente', rejected: 'Refusé', withdrawn: 'Retiré de la vente', upcoming: 'À venir' };
type Sale = { game_id: string; sold: number; creator_cents: number };

export function Creator({ thanks }: { thanks: boolean }) {
  const { user, settings, reload } = useStore();
  const [games, setGames] = useState<Game[] | null>(null);
  const [sales, setSales] = useState<Sale[]>([]);
  const [failed, setFailed] = useState('');
  const load = useCallback(async () => {
    const [g, s] = await Promise.all([db.from('games').select('*').eq('creator_id', user!.id).order('created_at', { ascending: false }), rpc<Sale[]>('my_sales').catch(() => [])]);
    if (g.error) return setFailed(explain(g.error));
    setGames(g.data as Game[]); setSales(s); void reload();
  }, [user, reload]);
  useEffect(() => { void load(); }, [load]);
  const earned = sales.reduce((t, s) => t + Number(s.creator_cents), 0);
  return <div className="wrap page narrow"><div className="row between"><h1>Espace créateur</h1><a className="b" href="#/vendre">Déposer un jeu</a></div>
    {thanks && <p className="note" role="status">Ton jeu est bien arrivé. Il sera mis en vente après une vérification rapide.</p>}{failed && <p className="err" role="alert">{failed}</p>}
    {games && !games.length && <p>Tu n’as pas encore déposé de jeu. Il te faut un titre, une image, un prix et ton fichier.</p>}
    {!!games?.length && <div className="box"><p>Tes gains simulés</p><strong style={{ fontSize: 36, lineHeight: 1.2 }}>{euro(earned)}</strong><p className="fine">{earned >= settings.payout_threshold_cents ? 'Le seuil de versement est atteint.' : `Versés à partir de ${euro(settings.payout_threshold_cents)}.`} Les versements ne sont pas actifs pendant les tests.</p></div>}
    {games?.map((g) => <Mine key={g.id} g={g} sold={Number(sales.find((s) => s.game_id === g.id)?.sold ?? 0)} load={load} />)}</div>;
}

function Mine({ g, sold, load }: { g: Game; sold: number; load: () => Promise<void> }) {
  const [edit, setEdit] = useState(false);
  const { busy, error, setError, run } = useAction();
  return <div className="line"><img className="mini" src={cover(g)} alt="" /><div className="grow"><strong className="wide" style={{ fontSize: 20 }}>{g.title}</strong><p>{STATUS[g.status]}, {price(g.price_cents)}</p><p className="muted">{sold === 0 ? 'Aucune vente pour l’instant' : sold === 1 ? '1 vente' : `${sold} ventes`}</p>{g.rejection_reason && <p className="wide">Raison : {g.rejection_reason}</p>}</div>
    {g.status === 'published' && <a className="o" href={'#/jeu/' + g.id}>Voir la fiche</a>}
    {g.status !== 'rejected' && <button className="n u" onClick={() => setEdit(!edit)}>Modifier</button>}
    {(g.status === 'published' || g.status === 'withdrawn') && <button className="n u" disabled={busy} onClick={() => void run(async () => { await rpc('set_game_listed', { p_game: g.id, p_listed: g.status === 'withdrawn' }); await load(); })}>{g.status === 'published' ? 'Retirer de la vente' : 'Remettre en vente'}</button>}
    {edit && <form className="box" style={{ flexBasis: '100%' }} onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget), cents = parsePrice(String(d.get('prix')));
      if (Number.isNaN(cents)) return setError('Écris un prix comme 1,49, ou 0 pour un jeu gratuit.');
      void run(async () => { await rpc('update_game', { p_game: g.id, p_price_cents: cents, p_description: d.get('desc') }); setEdit(false); await load(); }); }}>
      <label><b>Prix, en euros</b><input name="prix" inputMode="decimal" defaultValue={(g.price_cents / 100).toString().replace('.', ',')} /></label><label><b>Description</b><textarea name="desc" rows={4} required minLength={20} maxLength={600} defaultValue={g.description} /></label>
      <button className="b" style={{ alignSelf: 'flex-start' }} disabled={busy}>Enregistrer</button></form>}
    {error && <p className="err" role="alert" style={{ flexBasis: '100%' }}>{error}</p>}</div>;
}

type Rep = { id: string; game_id: string; reporter_name: string; reporter_email: string; details: string; created_at: string; games: Game };
type Ask = { id: string; price_cents: number; refund_reason: string; created_at: string; games: Game };
export function Moderation() {
  const [d, setD] = useState<{ games: Game[]; asks: Ask[]; reports: Rep[] } | null>(null);
  const { busy, error, run } = useAction();
  const { reload } = useStore();
  const load = useCallback(async () => {
    const [g, a, r] = await Promise.all([db.from('games').select('*').eq('status', 'pending').order('created_at'), db.from('order_items').select('*, games(*)').eq('status', 'refund_requested').order('created_at'), db.from('reports').select('*, games(*)').eq('status', 'open').order('created_at')]);
    const bad = g.error ?? a.error ?? r.error; if (bad) throw bad;
    setD({ games: g.data as Game[], asks: a.data as Ask[], reports: r.data as Rep[] });
  }, []);
  useEffect(() => { void run(load); }, [load]); // eslint-disable-line
  const act = (fn: () => Promise<unknown>) => void run(async () => { await fn(); await load(); await reload(); });
  return <div className="wrap page narrow"><h1>Modération</h1>{error && <p className="err" role="alert">{error}</p>}{!d ? <p>Chargement…</p> : <>
    <h2>Jeux à vérifier ({d.games.length})</h2>{!d.games.length && <p className="muted">Aucun jeu en attente.</p>}
    {d.games.map((g) => <div key={g.id} className="line"><img className="mini" src={cover(g)} alt="" /><div className="grow"><strong className="wide">{g.title}</strong><p className="muted">par {g.studio}, {price(g.price_cents)}, {size(g.size_bytes)}, {g.platform}</p><p className="pre wide">{g.description}</p></div>
      <button className="n u" disabled={busy} onClick={() => void run(async () => { const { data, error } = await db.storage.from('game-files').createSignedUrl(g.file_path!, 120, { download: true }); if (error) throw error; const a = document.createElement('a'); a.href = data.signedUrl; a.click(); })}>Télécharger le fichier</button>
      <button className="b" disabled={busy} onClick={() => act(() => rpc('review_game', { p_game: g.id, p_approve: true, p_reason: null }))}>Mettre en vente</button><Refuse label="Refuser" busy={busy} go={(reason, keep) => act(() => rpc('review_game', { p_game: g.id, p_approve: false, p_reason: reason, p_keep_deposit: keep }))} deposit /></div>)}
    <h2>Remboursements demandés ({d.asks.length})</h2>{!d.asks.length && <p className="muted">Aucune demande.</p>}
    {d.asks.map((i) => <div key={i.id} className="line"><div className="grow"><strong className="wide">{i.games.title}, {price(i.price_cents)}</strong><p className="muted">Acheté le {date(i.created_at)}</p><p className="wide">{i.refund_reason}</p></div>
      <button className="b" disabled={busy} onClick={() => act(() => rpc('resolve_refund', { p_item: i.id, p_accept: true }))}>Rembourser</button><button className="o" disabled={busy} onClick={() => act(() => rpc('resolve_refund', { p_item: i.id, p_accept: false }))}>Refuser</button></div>)}
    <h2>Signalements ({d.reports.length})</h2>{!d.reports.length && <p className="muted">Aucun signalement.</p>}
    {d.reports.map((r) => <div key={r.id} className="line"><div className="grow"><strong className="wide">{r.games.title}</strong><p className="muted">{r.reporter_name}, {r.reporter_email}, le {date(r.created_at)}</p><p className="wide">{r.details}</p></div>
      <button className="o" disabled={busy} onClick={() => act(() => rpc('close_report', { p_report: r.id }))}>Classer</button>{r.games.status === 'published' && <Refuse label="Retirer le jeu" busy={busy} go={(reason) => act(async () => { await rpc('review_game', { p_game: r.game_id, p_approve: false, p_reason: reason }); await rpc('close_report', { p_report: r.id }); })} />}</div>)}</>}</div>;
}
function Refuse({ label, busy, go, deposit }: { label: string; busy: boolean; go: (reason: string, keep: boolean) => void; deposit?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button className="o" onClick={() => setOpen(true)}>{label}</button>;
  return <form className="box" style={{ flexBasis: '100%' }} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); go(String(f.get('raison')), f.has('garder')); }}>
    <label><b>Raison, visible par le créateur</b><textarea name="raison" rows={3} required minLength={10} /></label>{deposit && <label className="check"><input type="checkbox" name="garder" /><span>Garder le dépôt (fraude ou virus)</span></label>}
    <div className="row"><button className="b" disabled={busy}>{label}</button><button type="button" className="n" onClick={() => setOpen(false)}>Annuler</button></div></form>;
}
