/* ============================================================
   マルチプレイ：試合中の同期（script.js の MPG フックから呼ばれる）
   ------------------------------------------------------------
   考え方
   ・各ユニットには「持ち主の端末」が1つ決まっている
       人間のユニット … その人の端末 ／ ボット(や切断した人)のユニット … ホスト（先に入った人）の端末
   ・持ち主の端末だけが、そのユニットの位置・HP・ジェム・死亡を決める（u.rem=false）
   ・それ以外の端末では「分身」(u.rem=true)。位置は届いた状態へ滑らかに寄せる（速度で先読み）
   ・攻撃/ジェム/やられ/終了は「イベント」で全員に配り、各端末が同じ弾を再生する。
       イベントの遅れ分は弾を進めて合わせる（遅延補正）
   ・ダメージ判定は「やられる側の端末」で行う → 自分の画面で当たったものが当たり
   ・位置の権威は持ち主の端末だけ。分身は状態パックへ寄せるだけ（ダッシュ/跳躍の再生中も
     パックで少しずつ補正し、位置交換・ポータル等の瞬間移動はワープ印で即座に合わせる）
   ・攻撃イベントには撃った瞬間の持ち主の正確な位置を乗せる（分身の補間位置から撃たない）
   ・座標は「Aチーム基準」で通信。Bチームの端末は点対称に反転して使う（マップは点対称）
    ・デュエル：cfg は6つ(A側3体→B側3体)。人は自分の3体すべての持ち主。出場中の1体ぶんだけ状態を送る(待機中は送らない・受け取っても使わない)
   ============================================================ */
(function () {
  'use strict';
  const M = window.MPG;
  let net = null, cfg = null, flip = false, myT = 0, myS = 0;
  let wset = new Set(), bset = new Set(), wDirty = false, wLast = 0, wRecv = {}, wRound = 0;   // 壊れた壁／焼けたブッシュ(全員共通の座標)の一覧／送る必要があるか／最後に送った時刻／他の人から届いた最新の一覧
  let claimed = {}, pend = {}, gseq = 0, lastSend = 0, lastJson = '', spend = [0, 0], lastSafe = 0;
  const KINDS = ['', 'stealth', 'guard', 'blaze'];
  const SPX = [8.5, 10.5, 12.5];

  const nrm = a => Math.atan2(Math.sin(a), Math.cos(a));
  const cX = x => flip ? W - x : x;
  const cZ = z => flip ? H - z : z;
  const cA = a => flip ? nrm(a + Math.PI) : nrm(a);     // 反転は自己逆変換（通信用⇄自分の画面用 どちらにも使える）
  const cV = v => flip ? -v : v;

  M.on = false; M.U = {}; M.hostPid = null; M.slot = -1; M.t0 = 0; M.bt0 = 0; M.dropped = false;
  M.rt0 = 0; M.rts = 0; M.rrT = 0; M.rrL = 0;     // ノックアウト：いまのラウンドの開始時刻 / これより古い分身の状態は捨てる時刻(どちらもサーバー時刻ms)

  /* ---------- 開始 ---------- */
  M.begin = function (n, game) {
    net = n; M.net = n; cfg = game.cfg; M.cfg = cfg;
    myS = cfg.findIndex(e => e.pid === n.pid);
    myT = SD ? myS : (myS < 3 ? 0 : 1); flip = !SD && myT === 1;
    M.slot = myS; M.myT = myT;
    M.t0 = game.t0; M.bt0 = game.t0 + 4400;      // 4.4秒 = イントロの長さ
    M.rt0 = M.bt0; M.rts = 0; M.rrT = 0; M.rrL = 0;
    claimed = {}; pend = {}; gseq = 0; lastSend = 0; lastJson = ''; spend = [0, 0]; lastSafe = 0;
    wset = new Set(); bset = new Set(); wDirty = false; wLast = 0; wRecv = {};
    M.U = {}; M.dropped = false; M.reqT = 0; M.reqL = 0; M.noLobbyT = 0; M.rjT = 0;
    M.on = true;
    refreshHost();
    n.openGame({ onState, onEvent, onClaim, onWalls });
  };

  M.leave = function () {
    const n = net;
    M.on = false; M.U = {}; M.net = null; net = null; cfg = null;
    if (n) n.leave();
  };

  /* 試合が終わったあと：ルームは抜けずにロビーへ戻る(通信層の backToLobby) */
  M.toLobby = function () {
    const n = net;
    M.on = false; M.U = {}; M.net = null; net = null; cfg = null;
    if (n) n.backToLobby().catch(e => console.error(e));
  };

  /* ---------- ユニット作成（自分のチームが必ず team 0 ＝画面の下） ---------- */
  const baseSpawn = s => CMAP ? (s < 3 ? { x: SPW.b[s][0], z: SPW.b[s][1] } : { x: SPW.t[s - 3][0], z: SPW.t[s - 3][1] }) : (s < 3 ? { x: SPX[s], z: SPZ.b } : { x: W - SPX[s - 3], z: SPZ.t });
  function ownerPid(s) {
    const e = cfg[s], L = net.lobby;
    if (e.pid) {
      if (!L || !L.players) return e.pid;
      const p = L.players[e.pid];
      if (p && !p.lost) return e.pid;
    }
    return M.hostPid;
  }
  function refreshHost() {
    const L = net.lobby;
    M.hostPid = (L && L.players) ? (net.leaderOf(L.players) || net.pid) : net.pid;
  }
  M.isHost = () => !!net && M.hostPid === net.pid;

  M.makeUnits = function () {
    const count = cfg.length;
    const order = [myS];
    if (SD) { for (let s = 0; s < count; s++) if (s !== myS) order.push(s); }
    else { for (let s = 0; s < count; s++) if (s !== myS && (s < 3 ? 0 : 1) === myT) order.push(s); for (let s = 0; s < count; s++) if ((s < 3 ? 0 : 1) !== myT) order.push(s); }
    M.U = {};
    order.forEach(s => {
      const e = cfg[s], t = SD ? s : ((s < 3 ? 0 : 1) === myT ? 0 : 1);
      const ci = Math.max(0, Math.min(CH.length - 1, e.ch | 0));
      /* 相手(人間)が選んでいるスキンで作る。届いた値は skinMid で確かめる(スキン一覧にない・モデルが無い時は通常モデル)。自分は mkUnit が自分の選択を使う */
      const mid = (s !== myS && e.sm) ? skinMid(ci, e.sm) : undefined;   /* 人間の選択スキンもBOTの8%ランダムスキン(cfg.sm)も同じ経路で同期 */
      /* ソロバトロワ：開始位置は cfg の sp(リーダーがシャッフル済み)。座席 s・陣営 t=s はそのまま。sp が無い旧cfgでは座席どおり */
      const spI = SD && Number.isInteger(e.sp) && e.sp >= 0 ? e.sp : s;
      const u = mkUnit(ci, t, SD ? spI : s % 3, s === myS, mid);
      if (mid != null) u.skp = skinCardDiff(ci, mid);     // VSカットインの顔絵：自分のカードと違うスキンの時だけ、そのスキン専用の絵を使う
      u.slot = s;
      u.rkt = e.bot ? '' : (['', 'cu', 'ag', 'au'][Math.max(0, Math.min(3, e.rk | 0))] || '');   // VSフレームの銅/銀/金(BOT・旧バージョン相手は黒枠)
      u.pn = e.name;                                    // VSカットイン・結果画面の名前（自分もプロフィールの名前）
      if (!e.bot) {                                     // 人間：頭上の名前と名前の色
        u.nm = e.name;
        if (window.PF) u.ncol = PF.colorOf(e.nc);
      }
      if (s === myS) P0 = u;
      if (DU && (s < 3 ? 0 : 1) === myT) u.dmine = 1;      // デュエル：自分が出す3体(顔絵・結果画面の印用)。P0 は script.js の duInit が出場中の1体にする
      u.rem = ownerPid(s) !== net.pid;
      if (u.rem) {
        const p = SD ? spawn(s, spI) : baseSpawn(s);
        u.x = cX(p.x); u.z = cZ(p.z);
        u.root.position.set(u.x, 0, u.z);
      }
      M.U[s] = u;
    });
    for (const s in pend) { const u = M.U[s]; if (u && u.rem) apply(u, pend[s]); }
    pend = {};
  };

  /* ---------- 時計（全員同じサーバー時刻で進める） ---------- */
  M.introT = () => Math.max(0, (net.now() - M.t0) / 1000);
  M.left = () => net ? Math.min(180, 180 - (net.now() - M.bt0) / 1000) : 180;
  M.elapsed = () => net ? (net.now() - M.bt0) / 1000 : 0;      // バトル開始からの経過秒(強奪の制限時間用)
  /* 強奪：金庫へ与えたダメージ(自分が持ち主のキャラの分)。0.09秒ぶんまとめて全員へ配る。t=自分の画面での金庫のチーム → Aチーム基準に直して送る */
  M.sendSafe = (t, d) => { spend[flip ? 1 - t : t] += d; };
  function flushSafe(now) {
    lastSafe = now;
    for (let c = 0; c < 2; c++) {
      if (spend[c] > 0) { net.sendEvent({ k: 's', t: c, d: Math.round(spend[c] * 10) / 10 }); spend[c] = 0; }
    }
  }
  /* ノックアウト：ラウンドごとの時計。全員が同じサーバー時刻で進める */
  M.now = () => net ? net.now() : Date.now();
  M.roundT = () => net ? (net.now() - M.rt0) / 1000 : 0;
  M.setRound = (fs, rts) => { M.rt0 = fs; M.rts = rts;
    /* ラウンドが替わると壁・ブッシュは元に戻る。壊れた一覧も両端末で消す
       (消さないと、次ラウンドで同じ壁を壊しても「知っている壁」扱いで一覧に載らず、
        イベントを取りこぼした端末が永遠に追いつけない) */
    wset = new Set(); bset = new Set(); wDirty = false; wRecv = {}; wRound = fs; };

  /* ---------- 状態の送受信 ---------- */
  const slotOf = o => (o && o.slot != null) ? Math.min(15, (o.slot | 0) + 1) : 0;   // 状態パックに「誰の効果か」を座席番号+1で入れる(0=なし)
  function pack(u, now) {
    let n = u._pk;
    if (!n) n = u._pk = { t: now, x: u.x, z: u.z, vx: 0, vz: 0 };
    const dtp = (now - n.t) / 1000;
    if (dtp >= .04) {
      let vx = (u.x - n.x) / dtp, vz = (u.z - n.z) / dtp;
      if (Math.hypot(vx, vz) > 26 || u._warp) { vx = 0; vz = 0; n.vx = 0; n.vz = 0; }    // ワープ（位置交換・ポータル・復活など）は速度0。先読みで行き過ぎない
      else { n.vx = n.vx * .35 + vx * .65; n.vz = n.vz * .35 + vz * .65; }               // 速度は少しならして、補間の小刻みな揺れを減らす
      n.t = now; n.x = u.x; n.z = u.z;
    }
    const bk = u.bf ? Math.max(0, KINDS.indexOf(u.bf.k)) : 0;
    const warp = u._warp ? 1024 : 0; u._warp = 0;      // 瞬間移動した直後のパック：分身は滑らず即座にこの位置へ合わせる
    const fl = (u.alive ? 1 : 0) | ((u.fz > 0 && !(u.stn > 0)) ? 2 : 0) | (bk << 2) | (u.bn > 0 ? 16 : 0) | ((u.str > 0 && u.c.a.en) ? 32 : 0) | (u.kn ? 64 : 0) | (u.stn > 0 ? 128 : 0) | (u.magT > 0 ? 256 : 0) | (u.phaseT > 0 ? 512 : 0) | warp | (u.dash ? 2048 : 0) | (u.lp ? 4096 : 0) | (u.rsh > 0 ? 8192 : 0);   // 磁石・すり抜け・ワープ・ダッシュ中・跳躍中・復活バリア中
    const out = [u.slot, Math.round(cX(u.x) * 100), Math.round(cZ(u.z) * 100), Math.round(cA(u.dir || 0) * 100),
      Math.round(cV(n.vx) * 10), Math.round(cV(n.vz) * 10), Math.round(Math.max(0, u.hp)), Math.round(Math.max(0, u.ammo) * 10),
      u.gems | 0, fl, Math.round(cA(u.sa || 0) * 100), Math.round(u.stt.dm), Math.round(u.stt.hl),
      Math.round(Math.max(0, Math.min(1, u.frost || 0)) * 100),      // 凍結ゲージ(アルタオーロ)
      Math.round(u.mx || 0), u.cubes | 0,
      u.stg | 0,
      u.shs | 0,      // ジゴネビュラの影のストック数(他の人の画面でも頭上のバッジがそろう) / サージの強化段階・最大HP(パワーキューブで増える)・パワーキューブの数 ← 他の人の画面でも体力バーとダメージ倍率がそろうように送る
      u.evo | 0,      // フローリアの進化段階(atkの再生を取りこぼした端末でも通常攻撃の段階がそろうように)
      u.orbN | 0,    // セレーネの回る刃の枚数(命中を取りこぼした端末でも刃の枚数がそろうように)
      Math.round(Math.max(0, u.phaseT || 0) * 10),      // スペクタ：すり抜けの残り時間
      Math.round(Math.max(0, u.magT || 0) * 10),      // マグナ：磁石の残り時間
      Math.round(Math.max(0, u.magS || 0) * 100),     // マグナ：磁石の引き合う速さ
      Math.round(Math.max(0, u.windT || 0) * 10),       // ツムジ：風(速度アップ)の残り時間
      u.magT > 0 ? (u.magTeam | 0) + 1 : 0,           // マグナ：磁石の持ち主のチーム(+1。0=磁石なし)
      /* ここから先は後から足した分（古い端末は読まないだけ）。通信量を増やさないよう数個ずつ1つの数に詰める */
      (Math.min(5, u.psn | 0)) | (slotOf(u.psn > 0 ? u.psnO : null) << 3) | (slotOf(u.swpT > 0 ? u.swpO : null) << 7) | (Math.min(8, Math.round(Math.max(0, u.swpT || 0) * 2)) << 11),   // 毒スタック(ガスルベルド)・毒の持ち主・入れ替えの印(グレイア)の持ち主と残り時間
      (u.magT > 0 ? Math.min(1023, Math.round(u.magD || 0)) : 0) | (slotOf(u.magT > 0 ? u.magO : null) << 10),   // マグナ：ぶつかった時のダメージ・磁石の持ち主（弾の再生を取りこぼした端末でも起爆/衝突がそろう）
      Math.min(63, Math.round(Math.max(0, u.windT > 0 ? (u.windS || 0) : 0) * 100)) | (Math.min(15, Math.round(Math.max(0, u.orbWide || 0) * 10)) << 6) | (Math.min(127, Math.round(Math.max(0, u.tf ? u.tf.t : 0) * 10)) << 10),   // ツムジ：風の速さ倍率／エルカストル：刃が広がっている残り／セイリュウ：変身の残り
      Math.round(Math.max(0, Math.min(100, u.sup || 0))),   // 必殺技ゲージ（分身の2段階必殺技・表示が持ち主とそろうように）
      (u.c && (u.c.id === 43 || u.c.id === 47) && typeof WX !== 'undefined' && WX.on) ? (wxCode() | (Math.min(255, Math.round(WX.t * 10)) << 2)) : -1,   // ハレ女：戦場の天気コード+残り時間(全端末で天気をそろえる)
      ...(() => { const q = (u.c && u.c.id === 45 && typeof NOTER !== 'undefined') ? NOTER.find(q => q.o === u) : null;
        return q ? [Math.round(Math.max(0, q.t) * 10), Math.round(cX(q.x) * 100), Math.round(cZ(q.z) * 100), Math.round(cA(q.a || 0) * 100)] : [-1, 0, 0, 0]; })()];   // シオンレムゥ：音符リングの残り時間と位置と向き(縦リングの向きをそろえる)
    for (let i = 0; i < out.length; i++) if (!Number.isFinite(out[i])) out[i] = 0;     // NaN/undefined が混ざると送信が例外で止まり「切断」扱いになるので0へ直す
    return out;
  }

  function onState(pid, o) {
    if (!o || !o.u) return;
    const ts = o.t || net.now();
    for (const a of o.u) {
      if (!a) continue;
      const e = { ts, x: a[1] / 100, z: a[2] / 100, a: a[3] / 100, vx: a[4] / 10, vz: a[5] / 10, hp: a[6], am: a[7] / 10, gm: a[8], fl: a[9], sa: a[10] / 100, dm: a[11], hl: a[12], fr: (a[13] | 0) / 100, mx: a[14] | 0, cb: a[15] | 0, sg: a[16] | 0, sh: a[17] | 0, ev: a[18] == null ? null : a[18] | 0, ob: a[19] == null ? null : a[19] | 0, phs: a[20] == null ? null : a[20] / 10, mgt: a[21] == null ? null : a[21] / 10, mgs: a[22] == null ? null : a[22] / 100, wnd: a[23] == null ? null : a[23] / 10, mteam: a[24] == null ? null : a[24] | 0,
        psn: a[25] == null ? null : a[25] & 7, psnO: a[25] == null ? null : (a[25] >> 3) & 15, swpO: a[25] == null ? null : (a[25] >> 7) & 15, swpT: a[25] == null ? null : ((a[25] >> 11) & 15) / 2,
        magD: a[26] == null ? null : a[26] & 1023, magO: a[26] == null ? null : (a[26] >> 10) & 15,
        windS: a[27] == null ? null : (a[27] & 63) / 100, orbWide: a[27] == null ? null : ((a[27] >> 6) & 15) / 10, tfT: a[27] == null ? null : ((a[27] >> 10) & 127) / 10,
        sup: a[28] == null ? null : a[28] | 0, wx: a[29] == null ? null : a[29] | 0, ntr: a[30] == null ? null : a[30] | 0, ntx: a[31] == null ? null : a[31] / 100, ntz: a[32] == null ? null : a[32] / 100, nta: a[33] == null ? null : a[33] / 100 };
      const u = M.U[a[0]];
      if (!u) { pend[a[0]] = e; continue; }      // まだユニットを作る前
      if (!u.rem) continue;                      // 自分が持ち主のユニットの情報は使わない
      apply(u, e);
    }
  }

  function apply(u, e) {
    if (u.dsb) return;                           // デュエル：待機中・やられたキャラの状態は使わない(出番になった時に script.js 側が元に戻す)
    if (e.ts < (M.rts || 0)) return;             // ラウンドが切り替わる前に送られた古い状態(やられた状態など)は無視
    if (u.nt && e.ts < u.nt.ts) return;          // 古い状態が追い越してきた
    const n = u.nt || (u.nt = {});
    n.ts = e.ts; n.x = cX(e.x); n.z = cZ(e.z); n.a = cA(e.a); n.vx = cV(e.vx); n.vz = cV(e.vz); n.kn = !!(e.fl & 64);
    const al = !!(e.fl & 1);
    if (al && !u.alive) {
      if (e.ts <= (u.dieTs || 0)) return;        // やられる前に送られた古い状態は無視
      u.alive = true; u.root.visible = true; u.hp = e.hp; u.x = n.x; u.z = n.z; u.ammo = Math.min(1, u.c.a.am || 3); /* 復活時はリロード1発分から(直後に持ち主の状態パックの弾数で上書きされる) */ u.fz = 0; u.bf = null; u.rsh = (typeof RSH_T === 'number' ? RSH_T : 2.5);
      u.dash = null; u.lp = null; u.kn = null; u.q = []; u.iv = null;   // やられる前のダッシュ/跳躍/撃ちかけの再生が復活後に再開しないように。滑走速度も復活で消す
      try { fx(u.x, 1, u.z, 0xffffff, 12); } catch (_) {}
    } else if (!al && u.alive) {
      u.dieTs = Math.max(u.dieTs || 0, e.ts);
      die(u, null, true);
    }
    if (e.ev != null) u.evo = e.ev;      // フローリアの進化段階(やられている間もそろえる)
    if (e.ob != null && typeof cresSync === 'function') cresSync(u, e.ob);      // セレーネの回る刃の枚数(やられている間も0にそろえる)
    if (e.wx != null && e.wx >= 0 && typeof wxSync === 'function') wxSync(e.wx & 3, (e.wx >> 2) / 10);   // ハレ女：天気をそろえる(やられている間も)
    if (e.ntr != null && u.c && u.c.id === 45 && typeof NOTER !== 'undefined') {
      /* シオンレムゥ：リングの位置と残り時間をそろえる(攻撃イベントを取りこぼしても復元する) */
      let q = NOTER.find(q => q.o === u);
      if (e.ntr < 0) { if (q) NOTER.splice(NOTER.indexOf(q), 1); }
      else if (q) { q.t = e.ntr / 10; q.x = cX(e.ntx); q.z = cZ(e.ntz); if (e.nta != null) q.a = cA(e.nta); }
      else { const sp = u.c.s; NOTER.push({ o: u, x: cX(e.ntx), z: cZ(e.ntz), a: e.nta != null ? cA(e.nta) : (u.dir || 0), r: sp.r, t: e.ntr / 10, t0: sp.t, ntG: sp.ntG, ntPd: sp.ntPd, ntPr: sp.ntPr, ntPn: sp.ntPn }); }
    }
    if (!al) return;
    /* 位置の合わせ方：持ち主が瞬間移動した直後は滑らず即座に合わせる（位置交換・ポータル・巻き戻し・復活）。
       ダッシュ/跳躍の再生中は再生を止めず、届いた位置へ少しずつ寄せて着地点のずれを消す
       （再生は補間位置から始まるぶん、放っておくと終わった瞬間に大きく跳ね戻る） */
    if (e.fl & 1024) {
      u.x = n.x; u.z = n.z;
      if (!(e.fl & 2048)) u.dash = null;         // 持ち主がもうダッシュしていないなら、分身の再生も止める
      if (!(e.fl & 4096)) u.lp = null;
    } else if (u.dash || u.lp) {
      const age = Math.min(.12, Math.max(0, (net.now() - e.ts) / 1000));
      let ox = n.vx * age, oz = n.vz * age;
      const ol = Math.hypot(ox, oz); if (ol > 1.6) { ox *= 1.6 / ol; oz *= 1.6 / ol; }
      let dx = (n.x + ox - u.x) * .45, dz = (n.z + oz - u.z) * .45;
      const dl = Math.hypot(dx, dz); if (dl > 1.2) { dx *= 1.2 / dl; dz *= 1.2 / dl; }
      u.x += dx; u.z += dz;
      if (u.lp) { u.lp.sx += dx; u.lp.sz += dz; u.lp.ex += dx; u.lp.ez += dz; }   // 跳躍は軌道ごとずらす（でないと次のフレームで元に戻る）
    }
    u.hp = e.hp; u.ammo = e.am; u.gems = e.gm; u.stg = e.sg;
    if (u.c.s && u.c.s.shsum) u.shs = e.sh | 0;
    if (e.mx > 0) u.mx = e.mx;                    // パワーキューブで増えた最大HPを反映(これが無いと他の人のHPバーが増えて見えない)
    if (SD) u.cubes = e.cb | 0;                   // パワーキューブの数(攻撃のダメージ倍率にも使う)
    u.stt.dm = e.dm; u.stt.hl = e.hl;
    // 凍結ゲージは持ち主の端末の値をそのまま映す(凍結中は「ゲージ＝残り時間」なので、残り凍結時間もそろう)
    if (e.fl & 2) { u.fz = Math.max(.05, e.fr * FZT); u.fzF = 1; u.frost = e.fr; }
    else { if (u.fz > 0) u.fz = 0; u.fzF = 0; u.frost = e.fr; u.fq = 1; }          // fq：次の通信までは手元で勝手に減らさない
    const bk = (e.fl >> 2) & 3;
    if (bk) { if (!u.bf || u.bf.k !== KINDS[bk]) u.bf = { k: KINDS[bk], t: .6 }; else u.bf.t = .6; }
    else if (u.bf) u.bf = null;
    u.bn = (e.fl & 16) ? .3 : 0;
    u.stn = (e.fl & 128) ? .3 : 0;     // 気絶中(ゲイルの必殺技で壁にぶつかった)：頭の上の星だけ映す
    if (e.fl & 32) { u.str = .2; u.sa = cA(e.sa); } else u.str = 0;     // 炎の連射中
    if (e.phs != null) u.phaseT = e.phs;   // スペクタのすり抜け(持ち主の値をそのまま映す。壁の中でも位置は状態パックで届く)
    if (e.wnd != null) { u.windT = e.wnd; u.windS = e.wnd > 0 ? (e.windS != null ? e.windS : (u.windS || .3)) : 0; }   // ツムジの風（残り時間だけでなく速さ倍率も持ち主の値。以前は分身だけ固定0.3だった）
    if (e.mgt != null) {   // マグナの磁石(持ち主の値をそのまま映す。引く動きは持ち主の端末がする)
      u.magT = e.mgt; u.magS = e.mgs || 0; u.magTeam = e.mteam ? e.mteam - 1 : null;
      if (e.magD) u.magD = e.magD;
      if (e.magO) u.magO = M.U[e.magO - 1] || u.magO;   // 持ち主が分かれば、弾の再生を取りこぼした端末でも衝突ダメージが入る
      if (!e.mgt) { u.magO = null; u.magD = 0; }
    }
    if (e.psn != null) {   // ガスルベルドの毒：スタック数は「やられる側の持ち主」が正。弾の再生を取りこぼしても起爆の可否・ダメージがそろう
      u.psn = e.psn;
      if (e.psn > 0) { if (e.psnO) u.psnO = M.U[e.psnO - 1] || u.psnO; u.psnT = Math.max(u.psnT || 0, .6); }
      else { u.psnT = 0; u.psnO = null; }
    }
    if (e.swpO != null) {   // グレイアの印：付いているかどうかは持ち主が正（印の弾の再生を取りこぼした端末でも必殺技が使える）
      if (e.swpO > 0) { u.swpO = M.U[e.swpO - 1] || u.swpO; u.swpT = Math.max(u.swpT || 0, e.swpT || .5); }
      else if ((u.swpT || 0) < .4) { u.swpT = 0; u.swpO = null; }   // 付けた直後の古いパックで消さないよう、切れかけの時だけ消す
    }
    if (e.sup != null) u.sup = e.sup;   // 必殺技ゲージ
    if (u.c.id === 44) u.iv = { x: n.vx, z: n.vz };   // さやか：分身も滑走の軌跡・音が出るよう、届いた速度を入れる
    if (e.orbWide != null && u.c.a.cres) u.orbWide = e.orbWide;   // エルカストル：刃が広がっている残り時間
    if (e.tfT != null && u.c.tf) {   // セイリュウの変身：ダッシュ再生が途中で止まっても姿・攻撃がそろう
      if (e.tfT > 0) { if (!u.tf && typeof tfStart === 'function') { try { tfStart(u); } catch (_) {} } if (u.tf) u.tf.t = e.tfT; }
      else if (u.tf && typeof tfEnd === 'function') { try { tfEnd(u, 1); } catch (_) {} }
    }
    if (e.fl & 8192) u.rsh = Math.max(u.rsh || 0, .25);   // 復活バリア中（やられたのを取りこぼして復活だけ見えた端末でも無敵表示がそろう）
  }

  // 分身の動き：届いた位置へ滑らかに寄せる（速度で先読みして遅れを消す。ただし先読み量に上限を付け、
  // 止まった・向きを変えた瞬間に行き過ぎて跳ね戻るのを抑える）
  M.move = function (u, dt) {
    const n = u.nt;
    if (!n) { u.mvg = 0; return; }
    const age = Math.min(n.kn ? .08 : .2, Math.max(0, (net.now() - n.ts) / 1000));   // ノックバック中は減速するので先読みを短く
    let ox = n.vx * age, oz = n.vz * age;
    const ol = Math.hypot(ox, oz); if (ol > 1.25) { ox *= 1.25 / ol; oz *= 1.25 / ol; }   // ダッシュ等の速い移動でも先読みは1.25マスまで
    const tx = n.x + ox, tz = n.z + oz;
    const dx = tx - u.x, dz = tz - u.z;
    if (dx * dx + dz * dz > 10.24) { u.x = tx; u.z = tz; }   // 3.2マス以上離れたら滑らず合わせる（壁をすり抜けて滑る見た目を防ぐ）
    else { const k = 1 - Math.exp(-dt * 16); u.x += dx * k; u.z += dz * k; }
    u.mvg = (!n.kn && n.vx * n.vx + n.vz * n.vz > .5) ? 1 : 0;
    u.dir = n.a;
  };

  /* ---------- 毎フレーム：持ち主の見直し・状態の送信 ---------- */
  function adopt(u) {                // 切断した人／ボットのユニットを、この端末のAIが引き継ぐ
    u.isP = false; u.at = 0; u.cd = .5; u.pk = { x: u.x, z: u.z }; u.kn = null; u.iv = { x: 0, z: 0 }; u.nt = null;
    u.q = []; u._pk = null; u._lx = u.x; u._lz = u.z; u._la = u.alive;   // 再生途中の撃ちかけを二重に撃たない／速度の計算をやり直す
  }
  M.tick = function (dt) {
    if (!net || !net.rid || M.dropped) return;
    if (state !== 'intro' && state !== 'play' && state !== 'end') return;
    if (state === 'end' && net.pauseWatch) net.pauseWatch();      // 結果画面では状態を送らない → 切断判定を止める
    const L = net.lobby;
    if (!L) {      // ルーム情報が一瞬取れないだけで試合から抜けない(再接続中など)。通信が切れた直後はルームから自分のカードが消えるので、戻る
      const t0 = performance.now(); if (!M.noLobbyT) M.noLobbyT = t0;
      if (!M.rjT || t0 - M.rjT > 2000) { M.rjT = t0; try { if (net.rejoin) net.rejoin(); } catch (_) {} }
      if (t0 - M.noLobbyT > 30000) drop('ルーム情報が30秒届かない');
      else if (t0 - M.noLobbyT > 1500 && state === 'play') { try { msg('再接続中…', 700); } catch (_) {} }
      return;
    }
    M.noLobbyT = 0;
    const me = L.players && L.players[net.pid];
    if (me && me.lost) {
      /* 自分が「切断」扱いにされた。つながっているなら取り消してもらって続行(読み込みが遅い・アプリが裏にいた等で誤判定されることがある)。取り消せないときだけ抜ける */
      if (net.revive && net.revive()) return;
      drop('切断扱いを取り消せない'); return;
    }
    refreshHost();
    for (const s in M.U) {
      const u = M.U[s], own = ownerPid(+s) === net.pid;
      if (own === !u.rem) continue;
      u.rem = !own;
      if (own) adopt(u);
      else u.q = [];      // 持ち主でなくなった：撃ちかけの再生は新しい持ち主の攻撃イベントで届くので、こちらでは撃たない
    }
    /* 瞬間移動の検出：自分のユニットが1フレームで0.9マス以上跳んだらワープ印を付ける
       （位置交換・ポータル・巻き戻し・復活・壁からの押し出し。ダッシュ/ノックバックは1フレーム0.5マス未満） */
    let urgent = false, fast = false;
    for (const u of U) {
      if (u.rem || u.slot == null) continue;
      if (u._lx != null && u.alive && u._la && Math.hypot(u.x - u._lx, u.z - u._lz) > Math.max(.9, (dt || .016) * 28)) u._warp = 1;   // 低FPSでもダッシュ/吹き飛びを誤検出しない
      u._lx = u.x; u._lz = u.z; u._la = u.alive;
      if (u._warp) urgent = true;
      if (u.dash || u.lp || u.kn) fast = true;
    }
    const now = performance.now();
    try { syncWalls(now); } catch (e) { console.error(e); }
    if ((spend[0] > 0 || spend[1] > 0) && now - lastSafe > 90) { try { flushSafe(now); } catch (e) { console.error(e); } }
    if (now - lastSend < (urgent ? 25 : fast ? 45 : 60)) return;   // ワープ直後・ダッシュ/跳躍/吹き飛び中だけ少し細かく送る（普段の通信量は変えない）
    const arr = [];
    for (const u of U) if (!u.rem && u.slot != null && !u.dsb) arr.push(pack(u, now));      // デュエル：待機中のキャラは送らない
    const j = JSON.stringify(arr);
    if (j === lastJson && now - lastSend < 400) return;      // 変化がなければ0.4秒ごとの生存通知だけ
    lastSend = now; lastJson = j;
    try { net.sendState({ t: net.now(), u: arr }); } catch (e) { console.error(e); }
  };

  /* ---------- 壊れた壁の突き合わせ ----------
     壁が壊れた時は「w」イベントで即座に知らせるが、1回きりの知らせは取りこぼされることがある(通信の乱れ・iPhoneの一時停止・受け取り時に画面が試合中でなかった等)。
     そうなると「相手の画面では壊れているのに、こちらでは壁が残っている」になる。
     → 各端末は「いま壊れている壁の一覧」を(変わった時だけ)DBへ書き、ほかの端末は届いた一覧を見て、まだ残っている壁を壊す。
       どちらかの画面で壊れていれば全員で壊れる(和集合)ので、どの方向のずれも最後にはそろう。 */
  M.wallBroken = function (tx, tz) {
    if (!M.on) return;
    const id = Math.floor(cZ(tz + .5)) * W + Math.floor(cX(tx + .5));
    if (!wset.has(id)) { wset.add(id); wDirty = true; }
  };
  function onWalls(pid, val) { wRecv[pid] = val; }
  /* 焼けたブッシュも壁と同じ一覧で突き合わせる（マス番号+100000で区別。1回きりの「b」イベントを取りこぼしても追いつける） */
  function burnKnown(tx, tz) {
    const id = Math.floor(cZ(tz + .5)) * W + Math.floor(cX(tx + .5));
    if (!bset.has(id)) { bset.add(id); wDirty = true; }
  }
  function syncWalls(now) {
    if (wDirty && now - wLast > 1000 && net) {
      wLast = now; wDirty = false;
      try { net.sendWalls('r' + (wRound || 0) + ':' + [...wset, ...[...bset].map(id => id + 100000)].join(',')); } catch (_) {}   /* 先頭にラウンド印。切り替え前に送られた古い一覧で、戻った壁を壊し直さないように */
    }
    if (state !== 'play') return;
    for (const k in wRecv) {
      const val = wRecv[k]; delete wRecv[k];
      if (typeof val !== 'string' || !val) continue;
      let body = val;
      if (val[0] === 'r') { const ci = val.indexOf(':'); const rd = +val.slice(1, ci); if (rd !== (wRound || 0)) continue; body = val.slice(ci + 1); }   // 別のラウンドの一覧は捨てる(印なしの旧形式はそのまま受ける)
      if (!body) continue;
      let n = 0, lx = 0, lz = 0, bn = 0, bx = 0, bz = 0;
      for (const t of body.split(',')) {
        const raw = +t;
        if (!(raw >= 0)) continue;
        const burn = raw >= 100000, id = burn ? raw - 100000 : raw, set = burn ? bset : wset;
        if (set.has(id)) continue;
        const cx = id % W, cz = Math.floor(id / W);
        const tx = Math.floor(cX(cx + .5)), tz = Math.floor(cZ(cz + .5));
        if (burn) { if (scorchT(tx, tz)) { bn++; bx = tx + .5; bz = tz + .5; } }
        else if (brkT(tx, tz)) { n++; lx = tx + .5; lz = tz + .5; }
        set.add(id);        // すでに壊れている/壊せないマスも「知っている」ことにして、毎回調べ直さない
      }
      /* 崩壊音は brkT の中で素材別に鳴るので、ここでは重ねない */
      if (bn) { try { snd('flame', bx, bz); } catch (_) {} }
    }
  }

  function drop(why) {
    if (M.dropped) return;
    M.dropped = true;
    try { console.warn('[MP] 切断扱いになったので試合から抜けます'); } catch (_) {}
    try { DIAG.add('MP切断: ' + (why || '?')); } catch (_) {}      // 左上の赤い文字に理由を出す(報告用)
    try { msg('通信が切れました', 1800); } catch (_) {}
    if (state === 'play' || state === 'intro') { try { end(-1); } catch (e) { console.error(e); } }
  }

  /* ---------- イベント ---------- */
  M.sendAtk = function (u, ang, sp, d) {
    /* ox/oz＝撃った瞬間の持ち主の正確な位置。分身の補間位置（遅れ分ずれている）から撃つと
       弾の出所・ダッシュの開始点・ポータルの入口・巻き戻しの記録位置が全部ずれるので、必ず一緒に送る */
    const ev = { k: 'a', s: u.slot, a: Math.round(cA(ang) * 1000) / 1000, p: sp ? 1 : 0, d: d == null ? -1 : Math.round(d * 10000) / 10000   /* さやかの速度比は細かく送る(ダメージが1ずれないように) */, ox: Math.round(cX(u.x) * 100), oz: Math.round(cZ(u.z) * 100) };
    if (sp && u.c.s && u.c.s.shsum) ev.n = Math.max(0, Math.min(3, u.shs | 0));      // ジゴネビュラ：解き放つシャドウの数(他の端末で同じ数だけ出す)
    if (sp && u.c.s && u.c.s.swap && typeof swpTarget === 'function') {
      /* グレイア：入れ替える相手と、その相手の位置（持ち主が見ている位置）を送る。
         相手の端末で印の弾の再生を取りこぼしていても、同じ相手と入れ替わる */
      const t = swpTarget(u, u.c.s);
      if (t && t.slot != null) { ev.g = t.slot; ev.gx = Math.round(cX(t.x) * 100); ev.gz = Math.round(cZ(t.z) * 100); }
    }
    if (sp && u.c.s && u.c.s.portal && typeof chrFree === 'function') {
      /* エルスリーズ：出口の正確な位置を送る（壁の壊れ具合が端末で違うと chrFree の結果がずれるため） */
      const D = d == null ? u.c.s.rng : Math.max(1.5, Math.min(u.c.s.rng, d));
      const p = chrFree(Math.max(.6, Math.min(W - .6, u.x + Math.cos(ang) * D)), Math.max(.6, Math.min(H - .6, u.z + Math.sin(ang) * D)));
      ev.gx = Math.round(cX(p.x) * 100); ev.gz = Math.round(cZ(p.z) * 100);
    }
    if (sp && u.c.s && u.c.s.ntSup && typeof chrFree === 'function') {
      /* シオンレムゥ：リングの正確な位置を送る（壁の壊れ具合が端末で違うと chrFree の結果がずれるため） */
      const D = Math.max(1.6, Math.min(u.c.s.rng, d == null ? 2.4 : d));
      const p = chrFree(u.x + Math.cos(ang) * D, u.z + Math.sin(ang) * D);
      ev.gx = Math.round(cX(p.x) * 100); ev.gz = Math.round(cZ(p.z) * 100);
    }
    if (sp && u.c.s && u.c.s.post && typeof postPlan === 'function') {
      /* ポリトロンZ：突進で通る柱の位置(または柱を投げる先)を持ち主が決めて送る */
      const pl = postPlan(u, u.c.s, ang, d);
      if (pl.route) ev.pr = pl.route.reduce((o, p) => { o.push(Math.round(cX(p.x) * 100), Math.round(cZ(p.z) * 100)); return o; }, []);
      else { ev.gx = Math.round(cX(pl.tgt.x) * 100); ev.gz = Math.round(cZ(pl.tgt.z) * 100); }
    }
    net.sendEvent(ev);
  };
  /* ジゴネビュラ：影の呼び戻し(x=null)/移動の指示を全員へ知らせる(座標は「Aチーム基準」に直して送る) */
  M.sendShGo = function (u, x, z) {
    if (!net || u.slot == null) return;
    net.sendEvent(x == null ? { k: 'h', s: u.slot } : { k: 'h', s: u.slot, x: Math.round(cX(x) * 100) / 100, z: Math.round(cZ(z) * 100) / 100 });
  };
  M.sendDie = function (e, o) {
    net.sendEvent({ k: 'd', s: e.slot, b: (o && o !== e && o.slot != null) ? o.slot : -1, c: e.dc | 0 });   // c＝落としたパワーキューブの数(ソロバトルロイヤル：全員で同じ数を落とす)
  };
  /* 壁が壊れたマスを全員へ知らせる(自分のユニットの攻撃で壊したときだけ。マスは点対称で「Aチーム基準」に直して送る) */
  M.sendWall = function (tiles) {
    if (!net || !tiles || !tiles.length) return;
    net.sendEvent({ k: 'w', t: tiles.map(([x, z]) => [Math.floor(cX(x + .5)), Math.floor(cZ(z + .5))]) });
  };
  /* ブッシュが焼けたマスを全員へ知らせる(壁と同じ形式) */
  M.sendBurn = function (tiles) {
    if (!tiles || !tiles.length) return;
    for (const [x, z] of tiles) burnKnown(x, z);      // 一覧にも入れて、イベントを取りこぼした端末が後から追いつけるようにする
    if (!net) return;
    net.sendEvent({ k: 'b', t: tiles.map(([x, z]) => [Math.floor(cX(x + .5)), Math.floor(cZ(z + .5))]) });
  };
  M.gemNew = function (q) {
    const id = net.pid + '_' + (gseq++).toString(36);
    net.sendEvent({ k: 'g', i: id, x: cX(q.x), z: cZ(q.z), vx: cV(q.vx), vz: cV(q.vz), o: q.o });
    return id;
  };
  M.claim = function (q, u) {
    if (q.id == null) return;
    claimed[q.id] = u.slot;
    net.claimGem(q.id, u.slot).then(won => { if (!won && M.on && u.gems > 0) u.gems--; });   // 取り合いに負けたら戻す
  };
  /* ソロバトルロイヤル：パワーキューブの取り合い(宝石と同じ。先にDBへ書けた人だけが取れる) / 箱が壊れたことを全員へ知らせる */
  M.claimCube = function (id, u) {
    if (!net) return Promise.resolve(true);
    return net.claimGem(id, u.slot);
  };
  M.isClaimed = id => claimed[id] != null;
  M.sendBox = function (i) {
    if (!net) return;
    net.sendEvent({ k: 'xb', i: i | 0 });
  };
  M.reqEnd = function (w) {
    if (state !== 'play') return true;
    if (M.isHost()) {
      net.sendEvent({ k: 'e', w: w < 0 ? -1 : (w === 0 ? myT : 1 - myT) });
      end(w);
      return true;
    }
    const now = performance.now();
    if (now - M.reqL > 1500) M.reqT = now;
    M.reqL = now;
    if (now - M.reqT > 4000) { end(w); return true; }       // ホストから終了の知らせが来ないときの保険
    return false;
  };

  /* ノックアウト：ラウンドの決着はホストが決めて全員へ知らせる(w は自分から見た 0=自分チーム 1=相手 -1=引き分け) */
  M.reqRound = function (w, q) {
    if (state !== 'play') return true;
    if (M.isHost()) {
      net.sendEvent({ k: 'r', w: w < 0 ? -1 : (w === 0 ? myT : 1 - myT), q: q });
      koRoundEnd(w, net.now(), q);
      return true;
    }
    const now = performance.now();
    if (now - M.rrL > 1500) M.rrT = now;
    M.rrL = now;
    if (now - M.rrT > 4000) { koRoundEnd(w, net.now(), q); return true; }   // ホストから知らせが来ないときの保険
    return false;
  };

  function onEvent(ev) {
    switch (ev.k) {
      case 'r': koRoundEnd(ev.w < 0 ? -1 : (ev.w === myT ? 0 : 1), ev.ts, ev.q); break;
      case 'a': replay(ev); break;
      case 'h': {      // ジゴネビュラ：他の人が影を呼び戻した/移動させた
        const v = M.U[ev.s];
        if (!v || !v.rem || state !== 'play') break;
        if (ev.x == null) shGo(v, null, null, 1); else shGo(v, cX(ev.x), cZ(ev.z), 1);
        break;
      }
      case 's': if (typeof hsNet === 'function') hsNet(flip ? 1 - ev.t : ev.t, +ev.d || 0); break;   // 強奪：他の人が金庫に与えたダメージ
      case 'b': {      // 他の端末でブッシュが焼かれた：まだ残っているマスだけ、こちらでも焼く
        if (state !== 'play' || !Array.isArray(ev.t)) break;
        let n = 0, lx = 0, lz = 0;
        for (const c of ev.t) {
          if (!c) continue;
          const tx = Math.floor(cX(c[0] + .5)), tz = Math.floor(cZ(c[1] + .5));
          burnKnown(tx, tz);
          if (scorchT(tx, tz)) { n++; lx = tx + .5; lz = tz + .5; }
        }
        if (n) { try { snd('flame', lx, lz); } catch (_) {} }
        break;
      }
      case 'w': {      // 他の端末で壁が壊れた：まだ残っているマスだけ、こちらでも壊す(自分の画面ですでに壊れていれば何もしない)
        if (state !== 'play' || !Array.isArray(ev.t)) break;
        let n = 0, lx = 0, lz = 0;
        for (const c of ev.t) {
          if (!c) continue;
          const tx = Math.floor(cX(c[0] + .5)), tz = Math.floor(cZ(c[1] + .5));
          if (brkT(tx, tz)) { n++; lx = tx + .5; lz = tz + .5; }
        }
        /* 崩壊音は brkT の中で素材別に鳴るので、ここでは重ねない */
        break;
      }
      case 'xb': {      // ソロバトルロイヤル：他の端末でパワーボックスが壊れた → こちらでも同じ箱を壊す(キューブも同じ場所に出る)
        if (state === 'play' && window.SDM && SDM.netBreak) SDM.netBreak(ev.i | 0);
        break;
      }
      case 'g': {
        if (claimed[ev.i] != null || G.some(q => q.id === ev.i)) break;
        sg(cX(ev.x), cZ(ev.z), { vx: cV(ev.vx), vz: cV(ev.vz), o: ev.o, id: ev.i });
        break;
      }
      case 'd': {
        const v = M.U[ev.s];
        if (!v || !v.rem) break;
        v.dieTs = Math.max(v.dieTs || 0, ev.ts || 0);
        v.stt.d++;
        const k = M.U[ev.b];
        if (k && k !== v) { k.stt.k++; if (typeof woKill === 'function') woKill(v, k); }
        if (SD && ev.c != null) v.cubes = ev.c | 0;      // 持ち主の端末が落とした数にそろえる
        if (v.alive) die(v, null, true);
        break;
      }
      case 'e': {
        if (state === 'play' || state === 'intro') end(ev.w < 0 ? -1 : (ev.w === myT ? 0 : 1));
        break;
      }
    }
  }

  // 他の人の攻撃を、この画面で再生する（イベントの遅れ分だけ弾・ダッシュ・跳躍を進める）
  function replay(ev) {
    const u = M.U[ev.s];
    if (!u || !u.rem || !u.alive || state !== 'play') return;
    const rawLag = Math.max(0, (net.now() - ev.ts) / 1000);
    const lag = Math.min(.2, rawLag);
    const n0 = B.length, q0 = u.q.length, dash0 = u.dash, lp0 = u.lp, yoy0 = u.yoy;
    if (ev.p && ev.n != null && u.c.s && u.c.s.shsum) u.shs = ev.n | 0;      // ジゴネビュラ：持ち主が解き放った数だけ出す
    /* 撃った瞬間の正確な位置へ分身を合わせてから再生する（弾の出所・鎖の起点・ダッシュ/跳躍の開始点がそろう）。
       ただし大きく遅れたイベントでは、もう移動した後の分身を過去へ引き戻さない。
       位置交換/ポータルは、移動後の状態パックがイベントより先に届くことがある（分身はもう移動先にいる）ので、
       距離によらず撃った位置から再生し直す（でないと入れ替えが二重にかかって元に戻る） */
    const isSwap = !!(ev.p && u.c.s && u.c.s.swap), isPortal = !!(ev.p && u.c.s && u.c.s.portal);
    let ox = null, oz = null;
    if (ev.ox != null && rawLag < .6) {
      ox = cX(ev.ox / 100); oz = cZ(ev.oz / 100);
      if (Math.hypot(ox - u.x, oz - u.z) < 5 || isSwap || isPortal) { u.x = ox; u.z = oz; }
    }
    if (ev.p && ev.g != null && isSwap) {
      /* グレイア：持ち主が決めた相手を、持ち主が見ていた位置に置いて印を付け直す。
         印の弾の再生を取りこぼしていても同じ相手と入れ替わる（相手が自分のユニットでも同じ） */
      const t = M.U[ev.g];
      if (t && t.alive && !t.lp) {
        if (ev.gx != null && rawLag < .6) { t.x = cX(ev.gx / 100); t.z = cZ(ev.gz / 100); }
        t.swpO = u; t.swpT = Math.max(t.swpT || 0, 1);
      }
    }
    if (ev.p && u.c.s && u.c.s.post) {
      if (ev.pr) { const route = []; for (let i = 0; i + 1 < ev.pr.length; i += 2) route.push({ x: cX(ev.pr[i] / 100), z: cZ(ev.pr[i + 1] / 100) }); u.pnet = { route }; }
      else u.pnet = ev.gx != null ? { tgt: { x: cX(ev.gx / 100), z: cZ(ev.gz / 100) } } : null;
    }
    try { atk(u, cA(ev.a), !!ev.p, ev.d < 0 ? null : ev.d); } catch (e) { console.error(e); }
    u.pnet = null;
    if (ev.p && ev.gx != null && u.c.s && u.c.s.ntSup && typeof NOTER !== 'undefined') {
      for (const q of NOTER) if (q.o === u) { q.x = cX(ev.gx / 100); q.z = cZ(ev.gz / 100); q.a = cA(ev.a); }
    }
    if (ev.p && ev.gx != null && isPortal && typeof PRTS !== 'undefined') {
      /* エルスリーズ：入口＝撃った位置、出口＝持ち主が決めた位置にそろえる */
      for (const q of PRTS) if (q.o === u) { if (ox != null) { q.ax = ox; q.az = oz; } q.bx = cX(ev.gx / 100); q.bz = cZ(ev.gz / 100); }
    }
    for (let i = n0; i < B.length; i++) {
      const b = B[i], sp = Math.hypot(b.vx, b.vz);
      if (b.xk) {          // ラミゼルのカーブ弾：軌道上の進み具合を進める（直線でずらすと次のフレームで戻ってしまう）
        b.xd = Math.min(b.xc ? b.xc.total : 1e9, (b.xd || 0) + sp * lag); b.l -= sp * lag;
        if (typeof chrAt === 'function' && b.xc) { const q = chrAt(b.xc, b.xd); b.x = q.x; b.z = q.z; }
      } else if (b.orb) {  // アンドロメダの周回弾：中心と回転を進める
        b.orb.cx += b.vx * lag; b.orb.cz += b.vz * lag; b.orb.ph += (b.orb.w || 0) * lag;
        b.x += b.vx * lag; b.z += b.vz * lag; b.l -= sp * lag;
      } else {
        const adv = b.lob && sp > 0 ? Math.min(lag, Math.max(0, b.l / sp) * .9) : lag;   // 山なり弾も遅れ分進める（着弾直前で止めて一瞬だけ見せる）
        /* エクリアの通常の鎖：遅れ分を一気に進めると敵/ボックスを飛び越えて「何にも当たらず壁に当たった」扱いになり、
           持ち主は移動しないのに分身だけ壁へ移動してしまう。進める区間で当たった相手を記録しておく */
        if (b.hk && !b.hsup && adv > 0 && typeof U !== 'undefined') {
          const steps = Math.max(1, Math.ceil(sp * adv / .2));
          for (let si = 1; si <= steps; si++) {
            const px = b.x + b.vx * adv * si / steps, pz = b.z + b.vz * adv * si / steps;
            for (const e of U) if (e !== b.o && e.alive && !e.lp && !e.cc && e.team !== b.o.team && Math.hypot(e.x - px, e.z - pz) < b.r + (e.c && e.c.hr != null ? e.c.hr : .4)) b.h.add(e);
          }
        }
        const _px = b.x, _pz = b.z;
        b.x += b.vx * adv; b.z += b.vz * adv; b.l -= sp * adv;
        if (b.nt && typeof noteRingPass === 'function') noteRingPass(b, _px, _pz);   // シオンレムゥ：遅れ分を進める時にリングを飛び越えないよう線分で判定
      }
      if (b.m && b.m.position) { b.m.position.x = b.x; b.m.position.z = b.z; }
    }
    for (let i = q0; i < u.q.length; i++) u.q[i].t -= lag;
    /* ダッシュ/跳躍も遅れ分だけ進めておく（でないと分身だけ遅れて着地し、終わった瞬間に跳ね戻る） */
    if (u.dash && u.dash !== dash0 && u.dash.pd) {   // ポリトロンZの柱渡りは専用の進め方
      try { postTick(u, u.dash, Math.min(lag, Math.max(0, u.dash.t - .02))); } catch (e) { console.error(e); }
    } else if (u.dash && u.dash !== dash0) {
      const d = u.dash, adv = Math.min(lag, Math.max(0, d.t - .02));
      if (adv > 0 && typeof mv === 'function') { try { mv(u, Math.cos(d.a) * d.v * adv, Math.sin(d.a) * d.v * adv); } catch (_) {} d.t -= adv; }
    }
    if (u.lp && u.lp !== lp0) u.lp.t = Math.min(u.lp.T - .01, u.lp.t + lag);
    if (u.yoy && u.yoy !== yoy0) {   // ヨーヨーも遅れ分進める
      const y = u.yoy, adv = Math.min(y.v * lag, Math.max(0, y.l - .1));
      y.x += Math.cos(y.a) * adv; y.z += Math.sin(y.a) * adv; y.l -= adv;
    }
  }

  function onClaim(id, slot) {
    claimed[id] = slot;
    if (SD && window.SDM && SDM.netClaim) SDM.netClaim(id, slot);      // パワーキューブが誰かに拾われた → こちらの画面からも消す
    for (let i = G.length - 1; i >= 0; i--) {
      const q = G[i];
      if (q.id !== id) continue;
      gs.remove(q.m); G.splice(i, 1);
      try { fx(q.x, 1, q.z, 0xd08aff, 6); snd('gem', q.x, q.z); } catch (_) {}
    }
  }
})();
