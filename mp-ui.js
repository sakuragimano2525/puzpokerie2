/* ============================================================
   マルチプレイ：ルーム画面（ブロスタのパワーマッチ風）
   ・ランダムマッチ：チーム戦は最大6人、ソロBRは最大10人
   ・チーム戦は上段=A / 下段=B。ソロBRは10人全員が敵同士
   ・空き枠はBOT。ソロBRではBOTも各自が独立して行動する
   ・BOT枠をタップ → そこへ移動 ／ 人のいる枠をタップ → 場所を交代 ／ 自分の枠をタップ → 名前変更
   ・デュエル(1対1)：上段=1人目 / 下段=2人目。2人いる時は必ず上下に分かれて重ならない。各自が3体のキャラを選ぶ(自分のカードをタップして変更)
   ・リーダー（オレンジ）は「開始」、それ以外は「準備完了」
   ============================================================ */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const NAMEK = 'gemrush_name_v1';
  let lastLuPush = 0, net = null, L = null, started = false, tok = 0, cards = [], dcards = [], built = false, toastT = 0, handing = false, picking = false, adopting = false, adT = 0, mapK = '', doneT0 = 0, givePick = false, lastLead = null;

  const roomModeOf = id => { const m = ((window.MAPS || []).find(x => x.id === id) || {}).mode; return m === 'sd' ? 'sd' : m === 'du' ? 'du' : 'team'; };
  const luArr = p => { const a = String((p && p.lu) || '').split(',').map(x => parseInt(x, 10)); return (a.length === 3 && a.every(v => Number.isInteger(v) && v >= 0 && v < CH.length)) ? a : [Math.max(0, Math.min(CH.length - 1, (p && p.ch) | 0)), -1, -1]; };
  function myName() {
    if (window.PF) return PF.name();          // プロフィール画面で決めた名前
    let n = null;
    try { n = localStorage.getItem(NAMEK); } catch (e) {}
    if (!n) {
      n = 'ゲスト' + (1000 + Math.floor(Math.random() * 9000));
      try { localStorage.setItem(NAMEK, n); } catch (e) {}
    }
    return n;
  }
  function getNet(pid) {
    if (net && (!pid || net.pid === pid)) return net;
    if (typeof firebase === 'undefined' || typeof FIREBASE_CONFIG === 'undefined' || typeof MPNet === 'undefined') return null;
    try {
      if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
      net = MPNet.create(firebase.database(), pid ? { chCount: CH.length, pid } : { chCount: CH.length });
    } catch (e) { console.error(e); net = null; }
    return net;
  }

  const SIL = '<svg class="sil" viewBox="0 0 100 120" aria-hidden="true"><circle cx="50" cy="38" r="24" fill="#171a3e"/><path d="M8 120c0-30 18-44 42-44s42 14 42 44z" fill="#171a3e"/></svg><b class="q">?</b>';
  const CROWN = '<svg class="crown" viewBox="0 0 40 32" aria-hidden="true"><path d="M3 27 1 7l11 9L20 2l8 14 11-9-2 20z" fill="#ffc21a" stroke="#1a0f00" stroke-width="2.6" stroke-linejoin="round"/><circle cx="20" cy="21" r="2.6" fill="#ff5a3a"/></svg>';

  function build() {
    if (built) return;
    built = true;
    for (let s = 0; s < 10; s++) {
      // 配置先は render() でモードに応じて決める。
      // 通常のチーム戦は3人ずつ、ソロBRだけ5人ずつ表示する。
      const el = document.createElement('div');
      el.className = 'mrc bot';
      el.innerHTML = '<div class="mrp"></div><div class="mrn tx"></div><div class="mrbar tx"></div>';
      cards[s] = el; tap(el, () => onCard(s));
    }
    /* デュエル用：上段(slot 0 の人) 3体 / 下段(slot 3 の人) 3体。1体目のカードに名前と「準備」、2・3体目には「キャラクター-2/3」 */
    for (let i = 0; i < 6; i++) {
      const el = document.createElement('div');
      el.className = 'mrc dc bot';
      el.innerHTML = '<div class="mrp"></div><div class="mrn tx"></div><div class="dcn tx"></div><div class="mrbar tx"></div>';
      dcards[i] = el; tap(el, () => onDuCard(i));
    }
  }

  function toast(t, ms) {
    const e = $('#mrt');
    e.textContent = t; e.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => e.classList.remove('on'), ms || 2200);
  }
  function wait(t, err) {
    const w = $('#mrw');
    w.hidden = !t;
    if (t) { $('#mrwt').textContent = t; w.classList.toggle('err', !!err); }
  }

  /* ---------- 開く／戻る ---------- */
  /* Firebase は起動時に読み込まず、マルチプレイを開く時に初めて読み込む(index.html の GFLoadFB) */
  let fbBusy = false;
  function withFB(f) {
    if (typeof firebase !== 'undefined' || !window.GFLoadFB) { f(); return; }
    if (fbBusy) return;
    fbBusy = true;
    toast('接続中…', 1500);
    window.GFLoadFB(() => { fbBusy = false; f(); });
  }
  function open() { withFB(open0); }
  function open0() {
    const n = getNet();
    if (!n) { toast('オンライン機能を読み込めませんでした。通信を確認してください', 3200); return; }
    build();
    started = false; L = null; givePick = false; lastLead = null;
    cards.concat(dcards).forEach(c => { c.dataset.k = ''; });
    $('#mrh').hidden = true;
    setView('room');
    render();
    wait('マッチング中…');
    const my = ++tok;
    const fail = () => { if (my !== tok || started) return; back(true); };      // 接続できなかった：全画面のエラー表示は出さず、静かにホームへ戻る
    const wd = setTimeout(() => { if (my === tok && !L) { fail('接続できませんでした（通信状態を確認してください）'); n.leave(); } }, 16000);
    n.joinRandom({ name: myName(), nc: window.PF ? PF.nc() : 0, ch: sel, sm: mySkinSm(sel), map: MAPID, mode: roomModeOf(MAPID), lu: DULU.join(','), lm: duSkins().join('|'), rk: rkCode(sel), lr: DULU.map(rkCode).join(',') }, onLobby).then(() => {
      clearTimeout(wd);
      if (my !== tok) { n.leave(); return; }      // 待っている間に戻った
      wait(null);
    }).catch(err => {
      clearTimeout(wd);
      console.error(err);
      const denied = err && /permission/i.test(String(err.message || err));
      fail(denied ? '接続できませんでした（Firebaseのルールで書き込みが許可されていません）' : null);
    });
  }
  function back(silent) {
    tok++;
    const was = started;
    started = false; L = null; givePick = false; lastLead = null;
    if (!silent) sfx('cli', .9);
    try { if (was || MPG.on) MPG.leave(); } catch (e) { console.error(e); }
    if (net) net.leave();
    wait(null);
    $('#mrb3').hidden = true;
    setView('home');
  }

  /* ---------- ロビーの更新 ---------- */
  function onLobby(l) {
    if (!l) {
      if ((state === 'room' || (state === 'maps' && picking)) && !started && !handing) { picking = false; toast('ルームから切断されました', 2600); back(true); }
      return;
    }
    if (adopting) { adopting = false; clearTimeout(adT); wait(null); }
    L = l;
    /* 自分のキャラ・ランク区分が部屋に伝わっていなければ送る(デュエル切替・試合後のランク上昇・旧記録の補完) */
    if (net && !started) {
      const me0 = l.players && l.players[net.pid];
      if (me0 && Date.now() - lastLuPush > 1500) {
        const lu0 = DULU.join(','), lm0 = duSkins().join('|'), lr0 = DULU.map(rkCode).join(',');
        if (l.mode === 'du' && (me0.lu !== lu0 || (me0.lm || '') !== lm0 || (me0.lr || '') !== lr0 || (me0.rk | 0) !== rkCode(DULU[0]))) {
          lastLuPush = Date.now();
          try { net.setProfile({ ch: DULU[0], sm: mySkinSm(DULU[0]), lu: lu0, lm: lm0, rk: rkCode(DULU[0]), lr: lr0 }); } catch (e) { console.error(e); }
        } else if (l.mode !== 'du' && (me0.rk | 0) !== rkCode(me0.ch)) {
          lastLuPush = Date.now();
          try { net.setProfile({ rk: rkCode(me0.ch), lr: lr0 }); } catch (e) { console.error(e); }
        }
      }
    }
    /* リーダーが変わった(譲られた／リーダーが抜けた)時はお知らせ */
    if (lastLead && l.leader && l.leader !== lastLead && net) {
      const lp = l.players[l.leader];
      toast(l.leader === net.pid ? 'あなたがリーダーになりました' : ((lp && lp.name) || 'ほかの人') + ' がリーダーになりました', 2600);
    }
    if (l.leader) lastLead = l.leader;
    /* ルームのマップが、この画面のマップと違う時は、そのマップの画面へルームごと引き継ぐ(再読み込みなし) */
    if (l.map && l.map !== MAPID && !started) { handoff(l.map); return; }
    render();
    if (l.state === 'playing' && l.game && !started && l.game.t0 !== doneT0) beginGame(l);   // 終わった試合(doneT0)をもう一度始めない
  }

  /* ---------- マップの引き継ぎ ---------- */
  function handoff(id) {
    if (handing || !net) return;
    handing = true; picking = false;
    const r = net.detach();
    tok++; started = false; L = null; net = null;
    wait('マップを切り替え中…');
    $('#mrb3').hidden = true;
    let ok = false;
    if (r && window.top !== window) { try { parent.postMessage({ gf: 'map', id, sel, room: r }, '*'); ok = true; } catch (e) {} }
    if (!ok && r) {          /* 外枠なし(game.html を直接開いている)時：ページを開き直して引き継ぐ */
      try { sessionStorage.setItem('gemrush_adopt', JSON.stringify({ rid: r.rid, pid: r.pid, ts: Date.now() })); localStorage.setItem('gemrush_map', id); } catch (e) {}
      try { const u = new URL(location.href); u.searchParams.set('map', id); location.replace(u.toString()); } catch (e) { location.reload(); }
      return;
    }
    setTimeout(() => { handing = false; wait(null); }, 4000);
  }
  /* 引き継ぐ側(切り替わった先のマップ画面)：同じ人・同じルームとして監視を再開する */
  function adopt(r) { withFB(() => adopt0(r)); }
  function adopt0(r) {
    if (!r || !/^[\w-]+$/.test(r.rid || '') || !/^[\w-]+$/.test(r.pid || '')) return;
    net = null;
    const n = getNet(r.pid);
    if (!n) return;
    build();
    handing = false; picking = false; started = false; L = null; adopting = true; givePick = false; lastLead = null;
    cards.concat(dcards).forEach(c => { c.dataset.k = ''; });
    $('#mrh').hidden = true;
    setView('room');
    render();
    wait('ルームに接続中…');
    const my = ++tok;
    n.attach(r.rid, onLobby);
    clearTimeout(adT);
    adT = setTimeout(() => { if (my === tok && adopting) { adopting = false; back(true); } }, 10000);      // 接続できなかった：静かにホームへ戻る
  }

  function beginGame(l) {
    started = true;
    if (!l.game.cfg.some(e => e.pid === net.pid)) { toast('試合に参加できませんでした'); back(true); return; }
    MPG.begin(net, l.game);
    const b = $('#mrb3');
    b.hidden = false;
    const t0 = l.game.t0;
    const tick = () => {
      if (!started) return;
      const r = Math.ceil((t0 - net.now()) / 1000);
      b.textContent = r > 0 ? 'バトル開始まで ' + r : 'スタート！';
      if (r > 0) setTimeout(tick, 120);
    };
    tick();
    setTimeout(() => {
      if (!started || state !== 'room') return;
      b.hidden = true;
      sfx('ma', 1); bgm(null);
      startGame();
    }, Math.max(0, t0 - net.now() - 250));
  }

  function fillPortrait(el, p) {
    const box = el.querySelector('.mrp');
    box.innerHTML = '';
    if (!p) { box.innerHTML = SIL; return; }
    const ci = Math.max(0, Math.min(CH.length - 1, p.ch | 0));
    box.style.setProperty('--pc', CH[ci].col);
    let df = null;
    try { df = skinCardDiff(ci, skinMid(ci, p.sm)); if (df != null) skinThumbReq(df); } catch (e) { console.error(e); }   // 自分のカードと違うスキンなら、そのスキンの顔絵を用意
    try { box.append(vsPortrait({ c: CH[ci], skp: df })); } catch (e) { box.textContent = CH[ci].ic; }
  }

  function fillDuPortrait(el, ci, sm) {
    const box = el.querySelector('.mrp');
    box.innerHTML = '';
    if (ci == null || ci < 0) { box.innerHTML = SIL; return; }
    ci = Math.max(0, Math.min(CH.length - 1, ci | 0));
    box.style.setProperty('--pc', CH[ci].col);
    let df = null;
    try { df = skinCardDiff(ci, skinMid(ci, sm)); if (df != null) skinThumbReq(df); } catch (e) { console.error(e); }
    try { box.append(vsPortrait({ c: CH[ci], skp: df })); } catch (e) { box.textContent = CH[ci].ic; }
  }
  /* デュエルの部屋の描画：上段(slot 0)・下段(slot 3)の2人が、それぞれ3体ずつ。空いている側はBOT(3体) */
  function renderDu(ps, me, leader, ids) {
    const top = $('#mra'), bot = $('#mrb2');
    dcards.forEach((el, i) => (i < 3 ? top : bot).append(el));
    cards.forEach(el => { if (el) el.hidden = true; });
    let humans = 0;
    for (let side = 0; side < 2; side++) {
      const k = ids.find(q => ps[q].slot === side * 3 && !ps[q].lost), p = k ? ps[k] : null;
      if (p) humans++;
      const lu = p ? luArr(p) : [-1, -1, -1], sms = p ? String(p.lm || '').split('|') : [];
      for (let i = 0; i < 3; i++) {
        const el = dcards[side * 3 + i];
        el.hidden = false;
        const key = p ? k + '|' + lu[i] + '|' + (sms[i] || '') : 'bot';
        if (el.dataset.k !== key) { el.dataset.k = key; fillDuPortrait(el, lu[i] >= 0 ? lu[i] : null, sms[i] || ''); }
        el.classList.toggle('bot', !p);
        el.classList.toggle('me', !!k && k === me);
        el.classList.toggle('lead', !!k && k === leader && i === 0);
        const cn = el.querySelector('.mrn'), pn = el.querySelector('.dcn'), bar = el.querySelector('.mrbar');
        cn.textContent = p ? (lu[i] >= 0 ? CH[lu[i]].n : '') : 'BOT';
        if (i === 0) {
          const nm = p ? p.name : 'BOT';
          pn.textContent = nm; pn.style.fontSize = nm.length > 7 ? '1.9vmin' : '';
          pn.style.color = (p && window.PF) ? PF.colorOf(p.nc) : '';
          const st = !p ? 'ready' : (k === leader ? 'lead' : (p.ready ? 'ready' : 'wait'));
          bar.className = 'mrbar tx ' + st;
          bar.textContent = !p ? 'ボット' : (st === 'wait' ? '準備中' : '準備完了');
        } else {
          pn.textContent = '';
          bar.className = 'mrbar tx sub';
          bar.textContent = 'キャラクター-' + (i + 1);
        }
        const cr = el.querySelector('.crown');
        if (i === 0 && k && k === leader && !cr) el.insertAdjacentHTML('beforeend', CROWN);
        else if (!(i === 0 && k && k === leader) && cr) cr.remove();
      }
    }
    return humans;
  }

  function render() {
    if (!built) return;
    const ps = (L && L.players) || {}, me = net ? net.pid : '', leader = L ? L.leader : null;
    const ids = Object.keys(ps);
    const sdRoom = !!(L && L.mode === 'sd');
    const duRoom = !!(L && L.mode === 'du');
    const panel = $('#mrpn'); if (panel) { panel.classList.toggle('sdroom', sdRoom); panel.classList.toggle('duroom', duRoom); }
    dcards.forEach(el => { if (el) el.hidden = !duRoom; });
    const topRow = $('#mra'), bottomRow = $('#mrb2');
    const perRow = sdRoom ? 5 : 3;
    // 通常モードの既存レイアウト(上3・下3)は維持し、
    // ソロBRのときだけ上5・下5に切り替える。
    if (!duRoom) for (let s = 0; s < 10; s++) {
      const el = cards[s];
      if (el) (s < perRow ? topRow : bottomRow).append(el);
    }
    let humans = 0;
    if (duRoom) humans = renderDu(ps, me, leader, ids);
    else for (let s = 0; s < 10; s++) {
      const el = cards[s]; if (!el) continue;
      el.hidden = !sdRoom && s >= 6;
      const k = ids.find(q => ps[q].slot === s), p = k ? ps[k] : null;
      if (p) humans++;
      const key = p ? k + '|' + p.ch + '|' + (p.sm || '') : 'bot';
      if (el.dataset.k !== key) { el.dataset.k = key; fillPortrait(el, p); }
      el.classList.toggle('bot', !p);
      el.classList.toggle('me', k === me);
      el.classList.toggle('lead', !!k && k === leader);
      const nm = el.querySelector('.mrn'), tx = p ? p.name : 'BOT';
      nm.textContent = tx; nm.style.fontSize = tx.length > 7 ? '2vmin' : (tx.length > 5 ? '2.3vmin' : '');
      nm.style.color = (p && window.PF) ? PF.colorOf(p.nc) : '';      // 名前の色（BOTは従来の色）
      const bar = el.querySelector('.mrbar');
      const st = !p ? 'ready' : (k === leader ? 'lead' : (p.ready ? 'ready' : 'wait'));
      bar.className = 'mrbar tx ' + st;
      bar.textContent = st === 'wait' ? '準備中' : '準備完了';
      const cr = el.querySelector('.crown');
      if (k === leader && !cr) el.insertAdjacentHTML('beforeend', CROWN);
      else if (k !== leader && cr) cr.remove();
    }
    /* 左下：いまのモード・マップ(リーダーだけ変えられる) */
    const mb = $('#mrm');
    if (mb) {
      mb.hidden = !(L && ps[me]);
      const id = (L && L.map) || MAPID, e = window.MSUI && MSUI.entry(id);
      if (e && mapK !== id) {
        mapK = id;
        mb.style.setProperty('--mc', e.mode.col); mb.style.setProperty('--md', e.mode.dark);
        mb.querySelector('.mrmi').innerHTML = MSUI.icon(e.mode.id);
        mb.querySelector('b').textContent = e.mode.name;
        mb.querySelector('small').textContent = e.map.name;
      }
      mb.classList.toggle('lock', me !== leader);
    }
    /* 中央下：キャラ変更(いま選んでいるキャラを表示) */
    const cb = $('#mrc');
    if (cb) {
      cb.hidden = !(L && ps[me]) || duRoom;      // デュエルは3体ぶんのカードをタップして変える
      if (ps[me] && !duRoom) {
        const c = CH[Math.max(0, Math.min(CH.length - 1, ps[me].ch | 0))];
        cb.querySelector('.mrci').textContent = c.ic;
        cb.querySelector('small').textContent = c.n;
      }
    }
    /* リーダーを譲るボタン(リーダーだけ・待機中だけ・ほかに人がいる時だけ) */
    const gl = $('#mrl');
    if (gl) {
      const others = ids.filter(q => q !== me && !ps[q].lost);
      const can = !!(L && ps[me] && me === leader && L.state === 'lobby' && !started && others.length);
      if (!can) givePick = false;
      gl.hidden = !can;
      gl.classList.toggle('on', givePick);
      gl.querySelector('small').textContent = givePick ? '譲る人のカードをタップ' : '押して、譲る人を選ぶ';
      for (let s = 0; s < 10; s++) {
        const el = cards[s]; if (!el) continue;
        const k = ids.find(q => ps[q].slot === s);
        el.classList.toggle('pk', givePick && !!k && k !== me && !ps[k].lost);
      }
    }
    const btn = $('#mrg'), st = $('#mrs');
    if (!L || !ps[me]) { btn.hidden = true; st.textContent = ''; return; }
    btn.hidden = false;
    const isLead = me === leader, others = ids.filter(q => q !== leader), allReady = others.every(q => ps[q].ready);
    if (isLead) {
      btn.textContent = '開始';
      btn.classList.toggle('off', !allReady);
      st.textContent = givePick ? 'リーダーを譲る人のカードをタップしてね（やめる時はもう一度ボタンを押す）' : allReady ? humans + '人で' + (sdRoom ? 'ソロバトルロイヤル' : duRoom ? 'デュエル' : 'バトル') + '開始できます（' + (duRoom ? '空いている側はBOT' : '残りはBOT') + '）' : '全員の準備完了を待っています…';
    } else {
      btn.textContent = ps[me].ready ? '準備取消' : '準備完了';
      btn.classList.remove('off');
      st.textContent = ps[me].ready ? 'リーダーの開始を待っています…' : '準備ができたら「準備完了」を押してね';
    }
  }

  /* ---------- 操作 ---------- */
  /* デュエル：自分のカード → その枠のキャラを選び直す / 空いている側(BOT)のカード → そちら側へ移動 / 相手のカード → 上下を入れ替え */
  function onDuCard(i) {
    if (!L || started || !net) return;
    const ps = L.players, side = i < 3 ? 0 : 1, k = Object.keys(ps).find(q => ps[q].slot === side * 3 && !ps[q].lost);
    if (k === net.pid) { sfx('cli', .9); givePick = false; try { duRoomPick(i % 3); } catch (e) { console.error(e); } return; }
    if (givePick) { onCard(side * 3); return; }       // リーダーを譲る人を選んでいる最中は、相手のカードをタップして決める
    sfx('cli', .9);
    net.moveTo(side * 3);
  }
  function onCard(s) {
    if (!L || started) return;
    const ps = L.players, k = Object.keys(ps).find(q => ps[q].slot === s);
    if (givePick) {                 // リーダーを譲る相手を選んでいる最中
      givePick = false;
      if (k && k !== net.pid && !ps[k].lost) {
        const nm = ps[k].name || 'その人';
        sfx('cli', .9);
        net.transferLeader(k).then(r => {
          if (r === 'ok') toast(nm + ' にリーダーを譲りました', 2600);
          else if (r === 'leader') toast('あなたはもうリーダーではありません');
          else if (r === 'playing') toast('試合中はリーダーを譲れません');
          else toast('リーダーを譲れませんでした。もう一度お試しください', 2600);
        }).catch(e => { console.error(e); toast('リーダーを譲れませんでした', 2400); });
      } else toast('リーダー交代をやめました');
      render();
      return;
    }
    if (k === net.pid) {            // 自分の枠 → 名前変更
      const apply = v => {
        if (!v || !v.trim()) return;
        const nm = v.trim().slice(0, 10);
        if (window.PF) PF.setName(nm);
        else { try { localStorage.setItem(NAMEK, nm); } catch (e) {} }
        if (net) net.setProfile({ name: nm });
      };
      if (window.PF && PF.ask) PF.ask(ps[k].name, apply);       // ゲーム内の入力欄（全画面のまま）
      else apply(prompt('名前を入力してください（10文字まで）', ps[k].name));
      return;
    }
    sfx('cli', .9);
    net.moveTo(s);                  // BOT枠なら移動／人がいれば場所を交代
  }

  function init() {
    if (!$('#mr')) return;
    tap($('#mrb'), () => back());
    tap($('#mrm'), () => {
      if (!L || started || !net) return;
      if (net.pid !== L.leader) { toast('マップを変えられるのはリーダーだけです'); return; }
      sfx('cli', .9);
      picking = true;
      if (window.MSUI) MSUI.openFor(L.map || MAPID);
    });
    tap($('#mrc'), () => {
      if (!L || started || !net) return;
      sfx('cli', .9);
      givePick = false;
      pickChar();
    });
    tap($('#mrl'), () => {
      if (!L || started || !net || net.pid !== L.leader) return;
      sfx('cli', .9);
      if (!Object.keys(L.players).some(q => q !== net.pid && !L.players[q].lost)) { toast('ほかに人がいません'); return; }
      givePick = !givePick;
      if (givePick) toast('リーダーを譲る人のカードをタップしてね', 2400);
      render();
    });
    tap($('#mri'), () => {
      sfx('cli', .9);
      const h = $('#mrh .mrhc');
      if (h) h.innerHTML = L && L.mode === 'du'
        ? '<b class="tx">あそびかた（デュエル）</b><p>・1対1で戦います。自分も相手も3体のキャラを選びます</p><p>・上が1人目、下が2人目。2人いる時は必ず上下に分かれます</p><p>・自分のカードをタップすると、その枠のキャラを変えられます（左から順に出てきます）</p><p>・どちらかのキャラがやられたらラウンド終了。勝ったキャラはそのまま、やられた側は次のキャラに交代します</p><p>・必殺技ゲージは%のまま次のキャラに引き継がれます</p><p>・相手の3体を先に全部倒したほうの勝ち。18秒たつと毒ガスが迫ってきます</p><p>・空いている側はBOT(3体)が入ります／リーダーが「開始」でスタート</p>'
        : L && L.mode === 'sd'
        ? '<b class="tx">あそびかた</b><p>・10人全員が敵同士。チームはありません</p><p>・空き枠はBOTになり、BOTもそれぞれ別々に行動します</p><p>・枠をタップすると参加位置を入れ替えられます</p><p>・左下のマップボタンからソロ用マップを選べます（リーダーのみ）</p><p>・全員の準備ができたらリーダーが「開始」します</p><p>・リーダーは左の「リーダーを譲る」で、ほかの人にリーダーを渡せます</p>'
        : '<b class="tx">あそびかた</b><p>・「？」の枠(BOT)をタップ → そこへ移動</p><p>・人のいる枠をタップ → 場所を交代</p><p>・上がAチーム／下がBチーム。空いた枠はBOTが入ります</p><p>・左下のマップボタンからマップを選べます（リーダーのみ）</p><p>・オレンジの人(リーダー)が「開始」で試合スタート</p><p>・リーダーは左の「リーダーを譲る」で、ほかの人にリーダーを渡せます</p>';
      $('#mrh').hidden = !$('#mrh').hidden;
    });
    tap($('#mrh'), () => { $('#mrh').hidden = true; });
    tap($('#mrg'), async () => {
      if (!L || started) return;
      sfx('cli', .9);
      const ps = L.players, me = net.pid;
      if (!ps[me]) return;
      if (me === L.leader) {
        const r = await net.start();
        if (r === 'notready') toast('全員の準備完了を待っています');
        else if (r !== 'ok') toast('開始できませんでした。もう一度お試しください');
      } else net.setReady(!ps[me].ready);
    });
  }

  /* 試合のあと：ホームへ戻らず、同じルームのロビーへ戻る */
  function canReturn() { return !!net && started && !!L; }
  function returnToRoom() {
    if (L && L.game) doneT0 = L.game.t0;
    started = false;
    cards.concat(dcards).forEach(c => { c.dataset.k = ''; });
    $('#mrb3').hidden = true;
    $('#mrh').hidden = true;
    wait(null);
    setView('room');
    if (net && net.lobby) L = net.lobby;
    render();
  }

  /* ルームでキャラを変えた(script.js の「選択」から)：ロビーの自分のキャラを更新して全員に見せる */
  function setChar(i) {
    if (net && L && !started) {
      if (L.mode === 'du') net.setProfile({ ch: DULU[0], sm: mySkinSm(DULU[0]), lu: DULU.join(','), lm: duSkins().join('|'), rk: rkCode(DULU[0]), lr: DULU.map(rkCode).join(',') });      // デュエル：3体ぜんぶ送る(ランク区分も)
      else net.setProfile({ ch: i, sm: mySkinSm(i), rk: rkCode(i), lr: DULU.map(rkCode).join(',') });
    }
    render();
  }

  window.MRUI = {
    open, adopt, canReturn, returnToRoom, setChar,
    pickMap(id) {
      picking = false;
      if (!net || !L || net.pid !== L.leader || id === (L.map || MAPID)) return;
      net.setMap(id).then(r => {
        if (r === 'too_many') toast('参加人数が多いため、このモードには変更できません（チーム戦は最大6人です）', 3200);
        else if (r !== 'ok' && r !== 'same') toast('マップを変更できませんでした', 2400);
      }).catch(e => { console.error(e); toast('マップを変更できませんでした', 2400); });
    },
    cancelPick() { picking = false; },
    map() { return (L && L.map) || MAPID; },
    refresh() { if (state === 'room' && built) { cards.concat(dcards).forEach(c => { c.dataset.k = ''; }); render(); } },
  };
  init();
  /* 外枠なしで開いている時にマップが変わって開き直された場合：ルームを引き継ぐ */
  try {
    const a = JSON.parse(sessionStorage.getItem('gemrush_adopt') || 'null');
    sessionStorage.removeItem('gemrush_adopt');
    if (a && Date.now() - a.ts < 20000) setTimeout(() => adopt(a), 400);
  } catch (e) {}
})();
