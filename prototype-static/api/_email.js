const { supabaseRest } = require('./_supabase');

// Courriels transactionnels (Resend). Envoyés uniquement aux membres qui ont accepté les notifications par courriel
// (profiles.notify_email, case cochée à l'inscription ou dans Paramètres → Notifications).
// Un échec d'envoi n'interrompt jamais l'action en cours (paiement, annulation, litige…).

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const SITE = (process.env.SITE_URL || 'https://www.akwaone.ca').replace(/\/$/, '');

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const money = (n) => `${Number(n || 0).toFixed(2)} $ CA`;
const itemsText = (items) => (items || []).map(i => `${i.name} x${i.qty}`).join(', ');

function layout(title, bodyHtml, cta, guest = false) {
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;color:#131A17;line-height:1.5">
  <div style="padding:20px 0;border-bottom:2px solid #146B4F"><img src="${SITE}/assets/logos/akwaone-logo.png" alt="AkwaOne" height="32" style="height:32px"></div>
  <h2 style="color:#146B4F;font-size:20px;margin:24px 0 12px">${escapeHtml(title)}</h2>
  ${bodyHtml}
  ${cta ? `<p style="margin:24px 0"><a href="${SITE}/${cta.href}" style="background:#146B4F;color:#fff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:bold;display:inline-block">${escapeHtml(cta.label)}</a></p>` : ''}
  <p style="font-size:12px;color:#777;border-top:1px solid #eee;padding-top:12px;margin-top:28px">
    AkwaOne — Many cultures, one market. Boutique et marketplace au Nouveau-Brunswick.<br>
    ${guest ? 'Vous recevez ce courriel car vous avez passé une commande sur AkwaOne en tant qu\'invité.' : `Vous recevez ce courriel car vous avez accepté les notifications par courriel. Pour ne plus les recevoir :
    <a href="${SITE}/profil.html#notifications" style="color:#146B4F">Paramètres → Notifications</a>.`}
  </p></div>`;
}

async function sendEmail(to, subject, html) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !apiKey.startsWith('re_') || !to) return false;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM || 'AkwaOne <aide@akwaone.ca>', to, subject, html }),
    });
    if (!r.ok) console.error('email resend error:', r.status, (await r.text()).slice(0, 200));
    return r.ok;
  } catch (e) {
    console.error('email error:', e.message);
    return false;
  }
}

// Adresse d'un membre, seulement s'il a accepté les courriels.
async function consentingEmail(userId) {
  if (!userId) return null;
  try {
    const [p] = await supabaseRest('GET', `profiles?id=eq.${userId}&select=notify_email`);
    if (!p || p.notify_email === false) return null;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${userId}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!r.ok) return null;
    const u = await r.json();
    return u.email || null;
  } catch (e) {
    console.error('email consent error:', e.message);
    return null;
  }
}

async function notifyUser(userId, subject, title, bodyHtml, cta) {
  const to = await consentingEmail(userId);
  if (!to) return false;
  return sendEmail(to, subject, layout(title, bodyHtml, cta));
}

// Acheteur d'une commande : un membre (s'il a accepté les courriels) ou un invité (courriel donné au paiement).
async function notifyBuyer(o, subject, title, bodyHtml, cta) {
  if (!o.buyer_id && o.guest_email) return sendEmail(o.guest_email, subject, layout(title, bodyHtml, null, true));
  return notifyUser(o.buyer_id, subject, title, bodyHtml, cta);
}

// ----- Événements du cahier des charges (3.10) -----
function orderBlock(o) {
  return `<p style="background:#F6F1E7;border-radius:12px;padding:12px 16px">
    <b>Commande #${o.order_number}</b> — ${escapeHtml(o.seller_name || 'AkwaOne')}<br>
    ${escapeHtml(itemsText(o.items))}<br>
    ${o.slot ? `<b>Créneau :</b> ${escapeHtml(o.slot)}<br>` : ''}
    <b>Total :</b> ${money(o.amount_cad)}${o.payment_method ? ` • ${escapeHtml(o.payment_method)}` : ''}
  </p>`;
}

async function orderConfirmed(o) {
  const boutique = o.channel === 'boutique';
  // Invité : reçu envoyé à l'adresse donnée au paiement, avec le code de réception (il n'a pas d'espace « Mes commandes »).
  if (!o.buyer_id && o.guest_email) {
    await sendEmail(o.guest_email, `Commande #${o.order_number} confirmée — reçu AkwaOne`, layout('Merci, votre commande est confirmée',
      `<p>Votre paiement a bien été reçu. Voici votre reçu :</p>${orderBlock(o)}
       ${boutique
        ? '<p>Votre commande est préparée et expédiée par l\'équipe AkwaOne.</p>'
        : `<p>Votre paiement est conservé en sécurité jusqu'à la réception. Votre <b>code de réception</b> : <b style="font-size:18px;letter-spacing:2px">${escapeHtml(o.release_code || '')}</b><br>Donnez-le au vendeur uniquement quand tout est conforme.</p>`}
       <p>Une question sur cette commande ? Écrivez-nous à aide@akwaone.ca en indiquant le numéro #${o.order_number}.</p>`,
      { href: 'connexion.html?inscription=1', label: 'Créer mon compte gratuit' }, true));
  } else {
    await notifyBuyer(o, `Commande #${o.order_number} confirmée — reçu AkwaOne`, 'Merci, votre commande est confirmée',
      `<p>Votre paiement a bien été reçu. Voici votre reçu :</p>${orderBlock(o)}
       ${boutique
        ? '<p>Votre commande est préparée et expédiée par l\'équipe AkwaOne. Vous serez prévenu à la livraison.</p>'
        : `<p>Votre paiement est conservé en sécurité jusqu'à la réception. Votre <b>code de réception</b> est affiché dans « Mes commandes » : donnez-le au vendeur uniquement quand tout est conforme.</p>`}`,
      { href: 'mes-commandes.html', label: 'Voir ma commande' });
  }
  if (!boutique && o.seller_id) {
    await notifyUser(o.seller_id, `Nouvelle commande #${o.order_number} à traiter`, 'Vous avez reçu une nouvelle commande',
      `${orderBlock(o)}${o.details ? `<p><b>Précisions du client :</b> ${escapeHtml(o.details)}</p>` : ''}
       <p>Le paiement est conservé par AkwaOne. À la livraison, demandez au client son code de réception et saisissez-le dans votre tableau de bord pour recevoir le paiement.</p>`,
      { href: 'tableau-de-bord.html', label: 'Ouvrir mon tableau de bord' });
  }
}

async function orderCancelled(o) {
  await notifyBuyer(o, `Commande #${o.order_number} annulée`, 'Votre commande est annulée',
    `${orderBlock(o)}<p>Le remboursement de <b>${money(o.amount_cad)}</b> est émis sur votre moyen de paiement d'origine (sous 5 jours ouvrables).</p>`,
    { href: 'mes-commandes.html', label: 'Mes commandes' });
  if (o.seller_id && o.channel !== 'boutique') {
    await notifyUser(o.seller_id, `Commande #${o.order_number} annulée par le client`, 'Une commande a été annulée',
      `${orderBlock(o)}<p>Le client a annulé cette commande et a été remboursé. Vous n'avez rien à expédier.</p>`,
      { href: 'tableau-de-bord.html', label: 'Mon tableau de bord' });
  }
}

async function bookingReminder(o) {
  return notifyBuyer(o, `Rappel : votre rendez-vous ${o.slot ? `du ${o.slot}` : ''} avec ${o.seller_name}`, 'Votre rendez-vous approche',
    `${orderBlock(o)}<p>Annulation gratuite jusqu'à 24 h avant le créneau, depuis « Mes commandes ». Une question ? Écrivez au vendeur dans la messagerie.</p>`,
    { href: 'mes-commandes.html', label: 'Voir ma réservation' });
}

async function disputeOpened(o) {
  if (!o.seller_id) return;
  await notifyUser(o.seller_id, `Litige ouvert sur la commande #${o.order_number}`, 'Un client a ouvert un litige',
    `${orderBlock(o)}<p>Le paiement reste bloqué jusqu'à la décision de l'équipe AkwaOne. Donnez votre version et vos preuves (date d'envoi, suivi, échanges) depuis votre tableau de bord.</p>`,
    { href: 'tableau-de-bord.html', label: 'Répondre au litige' });
}

async function disputeDecided(o, decision) {
  const buyerWins = decision === 'buyer';
  await notifyBuyer(o, `Décision sur votre litige — commande #${o.order_number}`, 'Votre litige a été tranché',
    `${orderBlock(o)}<p>${buyerWins
      ? `Après examen des preuves, l'équipe AkwaOne a tranché en votre faveur : <b>${money(o.amount_cad)}</b> vous sont remboursés (sous 5 jours ouvrables).`
      : 'Après examen des preuves des deux parties, l\'équipe AkwaOne a tranché en faveur du vendeur : le paiement lui est versé.'}</p>`,
    { href: 'mes-commandes.html', label: 'Mes commandes' });
  if (o.seller_id) {
    await notifyUser(o.seller_id, `Décision sur le litige — commande #${o.order_number}`, 'Le litige a été tranché',
      `${orderBlock(o)}<p>${buyerWins
        ? 'Après examen des preuves, l\'équipe AkwaOne a tranché en faveur du client, qui est remboursé.'
        : 'Après examen des preuves, l\'équipe AkwaOne a tranché en votre faveur : le paiement vous est versé.'}</p>`,
      { href: 'tableau-de-bord.html', label: 'Mon tableau de bord' });
  }
}

async function orderDelivered(o) {
  await notifyBuyer(o, `Commande #${o.order_number} livrée`, 'Votre commande est livrée',
    `${orderBlock(o)}<p>Merci pour votre achat ! Vous pouvez maintenant laisser un avis depuis « Mes commandes ».</p>`,
    { href: 'mes-commandes.html', label: 'Laisser un avis' });
}

const TRACKING_URLS = {
  'Postes Canada': (n) => `https://www.canadapost-postescanada.ca/track-reperage/fr#/search?searchFor=${encodeURIComponent(n)}`,
  'Purolator': (n) => `https://www.purolator.com/fr/expedition/suivi?pin=${encodeURIComponent(n)}`,
  'UPS': (n) => `https://www.ups.com/track?loc=fr_CA&tracknum=${encodeURIComponent(n)}`,
  'FedEx': (n) => `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(n)}`,
  'DHL': (n) => `https://www.dhl.com/ca-fr/home/suivi.html?tracking-id=${encodeURIComponent(n)}`,
  'Canpar': (n) => `https://www.canpar.com/fr/tracking/delivery_options.htm?barcode=${encodeURIComponent(n)}`,
  'Intelcom': (n) => `https://intelcomexpress.com/fr/suivi-de-colis/?tracking-id=${encodeURIComponent(n)}`,
};
async function orderShipped(o) {
  const link = TRACKING_URLS[o.tracking_carrier] ? TRACKING_URLS[o.tracking_carrier](o.tracking_number) : '';
  return notifyBuyer(o, `Commande #${o.order_number} expédiée`, 'Votre commande est en route',
    `${orderBlock(o)}<p><b>Transporteur :</b> ${escapeHtml(o.tracking_carrier || '—')}<br><b>Numéro de suivi :</b> ${escapeHtml(o.tracking_number)}</p>
     ${link ? `<p><a href="${link}" style="color:#146B4F">Suivre mon colis</a></p>` : ''}
     <p>À la réception, si tout est conforme, donnez votre code de réception au vendeur (visible dans « Mes commandes »).</p>`,
    { href: 'mes-commandes.html', label: 'Mes commandes' });
}

async function newMessage(recipientId, senderName, preview) {
  return notifyUser(recipientId, `Nouveau message de ${senderName} sur AkwaOne`, 'Vous avez un nouveau message',
    `<p><b>${escapeHtml(senderName)}</b> vous a écrit :</p>
     <p style="background:#F6F1E7;border-radius:12px;padding:12px 16px">${escapeHtml(String(preview || '').slice(0, 300))}</p>`,
    { href: 'messagerie.html', label: 'Répondre' });
}

// ----- Candidatures vendeur -----
const TEAM_EMAIL = process.env.TEAM_EMAIL || process.env.CONTACT_TO || 'aide@akwaone.ca';

// Adresse du compte, sans condition de consentement : réservé aux réponses à une démarche du membre (candidature).
async function accountEmail(userId) {
  try {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${userId}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!r.ok) return null;
    return (await r.json()).email || null;
  } catch (e) { return null; }
}

// Nouvelle candidature : courriel à l'équipe (aide@akwaone.ca), avec le lien vers le tableau de bord admin.
async function sellerApplicationToTeam(app, applicantEmail) {
  const row = (k, v) => `<tr><td style="padding:4px 12px 4px 0;color:#777">${k}</td><td style="padding:4px 0"><b>${escapeHtml(v)}</b></td></tr>`;
  const html = layout('Nouvelle demande de compte vendeur', `
    <p>Une personne demande à ouvrir une boutique sur AkwaOne. Elle attend votre approbation.</p>
    <table style="font-size:14px;margin:12px 0">${row('Boutique', app.shop_name)}${row('Ville', app.city)}${row('Catégorie', app.category || '—')}${row('Formule', app.plan)}${row('Courriel', applicantEmail || '—')}</table>
    <p style="background:#F6F1E7;border-radius:12px;padding:12px 16px;white-space:pre-wrap">${escapeHtml(app.description)}</p>`,
    { href: 'tableau-de-bord.html#candidatures', label: 'Examiner la demande' });
  return sendEmail(TEAM_EMAIL, `[Vendeur] Nouvelle demande : ${app.shop_name}`, html);
}

async function sellerApplicationDecided(userId, app, approved, note) {
  const to = await accountEmail(userId);
  if (!to) return false;
  const html = approved
    ? layout('Votre boutique est approuvée', `
      <p>Bonne nouvelle : votre boutique <b>${escapeHtml(app.shop_name)}</b> est approuvée sur AkwaOne.</p>
      <p>Dernière étape avant de publier : ajoutez votre compte bancaire depuis votre tableau de bord. Stripe le vérifie automatiquement, puis vos ventes vous sont versées dessus.</p>
      ${note ? `<p style="background:#F6F1E7;border-radius:12px;padding:12px 16px">${escapeHtml(note)}</p>` : ''}`,
      { href: 'tableau-de-bord.html', label: 'Ouvrir mon tableau de bord' })
    : layout('Votre demande de boutique', `
      <p>Merci pour votre intérêt. Votre demande pour <b>${escapeHtml(app.shop_name)}</b> n'a pas été retenue pour le moment.</p>
      ${note ? `<p style="background:#F6F1E7;border-radius:12px;padding:12px 16px"><b>Motif :</b> ${escapeHtml(note)}</p>` : ''}
      <p>Vous pouvez corriger votre demande et la renvoyer, ou nous écrire à aide@akwaone.ca.</p>`,
      { href: 'devenir-vendeur.html', label: 'Refaire une demande' });
  return sendEmail(to, approved ? 'Votre boutique AkwaOne est approuvée' : 'Votre demande de boutique AkwaOne', html);
}

module.exports = {
  escapeHtml, sendEmail, layout, notifyUser, accountEmail, sellerApplicationToTeam, sellerApplicationDecided,
  orderConfirmed, orderCancelled, bookingReminder, disputeOpened, disputeDecided, orderDelivered, orderShipped, newMessage,
};
