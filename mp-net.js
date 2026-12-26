/* ============================================================
   マルチプレイ通信層（Firebase Realtime Database）
   ------------------------------------------------------------
   DBの形（すべて gr/ の下。別ゲームのデータとは混ざらない）
     gr/open                         … いま入れるルームの目印 { room, ts }
     gr/rooms/{rid}/lobby            … { state:'lobby'|'playing', mode:'team'|'sd'|'du', jo, players:{pid:{slot,jo,name,nc,ch,lu,lm,rk,lr,ready,lost}}   rk=キャラのランク区分(0なし/1銅/2銀/3金)・lr=デュエル3体分の区分, game:{t0,cfg[6|10]} }   nc＝名前の色の番号(0〜11)
     gr/rooms/{rid}/st/{pid}         … その人が持っているユニットの状態（位置・HPなど。約16回/秒）
     gr/rooms/{rid}/ev/{push}        … みんなに配るイベント（攻撃・ジェム・やられ・終了）
     gr/rooms/{rid}/gm/{gemId}       … ジェムの取り合い判定（先にtransactionで取った人の勝ち）

   スロット：チーム戦は0〜2=A / 3〜5=B、ソロBRは0〜9の全員別陣営。空き枠はBOT。
    デュエル(mode:'du')：最大2人。スロットは 0=上(A) / 3=下(B) の2つだけ(上下に分かれて重ならない)。
      lu=その人の出す3体(キャラ番号を「,」でつないだ文字列・出る順) / lm=3体のスキン(「|」区切り)
      game.cfg は6つ(A側の3体 → B側の3体)。人間の側は3つとも同じ pid、空き側はBOT3体
   ============================================================ */
(function (root) {
  'use strict';
  const P = 'gr/';
  let MAXP = 6;
  let openPath = 'open';
  /* モードごとの最大人数と、募集の目印(gr/open*)の場所 */
  const maxOf = m => m === 'sd' ? 10 : m === 'du' ? 2 : 6;
  const pathOf = m => m === 'sd' ? 'open_sd' : m === 'du' ? 'open_du' : 'open';
  const START_DELAY = 1800;   // 「開始」から試合の頭までの猶予(ms)。全員の端末が準備する時間
  const STALE_MS = 15000;     // これ以上状態が来なければ「切断」とみなす(iPhoneは描画の作り直し等で数秒止まることがあるので長めに待つ)
  const FIRST_MS = 20000;     // まだ一度も状態が届いていない人(読み込み中・アプリが裏にいる等)には、もっと長く待つ

  function makeId() {
    return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  }

  function create(db, opts) {
    opts = opts || {};
    const N = {};
    const pid = opts.pid || makeId();
    const chCount = opts.chCount || 12;
    const ref = p => db.ref(P + p);
    let offset = 0, connected = true;
    try { db.ref('.info/serverTimeOffset').on('value', s => { offset = +s.val() || 0; }); } catch (e) {}
    let offSince = 0;      // 通信が切れ始めた時刻(0=つながっている)。数秒の瞬断では試合から抜けない
    try { db.ref('.info/connected').on('value', s => { const c = s.val() !== false; const was = connected; if (c && !connected) grace = performance.now() + 4000; connected = c; offSince = c ? 0 : (offSince || performance.now()); if (c && !was) setTimeout(() => { try { N.rejoin(); } catch (e) {} }, 300); }); } catch (e) {}
    /* iPhone：アプリが裏へ行って戻った時・ネットが戻った時にも、ルームに自分が残っているか確かめる */
    try {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => { try { N.rejoin(); } catch (e) {} }, 600); });
      addEventListener('online', () => setTimeout(() => { try { N.rejoin(); } catch (e) {} }, 600));
      addEventListener('pageshow', () => setTimeout(() => { try { N.rejoin(); } catch (e) {} }, 600));
    } catch (e) {}

    N.pid = pid;
    N.now = () => Date.now() + offset;
    N.rid = null;
    N.lobby = null;
    N.START_DELAY = START_DELAY;

    let lobbyRef = null, lobbyCb = null, lobbyListener = null;
    let gameRefs = null, staleTimer = null;
    const lastRecv = {};
    let lastAny = 0, gameT0 = 0, grace = 0, lastChk = 0;
    const seen = {};                      // その試合で、一度でも状態が届いた人
    let watching = false;                 // 切断判定をするか(結果画面では状態を送らないので止める)
    let reviveN = 0, reviveAt = 0;        // 「生きているのに切断扱い」を取り消した回数／次に判断してよい時刻
    let healing = false;
    let myRec = null;                     // ロビーで最後に見えた「自分のカード」(slot・jo・名前など)。通信の瞬断で消されても、これで元の場所へ戻る
    let rejoining = false, leaving = false, firstT = null;
    /* Firebase は undefined / NaN / Infinity が1つでも混ざると set()・push() が「その場で例外」を投げる。
       例外になると送信が止まり、相手の端末から「切断」と判定されて試合から外されるので、送る前に必ず0へ直す */
    const dbg = m => { try { console.warn(m); } catch (e) {} try { if (typeof DIAG !== 'undefined') DIAG.add(m); } catch (e) {} };     // 異常時だけ、画面左上の赤い文字にも出す(報告用)
    const scrub = v => {
      if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
      if (v === undefined) return 0;
      if (Array.isArray(v)) return v.map(scrub);
      if (v && typeof v === 'object') { const o = {}; for (const k in v) if (v[k] !== undefined) o[k] = scrub(v[k]); return o; }
      return v;
    };
    N.scrub = scrub;

    /* ---------- 小道具 ---------- */
    const keys = o => Object.keys(o || {});
    const live = ps => keys(ps).filter(k => !ps[k].lost);
    const leaderOf = ps => {                       // 先に入った人（lost除く）がリーダー兼ホスト
      let b = null;
      for (const k of live(ps)) if (b === null || ps[k].jo < ps[b].jo) b = k;
      return b;
    };
    N.leaderOf = leaderOf;
    function pickSlot(ps) {
      const used = new Set(keys(ps).map(k => ps[k].slot));
      if (MAXP === 2) { for (const s of [0, 3]) if (!used.has(s)) return s; return -1; }      // デュエル：上(0)と下(3)の2枠だけ
      const cnt = [0, 0];
      used.forEach(s => cnt[s < 3 ? 0 : 1]++);
      if (MAXP === 10) { for (let i = 0; i < 10; i++) if (!used.has(i)) return i; return -1; }
      const team = cnt[1] < cnt[0] ? 1 : 0;        // 人が少ないチームから埋める（同数ならA）
      for (const t of [team, 1 - team]) for (let i = 0; i < 3; i++) if (!used.has(t * 3 + i)) return t * 3 + i;
      return -1;
    }
    function buildCfg(ps) {
      const cfg = [];
      let bn = 0;
      /* バトロワ(10人)以外：ボットは人間プレイヤーともほかのボットとも別のキャラにする */
      const uniq = true;   /* バトロワ含め、BOTは人間ともBOT同士とも被らない */
      const taken = new Set();
      if (uniq) for (let s = 0; s < MAXP; s++) {
        const k = keys(ps).find(q => ps[q].slot === s && !ps[q].lost);
        if (k) taken.add(ps[k].ch | 0);
      }
      const pool = [];
      if (uniq) {
        for (let i = 0; i < chCount; i++) if (!taken.has(i)) pool.push(i);
        for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      }
      /* ソロバトロワ(10人)：開始位置(sp=0〜9)をシャッフルして割り当てる。座席(slot)と開始位置を切り離し、
         BOTも含め全員被らない。cfg で全端末に配られるので全員の画面で同じ開始位置になる */
      const sps = MAXP === 10 ? Array.from({ length: 10 }, (_, i) => i) : null;
      if (sps) for (let i = sps.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [sps[i], sps[j]] = [sps[j], sps[i]]; }
      for (let s = 0; s < MAXP; s++) {
        const k = keys(ps).find(q => ps[q].slot === s && !ps[q].lost);
        if (k) cfg.push({ pid: k, name: ps[k].name, ch: ps[k].ch, nc: ps[k].nc | 0, sm: ps[k].sm || '', rk: Math.max(0, Math.min(3, ps[k].rk | 0)), ...(sps ? { sp: sps[s] } : {}) });   /* rk=ランク区分(旧バージョン相手は0=黒枠) */
        else {
          const ch = (uniq && pool.length) ? pool.pop() : Math.floor(Math.random() * chCount);
          /* BOTのスキン: スキンがあるキャラは8%で通常と違うランダムなスキン。cfgのsmで全端末に同期される */
          let sm = '';
          try {
            const a = (typeof GSK === 'object' && GSK && Array.isArray(GSK[ch])) ? GSK[ch].filter(x => x && x.m != null && x.m !== '' && typeof GOD === 'object' && GOD && GOD[x.m]) : [];
            if (a.length && Math.random() < .08) sm = String(a[Math.floor(Math.random() * a.length)].m);
          } catch (e) {}
          cfg.push({ bot: 1, name: 'ボット' + (++bn), ch, sm, ...(sps ? { sp: sps[s] } : {}) });
        }
      }
      return cfg;
    }
    /* デュエル：人が出す3体の並び(lu)を、いくつ目も重ならない0〜chCount-1のキャラ番号3つに直す。おかしければ ch から作る */
    function luOf(p) {
      const a = String(p.lu || '').split(',').map(x => parseInt(x, 10));
      if (a.length === 3 && a.every(v => Number.isInteger(v) && v >= 0 && v < chCount) && new Set(a).size === 3) return a;
      const o = [Math.max(0, Math.min(chCount - 1, p.ch | 0))];
      for (let i = 0; o.length < 3 && i < chCount; i++) if (!o.includes(i)) o.push(i);
      return o;
    }
    /* デュエルの cfg：A側の3体 → B側の3体の合計6つ。人のいる側は3つとも同じ pid(持ち主は同じ人)。空き側はBOTがランダムの3体(重ならない) */
    function buildCfgDu(ps) {
      const cfg = [];
      [0, 3].forEach((slot, t) => {
        const k = keys(ps).find(q => ps[q].slot === slot && !ps[q].lost);
        if (k) {
          const p = ps[k], lu = luOf(p), sms = String(p.lm || '').split('|'), lrs = String(p.lr || '').split(',');
          for (let i = 0; i < 3; i++) cfg.push({ pid: k, name: p.name, ch: lu[i], nc: p.nc | 0, sm: sms[i] || '', rk: Math.max(0, Math.min(3, parseInt(lrs[i], 10) || 0)) });   /* 3体それぞれのランク区分 */
        } else {
          const pool = [];
          for (let i = 0; i < chCount; i++) pool.push(i);
          for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
          pool.slice(0, 3).forEach(ch => {
            let sm = '';
            try {
              const a = (typeof GSK === 'object' && GSK && Array.isArray(GSK[ch])) ? GSK[ch].filter(x => x && x.m != null && x.m !== '' && typeof GOD === 'object' && GOD && GOD[x.m]) : [];
              if (a.length && Math.random() < .08) sm = String(a[Math.floor(Math.random() * a.length)].m);
            } catch (e) {}
            cfg.push({ bot: 1, name: 'ボット', ch, sm });
          });
        }
      });
      return cfg;
    }
    function derive(v) {
      const ps = v.players || {};
      return { state: v.state, players: ps, leader: leaderOf(ps), game: v.game || null, map: v.map || null, mode: v.mode || 'team', me: pid };
    }
    function freshLobby(profile) {
      const o = { state: 'lobby', jo: 0, ts: N.now(), players: {}, mode: profile.mode || 'team' };
      if (profile.map) o.map = profile.map;          // ルームのマップ(リーダーが左下のボタンで変えられる)
      o.players[pid] = { slot: 0, jo: 0, name: profile.name, nc: profile.nc | 0, ch: profile.ch, sm: profile.sm || '', lu: profile.lu || '', lm: profile.lm || '', rk: Math.max(0, Math.min(3, profile.rk | 0)), lr: profile.lr || '', ready: false };
      return o;
    }
    const newRoomId = () => 'r' + Date.now().toString(36) + makeId();

    /* ---------- 1. ランダムマッチ（入れるルームがあれば入る／なければ作る） ---------- */
    async function tryJoin(rid, profile) {
      const lr = ref('rooms/' + rid + '/lobby');
      const warm = lr.on('value', () => {});
      try {
        await lr.once('value');
        for (let i = 0; i < 4; i++) {
          const res = await lr.transaction(cur => {
            if (!cur || cur.state !== 'lobby' || !cur.players || (cur.mode || 'team') !== (profile.mode || 'team')) return;
            const ps = cur.players;
            /* 切断扱い(lost)のカードが残っていると定員・枠を塞ぎ、戻ってきた人が入れず別部屋になる。
               ロビーへの入室時にlostカードを掃除する(本人がまだつながっていれば、向こうの再接続で元の場所へ戻る) */
            for (const k of keys(ps)) if (k !== pid && ps[k].lost) delete ps[k];
            if (!ps[pid] && live(ps).length >= MAXP) return;
            const slot = ps[pid] ? ps[pid].slot : pickSlot(ps);
            if (slot < 0) return;
            cur.jo = (cur.jo || 0) + 1;
            ps[pid] = { slot, jo: cur.jo, name: profile.name, nc: profile.nc | 0, ch: profile.ch, sm: profile.sm || '', lu: profile.lu || '', lm: profile.lm || '', rk: Math.max(0, Math.min(3, profile.rk | 0)), lr: profile.lr || '', ready: false };
            return cur;
          }, undefined, false);
          if (res.committed) return 'ok';
          const now = (await lr.once('value')).val();
          if (!now || !now.players || !keys(now.players).length) return 'dead';     // 誰もいない＝本当に死んだルーム
          if (now.state !== 'lobby') return 'started';
          if ((now.mode || 'team') !== (profile.mode || 'team')) return 'full';                              // 試合中（消してはいけない）
          if (live(now.players).length >= MAXP) return 'full';
          // それ以外（取り合いに負けた等）は少し待ってもう一度
          await new Promise(r => setTimeout(r, 60 + Math.random() * 120));
        }
        return 'full';
      } finally {
        try { lr.off('value', warm); } catch (e) {}
      }
    }

    N.joinRandom = async function (profile, cb) {
      await N.leave(true);
      MAXP = maxOf(profile.mode);
      openPath = pathOf(profile.mode);
      const deadline = Date.now() + 15000;
      while (Date.now() < deadline) {
        const op = (await ref(openPath).once('value')).val();
        if (op && op.room) {
          const r = await tryJoin(op.room, profile);
          if (r === 'ok') return attach(op.room, cb);
          dbg('[MP] 既存ルームに入れず: ' + r + ' (' + op.room + ')');
          if (r === 'dead') ref('rooms/' + op.room).remove().catch(() => {});
          await ref(openPath).transaction(c => (c && c.room === op.room) ? null : c, undefined, false);   // 閉じたルームの目印を外す
          continue;
        }
        const rid = newRoomId();
        await ref('rooms/' + rid + '/lobby').set(freshLobby(profile));
        const res = await ref(openPath).transaction(c => (c && c.room) ? undefined : { room: rid, ts: N.now() }, undefined, false);
        if (res.committed) return attach(rid, cb);
        await ref('rooms/' + rid).remove();       // 先に別の人が作っていた → そっちに入り直す
      }
      throw new Error('timeout');
    };

    function attach(rid, cb) {
      N.rid = rid;
      lobbyRef = ref('rooms/' + rid + '/lobby');
      lobbyCb = cb || null;
      leaving = false;
      try { lobbyRef.child('players/' + pid).onDisconnect().remove(); } catch (e) {}
      startHeal();
      let first = true;
      clearTimeout(firstT);
      firstT = setTimeout(() => { if (first && !leaving && N.rid === rid) { dbg('[MP] ルームの情報が届きません: ' + rid); N.lobby = null; if (lobbyCb) lobbyCb(null); } }, 10000);
      lobbyListener = lobbyRef.on('value', s => {
        const v = s.val();
        if (!v || !v.players || !v.players[pid]) {
          if (first) return;                       // 入った直後の一瞬は無視
          /* 通信が一瞬切れると、サーバーが「切断した人」として自分のカードを消す。つながり直したら、すぐ元の場所へ戻る。
             戻れた時はロビーの更新がもう一度届くので、ここでは何も知らせない(試合から外れない) */
          if (v && v.players && !leaving && myRec) {
            N.rejoin().then(ok => { if (!ok && !leaving && N.rid === rid) { N.lobby = null; if (lobbyCb) lobbyCb(null); } });
            return;
          }
          N.lobby = null;
          if (lobbyCb) lobbyCb(null);
          return;
        }
        first = false; clearTimeout(firstT);
        try { const m = JSON.parse(JSON.stringify(v.players[pid])); delete m.lost; m.ready = false; myRec = m; } catch (e) {}
        /* マップ変更でモードが切り替わった場合、参加者全員の上限・待機ルームを同期する */
        MAXP = maxOf(v.mode);
        openPath = pathOf(v.mode);
        /* 切断扱いが取り消された人は、「最後に状態が届いた時刻」をいまに戻す(すぐ再判定されないように) */
        const prevPs = N.lobby && N.lobby.players;
        if (prevPs) for (const k of keys(v.players)) if (prevPs[k] && prevPs[k].lost && !v.players[k].lost) lastRecv[k] = performance.now();
        N.lobby = derive(v);
        if (N.lobby.state === 'playing' && N.lobby.game) gameT0 = N.lobby.game.t0;
        /* ロビーにいる(＝ちゃんと動いている)のに切断扱いのままなら、自分で取り消す。前の試合の結果画面で付けられた印が次の試合に残るのを防ぐ */
        if (v.state === 'lobby' && v.players[pid].lost && !healing) {
          healing = true;
          Promise.resolve(lobbyTx(cur => {
            if (cur.state !== 'lobby') return;
            const me = cur.players[pid];
            if (!me.lost) return;
            delete me.lost;
            return cur;
          })).catch(() => {}).then(() => { healing = false; });
        }
        if (lobbyCb) lobbyCb(N.lobby);
      });
      return rid;
    }

    /* ---------- 2. ルーム内の操作 ---------- */
    function lobbyTx(fn) {
      if (!lobbyRef) return Promise.resolve({ committed: false });
      return lobbyRef.transaction(cur => {
        if (!cur || !cur.players || !cur.players[pid]) return;
        return fn(cur);
      }, undefined, false);
    }
    /* ---------- 募集の見張り(リーダーだけ) ----------
       「入れるルーム」の目印(gr/open)が消えたり、別の部屋を指したりすると、あとから来た人は既存の部屋に入れず、新しい部屋を作ってしまう
       (1人ずつ別々の部屋に分かれる)。それを自動で直す:
        ・目印が無い → 自分の部屋を目印にする
        ・目印が「あとに作られた部屋」を指している → 自分の部屋(古い方)へ付け替える
        ・目印が「先に作られた部屋」を指していて、自分が1人きり → その部屋へ合流する(あとから作られた方が移る) */
    let healTimer = null, migrating = false;
    function stopHeal() { clearInterval(healTimer); healTimer = null; }
    function startHeal() { stopHeal(); healTimer = setInterval(() => { heal().catch(() => {}); }, 2500); }
    async function heal() {
      const L = N.lobby, rid = N.rid;
      if (!L || !rid || !lobbyRef || leaving || migrating || rejoining) return;
      if (L.state !== 'lobby' || L.leader !== pid) return;
      const mx = maxOf(L.mode), path = pathOf(L.mode);
      const liveN = live(L.players).length;
      if (liveN >= mx) return;                                   // 満員なら募集しない
      const mk = (await ref(path).once('value')).val();
      if (leaving || migrating || N.rid !== rid) return;
      if (!mk || !mk.room) {
        const r = await ref(path).transaction(c => (c && c.room) ? undefined : { room: rid, ts: N.now() }, undefined, false);
        if (r.committed) dbg('[MP] 募集の目印が無かったので付け直しました');
        return;
      }
      if (mk.room === rid) return;
      if (mk.room > rid) {                                       // 目印が「あとに作られた部屋」を指している → 古い自分の部屋へ付け替える
        const r = await ref(path).transaction(c => (c && c.room === mk.room) ? { room: rid, ts: N.now() } : undefined, undefined, false);
        if (r.committed) dbg('[MP] 募集の目印を、先に作った部屋へ付け替えました');
        return;
      }
      if (liveN === 1) await migrate(mk.room, path);             // 目印が「先に作られた部屋」→ 1人きりの自分が合流する
    }
    async function migrate(target, path) {
      if (migrating || !myRec || !N.lobby) return;
      migrating = true;
      const oldRid = N.rid, oldLr = lobbyRef, oldLis = lobbyListener, cb = lobbyCb, mode = N.lobby.mode || 'team';
      try {
        const r = await tryJoin(target, { name: myRec.name, nc: myRec.nc, ch: myRec.ch, sm: myRec.sm || '', lu: myRec.lu || '', lm: myRec.lm || '', rk: myRec.rk | 0, lr: myRec.lr || '', mode });
        if (r !== 'ok') {
          dbg('[MP] 合流できず: ' + r + ' (' + target + ')');
          if (r === 'dead' || r === 'started' || r === 'full') await ref(path).transaction(c => (c && c.room === target) ? { room: oldRid, ts: N.now() } : c, undefined, false);
          return;
        }
        if (leaving || N.rid !== oldRid) {                       // 合流している間に自分から抜けた → 合流先に自分を残さない
          try {
            await ref('rooms/' + target + '/lobby').transaction(cur => {
              if (!cur || !cur.players || !cur.players[pid]) return;
              delete cur.players[pid];
              if (!keys(cur.players).length) return null;
              return cur;
            }, undefined, false);
          } catch (e) {}
          return;
        }
        dbg('[MP] 別々の部屋になっていたので、先に作られた部屋へ合流しました');
        stopHeal();
        leaving = true;                                          // 古い部屋の監視が「消えた」と騒がないようにする
        try { oldLr.off('value', oldLis); } catch (e) {}
        try { oldLr.child('players/' + pid).onDisconnect().cancel(); } catch (e) {}
        try {
          const res = await oldLr.transaction(cur => {
            if (!cur || !cur.players) return;
            delete cur.players[pid];
            if (!keys(cur.players).length) return null;
            return cur;
          }, undefined, false);
          const after = res.snapshot ? res.snapshot.val() : null;
          if (res.committed && (!after || !after.players)) {
            ref('rooms/' + oldRid).remove().catch(() => {});
            ref(path).transaction(c => (c && c.room === oldRid) ? null : c, undefined, false).catch(() => {});
          }
        } catch (e) {}
        myRec = null;
        attach(target, cb);                                      // 合流先の部屋を監視(画面にはこの部屋のロビーが届く)
      } finally { migrating = false; }
    }
    /* 通信の瞬断などでルームから自分のカードが消えていたら、元の場所(同じ試合・同じ枠)へ戻る。true＝いる/戻れた */
    let rejoinP = null;
    N.rejoin = function () {
      if (!lobbyRef || !N.rid || leaving) return Promise.resolve(false);
      const lr = lobbyRef, rid = N.rid;
      try { lr.child('players/' + pid).onDisconnect().remove(); } catch (e) {}     // 切断時の自動削除は1回使うと消えるので張り直す
      if (!myRec) return Promise.resolve(false);
      if (rejoinP) return rejoinP;      // すでに確認中なら、その結果を待つ(別々に走らせて「結果を誰も受け取らない」状態を作らない)
      rejoining = true;
      let back = false;
      rejoinP = Promise.resolve(lr.transaction(cur => {
        back = false;
        if (leaving || lobbyRef !== lr) return;                // 確認している間に自分から抜けた → 戻さない
        if (!cur || !cur.players) return;                      // ルームごと無くなっている
        if (cur.players[pid]) return;                          // ちゃんといる(何もしない)
        const rec = Object.assign({}, myRec);
        if (cur.state === 'playing' && cur.game && cur.game.cfg) {
          const si = cur.game.cfg.findIndex(e => e && e.pid === pid);
          if (si < 0) return;                                  // この試合の参加者ではない
          rec.slot = si;
        } else {
          for (const k of keys(cur.players)) if (k !== pid && cur.players[k].lost) delete cur.players[k];
          if (live(cur.players).length >= MAXP) return;
          const used = new Set(keys(cur.players).map(k => cur.players[k].slot));
          if (used.has(rec.slot)) { rec.slot = pickSlot(cur.players); if (rec.slot < 0) return; }
        }
        delete rec.lost;
        cur.players[pid] = rec;
        back = true;
        return cur;
      }, undefined, false)).then(res => {
        if (res && res.committed && back) { try { console.warn('[MP] 通信が戻ったので、ルームへ戻りました'); } catch (e) {} }
        let ok = false;
        try { const v = res && res.snapshot && res.snapshot.val(); ok = !!(v && v.players && v.players[pid]); } catch (e) {}
        return ok;
      }).catch(() => false).then(ok => {
        rejoining = false; rejoinP = null;
        if (ok && lobbyRef === lr && N.rid === rid) { try { lr.child('players/' + pid).onDisconnect().remove(); } catch (e) {} }
        return ok;
      });
      return rejoinP;
    };
    // 空き枠(BOT)をタップ → 移動／人のいる枠をタップ → 場所を交代
    N.moveTo = slot => lobbyTx(cur => {
      if (cur.state !== 'lobby') return;
      const ps = cur.players, me = ps[pid];
      const okSlot = cur.mode === 'du' ? (slot === 0 || slot === 3) : (slot >= 0 && slot < MAXP);      // デュエルは上(0)と下(3)だけ
      if (!okSlot || me.slot === slot) return;
      const other = keys(ps).find(k => ps[k].slot === slot);
      if (other) ps[other].slot = me.slot;
      me.slot = slot;
      return cur;
    });
    N.setReady = b => lobbyTx(cur => {
      if (cur.state !== 'lobby') return;
      cur.players[pid].ready = !!b;
      return cur;
    });
    N.setProfile = p => lobbyTx(cur => {
      if (cur.state !== 'lobby') return;
      if (p.name != null) cur.players[pid].name = p.name;
      if (p.nc != null) cur.players[pid].nc = p.nc | 0;
      if (p.ch != null) cur.players[pid].ch = p.ch;
      if (p.sm != null) cur.players[pid].sm = String(p.sm);          // スキンのモデルID(通常スキンは空文字)
      if (p.lu != null) cur.players[pid].lu = String(p.lu);          // デュエル：出す3体(キャラ番号を , でつないだもの)
      if (p.lm != null) cur.players[pid].lm = String(p.lm);          // デュエル：3体のスキン( | 区切り)
      if (p.rk != null) cur.players[pid].rk = Math.max(0, Math.min(3, p.rk | 0));   // ランク区分(0なし/1銅/2銀/3金)
      if (p.lr != null) cur.players[pid].lr = String(p.lr);          // デュエル：3体のランク区分( , 区切り)
      return cur;
    });
    // リーダーだけ：ルームのマップを変える(全員の端末に配られ、各自そのマップの画面へ移る)。変えたら全員の「準備完了」は外れる
    N.setMap = async id => {
      if (!/^[\w-]+$/.test(id || '')) return 'fail';
      const selected = (root.MAPS || []).find(m => m && m.id === id);
      const nextMode = selected && selected.mode === 'sd' ? 'sd' : selected && selected.mode === 'du' ? 'du' : 'team';
      const nextMax = maxOf(nextMode);
      const oldPath = openPath;
      const roomId = N.rid;
      let reason = 'fail';
      const res = await lobbyTx(cur => {
        if (cur.state !== 'lobby' || leaderOf(cur.players) !== pid) return;
        if (cur.map === id && (cur.mode || 'team') === nextMode) { reason = 'same'; return; }
        for (const k of keys(cur.players)) if (k !== pid && cur.players[k].lost) delete cur.players[k];
        const ids = keys(cur.players).filter(k => !cur.players[k].lost).sort((a, b) => (cur.players[a].jo || 0) - (cur.players[b].jo || 0));
        if (ids.length > nextMax) { reason = 'too_many'; return; }
        cur.mode = nextMode;
        cur.map = id;
        /* モード間で枠数が変わるため、参加者を入室順に並べ直す。チーム戦は3対3になる */
        ids.forEach((k, i) => { cur.players[k].slot = nextMode === 'du' ? i * 3 : i; });      // デュエルは上(0)と下(3)
        keys(cur.players).forEach(k => { cur.players[k].ready = false; });
        reason = 'ok';
        return cur;
      });
      if (!res.committed) return reason;
      MAXP = nextMax;
      openPath = pathOf(nextMode);
      /* 旧モードの募集札を外し、新モードの部屋として募集し直す */
      try {
        await ref(oldPath).transaction(c => (c && c.room === N.rid) ? null : c, undefined, false);
        if (roomId) {
          const current = (await ref('rooms/' + roomId + '/lobby').once('value')).val();
          if (current && current.state === 'lobby' && keys(current.players).length < MAXP) {
            await ref(openPath).transaction(c => (c && c.room) ? undefined : { room: roomId, ts: N.now() }, undefined, false);
          }
        }
      } catch (e) { console.warn('[MP] room queue update failed', e); }
      return 'ok';
    };
    // リーダー(ホスト)だけ：リーダーの権限を、ルームにいる別の人へ譲る。
    //  リーダー＝入室順(jo)が一番早い人、という決まりなので、譲る相手と jo を入れ替えるだけで全員の端末で同時に切り替わる。
    //  譲ったあとは、元リーダーは「準備完了」を押す側になる。待機中(ロビー)だけ使える
    N.transferLeader = async target => {
      let reason = 'fail';
      const res = await lobbyTx(cur => {
        if (cur.state !== 'lobby') { reason = 'playing'; return; }
        const ps = cur.players;
        if (leaderOf(ps) !== pid) { reason = 'leader'; return; }
        if (!target || target === pid || !ps[target] || ps[target].lost) { reason = 'target'; return; }
        const j = ps[pid].jo || 0;
        ps[pid].jo = ps[target].jo || 0;
        ps[target].jo = j;
        if (ps[pid].jo === ps[target].jo) ps[pid].jo = ps[target].jo + 1;     // 念のため(同じ値だと誰がリーダーか決まらない)
        ps[pid].ready = false;
        ps[target].ready = false;
        reason = 'ok';
        return cur;
      });
      return res.committed ? 'ok' : reason;
    };
    // 別のマップの画面(別の iframe / 再読み込み後のページ)へルームを引き継ぐ：DBは触らず、この端末の監視だけやめる
    N.detach = function () {
      const rid = N.rid, lr = lobbyRef, lis = lobbyListener;
      leaving = true; myRec = null; stopHeal(); clearTimeout(firstT);
      clearInterval(staleTimer); staleTimer = null;
      if (gameRefs) { try { gameRefs.st.off(); gameRefs.ev.off(); gameRefs.gm.off(); gameRefs.wl.off(); } catch (e) {} gameRefs = null; }
      N.rid = null; N.lobby = null; lobbyRef = null; lobbyCb = null; lobbyListener = null;
      if (lr) {
        try { lr.child('players/' + pid).onDisconnect().cancel(); } catch (e) {}
        try { lr.off('value', lis); } catch (e) {}
      }
      return rid ? { rid, pid } : null;
    };
    N.attach = attach;     // 引き継ぐ側：N.attach(rid, onLobby)
    // リーダーだけ。リーダー以外の全員が「準備完了」のときに開始できる
    N.start = async function () {
      let msg = 'fail';
      // 前の試合のイベント・状態・ジェムの取り合いが残っていると次の試合で再生されてしまうので、開始できる状態なら先に掃除する
      const L0 = N.lobby;
      if (N.rid && L0 && L0.state === 'lobby' && L0.players && live(L0.players).every(k => k === pid || L0.players[k].ready)) {
        const base = 'rooms/' + N.rid;
        try { await Promise.all([ref(base + '/st').remove(), ref(base + '/ev').remove(), ref(base + '/gm').remove(), ref(base + '/wl').remove()]); } catch (e) {}
      }
      const res = await lobbyTx(cur => {
        if (cur.state !== 'lobby') { msg = 'started'; return; }
        const ps = cur.players;
        if (leaderOf(ps) !== pid) { msg = 'leader'; return; }
        for (const k of live(ps)) if (k !== pid && !ps[k].ready) { msg = 'notready'; return; }
        cur.state = 'playing';
        cur.game = { t0: N.now() + START_DELAY, cfg: cur.mode === 'du' ? buildCfgDu(ps) : buildCfg(ps) };
        return cur;
      });
      if (!res.committed) return msg;
      ref(openPath).transaction(c => (c && c.room === N.rid) ? null : c, undefined, false).catch(() => {});
      return 'ok';
    };

    /* ---------- 3. 試合中の通信 ---------- */
    // h: { onState(pid, obj), onEvent(ev), onClaim(gemId, slot) }
    N.openGame = function (h) {
      const base = 'rooms/' + N.rid;
      /* 万一 openGame が二重に呼ばれても、前の監視(タイマー・リスナー)を残さない */
      clearInterval(staleTimer); staleTimer = null;
      if (gameRefs) { try { gameRefs.st.off(); gameRefs.ev.off(); gameRefs.gm.off(); gameRefs.wl.off(); } catch (e) {} }
      for (const k in seen) delete seen[k];
      watching = true; reviveN = 0; reviveAt = 0;
      gameRefs = { st: ref(base + '/st'), ev: ref(base + '/ev'), gm: ref(base + '/gm'), wl: ref(base + '/wl') };
      const onSt = s => {
        if (s.key === pid) return;
        const now = performance.now();
        lastRecv[s.key] = now; lastAny = now; seen[s.key] = true;
        try { h.onState(s.key, s.val()); } catch (e) { console.error(e); }
      };
      gameRefs.st.on('child_added', onSt);
      gameRefs.st.on('child_changed', onSt);
      gameRefs.ev.on('child_added', s => {
        const v = s.val();
        if (!v || v.f === pid) return;
        lastAny = performance.now();
        try { h.onEvent(v); } catch (e) { console.error(e); }
      });
      gameRefs.gm.on('child_added', s => { try { h.onClaim(s.key, s.val()); } catch (e) { console.error(e); } });
      /* 壊れた壁の一覧(各自が「いま壊れていると知っているマス」を丸ごと書く)。1回きりの知らせ(ev)が取りこぼされても、最新の一覧は必ず届くので、あとから追いつける */
      const onWl = s => { if (s.key === pid || !h.onWalls) return; try { h.onWalls(s.key, s.val()); } catch (e) { console.error(e); } };
      gameRefs.wl.on('child_added', onWl);
      gameRefs.wl.on('child_changed', onWl);
      const t = performance.now();
      keys(N.lobby && N.lobby.players).forEach(k => { lastRecv[k] = t; });
      lastAny = t;
      // 状態が途切れた人を「切断」にする（誰が見ても同じ結果になるようDBに書く）
      lastChk = performance.now();
      staleTimer = setInterval(() => {
        const L = N.lobby;
        const now = performance.now();
        const gap = now - lastChk; lastChk = now;
        if (!watching || !L || !connected || now < grace) return;
        if (gap > 2500) { grace = now + 4000; return; }       // 自分の端末が止まっていた直後は判定しない（相手が悪いとは限らない）
        for (const k of live(L.players)) {
          if (k === pid) continue;
          const gapMs = now - (lastRecv[k] || t);
          if (gapMs > (seen[k] ? STALE_MS : FIRST_MS)) N.markLost(k, gapMs, !!seen[k]);
        }
      }, 1000);
    };
    N.markLost = (k, gapMs, wasSeen) => {
      if (!lobbyRef) return;
      try { console.warn('[MP] 切断扱いにします:', k, Math.round(gapMs || 0) + 'ms 状態が届かない', wasSeen ? '' : '(開始後ずっと一度も届いていない)'); } catch (e) {}
      lobbyRef.child('players/' + k).transaction(c => { if (!c || c.lost) return; c.lost = 1; return c; }, undefined, false).catch(() => {});
    };
    // 試合が終わった(結果画面)あとは、みんな状態を送らなくなる。そのまま監視を続けると全員が全員を「切断」にしてしまうので止める
    N.pauseWatch = () => { watching = false; };
    // 自分が「切断」にされたが、実際にはつながっている(読み込みが遅い・アプリが裏にいた等)とき、その印を取り消してもらう。true＝申請中/申請した
    N.revive = () => {
      const now = performance.now();
      if (now < reviveAt) return true;
      if (!lobbyRef) return false;
      /* 通信が一時的に切れているだけなら、40秒までは待つ(つながり直したら取り消せる)。本当に切れたままの時だけ抜ける */
      if (!connected) return !!offSince && now - offSince < 40000;
      if (reviveN >= 60) return false;      // 取り消しの回数に実質上限はつけない(iPhoneのフリーズで何度か誤判定されても試合を続ける)
      reviveN++; reviveAt = now + 2500;
      try { console.warn('[MP] 切断扱いにされましたが、つながっているので取り消します (' + reviveN + '回目)'); } catch (e) {}
      Promise.resolve(lobbyRef.child('players/' + pid).transaction(c => { if (!c || !c.lost) return; delete c.lost; return c; }, undefined, false)).catch(() => {});
      return true;
    };
    N.sendState = obj => { if (gameRefs) { try { const r = gameRefs.st.child(pid).set(scrub(obj)); if (r && r.catch) r.catch(() => {}); } catch (e) { console.error('[MP] sendState', e); } } };
    N.sendWalls = str => { if (gameRefs) { try { const r = gameRefs.wl.child(pid).set(str); if (r && r.catch) r.catch(() => {}); } catch (e) { console.error('[MP] sendWalls', e); } } };
    N.sendEvent = obj => {
      if (!gameRefs) return;
      try {
        const r = gameRefs.ev.push(scrub(Object.assign({ f: pid, ts: N.now() }, obj)));
        if (r && r.catch) r.catch(() => {});
      } catch (e) { console.error('[MP] sendEvent', e); }
    };
    // ジェムの取り合い：先にDBへ書けた人の勝ち（結果は Promise<boolean>）
    N.claimGem = (id, slot) => {
      if (!gameRefs) return Promise.resolve(true);
      return gameRefs.gm.child(id).transaction(c => (c != null) ? undefined : slot, undefined, false)
        .then(r => !!r.committed).catch(() => true);
    };
    N.gameT0 = () => gameT0;

    /* ---------- 3.5 試合が終わったあと：ルームを抜けずにロビーへ戻る ----------
       最初に戻った人が state を 'lobby' に戻す(全員の「準備完了」は外れる)。まだ結果画面にいる人はそのまま待たれる。
       ルームには残るので、また同じメンバーで「開始」できる */
    N.backToLobby = async function () {
      clearInterval(staleTimer); staleTimer = null; watching = false;
      const base = 'rooms/' + N.rid;
      if (gameRefs) {
        try { gameRefs.st.child(pid).remove(); } catch (e) {}
        try { gameRefs.st.off(); gameRefs.ev.off(); gameRefs.gm.off(); gameRefs.wl.off(); } catch (e) {}
        gameRefs = null;
      }
      if (!N.rid || !lobbyRef) return false;
      const myT0 = gameT0;
      let did = false;
      const res = await lobbyTx(cur => {
        did = false;
        const me = cur.players[pid];
        delete me.lost; me.ready = false;
        if (cur.state === 'playing' && cur.game && cur.game.t0 === myT0) {
          cur.state = 'lobby'; delete cur.game; did = true;
          keys(cur.players).forEach(k => { cur.players[k].ready = false; });
        }
        return cur;
      });
      if (res.committed && did) {
        ref(base + '/ev').remove().catch(() => {});
        ref(base + '/gm').remove().catch(() => {});
        ref(base + '/wl').remove().catch(() => {});
        // 試合中は外してあった「入れるルーム」の目印を戻す(空きがあれば、また誰かが入ってこられる)
        const after = res.snapshot ? res.snapshot.val() : null;
        if (after && after.players && live(after.players).length < MAXP) {
          ref(openPath).transaction(c => (c && c.room) ? undefined : { room: N.rid, ts: N.now() }, undefined, false).catch(() => {});
        }
      }
      return !!res.committed;
    };

    /* ---------- 4. 退出 ---------- */
    N.leave = async function (silent) {
      leaving = true; myRec = null; stopHeal(); clearTimeout(firstT);
      clearInterval(staleTimer); staleTimer = null; watching = false;
      if (gameRefs) {
        try { gameRefs.st.off(); gameRefs.ev.off(); gameRefs.gm.off(); gameRefs.wl.off(); } catch (e) {}
        gameRefs = null;
      }
      const rid = N.rid, lr = lobbyRef, lis = lobbyListener;
      N.rid = null; N.lobby = null; lobbyRef = null; lobbyCb = null; lobbyListener = null;
      if (!rid || !lr) return;
      try { lr.child('players/' + pid).onDisconnect().cancel(); } catch (e) {}
      try {
        // リスナーを付けたまま実行する（キャッシュが空だとtransactionが誤って中断されるため）
        const res = await lr.transaction(cur => {
          if (!cur || !cur.players) return;
          delete cur.players[pid];
          if (!keys(cur.players).length) return null;     // 最後の1人が抜けたらルームごと消す
          return cur;
        }, undefined, false);
        const after = res.snapshot ? res.snapshot.val() : null;
        if (res.committed && (!after || !after.players)) {
          ref('rooms/' + rid).remove().catch(() => {});
          ref(openPath).transaction(c => (c && c.room === rid) ? null : c, undefined, false).catch(() => {});
        }
      } catch (e) {}
      try { lr.off('value', lis); } catch (e) {}
    };

    return N;
  }

  const api = { create, MAXP, START_DELAY, STALE_MS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MPNet = api;
})(typeof window !== 'undefined' ? window : globalThis);
