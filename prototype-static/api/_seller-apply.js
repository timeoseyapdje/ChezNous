const { IS_DEMO, readJson, send } = require('./_stripe');
const { supabaseRest, requireUser } = require('./_supabase');
const email = require('./_email');

// Candidature vendeur, servie par api/seller-plan?action=apply (limite de 12 fonctions Vercel).
// GET  : état de la dernière candidature du membre connecté.
// POST : dépose une candidature (en attente) et prévient l'équipe par courriel (aide@akwaone.ca).
// Le rôle vendeur n'est donné qu'à l'approbation par un admin (api/moderation.js, action seller-application).
const PLANS = ['basique', 'pro', 'premium'];
const text = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

module.exports = async (req, res) => {
  try {
    if (IS_DEMO) return send(res, 400, { error: 'Version démo : les candidatures sont traitées sur le site réel.' });
    const user = await requireUser(req);
    if (req.method === 'GET') return send(res, 200, await current(user));
    if (req.method === 'POST') return send(res, 200, await apply(user, await readJson(req)));
    return send(res, 405, { error: 'Méthode non autorisée' });
  } catch (err) {
    console.error('seller-apply error:', err.message);
    return send(res, err.status || 500, { error: err.status && err.status < 500 ? err.message : 'Candidature impossible pour le moment.' });
  }
};

async function current(user) {
  const [profile] = await supabaseRest('GET', `profiles?id=eq.${user.id}&select=role`);
  const [app] = await supabaseRest('GET', `seller_applications?user_id=eq.${user.id}&select=id,shop_name,city,plan,status,decision_note,created_at,decided_at&order=created_at.desc&limit=1`);
  return { role: (profile && profile.role) || 'buyer', application: app || null };
}

async function apply(user, body) {
  const [profile] = await supabaseRest('GET', `profiles?id=eq.${user.id}&select=role`);
  if (profile && (profile.role === 'seller' || profile.role === 'admin')) throw fail('Votre compte vendeur est déjà actif.', 409);
  const [pending] = await supabaseRest('GET', `seller_applications?user_id=eq.${user.id}&status=eq.pending&select=id`);
  if (pending) throw fail('Votre demande est déjà en cours d\'examen. Vous recevrez un courriel dès la décision.', 409);

  const cities = await supabaseRest('GET', 'cities?status=eq.active&select=name');
  const app = {
    user_id: user.id,
    shop_name: text(body.shopName, 80),
    city: text(body.city, 60),
    category: text(body.category, 60) || null,
    description: text(body.description, 2000),
    plan: PLANS.includes(body.plan) ? body.plan : 'basique',
  };
  if (app.shop_name.length < 2) throw fail('Indiquez le nom de votre boutique.');
  if (!(cities || []).some((c) => c.name === app.city)) throw fail('Choisissez une ville desservie.');
  if (app.description.length < 10) throw fail('Décrivez votre activité en quelques phrases (10 caractères minimum).');

  const [row] = await supabaseRest('POST', 'seller_applications', app, { Prefer: 'return=representation' });
  await email.sellerApplicationToTeam(row, user.email).catch(() => false);
  return { ok: true, application: { id: row.id, status: row.status, shop_name: row.shop_name, plan: row.plan, created_at: row.created_at } };
}
