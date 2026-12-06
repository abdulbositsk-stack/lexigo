/* ============================================================
   LEXIFY RECOMMENDATION. Lexify is our free phone app for practising
   words at home. LexiGo shows it only where it can't get in a teacher's
   way: never during a quiz or battle, only on the finished screens, on
   the home menu (a small card the teacher can close) and in Settings.
   The teacher can switch it off completely in Settings.
   The QR code opens https://lexify.abdulbosit-sk.workers.dev/?from=lexigo
   so Lexify can count how many students came from LexiGo.
   ============================================================ */
(function () {
  const URL_LEXIFY = 'https://lexify.abdulbosit-sk.workers.dev/?from=lexigo';
  const URL_SHOW = 'lexify.abdulbosit-sk.workers.dev';
  const QR = 'lexify-qr.svg', ICON = 'lexify-icon.png';
  const K_ON = 'lexigo_lexify_promo_on', K_HIDE = 'lexigo_lexify_card_hidden_until';
  const get = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const on = () => get(K_ON, true) !== false;
  const uz = () => { try { return (localStorage.getItem('lexigo_lang_v1') || 'uz') !== 'en'; } catch (e) { return true; } };

  // Words for students are always Uzbek (they read them from the board).
  // Words for the teacher follow the LexiGo language.
  const S = {
    stripT: 'So‘zlar tez esdan chiqyaptimi?',
    stripP: 'Uyda <b>Lexify</b> bilan 10 daqiqa o‘ynab takrorlang. Bepul! Telefon kamerasi bilan QR kodni skanerlang.',
    bigH: 'So‘z yodlash qiyinmi?<br>Ertasi kuni unutib qo‘yasizmi?',
    bigP: '<b>Lexify</b> bilan har kuni ozgina o‘ynab o‘rganing, so‘zlar esdan chiqmaydi.',
    bigL: ['📷 Kitobingizdagi so‘zlarni rasmga oling, ilova o‘zi mashq tuzadi',
      '🎮 Kartochka, tinglash, diktant va 20 bosqichli o‘yinlar',
      '🔊 Har bir so‘zning talaffuzi va misollari',
      '🏃 So‘z marafoni: eng yaxshilarga pul mukofotlari'],
    bigF: 'Bepul · Telefonda ishlaydi · O‘rnatish shart emas',
    scan: '📱 Telefon kamerasini QR kodga qarating'
  };
  const TT = {
    cardT: ['O‘quvchilaringiz so‘zlarni uyda unutib qo‘yyaptimi?', 'Do your students forget words between lessons?'],
    cardP: ['Ularga <b>Lexify</b>’ni tavsiya qiling: uyda bepul takrorlash uchun telefon ilovasi.', 'Recommend <b>Lexify</b>: a free phone app for practising the words at home.'],
    show: ['📺 Sinfga ko‘rsatish', '📺 Show to the class'],
    poster: ['🖨 A4 poster', '🖨 A4 poster'],
    hide: ['Yopish', 'Hide'],
    setT: ['📱 Lexify tavsiyasi', '📱 Lexify recommendation'],
    setP: ['Lexify: o‘quvchilar uchun bepul uy mashqi ilovasi. LexiGo uni faqat o‘yin tugagandan keyin, natijalar ekranining pastida kichik QR kod bilan ko‘rsatadi. Dars paytida hech narsa chiqmaydi.',
      'Lexify is a free home-practice app for students. LexiGo shows it only after a game ends, as a small QR code under the results. Nothing appears during the lesson.'],
    setOn: ['O‘yin natijalarida va bosh sahifada ko‘rsatish', 'Show on game results and the home menu'],
    close: ['✕ Yopish', '✕ Close'],
    print: ['🖨 Chop etish yoki PDF saqlash', '🖨 Print or save as PDF']
  };
  const tt = k => TT[k][uz() ? 0 : 1];

  const css = `
  .lxp-strip { display:flex; align-items:center; gap:14px; margin:16px auto 0; max-width:560px; padding:12px 14px; border-radius:16px;
    background:#fff; color:#1b2340; box-shadow:0 6px 22px rgba(20,30,80,.16); border:1px solid rgba(37,72,214,.15); text-align:left; font-family:'Nunito',system-ui,sans-serif; position:relative; }
  .lxp-strip img.qr { width:86px; height:86px; flex:none; border-radius:8px; background:#fff; cursor:zoom-in; }
  .lxp-strip .lxp-t { font-weight:900; font-size:16px; display:flex; align-items:center; gap:6px; margin:0 0 3px; }
  .lxp-strip .lxp-t img { width:22px; height:22px; border-radius:6px; }
  .lxp-strip .lxp-p { margin:0; font-size:13.5px; line-height:1.35; color:#4a5272; }
  .lxp-strip .lxp-x { position:absolute; top:4px; right:6px; border:0; background:none; color:#8a90a8; font-size:16px; cursor:pointer; padding:4px; line-height:1; }
  .lxp-card { margin-top:14px; padding:14px 16px; border-radius:18px; background:linear-gradient(135deg,#eef3ff,#fff4ec); color:#1b2340;
    border:1px solid rgba(37,72,214,.14); font-family:'Nunito',system-ui,sans-serif; position:relative; text-align:left; }
  .lxp-card .lxp-head { display:flex; gap:12px; align-items:center; }
  .lxp-card .lxp-head img { width:44px; height:44px; border-radius:12px; flex:none; box-shadow:0 2px 8px rgba(0,0,0,.12); }
  .lxp-card b.t { display:block; font-size:15px; font-weight:900; line-height:1.25; }
  .lxp-card p { margin:3px 0 0; font-size:13.5px; color:#4a5272; line-height:1.35; }
  .lxp-card .lxp-btns { display:flex; gap:8px; margin-top:11px; flex-wrap:wrap; }
  .lxp-btn { border:0; border-radius:12px; padding:9px 14px; font:800 14px 'Nunito',system-ui,sans-serif; cursor:pointer; background:#fff; color:#1b2340; box-shadow:0 1px 0 rgba(0,0,0,.08), inset 0 0 0 1px rgba(27,35,64,.12); }
  .lxp-btn.pri { background:#2548d6; color:#fff; box-shadow:none; }
  .lxp-card .lxp-x { position:absolute; top:6px; right:8px; border:0; background:none; color:#8a90a8; font-size:13px; font-weight:700; cursor:pointer; padding:4px; }
  .lxp-set label { display:flex; gap:10px; align-items:center; font-weight:700; margin:10px 0; cursor:pointer; }
  .lxp-set label input { width:20px; height:20px; }
  .lxp-ov { position:fixed; inset:0; z-index:99999; background:radial-gradient(1200px 700px at 15% 10%,#2a5be8 0%,#1638a8 45%,#3a1a9c 100%); color:#fff;
    display:flex; align-items:center; justify-content:center; padding:4vh 4vw; box-sizing:border-box; font-family:'Nunito',system-ui,sans-serif; }
  .lxp-ov .lxp-in { display:flex; align-items:center; gap:5vw; max-width:1300px; width:100%; }
  .lxp-ov .lxp-txt { flex:1; min-width:0; }
  .lxp-ov .lxp-brand { display:flex; align-items:center; gap:14px; font-size:clamp(22px,3vw,40px); font-weight:900; margin-bottom:2vh; }
  .lxp-ov .lxp-brand img { width:clamp(44px,5vw,72px); height:clamp(44px,5vw,72px); border-radius:22%; background:#fff; padding:4px; box-sizing:border-box; }
  .lxp-ov h2 { font-size:clamp(28px,4.4vw,64px); line-height:1.1; margin:0 0 2vh; font-weight:900; }
  .lxp-ov .lxp-lead { font-size:clamp(17px,2vw,28px); margin:0 0 2vh; line-height:1.35; }
  .lxp-ov .lxp-lead b { color:#ffd166; }
  .lxp-ov ul { list-style:none; padding:0; margin:0 0 2.4vh; font-size:clamp(15px,1.7vw,24px); font-weight:700; line-height:1.4; }
  .lxp-ov li { margin:.5vh 0; }
  .lxp-ov .lxp-foot { font-size:clamp(14px,1.4vw,20px); opacity:.85; font-weight:700; }
  .lxp-ov .lxp-qrbox { flex:none; background:#fff; border-radius:28px; padding:clamp(14px,1.6vw,26px); text-align:center; color:#1b2340; box-shadow:0 30px 80px rgba(0,0,0,.35); }
  .lxp-ov .lxp-qrbox img { width:min(38vw,62vh); height:min(38vw,62vh); display:block; }
  .lxp-ov .lxp-scan { margin-top:10px; font-weight:900; font-size:clamp(14px,1.5vw,22px); }
  .lxp-ov .lxp-url { font-size:clamp(12px,1.1vw,16px); color:#5a6180; margin-top:4px; font-weight:700; }
  .lxp-ov .lxp-tools { position:absolute; top:16px; right:16px; display:flex; gap:8px; }
  .lxp-ov .lxp-tools .lxp-btn { background:rgba(255,255,255,.16); color:#fff; box-shadow:inset 0 0 0 1px rgba(255,255,255,.35); }
  .lxp-ov.poster { background:#fff; color:#1b2340; padding:0; overflow:auto; display:block; }
  .lxp-poster { width:210mm; min-height:297mm; margin:0 auto; box-sizing:border-box; padding:18mm 16mm; display:flex; flex-direction:column; align-items:center; text-align:center;
    background:linear-gradient(180deg,#2548d6 0, #2548d6 100mm, #fff 100mm); color:#1b2340; font-family:'Nunito',system-ui,sans-serif; }
  .lxp-poster .pb { display:flex; align-items:center; gap:10px; color:#fff; font-size:30px; font-weight:900; }
  .lxp-poster .pb img { width:54px; height:54px; border-radius:14px; background:#fff; padding:3px; box-sizing:border-box; }
  .lxp-poster h2 { color:#fff; font-size:38px; line-height:1.15; margin:8mm 0 4mm; font-weight:900; }
  .lxp-poster .pl { color:#e7ecff; font-size:20px; margin:0; line-height:1.35; }
  .lxp-poster .pl b { color:#ffd166; }
  .lxp-poster .pq { margin-top:10mm; background:#fff; border-radius:22px; padding:14px; box-shadow:0 10px 30px rgba(20,30,80,.25); }
  .lxp-poster .pq img { width:95mm; height:95mm; display:block; }
  .lxp-poster .ps { font-size:20px; font-weight:900; margin-top:5mm; }
  .lxp-poster .pu { font-size:14px; color:#5a6180; font-weight:700; }
  .lxp-poster ul { list-style:none; padding:0; margin:10mm 0 0; font-size:20px; font-weight:700; line-height:1.55; text-align:left; }
  .lxp-poster .pf { margin-top:auto; padding-top:8mm; font-size:18px; font-weight:800; color:#2548d6; }
  @media print {
    body.lxp-printing > *:not(.lxp-ov) { display:none !important; }
    html, body.lxp-printing { margin:0 !important; padding:0 !important; background:#fff !important; }
    body.lxp-printing .lxp-ov { position:static; padding:0; margin:0; }
    body.lxp-printing .lxp-poster { height:296mm; min-height:0; overflow:hidden; }
    body.lxp-printing .lxp-tools { display:none !important; }
    .lxp-poster { box-shadow:none; }
    @page { size:A4; margin:0; }
  }
  @media (max-width:760px) { .lxp-ov .lxp-in { flex-direction:column; gap:3vh; text-align:center; } .lxp-ov .lxp-brand { justify-content:center; } .lxp-ov .lxp-qrbox img { width:60vw; height:60vw; } }
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const listHTML = () => S.bigL.map(x => '<li>' + x + '</li>').join('');

  // ---------- full-screen QR for the projector ----------
  function showBig() {
    closeOv();
    const ov = document.createElement('div');
    ov.className = 'lxp-ov'; ov.setAttribute('data-no-i18n', ''); ov.setAttribute('role', 'dialog');
    ov.innerHTML = '<div class="lxp-tools"><button class="lxp-btn" data-lxp="close">' + tt('close') + '</button></div>'
      + '<div class="lxp-in"><div class="lxp-txt">'
      + '<div class="lxp-brand"><img src="' + ICON + '" alt="">Lexify</div>'
      + '<h2>' + S.bigH + '</h2><p class="lxp-lead">' + S.bigP + '</p><ul>' + listHTML() + '</ul>'
      + '<div class="lxp-foot">✅ ' + S.bigF + '</div></div>'
      + '<div class="lxp-qrbox"><img src="' + QR + '" alt="Lexify QR"><div class="lxp-scan">' + S.scan + '</div><div class="lxp-url">' + URL_SHOW + '</div></div></div>';
    document.body.appendChild(ov);
  }
  // ---------- A4 poster for the classroom wall ----------
  function showPoster() {
    closeOv();
    const ov = document.createElement('div');
    ov.className = 'lxp-ov poster'; ov.setAttribute('data-no-i18n', '');
    ov.innerHTML = '<div class="lxp-tools"><button class="lxp-btn pri" data-lxp="print" style="background:#2548d6;color:#fff">' + tt('print') + '</button>'
      + '<button class="lxp-btn" data-lxp="close" style="color:#1b2340;background:#fff">' + tt('close') + '</button></div>'
      + '<div class="lxp-poster"><div class="pb"><img src="' + ICON + '" alt="">Lexify</div>'
      + '<h2>' + S.bigH + '</h2><p class="pl">' + S.bigP + '</p>'
      + '<div class="pq"><img src="' + QR + '" alt="Lexify QR"></div>'
      + '<div class="ps">' + S.scan + '</div><div class="pu">' + URL_SHOW + '</div>'
      + '<ul>' + listHTML() + '</ul>'
      + '<div class="pf">✅ ' + S.bigF + '</div></div>';
    document.body.appendChild(ov);
  }
  function closeOv() { document.querySelectorAll('.lxp-ov').forEach(x => x.remove()); document.body.classList.remove('lxp-printing'); }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeOv(); });

  // ---------- small strip under finished games (students see it on the board) ----------
  function stripHTML() {
    return '<div class="lxp-strip" data-no-i18n><img class="qr" src="' + QR + '" alt="Lexify QR" data-lxp="big" title="Kattalashtirish">'
      + '<div><p class="lxp-t"><img src="' + ICON + '" alt="">' + S.stripT + '</p><p class="lxp-p">' + S.stripP + '</p></div>'
      + '<button class="lxp-x" data-lxp="strip-x" aria-label="Yopish">✕</button></div>';
  }
  function addStrip(host) {
    if (!on() || !host || host.querySelector('.lxp-strip')) return;
    host.insertAdjacentHTML('beforeend', stripHTML());
  }

  // ---------- home menu card (teacher) ----------
  function homeCard() {
    const panel = document.querySelector('#sec-main-menu .og-panel');
    if (!panel) return;
    const old = panel.querySelector('.lxp-card'); if (old) old.remove();
    if (!on() || Date.now() < get(K_HIDE, 0)) return;
    panel.insertAdjacentHTML('beforeend', '<div class="lxp-card" data-no-i18n><button class="lxp-x" data-lxp="card-x">' + tt('hide') + ' ✕</button>'
      + '<div class="lxp-head"><img src="' + ICON + '" alt=""><div><b class="t">' + tt('cardT') + '</b><p>' + tt('cardP') + '</p></div></div>'
      + '<div class="lxp-btns"><button class="lxp-btn pri" data-lxp="big">' + tt('show') + '</button><button class="lxp-btn" data-lxp="poster">' + tt('poster') + '</button></div></div>');
  }

  // ---------- settings card ----------
  function settingsCard() {
    const lang = document.getElementById('languageCard');
    if (!lang) return;
    let c = document.getElementById('lexifyPromoCard');
    if (!c) { c = document.createElement('div'); c.className = 'card lxp-set'; c.id = 'lexifyPromoCard'; c.style.marginTop = '12px'; c.setAttribute('data-no-i18n', ''); (document.getElementById('sec-settings') || lang.parentNode).appendChild(c); }
    c.innerHTML = '<p class="add-form-title">' + tt('setT') + '</p><p class="hint">' + tt('setP') + '</p>'
      + '<label><input type="checkbox" data-lxp="toggle"' + (on() ? ' checked' : '') + '> ' + tt('setOn') + '</label>'
      + '<div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn btn-primary" data-lxp="big">' + tt('show') + '</button><button class="btn" data-lxp="poster">' + tt('poster') + '</button></div>';
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-lxp]'); if (!b) return;
    const a = b.dataset.lxp;
    if (a === 'big') showBig();
    else if (a === 'poster') showPoster();
    else if (a === 'close') closeOv();
    else if (a === 'print') { document.body.classList.add('lxp-printing'); setTimeout(() => { window.print(); document.body.classList.remove('lxp-printing'); }, 50); }
    else if (a === 'strip-x') { const s = b.closest('.lxp-strip'); if (s) s.remove(); }
    else if (a === 'card-x') { set(K_HIDE, Date.now() + 14 * 864e5); homeCard(); }
  });
  document.addEventListener('change', e => {
    const b = e.target.closest('[data-lxp="toggle"]'); if (!b) return;
    set(K_ON, b.checked); if (b.checked) set(K_HIDE, 0);
    homeCard(); settingsCard();
  });

  // ---------- hooks into LexiGo screens ----------
  function wrap(name, after) {
    const f = window[name]; if (typeof f !== 'function') return;
    window[name] = function () { const r = f.apply(this, arguments); try { after(); } catch (e) {} return r; };
  }
  wrap('renderBattle', () => {
    if (typeof battleState !== 'undefined' && battleState && battleState.phase === 'done' && battleState.result) addStrip(document.querySelector('#battleBody .arena-panel'));
  });
  wrap('qwqRender', () => {
    if (typeof qwq !== 'undefined' && qwq && qwq.step === 'done') addStrip(document.querySelector('#qwqRoot .qwq-done'));
  });
  wrap('setAppLanguage', () => { homeCard(); settingsCard(); });
  homeCard(); settingsCard();

  window.lexifyPromo = { showBig, showPoster };
  void URL_LEXIFY;
})();
