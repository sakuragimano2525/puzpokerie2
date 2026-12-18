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
   ・座標は「Aチーム基準」で通信。Bチームの端末は点対称に反転して使う（マップは点対称）
   ============================================================ */
(function () {
  'use strict';
  const M = window.MPG;
  let net = null, cfg = null, flip = false, myT = 0, myS = 0;
  let wset = new Set(), wDirty = false, wLast = 0, wRecv = {};   // 壊れた壁(全員共通の座標)の一覧／送る必要があるか／最後に送った時刻／他の人から届いた最新の一覧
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
    wset = new Set(); wDirty = false; wLast = 0; wRecv = {};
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
      const mid = (!e.bot && s !== myS) ? skinMid(ci, e.sm) : undefined;
      const u = mkUnit(ci, t, SD ? s : s % 3, s === myS, mid);
      if (mid != null) u.skp = skinCardDiff(ci, mid);     // VSカットインの顔絵：自分のカードと違うスキンの時だけ、そのスキン専用の絵を使う
      u.slot = s;
      u.pn = e.name;                                    // VSカットイン・結果画面の名前（自分もプロフィールの名前）
      if (!e.bot) {                                     // 人間：頭上の名前と名前の色
        u.nm = e.name;
        if (window.PF) u.ncol = PF.colorOf(e.nc);
      }
      if (s === myS) P0 = u;
      u.rem = ownerPid(s) !== net.pid;
      if (u.rem) {
        const p = SD ? spawn(s, s) : baseSpawn(s);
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
  M.setRound = (fs, rts) => { M.rt0 = fs; M.rts = rts; };

  /* ---------- 状態の送受信 ---------- */
  function pack(u, now) {
    let n = u._pk;
    if (!n) n = u._pk = { t: now, x: u.x, z: u.z, vx: 0, vz: 0 };
    const dtp = (now - n.t) / 1000;
    if (dtp >= .04) {
      let vx = (u.x - n.x) / dtp, vz = (u.z - n.z) / dtp;
      if (Math.abs(vx) > 30 || Math.abs(vz) > 30) { vx = 0; vz = 0; }    // ワープ（復活など）は速度0
      n.vx = vx; n.vz = vz; n.t = now; n.x = u.x; n.z = u.z;
    }
    const bk = u.bf ? Math.max(0, KINDS.indexOf(u.bf.k)) : 0;
    const fl = (u.alive ? 1 : 0) | ((u.fz > 0 && !(u.stn > 0)) ? 2 : 0) | (bk << 2) | (u.bn > 0 ? 16 : 0) | ((u.str > 0 && u.c.a.en) ? 32 : 0) | (u.kn ? 64 : 0) | (u.stn > 0 ? 128 : 0);
    const out = [u.slot, Math.round(cX(u.x) * 100), Math.round(cZ(u.z) * 100), Math.round(cA(u.dir || 0) * 100),
      Math.round(cV(n.vx) * 10), Math.round(cV(n.vz) * 10), Math.round(Math.max(0, u.hp)), Math.round(Math.max(0, u.ammo) * 10),
      u.gems | 0, fl, Math.round(cA(u.sa || 0) * 100), Math.round(u.stt.dm), Math.round(u.stt.hl),
      Math.round(Math.max(0, Math.min(1, u.frost || 0)) * 100),      // 凍結ゲージ(アルタオーロ)
      Math.round(u.mx || 0), u.cubes | 0,
      u.stg | 0,
      u.shs | 0,      // ジゴネビュラの影のストック数(他の人の画面でも頭上のバッジがそろう) / サージの強化段階・最大HP(パワーキューブで増える)・パワーキューブの数 ← 他の人の画面でも体力バーとダメージ倍率がそろうように送る
      u.evo | 0,      // フローリアの進化段階(atkの再生を取りこぼした端末でも通常攻撃の段階がそろうように)
      u.orbN | 0];    // セレーネの回る刃の枚数(命中を取りこぼした端末でも刃の枚数がそろうように)
    for (let i = 0; i < out.length; i++) if (!Number.isFinite(out[i])) out[i] = 0;     // NaN/undefined が混ざると送信が例外で止まり「切断」扱いになるので0へ直す
    return out;
  }

  function onState(pid, o) {
    if (!o || !o.u) return;
    const ts = o.t || net.now();
    for (const a of o.u) {
      if (!a) continue;
      const e = { ts, x: a[1] / 100, z: a[2] / 100, a: a[3] / 100, vx: a[4] / 10, vz: a[5] / 10, hp: a[6], am: a[7] / 10, gm: a[8], fl: a[9], sa: a[10] / 100, dm: a[11], hl: a[12], fr: (a[13] | 0) / 100, mx: a[14] | 0, cb: a[15] | 0, sg: a[16] | 0, sh: a[17] | 0, ev: a[18] == null ? null : a[18] | 0, ob: a[19] == null ? null : a[19] | 0 };
      const u = M.U[a[0]];
      if (!u) { pend[a[0]] = e; continue; }      // まだユニットを作る前
      if (!u.rem) continue;                      // 自分が持ち主のユニットの情報は使わない
      apply(u, e);
    }
  }

  function apply(u, e) {
    if (e.ts < (M.rts || 0)) return;             // ラウンドが切り替わる前に送られた古い状態(やられた状態など)は無視
    if (u.nt && e.ts < u.nt.ts) return;          // 古い状態が追い越してきた
    const n = u.nt || (u.nt = {});
    n.ts = e.ts; n.x = cX(e.x); n.z = cZ(e.z); n.a = cA(e.a); n.vx = cV(e.vx); n.vz = cV(e.vz); n.kn = !!(e.fl & 64);
    const al = !!(e.fl & 1);
    if (al && !u.alive) {
      if (e.ts <= (u.dieTs || 0)) return;        // やられる前に送られた古い状態は無視
      u.alive = true; u.root.visible = true; u.hp = e.hp; u.x = n.x; u.z = n.z; u.ammo = u.c.a.am || 3; u.fz = 0; u.bf = null; u.rsh = (typeof RSH_T === 'number' ? RSH_T : 2.5);
      try { fx(u.x, 1, u.z, 0xffffff, 12); } catch (_) {}
    } else if (!al && u.alive) {
      u.dieTs = Math.max(u.dieTs || 0, e.ts);
      die(u, null, true);
    }
    if (e.ev != null) u.evo = e.ev;      // フローリアの進化段階(やられている間もそろえる)
    if (e.ob != null && typeof cresSync === 'function') cresSync(u, e.ob);      // セレーネの回る刃の枚数(やられている間も0にそろえる)
    if (!al) return;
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
  }

  // 分身の動き：届いた位置へ滑らかに寄せる（速度で先読みして遅れを消す）
  M.move = function (u, dt) {
    const n = u.nt;
    if (!n) { u.mvg = 0; return; }
    const age = Math.min(n.kn ? .08 : .25, Math.max(0, (net.now() - n.ts) / 1000));   // ノックバック中は減速するので先読みを短く
    const tx = n.x + n.vx * age, tz = n.z + n.vz * age;
    const dx = tx - u.x, dz = tz - u.z;
    if (dx * dx + dz * dz > 25) { u.x = tx; u.z = tz; }
    else { const k = 1 - Math.exp(-dt * 24); u.x += dx * k; u.z += dz * k; }
    u.mvg = (!n.kn && n.vx * n.vx + n.vz * n.vz > .5) ? 1 : 0;
    u.dir = n.a;
  };

  /* ---------- 毎フレーム：持ち主の見直し・状態の送信 ---------- */
  function adopt(u) {                // 切断した人／ボットのユニットを、この端末のAIが引き継ぐ
    u.isP = false; u.at = 0; u.cd = .5; u.pk = { x: u.x, z: u.z }; u.kn = null; u.iv = { x: 0, z: 0 }; u.nt = null;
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
    }
    const now = performance.now();
    try { syncWalls(now); } catch (e) { console.error(e); }
    if ((spend[0] > 0 || spend[1] > 0) && now - lastSafe > 90) { try { flushSafe(now); } catch (e) { console.error(e); } }
    if (now - lastSend < 60) return;
    const arr = [];
    for (const u of U) if (!u.rem && u.slot != null) arr.push(pack(u, now));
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
  function syncWalls(now) {
    if (wDirty && now - wLast > 1000 && net) {
      wLast = now; wDirty = false;
      try { net.sendWalls([...wset].join(',')); } catch (_) {}
    }
    if (state !== 'play') return;
    for (const k in wRecv) {
      const val = wRecv[k]; delete wRecv[k];
      if (typeof val !== 'string' || !val) continue;
      let n = 0, lx = 0, lz = 0;
      for (const t of val.split(',')) {
        const id = +t;
        if (!(id >= 0) || wset.has(id)) continue;
        const cx = id % W, cz = Math.floor(id / W);
        const tx = Math.floor(cX(cx + .5)), tz = Math.floor(cZ(cz + .5));
        if (brkT(tx, tz)) { n++; lx = tx + .5; lz = tz + .5; }
        wset.add(id);        // すでに壊れている/壊せないマスも「知っている」ことにして、毎回調べ直さない
      }
      if (n) { try { snd('crack', lx, lz); } catch (_) {} }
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
    const ev = { k: 'a', s: u.slot, a: Math.round(cA(ang) * 1000) / 1000, p: sp ? 1 : 0, d: d == null ? -1 : Math.round(d * 100) / 100 };
    if (sp && u.c.s && u.c.s.shsum) ev.n = Math.max(0, Math.min(3, u.shs | 0));      // ジゴネビュラ：解き放つシャドウの数(他の端末で同じ数だけ出す)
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
    if (!net || !tiles || !tiles.length) return;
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
        if (n) { try { snd('crack', lx, lz); } catch (_) {} }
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

  // 他の人の攻撃を、この画面で再生する（イベントの遅れ分だけ弾を進める）
  function replay(ev) {
    const u = M.U[ev.s];
    if (!u || !u.rem || !u.alive || state !== 'play') return;
    const lag = Math.min(.2, Math.max(0, (net.now() - ev.ts) / 1000));
    const n0 = B.length, q0 = u.q.length;
    if (ev.p && ev.n != null && u.c.s && u.c.s.shsum) u.shs = ev.n | 0;      // ジゴネビュラ：持ち主が解き放った数だけ出す
    try { atk(u, cA(ev.a), !!ev.p, ev.d < 0 ? null : ev.d); } catch (e) { console.error(e); }
    for (let i = n0; i < B.length; i++) {
      const b = B[i];
      if (b.lob) continue;
      b.x += b.vx * lag; b.z += b.vz * lag; b.l -= Math.hypot(b.vx, b.vz) * lag;
      if (b.m && b.m.position) { b.m.position.x = b.x; b.m.position.z = b.z; }
    }
    for (let i = q0; i < u.q.length; i++) u.q[i].t -= lag;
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
