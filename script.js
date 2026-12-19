'use strict';
/* ===== CORE HELPERS & CONFIG ===== */
const TAGS = ['portable','durable','eco','quiet','beginner','premium','family','outdoor','fast','support','warranty','accessible','wifi'];
const QUALS = ['durable','warranty','eco','accessible','quiet','support'];
const SPEC_OPTIONS = [
  '5G','16 GB','8 GB','512 GB','1 TB','AMOLED','OLED','ANC','SSD','Bluetooth',
  '4K','Fast Charging','Waterproof','Cotton','Leather','Stainless Steel',
  'Solid Wood','1 year warranty','2 year warranty','3 year warranty','Onsite'
];
const DEMO = {cat:'Product',query:'headphones',budget:8000,range:'any',features:['portable'],quals:[],priority:'honest'};
const NEUTRAL = {cat:'all',query:'',budget:0,range:'any',features:[],quals:[],priority:'honest'};
const W = {R:.40,Q:.25,V:.20,C:.15};
const USD_TO_INR = 84;
const COUPONS = {
  HONEST10: { label:'10% off (up to ₹5,000)', calc: sub => Math.min(Math.round(sub * 0.10), 5000), min: 500 },
  SAVE500:  { label:'₹500 off on orders ₹2,500+', calc: sub => sub >= 2500 ? 500 : 0, min: 2500 }
};

const byId = id => ITEMS.find(i => i.id == id);
const store = {
  get:(k,d)=>{try{return JSON.parse(localStorage.getItem('hrs_'+k))??d}catch(e){return d}},
  set:(k,v)=>{try{localStorage.setItem('hrs_'+k,JSON.stringify(v))}catch(e){}}
};
const S = {
  prefs: store.get('prefs', null),
  saved: store.get('saved', []),
  fb: store.get('fb', []),
  cmp: store.get('cmp', []),
  cart: store.get('cart', []),
  orders: store.get('orders', []),
  coupon: store.get('coupon', ''),
  demo: false,
  tab: 'bias',
  ctab: 'cart'
};

const HOME = {
  q: '',
  cat: 'all', // 'all' | subcategory name | 'Place' | 'Service'
  priceBand: 'all',
  sort: 'featured',
  gemOnly: false,
  shown: 16
};

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const clamp = (x,a=0,b=100) => Math.max(a, Math.min(b, x));
const r1 = x => Math.round(x * 10) / 10;
const inr = n => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
const money = i => inr(i.price) + (i.unit ? ' ' + i.unit : '');
const toINR = usd => {
  const raw = Number(usd || 0) * USD_TO_INR;
  return raw >= 100 ? Math.round(raw / 10) * 10 : Math.max(10, Math.round(raw));
};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const itemSpecsText = i => i.specs ? Object.entries(i.specs).map(([k,v]) => `${k} ${v}`).join(' ') : '';
const itemFullText = i => [i.name, i.brand, i.subcat, i.cat, i.desc, (i.tags||[]).join(' '), itemSpecsText(i), i.warranty, i.delivery].join(' ').toLowerCase();

/* Price context per category / subcategory */
const PRICES = {};
ITEMS.forEach(i => {
  (PRICES[i.cat] = PRICES[i.cat] || []).push(i.price);
  if (i.subcat) (PRICES[i.subcat] = PRICES[i.subcat] || []).push(i.price);
});
Object.values(PRICES).forEach(a => a.sort((x,y) => x - y));
const median = c => {
  const a = PRICES[c] || PRICES.Product || [1000];
  return a[Math.floor(a.length / 2)] || 1000;
};
const tier = i => {
  const a = PRICES[i.cat] || [i.price];
  const idx = a.indexOf(i.price);
  const p = a.length > 1 ? idx / (a.length - 1) : 0.5;
  return p < .34 ? 'low' : p < .67 ? 'mid' : 'high';
};

/* ===== EVIDENCE & FEEDBACK ===== */
const evidenceLevel = n => n >= 50 ? 'Strong Evidence' : n >= 10 ? 'Moderate Evidence' : n >= 1 ? 'Limited Evidence' : 'No Rating Data';
const evClass = e => e === 'Strong Evidence' ? 'strong' : e === 'Moderate Evidence' ? 'moderate' : 'warn';

function tagWeights(){
  const w = {};
  S.fb.forEach(f => {
    const it = byId(f.id);
    if (!it) return;
    const s = (f.type === 'Helpful' || f.type === 'Matches my needs') ? 1 : -1;
    it.tags.forEach(t => w[t] = clamp((w[t] || 0) + s, -5, 5));
  });
  return w;
}
function feedbackAdjust(item){
  const w = tagWeights();
  if (!item.tags.length) return 0;
  return item.tags.reduce((a,t) => a + (w[t] || 0), 0) / item.tags.length * 2;
}

/* ===== HONEST SCORING ===== */
function getRelevanceScore(item, p){
  const parts = [], text = itemFullText(item);
  const tks = (p.query || '').toLowerCase().split(/\W+/).filter(t => t.length > 1).map(t => t.replace(/s$/,''));
  if (tks.length) parts.push([tks.filter(t => text.includes(t)).length / tks.length * 100, 4]);
  if (p.cat !== 'all') parts.push([item.cat === p.cat ? 100 : 0, 1]);
  if (p.features.length) parts.push([p.features.filter(f => item.tags.includes(f)).length / p.features.length * 100, 3]);
  if (p.quals.length) parts.push([p.quals.filter(f => item.tags.includes(f)).length / p.quals.length * 100, 3]);
  const wsum = parts.reduce((a,x) => a + x[1], 0);
  const base = wsum ? parts.reduce((a,x) => a + x[0] * x[1], 0) / wsum : 50;
  return clamp(base + feedbackAdjust(item));
}
const ratingEvidence = item => item.n > 0 ? (((item.n * item.rating + 10 * 3.5) / (item.n + 10)) - 1) / 4 * 100 : null;
function getQualityScore(item){
  const re = ratingEvidence(item), w = {qi:.6, re: re === null ? 0 : .25, ver:.15};
  const tot = w.qi + w.re + w.ver;
  return clamp((item.qi * w.qi + (re || 0) * w.re + (item.ver ? 100 : 30) * w.ver) / tot);
}
function getValueScore(item, p, q){
  let fit = 100;
  if (p.budget > 0 && item.price > p.budget) fit = clamp(100 - (item.price / p.budget - 1) * 150);
  if (p.range !== 'any' && tier(item) !== p.range) fit = clamp(fit - 25);
  const med = median(item.subcat || item.cat);
  const ratio = clamp(q * Math.sqrt(med / Math.max(1, item.price)) + (item.discount || 0) * 0.25);
  return clamp(fit * .5 + ratio * .5);
}
const getConfidenceScore = item => clamp(item.comp * .6 + Math.min(item.n, 30) / 30 * 100 * .25 + (item.ver ? 100 : 0) * .15);
const calculateHonestScore = (R,Q,V,C) => r1(R * W.R + Q * W.Q + V * W.V + C * W.C);

function scoreItem(item, p){
  const R = r1(getRelevanceScore(item, p)), Q = r1(getQualityScore(item)), V = r1(getValueScore(item, p, Q)), C = r1(getConfidenceScore(item));
  const H = calculateHonestScore(R, Q, V, C), ev = evidenceLevel(item.n);
  const matched = p.features.concat(p.quals).filter(f => item.tags.includes(f));
  const wanted = [...new Set(p.features.concat(p.quals))];
  return { item, R, Q, V, C, H, ev, matched, missing: wanted.filter(f => !item.tags.includes(f)), over: p.budget > 0 && item.price > p.budget, gem: false };
}
function detectHiddenGems(list, hasP){
  list.forEach(r => { r.gem = r.item.n <= 15 && r.R >= (hasP ? 60 : 0) && r.V >= 60 && r.Q >= 65 && r.H >= 65; });
  return list.filter(r => r.gem);
}
const hasPrefs = p => !!p && (p.query || p.budget > 0 || p.features.length || p.quals.length || p.cat !== 'all' || p.range !== 'any');
function generateRecommendations(p){
  const list = ITEMS.filter(i => p.cat === 'all' || i.cat === p.cat).map(i => scoreItem(i, p));
  detectHiddenGems(list, hasPrefs(p));
  const by = {
    honest: (a,b) => b.H - a.H,
    price: (a,b) => a.item.price - b.item.price,
    priceDesc: (a,b) => b.item.price - a.item.price,
    relevance: (a,b) => b.R - a.R
  };
  return list.sort((a,b) => (by[p.priority || 'honest'] || by.honest)(a,b) || b.H - a.H || a.item.id - b.item.id);
}
const pop = i => i.n ? i.rating * Math.log10(1 + i.n) : 0;
function generatePopularityRanking(p){
  return ITEMS.map(i => scoreItem(i, p)).filter(r => p.cat === 'all' || r.item.cat === p.cat).sort((a,b) => (pop(b.item) - pop(a.item)) || a.item.id - b.item.id);
}
function generateHonestRanking(p){
  const l = ITEMS.map(i => scoreItem(i, p)).filter(r => p.cat === 'all' || r.item.cat === p.cat);
  detectHiddenGems(l, hasPrefs(p));
  return l.sort((a,b) => b.H - a.H || a.item.id - b.item.id);
}
const activePrefs = () => S.prefs || NEUTRAL;

/* ===== EXPLANATIONS ===== */
function why(r, p){
  const bits = [];
  if (r.matched.length) bits.push('matches ' + r.matched.join(', '));
  if (p.query && r.R >= 60) bits.push('fits your search “' + esc(p.query) + '”');
  if (r.V >= 70) bits.push('strong value for its price');
  if (r.Q >= 75) bits.push('high spec quality indicators');
  if (!bits.length) bits.push('balanced fit, quality and value');
  return 'Recommended because it ' + bits.join('; ') + '.';
}
function pros(r){
  const a = [];
  if (r.Q >= 75) a.push('High quality indicators');
  if (r.V >= 70) a.push('Strong value for ₹');
  if (r.matched.length) a.push('Has ' + r.matched.join(', '));
  if (r.item.ver) a.push('Verified specs (sample)');
  return a.slice(0, 3);
}
function cons(r){
  const a = [];
  if (r.over) a.push('Above your budget');
  if (r.item.n === 0) a.push('No customer ratings yet');
  else if (r.item.n < 10) a.push('Only ' + r.item.n + ' ratings: limited sample');
  if (r.missing.length) a.push('Missing ' + r.missing.join(', '));
  if (!r.item.ver) a.push('Specs not verified');
  return a.slice(0, 3);
}
const notice = r => r.item.n === 0
  ? 'No customer ratings exist yet. Scored using specifications, features and price.'
  : r.item.n < 10
    ? 'Only ' + r.item.n + ' simulated rating' + (r.item.n > 1 ? 's' : '') + '. Score relies mainly on specs and value.'
    : '';

/* ===== TOAST & CART STATE ===== */
function toast(m){
  const t = $('#toast');
  t.textContent = m;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 2300);
}

const cartCount = () => S.cart.reduce((s, c) => s + c.qty, 0);
const cartSubtotal = () => S.cart.reduce((s, c) => s + c.price * c.qty, 0);
const cartKeyLocal = id => 'local:' + id;
const cartKeyLive = id => 'live:' + id;
const isInCart = key => S.cart.some(c => c.key === key);

function normalizeCartLocal(item){
  return {
    key: cartKeyLocal(item.id),
    source: 'local',
    id: item.id,
    name: item.name,
    brand: item.brand || '',
    subcat: item.subcat || item.cat,
    price: item.price,
    mrp: item.mrp || item.price,
    unit: item.unit || '',
    emoji: item.emoji || '📦',
    thumbnail: '',
    delivery: item.delivery || 'Free delivery above ₹499',
    qty: 1
  };
}
function normalizeCartLive(p){
  const mrp = p.mrp || (p.discountPercentage ? Math.round(p.price / (1 - p.discountPercentage / 100) / 10) * 10 : p.price);
  return {
    key: cartKeyLive(p.id),
    source: 'live',
    id: p.id,
    name: p.title,
    brand: p.brand || '',
    subcat: p.category || 'Product',
    price: p.price,
    mrp: Math.max(mrp, p.price),
    unit: '',
    emoji: '📦',
    thumbnail: p.thumbnail || '',
    delivery: p.shippingInformation || 'Free delivery above ₹499',
    qty: 1
  };
}

function updateCartBadges(){
  const n = cartCount();
  const top = $('#topCartCount');
  if (top) top.textContent = n;
  const navB = $('#navCartBadge');
  if (navB){
    navB.textContent = n;
    navB.style.display = n > 0 ? 'inline-block' : 'none';
  }
  const ct = $('#cartTabCount');
  if (ct) ct.textContent = n;
  const ot = $('#ordersTabCount');
  if (ot) ot.textContent = S.orders.length;
  const hc = $('#heroCartCount');
  if (hc) hc.textContent = n ? `${n} (${inr(cartSubtotal())})` : '0';
}

function saveCart(){
  store.set('cart', S.cart);
  updateCartBadges();
}

function addToCartObj(entry, silent=false){
  const existing = S.cart.find(c => c.key === entry.key);
  if (existing){
    existing.qty = Math.min(20, existing.qty + 1);
    if (!silent) toast(`Increased qty of “${entry.name}” (${existing.qty})`);
  } else {
    S.cart.push(entry);
    if (!silent) toast(`Added “${entry.name}” to cart`);
  }
  saveCart();
  if (cur === 'cart') renderCart();
  else updateCartButtons();
}

function addLocalToCart(id){
  const item = byId(id);
  if (!item) return;
  addToCartObj(normalizeCartLocal(item));
}
function addLiveToCart(id){
  const p = findLiveProduct(id);
  if (!p) return toast('Product details unavailable');
  addToCartObj(normalizeCartLive(p));
}
function updateCartQty(key, delta){
  const idx = S.cart.findIndex(c => c.key === key);
  if (idx < 0) return;
  S.cart[idx].qty += delta;
  if (S.cart[idx].qty <= 0){
    const name = S.cart[idx].name;
    S.cart.splice(idx, 1);
    toast(`Removed “${name}” from cart`);
  }
  saveCart();
  renderCart();
}
function removeFromCart(key){
  const idx = S.cart.findIndex(c => c.key === key);
  if (idx < 0) return;
  const name = S.cart[idx].name;
  S.cart.splice(idx, 1);
  saveCart();
  toast(`Removed “${name}” from cart`);
  renderCart();
}
function clearCart(){
  S.cart = [];
  S.coupon = '';
  store.set('coupon', '');
  saveCart();
  renderCart();
  toast('Cart cleared');
}

function updateCartButtons(){
  $$('[data-cart-key]').forEach(btn => {
    const inC = isInCart(btn.dataset.cartKey);
    const qtyObj = S.cart.find(c => c.key === btn.dataset.cartKey);
    btn.classList.toggle('incart', inC);
    btn.textContent = inC ? `In Cart (${qtyObj.qty}) +` : '🛒 Add to Cart';
  });
}

function calcTotals(items, couponCode){
  const mrpTotal = items.reduce((s, c) => s + Math.max(c.mrp || c.price, c.price) * c.qty, 0);
  const sub = items.reduce((s, c) => s + c.price * c.qty, 0);
  const mrpDiscount = Math.max(0, mrpTotal - sub);
  const cp = couponCode && COUPONS[couponCode.toUpperCase()] ? COUPONS[couponCode.toUpperCase()] : null;
  const couponDiscount = cp ? cp.calc(sub) : 0;
  const afterCoupon = Math.max(0, sub - couponDiscount);
  const delivery = items.length === 0 ? 0 : (afterCoupon >= 499 ? 0 : 49);
  const grandTotal = afterCoupon + delivery;
  const totalSavings = mrpDiscount + couponDiscount;
  return { mrpTotal, sub, mrpDiscount, couponCode: cp && couponDiscount > 0 ? couponCode.toUpperCase() : '', couponDiscount, delivery, grandTotal, totalSavings };
}

/* ===== SAVED / COMPARE / FEEDBACK ACTIONS ===== */
function saveItem(id){
  const i = S.saved.indexOf(id);
  if (i >= 0){ S.saved.splice(i, 1); toast('Removed from saved items'); }
  else { S.saved.push(id); toast('Saved “' + byId(id).name + '”'); }
  store.set('saved', S.saved);
  refresh();
}
function compareItems(id){
  const i = S.cmp.indexOf(id);
  if (i >= 0) S.cmp.splice(i, 1);
  else if (S.cmp.length >= 3){ toast('Compare up to 3 items. Remove one first.'); return; }
  else { S.cmp.push(id); toast('Added to compare (' + S.cmp.length + ')'); }
  store.set('cmp', S.cmp);
  refresh();
}
function submitFeedback(id, type){
  S.fb.unshift({id, type, at: new Date().toLocaleString('en-IN')});
  store.set('fb', S.fb);
  toast('Feedback saved: ' + type);
  refresh();
}

/* ===== CHECKOUT MODAL (BUY NOW & CART CHECKOUT) ===== */
let CHECKOUT_CTX = { mode: 'cart', items: [], coupon: '' };

function buyNowLocal(id){
  const item = byId(id);
  if (!item) return;
  openCheckout([normalizeCartLocal(item)], 'buyNow', '');
}
function buyNowLive(id){
  const p = findLiveProduct(id);
  if (!p) return toast('Product unavailable');
  openCheckout([normalizeCartLive(p)], 'buyNow', '');
}

function openCheckout(items, mode='cart', coupon=''){
  if (!items.length) return toast('Your cart is empty');
  CHECKOUT_CTX = { mode, items: items.map(x => ({...x})), coupon };
  const t = calcTotals(CHECKOUT_CTX.items, coupon);
  const eta = new Date(Date.now() + 3 * 86400000).toLocaleDateString('en-IN', {weekday:'short', day:'numeric', month:'short'});
  $('#checkoutBox').innerHTML = `
    <div class="row" style="justify-content:space-between;align-items:center">
      <h2 style="margin:0">${mode === 'buyNow' ? '⚡ Express Buy Now Checkout' : 'Checkout (' + items.reduce((a,b)=>a+b.qty,0) + ' items)'}</h2>
      <button class="btn" data-act="closeCheckout">Close ✕</button>
    </div>
    <div class="checkout-grid">
      <form id="coForm" class="card" style="padding:16px">
        <h2>Delivery Details</h2>
        <div class="form" style="gap:10px">
          <label>Full Name *<input id="coName" required placeholder="e.g. Rahul Sharma"></label>
          <label>Mobile Number *<input id="coPhone" required pattern="[0-9]{10}" maxlength="10" placeholder="10-digit mobile"></label>
          <label style="grid-column:1/-1">Delivery Address *<textarea id="coAddr" rows="2" required placeholder="House/Flat no., Building, Street, Area"></textarea></label>
          <label>City *<input id="coCity" required placeholder="e.g. Bengaluru"></label>
          <label>State *<input id="coState" required placeholder="e.g. Karnataka"></label>
          <label>Pincode *<input id="coPin" required pattern="[0-9]{6}" maxlength="6" placeholder="e.g. 560001"></label>
          <label>Order Note (optional)<input id="coNote" placeholder="Landmark or delivery instruction"></label>
        </div>
        <h2 style="margin-top:16px">Payment Method</h2>
        <div class="pay-opts">
          <label class="pay-opt"><input type="radio" name="coPay" value="UPI (GPay / PhonePe / Paytm)" checked> UPI Instant Pay</label>
          <label class="pay-opt"><input type="radio" name="coPay" value="Credit / Debit Card"> Credit / Debit Card</label>
          <label class="pay-opt"><input type="radio" name="coPay" value="Net Banking"> Net Banking</label>
          <label class="pay-opt"><input type="radio" name="coPay" value="Cash on Delivery"> Cash on Delivery</label>
        </div>
        <p id="coMsg" class="msg" style="margin-top:8px" role="alert"></p>
        <div style="margin-top:14px">
          <button type="submit" class="btn primary big" style="width:100%">Place Order · ${inr(t.grandTotal)}</button>
          <p class="sim-note" style="color:var(--mute);margin:8px 0 0;text-align:center">Demo checkout — no real payment will be charged.</p>
        </div>
      </form>
      <div class="card" style="padding:16px;background:#f8fafc">
        <h2>Order Summary</h2>
        <div style="display:flex;flex-direction:column;gap:8px;max-height:240px;overflow:auto;margin-bottom:10px">
          ${CHECKOUT_CTX.items.map(c => `
            <div style="display:flex;gap:10px;align-items:center;font-size:.84rem;border-bottom:1px solid var(--line);padding-bottom:8px">
              <div style="width:42px;height:42px;border-radius:8px;background:#e2e8f0;display:grid;place-items:center;font-size:1.3rem;flex:none;overflow:hidden">${c.thumbnail ? `<img src="${esc(c.thumbnail)}" style="width:100%;height:100%;object-fit:contain" alt="">` : c.emoji}</div>
              <div style="flex:1;min-width:0"><b>${esc(c.name)}</b><br><span style="color:var(--mute)">Qty: ${c.qty} × ${inr(c.price)}</span></div>
              <b>${inr(c.price * c.qty)}</b>
            </div>
          `).join('')}
        </div>
        <div class="sum-row"><span>Total MRP</span><span>${inr(t.mrpTotal)}</span></div>
        ${t.mrpDiscount > 0 ? `<div class="sum-row"><span>Discount on MRP</span><span style="color:#059669">−${inr(t.mrpDiscount)}</span></div>` : ''}
        ${t.couponDiscount > 0 ? `<div class="sum-row"><span>Coupon (${esc(t.couponCode)})</span><span style="color:#059669">−${inr(t.couponDiscount)}</span></div>` : ''}
        <div class="sum-row"><span>Delivery Charges</span><span>${t.delivery === 0 ? '<b style="color:#059669">FREE</b>' : inr(t.delivery)}</span></div>
        <div class="sum-row total"><span>Total Payable</span><span>${inr(t.grandTotal)}</span></div>
        ${t.totalSavings > 0 ? `<div class="sum-save">🎉 You save ${inr(t.totalSavings)} on this order!</div>` : ''}
        <p style="font-size:.78rem;color:var(--mute);margin:6px 0 0">Inclusive of all taxes (GST). Estimated delivery by <b>${eta}</b>.</p>
      </div>
    </div>`;
  $('#checkoutModal').hidden = false;
  $('#coForm').addEventListener('submit', e => {
    e.preventDefault();
    const phone = $('#coPhone').value.trim(), pin = $('#coPin').value.trim();
    if (!/^\d{10}$/.test(phone)){ $('#coMsg').textContent = 'Enter a valid 10-digit mobile number.'; return; }
    if (!/^\d{6}$/.test(pin)){ $('#coMsg').textContent = 'Enter a valid 6-digit Indian pincode.'; return; }
    const pay = ($('input[name="coPay"]:checked') || {}).value || 'UPI';
    const order = {
      id: 'HRS-' + new Date().getFullYear() + '-' + Math.floor(10000 + Math.random() * 90000),
      at: new Date().toLocaleString('en-IN'),
      eta,
      name: $('#coName').value.trim(),
      phone,
      address: `${$('#coAddr').value.trim()}, ${$('#coCity').value.trim()}, ${$('#coState').value.trim()} - ${pin}`,
      payment: pay,
      items: CHECKOUT_CTX.items,
      totals: t,
      status: 'Confirmed'
    };
    S.orders.unshift(order);
    store.set('orders', S.orders);
    if (CHECKOUT_CTX.mode === 'cart'){
      S.cart = [];
      S.coupon = '';
      store.set('coupon', '');
      saveCart();
    } else {
      updateCartBadges();
    }
    $('#checkoutBox').innerHTML = `
      <div class="order-success">
        <div class="ok-ic">✓</div>
        <h2>Order Placed Successfully!</h2>
        <p style="color:var(--mute)">Order ID: <b>${order.id}</b></p>
        <p>Thank you, <b>${esc(order.name)}</b>! Your order of <b>${inr(order.totals.grandTotal)}</b> via <b>${esc(order.payment)}</b> is confirmed.</p>
        <div class="good" style="max-width:520px;margin:14px auto;text-align:left">
          <div><b>Delivering to:</b> ${esc(order.address)}</div>
          <div><b>Estimated delivery:</b> ${order.eta}</div>
          <div><b>Items:</b> ${order.items.map(x => `${esc(x.name)} (×${x.qty})`).join(', ')}</div>
        </div>
        <div class="row" style="justify-content:center;margin-top:16px">
          <button class="btn primary" data-act="goOrders">View My Orders</button>
          <button class="btn" data-act="closeCheckout">Continue Shopping</button>
        </div>
      </div>`;
    toast('Order ' + order.id + ' placed!');
    if (cur === 'cart') renderCart();
    else updateCartButtons();
  });
}

/* ===== SHARED PRODUCT CARD RENDERER ===== */
const topSpecs = item => {
  if (!item.specs) return [];
  return Object.entries(item.specs).slice(0, 3).map(([k, v]) => `${k}: ${v}`);
};

function card(r, p, opts={}){
  const i = r.item;
  const s = S.saved.includes(i.id), c = S.cmp.includes(i.id);
  const ck = cartKeyLocal(i.id);
  const cObj = S.cart.find(x => x.key === ck);
  const grad = CAT_GRAD[i.subcat] || CAT_GRAD[i.cat] || '#e2e8f0,#cbd5e1';
  const rClass = !i.n ? 'none' : i.rating >= 4.2 ? '' : 'mid';
  const chips = topSpecs(i);
  return `<article class="card item ${opts.best ? 'best' : ''}">
    <div class="thumb" style="background:linear-gradient(135deg,${grad});cursor:pointer" data-act="open" data-id="${i.id}" title="View full details">
      ${i.emoji}
      ${i.discount > 0 ? `<span class="disc-badge">${i.discount}% OFF</span>` : ''}
      <span class="score" title="Honest score: ${r.H}/100">Honest ${r.H}</span>
      ${r.gem ? `<span class="gem-dot">💎 Hidden Gem</span>` : ''}
    </div>
    <div class="body">
      <div class="brand-line"><span>${esc(i.brand || i.subcat || i.cat)}</span><span class="tag ${evClass(r.ev)}" style="margin:0;text-transform:none;font-size:.66rem">${r.ev.replace(' Evidence','')}</span></div>
      <h3 style="cursor:pointer;font-size:.98rem;line-height:1.3" data-act="open" data-id="${i.id}">${esc(i.name)}</h3>
      <p class="item-desc">${esc(i.desc)}</p>
      <div class="price-block">
        <span class="price-now">${inr(i.price)}</span>
        ${i.unit ? `<span class="price-unit">${esc(i.unit)}</span>` : ''}
        ${i.mrp > i.price ? `<span class="price-mrp">${inr(i.mrp)}</span><span class="price-off">${i.discount}% off</span>` : ''}
      </div>
      <div class="rating-line">
        <span class="rpill ${rClass}">${i.n ? '★ ' + i.rating : 'New'}</span>
        <span>${i.n ? i.n.toLocaleString('en-IN') + ' ratings' : 'No ratings yet'}</span>
        <span>· ${esc(i.subcat || i.cat)}</span>
      </div>
      ${chips.length ? `<div class="spec-chips">${chips.map(ch => `<span class="schip">${esc(ch)}</span>`).join('')}</div>` : ''}
      ${opts.showWhy ? `<p style="font-size:.78rem"><b>Why:</b> ${why(r, p)}</p>` : ''}
      <div class="delivery-note">🚚 ${esc(i.delivery || 'Free delivery above ₹499')}</div>
      <div class="buy-row">
        <button class="btn-cart ${cObj ? 'incart' : ''}" data-act="addCart" data-id="${i.id}" data-cart-key="${ck}">${cObj ? `In Cart (${cObj.qty}) +` : '🛒 Add to Cart'}</button>
        <button class="btn-buy" data-act="buyNow" data-id="${i.id}">Buy Now</button>
      </div>
      <div class="mini-row">
        <button class="mini-btn" data-act="open" data-id="${i.id}">Details</button>
        <button class="mini-btn ${s ? 'on' : ''}" data-act="save" data-id="${i.id}">${s ? 'Saved ✓' : '♡ Save'}</button>
        <button class="mini-btn ${c ? 'on' : ''}" data-act="cmp" data-id="${i.id}">${c ? 'Comparing ✓' : '⚖ Compare'}</button>
      </div>
    </div>
  </article>`;
}

const empty = (ic, t, b) => `<div class="empty"><div class="ic">${ic}</div><p><b>${t}</b></p><p>${b}</p></div>`;
const bar = (label, v, cls='') => `<div class="b"><span>${label}</span><div class="bar ${cls}" style="width:${clamp(v) * .6}%"></div><b>${v}</b></div>`;
const rankList = (list, key, n=6) => `<ol class="rank">${list.slice(0,n).map((r,k) => `<li data-act="open" data-id="${r.item.id}"><span class="n">${k+1}</span><span>${r.item.emoji} ${esc(r.item.name)}${r.gem ? ' 💎' : ''}</span><span class="s">${key(r)}</span></li>`).join('')}</ol>`;

/* ===== OVERVIEW (STOREFRONT HOME PAGE) ===== */
function getHomeFiltered(){
  const all = generateRecommendations(NEUTRAL);
  const q = HOME.q.trim().toLowerCase();
  const qToks = q ? q.split(/\s+/).filter(Boolean) : [];
  const intent = q ? identifyIntent(q) : null;
  const matchWord = (t, w) => has(t, w) || (w.length >= 5 && t.includes(w)) || (w.length >= 5 && t.split(/\W+/).some(x => Math.abs(x.length - w.length) <= 1 && lev(x, w) <= 1));

  let l = all.filter(r => {
    const i = r.item;
    if (HOME.cat !== 'all'){
      if (HOME.cat === 'Place' || HOME.cat === 'Service'){ if (i.cat !== HOME.cat) return false; }
      else if (i.subcat !== HOME.cat) return false;
    }
    if (HOME.gemOnly && !r.gem) return false;
    if (HOME.priceBand !== 'all'){
      const pr = i.price;
      if (HOME.priceBand === 'u1k' && pr >= 1000) return false;
      if (HOME.priceBand === '1k5k' && (pr < 1000 || pr > 5000)) return false;
      if (HOME.priceBand === '5k25k' && (pr < 5000 || pr > 25000)) return false;
      if (HOME.priceBand === '25k60k' && (pr < 25000 || pr > 60000)) return false;
      if (HOME.priceBand === '60k+' && pr < 60000) return false;
    }
    if (qToks.length){
      return validateProductMatch(localToUnified(i), intent).ok;
    }
    return true;
  });

  const qScore = r => {
    if (!qToks.length) return r.H;
    const i = r.item;
    const title = i.name.toLowerCase(), sub = (i.subcat || '').toLowerCase(), br = (i.brand || '').toLowerCase();
    const text = itemFullText(i);
    let s = r.H * 0.4;
    if (qToks.every(w => matchWord(text, w))) s += 200;
    if (title.includes(q)) s += 120;
    s += qToks.filter(w => has(title, w) || has(br, w)).length * 50;
    s += qToks.filter(w => has(sub, w)).length * 30;
    if (intent && intent.rule && intent.rule.allowedCats.includes(sub)) s += 20;
    return s;
  };

  const sorters = {
    featured: (a,b) => (qToks.length ? qScore(b) - qScore(a) : b.H - a.H) || b.item.discount - a.item.discount,
    priceLow: (a,b) => a.item.price - b.item.price,
    priceHigh: (a,b) => b.item.price - a.item.price,
    rating: (a,b) => (b.item.rating || 0) - (a.item.rating || 0) || b.item.n - a.item.n,
    discount: (a,b) => (b.item.discount || 0) - (a.item.discount || 0) || b.H - a.H,
    popular: (a,b) => pop(b.item) - pop(a.item)
  };
  return l.sort(sorters[HOME.sort] || sorters.featured);
}

function renderOverview(){
  const all = generateRecommendations(NEUTRAL);
  const filtered = getHomeFiltered();
  const shown = filtered.slice(0, HOME.shown);
  const prodCount = ITEMS.filter(i => i.cat === 'Product').length;
  const gems = all.filter(r => r.gem);
  const deals = all.filter(r => r.item.cat === 'Product' && r.item.discount >= 25).sort((a,b) => (b.item.discount + b.H * .2) - (a.item.discount + a.H * .2)).slice(0, 4);

  const catTiles = [
    { key:'all', label:'All Items', icon:'🛍️', count: ITEMS.length },
    ...PRODUCT_CATEGORIES.map(c => ({ key: c, label: c, icon: CAT_EMOJI[c] || '📦', count: ITEMS.filter(i => i.subcat === c).length })),
    { key:'Place', label:'Places', icon:'📍', count: ITEMS.filter(i => i.cat === 'Place').length },
    { key:'Service', label:'Services', icon:'🛠️', count: ITEMS.filter(i => i.cat === 'Service').length }
  ];

  const quickSearches = ['Laptop','Smartphone','Headphones','Shoes','Smartwatch','Sofa','Air Fryer','Perfume'];

  $('#overview').innerHTML = `
    <div class="hero">
      <div class="hero-top">
        <div>
          <h1>Shop Honestly. Real Prices in ₹.</h1>
          <p>Browse <b>${prodCount}+ products</b> across ${PRODUCT_CATEGORIES.length} categories plus places & services — ranked by honest fit, quality, confidence and value.</p>
        </div>
        <button class="hero-cart-btn" data-go="cart">🛒 Cart <span id="heroCartCount" class="cart-badge">${cartCount() ? cartCount() + ' (' + inr(cartSubtotal()) + ')' : '0'}</span></button>
      </div>
      <div class="hero-perks">
        <span><b>✓ ${ITEMS.length}</b> Total Listings</span>
        <span><b>₹ INR</b> Real Indian Market Pricing</span>
        <span><b>💎 ${gems.length}</b> Hidden Gems Highlighted</span>
        <span><b>🚚 FREE</b> Delivery on orders ₹499+</span>
      </div>
    </div>

    <form id="ovForm" class="ov-search-wrap" novalidate>
      <div class="ov-search-card">
        <label class="search-main-label" for="ovName">What product are you looking for? <span class="req-star">*</span></label>
        <div class="search-name-row">
          <input id="ovName" type="text" value="${esc(HOME.q)}" placeholder="Enter product name (e.g. Laptop, Smartphone, Headphones)" autocomplete="off">
        </div>
        <div class="quick-chips" style="margin-top:10px">
          <small style="color:var(--mute)">Quick pick:</small>
          ${quickSearches.map(w => `<button type="button" class="qchip" style="background:#f1f5f9;color:var(--ink);border-color:#cbd5e1" data-ovpick="${esc(w)}">${esc(w)}</button>`).join('')}
        </div>
        <p class="discover-hint" id="ovDetectedCat">Enter a product name above — relevant brands and specifications below will adapt automatically.</p>

        <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--line)">
          <div class="pref-head" style="margin-bottom:10px;padding-bottom:10px">
            <div>
              <h2>Customize Your Product Preferences</h2>
              <p class="lead" style="margin:2px 0 0;font-size:.88rem">Select what matters most to you. We will find and rank products based on your preferences.</p>
            </div>
            <button class="btn" type="button" id="ovReset">Reset Preferences</button>
          </div>

          <div class="ov-pref-grid">
            <!-- Mandatory A: Maximum Budget -->
            <div class="pref-box pref-budget">
              <label for="ovBudget">What is your maximum budget? <span class="req-star">*</span></label>
              <div class="inr-input-wrap">
                <span class="inr-prefix">₹</span>
                <input id="ovBudget" type="number" min="1" step="1" placeholder="e.g. 60000" required>
              </div>
              <small class="pref-note">Compulsory. Products above this budget are excluded.</small>
            </div>

            <!-- Mandatory B: Minimum Rating -->
            <div class="pref-box pref-two">
              <label>What is your preferred minimum rating? <span class="req-star">*</span></label>
              <div class="rating-chips" id="ovRateChips">
                <label class="rchip"><input type="radio" name="ovRate" value="1"><span>⭐ 1 Star &amp; Above</span></label>
                <label class="rchip"><input type="radio" name="ovRate" value="2"><span>⭐ 2 Stars &amp; Above</span></label>
                <label class="rchip"><input type="radio" name="ovRate" value="3"><span>⭐ 3 Stars &amp; Above</span></label>
                <label class="rchip"><input type="radio" name="ovRate" value="4"><span>⭐ 4 Stars &amp; Above</span></label>
                <label class="rchip"><input type="radio" name="ovRate" value="5"><span>⭐ 5 Stars</span></label>
              </div>
              <small class="pref-note">Compulsory. Items without ratings are marked “Rating unavailable”.</small>
            </div>

            <!-- Optional B: Recommendation Confidence -->
            <div class="pref-box">
              <label for="ovConfidence">How confident should the recommendation be? <span class="opt-tag">(Optional)</span></label>
              <select id="ovConfidence">
                <option value="any">Any Confidence</option>
                <option value="standard">Standard Confidence (50%+)</option>
                <option value="high">High Confidence (70%+)</option>
                <option value="very_high">Very High Confidence (85%+)</option>
              </select>
              <small class="pref-note">Based on spec completeness, ratings &amp; brand info.</small>
            </div>

            <!-- Optional C: Product Quality -->
            <div class="pref-box">
              <label for="ovQuality">Preferred Product Quality <span class="opt-tag">(Optional)</span></label>
              <select id="ovQuality">
                <option value="any">Any Quality</option>
                <option value="basic">Basic</option>
                <option value="good">Good</option>
                <option value="premium">Premium</option>
                <option value="best">Best Available</option>
              </select>
              <small class="pref-note">Evaluated from verified specs &amp; build indicators.</small>
            </div>

            <!-- Optional D: Value for Money -->
            <div class="pref-box">
              <label for="ovValue">What matters most to you? <span class="opt-tag">(Optional)</span></label>
              <select id="ovValue">
                <option value="balanced">Balanced Price and Quality</option>
                <option value="lowest">Lowest Price</option>
                <option value="value">Best Value for Money</option>
                <option value="premium">Premium Quality</option>
              </select>
              <small class="pref-note">Adjusts how price vs quality is weighted.</small>
            </div>

            <!-- Optional A: Preferred Brand -->
            <div class="pref-box pref-wide">
              <div class="pref-box-head">
                <label>Preferred Brand <span class="opt-tag">(Optional · Select multiple)</span></label>
                <small id="ovBrandHint" class="pref-note"></small>
              </div>
              <div id="ovBrandChips" class="chips"></div>
            </div>

            <!-- Optional E: Additional Specifications -->
            <div class="pref-box pref-wide">
              <div class="pref-box-head">
                <label>Additional Specifications <span class="opt-tag">(Optional · Tailored to product)</span></label>
                <small id="ovSpecHint" class="pref-note"></small>
              </div>
              <div id="ovDynSpecs" class="dyn-spec-groups"></div>
            </div>
          </div>

          <div class="pref-footer">
            <label class="check"><input type="checkbox" id="ovOnline"> Also include online DummyJSON products (₹)</label>
            <div class="pref-actions">
              <button class="btn" type="button" id="ovReset2">Reset Preferences</button>
              <button class="btn primary big" type="submit" id="ovFindBtn">Find My Best Products</button>
            </div>
          </div>
          <p id="ovMsg" class="msg" role="alert" style="margin-top:8px"></p>
        </div>
      </div>
    </form>

    <div class="section-head">
      <h2>Browse by Category</h2>
      <small>${PRODUCT_CATEGORIES.length} product categories + Places & Services</small>
    </div>
    <div class="cat-strip">
      ${catTiles.map(c => `<button type="button" class="cat-tile ${HOME.cat === c.key ? 'on' : ''}" data-hcat="${esc(c.key)}">
        <span class="ci">${c.icon}</span>
        <span class="cn">${esc(c.label)}</span>
        <span class="cc">${c.count} items</span>
      </button>`).join('')}
    </div>

    ${HOME.cat === 'all' && !HOME.q && !HOME.gemOnly && HOME.priceBand === 'all' ? `
      <div class="section-head">
        <h2>🔥 Top Value Deals (Big Discounts + High Honest Score)</h2>
        <button class="btn" data-hsort="discount">See biggest discounts →</button>
      </div>
      <div class="deal-strip">${deals.map(r => card(r, NEUTRAL)).join('')}</div>
    ` : ''}

    <div class="section-head">
      <h2>${HOME.cat === 'all' ? (HOME.q ? `Search results for “${esc(HOME.q)}”` : 'Available Products') : esc(HOME.cat)}</h2>
      <small>Showing <b>${Math.min(shown.length, filtered.length)}</b> of <b>${filtered.length}</b> matching item${filtered.length === 1 ? '' : 's'}</small>
    </div>

    <div class="card store-toolbar">
      <input id="homeFilterInput" value="${esc(HOME.q)}" placeholder="Filter products, specs, brands...">
      <select id="homePrice">
        <option value="all" ${HOME.priceBand==='all'?'selected':''}>All prices (₹)</option>
        <option value="u1k" ${HOME.priceBand==='u1k'?'selected':''}>Under ₹1,000</option>
        <option value="1k5k" ${HOME.priceBand==='1k5k'?'selected':''}>₹1,000 – ₹5,000</option>
        <option value="5k25k" ${HOME.priceBand==='5k25k'?'selected':''}>₹5,000 – ₹25,000</option>
        <option value="25k60k" ${HOME.priceBand==='25k60k'?'selected':''}>₹25,000 – ₹60,000</option>
        <option value="60k+" ${HOME.priceBand==='60k+'?'selected':''}>₹60,000 & above</option>
      </select>
      <select id="homeSort">
        <option value="featured" ${HOME.sort==='featured'?'selected':''}>Sort: Honest Score</option>
        <option value="priceLow" ${HOME.sort==='priceLow'?'selected':''}>Price: Low to High</option>
        <option value="priceHigh" ${HOME.sort==='priceHigh'?'selected':''}>Price: High to Low</option>
        <option value="rating" ${HOME.sort==='rating'?'selected':''}>Highest Rated</option>
        <option value="discount" ${HOME.sort==='discount'?'selected':''}>Biggest Discount</option>
        <option value="popular" ${HOME.sort==='popular'?'selected':''}>Most Popular</option>
      </select>
      <label class="check"><input type="checkbox" id="homeGem" ${HOME.gemOnly?'checked':''}> Hidden Gems</label>
      ${(HOME.q || HOME.cat !== 'all' || HOME.priceBand !== 'all' || HOME.gemOnly) ? `<button class="btn" id="homeClear">Clear</button>` : ''}
    </div>

    <div class="home-grid" id="homeProductGrid">
      ${shown.length ? shown.map(r => card(r, NEUTRAL)).join('') : empty('🔎', 'No products matched “' + esc(HOME.q) + '”', 'Try a shorter word, a different category, or run a smart specification search in Discover.')}
    </div>

    ${filtered.length > shown.length ? `
      <div class="load-more-wrap">
        <button class="btn primary big" id="homeLoadMore">Load more products (${filtered.length - shown.length} remaining)</button>
        <button class="btn" id="homeShowAll">Show all ${filtered.length}</button>
      </div>
    ` : ''}

    <div class="card" style="margin-top:24px;display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;background:#f8fafc">
      <div>
        <h2 style="margin:0 0 4px">Need a specific budget & spec check?</h2>
        <p style="margin:0;color:var(--mute);font-size:.9rem">Use <b>Discover</b> to match exact specifications (like 16 GB RAM, 5G, AMOLED, cotton, 1 year warranty) against your ₹ budget, or compare popularity vs honest ranking in <b>Compare</b>.</p>
      </div>
      <div class="row" style="margin:0">
        <button class="btn primary" data-go="discover">Smart Search →</button>
        <button class="btn" data-go="compare">Compare Rankings</button>
      </div>
    </div>
  `;

  const ovRefresh = (preserve = true) => renderPrefsFor({
    nameSel: '#ovName', brandSel: '#ovBrandChips', specSel: '#ovDynSpecs',
    detSel: '#ovDetectedCat', bhSel: '#ovBrandHint', shSel: '#ovSpecHint', preserve
  });
  ovRefresh(false);

  let ovTimer = null;
  $('#ovName').addEventListener('input', () => {
    clearTimeout(ovTimer);
    ovTimer = setTimeout(() => ovRefresh(true), 120);
  });

  $$('[data-ovpick]').forEach(btn => {
    btn.addEventListener('click', () => {
      $('#ovName').value = btn.dataset.ovpick;
      ovRefresh(false);
      $('#ovBudget').focus();
    });
  });

  const resetOv = () => {
    $('#ovForm').reset();
    $('#ovMsg').textContent = '';
    ovRefresh(false);
    toast('Preferences reset');
  };
  $('#ovReset').onclick = resetOv;
  $('#ovReset2').onclick = resetOv;

  $('#ovForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('#ovName').value.trim();
    const budgetRaw = $('#ovBudget').value.trim();
    const budget = Number(budgetRaw);
    const rateEl = $('input[name="ovRate"]:checked');
    const m = $('#ovMsg');

    if (!name){
      m.textContent = 'Please enter the product name you are looking for.';
      $('#ovName').focus();
      return;
    }
    if (!budgetRaw || isNaN(budget) || budget <= 0){
      m.textContent = 'Please enter a valid maximum budget in ₹ (greater than 0).';
      $('#ovBudget').focus();
      return;
    }
    if (!rateEl){
      m.textContent = 'Please select your preferred minimum customer rating (1 to 5 stars).';
      return;
    }
    m.textContent = '';

    const brands = $$('#ovBrandChips input:checked').map(x => x.value);
    const specs = $$('#ovDynSpecs input:checked').map(x => x.value);
    const confidence = $('#ovConfidence').value;
    const quality = $('#ovQuality').value;
    const valuePriority = $('#ovValue').value;
    const minRate = +rateEl.value;

    const ctx = detectSearchContext(name);
    S.prefs = {
      cat: ctx.cat !== 'default' ? 'Product' : 'all',
      query: name,
      budget,
      range: 'any',
      features: [],
      quals: [],
      priority: valuePriority === 'lowest' ? 'price' : 'honest'
    };
    store.set('prefs', S.prefs);

    runSearch({
      name,
      budget,
      minRate,
      brands,
      confidence,
      quality,
      valuePriority,
      specs,
      reqSpecs: false,
      over: false,
      includeOnline: $('#ovOnline').checked
    });
    go('recommendations');
  });

  $('#homeFilterInput').addEventListener('change', e => { HOME.q = e.target.value.trim(); HOME.shown = 24; renderOverview(); });
  $('#homePrice').addEventListener('change', e => { HOME.priceBand = e.target.value; HOME.shown = 24; renderOverview(); });
  $('#homeSort').addEventListener('change', e => { HOME.sort = e.target.value; HOME.shown = 24; renderOverview(); });
  $('#homeGem').addEventListener('change', e => { HOME.gemOnly = e.target.checked; HOME.shown = 24; renderOverview(); });
  const clr = $('#homeClear');
  if (clr) clr.onclick = () => { Object.assign(HOME, {q:'', cat:'all', priceBand:'all', sort:'featured', gemOnly:false, shown:16}); renderOverview(); };
  const lm = $('#homeLoadMore');
  if (lm) lm.onclick = () => { HOME.shown += 24; renderOverview(); };
  const sa = $('#homeShowAll');
  if (sa) sa.onclick = () => { HOME.shown = filtered.length; renderOverview(); };
}

/* ===== CART & ORDERS PAGE ===== */
function renderCart(){
  updateCartBadges();
  $$('[data-ctab]').forEach(t => t.classList.toggle('on', t.dataset.ctab === S.ctab));
  $('#cartView').hidden = S.ctab !== 'cart';
  $('#ordersView').hidden = S.ctab !== 'orders';

  if (S.ctab === 'cart'){
    if (!S.cart.length){
      $('#cartView').innerHTML = `<div class="card">${empty('🛒', 'Your cart is empty', 'Browse our products on the Home page or Discover to add items to your cart.')}<p style="text-align:center"><button class="btn primary big" data-go="overview">Start Shopping</button></p></div>`;
      return;
    }
    const t = calcTotals(S.cart, S.coupon);
    const itemsHtml = S.cart.map(c => {
      const grad = CAT_GRAD[c.subcat] || '#e2e8f0,#cbd5e1';
      const lineTotal = c.price * c.qty;
      const lineMrp = Math.max(c.mrp || c.price, c.price) * c.qty;
      const disc = lineMrp > lineTotal ? Math.round((lineMrp - lineTotal) / lineMrp * 100) : 0;
      return `<div class="card cart-item">
        <div class="cart-thumb" style="background:linear-gradient(135deg,${grad})">${c.thumbnail ? `<img src="${esc(c.thumbnail)}" alt="${esc(c.name)}">` : c.emoji}</div>
        <div class="cart-info">
          <div class="brand-line"><span>${esc(c.brand || c.subcat)}</span><span>${esc(c.subcat)}</span></div>
          <h3>${esc(c.name)}</h3>
          <div class="price-block">
            <span class="price-now">${inr(c.price)}</span>
            ${c.unit ? `<span class="price-unit">${esc(c.unit)}</span>` : ''}
            ${c.mrp > c.price ? `<span class="price-mrp">${inr(c.mrp)}</span><span class="price-off">${disc}% off</span>` : ''}
          </div>
          <div class="delivery-note">🚚 ${esc(c.delivery || 'Free delivery above ₹499')}</div>
          <div class="cart-controls">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <div class="qty-box">
                <button data-cart-act="dec" data-key="${esc(c.key)}" aria-label="Decrease quantity">−</button>
                <span>${c.qty}</span>
                <button data-cart-act="inc" data-key="${esc(c.key)}" aria-label="Increase quantity">+</button>
              </div>
              <button class="btn" style="padding:6px 10px;font-size:.78rem" data-cart-act="rm" data-key="${esc(c.key)}">Remove</button>
              ${c.source === 'local' ? `<button class="btn" style="padding:6px 10px;font-size:.78rem" data-act="open" data-id="${c.id}">View item</button>` : ''}
            </div>
            <div class="cart-line-total">
              ${inr(lineTotal)}
              ${lineMrp > lineTotal ? `<div style="font-size:.75rem;color:#94a3b8;text-decoration:line-through;font-weight:500">${inr(lineMrp)}</div>` : ''}
            </div>
          </div>
        </div>
      </div>`;
    }).join('');

    $('#cartView').innerHTML = `
      <div class="cart-layout">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
            <span style="color:var(--mute);font-size:.9rem"><b>${cartCount()}</b> item${cartCount()===1?'':'s'} in your cart</span>
            <button class="btn" id="clearCartBtn" style="color:var(--red)">Clear Cart</button>
          </div>
          <div class="cart-list">${itemsHtml}</div>
        </div>
        <div class="card summary-card">
          <h2>Price Details</h2>
          <div class="sum-row"><span>Price (${cartCount()} item${cartCount()===1?'':'s'} MRP)</span><span>${inr(t.mrpTotal)}</span></div>
          ${t.mrpDiscount > 0 ? `<div class="sum-row"><span>Discount on MRP</span><span style="color:#059669;font-weight:700">−${inr(t.mrpDiscount)}</span></div>` : ''}
          ${t.couponDiscount > 0 ? `<div class="sum-row"><span>Coupon (${esc(t.couponCode)}) <button data-cart-act="rmCoupon" style="border:0;background:none;color:var(--red);cursor:pointer;font-size:.75rem">✕</button></span><span style="color:#059669;font-weight:700">−${inr(t.couponDiscount)}</span></div>` : ''}
          <div class="sum-row"><span>Delivery Charges</span><span>${t.delivery === 0 ? '<b style="color:#059669">FREE</b>' : inr(t.delivery)}</span></div>
          <div class="sum-row total"><span>Total Amount</span><span>${inr(t.grandTotal)}</span></div>
          ${t.totalSavings > 0 ? `<div class="sum-save">🎉 You will save ${inr(t.totalSavings)} on this order!</div>` : ''}
          ${t.delivery > 0 ? `<p class="coupon-hint">Add <b>${inr(499 - Math.max(0, t.sub - t.couponDiscount))}</b> more for FREE delivery!</p>` : ''}
          <div class="coupon-row">
            <input id="couponInput" value="${esc(S.coupon)}" placeholder="Promo code">
            <button class="btn" id="applyCouponBtn">Apply</button>
          </div>
          <p class="coupon-hint">Try: <b>HONEST10</b> (10% off) or <b>SAVE500</b> (₹500 off on ₹2,500+)</p>
          <button class="btn primary big" id="checkoutBtn" style="width:100%;margin-top:8px">Proceed to Checkout →</button>
          <button class="btn" style="width:100%;margin-top:8px" data-go="overview">← Continue Shopping</button>
        </div>
      </div>`;
    $('#clearCartBtn').onclick = clearCart;
    $('#checkoutBtn').onclick = () => openCheckout(S.cart, 'cart', S.coupon);
    $('#applyCouponBtn').onclick = () => {
      const code = $('#couponInput').value.trim().toUpperCase();
      if (!code){ S.coupon = ''; store.set('coupon', ''); renderCart(); return; }
      const cp = COUPONS[code];
      if (!cp) return toast('Invalid coupon code. Try HONEST10 or SAVE500.');
      if (cp.calc(cartSubtotal()) <= 0) return toast(`Add items worth at least ${inr(cp.min)} to use ${code}.`);
      S.coupon = code;
      store.set('coupon', code);
      toast(`Coupon ${code} applied!`);
      renderCart();
    };
  } else {
    if (!S.orders.length){
      $('#ordersView').innerHTML = `<div class="card">${empty('📦', 'No orders placed yet', 'Click Buy Now on any product or checkout from your cart to see your orders here.')}<p style="text-align:center"><button class="btn primary" data-go="overview">Browse Products</button></p></div>`;
      return;
    }
    $('#ordersView').innerHTML = S.orders.map(o => `
      <div class="card order-card">
        <div class="order-head">
          <div><b>Order #${esc(o.id)}</b> · <span style="color:var(--mute);font-size:.84rem">${esc(o.at)}</span></div>
          <div><span class="tag strong">${esc(o.status)}</span> <b>${inr(o.totals.grandTotal)}</b></div>
        </div>
        <div class="order-items">
          ${o.items.map(it => `<div class="order-item-row"><span>${it.emoji || '📦'} ${esc(it.name)} × ${it.qty}</span><b>${inr(it.price * it.qty)}</b></div>`).join('')}
        </div>
        <div style="margin-top:10px;padding-top:8px;border-top:1px dashed var(--line);font-size:.82rem;color:var(--mute);display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px">
          <span>📍 ${esc(o.address)}</span>
          <span>💳 ${esc(o.payment)} · ETA: <b>${esc(o.eta)}</b></span>
        </div>
      </div>`).join('');
  }
}

/* ===== RECOMMENDATIONS, COMPARE, SAVED, HOW, FEEDBACK ===== */
function renderRecsSample(){
  const p = activePrefs(), all = generateRecommendations(p);
  $('#recSummary').textContent = hasPrefs(p) ? 'Ranked for your requirements in ₹ INR. Change them in Discover.' : 'Showing all items with neutral relevance. Use Discover to personalise by budget and specifications.';
  const q = $('#rSearch').value.toLowerCase(), cat = $('#rCat').value, ev = $('#rEv').value, sort = $('#rSort').value, gem = $('#rGem').checked;
  let l = all.filter(r => (cat === 'all' || r.item.cat === cat) && (ev === 'all' || r.ev === ev) && (!gem || r.gem) && (!q || itemFullText(r.item).includes(q)));
  l.sort(sort === 'price' ? (a,b) => a.item.price - b.item.price : sort === 'priceDesc' ? (a,b) => b.item.price - a.item.price : sort === 'relevance' ? (a,b) => b.R - a.R || b.H - a.H : (a,b) => b.H - a.H);
  $('#recGrid').innerHTML = l.length ? l.map(r => card(r, p, {showWhy: hasPrefs(p)})).join('') : empty('🫥', 'No matching items', 'Clear a filter or search term to see more results.');
}

function renderBias(){
  const p = S.demo || !hasPrefs(S.prefs) ? DEMO : S.prefs;
  const pr = generatePopularityRanking(p), hr = generateHonestRanking(p);
  const pRank = id => pr.findIndex(r => r.item.id === id) + 1;
  const hRank = id => hr.findIndex(r => r.item.id === id) + 1;
  const lesser = hr.slice(0, 5).filter(r => r.item.n <= 15).sort((a,b) => (pRank(b.item.id) - hRank(b.item.id)) - (pRank(a.item.id) - hRank(a.item.id)))[0];
  const famous = pr.find(r => r.item.n >= 500);
  let story = '<div class="notice">For this search, no lesser-known item reaches the honest top 5. Try the demo scenario.</div>';
  if (lesser && famous && hRank(lesser.item.id) < hRank(famous.item.id)){
    const a = lesser, b = famous;
    story = `<div class="good"><b>${esc(a.item.name)}</b> (${a.item.n} ratings) ranks #${hRank(a.item.id)} honestly but #${pRank(a.item.id)} by popularity. <b>${esc(b.item.name)}</b> (${b.item.n.toLocaleString('en-IN')} ratings) is #${pRank(b.item.id)} by popularity but #${hRank(b.item.id)} honestly.<br>Why: relevance ${a.R} vs ${b.R}, value ${a.V} vs ${b.V}, quality ${a.Q} vs ${b.Q}, confidence ${a.C} vs ${b.C}.</div>`;
  }
  $('#tabBias').innerHTML = `<p class="lead">Scenario: ${p === DEMO ? 'demo search “headphones”, budget ₹8,000' : 'your latest Discover search'}. Same dataset, two ranking methods, computed live. <button class="btn" id="demoBtn">${p === DEMO && hasPrefs(S.prefs) && !S.demo ? 'Use demo' : S.demo ? 'Use my search' : 'Demo scenario active'}</button></p>${story}
  <div class="two"><div class="card"><h2>A. Popularity ranking</h2><p class="lead">Rating × log(rating count)</p>${rankList(pr, r => pop(r.item).toFixed(1))}</div>
  <div class="card"><h2>B. Honest ranking</h2><p class="lead">Relevance, quality, value, confidence</p>${rankList(hr, r => r.H)}</div></div>
  <div class="card bars"><h2>Top 6 honest scores</h2>${hr.slice(0,6).map(r => bar(r.item.name.slice(0,20), r.H)).join('')}<h2 style="margin-top:14px">Top 6 popularity scores</h2>${pr.slice(0,6).map(r => bar(r.item.name.slice(0,20), r1(pop(r.item)*10), 'pop')).join('')}</div>`;
  const b = $('#demoBtn');
  if (b) b.onclick = () => { S.demo = !S.demo; renderBias(); };
}

function renderCompareItems(){
  const p = activePrefs(), rs = S.cmp.map(id => byId(id)).filter(Boolean).map(i => scoreItem(i, p));
  const opts = ITEMS.filter(i => !S.cmp.includes(i.id)).map(i => `<option value="${i.id}">${esc(i.name)} (${inr(i.price)})</option>`).join('');
  let h = `<div class="card toolbar"><select id="cmpAdd"><option value="">Add an item…</option>${opts}</select><button class="btn primary" id="cmpBtn">Add</button><button class="btn" id="cmpClear">Clear all</button></div>`;
  if (rs.length < 2) h += empty('⚖️', 'Pick at least two items', 'Add items here, or press Compare on any product card.');
  else {
    const best = (f, hi=true) => { const v = rs.map(f), tgt = hi ? Math.max(...v) : Math.min(...v); return v.map(x => x === tgt ? 'best' : ''); };
    const row = (l, f, hi=true, fmt=x=>x) => { const c = best(f, hi); return `<tr><th>${l}</th>${rs.map((r,k) => `<td class="${c[k]}">${fmt(f(r))}</td>`).join('')}</tr>`; };
    const w = [...rs].sort((a,b) => b.H - a.H)[0];
    const hiRated = [...rs].filter(r => r.item.n).sort((a,b) => b.item.rating - a.item.rating)[0];
    h += `<div class="good"><b>Best honest match: ${esc(w.item.name)}</b> (score ${w.H}, ${inr(w.item.price)}).${hiRated && hiRated !== w ? ` It beats the higher-rated ${esc(hiRated.item.name)} (★${hiRated.item.rating}, ${hiRated.item.n} ratings) because rating alone does not decide the score.` : ''}</div>
    <div class="card overflow"><table><tr><th></th>${rs.map(r => `<th>${r.item.emoji} ${esc(r.item.name)}</th>`).join('')}</tr>
    ${row('Selling Price (₹)', r => r.item.price, false, inr)}
    ${row('MRP (₹)', r => r.item.mrp || r.item.price, false, inr)}
    ${row('Discount', r => r.item.discount || 0, true, x => x + '%')}
    <tr><th>Brand</th>${rs.map(r => `<td>${esc(r.item.brand || '—')}</td>`).join('')}</tr>
    <tr><th>Key Specs</th>${rs.map(r => `<td>${topSpecs(r.item).map(esc).join('<br>') || '—'}</td>`).join('')}</tr>
    ${row('Quality score', r => r.Q)}
    ${row('Avg rating (simulated)', r => r.item.rating || 0, true, x => x || 'None')}
    ${row('Rating count', r => r.item.n, true, x => x.toLocaleString('en-IN'))}
    ${row('Relevance', r => r.R)}${row('Value', r => r.V)}${row('Confidence', r => r.C)}${row('Honest score', r => r.H)}
    <tr><th>Evidence</th>${rs.map(r => `<td>${r.ev}</td>`).join('')}</tr>
    <tr><th>Action</th>${rs.map(r => `<td><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn-cart" style="padding:6px 10px" data-act="addCart" data-id="${r.item.id}">Add to Cart</button><button class="btn-buy" style="padding:6px 10px" data-act="buyNow" data-id="${r.item.id}">Buy Now</button><button class="btn" data-act="cmp" data-id="${r.item.id}">Remove</button></div></td>`).join('')}</tr></table></div>`;
  }
  $('#tabItems').innerHTML = h;
  $('#cmpBtn').onclick = () => { const v = +$('#cmpAdd').value; if (!v) return toast('Choose an item first'); compareItems(v); };
  $('#cmpClear').onclick = () => { S.cmp = []; store.set('cmp', S.cmp); refresh(); };
}

function renderSavedSample(){
  const p = activePrefs(), l = S.saved.map(id => byId(id)).filter(Boolean).map(i => scoreItem(i, p));
  detectHiddenGems(l, hasPrefs(p));
  $('#savedGrid').innerHTML = l.length ? l.map(r => card(r, p)).join('') : empty('🔖', 'No saved items yet', 'Press Save on any product card to keep it here.');
}

function renderHow(){
  const st = ['You enter product, specs & ₹ budget','The system searches 130+ local items (+ optional online catalog)','Relevance and quality are calculated','Few-rating items are judged on specs & price','Confidence is calculated separately','Items are ranked honestly by usefulness','Add to Cart, Compare or Buy Now transparently'];
  $('#how').innerHTML = `<h1>How it works</h1><div class="steps">${st.map(s => `<div class="card step"><b>${s}</b></div>`).join('')}</div>
  <div class="formula">Honest score = 40% Relevance + 25% Quality + 20% Value + 15% Confidence</div>
  <div class="two"><div class="card"><h2>Components (each 0 to 100)</h2><p><b>Relevance:</b> match against your search words, category, features and required specifications, plus feedback learning (±10).</p><p><b>Quality:</b> spec quality, verified attributes and a shrunk rating pulled toward 3.5 using 10 pseudo-ratings, so 3 perfect ratings never equal 3,000 solid ones.</p><p><b>Value:</b> budget and price-range fit in ₹, plus quality relative to the category median price and discount value.</p><p><b>Confidence:</b> completeness of info (60%), rating count capped at 30 (25%), verified specs (15%).</p></div>
  <div class="card"><h2>Evidence labels</h2><p><span class="tag strong">Strong Evidence</span> 50+ ratings</p><p><span class="tag moderate">Moderate Evidence</span> 10 to 49 ratings</p><p><span class="tag warn">Limited Evidence</span> 1 to 9 ratings</p><p><span class="tag warn">No Rating Data</span> 0 ratings, scored from specs & price</p><h2>Currency & Pricing</h2><p>All prices are displayed in <b>Indian Rupees (₹)</b> formatted with Indian numbering (lakhs/thousands). Optional DummyJSON online products are automatically converted using ₹${USD_TO_INR}/USD.</p><p class="lead">Ratings in this prototype are simulated sample data.</p></div></div>`;
}

function renderFeedback(){
  const w = tagWeights(), ws = Object.entries(w).filter(x => x[1]).sort((a,b) => b[1] - a[1]);
  $('#fbBody').innerHTML = `<div class="two"><div class="card"><h2>What the system has learned</h2>${ws.length ? ws.map(([t,v]) => `<span class="tag ${v>0?'gem':'warn'}">${t} ${v>0?'+':''}${v}</span>`).join('') : '<p class="lead">No feedback yet. Open any item and rate it.</p>'}<p class="lead">Each “helpful” or “matches” adds 1 to the item’s feature tags; negative votes subtract 1. Relevance shifts by up to ±10 points.</p></div>
  <div class="card"><h2>Feedback history (${S.fb.length})</h2>${S.fb.length ? `<ul>${S.fb.slice(0,15).map(f => `<li>${esc((byId(f.id)||{}).name || 'Item')}: <b>${f.type}</b> <small>${f.at}</small></li>`).join('')}</ul><button class="btn" id="fbClear">Clear feedback</button>` : '<p class="lead">Nothing submitted yet.</p>'}</div></div>`;
  const b = $('#fbClear');
  if (b) b.onclick = () => { S.fb = []; store.set('fb', S.fb); refresh(); toast('Feedback cleared'); };
}

function openModal(id){
  const item = byId(id);
  if (!item) return;
  const p = activePrefs(), r = scoreItem(item, p);
  detectHiddenGems([r], hasPrefs(p));
  const i = r.item, re = ratingEvidence(i), n = notice(r);
  const ck = cartKeyLocal(i.id), cObj = S.cart.find(x => x.key === ck);
  const specRows = i.specs ? Object.entries(i.specs) : [];
  $('#modalBox').innerHTML = `
    <div class="row" style="justify-content:space-between;align-items:flex-start">
      <div>
        <div style="margin-bottom:4px"><span class="tag">${esc(i.subcat || i.cat)}</span>${i.brand ? `<span class="tag">${esc(i.brand)}</span>` : ''}${r.gem ? '<span class="tag gem">💎 Hidden Gem</span>' : ''}<span class="tag ${evClass(r.ev)}">${r.ev}</span></div>
        <h2 style="margin:0">${i.emoji} ${esc(i.name)}</h2>
      </div>
      <button class="btn" data-act="close">Close ✕</button>
    </div>
    <div class="price-block" style="margin:10px 0">
      <span class="price-now" style="font-size:1.5rem">${inr(i.price)}</span>
      ${i.unit ? `<span class="price-unit">${esc(i.unit)}</span>` : ''}
      ${i.mrp > i.price ? `<span class="price-mrp" style="font-size:1rem">${inr(i.mrp)}</span><span class="price-off" style="font-size:.9rem">${i.discount}% OFF (Save ${inr(i.mrp - i.price)})</span>` : ''}
    </div>
    <p style="margin:4px 0;color:var(--mute)">${i.n ? `★ ${i.rating} from ${i.n.toLocaleString('en-IN')} simulated ratings` : 'No ratings yet'} · 🚚 ${esc(i.delivery)} · ↩ ${esc(i.returns)}</p>
    <p>${esc(i.desc)}</p>
    <div class="row" style="margin:10px 0 14px">
      <button class="btn-cart ${cObj ? 'incart' : ''}" style="padding:10px 18px;font-size:.92rem" data-act="addCart" data-id="${i.id}" data-cart-key="${ck}">${cObj ? `In Cart (${cObj.qty}) +` : '🛒 Add to Cart'}</button>
      <button class="btn-buy" style="padding:10px 22px;font-size:.92rem" data-act="buyNow" data-id="${i.id}">⚡ Buy Now · ${inr(i.price)}</button>
      <button class="btn ${S.saved.includes(id)?'on':''}" data-act="save" data-id="${id}">${S.saved.includes(id)?'Saved ✓':'♡ Save'}</button>
      <button class="btn ${S.cmp.includes(id)?'on':''}" data-act="cmp" data-id="${id}">${S.cmp.includes(id)?'Comparing ✓':'⚖ Compare'}</button>
    </div>
    ${n ? `<div class="notice">${n}</div>` : ''}
    ${specRows.length ? `<h3>Specifications</h3><table class="spec-table">${specRows.map(([k,v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>` : ''}
    <div class="card bars"><h2>Honest Score Breakdown: ${r.H}/100</h2>
      ${bar('Relevance ×0.40', r.R)}${bar('Quality ×0.25', r.Q, 'q')}${bar('Value ×0.20', r.V, 'v')}${bar('Confidence ×0.15', r.C, 'c')}
      <p class="lead" style="margin:6px 0 0">${r.R}×.40 + ${r.Q}×.25 + ${r.V}×.20 + ${r.C}×.15 = ${r.H} · ${why(r, p)}</p>
    </div>
    <h3>Was this recommendation useful?</h3>
    <div class="fb">${['Helpful','Not helpful','Matches my needs','Does not match my needs'].map(t => `<button class="btn" data-act="fb" data-id="${id}" data-t="${t}">${t}</button>`).join('')}</div>`;
  $('#modal').hidden = false;
}

/* ===== SMART PRODUCT SEARCH (LOCAL 130+ INR CATALOGUE + OPTIONAL DUMMYJSON CONVERTED TO ₹) ===== */
const API = 'https://dummyjson.com/products';
const LIVE = { on:false, all:null, loading:false, err:'', shown:16, sort:'best', brand:'all', min:'', max:'', rate:0, spec:'any', pf:null, relTotal:0, hidden:0, used:'', onlineAdded:0, unavailableKeys:[], prevTopName:'', noRatingsMode:false };
let CATALOG = null;
const getSL = () => store.get('savedLive', []);

async function fetchJ(u){
  const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
  try {
    const r = await fetch(u, {signal:c.signal});
    if (!r.ok) throw new Error('Server returned status ' + r.status);
    return await r.json();
  } catch(e) {
    throw new Error(e.name === 'AbortError' ? 'The online request timed out' : e.message);
  } finally { clearTimeout(t); }
}

async function loadCatalog(){
  if (CATALOG) return CATALOG;
  const all = await fetchJ(API + '?limit=0');
  if (!all.products || !all.products.length) throw new Error('Online catalogue returned empty');
  const converted = all.products.map(p => {
    const price = toINR(p.price);
    const mrp = p.discountPercentage > 0 ? Math.round(price / (1 - p.discountPercentage / 100) / 10) * 10 : price;
    return { ...p, usdPrice: p.price, price, mrp: Math.max(mrp, price), source: 'live' };
  });
  return CATALOG = { items: converted };
}

const sing = w => w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
const toks = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).map(sing);
function lev(a, b){
  const d = [...Array(a.length + 1)].map((_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i-1][j]+1, d[i][j-1]+1, d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
  return d[a.length][b.length];
}

const ACC_WORDS = /\b(bag|bags|sleeve|sleeves|case|cases|cover|covers|charger|chargers|cable|cables|adapter|adapters|stand|stands|rack|racks|holder|holders|protector|protectors|screen guard|tempered glass|strap|straps|band|bands|stylus|dock|mount|remote|polish|cleaner|keycap|keycaps|wrist rest|tripod|tripods|power bank|powerbank)\b/i;
const ACC = ACC_WORDS;

const INTENT_RULES = [
  { id:'laptop', label:'laptops', queryTerms:['laptop','notebook','macbook','ultrabook','chromebook'], allowedCats:['laptops'] },
  { id:'smartphone', label:'smartphones', queryTerms:['smartphone','phone','mobile','iphone','android','cellphone'], allowedCats:['smartphones'] },
  { id:'headphones', label:'headphones', queryTerms:['headphone','earphone','earbud','airpod','headset','tws'], allowedCats:['audio'], titleMust:/\b(headphones?|earphones?|earbuds?|airpods?|headsets?|tws|buds)\b/i, titleExclude:/\b(speakers?)\b/i },
  { id:'speaker', label:'speakers', queryTerms:['speaker','bluetooth speaker'], allowedCats:['audio'], titleMust:/\b(speakers?)\b/i },
  { id:'shoes', label:'shoes', queryTerms:['shoe','sneaker','boot','sandal','clog','footwear','derby','running shoe'], allowedCats:['footwear & bags','mens-shoes','womens-shoes'], titleMust:/\b(shoes?|sneakers?|boots?|sandals?|clogs?|derby|footwear|mens-shoes|womens-shoes)\b/i, titleExclude:/\b(bags?|backpacks?|trek pack|trolley|suitcases?|luggage)\b/i },
  { id:'bag', label:'bags & luggage', queryTerms:['bag','backpack','rucksack','trolley','suitcase','luggage','laptop bag'], allowedCats:['footwear & bags'], titleMust:/\b(bag|backpack|trek pack|trolley|suitcase|luggage)\b/i },
  { id:'camera', label:'cameras', queryTerms:['camera','dslr','mirrorless','gopro','instax','vlogging camera'], allowedCats:['cameras & tech'], titleMust:/\b(camera|mirrorless|gopro|instax|alpha)\b/i },
  { id:'keyboard', label:'keyboards', queryTerms:['keyboard','mechanical keyboard'], allowedCats:['cameras & tech'], titleMust:/\b(keyboard)\b/i },
  { id:'mouse', label:'mice', queryTerms:['mouse','wireless mouse'], allowedCats:['cameras & tech'], titleMust:/\b(mouse)\b/i },
  { id:'monitor', label:'monitors', queryTerms:['monitor','4k monitor'], allowedCats:['cameras & tech'], titleMust:/\b(monitor)\b/i },
  { id:'fridge', label:'refrigerators', queryTerms:['fridge','refrigerator','double door fridge'], allowedCats:['tvs & appliances'], titleMust:/\b(fridge|refrigerator)\b/i },
  { id:'tv', label:'TVs', queryTerms:['tv','television','google tv','smart tv'], allowedCats:['tvs & appliances'], titleMust:/\b(tv|television|webos|bravia)\b/i },
  { id:'ac', label:'air conditioners', queryTerms:['ac','air conditioner','split ac'], allowedCats:['tvs & appliances'], titleMust:/\b(ac|air conditioner|split ac)\b/i },
  { id:'washing', label:'washing machines', queryTerms:['washing machine','washer'], allowedCats:['tvs & appliances'], titleMust:/\b(washing machine|washer)\b/i },
  { id:'tablet', label:'tablets', queryTerms:['tablet','ipad','galaxy tab'], allowedCats:['tablets & wearables','tablets'], titleMust:/\b(tablet|ipad|tab)\b/i },
  { id:'smartwatch', label:'smartwatches', queryTerms:['smartwatch','smart watch','watch','forerunner'], allowedCats:['tablets & wearables','mens-watches','womens-watches'], titleMust:/\b(watch|smartwatch|forerunner|watches)\b/i },
  { id:'sofa', label:'sofas', queryTerms:['sofa','couch','settee'], allowedCats:['furniture'], titleMust:/\b(sofa|couch|settee)\b/i },
  { id:'mattress', label:'mattresses', queryTerms:['mattress'], allowedCats:['furniture'], titleMust:/\b(mattress)\b/i },
  { id:'chair', label:'chairs', queryTerms:['chair','office chair'], allowedCats:['furniture'], titleMust:/\b(chair)\b/i },
  { id:'perfume', label:'perfumes', queryTerms:['perfume','fragrance','cologne','parfum'], allowedCats:['beauty & grooming','fragrances'], titleMust:/\b(perfume|eau de|fragrance|cologne|parfum)\b/i },
  { id:'skincare', label:'skincare products', queryTerms:['skincare','skin care','serum','cleanser','sunscreen','moisturizer'], allowedCats:['beauty & grooming','skin-care'], titleMust:/\b(serum|cleanser|sunscreen|moisturizer|face oil|hydro boost)\b/i },
  { id:'air_fryer', label:'air fryers', queryTerms:['air fryer'], allowedCats:['kitchen & dining'], titleMust:/\b(air fryer)\b/i },
  { id:'coffee', label:'coffee & brewers', queryTerms:['coffee','coffee maker','pour-over'], allowedCats:['kitchen & dining','groceries'], titleMust:/\b(coffee|pour-over)\b/i },
  { id:'protein', label:'protein supplements', queryTerms:['protein','whey','whey protein'], allowedCats:['sports & fitness'], titleMust:/\b(protein|whey)\b/i },
  { id:'console', label:'gaming consoles', queryTerms:['ps5','playstation','xbox','nintendo','switch','console'], allowedCats:['gaming, books & toys'], titleMust:/\b(playstation|ps5|xbox|nintendo|switch)\b/i }
];

const GROUPS = INTENT_RULES.map(r => ({ k: r.queryTerms, terms: r.queryTerms, cats: r.allowedCats, rule: r }));

function identifyIntent(query){
  const t = toks(query), j = t.join(' ');
  const userWantsAcc = ACC_WORDS.test(query);
  // Exact phrase match first, then token match, then close typo
  const rule = INTENT_RULES.find(r => r.queryTerms.some(k => j === k))
    || INTENT_RULES.find(r => r.queryTerms.some(k => (k.includes(' ') && j.includes(k)) || t.includes(k)))
    || INTENT_RULES.find(r => r.queryTerms.some(k => k.length >= 6 && lev(j, k) <= 2));
  return { rule: rule || null, userWantsAcc, tk: t };
}

function findGroup(q){
  const { rule } = identifyIntent(q);
  return rule ? { k: rule.queryTerms, terms: rule.queryTerms, cats: rule.allowedCats, rule } : null;
}

const has = (t, w) => new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(t);
const fuzzy = (t, w) => has(t, w) || (w.length >= 5 && t.includes(w)) || (w.length >= 5 && t.split(/\W+/).some(x => Math.abs(x.length - w.length) <= 1 && lev(x, w) <= 1));

function localToUnified(i){
  return {
    id: i.id,
    source: 'local',
    title: i.name,
    brand: i.brand || '',
    category: i.subcat || i.cat,
    price: i.price,
    mrp: i.mrp || i.price,
    discountPercentage: i.discount || 0,
    rating: i.rating,
    n: i.n,
    description: i.desc,
    thumbnail: '',
    emoji: i.emoji,
    tags: i.tags || [],
    specs: i.specs || {},
    warrantyInformation: i.warranty || (i.specs && i.specs.Warranty) || '1 year warranty',
    availabilityStatus: i.stock > 0 ? 'In Stock' : 'Out of Stock',
    returnPolicy: i.returns || '7 days replacement',
    shippingInformation: i.delivery || 'Free delivery above ₹499',
    unit: i.unit || '',
    fullText: itemFullText(i)
  };
}
function liveToUnified(p){
  const ft = [p.title, p.description, p.brand, p.category, (p.tags||[]).join(' '), p.warrantyInformation, p.shippingInformation, p.returnPolicy, p.availabilityStatus].join(' ').toLowerCase();
  return { ...p, source: 'live', n: (p.reviews || []).length || 12, fullText: ft };
}

function findLiveProduct(id){
  if (CATALOG){
    const hit = CATALOG.items.find(x => x.id == id);
    if (hit) return hit;
  }
  const s = getSL().find(x => x.id == id);
  if (s) return s;
  const r = LIVE.all && LIVE.all.find(x => x.p.source === 'live' && x.p.id == id);
  return r ? r.p : null;
}

function validateProductMatch(p, intent){
  const { rule, userWantsAcc, tk } = intent;
  const title = (p.title || '').toLowerCase();
  const pCat = (p.category || '').toLowerCase();
  const titleText = (title + ' ' + (p.brand || '') + ' ' + pCat).toLowerCase();
  const ft = p.fullText || titleText;

  // Stage 1: Category & Accessory Validation
  if (!userWantsAcc && ACC_WORDS.test(p.title)){
    // Exclude accessories (bags, chargers, stands, racks, covers, etc.) unless user explicitly asked for one
    const hasKeywordInText = tk.length && tk.some(w => has(ft, w));
    return { ok: false, stage1Fail: true, catMismatch: hasKeywordInText, reason: 'accessory' };
  }

  if (rule){
    if (!rule.allowedCats.includes(pCat)){
      const hasKeywordInText = tk.length && tk.some(w => has(ft, w));
      return { ok: false, stage1Fail: true, catMismatch: hasKeywordInText, reason: 'wrong_category' };
    }
    if (rule.titleMust && !rule.titleMust.test(p.title + ' ' + pCat)){
      const hasKeywordInText = tk.length && tk.some(w => has(ft, w));
      return { ok: false, stage1Fail: true, catMismatch: hasKeywordInText, reason: 'wrong_subtype' };
    }
    if (rule.titleExclude && rule.titleExclude.test(p.title)){
      return { ok: false, stage1Fail: true, catMismatch: true, reason: 'wrong_subtype' };
    }
    // Passed Stage 1 category validation!
    return { ok: true, stage1Fail: false, catMismatch: false, reason: '' };
  }

  // No specific category rule: require all tokens in title/brand/category/specs (never broad accessory matches)
  const matchedTitle = tk.every(w => fuzzy(titleText, w));
  const matchedFull = tk.every(w => fuzzy(ft, w));
  if (matchedTitle || matchedFull){
    return { ok: true, stage1Fail: false, catMismatch: false, reason: '' };
  }
  return { ok: false, stage1Fail: false, catMismatch: false, reason: 'no_match' };
}

function isRelevantUnified(p, tk, g){
  const intent = { rule: g && g.rule ? g.rule : null, userWantsAcc: g ? ACC_WORDS.test(g.terms.join(' ')) : false, tk };
  return validateProductMatch(p, intent).ok;
}

const CATEGORY_SPEC_SCHEMAS = {
  'Laptops': [
    { title:'RAM', options:[['4GB','4 gb'],['8GB','8 gb'],['16GB','16 gb'],['32GB','32 gb'],['64GB','64 gb']] },
    { title:'Storage', options:[['256GB','256 gb'],['512GB','512 gb'],['1TB','1 tb'],['2TB','2 tb']] },
    { title:'Processor', options:[['Intel Core i3','i3'],['Intel Core i5','i5'],['Intel Core i7','i7'],['Intel Core i9','i9'],['AMD Ryzen','ryzen'],['Apple M-Series','apple m3']] },
    { title:'Display', options:[['13-inch','13.6"'],['14-inch','14"'],['15.6-inch','15.6"'],['16-inch','16"']] },
    { title:'Usage', options:[['Student','student'],['Office','office'],['Gaming','gaming'],['Professional','pro']] }
  ],
  'Smartphones': [
    { title:'RAM', options:[['4GB','4 gb'],['6GB','6 gb'],['8GB','8 gb'],['12GB','12 gb'],['16GB','16 gb']] },
    { title:'Storage', options:[['64GB','64 gb'],['128GB','128 gb'],['256GB','256 gb'],['512GB','512 gb']] },
    { title:'Camera', options:[['Basic','32 mp'],['Good','50 mp'],['Excellent','200 mp|ois|computational']] },
    { title:'Battery', options:[['Standard','3349|3561|4492'],['Long-lasting','5000 mah|5100 mah|5500 mah']] },
    { title:'Network', options:[['5G','5g'],['4G','4g']] },
    { title:'Usage', options:[['Daily use','everyday|clean'],['Gaming','gaming|snapdragon 8|dimensity 7200'],['Photography','camera|ois|200 mp|64 mp']] }
  ],
  'Audio': [
    { title:'Type', options:[['Wireless','wireless|bluetooth'],['Wired','wired|type-c'],['Over-ear','over-ear'],['In-ear','in-ear|tws']] },
    { title:'Noise Cancellation', options:[['ANC','anc|noise cancell'],['Without ANC','!anc']] },
    { title:'Battery', options:[['Standard','12 hours|20 hours'],['Long-lasting','30 hours|40 hours|44 hrs|45 hrs|70 hours']] },
    { title:'Usage', options:[['Music','driver|ldac|stereo|sound'],['Gaming','low latency|aptx'],['Calls','mic|calling|enc']] }
  ],
  'Footwear & Bags': [
    { title:'Type', options:[['Sports','running|sport|bounce'],['Casual','sneaker|clog|streetwear'],['Formal','formal|derby|office'],['Trekking / Travel','trek|backpack|trolley|cabin']] },
    { title:'Material', options:[['Leather','leather|nubuck'],['Mesh / Knit','mesh|knit'],['Synthetic / Foam','croslite|ripstop|polypropylene']] },
    { title:'Usage', options:[['Daily wear','all-day|walking|casual'],['Sports','gym|bounce|running'],['Running','running|air max'],['Outdoor','outdoor|trek|trail']] }
  ],
  'Tablets & Wearables': [
    { title:'Type', options:[['Tablet','tablet|ipad|tab'],['Smartwatch','watch|smartwatch|forerunner']] },
    { title:'Display', options:[['AMOLED / OLED','amoled|oled'],['LCD / Liquid Retina','lcd|retina']] },
    { title:'Features', options:[['GPS','gps'],['Bluetooth Calling','calling'],['S Pen / Stylus','stylus|pencil'],['Water Resistant','ip68|5atm|wr50']] }
  ],
  'Cameras & Tech': [
    { title:'Type', options:[['Camera','camera|mirrorless|gopro|instax'],['Storage (SSD/HDD)','ssd|hdd|tb'],['Keyboard / Mouse','keyboard|mouse'],['Monitor / Router / Charger','monitor|router|charger|power bank']] },
    { title:'Key Features', options:[['4K UHD','4k'],['Wireless / Wi-Fi 6','wireless|bluetooth|wi-fi 6'],['Fast Charging / USB-C','65 w|22.5 w|usb 3.2']] }
  ],
  'TVs & Appliances': [
    { title:'Appliance Type', options:[['Smart TV','tv|google tv|webos'],['AC / Purifier','ac|air purifier'],['Washing Machine / Fridge','washing|fridge'],['Fan / Heater / Vacuum','fan|heater|vacuum|microwave|water purifier']] },
    { title:'Energy & Tech', options:[['5 Star Energy','5 star'],['Inverter / BLDC','inverter|bldc'],['HEPA / RO','hepa|ro']] }
  ],
  'Kitchen & Dining': [
    { title:'Type', options:[['Coffee / Kettle','coffee|kettle|pour-over'],['Air Fryer / Mixer / Cooker','air fryer|mixer|cooker'],['Tiffin / Flask / Cookware','lunch|flask|tawa|dinner']] },
    { title:'Material', options:[['Stainless Steel','stainless steel'],['Glass / Ceramic','glass|stoneware'],['Non-Stick','non-stick']] }
  ],
  'Furniture': [
    { title:'Type', options:[['Sofa / Table','sofa|coffee table'],['Bed / Mattress','bed|mattress'],['Chair / Desk / Shelf','chair|desk|bookshelf|shoe rack|lamp']] },
    { title:'Material', options:[['Solid Wood / Bamboo','sheesham|solid wood|bamboo'],['Mesh / Fabric','mesh|fabric'],['Engineered Wood','engineered wood|particle board']] }
  ],
  'Fashion': [
    { title:'Apparel Type', options:[['Shirts / Polos / Hoodies','shirt|polo|hoodie'],['Jeans / Chinos','jeans|chino'],['Kurta / Saree / Ethnic','kurta|saree|anarkali'],['Jackets / Blazers','jacket|blazer']] },
    { title:'Fabric', options:[['100% Cotton / Khadi','cotton|khadi'],['Denim','denim'],['Silk / Wool Blend','silk|wool']] }
  ],
  'Beauty & Grooming': [
    { title:'Product Type', options:[['Skincare (Serum/Cleanser/SPF)','serum|cleanser|sunscreen|moisturizer|face oil'],['Perfume / Fragrance','perfume|eau de'],['Trimmer / Dryer','trimmer|hair dryer']] },
    { title:'Highlight', options:[['Fragrance-Free','fragrance: free|free'],['SPF 50+','spf 50'],['Paraben-Free / Eco','paraben|eco']] }
  ],
  'Sports & Fitness': [
    { title:'Category', options:[['Badminton / Cricket / Football','badminton|cricket|football'],['Gym / Yoga / Protein','dumbbell|yoga|whey|protein|jump rope'],['Bicycle / Camping','bicycle|tent']] },
    { title:'Usage', options:[['Outdoor','outdoor'],['Home Gym / Cardio','home-gym|yoga|hiit|protein']] }
  ],
  'Gaming, Books & Toys': [
    { title:'Type', options:[['Gaming Console / Controller','playstation|ps5|nintendo|xbox'],['Books / Kindle','kindle|paperback'],['Toys / Chess / Drawing','lego|chess|wacom']] },
    { title:'Mode', options:[['Portable / Handheld','portable|handheld'],['Family / Kids','family|4–99']] }
  ],
  'Groceries': [
    { title:'Item Type', options:[['Staples (Rice / Atta / Oil)','rice|atta|oil'],['Tea / Coffee','tea|coffee'],['Almonds / Honey / Peanut Butter / Chocolate','almond|honey|peanut butter|chocolate']] },
    { title:'Preference', options:[['Raw / Organic / Zero Sugar','raw|organic|zero added sugar'],['Family Pack','family|5 kg|10 kg|5 litres']] }
  ],
  'default': [
    { title:'Key Qualities', options:[['Portable','portable'],['Durable','durable'],['Eco-friendly','eco'],['Quiet','quiet'],['Premium','premium'],['Outdoor','outdoor']] },
    { title:'Warranty & Support', options:[['1+ Year Warranty','1 year|2 year|3 year|5 year'],['2+ Year Warranty','2 year|3 year|5 year'],['On-site / Support','onsite|support']] }
  ]
};

function matchesSpecToken(p, specPattern){
  const ft = p.fullText || '';
  if (specPattern.startsWith('!')){
    const neg = specPattern.slice(1).trim();
    return !ft.includes(neg);
  }
  const alts = specPattern.split('|').map(s => s.trim().toLowerCase());
  return alts.some(alt => {
    const words = alt.split(/\s+/).filter(Boolean);
    return words.every(w => ft.includes(w) || has(ft, w));
  });
}

function detectSearchContext(query){
  const q = (query || '').trim();
  const intent = q ? identifyIntent(q) : null;
  const localPool = ITEMS.map(localToUnified);
  const matched = q ? localPool.filter(p => validateProductMatch(p, intent).ok) : localPool;

  // Determine dominant product category
  let cat = 'default';
  if (intent && intent.rule && intent.rule.allowedCats.length){
    const hit = PRODUCT_CATEGORIES.find(c => intent.rule.allowedCats.includes(c.toLowerCase()));
    if (hit) cat = hit;
  }
  if (cat === 'default' && q && matched.length){
    const counts = {};
    matched.forEach(p => { if (p.category) counts[p.category] = (counts[p.category] || 0) + 1; });
    const top = Object.entries(counts).sort((a,b) => b[1] - a[1])[0];
    if (top && CATEGORY_SPEC_SCHEMAS[top[0]]) cat = top[0];
  }

  // Relevant brands from matched items (or category items if no direct match)
  let brandSource = matched.filter(p => p.brand);
  if (!brandSource.length && cat !== 'default'){
    brandSource = localPool.filter(p => p.category === cat && p.brand);
  }
  if (!brandSource.length) brandSource = localPool.filter(p => p.brand);

  const brandCounts = {};
  brandSource.forEach(p => { brandCounts[p.brand] = (brandCounts[p.brand] || 0) + 1; });
  const brands = Object.keys(brandCounts).sort((a,b) => brandCounts[b] - brandCounts[a] || a.localeCompare(b));

  return { cat, brands: q ? brands : brands.slice(0, 14), matchCount: matched.length };
}

function renderPrefsFor({ nameSel, brandSel, specSel, detSel, bhSel, shSel, preserve = true }){
  const q = ($(nameSel) && $(nameSel).value || '').trim();
  const prevBrands = preserve ? new Set($$(brandSel + ' input:checked').map(x => x.value)) : new Set();
  const prevSpecs = preserve ? new Set($$(specSel + ' input:checked').map(x => x.value)) : new Set();
  const ctx = detectSearchContext(q);

  const detEl = $(detSel);
  if (detEl){
    detEl.innerHTML = q
      ? (ctx.cat !== 'default'
          ? `Detected category: <b>${esc(ctx.cat)}</b> (${ctx.matchCount} matching items). Brands &amp; specifications below are tailored for <b>${esc(ctx.cat)}</b>.`
          : `Showing ${ctx.matchCount} matching catalogue items for “${esc(q)}”.`)
      : 'Enter a product name above — relevant brands and specifications below will adapt automatically.';
  }

  const brandBox = $(brandSel);
  if (brandBox){
    brandBox.innerHTML = ctx.brands.length
      ? ctx.brands.map(b => `<label class="chip"><input type="checkbox" value="${esc(b)}" ${prevBrands.has(b) ? 'checked' : ''}><span>${esc(b)}</span></label>`).join('')
      : '<span class="pref-note">No specific brands listed for this search.</span>';
  }
  const bh = $(bhSel);
  if (bh) bh.textContent = ctx.brands.length ? `${ctx.brands.length} relevant brand${ctx.brands.length===1?'':'s'}` : '';

  const schema = CATEGORY_SPEC_SCHEMAS[ctx.cat] || CATEGORY_SPEC_SCHEMAS.default;
  const specBox = $(specSel);
  if (specBox){
    specBox.innerHTML = schema.map(grp => `
      <div class="spec-group-row">
        <span class="spec-group-title">${esc(grp.title)}</span>
        <div class="chips">
          ${grp.options.map(([label, pat]) => {
            const val = `${grp.title}: ${label}||${pat}`;
            const chk = prevSpecs.has(val) ? 'checked' : '';
            return `<label class="chip"><input type="checkbox" value="${esc(val)}" ${chk}><span>${esc(label)}</span></label>`;
          }).join('')}
        </div>
      </div>`).join('');
  }
  const sh = $(shSel);
  if (sh) sh.textContent = ctx.cat !== 'default' ? `Specs for ${ctx.cat}` : 'General specifications';
}

function renderDiscoverPrefs(preserveChecked = true){
  renderPrefsFor({
    nameSel: '#lName', brandSel: '#lBrandChips', specSel: '#lDynSpecs',
    detSel: '#lDetectedCat', bhSel: '#lBrandHint', shSel: '#lSpecHint', preserve: preserveChecked
  });
}

function computeUnifiedConfidence(p){
  const specCount = p.specs ? Object.keys(p.specs).length : (p.warrantyInformation ? 3 : 1);
  const specPts = Math.min(specCount, 6) / 6 * 25;
  const compBase = p.comp != null ? p.comp : (p.description ? 75 : 45);
  const infoPts = clamp(compBase) * 0.25;
  const rateAvailPts = typeof p.rating === 'number' ? 15 : 0;
  const revCount = p.n || (p.reviews ? p.reviews.length : 0);
  const revPts = Math.min(revCount, 50) / 50 * 25;
  const brandPts = p.brand ? 10 : 0;
  const pct = Math.round(clamp(specPts + infoPts + rateAvailPts + revPts + brandPts));
  const label = pct >= 85 ? 'Very High Confidence' : pct >= 70 ? 'High Confidence' : pct >= 50 ? 'Standard Confidence' : 'Limited Confidence';
  return { pct, label };
}

function qualityScoreForTier(qi, tier){
  const q = Number(qi) || 70;
  if (tier === 'any') return 100;
  const target = tier === 'basic' ? 60 : tier === 'good' ? 75 : tier === 'premium' ? 85 : 90;
  if (q >= target) return 100;
  return clamp(100 - (target - q) * 3.5);
}

function scoreUnified(p, pf, med){
  const hasB = pf.budget > 0;
  const ratio = hasB ? p.price / pf.budget : 0.75;
  const over = hasB && ratio > 1;
  const hasR = typeof p.rating === 'number';
  const qi = p.qi || (hasR ? Math.round(p.rating * 17) : 70);

  // 1. Price & Value Match (30%) - shaped by Value for Money priority
  const budgetFit = !hasB ? 85 : over ? clamp(100 - (ratio - 1) * 200) : ratio >= .45 ? 100 : 75 + ratio * 55;
  const baseRtForVal = hasR ? p.rating / 5 * 100 : 55;
  const valueRatio = clamp(baseRtForVal * Math.sqrt(med / Math.max(1, p.price)) + (p.discountPercentage || 0) * .35);
  let PV = clamp(budgetFit * 0.50 + valueRatio * 0.50);
  if (pf.valuePriority === 'lowest'){
    PV = !hasB ? 80 : over ? clamp(100 - (ratio - 1) * 200) : clamp(100 - ratio * 45);
  } else if (pf.valuePriority === 'value'){
    PV = clamp(budgetFit * 0.30 + valueRatio * 0.70);
  } else if (pf.valuePriority === 'premium'){
    PV = clamp(qi * 0.65 + budgetFit * 0.35);
  }

  // 2. Customer Rating Match (25%) - missing rating gets neutral 50 (never falsely treated as 100)
  const Rt = hasR ? clamp(p.rating / 5 * 100) : 50;

  // 3. Specification Match (20%) - active when specs selected
  const sp = (pf.specs || []).map(raw => {
    const [label, pat] = raw.includes('||') ? raw.split('||') : [raw, raw];
    return { s: label, ok: matchesSpecToken(p, pat) };
  });
  const hasSpecs = sp.length > 0;
  const Sp = hasSpecs ? (sp.filter(x => x.ok).length / sp.length) * 100 : 0;

  // 4. Preferred Brand (10%) - active when brands selected
  const hasBrands = (pf.brands || []).length > 0;
  const Br = hasBrands
    ? (pf.brands.some(b => (p.brand || '').toLowerCase() === b.toLowerCase()) ? 100 : 0)
    : 0;

  // 5. Recommendation Confidence (10%) - active when confidence !== 'any'
  const conf = computeUnifiedConfidence(p);
  const hasConfPref = pf.confidence && pf.confidence !== 'any';
  const confTarget = pf.confidence === 'very_high' ? 85 : pf.confidence === 'high' ? 70 : 50;
  const ConfScore = hasConfPref ? (conf.pct >= confTarget ? 100 : clamp(100 - (confTarget - conf.pct) * 2.5)) : 0;

  // 6. Product Quality (5%) - active when quality !== 'any'
  const hasQualPref = pf.quality && pf.quality !== 'any';
  const Ql = hasQualPref ? qualityScoreForTier(qi, pf.quality) : 0;

  // Proportional weight redistribution among active scoring factors
  const factors = [
    { active: true,        w: 0.30, score: PV },
    { active: true,        w: 0.25, score: Rt },
    { active: hasSpecs,    w: 0.20, score: Sp },
    { active: hasBrands,   w: 0.10, score: Br },
    { active: hasConfPref, w: 0.10, score: ConfScore },
    { active: hasQualPref, w: 0.05, score: Ql }
  ];
  const activeW = factors.reduce((s, f) => s + (f.active ? f.w : 0), 0) || 1;
  const matchScore = r1(factors.reduce((s, f) => s + (f.active ? f.score * (f.w / activeW) : 0), 0));

  return {
    p,
    B: r1(PV),
    S: r1(hasSpecs ? Sp : 100),
    Br: r1(hasBrands ? Br : 100),
    Rt: r1(Rt),
    Ql: r1(hasQualPref ? Ql : qi),
    conf,
    m: matchScore,
    sp,
    over
  };
}

function liveWhy(r, pf){
  const b = [`${inr(r.p.price)} (${Math.round(r.p.price / pf.budget * 100)}% of your ${inr(pf.budget)} budget)`];
  if (typeof r.p.rating === 'number') b.push(`rated ★${r.p.rating} (meets ${pf.minRate}★+ requirement)`);
  else b.push('<span class="na">Rating unavailable</span>');
  if (r.sp.length){
    const ok = r.sp.filter(x => x.ok).map(x => x.s), no = r.sp.filter(x => !x.ok).map(x => x.s);
    if (ok.length) b.push('matches ' + ok.join(', '));
    if (no.length) b.push('<span class="na">missing: ' + no.join(', ') + '</span>');
  }
  if (pf.brands && pf.brands.length){
    b.push(r.Br === 100 ? `matches preferred brand (${esc(r.p.brand)})` : `brand: ${esc(r.p.brand || 'Other')}`);
  }
  b.push(`${r.conf.label} (${r.conf.pct}%)`);
  if (pf.quality && pf.quality !== 'any') b.push(`quality ${r.p.qi || 75}/100`);
  return b.join('; ') + '.';
}

async function runSearch(pf, keepOverrides = false){
  const prevUnavail = keepOverrides ? LIVE.unavailableKeys : [];
  const prevTop = keepOverrides ? LIVE.prevTopName : '';
  const noRate = keepOverrides ? LIVE.noRatingsMode : false;
  Object.assign(LIVE, {
    on:true, loading:true, err:'', all:null, pf, shown:16, sort:'best', brand:'all',
    min:'', max:'', rate:0, spec:'any', onlineAdded:0,
    unavailableKeys: prevUnavail, prevTopName: prevTop, noRatingsMode: noRate,
    stats: { catalogTotal:0, relTotal:0, catMismatch:0, budgetExcluded:0, ratingExcluded:0, unavailExcluded:0, specExcluded:0, label:'products' }
  });
  renderLive();
  try {
    const intent = identifyIntent(pf.name);
    let pool = ITEMS.map(localToUnified);
    let onlineNote = '';

    if (pf.includeOnline){
      try {
        const cat = await loadCatalog();
        const extra = cat.items.map(liveToUnified);
        LIVE.onlineAdded = extra.length;
        pool = pool.concat(extra);
        onlineNote = ` (including online DummyJSON catalogue converted to ₹)`;
      } catch(err) {
        onlineNote = ` (online fetch skipped: ${err.message})`;
      }
    }

    const stats = {
      catalogTotal: pool.length,
      relTotal: 0,
      catMismatch: 0,
      budgetExcluded: 0,
      ratingExcluded: 0,
      unavailExcluded: 0,
      specExcluded: 0,
      label: intent.rule ? intent.rule.label : 'products'
    };

    // Stage 1 & 2: Product Category Validation + Product-Name Relevance
    let rel = [];
    pool.forEach(p => {
      const m = validateProductMatch(p, intent);
      if (m.ok) rel.push(p);
      else if (m.catMismatch) stats.catMismatch++;
    });
    stats.relTotal = rel.length;

    // Stage 3A: Availability filtering (Challenge 4)
    const afterAvail = [];
    rel.forEach(p => {
      if (LIVE.unavailableKeys.includes(p.source + ':' + p.id) || p.availabilityStatus === 'Out of Stock' || p.availabilityStatus === 'Unavailable'){
        stats.unavailExcluded++;
      } else {
        afterAvail.push(p);
      }
    });

    // Strip ratings if "Test Without Ratings" mode is active (Challenge 3)
    const ratePool = LIVE.noRatingsMode ? afterAvail.map(p => ({ ...p, rating: null, n: 0 })) : afterAvail;

    // Stage 3B: Mandatory Budget & Minimum Rating filtering
    const eligible = [];
    ratePool.forEach(p => {
      const validPrice = typeof p.price === 'number' && !isNaN(p.price) && p.price > 0;
      if (!validPrice || (!pf.over && p.price > pf.budget)){
        stats.budgetExcluded++;
        return;
      }
      if (!LIVE.noRatingsMode && pf.minRate > 0){
        if (typeof p.rating !== 'number' || p.rating < pf.minRate){
          stats.ratingExcluded++;
          return;
        }
      }
      eligible.push(p);
    });

    LIVE.stats = stats;
    LIVE.relTotal = stats.relTotal;
    LIVE.hidden = stats.budgetExcluded + stats.ratingExcluded + stats.unavailExcluded;
    LIVE.used = intent.rule
      ? `validated category “${intent.rule.label}” (excluding accessories & mismatched categories)${onlineNote}`
      : `matched “${pf.name}”${onlineNote}`;

    const med = [...eligible].map(p => p.price).sort((a,b) => a - b)[Math.floor(eligible.length / 2)] || pf.budget || 1000;
    let sc = eligible.map(p => scoreUnified(p, pf, med));

    // Stage 4: Strict specification requirement if checked
    if (pf.reqSpecs && pf.specs && pf.specs.length){
      const beforeSpec = sc.length;
      sc = sc.filter(r => r.sp.every(x => x.ok));
      stats.specExcluded = beforeSpec - sc.length;
    }

    // Stage 5: Final ranking
    LIVE.all = sc.sort((a,b) => b.m - a.m || a.p.price - b.p.price);
  } catch(e) { LIVE.err = e.message; }
  LIVE.loading = false;
  renderLive();
}

function unifiedCard(r, best, pf){
  const p = r.p;
  const conf = r.conf || computeUnifiedConfidence(p);
  const confCls = conf.pct >= 70 ? 'high' : conf.pct >= 50 ? '' : 'low';
  if (p.source === 'local'){
    const item = byId(p.id);
    if (!item) return '';
    const grad = CAT_GRAD[item.subcat] || CAT_GRAD[item.cat] || '#e2e8f0,#cbd5e1';
    const s = S.saved.includes(item.id), c = S.cmp.includes(item.id);
    const ck = cartKeyLocal(item.id), cObj = S.cart.find(x => x.key === ck);
    const chips = topSpecs(item);
    return `<article class="card item ${best ? 'best' : ''}">
      <div class="thumb" style="background:linear-gradient(135deg,${grad});cursor:pointer" data-act="open" data-id="${item.id}">
        ${item.emoji}
        ${best ? '<span class="best-l">Best Match</span>' : (item.discount > 0 ? `<span class="disc-badge">${item.discount}% OFF</span>` : '')}
        <span class="pct">${r.m}% match</span>
      </div>
      <div class="body">
        <div class="brand-line"><span>${esc(item.brand || item.subcat)}</span><span class="conf-pill ${confCls}" title="Recommendation confidence">${conf.pct}% · ${conf.label.replace(' Confidence','')} Conf.</span></div>
        <h3 style="cursor:pointer;font-size:.98rem" data-act="open" data-id="${item.id}">${esc(item.name)}</h3>
        <div class="price-block">
          <span class="price-now">${inr(item.price)}</span>
          ${item.mrp > item.price ? `<span class="price-mrp">${inr(item.mrp)}</span><span class="price-off">${item.discount}% off</span>` : ''}
        </div>
        <div class="rating-line">
          <span class="rpill ${!item.n ? 'none' : item.rating >= 4.2 ? '' : 'mid'}">${item.n ? '★ ' + item.rating : 'Rating unavailable'}</span>
          <span>${item.n ? item.n.toLocaleString('en-IN') + ' ratings' : 'No rating data'}</span>
        </div>
        ${chips.length ? `<div class="spec-chips">${chips.map(ch => `<span class="schip">${esc(ch)}</span>`).join('')}</div>` : ''}
        ${pf && r.sp ? `<p style="font-size:.78rem"><b>Why:</b> ${liveWhy(r, pf)}</p>` : ''}
        <div class="delivery-note">🚚 ${esc(item.delivery)}</div>
        <div class="buy-row">
          <button class="btn-cart ${cObj ? 'incart' : ''}" data-act="addCart" data-id="${item.id}" data-cart-key="${ck}">${cObj ? `In Cart (${cObj.qty}) +` : '🛒 Add to Cart'}</button>
          <button class="btn-buy" data-act="buyNow" data-id="${item.id}">Buy Now</button>
        </div>
        <div class="mini-row">
          <button class="mini-btn" data-act="open" data-id="${item.id}">View Details</button>
          <button class="mini-btn ${s ? 'on' : ''}" data-act="save" data-id="${item.id}">${s ? 'Saved ✓' : '♡ Save'}</button>
          <button class="mini-btn ${c ? 'on' : ''}" data-act="cmp" data-id="${item.id}">${c ? 'Comparing ✓' : '⚖ Compare'}</button>
        </div>
      </div>
    </article>`;
  }

  /* Online DummyJSON product converted to INR */
  const img = p.thumbnail ? `<img class="pimg" loading="lazy" src="${esc(p.thumbnail)}" alt="${esc(p.title)}" onerror="this.outerHTML='<div class=ph>Image unavailable</div>'">` : '<div class="ph">Image unavailable</div>';
  const s = getSL().some(x => x.id === p.id);
  const ck = cartKeyLive(p.id), cObj = S.cart.find(x => x.key === ck);
  const sp = [['Warranty', p.warrantyInformation], ['Availability', p.availabilityStatus], ['Returns', p.returnPolicy]].filter(x => x[1]);
  return `<article class="card item ${best ? 'best' : ''}">
    <div class="pw">${img}${best ? '<span class="best-l">Best Match</span>' : (p.discountPercentage >= 5 ? `<span class="disc-badge">${Math.round(p.discountPercentage)}% OFF</span>` : '')}<span class="pct">${r.m}% match</span></div>
    <div class="body">
      <div class="brand-line"><span>${esc(p.brand || 'Online')}</span><span class="conf-pill ${confCls}">${conf.pct}% · ${conf.label.replace(' Confidence','')} Conf.</span></div>
      <h3 style="font-size:.98rem;cursor:pointer" data-lact="open" data-pid="${p.id}">${esc(p.title)}</h3>
      <div class="price-block">
        <span class="price-now">${inr(p.price)}</span>
        ${p.mrp > p.price ? `<span class="price-mrp">${inr(p.mrp)}</span><span class="price-off">${Math.round(p.discountPercentage)}% off</span>` : ''}
      </div>
      <div class="rating-line">
        <span class="rpill ${typeof p.rating === 'number' ? (p.rating >= 4 ? '' : 'mid') : 'none'}">${typeof p.rating === 'number' ? '★ ' + p.rating : 'Rating unavailable'}</span>
        <span>Online catalogue (INR)</span>
      </div>
      <ul class="specs">${sp.map(x => `<li>${x[0]}: ${esc(x[1])}</li>`).join('') || '<li class="na">Specs unavailable</li>'}</ul>
      ${pf && r.sp ? `<p style="font-size:.78rem"><b>Why:</b> ${liveWhy(r, pf)}</p>` : ''}
      <div class="buy-row">
        <button class="btn-cart ${cObj ? 'incart' : ''}" data-lact="addCart" data-pid="${p.id}" data-cart-key="${ck}">${cObj ? `In Cart (${cObj.qty}) +` : '🛒 Add to Cart'}</button>
        <button class="btn-buy" data-lact="buyNow" data-pid="${p.id}">Buy Now</button>
      </div>
      <div class="mini-row">
        <button class="mini-btn" data-lact="open" data-pid="${p.id}">View Details</button>
        <button class="mini-btn ${s ? 'on' : ''}" data-lact="save" data-pid="${p.id}">${s ? 'Saved ✓' : '♡ Save'}</button>
      </div>
    </div>
  </article>`;
}

function liveView(){
  let l = LIVE.all.slice();
  const minP = LIVE.min !== '' ? Number(LIVE.min) : null;
  const maxP = LIVE.max !== '' ? Number(LIVE.max) : null;
  const minR = LIVE.noRatingsMode ? 0 : Number(LIVE.rate || 0);
  l = l.filter(r => {
    if (LIVE.brand !== 'all' && r.p.brand !== LIVE.brand) return false;
    if (minP !== null && !isNaN(minP) && r.p.price < minP) return false;
    if (maxP !== null && !isNaN(maxP) && r.p.price > maxP) return false;
    if (minR > 0 && (typeof r.p.rating !== 'number' || r.p.rating < minR)) return false;
    if (LIVE.spec === 'some' && !(r.sp.length && r.sp.some(x => x.ok))) return false;
    if (LIVE.spec === 'all' && !(r.sp.length && r.sp.every(x => x.ok))) return false;
    return true;
  });
  const by = {
    best: (a,b) => b.m - a.m || a.p.price - b.p.price,
    low: (a,b) => a.p.price - b.p.price || b.m - a.m,
    high: (a,b) => b.p.price - a.p.price || b.m - a.m,
    rating: (a,b) => (b.p.rating || 0) - (a.p.rating || 0) || b.m - a.m,
    brand: (a,b) => (a.p.brand || '~').localeCompare(b.p.brand || '~') || b.m - a.m
  };
  return l.sort(by[LIVE.sort] || by.best);
}

function renderLive(){
  $('.toolbar').style.display = 'none';
  $('#recGrid').style.display = 'none';
  $('#liveBox').style.display = 'block';
  $('#recSummary').textContent = 'Category-validated preference search results — all prices in Indian Rupees (₹).';
  const box = $('#liveBox'), pf = LIVE.pf;
  if (LIVE.loading){ box.innerHTML = empty('⏳', 'Searching products…', 'Validating categories and scoring products for “' + esc(pf.name) + '” within ' + inr(pf.budget) + '.'); return; }
  if (LIVE.err){ box.innerHTML = `<div class="card">${empty('⚠️', 'Search failed', esc(LIVE.err))}<p style="text-align:center"><button class="btn primary" id="lRetry">Retry</button> <button class="btn" id="lSample">View Unfiltered Catalogue</button></p></div>`; return; }
  const all = LIVE.all, v = liveView(), shown = v.slice(0, LIVE.shown);
  const st = LIVE.stats || { catalogTotal: ITEMS.length, relTotal: all.length, catMismatch: 0, budgetExcluded: 0, ratingExcluded: 0, unavailExcluded: 0, specExcluded: 0, label: 'products' };
  const brands = [...new Set(all.map(r => r.p.brand).filter(Boolean))].sort();
  const sel = (id, opts, cur) => `<label>${id[0]}<select data-f="${id[1]}">${opts.map(o => `<option value="${esc(o[0])}" ${String(o[0])===String(cur)?'selected':''}>${esc(o[1])}</option>`).join('')}</select></label>`;
  const prefTags = [];
  if (pf.minRate > 0) prefTags.push('Min rating: ⭐ ' + pf.minRate + '+');
  if (pf.brands && pf.brands.length) prefTags.push('Brands: ' + pf.brands.join(', '));
  if (pf.confidence && pf.confidence !== 'any') prefTags.push('Confidence: ' + pf.confidence.replace('_',' '));
  if (pf.quality && pf.quality !== 'any') prefTags.push('Quality: ' + pf.quality);
  if (pf.valuePriority && pf.valuePriority !== 'balanced') prefTags.push('Priority: ' + pf.valuePriority);
  if (pf.specs && pf.specs.length) prefTags.push('Specs: ' + pf.specs.map(s => s.split('||')[0]).join(', '));

  const exclBits = [];
  if (st.budgetExcluded) exclBits.push(`${st.budgetExcluded} excluded by budget`);
  if (st.ratingExcluded) exclBits.push(`${st.ratingExcluded} excluded by rating`);
  if (st.catMismatch) exclBits.push(`${st.catMismatch} excluded due to category mismatch`);
  if (st.unavailExcluded) exclBits.push(`${st.unavailExcluded} unavailable`);
  if (st.specExcluded) exclBits.push(`${st.specExcluded} missing required specs`);

  const noMatchRelaxHtml = !all.length ? `
    <div class="card" style="margin-top:14px">
      <div class="notice">
        <h3 style="margin:0 0 6px;color:#991b1b">No matching products found for your selected requirements.</h3>
        <p style="margin:0 0 6px">Summary across ${st.catalogTotal} catalogue items: ${st.relTotal} relevant ${esc(st.label)} found${exclBits.length ? ' (' + esc(exclBits.join(', ')) + ')' : ''}.</p>
        <ul style="margin:0;padding-left:18px">
          <li><b>Maximum budget:</b> ${inr(pf.budget)}</li>
          ${pf.minRate > 0 && !LIVE.noRatingsMode ? `<li><b>Minimum rating:</b> ${pf.minRate}★+</li>` : ''}
          ${pf.specs && pf.specs.length && pf.reqSpecs ? `<li><b>Required specifications:</b> ${esc(pf.specs.map(s => s.split('||')[0]).join(', '))}</li>` : ''}
          ${LIVE.unavailableKeys.length ? `<li><b>Unavailable items excluded:</b> ${LIVE.unavailableKeys.length}</li>` : ''}
        </ul>
      </div>
      <div class="relax-box">
        <b>Would you like to relax a condition? (Nothing changes automatically)</b>
        <div class="relax-actions">
          <button class="btn" data-live-relax="budget">Increase budget to ${inr(Math.round(pf.budget * 1.5))}</button>
          ${pf.minRate > 1 ? `<button class="btn" data-live-relax="rate">Lower minimum rating to ${Math.max(1, pf.minRate - 1)}★+</button>` : ''}
          ${pf.reqSpecs && pf.specs && pf.specs.length ? `<button class="btn" data-live-relax="specs">Allow partial specification matches</button>` : ''}
          ${LIVE.unavailableKeys.length ? `<button class="btn" data-live-relax="restore">Restore unavailable products</button>` : ''}
        </div>
      </div>
    </div>` : '';

  box.innerHTML = `
    <div class="card">
      <h2>Results for “${esc(pf.name)}”</h2>
      <p>Maximum budget: <b>${inr(pf.budget)}</b>${prefTags.length ? ' · ' + esc(prefTags.join(' · ')) : ''}</p>
      <p><b>${st.relTotal}</b> relevant ${esc(st.label)} found out of ${st.catalogTotal} catalogue items${exclBits.length ? ' (' + esc(exclBits.join(', ')) + ')' : ''}. Showing <b>${Math.min(shown.length, v.length)}</b> eligible ${esc(st.label)}.</p>
      ${LIVE.noRatingsMode ? `<div class="notice"><b>Customer ratings unavailable – recommendation based on product information, price and specifications.</b></div>` : ''}
      ${LIVE.prevTopName ? `<div class="notice"><b>Previous #1 (${esc(LIVE.prevTopName)})</b> became <span class="status-badge unavail">Unavailable</span> and was removed. ${all.length ? `New Best Match: <b>${esc(all[0].p.title)}</b> (${all[0].m}% match).` : '<b>No suitable alternative is currently available.</b>'}</div>` : ''}
      <div class="fbar">
        ${sel(['Sort by','sort'], [['best','Best Match'],['low','Lowest price (₹)'],['high','Highest price (₹)'],['rating','Highest rating'],['brand','Brand']], LIVE.sort)}
        ${sel(['Brand','brand'], [['all','All brands'], ...brands.map(b => [b, b])], LIVE.brand)}
        <label>Min ₹<input type="number" data-f="min" value="${LIVE.min}" style="width:110px"></label>
        <label>Max ₹<input type="number" data-f="max" value="${LIVE.max}" style="width:110px"></label>
        ${sel(['Rating','rate'], [[0,'Any'],[3,'3+'],[4,'4+'],[4.5,'4.5+']], LIVE.rate)}
        ${sel(['Specs','spec'], [['any','Any'],['some','Match 1+'],['all','Match all']], LIVE.spec)}
        <button class="btn" id="lKillTop" ${!shown.length ? 'disabled' : ''}>🚫 Simulate Product Unavailable</button>
        <button class="btn" id="lNoRate">${LIVE.noRatingsMode ? '★ Restore Ratings' : '🚫 Test Without Ratings'}</button>
        <button class="btn" id="lSample">View Unfiltered Catalogue</button>
      </div>
    </div>
    ${noMatchRelaxHtml || `
    <div class="home-grid" style="margin-top:14px">
      ${shown.length ? shown.map(r => unifiedCard(r, r === v[0] && LIVE.sort === 'best' && shown[0] === r, pf)).join('') : empty('🫥', 'No matching products found for your selected requirements.', 'Loosen one of the filters above.')}
    </div>`}
    ${v.length > shown.length ? `<div class="load-more-wrap"><button class="btn primary" id="lMore">Load more (${v.length - shown.length} left)</button></div>` : ''}`;
}

function renderRecs(){
  if (LIVE.on && (LIVE.all || LIVE.loading || LIVE.err)){ renderLive(); return; }
  $('.toolbar').style.display = '';
  $('#recGrid').style.display = '';
  $('#liveBox').style.display = 'none';
  renderRecsSample();
  if (LIVE.all){
    $('#recSummary').textContent = 'Unfiltered Catalogue View: Showing all catalogue items (separate from your category-validated search results).';
    $('#recSummary').insertAdjacentHTML('beforeend', ' <button class="btn primary" id="toLive">Back to search results</button>');
  }
}

function appendLiveSaved(){
  const sl = getSL();
  if (!sl.length) return;
  const g = $('#savedGrid');
  if (!S.saved.length) g.innerHTML = '';
  g.insertAdjacentHTML('beforeend', sl.map(o => unifiedCard({ p: { ...o, source:'live' }, m: o.m || 0, sp: null }, false, null)).join(''));
}
function renderSaved(){ renderSavedSample(); appendLiveSaved(); }

function liveDetails(id){
  const p = findLiveProduct(id);
  const r = LIVE.all && LIVE.all.find(x => x.p.source === 'live' && x.p.id == id);
  if (!p) return;
  const ck = cartKeyLive(p.id), cObj = S.cart.find(x => x.key === ck);
  const sp = [['Category', p.category], ['Brand', p.brand], ['SKU', p.sku], ['Stock', p.stock], ['Warranty', p.warrantyInformation], ['Shipping', p.shippingInformation], ['Returns', p.returnPolicy], ['Availability', p.availabilityStatus], ['Weight', p.weight ? p.weight + ' oz' : null], ['Dimensions', p.dimensions ? `${p.dimensions.width} × ${p.dimensions.height} × ${p.dimensions.depth}` : null]];
  $('#modalBox').innerHTML = `
    <div class="row" style="justify-content:space-between"><h2>${esc(p.title)}</h2><button class="btn" data-act="close">Close ✕</button></div>
    ${p.thumbnail ? `<img class="pimg" src="${esc(p.thumbnail)}" alt="${esc(p.title)}">` : ''}
    <div class="price-block" style="margin:10px 0">
      <span class="price-now" style="font-size:1.5rem">${inr(p.price)}</span>
      ${p.mrp > p.price ? `<span class="price-mrp">${inr(p.mrp)}</span><span class="price-off">${Math.round(p.discountPercentage || 0)}% OFF</span>` : ''}
    </div>
    <p>${p.rating ? '★ ' + p.rating : 'No rating'} · ${esc(p.description || '')}</p>
    <div class="row" style="margin:10px 0 14px">
      <button class="btn-cart ${cObj ? 'incart' : ''}" style="padding:10px 18px" data-lact="addCart" data-pid="${p.id}" data-cart-key="${ck}">${cObj ? `In Cart (${cObj.qty}) +` : '🛒 Add to Cart'}</button>
      <button class="btn-buy" style="padding:10px 22px" data-lact="buyNow" data-pid="${p.id}">⚡ Buy Now · ${inr(p.price)}</button>
      <button class="btn" data-lact="save" data-pid="${p.id}">Save / unsave</button>
    </div>
    ${r ? `<div class="card bars"><h2>Match score: ${r.m}%</h2>${bar('Budget ×0.30', r.B)}${bar('Specs ×0.30', r.S, 'q')}${bar('Brand ×0.15', r.Br, 'v')}${bar('Rating ×0.15', r.Rt, 'c')}${bar('Value ×0.10', r.V, 'pop')}<p>${liveWhy(r, LIVE.pf)}</p></div>` : ''}
    <table class="spec-table">${sp.map(x => `<tr><th>${x[0]}</th><td>${x[1] == null || x[1] === '' ? '<span class="na">Unavailable</span>' : esc(x[1])}</td></tr>`).join('')}</table>
    ${(p.reviews || []).length ? `<h3>Customer Reviews (DummyJSON sample)</h3><ul>${p.reviews.slice(0,3).map(v => `<li>★${v.rating}: ${esc(v.comment)}</li>`).join('')}</ul>` : ''}`;
  $('#modal').hidden = false;
}

function saveLive(id){
  let sl = getSL();
  const i = sl.findIndex(x => x.id == id);
  if (i >= 0){ sl.splice(i, 1); toast('Removed from saved items'); }
  else {
    const p = findLiveProduct(id);
    if (!p) return;
    const r = LIVE.all && LIVE.all.find(x => x.p.source === 'live' && x.p.id == id);
    sl.push({ id:p.id, title:p.title, brand:p.brand, price:p.price, mrp:p.mrp || p.price, thumbnail:p.thumbnail, rating:p.rating, discountPercentage:p.discountPercentage, category:p.category, warrantyInformation:p.warrantyInformation, availabilityStatus:p.availabilityStatus, returnPolicy:p.returnPolicy, m: r ? r.m : 0 });
    toast('Saved “' + p.title + '”');
  }
  store.set('savedLive', sl);
  refresh();
}

/* ===== NAVIGATION & WIRING ===== */
const PAGES = [
  ['overview','🏠','Home / Products', renderOverview],
  ['discover','🔎','Discover', ()=>{}],
  ['recommendations','⭐','Recommendations', renderRecs],
  ['cart','🛒','Cart', renderCart],
  ['compare','⚖️','Compare', renderCompare],
  ['saved','🔖','Saved Items', renderSaved],
  ['trust-lab','🛡️','Trust & Reliability Lab', renderTrustLab],
  ['how','🧭','How It Works', renderHow],
  ['feedback','💬','Feedback', renderFeedback]
];

function renderCompare(){
  $$('.tab[data-tab]').forEach(t => t.classList.toggle('on', t.dataset.tab === S.tab));
  $('#tabBias').hidden = S.tab !== 'bias';
  $('#tabItems').hidden = S.tab !== 'items';
  S.tab === 'bias' ? renderBias() : renderCompareItems();
}

let cur = 'overview';
function go(id){
  cur = id;
  PAGES.forEach(p => { $('#' + p[0]).classList.toggle('on', p[0] === id); });
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.go === id));
  $('#sidebar').classList.remove('open');
  PAGES.find(p => p[0] === id)[3]();
  updateCartBadges();
  scrollTo(0, 0);
}
function refresh(){
  PAGES.find(p => p[0] === cur)[3]();
  updateCartBadges();
  if (!$('#modal').hidden){
    const m = $('#modalBox').querySelector('[data-id]');
    if (m) openModal(+m.dataset.id);
    else {
      const ml = $('#modalBox').querySelector('[data-pid]');
      if (ml) liveDetails(+ml.dataset.pid);
    }
  }
}

function init(){
  $('#nav').innerHTML = PAGES.map(p => `<button data-go="${p[0]}">${p[1]} ${p[2]}${p[0] === 'cart' ? '<span id="navCartBadge" class="nav-badge" style="display:none">0</span>' : ''}</button>`).join('');

  // Render initial dynamic brand & specification preferences
  renderDiscoverPrefs(false);
  const nameInput = $('#lName');
  if (nameInput){
    let debTimer = null;
    nameInput.addEventListener('input', () => {
      clearTimeout(debTimer);
      debTimer = setTimeout(() => renderDiscoverPrefs(true), 120);
    });
  }

  document.addEventListener('click', e => {
    const g = e.target.closest('[data-go]');
    if (g){ e.preventDefault(); go(g.dataset.go); return; }

    const hcat = e.target.closest('[data-hcat]');
    if (hcat){ HOME.cat = hcat.dataset.hcat; HOME.shown = 20; renderOverview(); return; }

    const hq = e.target.closest('[data-hq]');
    if (hq){ HOME.q = hq.dataset.hq; HOME.cat = 'all'; HOME.shown = 24; renderOverview(); const gr = $('#homeProductGrid'); if (gr) gr.scrollIntoView({behavior:'smooth', block:'start'}); return; }

    const hs = e.target.closest('[data-hsort]');
    if (hs){ HOME.sort = hs.dataset.hsort; HOME.shown = 24; renderOverview(); const gr = $('#homeProductGrid'); if (gr) gr.scrollIntoView({behavior:'smooth', block:'start'}); return; }

    const cact = e.target.closest('[data-cart-act]');
    if (cact){
      const k = cact.dataset.key, act = cact.dataset.cartAct;
      if (act === 'inc') updateCartQty(k, 1);
      else if (act === 'dec') updateCartQty(k, -1);
      else if (act === 'rm') removeFromCart(k);
      else if (act === 'rmCoupon'){ S.coupon = ''; store.set('coupon', ''); renderCart(); }
      return;
    }

    const a = e.target.closest('[data-act]');
    if (a){
      const id = +a.dataset.id, k = a.dataset.act;
      if (k === 'open') openModal(id);
      else if (k === 'save') saveItem(id);
      else if (k === 'cmp') compareItems(id);
      else if (k === 'fb') submitFeedback(id, a.dataset.t);
      else if (k === 'addCart') addLocalToCart(id);
      else if (k === 'buyNow') buyNowLocal(id);
      else if (k === 'close') $('#modal').hidden = true;
      else if (k === 'closeCheckout') $('#checkoutModal').hidden = true;
      else if (k === 'goOrders'){ $('#checkoutModal').hidden = true; S.ctab = 'orders'; go('cart'); }
      return;
    }

    const la = e.target.closest('[data-lact]');
    if (la){
      const id = +la.dataset.pid, k = la.dataset.lact;
      if (k === 'open') liveDetails(id);
      else if (k === 'save') saveLive(id);
      else if (k === 'addCart') addLiveToCart(id);
      else if (k === 'buyNow') buyNowLive(id);
      return;
    }

    if (e.target.id === 'modal') $('#modal').hidden = true;
    if (e.target.id === 'checkoutModal') $('#checkoutModal').hidden = true;
    if (e.target.id === 'lMore'){ LIVE.shown += 16; renderLive(); return; }
    if (e.target.id === 'lRetry'){ runSearch(LIVE.pf); return; }
    if (e.target.id === 'lSample'){ LIVE.on = false; renderRecs(); return; }
    if (e.target.id === 'toLive'){ LIVE.on = true; renderRecs(); return; }
    if (e.target.id === 'lKillTop' && LIVE.all && LIVE.all.length){
      const top = liveView()[0] || LIVE.all[0];
      if (top){
        LIVE.prevTopName = top.p.title;
        LIVE.unavailableKeys.push(top.p.source + ':' + top.p.id);
        runSearch(LIVE.pf, true);
      }
      return;
    }
    if (e.target.id === 'lNoRate'){
      LIVE.noRatingsMode = !LIVE.noRatingsMode;
      runSearch(LIVE.pf, true);
      return;
    }
    const rlx = e.target.closest('[data-live-relax]');
    if (rlx && LIVE.pf){
      const kind = rlx.dataset.liveRelax;
      if (kind === 'budget') LIVE.pf.budget = Math.round(LIVE.pf.budget * 1.5);
      else if (kind === 'rate') LIVE.pf.minRate = Math.max(1, LIVE.pf.minRate - 1);
      else if (kind === 'specs') LIVE.pf.reqSpecs = false;
      else if (kind === 'restore'){ LIVE.unavailableKeys = []; LIVE.prevTopName = ''; }
      runSearch(LIVE.pf, true);
      return;
    }

    const t = e.target.closest('.tab[data-tab]');
    if (t){ S.tab = t.dataset.tab; renderCompare(); return; }
    const ct = e.target.closest('.tab[data-ctab]');
    if (ct){ S.ctab = ct.dataset.ctab; renderCart(); return; }
  });

  document.addEventListener('change', e => {
    const f = e.target.dataset && e.target.dataset.f;
    if (f && LIVE.all){ LIVE[f] = e.target.value; LIVE.shown = 16; renderLive(); }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape'){ $('#modal').hidden = true; $('#checkoutModal').hidden = true; }
  });

  $('#burger').onclick = () => $('#sidebar').classList.toggle('open');
  ['rSearch','rCat','rEv','rSort','rGem'].forEach(id => $('#' + id).addEventListener('input', renderRecs));

  $('#liveForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('#lName').value.trim();
    const budgetRaw = $('#lBudget').value.trim();
    const budget = Number(budgetRaw);
    const brands = $$('#lBrandChips input:checked').map(x => x.value);
    const minRate = +$('#lRate').value;
    const quality = $('#lQuality').value;
    const specs = $$('#lDynSpecs input:checked').map(x => x.value);
    const m = $('#lMsg');

    if (!name){
      m.textContent = 'Please enter the product name you are looking for.';
      $('#lName').focus();
      return;
    }
    if (!budgetRaw || isNaN(budget) || budget <= 0){
      m.textContent = 'Please enter a valid maximum budget in ₹ (greater than 0).';
      $('#lBudget').focus();
      return;
    }
    m.textContent = '';

    const ctx = detectSearchContext(name);
    S.prefs = {
      cat: ctx.cat !== 'default' ? 'Product' : 'all',
      query: name,
      budget,
      range: 'any',
      features: [],
      quals: [],
      priority: 'honest'
    };
    store.set('prefs', S.prefs);

    runSearch({
      name,
      budget,
      brands,
      minRate,
      quality,
      specs,
      reqSpecs: $('#lReq').checked,
      over: $('#lOver').checked,
      includeOnline: $('#lOnline').checked
    });
    go('recommendations');
  });

  const resetPrefs = () => {
    $('#liveForm').reset();
    $('#lMsg').textContent = '';
    renderDiscoverPrefs(false);
    S.prefs = null;
    store.set('prefs', null);
    toast('Preferences reset');
  };
  $('#lReset').onclick = resetPrefs;
  if ($('#lReset2')) $('#lReset2').onclick = resetPrefs;

  updateCartBadges();
  go('overview');
}
init();
