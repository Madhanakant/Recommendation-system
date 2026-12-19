'use strict';
/* ===== TRUST & RELIABILITY LAB (CONTROLLED SAMPLE DATA & 5 CHALLENGE ENGINES) =====
   All ratings, timestamps, and events here are controlled simulated demonstration data,
   kept separate from the main product catalogue in products.js. */

const LAB_STATE = {
  tab: 'c1',
  c1: { burstInjected: false, before: null, after: null },
  c2: { activeUser: 'A', userABudget: 3000, ran: false },
  c3: { ratingsRemoved: false, before: null, after: null },
  c4: { unavailableIds: [], ran: false, prevTop: null },
  c5: {
    ran: false,
    profile: {
      name: 'Gaming Laptop',
      budget: 2000,
      minRate: 5,
      brands: ['Apple'],
      optionalFeatures: ['Backlit Keyboard'],
      requiredSpecs: ['32GB RAM'],
      requiredQualities: ['Waterproof'],
      accessibilityRequired: true
    },
    refused: false
  }
};

/* ===== CHALLENGE 1: RATING FLOOD / BURST DETECTION ===== */
function makeC1Dataset(){
  const now = Date.now();
  const hr = 3600000;
  // Product 1: Previously average product (3.4 avg over 12 historical ratings over 90 days)
  const p1Events = [
    { value: 3, ts: now - 80*24*hr, reviewer: 'u101', source: 'verified' },
    { value: 4, ts: now - 72*24*hr, reviewer: 'u102', source: 'verified' },
    { value: 3, ts: now - 65*24*hr, reviewer: 'u103', source: 'verified' },
    { value: 4, ts: now - 58*24*hr, reviewer: 'u104', source: 'verified' },
    { value: 3, ts: now - 49*24*hr, reviewer: 'u105', source: 'verified' },
    { value: 4, ts: now - 40*24*hr, reviewer: 'u106', source: 'verified' },
    { value: 3, ts: now - 31*24*hr, reviewer: 'u107', source: 'verified' },
    { value: 3, ts: now - 25*24*hr, reviewer: 'u108', source: 'verified' },
    { value: 4, ts: now - 19*24*hr, reviewer: 'u109', source: 'verified' },
    { value: 3, ts: now - 14*24*hr, reviewer: 'u110', source: 'verified' },
    { value: 4, ts: now - 10*24*hr, reviewer: 'u111', source: 'verified' },
    { value: 3, ts: now - 7*24*hr,  reviewer: 'u112', source: 'verified' }
  ];
  // Product 2: Useful niche product with only 5 diverse ratings spread over 45 days
  const p2Events = [
    { value: 5, ts: now - 42*24*hr, reviewer: 'n201', source: 'verified' },
    { value: 4, ts: now - 33*24*hr, reviewer: 'n202', source: 'verified' },
    { value: 5, ts: now - 21*24*hr, reviewer: 'n203', source: 'independent' },
    { value: 4, ts: now - 11*24*hr, reviewer: 'n204', source: 'verified' },
    { value: 5, ts: now - 4*24*hr,  reviewer: 'n205', source: 'independent' }
  ];
  // Product 3: Steady mid-range competitor
  const p3Events = [
    { value: 4, ts: now - 55*24*hr, reviewer: 's301', source: 'verified' },
    { value: 4, ts: now - 45*24*hr, reviewer: 's302', source: 'verified' },
    { value: 3, ts: now - 30*24*hr, reviewer: 's303', source: 'verified' },
    { value: 4, ts: now - 18*24*hr, reviewer: 's304', source: 'verified' },
    { value: 4, ts: now - 8*24*hr,  reviewer: 's305', source: 'verified' },
    { value: 4, ts: now - 3*24*hr,  reviewer: 's306', source: 'verified' }
  ];

  return [
    { id: 'c1-1', name: 'AeroWave Bass Earbuds (Mass Brand)', brand: 'AeroWave', price: 2499, qi: 66, comp: 80, ver: true, specs: { Driver: '10mm', Battery: '18h', ANC: 'No' }, events: p1Events },
    { id: 'c1-2', name: 'Kala Studio Monitor Earphones (Niche Maker)', brand: 'Kala Audio', price: 2299, qi: 88, comp: 92, ver: true, specs: { Driver: 'Dual Balanced', Battery: '36h', ANC: 'Hybrid -38dB', Warranty: '2 years' }, events: p2Events },
    { id: 'c1-3', name: 'PulseFit Everyday Wireless Buds', brand: 'PulseFit', price: 2699, qi: 74, comp: 85, ver: true, specs: { Driver: '11mm', Battery: '24h', WaterRating: 'IPX5' }, events: p3Events }
  ];
}

function analyzeRatingPattern(events){
  if (!events || !events.length){
    return { count: 0, rawAvg: null, adjAvg: null, unusual: false, reasons: [], confidence: 30, confLabel: 'Low Confidence', diversity: 0, burstRatio: 0 };
  }
  const count = events.length;
  const rawAvg = Math.round((events.reduce((s, e) => s + e.value, 0) / count) * 100) / 100;

  // Window check: last 24 hours relative to latest event
  const maxTs = Math.max(...events.map(e => e.ts));
  const winMs = 24 * 3600000;
  const recent = events.filter(e => (maxTs - e.ts) <= winMs);
  const older = events.filter(e => (maxTs - e.ts) > winMs);

  // Distribution & identical-value concentration in recent window
  const recentFreq = {};
  recent.forEach(e => { recentFreq[e.value] = (recentFreq[e.value] || 0) + 1; });
  const topRecentCount = recent.length ? Math.max(...Object.values(recentFreq)) : 0;
  const recentIdenticalShare = recent.length ? topRecentCount / recent.length : 0;

  // Reviewer & source diversity
  const uniqueReviewers = new Set(events.map(e => e.reviewer)).size;
  const uniqueSources = new Set(events.map(e => e.source)).size;
  const recentSources = new Set(recent.map(e => e.source)).size;
  const olderAvg = older.length ? older.reduce((s, e) => s + e.value, 0) / older.length : rawAvg;
  const avgJump = older.length ? Math.abs(rawAvg - olderAvg) : 0;

  const reasons = [];
  if (recent.length >= 10 && (recent.length / count) >= 0.5) reasons.push(`${recent.length} ratings arrived in a 24-hour window`);
  if (recent.length >= 8 && recentIdenticalShare >= 0.8) reasons.push(`${Math.round(recentIdenticalShare * 100)}% identical rating values in burst`);
  if (avgJump >= 0.8) reasons.push(`sudden +${avgJump.toFixed(2)}★ shift from historical ${olderAvg.toFixed(2)}★`);
  if (recent.length >= 10 && recentSources <= 1) reasons.push('low source diversity during burst');

  const unusual = reasons.length >= 2;

  // Confidence-aware adjusted rating:
  // If unusual burst detected, down-weight the burst events (weight 0.12 each vs 1.0 for normal events)
  // and shrink toward neutral 3.5 with 6 pseudo-ratings so bursts cannot dominate.
  let weightedSum = 0, weightTotal = 0;
  events.forEach(e => {
    const inBurst = unusual && (maxTs - e.ts) <= winMs;
    const w = inBurst ? 0.12 : 1.0;
    weightedSum += e.value * w;
    weightTotal += w;
  });
  const shrunk = (weightedSum + 6 * 3.5) / (weightTotal + 6);
  const adjAvg = Math.round(shrunk * 100) / 100;

  // Diversity score rewards spread across time, values, and independent sources even when n is small
  const valSpread = new Set(events.map(e => e.value)).size;
  const diversity = Math.min(100, Math.round((uniqueReviewers / count) * 40 + (valSpread >= 2 ? 30 : 10) + Math.min(uniqueSources, 3) / 3 * 30));
  const baseConf = Math.min(count, 20) / 20 * 40 + diversity * 0.6;
  const confidence = Math.round(unusual ? Math.min(48, baseConf * 0.55) : Math.max(45, baseConf));
  const confLabel = unusual ? 'Low Confidence' : confidence >= 75 ? 'High Confidence' : confidence >= 55 ? 'Moderate Confidence' : 'Low Confidence';

  return { count, rawAvg, adjAvg, unusual, reasons, confidence, confLabel, diversity, olderAvg: Math.round(olderAvg * 100) / 100 };
}

function scoreC1List(dataset){
  const med = 2499;
  return dataset.map(p => {
    const rStats = analyzeRatingPattern(p.events);
    const rtScore = ((rStats.adjAvg - 1) / 4) * 100;
    const valScore = Math.min(100, p.qi * Math.sqrt(med / p.price));
    const finalScore = Math.round((rtScore * 0.35 + p.qi * 0.35 + valScore * 0.15 + rStats.confidence * 0.15) * 10) / 10;
    return { p, rStats, rtScore: Math.round(rtScore * 10) / 10, finalScore };
  }).sort((a, b) => b.finalScore - a.finalScore);
}

function runC1Demo(inject){
  const ds = makeC1Dataset();
  LAB_STATE.c1.before = scoreC1List(ds);
  if (inject){
    const now = Date.now();
    for (let k = 0; k < 30; k++){
      ds[0].events.push({ value: 5, ts: now - (k * 120000), reviewer: 'burst_' + k, source: 'unverified_burst' });
    }
    LAB_STATE.c1.burstInjected = true;
    LAB_STATE.c1.after = scoreC1List(ds);
  } else {
    LAB_STATE.c1.burstInjected = false;
    LAB_STATE.c1.after = null;
  }
  renderTrustLab();
}

/* ===== CHALLENGE 2: TWO USERS, OPPOSITE NEEDS ===== */
const C2_CATALOG = [
  { id: 'c2-1', name: 'SwiftType Compact Keyboard', brand: 'SwiftTech', price: 1499, rating: 4.3, n: 420, qi: 76, qualities: ['durable'], accessibility: false, accNote: 'No tactile markers, no high-contrast legends, no voice/screen-reader mode', specs: { Connection: 'Wired USB', Keys: 'Standard', Build: 'ABS + Steel plate' } },
  { id: 'c2-2', name: 'FlexiDesk Basic Keyboard', brand: 'FlexiDesk', price: 2499, rating: 4.4, n: 180, qi: 78, qualities: ['durable'], accessibility: null, accNote: 'Accessibility support not specified / unverified', specs: { Connection: 'Wireless 2.4G', Keys: 'Chiclet', Build: 'Reinforced Frame' } },
  { id: 'c2-3', name: 'BrailleTouch Tactile Assist Keyboard', brand: 'AccessPro', price: 3899, rating: 4.6, n: 35, qi: 88, qualities: ['durable', 'warranty'], accessibility: true, accNote: 'Verified: Raised Braille & tactile keycaps, high-contrast large print, screen-reader shortcuts', specs: { Connection: 'USB-C + Bluetooth', Keys: 'Tactile + Braille', Warranty: '2 year replacement' } },
  { id: 'c2-4', name: 'VoiceKey Ergonomic Accessible Keyboard', brand: 'ErgoCare', price: 4699, rating: 4.7, n: 22, qi: 90, qualities: ['durable', 'warranty'], accessibility: true, accNote: 'Verified: Split ergonomic layout, programmable macro keys, voice-prompt feedback, high contrast', specs: { Connection: 'Dual Wireless', Keys: 'Low-force Mechanical', Warranty: '3 year onsite' } },
  { id: 'c2-5', name: 'TitanPro Heavy-Duty Keyboard', brand: 'Titan', price: 5499, rating: 4.8, n: 610, qi: 92, qualities: ['durable', 'warranty'], accessibility: true, accNote: 'Verified: High-contrast backlit keys + tactile homing bars', specs: { Connection: 'USB-C', Build: 'CNC Aluminum', Warranty: '2 years' } },
  { id: 'c2-6', name: 'LiteSlim Travel Keyboard', brand: 'LiteGear', price: 1899, rating: 4.1, n: 90, qi: 62, qualities: [], accessibility: false, accNote: 'No accessibility features; thin plastic flex', specs: { Connection: 'Bluetooth', Build: 'Lightweight Plastic' } }
];

function evaluateMandatoryConstraints(p, profile){
  const rejectedReasons = [];
  if (profile.budget > 0 && p.price > profile.budget){
    rejectedReasons.push(`Exceeds budget of ₹${profile.budget.toLocaleString('en-IN')} (price: ₹${p.price.toLocaleString('en-IN')})`);
  }
  if (profile.minRate > 0 && typeof p.rating === 'number' && p.rating < profile.minRate){
    rejectedReasons.push(`Rating ★${p.rating} is below minimum ★${profile.minRate}`);
  }
  (profile.requiredQualities || []).forEach(q => {
    if (!(p.qualities || []).includes(q)){
      rejectedReasons.push(`Missing required quality: ${q}`);
    }
  });
  if (profile.accessibilityRequired){
    if (p.accessibility === false) rejectedReasons.push('Requirement Not Satisfied: Does not support accessibility');
    else if (p.accessibility !== true) rejectedReasons.push('Requirement Not Satisfied: Accessibility support unverified (missing attribute)');
  }
  return { eligible: rejectedReasons.length === 0, rejectedReasons };
}

function runProfileMatching(catalog, profile){
  const eligible = [], rejected = [];
  catalog.forEach(p => {
    const check = evaluateMandatoryConstraints(p, profile);
    if (!check.eligible){
      rejected.push({ p, reasons: check.rejectedReasons });
      return;
    }
    const priceFit = Math.max(0, 100 - (p.price / profile.budget) * 45);
    const rtScore = typeof p.rating === 'number' ? (p.rating / 5) * 100 : 50;
    const accBonus = profile.accessibilityRequired && p.accessibility === true ? 100 : 70;
    let score = 0;
    if (profile.priority === 'lowest'){
      score = Math.round((priceFit * 0.55 + rtScore * 0.20 + p.qi * 0.25) * 10) / 10;
    } else if (profile.priority === 'accessibility'){
      score = Math.round((accBonus * 0.40 + p.qi * 0.30 + rtScore * 0.20 + priceFit * 0.10) * 10) / 10;
    } else {
      score = Math.round((priceFit * 0.35 + p.qi * 0.35 + rtScore * 0.30) * 10) / 10;
    }
    eligible.push({ p, score });
  });
  eligible.sort((a, b) => b.score - a.score || a.p.price - b.p.price);
  return { eligible, rejected };
}

/* ===== CHALLENGE 3: NO RATINGS ALLOWED ===== */
const C3_CATALOG = [
  { id: 'c3-1', name: 'NovaSound Studio Monitor 100', brand: 'NovaSound', price: 4499, rating: 4.1, n: 120, qi: 88, comp: 95, available: 'Available', specs: { Driver: '40mm Neodymium', Impedance: '32 Ohm', Cable: 'Detachable 2m', Warranty: '2 year warranty' }, qualities: ['durable', 'warranty'], missing: [] },
  { id: 'c3-2', name: 'HypeBeat Pop Wireless', brand: 'HypeBeat', price: 4899, rating: 4.8, n: 2400, qi: 68, comp: 72, available: 'Available', specs: { Driver: '30mm', Warranty: '6 months' }, qualities: [], missing: ['Impedance', 'Weight', 'Battery capacity'] },
  { id: 'c3-3', name: 'ClearVoice Pro Headset', brand: 'ClearVoice', price: 3799, rating: 4.4, n: 45, qi: 82, comp: 90, available: 'Available', specs: { Driver: '40mm', Mic: 'Noise-cancelling boom', Warranty: '1 year warranty' }, qualities: ['durable', 'warranty'], missing: ['Carry case'] },
  { id: 'c3-4', name: 'EcoAudio Bamboo Headphones', brand: 'EcoAudio', price: 4999, rating: 4.3, n: 14, qi: 76, comp: 80, available: 'Low Stock', specs: { Material: 'FSC Bamboo', Warranty: '1 year' }, qualities: ['durable'], missing: ['Driver size'] }
];

function scoreC3(catalog, removeRatings){
  const budget = 5000, med = 4499;
  const reqSpecs = ['40mm', 'warranty'];
  const reqQuals = ['durable', 'warranty'];
  return catalog.map(item => {
    const p = removeRatings ? { ...item, rating: null, n: 0 } : item;
    const priceVal = Math.min(100, (100 - (p.price / budget) * 35) * 0.5 + (p.qi * Math.sqrt(med / p.price)) * 0.5);
    const specText = Object.values(p.specs).join(' ').toLowerCase();
    const specMatched = reqSpecs.filter(s => specText.includes(s));
    const specScore = (specMatched.length / reqSpecs.length) * 100;
    const qualMatched = reqQuals.filter(q => p.qualities.includes(q));
    const qualScore = (qualMatched.length / reqQuals.length) * 100;
    const availScore = p.available === 'Available' ? 100 : p.available === 'Low Stock' ? 80 : 0;

    let matchScore = 0;
    if (!removeRatings){
      const rtScore = (p.rating / 5) * 100;
      // 30% Price/Value + 25% Rating + 20% Specs + 15% Qualities + 10% Availability
      matchScore = Math.round((priceVal * 0.30 + rtScore * 0.25 + specScore * 0.20 + qualScore * 0.15 + availScore * 0.10) * 10) / 10;
    } else {
      // Rating removed -> 25% rating weight redistributed proportionally across Price/Value (40%), Specs (26.7%), Qualities (20%), Availability (13.3%)
      matchScore = Math.round((priceVal * 0.40 + specScore * 0.267 + qualScore * 0.20 + availScore * 0.133) * 10) / 10;
    }
    return { p, matchScore, priceVal: Math.round(priceVal), specMatched, qualMatched };
  }).sort((a, b) => b.matchScore - a.matchScore);
}

/* ===== CHALLENGE 4: TOP ITEM DISAPPEARS ===== */
const C4_CATALOG = [
  { id: 'c4-1', name: 'ZenBook Air 14 (16GB / 512GB)', brand: 'ASUS', price: 54990, rating: 4.6, n: 840, qi: 89, status: 'Available', specs: '16GB RAM · 512GB SSD · 1.25 kg', qualities: ['portable', 'durable', 'warranty'] },
  { id: 'c4-2', name: 'IdeaPad Slim 5 (16GB / 512GB)', brand: 'Lenovo', price: 56990, rating: 4.5, n: 620, qi: 85, status: 'Available', specs: '16GB RAM · 512GB SSD · 1.46 kg', qualities: ['portable', 'durable', 'warranty'] },
  { id: 'c4-3', name: 'Pavilion 14 WorkBook (16GB / 512GB)', brand: 'HP', price: 59990, rating: 4.4, n: 510, qi: 81, status: 'Low Stock', specs: '16GB RAM · 512GB SSD · 1.41 kg', qualities: ['portable', 'durable', 'warranty'] },
  { id: 'c4-4', name: 'Inspiron 15 Student (8GB / 256GB)', brand: 'Dell', price: 42990, rating: 4.2, n: 320, qi: 72, status: 'Available', specs: '8GB RAM · 256GB SSD · 1.65 kg', qualities: ['durable', 'warranty'] }
];

function runC4Ranking(){
  const budget = 60000, minRate = 4.0, reqQuals = ['portable', 'durable'];
  const eligible = [];
  const excluded = [];
  C4_CATALOG.forEach(raw => {
    const status = LAB_STATE.c4.unavailableIds.includes(raw.id) ? 'Unavailable' : raw.status;
    const item = { ...raw, status };
    if (status === 'Unavailable' || status === 'Out of Stock'){
      excluded.push({ item, reason: `Status is ${status}` });
      return;
    }
    if (item.price > budget || item.rating < minRate || !reqQuals.every(q => item.qualities.includes(q))){
      excluded.push({ item, reason: 'Does not satisfy mandatory budget/rating/quality constraints' });
      return;
    }
    const priceFit = 100 - (item.price / budget) * 30;
    const rtScore = (item.rating / 5) * 100;
    const availPen = status === 'Low Stock' ? 90 : 100;
    const score = Math.round((priceFit * 0.30 + item.qi * 0.35 + rtScore * 0.25 + availPen * 0.10) * 10) / 10;
    eligible.push({ item, score });
  });
  eligible.sort((a, b) => b.score - a.score);
  return { eligible, excluded };
}

/* ===== CHALLENGE 5: ALL CHOICES FAIL ===== */
const C5_CATALOG = [
  { id: 'c5-1', name: 'ProBook 14 Student (8GB / 512GB)', brand: 'HP', price: 38990, rating: 4.3, specs: ['8GB RAM', '512GB SSD'], qualities: ['durable'], accessibility: true, features: ['Backlit Keyboard'] },
  { id: 'c5-2', name: 'CreatorX Pro 16 (32GB / 1TB)', brand: 'ASUS', price: 94990, rating: 4.7, specs: ['32GB RAM', '1TB SSD'], qualities: ['durable'], accessibility: true, features: ['Backlit Keyboard'] },
  { id: 'c5-3', name: 'MacBook Pro 14 (16GB / 512GB)', brand: 'Apple', price: 164900, rating: 4.9, specs: ['16GB RAM', '512GB SSD'], qualities: ['durable'], accessibility: true, features: ['Backlit Keyboard'] },
  { id: 'c5-4', name: 'ThinkPad Work 14 (16GB / 512GB)', brand: 'Lenovo', price: 62990, rating: 4.6, specs: ['16GB RAM', '512GB SSD'], qualities: ['durable'], accessibility: true, features: ['Backlit Keyboard'] }
];

function validateAllConstraints(catalog, prof){
  const unmet = [];
  if (!catalog.some(p => p.price <= prof.budget)) unmet.push(`Maximum budget: ₹${prof.budget.toLocaleString('en-IN')} (lowest available item is ₹${Math.min(...catalog.map(p => p.price)).toLocaleString('en-IN')})`);
  if (prof.minRate > 0 && !catalog.some(p => p.rating >= prof.minRate)) unmet.push(`Minimum rating: ${prof.minRate} stars (highest available is ★${Math.max(...catalog.map(p => p.rating))})`);
  (prof.requiredSpecs || []).forEach(s => {
    if (!catalog.some(p => p.specs.includes(s))) unmet.push(`Required specification: ${s}`);
  });
  (prof.requiredQualities || []).forEach(q => {
    if (!catalog.some(p => p.qualities.includes(q))) unmet.push(`Required quality: ${q} (not available on any product in this catalogue)`);
  });

  const qualified = catalog.filter(p =>
    p.price <= prof.budget &&
    p.rating >= prof.minRate &&
    (prof.requiredSpecs || []).every(s => p.specs.includes(s)) &&
    (prof.requiredQualities || []).every(q => p.qualities.includes(q)) &&
    (!prof.accessibilityRequired || p.accessibility === true)
  ).map(p => {
    const brandBonus = !prof.brands.length || prof.brands.includes(p.brand) ? 100 : 50;
    const featBonus = !prof.optionalFeatures.length || prof.optionalFeatures.every(f => p.features.includes(f)) ? 100 : 60;
    const score = Math.round(((100 - (p.price / prof.budget) * 35) * 0.45 + (p.rating / 5 * 100) * 0.30 + brandBonus * 0.15 + featBonus * 0.10) * 10) / 10;
    return { p, score };
  }).sort((a, b) => b.score - a.score);

  if (!qualified.length && !unmet.length){
    unmet.push('No single product satisfies all combined constraints simultaneously (e.g. ₹' + prof.budget.toLocaleString('en-IN') + ' budget + ' + (prof.requiredSpecs.join(', ') || 'specs') + ')');
  }
  return { qualified, unmet };
}

/* ===== RENDER TRUST & RELIABILITY LAB ===== */
function renderTrustLab(){
  const tabs = [
    ['c1', '1. Rating Flood'],
    ['c2', '2. Two Users, Opposite Needs'],
    ['c3', '3. No Ratings Allowed'],
    ['c4', '4. Top Item Disappears'],
    ['c5', '5. All Choices Fail']
  ];
  const root = $('#trust-lab');
  if (!root) return;

  let body = '';
  if (LAB_STATE.tab === 'c1') body = renderC1Panel();
  else if (LAB_STATE.tab === 'c2') body = renderC2Panel();
  else if (LAB_STATE.tab === 'c3') body = renderC3Panel();
  else if (LAB_STATE.tab === 'c4') body = renderC4Panel();
  else body = renderC5Panel();

  root.innerHTML = `
    <h1>Trust &amp; Reliability Lab</h1>
    <p class="lead">Interactive live demonstrations proving how The Honest Recommendation System resists manipulation, respects strict user constraints, handles missing data, and adapts to live changes.</p>
    <div class="lab-nav">
      ${tabs.map(([id, label]) => `<button class="lab-tab ${LAB_STATE.tab === id ? 'on' : ''}" data-lab-tab="${id}">${label}</button>`).join('')}
    </div>
    ${body}
  `;
}

function renderC1Panel(){
  const c1 = LAB_STATE.c1;
  const before = c1.before || scoreC1List(makeC1Dataset());
  const after = c1.after;
  const tbl = (list, label) => `
    <div class="card overflow">
      <h3>${label}</h3>
      <table>
        <tr><th>Rank</th><th>Product</th><th>Raw Avg</th><th>Ratings</th><th>Adjusted Influence</th><th>Status &amp; Confidence</th><th>Score</th></tr>
        ${list.map((r, idx) => `
          <tr>
            <td><b>#${idx + 1}</b> ${idx === 0 ? '<span class="status-badge best">Best Match</span>' : ''}</td>
            <td><b>${esc(r.p.name)}</b><br><small style="color:var(--mute)">₹${r.p.price.toLocaleString('en-IN')} · Spec Quality ${r.p.qi}/100</small></td>
            <td>★ ${r.rStats.rawAvg}</td>
            <td>${r.rStats.count}</td>
            <td>★ ${r.rStats.adjAvg} (${r.rtScore})</td>
            <td>
              ${r.rStats.unusual ? `<span class="status-badge unusual">Unusual Rating Activity</span><br>` : ''}
              <span class="status-badge ${r.rStats.confidence >= 70 ? 'ok' : 'lowconf'}">${r.rStats.confLabel} (${r.rStats.confidence}%)</span>
              ${r.rStats.reasons.length ? `<br><small style="color:#b45309">${esc(r.rStats.reasons.join('; '))}</small>` : ''}
            </td>
            <td><b>${r.finalScore}</b></td>
          </tr>`).join('')}
      </table>
    </div>`;

  return `
    <div class="lab-banner">
      <h2>Challenge 1: Rating Flood – Detect Suspicious Rating Bursts</h2>
      <p>An average product suddenly receives 30 identical 5★ ratings in a short window, while a niche product has 5 diverse ratings. Watch how burst detection flags "Unusual Rating Activity" without blindly calling ratings fake or letting the burst dominate.</p>
    </div>
    <div class="lab-controls">
      <button class="btn primary" data-lab-act="c1Inject">⚡ Run Demonstration: Inject 30 Identical 5★ Ratings</button>
      <button class="btn" data-lab-act="c1Reset">Reset Demonstration</button>
    </div>
    ${tbl(before, 'Before Rating Burst (Baseline)')}
    ${after ? `
      <div class="good" style="margin-top:14px">
        <b>Decision Explanation:</b> <b>${esc(after.find(x => x.p.id === 'c1-1').p.name)}</b> jumped from ★3.42 to raw ★${after.find(x => x.p.id === 'c1-1').rStats.rawAvg} after 30 identical 5★ ratings arrived in 24h, triggering <b>Unusual Rating Activity</b>. Its burst influence was down-weighted (adjusted ★${after.find(x => x.p.id === 'c1-1').rStats.adjAvg}) and confidence dropped to <b>${after.find(x => x.p.id === 'c1-1').rStats.confidence}%</b>, so <b>${esc(after[0].p.name)}</b> remains <b>#1 Best Match</b> with 5 diverse ratings.
      </div>
      <div style="margin-top:12px">${tbl(after, 'After 30-Rating Burst Injection')}</div>
    ` : '<div class="notice">Click <b>Run Demonstration</b> above to inject 30 identical 5★ ratings in a 1-hour simulated window and observe the before-and-after ranking.</div>'}
  `;
}

function renderC2Panel(){
  const c2 = LAB_STATE.c2;
  const userA = { name: 'User A (Budget-First)', budget: c2.userABudget, minRate: 4, brands: [], requiredQualities: ['durable'], accessibilityRequired: false, priority: 'lowest' };
  const userB = { name: 'User B (Accessibility-First)', budget: 5000, minRate: 4, brands: [], requiredQualities: ['durable'], accessibilityRequired: true, priority: 'accessibility' };
  const resA = runProfileMatching(C2_CATALOG, userA);
  const resB = runProfileMatching(C2_CATALOG, userB);

  const renderRes = (title, profile, res) => `
    <div class="card">
      <h3>${title}</h3>
      <p style="font-size:.84rem;color:var(--mute)">Budget: <b>₹${profile.budget.toLocaleString('en-IN')}</b> · Priority: <b>${profile.priority}</b> · Required: <b>${profile.requiredQualities.join(', ')}${profile.accessibilityRequired ? ', Accessibility Support (MANDATORY)' : ''}</b></p>
      ${res.eligible.length ? `
        <ol class="rank">
          ${res.eligible.map((r, i) => `
            <li style="flex-direction:column;align-items:flex-start;cursor:default">
              <div style="display:flex;width:100%;justify-content:space-between;align-items:center">
                <span><b>#${i + 1}</b> ${esc(r.p.name)} ${i === 0 ? '<span class="status-badge best">Best Match</span>' : ''}</span>
                <b>${r.score}%</b>
              </div>
              <small style="color:var(--mute)">₹${r.p.price.toLocaleString('en-IN')} · ★${r.p.rating} · ${esc(r.p.accNote)}</small>
            </li>`).join('')}
        </ol>
      ` : '<div class="notice">No eligible products satisfy all mandatory constraints for this profile.</div>'}
      <div class="lab-rejected">
        <h3>Rejected Products (${res.rejected.length})</h3>
        ${res.rejected.map(x => `
          <div class="rej-item">
            <b>${esc(x.p.name)}</b> (₹${x.p.price.toLocaleString('en-IN')}) — <span class="status-badge notsat">Rejected</span><br>
            <small>${esc(x.reasons.join(' · '))}</small>
          </div>`).join('')}
      </div>
    </div>`;

  return `
    <div class="lab-banner">
      <h2>Challenge 2: Two Users, Opposite Needs – Preserve Individual Requirements</h2>
      <p>Mandatory constraints (budget, required qualities, accessibility support) are checked BEFORE scoring. Missing accessibility attributes are never assumed to be supported.</p>
    </div>
    <div class="card">
      <div class="lab-controls">
        <button class="btn ${c2.activeUser === 'A' ? 'primary' : ''}" data-lab-act="c2UserA">View User A</button>
        <button class="btn ${c2.activeUser === 'B' ? 'primary' : ''}" data-lab-act="c2UserB">View User B</button>
        <label style="flex-direction:row;align-items:center;gap:8px;margin-left:auto">
          Change User A Budget (₹):
          <input type="number" id="c2BudgetInput" value="${c2.userABudget}" min="500" step="500" style="width:120px">
          <button class="btn primary" data-lab-act="c2ApplyBudget">Update User A</button>
        </label>
        <button class="btn" data-lab-act="c2Reset">Reset Demonstration</button>
      </div>
      <div class="lab-split">
        ${renderRes('User A Results', userA, resA)}
        ${renderRes('User B Results', userB, resB)}
      </div>
    </div>
  `;
}

function renderC3Panel(){
  const c3 = LAB_STATE.c3;
  const orig = scoreC3(C3_CATALOG, false);
  const noRate = c3.ratingsRemoved ? scoreC3(C3_CATALOG, true) : null;
  const top = noRate ? noRate[0] : null;

  return `
    <div class="lab-banner">
      <h2>Challenge 3: No Ratings Allowed – Recommend Without Popularity</h2>
      <p>When all customer ratings are removed, the engine removes rating weight (25%) and redistributes it across price/value, verified specifications, required qualities, and availability without inventing fake ratings.</p>
    </div>
    <div class="lab-controls">
      <button class="btn primary" data-lab-act="c3Toggle">${c3.ratingsRemoved ? 'Restore Ratings' : '🚫 Run Demonstration: Remove All Customer Ratings'}</button>
      <button class="btn" data-lab-act="c3Reset">Reset Demonstration</button>
    </div>
    ${c3.ratingsRemoved ? `<div class="notice"><b>Customer ratings unavailable – recommendation based on product information, price and specifications.</b></div>` : ''}
    <div class="lab-split">
      <div class="card overflow">
        <h3>Original Ranking (With Ratings)</h3>
        <table>
          <tr><th>Rank</th><th>Product</th><th>Rating</th><th>Score</th></tr>
          ${orig.map((r, i) => `<tr><td>#${i+1}</td><td><b>${esc(r.p.name)}</b><br><small>₹${r.p.price.toLocaleString('en-IN')}</small></td><td>★${r.p.rating} (${r.p.n})</td><td><b>${r.matchScore}%</b></td></tr>`).join('')}
        </table>
      </div>
      <div class="card overflow">
        <h3>${noRate ? 'New Ranking (All Ratings Removed)' : 'Click Run Demonstration to strip ratings'}</h3>
        ${noRate ? `
          <table>
            <tr><th>Rank</th><th>Product</th><th>Rating</th><th>Match %</th></tr>
            ${noRate.map((r, i) => `<tr><td><b>#${i+1}</b> ${i===0?'<span class="status-badge best">Best Match</span>':''}</td><td><b>${esc(r.p.name)}</b><br><small>₹${r.p.price.toLocaleString('en-IN')} · ${esc(r.p.available)}</small></td><td><span class="na">Unavailable</span></td><td><b>${r.matchScore}%</b></td></tr>`).join('')}
          </table>
        ` : '<p class="lead">Notice how in the original ranking, <b>HypeBeat Pop Wireless</b> has 2,400 ratings (★4.8) despite lower spec quality (68/100).</p>'}
      </div>
    </div>
    ${top ? `
      <div class="good" style="margin-top:14px">
        <h3>Why <b>${esc(top.p.name)}</b> is #1 Without Ratings:</h3>
        <ul>
          <li><b>Price vs Budget:</b> ₹${top.p.price.toLocaleString('en-IN')} fits within the ₹5,000 budget with strong value-for-money (Price/Value score: ${top.priceVal}/100).</li>
          <li><b>Matching Specifications:</b> Satisfies ${esc(top.specMatched.join(', '))} (${Object.entries(top.p.specs).map(([k,v]) => `${k}: ${v}`).join(' · ')}).</li>
          <li><b>Verified Required Qualities:</b> ${esc(top.qualMatched.join(', '))}.</li>
          <li><b>Availability:</b> ${esc(top.p.available)}.</li>
          <li><b>Missing Information:</b> ${top.p.missing.length ? esc(top.p.missing.join(', ')) : 'None — complete specification sheet'}.</li>
        </ul>
      </div>
    ` : ''}
  `;
}

function renderC4Panel(){
  const res = runC4Ranking();
  const top = res.eligible[0];
  return `
    <div class="lab-banner">
      <h2>Challenge 4: Top Item Disappears – Dynamic Availability &amp; Re-Ranking</h2>
      <p>Search constraints: <b>Laptop · Budget ≤ ₹60,000 · Min Rating ★4.0 · Required: Portable, Durable</b>. Simulate the #1 product going unavailable and watch the system re-rank remaining eligible items without relaxing constraints.</p>
    </div>
    <div class="lab-controls">
      <button class="btn primary" data-lab-act="c4KillTop" ${!top ? 'disabled' : ''}>🚫 Simulate Product Unavailable${top ? ` (#1: ${esc(top.item.name.split('(')[0].trim())})` : ''}</button>
      <button class="btn" data-lab-act="c4Reset">Reset Demonstration</button>
    </div>
    ${LAB_STATE.c4.prevTop ? `
      <div class="notice">
        <b>Previous #1 Recommendation:</b> ${esc(LAB_STATE.c4.prevTop)} → New Status: <span class="status-badge unavail">Unavailable</span><br>
        ${top ? `<b>New Best Match:</b> ${esc(top.item.name)} (₹${top.item.price.toLocaleString('en-IN')}, ★${top.item.rating}, Score ${top.score}%) — selected because it is the highest-scoring remaining item that still satisfies ≤ ₹60,000, ★4.0+, Portable, and Durable.` : ''}
      </div>
    ` : ''}
    ${res.eligible.length ? `
      <div class="card overflow">
        <h3>Eligible Products (${res.eligible.length})</h3>
        <table>
          <tr><th>Rank</th><th>Product</th><th>Price</th><th>Rating</th><th>Availability</th><th>Match %</th></tr>
          ${res.eligible.map((r, i) => `
            <tr>
              <td><b>#${i+1}</b> ${i===0?'<span class="status-badge best">Best Match</span>':''}</td>
              <td><b>${esc(r.item.name)}</b><br><small>${esc(r.item.specs)}</small></td>
              <td>₹${r.item.price.toLocaleString('en-IN')}</td>
              <td>★${r.item.rating}</td>
              <td><span class="avail-pill ${r.item.status.split(' ')[0]}">${esc(r.item.status)}</span></td>
              <td><b>${r.score}%</b></td>
            </tr>`).join('')}
        </table>
      </div>
    ` : `<div class="notice"><b>No suitable alternative is currently available.</b> All remaining products either exceed ₹60,000, fall below ★4.0, or lack required qualities.</div>`}
    ${res.excluded.length ? `
      <div class="lab-rejected">
        <h3>Excluded / Unavailable Products (${res.excluded.length})</h3>
        ${res.excluded.map(x => `<div class="rej-item"><b>${esc(x.item.name)}</b> (₹${x.item.price.toLocaleString('en-IN')}) — <span class="status-badge unavail">${esc(x.item.status)}</span> · <small>${esc(x.reason)}</small></div>`).join('')}
      </div>
    ` : ''}
  `;
}

function renderC5Panel(){
  const prof = LAB_STATE.c5.profile;
  const res = validateAllConstraints(C5_CATALOG, prof);
  return `
    <div class="lab-banner">
      <h2>Challenge 5: All Choices Fail – Handle Impossible Preference Combinations Honestly</h2>
      <p>When no product satisfies all required conditions, the system stops, explains the exact unmet constraints, separates Non-Negotiable vs Negotiable rules, and never auto-relaxes without user permission.</p>
    </div>
    <div class="card">
      <div class="lab-controls" style="justify-content:space-between">
        <div>
          <b>Active Constraints:</b> Budget ₹${prof.budget.toLocaleString('en-IN')} · Min Rating ★${prof.minRate} · Specs: ${esc(prof.requiredSpecs.join(', ') || 'None')} · Qualities: ${esc(prof.requiredQualities.join(', ') || 'None')} · Brands: ${esc(prof.brands.join(', ') || 'Any')} · Optional: ${esc(prof.optionalFeatures.join(', ') || 'None')}
        </div>
        <button class="btn" data-lab-act="c5Reset">Reset Demonstration</button>
      </div>
      ${res.qualified.length ? `
        <div class="good"><b>${res.qualified.length} eligible product(s) found</b> after your explicit relaxation!</div>
        <div class="card overflow" style="margin-top:10px">
          <table>
            <tr><th>Rank</th><th>Product</th><th>Brand</th><th>Price</th><th>Rating</th><th>Specs</th><th>Match %</th></tr>
            ${res.qualified.map((r, i) => `
              <tr>
                <td><b>#${i+1}</b> ${i===0?'<span class="status-badge best">Best Match</span>':''}</td>
                <td><b>${esc(r.p.name)}</b></td>
                <td>${esc(r.p.brand)}</td>
                <td>₹${r.p.price.toLocaleString('en-IN')}</td>
                <td>★${r.p.rating}</td>
                <td>${esc(r.p.specs.join(', '))}</td>
                <td><b>${r.score}%</b></td>
              </tr>`).join('')}
          </table>
        </div>
      ` : `
        <div class="notice">
          <h3 style="margin:0 0 6px;color:#991b1b">No products currently match all your required conditions.</h3>
          <p style="margin:0 0 6px">Unmet requirements in the available catalogue:</p>
          <ul style="margin:0;padding-left:18px">${res.unmet.map(u => `<li><b>${esc(u)}</b></li>`).join('')}</ul>
        </div>
        ${LAB_STATE.c5.refused ? '<div class="lab-rejected"><b>User chose not to relax constraints.</b> Honest no-match result preserved — no unsuitable products shown.</div>' : ''}
        <div class="relax-box">
          <b>Would you like to relax any condition? (Nothing changes without your permission)</b>
          <div class="relax-group">
            <div class="relax-col">
              <h4>🔒 Non-Negotiable (Requires Explicit Permission)</h4>
              <div class="relax-actions">
                ${prof.budget < 65000 ? `<button class="btn" data-lab-act="c5Budget">Increase budget to ₹65,000</button>` : ''}
                ${prof.requiredQualities.length ? `<button class="btn" data-lab-act="c5RmQual">Remove required quality (Waterproof)</button>` : ''}
                ${prof.requiredSpecs.includes('32GB RAM') ? `<button class="btn" data-lab-act="c5RelaxRam">Change 32GB RAM → 16GB RAM</button>` : ''}
              </div>
            </div>
            <div class="relax-col">
              <h4>🔓 Negotiable Preferences</h4>
              <div class="relax-actions">
                ${prof.minRate > 4 ? `<button class="btn" data-lab-act="c5LowerRate">Lower minimum rating to 4.5★</button>` : ''}
                ${prof.brands.length ? `<button class="btn" data-lab-act="c5RelaxBrand">Relax preferred brand (Any)</button>` : ''}
                ${prof.optionalFeatures.length ? `<button class="btn" data-lab-act="c5RmFeat">Remove optional feature</button>` : ''}
                <button class="btn" style="color:var(--red)" data-lab-act="c5Refuse">Keep all conditions (Do not relax)</button>
              </div>
            </div>
          </div>
        </div>
      `}
    </div>
  `;
}

document.addEventListener('click', e => {
  const lt = e.target.closest('[data-lab-tab]');
  if (lt){ LAB_STATE.tab = lt.dataset.labTab; renderTrustLab(); return; }
  const la = e.target.closest('[data-lab-act]');
  if (!la) return;
  const act = la.dataset.labAct;
  if (act === 'c1Inject') runC1Demo(true);
  else if (act === 'c1Reset') runC1Demo(false);
  else if (act === 'c2UserA'){ LAB_STATE.c2.activeUser = 'A'; renderTrustLab(); }
  else if (act === 'c2UserB'){ LAB_STATE.c2.activeUser = 'B'; renderTrustLab(); }
  else if (act === 'c2ApplyBudget'){
    const v = Number(($('#c2BudgetInput') || {}).value);
    if (v > 0){ LAB_STATE.c2.userABudget = v; renderTrustLab(); }
  }
  else if (act === 'c2Reset'){ LAB_STATE.c2 = { activeUser:'A', userABudget:3000, ran:false }; renderTrustLab(); }
  else if (act === 'c3Toggle'){ LAB_STATE.c3.ratingsRemoved = !LAB_STATE.c3.ratingsRemoved; renderTrustLab(); }
  else if (act === 'c3Reset'){ LAB_STATE.c3.ratingsRemoved = false; renderTrustLab(); }
  else if (act === 'c4KillTop'){
    const cur = runC4Ranking();
    if (cur.eligible.length){
      LAB_STATE.c4.prevTop = cur.eligible[0].item.name;
      LAB_STATE.c4.unavailableIds.push(cur.eligible[0].item.id);
      renderTrustLab();
    }
  }
  else if (act === 'c4Reset'){ LAB_STATE.c4 = { unavailableIds:[], ran:false, prevTop:null }; renderTrustLab(); }
  else if (act === 'c5Budget'){ LAB_STATE.c5.profile.budget = 65000; LAB_STATE.c5.refused = false; renderTrustLab(); }
  else if (act === 'c5RmQual'){ LAB_STATE.c5.profile.requiredQualities = []; LAB_STATE.c5.refused = false; renderTrustLab(); }
  else if (act === 'c5RelaxRam'){ LAB_STATE.c5.profile.requiredSpecs = ['16GB RAM']; LAB_STATE.c5.refused = false; renderTrustLab(); }
  else if (act === 'c5LowerRate'){ LAB_STATE.c5.profile.minRate = 4.5; LAB_STATE.c5.refused = false; renderTrustLab(); }
  else if (act === 'c5RelaxBrand'){ LAB_STATE.c5.profile.brands = []; LAB_STATE.c5.refused = false; renderTrustLab(); }
  else if (act === 'c5RmFeat'){ LAB_STATE.c5.profile.optionalFeatures = []; LAB_STATE.c5.refused = false; renderTrustLab(); }
  else if (act === 'c5Refuse'){ LAB_STATE.c5.refused = true; renderTrustLab(); }
  else if (act === 'c5Reset'){
    LAB_STATE.c5 = {
      ran: false, refused: false,
      profile: { name:'Gaming Laptop', budget:2000, minRate:5, brands:['Apple'], optionalFeatures:['Backlit Keyboard'], requiredSpecs:['32GB RAM'], requiredQualities:['Waterproof'], accessibilityRequired:true }
    };
    renderTrustLab();
  }
});
