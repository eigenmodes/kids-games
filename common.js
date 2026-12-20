// Shared helpers for the learning games: speech, sounds, star bank, quiz engine.
const $ = i => document.getElementById(i);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rnd = a => a[Math.floor(Math.random() * a.length)];
const KS = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// stars belong to the player whose turn it is (players.js)
function paintStars() { if (window.P) P.paint(); }
function addStar(n = 1) { if (window.P) P.addStar(n); }
const toParts = (t, lang) => !t ? [] : Array.isArray(t) ? t : [[t, lang || 'he-IL']];

let AC;
function beep(ok) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    (ok ? [523, 659, 784] : [300, 220]).forEach((f, k) => {
      const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + k * .11;
      o.type = ok ? 'triangle' : 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .25);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + .3);
    });
  } catch (e) {}
}

// talk('text') or talk('text','en-US') or talk([['שלום','he-IL'],['hello','en-US', pitch, rate]])
function talk(t, lang) {
  const parts = Array.isArray(t) ? t : [[t, lang || 'he-IL']];
  if (window.VOICE) return VOICE.speak(parts);
  try {
    speechSynthesis.cancel();
    const voices = speechSynthesis.getVoices();
    parts.forEach(([txt, lg, pitch, rate]) => {
      if (!txt) return;
      const u = new SpeechSynthesisUtterance(txt);
      u.lang = lg || 'he-IL'; u.rate = rate || .85; if (pitch) u.pitch = pitch;
      const v = voices.find(v => v.lang.replace('_', '-').toLowerCase().startsWith(u.lang.slice(0, 2).toLowerCase()));
      if (v) u.voice = v;
      speechSynthesis.speak(u);
    });
  } catch (e) {}
}

const PRAISE = ['כל הכבוד', 'מעולה', 'מצוין', 'נכון מאוד', 'יופי'];
function show(v) {
  document.querySelectorAll('section[data-v]').forEach(s => s.classList.toggle('hide', s.dataset.v !== v));
  paintStars(); scrollTo(0, 0);
}
const bestKey = k => (window.P && P.soloPid() ? P.soloPid() + ':' : '') + k;
const best = k => KS.get('best', {})[bestKey(k)] || 0;
const bestStars = k => '★'.repeat(best(k));
function saveBest(k, st) { if (!k) return; const b = KS.get('best', {}); k = bestKey(k); b[k] = Math.max(b[k] || 0, st); KS.set('best', b); }

// ---------- quiz engine ----------
// cfg = { key, n, gen(i) -> { title, prompt(html), say, lang, opts:[{html, ok, cls}], cols, after, afterSay, hint } }
const Q = { n: 10 };
function mountQuiz(onMenu) {
  document.querySelector('main').insertAdjacentHTML('beforeend', `
  <section id="quiz" data-v="quiz" class="card hide">
    <div class="top"><button class="sm" id="qBack">חזרה</button><div class="prog"><i id="qBar"></i></div><button class="sm" id="qSpeak">להשמיע שוב</button></div>
    <p class="qtitle" id="qTitle"></p>
    <div class="prompt" id="qPrompt"></div>
    <div class="opts" id="qOpts"></div>
    <p class="msg" id="qMsg" aria-live="polite"></p>
  </section>
  <section id="end" data-v="end" class="card hide">
    <h2 id="endT"></h2><div class="bigS" id="endS"></div><p id="endP"></p>
    <div class="brow"><button class="btn" id="again">עוד סיבוב</button><button class="btn alt" id="home">לתפריט</button></div>
  </section>`);
  $('qOpts').addEventListener('click', e => { const b = e.target.closest('.opt'); if (b) qPick(b); });
  $('qSpeak').addEventListener('click', () => Q.cur && talk(Q.cur.repeat || Q.cur.say, Q.cur.lang));
  $('qPrompt').addEventListener('click', e => { if (Q.cur && e.target.closest('[data-replay]')) talk(Q.cur.repeat || Q.cur.say, Q.cur.lang); });
  Q.onMenu = onMenu;
  $('qBack').addEventListener('click', () => { clearTimeout(Q.t); if (window.P) P.hideBar(); onMenu(); });
  $('home').addEventListener('click', onMenu);
  $('again').addEventListener('click', () => (Q.replay || quiz)(Q.cfg));
}
function quiz(cfg) {
  Q.cfg = cfg; Q.i = 0; Q.right = 0; Q.wrong = []; Q.replay = null;
  Q.match = !!(window.P && P.isMatch());
  if (Q.match) { P.startMatch(); Q.per = cfg.perPlayer || 5; Q.n = Q.per * P.ids().length; }
  else Q.n = cfg.n || 10;
  qNext();
}
function qNext() {
  if (Q.i >= Q.n) return qEnd();
  Q.tries = 0; Q.lock = 0;
  const c = Q.cur = Q.cfg.gen(Q.i);
  if (window.P) {
    Q.pid = Q.match ? P.turnPid(Q.i) : P.soloPid();
    P.activePid = Q.pid;
    if (Q.match) {
      P.bar(Q.pid);
      const who = P.get(Q.pid);
      c.say = [['התור של ' + who.name, 'he-IL'], ...toParts(c.say, c.lang)];
    }
  }
  $('qTitle').textContent = c.title || '';
  $('qPrompt').innerHTML = c.prompt || '';
  const cols = c.cols || Math.min(c.opts.length, 4);
  $('qOpts').style.setProperty('--n', cols); $('qOpts').dataset.n = cols;
  $('qOpts').innerHTML = c.opts.map((o, k) => `<button class="opt ${o.cls || ''}" data-k="${k}"${o.label ? ` aria-label="${esc(o.label)}"` : ''}>${o.html}</button>`).join('');
  $('qMsg').textContent = '';
  $('qBar').style.width = Q.i / Q.n * 100 + '%';
  show('quiz');
  if (c.say) setTimeout(() => talk(c.say, c.lang), 250);
}
function qPick(btn) {
  if (Q.lock || btn.classList.contains('bad')) return;
  const c = Q.cur, o = c.opts[+btn.dataset.k], m = $('qMsg');
  if (o.ok) {
    btn.classList.add('good'); beep(true);
    if (!Q.tries) { Q.right++; addStar(); if (Q.match) P.point(Q.pid); }
    m.textContent = c.after || rnd(PRAISE);
    m.classList.remove('pop'); void m.offsetWidth; m.classList.add('pop');
    if (c.afterSay) talk(c.afterSay, c.afterLang || c.lang);
    Q.lock = 1; Q.t = setTimeout(() => { Q.i++; qNext(); }, c.wait || 1700);
  } else {
    btn.classList.add('bad'); beep(false); Q.tries++;
    if (Q.tries === 1) Q.wrong.push(String(c.item || c.after || c.title || '').slice(0, 40));
    m.textContent = c.hint || 'כמעט, עוד ניסיון';
    if (c.repeat) setTimeout(() => talk(c.repeat, c.lang), 450);
  }
}
function qEnd() {
  const game = Q.cfg.game || document.title, mode = Q.cfg.label || '';
  if (Q.match) {
    $('qBar').style.width = '100%';
    P.finishMatch({ game, mode, key: Q.cfg.key, perPlayer: Q.per, onAgain: () => quiz(Q.cfg), onMenu: Q.onMenu });
    return;
  }
  const n = Q.right, st = n >= Q.n * .9 ? 3 : n >= Q.n * .6 ? 2 : 1;
  saveBest(Q.cfg.key, st);
  if (window.P) P.record({ game, mode, key: Q.cfg.key, right: n, total: Q.n, stars: st, wrong: Q.wrong });
  endScreen(st, `ענית נכון בפעם הראשונה על ${n} מתוך ${Q.n} שאלות`);
}
function endScreen(st, line) {
  $('endT').textContent = st === 3 ? 'שלושה כוכבים' : st === 2 ? 'עבודה יפה' : 'כל הכבוד על המאמץ';
  $('endS').textContent = '★'.repeat(st) + '☆'.repeat(3 - st);
  $('endP').textContent = line;
  show('end'); beep(true);
}

// ask who is playing before the first game on this page
document.addEventListener('DOMContentLoaded', () => { if (window.P) P.ready(); });
// pick voices early (Chrome loads them async)
try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => {}; } catch (e) {}
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // when an update takes over, reload once so the new version shows
  {const had=!!navigator.serviceWorker.controller;let done=0;navigator.serviceWorker.addEventListener("controllerchange",()=>{if(had&&!done){done=1;location.reload()}})}
}
