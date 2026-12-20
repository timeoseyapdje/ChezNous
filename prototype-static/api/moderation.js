const { IS_DEMO, stripeRequest, readJson, send } = require('./_stripe');
const { supabaseRest, requireUser } = require('./_supabase');
const { payoutOrder } = require('./_payouts');
const email = require('./_email');

// Modération et espace administrateur (cahier des charges 3.5 et 3.8).
// POST { action, ... }
//  Membres connectés : report, open-dispute, seller-evidence, review
//  Administrateurs   : admin-overview, set-seller-status, seller-application, city-save, city-delete, resolve-report, resolve-dispute, promo-list, promo-create, promo-toggle
//  Admin ou compte Boutique AkwaOne : boutique-deliver (confirmer la livraison d'une commande de la Boutique)

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const COMMISSION = { basique: 0.15, pro: 0.10, premium: 0.06 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const text = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const enc = encodeURIComponent;

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'Méthode non autorisée' });
    if (IS_DEMO) return send(res, 400, { error: 'Version démo : la modération réelle est disponible sur le site réel.' });
    const user = await requireUser(req);
    const body = await readJson(req);
    switch (body.action) {
      case 'report': return send(res, 200, await report(user, body));
      case 'open-dispute': return send(res, 200, await openDispute(user, body));
      case 'seller-evidence': return send(res, 200, await sellerEvidence(user, body));
      case 'review': return send(res, 200, await review(user, body));
      case 'boutique-deliver': return send(res, 200, await boutiqueDeliver(user, body));
      case 'set-tracking': return send(res, 200, await setTracking(user, body));
      case 'admin-overview': await requireAdmin(user); return send(res, 200, await overview());
      case 'set-seller-status': await requireAdmin(user); return send(res, 200, await setSellerStatus(user, body));
      case 'resolve-report': await requireAdmin(user); return send(res, 200, await resolveReport(user, body));
      case 'resolve-dispute': await requireAdmin(user); return send(res, 200, await resolveDispute(user, body));
      case 'report-thread': await requireAdmin(user); return send(res, 200, await reportThread(body));
      case 'seller-application': await requireAdmin(user); return send(res, 200, await decideApplication(user, body));
      case 'city-save': await requireAdmin(user); return send(res, 200, await citySave(user, body));
      case 'city-delete': await requireAdmin(user); return send(res, 200, await cityDelete(user, body));
      case 'promo-list': await requireAdmin(user); return send(res, 200, await promoList());
      case 'promo-create': await requireAdmin(user); return send(res, 200, await promoCreate(user, body));
      case 'promo-toggle': await requireAdmin(user); return send(res, 200, await promoToggle(user, body));
      default: return send(res, 400, { error: 'Action inconnue' });
    }
  } catch (err) {
    console.error('moderation error:', err.message);
    return send(res, err.status || 500, { error: err.status && err.status < 500 ? err.message : 'Action impossible pour le moment.' });
  }
};

async function requireAdmin(user) {
  const [p] = await supabaseRest('GET', `profiles?id=eq.${user.id}&select=role`);
  if (!p || p.role !== 'admin') throw fail('Réservé aux administrateurs.', 403);
}
async function audit(adminId, action, targetType, targetId, note) {
  await supabaseRest('POST', 'admin_audit', { admin_id: adminId, action, target_type: targetType, target_id: String(targetId), note: note || null }, { Prefer: 'return=minimal' });
}

// ----- Membres -----
async function report(user, body) {
  const type = body.targetType;
  const id = text(body.targetId, 80);
  const reason = text(body.reason, 500);
  if (!['listing', 'message', 'review', 'conversation'].includes(type) || !id) throw fail('Contenu invalide');
  if (reason.length < 3) throw fail('Précisez la raison du signalement.');
  let excerpt = null;
  if (type === 'listing') {
    const [l] = await supabaseRest('GET', `listings?id=eq.${enc(id)}&select=name,description,seller_name`);
    if (!l) throw fail('Annonce introuvable', 404);
    excerpt = `${l.name} — ${l.seller_name || ''}${l.description ? ` : ${l.description}` : ''}`;
  } else if (type === 'message') {
    // Seul le destinataire peut signaler un message reçu.
    const [m] = await supabaseRest('GET', `messages?id=eq.${enc(id)}&recipient_id=eq.${user.id}&select=body`);
    if (!m) throw fail('Message introuvable', 404);
    excerpt = m.body;
  } else if (type === 'conversation') {
    // Discussion entière : target_id = membre signalé. Extrait des derniers messages, gardé même si la discussion est supprimée.
    if (!UUID.test(id) || id === user.id) throw fail('Discussion invalide');
    const rows = await supabaseRest('GET', `messages?or=(and(sender_id.eq.${user.id},recipient_id.eq.${id}),and(sender_id.eq.${id},recipient_id.eq.${user.id}))&select=sender_id,body,created_at&order=created_at.desc&limit=15`);
    if (!rows || !rows.length) throw fail('Discussion introuvable', 404);
    excerpt = rows.reverse().map(m => `${m.sender_id === id ? 'Membre signalé' : 'Signaleur'} : ${m.body}`).join('\n');
  } else {
    const [r] = await supabaseRest('GET', `reviews?id=eq.${enc(id)}&select=comment,rating`);
    if (!r) throw fail('Avis introuvable', 404);
    excerpt = `${r.rating}/5 — ${r.comment || ''}`;
  }
  try {
    await supabaseRest('POST', 'reports', {
      reporter_id: user.id, target_type: type, target_id: id, reason, excerpt: text(excerpt, type === 'conversation' ? 3000 : 1000),
    }, { Prefer: 'return=minimal' });
  } catch (e) {
    throw fail('Vous avez déjà signalé ce contenu. Notre équipe l\'examine.', 409);
  }
  return { ok: true };
}

async function openDispute(user, body) {
  const number = Number(body.orderNumber);
  const evidence = text(body.evidence, 2000);
  if (!Number.isInteger(number) || number <= 0) throw fail('Commande invalide');
  if (evidence.length < 10) throw fail('Décrivez le problème en quelques phrases (10 caractères minimum).');
  const [order] = await supabaseRest('GET', `orders?order_number=eq.${number}&buyer_id=eq.${user.id}&select=order_number,buyer_id,seller_id,seller_name,items,slot,amount_cad,payment_method,channel,status,escrow_status`);
  if (!order) throw fail('Commande introuvable', 404);
  if (order.channel === 'boutique') throw fail('Pour une commande de la Boutique AkwaOne, contactez directement notre équipe (page Contact) : nous réglons le problème avec vous.', 409);
  if (order.status !== 'confirmee' || order.escrow_status !== 'retenu') throw fail('Un litige ne peut être ouvert que sur une commande payée en attente de réception.', 409);
  try {
    await supabaseRest('POST', 'disputes', {
      order_number: number, buyer_id: user.id, seller_id: order.seller_id || null, buyer_evidence: evidence,
    }, { Prefer: 'return=minimal' });
  } catch (e) {
    throw fail('Un litige est déjà ouvert pour cette commande.', 409);
  }
  // Le paiement reste bloqué jusqu'à la décision d'un administrateur.
  await supabaseRest('PATCH', `orders?order_number=eq.${number}&escrow_status=eq.retenu`, { escrow_status: 'litige' }, { Prefer: 'return=minimal' });
  await email.disputeOpened(order).catch(e => console.error('email litige:', e.message));
  return { ok: true };
}

async function sellerEvidence(user, body) {
  const number = Number(body.orderNumber);
  const evidence = text(body.evidence, 2000);
  if (!Number.isInteger(number) || number <= 0) throw fail('Commande invalide');
  if (evidence.length < 10) throw fail('Expliquez votre version en quelques phrases (10 caractères minimum).');
  const rows = await supabaseRest('PATCH', `disputes?order_number=eq.${number}&seller_id=eq.${user.id}&status=eq.open`, { seller_evidence: evidence }, { Prefer: 'return=representation' });
  if (!rows || !rows.length) throw fail('Aucun litige ouvert pour cette commande.', 404);
  return { ok: true };
}

// Avis vérifié : seul l'acheteur d'une commande payée et terminée peut noter, une seule fois (cahier 3.11).
async function review(user, body) {
  const number = Number(body.orderNumber);
  const rating = Number(body.rating);
  const comment = text(body.comment, 600);
  if (!Number.isInteger(number) || number <= 0) throw fail('Commande invalide');
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw fail('Choisissez une note de 1 à 5 étoiles.');
  const [order] = await supabaseRest('GET', `orders?order_number=eq.${number}&buyer_id=eq.${user.id}&select=id,order_number,seller_id,items,status`);
  if (!order) throw fail('Commande introuvable', 404);
  if (order.status !== 'terminee') throw fail('Vous pourrez laisser un avis une fois la commande terminée.', 409);
  const [p] = await supabaseRest('GET', `profiles?id=eq.${user.id}&select=full_name`);
  const parts = String((p && p.full_name) || '').trim().split(/\s+/).filter(Boolean);
  const author = parts.length ? `${parts[0]}${parts[1] ? ` ${parts[1][0].toUpperCase()}.` : ''}` : 'Client vérifié';
  const first = (order.items || []).find(i => UUID.test(String(i.id)));
  try {
    await supabaseRest('POST', 'reviews', {
      order_id: order.id, order_number: number, buyer_id: user.id, seller_id: order.seller_id || null,
      listing_id: first ? first.id : null, rating, comment: comment || null, author_name: author.slice(0, 40), approved: true,
    }, { Prefer: 'return=minimal' });
  } catch (e) {
    throw fail('Vous avez déjà laissé un avis pour cette commande.', 409);
  }
  return { ok: true };
}

// Boutique AkwaOne : pas de code de réception, la livraison est confirmée par l'administration (cahier 3.2 et 3.5).
async function boutiqueDeliver(user, body) {
  const number = Number(body.orderNumber);
  if (!Number.isInteger(number) || number <= 0) throw fail('Commande invalide');
  const [p] = await supabaseRest('GET', `profiles?id=eq.${user.id}&select=role`);
  const official = await supabaseRest('GET', `official_shops?seller_id=eq.${user.id}&select=seller_id`);
  const isAdmin = p && p.role === 'admin';
  if (!isAdmin && !(official && official.length)) throw fail('Réservé à l\'administration AkwaOne.', 403);
  const [order] = await supabaseRest('GET', `orders?order_number=eq.${number}&select=guest_email,order_number,buyer_id,seller_id,seller_name,items,slot,amount_cad,payment_method,channel,status,escrow_status`).catch(() => supabaseRest('GET', `orders?order_number=eq.${number}&select=order_number,buyer_id,seller_id,seller_name,items,slot,amount_cad,payment_method,channel,status,escrow_status`));
  if (!order) throw fail('Commande introuvable', 404);
  if (!isAdmin && order.seller_id !== user.id) throw fail('Commande introuvable', 404);
  if (order.channel !== 'boutique') throw fail('Cette commande n\'est pas une commande de la Boutique AkwaOne.', 409);
  if (order.status !== 'confirmee' || order.escrow_status !== 'retenu') throw fail('Cette commande est déjà livrée, annulée ou en litige.', 409);
  await supabaseRest('PATCH', `orders?order_number=eq.${number}&escrow_status=eq.retenu`, {
    status: 'terminee', escrow_status: 'libéré', payout_status: 'platform',
  }, { Prefer: 'return=minimal' });
  if (isAdmin) await audit(user.id, 'boutique_delivered', 'order', number);
  await email.orderDelivered(order).catch(e => console.error('email livraison:', e.message));
  return { ok: true };
}

// Suivi du colis : le vendeur (ou l'admin) saisit le transporteur et le numéro ; l'acheteur est prévenu par courriel.
const CARRIERS = ['Postes Canada', 'Purolator', 'UPS', 'FedEx', 'DHL', 'Canpar', 'Intelcom', 'Autre'];
async function setTracking(user, body) {
  const number = Number(body.orderNumber);
  const carrier = CARRIERS.includes(body.carrier) ? body.carrier : null;
  const tracking = text(body.trackingNumber, 60).replace(/[^A-Za-z0-9 -]/g, '');
  if (!Number.isInteger(number) || number <= 0) throw fail('Commande invalide');
  if (!carrier) throw fail('Choisissez le transporteur.');
  if (tracking.length < 4) throw fail('Numéro de suivi invalide.');
  const [p] = await supabaseRest('GET', `profiles?id=eq.${user.id}&select=role`);
  const filter = p && p.role === 'admin' ? '' : `&seller_id=eq.${user.id}`;
  const [order] = await supabaseRest('GET', `orders?order_number=eq.${number}${filter}&select=guest_email,order_number,buyer_id,seller_id,seller_name,items,slot,amount_cad,payment_method,status`).catch(() => supabaseRest('GET', `orders?order_number=eq.${number}${filter}&select=order_number,buyer_id,seller_id,seller_name,items,slot,amount_cad,payment_method,status`));
  if (!order) throw fail('Commande introuvable', 404);
  if (order.status !== 'confirmee') throw fail('Le suivi ne peut être ajouté que sur une commande en cours.', 409);
  await supabaseRest('PATCH', `orders?order_number=eq.${number}`, {
    tracking_number: tracking, tracking_carrier: carrier, shipped_at: new Date().toISOString(),
  }, { Prefer: 'return=minimal' });
  await email.orderShipped({ ...order, tracking_number: tracking, tracking_carrier: carrier }).catch(e => console.error('email expédition:', e.message));
  return { ok: true };
}

// ----- Administrateurs -----
async function authUsers() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?per_page=1000`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!r.ok) return {};
  const data = await r.json().catch(() => ({}));
  return Object.fromEntries((data.users || []).map((u) => [u.id, u.email]));
}

async function overview() {
  const [orders, sellers, plans, officials, listings, reports, disputes, auditLog, emails, applications, cities, bankRows] = await Promise.all([
    supabaseRest('GET', 'orders?select=order_number,buyer_id,seller_id,seller_name,items,slot,subtotal_cad,fees_cad,amount_cad,status,escrow_status,channel,payout_status,payout_amount_cad,payout_error,paid_at&order=order_number.desc&limit=20000'),
    supabaseRest('GET', 'profiles?role=eq.seller&select=id,full_name,city,seller_status,seller_status_note,seller_status_at,created_at&order=created_at.desc&limit=2000'),
    supabaseRest('GET', 'seller_plans?select=seller_id,plan,shop_name,status'),
    supabaseRest('GET', 'official_shops?select=seller_id'),
    supabaseRest('GET', 'listings?active=eq.true&select=seller_id&limit=20000'),
    supabaseRest('GET', 'reports?status=eq.pending&select=id,target_type,target_id,reason,excerpt,created_at,reporter_id&order=created_at.asc&limit=200'),
    supabaseRest('GET', 'disputes?status=eq.open&select=id,order_number,buyer_id,seller_id,buyer_evidence,seller_evidence,created_at&order=created_at.asc&limit=200'),
    supabaseRest('GET', 'admin_audit?select=action,target_type,target_id,note,created_at&order=created_at.desc&limit=30'),
    authUsers(),
    supabaseRest('GET', 'seller_applications?status=eq.pending&select=id,user_id,shop_name,city,category,description,plan,created_at&order=created_at.asc&limit=200').catch(() => []),
    supabaseRest('GET', 'cities?select=name,province,status,position&order=position.asc,name.asc').catch(() => []),
    supabaseRest('GET', 'payment_accounts?stripe_account_id=not.is.null&select=user_id,payouts_enabled').catch(() => []),
  ]);
  const bankOk = new Set((bankRows || []).filter((b) => b.payouts_enabled).map((b) => b.user_id));
  const bankStarted = new Set((bankRows || []).map((b) => b.user_id));
  const planOf = Object.fromEntries((plans || []).map((p) => [p.seller_id, p]));
  const official = new Set((officials || []).map((o) => o.seller_id));
  const listingCount = {};
  (listings || []).forEach((l) => { listingCount[l.seller_id] = (listingCount[l.seller_id] || 0) + 1; });

  // Statistiques : ventes payées (non remboursées), vendeurs actifs, commissions des ventes libérées (hors Boutique AkwaOne) + frais de service.
  const paid = (orders || []).filter((o) => o.status === 'confirmee' || o.status === 'terminee');
  const totalSales = paid.reduce((s, o) => s + Number(o.amount_cad || 0), 0);
  const released = (orders || []).filter((o) => o.status === 'terminee' && o.escrow_status === 'libéré');
  const commissions = released.reduce((s, o) => {
    const fees = Number(o.fees_cad || 0);
    if (!o.seller_id || o.channel === 'boutique' || official.has(o.seller_id)) return s + fees;
    const plan = planOf[o.seller_id] && planOf[o.seller_id].status === 'active' ? planOf[o.seller_id].plan : 'basique';
    return s + Number(o.subtotal_cad || 0) * (COMMISSION[plan] || COMMISSION.basique) + fees;
  }, 0);
  const activeSellers = (sellers || []).filter((s) => s.seller_status === 'active').length;

  const orderNumbers = (disputes || []).map((d) => d.order_number);
  const disputeOrders = orderNumbers.length
    ? await supabaseRest('GET', `orders?order_number=in.(${orderNumbers.join(',')})&select=order_number,seller_name,items,amount_cad,paid_at`)
    : [];
  const orderOf = Object.fromEntries((disputeOrders || []).map((o) => [o.order_number, o]));
  const names = Object.fromEntries((sellers || []).map((s) => [s.id, s.full_name]));

  return {
    stats: { totalSales: Math.round(totalSales * 100) / 100, activeSellers, commissions: Math.round(commissions * 100) / 100, openDisputes: (disputes || []).length, pendingReports: (reports || []).length },
    sellers: (sellers || []).map((s) => ({
      id: s.id, name: s.full_name || '', email: emails[s.id] || '', city: s.city || '',
      shop: (planOf[s.id] && planOf[s.id].shop_name) || '', plan: (planOf[s.id] && planOf[s.id].status === 'active' && planOf[s.id].plan) || 'basique',
      official: official.has(s.id), listings: listingCount[s.id] || 0,
      bank: bankOk.has(s.id) ? 'verified' : bankStarted.has(s.id) ? 'pending' : 'missing',
      status: s.seller_status, note: s.seller_status_note || '', statusAt: s.seller_status_at, createdAt: s.created_at,
    })),
    reports: (reports || []).map((r) => ({ id: r.id, type: r.target_type, targetId: r.target_id, reason: r.reason, excerpt: r.excerpt || '', createdAt: r.created_at, reporter: emails[r.reporter_id] || '' })),
    disputes: (disputes || []).map((d) => {
      const o = orderOf[d.order_number] || {};
      return {
        id: d.id, orderNumber: d.order_number, seller: o.seller_name || names[d.seller_id] || '', amount: Number(o.amount_cad || 0),
        items: (o.items || []).map((i) => `${i.name} x${i.qty}`).join(', '),
        buyer: emails[d.buyer_id] || '', buyerEvidence: d.buyer_evidence, sellerEvidence: d.seller_evidence || '', createdAt: d.created_at,
      };
    }),
    audit: auditLog || [],
    applications: (applications || []).map((a) => ({
      id: a.id, shop: a.shop_name, city: a.city, category: a.category || '', description: a.description, plan: a.plan,
      email: emails[a.user_id] || '', createdAt: a.created_at,
    })),
    cities: cities || [],
    // Commandes de la Boutique à livrer (la libération du paiement est faite par l'administration).
    boutiqueOrders: (orders || []).filter((o) => o.channel === 'boutique' && o.status === 'confirmee' && o.escrow_status === 'retenu').slice(0, 100).map((o) => ({
      orderNumber: o.order_number, buyer: emails[o.buyer_id] || '', amount: Number(o.amount_cad || 0), paidAt: o.paid_at,
      items: (o.items || []).map((i) => `${i.name} x${i.qty}`).join(', '),
    })),
    // Versements aux vendeurs en attente (compte bancaire manquant) ou refusés : réessayés chaque jour.
    payouts: (orders || []).filter((o) => o.payout_status === 'pending' || o.payout_status === 'failed').slice(0, 100).map((o) => ({
      orderNumber: o.order_number, seller: o.seller_name || names[o.seller_id] || '', amount: Number(o.payout_amount_cad || 0),
      status: o.payout_status, error: o.payout_error || '',
    })),
  };
}

async function setSellerStatus(admin, body) {
  const id = String(body.sellerId || '');
  const status = body.status === 'suspended' ? 'suspended' : body.status === 'active' ? 'active' : null;
  if (!UUID.test(id) || !status) throw fail('Demande invalide');
  const note = text(body.note, 300);
  if (status === 'suspended' && note.length < 3) throw fail('Indiquez la raison de la suspension.');
  const rows = await supabaseRest('PATCH', `profiles?id=eq.${id}&role=eq.seller`, {
    seller_status: status, seller_status_note: note || null, seller_status_at: new Date().toISOString(),
  }, { Prefer: 'return=representation' });
  if (!rows || !rows.length) throw fail('Vendeur introuvable', 404);
  await audit(admin.id, status === 'suspended' ? 'suspend_seller' : 'reactivate_seller', 'seller', id, note);
  return { ok: true };
}

// ----- Candidatures vendeur -----
async function decideApplication(admin, body) {
  const id = String(body.id || '');
  const approve = body.decision === 'approved';
  if (!UUID.test(id) || !['approved', 'rejected'].includes(body.decision)) throw fail('Demande invalide');
  const note = text(body.note, 500);
  if (!approve && note.length < 3) throw fail('Indiquez au candidat la raison du refus.');
  const [app] = await supabaseRest('GET', `seller_applications?id=eq.${id}&status=eq.pending&select=id,user_id,shop_name,city,plan`);
  if (!app) throw fail('Cette demande a déjà été traitée.', 409);

  if (approve) {
    // Le rôle n'est donné que par le serveur (clé service_role) : un acheteur passe vendeur, un admin garde son rôle.
    await supabaseRest('PATCH', `profiles?id=eq.${app.user_id}&role=eq.buyer`, { role: 'seller' }, { Prefer: 'return=minimal' });
    await supabaseRest('PATCH', `profiles?id=eq.${app.user_id}`, {
      seller_status: 'active', seller_status_note: null, seller_status_at: new Date().toISOString(), city: app.city,
    }, { Prefer: 'return=minimal' });
    // Nom de la boutique : gardé sur la ligne de formule (Basique tant qu'aucun abonnement payé ne la remplace).
    const [plan] = await supabaseRest('GET', `seller_plans?seller_id=eq.${app.user_id}&select=seller_id`);
    if (plan) await supabaseRest('PATCH', `seller_plans?seller_id=eq.${app.user_id}`, { shop_name: app.shop_name }, { Prefer: 'return=minimal' });
    else await supabaseRest('POST', 'seller_plans', { seller_id: app.user_id, plan: 'basique', shop_name: app.shop_name, status: 'active' }, { Prefer: 'return=minimal' });
  }
  await supabaseRest('PATCH', `seller_applications?id=eq.${id}`, {
    status: approve ? 'approved' : 'rejected', decision_note: note || null, decided_by: admin.id, decided_at: new Date().toISOString(),
  }, { Prefer: 'return=minimal' });
  await audit(admin.id, approve ? 'application_approved' : 'application_rejected', 'seller', app.user_id, `${app.shop_name}${note ? ` — ${note}` : ''}`);
  await email.sellerApplicationDecided(app.user_id, app, approve, note).catch(() => false);
  return { ok: true };
}

// ----- Villes -----
async function citySave(admin, body) {
  const name = text(body.name, 60).replace(/\s+/g, ' ');
  const oldName = text(body.oldName, 60);
  const status = body.status === 'soon' ? 'soon' : 'active';
  const province = (text(body.province, 4) || 'NB').toUpperCase();
  if (name.length < 2 || !/^[\p{L}][\p{L}\s'’.-]*$/u.test(name)) throw fail('Nom de ville invalide.');
  if (!/^[A-Z]{2,4}$/.test(province)) throw fail('Province invalide (ex. NB).');
  const fields = { name, status, province };
  if (Number.isFinite(Number(body.position))) fields.position = Math.max(0, Math.min(999, Math.round(Number(body.position))));
  if (oldName) {
    const rows = await supabaseRest('PATCH', `cities?name=eq.${enc(oldName)}`, fields, { Prefer: 'return=representation' });
    if (!rows || !rows.length) throw fail('Ville introuvable', 404);
  } else {
    const [last] = await supabaseRest('GET', 'cities?select=position&order=position.desc&limit=1');
    if (fields.position === undefined) fields.position = ((last && last.position) || 0) + 1;
    const [exists] = await supabaseRest('GET', `cities?name=eq.${enc(name)}&select=name`);
    if (exists) throw fail('Cette ville existe déjà.', 409);
    await supabaseRest('POST', 'cities', fields, { Prefer: 'return=minimal' });
  }
  await audit(admin.id, oldName ? 'city_updated' : 'city_added', 'city', name, status === 'soon' ? 'bientôt disponible' : 'ouverte');
  return { ok: true };
}

async function cityDelete(admin, body) {
  const name = text(body.name, 60);
  if (!name) throw fail('Demande invalide');
  const [row] = await supabaseRest('GET', `cities?name=eq.${enc(name)}&select=status`);
  if (!row) throw fail('Ville introuvable', 404);
  const active = await supabaseRest('GET', 'cities?status=eq.active&select=name');
  if (row.status === 'active' && (active || []).length <= 1) throw fail('Gardez au moins une ville ouverte.');
  await supabaseRest('DELETE', `cities?name=eq.${enc(name)}`, undefined, { Prefer: 'return=minimal' });
  await audit(admin.id, 'city_deleted', 'city', name);
  return { ok: true };
}

async function resolveReport(admin, body) {
  const id = String(body.reportId || '');
  const decision = body.decision === 'removed' ? 'removed' : body.decision === 'approved' ? 'approved' : null;
  if (!UUID.test(id) || !decision) throw fail('Demande invalide');
  const [r] = await supabaseRest('GET', `reports?id=eq.${id}&status=eq.pending&select=id,target_type,target_id,reporter_id`);
  if (!r) throw fail('Signalement déjà traité ou introuvable.', 404);
  if (decision === 'removed') {
    // Retrait : l'annonce est désactivée, le message ou l'avis est supprimé.
    if (r.target_type === 'listing') await supabaseRest('PATCH', `listings?id=eq.${enc(r.target_id)}`, { active: false }, { Prefer: 'return=minimal' });
    if (r.target_type === 'message') await supabaseRest('DELETE', `messages?id=eq.${enc(r.target_id)}`, undefined, { Prefer: 'return=minimal' });
    if (r.target_type === 'review') await supabaseRest('DELETE', `reviews?id=eq.${enc(r.target_id)}`, undefined, { Prefer: 'return=minimal' });
    // Discussion signalée : les messages du membre signalé dans cette discussion sont supprimés.
    if (r.target_type === 'conversation' && r.reporter_id) {
      await supabaseRest('DELETE', `messages?sender_id=eq.${enc(r.target_id)}&recipient_id=eq.${r.reporter_id}`, undefined, { Prefer: 'return=minimal' });
    }
  }
  // Tous les signalements sur le même contenu sont clos par la même décision.
  await supabaseRest('PATCH', `reports?target_type=eq.${r.target_type}&target_id=eq.${enc(r.target_id)}&status=eq.pending`, {
    status: decision, resolved_by: admin.id, resolved_at: new Date().toISOString(),
  }, { Prefer: 'return=minimal' });
  await audit(admin.id, decision === 'removed' ? 'report_removed' : 'report_approved', r.target_type, r.target_id);
  return { ok: true };
}

// ===== Codes promo (Stripe : coupon + code promotionnel) =====
// Saisis par les acheteurs sur la page de paiement Stripe. La réduction est à la charge d'AkwaOne (pas des vendeurs).
// Compatibilité : les versions récentes de l'API Stripe rangent le coupon sous « promotion.coupon ».
function promoCoupon(p) {
  const c = p.coupon || (p.promotion && p.promotion.coupon);
  return c && typeof c === 'object' ? c : {};
}
function promoView(p) {
  const c = promoCoupon(p);
  return {
    id: p.id, code: p.code, active: !!p.active,
    percent: c.percent_off || null, amount: c.amount_off ? c.amount_off / 100 : null,
    duration: c.duration, used: p.times_redeemed || 0, max: p.max_redemptions || null,
    expiresAt: p.expires_at ? new Date(p.expires_at * 1000).toISOString() : null,
    firstOrder: !!(p.restrictions && p.restrictions.first_time_transaction),
    minimum: p.restrictions && p.restrictions.minimum_amount ? p.restrictions.minimum_amount / 100 : null,
    createdAt: p.created ? new Date(p.created * 1000).toISOString() : null,
  };
}
async function promoList() {
  const list = await stripeRequest('GET', '/promotion_codes', { limit: 100, expand: ['data.coupon'] })
    .catch(() => stripeRequest('GET', '/promotion_codes', { limit: 100, expand: ['data.promotion.coupon'] }));
  return { codes: (list.data || []).map(promoView) };
}
async function promoCreate(admin, body) {
  const code = text(body.code, 40).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const kind = body.kind === 'amount' ? 'amount' : 'percent';
  const value = Number(body.value);
  if (code.length < 3) throw fail('Le code doit faire au moins 3 caractères (lettres, chiffres, - ou _).');
  if (kind === 'percent' && !(value > 0 && value <= 100)) throw fail('Pourcentage entre 1 et 100.');
  if (kind === 'amount' && !(value > 0 && value <= 1000)) throw fail('Montant entre 0,01 et 1000 $.');
  const max = Number(body.maxRedemptions) || 0;
  const minimum = Number(body.minimum) || 0;
  const expires = body.expiresAt ? Date.parse(body.expiresAt) : 0;
  if (expires && expires < Date.now()) throw fail('La date de fin doit être dans le futur.');
  const coupon = await stripeRequest('POST', '/coupons', {
    duration: 'once', name: code,
    ...(kind === 'percent' ? { percent_off: value } : { amount_off: Math.round(value * 100), currency: 'cad' }),
    metadata: { created_by: admin.id, app: 'akwaone' },
  });
  let promo;
  try {
    const params = (couponField) => ({
      ...couponField, code,
      ...(max > 0 ? { max_redemptions: Math.floor(max) } : {}),
      ...(expires ? { expires_at: Math.floor(expires / 1000) } : {}),
      restrictions: {
        ...(body.firstOrder ? { first_time_transaction: true } : {}),
        ...(minimum > 0 ? { minimum_amount: Math.round(minimum * 100), minimum_amount_currency: 'cad' } : {}),
      },
      metadata: { created_by: admin.id },
    });
    promo = await stripeRequest('POST', '/promotion_codes', params({ coupon: coupon.id })).catch((e) => {
      if (!/coupon|promotion/i.test(e.message) || /already exists|existe/i.test(e.message)) throw e;
      return stripeRequest('POST', '/promotion_codes', params({ promotion: { type: 'coupon', coupon: coupon.id } }));
    });
  } catch (e) {
    await stripeRequest('DELETE', `/coupons/${coupon.id}`).catch(() => {});
    throw fail(/already exists|existe/i.test(e.message) ? 'Ce code existe déjà.' : `Stripe a refusé le code : ${e.message}`);
  }
  await audit(admin.id, 'promo_created', 'promo', code, kind === 'percent' ? `${value} %` : `${value} $`);
  return { code: promoView({ ...promo, coupon }) };
}
async function promoToggle(admin, body) {
  const id = String(body.id || '');
  if (!/^promo_[A-Za-z0-9]+$/.test(id)) throw fail('Code invalide');
  const promo = await stripeRequest('POST', `/promotion_codes/${id}`, { active: !!body.active });
  await audit(admin.id, body.active ? 'promo_enabled' : 'promo_disabled', 'promo', promo.code);
  return { ok: true };
}

// Discussion signalée : l'administrateur lit l'échange complet (même si un membre l'a supprimée de sa liste).
async function reportThread(body) {
  const id = String(body.reportId || '');
  if (!UUID.test(id)) throw fail('Demande invalide');
  const [r] = await supabaseRest('GET', `reports?id=eq.${id}&select=target_type,target_id,reporter_id`);
  if (!r || r.target_type !== 'conversation' || !r.reporter_id) throw fail('Signalement introuvable', 404);
  const a = r.reporter_id, b = r.target_id;
  const rows = await supabaseRest('GET', `messages?or=(and(sender_id.eq.${a},recipient_id.eq.${b}),and(sender_id.eq.${b},recipient_id.eq.${a}))&select=sender_id,body,created_at&order=created_at.asc&limit=500`);
  const names = await supabaseRest('GET', `profiles?id=in.(${a},${b})&select=id,full_name`);
  const nameOf = Object.fromEntries((names || []).map(n => [n.id, n.full_name || 'Membre']));
  return {
    reporter: nameOf[a] || 'Signaleur', reported: nameOf[b] || 'Membre signalé',
    messages: (rows || []).map(m => ({ fromReported: m.sender_id === b, body: m.body, at: m.created_at })),
  };
}

async function resolveDispute(admin, body) {
  const id = String(body.disputeId || '');
  const decision = body.decision === 'buyer' ? 'buyer' : body.decision === 'seller' ? 'seller' : null;
  if (!UUID.test(id) || !decision) throw fail('Demande invalide');
  const [d] = await supabaseRest('GET', `disputes?id=eq.${id}&status=eq.open&select=id,order_number`);
  if (!d) throw fail('Litige déjà tranché ou introuvable.', 404);
  const [order] = await supabaseRest('GET', `orders?order_number=eq.${d.order_number}&select=guest_email,order_number,buyer_id,seller_id,seller_name,items,slot,payment_method,amount_cad,status,escrow_status,stripe_payment_intent_id`).catch(() => supabaseRest('GET', `orders?order_number=eq.${d.order_number}&select=order_number,buyer_id,seller_id,seller_name,items,slot,payment_method,amount_cad,status,escrow_status,stripe_payment_intent_id`));
  if (!order || order.escrow_status !== 'litige') throw fail('La commande n\'est plus en litige.', 409);

  if (decision === 'buyer') {
    // Remboursement réel de l'acheteur.
    if (order.stripe_payment_intent_id) {
      await stripeRequest('POST', '/refunds', {
        payment_intent: order.stripe_payment_intent_id,
        amount: Math.round(Number(order.amount_cad) * 100),
        metadata: { order_number: String(order.order_number), reason: 'dispute' },
      }, { 'Idempotency-Key': `dispute-refund-${order.order_number}` });
    }
    await supabaseRest('PATCH', `orders?order_number=eq.${order.order_number}&escrow_status=eq.litige`, {
      status: 'remboursee', escrow_status: 'remboursé', cancelled_at: new Date().toISOString(),
    }, { Prefer: 'return=minimal' });
  } else {
    // Paiement libéré au vendeur : la commande est terminée.
    await supabaseRest('PATCH', `orders?order_number=eq.${order.order_number}&escrow_status=eq.litige`, {
      status: 'terminee', escrow_status: 'libéré',
    }, { Prefer: 'return=minimal' });
  }
  await supabaseRest('PATCH', `disputes?id=eq.${id}`, {
    status: 'resolved', decision, decided_by: admin.id, decided_at: new Date().toISOString(),
  }, { Prefer: 'return=minimal' });
  await audit(admin.id, decision === 'buyer' ? 'dispute_buyer' : 'dispute_seller', 'order', order.order_number);
  let payout = null;
  if (decision === 'seller') payout = (await payoutOrder(order.order_number).catch(e => { console.error('payout:', e.message); return { status: 'failed' }; })).status;
  await email.disputeDecided(order, decision).catch(e => console.error('email décision:', e.message));
  return { ok: true, payout };
}
