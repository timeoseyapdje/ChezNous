// « Rester connecté » décoché : la session s'arrête à la fermeture du navigateur.
(function enforceSessionOnly(){
  let temp = false;
  try{ temp = localStorage.getItem('akwaone_session_only')==='1' && sessionStorage.getItem('akwaone_session_alive')!=='1'; }catch(e){}
  if(!temp) { try{ sessionStorage.setItem('akwaone_session_alive','1'); }catch(e){} return; }
  try{
    ['akwaone_logged_in','akwaone_user','akwaone_server_role','akwaone_role','akwaone_orders','akwaone_messages_v1','akwaone_read_notifs','akwaone_server_notifs','akwaone_session_only'].forEach(k=>localStorage.removeItem(k));
    Object.keys(localStorage).filter(k=>/^sb-.*-auth-token$/.test(k)).forEach(k=>localStorage.removeItem(k));
    sessionStorage.setItem('akwaone_session_alive','1');
  }catch(e){}
})();


// Pages réservées aux utilisateurs connectés : sans session, on les masque de la navigation
// et un accès direct renvoie vers la connexion, qui ramène ensuite à la page demandée.
const PRIVATE_PAGES = ['mes-commandes.html','messagerie.html','tableau-de-bord.html','profil.html'];
function isLoggedIn(){
  try{ return localStorage.getItem('akwaone_logged_in')==='1'; }catch(e){ return false; }
}
(function guardPrivatePages(){
  const page = location.pathname.split('/').pop() || 'index.html';
  if(PRIVATE_PAGES.includes(page) && !isLoggedIn()){
    location.replace('connexion.html?retour=' + encodeURIComponent(page + location.search));
    return;
  }
  const style = document.createElement('style');
  // Malik reste caché tant que le bandeau cookies ou une fenêtre est ouvert, sinon il les recouvre sur mobile.
  const overlays = ['#confirmModal','#akwaNotice','#cartModal','#stripeModal','#bookingModal','#profileModal','#orderModal','#notifMenu','#deliverMenu','#accountMenu','#prefsMenu'];
  style.textContent = overlays.map(o=>`body:has(${o}:not(.hidden)) #malikBtn, body:has(${o}:not(.hidden)) #malikBox`).join(',') + '{display:none !important}';
  // Menus déroulants de l'en-tête partagé (notifications, ville) : défini ici pour que toutes les pages l'aient.
  style.textContent += '.dropdown-panel{position:absolute;top:calc(100% + 8px);right:0;width:280px;max-width:calc(100vw - 32px);background:#fff;border-radius:16px;box-shadow:0 20px 40px -12px rgba(0,0,0,.35);padding:8px;z-index:50}';
  // Téléphone et petite tablette : en-tête sur deux rangées (logo + icônes, puis recherche) au lieu de quatre.
  // Langue, devise et ville passent dans le menu Préférences ; les icônes font 40 px pour le doigt.
  // Fenêtres de réservation et de paiement : sur un petit écran, leur contenu défile au lieu d'être coupé.
  style.textContent += '#bookingBody{min-height:0}#stripeModal>div:last-child{max-height:calc(100dvh - 24px);overflow-y:auto}';
  style.textContent += `#prefsWrap,.acct-icon{display:none}
  @media (max-width:767px){
    header>div:first-child{gap:8px !important;padding-top:10px !important;padding-bottom:10px !important;position:relative}
    header div:has(>#currencySelect)>div.relative{position:static}
    header div:has(>#currencySelect) .dropdown-panel{top:58px;left:16px;right:16px;width:auto;max-width:none}
    header>div:first-child>:first-child{order:1}
    header>div:first-child>:first-child .text-\\[9px\\]{display:none}
    header div:has(>#currencySelect){order:2;flex-wrap:nowrap !important;gap:2px !important;margin-left:auto}
    header div:has(>#heroSearch){order:3;flex-basis:100% !important;min-width:0 !important}
    header div:has(>#deliverBtn),#currencySelect,#langSelect{display:none !important}
    #prefsWrap{display:block}
    .acct-text{display:none}
    .acct-icon{display:block}
    #prefsBtn,#accountBtn,#notifBtn,#cartLauncher{min-width:40px;min-height:40px;display:flex;align-items:center;justify-content:center}
    #malikBtn{width:48px !important;height:48px !important;bottom:16px !important;right:12px !important}
    #malikBox{bottom:72px !important;right:8px !important;left:8px !important;width:auto !important;max-width:none !important;max-height:calc(100dvh - 96px) !important}
    #toasts{left:12px !important;right:72px !important}
    #cartCount{top:2px !important;right:0 !important}
    #notifBadge{top:6px !important;right:6px !important}
    header .h-11>a,header .h-11 button{padding-top:10px;padding-bottom:10px}
    input:not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea{font-size:16px !important}
  }
  @media (pointer:coarse){
    #notifBtn,#cartLauncher,#accountBtn{min-width:40px;min-height:40px;display:flex;align-items:center;justify-content:center}
    #currencySelect,#langSelect{min-height:40px}
    header .h-11>a{padding-top:10px;padding-bottom:10px}
    input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea{font-size:16px !important}
  }`;
  if(IS_DEMO) document.addEventListener('DOMContentLoaded', ()=>{
    if(document.getElementById('demoBanner')) return;
    const banner = document.createElement('div');
    banner.id = 'demoBanner';
    banner.setAttribute('role','note');
    banner.style.cssText = 'background:#F5B700;color:#131A17;font-size:12px;font-weight:600;text-align:center;padding:6px 16px;line-height:1.4';
    banner.textContent = 'Version démo : boutiques et données fictives. Paiements Stripe en mode test, aucun débit réel (carte 4242 4242 4242 4242).';
    document.body.prepend(banner);
  });
  if(!isLoggedIn()){
    const nav = PRIVATE_PAGES.map(p=>`header a[href^="${p}"], #mobileMenu a[href^="${p}"], footer a[href^="${p}"]`).join(',');
    style.textContent += `${nav}, header div:has(> #roleSelect){display:none !important}`;
  }
  // Boutique AkwaOne : ni sélecteur de rôle, ni panier, ni liens réservés aux acheteurs ou aux futurs vendeurs.
  if(isOfficialShop()){
    style.textContent += `header div:has(> #roleSelect), #cartLauncher, a[href^="mes-commandes.html"], a[href^="devenir-vendeur.html"], .buyer-only{display:none !important}`;
  }
  style.textContent += siteThemeCss(getSiteTheme());
  // Annonces des vendeurs Premium : bordure et bouton à la couleur choisie par le vendeur.
  style.textContent += '.shop-themed{border:2px solid var(--shop-accent) !important}.shop-themed .bg-forest{background-color:var(--shop-accent) !important}';
  style.id = 'akwaBaseStyle';
  document.head.appendChild(style);
})();

// Deux espaces : la boutique (produits d'AkwaOne) et la marketplace (vendeurs indépendants).
function getBoutiqueListings(){
  return getAllListings().filter(p=>p.channel==='boutique');
}
function getMarketplaceListings(){
  return getAllListings().filter(p=>p.channel!=='boutique');
}
function getCategoryVendorCount(catId){
  return new Set(getMarketplaceListings().filter(p=>p.cat===catId).map(p=>p.seller)).size;
}
function getTopListings(n){
  return getMarketplaceListings().sort((a,b)=> (b.rating*Math.log(b.reviews+1)) - (a.rating*Math.log(a.reviews+1)) || String(b.createdAt||'').localeCompare(String(a.createdAt||''))).slice(0,n);
}
// Carrousel d'accueil : annonces des vendeurs Premium (démo : boutiques fictives ; site réel : formules payées).
function getSponsoredListings(){
  return getMarketplaceListings().filter(p=>p.plan==='premium').slice(0, 6);
}
// Mise en avant dans les recherches (formules Pro et Premium) : à pertinence égale, elles passent devant.
const PLAN_BOOST = { premium: 2, pro: 1, basique: 0 };
function planBoost(p){ return PLAN_BOOST[p && p.plan] || 0; }
// Argument d'un onclick : les annonces de démo ont un id numérique, celles de la base un uuid (texte).
function jsArg(id){
  return typeof id==='number' ? String(id) : `'${String(id).replace(/[^a-zA-Z0-9-]/g,'')}'`;
}
function listingIdFrom(value){
  const v = String(value||'');
  return /^\d+$/.test(v) ? Number(v) : v;
}

// Devise unique : dollar canadien. Les prix sont stockés, affichés et payés en CAD.
const CUR = {
  CAD: { rate: 1, label: 'CAD — Dollar canadien', fmt: v => `${v.toFixed(2)} $` }
};

function getCurrency(){ return 'CAD'; }
function setCurrency(c){
  try{ localStorage.removeItem('akwaone_currency'); }catch(e){}
  window.currency = 'CAD';
  if(typeof onCurrencyChange === 'function') onCurrencyChange();
}
function fmt(amountCad){
  const c = CUR[window.currency] || CUR.CAD;
  return c.fmt(amountCad * c.rate);
}
// Devise unique (CAD) : la liste de l'en-tête est retirée.
function renderCurrencyOptions(){
  const sel = document.getElementById('currencySelect');
  if(sel){ sel.innerHTML = '<option value="CAD">CAD</option>'; sel.value = 'CAD'; sel.style.display = 'none'; sel.setAttribute('aria-hidden','true'); }
}

const LANGS = { fr: 'Français', en: 'English' };
function getLangPersisted(){
  try{ return localStorage.getItem('akwaone_lang') || 'fr'; }catch(e){ return 'fr'; }
}
function persistLang(l){
  try{ localStorage.setItem('akwaone_lang', l); }catch(e){}
}
// Moteur de traduction commun à toutes les pages : chaque nœud texte et attribut visible
// est traduit via I18N_EN, y compris le contenu injecté après coup (observer).
const I18N_ATTRS = ['placeholder','title','aria-label','alt'];
const I18N_PATTERNS = [
  [/^1 résultat$/, '1 result'],
  [/^(\d+) résultats?$/, '$1 results'],
  [/^(\d+) avis vérifiés$/, '$1 verified reviews'],
  [/^(\d+) avis$/, '$1 reviews'],
  [/^(\d+) vendeurs?$/, '$1 sellers'],
  [/^(\d+) article\(s\)$/, '$1 item(s)'],
  [/^Panier — (\d+) article\(s\)$/, 'Cart — $1 item(s)'],
  [/^Plusieurs vendeurs — Panier — (\d+) article\(s\)$/, 'Several sellers — Cart — $1 item(s)'],
  [/^Payer (.+)$/, 'Pay $1'],
  [/^Écrivez votre premier message à (.+)\.$/, 'Write your first message to $1.'],
  [/^Vous : (.+)$/, 'You: $1'],
  [/^Bonjour, (.+)$/, 'Hello, $1'],
  [/^Commande #(\d+) — (.+)\. Le paiement reste bloqué jusqu'à la décision de notre équipe\.$/, 'Order #$1 — $2. The payment stays on hold until our team decides.'],
  [/^Commande #(\d+)$/, 'Order #$1'],
  [/^Commande #(\d+) • payée le (.+)$/, 'Order #$1 • paid on $2'],
  [/^Client : (.+) • Vendeur : (.+)$/, 'Customer: $1 • Seller: $2'],
  [/^Moyen de paiement : (.+)$/, 'Payment method: $1'],
  [/^Précisions : (.+)$/, 'Details: $1'],
  [/^Précisions du client : (.+)$/, 'Customer details: $1'],
  [/^Remboursement de (.+) émis sur votre moyen de paiement \(sous 5 jours ouvrables\)\.$/, 'Refund of $1 issued to your payment method (within 5 business days).'],
  [/^Avis laissé \((\d)\/5\)$/, 'Review left ($1/5)'],
  [/^Votre avis sur (.+)$/, 'Your review of $1'],
  [/^(.+) — avis vérifié \(achat payé\)$/, '$1 — verified review (paid purchase)'],
  [/^1 étoile$/, '1 star'],
  [/^(\d) étoiles$/, '$1 stars'],
  [/^Ouvert le (.+)$/, 'Opened on $1'],
  [/^Commande confirmée chez (.+) \((.+)\)$/, 'Order confirmed at $1 ($2)'],
  [/^Commande en attente chez (.+)$/, 'Order pending at $1'],
  [/^Commande annulée chez (.+) — remboursement de (.+) en cours$/, 'Order cancelled at $1 — refund of $2 in progress'],
  [/^Litige ouvert sur votre commande chez (.+)$/, 'Dispute opened on your order at $1'],
  [/^Laissez un avis pour (.+)$/, 'Leave a review for $1'],
  [/^Nouveau message de (.+)$/, 'New message from $1'],
  [/^(.+) • (Acheteur|Vendeur|Administrateur)$/, '$1 • $2'],
  [/^Un lien de confirmation a été envoyé à (.+)\. Votre courriel changera dès que vous l'aurez ouvert\.$/, 'A confirmation link was sent to $1. Your email will change once you open it.'],
  [/^Mise à jour du descriptif « (.+) »$/, 'Description update for “$1”'],
  [/^Formule (Pro|Premium) activée\. Reçu Stripe envoyé par courriel\. Redirection vers votre tableau de bord\.\.\.$/, '$1 plan activated. Stripe receipt sent by email. Redirecting to your dashboard...'],
  [/^(.+) • (.+) • à partir de (.+)$/, '$1 • $2 • from $3'],
  [/^Diapositive (\d+)$/, "Slide $1"],
  [/^(\d+) produits?$/, "$1 products"],
  [/^(\d+) favoris?$/, "$1 favourites"],
  [/^(\d+) commandes?$/, "$1 orders"],
  [/^\((\d+) avis vérifiés\)$/, "($1 verified reviews)"],
  [/^\((\d+) avis\)$/, "($1 reviews)"],
  [/^• (.+)$/, "• $1"],
  [/^(.+) • (\d+) cmd$/, "$1 • $2 orders"],
  [/^(\d{1,2}) janv\.$/, "Jan $1"],
  [/^(\d{1,2}) févr\.$/, "Feb $1"],
  [/^(\d{1,2}) mars$/, "Mar $1"],
  [/^(\d{1,2}) avr\.$/, "Apr $1"],
  [/^(\d{1,2}) mai$/, "May $1"],
  [/^(\d{1,2}) juin$/, "Jun $1"],
  [/^(\d{1,2}) juil\.$/, "Jul $1"],
  [/^(\d{1,2}) août$/, "Aug $1"],
  [/^(\d{1,2}) sept\.$/, "Sep $1"],
  [/^(\d{1,2}) oct\.$/, "Oct $1"],
  [/^(\d{1,2}) nov\.$/, "Nov $1"],
  [/^(\d{1,2}) déc\.$/, "Dec $1"],
  [/^janv\.$/, "Jan"],
  [/^févr\.$/, "Feb"],
  [/^mars$/, "Mar"],
  [/^avr\.$/, "Apr"],
  [/^mai$/, "May"],
  [/^juin$/, "Jun"],
  [/^juill\.$/, "Jul"],
  [/^août$/, "Aug"],
  [/^sept\.$/, "Sep"],
  [/^oct\.$/, "Oct"],
  [/^nov\.$/, "Nov"],
  [/^déc\.$/, "Dec"],
  [/^Livraison : (.+) • 3 à 5 jours ouvrables au Canada$/, "Shipping: $1 • 3 to 5 business days in Canada"],
  [/^Membre depuis (.+)$/, "Member since $1"],
  [/^• Membre depuis (.+)$/, "• Member since $1"],
  [/^Ventes (.+) % vs 30 jours précédents$/, "Sales $1% vs previous 30 days"],
  [/^([+-]?\d+) % vs 30 jours précédents$/, "$1% vs previous 30 days"],
  [/^Suivi du colis — commande #(\d+)$/, "Package tracking — order #$1"],
  [/^Annuler la commande #(\d+) \?$/, "Cancel order #$1?"],
  [/^Bloquer (.+) \?$/, "Block $1?"],
  [/^Vous avez bloqué (.+) : aucun message ne peut être échangé\.$/, "You blocked $1: no messages can be exchanged."],
  [/^(.+) est débloqué\.$/, "$1 is unblocked."],
  [/^(.+) est bloqué\.$/, "$1 is blocked."],
  [/^Signaler (cette annonce|ce message|cet avis|cette discussion)$/, "Report $1"],
  [/^Bonjour, je vous écris au sujet de la commande #(\d+)\. $/, "Hello, I'm writing about order #$1. "],
  [/^Commande #(\d+) livrée \?$/, "Order #$1 delivered?"],
  [/^Litige — commande #(\d+)$/, "Dispute — order #$1"],
  [/^jusqu'au (.+)$/, "until $1"],
  [/^dès (.+)$/, "from $1"],
  [/^(\d+) utilisations?$/, "$1 uses"],
  [/^(\d+)\/(\d+) utilisations$/, "$1/$2 uses"],
  [/^Code (.+) créé : il est utilisable tout de suite au paiement\.$/, "Code $1 created: it can be used at checkout right away."],
  [/^par (.+)$/, "by $1"],
  [/^demain • (.+)$/, 'tomorrow • $1'],
  [/^(.+) • livraison 3 à 5 jours$/, '$1 • delivery in 3 to 5 days'],
  [/^(.+) — (.+)$/, '$1 — $2'],
  [/^(.+) • Acheteuse? vérifiée?$/, '$1 • Verified buyer'],
];
const i18nTextOriginals = new WeakMap();
const i18nAttrOriginals = new WeakMap();
let i18nObserver = null;

function translateFr(fr){
  const key = fr.replace(/\s+/g,' ').trim();
  if(!key) return null;
  if(typeof I18N_EN !== 'undefined' && I18N_EN[key]) return I18N_EN[key];
  for(const [re, rep] of I18N_PATTERNS){
    const m = key.match(re);
    // Les parties capturées (noms de catégories, etc.) sont elles-mêmes traduites si possible.
    if(m) return rep.replace(/\$(\d)/g, (_, i)=> translateFr(m[i]) || m[i]);
  }
  return null;
}
function i18nTranslateTextNode(node, lang){
  if(!i18nTextOriginals.has(node)) i18nTextOriginals.set(node, node.nodeValue);
  const original = i18nTextOriginals.get(node);
  let next = original;
  if(lang==='en'){
    const en = translateFr(original);
    if(en){
      const lead = original.match(/^\s*/)[0], trail = original.match(/\s*$/)[0];
      next = lead + en + trail;
    }
  }
  if(node.nodeValue !== next) node.nodeValue = next;
}
function i18nTranslateElementAttrs(el, lang){
  for(const attr of I18N_ATTRS){
    if(!el.hasAttribute(attr)) continue;
    let originals = i18nAttrOriginals.get(el);
    if(!originals){ originals = {}; i18nAttrOriginals.set(el, originals); }
    if(!(attr in originals)) originals[attr] = el.getAttribute(attr);
    const value = lang==='en' ? (translateFr(originals[attr]) || originals[attr]) : originals[attr];
    if(el.getAttribute(attr) !== value) el.setAttribute(attr, value);
  }
}
function i18nTranslateTree(root, lang){
  if(root.nodeType === 3){ i18nTranslateTextNode(root, lang); return; }
  if(root.nodeType !== 1) return;
  if(root.closest && root.closest('script,style,[translate="no"]')) return;
  // Le contenu d'un textarea est saisi par l'utilisateur : seul son placeholder se traduit.
  if(root.tagName === 'TEXTAREA'){ i18nTranslateElementAttrs(root, lang); return; }
  i18nTranslateElementAttrs(root, lang);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode(n){
      if(n.nodeType!==1) return NodeFilter.FILTER_ACCEPT;
      if(n.tagName==='TEXTAREA'){ i18nTranslateElementAttrs(n, lang); return NodeFilter.FILTER_REJECT; }
      return /^(SCRIPT|STYLE)$/.test(n.tagName) || n.getAttribute('translate')==='no' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    }
  });
  let n;
  while((n = walker.nextNode())){
    if(n.nodeType===3) i18nTranslateTextNode(n, lang);
    else i18nTranslateElementAttrs(n, lang);
  }
}
function applyI18n(lang){
  document.documentElement.lang = lang;
  if(!document.body) return;
  if(!window.__i18nTitleFr) window.__i18nTitleFr = document.title;
  document.title = lang==='en' ? (translateFr(window.__i18nTitleFr) || window.__i18nTitleFr) : window.__i18nTitleFr;
  if(i18nObserver) i18nObserver.disconnect();
  i18nTranslateTree(document.body, lang);
  i18nObserver = new MutationObserver(mutations=>{
    const current = getLangPersisted();
    for(const m of mutations) m.addedNodes.forEach(node=>i18nTranslateTree(node, current));
  });
  i18nObserver.observe(document.body, {childList:true, subtree:true});
  const sel = document.getElementById('langSelect');
  if(sel) sel.value = lang;
}
// Version par défaut ; l'accueil et la marketplace la redéfinissent pour leurs propres rendus.
function setLang(l){
  persistLang(l);
  applyI18n(l);
}
document.addEventListener('DOMContentLoaded', ()=>applyI18n(getLangPersisted()));

function renderLangOptions(){
  const sel = document.getElementById('langSelect');
  if(!sel) return;
  sel.innerHTML = Object.entries(LANGS).map(([code,label])=>`<option value="${code}" class="text-ink">${label}</option>`).join('');
  sel.value = getLangPersisted();
}

function getCart(){
  try{ return JSON.parse(localStorage.getItem('akwaone_cart') || '[]'); }catch(e){ return []; }
}
function setCart(cart){
  try{ localStorage.setItem('akwaone_cart', JSON.stringify(cart)); }catch(e){}
}
function cartCount(cart){
  return cart.reduce((s,c)=>s+c.qty, 0);
}

// Site réel : cache des commandes Supabase (« Mes commandes », retour de paiement). Démo : commandes d'exemple locales.
function getOrders(){
  try{
    const raw = localStorage.getItem('akwaone_orders');
    if(raw) return JSON.parse(raw);
  }catch(e){}
  if(!IS_DEMO) return [];
  // Dates calculées depuis aujourd'hui : une commande « en cours » ne doit pas porter une date déjà passée.
  const seed = [
    {id:101, seller:'Ankara Boutique', service:'Pagnes wax premium x2', date:shortDateLabel(2), status:'confirmée', price:130, type:'mode', escrowStatus:'retenu', releaseCode:generateReleaseCode(), paidAt:new Date(Date.now()-86400000).toISOString()},
    {id:102, seller:'Épicerie Le Baobab', service:'Panier épicerie', date:`${shortDateLabel(1)} • ramassage 17:30`, status:'en attente', price:38, type:'epicerie', escrowStatus:'retenu', releaseCode:generateReleaseCode()},
    {id:103, seller:'Natural Roots Hair Studio', service:'Tresses box braids', date:`${shortDateLabel(-10)} • 10:30`, status:'terminée', price:80, type:'beaute', review:false, escrowStatus:'libéré', releaseCode:generateReleaseCode()}
  ];
  setOrders(seed);
  return seed;
}
function setOrders(orders){
  try{ localStorage.setItem('akwaone_orders', JSON.stringify(orders)); }catch(e){}
}
function shortDateLabel(daysFromToday){
  return new Date(Date.now() + daysFromToday*86400000).toLocaleDateString('fr-CA',{day:'2-digit',month:'short'});
}
function isoToShortDate(iso){
  // Une date seule (AAAA-MM-JJ) serait lue à minuit UTC, donc la veille au Canada : on la place à midi.
  const d = iso ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00` : iso) : null;
  return d && !isNaN(d) ? d.toLocaleDateString('fr-CA',{day:'2-digit',month:'short'}) : '';
}
// Heure toujours au format 17:54 : toLocaleTimeString('fr-CA') donnerait « 17 h 54 », différent des messages d'exemple.
function clockTime(date){
  const d = date instanceof Date ? date : new Date(date);
  return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}
function generateReleaseCode(){
  return Math.random().toString(36).slice(2,8).toUpperCase();
}
function getDisputes(){
  try{ return JSON.parse(localStorage.getItem('akwaone_disputes') || '[]'); }catch(e){ return []; }
}
function setDisputes(list){
  try{ localStorage.setItem('akwaone_disputes', JSON.stringify(list)); }catch(e){}
}
function openDispute(orderId, buyerProof){
  const disputes = getDisputes();
  disputes.unshift({id:Date.now(), orderId, buyerProof, sellerProof:'', status:'ouvert', date:new Date().toLocaleDateString('fr-CA')});
  setDisputes(disputes);
  const orders = getOrders().map(o=> o.id===orderId ? {...o, escrowStatus:'litige'} : o);
  setOrders(orders);
}
function releaseEscrow(orderId, codeEntered){
  const orders = getOrders();
  const order = orders.find(o=>o.id===orderId);
  if(!order || order.releaseCode !== codeEntered.trim().toUpperCase()) return false;
  const updated = orders.map(o=> o.id===orderId ? {...o, escrowStatus:'libéré', status:'terminée'} : o);
  setOrders(updated);
  return true;
}

function normalizeText(str){
  return String(str).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
}
const PROHIBITED_WORDS = ['merde','putain','connard','connasse','conasse','salope','pute','batard','negre','negresse'];
const PROHIBITED_PREFIXES = ['encul'];
const PROHIBITED_PHRASES = ['sale noir','sale arabe'];
// Comparaison mot par mot : « dispute » ou « computer » ne contiennent pas un mot interdit,
// mais des lettres isolées sont recollées pour attraper « m e r d e ».
function containsProhibited(text){
  const words = normalizeText(text).replace(/[^a-z0-9]+/g,' ').trim().split(' ').filter(Boolean);
  const merged = [];
  let run = '';
  for(const w of words){
    if(w.length===1){ run += w; continue; }
    if(run){ merged.push(run); run = ''; }
    merged.push(w);
  }
  if(run) merged.push(run);
  const isBad = w => [w, w.replace(/s$/,'')].some(v => PROHIBITED_WORDS.includes(v) || PROHIBITED_PREFIXES.some(p=>v.startsWith(p)));
  const sentence = ' ' + merged.join(' ') + ' ';
  return merged.some(isBad) || PROHIBITED_PHRASES.some(p=>sentence.includes(' '+p+' '));
}

function safeUrl(url){
  return /^(https?:\/\/|assets\/)/i.test(String(url||'')) ? String(url) : '';
}
// Image fournie par un vendeur : https uniquement, une adresse http serait bloquée sur un site https.
function safeImageUrl(url){
  return /^(https:\/\/|assets\/|data:image\/(jpeg|png|webp);base64,)/i.test(String(url||'')) ? String(url) : '';
}

// Photo déposée par le vendeur : redimensionnée et recompressée en JPEG dans le navigateur (photo plus légère, sans données EXIF).
const LISTING_IMAGE_TYPES = ['image/jpeg','image/png','image/webp'];
const LISTING_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
function checkListingImage(file){
  if(!file) return '';
  if(!LISTING_IMAGE_TYPES.includes(file.type)) return 'Format non pris en charge : choisissez une photo JPG, PNG ou WebP.';
  if(file.size > LISTING_IMAGE_MAX_BYTES) return 'Photo trop lourde (10 Mo maximum).';
  return '';
}
function shrinkImage(file, maxSide, quality){
  return new Promise((resolve, reject)=>{
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = ()=>{
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob(b=> b ? resolve({ blob: b, canvas }) : reject(new Error('Photo illisible.')), 'image/jpeg', quality);
    };
    img.onerror = ()=>{ URL.revokeObjectURL(url); reject(new Error('Photo illisible.')); };
    img.src = url;
  });
}
// Démo : la photo reste dans le navigateur (format data:, plus petite). Site réel : déposée dans Supabase Storage.
async function uploadListingImage(file){
  const problem = checkListingImage(file);
  if(problem) throw new Error(problem);
  if(IS_DEMO){
    const { canvas } = await shrinkImage(file, 800, 0.72);
    return canvas.toDataURL('image/jpeg', 0.72);
  }
  if(typeof sb === 'undefined' || !sb) throw new Error('Connexion requise pour déposer une photo.');
  const { data: { user } } = await sb.auth.getUser();
  if(!user) throw new Error('Connexion requise pour déposer une photo.');
  const { blob } = await shrinkImage(file, 1600, 0.85);
  const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2,8)}.jpg`;
  const { error } = await sb.storage.from('listing-images').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
  if(error) throw new Error("La photo n'a pas pu être envoyée. Vérifiez que la migration 0009 (photos des annonces) a été exécutée dans Supabase.");
  return sb.storage.from('listing-images').getPublicUrl(path).data.publicUrl;
}
// Zone de dépôt : aperçu immédiat de la photo choisie ou glissée.
function previewListingImage(input){
  const zone = input.closest('[data-photo-zone]');
  const preview = zone.querySelector('img');
  const label = zone.querySelector('[data-photo-label]');
  const file = input.files && input.files[0];
  const problem = checkListingImage(file);
  if(problem){ input.value=''; showToast(problem,'error'); }
  if(!file || problem){ preview.classList.add('hidden'); preview.removeAttribute('src'); label.textContent = label.dataset.empty; return; }
  if(preview.dataset.url) URL.revokeObjectURL(preview.dataset.url);
  preview.dataset.url = URL.createObjectURL(file);
  preview.src = preview.dataset.url;
  preview.classList.remove('hidden');
  label.textContent = file.name;
}
function resetListingImage(id){
  const input = document.getElementById(id);
  if(!input) return;
  input.value = '';
  previewListingImage(input);
}
// Visuels par défaut hébergés sur le site (aucune dépendance à un service d'images externe).
const DEFAULT_COVER = 'assets/visuels/couverture-defaut.svg';
const DEFAULT_AVATAR = 'assets/visuels/avatar-defaut.svg';
// Site réel : annonces lues dans Supabase par auth.js ; gardées en sessionStorage pour l'affichage immédiat de la page suivante.
let REMOTE_LISTINGS = (()=>{
  try{ return JSON.parse(sessionStorage.getItem('akwaone_listings_cache') || '[]'); }catch(e){ return []; }
})();
function listingFromRow(r){
  return {
    id: r.id, sellerId: r.seller_id, channel: r.channel==='boutique' ? 'boutique' : 'marketplace', cat: r.category, type: r.type, name: r.name, price: Number(r.price_cad),
    seller: r.seller_name, city: r.city, desc: r.description || '', tags: [], rating: Number(r.rating) || 0, reviews: Number(r.reviews) || 0, plan: ['pro','premium'].includes(r.plan) ? r.plan : 'basique',
    shipping: Number(r.shipping_cad) || 0,
    // Révisions Rev00 (migration 0017) : prix barré, stock et seuil, code produit, photos supplémentaires, brouillon.
    compareAt: Number(r.compare_at_cad) > Number(r.price_cad) ? Number(r.compare_at_cad) : 0,
    stock: r.stock === null || r.stock === undefined ? null : Number(r.stock),
    lowStock: r.low_stock_threshold === null || r.low_stock_threshold === undefined ? null : Number(r.low_stock_threshold),
    sku: r.sku || '',
    images: Array.isArray(r.images) ? r.images.map(safeImageUrl).filter(Boolean) : [],
    draft: !!r.draft,
    active: r.active !== false, createdAt: r.created_at,
    accent: /^#[0-9a-f]{6}$/i.test(r.shop_accent || '') ? r.shop_accent : '',
    cover: safeImageUrl(r.cover_url) || DEFAULT_COVER, image: DEFAULT_AVATAR
  };
}
function setRemoteListings(rows){
  REMOTE_LISTINGS = rows.map(listingFromRow);
  try{ sessionStorage.setItem('akwaone_listings_cache', JSON.stringify(REMOTE_LISTINGS)); }catch(e){}
  document.dispatchEvent(new CustomEvent('akwaone:listings'));
}
function getSellerListings(){
  try{ return JSON.parse(localStorage.getItem('akwaone_seller_catalog') || '[]'); }catch(e){ return []; }
}
// Les annonces publiées depuis le tableau de bord vendeur s'ajoutent au catalogue de démo.
function getAllListings(){
  // Site réel : seules les annonces enregistrées en base s'affichent (pas les brouillons locaux d'un navigateur).
  if(!IS_DEMO) return [...CATALOG, ...REMOTE_LISTINGS.filter(p=>p.active)];
  const ids = new Set(CATALOG.map(p=>p.id));
  let boutiqueExtras = [];
  try{ boutiqueExtras = JSON.parse(localStorage.getItem('akwaone_boutique_catalog') || '[]').filter(p=>p && p.channel==='boutique'); }catch(e){}
  // Les brouillons du vendeur ne sont pas publiés.
  const fromSellers = getSellerListings().filter(p=>p && !ids.has(p.id) && !p.draft).map(p=>({
    tags:[], desc:'', rating:5, reviews:0, plan:'basique', ...p,
    cover: safeImageUrl(p.cover) || DEFAULT_COVER,
    image: safeUrl(p.image) || DEFAULT_AVATAR
  }));
  return [...CATALOG, ...boutiqueExtras, ...fromSellers];
}
function orderTotal(o){
  return typeof o.total==='number' ? o.total : o.price;
}

// Villes desservies (Nouveau-Brunswick). Aucune ville n'est choisie d'office.
// Site réel : la liste vient de la table cities (gérée dans le tableau de bord admin), gardée en cache pour l'affichage immédiat.
// CITIES_SOON : villes annoncées « bientôt disponibles », visibles mais pas encore sélectionnables.
const CITIES = ['Bathurst','Moncton','Shippagan','Tracadie'];
const CITIES_SOON = [];
const CITY_PROVINCE = 'NB';
function applyCities(rows, fromCache){
  const active = (rows||[]).filter(c=>c && c.status==='active').map(c=>String(c.name));
  if(!active.length) return;
  const soon = (rows||[]).filter(c=>c && c.status==='soon').map(c=>String(c.name));
  CITIES.splice(0, CITIES.length, ...active);
  CITIES_SOON.splice(0, CITIES_SOON.length, ...soon);
  if(fromCache) return;
  try{ localStorage.setItem('akwaone_cities', JSON.stringify(rows.map(c=>({name:c.name, status:c.status})))); }catch(e){}
  const label = document.getElementById('deliverCityLabel');
  if(label) label.textContent = deliverCityLabel();
  document.dispatchEvent(new CustomEvent('akwaone:cities'));
}
if(!IS_DEMO){ try{ applyCities(JSON.parse(localStorage.getItem('akwaone_cities') || '[]'), true); }catch(e){} }
// Options d'un <select> de ville : villes ouvertes, puis villes à venir (désactivées).
function cityOptionsHtml(selected, withProvince){
  const e = escapeHtmlGlobal;
  return CITIES.map(c=>`<option value="${e(c)}" ${c===selected?'selected':''}>${e(c)}${withProvince?`, ${CITY_PROVINCE}`:''}</option>`).join('')
    + CITIES_SOON.map(c=>`<option disabled>${e(c)} (bientôt)</option>`).join('');
}

function getDeliverCity(){
  let c = '';
  try{ c = localStorage.getItem('akwaone_city') || ''; }catch(e){}
  return CITIES.includes(c) ? c : '';
}
function deliverCityLabel(){ const c = getDeliverCity(); return c ? `${c}, ${CITY_PROVINCE}` : 'Choisir une ville'; }
function setDeliverCity(city){
  if(!CITIES.includes(city)) return;
  try{ localStorage.setItem('akwaone_city', city); }catch(e){}
  const label = document.getElementById('deliverCityLabel');
  if(label) label.textContent = deliverCityLabel();
  const menu = document.getElementById('deliverMenu');
  if(menu) menu.classList.add('hidden');
  const cityFilter = document.getElementById('filterCity');
  if(cityFilter && typeof filterMarket==='function'){ cityFilter.value = city; filterMarket(); }
}
function hasChosenDeliverCity(){
  return !!getDeliverCity();
}
function toggleDeliverMenu(){
  const menu = document.getElementById('deliverMenu');
  if(!menu) return;
  if(menu.classList.contains('hidden')){
    const current = getDeliverCity();
    menu.innerHTML = `<div class="px-3 pt-1 pb-2 text-[11px] font-bold tracking-widest opacity-50 text-ink">NOUVEAU-BRUNSWICK (NB)</div>`
      + CITIES.map(c=>`<button onclick="setDeliverCity(this.dataset.city)" data-city="${escapeHtmlGlobal(c)}" class="w-full text-left px-3 py-2 rounded-lg hover:bg-sand text-ink text-sm flex items-center justify-between">${escapeHtmlGlobal(c)}${c===current?'<span class="text-forest font-bold">✓</span>':''}</button>`).join('')
      + CITIES_SOON.map(c=>`<div class="w-full px-3 py-2 text-ink/50 text-sm flex items-center justify-between cursor-default">${escapeHtmlGlobal(c)}<span class="text-[10px] font-bold tracking-wide bg-gold/30 text-[#7A5A00] rounded-full px-2 py-0.5">BIENTÔT</span></div>`).join('');
  }
  menu.classList.toggle('hidden');
}

// Notifications calculées à partir des commandes et des messages non lus de la personne connectée.
function getNotifications(){
  if(!isLoggedIn()) return [];
  const list = [];
  // Site réel : notifications calculées depuis Supabase à chaque page (auth.js, syncServerNotifications).
  if(!IS_DEMO){
    try{ list.push(...JSON.parse(localStorage.getItem('akwaone_server_notifs') || '[]')); }catch(e){}
  }
  const disputes = getDisputes();
  // Chaque notification est datée du moment de l'événement (annulation, litige, paiement), pas du rendez-vous.
  (IS_DEMO ? getOrders().slice(0,5) : []).forEach(o=>{
    const total = fmt(orderTotal(o));
    const dispute = disputes.find(d=>d.orderId===o.id);
    if(o.status==='annulée') list.push({id:`o${o.id}-annulee`, icon:'rotate-ccw', text:`Commande annulée chez ${o.seller} — remboursement de ${total} en cours`, time:isoToShortDate(o.cancelledAt) || o.date});
    else if(o.escrowStatus==='litige') list.push({id:`o${o.id}-litige`, icon:'alert-triangle', text:`Litige ouvert sur votre commande chez ${o.seller}`, time:(dispute && isoToShortDate(dispute.date)) || o.date});
    else if(o.status==='terminée' && !o.review) list.push({id:`o${o.id}-avis`, icon:'star', text:`Laissez un avis pour ${o.seller}`, time:o.date});
    else if(o.status==='confirmée') list.push({id:`o${o.id}-confirmee`, icon:'check-circle', text:`Commande confirmée chez ${o.seller} (${total})`, time:isoToShortDate(o.paidAt) || o.date});
    else if(o.status==='en attente') list.push({id:`o${o.id}-attente`, icon:'clock', text:`Commande en attente chez ${o.seller}`, time:o.date});
  });
  try{
    const convs = JSON.parse(localStorage.getItem('akwaone_messages_v1') || '[]');
    convs.filter(c=>c.unread).forEach(c=>{
      const last = c.messages[c.messages.length-1];
      list.push({id:`m${c.id}-${c.messages.length}`, icon:'message-circle', text:`Nouveau message de ${c.name}`, time:last ? last.time : '', href:`messagerie.html?avec=${encodeURIComponent(c.id)}`});
    });
  }catch(e){}
  return list;
}
function getReadNotifs(){
  try{ return JSON.parse(localStorage.getItem('akwaone_read_notifs') || '[]'); }catch(e){ return []; }
}
function setReadNotifs(ids){
  try{ localStorage.setItem('akwaone_read_notifs', JSON.stringify(ids)); }catch(e){}
}
function unreadNotifCount(){
  const read = getReadNotifs();
  return getNotifications().filter(n=>!read.includes(n.id)).length;
}
function refreshNotifBadge(){
  const badge = document.getElementById('notifBadge');
  if(!badge) return;
  const count = unreadNotifCount();
  badge.textContent = count;
  badge.classList.toggle('hidden', count===0);
}
function toggleNotifMenu(){
  const menu = document.getElementById('notifMenu');
  if(!menu) return;
  const opening = menu.classList.contains('hidden');
  if(opening){
    const read = getReadNotifs();
    const notifs = getNotifications();
    menu.innerHTML = notifs.length ? notifs.map(n=>`
      <a href="${n.href || 'mes-commandes.html'}" class="flex gap-3 px-3 py-2.5 rounded-lg hover:bg-sand ${read.includes(n.id)?'opacity-50':''}">
        <i data-lucide="${n.icon}" class="w-4 h-4 text-forest shrink-0 mt-0.5"></i>
        <div>
          <div class="text-sm text-ink">${escapeHtmlGlobal(n.text)}</div>
          <div class="text-[11px] opacity-50 text-ink">${escapeHtmlGlobal(n.time)}</div>
        </div>
      </a>
    `).join('') : `<div class="px-3 py-4 text-sm text-ink opacity-60 text-center">Aucune notification</div>`;
    // Seulement les icônes du menu : redessiner toute la page remplacerait l'icône de la cloche qu'on vient de cliquer.
    if(typeof lucide !== 'undefined') lucide.createIcons({root:menu});
    setReadNotifs(notifs.map(n=>n.id));
    refreshNotifBadge();
  }
  menu.classList.toggle('hidden');
}

document.addEventListener('keydown', function(e){
  if(e.key==='Enter' && e.target && e.target.id==='malikInput') sendChat();
});
// composedPath() garde le chemin du clic même si l'élément cliqué a été remplacé entre-temps (icônes redessinées).
document.addEventListener('click', function(e){
  const path = e.composedPath();
  const deliverMenu = document.getElementById('deliverMenu');
  const deliverBtn = document.getElementById('deliverBtn');
  if(deliverMenu && !deliverMenu.classList.contains('hidden') && !path.includes(deliverMenu) && !path.includes(deliverBtn)){
    deliverMenu.classList.add('hidden');
  }
  const prefsMenu = document.getElementById('prefsMenu');
  if(prefsMenu && !prefsMenu.classList.contains('hidden') && !path.includes(prefsMenu) && !path.includes(document.getElementById('prefsBtn'))){
    prefsMenu.classList.add('hidden');
  }
  const accountMenu = document.getElementById('accountMenu');
  const accountBtn = document.getElementById('accountBtn');
  if(accountMenu && !accountMenu.classList.contains('hidden') && !path.includes(accountMenu) && !path.includes(accountBtn)){
    accountMenu.classList.add('hidden');
  }
  const notifMenu = document.getElementById('notifMenu');
  const notifBtn = document.getElementById('notifBtn');
  if(notifMenu && !notifMenu.classList.contains('hidden') && !path.includes(notifMenu) && !path.includes(notifBtn)){
    notifMenu.classList.add('hidden');
  }
});

function ensureCartModal(){
  if(document.getElementById('cartModal')) return;
  const div = document.createElement('div');
  div.innerHTML = `
    <div id="cartModal" class="fixed inset-0 z-[90] hidden">
      <div class="absolute inset-0 bg-ink/50" onclick="closeCart()"></div>
      <div class="absolute right-0 top-0 bottom-0 w-full max-w-[420px] bg-white flex flex-col">
        <div class="p-5 border-b border-line flex items-center justify-between">
          <h3 class="font-display text-xl font-bold">Panier</h3>
          <button onclick="closeCart()" aria-label="Fermer" class="w-8 h-8 rounded-full bg-sand flex items-center justify-center"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <div id="cartItems" class="flex-1 overflow-auto p-5 space-y-4"></div>
        <div class="p-5 border-t border-line space-y-3">
          <div class="flex justify-between text-sm"><span class="opacity-60">Sous-total</span><span id="cartSubtotal" class="font-semibold">0.00 $</span></div>
          <div class="flex justify-between text-sm"><span class="opacity-60">Livraison</span><span id="cartShipping" class="font-semibold">0.00 $</span></div>
          <div class="flex justify-between text-sm font-bold"><span>Total</span><span id="cartTotalAmount">0.00 $</span></div>
          <button onclick="window.location.href='panier.html'" class="w-full bg-coral hover:brightness-95 text-white rounded-full py-3 font-bold">Passer à la caisse</button>
          <p class="text-center text-[11px] opacity-50">Livraison estimée 3 à 5 jours ouvrables</p>
        </div>
      </div>
    </div>`;
  document.body.appendChild(div.firstElementChild);
}
// Ajout au panier commun : refuse un produit épuisé ou une quantité supérieure au stock. Renvoie true si ajouté.
function cartAdd(id, qty=1){
  const cart = getCart();
  const p = getAllListings().find(x=>x.id===id), st = listingStockInfo(p);
  const inCart = (cart.find(c=>c.id===id) || {}).qty || 0;
  const warn = (m)=>{ if(typeof showToast==='function') showToast(m,'info'); };
  if(st && st.out){ warn('Ce produit est en rupture de stock.'); return false; }
  if(st && inCart + qty > p.stock){ warn(`Il ne reste que ${p.stock} exemplaire${p.stock>1?'s':''}.`); return false; }
  const it = cart.find(c=>c.id===id);
  if(it) it.qty += qty; else cart.push({id, qty});
  setCart(cart);
  refreshCartBadge();
  return true;
}
function cartDrawerQty(id, delta){
  if(delta > 0){ cartAdd(id, delta); }
  else {
    const cart = getCart(), it = cart.find(c=>c.id===id);
    if(it){ it.qty = Math.max(1, it.qty + delta); setCart(cart); refreshCartBadge(); }
  }
  renderCartGeneric();
}
function cartDrawerRemove(id){
  setCart(getCart().filter(c=>c.id!==id)); refreshCartBadge(); renderCartGeneric();
}
function renderCartGeneric(){
  const cart = getCart();
  const box = document.getElementById('cartItems');
  if(!box) return;
  const all = getAllListings();
  const lines = cart.map(c=>({ ...c, listing: all.find(x=>x.id===c.id) })).filter(l=>l.listing);
  const e = escapeHtmlGlobal;
  box.innerHTML = !lines.length ? `<div class="text-center py-10 opacity-50 text-sm">Votre panier est vide.</div>` : lines.map(({ id, qty, listing:p })=>`
      <div class="flex gap-3 items-center border-b border-line pb-4">
        <img alt="" src="${e(p.cover)}" loading="lazy" class="w-16 h-16 rounded-lg object-cover shrink-0">
        <div class="flex-1 min-w-0">
          <div class="font-semibold text-sm truncate">${e(p.name)}</div>
          <div class="text-xs opacity-60">${fmt(p.price)} l'unité</div>
          <div class="flex items-center gap-2 mt-1">
            <button onclick="cartDrawerQty(${jsArg(id)},-1)" ${qty<=1?'disabled':''} aria-label="Diminuer la quantité" class="w-6 h-6 rounded-full border border-line flex items-center justify-center disabled:opacity-30"><i data-lucide="minus" class="w-3 h-3"></i></button>
            <span class="text-sm font-medium w-5 text-center">${qty}</span>
            <button onclick="cartDrawerQty(${jsArg(id)},1)" aria-label="Augmenter la quantité" class="w-6 h-6 rounded-full border border-line flex items-center justify-center"><i data-lucide="plus" class="w-3 h-3"></i></button>
          </div>
        </div>
        <div class="text-right shrink-0">
          <div class="font-bold text-sm whitespace-nowrap">${fmt(p.price*qty)}</div>
          <button onclick="cartDrawerRemove(${jsArg(id)})" class="text-xs text-coral mt-1">Retirer</button>
        </div>
      </div>`).join('');
  const subtotal = lines.reduce((s,l)=>s + l.listing.price*l.qty, 0);
  const shipping = cartShippingFor(lines);
  const set = (id, v)=>{ const el = document.getElementById(id); if(el) el.textContent = v; };
  set('cartSubtotal', fmt(subtotal));
  set('cartShipping', shipping ? fmt(shipping) : (lines.length ? 'Gratuite' : fmt(0)));
  set('cartTotalAmount', fmt(subtotal + shipping));
  if(typeof lucide !== 'undefined') lucide.createIcons();
}
if(typeof window.refreshCartBadge === 'undefined'){
  window.refreshCartBadge = function(){
    const el = document.getElementById('cartCount');
    if(el) el.textContent = cartCount(getCart());
  };
}
if(typeof window.openCart === 'undefined'){
  window.openCart = function(){
    ensureCartModal();
    renderCartGeneric();
    document.getElementById('cartModal').classList.remove('hidden');
  };
  window.closeCart = function(){
    const m = document.getElementById('cartModal');
    if(m) m.classList.add('hidden');
  };
}

const CATEGORIES = [
  {id:'epicerie', label:'Épicerie du monde', icon:'shopping-basket'},
  {id:'mode', label:'Mode & tissus', icon:'shirt'},
  {id:'beaute', label:'Beauté & soins', icon:'sparkles'},
  {id:'artisanat', label:'Artisanat & décoration', icon:'palette'},
  {id:'cuisine', label:'Cuisine maison & traiteur', icon:'utensils'},
  {id:'services', label:'Services communautaires', icon:'users'}
];

function renderSiteHeader(active){
  const navLink = (href, label, key)=> `<a href="${href}" class="shrink-0 hover:opacity-80 font-medium whitespace-nowrap ${active===key?'opacity-100 underline underline-offset-4':''}">${label}</a>`;
  return `
  <header class="bg-ink text-white">
    <div class="max-w-[1400px] mx-auto px-4 md:px-6 py-3 flex flex-wrap items-center gap-3">
      <a href="index.html" class="flex items-center gap-2 shrink-0">
        <img src="assets/logos/akwaone-icone.svg" alt="" width="36" height="36" class="w-9 h-9 rounded-lg shrink-0">
        <div class="leading-none">
          <div class="font-display font-bold text-lg">AkwaOne</div>
          <div class="text-[9px] opacity-60 tracking-wider">MANY CULTURES, ONE MARKET.</div>
        </div>
      </a>
      <div class="relative shrink-0">
        <button id="deliverBtn" onclick="toggleDeliverMenu()" class="flex items-center gap-2 text-xs px-2 py-1.5 rounded hover:bg-white/10">
          <i data-lucide="map-pin" class="w-4 h-4"></i>
          <div class="text-left leading-tight">
            <div class="text-[10px]">Livrer à</div>
            <div class="font-semibold" id="deliverCityLabel">Choisir une ville</div>
          </div>
        </button>
        <div id="deliverMenu" class="dropdown-panel hidden"></div>
      </div>
      <div class="flex-1 min-w-[220px] flex bg-white rounded-md overflow-hidden">
        <select id="heroCategory" aria-label="Catégorie" class="hidden sm:block bg-sand text-ink text-xs px-2 border-r border-line outline-none max-w-[160px]">
          <option value="">Toutes catégories</option>
          ${CATEGORIES.map(c=>`<option value="${c.id}">${c.label}</option>`).join('')}
        </select>
        <input id="heroSearch" onkeydown="if(event.key==='Enter')goToMarketplaceGlobal()" placeholder="Rechercher sur AkwaOne…" aria-label="Rechercher un produit, un plat, un service" class="flex-1 px-3 py-2 text-sm text-ink outline-none min-w-0">
        <button onclick="goToMarketplaceGlobal()" aria-label="Rechercher" class="bg-forest hover:brightness-110 text-white px-4 flex items-center justify-center shrink-0">
          <i data-lucide="search" class="w-4 h-4"></i>
        </button>
      </div>
      <div class="flex flex-wrap items-center justify-end gap-x-3 gap-y-1.5 text-xs min-w-0 ml-auto" style="max-width:100%">
        <select id="currencySelect" onchange="setCurrency(this.value)" aria-label="Devise" class="bg-transparent text-xs font-medium outline-none cursor-pointer" style="max-width:170px"></select>
        <select id="langSelect" aria-label="Langue" onchange="setLang(this.value)" class="bg-transparent text-xs font-medium outline-none cursor-pointer"></select>
        <div class="relative">
          <button id="accountBtn" class="text-left leading-tight hover:opacity-80"></button>
          <div id="accountMenu" class="dropdown-panel hidden"></div>
        </div>
        <div class="relative">
          <button id="notifBtn" onclick="toggleNotifMenu()" aria-label="Notifications" class="relative hover:opacity-80">
            <i data-lucide="bell" class="w-5 h-5"></i>
            <span id="notifBadge" class="absolute -top-1 -right-1 bg-coral text-white text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center hidden">0</span>
          </button>
          <div id="notifMenu" class="dropdown-panel hidden"></div>
        </div>
        <button id="cartLauncher" onclick="openCart()" class="relative flex items-center hover:opacity-80">
          <i data-lucide="shopping-cart" class="w-6 h-6"></i>
          <span id="cartCount" class="absolute -top-2 -right-2 bg-forest text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center">0</span>
        </button>
      </div>
    </div>
    <div class="border-t border-white/10 bg-forestDark">
      <div class="max-w-[1400px] mx-auto px-4 md:px-6 h-11 flex items-center gap-5 overflow-x-auto no-scrollbar text-sm">
        ${navLink('index.html','Accueil','accueil')}
        ${navLink('boutique.html','Boutique','boutique')}
        ${navLink('marketplace.html','Marketplace','marketplace')}
        <div class="nav-cats items-center gap-5">${CATEGORIES.map(c=>`<a href="marketplace.html?categorie=${c.id}" class="shrink-0 hover:opacity-80 font-medium whitespace-nowrap">${c.label}</a>`).join('')}</div>
        ${navLink('mes-commandes.html','Mes commandes','commandes')}
        ${navLink('messagerie.html','Messagerie','messagerie')}
        <div id="navDashboardLink" style="display:contents"></div>
        ${navLink('contact.html','Contact','contact')}
        <div class="hidden md:flex items-center gap-2 ml-auto shrink-0">
          <span class="text-[10px] font-semibold opacity-60">RÔLE</span>
          <select id="roleSelect" aria-label="Rôle" onchange="changeRoleGlobal(this.value)" class="bg-transparent text-xs font-medium outline-none cursor-pointer">
            <option value="buyer" class="text-ink">Acheteur</option>
            <option value="seller" class="text-ink">Vendeur</option>
            <option value="admin" class="text-ink">Administrateur</option>
          </select>
        </div>
        ${navLink('devenir-vendeur.html','<span class="md:hidden">Vendre</span><span class="hidden md:inline">Vendre sur AkwaOne</span>','vendre')}
      </div>
    </div>
  </header>`;
}

function goToMarketplaceGlobal(){
  const el = document.getElementById('heroSearch');
  const catEl = document.getElementById('heroCategory');
  const params = new URLSearchParams();
  if(el && el.value) params.set('q', el.value);
  if(catEl && catEl.value) params.set('categorie', catEl.value);
  window.location.href = 'marketplace.html' + (params.toString() ? '?'+params.toString() : '');
}

function getCurrentUser(){
  try{
    const u = JSON.parse(localStorage.getItem('akwaone_user'));
    if(u && u.email) return u;
  }catch(e){}
  return null;
}
function saveCurrentUser(user){
  try{ localStorage.setItem('akwaone_user', JSON.stringify(user)); }catch(e){}
}
// Pour une connexion sans nom saisi : « awa.diallo@mail.ca » devient « Awa Diallo ».
function nameFromEmail(email){
  return email.split('@')[0].split(/[._-]+/).filter(Boolean).map(w=>w[0].toUpperCase()+w.slice(1)).join(' ') || email;
}
function userFirstName(user){
  return user ? user.name.split(/\s+/)[0] : '';
}
function userInitials(user){
  return user ? user.name.split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join('') : '';
}
function escapeHtmlGlobal(str){
  return String(str).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function updateAccountButtonGlobal(){
  const btn = document.getElementById('accountBtn');
  if(!btn) return;
  let loggedIn = false;
  try{ loggedIn = localStorage.getItem('akwaone_logged_in')==='1'; }catch(e){}
  if(loggedIn){
    btn.onclick = toggleAccountMenu;
    btn.setAttribute('aria-haspopup','menu');
    const first = userFirstName(getCurrentUser());
    btn.setAttribute('aria-label','Mon compte');
    const u = getCurrentUser();
    const icon = u && safeImageUrl(u.avatar) ? `<img src="${escapeHtmlGlobal(u.avatar)}" alt="" class="acct-icon w-7 h-7 rounded-full object-cover">` : '<i data-lucide="circle-user" class="acct-icon w-6 h-6"></i>';
    btn.innerHTML = `<span class="acct-text"><div class="text-[10px]">${first ? 'Bonjour, ' + escapeHtmlGlobal(first) : 'Bonjour'}</div><div class="font-semibold">Comptes & Commandes</div></span>${icon}`;
  } else {
    btn.onclick = ()=>{ window.location.href='connexion.html'; };
    btn.setAttribute('aria-label','Se connecter');
    btn.innerHTML = `<span class="acct-text"><div class="font-semibold">Se connecter</div></span><i data-lucide="log-in" class="acct-icon w-6 h-6"></i>`;
  }
  if(typeof lucide!=='undefined') lucide.createIcons({root:btn});
}

const ROLE_NAMES = { buyer:'Acheteur', seller:'Vendeur', admin:'Administrateur' };
// Menu du compte, identique sur toutes les pages : profil, commandes, messagerie, tableau de bord et déconnexion.
function toggleAccountMenu(){
  const menu = document.getElementById('accountMenu');
  if(!menu) return;
  if(!menu.classList.contains('hidden')){ menu.classList.add('hidden'); return; }
  const user = getCurrentUser() || { name:'Mon compte', email:'' };
  const role = IS_DEMO ? getRolePersisted() : getServerRole();
  const item = (href, icon, label)=>`<a href="${href}" class="flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-sand text-ink text-sm"><i data-lucide="${icon}" class="w-4 h-4"></i> ${label}</a>`;
  menu.innerHTML = `
    <div class="flex items-center gap-3 px-3 py-2 border-b border-line mb-1">
      ${avatarHtml(user, 'w-10 h-10')}
      <div class="min-w-0 text-ink">
        <div class="font-semibold text-sm truncate">${escapeHtmlGlobal(user.name)}</div>
        <div class="text-xs opacity-60 truncate">${escapeHtmlGlobal([user.email, ROLE_NAMES[role]].filter(Boolean).join(' • '))}</div>
      </div>
    </div>
    ${item('profil.html','settings','Paramètres')}
    ${item('mes-commandes.html','package','Mes commandes')}
    ${item('messagerie.html','message-square','Messagerie')}
    ${role==='seller' || role==='admin' ? item('tableau-de-bord.html','layout-dashboard','Tableau de bord') : item('devenir-vendeur.html','store','Ouvrir ma boutique')}
    <button onclick="logoutGlobal()" class="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-sand text-ink text-sm border-t border-line mt-1"><i data-lucide="log-out" class="w-4 h-4"></i> Se déconnecter</button>`;
  menu.classList.remove('hidden');
  if(typeof lucide!=='undefined') lucide.createIcons({root:menu});
}
// Menu Préférences (téléphone) : mêmes réglages que les listes de l'en-tête, masquées sur petit écran.
function setupMobilePrefs(){
  const anchor = document.getElementById('accountBtn');
  const group = anchor && anchor.closest('header div:has(> #currencySelect)');
  if(!group || document.getElementById('prefsWrap')) return;
  const wrap = document.createElement('div');
  wrap.id = 'prefsWrap';
  wrap.className = 'relative';
  wrap.innerHTML = `<button id="prefsBtn" onclick="togglePrefsMenu()" aria-label="Langue et ville" class="hover:opacity-80"><i data-lucide="globe" class="w-5 h-5"></i></button><div id="prefsMenu" class="dropdown-panel hidden"></div>`;
  group.insertBefore(wrap, anchor.parentElement);
  if(typeof lucide!=='undefined') lucide.createIcons({root:wrap});
}
function togglePrefsMenu(){
  const menu = document.getElementById('prefsMenu');
  if(!menu) return;
  if(!menu.classList.contains('hidden')){ menu.classList.add('hidden'); return; }
  const lang = document.getElementById('langSelect');
  const field = 'width:100%;margin-top:4px;border:1px solid #E5E5E5;border-radius:12px;padding:10px 12px;background:#fff;color:#131A17';
  menu.innerHTML = `<div class="p-2 space-y-3 text-ink text-sm">
    <label class="block"><span class="text-xs font-bold tracking-widest opacity-60">LANGUE</span><select style="${field}" onchange="setLang(this.value)">${lang ? lang.innerHTML : ''}</select></label>
    <label class="block"><span class="text-xs font-bold tracking-widest opacity-60">LIVRER À</span><select style="${field}" onchange="setDeliverCity(this.value)">${getDeliverCity() ? '' : '<option value="" selected disabled>Choisir une ville</option>'}${cityOptionsHtml(getDeliverCity(), true)}</select></label>
  </div>`;
  const selects = menu.querySelectorAll('select');
  if(lang) selects[0].value = lang.value;
  menu.classList.remove('hidden');
}
document.addEventListener('DOMContentLoaded', setupMobilePrefs);

// Fenêtre de confirmation du site (remplace confirm() du navigateur). Renvoie une promesse : true si l'action est confirmée.
function confirmDialog({ title, message, confirmLabel = 'Confirmer', cancelLabel = 'Annuler', danger = false, icon = 'help-circle' }){
  return new Promise(resolve=>{
    const prev = document.activeElement;
    const wrap = document.createElement('div');
    wrap.id = 'confirmModal';
    wrap.className = 'fixed inset-0 flex items-center justify-center p-4';
    wrap.style.zIndex = '90';
    wrap.setAttribute('role','dialog');
    wrap.setAttribute('aria-modal','true');
    wrap.innerHTML = `
      <div data-close class="absolute inset-0" style="background:rgba(0,0,0,.5)"></div>
      <div class="relative bg-white text-ink rounded-2xl shadow-2xl w-full p-6" style="max-width:400px">
        <div class="w-12 h-12 rounded-full flex items-center justify-center ${danger ? 'bg-red-50 text-red-600' : 'bg-sand'}"><i data-lucide="${icon}" class="w-6 h-6"></i></div>
        <h2 id="confirmTitle" class="font-display font-bold text-xl mt-4">${escapeHtmlGlobal(title)}</h2>
        ${message ? `<p class="text-sm opacity-70 mt-2 leading-relaxed">${escapeHtmlGlobal(message)}</p>` : ''}
        <div class="flex gap-2 mt-6">
          <button data-close class="flex-1 border border-line rounded-full py-2.5 text-sm font-semibold hover:bg-sand">${escapeHtmlGlobal(cancelLabel)}</button>
          <button data-ok class="flex-1 rounded-full py-2.5 text-sm font-bold text-white ${danger ? 'bg-red-600 hover:brightness-110' : 'bg-forest hover:brightness-110'}">${escapeHtmlGlobal(confirmLabel)}</button>
        </div>
      </div>`;
    wrap.setAttribute('aria-labelledby','confirmTitle');
    const close = (ok)=>{ document.removeEventListener('keydown', onKey); wrap.remove(); if(prev && prev.focus) prev.focus(); resolve(ok); };
    const onKey = (e)=>{ if(e.key==='Escape') close(false); };
    wrap.querySelectorAll('[data-close]').forEach(el=>el.addEventListener('click', ()=>close(false)));
    wrap.querySelector('[data-ok]').addEventListener('click', ()=>close(true));
    document.addEventListener('keydown', onKey);
    document.body.appendChild(wrap);
    if(typeof lucide !== 'undefined') lucide.createIcons({ root: wrap });
    wrap.querySelector('[data-ok]').focus();
  });
}

async function logoutGlobal(everywhere){
  const ok = await confirmDialog(everywhere ? {
    title: 'Se déconnecter de tous les appareils ?',
    message: 'Vous serez déconnecté ici et sur tous vos autres appareils (téléphone, tablette, ordinateur). Il faudra vous reconnecter partout.',
    confirmLabel: 'Tout déconnecter', danger: true, icon: 'log-out'
  } : {
    title: 'Se déconnecter ?',
    message: 'Vous devrez saisir à nouveau vos identifiants pour accéder à votre compte, vos commandes et vos messages.',
    confirmLabel: 'Se déconnecter', icon: 'log-out'
  });
  if(!ok) return;
  if(typeof signOutEverywhere==='function') await signOutEverywhere(everywhere);
  try{ ['akwaone_logged_in','akwaone_user','akwaone_server_role','akwaone_role','akwaone_orders','akwaone_messages_v1','akwaone_seller_profile','akwaone_read_notifs','akwaone_server_notifs'].forEach(k=>localStorage.removeItem(k)); }catch(e){}
  window.location.href = 'index.html';
}

function changeRoleGlobal(role){
  if(isOfficialShop()) role = 'seller';
  if(!isRoleAllowed(role)) role = 'buyer';
  persistRole(role);
  if(role==='admin' || role==='seller'){
    window.location.href = 'tableau-de-bord.html';
  } else {
    window.location.href = 'index.html';
  }
}

function initSiteHeader(active){
  renderCurrencyOptions();
  renderLangOptions();
  refreshNotifBadge();
  refreshCartBadge();
  updateAccountButtonGlobal();
  const cityLabel = document.getElementById('deliverCityLabel');
  if(cityLabel) cityLabel.textContent = deliverCityLabel();
  restrictRoleSelect();
  const dashSlot = document.getElementById('navDashboardLink');
  if(dashSlot && getRolePersisted()!=='buyer'){
    dashSlot.innerHTML = `<a href="tableau-de-bord.html" class="shrink-0 hover:opacity-80 font-medium whitespace-nowrap ${active==='dashboard'?'underline underline-offset-4':''}">Tableau de bord</a>`;
  }
  if(typeof lucide !== 'undefined') lucide.createIcons();
}

const CHAT_AVATAR_URL = 'assets/malik-airpods.jpg';
const CHAT_AVATAR_GUIDE_URL = 'assets/malik-classic.jpg';

// Malik n'apparaît qu'après un moment, pour laisser consulter la page ; il s'affiche tout de suite si on l'appelle.
const MALIK_DELAY_MS = 12000;
function revealMalik(){
  const btn = document.getElementById('malikBtn');
  if(btn) btn.classList.remove('malik-waiting');
}
function renderChatWidget(){
  if(document.getElementById('malikBtn')) return;
  if(!document.getElementById('malikDelayStyle')){
    const st = document.createElement('style');
    st.id = 'malikDelayStyle';
    st.textContent = '#malikBtn{transition:opacity .4s,transform .4s}#malikBtn.malik-waiting{opacity:0;transform:scale(.6);pointer-events:none}';
    document.head.appendChild(st);
  }
  const div = document.createElement('div');
  div.innerHTML = `
  <button id="malikBtn" onclick="toggleChat()" class="malik-waiting fixed z-[65] rounded-full shadow-xl border-none p-0 overflow-hidden" style="bottom:96px;right:20px;width:60px;height:60px;background:#146B4F" title="Discuter avec Malik">
    <img alt="" src="${CHAT_AVATAR_URL}" class="w-full h-full object-cover" style="object-position:50% 12%">
  </button>
  <div id="malikBox" class="fixed z-[70] bg-white rounded-2xl shadow-2xl flex-col overflow-hidden hidden" style="bottom:164px;right:20px;width:360px;max-width:92vw;height:500px;max-height:70vh">
    <div class="bg-forest text-white p-4 flex items-center gap-3 shrink-0">
      <img alt="" src="${CHAT_AVATAR_URL}" class="w-10 h-10 rounded-full object-cover border-2 border-white" style="object-position:50% 12%">
      <div class="flex-1">
        <div class="font-display font-bold text-sm">Malik</div>
        <div class="text-[11px] opacity-70">Assistant AkwaOne</div>
      </div>
      <button onclick="toggleChat()" aria-label="Fermer l'assistant" class="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center"><i data-lucide="x" class="w-4 h-4"></i></button>
    </div>
    <div id="malikMsgs" class="flex-1 overflow-y-auto p-4 space-y-2"></div>
    <div id="malikChips" class="flex gap-2 px-4 pb-2 overflow-x-auto no-scrollbar shrink-0"></div>
    <div class="p-3 border-t border-line flex gap-2 shrink-0">
      <input id="malikInput" aria-label="Votre question à Malik" placeholder="Écrivez votre question..." class="flex-1 border border-line rounded-full px-4 py-2 text-sm outline-none">
      <button onclick="sendChat()" aria-label="Envoyer" class="w-10 h-10 rounded-full bg-forest text-white flex items-center justify-center shrink-0"><i data-lucide="send" class="w-4 h-4"></i></button>
    </div>
  </div>`;
  while(div.firstElementChild){ document.body.appendChild(div.firstElementChild); }
  if(typeof lucide !== 'undefined') lucide.createIcons();
  setTimeout(revealMalik, MALIK_DELAY_MS);
}

let chatStarted = false;
function toggleChat(){
  renderChatWidget();
  revealMalik();
  const panel = document.getElementById('malikBox');
  const opening = panel.classList.contains('hidden');
  panel.classList.toggle('hidden');
  panel.style.display = opening ? 'flex' : 'none';
  if(opening && !chatStarted){
    chatStarted = true;
    addBotMessage("Bonjour, je suis Malik, l'assistant AkwaOne. Posez-moi votre question : commande, paiement, livraison, retour, compte ou vente, je vous guide.");
    renderChatChips();
  }
  if(typeof lucide !== 'undefined') lucide.createIcons();
}
function addBotMessage(html){
  const box = document.getElementById('malikMsgs');
  const el = document.createElement('div');
  el.className = 'bg-sand text-ink rounded-2xl rounded-bl-sm px-3 py-2 text-sm max-w-[82%] leading-relaxed';
  el.innerHTML = html;
  box.appendChild(el);
  box.scrollTop = box.scrollHeight;
}
function addUserMessage(text){
  const box = document.getElementById('malikMsgs');
  const el = document.createElement('div');
  el.className = 'bg-ink text-white rounded-2xl rounded-br-sm px-3 py-2 text-sm max-w-[82%] ml-auto leading-relaxed';
  el.textContent = text;
  box.appendChild(el);
  box.scrollTop = box.scrollHeight;
}
function renderChatChips(){
  const chips = ['Comment commander ?','Devenir vendeur','Livraison & retours','Visite guidée'];
  document.getElementById('malikChips').innerHTML = chips.map(c=>`<button class="border border-line rounded-full px-3 py-1.5 text-xs font-semibold bg-white hover:bg-sand whitespace-nowrap shrink-0" onclick="askChip(this.textContent)">${c}</button>`).join('');
}
function askChip(text){ handleUserInput(text); }
function sendChat(){
  const input = document.getElementById('malikInput');
  const text = input.value.trim();
  if(!text) return;
  input.value = '';
  handleUserInput(text);
}
function handleUserInput(text){
  addUserMessage(text);
  const m = text.toLowerCase();
  if(containsProhibited(m)){
    setTimeout(()=>{ addBotMessage("Merci de rester respectueux, ce message ne peut pas être traité. Consultez notre <a href='charte-communaute.html' class='underline text-forest'>charte de la communauté</a>."); }, 300);
    return;
  }
  if(/visite guid/.test(m)){
    setTimeout(()=>{ addBotMessage("La visite guidée est disponible sur la page d'accueil. <a href='index.html' class='underline text-forest'>Retourner à l'accueil</a>"); }, 400);
    return;
  }
  // Réponse toute faite d'abord (gratuite) ; l'IA n'est appelée que si aucune ne correspond.
  const intent = matchBotIntent(m);
  if(intent){
    const answer = getBotAnswer(m);
    malikHistory.push({ role:'user', content:text }, { role:'assistant', content:answer.replace(/<[^>]+>/g, '') });
    setTimeout(()=>{ addBotMessage(answer); }, 400);
    return;
  }
  askMalik(text, m);
}
// Une réponse toute faite seulement pour une question courte et générale ; un vrai problème décrit part à l'IA.
const MALIK_PROBLEM_RE = /probl|souci|pas re[çc]u|jamais re[çc]u|pas arriv|bloqu|erreur|bug|marche pas|fonctionne pas|impossible|n'arrive pas|arnaque|fraud|vol[ée]|urgent|toujours pas|pourquoi|not received|doesn'?t work|not working|error|stuck|scam|why/;
function matchBotIntent(m){
  const words = m.split(/\s+/).filter(Boolean).length;
  if(words > 8 || MALIK_PROBLEM_RE.test(m)) return null;
  return BOT_INTENTS.find(i=>i.re.test(m)) || null;
}

// ----- Malik IA (Claude, via api/malik) -----
// Historique de la conversation (texte brut) envoyé au serveur ; les réponses toutes faites restent en secours.
const malikHistory = [];
let malikBusy = false;
// Rendu sûr : texte échappé, puis liens Markdown limités aux pages du site, au courriel et à l'ancre interne, et **gras**.
function renderMalikText(text){
  let h = escapeHtmlGlobal(text);
  h = h.replace(/\[([^\]]{1,80})\]\(([a-z0-9-]+\.html(?:#[a-z0-9-]+)?)\)/gi, '<a href="$2" class="underline text-forest">$1</a>');
  h = h.replace(/\b([a-z0-9._-]+@akwaone\.ca)\b/gi, '<a href="mailto:$1" class="underline text-forest">$1</a>');
  h = h.replace(/\*\*([^*]{1,120})\*\*/g, '<strong>$1</strong>');
  return h.replace(/\n/g, '<br>');
}
function showMalikTyping(on){
  const box = document.getElementById('malikMsgs');
  let el = document.getElementById('malikTyping');
  if(on && !el){
    el = document.createElement('div');
    el.id = 'malikTyping';
    el.className = 'bg-sand text-ink rounded-2xl rounded-bl-sm px-3 py-2 text-sm max-w-[82%] opacity-70';
    el.textContent = 'Malik écrit…';
    box.appendChild(el);
    box.scrollTop = box.scrollHeight;
  } else if(!on && el){ el.remove(); }
}
async function askMalik(text, lower){
  if(malikBusy) return;
  malikBusy = true;
  malikHistory.push({ role:'user', content:text });
  showMalikTyping(true);
  try{
    const res = await fetch('api/malik', {
      method:'POST',
      headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify({ messages: malikHistory.slice(-12) })
    });
    const data = await res.json().catch(()=>({}));
    if(!res.ok || !data.reply) throw new Error(data.error || 'indisponible');
    malikHistory.push({ role:'assistant', content:data.reply });
    showMalikTyping(false);
    addBotMessage(renderMalikText(data.reply));
  }catch(err){
    // IA indisponible (clé absente, limite atteinte, réseau) : réponse toute faite.
    malikHistory.pop();
    showMalikTyping(false);
    addBotMessage(getBotAnswer(lower));
  }finally{
    malikBusy = false;
  }
}
const BOT_INTENTS = [
  {key:'hello', re:/bonjour|salut|^hello|^hi\b|^hey\b|coucou/},
  {key:'sell', re:/vend(re|eur)|abonnement|commission|\bsell|seller|vendor|subscription|\bplan/},
  {key:'delivery', re:/livrai|exp[ée]di|d[ée]lai|shipping|deliver|\bship/},
  {key:'returns', re:/retour|rembours|annul|return|refund|cancel/},
  {key:'payment', re:/paiement|stripe|carte|payer|escrow|litige|payment|\bpay\b|card|dispute/},
  {key:'categories', re:/cat[ée]gor|produit|service|product/},
  {key:'shop', re:/boutique|\bshop\b|vos produits|your products/},
  {key:'order', re:/panier|commander|acheter|\border|\bbuy|\bcart|purchase/},
  {key:'account', re:/compte|connex|inscri|account|log ?in|sign ?(in|up)|register/},
  {key:'reviews', re:/avis|note|[ée]toile|review|rating|star/},
  {key:'privacy', re:/cookie|confidentialit|donn[ée]e|rgpd|lprpde|vie priv[ée]e|privacy|gdpr|\bdata\b/},
  {key:'contact', re:/contact|support|aide|humain|t[ée]l[ée]phone|\bhelp|human|phone/},
  {key:'thanks', re:/merci|thank/}
];
const BOT_ANSWERS = {
  fr:{
    hello:"Bonjour ! Comment puis-je vous aider : commander, devenir vendeur, livraison ou paiement ?",
    sell:"Pour vendre sur AkwaOne, choisissez une formule : Basique (gratuit, 15% de commission), Pro (129$/an, 10%) ou Premium (299$/an, 6%). Détails sur la page <a href='devenir-vendeur.html' class='underline text-forest'>Devenir vendeur</a>.",
    delivery:"Les délais varient selon le vendeur : 24 à 72h pour la cuisine maison, 3 à 5 jours pour les produits. Voir notre page <a href='livraison.html' class='underline text-forest'>Livraison</a>.",
    returns:"Un service peut être annulé gratuitement jusqu'à 24h avant. Pour les produits, voir notre page <a href='retours-remboursement.html' class='underline text-forest'>Retours & remboursements</a>.",
    payment:"Vos paiements sont retenus de façon sécurisée jusqu'à confirmation de réception avec votre code de livraison. En cas de litige, notre équipe tranche après examen des preuves des deux parties.",
    categories:"Six catégories sont disponibles : Épicerie du monde, Mode & tissus, Beauté & soins, Artisanat & décoration, Cuisine maison & traiteur, et Services communautaires.",
    shop:"La <a href='boutique.html' class='underline text-forest'>Boutique AkwaOne</a> regroupe uniquement nos propres produits, expédiés par nous. La <a href='marketplace.html' class='underline text-forest'>Marketplace</a> regroupe ceux des vendeurs indépendants de toutes les cultures.",
    order:"Parcourez la <a href='boutique.html' class='underline text-forest'>Boutique AkwaOne</a> (nos produits) ou la <a href='marketplace.html' class='underline text-forest'>Marketplace</a> (vendeurs indépendants), ajoutez un produit au panier, puis finalisez votre achat.",
    account:"Cliquez sur « Se connecter » en haut de la page pour gérer votre profil et vos commandes.",
    reviews:"Seuls les acheteurs ayant réellement payé peuvent laisser un avis, pour garantir des avis fiables.",
    privacy:"Vos données sont protégées conformément à la LPRPDE et au CCPA. Détails sur notre page <a href='confidentialite.html' class='underline text-forest'>Confidentialité</a>.",
    contact:"Vous pouvez contacter notre équipe via la page <a href='contact.html' class='underline text-forest'>Contact</a>, ou par courriel à aide@akwaone.ca.",
    thanks:"Avec plaisir ! N'hésitez pas si vous avez d'autres questions.",
    fallback:"Je ne suis pas certain de comprendre. Essayez : commander, devenir vendeur, livraison, retours, paiement ou catégories. Pour une réponse humaine : <a href='contact.html' class='underline text-forest'>contactez notre équipe</a>."
  },
  en:{
    hello:"Hello! How can I help: ordering, becoming a seller, delivery or payment?",
    sell:"To sell on AkwaOne, pick a plan: Basic (free, 15% commission), Pro ($129/year, 10%) or Premium ($299/year, 6%). Details on the <a href='devenir-vendeur.html' class='underline text-forest'>Become a seller</a> page.",
    delivery:"Delivery times depend on the seller: 24 to 72h for home cooking, 3 to 5 days for products. See our <a href='livraison.html' class='underline text-forest'>Delivery</a> page.",
    returns:"A service can be cancelled for free up to 24h before. For products, see our <a href='retours-remboursement.html' class='underline text-forest'>Returns & refunds</a> page.",
    payment:"Your payment is held securely until you confirm receipt with your delivery code. In case of a dispute, our team decides after reviewing evidence from both sides.",
    categories:"Six categories are available: World grocery, Fashion & fabrics, Beauty & care, Crafts & decor, Home cooking & catering, and Community services.",
    shop:"The <a href='boutique.html' class='underline text-forest'>AkwaOne Shop</a> only contains our own products, shipped by us. The <a href='marketplace.html' class='underline text-forest'>Marketplace</a> gathers products from independent sellers from every culture.",
    order:"Browse the <a href='boutique.html' class='underline text-forest'>AkwaOne Shop</a> (our products) or the <a href='marketplace.html' class='underline text-forest'>Marketplace</a> (independent sellers), add a product to your cart, then check out.",
    account:"Click « Sign in » at the top of the page to manage your profile and orders.",
    reviews:"Only buyers who actually paid can leave a review, so reviews stay trustworthy.",
    privacy:"Your data is protected under PIPEDA and the CCPA. Details on our <a href='confidentialite.html' class='underline text-forest'>Privacy</a> page.",
    contact:"You can reach our team through the <a href='contact.html' class='underline text-forest'>Contact</a> page, or by email at aide@akwaone.ca.",
    thanks:"You're welcome! Let me know if you have other questions.",
    fallback:"I'm not sure I understand. Try: ordering, becoming a seller, delivery, returns, payment or categories. For a human answer: <a href='contact.html' class='underline text-forest'>contact our team</a>."
  }
};
function getBotAnswer(m){
  const english = getLangPersisted()==='en' || /\b(how|what|where|when|can|do|does|is|the|my|i|you|hello|hi|thanks?)\b/.test(m) && !/\b(je|tu|vous|le|la|les|mon|ma|est|comment)\b/.test(m);
  const answers = BOT_ANSWERS[english ? 'en' : 'fr'];
  const intent = BOT_INTENTS.find(i=>i.re.test(m));
  return answers[intent ? intent.key : 'fallback'];
}

const ROLE_RANK = {buyer:0, seller:1, admin:2};
// Rôle attribué par Supabase (mis en cache par assets/auth.js) : la vue choisie ne peut jamais le dépasser.
function getServerRole(){
  try{ return localStorage.getItem('akwaone_server_role') || 'buyer'; }catch(e){ return 'buyer'; }
}
// En démo, les trois vues restent accessibles pour la présentation ; sur le site réel, Supabase décide.
function isOfficialShop(){
  try{ return !IS_DEMO && localStorage.getItem('akwaone_official_shop')==='1'; }catch(e){ return false; }
}
function isRoleAllowed(role, serverRole = getServerRole()){
  if(IS_DEMO) return role in ROLE_RANK;
  // Le compte de la Boutique AkwaOne n'a qu'une vue : vendeur.
  if(isOfficialShop()) return role === 'seller';
  return role in ROLE_RANK && ROLE_RANK[role] <= (ROLE_RANK[serverRole] ?? 0);
}
function getRolePersisted(){
  if(isOfficialShop()) return 'seller';
  let r = 'buyer';
  try{ r = localStorage.getItem('akwaone_role') || 'buyer'; }catch(e){}
  return isRoleAllowed(r) ? r : 'buyer';
}
function restrictRoleSelect(){
  const sel = document.getElementById('roleSelect');
  if(!sel) return;
  [...sel.options].forEach(o=>{ if(!isRoleAllowed(o.value)) o.remove(); });
  sel.value = getRolePersisted();
}
function persistRole(r){
  try{ localStorage.setItem('akwaone_role', r); }catch(e){}
}

window.currency = getCurrency();

// Afficher / masquer le mot de passe : un bouton œil est ajouté à chaque champ mot de passe du site.
function enhancePasswordFields(root){
  (root || document).querySelectorAll('input[type="password"]:not([data-pw-toggle])').forEach(input=>{
    input.setAttribute('data-pw-toggle','');
    const wrap = document.createElement('div');
    wrap.className = 'relative';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    input.style.paddingRight = '2.75rem';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.style.right = '0.5rem';
    btn.className = 'absolute top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-full opacity-60 hover:opacity-100';
    btn.style.marginTop = getComputedStyle(input).marginTop === '0px' ? '0' : `calc(${getComputedStyle(input).marginTop} / 2)`;
    btn.setAttribute('aria-label','Afficher le mot de passe');
    const eye = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    const eyeOff = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19c-6.4 0-10-7-10-7a18.5 18.5 0 0 1 5.1-5.9"/><path d="M9.9 4.2A9.6 9.6 0 0 1 12 4c6.4 0 10 7 10 7a18.6 18.6 0 0 1-2.2 3.2"/><path d="M14.1 14.1a3 3 0 1 1-4.2-4.2"/><path d="M2 2l20 20"/></svg>';
    btn.innerHTML = eye;
    btn.addEventListener('click', ()=>{
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.innerHTML = show ? eyeOff : eye;
      btn.setAttribute('aria-label', show ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
    });
    wrap.appendChild(btn);
  });
}
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ()=>enhancePasswordFields());
else enhancePasswordFields();


// ----- Thèmes Premium -----
// Thème du site choisi par un vendeur Premium pour lui-même : couleur principale et mode clair ou sombre.
const THEME_ACCENTS = ['#146B4F','#1D4ED8','#7C3AED','#DB2777','#DC2626','#EA580C','#CA8A04','#0F766E','#131A17'];
function getSiteTheme(){
  try{ const t = JSON.parse(localStorage.getItem('akwaone_site_theme') || 'null'); return t && typeof t === 'object' ? t : null; }catch(e){ return null; }
}
function saveSiteTheme(theme){
  try{
    if(theme && (theme.site_accent || theme.site_mode==='dark')) localStorage.setItem('akwaone_site_theme', JSON.stringify({ site_accent: theme.site_accent || null, site_mode: theme.site_mode || 'light', shop_accent: theme.shop_accent || null }));
    else localStorage.removeItem('akwaone_site_theme');
  }catch(e){}
}
function hexToRgb(hex){ const n = parseInt(hex.slice(1), 16); return [(n>>16)&255, (n>>8)&255, n&255]; }
function siteThemeCss(t){
  if(!t) return '';
  let css = '';
  if(/^#[0-9a-f]{6}$/i.test(t.site_accent || '')){
    const [r,g,b] = hexToRgb(t.site_accent);
    const dark = `rgb(${Math.round(r*.7)} ${Math.round(g*.7)} ${Math.round(b*.7)})`;
    css += `.bg-forest{background-color:rgb(${r} ${g} ${b}) !important}.text-forest{color:rgb(${r} ${g} ${b}) !important}.border-forest,.focus\\:border-forest:focus{border-color:rgb(${r} ${g} ${b}) !important}
.hover\\:bg-forest:hover{background-color:rgb(${r} ${g} ${b}) !important}.hover\\:border-forest:hover{border-color:rgb(${r} ${g} ${b}) !important}
.bg-forest\\/10{background-color:rgba(${r},${g},${b},.1) !important}.bg-forest\\/15{background-color:rgba(${r},${g},${b},.15) !important}
.bg-forestDark{background-color:${dark} !important}header .bg-forestDark,header+div .bg-forestDark{background-color:${dark} !important}`;
  }
  if(t.site_mode === 'dark'){
    css += `body{background:#0F1412 !important;color:#E8ECEA !important}
.bg-white{background-color:#171E1B !important}.bg-sand{background-color:#1F2824 !important}.text-ink{color:#E8ECEA !important}
.border-line{border-color:#2B3631 !important}.hover\\:bg-sand:hover{background-color:#26302B !important}
input,select,textarea,.field{background-color:#1A221F !important;color:#E8ECEA !important;border-color:#2B3631 !important}
.dropdown-panel{background:#171E1B !important;color:#E8ECEA}footer{background:#0F1412 !important}
.settings-tab{color:#E8ECEA !important}.settings-tab.active,.settings-tab:hover,.theme-mode.on{background:#26302B !important;border-color:#E8ECEA !important}
.swatch{box-shadow:inset 0 0 0 2px #171E1B !important}.swatch.on{border-color:#E8ECEA !important}`;
  }
  return css;
}
// Aperçu immédiat (Paramètres → Thème) sans recharger la page.
function previewSiteTheme(t){
  let el = document.getElementById('akwaThemePreview');
  if(!el){ el = document.createElement('style'); el.id = 'akwaThemePreview'; document.head.appendChild(el); }
  const base = document.getElementById('akwaBaseStyle');
  if(base) base.textContent = base.textContent.replace(siteThemeCss(getSiteTheme()), '');
  el.textContent = siteThemeCss(t);
}
// Cartes d'annonces : classe et style à ajouter quand le vendeur Premium a choisi une couleur.
function shopThemeClass(p){ return p && p.accent ? ' shop-themed' : ''; }
function shopThemeStyle(p){ return p && p.accent ? ` style="--shop-accent:${p.accent}"` : ''; }

// ----- Photo de profil -----
function avatarHtml(user, sizeClass){
  const url = user && safeImageUrl(user.avatar);
  return url
    ? `<img src="${escapeHtmlGlobal(url)}" alt="" class="${sizeClass} rounded-full object-cover shrink-0">`
    : `<span class="${sizeClass} rounded-full bg-forest text-white font-bold flex items-center justify-center shrink-0">${escapeHtmlGlobal(userInitials(user) || '?')}</span>`;
}
// Démo : photo gardée dans le navigateur. Site réel : déposée dans Supabase Storage (bucket avatars) puis enregistrée sur le profil.
async function uploadAvatar(file){
  const problem = checkListingImage(file);
  if(problem) throw new Error(problem);
  if(IS_DEMO){
    const { canvas } = await shrinkImage(file, 256, 0.8);
    return canvas.toDataURL('image/jpeg', 0.8);
  }
  const { data: { user } } = await sb.auth.getUser();
  if(!user) throw new Error('Connexion requise.');
  const { blob } = await shrinkImage(file, 512, 0.85);
  const path = `${user.id}/${Date.now()}.jpg`;
  const { error } = await sb.storage.from('avatars').upload(path, blob, { contentType:'image/jpeg', cacheControl:'31536000', upsert:false });
  if(error) throw new Error("La photo n'a pas pu être envoyée. Vérifiez que la migration 0012 a été exécutée dans Supabase.");
  const url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl;
  const { error: upErr } = await sb.from('profiles').update({ avatar_url: url }).eq('id', user.id);
  if(upErr) throw new Error("La photo n'a pas pu être enregistrée sur votre profil.");
  return url;
}

// ----- Google AdSense -----
// Identifiant éditeur AdSense (ca-pub-…) : à renseigner une fois le compte AdSense créé, avec le fichier /ads.txt.
// Tant qu'il est vide, aucun script publicitaire n'est chargé.
const ADSENSE_CLIENT = 'ca-pub-8942815586687518';
// Pas de publicité sur les pages de compte, de paiement et de messagerie, ni sur la démo.
const NO_ADS_PAGES = ['connexion.html','reinitialiser-mot-de-passe.html','profil.html','mes-commandes.html','messagerie.html','tableau-de-bord.html'];
function loadAdSense(){
  if(!ADSENSE_CLIENT || IS_DEMO || window.__akwaAdsLoaded) return;
  const page = location.pathname.split('/').pop() || 'index.html';
  if(NO_ADS_PAGES.includes(page)) return;
  let consent = null;
  try{ consent = localStorage.getItem('akwaone_cookie_consent'); }catch(e){}
  if(!consent) return; // on attend le choix dans le bandeau cookies
  window.__akwaAdsLoaded = true;
  window.adsbygoogle = window.adsbygoogle || [];
  // Cookies publicitaires refusés : annonces non personnalisées uniquement.
  window.adsbygoogle.requestNonPersonalizedAds = consent === 'accepted' ? 0 : 1;
  // Le script est déjà dans le <head> des pages publiques (validation AdSense) : on lève simplement la pause.
  window.adsbygoogle.pauseAdRequests = 0;
  renderAdZones();
  if(document.querySelector('script[src*="adsbygoogle.js"]')) return;
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(ADSENSE_CLIENT);
  document.head.appendChild(s);
}
// Emplacements publicitaires de l'accueil (cahier 3.13). Créez des blocs d'annonces « Display » dans AdSense
// (Annonces → Par bloc d'annonces) et collez ici leur identifiant data-ad-slot ; un emplacement vide reste masqué.
const ADSENSE_SLOTS = {
  'home-top': '',     // ← identifiant du bloc sous le carrousel (ex. '1234567890')
  'home-middle': ''   // ← identifiant du bloc avant les vedettes
};
function renderAdZones(){
  document.querySelectorAll('[data-ad-zone]').forEach(zone=>{
    const slot = ADSENSE_SLOTS[zone.dataset.adZone];
    if(!slot || zone.dataset.filled) return;
    zone.dataset.filled = '1';
    zone.classList.remove('hidden');
    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.setAttribute('data-ad-client', ADSENSE_CLIENT);
    ins.setAttribute('data-ad-slot', slot);
    ins.setAttribute('data-ad-format', 'auto');
    ins.setAttribute('data-full-width-responsive', 'true');
    zone.appendChild(ins);
    try{ (window.adsbygoogle = window.adsbygoogle || []).push({}); }catch(e){}
  });
}
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loadAdSense);
else loadAdSense();

// Fenêtre de saisie du site (raison d'un signalement, d'une suspension…). Renvoie le texte saisi, ou null si annulé.
function promptDialog({ title, message, placeholder = '', confirmLabel = 'Envoyer', danger = false, icon = 'flag', minLength = 3, maxLength = 500 }){
  return new Promise(resolve=>{
    const prev = document.activeElement;
    const wrap = document.createElement('div');
    wrap.className = 'fixed inset-0 flex items-center justify-center p-4';
    wrap.style.zIndex = '90';
    wrap.setAttribute('role','dialog');
    wrap.setAttribute('aria-modal','true');
    wrap.innerHTML = `
      <div data-close class="absolute inset-0" style="background:rgba(0,0,0,.5)"></div>
      <div class="relative bg-white text-ink rounded-2xl shadow-2xl w-full p-6" style="max-width:440px">
        <div class="w-12 h-12 rounded-full flex items-center justify-center ${danger ? 'bg-red-50 text-red-600' : 'bg-sand'}"><i data-lucide="${icon}" class="w-6 h-6"></i></div>
        <h2 class="font-display font-bold text-xl mt-4">${escapeHtmlGlobal(title)}</h2>
        ${message ? `<p class="text-sm opacity-70 mt-2 leading-relaxed">${escapeHtmlGlobal(message)}</p>` : ''}
        <textarea data-input maxlength="${maxLength}" placeholder="${escapeHtmlGlobal(placeholder)}" class="w-full mt-4 border border-line rounded-xl p-3 text-sm outline-none" style="height:96px"></textarea>
        <div data-err class="text-xs text-red-600 mt-1 hidden">Merci de préciser (${minLength} caractères minimum).</div>
        <div class="flex gap-2 mt-5">
          <button data-close class="flex-1 border border-line rounded-full py-2.5 text-sm font-semibold hover:bg-sand">Annuler</button>
          <button data-ok class="flex-1 rounded-full py-2.5 text-sm font-bold text-white ${danger ? 'bg-red-600 hover:brightness-110' : 'bg-forest hover:brightness-110'}">${escapeHtmlGlobal(confirmLabel)}</button>
        </div>
      </div>`;
    const input = wrap.querySelector('[data-input]');
    const close = (val)=>{ document.removeEventListener('keydown', onKey); wrap.remove(); if(prev && prev.focus) prev.focus(); resolve(val); };
    const onKey = (e)=>{ if(e.key==='Escape') close(null); };
    wrap.querySelectorAll('[data-close]').forEach(el=>el.addEventListener('click', ()=>close(null)));
    wrap.querySelector('[data-ok]').addEventListener('click', ()=>{
      const v = input.value.trim();
      if(v.length < minLength){ wrap.querySelector('[data-err]').classList.remove('hidden'); input.focus(); return; }
      close(v);
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(wrap);
    if(typeof lucide !== 'undefined') lucide.createIcons({ root: wrap });
    input.focus();
  });
}

// Modération (api/moderation.js) : signalements, litiges et actions de l'espace administrateur.
async function moderationApi(action, data = {}){
  const headers = { 'Content-Type':'application/json', ...(typeof authHeaders==='function' ? await authHeaders() : {}) };
  const res = await fetch('api/moderation', { method:'POST', headers, body: JSON.stringify({ action, ...data }) });
  const out = await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(out.error || 'Action impossible pour le moment.');
  return out;
}

// Bouton « Signaler » (annonce, message reçu) : le contenu part dans la file de modération de l'administrateur.
async function reportContent(targetType, targetId){
  const toast = (m, t)=>{ if(typeof showToast==='function') showToast(m, t); };
  if(IS_DEMO){ toast('Version démo : le signalement est disponible sur le site réel.','info'); return; }
  if(typeof isLoggedIn==='function' && !isLoggedIn()){ window.location.href = 'connexion.html'; return; }
  const what = targetType==='listing' ? 'cette annonce' : targetType==='message' ? 'ce message' : targetType==='conversation' ? 'cette discussion' : 'cet avis';
  const reason = await promptDialog({
    title: `Signaler ${what}`,
    message: "Expliquez en quelques mots ce qui ne respecte pas la charte de la communauté. Notre équipe examinera le contenu.",
    placeholder: 'Arnaque, contenu offensant, produit interdit…', confirmLabel: 'Signaler', danger: true
  });
  if(!reason) return;
  try{
    await moderationApi('report', { targetType, targetId: String(targetId), reason });
    toast('Merci, le signalement a été transmis à notre équipe.','success');
  }catch(err){ toast(escapeHtmlGlobal(err.message),'error'); }
}

// Suivi des erreurs en production (Sentry, cahier 6.2). Le script est hébergé sur le site et les rapports passent par
// /api/notify?relais=1 : les bloqueurs de publicité, qui visent les domaines de Sentry, ne les coupent pas.
// Aucune donnée personnelle n'est envoyée (pas d'IP, pas de courriel), et seules les erreurs des scripts d'AkwaOne sont gardées.
const SENTRY_DSN = 'https://688ade2272d159008e54d3b66380b246@o4512476959735808.ingest.us.sentry.io/4512477683318784';
(function loadSentry(){
  if(!SENTRY_DSN || IS_DEMO || (window.Sentry && window.Sentry.__akwa)) return;
  const s = document.createElement('script');
  s.src = 'assets/vendor/suivi-erreurs-8.42.0.js';
  s.onload = ()=>{
    try{
      window.Sentry.__akwa = true;
      window.Sentry.init({
        dsn: SENTRY_DSN, environment: 'production', sendDefaultPii: false, sampleRate: 1.0,
        tunnel: '/api/notify?relais=1',
        // Erreurs des scripts du site seulement : pas celles des extensions de navigateur ni des applications qui l'ouvrent.
        allowUrls: [/https?:\/\/(www\.)?akwaone\.ca/, location.origin],
        denyUrls: [/^chrome-extension:\/\//, /^moz-extension:\/\//, /^safari-(web-)?extension:\/\//],
        ignoreErrors: [/updateFrom/, /ResizeObserver loop/, /Non-Error promise rejection captured/],
        beforeSend(event){ if(event.user){ delete event.user.email; delete event.user.ip_address; } return event; }
      });
    }catch(e){}
  };
  document.head.appendChild(s);
})();

// Favoris et annonces vues récemment : gardés dans ce navigateur (confort personnel, aucune donnée envoyée).
function readIdList(key){ try{ const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; }catch(e){ return []; } }
function writeIdList(key, list){ try{ localStorage.setItem(key, JSON.stringify(list)); }catch(e){} }
function getFavorites(){ return readIdList('akwaone_favorites'); }
function isFavorite(id){ return getFavorites().some(x=>String(x)===String(id)); }
function toggleFavorite(id){
  // Favoris réservés aux clients qui ont un compte : sinon, on propose de se connecter puis on revient ici.
  if(!isLoggedIn()){
    const msg = 'Connectez-vous ou créez un compte pour enregistrer vos favoris.';
    if(typeof showToast==='function') showToast(msg,'info');
    setTimeout(()=>{ window.location.href = 'connexion.html?retour=' + encodeURIComponent((location.pathname.split('/').pop() || 'index.html') + location.search); }, 900);
    return false;
  }
  const list = getFavorites();
  const on = !list.some(x=>String(x)===String(id));
  writeIdList('akwaone_favorites', on ? [id, ...list].slice(0, 200) : list.filter(x=>String(x)!==String(id)));
  document.dispatchEvent(new CustomEvent('akwaone:favorites'));
  return on;
}
function rememberViewed(id){
  writeIdList('akwaone_recent', [id, ...readIdList('akwaone_recent').filter(x=>String(x)!==String(id))].slice(0, 8));
}
function getRecentlyViewed(){ return readIdList('akwaone_recent'); }
// Frais de livraison du panier : une expédition par vendeur, au montant le plus élevé de ses articles.
function cartShippingFor(items){
  const bySeller = {};
  items.forEach(({ listing })=>{ if(listing && listing.type!=='service') bySeller[listing.seller] = Math.max(bySeller[listing.seller] || 0, Number(listing.shipping) || 0); });
  return Math.round(Object.values(bySeller).reduce((a,b)=>a+b, 0) * 100) / 100;
}

// Lien de suivi du colis selon le transporteur.
const TRACKING_CARRIERS = ['Postes Canada','Purolator','UPS','FedEx','DHL','Canpar','Intelcom','Autre'];
function trackingUrl(carrier, n){
  const e = encodeURIComponent(n || '');
  return ({
    'Postes Canada': `https://www.canadapost-postescanada.ca/track-reperage/fr#/search?searchFor=${e}`,
    'Purolator': `https://www.purolator.com/fr/expedition/suivi?pin=${e}`,
    'UPS': `https://www.ups.com/track?loc=fr_CA&tracknum=${e}`,
    'FedEx': `https://www.fedex.com/fedextrack/?trknbr=${e}`,
    'DHL': `https://www.dhl.com/ca-fr/home/suivi.html?tracking-id=${e}`,
    'Canpar': `https://www.canpar.com/fr/tracking/delivery_options.htm?barcode=${e}`,
    'Intelcom': `https://intelcomexpress.com/fr/suivi-de-colis/?tracking-id=${e}`
  })[carrier] || '';
}

// ----- Fiche produit (Rev00) : prix promotionnel, stock, code produit -----
function listingDiscountPct(p){
  return p && p.compareAt > p.price ? Math.round((1 - p.price / p.compareAt) * 100) : 0;
}
// Stock suivi par le vendeur : rupture, « Il n'en reste que N » sous le seuil (ou 5 par défaut), sinon « En stock ».
function listingStockInfo(p){
  if(!p || p.type==='service' || p.stock===null || p.stock===undefined) return null;
  if(p.stock <= 0) return { out:true, low:true, text:'Rupture de stock' };
  const low = p.stock <= (p.lowStock ?? 5);
  return { out:false, low, text: low ? `Il n'en reste que ${p.stock}` : `En stock : ${p.stock}` };
}
function starIcons(n, size='w-3.5 h-3.5'){
  return [1,2,3,4,5].map(i=>`<i data-lucide="star" class="${size} ${i<=Math.round(n)?'fill-gold text-gold':'text-line'}"></i>`).join('');
}
function listingPriceHtml(p, big){
  const pct = listingDiscountPct(p);
  if(!pct) return `<div class="${big?'text-3xl':'text-xl'} font-bold">${fmt(p.price)}${p.type==='service' ? ' <span class="text-xs font-normal opacity-60">à partir de</span>' : ''}</div>`;
  return `<div class="flex items-baseline gap-2 flex-wrap"><span class="text-sm opacity-70">Maintenant</span><span class="${big?'text-3xl':'text-xl'} font-bold text-coral">${fmt(p.price)}</span></div>
    <div class="flex items-baseline gap-2 text-sm"><span class="opacity-60">Était</span><s class="opacity-60">${fmt(p.compareAt)}</s><span class="bg-coral text-white text-[11px] font-bold px-2 py-0.5 rounded-full">-${pct} %</span></div>`;
}
// Carte d'annonce commune (marketplace, boutique, accueil, page vendeur) : tout l'essentiel avant d'ouvrir le produit.
// opts.addAction : code JS du bouton principal ; par défaut, ajout au panier (produit) ou fiche (service).
function productCardHtml(p, opts = {}){
  const e = escapeHtmlGlobal;
  const href = `produit.html?id=${encodeURIComponent(p.id)}`;
  const stock = listingStockInfo(p);
  const fav = isFavorite(p.id);
  const pct = listingDiscountPct(p);
  const boutique = p.channel==='boutique';
  const action = opts.addAction || (p.type==='service' ? `location.href='${href}'` : `addToCart(${jsArg(p.id)})`);
  const badges = [
    pct ? `<span class="bg-gold text-ink text-[11px] font-bold px-2.5 py-1 rounded-full">Rabais</span>` : '',
    boutique ? `<span class="bg-forest/10 text-forest text-[11px] font-bold px-2.5 py-1 rounded-full">Boutique AkwaOne</span>`
      : planBoost(p) ? `<span class="bg-sand text-ink text-[11px] font-bold px-2.5 py-1 rounded-full border border-line">Mis en avant</span>` : '',
    p.reviews===0 && !boutique ? `<span class="bg-sand text-ink text-[11px] font-bold px-2.5 py-1 rounded-full border border-line">Nouveau</span>` : ''
  ].filter(Boolean).join('');
  const delivery = p.type==='service'
    ? `<i data-lucide="calendar-check" class="w-4 h-4 text-forest shrink-0"></i><span>Réservation d'un créneau${CITIES.includes(p.city) ? ` • ${e(p.city)}` : ''}</span>`
    : `<i data-lucide="check-circle-2" class="w-4 h-4 text-forest shrink-0"></i><span>${p.shipping ? `Livraison : ${fmt(p.shipping)}` : 'Admissible à la livraison gratuite'}</span>`;
  return `
  <div class="product-card bg-white rounded-xl border border-line overflow-hidden card-hover flex flex-col${shopThemeClass(p)}"${shopThemeStyle(p)}>
    <a href="${href}" class="block px-4 pt-4"><h3 class="font-semibold text-[15px] leading-snug line-clamp-2 hover:underline">${e(p.name)}</h3>
      <div class="text-xs opacity-60 mt-1 truncate">par ${e(p.seller)}${CITIES.includes(p.city) && p.type!=='service' ? ` • ${e(p.city)}` : ''}</div></a>
    <a href="${href}" class="relative block mt-3 mx-4 rounded-lg overflow-hidden bg-sand" style="aspect-ratio:4/3">
      <img src="${e(p.cover)}" alt="${e(p.name)}" loading="lazy" class="w-full h-full object-cover">
      <span class="absolute top-2 left-2 bg-white/95 rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-widest">${p.type==='service'?'SERVICE':'PRODUIT'}</span>
      ${(p.images && p.images.length) ? `<span class="absolute bottom-2 right-2 bg-ink/80 text-white rounded-full px-2 py-0.5 text-[10px] font-bold flex items-center gap-1"><i data-lucide="images" class="w-3 h-3"></i> ${p.images.length + 1}</span>` : ''}
    </a>
    <div class="p-4 flex flex-col gap-2 flex-1">
      ${listingPriceHtml(p)}
      <div class="flex items-center gap-1 text-xs">${p.reviews ? `${starIcons(p.rating)} <span class="font-semibold ml-1">${Number(p.rating).toFixed(1)}</span> <span class="opacity-60">(${p.reviews})</span>` : '<span class="opacity-60">Pas encore d\'avis</span>'}</div>
      ${badges ? `<div class="flex flex-wrap gap-1.5">${badges}</div>` : ''}
      <div class="flex items-start gap-1.5 text-sm">${delivery}</div>
      ${stock || p.sku ? `<div class="flex items-center justify-between gap-2 text-sm">
        <span class="${stock && stock.low ? 'text-coral font-semibold' : 'opacity-70'}">${stock ? stock.text : ''}</span>
        ${p.sku ? `<span class="text-xs opacity-50 font-mono">#${e(p.sku)}</span>` : ''}</div>` : ''}
      <div class="flex gap-2 mt-auto pt-2">
        <button onclick="${action}" ${stock && stock.out ? 'disabled' : ''} class="flex-1 bg-ink hover:brightness-125 text-white rounded-lg py-2.5 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed">
          <i data-lucide="${p.type==='service' ? 'calendar' : 'shopping-cart'}" class="w-4 h-4"></i> ${stock && stock.out ? 'Épuisé' : p.type==='service' ? 'Réserver' : 'Ajouter'}</button>
        <button onclick="toggleFavorite(${jsArg(p.id)})" aria-pressed="${fav}" aria-label="${fav?'Retirer des favoris':'Ajouter aux favoris'}" title="${isLoggedIn() ? (fav?'Retirer des favoris':'Ajouter aux favoris') : 'Favoris : réservés aux clients avec un compte'}" class="w-12 shrink-0 border border-line rounded-lg flex items-center justify-center hover:bg-sand"><i data-lucide="heart" class="w-5 h-5 ${fav?'fill-coral text-coral':''}"></i></button>
      </div>
    </div>
  </div>`;
}

// ----- Paiement : invité ou connecté -----
// Sans compte, la caisse passe par la page de paiement sécurisé (connexion.html?caisse=1) : « Continuer en invité » ou « Se connecter ».
function isGuestCheckout(){
  try{ return sessionStorage.getItem('akwaone_guest_checkout')==='1'; }catch(e){ return false; }
}
function setGuestCheckout(on){
  try{ on ? sessionStorage.setItem('akwaone_guest_checkout','1') : sessionStorage.removeItem('akwaone_guest_checkout'); }catch(e){}
}
function canCheckout(){ return isLoggedIn() || IS_DEMO || isGuestCheckout(); }
function goToSecureCheckout(retour){
  window.location.href = 'connexion.html?caisse=1&retour=' + encodeURIComponent(retour || 'panier.html');
}

// ----- Photos multiples d'une annonce -----
const LISTING_MAX_PHOTOS = 6;
async function uploadListingImages(files){
  const list = [...(files || [])].slice(0, LISTING_MAX_PHOTOS);
  const urls = [];
  for(const f of list) urls.push(await uploadListingImage(f));
  return urls;
}
function previewListingImages(input){
  const zone = input.closest('[data-photo-zone]');
  const strip = zone && zone.parentElement.querySelector('[data-photo-strip]');
  const label = zone.querySelector('[data-photo-label]');
  let files = [...(input.files || [])];
  const bad = files.map(checkListingImage).find(Boolean);
  if(bad){ input.value=''; files = []; showToast(bad,'error'); }
  if(files.length > LISTING_MAX_PHOTOS) showToast(`${LISTING_MAX_PHOTOS} photos maximum : les premières sont gardées.`,'info');
  files = files.slice(0, LISTING_MAX_PHOTOS);
  label.textContent = files.length ? `${files.length} photo${files.length>1?'s':''} sélectionnée${files.length>1?'s':''} — la première sert de couverture` : label.dataset.empty;
  if(strip){
    strip.querySelectorAll('img[data-url]').forEach(img=>URL.revokeObjectURL(img.dataset.url));
    strip.innerHTML = files.map(f=>{ const u = URL.createObjectURL(f); return `<img data-url="${u}" src="${u}" alt="" class="w-14 h-14 rounded-lg object-cover border border-line">`; }).join('');
    strip.classList.toggle('hidden', !files.length);
  }
}

// ----- Recherche : suggestions cliquables pendant la saisie (produits, catégories, vendeurs) -----
function searchSuggestionsFor(q){
  const n = normalizeText(q.trim());
  if(n.length < 2) return { products:[], cats:[], sellers:[] };
  const all = typeof getAllListings==='function' ? getAllListings() : [];
  const hit = (txt)=> normalizeText(txt || '').includes(n);
  const products = all.filter(p=>hit(p.name) || hit(p.sku) || (p.tags||[]).some(hit)).sort((a,b)=> (normalizeText(a.name).startsWith(n)?0:1) - (normalizeText(b.name).startsWith(n)?0:1)).slice(0, 6);
  const cats = (typeof CATEGORIES!=='undefined' ? CATEGORIES : []).filter(c=>hit(c.label)).slice(0, 3);
  const sellers = [...new Map(all.filter(p=>p.channel!=='boutique' && hit(p.seller)).map(p=>[p.seller, p])).values()].slice(0, 3);
  return { products, cats, sellers };
}
function renderSearchSuggestions(input){
  let box = document.getElementById('searchSuggestBox');
  if(!box){
    box = document.createElement('div');
    box.id = 'searchSuggestBox';
    box.setAttribute('role','listbox');
    box.className = 'hidden bg-white text-ink rounded-xl shadow-2xl border border-line overflow-hidden';
    box.style.cssText = 'position:absolute;z-index:80;max-height:70vh;overflow-y:auto';
    document.body.appendChild(box);
  }
  const { products, cats, sellers } = searchSuggestionsFor(input.value);
  if(!products.length && !cats.length && !sellers.length){ box.classList.add('hidden'); return; }
  const e = escapeHtmlGlobal;
  const row = (href, inner)=>`<a href="${href}" role="option" class="suggest-item flex items-center gap-3 px-3 py-2 hover:bg-sand focus:bg-sand outline-none">${inner}</a>`;
  box.innerHTML =
    (products.length ? `<div class="px-3 pt-2 pb-1 text-[10px] font-bold tracking-widest opacity-50">PRODUITS ET SERVICES</div>` + products.map(p=>row(`produit.html?id=${encodeURIComponent(p.id)}`,
      `<img src="${e(p.cover)}" alt="" class="w-10 h-10 rounded-lg object-cover shrink-0"><span class="flex-1 min-w-0"><span class="block text-sm font-semibold truncate">${e(p.name)}</span><span class="block text-xs opacity-60 truncate">${e(p.seller)}</span></span><span class="text-sm font-bold ${listingDiscountPct(p)?'text-coral':''}">${fmt(p.price)}</span>`)).join('') : '')
    + (cats.length ? `<div class="px-3 pt-2 pb-1 text-[10px] font-bold tracking-widest opacity-50 border-t border-line">CATÉGORIES</div>` + cats.map(c=>row(`marketplace.html?categorie=${c.id}`,
      `<span class="w-10 h-10 rounded-lg bg-sand flex items-center justify-center shrink-0"><i data-lucide="${c.icon}" class="w-4 h-4"></i></span><span class="text-sm font-semibold">${e(c.label)}</span>`)).join('') : '')
    + (sellers.length ? `<div class="px-3 pt-2 pb-1 text-[10px] font-bold tracking-widest opacity-50 border-t border-line">BOUTIQUES</div>` + sellers.map(p=>row(`vendeur.html?id=${encodeURIComponent(p.sellerId || p.seller)}`,
      `<span class="w-10 h-10 rounded-lg bg-sand flex items-center justify-center shrink-0"><i data-lucide="store" class="w-4 h-4"></i></span><span class="text-sm font-semibold">${e(p.seller)}</span>`)).join('') : '')
    + `<button type="button" data-all class="w-full text-left px-3 py-2.5 text-sm text-forest font-semibold border-t border-line hover:bg-sand">Voir tous les résultats pour « ${e(input.value.trim())} »</button>`;
  box.querySelector('[data-all]').onclick = ()=>{ box.classList.add('hidden'); if(typeof goToMarketplaceGlobal==='function') goToMarketplaceGlobal(); };
  const r = input.closest('div').getBoundingClientRect();
  box.style.left = (r.left + window.scrollX) + 'px';
  box.style.top = (r.bottom + window.scrollY + 4) + 'px';
  box.style.width = Math.max(r.width, 280) + 'px';
  box.classList.remove('hidden');
  if(typeof lucide!=='undefined') lucide.createIcons({ root: box });
}
function setupSearchSuggestions(){
  const input = document.getElementById('heroSearch');
  if(!input || input.dataset.suggest) return;
  input.dataset.suggest = '1';
  input.setAttribute('autocomplete','off');
  input.removeAttribute('list');
  input.addEventListener('input', ()=>renderSearchSuggestions(input));
  input.addEventListener('focus', ()=>renderSearchSuggestions(input));
  input.addEventListener('keydown', (ev)=>{
    const box = document.getElementById('searchSuggestBox');
    if(ev.key==='Escape' && box) box.classList.add('hidden');
    if(ev.key==='ArrowDown' && box && !box.classList.contains('hidden')){ ev.preventDefault(); const first = box.querySelector('.suggest-item'); if(first) first.focus(); }
  });
  document.addEventListener('keydown', (ev)=>{
    const box = document.getElementById('searchSuggestBox');
    if(!box || box.classList.contains('hidden') || !box.contains(document.activeElement)) return;
    const items = [...box.querySelectorAll('.suggest-item')], i = items.indexOf(document.activeElement);
    if(ev.key==='ArrowDown'){ ev.preventDefault(); (items[i+1] || items[i]).focus(); }
    if(ev.key==='ArrowUp'){ ev.preventDefault(); i>0 ? items[i-1].focus() : input.focus(); }
    if(ev.key==='Escape'){ box.classList.add('hidden'); input.focus(); }
  });
  document.addEventListener('click', (ev)=>{
    const box = document.getElementById('searchSuggestBox');
    if(box && ev.target!==input && !box.contains(ev.target)) box.classList.add('hidden');
  });
  window.addEventListener('resize', ()=>{ const box = document.getElementById('searchSuggestBox'); if(box) box.classList.add('hidden'); });
}
document.addEventListener('DOMContentLoaded', setupSearchSuggestions);
document.addEventListener('akwaone:listings', ()=>{ const i = document.getElementById('heroSearch'); if(i && document.activeElement===i) renderSearchSuggestions(i); });
