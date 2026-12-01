/* =====================================================================
   sd-mode.js ─ ソロバトルロイヤル(本家「ショウダウン(ソロ)」風)
   script.js の後に読み込まれます(index.html の読み込み順を参照)。

   ■ ルール(本家どおり)
     ・10人(自分＋ボット9人)が、それぞれ別々の出撃位置からスタート。味方はいない
     ・パワーボックス(マップの X)を壊すと パワーキューブ が出る。拾うと 体力＋10% / ダメージ＋10%(1個ごと)
     ・やられると、持っていたパワーキューブを全部その場に落とす。復活はしない
     ・時間がたつと毒ガスが外側から迫ってきて、ガスの中にいるとダメージを受け続ける
     ・最後まで生き残った1人の勝ち。やられた時点の「残り人数」がそのまま順位になる
     ・自分がやられたら、その順位でリザルトを出す(1位なら勝利)

   ■ 数字の調整は下の CFG だけでできます
   ===================================================================== */
(function () {
  'use strict';

  const CFG = {
    players: 10,          /* 参加人数(自分＋ボット) */
    boxHp: 8000,          /* パワーボックスの体力 */
    boxR: 0.62,           /* パワーボックスの当たり判定の半径(マス) */
    cubesPerBox: 1,       /* 箱1つから出るパワーキューブの数 */
    cubeHp: 0.10,         /* キューブ1個ごとの体力アップ(元の体力に対する割合) */
    cubeDmg: 0.10,        /* キューブ1個ごとのダメージアップ */
    cubePick: 0.9,        /* キューブを拾える距離(マス) */
    gasDelay: 45,         /* バトル開始から毒ガスが動き出すまで(秒) */
    gasDur: 150,          /* 動き出してから、安全地帯が最小になるまで(秒) */
    gasMin: 4.5,          /* 縮み切った時に残る安全地帯の「半分の幅」(マス)。4.5＝9マス四方 */
    gasDur2: 40,          /* そこからさらに安全地帯をゆっくり閉じていく時間(秒)。決着がつかない試合を防ぐ(サドンデス) */
    gasFinal: 0,          /* サドンデスの最後に残る安全地帯の「半分の幅」(マス)。0＝最後は全面がガスになる */
    gasDps0: 700,         /* 毒ガスの毎秒ダメージ(最初) */
    gasDps1: 2200,        /* 毒ガスの毎秒ダメージ(安全地帯が最小になった時) */
    gasTick: 0.5,         /* 毒ガスのダメージを与える間隔(秒) */
    botCalm: 35,          /* バトル開始からこの秒数までは、ボットは遠くの敵と撃ち合わず箱集めを優先する(6マス以内に来た/撃たれたら戦う) */
    botGasPad: 1.6,       /* ボットが「ガスが近い」と感じて内側へ逃げる距離(マス) */
    endDelay: 1.6,        /* 決着(自分がやられた/最後の1人)から結果画面までの余韻(秒) */
    trophy: [10, 8, 6, 4, 2, 0, -2, -3, -4, -5]   /* 順位ごとのトロフィー増減(1位〜10位) */
  };

  /* ---------- 外から使われる入口(ソロバトルロイヤル以外では何もしない) ---------- */
  const API = {
    CFG,
    cubes: [],
    boxes: () => [],
    inGas: () => false,
    zone: () => ({ x0: 0, x1: 21, z0: 0, z1: 33, cx: 10.5, cz: 16.5 }),
    safePoint: () => ({ x: 10.5, z: 16.5 }),
    units() {}, start() {}, step() { return false; }, hud() {},
    boxHit() {}, onDie() {}, clear() {}, noMulti() {}
  };
  window.SDM = API;
  if (typeof SD === 'undefined' || !SD) return;

  /* ===================================================================== */
  const rnd = Math.random, hyp = Math.hypot;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  const S = { on: false, t: 0, left: CFG.players, over: false, endT: -1, rank: 0, p: 0, q: 0, w1: 0, w2: 0, rm: false, Z: null, ui: null, res: null, hit: -9 };
  const BOXES = [];
  const CUBES = API.cubes;          /* 同じ配列を使い続ける(ボットAIが参照している) */
  let GAS = null, TPL = null, CTPL = null;

  /* いちばん近い「歩ける」マスの中心(出撃位置がブロックの中でも安全に出られるように) */
  function freeCell(x, z) {
    if (!hit(x, z, .4)) return { x, z };
    const tx = Math.floor(x), tz = Math.floor(z);
    for (let r = 1; r < 9; r++)
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const cx = tx + dx + .5, cz = tz + dz + .5;
          if (cx > 1 && cz > 1 && cx < W - 1 && cz < H - 1 && !hit(cx, cz, .4)) return { x: cx, z: cz };
        }
    return { x, z };
  }

  /* ===================================================================== 3Dモデル */
  function plateTex() {   /* 箱の側面：赤茶のプレートに黄色いイナズマ */
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#5a1d12'; x.beginPath(); x.roundRect ? x.roundRect(4, 4, 120, 120, 22) : x.rect(4, 4, 120, 120); x.fill();
    x.fillStyle = '#c4381e'; x.beginPath(); x.roundRect ? x.roundRect(12, 12, 104, 104, 16) : x.rect(12, 12, 104, 104); x.fill();
    const bolt = [[72, 14], [34, 70], [58, 70], [46, 116], [96, 52], [70, 52], [88, 14]];
    x.lineJoin = 'round'; x.lineWidth = 7; x.strokeStyle = '#3a0e06';
    x.beginPath(); bolt.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.closePath(); x.stroke();
    x.fillStyle = '#ffd53a'; x.fill();
    x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.moveTo(72, 20); x.lineTo(50, 56); x.lineTo(60, 56); x.lineTo(78, 24); x.closePath(); x.fill();
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
  }
  function buildTpl() {
    if (TPL) return TPL;
    const root = new T.Group(), body = new T.Group(); root.add(body);
    Q(body, gB(.92, .6, .92, .1), 0xf29a3c, 0, .3, 0, { e: .08 });                 /* 木箱の本体(オレンジ) */
    Q(body, gB(.99, .13, .99, .05), 0xb85c1a, 0, .09, 0, { ol: .02 });             /* 下の帯 */
    Q(body, gB(1.0, .24, 1.0, .08), 0xe85d2a, 0, .72, 0, { e: .1 });                /* ふた */
    Q(body, gB(.27, .32, 1.05, .06), 0xff8cb8, 0, .72, 0, { e: .12, ol: .025 });   /* ピンクの帯(ふたをまたぐ) */
    Q(body, gD(.13, .2, .04, 14), 0xff6fa6, 0, .58, .53, { r: [Math.PI / 2, 0, 0], e: .1, ol: .02 });   /* 錠前 */
    Q(body, gT(.075, .026), 0xffc0da, 0, .69, .53, { e: .1, ol: .015 });
    const tx = plateTex();
    [[0, 0, .462], [Math.PI / 2, .462, 0], [-Math.PI / 2, -.462, 0]].forEach(([ry, px, pz]) => {   /* 前(+z)と左右(±x)にイナズマのプレート */
      const m = new T.Mesh(new T.PlaneGeometry(.5, .5), new T.MeshBasicMaterial({ map: tx, transparent: true, toneMapped: false }));
      m.position.set(px, .3, pz); m.rotation.y = ry;
      body.add(m);
    });
    const pg = new T.PlaneGeometry(1, 1); pg.translate(.5, 0, 0);
    TPL = {
      model: root, pg,
      hlG: new T.BoxGeometry(1.04, .98, 1.04),
      bgM: new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: .6, depthTest: false }),
      fgM: new T.MeshBasicMaterial({ color: 0x9bff4a, depthTest: false })
    };
    return TPL;
  }
  function mkBox(tx, tz) {
    const P = buildTpl(), root = P.model.clone(true);
    root.position.set(tx + .5, 0, tz + .5);
    const hl = new T.Mesh(P.hlG, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    hl.position.y = .48; root.add(hl);
    const hb = new T.Group(), bg = new T.Mesh(P.pg, P.bgM), fg = new T.Mesh(P.pg, P.fgM);
    bg.scale.set(1.2, .17, 1); bg.position.x = -.6; fg.scale.set(1.1, .11, 1); fg.position.set(-.55, 0, .01); bg.renderOrder = 9; fg.renderOrder = 10;
    hb.add(bg, fg); hb.position.y = 1.55; hb.visible = false; root.add(hb);
    gs.add(root);
    return {
      isBox: true, team: -1, alive: true, x: tx + .5, z: tz + .5, tx, tz, hp: CFG.boxHp, mx: CFG.boxHp,
      c: { n: 'パワーボックス', hr: CFG.boxR, hv: 1, sc: 1, id: -1, a: { rng: 0 }, s: {} },
      root, hl, hb, fg, hf: 0, rem: false, lp: null, cc: null, rsh: 0, bf: null, fz: 0, rv: 0, vf: 0, q: [], stt: { k: 0, d: 0, dm: 0, hl: 0 }, gems: 0, sup: 0
    };
  }
  function buildCubeTpl() {
    if (CTPL) return CTPL;
    const g = new T.Group();
    Q(g, gB(.36, .36, .36, .07), 0x9a46ff, 0, 0, 0, { e: .7, ol: .022 });
    Q(g, gB(.2, .2, .2, .04), 0xe9c6ff, 0, 0, 0, { e: 1, ol: 0 });
    g.rotation.set(.62, 0, .42);
    CTPL = {
      model: g,
      ringG: new T.CircleGeometry(.46, 20).rotateX(-Math.PI / 2),
      ringM: new T.MeshBasicMaterial({ color: 0xc27cff, transparent: true, opacity: .38, depthWrite: false })
    };
    return CTPL;
  }
  function mkCube() {
    const P = buildCubeTpl(), m = new T.Group(), c = P.model.clone(true);
    m.add(c); m.userData.c = c;
    const r = new T.Mesh(P.ringG, P.ringM); r.position.y = -.5; m.add(r);   /* 足もとの光の輪 */
    return m;
  }

  /* ===================================================================== パワーキューブ */
  function dropCube(x, z, spread) {
    const m = mkCube(); m.position.set(x, .55, z); gs.add(m);
    const a = rnd() * 6.283, s = (spread || 2) + rnd() * 2.2;
    CUBES.push({ x, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, m, o: rnd() * 6, t: 0 });
  }
  function collect(u, q, i) {
    u.cubes = (u.cubes || 0) + 1;
    const add = (u.bhp || u.c.hp) * CFG.cubeHp;
    u.mx += add; u.hp += add;           /* 最大体力が増え、その分だけ回復する(本家と同じ) */
    u.gems = u.cubes;                   /* 名前の上のバッジ(ジェムの表示を流用) */
    gs.remove(q.m); CUBES.splice(i, 1);
    snd('gem', u.x, u.z); fx(u.x, 1, u.z, 0xd08aff, 8);
    if (u.isP) S.cubeBump = .4;
  }
  function cubeStep(dt) {
    for (const q of CUBES) {
      q.t += dt;
      const nx = q.x + q.vx * dt, nz = q.z + q.vz * dt;
      if (solid(nx, q.z)) q.vx *= -.4; else q.x = nx;
      if (solid(q.x, nz)) q.vz *= -.4; else q.z = nz;
      const f = 1 - 3 * dt; q.vx *= f; q.vz *= f;
      q.m.position.set(q.x, .55 + Math.sin(tm * 3 + q.o) * .1, q.z);
      q.m.userData.c.rotation.y += dt * 2.2;
    }
    for (const u of U) {
      if (u.isBox || !u.alive || u.rem) continue;
      for (let i = CUBES.length - 1; i >= 0; i--) {
        const q = CUBES[i];
        if (q.t > .35 && hyp(q.x - u.x, q.z - u.z) < CFG.cubePick) collect(u, q, i);
      }
    }
  }

  /* ===================================================================== パワーボックス */
  function buildBoxes() {
    BOXES.length = 0;
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (g[z][x] === 'X') BOXES.push(mkBox(x, z));
  }
  /* script.js の dmg() から呼ばれる：箱へのダメージ(ほかの攻撃も全部ここに来る) */
  function boxHit(e, d, o, nc, h) {
    if (!e.alive || S.over || !(d > 0)) return;
    if (o && o.cubes) d *= 1 + CFG.cubeDmg * o.cubes;
    const hp0 = e.hp;
    e.hp -= d; e.hf = .16;
    if (o && !o.rem && o.stt) {
      o.stt.dm += Math.max(0, Math.min(d, hp0));
      if (!nc) o.sup = Math.min(100, o.sup + (h ? 100 / o.c.sch : d * chr(o.c)));   /* 箱を壊してもスーパーは溜まる(本家と同じ) */
    }
    if (o === P0 && d >= 1) dnum(e, d);
    if (tm - S.hit > .09) { S.hit = tm; snd('hit', e.x, e.z); }
    fx(e.x, .9, e.z, 0xffb347, 5);
    if (e.hp <= 0) breakBox(e);
  }
  function breakBox(e) {
    e.alive = false; e.hp = 0; S.rm = true;
    gs.remove(e.root);
    if (g[e.tz] && g[e.tz][e.tx] === 'X') g[e.tz][e.tx] = '.';     /* 通れるようになる */
    fx(e.x, .6, e.z, 0xf29a3c, 18); fx(e.x, .9, e.z, 0xffd23f, 10); fx(e.x, .5, e.z, 0xff8cb8, 6);
    snd('boom', e.x, e.z);
    if (hyp(e.x - P0.x, e.z - P0.z) < 10) shake = Math.max(shake, .3);
    for (let i = 0; i < CFG.cubesPerBox; i++) dropCube(e.x, e.z, 1.6);
  }
  function boxAnim(dt) {
    for (const e of BOXES) {
      if (!e.alive) continue;
      if (e.hf > 0) {
        e.hf = Math.max(0, e.hf - dt);
        const k = e.hf / .16;
        e.root.scale.set(1 + .1 * k, 1 - .09 * k, 1 + .1 * k);
        e.hl.material.opacity = k * .55;
      }
      const dmgd = e.hp < e.mx;
      if (dmgd) {
        if (!e.hb.visible) e.hb.visible = true;
        e.hb.quaternion.copy(cam.quaternion);
        e.fg.scale.x = 1.1 * Math.max(0, e.hp / e.mx);
      }
    }
  }

  /* ===================================================================== 毒ガス */
  function zone() {
    const p = S.p, q = S.q, hx = lerp(lerp(W / 2, CFG.gasMin, p), CFG.gasFinal, q), hz = lerp(lerp(H / 2, CFG.gasMin, p), CFG.gasFinal, q);
    return { x0: W / 2 - hx, x1: W / 2 + hx, z0: H / 2 - hz, z1: H / 2 + hz, cx: W / 2, cz: H / 2 };
  }
  function inGas(x, z, pad) {
    if (S.p <= 0) return false;
    const Z = S.Z || zone(); pad = pad || 0;
    return x < Z.x0 + pad || x > Z.x1 - pad || z < Z.z0 + pad || z > Z.z1 - pad;
  }
  /* ガスの外にいる/迫っている時に向かう、安全地帯の中の場所(いまの位置から最短で内側へ) */
  function safePoint(u) {
    const Z = S.Z || zone(), m = Math.max(.5, Math.min(3, (Z.x1 - Z.x0) / 2 - 1, (Z.z1 - Z.z0) / 2 - 1));
    let x = clamp(u.x, Z.x0 + m, Z.x1 - m), z = clamp(u.z, Z.z0 + m, Z.z1 - m);
    x += (Z.cx - x) * .12; z += (Z.cz - z) * .12;
    return freeCell(x, z);
  }
  function softTex() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(.55, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
  }
  function fogTex() {
    const c = document.createElement('canvas'); c.width = 8; c.height = 128;
    const x = c.getContext('2d'), q = x.createLinearGradient(0, 0, 0, 128);
    q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(255,255,255,.85)');
    x.fillStyle = q; x.fillRect(0, 0, 8, 128);
    return new T.CanvasTexture(c);
  }
  function buildGas() {
    if (GAS) return GAS;
    const grp = new T.Group();
    const fm = new T.MeshBasicMaterial({ color: 0x7fd83c, transparent: true, opacity: .42, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const wm = new T.MeshBasicMaterial({ color: 0xb9ff7a, map: fogTex(), transparent: true, opacity: .8, depthWrite: false, side: 2 });
    const fl = [], wl = [];
    for (let i = 0; i < 4; i++) {
      const f = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), fm), w = new T.Mesh(new T.PlaneGeometry(1, 1), wm);
      f.position.y = .1; f.renderOrder = 3; w.renderOrder = 3; grp.add(f, w); fl.push(f); wl.push(w);
    }
    const pm = new T.SpriteMaterial({ map: softTex(), color: 0x9fe04a, transparent: true, opacity: .5, depthWrite: false });
    const puffs = [];
    for (let i = 0; i < 150; i++) {
      const s = new T.Sprite(pm); s.renderOrder = 4; grp.add(s);
      puffs.push({ s, u: rnd(), off: rnd() * 2.4, sz: 2.6 + rnd() * 2.2, y: .35 + rnd() * 1.1, ph: rnd() * 6.28, sp: .004 + rnd() * .006 });
    }
    grp.visible = false; gs.add(grp);
    GAS = { grp, fl, wl, fm, wm, pm, puffs };
    return GAS;
  }
  function gasView(dt) {
    const G = GAS; if (!G) return;
    if (S.p <= 0) { G.grp.visible = false; return; }
    G.grp.visible = true;
    const Z = S.Z, ix = Z.x0, iz = Z.z0, iw = Z.x1 - Z.x0, ih = Z.z1 - Z.z0;
    const [t, b, l, r] = G.fl, [wt, wb, wl, wr] = G.wl;
    G.fm.opacity = .4 + .07 * Math.sin(tm * 3);
    t.position.set(W / 2, .1, iz / 2); t.scale.set(W, 1, Math.max(.01, iz));
    b.position.set(W / 2, .1, H - iz / 2); b.scale.set(W, 1, Math.max(.01, iz));
    l.position.set(ix / 2, .1, H / 2); l.scale.set(Math.max(.01, ix), 1, Math.max(.01, ih));
    r.position.set(W - ix / 2, .1, H / 2); r.scale.set(Math.max(.01, ix), 1, Math.max(.01, ih));
    wt.position.set(W / 2, 1.2, iz); wt.scale.set(iw, 2.4, 1);
    wb.position.set(W / 2, 1.2, H - iz); wb.scale.set(iw, 2.4, 1);
    wl.rotation.y = wr.rotation.y = Math.PI / 2;
    wl.position.set(ix, 1.2, H / 2); wl.scale.set(ih, 2.4, 1);
    wr.position.set(W - ix, 1.2, H / 2); wr.scale.set(ih, 2.4, 1);
    /* 境界にもくもくと湧くガスの塊(ガスの外側＝ガスの中へ少しはみ出して漂う) */
    const per = 2 * (iw + ih);
    for (const q of G.puffs) {
      q.u = (q.u + q.sp * dt * 6) % 1;
      let d = q.u * per, x, z;
      const o = q.off;
      if (d < iw) { x = Z.x0 + d; z = Z.z0 - o; }
      else if ((d -= iw) < ih) { x = Z.x1 + o; z = Z.z0 + d; }
      else if ((d -= ih) < iw) { x = Z.x1 - d; z = Z.z1 + o; }
      else { d -= iw; x = Z.x0 - o; z = Z.z1 - d; }
      q.s.position.set(x, q.y + Math.sin(tm * 1.4 + q.ph) * .18, z);
      const sc = q.sz * (1 + .06 * Math.sin(tm * 2 + q.ph)); q.s.scale.set(sc, sc, 1);
    }
  }
  function gasDps() { return lerp(CFG.gasDps0, CFG.gasDps1, S.p) * (1 + .6 * S.q); }
  function gasDamage(dt) {
    for (const u of U) {
      if (u.isBox || !u.alive || u.rem) continue;
      if (!inGas(u.x, u.z, 0)) { u.gq = 0; continue; }
      u.gq = (u.gq || 0) - dt;
      if (u.gq > 0) continue;
      u.gq = CFG.gasTick;
      const d = gasDps() * CFG.gasTick;
      u.hp -= d; u.lh = 0;
      fx(u.x, .9, u.z, 0x9be04a, 4);
      if (u.isP) shake = Math.max(shake, .12);
      if (u.hp <= 0) die(u, null);
    }
  }

  /* ===================================================================== 順位・決着 */
  function aliveUnits() { let n = 0; for (const u of U) if (!u.isBox && u.alive) n++; return n; }
  /* script.js の die() の先頭から呼ばれる(まだ alive=true の時) */
  function onDie(e, o) {
    const n = aliveUnits();           /* 自分を含めた残り人数＝この人の順位 */
    e.rank = n; S.left = n - 1;
    const c = e.cubes || 0; e.cubes = 0; e.gems = 0;   /* キューブは全部その場に落とす(die() のジェム落としは使わない) */
    for (let i = 0; i < c; i++) dropCube(e.x, e.z, 2.6);
    if (S.over || S.endT >= 0) return;
    if (e === P0) { S.endT = CFG.endDelay; S.rank = n; }
    else if (S.left <= 1 && P0.alive) { S.endT = CFG.endDelay; S.rank = 1; }
  }
  function finish(rank) {
    if (S.over) return;
    S.over = true; S.on = false;
    state = 'end'; RS.ph = 2;         /* 標準のリザルト(3vs3用)は出さない */
    try { jEnd(); } catch (e) { }
    aim.on = 0; HOLD.on = 0;
    const hud0 = $('#hud'); if (hud0) hud0.hidden = true;
    const win = rank === 1, id = P0.c.id, o = TRO[id], d = CFG.trophy[clamp(rank, 1, CFG.trophy.length) - 1];
    const n = Math.max(0, o + d); TRO[id] = n; saveTR();
    S.res = { rank, win, o, n, d: n - o, k: P0.stt.k, cubes: P0.cubes || 0, dm: Math.round(P0.stt.dm) };
    showResult();
    if (mpHas(win ? 'win' : 'make')) bgm(win ? 'win' : 'make', .85); else snd(win ? 'win' : 'lose');
  }
  function showResult() {
    const R = S.res, el = ensureResUI();
    el.classList.toggle('win', R.win);
    el.querySelector('.sdrt').innerHTML = R.win ? '勝利！' : R.rank + '<small>位</small>';
    el.querySelector('.sdrm').textContent = R.win ? 'ソロバトルロイヤル ・ ランク1位' : 'ソロバトルロイヤル';
    const sg = R.d > 0 ? '+' + R.d : String(R.d);
    el.querySelector('.sdrs').innerHTML =
      '<div><i>💀</i><b class="tx">' + R.k + '</b><small class="tx">倒した人数</small></div>' +
      '<div><i class="cb"></i><b class="tx">' + R.cubes + '</b><small class="tx">パワーキューブ</small></div>' +
      '<div><i>💥</i><b class="tx">' + R.dm + '</b><small class="tx">与えたダメージ</small></div>' +
      '<div class="tro"><i>🏆</i><b class="tx">' + sg + '</b><small class="tx">トロフィー ' + R.n + '</small></div>';
    el.hidden = false; S.resT = performance.now();
  }
  function hideResult() { const el = document.getElementById('sdr'); if (el) el.hidden = true; }
  function leave() {
    if (!S.over || S.leaving || performance.now() - (S.resT || 0) < 900) return;   /* 表示直後の連打では反応しない */
    S.leaving = true;
    sfx('cli', .9); bgm('menu', .6);
    hideResult();
    try { resetWorld(); } catch (e) { console.error(e); location.reload(); return; }
    RS.ph = 0; S.leaving = false;
    setPv(sel); setView('home');
  }

  /* ===================================================================== 画面(HUD・結果) */
  const CUBE_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3 28 10v12L16 29 4 22V10z" fill="#9a46ff" stroke="#1b0a33" stroke-width="2.4" stroke-linejoin="round"/><path d="M16 3 28 10 16 17 4 10z" fill="#d9b0ff"/><path d="M16 17v12" stroke="#1b0a33" stroke-width="2"/><path d="M17.5 8l-4 5h3l-1.5 5 5-6.5h-3z" fill="#fff4a8" stroke="#6a2bc0" stroke-width=".8" stroke-linejoin="round"/></svg>';
  function mkUI() {
    if (S.ui) return;
    const h = $('#hud'); if (!h) return;
    const d = document.createElement('div'); d.id = 'sdh';
    d.innerHTML = '<div id="sdp"><i>' + RIC.skull + '</i><b class="tx">10</b></div>' +
      '<div id="sdc"><i>' + CUBE_SVG + '</i><b class="tx">0</b><small class="tx"></small></div><div id="sdg"></div>';
    h.appendChild(d);
    S.ui = { el: d, p: d.querySelector('#sdp b'), pw: d.querySelector('#sdp'), c: d.querySelector('#sdc b'), cw: d.querySelector('#sdc'), cs: d.querySelector('#sdc small'), g: d.querySelector('#sdg'), lp: -1, lc: -1, lg: -1 };
  }
  function ensureResUI() {
    let el = document.getElementById('sdr');
    if (el) return el;
    el = document.createElement('div'); el.id = 'sdr'; el.className = 'ov'; el.hidden = true;
    el.innerHTML = '<div class="sdrc"><div class="sdrm tx"></div><div class="sdrt tx"></div><div class="sdrs"></div></div><button id="sdrb" class="tx">ホームへ</button>';
    ($('#app') || document.body).appendChild(el);
    tap(el.querySelector('#sdrb'), leave);
    return el;
  }
  function hudUpdate() {
    const U0 = S.ui; if (!U0) return;
    if (U0.lp !== S.left) { U0.lp = S.left; U0.p.textContent = S.left; U0.pw.classList.remove('pop'); void U0.pw.offsetWidth; U0.pw.classList.add('pop'); }
    const c = P0.cubes || 0;
    if (U0.lc !== c) {
      U0.lc = c; U0.c.textContent = c;
      U0.cs.textContent = c ? '体力・ダメージ +' + Math.round(c * CFG.cubeHp * 100) + '%' : '';
      U0.cw.classList.toggle('on', c > 0);
      U0.cw.classList.remove('pop'); void U0.cw.offsetWidth; U0.cw.classList.add('pop');
    }
    const ing = P0.alive && inGas(P0.x, P0.z, 0) ? 1 : 0;
    if (U0.lg !== ing) { U0.lg = ing; U0.g.classList.toggle('on', !!ing); }
  }

  /* ===================================================================== 試合の流れ */
  function resetState() {
    S.on = false; S.t = 0; S.left = CFG.players; S.over = false; S.endT = -1; S.rank = 0; S.p = 0; S.q = 0; S.w1 = 0; S.w2 = 0; S.rm = false; S.Z = zone(); S.res = null; S.leaving = false; S.cubeBump = 0;
  }
  /* startGame() から：10人を作る(自分＋ボット9人。全員が別々のチーム＝全員が敵) */
  function units() {
    resetState();
    const spawns = shuffle([...SDSP.keys()]).slice(0, CFG.players);
    while (spawns.length < CFG.players) spawns.push(spawns[spawns.length % Math.max(1, SDSP.length)] || 0);
    const pool = shuffle([...CH.keys()].filter(i => i !== sel));
    P0 = mkUnit(sel, 0, spawns[0], true);
    for (let k = 1; k < CFG.players; k++) mkUnit(pool[(k - 1) % pool.length], k, spawns[k]);
    U.forEach((u, i) => {
      const f = freeCell(u.x, u.z);
      u.x = f.x; u.z = f.z; u.pk = { x: f.x, z: f.z }; u.root.position.set(f.x, 0, f.z);
      u.dir = Math.atan2(H / 2 - u.z, W / 2 - u.x);
      u.pn = i ? 'ボット' + i : 'あなた'; u.cubes = 0; u.bhp = u.c.hp;
    });
    buildBoxes();
    buildGas();
  }
  /* beginBattle() から：バトル開始 */
  function start() {
    S.on = true; S.t = 0; S.left = aliveUnits();
    for (const b of BOXES) if (b.alive && !U.includes(b)) U.push(b);   /* 箱を「やっつける対象」として登録(全ての攻撃がそのまま当たる) */
    mkUI(); if (S.ui) { S.ui.lp = S.ui.lc = S.ui.lg = -1; }
    msg('最後の1人になれ！', 1800);
  }
  /* step() から毎フレーム。true を返すと、そのフレームの残りの処理はしない(決着) */
  function step(dt) {
    if (S.over) return true;
    S.t += dt;
    if (!S.w1 && S.t >= CFG.gasDelay - 10) { S.w1 = 1; msg('まもなく毒ガスが迫ってきます', 2400); }
    if (!S.w2 && S.t >= CFG.gasDelay) { S.w2 = 1; msg('毒ガスが迫っている！', 2600); try { sfx('ur', .8); } catch (e) { } }
    S.p = S.t >= CFG.gasDelay ? Math.max(.0001, clamp((S.t - CFG.gasDelay) / CFG.gasDur, 0, 1)) : 0;
    S.q = clamp((S.t - CFG.gasDelay - CFG.gasDur) / CFG.gasDur2, 0, 1);
    S.Z = zone();
    if (S.rm) { S.rm = false; for (let i = U.length - 1; i >= 0; i--) if (U[i].isBox && !U[i].alive) U.splice(i, 1); }
    cubeStep(dt); boxAnim(dt); gasView(dt); gasDamage(dt);
    if (S.endT >= 0) { S.endT -= dt; if (S.endT <= 0) { finish(S.rank || 1); return true; } }
    return false;
  }
  /* 試合が終わってホームに戻る時、全部片づける(resetWorld の先頭から) */
  function clear() {
    for (let i = U.length - 1; i >= 0; i--) if (U[i].isBox) U.splice(i, 1);
    for (const b of BOXES) { if (b.root.parent) b.root.parent.remove(b.root); b.hl.material.dispose(); }
    BOXES.length = 0;
    for (const q of CUBES) gs.remove(q.m);
    CUBES.length = 0;
    if (GAS) { gs.remove(GAS.grp); GAS.fl.forEach(m => m.geometry.dispose()); GAS.wl.forEach(m => m.geometry.dispose()); GAS.fm.dispose(); GAS.wm.dispose(); GAS.pm.dispose(); GAS = null; }
    hideResult();
    if (S.ui) { S.ui.g.classList.remove('on'); }
    resetState();
  }
  function noMulti() {
    const e = $('#mrt'); if (!e) return;
    e.textContent = 'ソロバトルロイヤルはマルチプレイでは遊べません'; e.classList.add('on');
    clearTimeout(noMulti.t); noMulti.t = setTimeout(() => e.classList.remove('on'), 2400);
  }

  Object.assign(API, {
    boxes: () => BOXES, inGas, zone: () => S.Z || zone(), safePoint,
    units, start, step, hud: hudUpdate, boxHit, onDie, clear, noMulti,
    state: S
  });
})();
