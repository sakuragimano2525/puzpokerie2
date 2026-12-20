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
     ・マルチ：自分がやられても、ほかの人間のプレイヤーがまだ生きていて勝負が続いているあいだは「観戦モード」になる
       (移動スティックで自由に動かせるカメラ)。最後の1人が決まる／人間のプレイヤーが全滅したら、元の順位でリザルトへ

   ■ 数字の調整は下の CFG だけでできます
   ===================================================================== */
(function () {
  'use strict';

  const CFG = {
    players: 10,          /* 参加人数(自分＋ボット) */
    boxHp: 6000,          /* パワーボックスの体力 */
    boxR: 0.62,           /* パワーボックスの当たり判定の半径(マス) */
    cubesPerBox: 1,       /* 箱1つから出るパワーキューブの数 */
    cubeHp: 0.10,         /* キューブ1個ごとの体力アップ(元の体力に対する割合) */
    cubeDmg: 0.10,        /* キューブ1個ごとのダメージアップ */
    cubePick: 0.9,        /* キューブを拾える距離(マス) */
    gasDelay: 40,         /* バトル開始から毒ガスが動き出すまで(秒) ※以前は45 */
    gasDur: 130,          /* 動き出してから、安全地帯が最小になるまで(秒) ※以前は150 */
    gasMin: 4.5,          /* 縮み切った時に残る安全地帯の「半分の幅」(マス)。4.5＝9マス四方 */
    gasDur2: 40,          /* そこからさらに安全地帯をゆっくり閉じていく時間(秒)。決着がつかない試合を防ぐ(サドンデス) */
    gasFinal: 0,          /* サドンデスの最後に残る安全地帯の「半分の幅」(マス)。0＝最後は全面がガスになる */
    gasDps0: 700,         /* 毒ガスの毎秒ダメージ(最初) */
    gasDps1: 2200,        /* 毒ガスの毎秒ダメージ(安全地帯が最小になった時) */
    gasTick: 0.5,         /* 毒ガスのダメージを与える間隔(秒) */
    botCalm: 35,          /* バトル開始からこの秒数までは、ボットは遠くの敵と撃ち合わず箱集めを優先する(6マス以内に来た/撃たれたら戦う) */
    botGasPad: 1.6,       /* ボットが「ガスが近い」と感じて内側へ逃げる距離(マス) */
    endDelay: 1.6,        /* 決着(自分がやられた/最後の1人)から結果画面までの余韻(秒) */
    specSpeed: 14,        /* 観戦カメラの最高速度(マス/秒)。スティックいっぱいで、この速さで動く */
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
    boxHit() {}, onDie() {}, clear() {}, noMulti() {}, netBreak() {}, netClaim() {},
    spec: () => null
  };
  window.SDM = API;
  if (typeof SD === 'undefined' || !SD) return;

  /* ===================================================================== */
  const rnd = Math.random, hyp = Math.hypot;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  const S = { on: false, t: 0, roy: 0, royT: 0, left: CFG.players, over: false, endT: -1, rank: 0, p: 0, q: 0, w1: 0, w2: 0, rm: false, Z: null, ui: null, res: null, hit: -9, spec: { on: false, x: 0, z: 0 } };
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
  function plateTex() {   /* 箱の側面：茶色い四角いプレートに、うすいクリーム色のイナズマ */
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#4b1f0d'; x.beginPath(); x.roundRect ? x.roundRect(4, 4, 120, 120, 14) : x.rect(4, 4, 120, 120); x.fill();
    x.fillStyle = '#8b431d'; x.beginPath(); x.roundRect ? x.roundRect(12, 12, 104, 104, 9) : x.rect(12, 12, 104, 104); x.fill();
    const bolt = [[72, 22], [36, 70], [58, 70], [48, 108], [92, 54], [70, 54], [86, 22]];
    x.lineJoin = 'round'; x.lineWidth = 6; x.strokeStyle = '#3a1608';
    x.beginPath(); bolt.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.closePath(); x.stroke();
    x.fillStyle = '#ebe5d6'; x.fill();
    x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.moveTo(72, 28); x.lineTo(52, 58); x.lineTo(61, 58); x.lineTo(77, 30); x.closePath(); x.fill();
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
  }
  function buildTpl() {
    if (TPL) return TPL;
    /* 箱パーツ用 Q：このマップは照明が強い(合計およそ2倍)ので、ふつうの色だと白〜黄色に飛ぶ。
       → 発光(e)を切る／光沢(gl)とふちの光(rim)をほぼ切る／色を暗めにする。まだ明るい時は BOX_DARK を小さく */
    const BOX_DARK = .42;
    /* ★軽量化：以前は箱1つにつき パーツ9個＋輪郭9個＋プレート3枚＝約25回の描画をしていた(箱44個で1000回以上)。
       見た目はそのままに、パーツを「本体1つ・輪郭1つ・プレート1つ」の3つに結合して描画回数を約1/8にする。
       ・色は頂点色(元の色×BOX_DARK)で表現。ライティング・ふちの光は元と同じ材質(tmat)をそのまま使う
       ・輪郭は、元のシェーダーが「法線方向に w だけ押し出す」処理だったので、その位置を最初から結合ジオメトリに焼き込む */
    const root = new T.Group(), body = new T.Group(); root.add(body);
    /* 足もとの赤い輪(箱のまわりを赤いサークルで示す) */
    const ringM = new T.MeshBasicMaterial({ color: 0xff5f58, transparent: true, opacity: .28, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const ring = new T.Mesh(new T.CircleGeometry(1.0, 36).rotateX(-Math.PI / 2), ringM);
    ring.position.y = .035; ring.renderOrder = 1; root.add(ring);
    const ringE = new T.Mesh(new T.RingGeometry(.9, 1.0, 36).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xff4a46, transparent: true, opacity: .22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    ringE.position.y = .04; ringE.renderOrder = 2; root.add(ringE);
    const PARTS = [];   /* [ジオメトリ, 色, x, y, z, 輪郭の太さ(0=なし)] */
    const QB = (g, c, x, y, z, ol) => PARTS.push([g, c, x, y, z, ol == null ? .03 : ol]);
    QB(gB(.92, .6, .92, .1), 0xf29a3c, 0, .3, 0);                 /* 木箱の本体(オレンジ) */
    QB(gB(.99, .13, .99, .05), 0xb85c1a, 0, .09, 0, .02);         /* 下の帯 */
    QB(gB(1.0, .24, 1.0, .08), 0xe8782f, 0, .72, 0);              /* ふた */
    QB(gB(1.07, .3, .27, .06), 0xf59ac0, .0, .74, .14, .025);     /* ピンクの帯(ふたを左右にまたぐ) */
    QB(gB(.07, .56, .27, .03), 0xf59ac0, .505, .46, .14, .02);    /* 帯が箱の右側面へ垂れる */
    QB(gB(.07, .56, .27, .03), 0xf59ac0, -.505, .46, .14, .02);   /* 帯が箱の左側面へ垂れる */
    QB(gB(.27, .25, .1, .04), 0xf3a9cb, 0, .6, .545, .02);        /* 錠前(本体) */
    QB(gT(.075, .026), 0xffd0e3, 0, .77, .54, .015);              /* 錠前(つる) */
    QB(gB(.06, .11, .02, .01), 0x9a4a68, 0, .6, .6, 0);           /* 錠前(かぎ穴) */
    /* 結合：dst に (位置+色) と (輪郭用の押し出し済み位置) を溜める */
    const mk = () => ({ p: [], n: [], c: [], i: [], v: 0 });
    const MB = mk(), MO = mk(), col = new T.Color();
    const addG = (D, g, x, y, z, w, rgb) => {
      const P = g.attributes.position, N = g.attributes.normal, I = g.index, base = D.v;
      for (let k = 0; k < P.count; k++) {
        let px = P.getX(k), py = P.getY(k), pz = P.getZ(k);
        const nx = N.getX(k), ny = N.getY(k), nz = N.getZ(k);
        if (w) { const l = Math.hypot(nx, ny, nz) || 1; px += nx / l * w; py += ny / l * w; pz += nz / l * w; }
        D.p.push(px + x, py + y, pz + z); D.n.push(nx, ny, nz);
        if (rgb) D.c.push(rgb.r, rgb.g, rgb.b);
      }
      for (let k = 0; k < I.count; k++) D.i.push(I.getX(k) + base);
      D.v += P.count;
    };
    const toGeo = (D, withColor) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(D.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(D.n, 3));
      if (withColor) g.setAttribute('color', new T.Float32BufferAttribute(D.c, 3));
      g.setIndex(D.v > 65000 ? new T.Uint32BufferAttribute(D.i, 1) : new T.Uint16BufferAttribute(D.i, 1));
      return g;
    };
    PARTS.forEach(([g, c, x, y, z, ol]) => {
      col.setHex(c).multiplyScalar(BOX_DARK);
      addG(MB, g, x, y, z, 0, col);
      if (ol) addG(MO, g, x, y, z, ol, null);
    });
    const bm = tmat(0xffffff, { e: 0, gl: 0, rim: .04 }); bm.vertexColors = true;
    const bodyMesh = new T.Mesh(toGeo(MB, true), bm); bodyMesh.castShadow = true; body.add(bodyMesh);
    const olMat = new T.MeshBasicMaterial({ color: 0x160a24, side: T.BackSide }); olMat.userData.ol = 1;
    body.add(new T.Mesh(toGeo(MO, false), olMat));
    const tx = plateTex();
    const pm = new T.MeshBasicMaterial({ map: tx, transparent: true, toneMapped: false }), PL = { p: [], n: [], c: [], i: [], v: 0 };
    [[0, 0, .462], [Math.PI / 2, .462, 0], [-Math.PI / 2, -.462, 0]].forEach(([ry, px, pz]) => {   /* 前(+z)と左右(±x)にイナズマのプレート */
      const g = new T.PlaneGeometry(.5, .5), o = new T.Object3D();
      o.position.set(px, .3, pz); o.rotation.y = ry; o.updateMatrix(); g.applyMatrix4(o.matrix);
      const P = g.attributes.position, N = g.attributes.normal, U2 = g.attributes.uv, base = PL.v;
      for (let k = 0; k < P.count; k++) { PL.p.push(P.getX(k), P.getY(k), P.getZ(k)); PL.n.push(N.getX(k), N.getY(k), N.getZ(k)); PL.c.push(U2.getX(k), U2.getY(k)); }
      for (let k = 0; k < g.index.count; k++) PL.i.push(g.index.getX(k) + base);
      PL.v += P.count;
    });
    const pg = new T.BufferGeometry();
    pg.setAttribute('position', new T.Float32BufferAttribute(PL.p, 3));
    pg.setAttribute('normal', new T.Float32BufferAttribute(PL.n, 3));
    pg.setAttribute('uv', new T.Float32BufferAttribute(PL.c, 2));
    pg.setIndex(new T.Uint16BufferAttribute(PL.i, 1));
    body.add(new T.Mesh(pg, pm));
    TPL = {
      model: root,
      hlG: new T.BoxGeometry(1.04, .98, 1.04)
    };
    return TPL;
  }
  /* 箱のHP表示：上に白い数字、下に「赤(残り)＋紺(減った分)」の丸いバー。数字が変わった時だけ描き直す */
  function rrect(x, a, b, w, h, r, c) {
    r = Math.min(r, w / 2, h / 2); x.fillStyle = c; x.beginPath(); x.moveTo(a + r, b);
    x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r);
    x.closePath(); x.fill();
  }
  function drawBoxHp(e) {
    const n = Math.max(0, Math.ceil(e.hp));
    if (e.hk === n) return; e.hk = n;
    const x = e.hcv.getContext('2d'), W = 144, L = 56, Y = 68, H = 28, hr = clamp(e.hp / e.mx, 0, 1);
    x.clearRect(0, 0, 256, 128);
    rrect(x, L, Y, W, H, 12, '#141432');                       /* 濃い縁 */
    rrect(x, L + 3, Y + 3, W - 6, H - 6, 9, '#2a2a56');        /* 減った分(紺) */
    if (hr > 0) {
      const w = Math.max(18, (W - 6) * hr);
      rrect(x, L + 3, Y + 3, w, H - 6, 9, '#d3243a');          /* 残りHP(赤) */
      rrect(x, L + 8, Y + 5, Math.max(8, w - 10), 6, 3, 'rgba(255,255,255,.3)');   /* ツヤ */
    }
    x.font = '900 40px MiSans,system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.lineWidth = 8; x.strokeStyle = '#14122a'; x.strokeText(n, 128, Y - 11);
    x.fillStyle = '#ffffff'; x.fillText(n, 128, Y - 11);
    e.htx.needsUpdate = true;
  }
  function mkBox(tx, tz) {
    const P = buildTpl(), root = P.model.clone(true);
    root.position.set(tx + .5, 0, tz + .5);
    const hl = new T.Mesh(P.hlG, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    hl.position.y = .48; hl.visible = false; root.add(hl);   /* 光っていない間は描かない(透明でも描画回数に数えられるため) */
    const hcv = document.createElement('canvas'); hcv.width = 256; hcv.height = 128;
    const htx = new T.CanvasTexture(hcv); htx.encoding = T.sRGBEncoding;
    const hsp = new T.Sprite(new T.SpriteMaterial({ map: htx, transparent: true, depthTest: false, toneMapped: false }));
    hsp.scale.set(2.4, 1.2, 1); hsp.renderOrder = 10;        /* 1px＝0.009375 → バーの幅144px＝約1.35マス */
    const hb = new T.Group(); hb.add(hsp); hb.position.y = 1.45; hb.visible = false; root.add(hb);
    gs.add(root);
    const e = {
      isBox: true, id: tz * W + tx, team: -1, alive: true, x: tx + .5, z: tz + .5, tx, tz, hp: CFG.boxHp, mx: CFG.boxHp,
      c: { n: 'パワーボックス', hr: CFG.boxR, hv: 1, sc: 1, id: -1, a: { rng: 0 }, s: {} },
      root, hl, hb, fg: { scale: { x: 1 } }, hcv, htx, hsp, hk: -1, hf: 0, rem: false, lp: null, cc: null, rsh: 0, bf: null, fz: 0, rv: 0, vf: 0, q: [], stt: { k: 0, d: 0, dm: 0, hl: 0 }, gems: 0, sup: 0
    };
    drawBoxHp(e);
    return e;
  }
  function cubeFaceTex() {   /* キューブの面：濃い緑のくぼみに、黄色いイナズマ(ふちはこげ茶がかった橙) */
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    rrect(x, 4, 4, 120, 120, 24, '#0c4a22');
    rrect(x, 11, 11, 106, 106, 18, '#1c8f47');
    rrect(x, 11, 11, 106, 40, 18, 'rgba(255,255,255,.10)');   /* 上側をほんの少し明るく */
    const bolt = [[74, 16], [34, 70], [58, 70], [46, 114], [96, 52], [70, 52], [88, 16]];
    x.lineJoin = 'round'; x.lineWidth = 8; x.strokeStyle = '#a45e0a';
    x.beginPath(); bolt.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); x.closePath(); x.stroke();
    x.fillStyle = '#ffd62e'; x.fill();
    x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.moveTo(74, 24); x.lineTo(52, 58); x.lineTo(61, 58); x.lineTo(79, 27); x.closePath(); x.fill();
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
  }
  function buildCubeTpl() {
    if (CTPL) return CTPL;
    const g = new T.Group(), k = new T.Group(); g.add(k);       /* g＝くるくる回る / k＝ななめに傾ける(ゆらゆら動かす) */
    Q(k, gB(.42, .42, .42, .1), 0x3acd6b, 0, 0, 0, { e: .4, ol: .024 });     /* 緑の角丸キューブ */
    const fm = new T.MeshBasicMaterial({ map: cubeFaceTex(), transparent: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const pg = new T.PlaneGeometry(.25, .25), h = .214;
    /* [回転x, 回転y, 位置x, 位置y, 位置z] ＝ 前・後ろ・右・左・上・下 の6つの面すべてにイナズマ */
    [[0, 0, 0, 0, h], [0, Math.PI, 0, 0, -h], [0, Math.PI / 2, h, 0, 0], [0, -Math.PI / 2, -h, 0, 0], [-Math.PI / 2, 0, 0, h, 0], [Math.PI / 2, 0, 0, -h, 0]].forEach(([rx, ry, px, py, pz]) => {
      const m = new T.Mesh(pg, fm);
      m.rotation.set(rx, ry, 0); m.position.set(px, py, pz);
      k.add(m);
    });
    k.rotation.set(.62, 0, .42);
    const soft = softTex();
    CTPL = {
      model: g,
      glowM: new T.SpriteMaterial({ map: soft, color: 0xe4ff3a, transparent: true, opacity: .6, blending: T.AdditiveBlending, depthWrite: false }),   /* まわりの黄緑のひかり */
      flatG: new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      shM: new T.MeshBasicMaterial({ map: soft, color: 0x3a1a08, transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),   /* 足もとの影 */
      gnM: new T.MeshBasicMaterial({ map: soft, color: 0xd6ff3c, transparent: true, opacity: .38, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })   /* 地面にうつる黄緑のひかり */
    };
    return CTPL;
  }
  function mkCube() {
    const P = buildCubeTpl(), m = new T.Group(), c = P.model.clone(true);
    m.add(c); m.userData.c = c;
    const gl = new T.Sprite(P.glowM); gl.scale.set(1.5, 1.5, 1); gl.renderOrder = 5; m.add(gl); m.userData.gl = gl;
    const sh = new T.Group(), s1 = new T.Mesh(P.flatG, P.shM), s2 = new T.Mesh(P.flatG, P.gnM);
    s1.scale.set(.75, 1, .75); s1.renderOrder = 1; s2.scale.set(1.7, 1, 1.7); s2.renderOrder = 2;
    sh.add(s2, s1); m.add(sh); m.userData.sh = sh; m.userData.s1 = s1;     /* 地面に置く部分(キューブが上下しても地面についたまま) */
    return m;
  }

  /* ===================================================================== パワーキューブ */
  /* ★マルチ：キューブには全員で同じ「ID」をつける(箱から出る分＝箱の位置、やられた人から出る分＝その人の番号)。
     出る向き・速さも、そのIDから決まる値(乱数ではなく)にして、どの端末でも同じ場所に同じキューブが落ちるようにする。
     (以前は端末ごとに別々の乱数で落としていて、拾った印も共有されず、「相手の画面にだけ残っていて拾える」状態になっていた) */
  function seeded(id) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return function () { h = (h + 0x6D2B79F5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function dropCube(x, z, spread, id) {
    if (id != null) {
      if (CUBES.some(q => q.id === id)) return;                              /* もう出ている(別の知らせで先に出した) */
      if (MPG.on && MPG.isClaimed && MPG.isClaimed(id)) return;              /* もう誰かに拾われている */
    }
    const r = id != null ? seeded(id) : rnd;
    const m = mkCube(); m.position.set(x, .55, z); gs.add(m);
    const a = r() * 6.283, s = (spread || 2) + r() * 2.2;
    CUBES.push({ id, x, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, m, o: r() * 6, t: 0 });
  }
  function removeCube(q) {
    const i = CUBES.indexOf(q);
    if (i >= 0) { gs.remove(q.m); CUBES.splice(i, 1); }
  }
  /* 拾った人に効果を与える(キューブ自体を消すのは removeCube) */
  function credit(u, q) {
    u.cubes = (u.cubes || 0) + 1;
    const add = (u.bhp || u.c.hp) * CFG.cubeHp;
    u.mx += add; u.hp += add;           /* 最大体力が増え、その分だけ回復する(本家と同じ) */
    u.gems = u.cubes;                   /* 名前の上のバッジ(ジェムの表示を流用) */
    snd('gem', u.x, u.z); fx(u.x, 1, u.z, 0x7dff6a, 8); fx(u.x, 1.1, u.z, 0xffe14a, 4);
    if (u.isP) S.cubeBump = .4;
  }
  function collect(u, q) {
    if (!MPG.on || q.id == null) { removeCube(q); credit(u, q); return; }
    /* マルチ：先にサーバーへ書けた人だけが取れる(宝石と同じ取り合い)。結果が返るまで他の人は触れない */
    if (q.pend) return;
    q.pend = 1;
    MPG.claimCube(q.id, u).then(won => {
      q.pend = 0;
      removeCube(q);                                   /* 勝っても負けても、このキューブはもう無い */
      if (won && u.alive && S.on && !S.over) credit(u, q);
    }, () => { q.pend = 0; });
  }
  function cubeStep(dt) {
    for (const q of CUBES) {
      q.t += dt;
      const nx = q.x + q.vx * dt, nz = q.z + q.vz * dt;
      if (solid(nx, q.z)) q.vx *= -.4; else q.x = nx;
      if (solid(q.x, nz)) q.vz *= -.4; else q.z = nz;
      const f = 1 - 3 * dt; q.vx *= f; q.vz *= f;
      const by = .55 + Math.sin(tm * 3 + q.o) * .1, ud = q.m.userData;
      q.m.position.set(q.x, by, q.z);
      ud.c.rotation.y += dt * 2.2;                                         /* くるくる回る */
      ud.c.children[0].rotation.x = .62 + Math.sin(tm * 2.2 + q.o) * .16;  /* ゆらゆら傾く */
      ud.sh.position.y = .04 - by;                                         /* 影とひかりは地面に置いたまま */
      const sk = 1 - (by - .55) * .8; ud.s1.scale.set(.75 * sk, 1, .75 * sk);   /* 高い時は影が小さく */
      const gk = 1.5 + Math.sin(tm * 4 + q.o) * .1; ud.gl.scale.set(gk, gk, 1);  /* ひかりがゆっくり脈打つ */
    }
    for (const u of U) {
      if (u.isBox || u.sow || !u.alive || u.rem) continue;
      for (let i = CUBES.length - 1; i >= 0; i--) {
        const q = CUBES[i];
        if (q.t > .35 && !q.pend && hyp(q.x - u.x, q.z - u.z) < CFG.cubePick) collect(u, q);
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
      o.stt.dm += Math.max(0, Math.min(d, hp0));   /* 箱を攻撃してもスーパー(ウルト)は溜まらない(ダメージ記録だけ残す) */
    }
    if (o === P0 && d >= 1) dnum(e, d);
    if (tm - S.hit > .09) { S.hit = tm; snd('hit', e.x, e.z); }
    fx(e.x, .9, e.z, 0xffb347, 5);
    if (e.hp <= 0) breakBox(e);
  }
  /* net=true：ほかの端末から「壊れた」と知らせが来た時(知らせ直さない)。どの端末で先に壊れても全員で同じ箱が壊れる */
  function breakBox(e, net) {
    if (!e.alive) return;
    if (MPG.on && !net && MPG.sendBox) MPG.sendBox(e.id);
    e.alive = false; e.hp = 0; S.rm = true;
    gs.remove(e.root);
    if (g[e.tz] && g[e.tz][e.tx] === 'X') g[e.tz][e.tx] = '.';     /* 通れるようになる */
    fx(e.x, .6, e.z, 0xf29a3c, 18); fx(e.x, .9, e.z, 0xffd23f, 10); fx(e.x, .5, e.z, 0xff8cb8, 6);
    snd('boom', e.x, e.z);
    if (hyp(e.x - P0.x, e.z - P0.z) < 10) shake = Math.max(shake, .3);
    for (let i = 0; i < CFG.cubesPerBox; i++) dropCube(e.x, e.z, 1.6, MPG.on ? 'b' + e.id + '_' + i : undefined);
  }
  function boxAnim(dt) {
    for (const e of BOXES) {
      if (!e.alive) continue;
      if (e.hf > 0) {
        e.hf = Math.max(0, e.hf - dt);
        const k = e.hf / .16;
        e.root.scale.set(1 + .1 * k, 1 - .09 * k, 1 + .1 * k);
        e.hl.material.opacity = k * .3;
        e.hl.visible = e.hf > 0;
      }
      const dmgd = e.hp < e.mx;
      if (dmgd) {                                  /* ダメージを受けたらHP(数字＋バー)を出す */
        if (!e.hb.visible) e.hb.visible = true;
        drawBoxHp(e);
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
  function aliveUnits() { let n = 0; for (const u of U) if (!u.isBox && !u.sow && u.alive) n++; return n; }
  /* script.js の die() の先頭から呼ばれる(まだ alive=true の時) */
  function onDie(e, o) {
    const n = aliveUnits();           /* 自分を含めた残り人数＝この人の順位 */
    e.rank = n; S.left = n - 1;
    const c = e.cubes || 0; e.cubes = 0; e.gems = 0; e.dc = c;   /* キューブは全部その場に落とす(die() のジェム落としは使わない)。e.dc＝落とした数(マルチで他の端末へ知らせる) */
    for (let i = 0; i < c; i++) dropCube(e.x, e.z, 2.6, MPG.on && e.slot != null ? 'd' + e.slot + '_' + i : undefined);
    if (S.over || S.endT >= 0) return;
    if (e !== P0 && S.left === 2 && P0.alive) royale();      /* 残り2人になった！(自分が生きている時だけ) */
    if (e === P0) {
      S.rank = n;                                              /* 自分の順位はやられた時点で確定(観戦中も変わらない) */
      /* マルチ：まだ勝負がついていない(自分以外に2人以上いる)し、ほかの人間のプレイヤーも生きている → 観戦モード。
         それ以外(ソロ戦／相手が1人だけ＝その人の勝ち／人間が全滅)は、いままでどおり余韻のあとリザルトへ */
      if (S.left >= 2 && humanAlive(e) > 0) enterSpec();
      else S.endT = CFG.endDelay;
    }
    else if (S.spec.on) {                                      /* 観戦中：勝負がついた／人間が全滅したら終わり(順位は自分がやられた時のまま) */
      if (S.left <= 1 || humanAlive(e) === 0) S.endT = CFG.endDelay;
    }
    else if (S.left <= 1 && P0.alive) { S.endT = CFG.endDelay; S.rank = 1; }
  }
  /* マルチ：まだ生きている「人間のプレイヤー」の数(except は数えない)。ボットと、通信が切れて代わりにAIが動かしている人は数えない */
  function humanAlive(except) {
    if (!MPG.on || !MPG.cfg) return 0;
    const L = MPG.net && MPG.net.lobby;
    let n = 0;
    for (const u of U) {
      if (u.isBox || u.sow || !u.alive || u === except || u.slot == null) continue;
      const c = MPG.cfg[u.slot];
      if (!c || c.bot) continue;
      if (c.pid && L && L.players) { const pl = L.players[c.pid]; if (!pl || pl.lost) continue; }
      n++;
    }
    return n;
  }
  /* ---------- 観戦モード ---------- */
  function specLimit() {   /* 観戦カメラの動ける範囲＝ふだんのカメラの注視点が動ける範囲(マップ端で止まる) */
    const kp = Math.max(0, W / 2 + KCAM.mg - cam.aspect * Math.tan(cam.fov * Math.PI / 360) * KCAM.d);
    return { x0: W / 2 - kp, x1: W / 2 + kp, z0: KCAM.zm, z1: H - KCAM.zm };
  }
  function enterSpec() {
    const sp = S.spec, L = specLimit();
    sp.on = true; sp.x = clamp(P0.x, L.x0, L.x1); sp.z = clamp(P0.z, L.z0, L.z1);
    aim.on = 0; HOLD.on = 0;                                   /* 照準を消す(攻撃ボタンは隠れる) */
    const h = $('#hud'); if (h) h.classList.add('sdspec');
    if (S.ui) { S.ui.el.classList.add('spec'); S.ui.sr.textContent = S.rank + '位'; }
  }
  function leaveSpec() {
    S.spec.on = false;
    const h = $('#hud'); if (h) h.classList.remove('sdspec');
    if (S.ui) S.ui.el.classList.remove('spec');
  }
  function specMove(dt) {   /* 移動スティック(／WASD・矢印キー)でカメラを動かす */
    const sp = S.spec;
    let x = jv.x, z = jv.z;
    if (kb.a || kb.arrowleft) x -= 1;
    if (kb.d || kb.arrowright) x += 1;
    if (kb.w || kb.arrowup) z -= 1;
    if (kb.s || kb.arrowdown) z += 1;
    const l = hyp(x, z), L = specLimit();
    if (l > .12) { const k = Math.min(1, l) / l * CFG.specSpeed * dt; sp.x += x * k; sp.z += z * k; }
    sp.x = clamp(sp.x, L.x0, L.x1); sp.z = clamp(sp.z, L.z0, L.z1);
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
    /* マルチのソロBRは結果画面から同じルームへ戻す。通常のソロ戦だけホームへ戻る */
    const toRoom = !!(MPG.on && !MPG.dropped && window.MRUI && MRUI.canReturn && MRUI.canReturn());
    if (MPG.on) { if (toRoom) MPG.toLobby(); else MPG.leave(); }
    try { resetWorld(); } catch (e) { console.error(e); location.reload(); return; }
    RS.ph = 0; S.leaving = false;
    setPv(sel);
    if (toRoom) { try { MRUI.returnToRoom(); } catch (e) { console.error(e); setView('home'); } }
    else setView('home');
  }

  /* ===================================================================== 画面(HUD・結果) */
  const CUBE_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3 28 10v12L16 29 4 22V10z" fill="#3acd6b" stroke="#0b2a14" stroke-width="2.4" stroke-linejoin="round"/><path d="M16 3 28 10 16 17 4 10z" fill="#8ff0a8"/><path d="M16 17v12" stroke="#0b2a14" stroke-width="2"/><path d="M17.5 8l-4 5h3l-1.5 5 5-6.5h-3z" fill="#ffd62e" stroke="#a45e0a" stroke-width=".8" stroke-linejoin="round"/></svg>';
  function mkUI() {
    if (S.ui) return;
    const h = $('#hud'); if (!h) return;
    const d = document.createElement('div'); d.id = 'sdh';
    d.innerHTML = '<div id="sdp"><span class="tx">生存者：</span><b class="tx">10</b></div><div id="sdg"></div><div id="sdroy"><b>バトルロイヤル！</b></div><div id="sdsp"><b>👁 観戦中</b><span>あなたの順位：<i></i></span><small>移動スティックでカメラを動かせます</small></div>';
    h.appendChild(d);
    S.ui = { el: d, p: d.querySelector('#sdp b'), pw: d.querySelector('#sdp'), g: d.querySelector('#sdg'), sr: d.querySelector('#sdsp i'), lp: -1, lg: -1 };
    if (S.spec.on) { d.classList.add('spec'); S.ui.sr.textContent = S.rank + '位'; }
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
    const ing = P0.alive && inGas(P0.x, P0.z, 0) ? 1 : 0;
    if (U0.lg !== ing) { U0.lg = ing; U0.g.classList.toggle('on', !!ing); }
  }

  /* ===================================================================== バトルロイヤル！(残り2人) */
  /* 残り2人になった瞬間に「バトルロイヤル！」を一瞬出して royal.mp3 を鳴らす。
     royal.mp3 が鳴り終わったら、マップのテーマに関係なく BGM を panic.mp3 にする。
     (royal.mp3 / panic.mp3 は index.html と同じフォルダに置く。無ければ、その部分だけ何もしない) */
  function royale() {
    if (S.roy || S.over) return;
    S.roy = 1;
    const el = document.getElementById('sdroy');
    if (el) { el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }
    let dur = 2.4;                                        /* royal.mp3 が無い時の待ち時間(秒) */
    if (mpHas('royal')) {
      const b = (typeof mpBuf !== 'undefined') && mpBuf.royal;
      if (b && b.duration) dur = clamp(b.duration, 1.2, 8);
      if (mpHas('panic')) bgm(null);                      /* 今のBGMを止めて、royal を目立たせる */
      sfx('royal', 1);
    }
    S.royT = dur;
  }
  function royaleBgm() {
    if (S.over || !S.on || state !== 'play') return;
    if (mpHas('panic')) bgm('panic', .6);
  }

  /* ===================================================================== 試合の流れ */
  function resetState() {
    S.on = false; S.t = 0; S.roy = 0; S.royT = 0; S.left = CFG.players; S.over = false; S.endT = -1; S.rank = 0; S.p = 0; S.q = 0; S.w1 = 0; S.w2 = 0; S.rm = false; S.Z = zone(); S.res = null; S.leaving = false; S.cubeBump = 0;
    leaveSpec();
  }
  /* startGame() から：10人を作る(自分＋ボット9人。全員が別々のチーム＝全員が敵) */
  function units() {
    resetState();
    const spawns = MPG.on ? [...SDSP.keys()].slice(0, CFG.players) : shuffle([...SDSP.keys()]).slice(0, CFG.players);
    while (spawns.length < CFG.players) spawns.push(spawns[spawns.length % Math.max(1, SDSP.length)] || 0);
    if (MPG.on) MPG.makeUnits();
    else { const pool = shuffle([...CH.keys()].filter(i => i !== sel)); P0 = mkUnit(sel, 0, spawns[0], true); for (let k = 1; k < CFG.players; k++) { const ci = pool[(k - 1) % pool.length]; mkUnit(ci, k, spawns[k], false, botSkinMid(ci)); } }
    U.forEach((u, i) => {
      const f = freeCell(u.x, u.z);
      u.x = f.x; u.z = f.z; u.pk = { x: f.x, z: f.z }; u.root.position.set(f.x, 0, f.z);
      u.dir = Math.atan2(H / 2 - u.z, W / 2 - u.x);
      const slot = MPG.on ? u.slot : i;
      u.pn = slot === (MPG.on ? MPG.slot : 0) ? 'あなた' : (MPG.on && MPG.cfg[slot] && !MPG.cfg[slot].bot ? MPG.cfg[slot].name : 'ボット' + (slot + 1));
      u.cubes = 0; u.bhp = u.c.hp;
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
    if (S.spec.on) {
      specMove(dt);
      if (S.endT < 0 && (aliveUnits() <= 1 || humanAlive(null) === 0)) S.endT = CFG.endDelay;   /* 最後の1人が決まった／人間が全滅(切断でそうなった時も含む) */
    }
    if (S.royT > 0) { S.royT -= dt; if (S.royT <= 0) royaleBgm(); }   /* royal.mp3 が終わったら BGM を panic.mp3 に */
    if (S.endT >= 0) { S.endT -= dt; if (S.endT <= 0) { finish(S.rank || 1); return true; } }
    return false;
  }
  /* 試合が終わってホームに戻る時、全部片づける(resetWorld の先頭から) */
  function clear() {
    for (let i = U.length - 1; i >= 0; i--) if (U[i].isBox) U.splice(i, 1);
    for (const b of BOXES) { if (b.root.parent) b.root.parent.remove(b.root); b.hl.material.dispose(); b.htx.dispose(); b.hsp.material.dispose(); }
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
    spec: () => S.spec.on ? S.spec : null,
    /* マルチ：ほかの端末で箱が壊れた／キューブが拾われた知らせ(mp-game.js から) */
    netBreak(id) { const e = BOXES.find(b => b.id === id); if (e && e.alive && !S.over) breakBox(e, true); },
    netClaim(id) {
      for (const q of CUBES.slice()) if (q.id === id && !q.pend) { try { fx(q.x, 1, q.z, 0x7dff6a, 6); snd('gem', q.x, q.z); } catch (_) {} removeCube(q); }
    },
    state: S
  });
})();
