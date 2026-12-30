import { createClient } from '@supabase/supabase-js';

// Clé « publishable » : faite pour être publique, les droits sont fixés dans la base.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://ktjpinycriltvjgubojh.supabase.co';
const key = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_dzWTScrI9O3nF3g_U8Vybg_-uMNOmaV';
export const db = createClient(url, key, { auth: { flowType: 'pkce' } });

export type Game = {
  id: string; creator_id: string | null; studio: string; title: string; description: string; genre: string; price_cents: number;
  platform: string; ai: string[]; size_bytes: number; cover_path: string; file_path: string | null;
  status: 'pending' | 'published' | 'rejected' | 'withdrawn' | 'upcoming'; rejection_reason: string | null;
  release_text: string | null; showcase_rank: number | null; demo: boolean; sales_count: number; published_at: string | null; created_at: string;
};
export type Item = {
  id: string; order_id: string; game_id: string; price_cents: number; status: 'paid' | 'refund_requested' | 'refunded';
  refund_reason: string | null; refunded_at: string | null; first_downloaded_at: string | null; created_at: string; games: Game;
};
export type Settings = {
  min_price_cents: number; min_basket_cents: number; payout_threshold_cents: number; commission_bps: number;
  card_fee_bps: number; card_fee_fixed_cents: number;
};
export const DEFAULTS: Settings = { min_price_cents: 100, min_basket_cents: 300, payout_threshold_cents: 2500, commission_bps: 1000, card_fee_bps: 150, card_fee_fixed_cents: 25 };

export const GENRES = ['Action', 'Aventure', 'Course', 'Gestion', 'Jeu de rôle', 'Réflexion'];
export const AI = ['Images', 'Code', 'Musique', 'Textes', 'Voix'];
export const MAX_UPLOAD = 50 * 1024 * 1024;
const GO = 1024 ** 3;
export const TIERS = [{ max: 2 * GO, fee: 1000, label: 'Jusqu’à 2 Go' }, { max: 10 * GO, fee: 1500, label: 'De 2 à 10 Go' }, { max: Infinity, fee: 2500, label: 'Plus de 10 Go' }];

export const euro = (cents: number) => (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 }) + '\u00a0€';
export const price = (cents: number) => (cents === 0 ? 'Gratuit' : (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 }) + '\u00a0€');
export const size = (b: number) => (b < 1024 ** 2 ? Math.max(1, Math.round(b / 1024)) + '\u00a0Ko' : b < GO ? Math.round(b / 1024 ** 2) + '\u00a0Mo' : (b / GO).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + '\u00a0Go');
export const date = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
export const parsePrice = (t: string) => { const s = t.trim().replace(',', '.'); return /^\d{1,3}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : NaN; };
export const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const cover = (g: Pick<Game, 'cover_path'>) => g.cover_path.startsWith('demo/') ? 'covers/' + g.cover_path.slice(5) : db.storage.from('covers').getPublicUrl(g.cover_path).data.publicUrl;
export const net = (cents: number, s: Settings) => cents === 0 ? 0 : cents - Math.round(cents * s.commission_bps / 10000) - Math.round(cents * s.card_fee_bps / 10000) - s.card_fee_fixed_cents;

const MESSAGES: [string, string][] = [
  ['not_signed_in', 'Connecte-toi pour continuer.'], ['rights_required', 'Coche la case sur les droits.'], ['adult_required', 'Il faut avoir 18 ans pour vendre un jeu.'],
  ['price_too_low', 'Le prix minimum est de 1 €. Mets 0 si ton jeu est gratuit.'], ['cover_missing', 'L’image n’est pas arrivée. Choisis-la à nouveau.'], ['file_missing', 'Le fichier du jeu n’est pas arrivé. Choisis-le à nouveau.'],
  ['cart_empty', 'Ton panier est vide.'], ['game_unavailable', 'Un jeu de ton panier n’est plus en vente. Retire-le pour continuer.'], ['own_game', 'Ton panier contient un de tes propres jeux. Retire-le pour continuer.'],
  ['already_owned', 'Tu as déjà un des jeux de ton panier. Retire-le pour continuer.'], ['min_basket', 'Le panier minimum est de 3 €. Ajoute un autre jeu.'],
  ['waiver_required', 'Coche la case avant de télécharger.'], ['reason_required', 'Explique en une phrase d’au moins 10 caractères.'], ['too_many', 'Trop de signalements reçus pour ce jeu. Réessaie dans une heure.'],
  ['not_allowed', 'Tu n’as pas accès à cette action.'], ['not_found', 'Cette action n’est plus possible. Recharge la page.'],
  ['Invalid login credentials', 'E-mail ou mot de passe incorrect.'], ['Email not confirmed', 'Ouvre d’abord le lien de confirmation reçu par e-mail.'], ['already registered', 'Un compte existe déjà avec cet e-mail.'],
  ['rate limit', 'Trop d’essais d’affilée. Réessaie dans une heure.'], ['Password should be', 'Choisis un mot de passe d’au moins 8 caractères.'], ['is invalid', 'Cet e-mail n’est pas accepté. Vérifie-le.'],
  ['exceeded the maximum', 'Le fichier dépasse 50 Mo, la limite pendant les tests.'], ['mime type', 'Ce type de fichier n’est pas accepté.'], ['violates check constraint', 'Un champ est trop court ou trop long. Vérifie le formulaire.'],
  ['fetch', 'Connexion impossible. Vérifie ta connexion Internet et réessaie.'],
];
export const explain = (e: unknown) => {
  const text = String((e as { message?: string })?.message ?? e);
  return MESSAGES.find(([k]) => text.includes(k))?.[1] ?? 'Quelque chose n’a pas marché. Réessaie dans un instant.';
};
export async function rpc<T = unknown>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(name, args);
  if (error) throw error;
  return data as T;
}
