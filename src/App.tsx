import { useEffect, useState } from 'react';
import { Library, Login } from './Account';
import { Creator, Moderation, Sell } from './Creator';
import { Cart, GamePage, Shop } from './Shop';
import { nav, Provider, useRoute, useStore } from './store';

export const App = () => <Provider><Site /></Provider>;
const NAMES: Record<string, string> = { '': 'Boutique', panier: 'Panier', 'mes-jeux': 'Mes jeux', vendre: 'Vendre un jeu', createur: 'Espace créateur', connexion: 'Mon compte', moderation: 'Modération', conditions: 'Conditions', jeu: 'Fiche du jeu' };

function Site() {
  const [page = '', arg = ''] = useRoute();
  const { user, cart, admin, ready } = useStore();
  const [q, setQ] = useState('');
  useEffect(() => { document.title = (NAMES[page] ?? 'Page introuvable') + ' · IA Games Shop'; }, [page]);
  const priv = (el: React.ReactNode) => (user ? el : ready ? <Login next={page} /> : <div className="wrap page"><p>Chargement…</p></div>);
  return <div className="app">
    <div className="strip"><div className="wrap row between" style={{ gap: '0 16px' }}><span className="promo">Version de test : aucun vrai paiement.</span>
      <div className="row" style={{ gap: 20 }}><a className="u" href="#/vendre">Vendre mon jeu</a><a href="#/createur" style={{ textDecoration: 'none' }}>Espace créateur</a>{admin && <a href="#/moderation" style={{ textDecoration: 'none' }}>Modération</a>}</div></div></div>
    <header className="wrap bar"><a className="brand" href="#/" onClick={() => setQ('')} aria-label="IA Games Shop, retour à la boutique">IA Games Shop</a>
      <div className="find"><input type="search" aria-label="Rechercher un jeu" placeholder="Rechercher un jeu, un genre, un créateur" value={q} onChange={(e) => { setQ(e.target.value); if (page) nav(''); }} /></div>
      <nav className="row" style={{ gap: 4 }} aria-label="Navigation principale"><a className="n" href="#/mes-jeux">Mes jeux</a><a className="n" href="#/connexion">{user ? 'Compte' : 'Connexion'}</a><a className="b" style={{ minHeight: 44, padding: '8px 20px' }} href="#/panier">Panier ({cart.length})</a></nav></header>
    <main>{page === '' ? <Shop q={q} setQ={setQ} /> : page === 'jeu' ? <GamePage id={arg} /> : page === 'panier' ? <Cart /> : page === 'connexion' ? <Login next={arg} /> : page === 'vendre' ? <Sell />
      : page === 'mes-jeux' ? priv(<Library thanks={arg === 'merci'} />) : page === 'createur' ? priv(<Creator thanks={arg === 'merci'} />) : page === 'moderation' && admin ? <Moderation /> : page === 'conditions' ? <Terms />
      : <div className="wrap page"><h1>Page introuvable</h1><a className="b" style={{ alignSelf: 'flex-start' }} href="#/">Voir les jeux</a></div>}</main>
    <footer><div className="wrap row between"><span>IA Games Shop, version de test. Jeux et créateurs de démonstration fictifs.</span><a href="#/conditions">Règles de vente et remboursements</a></div></footer>
  </div>;
}

const Terms = () => <div className="wrap page narrow"><h1>Règles de vente et remboursements</h1>
  <p className="note">Projet de règles pour la version de test. Il doit être relu par un juriste avant l’ouverture.</p>
  <h2>Pour les acheteurs</h2><ul className="col" style={{ margin: 0, paddingLeft: 20 }}>
    <li>Le panier minimum est de 3 €, sauf pour les jeux gratuits.</li><li>Tant que tu n’as pas téléchargé un jeu, tu peux renoncer à l’achat pendant 14 jours et être remboursé, depuis « Mes jeux ».</li>
    <li>Le téléchargement met fin à ce droit, après ton accord exprès.</li><li>Si un jeu ne marche pas ou ne correspond pas à sa fiche, demande un remboursement depuis « Mes jeux ». Le créateur a 30 jours pour le corriger.</li></ul>
  <h2>Pour les créateurs</h2><ul className="col" style={{ margin: 0, paddingLeft: 20 }}>
    <li>Tu dois avoir 18 ans et posséder les droits sur tout le contenu de ton jeu.</li><li>Tu indiques ce qui a été créé avec l’IA et tu montres de vraies images du jeu.</li>
    <li>Le dépôt coûte 10 €, 15 € ou 25 € selon la taille. Il est remboursé si le jeu est refusé, sauf fraude ou virus.</li><li>Le premier dépôt est offert aux 50 premiers créateurs.</li><li>La boutique garde 10 % de chaque vente. Les frais bancaires sont déduits de ta part.</li><li>Tes gains sont versés à partir de 25 €.</li></ul>
  <h2>Signaler un jeu</h2><p>Chaque fiche a un lien « Signaler ce jeu ». Nous vérifions les signalements et pouvons retirer un jeu en expliquant pourquoi au créateur.</p></div>;
