// Une fonction, pas un simple bloc : l'ancien Safari ne voit pas les variables d'un bloc depuis ses fonctions
(() => {
// ---------- données ----------
const $ = s => document.querySelector(s), app = $('#app'), DAY = 864e5, GAP = [1, 3, 7, 16, 30];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const LIB = typeof BIBLIO === 'undefined' ? [] : BIBLIO.map(b => ({ id: b.id, name: b.name, rows: b.tx.trim().split('\n').map(l => { const [en, fr] = l.split('\t'); return { en, fr } }) }));
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('vocab.' + k)) ?? d } catch { return d } };
const store = (k, v) => { try { localStorage.setItem('vocab.' + k, JSON.stringify(v)) } catch {} };
const shuf = a => { a = [...a]; for (let i = a.length; i > 1;) { const j = Math.random() * i-- | 0; [a[i], a[j]] = [a[j], a[i]] } return a };
const cards = (id, rows) => rows.map(([en, fr, o], i) => ({ id: `${id}-${i}`, en, fr, ...(o && { o }) }));
const BASE = WORDS.map((t, i) => ({ id: 'p' + (i + 1), name: 'Partie ' + (i + 1), cards: cards('p' + (i + 1), t.split('\n').map(l => l.split(' = '))) }));
const ALL = { id: 'all', name: 'Les 4 parties', cards: BASE.flatMap(l => l.cards) };
let P = load('prog', {}), own = load('lists', []);   // P[carte] = {l niveau 0-2, n rappels réussis, t dernière réussite, s étoile, u modifié}
let st = { v: 'home', list: 'p1', dir: 'fe', kind: 'mix', q: '', s: null, ci: 0, cf: false, only: false, cj: [], cm: [], ...load('set', {}) };
// « tout mélanger » : les parties d'Anglais business réunies, avec leur propre progression (mixhec-<partie><rang>)
const lists = () => { const mine = own.map(l => ({ ...l, cards: cards(l.id, l.rows.map(r => [r.en, r.fr, r.o])) })), hec = mine.filter(l => /^cbhec\d$/.test(l.id)).sort((a, b) => a.id < b.id ? -1 : 1);
  return [...BASE, ...(BASE.length ? [ALL] : []), ...(hec.length > 1 ? [{ id: 'mixhec', name: hec.length === 4 ? 'Anglais business, les 4 parties' : 'Anglais business, tout mélangé', cards: hec.flatMap(l => l.cards.map((c, i) => ({ ...c, id: 'mixhec-' + (l.id.slice(-1) * 1000 + i) }))) }] : []), ...mine] };
const L = () => lists().find(l => l.id === st.list) || lists()[0] || { id: '', name: '', cards: [] };
let byId = {}; const index = () => { byId = {}; lists().forEach(l => l.cards.forEach(c => byId[c.id] = c)) }; index();
const pr = id => P[id] || { l: 0, n: 0, t: 0, s: 0, u: 0 };
const due = id => { const p = pr(id); return p.l > 1 && Date.now() >= p.t + GAP[Math.min(p.n, 4)] * DAY };
const listOf = id => id.split('-')[0];
const up = (id, x) => { P[id] = { ...pr(id), ...x, u: Date.now() }; store('prog', P); mark('prog-' + listOf(id)) };
const pct = l => l.cards.length ? Math.round(l.cards.reduce((a, c) => a + pr(c.id).l, 0) / l.cards.length * 50) : 0;
const keep = () => store('set', { list: st.list, dir: st.dir, kind: st.kind });

// ---------- jeu : XP, objectif, série de jours, badges ----------
// G.d[appareil][jour] = XP : chaque appareil n'écrit que sa ligne, donc la fusion garde tout
const DEV = load('dev', '') || Math.random().toString(36).slice(2, 10); store('dev', DEV);
let G = { d: {}, ok: {}, b: {}, t: {}, goal: 50, snd: 0, gu: 0, ...load('game', {}) };
const day = (o = 0) => { const d = new Date(); d.setDate(d.getDate() + o); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };
const dayXp = k => Object.values(G.d).reduce((a, x) => a + (x[k] || 0), 0), total = () => Object.values(G.d).reduce((a, x) => a + Object.values(x).reduce((p, q) => p + q, 0), 0);
const level = x => Math.floor((1 + Math.sqrt(1 + x / 12.5)) / 2), floorOf = n => 50 * n * (n - 1);
const streak = () => { let i = G.ok[day()] ? 0 : -1, n = 0; while (G.ok[day(i)]) { n++; i-- } return n };
const known = () => new Set(Object.keys(P).filter(id => byId[id] && P[id].l > 1).map(id => byId[id].en + '|' + byId[id].fr)).size;   // un mot compté une seule fois
const BADGES = [['first', 'Premier pas', 'Terminer une série'], ['goal', 'Objectif atteint', 'Remplir l’objectif du jour'], ['step', 'Étape franchie', 'Maîtriser tous les mots d’une étape'], ['perfect', 'Sans faute', 'Finir une série sans erreur'], ['combo', 'Combo 15', 'Donner 15 bonnes réponses d’affilée'], ['s3', '3 jours', 'Atteindre l’objectif 3 jours de suite'], ['s7', 'Une semaine', 'Atteindre l’objectif 7 jours de suite'], ['s30', 'Un mois', 'Atteindre l’objectif 30 jours de suite'], ['k50', '50 mots', 'Maîtriser 50 mots'], ['k150', '150 mots', 'Maîtriser 150 mots'], ['test', 'Mention', 'Avoir au moins 16 sur 20 à un test de 10 questions ou plus'], ['fast', 'Éclair', 'Finir le jeu Associer (6 paires) en moins de 20 secondes']];
const keepG = () => { store('game', G); mark('game') };
function mergeG(o) {
  const D = /^\d{4}-\d\d-\d\d$/, num = x => Number.isFinite(+x) ? Math.max(0, Math.min(1e6, +x)) : 0;
  for (const [v, m] of Object.entries(o.d || {})) if (/^[a-z0-9]{1,16}$/.test(v)) { const t = G.d[v] = { ...G.d[v] }; for (const [k, x] of Object.entries(m || {})) if (D.test(k)) t[k] = Math.max(t[k] || 0, num(x)) }
  for (const k in o.ok || {}) if (D.test(k)) G.ok[k] = 1;
  for (const [k] of BADGES) if (o.b?.[k]) G.b[k] = Math.min(G.b[k] || Infinity, num(o.b[k]) || 1);
  for (const [k, x] of Object.entries(o.t || {})) if (/^[a-z0-9]+$/.test(k)) G.t[k] = Math.max(G.t[k] || 0, Math.min(20, num(x)));
  if ((o.gu || 0) > G.gu) Object.assign(G, { goal: [30, 50, 100].includes(+o.goal) ? +o.goal : 50, snd: o.snd ? 1 : 0, gu: num(o.gu) });
  store('game', G);
}
const toasts = [];
function toast(t, sub, ic) { toasts.push([t, sub, ic]); if (toasts.length === 1) pop() }
function pop() {
  if (!toasts.length) return; const [t, sub, ic] = toasts[0], e = document.createElement('div');
  e.className = 'toast'; e.setAttribute('role', 'status'); e.innerHTML = `${ic}<span><b>${t}</b>${sub}</span>`; document.body.append(e);
  setTimeout(() => { e.remove(); toasts.shift(); pop() }, 2600);
}
function party() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const e = document.createElement('div'); e.className = 'party'; e.setAttribute('aria-hidden', 'true');
  e.innerHTML = Array.from({ length: 36 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${['#4255ff', '#ffcd1f', '#3ccfcf', '#ff9500', '#23b26d'][i % 5]};animation-delay:${Math.random() * .5}s;--r:${Math.random() * 900 - 450}deg"></i>`).join('');
  document.body.append(e); setTimeout(() => e.remove(), 3000);
}
let ac; const beep = ok => { if (!G.snd) return; try { ac = ac || new AudioContext(); ac.resume(); (ok ? [660, 880] : [220]).forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * .09; o.frequency.value = f; g.gain.setValueAtTime(.08, t); g.gain.exponentialRampToValueAtTime(.001, t + .2); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .2) }) } catch {} };
function award(x, ...won) {
  const k = day(), a = level(total()), m = G.d[DEV] = { ...G.d[DEV] }; m[k] = (m[k] || 0) + x;
  if (dayXp(k) >= G.goal && !G.ok[k]) { G.ok[k] = 1; const n = streak(); toast('Objectif du jour atteint', n > 1 ? `Série de ${n} jours` : 'Reviens demain pour lancer ta série', I.flame); party(); won.push('goal') }
  const n = streak(), w = known(), b = level(total()); if (b > a) toast('Niveau ' + b, 'Tu progresses bien', I.bolt);
  if (n >= 3) won.push('s3'); if (n >= 7) won.push('s7'); if (n >= 30) won.push('s30'); if (w >= 50) won.push('k50'); if (w >= 150) won.push('k150');
  for (const [id, t] of BADGES) if (won.includes(id) && !G.b[id]) { G.b[id] = Date.now(); toast('Badge gagné', t, I.medal) }
  keepG();
}

// ---------- synchronisation entre appareils (code secret, sans compte) ----------
const LOCAL = true, WEB = /^https?:/.test(location.protocol) && 'CompressionStream' in window;
const say = t => { $('#st').textContent = t };
const API = 'https://klpsftuwfbvpendgersd.supabase.co/rest/v1/rpc/quizy_', KEY = 'sb_publishable_i-DK2uJeeZxpMmlwSJhPdg_6rrgsJZk';   // clé publique : n'ouvre que les 4 fonctions
const CLOUD = /^https?:/.test(location.protocol) && !!window.crypto?.getRandomValues;
const rpc = async (f, body) => { const r = await fetch(API + f, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout?.(12000) }); if (!r.ok) throw r.status; const t = await r.text(); return t ? JSON.parse(t) : null };
let X = load('del', {}), code = load('code', ''), sent = '', busy = false, again = false;
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
const newCode = () => { let c = ''; while (c.length < 20) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 248 && c.length < 20) c += ABC[b % 31]; return c };
const readCode = s => { const c = String(s).split('#sync=').pop().toLowerCase().replace(/[^a-z0-9]/g, ''); return /^[a-hj-km-np-z2-9]{20}$/.test(c) ? c : '' };
const snapshot = () => ({ prog: P, lists: own, game: G, del: X });
// fusion : la modification la plus récente de chaque carte gagne, une liste supprimée reste supprimée
const row = x => ({ en: String(x.en), fr: String(x.fr), ...(Array.isArray(x.o) && { o: x.o.slice(0, 6).map(String) }) });
function absorb(d) {
  const num = x => Number.isFinite(+x) ? +x : 0, before = JSON.stringify([P, own, G]);
  for (const [i, t] of Object.entries(d.del || {})) if (/^c[a-z0-9]+$/.test(i)) X[i] = Math.max(X[i] || 0, num(t));
  const alive = l => (l.a || 0) >= (X[l.id] || 0);
  const all = new Map(own.map(l => [l.id, l]));
  for (const l of d.lists || []) if (/^c[a-z0-9]+$/.test(l.id) && Array.isArray(l.rows) && !(all.get(l.id)?.a >= num(l.a))) all.set(l.id, { id: l.id, name: String(l.name).slice(0, 60), rows: l.rows.slice(0, 1000).map(row), a: num(l.a) });
  own = [...all.values()].filter(alive);
  for (const [c, p] of Object.entries(d.prog || {})) if (/^[a-z0-9]+-\d+$/.test(c) && p && num(p.u) > pr(c).u) P[c] = { l: Math.max(0, Math.min(2, num(p.l) | 0)), n: Math.max(0, num(p.n) | 0), t: num(p.t), s: p.s ? 1 : 0, u: num(p.u) };
  for (const c in P) if (X[listOf(c)] >= P[c].u) delete P[c];
  if (d.game && typeof d.game === 'object') mergeG(d.game);
  index(); store('del', X); store('lists', own); store('prog', P);
  return JSON.stringify([P, own, G]) !== before;
}
async function cloud() {
  if (!CLOUD || !code) return;
  if (busy) { again = true; return }
  busy = true; const c = code;
  try {
    const d = await rpc('get', { p_code: c }); if (c !== code) return;
    const changed = d ? absorb(d) : false, now = JSON.stringify(snapshot());
    if (now !== sent || !d) { await rpc('put', { p_code: c, p_data: JSON.parse(now) }); sent = now }
    store('at', Date.now()); say('');
    if (changed && /^(home|set|path|game|lib|app)$/.test(st.v) && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) draw();
    else if (st.v === 'app' && $('#at')) $('#at').textContent = since();
  } catch (e) { if (st.v === 'app' && $('#at')) $('#at').textContent = 'La synchro n’a pas marché. Vérifie ta connexion, elle réessaiera toute seule.' }
  finally { busy = false; if (again) { again = false; cloud() } }
}
const since = () => { const t = load('at', 0); return t ? 'Dernière synchro : ' + new Date(t).toLocaleString('fr-BE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'Synchro en cours…' };
const mark = () => { if (!CLOUD || !code) return; clearTimeout(mark.t); mark.t = setTimeout(cloud, 2500) };
function link(c) { code = c; store('code', c); store('at', 0); sent = ''; cloud() }
addEventListener('online', cloud); document.addEventListener('visibilitychange', cloud);
const sync = () => { try { localStorage.setItem('vocab.ok', '1'); say('') } catch { say('Ton navigateur bloque l’enregistrement : ta progression sera perdue à la fermeture.') } navigator.storage?.persist?.(); cloud() };

// ---------- installation et sauvegarde ----------
let prompt = null; const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; if (st.v === 'app') draw() });
addEventListener('appinstalled', () => { prompt = null; if (st.v === 'app') draw() });
if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js');
const backup = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'quizy', v: 1, prog: P, lists: own, game: G })], { type: 'application/json' }));
  a.download = 'quizy-sauvegarde.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
async function restore(file) {
  try {
    const d = JSON.parse(await file.text()); if (d.app !== 'quizy' || typeof d.prog !== 'object' || !Array.isArray(d.lists)) throw 0;
    const num = x => Number.isFinite(+x) ? +x : 0;
    for (const l of d.lists) if (/^c[a-z0-9]+$/.test(l.id) && Array.isArray(l.rows) && !own.some(o => o.id === l.id)) own.push({ id: l.id, name: String(l.name).slice(0, 60), rows: l.rows.slice(0, 1000).map(row), a: Date.now() });
    index();
    // ancienne version avec les mots HEC inclus : ses cartes p1-0… deviennent celles de la bibliothèque
    for (const c of Object.keys(d.prog)) { const m = c.match(/^p([1-4])-(\d+)$/); if (m && !byId[c] && LIB.some(b => b.id === 'hec' + m[1])) { addLib('hec' + m[1]); d.prog['cbhec' + m[1] + '-' + m[2]] = d.prog[c] } }
    for (const [c, p] of Object.entries(d.prog)) if (byId[c] && p && num(p.u) > pr(c).u) P[c] = { l: Math.max(0, Math.min(2, num(p.l) | 0)), n: Math.max(0, num(p.n) | 0), t: num(p.t), s: p.s ? 1 : 0, u: num(p.u) };
    if (d.game && typeof d.game === 'object') mergeG(d.game);
    store('lists', own); store('prog', P); st.msg = 'Sauvegarde récupérée.'; if (LOCAL) mark();
  } catch { st.msg = 'Ce fichier n’est pas une sauvegarde Quizy.' }
  draw();
}

// ---------- correction ----------
const norm = s => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").replace(/[-–]/g, ' ').replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim()
  .replace(/^(to|an?|the|les?|la|une?|des) (?=.)/, '').replace(/^l'(?=.)/, '').replace(/iz(e|ing|ation)/g, 'is$1');
const forms = s => [s, ...s.split(' / ')].flatMap(x => [x, x.replace(/\([^)]*\)/g, ' '), ...(x.match(/\b[A-Z]{2,5}\b(?=\))/g) || [])]).map(norm).filter(Boolean);
const lev = (a, b) => { let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let d = r[0]; r[0] = i; for (let j = 1; j <= b.length; j++) { const t = r[j]; r[j] = Math.min(r[j] + 1, r[j - 1] + 1, d + (a[i - 1] !== b[j - 1])); d = t } } return r[b.length] };
const ask = q => byId[q.id][q.dir === 'fe' ? 'fr' : 'en'], ans = q => byId[q.id][q.dir === 'fe' ? 'en' : 'fr'];
// 0 faux, 1 juste, 2 juste avec une petite faute
function check(text, q) {
  const t = norm(text), k = q.dir === 'fe' ? 'en' : 'fr', pk = k === 'en' ? 'fr' : 'en'; if (!t) return 0;
  const same = Object.values(byId).filter(c => c.id === q.id || norm(c[pk]) === norm(ask(q)));
  const f = same.flatMap(c => forms(c[k])); if (f.includes(t)) return 1;
  if (Object.values(byId).some(c => forms(c[k]).includes(t))) return 0;
  return f.some(x => x.length > 4 && lev(t, x) <= (x.length > 11 ? 2 : 1)) ? 2 : 0;
}
function mk(id, type, pool) {
  if (byId[id].o) return { id, type: 'qcm', dir: 'ef', opts: byId[id].o };   // question à choix multiple : choix dans l'ordre d'origine
  const q = { id, type, dir: st.dir === 'mix' ? (Math.random() < .5 ? 'fe' : 'ef') : st.dir };
  if (type === 'write') return q;
  const right = ans(q), verb = /^to /.test(byId[id].en), k = q.dir === 'fe' ? 'en' : 'fr', src = (pool.length > 7 ? pool : [...pool, ...Object.values(byId)]).filter(c => !c.o);
  const o = [...new Set(shuf(src).sort((a, b) => (/^to /.test(b.en) === verb) - (/^to /.test(a.en) === verb)).filter(c => norm(c[k]) !== norm(right) && norm(c[k === 'en' ? 'fr' : 'en']) !== norm(ask(q))).map(c => c[k]))];
  if (type === 'tf') { q.truth = !o.length || Math.random() < .5; q.shown = q.truth ? right : o[0] } else q.opts = shuf([right, ...o.slice(0, 3)]);
  return q;
}
const speak = id => { try { const u = new SpeechSynthesisUtterance(byId[id].en.replace(/ \/ /g, ', ')); u.lang = 'en-GB'; speechSynthesis.cancel(); speechSynthesis.speak(u) } catch {} };

// ---------- apprendre ----------
const steps = l => { const n = Math.max(1, Math.round(l.cards.length / 10)), z = Math.ceil(l.cards.length / n); return Array.from({ length: n }, (_, i) => l.cards.slice(i * z, i * z + z)).filter(x => x.length) };
const doneStep = c => c.every(x => pr(x.id).l > 1), nextStep = l => steps(l).findIndex(c => !doneStep(c) || c.some(x => due(x.id)));
function round() {
  const s = st.s, all = s.only ? s.only.map(i => byId[i]).filter(Boolean) : s.step != null ? steps(L())[s.step] || [] : L().cards; let ids; s.gain = 0; s.combo = s.combo || 0;
  if (s.only) ids = s.left.splice(0, 7);
  else {
    const g = f => shuf(all.filter(c => f(c.id)).map(c => c.id)), d = g(due), one = g(i => pr(i).l === 1), z = all.filter(c => !pr(c.id).l).map(c => c.id);
    ids = [...new Set([...d.slice(0, 3), ...one.slice(0, 4), ...z, ...one, ...d])].slice(0, 7);
  }
  Object.assign(s, { queue: shuf(ids), i: 0, ok: 0, miss: [], n: ids.length, end: !ids.length, sum: false, was: s.step != null && doneStep(all) }); ids.length && nextQ();
}
function nextQ() {
  const s = st.s, id = s.queue[s.i]; s.res = null; s.text = '';
  if (!id) {
    s.sum = true; const won = ['first'], x = 5 + (s.miss.length ? 0 : 3); if (!s.miss.length && s.n > 3) won.push('perfect');
    s.clear = s.step != null && !s.was && steps(L())[s.step].every(c => pr(c.id).l > 1); if (s.clear) { won.push('step'); party() }
    s.gain += x; award(x, ...won); return;
  }
  s.q = mk(id, st.kind === 'mix' ? (pr(id).l ? 'write' : 'qcm') : st.kind, L().cards);
}
function grade(r, given) {
  const s = st.s, id = s.q.id, p = pr(id); s.old = { ...p }; s.res = { r, given }; const x = !r ? 0 : p.l > 1 && !due(id) ? 1 : s.q.type === 'write' ? 3 : 2; s.res.x = x; if (r) s.combo = (s.combo || 0) + 1; else { s.lost = s.combo || 0; s.combo = 0 } beep(r);
  if (r) { s.ok++; up(id, p.l < 1 ? { l: 1 } : { l: 2, n: p.l > 1 ? p.n + 1 : 0, t: Date.now() }) }
  else { if (!s.miss.includes(id)) s.miss.push(id); s.queue.push(id); up(id, { l: Math.min(p.l, 1) }) }
  if (r) { s.gain += x; award(x, ...(s.combo >= 15 ? ['combo'] : [])) }
  draw();
  if (r === 1) { const q = s.q; setTimeout(() => { if (st.s === s && s.q === q && s.res) { s.i++; nextQ(); draw() } }, 1000) }
}
const start = (v, s = {}) => { st.v = v; st.s = s; if (v === 'learn') { if (s.only) s.left = [...s.only]; round() } go() };
const go = () => { draw(); scrollTo(0, 0) };

// ---------- affichage ----------
const star = 'M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.8z';
const isQ = l => !!l.cards[0]?.o, long = c => c.o ? ' style="font-size:1.2rem;line-height:1.5"' : '';
const icons = id => `<span class="row" style="gap:0;flex-wrap:nowrap"><button class="ic" ${byId[id]?.o ? 'hidden' : ''} data-a="speak" data-id="${id}" aria-label="Écouter"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16.500 8.500a5 5 0 010 7M19 6a9 9 0 010 12"/></svg></button><button class="ic" data-a="star" data-id="${id}" aria-pressed="${!!pr(id).s}" aria-label="Marquer d'une étoile"><svg viewBox="0 0 24 24"><path d="${star}"/></svg></button></span>`;
const opt = (o, v) => o.map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${t}</option>`).join('');
const svg = (d, x = '') => `<svg viewBox="0 0 24 24" ${x} aria-hidden="true">${d}</svg>`;
const I = {
  cards: svg('<rect x="3" y="7" width="13" height="14" rx="2.500" fill="#4255ff"/><rect x="8" y="3" width="13" height="14" rx="2.500" fill="#98a2ff"/>'),
  learn: svg('<path d="M12 3a9 9 0 109 9" fill="none" stroke="#4255ff" stroke-width="4" stroke-linecap="round"/><circle cx="19" cy="5.500" r="2.500" fill="#3ccfcf"/>'),
  test: svg('<rect x="4" y="2.500" width="16" height="19" rx="2.500" fill="#4255ff"/><path d="M8 8h8M8 12h8M8 16h4" stroke="#fff" stroke-width="2" stroke-linecap="round"/>'),
  match: svg('<rect x="2.500" y="6" width="11" height="11" rx="2.500" transform="rotate(-10 8 11)" fill="#4255ff"/><rect x="11" y="8" width="11" height="11" rx="2.500" transform="rotate(10 16 13)" fill="#3ccfcf"/>'),
  lib: svg('<path d="M5 4v16M10 4v16M14.500 5l4.500 15"/>', 'class="ln"'), home: svg('<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', 'class="ln"'), set: svg('<rect x="4" y="7" width="12" height="13" rx="2"/><path d="M8 4h10a2 2 0 012 2v11"/>', 'class="ln"'),
  down: svg('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', 'class="ln"'), 
  flame: svg('<path d="M12 2c1 4 6 6 6 12a6 6 0 01-12 0c0-3 1.500-4.500 2.500-6 .5 1.500 1 2 2 2.500C10.500 7.500 10.500 4.500 12 2z" fill="#ff9500"/><path d="M12 12c.5 2 2.500 2.500 2.500 5a2.500 2.500 0 01-5 0c0-2 2-3 2.500-5z" fill="#ffcd1f"/>'),
  bolt: svg('<path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="#ffcd1f" stroke="#e0a800" stroke-linejoin="round"/>'), medal: svg('<path d="M7 2h10l-3 8h-4z" fill="#4255ff"/><circle cx="12" cy="15" r="7" fill="#ffcd1f"/><path d="M12 11l1.300 2.600 2.900.4-2.100 2 .5 2.900-2.600-1.400-2.600 1.400.5-2.900-2.100-2 2.900-.4z" fill="#fff"/>'),
  cup: svg('<path d="M7 3h10v7a5 5 0 01-10 0zM4 5h3v4a3 3 0 01-3-3zM20 5h-3v4a3 3 0 003-3zM11 15h2v3h3v3H8v-3h3z" fill="currentColor"/>'), star: svg('<path d="M12 3l2.700 5.800 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.8z" fill="currentColor"/>'),
  path: svg('<circle cx="7" cy="5" r="3" fill="#ffcd1f"/><circle cx="16" cy="12" r="3" fill="#4255ff"/><circle cx="8" cy="19" r="3" fill="#98a2ff"/><path d="M10 6l4 3.500M14 14.500L10.500 17" stroke="#98a2ff" stroke-width="2"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 'class="ln"'), x: svg('<path d="M6 6l12 12M18 6L6 18"/>', 'class="ln"'), find: svg('<circle cx="11" cy="11" r="6.500"/><path d="M16 16l5 5"/>', 'class="ln"'),
  undo: svg('<path d="M8 5L4 9l4 4M4 9h10a5.500 5.500 0 010 11H9"/>', 'class="ln"'), prev: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>', 'class="ln"'), next: svg('<path d="M5 12h14M13 6l6 6-6 6"/>', 'class="ln"'), mix: svg('<path d="M3 7h4l9 10h5M3 17h4l3-3.500M13 10l3-3h5M18 4l3 3-3 3M18 14l3 3-3 3"/>', 'class="ln"')
};
// la mascotte : une carte avec un visage
const mascot = m => `<svg class="pet" viewBox="0 0 100 100" aria-hidden="true"><rect x="16" y="24" width="52" height="62" rx="11" fill="#98a2ff" transform="rotate(-9 42 55)"/><rect x="28" y="16" width="54" height="66" rx="12" fill="#4255ff"/><circle cx="46" cy="44" r="7" fill="#fff"/><circle cx="66" cy="44" r="7" fill="#fff"/><circle cx="47" cy="45" r="3.500" fill="#0a092d"/><circle cx="65" cy="45" r="3.500" fill="#0a092d"/>${m === 'top' ? '<path d="M45 57h22a11 11 0 01-22 0z" fill="#fff"/><path d="M40 16l3-12 7 7 6-9 6 9 7-7 3 12z" fill="#ffcd1f"/>' : '<path d="M47 59q9 8 18 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>'}</svg>`;
const ring = (p, inside, x = '') => `<span class="ring" ${x} style="--p:${Math.min(100, p)}%"><span>${inside}</span></span>`;
const dayCard = () => {
  const x = dayXp(day()), n = streak(), wd = (new Date().getDay() + 6) % 7, t = total(), l = level(t);
  return `<div class="day">${ring(x / G.goal * 100, `<b>${x}</b><small>/ ${G.goal} XP</small>`)}<div class="dt"><h2>${G.ok[day()] ? 'Objectif du jour atteint !' : x ? `Encore ${G.goal - x} XP aujourd’hui` : 'Prêt pour aujourd’hui ?'}</h2><div class="week">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((c, i) => `<span class="${G.ok[day(i - wd)] ? 'on' : ''} ${i === wd ? 'now' : ''}">${G.ok[day(i - wd)] ? I.flame : '<i></i>'}${c}</span>`).join('')}</div></div><div class="lv"><span>${I.flame}<b>${n}</b> ${n > 1 ? 'jours' : 'jour'} de suite</span><span>${I.bolt}<b>Niveau ${l}</b></span><div class="bar"><i style="width:${(t - floorOf(l)) / (l * 100) * 100}%"></i></div><small>${floorOf(l + 1) - t} XP avant le niveau ${l + 1}</small></div></div>`;
};
const MODES = [['cards', 'Cartes'], ['learn', 'Apprendre'], ['testcfg', 'Test'], ['match', 'Associer']], ico = k => I[k === 'testcfg' ? 'test' : k];
const title = l => l.name;
const head = (t, p) => { const m = { learn: 'learn', cards: 'cards', test: 'testcfg', testcfg: 'testcfg', match: 'match' }[st.v], n = (MODES.find(x => x[0] === m) || [])[1]; return `<header class="mode"><span class="mn">${m ? ico(m) + `<b>${n}</b>` : ''}</span><span class="mt"><b id="hd">${t}</b>${m ? `<small>${esc(title(L()))}</small>` : ''}</span><button class="ic" data-a="quit" aria-label="Quitter">${I.x}</button></header>${p == null ? '' : `<div class="bar"><i style="width:${p}%"></i></div>`}`; };
const term = c => `<div class="term"><span>${esc(c.en)}</span><span>${esc(c.fr)}</span>${icons(c.id)}</div>`;
// logo officiel Likk (icelikk.com), intégré pour marcher hors ligne
const LIKK = 'data:image/png;base64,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';
const shell = body => `<header class="topbar"><button class="logo" data-a="home">Quizy</button><label class="find">${I.find}<input id="find" type="search" placeholder="Chercher" aria-label="Chercher un mot" value="${esc(st.q)}"></label><a class="likk" href="https://www.instagram.com/likk_ice/" target="_blank" rel="noopener" aria-label="Likk sur Instagram" title="Likk sur Instagram"><img src="${LIKK}" alt="Likk" width="42" height="32"></a><button class="fl ${G.ok[day()] ? '' : 'off'}" data-a="game" aria-label="Série de ${streak()} jours, voir mes progrès">${I.flame}<b>${streak()}</b></button><button class="main" data-a="new" aria-label="Créer une liste">${I.plus}<span>Créer</span></button></header>
<div class="shell"><nav><button class="tab" data-s="Accueil" data-a="home" ${st.v === 'home' ? 'aria-current="page"' : ''}>${I.home}Accueil</button><button class="tab" data-s="Progrès" data-a="game" ${st.v === 'game' ? 'aria-current="page"' : ''}>${svg('<path d="M5 20V11M12 20V4M19 20v-6"/>', 'class="ln"')}Mes progrès</button>${LIB.length ? `<button class="tab" data-s="Bibliothèque" data-a="lib" ${st.v === 'lib' ? 'aria-current="page"' : ''}>${I.lib}Bibliothèque</button>` : ''}<button class="tab" data-s="Créer" data-a="new">${I.plus}Créer une liste</button>${LOCAL ? `<button class="tab" data-s="Synchro" data-a="app" ${st.v === 'app' ? 'aria-current="page"' : ''}>${I.down}Synchro et installation</button>` : ''}${lists().length ? '<hr><p>Tes listes</p>' : ''}${lists().map(l => `<button data-a="pick" data-id="${l.id}" ${/set|path/.test(st.v) && l.id === st.list ? 'aria-current="page"' : ''}>${I.set}<span>${esc(l.name)}</span></button>`).join('')}</nav><div id="main">${st.q ? found() : body}</div></div>`;
const found = () => { const q = norm(st.q), f = lists().filter(l => l.id !== 'all' && l.id !== 'mixhec').flatMap(l => l.cards).filter(c => !q || norm(c.en).includes(q) || norm(c.fr).includes(q)).slice(0, 80); return `<h1>Résultats</h1><p class="mute">${f.length ? f.length + (f.length > 1 ? ' mots trouvés' : ' mot trouvé') : 'Aucun mot trouvé.'}</p>${f.map(term).join('')}` };
const duo = (no, yes, a, b, mid) => `<div class="duo"><button class="no" data-a="${no}">${I.prev}<span>Je ne connais pas</span><b>${a}</b></button><span class="row">${mid}</span><button class="yes" data-a="${yes}"><b>${b}</b><span>Je connais</span>${I.next}</button></div><p class="mute keys">Au clavier : ← je ne connais pas, → je connais, ↑ ou ↓ pour retourner la carte.</p>`;
const face = () => { const C = L().cards, i = st.ci = Math.min(st.ci, C.length - 1), c = C[i], en = (!!c.o || st.dir === 'ef') !== st.cf; return `<div class="fc"><button class="flip" data-a="sflip" aria-label="Retourner la carte"><span class="big"${long(c)}>${esc(c[en ? 'en' : 'fr'])}</span></button>${icons(c.id)}</div>${duo('sno', 'syes', st.cm.length, st.cj.length - st.cm.length, `<button class="rd" data-a="sprev" aria-label="Carte précédente" ${i ? '' : 'disabled'}>${I.undo}</button><b>${i + 1} / ${C.length}</b>`)}` };
const ASK = `Recopie tout le vocabulaire de cette photo, un mot par ligne, sous la forme : anglais = français
N'ajoute rien d'autre, ni numéros ni commentaires.
Ne corrige rien, et signale-moi à la fin les mots que tu n'arrives pas à lire.`;
const HOW = [['iPhone ou iPad', 'Ouvre cette page dans Safari, touche Partager, puis « Sur l’écran d’accueil ».'], ['Android', 'Ouvre cette page dans Chrome, touche le menu ⋮, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».'], ['Mac', 'Dans Safari : Fichier, puis « Ajouter au Dock ». Dans Chrome : l’icône d’installation à droite de la barre d’adresse.'], ['Windows', 'Dans Edge ou Chrome : l’icône d’installation à droite de la barre d’adresse.']];
const V = {
  lib: () => shell(`<h1>Bibliothèque</h1><p class="mute">Des listes prêtes à apprendre, communes à tous. Ajoute celles qui t’intéressent : ta progression reste privée, sur ton appareil.</p>${LIB.map(b => { const has = own.some(l => l.id === 'cb' + b.id); return `<div class="lib"><div class="row sp"><span><b>${esc(b.name)}</b><small>${b.rows.length} termes</small></span><button ${has ? '' : 'class="main" '}data-a="${has ? 'pick' : 'take'}" data-id="${has ? 'cb' : ''}${b.id}">${has ? 'Ouvrir' : 'Ajouter'}</button></div><details><summary>Voir les mots</summary><div class="pv">${b.rows.map(x => `<div class="pvr"><span>${esc(x.en)}</span><span>${esc(x.fr)}</span></div>`).join('')}</div></details></div>` }).join('')}<p class="mute">Tu as une liste utile à tout le monde ? Ouvre-la, clique sur « Partager la liste » et envoie-la à la personne qui t’a fait connaître Quizy.</p>`),
  app: () => shell(`<h1>Synchro et installation</h1>${CLOUD ? syncBox() + '<h2>Installer l’application</h2>' : ''}${location.protocol === 'file:' ? '<p>Tu utilises Quizy depuis un dossier de ton ordinateur : elle marche sans internet. Garde ce dossier au même endroit pour ne pas perdre ta progression. L’installation sur téléphone demande la version en ligne.</p>' : standalone() ? '<p>Quizy est installée sur cet appareil et marche sans internet.</p>' : `<p>Installe Quizy pour l’ouvrir comme une vraie application, même sans internet.</p>${prompt ? '<div><button class="main" data-a="install">Installer Quizy</button></div>' : ''}${HOW.map(([a, b]) => `<div class="how"><b>${a}</b><span>${b}</span></div>`).join('')}`}
<h2>Sauvegarde dans un fichier</h2><p>Pour garder une copie de ta progression et de tes listes, ou les transférer sans internet.</p><div class="row"><button data-a="backup">Enregistrer une sauvegarde</button><label class="file">Ouvrir une sauvegarde<input type="file" id="bk" accept=".json,application/json"></label></div>${st.msg ? `<p role="status"><b>${st.msg}</b></p>` : ''}`),
  home() {
    if (!lists().length) return shell(`<div class="resume"><div><h1>Bienvenue dans Quizy</h1><p>Ajoute tes mots, puis apprends-les avec des cartes, des séries, un test noté et un jeu.</p><button class="main" data-a="new">Ajouter ma première liste</button><p class="mute">Depuis Quizlet, un copier-coller suffit.</p>${LIB.length ? '<button data-a="lib">Choisir une liste déjà prête</button>' : ''}</div>${mascot('ok')}</div>${LOCAL ? `<div class="phone">${LIB.length ? `<button data-a="lib">${I.lib} Bibliothèque</button> ` : ''}<button data-a="app">${I.down} Synchro et installation</button></div>` : ''}`);
    const l = L(), p = pct(l), d = Object.values(byId).filter(c => due(c.id)).length;
    return shell(`${dayCard()}<h2>Reprendre</h2><div class="resume"><div><h1>${esc(title(l))}</h1><div class="bar"><i style="width:${p}%"></i></div><p class="mute">${p} % maîtrisé${d ? `, ${d} mots à revoir aujourd’hui` : ''}</p><div class="row"><button class="main" data-a="go">Continuer</button><button data-a="path">Voir le parcours</button></div></div>${mascot(p === 100 ? 'top' : 'ok')}</div>
<h2>Tes listes</h2><div class="sets">${lists().map(b => `<button data-a="pick" data-id="${b.id}">${I.set}<span><b>${esc(title(b))}</b><small>${b.cards.length} termes, ${pct(b)} % maîtrisé</small></span></button>`).join('')}</div>${LOCAL ? `<div class="phone">${LIB.length ? `<button data-a="lib">${I.lib} Bibliothèque</button> ` : ''}<button data-a="app">${I.down} Synchro et installation</button></div>` : ''}`)
  },
  path() {
    const l = L(); if (!l.cards.length) { st.v = 'home'; return V.home() }
    const S = steps(l), cur = nextStep(l), all = S.every(doneStep), won = (G.t[l.id] || 0) >= 16; let k = 0;
    const node = (i, cls, inner, a, t, sub, here, p) => `<div class="stp" style="--x:${Math.round(Math.sin(i * 1.05) * 100)}"><div>${here ? '<span class="here">Commencer</span>' : ''}<button class="nd ${cls}" ${a} aria-label="${t}, ${sub}" style="--p:${p}%"><span>${inner}</span></button><b>${t}</b><small>${sub}</small></div></div>`;
    return shell(`<div class="row sp"><h1>${esc(title(l))}</h1><button data-a="pick" data-id="${l.id}">Voir la liste</button></div><p class="mute">Chaque étape contient une dizaine de mots. Elle devient jaune quand tu les maîtrises tous.</p>
<div class="path">${S.map((c, i) => { const f = k + 1, p = Math.round(c.reduce((a, x) => a + pr(x.id).l, 0) / c.length * 50), d = c.some(x => due(x.id)); k += c.length; return node(i, doneStep(c) ? 'gold' : i === cur ? 'cur' : '', doneStep(c) ? I.star : i + 1, `data-a="step" data-i="${i}"`, 'Étape ' + (i + 1), d ? 'À revoir' : p ? p + ' %' : `Mots ${f} à ${k}`, i === cur, p) }).join('')}${node(S.length, won ? 'gold' : all ? 'cur' : '', I.cup, 'data-a="final"', 'Test final', G.t[l.id] ? `Record : ${String(G.t[l.id]).replace('.', ',')} sur 20` : '16 sur 20 à atteindre', cur < 0 && !won, won ? 100 : 0)}</div>`)
  },
  game() {
    const w = Array.from({ length: 7 }, (_, i) => day(i - 6)), m = Math.max(G.goal, ...w.map(dayXp));
    return shell(`<h1>Mes progrès</h1>${dayCard()}<div class="stats"><div><b>${total()}</b>XP au total</div><div><b>${known()}</b>${known() > 1 ? 'mots maîtrisés' : 'mot maîtrisé'}</div><div><b>${Object.keys(G.b).length} / ${BADGES.length}</b>badges</div></div>
<h2>7 derniers jours</h2><div class="chart">${w.map(d => `<div><small>${dayXp(d)}</small><i class="${G.ok[d] ? 'on' : ''}" style="height:${dayXp(d) / m * 110 + 4}px"></i><small>${new Date(d + 'T12:00').toLocaleDateString('fr', { weekday: 'short' })}</small></div>`).join('')}</div>
<h2>Badges</h2><div class="badges">${BADGES.map(([id, t, x]) => `<div class="${G.b[id] ? 'on' : ''}">${I.medal}<span><b>${t}</b><small>${x}</small></span></div>`).join('')}</div>
<h2>Réglages</h2><div class="opt"><label>Objectif du jour<select id="goal">${opt([[30, 'Tranquille : 30 XP'], [50, 'Normal : 50 XP'], [100, 'Intensif : 100 XP']], G.goal)}</select></label><label>Sons<select id="snd">${opt([[0, 'Coupés'], [1, 'Activés']], G.snd)}</select></label></div>`)
  },
  set() {
    if (!L().cards.length) { st.v = 'home'; return V.home() }
    const l = L(), mine = own.some(o => o.id === l.id), g = (k, t, x) => { const c = l.cards.filter(c => pr(c.id).l === k && (!st.only || pr(c.id).s)); return c.length ? `<h3 class="g${k}">${t} (${c.length})</h3><p class="mute">${x}</p>${c.map(term).join('')}` : '' };
    return shell(`<h1>${esc(title(l))}</h1><div class="modes"><button data-a="path">${I.path}Parcours</button>${MODES.filter(([k]) => k !== 'match' || !isQ(l)).map(([k, t]) => `<button data-a="${k}">${ico(k)}${t}</button>`).join('')}</div>
<div id="face">${face()}</div>
<div class="opt" ${isQ(l) ? 'hidden' : ''}><label>Sens<select id="dir">${opt([['fe', 'Français → anglais'], ['ef', 'Anglais → français'], ['mix', 'Les deux mélangés']], st.dir)}</select></label><label>Questions du mode Apprendre<select id="kind">${opt([['mix', 'Choix multiple, puis écrit'], ['qcm', 'Choix multiple seulement'], ['write', 'Écrit seulement']], st.kind)}</select></label></div>
<div class="row sp th"><h2>${isQ(l) ? 'Questions' : 'Termes'} de cette liste (${l.cards.length})</h2><span class="seg"><button data-a="onlyall" aria-pressed="${!st.only}">Tous</button><button data-a="onlystar" aria-pressed="${!!st.only}">Étoilés</button></span></div>
${g(1, 'En cours d’apprentissage', 'Tu as commencé à apprendre ces termes. Continue comme ça !') + g(0, 'Pas encore étudiés', 'Tu n’as pas encore étudié ces termes.') + g(2, 'Maîtrisés', 'Tu connais ces termes. Ils reviendront pour une révision.') || '<p class="mute">Aucun terme étoilé dans cette liste.</p>'}
<div class="row" style="margin-top:28px">${st.sure === 'share' ? `<span>Envoie cette liste à un ami. Ta progression n’est pas dedans.</span>${WEB ? '<button class="main" data-a="link">${st.msg.startsWith('Lien copié') ? 'Lien copié ✓' : 'Envoyer un lien'}</button>' : ''}${LOCAL ? `<button ${WEB ? '' : 'class="main" '}data-a="send">Envoyer le fichier</button>` : ''}<button ${LOCAL ? '' : 'class="main" '}data-a="cplist">Copier le texte</button><button data-a="noo">Fermer</button><p class="mute" role="status" style="flex-basis:100%">${st.msg || 'Ton ami ouvre Quizy, clique sur « Créer », puis ouvre le fichier ou colle le texte.'}</p>` : st.sure ? `<span>${st.sure === 'del' ? 'Supprimer cette liste ?' : 'Remettre la progression de cette liste à zéro ?'}</span><button class="bad" data-a="yes">Oui</button><button data-a="noo">Non</button>` : `<button data-a="share">Partager la liste</button><button data-a="reset">Remettre à zéro</button>${mine ? '<button data-a="del">Supprimer la liste</button>' : ''}`}</div>`)
  },
  new: () => `${head('Nouvelle liste')}<form class="w q" id="fnew" style="padding-bottom:30px">${st.s.got ? '<p><b>Un ami t’a envoyé cette liste.</b> Vérifie-la, puis clique sur « Créer la liste ».</p>' : `<div class="how2"><b>Ta liste est sur Quizlet ?</b><ol><li>Ouvre la liste sur quizlet.com, dans un navigateur (pas dans l’application).</li><li>En bas de la liste, clique sur « Afficher plus » si le bouton est là.</li><li>Sélectionne toute la page (Ctrl + A, ou ⌘ + A sur Mac) et copie-la (Ctrl + C, ou ⌘ + C).</li><li>Colle tout ici. Quizy trouve les mots et le nom de la liste.</li></ol></div><div class="row"><label class="file">Ouvrir une liste reçue<input type="file" id="lf" accept=".txt,.csv,.tsv,text/plain"></label></div>`}<label>Colle ton texte ici, ou écris un mot par ligne<textarea id="tx" rows="8" required placeholder="to hire = engager&#10;wage = salaire">${esc(st.s.tx)}</textarea></label><label>Nom de la liste<input id="nm" required maxlength="60" value="${esc(st.s.nm)}"></label><div id="pv">${preview()}</div>${st.s.err ? `<p class="bad fb">${st.s.err}</p>` : ''}<button class="main">Créer la liste</button><details><summary>Tes mots sont sur une feuille ?</summary><p>Prends-la en photo, puis envoie la photo à une IA comme Claude avec ce message. Relis la réponse et colle-la ici.</p><pre id="ask">${ASK}</pre><button type="button" data-a="copy">Copier le message</button></details></form>`,
  learn() {
    const s = st.s;
    if (s.end) return `${head('Apprendre', 100)}<div class="w q"><h1>${s.only ? 'Erreurs revues' : 'Rien à réviser ici pour l’instant'}</h1><p>${s.only ? 'Tu as repassé tous ces mots.' : (s.step != null ? 'Tous les mots de cette étape sont maîtrisés' : 'Tous les mots de cette liste sont maîtrisés') + '. Ils reviendront tout seuls après 1, 3, 7, puis 16 jours.'}</p><button class="main" data-a="quit" data-focus>Retour à la liste</button></div>`;
    if (s.sum) return `${head(esc(L().name), pct(L()))}<div class="w q"><div class="won">${mascot(s.miss.length ? 'ok' : 'top')}<div><h1>${s.clear ? 'Étape terminée !' : s.miss.length ? 'Série terminée' : 'Sans faute !'}</h1><p>${s.n} mots travaillés, ${s.miss.length ? s.miss.length + ' à retravailler' : 'aucune erreur'}.</p></div></div><div class="stats"><div><b>+${s.gain}</b>XP gagnés</div><div><b>${Math.min(dayXp(day()), 9999)} / ${G.goal}</b>objectif du jour</div><div><b>${streak()}</b>${streak() > 1 ? 'jours' : 'jour'} de suite</div></div>${s.miss.length ? `<div class="list">${s.miss.map(i => term(byId[i])).join('')}</div>` : ''}<div class="row">${s.clear ? '<button class="main" data-a="quit" data-focus>Continuer le parcours</button>' : '<button class="main" data-a="round" data-focus>Série suivante</button><button data-a="quit">Terminer</button>'}</div></div>`;
    const q = s.q, r = s.res;
    return `${head(`${s.i + 1} sur ${s.queue.length}`, s.i / s.queue.length * 100)}<div class="w q sheet"><div class="ask"><small>${byId[q.id].o ? 'Question' : q.dir === 'fe' ? 'Définition' : 'Terme'}</small><span class="big"${long(byId[q.id])}>${esc(ask(q))}</span>${q.dir === 'ef' && !byId[q.id].o ? `<button data-a="speak" data-id="${q.id}">Écouter</button>` : ''}</div><b class="lab">${r ? '' : q.type === 'write' ? 'Ta réponse' : 'Choisis la bonne réponse'}</b>
${q.type === 'write' ? (r ? '' : `<form id="fw" class="q" style="width:100%"><input id="aw" data-focus autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Ta réponse" placeholder="${q.dir === 'fe' ? 'Écris en anglais' : 'Écris en français'}" value="${esc(s.text)}"><div class="row"><button class="main">Répondre</button><button type="button" data-a="idk">Je ne sais pas</button></div></form>`)
      : `<div class="opts">${q.opts.map((o, i) => `<button data-a="opt" data-i="${i}" ${r ? 'disabled' : ''} class="${r ? o === ans(q) ? 'good' : o === r.given ? 'bad' : '' : ''}"><i>${i + 1}</i><span>${esc(o)}</span></button>`).join('')}</div>${r ? '' : '<div><button data-a="idk">Je ne sais pas</button></div>'}`}
${r ? `<div class="fb ${r.r ? 'good' : 'bad'}" role="status"><b>${r.r ? `Juste${r.r === 1 ? '' : ', attention à l’orthographe'} <em>+${r.x} XP${s.combo > 2 ? `, ${s.combo} d’affilée` : ''}</em>` : r.given ? 'Pas encore' : 'La réponse à retenir'}</b>${r.r !== 1 && r.given ? `<span>Ta réponse : ${esc(r.given)}</span>` : ''}<strong>${esc(ans(q))}</strong></div><div class="row"><button class="main" data-a="next" data-focus>Continuer</button>${!r.r && r.given && q.type === 'write' ? '<button data-a="right">J’avais raison</button>' : ''}<button data-a="speak" data-id="${q.id}" ${byId[q.id].o ? 'hidden' : ''}>Écouter</button></div>` : ''}</div>`
  },
  cards() {
    const s = st.s, id = s.ids[s.i];
    if (!id) return `${head('Cartes', 100)}<div class="w q"><h1>${s.ids.length ? 'Paquet terminé' : 'Aucun mot étoilé'}</h1><p>${s.ids.length ? `${s.ids.length - s.miss.length} ${s.ids.length - s.miss.length > 1 ? 'connus' : 'connu'}, ${s.miss.length} à revoir.` : 'Marque des mots d’une étoile dans la liste pour les retrouver ici.'}</p><div class="row">${s.miss.length ? '<button class="main" data-a="cmiss" data-focus>Revoir ceux que je ne connais pas</button>' : ''}<button data-a="cards">Tout reprendre</button></div></div>`;
    const back = s.f, en = (!!byId[id].o || st.dir === 'ef') !== back;
    return `${head(`${s.i + 1} sur ${s.ids.length}`, s.i / s.ids.length * 100)}<div class="w q wide"><button class="flip" data-a="flip"><span class="big"${long(byId[id])}>${esc(byId[id][en ? 'en' : 'fr'])}</span></button>${duo('cno', 'cyes', s.miss.length, s.i - s.miss.length, `<button class="rd" data-a="cprev" aria-label="Carte précédente" ${s.i ? '' : 'disabled'}>${I.undo}</button>${icons(id)}`)}<div class="row" style="justify-content:center"><button data-a="cshuf">Mélanger</button><button data-a="cstar">Étoilées seulement</button></div></div>`
  },
  testcfg: () => { const n = L().cards.length; return `${head('Test : ' + esc(L().name))}<form class="w q" id="ftest"><label>Nombre de questions<select id="tn">${[10, 20, 30].filter(x => x < n).map(x => `<option ${x === 20 ? 'selected' : ''}>${x}</option>`).join('')}<option value="${n}">Toutes (${n})</option></select></label><label ${isQ(L()) ? 'hidden' : ''}>Type de questions<select id="tk">${opt([['mix', 'Mélange : écrit, choix multiple, vrai ou faux'], ['write', 'Écrit seulement'], ['qcm', 'Choix multiple seulement']], 'mix')}</select></label><button class="main">Commencer le test</button></form>` },
  test() {
    const s = st.s, D = s.done, note = D && Math.round(s.ok.filter(Boolean).length / s.qs.length * 200) / 10;
    return `${head('Test')}<form class="w q" id="fgo" style="padding-bottom:30px">${D ? `<div class="won">${mascot(note >= 16 ? 'top' : 'ok')}<h1>${String(note).replace('.', ',')} sur 20</h1></div><p>${s.ok.filter(Boolean).length} ${s.ok.filter(Boolean).length > 1 ? 'bonnes réponses' : 'bonne réponse'} sur ${s.qs.length}, +${s.gain} XP.</p><div class="row">${s.ok.every(Boolean) ? '' : '<button type="button" class="main" data-a="terr">Apprendre mes erreurs</button>'}<button type="button" data-a="testcfg">Nouveau test</button></div>` : ''}
${s.qs.map((q, i) => { const g = s.ans[i], b = (v, t) => `<button type="button" data-a="ta" data-i="${i}" data-v="${esc(v)}" ${D ? 'disabled' : ''} aria-pressed="${g === String(v)}" class="${D ? String(v) === (q.opts ? ans(q) : String(q.truth)) ? 'good' : g === String(v) ? 'bad' : '' : ''}">${esc(t)}</button>`;
      return `<div class="item" id="q${i}"><small>${i + 1} sur ${s.qs.length}</small><b class="tq"${long(byId[q.id])}>${esc(ask(q))}${q.type === 'tf' ? ' = ' + esc(q.shown) : ''}</b>${q.type === 'write' ? `<input id="t${i}" data-t="${i}" ${D ? 'disabled' : ''} autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Réponse ${i + 1}" value="${esc(g)}">` : `<div class="sel ${q.opts ? 'opts' : 'row'}">${q.opts ? q.opts.map(o => b(o, o)).join('') : b('true', 'Vrai') + b('false', 'Faux')}</div>`}${D ? `<div class="fb ${s.ok[i] ? 'good' : 'bad'}"><b>${s.ok[i] ? 'Juste' : 'Faux'}</b><span>${byId[q.id].o ? 'Bonne réponse : ' + esc(ans(q)) : esc(ask(q)) + ' = ' + esc(ans(q))}</span></div>` : ''}</div>` }).join('')}
${D ? '' : '<button class="main">Corriger le test</button>'}</form>`
  },
  match() {
    const s = st.s, k = 'best-' + st.list, best = load(k, 0);
    if (s.time) return `${head('Associer')}<div class="w q"><h1>${(s.time / 1000).toFixed(1).replace('.', ',')} secondes</h1><p>Ton record sur cette liste : ${(best / 1000).toFixed(1).replace('.', ',')} s. Chaque erreur ajoute 1 seconde. +5 XP.</p><button class="main" data-a="match" data-focus>Rejouer</button></div>`;
    return `${head('0 s')}<div class="w"><div class="tiles">${s.tiles.map((t, i) => `<button data-a="tile" data-i="${i}" aria-pressed="${s.sel === i}" class="${s.gone.includes(t.id) ? 'gone' : s.bad?.includes(i) ? 'bad' : ''}">${esc(byId[t.id][t.k])}</button>`).join('')}</div></div>`
  }
};
function draw() { if (!V[st.v] || (!/^(home|set|app|path|game|lib)$/.test(st.v) && !st.s)) st.v = 'home'; app.innerHTML = V[st.v](); document.body.className = /^(home|set|app|path|game|lib)$/.test(st.v) ? '' : 'play'; app.querySelector('[data-focus]')?.focus({ preventScroll: true }) }
setInterval(() => { if (st.v === 'match' && st.s && !st.s.time) { const h = $('#hd'); if (h) h.textContent = Math.floor((Date.now() - st.s.t0) / 1000 + st.s.pen) + ' s' } }, 250);

// ---------- actions ----------
const deck = (ids) => start('cards', { ids, i: 0, f: false, miss: [] });
const card = ok => { const s = st.s, id = s.ids[s.i]; if (!id) return; s.miss = s.miss.filter(x => x !== id); if (!ok) s.miss.push(id); s.i++; s.f = false; award(1); draw() };
// même tri sur la grande carte de la page d'une liste
const judge = ok => {
  const C = L().cards, id = C[st.ci].id; st.cj = [...st.cj.filter(x => x !== id), id]; st.cm = st.cm.filter(x => x !== id); if (!ok) st.cm.push(id); st.cf = false; award(1);
  if (++st.ci < C.length) return $('#face').innerHTML = face();
  const s = { ids: st.cj, i: st.cj.length, f: false, miss: st.cm }; Object.assign(st, { ci: 0, cj: [], cm: [] }); start('cards', s);
};
const lesson = i => start('learn', { step: i, back: 'path' });
// Une liste partagée est un simple texte : « # Quizy : nom », puis un mot par ligne avec une tabulation
const HEAD = /^\s*# Quizy : (.*)$/m, one = x => x.replace(/\s+/g, ' ').trim();
const asText = l => ['# Quizy : ' + one(title(l)), ...l.cards.map(c => c.o ? [one(c.en), c.o.indexOf(c.fr) + 1, ...c.o.map(one)].join('\t') : one(c.en) + '\t' + one(c.fr))].join('\n') + '\n';
// Bibliothèque commune (biblio.js) : une liste ajoutée devient une liste normale, avec un identifiant fixe
function syncBox() {
  const g = code.match(/.{4}/g)?.join('-');
  if (st.join) return `<h2>Relier cet appareil</h2><p>Cet appareil recevra les listes et la progression liées à ce code, et les siennes y seront ajoutées. Continue seulement si ce code vient de toi.</p><div class="row"><button class="main" data-a="joinok">Relier</button><button data-a="joinno">Annuler</button></div>`;
  if (!code) return `<h2>Synchroniser mes appareils</h2><p>Retrouve les mêmes listes et la même progression sur ton téléphone et ton ordinateur, sans compte ni mot de passe.</p><div class="row"><button class="main" data-a="syncnew">Créer mon code de synchro</button></div><form id="fsync" class="row join"><input id="sc" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Code de synchro reçu" placeholder="J’ai déjà un code : colle-le ici"><button>Relier</button></form>${st.serr ? `<p class="bad fb">${st.serr}</p>` : ''}`;
  let qr = ''; if (window.qrcode) { const q = qrcode(0, 'M'); q.addData(location.origin + location.pathname + '#sync=' + code); q.make(); qr = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true }) }
  return `<h2>Synchro activée</h2><p><b id="at">${since()}</b></p><p>Pour relier ton téléphone, vise ce carré avec son appareil photo. Ou, sur l’autre appareil, ouvre « Synchro » et colle le code.</p><div class="qr">${qr}</div><p class="code">${g}</p><p class="mute">Ne donne ce code à personne : il ouvre tes listes et ta progression. Sur iPhone, si Quizy est sur ton écran d’accueil, colle le code dans cette application-là.</p><div class="row"><button class="main" data-a="cpcode">Copier le code</button><button data-a="syncnow">Synchroniser maintenant</button><button data-a="syncoff">Arrêter sur cet appareil</button></div>`;
}
function addLib(id) { const b = LIB.find(x => x.id === id), i = 'cb' + id; if (!b || own.some(l => l.id === i)) return; own.push({ id: i, name: b.name, rows: b.rows, a: Date.now() }); store('lists', own); index(); mark('list-' + i) }
// Lit un texte collé : liste Quizy, export Quizlet, page Quizlet copiée en entier, ou lignes « anglais = français »
const PAGE = /^.*(?:Termes dans cette liste|Terms in this set|Begrippen in deze set) ?\((\d+)\).*$/im;
const JUNK = /^(cliquez sur la carte.*|click the card.*|(en cours d.apprentissage|pas encore étudiés?|maîtrisés?|still learning|not studied|mastered) ?\(\d+\)|(vous|tu) (avez commencé|as commencé|n.avez pas encore|n.as pas encore) .*(termes?|ça) ?!?\.?|you(.ve| have)( begun|n.t| not).* terms?.*|sélectionne[rz]? ces \d+|select these \d+)$/i;
const STOP = /^(afficher (plus|moins)|voir (plus|moins)|see (more|less)|show (more|less)|à propos de quizlet|about quizlet|listes également étudiées|les étudiants ont également étudié.*|students also (studied|viewed)|questions de révision pour cette liste)$/i;
const TITLE = /\n([^\n]+)\n\s*(?:(?:Groupes|Groups|Enregistrer|Save|Partager|Share|Enregistrée|Saved)\s*\n\s*)*(?:Cartes|Flashcards)\s*\n\s*(?:Apprendre|Learn)\s*\n/;
function read(text) {
  let t = '\n' + text.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ') + '\n', name = '', want = 0, skip = 0; const h = t.match(HEAD), q = t.match(PAGE);
  if (h) { name = h[1]; t = t.replace(HEAD, '') }
  // QCM : question, numéro de la bonne réponse, puis les choix, séparés par des tabulations
  const F = t.split('\n').filter(x => x.trim()).map(x => x.split('\t').map(one));
  if (F.length && F.every(f => f.length > 3 && f.length < 9 && /^[1-6]$/.test(f[1]) && f[+f[1] + 1])) return { name: one(name).slice(0, 60), want: 0, skip: 0, inv: false, rows: F.slice(0, 1000).map(f => [f[0], f[+f[1] + 1], f.slice(2)]) };
  if (q) { want = +q[1]; const m = t.slice(0, q.index).match(TITLE); if (m) name = m[1]; t = t.slice(q.index + q[0].length) }
  let L = t.split('\n').map(x => x.replace(/^ +| +$/g, '')); const full = x => x.trim();
  L = L.filter(x => !JUNK.test(x.trim()));
  const end = L.findIndex((x, i) => STOP.test(x.trim()) || q && /^(à propos|about us|about)$/i.test(x.trim()) && /quizlet/i.test(L.slice(i + 1).find(full) || '')); if (end >= 0) L = L.slice(0, end);
  const N = L.filter(full), tab = /^\s*([^\t]*[^\t\s])\s*\t+\s*(\S.*)$/, sep = /^(.+?)\s*(?: = |;|=| [-–:] )\s*(.+)$/, rows = [], nt = N.filter(x => tab.test(x)).length, both = N.filter(x => tab.test(x) || sep.test(x)).length;
  if (!q && nt && nt >= N.length * (both > N.length * .9 ? .5 : .3)) for (const x of N) { const m = x.match(tab); if (m) rows.push([m[1], m[2]]); else if (rows.length) rows[rows.length - 1][1] += ' ' + x; else skip++ }
  else if (!q && both >= N.length * .6) for (const x of N) { const m = x.match(tab) || x.trim().match(sep); m ? rows.push([m[1], m[2]]) : skip++ }
  else {
    const paren = x => /^(\(.*\)|=>.*)$/.test(x.trim());
    let B = L.join('\n').split(/\n\s*\n\s*\n+/).map(b => b.split('\n').filter(full)).filter(b => b.length);
    B = B.reduce((a, b) => { const p = a[a.length - 1]; if (p && p.length === 1 && paren(b[0]) && b.length > 1) { p[0] += ' ' + b[0]; p.push(...b.slice(1)) } else a.push([...b]); return a }, []);
    if (B.length > 1 && B.filter(b => b.length > 1 && b.length < 6).length >= B.length * .9) for (const b of B) b.length > 1 ? rows.push([b[0], b.slice(1).join(' ')]) : skip++;
    else {
      const n = [...N]; for (let i = 1; i < n.length && (want ? n.length !== 2 * want : n.length % 2); i++) if (paren(n[i])) { n[i - 1] += ' ' + n[i]; n.splice(i--, 1) }
      for (let i = 0; i + 1 < n.length && !(want && rows.length >= want); i += 2) rows.push([n[i], n[i + 1]]); if (n.length % 2) skip++;
    }
  }
  const out = rows.map(r => r.map(one)).filter(r => r[0] && r[1]).slice(0, 1000);
  const fr = k => out.filter(r => /[éèêàçùœîôâû]|^(les?|la|une?|des|du|se) |^(l|s|d)['’]/i.test(r[k])).length;
  return { name: one(name).slice(0, 60), want, skip, rows: out, inv: !h && fr(0) > 2 * fr(1) + 1 };
}
const pairs = s => { const r = read(s.tx), inv = s.inv ?? r.inv; return { ...r, inv, rows: r.rows.map(([a, b, o], i) => o ? { en: a, fr: b, o } : inv !== !!s.sw?.[i] ? { en: b, fr: a } : { en: a, fr: b }) } };
function preview() {
  const s = st.s; if (!s.tx.trim()) return ''; const r = pairs(s), n = r.rows.length; if (!n) return '<p class="mute">Aucun mot reconnu pour l’instant.</p>';
  const warn = r.want > n ? `La liste Quizlet a ${r.want} mots, mais ton texte en contient ${n}. Dans Quizlet, clique sur « Afficher plus » en bas de la liste, puis recopie la page.` : r.skip ? `${r.skip} ligne${r.skip > 1 ? 's' : ''} sans traduction : vérifie que les mots sont bien en face l’un de l’autre.` : '';
  return `<div class="row sp"><h2 role="status">${r.rows[0].o ? n + ' questions à choix multiple' : n > 1 ? n + ' mots reconnus' : '1 mot reconnu'}</h2><button type="button" ${r.rows[0].o ? 'hidden' : ''} data-a="inv">Inverser les deux colonnes</button></div>${warn ? `<p class="bad fb">${warn}</p>` : ''}<div class="pv"><div class="pvr"><b>${r.rows[0].o ? 'Question' : 'Anglais'}</b><b>${r.rows[0].o ? 'Bonne réponse' : 'Français'}</b><span></span></div>${r.rows.map((x, i) => `<div class="pvr"><span>${esc(x.en)}</span><span>${esc(x.fr)}</span><button type="button" class="ic" data-a="sw1" data-i="${i}" ${x.o ? 'hidden' : ''} aria-label="Inverser cette ligne">⇄</button></div>`).join('')}</div>`;
}
const fill = () => { const s = st.s, r = read(s.tx); if (r.name && (!s.nm || s.nm === s.auto)) $('#nm').value = s.nm = s.auto = r.name; $('#pv').innerHTML = preview() };
// Lien de partage : la liste est compressée dans l'adresse, après le #, et n'est jamais envoyée à un serveur
const squash = async (d, C) => new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new C('deflate-raw'))).arrayBuffer());
const slug = n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// liste identique à une liste de la bibliothèque (même ajoutée autrement)
const inLib = l => LIB.find(b => b.rows.length === l.cards.length && b.rows.every((r, i) => r.en === l.cards[i].en && r.fr === l.cards[i].fr));
async function toLink(l) {
  const base = location.origin + location.pathname + '#', s = inLib(l); if (s) return base + slug(s.name);
  if (CLOUD) try { return base + (slug(title(l)).slice(0, 40) || 'liste') + '-' + await rpc('share', { p_body: asText(l) }) } catch {}   // sans réseau : lien long
  const z = await squash(new TextEncoder().encode(asText(l)), CompressionStream); let b = ''; z.forEach(x => b += String.fromCharCode(x)); return location.origin + location.pathname + '#liste=' + btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
// Liste reçue par un lien : ajoutée tout de suite (une seule fois), sinon l'écran « Créer » explique le problème
const addList = (name, rows) => { const id = 'c' + Date.now().toString(36); own.push({ id, name, rows, a: Date.now() }); store('lists', own); index(); mark('list-' + id); return id };
function receive(s) {
  const rows = s.got ? pairs(s).rows : [], name = (s.nm.trim() || 'Liste reçue').slice(0, 60);
  if (rows.length < 2) return start('new', s);
  const same = x => JSON.stringify(x.map(row)), old = own.find(l => l.name === name && same(l.rows) === same(rows));
  A.pick({ id: old ? old.id : addList(name, rows) });
}
async function fromLink() {
  const sy = location.hash.startsWith('#sync=') && readCode(location.hash);
  if (sy) { history.replaceState(null, '', location.pathname + location.search); if (sy !== code) st.join = sy; Object.assign(st, { v: 'app', s: null, q: '', msg: '' }); return go() }
  const lib = location.hash.length > 1 && LIB.find(b => '#' + slug(b.name) === location.hash.toLowerCase());
  if (lib) { history.replaceState(null, '', location.pathname + location.search); addLib(lib.id); return A.pick({ id: 'cb' + lib.id }) }
  const short = location.hash.match(/^#(?:[a-z0-9-]*-)?([0-9a-f]{10})$/);
  if (short && CLOUD) {
    history.replaceState(null, '', location.pathname + location.search); const s = { nm: '', tx: '' };
    try { s.tx = await rpc('open', { p_id: short[1] }) || ''; if (!s.tx) throw 0; s.nm = s.auto = read(s.tx).name; s.got = true } catch { s.err = 'Ce lien ne marche pas pour le moment. Vérifie ta connexion ou demande le fichier à ton ami.' }
    return receive(s);
  }
  const m = location.hash.match(/^#liste=([\w-]+)/); if (!m) return; history.replaceState(null, '', location.pathname + location.search);
  const s = { nm: '', tx: '' }; try { s.tx = new TextDecoder().decode(await squash(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), DecompressionStream)).slice(0, 300000); s.nm = s.auto = read(s.tx).name; s.got = true } catch { s.err = 'Ce lien est incomplet ou ton navigateur est trop ancien. Demande à ton ami de t’envoyer le fichier.' }
  receive(s);
}
const A = {
  path() { Object.assign(st, { v: 'path', s: null, q: '' }); go(); $('.here')?.scrollIntoView({ block: 'center' }) }, game() { Object.assign(st, { v: 'game', s: null, q: '' }); go() }, step(d) { lesson(+d.i) },
  go() { const i = nextStep(L()); i < 0 ? A.path() : lesson(i) }, final() { start('testcfg', { back: 'path' }) },
  syncnew() { link(newCode()); draw() }, syncnow() { sent = ''; $('#at').textContent = 'Synchro en cours…'; cloud() },
  syncoff() { code = ''; store('code', ''); draw() }, joinok() { const c = st.join; st.join = ''; link(c); draw() }, joinno() { st.join = ''; draw() },
  async cpcode(d) { const b = $('[data-a=cpcode]'); try { await navigator.clipboard.writeText(code); b.textContent = 'Code copié' } catch { getSelection().selectAllChildren($('.code')); b.textContent = 'Sélectionné : copie-le' } },
  lib() { Object.assign(st, { v: 'lib', s: null, q: '' }); go() }, take(d) { addLib(d.id); A.pick({ id: 'cb' + d.id }) },
  app() { Object.assign(st, { v: 'app', s: null, q: '', msg: '' }); go() }, backup,
  async copy(d) { const b = $('[data-a=copy]'); try { await navigator.clipboard.writeText(ASK); b.textContent = 'Message copié' } catch { getSelection().selectAllChildren($('#ask')); b.textContent = 'Sélectionné : copie-le avec le clavier' } }, async install() { const p = prompt; prompt = null; await p?.prompt(); draw() },
  home() { Object.assign(st, { v: 'home', s: null, q: '', sure: '' }); go() }, quit() { const n = st.v === 'new', b = st.s?.back; A.home(); if (b) return A[b](); if (!n) { st.v = 'set'; go() } },
  pick(d) { Object.assign(st, { v: 'set', s: null, list: d.id, q: '', sure: '', ci: 0, cf: false, cj: [], cm: [] }); keep(); go() },
  sflip() { st.cf = !st.cf; $('#face').innerHTML = face() }, sprev() { if (st.ci) { st.ci--; const id = L().cards[st.ci].id; st.cj = st.cj.filter(x => x !== id); st.cm = st.cm.filter(x => x !== id); st.cf = false; $('#face').innerHTML = face() } }, sno() { judge(false) }, syes() { judge(true) },
  onlyall() { st.only = false; draw() }, onlystar() { st.only = true; draw() },
  new() { start('new', { nm: '', tx: '' }) }, learn() { start('learn') }, round() { round(); go() },
  cards() { deck(L().cards.map(c => c.id)) }, cmiss() { deck(st.s.miss) }, cshuf() { deck(shuf(st.s.ids)) }, cstar() { deck(L().cards.filter(c => pr(c.id).s).map(c => c.id)) },
  flip() { st.s.f = !st.s.f; draw() }, cprev() { if (st.s.i) { st.s.i--; st.s.miss = st.s.miss.filter(x => x !== st.s.ids[st.s.i]); st.s.f = false; draw() } }, cno() { card(false) }, cyes() { card(true) },
  testcfg() { start('testcfg') }, terr() { start('learn', { only: st.s.qs.filter((q, i) => !st.s.ok[i]).map(q => q.id) }) },
  ta(d) { st.s.ans[d.i] = d.v; document.querySelectorAll(`#q${d.i} [data-a=ta]`).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === d.v)) },
  match() { const ids = shuf(L().cards).slice(0, 6).map(c => c.id); start('match', { tiles: shuf(ids.flatMap(id => [{ id, k: 'en' }, { id, k: 'fr' }])), sel: -1, gone: [], pen: 0, t0: Date.now() }) },
  tile(d) {
    const s = st.s, i = +d.i, a = s.tiles[s.sel], b = s.tiles[i]; s.bad = null;
    if (!a) s.sel = i; else if (s.sel === i) s.sel = -1;
    else if (a.id === b.id || (a.k !== b.k && byId[a.id][b.k] === byId[b.id][b.k])) { s.gone.push(a.id); s.sel = -1 }
    else { s.bad = [s.sel, i]; s.sel = -1; s.pen++; setTimeout(() => { if (st.s === s && s.bad) { s.bad = null; draw() } }, 600) }
    if (s.gone.length * 2 === s.tiles.length) { s.time = Date.now() - s.t0 + s.pen * 1000; const k = 'best-' + st.list, o = load(k, 0); if (!o || s.time < o) store(k, s.time); award(5, ...(s.time < 20000 && s.gone.length === 6 ? ['fast'] : [])) }
    draw();
  },
  speak(d) { speak(d.id) }, star(d) { up(d.id, { s: pr(d.id).s ? 0 : 1 }); document.querySelectorAll(`[data-a=star][data-id="${d.id}"]`).forEach(b => b.setAttribute('aria-pressed', !!pr(d.id).s)) },
  opt(d) { const s = st.s, o = s.q.opts[d.i]; if (!s.res && o != null) grade(o === ans(s.q) ? 1 : 0, o) }, idk() { if (!st.s.res) grade(0, '') },
  next() { const s = st.s; if (s.res) { s.i++; nextQ(); go() } },
  right() { const s = st.s, id = s.q.id; s.queue.pop(); s.miss = s.queue.indexOf(id) < s.i ? s.miss : s.miss.filter(x => x !== id); P[id] = s.old; s.combo = s.lost || 0; grade(1, s.res.given) },
  inv() { st.s.inv = !pairs(st.s).inv; $('#pv').innerHTML = preview() },
  sw1(d) { const w = st.s.sw ||= {}, y = $('.pv').scrollTop; w[d.i] = !w[d.i]; $('#pv').innerHTML = preview(); $('.pv').scrollTop = y },
  async link() { try { const u = st.lnk || await toLink(L()); if (matchMedia('(pointer:coarse)').matches && navigator.share) { try { await navigator.share({ title: 'Quizy : ' + title(L()), url: u }); st.msg = 'Lien envoyé.' } catch (e) { if (e.name === 'AbortError') return; throw e } } else { await navigator.clipboard.writeText(u); st.msg = 'Lien copié. Ton ami clique dessus et la liste s’ouvre dans son Quizy.' } } catch { st.msg = 'Le lien n’a pas pu être créé. Utilise le fichier ou le texte.' } draw() },
  share() { st.sure = 'share'; st.msg = ''; st.lnk = ''; if (WEB) toLink(L()).then(u => st.lnk = u, () => {}); draw() },
  async cplist() { try { await navigator.clipboard.writeText(asText(L())); st.msg = 'Texte copié. Colle-le dans un message à ton ami.' } catch { const t = document.createElement('textarea'); t.value = asText(L()); document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); st.msg = ok ? 'Texte copié. Colle-le dans un message à ton ami.' : 'Ton navigateur bloque la copie.' } draw() },
  async send() {
    const n = title(L()).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'liste', f = new File([asText(L())], 'quizy-' + n + '.txt', { type: 'text/plain' });
    if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ files: [f] }); st.msg = 'Liste envoyée.' } catch (e) { if (e.name === 'AbortError') return; st.msg = 'L’envoi n’a pas marché. Utilise « Copier le texte ».' } return draw() }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); st.msg = 'Fichier enregistré dans tes téléchargements. Envoie-le par mail ou par message.'; draw();
  },
  reset() { st.sure = 'reset'; draw() }, del() { st.sure = 'del'; draw() }, noo() { st.sure = ''; draw() },
  yes() {
    if (st.sure === 'del') { const id = st.list; if (LOCAL) { X[id] = Date.now(); store('del', X) } own = own.filter(l => l.id !== id); for (const c in P) if (listOf(c) === id) delete P[c]; store('prog', P); store('lists', own); st.list = 'p1'; st.v = 'home'; keep(); index(); mark('list-' + id) }
    else L().cards.forEach(c => { if (P[c.id]) up(c.id, { l: 0, n: 0, t: 0 }) });
    st.sure = ''; go();
  }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a](b.dataset) });
document.addEventListener('input', e => { const t = e.target; if (t.id === 'find') { st.q = t.value; if (st.q.trim()) $('#main').innerHTML = found(); else { draw(); $('#find').focus() } } if (t.id === 'aw') st.s.text = t.value; if (t.dataset.t) st.s.ans[t.dataset.t] = t.value; if (t.id === 'nm' || t.id === 'tx') st.s[t.id] = t.value; if (t.id === 'tx') { st.s.sw = {}; st.s.inv = undefined; clearTimeout(fill.t); fill.t = setTimeout(() => st.v === 'new' && fill(), 120) } });
document.addEventListener('change', e => { const t = e.target; if (t.id === 'goal' || t.id === 'snd') { G[t.id] = +t.value; G.gu = Date.now(); keepG(); if (t.id === 'snd') beep(1); t.blur(); return draw() } if (t.id === 'lf' && t.files[0]) return t.files[0].text().then(x => { if (st.v !== 'new') return; Object.assign(st.s, { tx: x.trim(), sw: {}, inv: undefined, err: '' }); st.s.nm = st.s.auto = (read(x).name || t.files[0].name.replace(/\.\w+$/, '')).slice(0, 60); draw() }); if (t.id === 'bk' && t.files[0]) return restore(t.files[0]); if (t.id === 'dir' || t.id === 'kind') { st[t.id] = t.value; keep(); t.blur(); if ($('#face')) $('#face').innerHTML = face() } });
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target.id, s = st.s;
  if (f === 'fw' && !s.res && s.text.trim()) grade(check(s.text, s.q), s.text.trim());
  if (f === 'ftest') { const n = +$('#tn').value, k = $('#tk').value, C = L().cards, ty = ['write', 'qcm', 'write', 'tf']; start('test', { back: s.back, qs: shuf(C).slice(0, n).map((c, i) => mk(c.id, k === 'mix' ? ty[i % 4] : k, C)), ans: Array(n).fill('') }) }
  if (f === 'fgo' && !s.done) { s.ok = s.qs.map((q, i) => q.type === 'write' ? !!check(s.ans[i], q) : q.type === 'tf' ? s.ans[i] === String(q.truth) : s.ans[i] === ans(q)); s.qs.forEach((q, i) => { if (!s.ok[i] && pr(q.id).l > 1) up(q.id, { l: 1 }) }); s.done = true; const g = s.ok.filter(Boolean).length, note = Math.round(g / s.qs.length * 200) / 10, top = note >= 16 && s.qs.length > 9; s.gain = g + (top ? 5 : 0); if (s.qs.length >= Math.min(20, L().cards.length)) G.t[st.list] = Math.max(G.t[st.list] || 0, note); if (top) party(); award(s.gain, ...(top ? ['test'] : [])); go() }
  if (f === 'fsync') { const c = readCode($('#sc').value); st.serr = c ? '' : 'Ce code n’est pas complet. Il compte 20 lettres et chiffres.'; if (c) link(c); draw() }
  if (f === 'fnew') {
    const rows = pairs(s).rows;
    if (rows.length < 2) { s.err = 'Il faut au moins 2 lignes avec un mot et sa traduction.'; return draw() }
    A.pick({ id: addList(s.nm.trim(), rows) });
  }
});
document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (st.v === 'learn' && st.s.q?.opts && !st.s.res && !st.s.sum && /^[1-4]$/.test(e.key)) A.opt({ i: e.key - 1 });
  const f = $('.flip'), list = st.v === 'set'; if (!f || !(list ? !st.q : st.v === 'cards' && st.s.ids[st.s.i])) return;
  const box = f.getBoundingClientRect(); if (list && (box.bottom < 60 || box.top > innerHeight - 60)) return;   // carte hors écran : les flèches font défiler
  const k = { ArrowLeft: list ? 'sno' : 'cno', ArrowRight: list ? 'syes' : 'cyes', ArrowUp: list ? 'sflip' : 'flip', ArrowDown: list ? 'sflip' : 'flip', ' ': e.target.closest('button') ? '' : list ? 'sflip' : 'flip' }[e.key];
  if (k) { e.preventDefault(); if (!e.repeat) A[k]() }
});

// ---------- démarrage ----------
const boot = d => { if (d?.st) st = { ...st, ...d.st }; draw(); sync(); if (LOCAL) { fromLink(); addEventListener('hashchange', fromLink) } };
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ st }));
hot?.ready ? hot.ready(boot) : boot(hot?.data);
})();
