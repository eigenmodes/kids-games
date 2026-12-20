// Players, progress log and competitions for the learning games.
// Everything is stored on the device (localStorage key "kidsData").
// Pages call: P.ready(cb) to get a player chosen, P.addStar, P.record, P.startMatch/P.turnPid/P.finishMatch.
// ---- speech: pick the best voice the device has, keep pitch in a natural range ----
(function () {
  let list = [];
  const load = () => { try { list = speechSynthesis.getVoices() || []; } catch (e) {} };
  load(); try { speechSynthesis.addEventListener('voiceschanged', load); } catch (e) {}
  const score = v => {
    const n = (v.name || '') + ' ' + (v.voiceURI || '');
    let s = 0;
    if (/premium/i.test(n)) s += 50;
    if (/enhanced|neural|natural|wavenet/i.test(n)) s += 40;
    if (/google/i.test(n)) s += 25;          // Chrome / Android online voices
    if (/siri/i.test(n)) s += 30;
    if (/compact|eloquence|espeak/i.test(n)) s -= 30;
    if (v.default) s += 2;
    return s;
  };
  const cache = {};
  function best(lang) {
    if (!list.length) load();
    const two = lang.slice(0, 2).toLowerCase();
    if (cache[lang] && list.includes(cache[lang])) return cache[lang];
    const c = list.filter(v => (v.lang || '').replace('_', '-').toLowerCase().startsWith(two));
    if (!c.length) return null;
    // English (and anything not Hebrew): keep the device's own first English voice — it was clear and friendly.
    // Ranking by "quality" there picked weak male voices on some devices.
    if (two !== 'he') return (cache[lang] = c[0]);
    const exact = c.filter(v => (v.lang || '').replace('_', '-').toLowerCase() === lang.toLowerCase());
    const pool = exact.length ? exact : c;
    return (cache[lang] = pool.slice().sort((a, b) => score(b) - score(a))[0]);
  }
  // parts: [[text, lang, pitch, rate], ...]
  function speak(parts, def) {
    try {
      speechSynthesis.cancel();
      def = def || {};
      parts.forEach(([t, l, p, r]) => {
        if (!t) return;
        const lang = l || 'he-IL', u = new SpeechSynthesisUtterance(t);
        u.lang = lang;
        u.rate = r || def.rate || (lang.startsWith('he') ? .95 : .85);
        u.pitch = Math.min(1.5, Math.max(.6, p || def.pitch || 1));   // extreme pitch distorts Hebrew voices badly
        const v = best(lang); if (v) u.voice = v;
        speechSynthesis.speak(u);
      });
    } catch (e) {}
  }
  window.VOICE = { best, speak, voices: () => list };
})();

(function () {
  const KEY = 'kidsData';
  const COLORS = ['#2b6cff', '#e63946', '#15803d', '#8b5cf6', '#c2410c', '#0e7490'];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  function load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    if (!d || !Array.isArray(d.players)) d = { v: 1, players: [], results: [], matches: [] };
    d.results = d.results || []; d.matches = d.matches || [];
    return d;
  }
  let D = load();
  function save() {
    if (D.results.length > 1500) D.results = D.results.slice(-1500);
    if (D.matches.length > 300) D.matches = D.matches.slice(-300);
    try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {}
  }

  // session: who is playing on this page
  let S = null; // {mode:'solo'|'match', ids:[...]}
  try { S = JSON.parse(sessionStorage.getItem('kidsSession')); } catch (e) {}
  const last = () => { try { return JSON.parse(localStorage.getItem('kidsLast')) || null; } catch (e) { return null; } };

  const P = {
    COLORS,
    data: () => D,
    reload() { D = load(); },
    list: () => D.players,
    get: id => D.players.find(p => p.id === id),
    add(name) {
      name = String(name || '').trim().slice(0, 16);
      if (!name) return null;
      const dup = D.players.find(p => p.name === name);
      if (dup) return dup;
      const p = { id: uid(), name, color: COLORS[D.players.length % COLORS.length], stars: 0, created: Date.now() };
      // stars collected before profiles existed go to the first player
      if (!D.players.length) { try { p.stars = JSON.parse(localStorage.getItem('kidsStars')) || 0; } catch (e) {} }
      D.players.push(p); save(); return p;
    },
    remove(id) {
      D.players = D.players.filter(p => p.id !== id);
      D.results = D.results.filter(r => r.pid !== id);
      save();
    },
    session: () => S,
    isMatch: () => !!(S && S.mode === 'match' && S.ids.length > 1),
    ids: () => (S ? S.ids.filter(id => P.get(id)) : []),
    soloPid: () => (S && S.ids[0]) || null,
    turnPid: i => { const ids = P.ids(); return ids[i % ids.length]; },
    activePid: null, // set by games to the player whose turn it is
    addStar(n = 1, pid) {
      const p = P.get(pid || P.activePid || P.soloPid());
      if (!p) return;
      p.stars = (p.stars || 0) + n; save(); P.paint();
    },
    record(r) {
      const pid = r.pid || P.activePid || P.soloPid();
      if (!pid) return;
      D.results.push({ pid, game: r.game || document.title, mode: r.mode || '', key: r.key || '', right: r.right | 0, total: r.total | 0, stars: r.stars | 0, wrong: (r.wrong || []).slice(0, 12), ts: Date.now(), match: !!r.match });
      save();
    },

    // ---- header: who is playing + their stars ----
    paint() {
      const t = document.getElementById('total');
      if (!t) return;
      let who = document.getElementById('whoBtn');
      if (!who) {
        who = document.createElement('button');
        who.id = 'whoBtn'; who.type = 'button';
        who.addEventListener('click', () => P.pick(() => location.reload()));
        t.parentNode.insertBefore(who, t);
      }
      if (P.isMatch()) {
        who.textContent = 'תחרות: ' + P.ids().map(id => P.get(id).name).join(', ');
        const pid = P.activePid; const p = pid && P.get(pid);
        t.textContent = '★ ' + (p ? p.stars : '');
      } else {
        const p = P.get(P.soloPid());
        who.textContent = p ? p.name : 'מי משחק?';
        t.textContent = '★ ' + (p ? p.stars : 0);
      }
    },

    // ---- picker ----
    pick(done) {
      // competition is opt-in: every game opens as single player unless someone taps "תחרות"
      let mode = 'solo';
      let sel = new Set(((S && S.ids) || (last() && last().ids) || []).filter(id => P.get(id)));
      if (mode === 'solo' && sel.size > 1) sel = new Set([[...sel][0]]);
      const ov = document.createElement('div');
      ov.className = 'pk-ov';
      ov.innerHTML = `<div class="pk card" role="dialog" aria-modal="true" aria-labelledby="pkT">
        <h2 id="pkT">מי משחק?</h2>
        <div class="seg pk-mode"><button type="button" data-m="solo">שחקן אחד</button><button type="button" data-m="match">תחרות</button></div>
        <p class="pk-hint"></p>
        <div class="pk-list"></div>
        <form class="pk-add"><label for="pkName">שחקן חדש</label><div class="pk-row"><input id="pkName" name="playerName" autocomplete="off" enterkeyhint="done" maxlength="16" placeholder="שם…"><button type="submit" class="btn alt">הוספה</button></div></form>
        <button type="button" class="btn pk-go">להתחיל</button>
      </div>`;
      document.body.appendChild(ov);
      const $q = s => ov.querySelector(s);
      function draw() {
        ov.querySelectorAll('.pk-mode button').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
        $q('.pk-hint').textContent = mode === 'solo' ? 'בוחרים שחקן' : 'בוחרים 2 עד 4 שחקנים — משחקים בתורות';
        const ps = P.list();
        $q('.pk-list').innerHTML = ps.length ? ps.map(p => `<button type="button" class="pk-p${sel.has(p.id) ? ' on' : ''}" data-id="${p.id}" aria-pressed="${sel.has(p.id)}"><span class="pk-av" style="background:${p.color}">${esc(p.name.slice(0, 1))}</span><span class="pk-n">${esc(p.name)}</span><span class="pk-s">★ ${p.stars | 0}</span></button>`).join('')
          : '<p class="pk-empty">עוד אין שחקנים — מוסיפים שם למטה</p>';
        const n = sel.size, ok = mode === 'solo' ? n === 1 : n >= 2 && n <= 4;
        const go = $q('.pk-go'); go.disabled = !ok;
        go.textContent = !ok ? (mode === 'solo' ? 'בוחרים שחקן' : 'בוחרים 2 עד 4 שחקנים') : mode === 'solo' ? `להתחיל — ${esc(P.get([...sel][0]).name)}` : `להתחיל תחרות (${n})`;
      }
      ov.querySelector('.pk-mode').addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        mode = b.dataset.m; if (mode === 'solo' && sel.size > 1) sel = new Set([[...sel][0]]); draw();
      });
      $q('.pk-list').addEventListener('click', e => {
        const b = e.target.closest('.pk-p'); if (!b) return;
        const id = b.dataset.id;
        if (mode === 'solo') sel = new Set([id]);
        else if (sel.has(id)) sel.delete(id); else if (sel.size < 4) sel.add(id);
        draw();
      });
      $q('.pk-add').addEventListener('submit', e => {
        e.preventDefault();
        const p = P.add($q('#pkName').value); $q('#pkName').value = '';
        if (!p) return;
        if (mode === 'solo') sel = new Set([p.id]); else if (sel.size < 4) sel.add(p.id);
        draw();
      });
      $q('.pk-go').addEventListener('click', () => {
        S = { mode, ids: [...sel] };
        try { sessionStorage.setItem('kidsSession', JSON.stringify(S)); localStorage.setItem('kidsLast', JSON.stringify(S)); } catch (e) {}
        ov.remove(); P.paint(); done && done();
      });
      draw();
      setTimeout(() => { const f = ov.querySelector('.pk-p.on') || ov.querySelector('.pk-p') || $q('#pkName'); f && f.focus(); }, 50);
    },
    // ask who is playing once per app session
    ready(cb) {
      const go = () => { P.paint(); cb && cb(); };
      if (window.NO_PICKER) return go();
      // ask once each time the app is opened; moving between games keeps the same player(s)
      if (S && S.ids && S.ids.some(id => P.get(id))) return go();
      P.pick(go);
    },

    // ---- competition ----
    scores: {},
    startMatch() { P.scores = {}; P.ids().forEach(id => (P.scores[id] = 0)); },
    point(pid) { P.scores[pid] = (P.scores[pid] || 0) + 1; P.bar(pid); },
    bar(pid) {
      let el = document.getElementById('pbar');
      if (!P.isMatch()) { if (el) el.remove(); return; }
      if (!el) { el = document.createElement('div'); el.id = 'pbar'; el.setAttribute('aria-live', 'polite'); const m = document.querySelector('main'); m.insertBefore(el, m.firstChild); }
      P.activePid = pid;
      el.innerHTML = P.ids().map(id => { const p = P.get(id); return `<span class="pb${id === pid ? ' on' : ''}"><i style="background:${p.color}"></i>${esc(p.name)}<b>${P.scores[id] || 0}</b></span>`; }).join('');
      const cur = P.get(pid); el.dataset.turn = cur ? 'התור של ' + cur.name : '';
      P.paint();
    },
    hideBar() { const el = document.getElementById('pbar'); if (el) el.remove(); },
    // scores: {pid: points}; perPlayer: max points each
    finishMatch({ game, mode, key, perPlayer, onAgain, onMenu }) {
      const ids = P.ids(), sc = ids.map(id => ({ id, s: P.scores[id] || 0 })).sort((a, b) => b.s - a.s);
      const top = sc[0].s, winners = sc.filter(x => x.s === top).map(x => x.id);
      D.matches.push({ id: uid(), ts: Date.now(), game: game || document.title, mode: mode || '', players: sc.map(x => ({ pid: x.id, score: x.s })), perPlayer, winners });
      sc.forEach(x => P.record({ pid: x.id, game, mode, key, right: x.s, total: perPlayer, stars: 0, match: true }));
      save();
      const names = winners.map(id => P.get(id).name);
      const ov = document.createElement('div');
      ov.className = 'pk-ov';
      ov.innerHTML = `<div class="pk card win" role="dialog" aria-modal="true" aria-labelledby="wT">
        <div class="trophy" aria-hidden="true">★</div>
        <h2 id="wT">${winners.length > 1 ? 'תיקו! ' + names.map(esc).join(' ו') : 'המנצח: ' + esc(names[0])}</h2>
        <ol class="rank">${sc.map((x, i) => { const p = P.get(x.id); return `<li class="${winners.includes(x.id) ? 'w' : ''}"><span class="pk-av" style="background:${p.color}">${esc(p.name.slice(0, 1))}</span><span class="pk-n">${esc(p.name)}</span><b>${x.s} / ${perPlayer}</b></li>`; }).join('')}</ol>
        <div class="brow"><button type="button" class="btn w-again">עוד תחרות</button><button type="button" class="btn alt w-menu">לתפריט</button></div>
      </div>`;
      document.body.appendChild(ov);
      try { window.talk && talk(winners.length > 1 ? 'תיקו! כל הכבוד לכולם' : 'המנצח הוא ' + names[0] + '. כל הכבוד'); window.beep && beep(true); } catch (e) {}
      ov.querySelector('.w-again').onclick = () => { ov.remove(); onAgain && onAgain(); };
      ov.querySelector('.w-menu').onclick = () => { ov.remove(); P.hideBar(); onMenu && onMenu(); };
      ov.querySelector('.w-again').focus();
    }
  };
  window.P = P;

  // styles for the picker, the turn bar and the winner screen
  const css = document.createElement('style');
  css.textContent = `
  #whoBtn{min-height:44px;padding:0 14px;border-radius:14px;background:var(--card,#fff);color:var(--ink,#1f1b16);font:500 16px/1.2 Rubik,system-ui,sans-serif;box-shadow:var(--clay-sm,inset 0 0 0 1px rgba(0,0,0,.1));border:2px solid rgba(255,255,255,.7);max-width:46vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .pk-ov{position:fixed;inset:0;z-index:50;background:rgba(58,50,42,.35);display:grid;place-items:center;padding:16px;overflow:auto;overscroll-behavior:contain}
  .pk{width:min(560px,100%);display:grid;gap:12px}
  .pk h2{margin:0;text-align:center;font-size:28px}
  .pk-mode{justify-content:center;margin:0}
  .pk-hint,.pk-empty{margin:0;text-align:center;color:var(--ink2,#5e554a)}
  .pk-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,200px),1fr));gap:10px}
  .pk-p{display:flex;align-items:center;gap:10px;min-height:64px;padding:8px 12px;border-radius:20px;background:var(--card,#fff);box-shadow:var(--clay-sm,inset 0 0 0 1px rgba(0,0,0,.1));border:3px solid rgba(255,255,255,.75);font:500 19px Rubik,system-ui,sans-serif;color:var(--ink,#1f1b16);text-align:start}
  .pk-p.on{background:var(--tint,#ffe9d6);box-shadow:inset 0 0 0 3px var(--accent,#c2410c),var(--clay-press,none)}
  .pk-av{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:50%;color:#fff;font-weight:600;font-size:19px}
  .pk-n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .pk-s{font-size:14px;color:var(--ink2,#5e554a);white-space:nowrap}
  .pk-add label{display:block;font-weight:500;margin-bottom:6px;color:var(--ink2,#5e554a)}
  .pk-row{display:flex;gap:8px}
  .pk-row input{flex:1;min-width:0;min-height:52px;border-radius:16px;border:2px solid rgba(150,122,92,.25);background:#fff;padding:0 14px;font:400 18px Rubik,system-ui,sans-serif;color:var(--ink,#1f1b16)}
  .pk-row input:focus-visible{outline:3px solid var(--accent,#c2410c);outline-offset:1px}
  .pk-go{width:100%;min-height:56px;font-size:21px}
  .pk-go:disabled{opacity:.5;cursor:default}
  #pbar{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:0 0 12px;position:relative;padding-top:30px}
  #pbar::before{content:attr(data-turn);position:absolute;top:0;inset-inline:0;text-align:center;font:600 20px Fredoka,Rubik,system-ui,sans-serif;color:var(--ink,#1f1b16)}
  .pb{display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:0 12px;border-radius:14px;background:var(--card,#fff);box-shadow:var(--clay-sm,inset 0 0 0 1px rgba(0,0,0,.1));font-weight:500;opacity:.6}
  .pb.on{opacity:1;box-shadow:inset 0 0 0 3px var(--accent,#c2410c),var(--clay-sm,none)}
  .pb i{width:12px;height:12px;border-radius:50%}
  .pb b{font-variant-numeric:tabular-nums}
  .win{text-align:center;justify-items:center}
  .trophy{font-size:72px;line-height:1;color:var(--star,#d99a00)}
  .rank{list-style:none;margin:0;padding:0;width:100%;display:grid;gap:8px}
  .rank li{display:flex;align-items:center;gap:10px;padding:8px 14px;border-radius:18px;background:var(--raised,#f6eee3);font-size:19px;font-weight:500}
  .rank li.w{background:#fff3cf;box-shadow:inset 0 0 0 3px var(--star,#d99a00)}
  .rank b{font-variant-numeric:tabular-nums}
  `;
  document.head.appendChild(css);
})();
