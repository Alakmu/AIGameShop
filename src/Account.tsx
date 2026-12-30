import { useState } from 'react';
import { cover, date, db, price, rpc, size, type Item } from './lib';
import { nav, useAction, useStore } from './store';

export function Login({ next }: { next: string }) {
  const { user, name } = useStore();
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in');
  const [sent, setSent] = useState('');
  const { busy, error, setError, run } = useAction();
  if (user) return <div className="wrap page small"><h1>Bonjour {name}</h1><p>Tu es connecté avec {user.email}.</p>
    <div className="row"><a className="b" href={'#/' + (next || 'mes-jeux')}>Continuer</a><button className="o" onClick={() => void db.auth.signOut()}>Se déconnecter</button></div><Password /></div>;
  const back = location.origin + location.pathname;
  return <div className="wrap page small"><h1>{mode === 'in' ? 'Se connecter' : mode === 'up' ? 'Créer un compte' : 'Mot de passe oublié'}</h1>
    {sent ? <p className="note" role="status">{sent}</p> : <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget), email = String(f.get('email')).trim(), password = String(f.get('password') ?? '');
      void run(async () => {
        if (mode === 'in') { const { error } = await db.auth.signInWithPassword({ email, password }); if (error) throw error; nav(next || ''); return; }
        if (mode === 'forgot') { const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: back }); if (error) throw error; setSent('Si un compte existe avec cet e-mail, un lien vient de partir. Ouvre-le ici, puis change ton mot de passe dans Mon compte.'); return; }
        const { data, error } = await db.auth.signUp({ email, password, options: { data: { display_name: String(f.get('nom')).trim() }, emailRedirectTo: back } });
        if (error) throw error;
        if (data.session) nav(next || ''); else setSent('Compte créé. Ouvre le lien reçu par e-mail, puis connecte-toi.');
      }); }}>
      {mode === 'up' && <label><b>Nom affiché</b><input name="nom" required minLength={2} maxLength={40} autoComplete="nickname" /><span className="fine">Il apparaît sur tes jeux si tu en vends.</span></label>}
      <label><b>E-mail</b><input name="email" type="email" required autoComplete="email" /></label>
      {mode !== 'forgot' && <label><b>Mot de passe</b><input name="password" type="password" required minLength={mode === 'up' ? 8 : 1} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} />{mode === 'up' && <span className="fine">8 caractères minimum.</span>}</label>}
      {error && <p className="err" role="alert">{error}</p>}
      <button className="b" disabled={busy}>{busy ? 'Un instant…' : mode === 'in' ? 'Se connecter' : mode === 'up' ? 'Créer mon compte' : 'Recevoir un lien'}</button></form>}
    <div className="row"><button className="n u" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setSent(''); setError(''); }}>{mode === 'in' ? 'Créer un compte' : 'J’ai déjà un compte'}</button>
      {mode === 'in' && <button className="n u" onClick={() => { setMode('forgot'); setError(''); }}>Mot de passe oublié</button>}</div></div>;
}

function Password() {
  const [ok, setOk] = useState(false);
  const { busy, error, run } = useAction();
  return <form className="box" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget, password = String(new FormData(form).get('password'));
    void run(async () => { const { error } = await db.auth.updateUser({ password }); if (error) throw error; form.reset(); setOk(true); }); }}>
    <label><b>Nouveau mot de passe</b><input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
    {error && <p className="err" role="alert">{error}</p>}{ok && <p role="status">Mot de passe changé.</p>}
    <button className="o" style={{ alignSelf: 'flex-start' }} disabled={busy}>Changer le mot de passe</button></form>;
}

export function Library({ thanks }: { thanks: boolean }) {
  const { items } = useStore();
  return <div className="wrap page narrow"><h1>Mes jeux achetés</h1>
    {thanks && <p className="note" role="status">Achat simulé. Tes jeux sont prêts à télécharger.</p>}
    {!items.length && <><p>Les jeux que tu achètes arrivent ici, prêts à télécharger.</p><a className="b" style={{ alignSelf: 'flex-start' }} href="#/">Voir les jeux</a></>}
    {items.map((i) => <Owned key={i.id} i={i} />)}</div>;
}

function Owned({ i }: { i: Item }) {
  const { reload, reloadMine } = useStore();
  const [panel, setPanel] = useState<'' | 'dl' | 'refund'>('');
  const [waiver, setWaiver] = useState(false);
  const [info, setInfo] = useState('');
  const { busy, error, run } = useAction();
  const g = i.games, first = !i.first_downloaded_at, paid = i.price_cents > 0;
  const canWithdraw = first && Date.now() - +new Date(i.created_at) < 14 * 864e5;
  const download = () => run(async () => {
    const path = await rpc<string | null>('start_download', { p_item: i.id, p_waiver: waiver });
    const a = document.createElement('a');
    if (path) {
      const { data, error } = await db.storage.from('game-files').createSignedUrl(path, 120, { download: g.title + '.zip' });
      if (error) throw error;
      a.href = data.signedUrl;
    } else { a.href = URL.createObjectURL(new Blob([`${g.title}\n\nFichier factice : ce jeu de démonstration n’existe pas.\n`], { type: 'text/plain' })); a.download = g.title + '.txt'; }
    a.click(); setPanel(''); setInfo('Téléchargement lancé.'); await reloadMine();
  });
  return <div className="line"><img className="mini" src={cover(g)} alt="" />
    <div className="grow"><strong className="wide" style={{ fontSize: 19 }}>{g.title}</strong><p className="fine">{g.platform}, {size(g.size_bytes)}. {price(i.price_cents)}, le {date(i.created_at)}</p></div>
    {i.status !== 'refunded' && <button className="o" disabled={busy} onClick={() => (first && paid ? setPanel(panel === 'dl' ? '' : 'dl') : void download())}>Télécharger</button>}
    {i.status === 'paid' && paid && <button className="n u" onClick={() => setPanel(panel === 'refund' ? '' : 'refund')}>{canWithdraw ? 'Renoncer au contrat ici' : 'Demander un remboursement'}</button>}
    {i.status === 'refunded' && <p style={{ flexBasis: '100%' }}>Remboursé le {date(i.refunded_at!)} ({i.refund_reason}). Montant simulé : {price(i.price_cents)}. Commande {i.order_id.slice(0, 8)}.</p>}
    {i.status === 'refund_requested' && <p style={{ flexBasis: '100%' }}>Demande de remboursement envoyée : « {i.refund_reason} »</p>}
    {panel === 'dl' && <div className="box col" style={{ flexBasis: '100%', gap: 14 }}><label className="check"><input type="checkbox" checked={waiver} onChange={(e) => setWaiver(e.target.checked)} /><span>Je demande à recevoir ce jeu tout de suite et je reconnais perdre mon droit de rétractation de 14 jours.</span></label>
      <p className="fine">La garantie reste valable si le jeu ne marche pas ou ne correspond pas à sa fiche.</p><button className="b" style={{ alignSelf: 'flex-start' }} disabled={!waiver || busy} onClick={() => void download()}>Télécharger maintenant</button></div>}
    {panel === 'refund' && <form className="box" style={{ flexBasis: '100%' }} onSubmit={(e) => { e.preventDefault(); const r = new FormData(e.currentTarget).get('raison');
      void run(async () => { await rpc('request_refund', { p_item: i.id, p_reason: r }); setPanel(''); await Promise.all([reload(), reloadMine()]); }); }}>
      {canWithdraw ? <p>Tu n’as pas encore téléchargé ce jeu : tu seras remboursé de {price(i.price_cents)}, sans avoir à te justifier.</p>
        : <label><b>Que se passe-t-il avec ce jeu ?</b><textarea name="raison" rows={3} required minLength={10} maxLength={1000} /></label>}
      <button className="b" style={{ alignSelf: 'flex-start' }} disabled={busy}>{canWithdraw ? 'Confirmer la rétractation' : 'Envoyer la demande'}</button></form>}
    {info && <p role="status" className="fine" style={{ flexBasis: '100%' }}>{info}</p>}
    {error && <p className="err" role="alert" style={{ flexBasis: '100%' }}>{error}</p>}</div>;
}
