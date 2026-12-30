-- Fichiers -------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('covers', 'covers', true, 5242880, array['image/png','image/jpeg','image/webp']),
  ('game-files', 'game-files', false, 52428800, array['application/zip','application/x-zip-compressed']);

create policy "envoyer dans son dossier" on storage.objects for insert to authenticated
  with check (bucket_id in ('covers','game-files') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "lire ses fichiers et ses achats" on storage.objects for select to authenticated using (
  (bucket_id in ('covers','game-files') and (storage.foldername(name))[1] = (select auth.uid())::text)
  or (bucket_id = 'game-files' and ((select private.is_admin()) or exists (
    select 1 from public.games g join public.order_items i on i.game_id = g.id
    where g.file_path = storage.objects.name and i.buyer_id = (select auth.uid())
      and i.status <> 'refunded' and i.first_downloaded_at is not null)))
);
-- Un fichier déposé ne peut plus être remplacé : seul un envoi abandonné peut être supprimé.
create policy "supprimer un envoi abandonné" on storage.objects for delete to authenticated using (
  bucket_id in ('covers','game-files') and (storage.foldername(name))[1] = (select auth.uid())::text
  and not exists (select 1 from public.games g where g.file_path = storage.objects.name or g.cover_path = storage.objects.name)
);

-- Jeux de démonstration, à supprimer avant l'ouverture : delete from public.games where demo;
insert into public.games (studio, title, description, genre, price_cents, platform, ai, size_bytes, cover_path, status, release_text, showcase_rank, demo, sales_count, published_at) values
('Studio Escargot','Turbo Limace','La course la plus lente du monde, à fond la caisse. Douze circuits baveux et un turbo au sel à éviter absolument.','Course',129,'Windows et Mac','{Images,Code,Musique}',858993459,'demo/limace.svg','published',null,null,true,0,now()-interval '1 day'),
('Maëlle K.','Le Phare de Brume','Rallume le phare d’une île oubliée et guide les bateaux perdus. Une aventure calme, à finir en une soirée.','Aventure',299,'Windows','{Images,Textes,Voix}',3435973836,'demo/phare.svg','published',null,4,true,0,now()-interval '2 days'),
('Croustille','Grille-Pain Ronin','Un grille-pain sans maître cherche la tartine parfaite. Des combats de deux minutes, sabre à la fente.','Action',100,'Navigateur et Windows','{Images,Code}',429496729,'demo/toaster.svg','published',null,null,true,0,now()-interval '3 days'),
('Atelier Zéro G','Potager Orbital','Fais pousser des tomates en orbite, nourris la station et garde assez d’air pour demain.','Gestion',199,'Windows, Mac et Linux','{Images,Musique}',1610612736,'demo/potager.svg','published',null,null,true,0,now()-interval '4 days'),
('Petit Heaume','Donjon de Poche','Un donjon complet dans une pause café. Chaque partie dure dix minutes et change à chaque fois.','Jeu de rôle',149,'Windows et Android','{Code,Textes,Images}',966367641,'demo/donjon.svg','published',null,null,true,0,now()-interval '5 days'),
('Nina et Sol','Minuit, Galerie 9','Un tableau a disparu et tous les portraits ont vu le voleur. Interroge-les avant l’ouverture.','Aventure',349,'Windows et Mac','{Textes,Voix,Images}',4939212390,'demo/galerie.svg','published',null,3,true,0,now()-interval '6 days'),
('Grand Fond','Abysses et Cie','Dirige une petite compagnie de sous-marins : explore, livre et ne perds pas le contact radio.','Gestion',249,'Windows','{Images,Code}',3006477107,'demo/abysses.svg','published',null,null,true,0,now()-interval '7 days'),
('Solène P.','Blocs de Lune','Empile des blocs endormis jusqu’à la lune sans en réveiller un seul.','Réflexion',0,'Navigateur','{Images,Musique,Code}',214748364,'demo/lune.svg','published',null,null,true,0,now()-interval '8 days'),
('Équipe de démonstration','Cité Zéro','La ville s’est endormie sous la garde d’un géant de métal. À toi de la rallumer, quartier par quartier.','Aventure',0,'Windows','{Images,Code}',1,'demo/cite.svg','upcoming','Très attendu, sortie en mars 2027',1,true,0,null),
('Équipe de démonstration','Dragon de Papier','Plie, déplie et vole. Un dragon en origami traverse les montagnes avant la saison des pluies.','Aventure',0,'Windows','{Images,Musique}',1,'demo/dragon.svg','upcoming','Très attendu, sortie en avril 2027',2,true,0,null);
