# IA Games Shop

Boutique de jeux créés avec l'IA. **Version de test : les paiements, dépôts et remboursements sont simulés.**

## Lancer le site sur son ordinateur

Il faut [Node.js](https://nodejs.org) 22 ou plus récent.

```
npm install
npm run dev
```

Le site s'ouvre sur http://localhost:5173.

## Ce qui est en place

- Vitrine, recherche, genres, tris et filtres de prix
- Comptes, panier, achat simulé, téléchargement, rétractation et demande de remboursement
- Dépôt d'un jeu (.zip de 50 Mo maximum) et espace créateur
- Modération des jeux, des remboursements et des signalements

## Organisation

- `src/` : le site (React, TypeScript, Vite)
- `supabase/migrations/` : la base de données, déjà installée sur le projet Supabase
- `supabase/tests/regles.mjs` : tests des prix et des droits d'accès (`npm run test:db`)

Les prix, commissions et droits sont vérifiés dans la base, jamais dans le navigateur. Les tarifs se changent dans la table `settings`. La clé Supabase de `src/lib.ts` est publique par conception. Ne mets jamais la clé secrète (`service_role`) dans ce dépôt.

Donner l'accès à la modération, dans l'éditeur SQL de Supabase :

```sql
insert into private.admins select id from auth.users where email = 'ton-email';
```

## Avant l'ouverture

- Brancher les vrais paiements et les versements (Stripe Connect)
- Régler la TVA avec un comptable et faire relire les conditions par un juriste
- Envoyer les confirmations d'achat et de rétractation par e-mail
- Ajouter une analyse antivirus et un stockage pour les gros fichiers
- Ajouter les mentions légales et la politique de confidentialité
- Supprimer les jeux de démonstration
