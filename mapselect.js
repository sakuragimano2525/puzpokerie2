/* ============================================================
   マップ選択画面（ホームのイベント枠をタップ → ブロスタ風のカード一覧）
   ・モードごとにカードが並ぶ。カードのヘッダ＝モードの色・アイコン・モード名・マップ名、下の絵＝バナー
       モードの色・アイコン：エメラルドハント=紫 ui1.png / ノックアウト=オレンジ nocki.png / 強奪=ピンク gouda.png / 殲滅=ピンク sen.png / ホットゾーン=赤 hot1.png(無ければ描いたマーク)
       殲滅(新) … ピンク(本家の色) / アイコン=sen.png(無ければ描いたドクロ) ← 先に10キルしたチームの勝ち
       バナーは「マップのテーマ」で決まる(モードは関係なし)：洞窟 → banner.png / 荒野(砂漠) → banner2.png / お菓子 → banner3.png / おもちゃ → banner4.png / クリスマス → banner5.png
     画像が同じフォルダに無いときは、描いたマークとグラデーションで代用する
   ・カードをタップ → そのマップを選んで読み込み直す(マップは起動時に組み立てるため)
   ・カード右上の i → マップ全体の簡易マップ(地形・出撃位置・凡例)
   ・モードやマップを増やすときは、下の MODES に足すだけ
       maps[].id = ゲーム本体のマップ名('gem'＝洞窟 / 'ko'＝砂漠)。新しい地形を足すなら script.js の MAPROWS と合わせる
   ============================================================ */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const HTML = document.documentElement;

  /* ---------- モードとマップの一覧 ---------- */
  const MODES = [
    { id: 'gem', name: 'エメラルドハント', col: '#a63ff0', dark: '#6d1fb8',
      rule: '中央の鉱山から出てくるジェムを10個集めて、そのまま12秒間守り切ったチームの勝ち。ジェムを持ったままやられると落としてしまう。',
      maps: [{ id: 'gem', name: 'ごつごつ坑道', bg: 'cave' }] },
    { id: 'ko', name: 'ノックアウト', col: '#f58a16', dark: '#b85d00',
      rule: '相手チームを全滅させたらそのラウンドの勝ち。やられたら、そのラウンドが終わるまで復活できない。3ラウンドのうち先に2ラウンド取ったチームの勝ち。時間がたつと毒ガスが迫ってくる。内側の壁は、壁を壊せる攻撃で壊れる。',
      maps: [{ id: 'ko', name: 'ゴールドアームの渓谷', bg: 'desert' }] },
    { id: 'hs', name: '強奪', col: '#e83fa0', dark: '#9c1a6c',
      rule: '相手チームの金庫を先に壊したチームの勝ち。制限時間内に壊せなければ、金庫のHPが多く残っているチームの勝ち。やられても少しすると復活できるので、自分の金庫も守ろう。内側のクッキーの壁は、壁を壊せる攻撃で壊れる。',
      maps: [{ id: 'hs', name: 'お菓子の金庫室', bg: 'candy' }] },
    { id: 'wo', name: '殲滅', col: '#f723ae', dark: '#b1157f',
      rule: '先に相手チームを10回キルしたチームの勝ち。制限時間は3分で、時間切れのときはキルが多いチームの勝ち。同点ならサドンデス。やられても少しすると復活できる。内側のクッキーの壁は、壁を壊せる攻撃で壊れる。',
      maps: [] },  /* 殲滅のマップは maps.js の mode:"wo" のマップが自動で並ぶ */
    { id: 'hz', name: 'ホットゾーン', col: '#e8452c', dark: '#a82a14',
      rule: 'マップにある丸いゾーンの中にいると、自分のチームの占拠メーターが0.5秒ごとに約1%ずつ上がる。敵がゾーンに入っていても邪魔されないし、何人乗っても上がる速さは同じ。タレットなどの召喚物は数えない。いちど上がったメーターは戻らず、先に100%にしたチームの勝ち。制限時間は3分で、時間切れのときはメーターが多いチームの勝ち。同点なら延長。やられても少しすると復活できる。',
      maps: [] },  /* ホットゾーンのマップは maps.js の mode:"hz" のマップが自動で並ぶ。マップの Z のマスがゾーン */
    { id: 'sd', name: 'ソロバトルロイヤル', col: '#33b43a', dark: '#1b7a2a',
      rule: '10人で戦って、最後まで生き残った1人の勝ち。味方はいない。パワーボックスを壊すとパワーキューブが出て、拾うほど体力とダメージが10%ずつアップする。時間がたつと毒ガスが外側から迫ってくる。やられたら復活できず、その時の残り人数が順位になる。',
      maps: [] },   /* ソロバトルロイヤルのマップは maps.js の mode:"sd" のマップが自動で並ぶ */
    { id: 'du', name: 'デュエル', col: '#14a3e6', dark: '#0a62a6',
      rule: '1対1で戦うモード。自分も相手も3体のキャラを選び、1体ずつ順番に出てくる。1ラウンドは、どちらかのキャラがやられたら終わり。勝ったキャラはそのまま残り、やられた側は次のキャラに交代する。相手の3体を先に全部倒したほうの勝ち。必殺技ゲージは%のまま次のキャラに引き継がれる。ラウンドが始まって18秒たつと、毒ガスが外側から迫ってくる。内側の壁は、壁を壊せる攻撃で壊れる。',
      maps: [] }   /* デュエルのマップは maps.js の mode:"du" のマップが自動で並ぶ */
  ];
  /* マップメーカーで作った maps.js のマップを、モードごとのカード一覧に足す */
  /* マップのテーマ(見た目)：maps.js の "theme"('cave'=洞窟 / 'desert'=砂漠 / 'candy'=お菓子 / 'toy'=おもちゃ / 'xmas'=クリスマス / 'space'=宇宙)。無ければモードのもとのテーマ。ルール(mode)とは別々に選べる */
  const themeOf = m => (m.theme === 'cave' && m.mode === 'sd') ? 'desert' : (m.theme === 'cave' || m.theme === 'desert' || m.theme === 'candy' || m.theme === 'toy' || m.theme === 'xmas' || m.theme === 'space') ? m.theme : (m.mode === 'ko' || m.mode === 'sd' || m.mode === 'du') ? 'desert' : m.mode === 'hs' ? 'candy' : 'cave';
  /* バナーはモードではなく「マップのテーマ」で決める(洞窟=banner.png / 荒野=banner2.png / お菓子=banner3.png / おもちゃ=banner4.png)。
     最初から入っているマップも、maps.js の theme に合わせて変わる(例：エメラルドハントでもテーマがお菓子なら banner3.png) */
  MODES.forEach(md => md.maps.forEach(mp => { const m = (window.MAPS || []).find(x => x.id === mp.id); if (m) mp.bg = themeOf(m); }));
  (window.MAPS || []).forEach(m => { if (m.builtin) return; const md = MODES.find(x => x.id === m.mode); if (md) md.maps.push({ id: m.id, name: String(m.name).replace(/[<>&"]/g, ''), bg: themeOf(m) }); });
  /* マップメーカーで削除した既存マップは一覧に出さない */
  MODES.forEach(md => { md.maps = md.maps.filter(mp => !(window.MAPS_DELETED || []).includes(mp.id)); });
  const ALL = [];
  MODES.forEach(m => m.maps.forEach(mp => ALL.push({ mode: m, map: mp })));
  const cur = () => ALL.find(e => e.map.id === MAPID) || ALL[0];
  let roomMode = null;   /* マルチのルーム左下のボタンから開いた時＝選んだマップは「ルームのマップ」になる(ルームのマップのidが入る) */
  const curId = () => roomMode !== null ? roomMode : MAPID;
  const curEntry = () => ALL.find(e => e.map.id === curId()) || cur();
  const closeView = () => { if (roomMode !== null) { roomMode = null; try { MRUI.cancelPick(); } catch (_) {} setView('room'); } else setView('home'); };

  /* ---------- モードのアイコン ---------- */
  const koSVG = (() => {
    let t = '';
    for (let i = 0; i < 8; i++) t += `<rect x="27" y="2.5" width="10" height="11" rx="2" transform="rotate(${i * 45} 32 32)"/>`;
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="#fff" stroke="#1b0a33" stroke-width="2.2" stroke-linejoin="round">${t}<circle cx="32" cy="32" r="21"/></g><circle cx="32" cy="32" r="13" fill="#e8302c" stroke="#1b0a33" stroke-width="2.2"/><circle cx="32" cy="32" r="5" fill="#ffd9d4"/></svg>`;
  })();
  const gemSVG = (() => {
    const g = document.querySelector('#hm .gm');
    return g ? g.outerHTML.replace('class="gm"', 'class="gs"') : '<svg viewBox="0 0 64 64"><path d="M38 14 60 27V52L38 64 16 52V27Z" fill="#a66bff" stroke="#1b0a33" stroke-width="3"/></svg>';
  })();
  const hsSVG = (() => {   /* gouda.png が無い時の強奪アイコン：金庫 */
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="#1b0a33" stroke-width="2.6" stroke-linejoin="round"><rect x="9" y="8" width="46" height="46" rx="7" fill="#5f9be6"/><rect x="15" y="14" width="34" height="34" rx="4" fill="#3d72cc"/><rect x="14" y="54" width="8" height="5" fill="#2a4f96"/><rect x="42" y="54" width="8" height="5" fill="#2a4f96"/><circle cx="32" cy="31" r="10" fill="#ffc53a"/><circle cx="32" cy="31" r="4.5" fill="#ffe27a"/></g><path d="M32 31V22M32 31h8" stroke="#1b0a33" stroke-width="2.4" stroke-linecap="round"/></svg>`;
  })();
  const woSVG = (() => {   /* sen.png が無い時の殲滅アイコン：ドクロ */
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="#1b0a33" stroke-width="2.6" stroke-linejoin="round"><path d="M32 5C18 5 8 14.5 8 28c0 8.5 4.5 14 10 17v7c0 2.5 1.8 4.5 4.5 4.5h19c2.7 0 4.5-2 4.5-4.5v-7c5.500-3 10-8.500 10-17C56 14.500 46 5 32 5Z" fill="#fff"/><path d="M13 25l13 6.500-13 3.500Z M51 25l-13 6.500 13 3.500Z" fill="#1b0a33"/><path d="M32 37l-4.500 8h9Z" fill="#f723ae"/></g><path d="M25 52v7M32 52v7M39 52v7" stroke="#1b0a33" stroke-width="2.4" stroke-linecap="round"/></svg>`;
  })();
  const hzSVG = (() => {   /* ホットゾーンのアイコン：的(ゾーン)と四方の目盛り */
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="#1b0a33" stroke-width="2.6" stroke-linejoin="round"><circle cx="32" cy="32" r="26" fill="#ffd23f"/><circle cx="32" cy="32" r="18" fill="#ff7a1a"/><circle cx="32" cy="32" r="9" fill="#e8302c"/></g><path d="M32 3v9M32 52v9M3 32h9M52 32h9" stroke="#1b0a33" stroke-width="3.2" stroke-linecap="round"/></svg>`;
  })();
  const sdSVG = (() => {   /* ソロバトルロイヤルのアイコン：バツ目のドクロ */
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="#1b0a33" stroke-width="2.6" stroke-linejoin="round"><path d="M32 5C18 5 8 14.5 8 28c0 8.5 4.5 14 10 17v7c0 2.5 1.8 4.5 4.5 4.5h19c2.7 0 4.5-2 4.5-4.5v-7c5.5-3 10-8.5 10-17C56 14.5 46 5 32 5Z" fill="#fff"/></g><path d="M17 21l11 11M28 21 17 32M36 21l11 11M47 21 36 32" stroke="#1b0a33" stroke-width="4.2" stroke-linecap="round"/><path d="M32 37l-4.5 8h9Z" fill="#33b43a" stroke="#1b0a33" stroke-width="2.2" stroke-linejoin="round"/><path d="M25 52v7M32 52v7M39 52v7" stroke="#1b0a33" stroke-width="2.4" stroke-linecap="round"/></svg>`;
  })();
  const duSVG = (() => {   /* デュエルのアイコン：向かい合う青と赤の顔と、まんなかの稲妻 */
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="#1b0a33" stroke-width="2.6" stroke-linejoin="round"><rect x="3" y="14" width="31" height="31" rx="9" fill="#2f8cff" transform="rotate(-9 18 30)"/><rect x="30" y="19" width="31" height="31" rx="9" fill="#ff4a4a" transform="rotate(9 46 34)"/></g><g fill="#fff" stroke="#1b0a33" stroke-width="1.8"><circle cx="13" cy="28" r="4.2"/><circle cx="25" cy="26" r="4.2"/><circle cx="39" cy="33" r="4.2"/><circle cx="51" cy="35" r="4.2"/></g><g fill="#1b0a33"><circle cx="14" cy="29" r="1.8"/><circle cx="26" cy="27" r="1.8"/><circle cx="38" cy="34" r="1.8"/><circle cx="50" cy="36" r="1.8"/></g><path d="M12 37h14M40 42h14" stroke="#1b0a33" stroke-width="3" stroke-linecap="round"/><path d="M36 6 27 26h7l-5 15 14-22h-8l5-13Z" fill="#ffd23f" stroke="#1b0a33" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
  })();
  const iconHTML = id => `<span class="mi ${id}">${id === 'ko' ? koSVG : id === 'hs' ? hsSVG : id === 'wo' ? woSVG : id === 'hz' ? hzSVG : id === 'sd' ? sdSVG : id === 'du' ? duSVG : gemSVG}</span>`;

  /* ---------- ホームのイベント枠 ---------- */
  function applyHome() {
    const c = cur();
    HTML.classList.toggle('ko-sel', c.mode.id !== 'gem');   /* ジェム以外(ノックアウト・強奪)の時は、ホームの枠のジェムの絵をモードのアイコンに差し替える */
    const k = $('#hmko'); if (k) { k.className = 'mi ' + (c.mode.id === 'hs' ? 'hs' : c.mode.id === 'wo' ? 'wo' : c.mode.id === 'hz' ? 'hz' : c.mode.id === 'sd' ? 'sd' : c.mode.id === 'du' ? 'du' : 'ko'); k.innerHTML = c.mode.id === 'hs' ? hsSVG : c.mode.id === 'wo' ? woSVG : c.mode.id === 'hz' ? hzSVG : c.mode.id === 'sd' ? sdSVG : c.mode.id === 'du' ? duSVG : koSVG; }
    const n = $('#hmn'), m = $('#hmm');
    if (n) n.textContent = c.mode.name;
    if (m) m.textContent = c.map.name;
  }

  /* ---------- カード一覧 ---------- */
  let built = false;
  function build() {
    if (built) return; built = true;
    const L = $('#msl'), N = $('#msn');
    MODES.filter(m => m.maps.length).forEach(mode => {
      const g = document.createElement('div'); g.className = 'mg'; g.dataset.mode = mode.id;
      mode.maps.forEach(map => {
        const d = document.createElement('div');
        d.className = 'mc'; d.dataset.map = map.id;
        d.style.setProperty('--mc', mode.col); d.style.setProperty('--md', mode.dark);
        d.innerHTML = `<div class="mco"><div class="mcq"><div class="mcs"></div><div class="mch">${iconHTML(mode.id)}<div class="mct"><b class="tx">${mode.name}</b><small class="tx">${map.name}</small></div></div><div class="mb ${map.bg}"></div></div></div><button class="mci" aria-label="マップ情報">i</button>`;
        tap(d, e => {
          if (e && e.target && e.target.closest && e.target.closest('.mci')) return;
          pick(map.id);
        });
        tap(d.querySelector('.mci'), () => { sfx('cli', .9); info(map.id); });
        g.appendChild(d);
      });
      L.appendChild(g);
      const b = document.createElement('button'); b.className = 'msi'; b.dataset.mode = mode.id; b.setAttribute('aria-label', mode.name);
      b.innerHTML = iconHTML(mode.id);
      tap(b, () => { sfx('cli', .9); const gg = L.querySelector(`.mg[data-mode="${mode.id}"]`); if (gg) L.scrollTo({ left: Math.max(0, gg.offsetLeft - 8 * vmin()), behavior: 'smooth' }); });
      N.appendChild(b);
    });
    dragScroll(L);
    tap($('#msb'), () => { sfx('clib', .9); closeView(); });
    tap($('#msh'), () => { sfx('clib', .9); closeView(); });
  }
  const vmin = () => Math.min(innerWidth, innerHeight) / 100;

  /* 横スクロール(縦持ちで画面が回転している時も、指の動きと向きが合うように自前で動かす) */
  function dragScroll(el) {
    let d = null;
    const X = e => (innerHeight > innerWidth ? e.clientY : e.clientX);
    el.addEventListener('pointerdown', e => { d = { x: X(e), s: el.scrollLeft, m: 0, id: e.pointerId }; });
    el.addEventListener('pointermove', e => {
      if (!d) return;
      const dx = X(e) - d.x;
      if (!d.m && Math.abs(dx) > 10) { d.m = 1; try { el.setPointerCapture(d.id); } catch (_) {} }
      if (d.m) el.scrollLeft = d.s - dx;
    });
    const end = () => { d = null; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', e => { el.scrollLeft += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; e.preventDefault(); }, { passive: false });
  }

  function open() {
    build();
    const L = $('#msl');
    L.querySelectorAll('.mc').forEach(c => {
      const on = c.dataset.map === curId();
      c.classList.toggle('on', on);
      c.querySelector('.mcs').textContent = on ? '選択中' : '';
    });
    /* ソロバトルロイヤルはマルチプレイ(ルーム)では遊べないので、ルームのマップ選びでは出さない */
    /* マルチのルーム内でもソロバトルロイヤルのマップを選択できる */
    L.querySelectorAll('.mg[data-mode="sd"]').forEach(g => { g.style.display = ''; });
    document.querySelectorAll('#msn .msi[data-mode="sd"]').forEach(b => { b.style.display = ''; });
    const c = curEntry();
    document.querySelectorAll('#msn .msi').forEach(b => b.classList.toggle('on', b.dataset.mode === c.mode.id));
    const sel = L.querySelector('.mc.on');
    L.scrollLeft = sel ? Math.max(0, sel.offsetLeft - 10 * vmin()) : 0;
  }

  function pick(id) {
    sfx('cli', .9);
    if (roomMode !== null) {            /* ルームの中：マップを決めてルーム画面に戻る(変更は全員に配られる) */
      roomMode = null;
      try { MRUI.pickMap(id); } catch (_) {}
      setView('room');
      return;
    }
    if (id === MAPID) { setView('home'); return; }
    try { localStorage.setItem('gemrush_map', id); } catch (_) {}
    /* 外枠(index.html)の中なら、再読み込みせず外枠に「表示の入れ替え」を頼む(先読み済みのマップが一瞬で出る) */
    if (window.top !== window) { try { parent.postMessage({ gf: 'map', id: id, sel: sel }, '*'); return; } catch (_) {} }
    setTimeout(() => {
      try { const u = new URL(location.href); u.searchParams.set('map', id); location.replace(u.toString()); }
      catch (_) { location.reload(); }
    }, 120);
  }

  /* ---------- 簡易マップ ---------- */
  const PAL = {
    gem: { bg: '#6c5462', '#': '#252a78', R: '#d8d0f4', K: '#e650e0', C: '#e0963a', B: '#8f5a2c', b: '#2fbfa0', m: '#e0359f', t: '#b87238', '~': '#1c56c8', F: '#b0703a', S: '#4f86d8', X: '#ff8a1c', Z: '#ffd23f' },
    ko: { bg: '#f4a775', F: '#c98a4b', W: '#d0613f', '~': '#2fa3f0', b: '#f1a31a', C: '#e0963a', B: '#8f5a2c', c: '#3fa860', j: '#c4562a', y: '#f2c23c', S: '#4f86d8', X: '#ff8a1c', Z: '#ffd23f' },
    hs: { bg: '#3f8791', W: '#f7a31f', S: '#4f86d8', b: '#e0307f', L: '#2f8cff', M: '#ff9fc8', P: '#e0307f', Y: '#e0123a', d: '#ff5a9c', p: '#ffd44c', '~': '#7a4322', F: '#e0307f', X: '#ff8a1c', Z: '#ffd23f' },
    toy: { bg: '#4a4c9f', A: '#d4147a', E: '#1a95e0', D: '#2f86e0', N: '#d9264f', H: '#e88bb4', b: '#1fbf2a', o: '#f0364a', w: '#ffc421', '~': '#22b2f4', F: '#f0364a', X: '#ff8a1c', Z: '#ffd23f' },
    xmas: { bg: '#3b4685', I: '#2fb4f0', G: '#e0293a', T: '#d9d0fa', b: '#a9c4f2', A: '#ff4a5a', B: '#3a8cff', C: '#3ddc6a', D: '#ffd23f', E: '#b36bff', s: '#f4f8ff', n: '#2fa856', '~': '#5ab8ec', F: '#e0243a', X: '#ff8a1c', Z: '#ffd23f' },
    space: { bg: '#1d1a62', O: '#c9ccf0', J: '#7fd9ff', Q: '#d7b4ff', b: '#5a48d0', v: '#ffe07a', k: '#ffc62c', '~': '#5a30b8', F: '#bdb4ff', X: '#ff8a1c', Z: '#ffd23f' }
  };
  const NAMES = { '#': 'がけ', R: '岩', K: 'クリスタル', C: '木箱', B: 'たる', W: '壁', F: '柵', '~': '水', b: 'ブッシュ', c: 'サボテン', S: '金庫', L: 'ロリポップ', M: 'マシュマロ', P: 'ロープ', Y: 'さくらんぼ', X: 'パワーボックス', Z: 'ゾーン',
    A: 'ピンクのブロック', E: '水色のブロック', D: 'サイコロ', N: 'ポーン', H: 'ナイト',
    I: 'アイスブロック', G: 'プレゼント', T: 'Xブロック',
    O: 'ムーンストーン', J: 'スターストーン', Q: 'ミニ惑星',
    m: '光るきのこ', t: 'トロッコ', j: 'つぼ', y: '干し草', d: 'ドーナツ', p: 'プリン', o: 'ビーチボール', w: '輪っかタワー', s: '雪だるま', n: 'ミニツリー', v: '三日月', k: 'おちた星' };
  const NAMES_TH = { cave: { '~': '地下水', F: '木の柵' }, candy: { '~': 'チョコの池' }, toy: { '~': 'プール', F: 'おもちゃの柵' }, xmas: { '~': '氷の池', F: 'キャンディ柵' }, space: { '~': '星雲の池', F: '光の柵' } };
  const NAMES_SP = { b: 'ブッシュ(星の草)' };   /* 宇宙 */
  const NAMES_XM = { A: 'ワープ装置(赤)', B: 'ワープ装置(青)', C: 'ワープ装置(緑)', D: 'ワープ装置(黄)', E: 'ワープ装置(紫)', b: 'ブッシュ(雪)' };   /* クリスマス：A〜Eはワープ装置 */
  const NAMES_HS = { W: 'クッキーの壁', L: 'ロリポップ', M: 'マシュマロ', P: 'キャンディロープ', Y: 'さくらんぼ', S: '金庫', b: 'ブッシュ' };
  const SPAWN = { gem: { b: 30.5, t: 2.5 }, ko: { b: 33.5, t: 1.5 }, hs: { b: 32.25, t: 0.75 }, toy: { b: 31.5, t: 1.5 }, xmas: { b: 31.5, t: 1.5 }, space: { b: 31.5, t: 1.5 } };   /* キー: gem=洞窟 / ko=砂漠 / hs=お菓子 のテーマ */
  const PK = { cave: 'gem', desert: 'ko', candy: 'hs', toy: 'toy', xmas: 'xmas', space: 'space' };   /* テーマ → パレット・出撃位置のキー */
  const SPX = [8.5, 10.5, 12.5];
  const SPP = {};
  Object.keys(SPAWN).forEach(k => { SPP[k] = { b: SPX.map(x => [x, SPAWN[k].b]), t: SPX.map(x => [x, SPAWN[k].t]) }; });
  (window.MAPS || []).forEach(m => { if (m.builtin) return; const k = PK[themeOf(m)]; PAL[m.id] = PAL[k]; const s = m.spawn || {}; SPP[m.id] = m.mode === 'sd' ? { pts: Array.isArray(s.pts) ? s.pts : [] } : { b: s.blue || SPP[k].b, t: s.red || SPP[k].t }; });

function newIcon(x,t,px,py,T){
 const rr=(a,b,c,d,r)=>{x.beginPath();x.moveTo(a+r,b);x.arcTo(a+c,b,a+c,b+d,r);x.arcTo(a+c,b+d,a,b+d,r);x.arcTo(a,b+d,a,b,r);x.arcTo(a,b,a+c,b,r);x.closePath()};
 const ci=(a,b,r)=>{x.beginPath();x.arc(px+T*a,py+T*b,T*r,0,7)};
 const po=(p,c)=>{x.fillStyle=c;x.beginPath();p.forEach(([a,b],i)=>x[i?'lineTo':'moveTo'](px+T*a,py+T*b));x.closePath();x.fill()};
 const dot=(a,b,r,c)=>{x.fillStyle=c;ci(a,b,r);x.fill()};
 const bar=(a,b,w,h,c)=>{x.fillStyle=c;x.fillRect(px+T*a,py+T*b,T*w,T*h)};
 const box=(a,b,w,h,r,c)=>{x.fillStyle=c;rr(px+T*a,py+T*b,T*w,T*h,T*r);x.fill()};
 const cap=(a,b,r,c)=>{x.fillStyle=c;x.beginPath();x.arc(px+T*a,py+T*b,T*r,Math.PI,0);x.closePath();x.fill()};
 const star=(a,b,r,c)=>po([...Array(10)].map((_,i)=>{const g=-Math.PI/2+i*Math.PI/5,q=i%2?r*.46:r;return[a+Math.cos(g)*q,b+Math.sin(g)*q]}),c);
 if(t==='m'){box(.36,.46,.2,.44,.07,'#efe6ff');cap(.46,.54,.42,'#e0359f');dot(.28,.38,.07,'#fff');dot(.5,.24,.06,'#fff');dot(.66,.42,.055,'#fff');bar(.76,.76,.08,.16,'#efe6ff');cap(.8,.78,.17,'#9a5ae8')}
 else if(t==='t'){dot(.3,.36,.13,'#ff6ae8');dot(.52,.28,.15,'#6ad8ff');dot(.72,.36,.12,'#c88cff');po([[.05,.4],[.95,.4],[.8,.76],[.2,.76]],'#b87238');bar(.05,.4,.9,.08,'#5a4636');dot(.3,.82,.12,'#1c1c26');dot(.7,.82,.12,'#1c1c26')}
 else if(t==='j'){dot(.5,.62,.33,'#c4562a');bar(.36,.2,.28,.18,'#c4562a');box(.26,.09,.48,.14,.05,'#e8844c');bar(.19,.56,.62,.1,'#3cc0b0')}
 else if(t==='y'){box(.07,.2,.86,.66,.14,'#f2c23c');[.34,.51,.68].forEach(b=>bar(.12,b,.76,.05,'#c8921c'));bar(.25,.2,.1,.66,'#8a5a1a');bar(.65,.2,.1,.66,'#8a5a1a')}
 else if(t==='d'){const dn=(b,c)=>{x.strokeStyle=c;x.lineWidth=T*.19;x.beginPath();x.ellipse(px+T*.5,py+T*b,T*.3,T*.17,0,0,7);x.stroke()};dn(.7,'#d8944a');dn(.45,'#ff5a9c');bar(.29,.32,.1,.05,'#fff');bar(.52,.23,.1,.05,'#4ac8ff');bar(.68,.38,.1,.05,'#ffe14a')}
 else if(t==='p'){x.fillStyle='#fff';x.beginPath();x.ellipse(px+T*.5,py+T*.8,T*.45,T*.13,0,0,7);x.fill();po([[.15,.78],[.29,.34],[.71,.34],[.85,.78]],'#ffd44c');box(.26,.28,.48,.18,.08,'#8a4a1a');dot(.5,.19,.11,'#e0123a')}
 else if(t==='o'){['#f0364a','#fff','#2f8cff','#fff','#ffc421','#fff'].forEach((c,i)=>{x.fillStyle=c;x.beginPath();x.moveTo(px+T/2,py+T/2);x.arc(px+T/2,py+T/2,T*.43,i*Math.PI/3,(i+1)*Math.PI/3);x.closePath();x.fill()});x.strokeStyle='#0007';x.lineWidth=1;ci(.5,.5,.43);x.stroke();dot(.5,.5,.09,'#fff')}
 else if(t==='w'){[['#2f8cff',.74,.41],['#36c65a',.6,.33],['#ffc421',.46,.26],['#f0364a',.32,.19]].forEach(([c,b,h])=>box(.5-h,b,h*2,.15,.07,c));dot(.5,.22,.11,'#c84ad8')}
 else if(t==='s'){dot(.5,.7,.27,'#f4f8ff');dot(.5,.37,.19,'#f4f8ff');x.strokeStyle='#7080b0';x.lineWidth=1;ci(.5,.7,.27);x.stroke();ci(.5,.37,.19);x.stroke();bar(.3,.18,.4,.07,'#14205a');bar(.37,.02,.26,.19,'#14205a');bar(.31,.51,.38,.08,'#e0243a');dot(.43,.32,.035,'#14142a');dot(.57,.32,.035,'#14142a');po([[.5,.36],[.73,.41],[.5,.45]],'#ff7a14')}
 else if(t==='n'){bar(.43,.78,.14,.18,'#8a5a2c');[[.24,.5,.24],[.4,.66,.32],[.56,.82,.4]].forEach(([a,b,h])=>po([[.5,a-.06],[.5+h,b],[.5-h,b]],'#2fa856'));star(.5,.16,.14,'#ffd23f');dot(.4,.56,.05,'#e0243a');dot(.62,.71,.05,'#e0243a');dot(.41,.74,.04,'#fff')}
 else if(t==='v'){x.fillStyle='#ffe07a';x.beginPath();x.arc(px+T*.5,py+T*.5,T*.43,Math.PI*.3,Math.PI*1.7);x.arc(px+T*.68,py+T*.5,T*.31,Math.PI*1.6,Math.PI*.4,true);x.closePath();x.fill()}
 else if(t==='k'){star(.5,.53,.48,'#ffc62c');dot(.43,.45,.07,'#fffa')}
}

  function drawMap(cv, key, modeId) {
    const rows = MAPROWS[key], pal = PAL[key], w = rows[0].length, T = w > 30 ? 9 : 16, h = rows.length;
    cv.width = w * T; cv.height = h * T;
    const x = cv.getContext('2d');
    x.fillStyle = pal.bg; x.fillRect(0, 0, cv.width, cv.height);
    x.strokeStyle = 'rgba(0,0,0,.07)'; x.lineWidth = 1;
    for (let i = 1; i < w; i++) { x.beginPath(); x.moveTo(i * T + .5, 0); x.lineTo(i * T + .5, cv.height); x.stroke(); }
    for (let j = 1; j < h; j++) { x.beginPath(); x.moveTo(0, j * T + .5); x.lineTo(cv.width, j * T + .5); x.stroke(); }
    const rr = (a, b, c, d, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + c, b, a + c, b + d, r); x.arcTo(a + c, b + d, a, b + d, r); x.arcTo(a, b + d, a, b, r); x.arcTo(a, b, a + c, b, r); x.closePath(); };
    for (let z = 0; z < h; z++) for (let i = 0; i < w; i++) {
      const t = rows[z][i], c = pal[t], px = i * T, py = z * T;
      if (!c || t === 'bg' || t === '.') continue;
      x.fillStyle = c;
      if (t === 'Z') { x.globalAlpha = .85; x.fillRect(px, py, T, T); x.globalAlpha = 1; x.strokeStyle = '#ff9d00'; x.lineWidth = 1; x.strokeRect(px + .5, py + .5, T - 1, T - 1); continue; }
      if (t === '#') { x.fillRect(px, py, T, T); continue; }
      /* クリスマス：A〜Eはワープ装置(八角形)、Iはアイスブロック、Gはプレゼント、TはXブロック */
      if (pal === PAL.xmas) {
        if (t === 'A' || t === 'B' || t === 'C' || t === 'D' || t === 'E') {
          const cx = px + T / 2, cy = py + T / 2, r = T * .5;
          x.beginPath(); for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4; x[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); x.fill();
          x.strokeStyle = '#e8edf8'; x.lineWidth = 1.5; x.stroke(); continue;
        }
        if (t === 'I') { rr(px + .5, py + .5, T - 1, T - 1, 3); x.fill(); x.fillStyle = 'rgba(0,0,0,.22)'; rr(px + T * .27, py + T * .27, T * .46, T * .46, 2); x.fill(); continue; }
        if (t === 'G') { rr(px + 1, py + 1, T - 2, T - 2, 2); x.fill(); x.fillStyle = '#f6c63a'; x.fillRect(px + T * .42, py + 1, T * .16, T - 2); x.fillRect(px + 1, py + T * .42, T - 2, T * .16); continue; }
        if (t === 'T') { rr(px + .5, py + .5, T - 1, T - 1, 3); x.fill(); x.strokeStyle = '#8f80d6'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(px + T * .28, py + T * .28); x.lineTo(px + T * .72, py + T * .72); x.moveTo(px + T * .72, py + T * .28); x.lineTo(px + T * .28, py + T * .72); x.stroke(); continue; }
      }
      /* 宇宙：Oはムーンストーン(月の岩)、Jはスターストーン(水晶)、Qはミニ惑星(輪っか付き) */
      if (pal === PAL.space) {
        if (t === 'O') { x.beginPath(); x.arc(px + T / 2, py + T / 2, T * .44, 0, 7); x.fill(); x.fillStyle = 'rgba(90,94,150,.55)'; [[.36, .38, .12], [.64, .6, .09]].forEach(([a, b, r]) => { x.beginPath(); x.arc(px + T * a, py + T * b, T * r, 0, 7); x.fill(); }); continue; }
        if (t === 'J') { x.beginPath(); x.moveTo(px + T / 2, py + 1); x.lineTo(px + T - 2, py + T * .5); x.lineTo(px + T / 2, py + T - 1); x.lineTo(px + 2, py + T * .5); x.closePath(); x.fill(); x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.moveTo(px + T / 2, py + 2); x.lineTo(px + T * .62, py + T * .5); x.lineTo(px + T / 2, py + T * .5); x.closePath(); x.fill(); continue; }
        if (t === 'Q') { x.beginPath(); x.arc(px + T / 2, py + T / 2, T * .3, 0, 7); x.fill(); x.strokeStyle = '#f2d78a'; x.lineWidth = 1.4; x.beginPath(); x.ellipse(px + T / 2, py + T / 2, T * .47, T * .15, -.4, 0, 7); x.stroke(); continue; }
      }
      if ('mtjydpowsnvk'.includes(t)) { newIcon(x, t, px, py, T); continue; }
      if (t === 'X') { rr(px, py, T, T, 2); x.fill(); x.strokeStyle = '#6a2a08'; x.lineWidth = 1.2; x.stroke(); x.fillStyle = '#ffe14a'; x.beginPath(); x.moveTo(px + T * .58, py + T * .14); x.lineTo(px + T * .3, py + T * .56); x.lineTo(px + T * .5, py + T * .56); x.lineTo(px + T * .42, py + T * .88); x.lineTo(px + T * .72, py + T * .44); x.lineTo(px + T * .52, py + T * .44); x.closePath(); x.fill(); continue; }
      if (t === 'S') { rr(px - 2, py - 2, T + 4, T + 4, 4); x.fill(); x.strokeStyle = '#1b2a5a'; x.lineWidth = 1.6; x.stroke(); x.fillStyle = '#ffd23f'; x.beginPath(); x.arc(px + T / 2, py + T / 2, T * .24, 0, 7); x.fill(); continue; }
      if (t === 'L' || t === 'M' || t === 'Y') { x.beginPath(); x.arc(px + T / 2, py + T / 2, T * .38, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.45)'; x.beginPath(); x.arc(px + T * .38, py + T * .36, T * .1, 0, 7); x.fill(); continue; }
      if (t === 'P') { rr(px, py + T * .22, T, T * .56, T * .26); x.fill(); continue; }
      if (t === 'F') { x.fillRect(px, py + T * .3, T, T * .4); x.fillStyle = 'rgba(255,255,255,.3)'; x.fillRect(px, py + T * .3, T, 2); continue; }
      if (t === '~') { rr(px + 1, py + 1, T - 2, T - 2, 4); x.fill(); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(px + 4, py + 5, T * .45, 2); continue; }
      if (t === 'b') {
        rr(px + 1, py + 1, T - 2, T - 2, 5); x.fill();
        x.fillStyle = pal === PAL.hs ? '#ff9ec7' : pal === PAL.ko ? '#ffd445' : pal === PAL.toy ? '#b6ff9a' : pal === PAL.xmas ? '#ffffff' : pal === PAL.space ? '#a8fff0' : '#7cf0d0';
        [[.3, .35], [.68, .4], [.48, .7]].forEach(([a, b]) => { x.beginPath(); x.arc(px + T * a, py + T * b, T * .16, 0, 7); x.fill(); });
        continue;
      }
      if (t === 'c') { x.beginPath(); x.arc(px + T / 2, py + T / 2, T * .36, 0, 7); x.fill(); x.fillStyle = '#e2303c'; x.beginPath(); x.arc(px + T / 2, py + T * .25, T * .1, 0, 7); x.fill(); continue; }
      if (t === 'B') { x.beginPath(); x.arc(px + T / 2, py + T / 2, T * .4, 0, 7); x.fill(); x.strokeStyle = '#4a2c10'; x.lineWidth = 1.4; x.stroke(); continue; }
      if (t === 'K') { x.beginPath(); x.moveTo(px + T / 2, py + 1); x.lineTo(px + T - 2, py + T * .45); x.lineTo(px + T / 2, py + T - 1); x.lineTo(px + 2, py + T * .45); x.closePath(); x.fill(); x.fillStyle = 'rgba(255,255,255,.4)'; x.beginPath(); x.moveTo(px + T / 2, py + 1); x.lineTo(px + 2, py + T * .45); x.lineTo(px + T / 2, py + T * .5); x.closePath(); x.fill(); continue; }
      if (t === 'W') { rr(px + .5, py + .5, T - 1, T - 1, 2); x.fill(); x.strokeStyle = 'rgba(70,20,10,.55)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(px + 1, py + T / 2); x.lineTo(px + T - 1, py + T / 2); x.moveTo(px + T / 2, py + 1); x.lineTo(px + T / 2, py + T / 2); x.moveTo(px + T * .25, py + T / 2); x.lineTo(px + T * .25, py + T - 1); x.moveTo(px + T * .75, py + T / 2); x.lineTo(px + T * .75, py + T - 1); x.stroke(); continue; }
      /* おもちゃ：ブロック(A/E)・サイコロ(D)・ポーン(N)・ナイト(H) */
      if (t === 'A' || t === 'E') { rr(px + .5, py + .5, T - 1, T - 1, 3); x.fill(); x.fillStyle = 'rgba(0,0,0,.28)'; rr(px + T * .27, py + T * .27, T * .46, T * .46, 2); x.fill(); continue; }
      if (t === 'D') { rr(px + .5, py + .5, T - 1, T - 1, 4); x.fill(); x.fillStyle = '#fff'; [[.3, .3], [.7, .3], [.5, .5], [.3, .7], [.7, .7]].forEach(([a, b]) => { x.beginPath(); x.arc(px + T * a, py + T * b, T * .1, 0, 7); x.fill(); }); continue; }
      if (t === 'N') { x.beginPath(); x.arc(px + T / 2, py + T * .36, T * .22, 0, 7); x.fill(); rr(px + T * .2, py + T * .56, T * .6, T * .34, 3); x.fill(); continue; }
      if (t === 'H') { rr(px + T * .16, py + T * .66, T * .68, T * .26, 3); x.fill(); x.beginPath(); x.moveTo(px + T * .26, py + T * .7); x.lineTo(px + T * .3, py + T * .3); x.lineTo(px + T * .5, py + T * .1); x.lineTo(px + T * .84, py + T * .42); x.lineTo(px + T * .74, py + T * .56); x.lineTo(px + T * .6, py + T * .5); x.lineTo(px + T * .66, py + T * .7); x.closePath(); x.fill(); continue; }
      /* R(岩)・C(木箱) */
      rr(px + 1, py + 1, T - 2, T - 2, 3); x.fill();
      x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1.2; x.stroke();
      if (t === 'C') { x.beginPath(); x.moveTo(px + 3, py + 3); x.lineTo(px + T - 3, py + T - 3); x.moveTo(px + T - 3, py + 3); x.lineTo(px + 3, py + T - 3); x.stroke(); }
    }
    /* ホットゾーン：マップメーカーで置いた丸いゾーン(ブロックの上に半透明で重ねる) */
    const zm = (window.MAPS || []).find(m => m.id === key);
    if (zm && zm.mode === 'hz' && Array.isArray(zm.zones)) zm.zones.forEach(q => {
      if (!Array.isArray(q) || q.length < 3) return;
      const X = q[0] * T, Y = q[1] * T, R = q[2] * T;
      x.beginPath(); x.arc(X, Y, R, 0, 7); x.fillStyle = 'rgba(50,135,235,.32)'; x.fill();
      x.lineWidth = Math.max(1.5, T * .14); x.strokeStyle = '#37a3ff'; x.beginPath(); x.arc(X, Y, R - x.lineWidth / 2, 0, 7); x.stroke();
    });
    /* 中央(ジェムの湧く場所) */
    const cx = w / 2 * T, cz = modeId !== 'gem' ? -99 : h / 2 * T;   /* ジェムの湧く場所があるのはエメラルドハントだけ(ノックアウト・強奪は画面の外に描いて消す) */
    x.fillStyle = 'rgba(255,92,230,.9)'; x.strokeStyle = '#fff'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(cx, cz - T * .8); x.lineTo(cx + T * .8, cz); x.lineTo(cx, cz + T * .8); x.lineTo(cx - T * .8, cz); x.closePath(); x.fill(); x.stroke();
    /* 出撃位置：下＝自分のチーム(青)、上＝相手(赤) */
    const sp = SPAWN[key];
    const SP = SPP[key]; (SP.pts ? [[SP.pts, '#37e05a']] : [[SP.b, '#37a3ff'], [SP.t, '#ff4a4a']]).forEach(([ps, c]) => ps.forEach(([sx, z]) => {
      x.beginPath(); x.arc(sx * T, z * T, T * .5, 0, 7); x.fillStyle = c; x.fill(); x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke();
    }));
    return rows;
  }

  function info(id) {
    const e = ALL.find(a => a.map.id === id) || cur(), key = e.map.id;
    if (typeof MAPROWS === 'undefined' || !MAPROWS[key]) return;   // const は window に付かないので typeof で見る
    const P = $('#mp');
    P.style.setProperty('--mc', e.mode.col); P.style.setProperty('--md', e.mode.dark);
    $('#mpi').innerHTML = iconHTML(e.mode.id);
    $('#mpa').textContent = e.mode.name; $('#mpb').textContent = e.map.name;
    $('#mpd').textContent = e.mode.rule;
    const rows = drawMap($('#mpm'), key, e.mode.id), seen = {};
    rows.forEach(r => { for (const t of r) seen[t] = 1; });
    const L = $('#mpl'); L.innerHTML = '';
    const add = (c, n) => { const s = document.createElement('span'); s.innerHTML = `<i style="background:${c}"></i>${n}`; L.appendChild(s); };
    Object.keys(NAMES).forEach(t => { if (seen[t] && PAL[key][t]) add(PAL[key][t], (NAMES_TH[e.map.bg] && NAMES_TH[e.map.bg][t]) || (e.map.bg === 'candy' && NAMES_HS[t]) || (e.map.bg === 'xmas' && NAMES_XM[t]) || (e.map.bg === 'space' && NAMES_SP[t]) || NAMES[t]); });
    if (e.mode.id === 'gem') add('#ff5ce6', 'ジェムが出る場所');
    if (e.mode.id === 'sd') add('#37e05a', '出撃位置');
    else { add('#37a3ff', '自分のチームの出撃位置'); add('#ff4a4a', '相手の出撃位置'); }
    P.hidden = false;
  }

  tap($('#mpx'), () => { sfx('clib', .9); $('#mp').hidden = true; });
  $('#mp').addEventListener('pointerup', e => { if (e.target === $('#mp')) $('#mp').hidden = true; });

  /* ---------- ホームのイベント枠 ---------- */
  tap($('#hm'), e => {
    if (e && e.target && e.target.closest && e.target.closest('#hmi')) return;
    sfx('cli', .9); setView('maps');
  });
  tap($('#hmi'), () => { sfx('cli', .9); info(cur().map.id); });
  applyHome();

  window.MSUI = {
    open, info,
    entry: id => ALL.find(e => e.map.id === id) || null,
    icon: iconHTML,
    openFor(id) { const r = id || MAPID; roomMode = r; setView('maps'); }
  };
})();
