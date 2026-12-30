import { useState } from 'react';
import { cover, euro, GENRES, plain, price, rpc, size, type Game } from './lib';
import { nav, useAction, useStore } from './store';

const FILTERS: [string, string, (g: Game) => boolean][] = [
  ['all', 'Tous les prix', () => true], ['free', 'Gratuits', (g) => g.price_cents === 0],
  ['p2', 'Moins de 2 €', (g) => g.price_cents < 200], ['p3', 'Moins de 3 €', (g) => g.price_cents < 300],
];
const ICONS = {
  cat: 'M3 3h5v5H3zM12 3h5v5h-5zM3 12h5v5H3zM12 12h5v5h-5z', new: 'M10 2l2.2 5.8L18 10l-5.8 2.2L10 18l-2.2-5.8L2 10l5.8-2.2z',
  best: 'M3 17v-5h4v5M8 17V4h4v13M13 17V9h4v8M1 17h18', price: 'M3 3h7l7 7-7 7-7-7zM6.5 6.5h.01',
};
const Icon = ({ d }: { d: string }) => <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"><path d={d} /></svg>;

export function BuyButton({ g, big, className }: { g: Game; big?: boolean; className?: string }) {
  const { cart, items, add, user } = useStore();
  const owned = items.some((i) => i.game_id === g.id && i.status !== 'refunded'), inCart = cart.includes(g.id);
  if (user && g.creator_id === user.id) return <a className={className ?? 'o'} href="#/createur">Ton jeu</a>;
  const text = owned ? (big ? 'Voir dans mes jeux' : 'Acheté') : inCart ? (big ? 'Voir le panier' : 'Au panier') : big ? 'Ajouter au panier' : g.price_cents ? 'Acheter' : 'Obtenir';
  return <button className={className ?? 'o'} aria-label={big ? undefined : `${text} : ${g.title}, ${price(g.price_cents)}`} onClick={() => (owned ? nav('mes-jeux') : inCart ? nav('panier') : add(g.id))}>{text}</button>;
}

function Showcase() {
  const { games, alerts, toggleAlert } = useStore();
  const list = games.filter((g) => g.showcase_rank).sort((a, b) => a.showcase_rank! - b.showcase_rank!).slice(0, 4);
  const [id, setId] = useState('');
  const big = list.find((g) => g.id === id) ?? list[0];
  if (!big) return null;
  const soon = big.status === 'upcoming';
  return <section aria-label="Nouveaux gros jeux et jeux les plus attendus"><div className="show">
    <img src={cover(big)} alt={'Illustration du jeu ' + big.title} /><div className="veil" aria-hidden />
    <div className="wrap in">
      <span className={'tag' + (soon ? ' soon' : '')}>{soon ? big.release_text : `Nouveau, ${size(big.size_bytes)} de jeu`}</span>
      <h2 aria-live="polite">{big.title}</h2><p>{big.description}</p>
      <div className="row">{soon
        ? <button className="b" aria-pressed={alerts.includes(big.id)} onClick={() => void toggleAlert(big.id)}>{alerts.includes(big.id) ? 'Alerte activée' : 'Me prévenir à la sortie'}</button>
        : <><BuyButton g={big} big className="b" /><strong className="p">{price(big.price_cents)}</strong><a className="o" href={'#/jeu/' + big.id}>Voir la fiche</a></>}</div>
      <div className="thumbs" role="group" aria-label="Choisir le jeu en vitrine">{list.map((g) =>
        <button key={g.id} aria-label={'Afficher ' + g.title} aria-pressed={g.id === big.id} onClick={() => setId(g.id)}><img src={cover(g)} alt="" /><span>{g.title}</span></button>)}</div>
    </div>
  </div></section>;
}

export function Shop({ q, setQ }: { q: string; setQ: (q: string) => void }) {
  const { games, loaded, loadError, reload } = useStore();
  const [sort, setSort] = useState('new');
  const [filter, setFilter] = useState('all');
  const [genre, setGenre] = useState('');
  const [menu, setMenu] = useState(false);
  const word = plain(q.trim());
  const list = games.filter((g) => g.status === 'published' && (!genre || g.genre === genre) && FILTERS.find((f) => f[0] === filter)![2](g)
    && (!word || plain(`${g.title} ${g.studio} ${g.genre}`).includes(word)));
  if (sort === 'best') list.sort((a, b) => b.sales_count - a.sales_count);
  if (sort === 'price') list.sort((a, b) => a.price_cents - b.price_cents);
  if (sort === 'az') list.sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  const go = (next: { sort?: string; genre?: string }) => { setSort(next.sort ?? 'new'); setGenre(next.genre ?? ''); setFilter('all'); setMenu(false); setQ(''); };
  const tab = (key: 'new' | 'best' | 'price', label: string) =>
    <button aria-pressed={!genre && !word && sort === key} onClick={() => go({ sort: key })}><Icon d={ICONS[key]} />{label}</button>;
  const titles: Record<string, string> = { new: 'Nouveautés', best: 'Meilleures ventes', price: 'Petits prix', az: 'Tous les jeux' };
  return <>
    {!word && <Showcase />}
    <section aria-label="Parcourir la boutique" className="wrap browse">
      {!word && <h1>Des jeux créés avec l’IA, dès 1 €</h1>}
      <div className="tabs" role="group" aria-label="Parcourir les jeux">
        <button aria-expanded={menu} aria-pressed={menu || !!genre} onClick={() => setMenu(!menu)}><Icon d={ICONS.cat} />Catégories</button>
        {tab('new', 'Nouveautés')}{tab('best', 'Meilleures ventes')}{tab('price', 'Petits prix')}
      </div>
      {menu && <div className="genres" role="group" aria-label="Genres">{GENRES.map((k) => {
        const g = games.find((x) => x.genre === k && x.status === 'published');
        return <button key={k} className="gt" aria-pressed={genre === k} onClick={() => go({ genre: k })}>{g && <img src={cover(g)} alt="" />}<span>{k}</span></button>;
      })}</div>}
    </section>
    <section className="wrap page">
      <div className="row between">
        <div className="row"><h2 style={{ fontSize: 26 }}>{word ? 'Résultats' : genre || titles[sort]}</h2>
          <p className="muted" aria-live="polite">{loadError || !loaded ? '' : list.length === 1 ? '1 jeu' : `${list.length} jeux`}</p></div>
        <div className="row"><label htmlFor="tri" style={{ fontSize: 15 }}>Trier par</label>
          <select id="tri" value={sort} onChange={(e) => setSort(e.target.value)} style={{ width: 'auto' }}><option value="new">Nouveautés</option><option value="best">Meilleures ventes</option><option value="price">Prix croissant</option><option value="az">Titre, A à Z</option></select></div>
      </div>
      <div className="row" role="group" aria-label="Filtrer par prix">{FILTERS.map(([k, label]) => <button key={k} className="c" aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>)}</div>
      {loadError ? <div className="note col" role="alert"><p>{loadError}</p><button className="o" style={{ alignSelf: 'flex-start' }} onClick={() => void reload()}>Réessayer</button></div>
        
        : !loaded ? <p role="status">Chargement des jeux…</p> : !list.length && <p>Aucun jeu trouvé. Essaie un autre mot ou un autre filtre.</p>}
      <div className="grid">{list.map((g, i) => <article key={g.id} className="card">
        <a className="pic" href={'#/jeu/' + g.id} tabIndex={-1} aria-hidden>{sort === 'best' && <span className="rank">N° {i + 1}</span>}<img src={cover(g)} alt="" loading="lazy" /></a>
        <div className="grow"><h3 className="wide"><a href={'#/jeu/' + g.id}>{g.title}</a></h3><p className="muted">{g.genre}, par {g.studio}</p></div>
        <div className="row between"><strong className="p">{price(g.price_cents)}</strong><BuyButton g={g} /></div>
      </article>)}</div>
    </section>
  </>;
}

export function GamePage({ id }: { id: string }) {
  const { games, items, loaded, loadError } = useStore();
  const g = games.find((x) => x.id === id) ?? items.find((i) => i.game_id === id)?.games;
  if (!g) return <div className="wrap page"><h1>{loadError || (loaded ? 'Ce jeu n’est plus en vente' : 'Chargement…')}</h1><a className="b" style={{ alignSelf: 'flex-start' }} href="#/">Voir les jeux</a></div>;
  return <div className="wrap page"><a href="#/" className="n u" style={{ alignSelf: 'flex-start' }}>Retour à la boutique</a>
    <div className="two"><img className="cov" src={cover(g)} alt={'Illustration du jeu ' + g.title} />
      <div className="col" style={{ gap: 18 }}>
        <div><h1 className="wide">{g.title}</h1><p className="muted">{g.genre}, par {g.studio}</p></div>
        <p className="pre wide" style={{ fontSize: 18 }}>{g.description}</p>
        {g.status === 'published' && <div className="box row between"><strong style={{ fontSize: 44, lineHeight: 1 }}>{price(g.price_cents)}</strong><BuyButton g={g} big className="b" /></div>}
        <div className="col"><h2 style={{ fontSize: 18 }}>Ce que l’IA a créé</h2><div className="row">{g.ai.length ? g.ai.map((a) => <span key={a} className="chip">{a}</span>) : <span className="muted">Rien de déclaré par le créateur</span>}</div></div>
        <p>{g.platform}, {size(g.size_bytes)} à télécharger</p>
        {g.demo && <p className="fine">Jeu fictif, présent pour les tests.</p>}
        {g.status === 'published' && <Report id={g.id} />}
      </div></div></div>;
}

function Report({ id }: { id: string }) {
  const { user, name } = useStore();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();
  if (done) return <p className="note" role="status">Signalement reçu. Nous allons vérifier ce jeu.</p>;
  if (!open) return <button className="n u" style={{ alignSelf: 'flex-start', paddingLeft: 0 }} onClick={() => setOpen(true)}>Signaler ce jeu</button>;
  return <form className="box" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
    void run(async () => { await rpc('report_game', { p_game: id, p_name: f.get('nom'), p_email: f.get('mail'), p_details: f.get('details') }); setDone(true); }); }}>
    <h2>Signaler ce jeu</h2>
    <label><b>Ton nom</b><input name="nom" required minLength={2} maxLength={80} defaultValue={name} autoComplete="name" /></label>
    <label><b>Ton e-mail</b><input name="mail" type="email" required defaultValue={user?.email} autoComplete="email" /></label>
    <label><b>Quel est le problème ?</b><textarea name="details" rows={4} required minLength={10} maxLength={2000} placeholder="Par exemple : ce jeu reprend un personnage protégé." /></label>
    {error && <p className="err" role="alert">{error}</p>}
    <div className="row"><button className="b" disabled={busy}>Envoyer</button><button type="button" className="n" onClick={() => setOpen(false)}>Annuler</button></div></form>;
}

export function Cart() {
  const { cart, games, loaded, remove, clear, user, settings, reload, reloadMine } = useStore();
  const { busy, error, run } = useAction();
  const list = cart.map((id) => games.find((g) => g.id === id)).filter((g): g is Game => !!g);
  const gone = loaded ? cart.filter((id) => !games.some((g) => g.id === id)) : [];
  const total = list.reduce((t, g) => t + g.price_cents, 0), short = total > 0 ? settings.min_basket_cents - total : 0;
  return <div className="wrap page narrow"><h1>Ton panier</h1>
    {gone.length > 0 && <div className="note row between"><p>{gone.length === 1 ? 'Un jeu de ton panier n’est plus en vente.' : 'Des jeux de ton panier ne sont plus en vente.'}</p><button className="o" onClick={() => gone.forEach(remove)}>Retirer</button></div>}
    {!loaded && cart.length ? <p>Chargement…</p> : !list.length ? <><p>Ton panier est vide. Ajoute un jeu depuis la boutique.</p><a className="b" style={{ alignSelf: 'flex-start' }} href="#/">Voir les jeux</a></> : <>
      {list.map((g) => <div key={g.id} className="line"><img className="mini" src={cover(g)} alt="" /><div className="grow"><strong className="wide">{g.title}</strong><p className="fine">par {g.studio}</p></div>
        <strong className="p">{price(g.price_cents)}</strong><button className="n u" aria-label={`Retirer ${g.title} du panier`} onClick={() => remove(g.id)}>Retirer</button></div>)}
      <div className="box row between"><div><p>Total</p><strong style={{ fontSize: 40, lineHeight: 1 }}>{price(total)}</strong></div>
        {!user ? <a className="b" href="#/connexion/panier">Se connecter pour acheter</a>
          : <button className="b" disabled={busy || short > 0} onClick={() => void run(async () => { await rpc('checkout_test', { p_games: list.map((g) => g.id) }); clear(); await Promise.all([reload(), reloadMine()]); nav('mes-jeux/merci'); })}>{busy ? 'Un instant…' : total ? 'Simuler le paiement' : 'Ajouter à mes jeux'}</button>}</div>
      {short > 0 && <p role="status">Il manque {euro(short)} pour atteindre le panier minimum de {euro(settings.min_basket_cents)}. <a href="#/">Ajouter un jeu</a></p>}
      {error && <p className="err" role="alert">{error}</p>}
      <p className="fine">Version de test : aucune carte demandée, aucun argent débité.</p></>}
  </div>;
}
