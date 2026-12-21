/* MiSans を先に読み込む（3D内の名前表示など canvas 文字にも使うため） */
try{document.fonts&&document.fonts.load('700 24px MiSans','あAa0')}catch(e){}
const MAPS_=Array.isArray(window.MAPS)?window.MAPS:[],
/* マップメーカーで削除した既存マップ(maps.js の MAPS_DELETED)は使わない */
BASEMAPS=['gem','ko','hs'].filter(k=>!(window.MAPS_DELETED||[]).includes(k)),FIRSTMAP=BASEMAPS[0]||(MAPS_.find(m=>!m.builtin)||{}).id||'gem',
MAPID=(()=>{try{const ok=q=>BASEMAPS.includes(q)||MAPS_.some(m=>m.id===q&&!m.builtin);const q=new URLSearchParams(location.search).get('map');if(ok(q)){if(!/[?&]bg=1/.test(location.search))localStorage.setItem('gemrush_map',q);return q}const s=localStorage.getItem('gemrush_map');return ok(s)?s:FIRSTMAP}catch(e){return FIRSTMAP}})(),CMAP=MAPS_.find(m=>m.id===MAPID&&!m.builtin),DU=(CMAP?CMAP.mode:MAPID)==='du',KO=(CMAP?CMAP.mode:MAPID)==='ko'||DU,HS=(CMAP?CMAP.mode:MAPID)==='hs',WO=(CMAP?CMAP.mode:MAPID)==='wo',HZ=(CMAP?CMAP.mode:MAPID)==='hz',SD=(CMAP?CMAP.mode:MAPID)==='sd',
THM=(()=>{const t=CMAP&&CMAP.theme;return t==='cave'&&SD?'desert':t==='cave'||t==='desert'||t==='candy'||t==='toy'||t==='xmas'||t==='space'?t:(KO||SD||HZ?'desert':HS||WO?'candy':'cave')})(),THD=THM==='desert',THC=THM==='candy',THY=THM==='toy',THX=THM==='xmas',THS=THM==='space',KV=THD||THC||THY||THX||THS;
/* ★ルールと見た目は別々：DU=デュエル(1対1・3体を順番に出す。ラウンド制はノックアウトの仕組みを使うので KO も true になる) / KO=ノックアウトのルール / HS=強奪(ヘイスト)のルール / WO=殲滅のルール / HZ=ホットゾーンのルール(どれでもなければエメラルドハント)
   THM=見た目のテーマ('cave'=洞窟 / 'desert'=砂漠 / 'candy'=お菓子 / 'toy'=おもちゃ / 'xmas'=クリスマス / 'space'=宇宙)。マップごとに maps.js の "theme" で決める(無ければモードのもとのテーマ)
   KV=本家風カメラ・照明・草(砂漠とお菓子のテーマで共通) */
const IS_PC=!!(window.matchMedia&&matchMedia('(pointer:fine) and (hover:hover)').matches);if(IS_PC)document.documentElement.classList.add('pc');
const T=THREE,W=SD&&CMAP.w>=30?Math.min(100,CMAP.w|0):21,H=CMAP?CMAP.rows.length:KO?35:33,$=s=>document.querySelector(s);
/* マップメーカー(index.htm)で作ったマップの出撃位置。無い時は従来の固定位置 */
/* ソロバトルロイヤル：出撃位置は spawn.pts (10か所)。足りない分は円周上に自動で置く */
const SDSP=(()=>{if(!SD)return[];const s=CMAP&&CMAP.spawn,a=s&&Array.isArray(s.pts)?s.pts.filter(p=>Array.isArray(p)&&p.length>=2).map(p=>[+p[0],+p[1]]):[];const cx=W/2,cz=H/2,r=Math.min(W,H)*.36;for(let i=a.length;i<10;i++){const t=i/10*Math.PI*2;a.push([Math.floor(cx+Math.cos(t)*r)+.5,Math.floor(cz+Math.sin(t)*r)+.5])}return a})();
const SPW=SD?{b:SDSP.slice(0,3),t:SDSP.slice(3,6)}:(()=>{const d=CMAP&&CMAP.spawn,df=THD?{b:H-1.5,t:1.5}:THC?{b:H-.75,t:.75}:THY||THX||THS?{b:H-1.5,t:1.5}:{b:H-2.5,t:2.5},f=(a,z)=>{const p=(a&&a.length?a:[8.5,10.5,12.5].map(x=>[x,z])).slice(0,3);while(p.length<3)p.push(p[p.length-1]);return p};return{b:f(d&&d.blue,df.b),t:f(d&&d.red,df.t)}})();
/* ---------- キャラ定義 ---------- */
const CH=[
{id:0,n:'エルゼ',role:'ブイブイ言わせてる',col:'#b46bff',ic:'🔮',hp:4900,sp:2.67,rl:1.5,ch:.012,sf:'elzeShot',ss:'elzeStar',su:'スーパースター',a:{n:5,spr:.35,d:340,rng:7.67,v:10.3},s:{n:9,spr:.45,jit:.03,d:360,v:22,rng:7.67,size:.26,star:1,kb:3.4,brk:.3,air:5.5},da:'近距離で5発の散弾を放つ',ds:'障害物も敵も吹き飛ばす高威力。攻撃に耐えた敵も押し戻してしまう。',ad:.4,sch:10},
{id:1,n:'スーリシャム',role:'砂漠の魔法使い',col:'#37a3ff',ic:'🤠',hp:4100,sp:2.5,rl:1.4,ch:.014,sf:'magicBolt',ss:'magicBurst',su:'魔導バースト',a:{gap:.09,jit:.06,d:340,rng:9,sh:6,v:13},s:{sh:12,gap:.07,jit:.02,d:320,rng:11,size:.22,brk:.3,air:11,v:16.3},da:'3連射の正確なショット',ds:'爆発的な衝撃とともに飛び出す魔法の弾は、障害物も粉砕するパワーと圧倒的な飛距離を誇る。',ad:.7,sch:12},
{id:2,n:'ゴウエモン',role:'レッツコンボイ',col:'#ff8a2b',ic:'👊',hp:7500,sp:2.67,rl:.8,ch:.006,sc:1.3,sf:'goeFist',ss:'goeSlam',su:'ボディプレス',a:{sh:2,gap:.22,fist:1,d:380,v:14,rng:3,size:.3},s:{leap:1,d:920,r:2.8,rng:9,brk:2.3,air:9},da:'短距離にワン・ツーの2連続パンチ',ds:'壁を飛び越えてジャンプ。着地で範囲ダメージ＆吹き飛ばし。着地点の壁を破壊',sch:11},
{id:3,n:'アカリリュウ',role:'双子の妹 あかりちゃん',col:'#14b8a6',ic:'👻',hp:3800,sp:2.5,rl:2.4,ch:.012,bc:0x66fff0,sf:'akariSnipe',ss:'poppins',su:'ポピンズ',an:'シャインショット',a:{d:900,v:13,rng:10,size:.25,ramp:2},s:{piper:1,n:4,T:.64,ah:1.4,fuse:.45,d:900,aoe:1.6,kb:2,brk:1.5,rng:8.6,air:3.6},da:'遠くまで飛ぶほど威力が上がる狙撃弾（近いと約1/3、最大射程で最大ダメージ）',ds:'ドラッグで着地点を決めて素早くジャンプし、足元に4つの爆弾を落とす。空中では攻撃を受けない。爆弾は少し遅れて爆発し、敵を吹き飛ばして壁も壊す',ad:.65,sch:5},
{id:4,n:'ユニバード',role:'ユニバーサルなやつ',col:'#ff6a2b',ic:'🔥',hp:4400,sp:2.5,rl:1.1,ch:.02,bc:0xffa030,sf:'flameJet',ss:'oilSpill',su:'ファイアスターター',a:{en:1,gap:.05,jit:.2,d:120,v:11,rng:8,size:.26,fl:1,ed:.85,er:.8,ew:.6},s:{st:1.1,sp:.95,t:12,ft:4,d:110,rng:6,air:6.5,oil:6,r:1.2},da:'ボタンを押している間、炎を噴射。燃料ゲージを消費し、離すと回復する',ds:'燃料(青くてかるオイルの水たまり)を撒き散らす。通常攻撃の炎が触れると着火して燃え上がり、炎の中の敵に継続ダメージ。ブッシュも燃やせる',ad:.13},
{id:5,n:'グレナーデ',role:'ボムボムボぽむあゆ',col:'#7fbf4a',ic:'💣',hp:4000,sp:2.67,rl:1.4,ch:.03125,bc:0x3a3a48,sf:'dynaThrow',ss:'barrelThrow',su:'ビッグバレル',a:{n:2,d:800,rng:6.3,size:.3,lob:1,aoe:1.1,sep:.6,v:6},s:{n:1,d:2300,v:5,rng:7.33,size:.55,lob:1,aoe:2.27,big:1,nc:1,kb:2.6,brk:2.67},da:'攻撃ボタンを引いて着弾距離を調整。2本のダイナマイトを壁越しに投げ、着地点で爆発',ds:'巨大な樽爆弾を投げる。範囲内の敵に大ダメージ＆吹き飛ばし。壁やブッシュも破壊',ad:.4},
{id:6,n:'エマ',role:'ちょっと待って！',col:'#e02a3a',ic:'🥷',hp:4300,sp:2.85,rl:1.9,ch:.0252,bc:0xe8eeff,sf:'shuriken',ss:'smokeBomb',su:'煙玉',a:{n:4,sweep:1,gap:.055,spr:.24,d:500,v:11,rng:9.67,size:.14,blade:1,fan:1,ramp:-.595},s:{buff:'stealth',t:6,rng:6.5,air:6.5,na:1},da:'4枚の手裏剣を扇状に、左から右へ順に投げる。近距離ほど全弾が当たり、遠いほどダメージが下がる',ds:'6秒間透明になる。攻撃すると姿が見える。近くの敵や被弾時にも見えてしまう',ad:.5},
{id:7,n:'アルタオーロ',role:'極光',col:'#7ad8ff',ic:'❄️',hp:4500,sp:2.35,rl:1.2,ch:.0285,bc:0xaaf0ff,sf:'iceCone',ss:'syrupCan',su:'シロップ缶',a:{sh:3,gap:.08,d:440,rng:9,size:.2,cone:1,frost:.15,v:13},s:{lob:1,can:1,d:40,aoe:3,rng:7.67,air:7,t:10,na:1,v:4,r:4},da:'3連続でスノーコーンを投げる。当たるたびに凍結ゲージが溜まり、満タンで1.5秒間凍結',ds:'壁を越えて缶を投げ、10秒間残る滑る氷のエリアを作る。中の敵は滑って動きにくく、ゲージが溜まり、毎秒40ダメージ',ad:.6},
{id:8,n:'アルトマーレ',role:'回復のプロフェッショナル',col:'#ff7ab8',ic:'💉',hp:3800,sp:2.5,rl:1.4,ch:.02,bc:0xff7ab8,sf:'nurseDart',ss:'nurseCall',su:'シャインキュアー',a:{d:760,rng:10,size:.22,heal:1,v:13},s:{nova:1,rng:4.6,h:2000,d:0,na:1,r:5},da:'敵にダメージ・味方を回復する弾',ds:'周囲の味方を大回復し、倒れた味方を全員蘇生',sch:7},
{id:9,n:'ヴァルアフィ',role:'鉄爪',col:'#aab4d0',ic:'🛡️',hp:6400,sp:2.67,rl:1,ch:.012,sc:1.12,bc:0xcfd8ff,sf:'ironFist',ss:'ironGuard',su:'強ダメージシールド',a:{n:3,spr:.5,d:500,v:19,rng:4,size:.42},s:{buff:'guard',r:0,rng:0,air:7,na:1,t:4},da:'短距離に3連続パンチ',ds:'3秒間、自分が受けるダメージを70%減らす',ad:.85,sch:12},
{id:10,n:'イヴクロース',role:'サンタだけどアイドルなんですぅ～',col:'#d0a020',ic:'🔫',hp:5000,sp:2.5,rl:1.5,ch:.0168,sc:1.2,bc:0xf4f8ff,sf:'rocket',ss:'shockwave',su:'ショックウェーブ',a:{d:1400,v:6.5,ac:[4,48,2.3],rng:11,size:.4,cloud:1},s:{nova:1,wind:.3,sm:1,nc:1,rng:3.5,d:1240,brk:2.5,air:3.4,hits:4,na:1,r:4.5,kb:6},da:'遠くに飛ぶほど弾速が上がるロケットを放つ。最初はゆっくり、最後は一気に加速する',ds:'自分だけの空間を作りたいならこれで決まり。周囲の敵を一気に吹き飛ばす。',ad:.3},
{id:11,n:'ディザレッジ',role:'トライアルチャンバー',col:'#8ae6ff',ic:'⚡',hp:4000,sp:2.5,rl:1.6,ch:.014,bc:0x8ae6ff,sf:'arcZap',ss:'lightning',su:'チェインライトニング',a:{n:2,spr:.2,d:460,rng:9,size:.16,v:10},s:{d:800,rng:9,hop:5.2,na:1,air:9,chain:3},da:'貫通する電撃を2本発射',ds:'壁を無視する雷が連鎖。感電で一瞬動きを止める'},
{id:12,n:'セイリュウ',role:'宇宙の竜',col:'#ffd45a',ic:'🌟',hp:4700,sp:2.5,rl:1.6,ch:.02,sch:10,bc:0xffe27a,sf:'nova',ss:'novaForm',su:'ノヴァチェンジ',a:{n:2,pair:.34,spr:0,jit:0,d:480,v:21,rng:5.67,size:.3,pierce:1,star:1},s:{tf:1,d:300,dv:17,rng:5,w:2,t:7},tf:{t:7,d:1200,heal:.3,spd:1.25,reach:3.4,arc:130,form:'12t'},da:'大きなキラキラ星の弾を{a.n}発放つ',ds:'ダッシュしたのちにスターノヴァフォームへフォルムチェンジする！移動速度が上昇し、与えたダメージの30%分HPを回復する。通常攻撃はコズミッククローに変化する。変身時間は7秒。'},
{id:13,n:'アンドロメダ',role:'アンドロメダを指していた',col:'#4f7dff',ic:'🪐',hp:4600,sp:2.5,rl:1.6,ch:.012,sch:9,ad:.6,bc:0x7ab4ff,sf:'dart',ss:'big',su:'グラビティプル',a:{orb:1,n:3,d:300,rng:11,size:.25,ramp:1.2,orw:8,or0:.25,or1:1.4,v:5.3},s:{grav:1,d:1000,v:15,rng:13,size:.36,t:6,air:11,hm:9,sk:8,r:4},da:'円を描いて回りながら進む3発の弾を撃つ。進むほど弾同士の間隔が広がり、大きさもダメージも増していく',ds:'ブラックホールを撃ち出し、止まった地点にグラビティエリアを{s.t}秒間設置する(壁は越えられない)。エリアに入った味方の弾は、近くの敵を自動で追尾する',sc:.9},
{id:14,n:'ラ・ゼロ',role:'エンドスパイダー',col:'#1fb5a4',ic:'🪀',hp:4700,sp:2.5,rl:.2,sch:6,ad:.2,bc:0xffd23f,sf:'dart',ss:'big',su:'コクーン',
 a:{yoyo:1,am:1,d:700,v:15,vb:15,rng:9,size:.6,hr:.6,cy:1.4},
 s:{cocoon:1,d:0,rd:800,chp:4200,cdk:.25,v:11,rng:11,size:.7,hr:.65,air:10},
 da:'糸で括ったコズミック弾を前方へ投げダメージを与える。敵か壁に当たるか射程の限界まで飛ぶと手元に戻り、戻ってくるまで次は投げられない',
 ds:'糸で最初に当たった敵を包み込み、マユが破れるまで行動不能にする。マユの中の敵はダメージを受けず時間経過で壊れる。',sc:.9},
{id:15,n:'カシオペア',role:'溢れる知識',col:'#a76bff',ic:'🎲',hp:4300,sp:2.5,rl:1.6,ch:.012,sch:5,ad:.6,bc:0xb98cff,sf:'dart',ss:'big',su:'キラーエスケープ',
 a:{n:1,d:1260,v:11,rng:8,size:.3,hn:1.6,hg:6,hc:.6},
 s:{gm:1,lob:1,d:0,rng:5,t:10,size:.36,air:5,v:4.1,r:4},
 da:'真っ直ぐに飛ぶシンプルな光の弾を発射する',
 ds:'しばらくの間、味方の攻撃が障害物を貫通するようになるエリアを作り出す。'}];

/* ---------- ベリー(id16)：とろけるアイスクリームの回復役 ----------
   数値は本家の表示どおり: HP2600 / 移動2.5マス/秒 / リロード2.4秒 / 弾数3 / 射程6.33マス / 弾速7.33マス/秒 / DPS275
   通常攻撃「メルトダウン」: とけたアイスを投げる(壁越え)。着弾の範囲内の敵に660ダメージ、味方は330回復。
                            着弾点に6秒残る水たまり：敵は毎秒660ダメージ・味方は毎秒330回復。
   必殺技「スイートローリング」: 回転しながら前方8.33マスをダッシュ。通り道の敵に1520ダメージ・味方は1520回復。
                            通った道に6秒残る水たまり(敵に毎秒660ダメージ・味方に毎秒330回復)。チャージは9ヒット。
   ★水たまりの継続ダメージ・継続回復は「重ならない」(何個の水たまりに入っても1個分)。詳しくは meltUpd() */
CH.push({id:16,n:'ミントウサギ',role:'愛♡スクリ～ム!',col:'#5ad8ff',ic:'🍦',hp:3700,sp:2.5,rl:2,sch:9,ad:.5,bc:0xa8efff,sf:'dynaThrow',ss:'dash',su:'MELT MELTING 溶けちゃうよ',
 a:{lob:1,melt:1,heal:1,d:680,rng:7,size:.3,aoe:1.2,r:1.6,t:6,dps:660,hps:330,hl:.5,v:8.5},
 s:{melt:1,roll:1,d:2000,heal:1520,rng:12,w:3,t:6,dps:660,hps:330,dv:20,air:12},
 da:'トロトロに溶けた愛♡スクリ～ム!を投げる。命中すると敵にダメージを与え、着弾地点に足を踏み入れた敵も継続ダメージを受ける。味方の場合は回復する。',
 ds:'回転しながら前方に高速ダッシュし、溶けたアイスクリームをまき散らす。',an:'チョコミントよりも'});

/* ---------- サージ(id17)：必殺技を使うたびに強化されるパーティーロボ ----------
   通常攻撃「正義の電解液」: 敵に当たると左右に分裂する(分裂弾はダメージ半分・必殺技チャージも半分)。
     d=ダメージ / v=弾速(マス/秒) / rng=射程(マス) / sn=分裂数 / sr=分裂弾の射程 / sd=分裂弾のダメージ倍率
   必殺技「パーティートリック」: ジャンプして着地点の敵にダメージ＆ノックバック。使うたびに1段階強化(最大3)。
     rng=ジャンプ距離 / r=着地の範囲 / kb=吹き飛ばす距離
   強化(stg): 第1段階 sp=移動速度 / 第2段階 rng=通常攻撃の射程 / 第3段階 sn=分裂数。倒されると元に戻る */
CH.push({id:17,n:'マヒル',role:'凍夏の旅路',col:'#00ffff',ic:'🥤',hp:4400,sp:2.35,rl:2.3,sch:3,ad:.5,bc:0x00ffff,sf:'mahiShot',ss:'goeSlam',su:'メルステップ',an:'真昼の月光',
 a:{juice:1,d:1180,v:11,rng:6,size:.25,sn:2,sr:3.5,sd:.5},
 s:{surge:1,leap:1,d:1000,rng:3,r:2,kb:2.2,air:3.5},
 stg:{sp:2.73,rng:8.67,sn:6},
 da:'敵に当たると{a.sn}つに分裂する光を撃つ',
 ds:'ジャンプして着地点の敵を吹き飛ばし、自分を最大3段階まで強化する。第1段階は移動速度アップ、第2段階は射程アップ、第3段階は光が{stg.sn}つに増える。倒されると元に戻る'});

/* ---------- シリウス(id18)：影を従える術者 ----------
   通常攻撃「バイナリースター」：スターボム(壁越えの範囲攻撃・爆風が2回)と、シャドーストライク(まっすぐ飛ぶ単体攻撃)を同時に発射する。
     bd=爆弾ダメージ / bn=爆風の回数 / aoe=爆風の半径 / d=打撃ダメージ / rng=射程 / v=打撃の弾速 / bv=爆弾の飛ぶ速さ
   4ヒットごとにシャドウが1体ストックされる(最大3体)。ストックが1体以上ある時だけ必殺技が使える。
   必殺技「シャドーサモナー」：ストックしたシャドウを全員解き放つ。
     shp=シャドウのHP倍率 / sdm=シャドウのダメージ倍率 / rng=シャドウの射程 / sv=シャドウの弾速 / hits=1体ストックするのに必要なヒット数
   シャドウ操作：画面の「影ボタン」。タップで呼び戻し、ドラッグして離すとその地点へ移動。
   ※モデルは未設定(透明)。キャラ側のモデルを models.js などに追加すれば表示される */
CH.push({id:18,n:'ジゴネビュラ',role:'隂蠍',col:'#7a6cff',ic:'🌑',hp:4000,sp:2.35,rl:2,sch:5,ad:.5,bc:0x8a7cff,sf:'shiriShot',ss:'shiriSum',su:'エンド＝シャドウ',an:'ネビュラスター',
 a:{bin:1,d:500,bd:500,bn:2,aoe:1.6,v:16.5,bv:9,rng:7.33,size:.22},
 s:{shsum:1,rng:9,d:600,shp:.6,sdm:.55,sv:96.67,hits:4,air:12,na:1},
 da:'範囲ダメージを与える星弾と、敵単体にダメージを与えるシャドーストライクを同時に発射する。',
 ds:'自身のシャドウを解き放つ。シャドウの攻撃やHPなどの性能はジゴネビュラの半分から引き継がれる。'});

/* ---------- モーティス(id19)：シャベルで斬り込むアサシン ----------
   通常攻撃「シャベルスイング」：前へダッシュして通り道の敵にダメージ。
     d=ダメージ / rng=ダッシュ距離 / lrng=長距離ダッシュの距離 / chg=長距離がたまる秒数(弾が満タンの間だけ) / v=ダッシュ速度 / w=当たる幅
   必殺技「ドラキュラ」：壁を越えて貫通するコウモリの群れ。drain=与えたダメージのうち回復する割合
   ※モデルは未設定(透明)。GOD[19] を models.js に追加すれば表示される */
CH.push({id:19,n:'ジュノサイド',role:'樹海の禁呪',col:'#9a6cff',ic:'🦇',hp:5000,sp:2.85,rl:2.4,sch:5,ad:.4,bc:0x8a5ad8,sf:'goeLeap',ss:'smokeBomb',su:'バッドラッシュ',an:'コースクロー',
 a:{mdash:1,d:1000,rng:2.67,lrng:4.67,v:14,w:1.9,chg:2},
 s:{bats:1,d:900,drain:1,rng:10,v:11,size:.5,hr:.8,w:2.4,pierce:1,gh:1,air:9},
 da:'前へダッシュし、通り道の敵を引っ掻く。弾が満タンのまま待つと、次のダッシュ距離が長くなる。',
 ds:'コウモリの群れを禁呪で呼び出す。当たった敵にダメージを与え、その分だけHPを回復する。'});

/* ---------- タラ(id20)：タロットカードと重力を操る占い師 ----------
   数値は本家の表示どおり: HP3300 / 移動2.5マス/秒 / リロード1.8秒 / 弾数3
   通常攻撃「トリプルタロット」: 3枚のカードを扇状に飛ばす。カードは敵をすり抜ける(貫通)。射程8マス / 弾速10.51マス/秒
     d=カード1枚のダメージ(3枚とも当たれば3×480) / spr=扇の広がり(ラジアン) / pierce=貫通 / tarot=カードの見た目 / cv=コーン型のエイム表示
   必殺技「グラビティ」: 紫のカードを山なりに投げる(射程6.67マス・弾速5.07マス/秒)。着地点に黒い穴ができ、
     0.7秒かけて範囲内の敵を中心へ引き寄せ、最後に爆発して800ダメージ(少しノックバック・壁も壊す)。チャージは12ヒット。
     bh=黒い穴 / r=引き寄せる範囲(半径) / dl=爆発までの時間 / ex=爆発の半径 / kb=ノックバック / brk=壊す壁の範囲
   ※モデルは未設定(透明)。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:20,n:'リオシャラン',role:'',col:'#b04cff',ic:'🃏',hp:4300,sp:2.5,rl:1.6,sch:12,ad:.6,bc:0xd070ff,sf:'taraCard',ss:'taraHole',su:'クロウカード',an:'クリアカード',
 a:{n:3,spr:.35,d:480,v:11.51,rng:9,size:.35,pierce:1,tarot:1,cv:1},
 s:{bh:1,d:800,v:5.7,rng:7,dl:.7,ex:1.8,kb:1.5,air:6.67,r:4,brk:2},
 da:'3枚のとあるカードを飛ばす。主なき者よ 夢の杖のもと我の力となれ 『固着(セキュア)』',
 ds:'封印が解かれるとこの世に災いが起こるとされる魔法のカードを投げ飛ばし、重力を引き起こす'});

/* ---------- スナネム(id21)：悪夢の砂嵐を呼ぶ、ねむそうな砂の精 ----------
   数値: HP4100 / 移動2.67マス/秒 / リロード1.8秒 / 弾数3
   通常攻撃「ジャリ投げ」: 鋭い小石を扇状に投げる。1回の攻撃で同じ敵に当たるのは1発だけ(one=1)でダメージ900。
     n=小石の数 / spr=扇の広がり(ラジアン) / rng=射程6マス / v=弾速11.67マス/秒 / cv=扇形のエイム表示 / pebble=小石の見た目
   必殺技「ナイトメアストーム」: 悪夢の砂嵐を山なりに投げる(射程7.33マス / 弾速6.67マス/秒)。着地点に9秒間とどまり、
     範囲内の味方を隠し(隠れ方は stormUpd / vis() を参照)、範囲内の敵に毎秒140ダメージ。チャージは6ヒット。
     r=砂嵐の半径(マス。スクリーンショットから見積もった値) / t=持続秒 / dps=毎秒ダメージ
   ※見た目は vfx.js の stormInit / stormTick(闇の渦＋光る鎖の輪＋まばたきする目)。モデルは簡易モデル(HQ[21])。
   ※ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:21,n:'プレアデス',role:'動き出す起源',col:'#8f7cff',ic:'🌙',hp:5100,sp:2.67,rl:1.6,sch:6,ad:.5,bc:0xe6c98a,sf:'sandPebble',ss:'sandStorm',su:'ナイトメアストーム',an:'ナイトブレス',
 a:{n:7,spr:.62,d:900,v:11.67,rng:6,size:.14,pebble:1,one:1,cv:1},
 s:{storm:1,d:0,dps:140,v:6.67,rng:7.33,air:9,r:10,t:10},
 da:'扇形にブレスを吐いて貫通攻撃をする。',
 ds:'異形の空間を9秒にわたって作る。中にいる敵は毎秒140ダメージを受ける。'});

/* ---------- ジェシー(id22)：がらくたでタレットを作る発明少女 ----------
   数値(ブロスタ本家のステータス画面より): HP3300 / 移動2.5マス/秒 / リロード1.8秒
   通常攻撃「ショックライフル」: 球状のエネルギー弾(ダメージ1060 / 射程9マス / 弾速10.17マス/秒)。
     敵に当たると、射程にいる次の敵へ跳ね返り、最大3人まで当たる。跳ね返るごとにダメージが25%ずつ減る(1060→795→596)。
     jn=跳ね返る回数(2回＝最大3人) / jk=跳ね返りごとのダメージ倍率 / jr=次の敵を探す距離(マス) / jv=跳ね返った後の弾速(マス/秒)
   必殺技「がらくタレット」: 山なりに投げて(設置範囲5マス / 弾速3.99マス/秒)、着地点に自動で攻撃するタレットを置く。
     thp=タレットのHP / td=タレットのダメージ / tr=タレットの攻撃範囲(マス) / ti=連射の間隔(秒) / tv=タレットの弾速(マス/秒)
     r=狙っている時に出る着地点の円の大きさ。タレットは壊されるか、もう一度必殺技を使うまで残る。必殺技チャージは6ヒット。
   ※ジェシー本体のモデルは未設定(透明)。GOD[22] を models.js に追加すれば表示される
   ※タレットのモデルは converter.html のスロット「ジェシー（タレット）」で登録(GOD['22t'])。未登録なら透明のまま
   ※ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:22,n:'カワイーブ',role:'シニカルアイ',col:'#ffb13b',ic:'🔧',hp:4300,sp:2.5,rl:1.8,sch:6,ad:.5,bc:0x55d0ff,sf:'jessieShot',ss:'jessieScrap',su:'ようちゅううみ',an:'ステラスター',
 a:{d:1060,v:9.5,rng:9,size:.28,jn:2,jr:5,jk:.8,jv:11},
 s:{scrappy:1,d:0,v:3.99,rng:5,r:.9,air:9,thp:3600,td:300,ti:.25,tv:12.2,na:1,tr:10},
 da:'水色の星の弾を発射する。相手に当たった後も次の標的に向かって跳ね返り、最大3人まで連鎖する。与えるダメージは跳ね返るごとに33%ずつ減少する。',
 ds:'幼虫を地面に産みつける。幼虫は近くの相手を酸で攻撃する。'});

/* ---------- ジジ(id23)：回転して切り裂き、影の力で位置を入れ替える ----------
   数値は本家の表示どおり: HP4100 / 移動2.85マス/秒
   通常攻撃「ピルエットパワー」(★アンバーと同じ「ゲージ型」)：ボタンを押している間だけ回転し、周囲(半径=射程3.33マス)の敵へ
     gap秒(=リロード速度0.22秒)ごとに600ダメージ。ゲージ(弾数10 = 画面では3目盛り)は回転中だけ減り、止めると少し待ってから回復する。
     d=ダメージ / rng=射程(マス) / gap=ダメージを与える間隔(秒) / ed・er=ゲージ1目盛りが減る・回復する秒数(10発÷3目盛り×0.22秒) / ew=回復が始まるまでの待ち(秒)
     sb=回転中の移動速度上昇(0.35=+35%。0にすると上がらない。★ステータス画面には出さない) / gspin=ジジ専用の回転攻撃
   必殺技「シャドーパペット」：0.8秒の溜めのあと、指定したエリア(射程7.33マス)に出現する。
     出現してから3秒の間だけ、必殺技が再チャージされた状態になり、もう一度使うと元の位置へ戻る(戻る時にダメージ1300)。
     w=溜め(秒) / t=戻れる時間(秒) / rng=出現できる距離 / r=エリアの大きさ(狙い・元の位置の目印の円) / d=引き戻しダメージ
     rh=「戻る直前にいた場所」を中心にダメージを与える半径 / ro=「戻った先(元の位置)」を中心にダメージを与える半径
       ★本家のどちら側にダメージが出るか不明だったので、今は rh=2.8・ro=0(戻る直前の場所)。元の位置側にしたい時は rh:0, ro:2.8 に入れ替える
   dvh=ステータス画面での大きさの基準の高さ(ワールド単位)。ジジは平べったいので、本当の高さで合わせると巨大になる → 数値を大きくすると画面でも大きくなる。バトル中の大きさ(models.js の sc)には影響しない
   ※モデルは未設定(透明)。GOD[23] か HQ[23] を models.js に追加すれば表示される。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:23,n:'プラナハンド',role:'シンカを司るMPL',col:'#ff6fae',ic:'🧹',hp:5000,sp:2,rl:.25,sch:9,ad:.5,dvh:.76,bc:0x7ab4ff,sf:'ironFist',ss:'smokeBomb',su:'プラナディメンション',an:'プラナスワール',
 a:{en:1,gspin:1,d:520,rng:3.33,gap:.22,ed:.74,er:.65,ew:.5,sb:.4},
 s:{gigi:1,d:1500,rng:8,air:7.33,r:2.8,rh:2.8,ro:0,w:.8,t:3,na:1},
 da:'渦潮を引き起こし周囲の相手にダメージを与える。',
 ds:'{s.w}秒間の溜めの後、指定したエリアに出現する。{s.t}秒の間、再チャージされた必殺技を使って敵にダメージを与えつつ元の位置に戻ることができる。'});

/* ---------- マンディ(id24)：キャンディディスペンサーで狙撃する長距離キャラ ----------
   数値は本家の表示どおり: HP3000 / 移動2.5マス/秒 / リロード1.5秒 / 弾数3
   通常攻撃「キャンディディスペンサー」: ダメージ1400 / 最大射程9マス / 弾速12.67マス/秒
     ★動きを止めると「集中力ゲージ」が溜まり、射程が r0 → rng(9マス) まで伸びる。動くとゲージは減る(撃ってもゲージは減らない)。
     fc=集中力ゲージを使う印 / r0=ゲージ0(動いている時)の射程(マス) / rng=ゲージ満タンの射程(マス)
     ft=止まってからゲージが満タンになるまでの秒数 / fd=動いている間にゲージが減る速さ(1秒あたり。3=約0.33秒で空)
   必殺技「シュガーレイ」: ダメージ2500 / 射程40マス / 弾速16.67マス/秒(=40マスを2.4秒で飛ぶ)。敵も障害物(壁)も貫通する(pierce=敵を貫通 / gh=壁を貫通)
     air=ボットが使い始める距離。必殺技チャージは4ヒット。
   ※モデルは未設定(透明)。GOD[24] か HQ[24] を models.js に追加すれば表示される。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:24,n:'ユノ',role:'ユノって言うの！ダジャレじゃないからね！',col:'#ff7ad8',ic:'🍭',hp:4000,sp:2.5,rl:1.5,sch:4,ad:.5,bc:0x59d8ff,sf:'mandyShot',ss:'mandyRay',su:'ラストスタンド',an:'アサルトグレース',
 a:{d:1400,v:12.67,rng:14,fc:1,ft:1.2,size:.29,r0:8,fd:2},
 s:{d:2500,v:16.67,rng:60,size:.45,hr:.75,pierce:1,gh:1,air:40},
 da:'サイコエネルギーを発射する。動きを止めておくと集中して射程が伸びる。',
 ds:'障害物を貫通するサイコ光線を発射し、大ダメージを与える。'});


/* ---------- ゲイル(id25)：雪玉の壁と吹雪で敵を押しのける ----------
   数値は本家の表示どおり: HP4000 / 移動2.5マス/秒 / リロード1.2秒 / 弾数3
   通常攻撃「ポーラーボルテックス」: 雪玉6発を横一列に並べた「雪玉の壁」をまっすぐ撃つ(1発300ダメージ / 射程8.33マス / 弾速10マス/秒)。
     snow=雪玉の攻撃の印 / wall=横一列に並べる印 / n=雪玉の数 / w=壁の幅(マス。エイム表示の幅にもなる)
     hr=雪玉1発の当たり半径(大きいほど1回の攻撃で当たる雪玉が増える。6発ぜんぶ当てるには0.5以上) / kb=当たった敵を押す距離(マス。1回の攻撃で1人につき1回だけ。0で押さない)
     kbd=押し始めるまでの待ち時間(秒)。壁の雪玉がぜんぶ当たり終わってから押すための間(これが無いと最初の雪玉で敵が押されて、残りの雪玉が届かなくなる)
   必殺技「ゲイルフォース！」: 強烈な吹雪の波をまっすぐ撃つ(ダメージ800 / 射程10マス / 弾速16.67マス/秒)。波に触れた敵をすべて(貫通)押し戻す。
     壁・障害物に当たると波は止まる。チャージは15ヒット(通常攻撃の雪玉1発＝1ヒット。必殺技のヒットではたまらない)。
     wave=吹雪の波の印 / w=波の幅(マス。エイム表示の幅にもなる) / kb=押し戻す距離(マス)
     stun=押し戻されて壁や障害物にぶつかった敵が気絶する秒数(水には反応しない。気絶中は動く・撃つ・必殺技がすべてできない)
   ※モデルは未設定(透明)。GOD[25] か HQ[25] を models.js に追加すれば表示される。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:25,n:'ゼルドアーナ',role:'星雹竜',col:'#8fd8ff',ic:'🌨️',hp:5000,sp:2.5,rl:1.2,sch:15,ad:.5,bc:0xbfeaff,sf:'galeShot',ss:'galeForce',su:'スターフリーズ',an:'フロストホープ',
 a:{snow:1,wall:1,n:6,w:1.8,d:300,v:10,rng:8.33,size:.3,hr:.42,kb:1,kbd:.07},
 s:{wave:1,w:3.4,d:800,v:16.67,rng:10,size:.5,pierce:1,stun:1.25,air:9,kb:7},   /* gh:1=壁・障害物を貫通する(balance.js の s が丸ごと置き換えるので、balance.js 側にも gh:1 が必要) */
 da:'6つの冰弾を前方に放つ。',
 ds:'を起こし、当たった吹雪の力が宿った星で相手を押し戻す。壁や障害物にぶつかった敵は{s.stun}秒間気絶する。'});

/* ---------- サイクス(id26)：触手の魔術師 ---------- */
CH.push({id:26,n:'サイクス',role:'触手の魔術師',col:'#2fd6c8',ic:'🐙',hp:4200,sp:2.67,rl:1.5,sch:1,ad:.3,bc:0x45e8d8,sf:'tentFire',ss:'tentCall',su:'アビサルゾーン',an:'テンタクルアビス',
 a:{tent:1,d:0,v:13,rng:8,r:1,dl:.55,max:3,lw:.32},   /* 通常攻撃＝触手を生やす(ダメージなし)。dl=生えるまでの遅れ(秒) / max=マップに残せる触手の数 / r=狙いの円の大きさ。詳しい説明は tntUpd の上のコメント */
 s:{tentAct:1,d:1050,cmb:500,cmw:1,cmx:2,ar:2.6,gap:.3,wd:.15,sw:.42,ht:.5,rt:.25,cd:0,rng:8,na:1},   /* 必殺技＝常にチャージ済み。cd=0 でリロード無し(0より大きくすると、撃ち終わってからその秒数後にまた使える) */
 da:'狙った場所に、少し遅れて触手を生やす。触手はマップに最大3本まで。',
 ds:'マップにある触手を、自分に近い順に{s.gap}秒おきに起動する。起動した触手は回転して、{s.ar}マス以内の敵に{s.d}ダメージ。攻撃し終えた触手は消滅する。'});

/* ---------- サンダーフロッグ(id27)：2本の銅の避雷針と自分で三角形をつくって感電させる ----------
   数値は本家の表示どおり: HP3500 / 移動2.5マス/秒 / 射程8.67マス / 避雷針の速さ11.67マス/秒 / 避雷針ダメージ480 / 三角形の範囲ダメージ900 / 三角形の縁ダメージ1500
   通常攻撃「トライアングルトリック」と必殺技「サンダーステーク」の仕組み・数値の意味は frogFire の上のコメント(「サンダーフロッグ」の章)を参照。
   必殺技はオリジナル：杭を5本置く→電撃が杭を順に走る→最後に全部爆発。d=電撃 / xd=爆発 / er=爆発の範囲 / zv=電撃の速さ / zr=電撃の太さ / lim=置き終えるまでの制限秒
   ※モデルは未設定(透明)。GOD[27] か HQ[27] を models.js に追加すれば表示される。ガジェット・スターパワーなし */
CH.push({id:27,n:'プラゴルーグ',role:'EL!TE',col:'#35d6ff',ic:'⚡',hp:4500,sp:2.5,rl:1.5,sch:6,ad:.5,bc:0x7affd0,sf:'frogJump',ss:'frogStake',su:'雷撃',an:'カッパーサンダー',
 a:{frog:1,lob:1,am:2,d:480,td:900,te:1500,v:11.67,rng:8.67,aoe:.9,fr:1.3,tw:.5,tw0:.25,hold:4,rt:.4,size:.3},
 s:{stake:1,n:5,d:1000,xd:1800,rng:8.67,air:8.67,zv:15,zr:.85,er:2.2,bw:.45,lim:9},
 da:'銅の避雷針を目標地点に投げて突き刺す。2本目を刺すと、2本と自分を結ぶ三角形のエリアに電撃が走り、その後は避雷針が自分のところへ戻ってくる。三角形の辺に当たる部分では、中央よりもダメージが大きくなる。',
 ds:'5本の杭を射程内に1本ずつ設置する。置き終わると最初の杭から順に電撃が走り、通り道の敵にダメージ。'});

/* ---------- レイ(id28)：スナイパー ----------
   数値は本家の表示どおり(レベル1)：HP3500 / 移動2.5マス/秒 / 射程10マス / 弾の速さ13.33マス/秒 / リロード1.8秒 / 弾数3
   通常攻撃「偉大なる刻印」と必殺技「エンドゲーム」の仕組みは、レイの章(rayShotG / rayHit / rayEndGo)のコメントを参照。
   a: d=ロックオンなしで当てた時 / d1=ゲージ空のとき / dm=満タン(最大刻印ダメージ) / mk=ゲージが満タンになるまでの秒 / mt=扇から出たあとロックオンが残る秒 / w0,w1=エイムの青い扇の手前と先の幅(見た目も当たり判定もこの値)
   s: d,d1,dm,mk,mt=通常攻撃と同じ意味 / rng=範囲 / at=狙う時間(秒) / shd=シールド(最大HPの割合) / sht=撃ったあとシールドが残る秒
   ※モデルは未設定(透明)。GOD[28] を models.js に追加すれば表示される。ガジェット・スターパワーなし */
CH.push({id:28,n:'カザリリュウ',role:'双子の姉 かざりちゃん',col:'#6f8cff',ic:'🎯',hp:4500,sp:2.5,rl:1.8,sch:6,ad:.4,bc:0x6ab8ff,sf:'rayShot',ss:'rayEnd',su:'おどレーザー',an:'ショートなショット',
 a:{ray:1,d:900,d1:1000,dm:1800,mk:1.1,dc:1,mt:2,w0:.5,w1:1.8,v:13.33,rng:10,size:.22},
 s:{endg:1,na:1,d:900,d1:1000,dm:1800,mk:1.1,mt:2,rng:10,air:10,at:3,shd:.3,sht:4},
 da:'エイムの範囲内に敵が入っている間、その敵をロックオンし、1秒かけてゲージが満タンになるまで上昇する。ゲージが溜まっているほど、攻撃のダメージが上昇する。',
 ds:'1秒間かけて狙いすまし、20%のシールドを獲得すると同時に範囲内の敵をマーキングして、その後に範囲内の敵へミサイルを一斉に発射する。この間に必殺技を再発動すれば、より早いタイミングで撃つこともできる。'});

/* ---------- フィンクス(id29)：サポート ----------
   数値は本家の表示どおり(レベル1)：HP3700 / 移動2.67マス/秒 / 射程8.33マス / リロード1.3秒 / 弾数3
   通常攻撃「クロノキャスト」と必殺技「タイムトラベル」の仕組みは、フィンクスの章(fnxFire / fnxK / fnxLand)のコメントを参照。
   a: d=中心の弾のダメージ / d2=両側の弾のダメージ / spr=3発が開く角度(ラジアン。両端の弾の間) / size,size2=中心・両側の弾の大きさ(見た目も当たり判定もこの値)
   s: r=フィールドの半径 / t=効果時間(秒) / fd=本人の弾のダメージ増 / fa=味方の弾の速さ増 / fe=敵の弾の速さ減 / rng=投げられる距離 / v=玉の飛ぶ速さ
   ※モデルは未設定(透明)。GOD[29] を models.js に追加すれば表示される。ガジェット・スターパワーなし */
CH.push({id:29,n:'リアミソラ',role:'スターステラ',col:'#7a6cff',ic:'⏳',hp:4700,sp:2.67,rl:1.3,sch:9,ad:.3,bc:0x58dcff,sf:'fnxShot',ss:'fnxThrow',su:'タイムエンゲイジ',an:'ステラキャノン',
 a:{fnxA:1,na:1,n:3,spr:.16,d:900,d2:450,v:15,rng:8.33,size:.24,size2:.18},
 s:{fnx:1,r:3,t:7,fd:.25,fa:.3,fe:.7,rng:7.33,air:7.33,v:6.67,size:.22},
 da:'長射程の弾丸を3発発射する。中心の弾丸は{a.d}ダメージ、外側の2発は{a.d2}ダメージ。',
 ds:'範囲内の時間の流れを狂わせるフィールドを{s.t}秒間つくる。フィールド内では、敵の弾の速度が{s.fe%}低下し、自分と味方の弾の速度が{s.fa%}上昇する。'});

/* ============================================================
   ★パラメータの意味(全キャラ共通・バランス調整用)
   基本: hp=最大HP / sp=移動速度(マス/秒) / rl=リロード速度(弾1発ぶんの秒数) /
         ad=通常攻撃の連射間隔(秒) / sch=必殺技チャージに必要なヒット数 /
         sc=モデルの大きさ(倍率) / bc=弾の色 / sf=通常攻撃の効果音 / ss=必殺技の効果音 /
         su=必殺技名 / an=通常攻撃名 / da=通常攻撃の説明 / ds=必殺技の説明
   攻撃(a=通常攻撃 / s=必殺技): d=ダメージ(1発) / n=同時弾数 / sh=連射数 /
         rng=射程(マス) / v=弾の速度(マス/秒) / size=弾の大きさ / hr=弾の当たり判定(半径・マス) /
         spr=拡散角(rad) / gap=連射間隔(秒) / jit=ブレ角(rad) / pierce=貫通(1=する) /
         aoe=爆発範囲(半径・マス) / r=効果範囲(半径・マス) / t=効果時間(秒) /
         kb=ノックバック距離(マス) / brk=壁を壊す範囲(マス) / air=CPUが必殺技を使う距離(マス) /
         w=攻撃の幅(マス) / lob=放物線で壁を越える(1=する) / na=照準線なし(1=なし)
   新キャラ個別: bd=回る刃/爆弾/ビーコンのダメージ / br=回る刃の半径(マス) / bt=回る刃の持続・広がり時間(秒) /
         wd=触手の回転前の遅れ(秒) / td=三角形の範囲ダメージ / rd=解放ダメージ /
         blk=盾で防ぐ割合 / arc=盾で防げる正面の角度(rad) / ct=催眠時間(秒) / mgt=磁石になる時間(秒) / mgs=磁石で引き合う速さ(マス/秒) / mgd=磁石でぶつかった時のダメージ / fr=分裂後の射程(マス) / fv=分裂弾の速さ(マス/秒) / smin=分裂する最短距離(マス) /
         ws=移動速度アップの割合 / wt=速度アップの時間(秒) / thp=タレット/ビーコンのHP /
         slam=叩きつけダメージ / pull=引っ張る最大距離(マス) / front=引き寄せ着地点の距離(マス) /
         chain=連鎖する最大回数 / evo=進化段階 / blm=開花する範囲(半径・マス) / blmd=開花ダメージ /
         heal=味方を回復する弾(1=する) / dps=毎秒ダメージ / hps=毎秒の回復量 /
         ntB=音符の跳ね返り上限(回) / ntD=跳ね返りごとの威力アップ割合 / ntS=跳ね返りごとの大きさアップ割合 / ntR=跳ね返った後に最低限飛ぶ距離(マス) /
         ntG=金色化の威力アップ割合 / ntPd=破裂した破片のダメージ / ntPr=破片の射程(マス) / ntPn=破片の数(方向)
   ※「〜:1」の項目(xshot, cres, quakeA, claw, magA, windA, splitA, wx/wxSup=ハレ女の天気, swap, portal, ntA/ntSup=シオンレムゥの音符 など)は
     その攻撃の種類を表す印で、数値調整の対象ではありません。
   ※キャラeditor.html でも全部日本語で表示されます。
   ============================================================ */
/* ---------- クロノア(id30)：時の旅人 ----------
   通常攻撃「ツインクロス」: 2発の光弾が両側から∞の字にカーブし、途中で交差して狙った到達点で合流する(chrFire/chrCurve)。
     到達点はエイムの引き量(オートエイム時は対象までの距離)で決まる。エイム表示も弾も同じ軌道。
   必殺技「巻き戻し」: 1回目でその場に時間エリアを置いて位置とHPを記録し、2回目でその状態へ戻る(rewGo)。
     エリアは8秒で消え、その場合はゲージも消費される。エリアは敵にも見える。
   ※モデルは未設定(透明)。GOD[30] か HQ[30] を models.js に追加すれば表示される。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:30,n:'ラミゼル',role:'ソフィーのおばあちゃん',col:'#4ad8ff',ic:'🕑',hp:4200,sp:2.67,rl:1.7,sch:10,ad:.5,bc:0x4ad8ff,sf:'chrShot',ss:'chrRew',su:'タイムリバース',an:'ツインクロス',
 a:{xshot:1,n:2,d:480,v:16,rng:9,size:.18},
 s:{rew:1,na:1,d:0,rng:9,air:9,t:8},
 da:'2発の光弾が∞の字にカーブして、狙った場所で合流する。',
 ds:'エリアを置く。もう一度使うと、置いた場所とその時の状態へと時が戻る。'});

/* ---------- ヴェネラ(id31)：毒を重ねて起爆する錬金術師 ----------
   通常攻撃「ヴェノムダート」: 当たると毒が1つ重なる(psnApply。最大5・しばらくすると消える)。毒は少しずつダメージを与える(psnUpd)。
   必殺技「トキシックブルーム」: 毒が溜まった敵の毒を一斉に起爆する(detGo)。毒が無い時は発動しない(チャージは減らない)。
   ※モデルは未設定(透明)。GOD[31] か HQ[31] を models.js に追加すれば表示される。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:31,n:'ガスルベルド',role:'フェアリーペスト',col:'#52e65a',ic:'☠️',hp:4300,sp:2.67,rl:1.7,sch:14,ad:.5,bc:0x52e65a,sf:'venShot',ss:'venSup',su:'トキシックブルーム',an:'ヴェノムダート',
 a:{sh:3,gap:.12,d:300,v:14,rng:8.5,size:.18,psn:1},
 s:{det:1,na:1,d:270,rng:10,air:9},
 da:'毒を撃つ。当たると毒が重なっていく。',
 ds:'溜まった毒を一斉に起爆する。毒が重なっているほど大ダメージ。'});

/* ---------- アンカー(id32)：引っ張る狩人 ----------
   通常攻撃「フックショット」: フックが当たった敵にダメージ(引っ張らない)。壁に当たれば自分が引き寄せられる(hookWall)。
   必殺技「グランドアンカー」: 扇状にフックを放ち、当たった敵全員を目の前に引き寄せて叩きつける(引っ張りはこっちだけ)。
   ※モデルは未設定(透明)。GOD[32] か HQ[32] を models.js に追加すれば表示される。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:32,n:'エクリア',role:'あざとい妹系天使ちゃん',col:'#ffc84a',ic:'⚓',hp:4800,sp:2.5,rl:1.7,sch:9,ad:.55,bc:0xffc84a,sf:'wireShot',ss:'wireSup',su:'グランドアンカー',an:'光の鎖',
 a:{hook:1,d:820,v:14,rng:8.5,size:.18},
 s:{hook:1,n:5,spr:.9,fan:1,one:1,d:500,v:14,rng:8.5,size:.18,air:8,slam:400,pull:5.5,front:1.9},
 da:'光の鎖を撃ち込む。',
 ds:'扇状に鎖を放ち、当たった敵全員を目の前に引き寄せて叩きつける。'});


/* ---------- ヴェルタ(id33)：位置を入れ替える魔術師 ----------
   通常攻撃で敵に印を付け、必殺技でその敵と位置を入れ替える。自分も敵のいた場所へ行くので危険も伴う。
   ※モデルは未設定(透明)。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:33,n:'グレイア',role:'イカしたタコじゃなイカ',col:'#b46bff',ic:'🔀',hp:4100,sp:2.67,rl:1.6,sch:6,ad:.5,bc:0xb46bff,sf:'swpShot',ss:'swpGo',su:'ポジションスワップ',an:'スワップマーク',
 a:{d:760,v:15,rng:8.5,size:.2,swp:1},
 s:{swap:1,na:1,d:500,rng:12,air:10,t:4},
 da:'光の弾を撃つ。当たった敵には入れ替わりの印が付く。',
 ds:'印の付いた敵と位置を入れ替える。入れ替わった敵は衝撃でダメージを受ける。'});
/* ---------- ポルタ(id34)：ポータルを開く門番 ----------
   必殺技で自分の足元と狙った場所にポータルの入口と出口を開く。味方と味方の弾が通れる。
   ※モデルは未設定(透明)。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:34,n:'エルスリーズ',role:'スリーズブーケ！？',col:'#37c8ff',ic:'🌀',hp:4400,sp:2.5,rl:1.5,sch:7,ad:.5,bc:0x37c8ff,sf:'prtShot',ss:'prtOpen',su:'ゲートオープン',an:'ポータルコスモ',
 a:{d:700,v:14,rng:8.5,size:.2},
 s:{portal:1,d:0,rng:8,air:8,t:8,r:1.1},
 da:'空間の裂け目をまとった弾を撃つ。',
 ds:'自分の足元と狙った場所にポータルを開く。味方はポータルを通って反対側へ出られる。'});
/* ---------- フローリア(id35)：開花して進化する花 ----------
   必殺技を使うたびに通常攻撃が進化する(つぼみ→花びらの扇→大きな花)。進化は試合中ずっと続く(やられても戻らない)。
   ※モデルは未設定(透明)。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:35,n:'ルグリーダ',role:'ずっと花咲くぼくたちの桜',col:'#ff5a9e',ic:'🌸',hp:4300,sp:2.5,rl:1.7,sch:6,ad:.5,bc:0xff5a9e,sf:'evoSeed',ss:'evoSup',su:'開花の種',an:'ブルームショット',
 a:{d:720,v:15,rng:8.5,size:.2,evo:0,sf:'evoSeed',
    e1:{n:3,spr:.38,fan:1,d:430,v:13,rng:8,size:.2,pierce:1,evo:1,sf:'evoPetal'},
    e2:{d:1050,v:9,rng:8.5,size:.42,pierce:1,evo:2,blm:1.7,blmd:700,sf:'evoBloom'}},
 s:{evoSup:1,lob:1,d:950,v:6,rng:7.5,size:.4,aoe:1.7,air:7.5,sf:'evoSup'},
 da:'必殺技を使うたびに通常攻撃が進化する。',
 ds:'開花の種を投げて爆発させる。使うたびに通常攻撃が1段階進化する。'});
/* ---------- セレーネ(id36)：近距離で刃を回すアサシン ----------
   通常攻撃「クレセントブレード」: 短めの射程へ三日月の刃を投げる。当たるたびに自分の周りを回る刃が1枚増える(最大3枚・1枚ごとに数秒で消える)。
     回る刃に触れた敵はダメージを受ける。刃の輪の内側(自分のすぐそば)と外側は安全なので、輪の距離を保って戦うのが本命。
     a.bd=回る刃のダメージ / a.br=刃が回る半径 / a.bt=刃が残る秒数
   必殺技「ムーンラッシュ」: 刃を大きく広げて前方へダッシュする。広がった刃はしばらく速く回って周りを切り裂く。
     s.d=ダッシュ自体のダメージ / s.bd=広がった刃のダメージ / s.br=広がった刃の半径 / s.bt=広がっている秒数
   ※モデルは未設定(透明)。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:36,n:'エルカストル',role:'紅い果竜',col:'#0fb5a8',ic:'🌒',hp:4600,sp:2.85,rl:1.4,sch:7,ad:.45,bc:0x0fb5a8,sf:'cresShot',ss:'cresSup',su:'リーフブレーカー',an:'クレセント',
 a:{d:620,v:15,rng:5.67,size:.26,cres:1,bd:240,br:1.65,bt:7},
 s:{cresSup:1,d:550,v:20,rng:6,w:2.2,air:6.5,bd:280,br:2.75,bt:1.5},
 da:'三日月の葉を投げる。当たるたびに、自分の周りを回る刃が1枚増える。回る刃に触れた敵はダメージを受ける。',
 ds:'葉の刃を大きく広げて前方へダッシュする。広がった刃は周りの敵を切り裂く。'});
/* ---------- ドッカン(id37)：自分を撃ち出す大砲 ----------
   通常攻撃は反動で自分が下がる重い砲弾。必殺技は自分自身を発射し、着地地点で爆発する。
   ※モデルは未設定(透明)。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:37,n:'ネビュロスタ',role:'私は大砲よ！',col:'#c94a3a',ic:'🧨',hp:4700,sp:2.35,rl:1.8,sch:6,ad:.6,bc:0x8a4a3a,sf:'cnShot',ss:'cnLand',su:'ジャンプネビュラ',an:'キャノンボール',
 a:{d:880,v:11,rng:8,size:.34,cannon:1,kb:1.1},
 s:{selfLaunch:1,d:1500,rng:9.5,r:2.2,kb:2.4,brk:1.5,air:9,ah:3.4},
 da:'重い砲弾を撃つ。反動で自分が少し後ろへ下がる。',
 ds:'大きく飛んで着地地点で爆発する。'});

/* ---------- ドドン(id38)：地面を叩く近距離タンク ----------
   地面を叩いて地震波を前方へ走らせる。波は壁で止まり、敵を貫通して少し押し戻す。
   ※モデルは未設定(透明)。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:38,n:'ドドン',role:'地面を叩くタンク',col:'#b5762e',ic:'🪨',hp:6200,sp:2.5,rl:1.6,sch:9,ad:.55,bc:0xd98a3a,sf:'quakeShot',ss:'quakeSup',su:'グランドドドン',an:'ドドンウェーブ',
 a:{quakeA:1,wave:1,d:620,v:9,rng:4.6,w:1.7,size:.34,pierce:1,kb:.8},
 s:{quakeSup:1,wave:1,d:850,v:8,rng:7,w:3.2,size:.4,pierce:1,kb:1.6,air:6.5},
 da:'地面を叩いて、地震波を前方へ走らせる。',
 ds:'大きな地震波を前方へ走らせ、敵を押し戻す。'});
/* ---------- スペクタ(id39)：壁を抜ける幽霊 ----------
   近距離の爪攻撃が軸。必殺技の間だけ壁をすり抜けて移動できる(弾は当たる)。
   ※モデルは未設定(透明)。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:39,n:'スペクタ',role:'壁を抜ける幽霊',col:'#8a7ae8',ic:'🌫️',hp:4200,sp:2.85,rl:1.35,sch:8,ad:.45,bc:0xa89aff,sf:'ghClaw',ss:'ghSup',su:'フェイズウォーク',an:'ファントムクロー',
 a:{claw:1,d:640,rng:2.8,spr:1.7,cv:1},
 s:{phase:1,t:3.5,na:1,air:7},
 da:'幽霊の爪で近くの敵を切り裂く。',
 ds:'一定時間、壁をすり抜けて移動できる。'});
/* ---------- マグナ(id40)：磁石を操る中距離コントローラー ----------
   磁石の弾が当たった敵同士が引き合い、ぶつかると追加ダメージ。1人だけでは引き合わない。
   ※モデルは未設定(透明)。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:40,n:'マグナ',role:'磁石を操るコントローラー',col:'#3a5ae8',ic:'🧲',hp:4200,sp:2.67,rl:1.7,sch:10,ad:.5,bc:0x4a6aff,sf:'magShot',ss:'magSup',su:'マグネットバースト',an:'マグネットボルト',
 a:{magA:1,d:560,v:14,rng:8,size:.24,mgt:2.4,mgs:1.55,mgd:120},
 s:{magSup:1,n:3,spr:.55,fan:1,one:1,d:380,v:14,rng:8.5,size:.26,air:8,mgt:3,mgs:2.1,mgd:160},
 da:'磁石の弾を撃つ。当たった敵同士は引き合ってぶつかる。',
 ds:'磁石の弾を扇状に放つ。当たった敵同士は強く引き合う。'});
/* ---------- ツムジ(id41)：風の支援 ----------
   通常攻撃は敵にダメージ・味方の移動速度アップ。必殺技は味方全員の移動速度アップ。速度だけに絞った支援。
   ※モデルは未設定(透明)。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:41,n:'ツムジ',role:'風の支援',col:'#2ec86a',ic:'🍃',hp:4000,sp:2.67,rl:1.5,sch:9,ad:.5,bc:0x3ae88a,sf:'wndShot',ss:'wndSup',su:'テイルウィンド',an:'ウィンドボルト',
 a:{windA:1,d:720,v:14,rng:8.5,size:.22,wt:2.2,ws:.3},
 s:{windSup:1,t:4,ws:.45,na:1,air:8},
 da:'風の弾を撃つ。敵にはダメージ、味方に当たると移動速度が上がる。',
 ds:'味方全員の移動速度を上げる。'});
/* ---------- フラクタ(id42)：分裂弾の遠距離狙撃手 ----------
   弾は狙った距離で扇状に分裂する。分裂する前の弾はダメージを与えないので、距離感が大事。
   ※モデルは未設定(透明)。ガジェット・スターパワー・ハイパーチャージはなし */
CH.push({id:42,n:'フラクタ',role:'分裂弾の狙撃手',col:'#f0c83a',ic:'🔺',hp:4000,sp:2.5,rl:1.7,sch:12,ad:.55,bc:0xffd84a,sf:'splitShot',ss:'splitSup',su:'フラクタルバースト',an:'フラクタルショット',
 a:{splitA:1,d:130,n:5,spr:.95,v:15,rng:9.5,size:.2,fr:3.4,fv:16,smin:1.8},
 s:{splitSup:1,splitA:1,d:150,n:7,spr:1.25,v:16,rng:10.5,size:.24,fr:4,fv:17,smin:1.8,air:9.5},
 da:'狙った場所で扇状に分裂する弾を撃つ。',
 ds:'狙った場所で大きく扇状に分裂する弾を撃つ。'});
/* ---------- ハレ女(id43)：戦場の天気で強さが変わる晴れの自己バフアタッカー ----------
   『雨のちハレ女』のハレ女モチーフ。試合中は天気が 曇り→晴れ→雨→曇り と巡り、
   晴れの間は威力・速度が上がって光線が太く貫通し、雨の間は弱くなる。
   必殺技サンテラス・バーストは大光線＋天気を快晴に変える(敵のハレ女にも影響する読み合い)。
   天気システムはハレ女が試合にいる時だけ有効。相棒モデルなし・モデル未設定(透明) */
CH.push({id:43,n:'ハレ女',role:'晴れで強くなるハレ女',col:'#f5a623',ic:'🌻',hp:4400,sp:2.67,rl:1.6,sch:8,ad:.5,bc:0xffb02e,sf:'hareShot',ss:'hareSup',su:'サンテラス・バースト',an:'ソーラーショット',
 a:{wx:1,d:760,v:16,rng:8.5,size:.24,hr:.34,wsd:900,wrd:620,wcd:980,wsp:.12,wcp:.2,wrp:-.06,wsrng:9.5,wrrng:7.5,wcrng:10,wsrl:1.35,wrrl:1.9,wcrl:1.2,wwt:11,wct:6},
 s:{wxSup:1,d:1700,v:19,rng:9.5,size:.5,hr:.62,pierce:1,air:9},
 da:'日差しの光線を撃つ。戦場の天気が晴れの間は強く、雨の間は弱くなる。',
 ds:'大きな日差しの光線を撃ち、天気を快晴に変える。敵のハレ女も快晴の影響を受ける。'});
/* ---------- 村野さやか(id44)：氷の上を滑るように移動する近〜中距離 ----------
   蓮ノ空・DOLLCHESTRAの村野さやかモチーフ。フィギュアスケーター、青髪。
   移動に慣性があり、加速すると速いが止まるのに時間がかかる。速く滑っているほど通常攻撃が強い。
   必殺技はトリプルアクセルで飛び、敵を巻き込んで連れていく。モデル未設定(透明) */
CH.push({id:44,n:'村野さやか',role:'氷上を舞うフィギュアスケーター',col:'#4a9ae8',ic:'⛸️',hp:4300,sp:2.67,rl:1.5,sch:8,ad:.5,bc:0x9ad8ff,sf:'sayaShot',ss:'sayaSup',su:'トリプルアクセル',an:'氷の刃',
 a:{saya:1,skate:1,d:700,v:16,rng:7.5,size:.22,hr:.32,skv:1.3,ska:2.2,skd:1.15,skb:.25}   /* 前回より最高速度アップ(1.15→1.3倍)・滑りやすく(加速2.4→2.2/減速1.5→1.15で止まるまで長く滑る) */,
 s:{skSup:1,rng:7,r:2.6,cr:1.9,spinD:260,spins:3,d:520,kb:1.6,ah:2.3},   /* トリプルアクセル: 壁・水を飛び越え、巻き込んだ敵を連れて回転ごとにspinD、着地でd */
 da:'氷の上を滑るように移動して氷の刃を撃つ。速く滑っているほど威力が上がる。',
 ds:'壁や水を飛び越えるトリプルアクセル。敵を巻き込んで連れていき、回るたびと着地でダメージを与える。'});
/* シオンレムゥ(id45): 音符モチーフ・黒と白。音符は跳ね返る前は青、跳ね返った後は金。壁で跳ね返るたび大きく強くなり、跳ね返った後も最低ntRマスは飛ぶ。リングを通すと白く光る金色になって破裂する。モデル未設定(透明) */
CH.push({id:45,n:'シオンレムゥ',role:'白と黒の旋律を奏でる音符使い',col:'#2a2a34',ic:'🎵',hp:4300,sp:2.67,rl:1.6,sch:9,ad:.5,bc:0x2a7ae8,sf:'noteShot',ss:'noteSup',su:'レゾナンス・リング',an:'バウンドノート',
 a:{ntA:1,d:680,v:15,rng:9,size:.24,hr:.34,ntB:3,ntD:.5,ntS:.18,ntR:5.5},
 s:{ntSup:1,d:0,rng:5.5,r:1.25,t:15,air:5.5,ntG:.9,ntPd:400,ntPr:3.8,ntPn:6},
 da:'壁に当たると跳ね返る音符を撃つ。跳ね返るたびに大きくなり、威力が上がる。',
 ds:'前に音符のリングを作る。リングを通した通常攻撃は金色になって強くなり、終点や壁で破裂して破片が散らばる。'});

/* 通常攻撃の名前(an)：キャラ選択画面に出る名前。editor.html の「通常攻撃名」で変えられる(balance.js の an が優先)。
   ★ここ(balance.js を反映する前)で an を入れておくと、editor.html が script.js を読んだ時にも初期値として出る */
const ATN=['ウィッチショット','トリプルショット','ショックナックル','ファントムショット','フレイムブレス','ボムトス','手裏剣','ブレインフリーズ','ヒールダート','ブレードスラッシュ','プレゼントロケット','ツインボルト','ノヴァスター','オービット','ヨーヨー','シャイニング','メルトダウン'];
CH.forEach(c=>{if(c.an==null)c.an=ATN[c.id]||'通常攻撃'});

/* ---------- バランス調整ツール(editor.html)の出力 balance.js を反映 ----------
   ★名前系(n=名前 / role=肩書き / an=通常攻撃名 / su=必殺技名 / da・ds=説明文)は balance.js 側を最優先で使う。
     ここの基本定義や models.js 側の名前より balance.js の名前が勝つ(キャラ一覧・詳細・ステータス・VS・キルログ等は
     全部この CH を読むので、ここで決めれば全画面に効く)。balance.js に無い/空の項目だけ基本定義のまま。
     スキン名(models.js の GSK の n)はスキン名として別にそのまま使う。 */
if(window.BALANCE){const L=[],NF=['n','role','an','su','da','ds'];for(const k in BALANCE){const c=CH.find(x=>x.id==k);if(c){const d=balDiff(c,BALANCE[k]);if(d)L.push(d);const bn={};for(const f of NF)bn[f]=c[f];Object.assign(c,BALANCE[k]);for(const f of NF){const v=BALANCE[k][f];c[f]=(typeof v=='string'&&v)?v:bn[f]}}}
 if(L.length)console.info('[balance.js が script.js の値を上書きしています] ※script.js の数値を変えても、ここに出ている項目は balance.js が優先されます\n'+L.join('\n'))}
function balDiff(c,b){const o=[],ob=v=>v&&typeof v==='object'&&!Array.isArray(v),w=(p,x,y)=>{
  if(ob(x)&&ob(y)){for(const k of new Set([...Object.keys(x),...Object.keys(y)]))w(p+'.'+k,x[k],y[k])}
  else if(typeof y!=='string'&&JSON.stringify(x)!==JSON.stringify(y))o.push(p+': '+(x===undefined?'(なし)':JSON.stringify(x))+' → '+(y===undefined?'(削除)':JSON.stringify(y)))};
 for(const k in b)w(k,c[k],b[k]);
 return o.length?'  '+c.n+'\n      '+o.join('\n      '):''}
/* 通常攻撃の発射間隔(秒)：原作のように連打しても即連射できない */
{const AD={0:.65,1:.6,2:.7,3:.9,5:.8,6:.55,7:.65,8:.6,9:.7,10:.9,11:.55,12:.65};for(const c of CH)if(c.ad==null)c.ad=AD[c.id]||.6}
/* 必殺技チャージ: sch=必要ヒット数(原作と同じ。1ヒットごとに 100÷sch % 溜まる)。未指定なら従来のch(ダメージ比例)から換算 */
CH.forEach(c=>{if(c.sch==null)c.sch=Math.max(1,Math.round(100/((c.a.d||300)*(c.ch||.01))))});
const chr=c=>100/c.sch/(c.a.d||300);
function AMX(u){return u.c.a.am||3}   /* 最大弾数(通常は3。チャーリーは1) *//* 継続ダメージ(炎・ゾーンなど)用：ダメージ比例の換算率 */

/* ---------- three 基本 ---------- */
/* ---------- 設定(ホーム右上の歯車)：解像度 / アンチエイリアス / 影 / マップ先読み ----------
   各項目 0=低 1=中 2=高(最高・初期値＝従来と同じ画質)。端末ごとに localStorage('gemrush_cfg') へ保存。
   解像度とマップ先読みはすぐ反映。アンチエイリアスと影は描画の作り直しが必要なので、変更したら再読み込みして反映する(settings.js)。 */
const GCFG=(()=>{const K='gemrush_cfg',IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1),
 /* iPhone/iPad は Safari のメモリ上限が厳しく、初期値が全部「高」だと起動直後に落ちて「問題が繰り返し起きました」になる。→ 初めて開く時は軽め(解像度75%・AAなし・軽い影・先読みなし)から始める。設定画面で上げられる */
 /* PCも初期値は軽め(解像度75%・FXAA・軽い影・先読み1つ)。PCは画面が大きく、影2048+MSAA+先読み5フレームが初期値だと内蔵GPU+RAM8GB級では解像度50%でも重いため。設定画面で上げられる */
 D=IOS?{res:1,aa:0,sh:1,pl:0}:IS_PC?{res:1,aa:1,sh:1,pl:1}:{res:2,aa:2,sh:2,pl:2},
 /* PCで既に保存済みの設定も1回だけ軽めへ寄せる(解像度は75%へ、AA/影/先読みは「中」までに制限)。以後ユーザーが上げた設定は尊重する */
 mig=()=>{try{if(IS_PC&&!localStorage.getItem('gemrush_pc_cfg1')){localStorage.setItem('gemrush_pc_cfg1','1');const o=JSON.parse(localStorage.getItem(K)||'null');if(o){if(!(o.res>=1))o.res=1;if(o.aa>1)o.aa=1;if(o.sh>1)o.sh=1;if(o.pl>1)o.pl=1;localStorage.setItem(K,JSON.stringify(o))}}}catch(e){}},
 rd=()=>{const c={...D};try{const o=JSON.parse(localStorage.getItem(K));if(o)for(const k in D){const v=+o[k];if(v===0||v===1||v===2)c[k]=v}}catch(e){}return c};mig();const boot=rd();let cur={...boot};
 return{K,D,boot,get:k=>cur[k],set(k,v){cur[k]=v;try{localStorage.setItem(K,JSON.stringify(cur))}catch(e){}},sync(){cur=rd()},need:()=>cur.aa!==boot.aa||cur.sh!==boot.sh}})();
/* 解像度：描画サイズの倍率(低50% / 中75% / 高100%)。100%は従来の min(devicePixelRatio,1.75)。影：中=軽い影(1024) 高=従来(2048・なめらか) 低=なし */
/* 自動画質(iPhone以外)：重い時だけ描画の細かさを一時的に下げ、軽くなれば戻す。保存はしない＝設定画面の値は変わらない。AUQ.k=倍率 */
const AUQ={k:1,lv:[1,.9,.8,.7,.6,.5],i:0,dn:0,up:0,blk:0,lu:0,ld:0};   /* 軽量化：段階を細かくして、必要な分だけ下げる(下がり過ぎてぼやけるのを防ぐ) */
const RESM=[.5,.75,1],prOf=()=>Math.max(.5,Math.round(Math.min(devicePixelRatio||1,1.75)*RESM[GCFG.get('res')]*AUQ.k*100)/100),
 SHW=[null,{sm:1024,st:T.PCFShadowMap},{sm:2048,st:T.PCFSoftShadowMap}][GCFG.boot.sh];
/* アンチエイリアス：高=MSAA(従来) / 中=FXAA(下のFXR) / 低=なし */
const R=new T.WebGLRenderer({antialias:GCFG.boot.aa==2,alpha:true,stencil:false,powerPreference:'high-performance'});
const RES={p:prOf()};R.setPixelRatio(RES.p);R.shadowMap.enabled=!!SHW;R.shadowMap.type=SHW?SHW.st:T.PCFSoftShadowMap;R.outputEncoding=T.sRGBEncoding;$('#app').prepend(R.domElement);
/* RZ.small=裏で待機中のフレーム：描画バッファを1x1に縮めてGPUメモリを空ける(手前に出る時に rs() で元に戻す) */
const RZ={small:/[?&]bg=1/.test(location.search)?1:0};
function applyRes(force){const p=prOf();if(p===RES.p&&!force)return;RES.p=p;if(!RZ.small)try{R.setPixelRatio(p)}catch(e){}}   /* 裏のフレームは手前に出る時に反映 */
addEventListener('storage',e=>{if(e.key===GCFG.K){GCFG.sync();applyRes()}});   /* 別のマップ(iframe)の設定画面で変えた時 */
/* FXR(scene,camera)：アンチエイリアス「中」の時だけ FXAA(後処理)で描く。シーンをいったんテクスチャへ描き、輪郭をなめらかにして画面へ出す。
   それ以外は普通の R.render。万一エラーになったら自動で普通の描画に戻る */
const FXR=(()=>{
 if(GCFG.boot.aa!==1)return(sc,c)=>R.render(sc,c);
 let rt=null,bad=false,mat=null,fs=null,fc=null,chk=false;const v2=new T.Vector2();
 const VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
 FS=`uniform sampler2D tDiffuse;uniform vec2 px;varying vec2 vUv;
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){
 vec4 cM=texture2D(tDiffuse,vUv);
 vec4 cNW=texture2D(tDiffuse,vUv+vec2(-1.,-1.)*px),cNE=texture2D(tDiffuse,vUv+vec2(1.,-1.)*px),cSW=texture2D(tDiffuse,vUv+vec2(-1.,1.)*px),cSE=texture2D(tDiffuse,vUv+vec2(1.,1.)*px);
 float lM=lum(cM.rgb),lNW=lum(cNW.rgb),lNE=lum(cNE.rgb),lSW=lum(cSW.rgb),lSE=lum(cSE.rgb);
 float lMin=min(lM,min(min(lNW,lNE),min(lSW,lSE))),lMax=max(lM,max(max(lNW,lNE),max(lSW,lSE)));
 vec2 dir=vec2(-((lNW+lNE)-(lSW+lSE)),(lNW+lSW)-(lNE+lSE));
 float dr=max((lNW+lNE+lSW+lSE)*.03125,.0078125);
 float rc=1./(min(abs(dir.x),abs(dir.y))+dr);
 dir=min(vec2(8.),max(vec2(-8.),dir*rc))*px;
 vec4 a=.5*(texture2D(tDiffuse,vUv+dir*(1./3.-.5))+texture2D(tDiffuse,vUv+dir*(2./3.-.5)));
 vec4 b=a*.5+.25*(texture2D(tDiffuse,vUv+dir*-.5)+texture2D(tDiffuse,vUv+dir*.5));
 float lB=lum(b.rgb);
 gl_FragColor=(lB<lMin||lB>lMax)?a:b;
}`;
 const init=()=>{mat=new T.ShaderMaterial({uniforms:{tDiffuse:{value:null},px:{value:new T.Vector2()}},vertexShader:VS,fragmentShader:FS,depthTest:false,depthWrite:false,blending:T.NoBlending});
  const q=new T.Mesh(new T.PlaneGeometry(2,2),mat);q.frustumCulled=false;fs=new T.Scene();fs.add(q);fc=new T.OrthographicCamera(-1,1,1,-1,0,1)};
 const off=e=>{bad=true;try{R.setRenderTarget(null)}catch(_){}console.error('FXAA を停止しました(通常描画に切替)',e)};
 return(sc,c)=>{
  if(bad){R.render(sc,c);return}
  try{
   if(!mat)init();
   R.getDrawingBufferSize(v2);const w=Math.max(1,v2.x|0),h=Math.max(1,v2.y|0);
   if(!rt){rt=new T.WebGLRenderTarget(w,h,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,format:T.RGBAFormat,depthBuffer:true,stencilBuffer:false});rt.texture.encoding=T.sRGBEncoding;mat.uniforms.tDiffuse.value=rt.texture}
   else if(rt.width!==w||rt.height!==h)rt.setSize(w,h);
   R.setRenderTarget(rt);R.render(sc,c);R.setRenderTarget(null);
   mat.uniforms.px.value.set(1/w,1/h);R.render(fs,fc);
   if(!chk){chk=true;try{const pr=R.properties.get(mat).currentProgram;if(pr&&pr.diagnostics&&pr.diagnostics.runnable===false)off('shader')}catch(e){}}
  }catch(e){off(e);R.render(sc,c)}}})();
const GLS={lost:false,n:0,t:0};   /* WebGLコンテキストの状態(喪失中か・回数・喪失した時刻) */
/* PERF=処理時間の計測(?debug=1 で画面左上に表示)。s=ゲーム処理(step) r=描画命令の発行 f=1フレームの間隔 w=直近の最悪値 sp=50ms超のカクつき回数。
   SHT=影の更新間引き：重い時だけ影を1フレームおきに更新する(動かない壁の影は変わらず、キャラの影は1フレーム遅れるだけで見た目はほぼ同じ) */
const PERF={s:0,r:0,f:16,w:0,sp:0},SHT={on:0,f:0};
const GOV={e:16,t:0},IS_IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);   /* GOV=フレーム時間の監視(iPhoneで重い時に自動で解像度を下げる) */
/* ---------- 診断表示：★普通に遊ぶ時は画面に何も出さない(エラーは記録だけ)。URLに ?debug=1 を付けた時だけ、画面左上にエラーと描画状況を出す ---------- */
window.SKINST=window.SKINST||{ok:0,n:0,ng:0};const SKINST=window.SKINST;
const DIAG=(()=>{const L=[],always=/[?&]debug=1/.test(location.search);let el=null,fr=0,gl=null,last=always?'debug=1 ON (数値は約0.5秒ごとに更新)':'';
 const show=()=>{if(!always)return;try{if(!el){el=document.createElement('pre');el.style.cssText='position:fixed;left:6px;top:56px;max-width:92vw;max-height:62vh;overflow:hidden;margin:0;padding:4px 6px;background:rgba(0,0,0,.75);color:#ff9a9a;font:11px/1.35 monospace;white-space:pre-wrap;word-break:break-all;z-index:99999;pointer-events:none;border-radius:4px;text-align:left';document.body.appendChild(el)}el.textContent=(last?last+'\n':'')+L.slice(-12).join('\n')}catch(e){}};
 const add=s=>{s=String(s).slice(0,260);if(L.length&&L[L.length-1]===s)return;L.push(s);if(L.length>40)L.shift();show()};
 ['error','warn'].forEach(k=>{const o=console[k];console[k]=function(){try{const m=Array.prototype.slice.call(arguments).join(' ');if(k=='error'||/THREE/.test(m))add(k+': '+m)}catch(e){}return o.apply(console,arguments)}});
 addEventListener('error',e=>add('JS: '+e.message+' ('+String(e.filename||'').split('/').pop()+':'+e.lineno+')'));
 addEventListener('unhandledrejection',e=>add('Promise: '+(e.reason&&e.reason.message||e.reason)));
 R.domElement.addEventListener('webglcontextlost',()=>add('WebGL context LOST'));R.domElement.addEventListener('webglcontextrestored',()=>add('WebGL context restored'));
 /* ---- コンテキスト喪失(iPhoneがGPUメモリ不足・描画の詰まりで描画を取り上げる)への対策 ----
    ・喪失中はソロの試合を止める(画面が固まっている間にやられたり、時間切れになったりしないように)
    ・復元後は全部のシェーダーが作り直されるので、そのついでに「影なし・解像度50%」へ下げる(連続で落ちるのを防ぐ。もう再コンパイルは避けられないので追加コストなし)
    ・同じ設定を保存し、次に開いた時も軽い設定で始める(設定画面で戻せる) */
 R.domElement.addEventListener('webglcontextlost',()=>{GLS.lost=true;GLS.n++;GLS.t=performance.now();
  try{GCFG.set('res',0);GCFG.set('sh',0);GCFG.set('aa',0)}catch(e){}},false);
 R.domElement.addEventListener('webglcontextrestored',()=>{GLS.lost=false;
  try{R.shadowMap.enabled=false}catch(e){}
  try{applyRes(true)}catch(e){}
  try{GOV.t=0;GOV.e=16}catch(e){}
  try{if(typeof msg==='function')msg('描画が不安定だったので画質を下げました（設定で戻せます）',2600)}catch(e){}},false);
 if(always)setTimeout(show,0);
 return{add,err(w,e){add(w+': '+(e&&e.message||e)+' | '+String(e&&e.stack||'').split('\n').slice(1,3).join(' ').replace(/https?:\/\/[^ )]*\//g,''))},
  frame(scene){if(!always)return;   /* 通常時は何もしない(getErrorはGPUの完了待ちで一瞬止まるため) */
   if(++fr%30)return;try{gl=gl||R.getContext();const i=R.info,e=gl.getError(),ch=scene.children;let vis=0,ins=0,msh=0;for(const o of ch){if(o.visible)vis++;if(o.isInstancedMesh)ins++;else if(o.isMesh)msh++}
   last='frame='+PERF.f.toFixed(1)+'ms (step '+PERF.s.toFixed(1)+' / render '+PERF.r.toFixed(1)+') worst='+PERF.w.toFixed(0)+' spikes>50ms='+PERF.sp+' pr='+RES.p+(SHT.on?' shadow=half':'')+'\nmap='+MAPID+' draws='+i.render.calls+' tris='+i.render.triangles+' progs='+(i.programs?i.programs.length:'?')+' tex='+i.memory.textures+' geo='+i.memory.geometries+' glErr='+e+' skin='+SKINST.ok+'/'+SKINST.n+(SKINST.ng?' NG='+SKINST.ng:'')+' objs='+ch.length+'(visible '+vis+', instanced '+ins+', mesh '+msh+')';
   PERF.w=0;if(always)show()}catch(x){}}}})();
const gs=new T.Scene(),ps=new T.Scene(),cam=new T.PerspectiveCamera(40,1,.5,90),pc=new T.PerspectiveCamera(35,1,.1,50);
gs.background=new T.Color(THC?0xf7a8cf:THD?0xe3986c:THY?0x2b72dc:THX?0xd5e3ff:THS?0x070a22:0x1b1850);gs.fog=new T.Fog(THC?0xf7a8cf:THD?0xe3986c:THY?0x2b72dc:THX?0xd5e3ff:THS?0x070a22:0x1b1850,KV?170:45,KV?340:95);ps.background=new T.Color(0x1d0f3a);VFX.init(gs,cam);
/* ノックアウト用カメラ：本家のスクリーンショット(2340×1080)から逆算した値。
   画角19.15°の望遠・注視点までの距離42.7マス・見下ろし角53.5°。遠近感が弱く、1マス≒77px(縦1080px時)。
   zm=注視点が行ける端(マップ端から4.93マス内側)。これより奥へは動かず、自陣側の手前の地形(柵・崖)まで画面に入る */
const KCAM={fov:19.15,pt:53.5*Math.PI/180,d:42.74,zm:4.93,mg:5.4,amin:1.7};
var CD=1,JR=64,AW=800,AH=400;const gp=e=>innerHeight>innerWidth?{x:e.clientY,y:innerWidth-e.clientX}:{x:e.clientX,y:e.clientY};
const rs=()=>{const p=innerHeight>innerWidth,w=p?innerHeight:innerWidth,h=p?innerWidth:innerHeight,a=$('#app');a.className=p?'rot':'';a.style.width=w+'px';a.style.height=h+'px';a.style.left=p?innerWidth+'px':'0';if(RZ.small)R.setSize(1,1,false);else R.setSize(w,h);AW=w;AH=h;JR=Math.round(Math.max(44,Math.min(60,Math.min(w,h)*.14)));document.documentElement.style.setProperty('--jr',JR+'px');cam.aspect=pc.aspect=w/h;CD=Math.min(1.7,Math.max(.85,2.4/(w/h)));if(KV){cam.fov=2*Math.atan(Math.tan(KCAM.fov*Math.PI/360)*Math.max(1,KCAM.amin/(w/h)))*180/Math.PI;cam.near=10;cam.far=170}cam.updateProjectionMatrix();pc.updateProjectionMatrix()};addEventListener('resize',rs);rs();
function land(cb){if(IS_PC){cb&&cb();return}if(window.top!==window){try{parent.postMessage({gf:'fs'},'*')}catch(e){}cb&&cb();return}const P=window,D=document;   /* iframe内なら外枠(parent)を全画面にする＝マップ切替で再読み込みしても全画面が続く */
 if(D.fullscreenElement||(land.n=(land.n||0)+1)>4){cb&&cb();return}const d=D.documentElement,L=()=>{try{P.screen.orientation.lock('landscape').catch(()=>{})}catch(e){}cb&&cb()};try{const p=d.requestFullscreen&&d.requestFullscreen();p?p.then(L,L):L()}catch(e){L()}}
addEventListener('pointerup',()=>land());addEventListener('click',()=>land());
const SP=new T.SphereGeometry(1,14,10),CY=new T.CylinderGeometry(1,1,1,14),BX=new T.BoxGeometry(1,1,1),CN=new T.ConeGeometry(1,1,14),TR=new T.TorusGeometry(1,.14,7,18);   /* 軽量化：共通部品の分割数を少し下げる(画面上はほぼ同じ丸さで三角形数が減る) */
const SHARED_GEOMETRIES=new Set([SP,CY,BX,CN,TR]);
const OL=new T.MeshBasicMaterial({color:0x120818,side:T.BackSide});
/* キャラのプレビュー・試合終了時に専用GPUリソースを解放（共有ジオメトリと共通アウトラインは保持） */
function disposeCharacterRoot(root,keepMaterials){if(!root)return;const seenG=new Set(),seenM=new Set(),keep=new Set(keepMaterials||[]);root.traverse(o=>{if(o.isSkinnedMesh&&o.skeleton&&o.skeleton.dispose)o.skeleton.dispose();if(o.geometry&&!SHARED_GEOMETRIES.has(o.geometry)&&!seenG.has(o.geometry)){seenG.add(o.geometry);o.geometry.dispose()}if(o.material){const list=Array.isArray(o.material)?o.material:[o.material];for(const m of list){if(!m||m===OL||(m.userData&&m.userData.ol)||keep.has(m)||seenM.has(m))continue;seenM.add(m);m.dispose()}}})}
function disposeUnit(u){if(!u||!u.root)return;const keep=u.shd?[u.shd.material]:[];disposeCharacterRoot(u.root,keep);[u.root.rg,u.root.dk,u.hb,u.nb,u.gsp,u.ice,u.shd,u.rsm].forEach(o=>{if(o&&!u.root.getObjectById(o.id))disposeCharacterRoot(o,keep)});[u.nb&&u.nb.material&&u.nb.material.map,u.gsp&&u.gsp.material&&u.gsp.material.map].forEach(t=>{if(t&&t.dispose)t.dispose()})}
/* 軽量化：MeshStandardMaterial(PBR)は低スペックGPUで重いので、見た目がほぼ同じMeshPhongMaterialに置換(roughness→shininessに換算) */
const mat=(c,e,r)=>new T.MeshPhongMaterial({color:c,shininess:Math.pow(1-(r||.55),2)*70,specular:0x2a2a2a,emissive:c,emissiveIntensity:e||0});
function P(p,g,c,x,y,z,s,o){o=o||{};const m=new T.Mesh(g,mat(c,o.e,o.r));m.position.set(x,y,z);m.scale.set(...(s||[1,1,1]));if(o.r2)m.rotation.set(...o.r2);m.castShadow=true;m.userData.e=o.e||0;if(!o.no){const l=new T.Mesh(g,OL);l.scale.setScalar(1.08);m.add(l)}p.add(m);return m}
/* 照明の色味はおもちゃテーマだけ強化版、それ以外は元の色味に戻す */
const KL=THY?{a:0xf2f6ff,ai:1,hs:0xeef4ff,hg:0x8a9ad8,hi:.5,dc:0xffffff,di:1.15}
 :THS?{a:0xdde3ff,ai:1,hs:0xd0d8ff,hg:0x6a5aa8,hi:.55,dc:0xe8ecff,di:1.1}   /* 宇宙：月あかりの青白い光 */
 :{a:0xfff4ea,ai:1,hs:0xfff6ee,hg:0xe2a878,hi:.5,dc:0xfff2e0,di:1.15},KC=h=>[(h>>16&255)/255,(h>>8&255)/255,(h&255)/255];
[[ps,.9],[gs,1.05]].forEach(([s,i])=>{if(KV&&s===gs){s.add(new T.AmbientLight(KL.a,KL.ai));s.add(new T.HemisphereLight(KL.hs,KL.hg,KL.hi))}else{s.add(new T.AmbientLight(0x9080d0,i));s.add(new T.HemisphereLight(0xb8a0ff,0x302040,.5))}});
const dl=new T.DirectionalLight(KV?KL.dc:0xfff0e0,KV?KL.di:1.2);dl.castShadow=true;dl.shadow.mapSize.set(SHW?SHW.sm:1024,SHW?SHW.sm:1024);dl.shadow.bias=-.0004;Object.assign(dl.shadow.camera,KV?{left:-15,right:15,top:14,bottom:-14,near:1,far:60}:{left:-15,right:15,top:14,bottom:-14,near:1,far:60});   /* 軽量化：影カメラはプレイヤー追従なので画面範囲+余白で十分。範囲を絞ると影マップの無駄描画が減り、影も少し鮮明になる */gs.add(dl,dl.target);
const dl2=dl.clone();dl2.castShadow=false;   /* ホーム/キャラ選択のプレビューには影を受ける物が無い。cloneで影の設定(2048)まで複製されて毎フレーム無駄な影描画をしていたので止める */
if(KV){dl2.color.setHex(0xfff0e0);dl2.intensity=1.2}dl2.position.set(3,6,5);ps.add(dl2);

/* ---------- マップ ---------- */
/*const hf=["###########","#..........","#..........","#..##...bb.","#..#....bb.","#......#...","#.bb...##..","#.bb....#..","#.....#...b","##..#.##..b","#...#.....b","#.b...bb...","#.b..##b...","#.....#....","#..##....bb","#.....b....","#..bb......"];
const g=[];for(let r=0;r<17;r++){const a=hf[r],f=a+[...a.slice(0,10)].reverse().join('');g[r]=f;g[32-r]=f}
const tile=(x,z)=>x<0||z<0||x>=W||z>=H?'#':g[z][x],solid=(x,z)=>tile(Math.floor(x),Math.floor(z))=='#',inBush=(x,z)=>tile(Math.floor(x),Math.floor(z))=='b';
function tex(a,b,rx,rz){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle=a;x.fillRect(0,0,128,128);for(let i=0;i<280;i++){x.fillStyle=Math.random()<.5?b:'rgba(0,0,0,.2)';x.beginPath();x.arc(Math.random()*128,Math.random()*128,1+Math.random()*7,0,7);x.fill()}const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,rz);t.encoding=T.sRGBEncoding;return t}
const fl=new T.Mesh(new T.PlaneGeometry(W,H),new T.MeshStandardMaterial({map:tex('#5a4a78','#6c5a8e',W/3,H/3),roughness:.95}));fl.rotation.x=-Math.PI/2;fl.position.set(W/2,0,H/2);fl.receiveShadow=true;gs.add(fl);
[[30.5,0x2a7be0],[2.5,0xe03a3a]].forEach(([z,c])=>[8.5,10.5,12.5].forEach(x=>{const m=new T.Mesh(new T.CircleGeometry(.8,24),new T.MeshBasicMaterial({color:c,transparent:true,opacity:.35}));m.rotation.x=-Math.PI/2;m.position.set(x,.02,z);gs.add(m)}));
let wc=0,bc=0;for(let z=0;z<H;z++)for(let x=0;x<W;x++){const t=g[z][x];if(t=='#')wc++;if(t=='b')bc++}
const WM=new T.InstancedMesh(BX,new T.MeshStandardMaterial({map:tex('#ffffff','#dddddd',1,1),roughness:.9}),wc),CM=new T.InstancedMesh(CN,new T.MeshBasicMaterial(),wc),BM=new T.InstancedMesh(SP,mat(0x2fbf4a,.08,.8),bc*3);
WM.castShadow=WM.receiveShadow=true;BM.castShadow=true;
{let w=0,b=0,cr=0;const d=new T.Object3D(),col=new T.Color();
for(let z=0;z<H;z++)for(let x=0;x<W;x++){const t=g[z][x];
 if(t=='#'){const h=1.1+Math.random()*.5;d.position.set(x+.5,h/2,z+.5);d.scale.set(1,h,1);d.rotation.set(0,0,0);d.updateMatrix();WM.setMatrixAt(w,d.matrix);WM.setColorAt(w,col.setHSL(.72+Math.random()*.06,.3,.32+Math.random()*.12));w++;
  const edge=x==0||z==0||x==W-1||z==H-1;if(!edge&&Math.random()<.45){const s=.3+Math.random()*.3;d.position.set(x+.2+Math.random()*.6,h+s*.4,z+.2+Math.random()*.6);d.scale.set(s*.5,s,s*.5);d.rotation.set(0,0,(Math.random()-.5)*.5);d.updateMatrix();CM.setMatrixAt(cr,d.matrix);CM.setColorAt(cr,col.set(Math.random()<.5?0xff6bd6:0x66e8ff));cr++}}
 if(t=='b'){for(let i=0;i<3;i++){const s=.5+Math.random()*.15;d.position.set(x+.25+i*.25+(Math.random()-.5)*.1,.5,z+.3+Math.random()*.4);d.scale.set(s,s*.9,s);d.rotation.set(0,0,0);d.updateMatrix();BM.setMatrixAt(b,d.matrix);BM.setColorAt(b,col.setHSL(.3+Math.random()*.05,.6,.3+Math.random()*.15));b++}}}
CM.count=cr;gs.add(WM,CM,BM)}
const MX=10.5,MZ=16.5;
for(let i=0;i<7;i++){const a=i/7*6.28,r=i?.5+Math.random()*.3:0,s=.35+Math.random()*.4;const m=new T.Mesh(CN,new T.MeshBasicMaterial({color:i%2?0x7dffb0:0x3dffc0}));m.position.set(MX+Math.cos(a)*r,s*.5,MZ+Math.sin(a)*r);m.scale.set(.18,s,.18);m.rotation.z=(Math.random()-.5)*.4;gs.add(m)}
const ml0=0;*/
/* ---------- 新マップ(本家風・縦長)：洞窟ステージ ---------- */
const hf=['###########','#..........','#..........','#.bb..RR...','#.bb..RK...','#.bb.......','#.bbb..CC..','#..bb......','#.....RR.bb','#.CC..RK.bb','#.CC.....bb','#..bbbb....','#..bbbb..RR','#.BB......K','#.RR...bbbb','#.RK...bbbb','#..........'];
const g=[];for(let r=0;r<17;r++){const a=hf[r],f=a+[...a.slice(0,10)].reverse().join('');g[r]=[...f];g[32-r]=[...f]}
const KOH=["FFFFFFFFFFFFFFFFFFFFF", ".....................", ".....................", "..bbW..WbbbbbW..Wbb..", "..bbW..WbbbbbW..Wbb..", "..WWW..WWWWWWW..WWW..", ".....................", ".....................", "bb~~~..~~~~~~~..~~~bb", "bb~~~..~~~~~~~..~~~bb", "bb.................bb", "bb.................bb", "bb...cW..WWW..bbb..bb", "bb..WWW..WW...bbb..bb", "bb.......W.........bb", "bb.................bb", "bb...BW.......WWW..bb", "bb..CCW.......WCC..bb"];
const HSH=["..................bbb", "..................bbb", "..................bbb", ".bbWW........LL...bbb", ".bbWW.....S.......bbb", ".bbb..............bbb", "...................bb", ".......WW..........bb", ".......WW..........bb", ".....bbbWWW.....MM.bb", ".....bbb...........bb", "...WWbbb...........bb", "...WWW.....WWY.......", ".....WW....WPPPP.....", "...........WWW.......", ".........bbbWW.......", "LL.......bbb.......LL"];   /* 強奪(ヘイスト)のマップ：上半分(敵陣)の17行(いちばん下=真ん中の行)。下半分は180°回転して作る。S=金庫 / W=クッキーの壁(壊せる) / b=ブッシュ / L=ロリポップ M=マシュマロ Y=さくらんぼ(通れない・弾も止める・壊せる) / P=ロープ(通れないが弾は通る・壊れない) */
/* マップ選択画面(mapselect.js)の簡易マップ表示用：どちらのマップの地形も文字列の行として持っておく */
const MAPROWS=(()=>{const gm=[],ko=[];for(let r=0;r<17;r++){const a=hf[r],f=a+[...a.slice(0,10)].reverse().join('');gm[r]=f;gm[32-r]=f}for(let r=0;r<18;r++){ko[r]=KOH[r];if(r<17)ko[34-r]=[...KOH[r]].reverse().join('')}const hs=[];for(let r=0;r<17;r++){hs[r]=HSH[r];if(r<16)hs[32-r]=[...HSH[r]].reverse().join('')}const o={gem:gm,ko,hs};MAPS_.forEach(m=>{if(!m.builtin&&m.rows)o[m.id]=m.rows.slice()});return o})();
if(KO){g.length=0;for(let r=0;r<18;r++){g[r]=[...KOH[r]];if(r<17)g[34-r]=[...KOH[r]].reverse()}}
if(HS){g.length=0;for(let r=0;r<17;r++){g[r]=[...HSH[r]];if(r<16)g[32-r]=[...HSH[r]].reverse()}}
if(CMAP){g.length=0;for(const r of CMAP.rows)g.push([...r])}
/* ==========================================================================
   ワープ装置(クリスマステーマ専用)
   ・マップの A〜E の文字 = ワープ装置。同じ文字が2つで1組：A=赤 B=青 C=緑 D=黄 E=紫
     (同じ文字が3個以上ある時は、上の行から順(同じ行は左から)に2個ずつペアにする。余った1個は何も無い床になる)
   ・床なので歩ける・弾も通る。クリスマステーマ以外では何もしない(A〜E はそのテーマの本来の意味のまま)
   ・使い方：装置に stand 秒(=1秒)乗り続けると「起動」して、乗っているキャラが相手の装置へワープする
   ・起動してから open 秒(=2.5秒)は「開いている」：その間は、どちらの装置も乗った瞬間にワープする(敵も味方も)
   ・開いている時間が終わると cool 秒(=4秒)は使えない(装置は灰色)。そのあとまた使える
   ・ワープしてきたキャラは、いったん装置から降りるまでは、その装置では反応しない(すぐ戻されない)
   ・数字を変えたい時は下の C の stand / open / cool を書き換える
   ・マルチ：キャラの位置は持ち主の端末が決める。ワープ(1フレームで大きく動く)は mp-game.js が自動で「ワープ印」を付けて相手の画面にも反映する
   ========================================================================== */
const WARP=(()=>{
 const C={stand:1,open:2.5,cool:4,rad:.62},COL={A:0xff4a5a,B:0x3a8cff,C:0x3ddc6a,D:0xffd23f,E:0xb36bff};
 const o={on:false,C,COL,pads:[],pairs:[],vis:null};
 o.reset=()=>{for(const q of o.pairs){q.st='idle';q.t=0;for(const p of q.pads){p.dw=0;p.on.length=0}}try{for(const u of U)u.wpI=null}catch(e){}};
 if(!THX)return o;
 const by={};
 for(let z=0;z<H;z++)for(let x=0;x<W;x++){const ch=g[z][x];if(ch==='A'||ch==='B'||ch==='C'||ch==='D'||ch==='E'){(by[ch]=by[ch]||[]).push([x,z]);g[z][x]='.'}}   /* 床にもどして、装置の位置は別に持つ */
 for(const ch of Object.keys(by).sort()){const L=by[ch];
  for(let i=0;i+1<L.length;i+=2){const q={ch,col:COL[ch],st:'idle',t:0,pads:[]};   /* st: idle=待機 / open=開いている / cool=使えない */
   for(let k=0;k<2;k++){const c=L[i+k],p={x:c[0]+.5,z:c[1]+.5,tx:c[0],tz:c[1],q,k,dw:0,on:[],v:null};q.pads.push(p);o.pads.push(p)}
   o.pairs.push(q)}}
 o.on=o.pairs.length>0;
 /* ワープできるキャラ：生きている／パワーボックス・タレット・召喚物・跳躍中・捕まり中ではない */
 const ok=u=>u&&u.alive&&!u.isBox&&!u.tur&&!u.sow&&!u.lp&&!u.cc;
 const rr2=C.rad*C.rad;
 function go(u,from){const to=from.q.pads[1-from.k],col=from.q.col;
  const p=typeof chrFree==='function'?chrFree(to.x,to.z):{x:to.x,z:to.z};
  try{VFX.ring(from.x,from.z,.2,1.5,.35,col,.9);fx(from.x,.7,from.z,col,10)}catch(e){}
  u.x=p.x;u.z=p.z;u.iv={x:0,z:0};u.kn=null;u.wpI=to;   /* wpI=いま着いた装置(降りるまで反応しない) */
  try{VFX.ring(to.x,to.z,.2,1.6,.4,col,.95);VFX.burst(to.x,.9,to.z,col,12);snd('prtWarp',to.x,to.z,.8)}catch(e){}}
 o.upd=dt=>{
  for(const q of o.pairs){
   if(q.st==='open'){q.t-=dt;if(q.t<=0){q.st='cool';q.t=C.cool;for(const p of q.pads)try{VFX.ring(p.x,p.z,.3,1.3,.4,0x9aa3b8,.55)}catch(e){}}}
   else if(q.st==='cool'){q.t-=dt;if(q.t<=0){q.st='idle';q.t=0;for(const p of q.pads)try{VFX.ring(p.x,p.z,.2,1.4,.4,q.col,.7)}catch(e){}}}}
  for(const p of o.pads)p.on.length=0;
  for(const u of U){if(!ok(u))continue;
   let hit=null;for(const p of o.pads){const dx=u.x-p.x,dz=u.z-p.z;if(dx*dx+dz*dz<rr2){hit=p;break}}
   if(u.wpI&&u.wpI!==hit)u.wpI=null;                 /* 装置から降りた → また反応する */
   if(!hit||u.wpI===hit)continue;
   hit.on.push(u)}
  for(const q of o.pairs){
   if(q.st==='cool'){for(const p of q.pads)p.dw=0;continue}
   if(q.st==='open'){for(const p of q.pads)for(const u of p.on)if(!u.rem)go(u,p);continue}   /* 開いている間：乗った瞬間にワープ */
   for(const p of q.pads){
    if(!p.on.length){p.dw=Math.max(0,p.dw-dt*2);continue}
    p.dw+=dt;
    if(p.dw>=C.stand&&q.st==='idle'){   /* 起動！両方の装置に乗っているキャラが、それぞれ反対側へ(2人いれば入れ替わる) */
     q.st='open';q.t=C.open;
     const mv=[];for(const r of q.pads){r.dw=0;for(const u of r.on)if(!u.rem)mv.push([u,r])}
     for(const[u,r]of mv)go(u,r)}}}};
 return o})();
/* ホットゾーン：マップの Z のマスが「ゾーン」。つながっている Z(斜めもつながる)ごとに1つのゾーンになる。Z は床として扱う(ゲーム中は '.' に置き換える)。
   Z が1つも無い時は、マップの真ん中に 5×5 のゾーンを自動で置く。lab=マス→ゾーン番号 / zs[].cells=ゾーンのマス / cx,cz=ゾーンの中心 */
const HZZ=(()=>{const o={zs:[],lab:new Map()},cs=[];o.at=(x,z)=>{for(const Z of o.zs){const dx=x-Z.cx,dz=z-Z.cz;if(dx*dx+dz*dz<=Z.r*Z.r)return Z.id}return -1};   /* (x,z)がどのゾーン(丸)の中か。外なら-1 */
 for(let r=0;r<g.length;r++)for(let c=0;c<g[r].length;c++)if(g[r][c]==='Z'){g[r][c]='.';if(HZ)cs.push([c,r])}
 if(!HZ)return o;
 /* マップメーカーで置いた丸いゾーン CMAP.zones=[[x,z,半径],…](マス単位)。Zのマスと違って、ブロックの上にも重ねて置ける */
 const ez=(CMAP&&Array.isArray(CMAP.zones)?CMAP.zones:[]).map(a=>Array.isArray(a)?{x:+a[0],z:+a[1],r:+a[2]}:a&&typeof a=='object'?{x:+a.x,z:+a.z,r:+a.r}:null).filter(e=>e&&isFinite(e.x)&&isFinite(e.z)&&isFinite(e.r)&&e.r>0).slice(0,8).map(e=>({x:Math.max(0,Math.min(W,e.x)),z:Math.max(0,Math.min(H,e.z)),r:Math.max(1,Math.min(12,e.r))}));
 if(!cs.length&&!ez.length){const cx=Math.floor(W/2),cz=Math.floor(H/2);for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)cs.push([cx+b,cz+a])}
 const key=(c,r)=>r*256+c,left=new Map(cs.map(p=>[key(p[0],p[1]),p]));
 while(left.size){const f=left.values().next().value,st=[f],cells=[];left.delete(key(f[0],f[1]));
  while(st.length){const p=st.pop();cells.push(p);for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){if(!dr&&!dc)continue;const k=key(p[0]+dc,p[1]+dr),q=left.get(k);if(q){left.delete(k);st.push(q)}}}
  const id=o.zs.length;let sx=0,sz=0;for(const[c,r]of cells){o.lab.set(key(c,r),id);sx+=c+.5;sz+=r+.5}
  const cx=sx/cells.length,cz=sz/cells.length,rad=Math.max(2.5,Math.sqrt(cells.length/Math.PI));   /* ゾーンは「Zのマスと同じ広さの丸」(小さすぎる時は半径2.5マス) */
  let pk=cells.filter(q=>Math.hypot(q[0]+.5-cx,q[1]+.5-cz)<=rad-.7);if(!pk.length)pk=[cells.reduce((a,b)=>Math.hypot(a[0]+.5-cx,a[1]+.5-cz)<=Math.hypot(b[0]+.5-cx,b[1]+.5-cz)?a:b)];   /* pk=ボットがうろうろする場所(丸の中の床のマス) */
  o.zs.push({id,cells,cx,cz,r:rad,pk})}
 const BLK=ch=>'#RKCBWF~SLMPYXAEDNHcIGTOJQ'.includes(ch);   /* 通れないマス(ボットがうろうろする場所から外す) */
 for(const e of ez){const id=o.zs.length,cx=e.x,cz=e.z,rad=e.r,cells=[];
  for(let r=Math.max(0,Math.floor(cz-rad));r<=Math.min(H-1,Math.floor(cz+rad));r++)for(let c=Math.max(0,Math.floor(cx-rad));c<=Math.min(W-1,Math.floor(cx+rad));c++)if(Math.hypot(c+.5-cx,r+.5-cz)<=rad){cells.push([c,r]);o.lab.set(key(c,r),id)}
  let pk=cells.filter(q=>Math.hypot(q[0]+.5-cx,q[1]+.5-cz)<=rad-.7&&!BLK(g[q[1]][q[0]]));if(!pk.length)pk=cells.filter(q=>!BLK(g[q[1]][q[0]]));if(!pk.length)pk=[[Math.min(W-1,Math.max(0,Math.floor(cx))),Math.min(H-1,Math.max(0,Math.floor(cz)))]];
  o.zs.push({id,cells,cx,cz,r:rad,pk})}
 return o})();
const tile=(x,z)=>x<0||z<0||x>=W||z>=H?'#':g[z][x],/* 当たり判定の文字検索は毎フレーム何万回も呼ばれるので、文字コードの表引きにして高速化(判定結果は同じ) */SOLIDT=((a,t=new Uint8Array(128))=>{for(let i=0;i<a.length;i++)t[a.charCodeAt(i)]=1;return t})('#RKCBWF~SLMPYXAEDNHcIGTOJQ'),BSOLT=((a,t=new Uint8Array(128))=>{for(let i=0;i<a.length;i++)t[a.charCodeAt(i)]=1;return t})('#RKCBWAEDNHLMYcIGTOJQ'),solid=(x,z)=>{const t=tile(Math.floor(x),Math.floor(z)),c=t?t.charCodeAt(0):128;return c<128?SOLIDT[c]===1:'#RKCBWF~SLMPYXAEDNHcIGTOJQ'.includes(t)},bsolid=(x,z)=>{const t=tile(Math.floor(x),Math.floor(z)),c=t?t.charCodeAt(0):128;return c<128?BSOLT[c]===1:'#RKCBWAEDNHLMYcIGTOJQ'.includes(t)},inBush=(x,z)=>tile(Math.floor(x),Math.floor(z))=='b',MX=10.5,MZ=H/2,rnd=Math.random;
/* 強奪の金庫の位置：マップの S のマス(下半分=自分チーム / 上半分=相手チーム)。置いていなければ従来の位置(真ん中の列・奥から4.5マス)に自動で置く。同じ側に2つ以上あれば余りは消す */
const HSP=(()=>{const p=[null,null];if(!HS)return p;for(let z=0;z<H;z++)for(let x=0;x<W;x++)if(g[z][x]==='S'){const t=z+.5>=H/2?0:1;if(p[t])g[z][x]='.';else p[t]={x:x+.5,z:z+.5}}
 if(!p[0]){p[0]={x:10.5,z:H-4.5};g[H-5][10]='S'}if(!p[1]){p[1]={x:10.5,z:4.5};g[4][10]='S'}return p})();
/* 実際のシーン光(環境光+半球光+平行光)の合計。表示したい色を「ライティング後にその色に見える反射率」に直すために使う */
const LU=KV?[0,1,2].map(i=>KC(KL.a)[i]*KL.ai+KC(KL.hs)[i]*KL.hi+KC(KL.dc)[i]*KL.di*.872):[2.0,1.83,2.24],LS=KV?[0,1,2].map(i=>KC(KL.a)[i]*KL.ai+(KC(KL.hs)[i]+KC(KL.hg)[i])/2*KL.hi+KC(KL.dc)[i]*KL.di*.39):[1.29,1.16,1.56],AN=Math.min(IS_PC?2:4,R.capabilities.getMaxAnisotropy())   /* 軽量化：異方性フィルタ8→4(斜めの床のサンプリング負荷を半減。見た目の差はごく小さい) */;
function bakeTex(x,w,h,k){const L=[0,1,2].map(i=>LU[i]*(1-k)+LS[i]*k),d=x.getImageData(0,0,w,h),a=d.data,tb=L.map(l=>{const t=new Uint8ClampedArray(256);for(let i=0;i<256;i++)t[i]=Math.round(255*Math.pow(Math.min(1,Math.pow(i/255,2.2)/l),1/2.2));return t});for(let i=0;i<a.length;i+=4){a[i]=tb[0][a[i]];a[i+1]=tb[1][a[i+1]];a[i+2]=tb[2][a[i+2]]}x.putImageData(d,0,0)}
function cv(w,h,f,rx,ry,k){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');f(x);if(k!=null)bakeTex(x,w,h,k);const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=AN;if(rx)t.repeat.set(rx,ry);return t}
const ln=(x,a,b,c,d)=>{x.beginPath();x.moveTo(a,b);x.lineTo(c,d);x.stroke()};
const DM={},DY=[],bush=[],bd=new T.Object3D(),BSI={},bx=new T.BoxGeometry(1,1,1),std=o=>{const q={...o},r=q.roughness==null?.85:q.roughness;delete q.roughness;delete q.metalness;if(q.shininess==null)q.shininess=Math.pow(1-r,2)*70;if(q.specular==null)q.specular=0x222222;return new T.MeshPhongMaterial(q)};   /* 軽量化：std()はマップ等の静的物用。PBR→Phongでフラグメント負荷を大幅削減(色・テクスチャ・影の受け方は同じ) */
let stageFx,mineBurst,bsKill,mkGem,BM,BS,HSMK,AOC,AQ;   /* HSMK=強奪の金庫モデルを作る関数(下の { } の中で作って、外の強奪ロジックから使う) */
const bp=new T.Mesh(new T.CircleGeometry(1.9,32),new T.MeshBasicMaterial({color:0x26343a,transparent:true,opacity:0,depthWrite:false}));bp.rotation.x=-Math.PI/2;gs.add(bp);
{
/* ===== 乱数・色の道具 ===== */
const sr=(()=>{let s=20261119;return()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}})();
const sv=(a,b)=>a+(b-a)*sr(),ss=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x)};
const hsh=(a,b,c)=>{let h=Math.imul(Math.round(a*997)+31,374761393)^Math.imul(Math.round(b*997)+57,668265263)^Math.imul(Math.round(c*997)+91,1274126177);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296};
const hex3=h=>[(h>>16&255)/255,(h>>8&255)/255,(h&255)/255];
const lmix=(k)=>[0,1,2].map(i=>LU[i]*(1-k)+LS[i]*k);
const dcol=(h,k,m)=>{const c=hex3(h),L=lmix(k||0);m=m||1;return c.map((v,i)=>Math.min(1,Math.pow(v,2.2)*m/L[i]))};   /* 表示色→反射率(リニア) */
const dlin=h=>{const c=hex3(h);return new T.Color(Math.pow(c[0],2.2),Math.pow(c[1],2.2),Math.pow(c[2],2.2))};   /* ライト無し素材用 */
const mix3=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const wrap=(S,f)=>{for(const a of[-S,0,S])for(const b of[-S,0,S])f(a,b)};   /* 継ぎ目なしテクスチャ用 */
const rg=(x,px,py,r,rgb,a)=>{const q=x.createRadialGradient(px,py,0,px,py,r);q.addColorStop(0,`rgba(${rgb},${a})`);q.addColorStop(1,`rgba(${rgb},0)`);x.fillStyle=q;x.fillRect(px-r,py-r,r*2,r*2)};
function soft(p,S,a0){const c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d'),d=x.createImageData(S,S);for(let j=0;j<S;j++)for(let i=0;i<S;i++){const u=(i+.5)/S*2-1,v=(j+.5)/S*2-1,r=Math.pow(Math.pow(Math.abs(u),p)+Math.pow(Math.abs(v),p),1/p),o=(j*S+i)*4;d.data[o]=d.data[o+1]=d.data[o+2]=255;d.data[o+3]=Math.round(255*(1-ss(a0,1,r)))}x.putImageData(d,0,0);return new T.CanvasTexture(c)}
const AOR=soft(4,64,.3),AOT=soft(4,64,.58);AOC=soft(2,64,.25);   /* AOC・AQ は外の蝙蝠(BATSH)でも使うので、上の let で外に出してある */
AQ=new T.PlaneGeometry(1,1);AQ.rotateX(-Math.PI/2);
/* 頂点色を関数で塗る */
function paint(geo,fn){const p=geo.attributes.position,n=geo.attributes.normal,C=new Float32Array(p.count*3);for(let i=0;i<p.count;i++){const c=fn(p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),i);C[i*3]=c[0];C[i*3+1]=c[1];C[i*3+2]=c[2]}geo.setAttribute('color',new T.BufferAttribute(C,3));return geo}
/* 照明補正だけの頂点色(質感はテクスチャ側に持たせる素材用)。下ほど少し暗く */
const comp=(geo,ao)=>paint(geo,(x,y,z,nx,ny)=>{const t=ss(.3,.85,ny),a=ao==null?.28:ao;return mix3(LS.map(l=>(1-a*(.5-y))/l),LU.map(l=>1/l),t)});
/* 角を丸めた立方体(サイズ1)。jit>0 で少し欠けた岩肌にする */
function rbox(r,n,jit,seed){const geo=new T.BoxGeometry(1,1,1,n,n,n),p=geo.attributes.position,nm=geo.attributes.normal,h=.5-r,v=new T.Vector3(),q=new T.Vector3();
 for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const ox=v.x,oy=v.y,oz=v.z;q.set(Math.max(-h,Math.min(h,ox)),Math.max(-h,Math.min(h,oy)),Math.max(-h,Math.min(h,oz)));v.sub(q);const l=v.length();
  if(l>1e-6){v.divideScalar(l);nm.setXYZ(i,v.x,v.y,v.z);v.multiplyScalar(r).add(q)}else v.copy(q);
  if(jit){const k=seed||0;v.x+=(hsh(ox,oy+k,oz)-.5)*jit;v.y+=(hsh(oy,oz+k,ox+3)-.5)*jit*.5;v.z+=(hsh(oz,ox+k,oy+7)-.5)*jit}
  p.setXYZ(i,v.x,v.y,v.z)}
 return geo}
/* 小さな房(草の束)を1つのジオメトリにまとめて、根元→先端のグラデーションを頂点色にする */
function mgc(L,c0,c1,k){const Pp=[],N=[],C=[],a=hex3(c0),b=hex3(c1),LL=lmix(k);for(let q of L){q=q.toNonIndexed();Pp.push(...q.attributes.position.array);N.push(...q.attributes.normal.array)}const r=new T.BufferGeometry();r.setAttribute('position',new T.Float32BufferAttribute(Pp,3));r.setAttribute('normal',new T.Float32BufferAttribute(N,3));for(let i=1;i<Pp.length;i+=3){const t=Math.max(0,Math.min(1,Pp[i]));for(let j=0;j<3;j++)C.push(Math.min(1,Math.pow(a[j]+(b[j]-a[j])*t,2.2)/LL[j]))}r.setAttribute('color',new T.Float32BufferAttribute(C,3));return r}
/* 軽量化：インスタンスの塊に正しいバウンディングスフィアを持たせ、画面外の塊は描画を丸ごと省く(フラスタムカリング)。
   three r128 の InstancedMesh は自動で範囲を計算しないので、ジオメトリを複製して範囲を書き込む(頂点データは共有) */
/* 軽量化：望遠カメラではフラスタム判定だけだと遠くの塊まで全部「画面内」になってしまうので、
   カメラの注視点(cz)から遠い帯は visible=false で描画・影の両方から外す。見える範囲+余白より外だけ隠すので見た目は変わらない */
const CULL=[];
function cullReg(o,z0,z1){CULL.push({o,z0,z1})}
function cullUpd(cz){/* 画面の上下端が地面のどこまで見えるかを画角から計算し、それより外の帯だけ隠す(画面比が変わっても欠けない) */
 const hf=cam.fov*Math.PI/360,kh=KCAM.d*Math.sin(KCAM.pt),kz=KCAM.d*Math.cos(KCAM.pt);
 const north=Math.max(13,kh/Math.tan(Math.max(.15,KCAM.pt-hf))-kz+3),south=Math.max(11,kz-kh/Math.tan(KCAM.pt+hf)+3);
 const a=cz-north,b=cz+south;for(const c of CULL){const v=c.z1>a&&c.z0<b;if(c.o.visible!==v)c.o.visible=v}}
function instSphere(geo,L){if(!geo.boundingSphere)geo.computeBoundingSphere();const gr=geo.boundingSphere?geo.boundingSphere.radius:1;
 let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9,z0=1e9,z1=-1e9,sm=0;
 for(const o of L){x0=Math.min(x0,o.x);x1=Math.max(x1,o.x);y0=Math.min(y0,o.y||0);y1=Math.max(y1,o.y||0);z0=Math.min(z0,o.z);z1=Math.max(z1,o.z);
  const sc=Array.isArray(o.s)?Math.max(o.s[0],o.s[1],o.s[2]):(o.s||1);if(sc>sm)sm=sc}
 const g2=geo.clone();g2.boundingSphere=new T.Sphere(new T.Vector3((x0+x1)/2,(y0+y1)/2,(z0+z1)/2),
  Math.hypot(x1-x0,y1-y0,z1-z0)/2+gr*sm+.1);return g2}
function instOne(geo,mt,L,cs,rc){const m=new T.InstancedMesh(instSphere(geo,L),mt,L.length),d=new T.Object3D(),c=new T.Color();
 L.forEach((o,i)=>{d.position.set(o.x,o.y,o.z);d.scale.set(...o.s);d.rotation.order=o.ro||'XYZ';d.rotation.set(o.rx||0,o.r||0,o.rz||0);d.updateMatrix();m.setMatrixAt(i,d.matrix);if(o.cc)m.setColorAt(i,o.cc);else if(o.c!=null)m.setColorAt(i,c.set(o.c))});
 m.castShadow=cs!==0;m.receiveShadow=rc!==0;gs.add(m);
 {let z0=1e9,z1=-1e9;for(const o of L){z0=Math.min(z0,o.z);z1=Math.max(z1,o.z)}if(z1-z0<20)cullReg(m,z0-1.5,z1+1.5)}
 return m}
function inst(geo,mt,L,cs,rc){
 /* 軽量化：三角形数が多い静的物(サボテン・岩・木箱など)は z方向の帯ごとに分けて置く。
    画面に入っている帯だけ描かれるので、見た目はそのままに描画三角形が大きく減る。
    戻り値は通常メッシュ1つ、分割した時は [[メッシュ,その帯の要素],…] */
 const tri=geo.index?geo.index.count/3:(geo.attributes.position?geo.attributes.position.count/3:0);
 if(L.length>=8&&tri>=36&&tri*L.length>=6000&&!Array.isArray(mt)){
  let z0=1e9,z1=-1e9;for(const o of L){z0=Math.min(z0,o.z);z1=Math.max(z1,o.z)}
  if(z1-z0>12){const bands=new Map();
   for(const o of L){const k=Math.floor(o.x/7)+':'+Math.floor(o.z/7);if(!bands.has(k))bands.set(k,[]);bands.get(k).push(o)}   /* x/z両方向の格子で分けないと、塊の半径が大きくて画面外判定が効かない */
   if(bands.size>1)return[...bands.values()].map(items=>[instOne(geo,mt,items,cs,rc),items])}}
 return instOne(geo,mt,L,cs,rc)}
/* 壊せるブロック用：どのインスタンスがどのマスかを記録(壊れたときに消せるように) */
const regDM=(gm,mt,L,cs,rc)=>{if(!L.length)return null;const r=inst(gm,mt,L,cs,rc);
 const put=(m,items)=>items.forEach((o,i)=>{const k=o.tz*W+o.tx;(DM[k]=DM[k]||{ins:[]}).ins.push([m,i,o])});
 if(Array.isArray(r))r.forEach(([m,items])=>put(m,items));else put(r,L);return r};

/* ===== テクスチャ ===== */
/* 床：暗い赤紫の土。横長のひび割れ・小石・赤い小さな石 */
const FT=KV?null:cv(1024,1024,x=>{const S=1024;x.fillStyle='#6c5462';x.fillRect(0,0,S,S);
 for(let i=0;i<60;i++){const px=sr()*S,py=sr()*S,r=70+sr()*170,hi=sr()<.5;wrap(S,(a,b)=>rg(x,px+a,py+b,r,hi?'142,110,130':'64,40,58',hi?.13:.16))}
 x.lineCap='round';x.lineJoin='round';
 for(let i=0;i<16;i++){let px=sr()*S,py=sr()*S;const pts=[[px,py]],n=7+Math.floor(sr()*7);for(let j=0;j<n;j++){px+=26+sr()*46;py+=(sr()-.5)*14;pts.push([px,py])}
  wrap(S,(a,b)=>{x.beginPath();pts.forEach((q,j)=>x[j?'lineTo':'moveTo'](q[0]+a,q[1]+b+4));x.strokeStyle='rgba(150,118,138,.32)';x.lineWidth=3.5;x.stroke();x.beginPath();pts.forEach((q,j)=>x[j?'lineTo':'moveTo'](q[0]+a,q[1]+b));x.strokeStyle='rgba(48,30,44,.78)';x.lineWidth=3.4;x.stroke()})}
 for(let i=0;i<70;i++){const px=sr()*S,py=sr()*S,rw=3+sr()*7,rh=rw*.6;wrap(S,(a,b)=>{x.fillStyle='rgba(50,32,46,.35)';x.beginPath();x.ellipse(px+a+2,py+b+3,rw,rh,0,0,7);x.fill();x.fillStyle='rgba(140,108,126,.55)';x.beginPath();x.ellipse(px+a,py+b,rw,rh,0,0,7);x.fill()})}
 for(let i=0;i<14;i++){const px=sr()*S,py=sr()*S;wrap(S,(a,b)=>{x.fillStyle='rgba(60,30,40,.4)';x.beginPath();x.arc(px+a+1,py+b+2,6,0,7);x.fill();x.fillStyle='#c9625a';x.beginPath();x.arc(px+a,py+b,5,0,7);x.fill();x.fillStyle='#f08a7e';x.beginPath();x.arc(px+a-1.5,py+b-1.5,2,0,7);x.fill()})}
},W/10.5,H/10.5,0);
/* 岩肌の模様(白黒。色は頂点色で付ける) */
const RT=KV?null:cv(256,256,x=>{x.fillStyle='#f6f4fa';x.fillRect(0,0,256,256);
 for(let i=0;i<46;i++){const px=sr()*256,py=sr()*256,r=14+sr()*38,hi=sr()<.5;wrap(256,(a,b)=>rg(x,px+a,py+b,r,hi?'255,255,255':'110,100,160',hi?.4:.2))}
 x.lineCap='round';x.lineJoin='round';
 for(let i=0;i<9;i++){let px=sr()*256,py=sr()*256;const pts=[[px,py]];for(let j=0;j<4;j++){px+=(sr()-.5)*54;py+=(sr()-.5)*54;pts.push([px,py])}
  wrap(256,(a,b)=>{x.beginPath();pts.forEach((q,j)=>x[j?'lineTo':'moveTo'](q[0]+a+1.5,q[1]+b+1.5));x.strokeStyle='rgba(255,255,255,.55)';x.lineWidth=2;x.stroke();x.beginPath();pts.forEach((q,j)=>x[j?'lineTo':'moveTo'](q[0]+a,q[1]+b));x.strokeStyle='rgba(70,60,120,.5)';x.lineWidth=2.6;x.stroke()})}
 for(let i=0;i<26;i++){const px=sr()*256,py=sr()*256;x.fillStyle='rgba(90,80,140,.25)';x.beginPath();x.arc(px,py,1+sr()*2.4,0,7);x.fill()}
});
/* 木箱 */
const CT=cv(256,256,x=>{x.fillStyle='#f2a93a';x.fillRect(0,0,256,256);
 for(let i=0;i<4;i++){const y=i*64;x.fillStyle=i%2?'#f0a232':'#f8b64e';x.fillRect(0,y,256,64);x.fillStyle='#b9681a';x.fillRect(0,y+60,256,4);x.fillStyle='rgba(255,232,170,.5)';x.fillRect(0,y,256,3)}
 x.lineWidth=1.5;for(let i=0;i<46;i++){x.strokeStyle='rgba(160,90,20,.22)';const y=sr()*256,xx=sr()*200;ln(x,xx,y,xx+30+sr()*50,y+(sr()-.5)*3)}
 x.strokeStyle='#cf7d1e';x.lineWidth=28;x.strokeRect(14,14,228,228);
 x.strokeStyle='#8e4a0e';x.lineWidth=3.5;x.strokeRect(1,1,254,254);x.strokeRect(28,28,200,200);
 x.strokeStyle='#dc8c2c';x.lineWidth=26;ln(x,30,30,226,226);x.strokeStyle='#8e4a0e';x.lineWidth=3.5;ln(x,17,38,218,239);ln(x,38,17,239,218);
 x.strokeStyle='rgba(255,236,176,.55)';x.lineWidth=3;ln(x,30,17,236,222);
 [[16,16],[240,16],[16,240],[240,240]].forEach(([a,b])=>{x.fillStyle='#6a3a10';x.beginPath();x.arc(a,b,5.5,0,7);x.fill();x.fillStyle='#e6b070';x.beginPath();x.arc(a-1.5,b-1.5,1.8,0,7);x.fill()})});
/* 補強ブロック(薄紫の石箱・Xの刻印) */
const XT=KV?null:cv(256,256,x=>{x.fillStyle='#b9aee2';x.fillRect(0,0,256,256);
 for(let i=0;i<40;i++){rg(x,sr()*256,sr()*256,10+sr()*30,sr()<.5?'255,255,255':'110,100,170',.14)}
 x.fillStyle='#d3c9f2';x.fillRect(0,0,256,10);x.fillRect(0,0,10,256);x.fillStyle='#8579c0';x.fillRect(0,246,256,10);x.fillRect(246,0,10,256);
 x.strokeStyle='#7d70bb';x.lineWidth=6;x.strokeRect(18,18,220,220);x.fillStyle='#aa9ed8';x.fillRect(24,24,208,208);x.lineCap='round';
 x.strokeStyle='#6f62ad';x.lineWidth=26;ln(x,54,54,202,202);ln(x,202,54,54,202);x.strokeStyle='#8f84cc';x.lineWidth=16;ln(x,54,52,202,200);ln(x,202,52,54,200);
 x.strokeStyle='rgba(235,228,255,.7)';x.lineWidth=3;ln(x,48,44,196,192);ln(x,208,44,60,192);
 [[16,16],[240,16],[16,240],[240,240]].forEach(([a,b])=>{x.fillStyle='#6d60aa';x.beginPath();x.arc(a,b,5,0,7);x.fill()})});
/* 木の板(足場・枕木・鉱山の枠) */
const WT=cv(256,256,x=>{x.fillStyle='#ea9a3e';x.fillRect(0,0,256,256);
 for(let i=0;i<4;i++){const y=i*64;x.fillStyle=i%2?'#e8963a':'#f0a548';x.fillRect(0,y,256,64);x.fillStyle='#a95a18';x.fillRect(0,y+61,256,3);x.fillStyle='rgba(255,226,160,.5)';x.fillRect(0,y,256,3)}
 x.lineWidth=1.6;for(let i=0;i<60;i++){x.strokeStyle=sr()<.5?'rgba(150,80,16,.28)':'rgba(255,214,140,.3)';const y=sr()*256,xx=sr()*180;ln(x,xx,y,xx+30+sr()*70,y+(sr()-.5)*3)}
 for(let i=0;i<5;i++){const px=sr()*240+8,py=sr()*240+8;x.strokeStyle='rgba(120,60,10,.45)';x.lineWidth=2;x.beginPath();x.ellipse(px,py,6,3.4,0,0,7);x.stroke()}});
/* 樽の側面と上面 */
const BT=cv(256,256,x=>{x.fillStyle='#e8b05a';x.fillRect(0,0,256,256);
 for(let i=0;i<8;i++){x.fillStyle=i%2?'#e0a24c':'#efbc68';x.fillRect(i*32,0,32,256);x.fillStyle='#9c6422';x.fillRect(i*32+29,0,3,256);x.fillStyle='rgba(255,230,170,.4)';x.fillRect(i*32,0,3,256)}
 [[6,34],[110,144],[222,250]].forEach(([a,b])=>{x.fillStyle='#4a4f7c';x.fillRect(0,a,256,b-a);x.fillStyle='#7a80b4';x.fillRect(0,a,256,5);x.fillStyle='#2c2f55';x.fillRect(0,b-5,256,5)})});
const BTT=cv(128,128,x=>{x.fillStyle='#4a4f7c';x.fillRect(0,0,128,128);x.fillStyle='#f3c268';x.beginPath();x.arc(64,64,52,0,7);x.fill();x.strokeStyle='#b97a2c';x.lineWidth=3;for(let r=10;r<52;r+=11){x.beginPath();x.arc(64,64,r,0,7);x.stroke()}x.strokeStyle='rgba(120,60,10,.5)';x.lineWidth=2;ln(x,16,64,112,64);x.strokeStyle='#7a80b4';x.lineWidth=4;x.beginPath();x.arc(64,64,54,0,7);x.stroke()});
/* 洞窟の床(濃い青。薄い輪郭線で岩盤のつなぎ目を描く) */
const CF=KV?null:cv(512,512,x=>{const S=512;x.fillStyle='#2c5cc4';x.fillRect(0,0,S,S);
 const cl=['#2f60c8','#3567d0','#2b58bd','#3a6fd8'];x.lineJoin='round';
 for(let i=0;i<30;i++){const px=sr()*S,py=sr()*S,n=7+Math.floor(sr()*3),R0=38+sr()*60,pts=[];for(let j=0;j<n;j++){const a=j/n*6.283,r=R0*(.7+sr()*.5);pts.push([Math.cos(a)*r,Math.sin(a)*r*.8])}
  wrap(S,(a,b)=>{x.beginPath();pts.forEach((q,j)=>x[j?'lineTo':'moveTo'](px+q[0]+a,py+q[1]+b));x.closePath();x.fillStyle=cl[i%4];x.fill();x.strokeStyle='rgba(120,168,255,.75)';x.lineWidth=3;x.stroke()})}
 for(let i=0;i<60;i++){const px=sr()*S,py=sr()*S,r=2+sr()*5;wrap(S,(a,b)=>{x.fillStyle='rgba(18,34,86,.55)';x.beginPath();x.arc(px+a,py+b,r,0,7);x.fill()})}},9,10,0);
/* 光の柱(下が明るく上へ消えていく) */
const BMT=cv(8,128,x=>{const q=x.createLinearGradient(0,0,0,128);q.addColorStop(0,'rgba(255,150,255,0)');q.addColorStop(.7,'rgba(255,150,255,.55)');q.addColorStop(1,'rgba(255,205,255,1)');x.fillStyle=q;x.fillRect(0,0,8,128)});
const GLOW=cv(64,64,x=>{const r=x.createRadialGradient(32,32,2,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=r;x.fillRect(0,0,64,64)});

/* ===== ジオメトリ ===== */
/* 岩：角が丸く、少し欠けた塊。上面は明るい薄紫、側面は青紫(下ほど暗い) */
const rkPaint=geo=>paint(geo,(x,y,z,nx,ny)=>mix3(mix3(dcol(0x45448c,1),dcol(0x7d79c8,1),Math.max(0,Math.min(1,y+.5))),dcol(0xc4b2ec,0),ss(.3,.85,ny)));
const RGA=rkPaint(rbox(.09,3,.07,1)),RGB=rkPaint(rbox(.07,3,.09,2));   /* 軽量化：丸み分割4→3 */
const CRG=comp(rbox(.07,3,0),.3);
/* 結晶：多面体(平面シェーディング)。面ごとに明るさを変えて立体感を出す */
function crystalGeo(c0,c1,sy){const geo=new T.IcosahedronGeometry(.5,0);geo.scale(1,sy||1.5,1);const p=geo.attributes.position,C=new Float32Array(p.count*3),a=hex3(c0),b=hex3(c1),LL=lmix(.5),n=geo.attributes.normal,hh=.43*(sy||1.5);
 for(let i=0;i<p.count;i+=3){const cx=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3,cy=(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3,cz=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3,lam=Math.max(0,n.getX(i)*.35+n.getY(i)*.8+n.getZ(i)*.45),t=Math.max(0,Math.min(1,(cy+hh)/(hh*2))),f=.72+.5*lam+(hsh(cx,cy,cz)-.5)*.16,c=mix3(a,b,t);
  for(let k=0;k<3;k++)for(let j=0;j<3;j++)C[(i+k)*3+j]=Math.min(1,Math.pow(Math.min(1,c[j]*f),2.2)/LL[j])}
 geo.setAttribute('color',new T.BufferAttribute(C,3));return geo}
/* アメジスト：6角柱＋とがった先端。面ごとに明暗をつけたマゼンタの結晶 */
function amethystGeo(c0,c1){const N=6,LL=lmix(.5),L0=[.35,.8,.45],Pp=[],Cc=[],a0=hex3(c0),b0=hex3(c1);
 const ring=(y,r,rot,k)=>Array.from({length:N},(_,j)=>{const t=j/N*Math.PI*2+rot,q=1+(hsh(j+k,y*7,r*5)-.5)*.2;return[Math.cos(t)*r*q,y,Math.sin(t)*r*q]});
 const R0=ring(-.64,.34,.2,0),R1=ring(.04,.44,.2,3),R2=ring(.38,.27,.5,7),tip=[.03,.66,-.02];
 const tri=(a,b,c)=>{const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],cx=(a[0]+b[0]+c[0])/3,cy=(a[1]+b[1]+c[1])/3,cz=(a[2]+b[2]+c[2])/3;let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];if(n[0]*cx+n[1]*(cy-.0)+n[2]*cz<0){[b,c]=[c,b];n=n.map(q=>-q)}
  const l=Math.hypot(n[0],n[1],n[2])||1,lam=Math.max(0,(n[0]*L0[0]+n[1]*L0[1]+n[2]*L0[2])/l),col=mix3(a0,b0,Math.max(0,Math.min(1,(cy+.64)/1.3))),f=.6+.68*lam+(hsh(cx,cy,cz)-.5)*.22;
  [a,b,c].forEach(p=>{Pp.push(p[0],p[1],p[2]);for(let j=0;j<3;j++)Cc.push(Math.min(1,Math.pow(Math.min(1,col[j]*f),2.2)/LL[j]))})};
 for(let j=0;j<N;j++){const k=(j+1)%N;tri(R0[j],R1[j],R1[k]);tri(R0[j],R1[k],R0[k]);tri(R1[j],R2[j],R2[k]);tri(R1[j],R2[k],R1[k]);tri(R2[j],tip,R2[k]);tri([0,-.64,0],R0[k],R0[j])}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(Pp,3));geo.setAttribute('color',new T.Float32BufferAttribute(Cc,3));geo.computeVertexNormals();return geo}
const CG=amethystGeo(0x7a1aa8,0xf070ff);
/* きらめき(4方向の星) */
const STAR=cv(64,64,x=>{rg(x,32,32,30,'255,255,255',.5);x.fillStyle='#fff';x.beginPath();x.moveTo(32,0);x.quadraticCurveTo(34,30,64,32);x.quadraticCurveTo(34,34,32,64);x.quadraticCurveTo(30,34,0,32);x.quadraticCurveTo(30,30,32,0);x.fill()});
const RKG=crystalGeo(0x1e3478,0x4a6ac4,.8);
/* エメラルド：6角形の双角錐っぽい宝石 */
const GG=(()=>{const R0=[.24,.44,.47,.3,0],Y0=[.5,.28,.1,-.2,-.5],N=6,V=(i,j)=>{const a=(j%N)/N*Math.PI*2+.5,r=R0[i];return[Math.cos(a)*r,Y0[i],Math.sin(a)*r]},Pp=[],Cc=[],L0=[.35,.8,.45],LL=lmix(.5);
 const tri=(a,b,c)=>{const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],cx=(a[0]+b[0]+c[0])/3,cy=(a[1]+b[1]+c[1])/3,cz=(a[2]+b[2]+c[2])/3;let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];if(n[0]*cx+n[1]*(cy-.05)+n[2]*cz<0){[b,c]=[c,b];n=n.map(q=>-q)}
  const l=Math.hypot(n[0],n[1],n[2])||1,lam=Math.max(0,(n[0]*L0[0]+n[1]*L0[1]+n[2]*L0[2])/l),col=mix3(hex3(0x7228d0),hex3(0xd2a8ff),(cy+.5)/1.0),f=.62+.7*lam+(hsh(cx,cy,cz)-.5)*.14;
  [a,b,c].forEach(p=>{Pp.push(p[0],p[1],p[2]);for(let j=0;j<3;j++)Cc.push(Math.min(1,Math.pow(Math.min(1,col[j]*f),2.2)/LL[j]))})};
 for(let i=0;i<4;i++)for(let j=0;j<N;j++){const a=V(i,j),b=V(i,j+1),c=V(i+1,j),d=V(i+1,j+1);if(i==0){tri(a,c,d);tri(a,d,b);tri([0,Y0[0],0],a,b)}else if(i==3)tri(a,c,b);else{tri(a,c,d);tri(a,d,b)}}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(Pp,3));geo.setAttribute('color',new T.Float32BufferAttribute(Cc,3));geo.computeVertexNormals();return geo})();
const GEMM=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,emissive:0x4a18a0,emissiveIntensity:.8,roughness:.22,metalness:.15,flatShading:true});
const GSH=new T.MeshBasicMaterial({map:AOC,color:0x080210,transparent:true,opacity:.6,depthWrite:false}),GGL=new T.MeshBasicMaterial({map:GLOW,color:0xff4ad8,transparent:true,opacity:.6,blending:T.AdditiveBlending,depthWrite:false}),GOL=new T.MeshBasicMaterial({color:dlin(0x260a48),side:T.BackSide}),SSM=new T.SpriteMaterial({map:STAR,blending:T.AdditiveBlending,depthWrite:false,transparent:true});
mkGem=()=>{const g0=new T.Group(),m=new T.Mesh(GG,GEMM),o=new T.Mesh(GG,GOL),s=new T.Sprite(new T.SpriteMaterial({map:GLOW,blending:T.AdditiveBlending,depthWrite:false,transparent:true,color:0xd060ff,opacity:.5})),st=new T.Sprite(SSM),sh=new T.Mesh(AQ,GSH),gl=new T.Mesh(AQ,GGL);
 m.scale.setScalar(.68);o.scale.setScalar(.75);s.scale.set(1.5,1.5,1);st.scale.set(.4,.4,1);st.position.set(-.16,.16,.14);sh.scale.set(.8,1,.8);sh.position.y=-.47;gl.scale.set(1.6,1,1.6);gl.position.y=-.45;g0.add(sh,gl,o,m,s,st);g0.userData.st=st;return g0};
/* 草の束：細い葉をたくさん。根元は濃い青緑、先端は明るい水色 */
const BLD=mgc(Array.from({length:16},(_,i)=>{const a=i/16*6.283+sr()*.5,r=.03+sr()*.3,h=.4+sr()*.3,b=new T.ConeGeometry(.19+sr()*.06,h,3,1,true);b.translate(0,h/2,0);b.rotateX(.1+sr()*.3);b.rotateY(a);b.translate(Math.cos(a)*r,0,Math.sin(a)*r);return b}),0x1c82a0,0x86e8e6,.45);
const BMAT=std({vertexColors:true,roughness:.95,side:2});
/* ノックアウトの草：本家は「ほぼ直立した丸い葉」がマスの中にきっちり収まる。細い円錐を放射状に広げると
   マスの外へ大きくはみ出して見えるので、カメラ(南)側に面を向けた幅広の葉を、小さな束に密集させて作る。
   葉は7頂点・5三角形の扁平な形(根元が細く中ほどが太く先がとがる)。束の広がりは±.14以内、倒れ込みもごく小さい */
const BLK=KV?(()=>{const leaf=(w,h,yaw,lean,ox,oz)=>{const v=[-w*.5,0,0,w*.5,0,0,-w*.64,h*.4,0,w*.64,h*.4,0,-w*.46,h*.72,-h*.03,w*.46,h*.72,-h*.03,0,h,-h*.07],g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex([0,1,2,1,3,2,2,3,4,3,5,4,4,5,6]);g.computeVertexNormals();g.rotateX(lean);g.rotateY(yaw);g.translate(ox,0,oz);return g};
 return mgc(Array.from({length:12},()=>{const a=sr()*6.283,r=.03+sr()*.11;return leaf(.26+sr()*.1,.78+sr()*.26,(sr()-.5)*1.3,-.05+(sr()-.5)*.2,Math.cos(a)*r,Math.sin(a)*r*.8)}),THC?0xb8135a:THY?0x0e8a16:THX?0x86a6e6:THS?0x3b30c0:0xf28a1a,THC?0xff5fa2:THY?0x52f03c:THX?0xf4f9ff:THS?0xa8fff0:0xffd445,.75)})():null;

/* ===== 床 ===== */
if(!KV){
const fl2=new T.Mesh(new T.PlaneGeometry(W,H),std({map:FT,roughness:1}));fl2.rotation.x=-Math.PI/2;fl2.position.set(W/2,0,H/2);fl2.receiveShadow=true;gs.add(fl2);
/* 出撃位置：暗い円盤＋光る輪(本家風) */
(SD?[]:[[SPW.b,0x3aa8ff,0x0a1c5c],[SPW.t,0xff4a4a,0x4c0c14]]).forEach(([pp,c,d])=>pp.forEach(([x,z])=>{const m=new T.Mesh(new T.CircleGeometry(.8,32),new T.MeshBasicMaterial({color:dlin(d),transparent:true,opacity:.6,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.set(x,.02,z);gs.add(m);const r=new T.Mesh(new T.RingGeometry(.66,.82,40),new T.MeshBasicMaterial({color:dlin(c),transparent:true,opacity:.95,depthWrite:false}));r.rotation.x=-Math.PI/2;r.position.set(x,.025,z);gs.add(r)}));
}

/* ===== マスごとの配置 ===== */
const IT={RA:[],RB:[],C:[],K:[],PK:[],AO:[],AC:[],b:[],BP:[],X:[]};
const barrelGeo=(()=>{const pts=[[0,0],[.33,0],[.4,.1],[.45,.32],[.46,.45],[.45,.58],[.4,.8],[.34,.9]].map(p=>new T.Vector2(p[0],p[1]));return new T.LatheGeometry(pts,16)})();
const barrelTop=new T.CircleGeometry(.34,16);barrelTop.rotateX(-Math.PI/2);
const brM=std({map:BT,color:new T.Color(...LS.map(l=>1/l)),roughness:.8,side:2}),btM=std({map:BTT,color:new T.Color(...LU.map(l=>1/l)),roughness:.8});
for(let z=0;z<H;z++)for(let x=0;x<W;x++){const t=g[z][x],X=x+.5,Z=z+.5;
 if(t=='R'){const sy=.28+sr()*.2,sw=.2+sr()*.1,xb=(Math.min(x,W-1-x)*5+Math.min(z,H-1-z)*3)%4==1,ro=Math.floor(sr()*4)*Math.PI/2;
  if(xb)IT.X.push({tx:x,tz:z,x:X,y:.47,z:Z,s:[.94,.94,.94],r:0,c:0xffffff});else(((x+z)&1)?IT.RA:IT.RB).push({tx:x,tz:z,x:X,y:.56,z:Z,s:[.98,1.12,.98],r:ro,c:[0xffffff,0xf0ecff,0xe6e2f8][(x+z)%3]});
  if(sr()<.42&&!xb)IT.PK.push({tx:x,tz:z,x:X+(sr()-.5)*.55,y:1.12+.64*sy-.1,z:Z+(sr()-.5)*.55,s:[sw,sy,sw],rz:(sr()-.5)*.5,c:0xffffff});
  IT.AO.push({tx:x,tz:z,x:X,y:.014,z:Z+.1,s:[1.7,1,1.75]})}
 else if(t=='C'){IT.C.push({tx:x,tz:z,x:X,y:.47,z:Z,s:[.94,.94,.94],r:(sr()-.5)*.1,c:[0xffffff,0xf4efe8,0xece6dc][(x*3+z)%3]});IT.AO.push({tx:x,tz:z,x:X,y:.014,z:Z+.1,s:[1.65,1,1.7]})}
 else if(t=='K'){[[-.22,-.15,.62,.9],[.2,.1,.5,.72],[-.05,.28,.4,.5]].forEach(([ox,oz,w,h])=>{const sy=h*(.9+sr()*.2),sw=w*(.92+sr()*.16);IT.K.push({tx:x,tz:z,x:X+ox,y:.64*sy-.03,z:Z+oz,s:[sw,sy,sw],r:sr()*6,rz:(sr()-.5)*.25,c:[0xffffff,0xf2e8ff,0xffe8f6][Math.floor(sr()*3)]})});IT.AO.push({tx:x,tz:z,x:X,y:.014,z:Z+.08,s:[1.5,1,1.55]})}
 else if(t=='b'){[[.22,.22],[.72,.26],[.47,.5],[.25,.78],[.74,.76]].forEach(([a,b])=>IT.b.push({x:x+a+(rnd()-.5)*.1,z:z+b+(rnd()-.5)*.1,s:.8+rnd()*.3,r:rnd()*6.28}));BSI[z*W+x]=IT.BP.length;IT.BP.push({x:X,y:.03,z:Z,s:KV?[1.12,1,1.12]:[1.3,1,1.3]})}
 else if(t=='B'){const bg=new T.Group();bg.position.set(X,0,Z);gs.add(bg);cullReg(bg,Z-1.2,Z+1.2);DM[z*W+x]={ins:[],obj:bg};const bm=new T.Mesh(barrelGeo,brM),tp=new T.Mesh(barrelTop,btM);bm.castShadow=bm.receiveShadow=true;tp.position.y=.9;bg.add(bm,tp);IT.AC.push({tx:x,tz:z,x:X,y:.014,z:Z+.05,s:[1.4,1,1.4]})}}
const rockM=std({map:RT,vertexColors:true,roughness:.9}),crysM=()=>std({vertexColors:true,flatShading:true,roughness:.25,emissive:0xa020c8,emissiveIntensity:.32});
regDM(RGA,rockM,IT.RA);regDM(RGB,rockM,IT.RB);
regDM(CRG,std({map:CT,vertexColors:true,roughness:.75}),IT.C);regDM(CRG,std({map:XT,vertexColors:true,roughness:.7}),IT.X);
regDM(CG,crysM(),IT.K);regDM(CG,crysM(),IT.PK,0,1);
const aoM=t=>new T.MeshBasicMaterial({map:t,color:THC?dlin(0x5e1744):THD?dlin(0x6e2c1a):THY?dlin(0x14124a):THX?dlin(0x0e1642):THS?dlin(0x06061e):0x0a0310,transparent:true,opacity:KV?.42:.5,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
regDM(AQ,aoM(AOR),IT.AO,0,0);regDM(AQ,aoM(AOC),IT.AC,0,0);
/* 草むら：床に濃い青緑の下地を敷き、葉の束を重ねる */
BS=inst(AQ,new T.MeshBasicMaterial({map:AOT,color:dlin(THC?0xc4175f:THD?0xe5892a:THY?0x16901e:THX?0x9bb8f0:THS?0x4a3cc8:0x1f7f9a),transparent:true,opacity:.85,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),IT.BP,0,0);
bsKill=(tx,tz)=>{const i=BSI[tz*W+tx];if(i!=null){BS.setMatrixAt(i,ZMX);BS.instanceMatrix.needsUpdate=true}};
IT.b.forEach(o=>bush.push({...o,f:0}));
/* 軽量化：ブッシュは620個×60三角形と重いので、z方向の帯ごとに分けて画面外を描かない。
   BM は「全体の番号→(帯メッシュ,帯の中の番号)」に変換する窓口にして、他のコードは今まで通り全体の番号で触れる */
BM=(()=>{const geo=KV?BLK:BLD,bands=new Map(),ix=new Array(bush.length),meshes=[];
 bush.forEach((b,i)=>{const k=Math.floor(b.x/7)+':'+Math.floor(b.z/7);if(!bands.has(k))bands.set(k,[]);bands.get(k).push(i)});
 const col=new T.Color();
 bands.forEach(list=>{const items=list.map(i=>({x:bush[i].x,y:0,z:bush[i].z,s:bush[i].s}));
  const m=new T.InstancedMesh(instSphere(geo,items),BMAT,list.length);m.castShadow=false;
  list.forEach((bi,j)=>{const b=bush[bi];ix[bi]=[m,j];bd.position.set(b.x,0,b.z);bd.rotation.set(0,b.r,0);bd.scale.setScalar(b.s);bd.updateMatrix();
   m.setMatrixAt(j,bd.matrix);const v=.86+sr()*.2;m.setColorAt(j,col.setRGB(v,v,v*(.96+sr()*.08)))});
  meshes.push(m);gs.add(m);{let z0=1e9,z1=-1e9;list.forEach(bi=>{z0=Math.min(z0,bush[bi].z);z1=Math.max(z1,bush[bi].z)});cullReg(m,z0-1,z1+1)}});
 return{meshes,setMatrixAt(i,mtx){const e=ix[i];e[0].setMatrixAt(e[1],mtx);e[0].instanceMatrix.needsUpdate=true},
  snap:()=>meshes.map(m=>m.instanceMatrix.array.slice()),
  restore:a=>meshes.forEach((m,i)=>{m.instanceMatrix.array.set(a[i]);m.instanceMatrix.needsUpdate=true})}})();

/* ===== 線路・木の足場 ===== */
if(!KV){const WL=[],SL=[],wp=(x,y,z,sx,sy,sz,o)=>WL.push({x,y,z,s:[sx,sy,sz],...(o||{})});
[MZ-3,MZ+3].forEach(z=>[0,1].forEach(m=>{const f=x=>m?W-x:x;[-.2,.2].forEach(o=>SL.push({x:f(6.35),y:.1,z:z+o,s:[4.5,.08,.09]}));for(let i=0;i<9;i++)wp(f(4.4+i*.5),.045,z,.22,.07,.84,{r:(sr()-.5)*.1})}));
[7,H-7].forEach(z=>[0,1].forEach(m=>{const f=x=>m?W-x:x,x=f(1.14);wp(x,.8,z-.9,.17,1.6,.17);wp(x,.8,z+.9,.17,1.6,.17);wp(x,1.58,z,.2,.17,2.3);wp(x,.78,z-.45,.1,1.05,.1,{rx:.62});wp(x,.78,z+.45,.1,1.05,.1,{rx:-.62})}));
inst(comp(rbox(.05,2,0),.2),std({map:WT,vertexColors:true,roughness:.85}),WL);
inst(bx,std({color:new T.Color(...dcol(0x8e99bd,.3)),roughness:.45,metalness:.15}),SL);
/* 床に落ちる線路の影 */
inst(AQ,aoM(AOR),[MZ-3,MZ+3].flatMap(z=>[[6.3],[W-6.3]].map(([x])=>({x,y:.012,z,s:[5.2,1,1.6]}))),0,0);
}

/* ===== 鉱山(中央の穴)・光・エメラルドの湧き ===== */
const mine=new T.Group();mine.position.set(MX,0,MZ);gs.add(mine);
{const wd=comp(rbox(.06,3,0),.25),wm=std({map:WT,vertexColors:true,roughness:.85});
 [[0,.19,-.45,1.9,.38,.3],[0,.19,.45,1.9,.38,.3],[-.8,.19,0,.3,.38,.6],[.8,.19,0,.3,.38,.6]].forEach(([x,y,z,w,h,d])=>{const m=new T.Mesh(wd,wm);m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=m.receiveShadow=true;mine.add(m)})}
const mineHoleG=new T.PlaneGeometry(1.3,.6);mineHoleG.rotateX(-Math.PI/2);
const mineHole=new T.Mesh(mineHoleG,new T.MeshBasicMaterial({map:GLOW,color:0xff9cff,transparent:true,opacity:.5,blending:T.AdditiveBlending,depthWrite:false}));mineHole.scale.set(1.7,1,2.1);mineHole.position.y=.3;mine.add(mineHole);
{const h=new T.Mesh(mineHoleG,new T.MeshBasicMaterial({color:dlin(0xc23cf2)}));h.position.y=.2;mine.add(h)}
const mineGround=new T.Mesh(AQ,new T.MeshBasicMaterial({map:GLOW,color:0xff4ad0,transparent:true,opacity:.3,blending:T.AdditiveBlending,depthWrite:false}));mineGround.scale.set(3.8,1,3.2);mineGround.position.set(0,.03,0);mine.add(mineGround);
{const a=new T.Mesh(AQ,aoM(AOR));a.scale.set(2.4,1,1.8);a.position.set(0,.012,.1);mine.add(a)}
const beam=new T.Mesh(new T.CylinderGeometry(.55,.4,3.2,20,1,true),new T.MeshBasicMaterial({map:BMT,color:0xffffff,transparent:true,opacity:.3,depthWrite:false,blending:T.AdditiveBlending,side:2}));beam.position.set(MX,1.8,MZ);gs.add(beam);
const ml=new T.PointLight(0xff60f0,1.6,7);ml.position.set(MX,1.3,MZ);gs.add(ml);
const MS=Array.from({length:14},(_,i)=>{const s=new T.Sprite(new T.SpriteMaterial({map:STAR,color:i%3?0xff9cff:0xffffff,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));s.userData={p:sr(),sp:.35+sr()*.4,ox:(sr()-.5)*1.2,oz:(sr()-.5)*.7,sz:.18+sr()*.22};gs.add(s);return s});

/* ===== 洞窟(ステージの外) ===== */
const CGL=[];
if(!KV){/* 床：濃い青。アリーナから遠いほど暗く */
 const pg=new T.PlaneGeometry(100,120,34,40);pg.rotateX(-Math.PI/2);const pp=pg.attributes.position,cc=new Float32Array(pp.count*3);
 for(let i=0;i<pp.count;i++){const wx=pp.getX(i)+W/2,wz=pp.getZ(i)+H/2,dx=Math.max(0,Math.abs(wx-W/2)-W/2),dz=Math.max(0,Math.abs(wz-H/2)-H/2),f=1-.5*ss(4,30,Math.hypot(dx,dz));cc[i*3]=f;cc[i*3+1]=f;cc[i*3+2]=f}
 pg.setAttribute('color',new T.BufferAttribute(cc,3));const cf=new T.Mesh(pg,std({map:CF,vertexColors:true,roughness:1}));cf.position.set(W/2,-.55,H/2);gs.add(cf);
 /* 岩壁：6角柱をぎっしり並べた崖。根元は暗い藍色、上へ行くほど明るい青紫、頂上は薄いラベンダー */
 const PG=new T.CylinderGeometry(.62,1,1,6,3),p=PG.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=.2;p.setXYZ(i,x*(1+(hsh(x,y,z)-.5)*k*2)+(hsh(z,x,y)-.5)*.1,y+(Math.abs(y)<.49?(hsh(y,z,x)-.5)*.1:0),z*(1+(hsh(y,z,x+1)-.5)*k*2)+(hsh(x,z,y)-.5)*.1)}
 paint(PG,(x,y,z,nx,ny)=>{if(ny>.5)return dcol(0x7d72d2,0);const t=y+.5;return t<.55?mix3(dcol(0x181a5c,1),dcol(0x3b3a9e,1),t/.55):mix3(dcol(0x3b3a9e,1),dcol(0x6a60c6,1),(t-.55)/.45)});
 const PL=[],CY2=[],rows=[{d:.65,st:.78,h:[2.4,3.5],r:[.5,.68],m:1},{d:1.85,st:.95,h:[2.2,3.3],r:[.75,.95],m:.92},{d:3.05,st:1.2,h:[1.8,2.9],r:[.95,1.2],m:.82},{d:6.8,st:3,h:[4,7],r:[1.4,2],m:.6}];
 rows.forEach((rw,ri)=>{const x0=1-rw.d,x1=W-1+rw.d,z0=1-rw.d,z1=H-1+rw.d,add=(x,z,s)=>{const h=sv(rw.h[0],rw.h[1]),r=sv(rw.r[0],rw.r[1]),px=x+(sr()-.5)*rw.st*.6,pz=z+(sr()-.5)*rw.st*.6,tl=ri<3?.08+sr()*.07:0,v=(.82+sr()*.2)*rw.m,o={x:px,y:(h-1.7)/2,z:pz,s:[r,h+1.7,r],r:sr()*6.28,cc:new T.Color(v,v,v*(.95+sr()*.1))};
   if(s=='w'){o.rz=-tl;o.ro='ZYX'}else if(s=='e'){o.rz=tl;o.ro='ZYX'}else if(s=='n')o.rx=tl;else o.rx=-tl;PL.push(o);
   if(ri<2&&sr()<.26){const w=sv(.3,.55),hh=sv(.5,1.1),k=sr();CY2.push({x:px+(sr()-.5)*r*.4,y:h+.64*hh-.12,z:pz+(sr()-.5)*r*.4,s:[w,hh,w],r:sr()*6,rz:(sr()-.5)*.4,cc:k<.5?new T.Color(1,1,1):k<.8?new T.Color(.9,.95,1.05):new T.Color(1.05,.85,1)})}};
  for(let z=z0;z<=z1;z+=rw.st){add(x0,z,'w');add(x1,z,'e')}for(let x=x0+rw.st;x<x1-rw.st*.5;x+=rw.st){add(x,z0,'n');add(x,z1,'s')}});
 inst(PG,std({vertexColors:true,flatShading:true,roughness:.95}),PL,0,0);
 /* 洞窟の床に散らばる：ピンクの大きな結晶・青い岩・水色の草・木の板 */
 const CY3=[],RK3=[],TF=[],WB=[],per=(d)=>{const a=sr()*(2*(W+H+4*d)),q=W+2*d,w=H+2*d;let x,z;if(a<q){x=-d+a;z=-d}else if(a<q+w){x=W+d;z=-d+(a-q)}else if(a<2*q+w){x=W+d-(a-q-w);z=H+d}else{x=-d;z=H+d-(a-2*q-w)}return[x,z]};
 for(let i=0;i<40;i++){const [x,z]=per(sv(4.6,9.5)),k=sr();
  if(k<.4){const w=sv(.7,1.5),hh=sv(1.2,2.6);CY3.push({x,y:-.5+.64*hh-.1,z,s:[w,hh,w],r:sr()*6,rz:(sr()-.5)*.3,cc:new T.Color(1,1,1)})}
  else if(k<.65){const w=sv(.5,1.3);RK3.push({x,y:-.5+.3*w,z,s:[w,w*.8,w],r:sr()*6,cc:new T.Color(1,1,1)})}
  else if(k<.9)TF.push({x,y:-.52,z,s:[.8,.8,.8],r:sr()*6,cc:new T.Color(.7,.8,.8)});
  else WB.push({x,y:-.43,z,s:[sv(1.8,2.8),.1,sv(.7,1)],r:sr()*3,c:0xffffff})}
 inst(CG,crysM(),CY2,0,0);const cm3=inst(CG,crysM(),CY3,0,0);inst(RKG,std({vertexColors:true,flatShading:true,roughness:.8}),RK3,0,0);inst(BLD,BMAT,TF,0,0);
 inst(comp(rbox(.05,2,0),.2),std({map:WT,vertexColors:true,roughness:.85}),WB,0,0);
 CY3.slice(0,10).forEach(o=>{const s=new T.Sprite(new T.SpriteMaterial({map:GLOW,color:0xff7aff,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.35}));s.position.set(o.x,o.y+.3,o.z);s.scale.set(o.s[0]*3.4,o.s[0]*3.4,1);gs.add(s);CGL.push(s)})}

/* ===== 毎フレームの演出(光の柱・きらめき・エメラルドの出現) ===== */
let sx=0,mb=0;
mineBurst=()=>{mb=1};
stageFx=dt=>{sx+=dt;mb=Math.max(0,mb-dt*1.5);const k=mb;
 beam.material.opacity=.13+.04*Math.sin(sx*2.4)+k*.45;beam.scale.set(1+k*.35,1,1+k*.35);
 mineGround.material.opacity=.3+.06*Math.sin(sx*3)+k*.45;mineHole.material.opacity=.5+.12*Math.sin(sx*3.4)+k*.4;ml.intensity=1.5+.3*Math.sin(sx*3.7)+k*2.6;
 for(const s of MS){const u=s.userData;u.p=(u.p+dt*u.sp*(1+k*1.5))%1;s.position.set(MX+u.ox*(.6+u.p),.4+u.p*1.7,MZ+u.oz*(.6+u.p));s.material.opacity=Math.sin(u.p*Math.PI)*(.55+k*.4);const z=u.sz*(1.1-.5*u.p);s.scale.set(z,z,1)}
 for(const q of G){q.age=(q.age||0)+dt;const a=Math.min(1,q.age*5),e=1-Math.pow(1-a,3);q.m.scale.setScalar(.15+.85*e*(1+.18*Math.sin(a*Math.PI)));const st=q.m.userData.st;if(st)st.scale.setScalar(.12+.5*(.5+.5*Math.sin(sx*6+q.o*5)))}
 CGL.forEach((s,i)=>{s.material.opacity=.32+.12*Math.sin(sx*1.7+i*1.3)})};

/* ===== 砂漠テーマ：本家ノックアウトの砂漠の見た目(21×35)。ルールが何でも、テーマが 'desert' の時にこの見た目になる ===== */
if(THD){
 const WH=1.2,LOW=-2.3,V3=(x,y,z)=>new T.Vector3(x,y,z);
 const mx=(px,py,pz,sx,sy,sz,rx,ry,rz)=>new T.Matrix4().compose(V3(px,py,pz),new T.Quaternion().setFromEuler(new T.Euler(rx||0,ry||0,rz||0)),V3(sx==null?1:sx,sy==null?1:sy,sz==null?1:sz));
 const gc=(a,b,t,k)=>mix3(dcol(a,k),dcol(b,k),Math.max(0,Math.min(1,t)));
 /* 部品を1つのジオメトリに結合(頂点色つき)。色関数には「変形前の座標・変形後の法線・変形後の座標」を渡す */
 const mrg=L=>{const Q=L.map(([geo,m,fn])=>{const q=geo.index?geo.toNonIndexed():geo.clone();const p0=Float32Array.from(q.attributes.position.array);q.applyMatrix4(m);return[q,p0,fn]});let n=0;Q.forEach(([q])=>{n+=q.attributes.position.count});
  const P=new Float32Array(n*3),N=new Float32Array(n*3),C=new Float32Array(n*3);let o=0;
  for(const[q,p0,fn]of Q){const p=q.attributes.position.array,nm=q.attributes.normal.array,k=q.attributes.position.count;
   for(let i=0;i<k;i++){const j=i*3,t=(o+i)*3,c=fn(p0[j],p0[j+1],p0[j+2],nm[j],nm[j+1],nm[j+2],p[j],p[j+1],p[j+2]);P[t]=p[j];P[t+1]=p[j+1];P[t+2]=p[j+2];N[t]=nm[j];N[t+1]=nm[j+1];N[t+2]=nm[j+2];C[t]=c[0];C[t+1]=c[1];C[t+2]=c[2]}o+=k}
  const r=new T.BufferGeometry();r.setAttribute('position',new T.BufferAttribute(P,3));r.setAttribute('normal',new T.BufferAttribute(N,3));r.setAttribute('color',new T.BufferAttribute(C,3));return r};

 /* ---------- テクスチャ ---------- */
 const poly=(x,pts,px,py,a,b)=>{x.beginPath();pts.forEach((q,j)=>x[j?'lineTo':'moveTo'](px+q[0]+a,py+q[1]+b));x.closePath()};
 /* 砂の地面：サーモンオレンジ。うねる細い線・平たい石・小石 */
 const SAND=cv(1024,1024,x=>{const S=1024;x.fillStyle='#f4a775';x.fillRect(0,0,S,S);
  for(let i=0;i<54;i++){const px=sr()*S,py=sr()*S,r=70+sr()*170,hi=sr()<.55;wrap(S,(a,b)=>rg(x,px+a,py+b,r,hi?'255,200,152':'224,130,90',hi?.22:.15))}
  x.lineCap='round';x.lineJoin='round';
  for(let i=0;i<6;i++){let px=sr()*S,py=sr()*S,d=sr()*6.28;const pts=[[px,py]],n=8+Math.floor(sr()*6);for(let j=0;j<n;j++){d+=(sr()-.5)*.8;px+=Math.cos(d)*38;py+=Math.sin(d)*22;pts.push([px,py])}
   wrap(S,(a,b)=>{x.beginPath();pts.forEach((q,j)=>x[j?'lineTo':'moveTo'](q[0]+a,q[1]+b+4));x.strokeStyle='rgba(255,210,170,.5)';x.lineWidth=4.5;x.stroke();x.beginPath();pts.forEach((q,j)=>x[j?'lineTo':'moveTo'](q[0]+a,q[1]+b));x.strokeStyle='rgba(222,126,86,.6)';x.lineWidth=4;x.stroke()})}
  for(let i=0;i<7;i++){const px=sr()*S,py=sr()*S,r=36+sr()*30,rot=sr()*6.28,pts=[];for(let j=0;j<5;j++){const a=rot+j/5*6.283,q=.8+sr()*.34;pts.push([Math.cos(a)*r*q,Math.sin(a)*r*q*.9])}
   wrap(S,(a,b)=>{poly(x,pts,px,py,a+2,b+5);x.fillStyle='rgba(200,108,72,.5)';x.fill();poly(x,pts,px,py,a,b);x.fillStyle='#f7ba90';x.fill();x.strokeStyle='rgba(222,128,88,.95)';x.lineWidth=2.6;x.stroke();poly(x,pts.map(q=>[q[0]*.55-r*.12,q[1]*.55-r*.1]),px,py,a,b);x.fillStyle='rgba(255,226,196,.35)';x.fill()})}
  for(let i=0;i<14;i++){const px=sr()*S,py=sr()*S,r=2+sr()*4;wrap(S,(a,b)=>{x.fillStyle='rgba(196,104,70,.45)';x.beginPath();x.arc(px+a+1,py+b+2,r,0,7);x.fill();x.fillStyle='#f9c39c';x.beginPath();x.arc(px+a,py+b,r,0,7);x.fill()})}
 },1,1,0);
 /* 壁・崖の地層(横縞。上から順に色を重ねる) */
 const wv=(xk,i)=>Math.sin(xk*.05+i*2.1)*3.5+Math.sin(xk*.13+i*5)*2;
 const strata=(pal,k,rim)=>cv(256,256,x=>{const S=256;x.fillStyle=pal[pal.length-1][0];x.fillRect(0,0,S,S);let y0=0;
  pal.forEach((p,i)=>{const yy=y0*S;y0+=p[1];x.beginPath();x.moveTo(0,S);for(let xk=0;xk<=S;xk+=8)x.lineTo(xk,yy+(i?wv(xk,i):0));x.lineTo(S,S);x.closePath();x.fillStyle=p[0];x.fill();
   if(i){x.lineWidth=3;x.strokeStyle='rgba(255,206,170,.3)';x.beginPath();for(let xk=0;xk<=S;xk+=8)x[xk?'lineTo':'moveTo'](xk,yy+wv(xk,i)+2);x.stroke();x.lineWidth=2.6;x.strokeStyle='rgba(32,10,4,.42)';x.beginPath();for(let xk=0;xk<=S;xk+=8)x[xk?'lineTo':'moveTo'](xk,yy+wv(xk,i)-1.5);x.stroke()}});
  x.fillStyle=rim;x.fillRect(0,0,S,9);x.fillStyle='rgba(255,226,196,.28)';x.fillRect(0,9,S,3);
  for(let i=0;i<90;i++){x.fillStyle=sr()<.5?'rgba(255,200,160,.22)':'rgba(40,14,6,.22)';x.beginPath();x.arc(sr()*S,sr()*S,1+sr()*2.4,0,7);x.fill()}
  x.fillStyle='rgba(30,10,4,.5)';x.fillRect(0,0,3,S);x.fillRect(S-3,0,3,S)},1,1,k);
 const WPAL=[['#bd6a40',.2],['#8c4a2b',.14],['#a95b34',.17],['#6b3721',.15],['#96532f',.18],['#5c2e1b',.16]];
 const CPAL=[['#e2786a',.22],['#c05b4c',.14],['#d26b58',.18],['#a84b3e',.16],['#c55d4d',.16],['#8e3c33',.14]];
 /* 壁の上面：赤橙。小さな割れ目のしるし */
 const WTOP=cv(256,256,x=>{x.fillStyle='#ec7557';x.fillRect(0,0,256,256);
  for(let i=0;i<14;i++){const px=sr()*256,py=sr()*256,r=24+sr()*50,hi=sr()<.5;wrap(256,(a,b)=>rg(x,px+a,py+b,r,hi?'255,150,118':'196,84,60',hi?.16:.14))}
  x.lineCap='round';x.lineJoin='round';
  for(let i=0;i<3;i++){const px=26+sr()*190,py=26+sr()*190;x.strokeStyle='rgba(172,72,50,.9)';x.lineWidth=4.2;x.beginPath();x.arc(px,py,9,Math.PI*1.08,Math.PI*1.92);x.stroke();x.beginPath();x.arc(px+16,py+4,8,Math.PI*1.08,Math.PI*1.92);x.stroke();x.strokeStyle='rgba(255,170,140,.45)';x.lineWidth=2;x.beginPath();x.arc(px,py+4,9,Math.PI*1.1,Math.PI*1.9);x.stroke()}},1,1,0);
 /* 水面のきらめき */
 const SHINE=cv(128,128,x=>{x.lineCap='round';for(let i=0;i<5;i++){const px=sr()*128,py=sr()*128,l=18+sr()*22;wrap(128,(a,b)=>{x.strokeStyle='rgba(255,255,255,.55)';x.lineWidth=3+sr()*2;x.beginPath();x.moveTo(px+a,py+b);x.lineTo(px+a+l,py+b-l*.35);x.stroke()})}},1/3,1/3);

 /* ---------- 地面：台地(アリーナ)と、その外の低地 ---------- */
 {const t1=SAND,t2=SAND.clone();t2.needsUpdate=true;t1.repeat.set((W+.1)/10.5,(H+1.1)/10.5);t2.repeat.set(150/10.5,170/10.5);
  const pl=new T.Mesh(new T.PlaneGeometry(W+.1,H+1.1),std({map:t1,roughness:1}));pl.rotation.x=-Math.PI/2;pl.position.set(W/2,0,H/2);pl.receiveShadow=true;gs.add(pl);
  const lw=new T.Mesh(new T.PlaneGeometry(150,170),std({map:t2,roughness:1,color:new T.Color(.92,.84,.8)}));lw.rotation.x=-Math.PI/2;lw.position.set(W/2,LOW,H/2);lw.receiveShadow=true;gs.add(lw)}

 /* ---------- 壁(赤い岩ブロック)・柵・サボテン(マスごとの配置) ---------- */
 const WSM=[0,1].map(i=>std({map:strata(WPAL,1,'#d6804f'),roughness:.95})),WTM=std({map:WTOP,roughness:.95});
 const wl=[[],[]],fl=[],ao=[],aow=[],cs=[];
 /* 内側の壁(W)とマップ内のサボテン(c)は「壁を壊せる攻撃(brk を持つ攻撃)」で壊れる。どちらも移動も弾も止める壁判定で、tx,tz を持たせて regDM に登録してあり、通常攻撃では壊れない(外周・柵・水は壊れない)。アリーナ外の飾りサボテンは判定なし・壊れない */
 for(let z=0;z<H;z++)for(let x=0;x<W;x++){const t=g[z][x],X=x+.5,Z=z+.5;
  if(t=='W'){wl[(x*7+z*3)&1].push({tx:x,tz:z,x:X,y:WH/2,z:Z,s:[1,WH,1],r:Math.floor(sr()*4)*Math.PI/2});aow.push({tx:x,tz:z,x:X,y:.014,z:Z+.12,s:[1.75,1,1.8]})}
  else if(t=='c')cs.push({tx:x,tz:z,x:X,y:0,z:Z+.05,s:[1.2,1.2,1.2],r:sr()*6.28})}
 /* 柵：マップの縁(Fのマス)の外寄りに立てる。本家は自陣側でz=35.0(Fのマスの外縁)。杭は1.3と2.0マスを交互に空ける */
 const fp=[],fr=[];
 [.02,H-.02].forEach(zz=>{const xs=[];let px=.55,i=0;while(px<W-.5){xs.push(px+(sr()-.5)*.1);px+=i++%2?1.3:2.0}xs.push(W-.5);
  xs.forEach(x=>{fp.push({x,y:0,z:zz,s:[1,.94+sr()*.14,1],r:sr()*6.28});ao.push({x,y:.014,z:zz+.06,s:[1.5,1,1.3]})});
  for(let k=0;k<xs.length-1;k++){const a=xs[k],b=xs[k+1];[.52,.86].forEach(y=>fr.push({x:(a+b)/2,y,z:zz,s:[b-a,1,1],r:(sr()-.5)*.02}))}});
 /* マップの中に置いた柵(F)：1行目と最終行は上の外周の柵が描かれるので除き、それ以外のFのマスに杭＋横木を立てる。
    当たり判定はマス全体にあるので、見た目もマスいっぱいに(ヨコにつながっていればヨコ、タテだけにつながっていればタテの向き) */
 {const isF=(x,z)=>x>=0&&z>=0&&x<W&&z<H&&g[z][x]=='F',inner=(x,z)=>isF(x,z)&&z>0&&z<H-1,
   horiz=(x,z)=>inner(x-1,z)||inner(x+1,z)||!(inner(x,z-1)||inner(x,z+1)),
   post=(x,z)=>{fp.push({x,y:0,z,s:[1,.94+sr()*.14,1],r:sr()*6.28});ao.push({x,y:.014,z:z+.06,s:[1.5,1,1.3]})},
   run=(x0,z0,len,vert)=>{const pd=.32,n=Math.max(1,Math.round((len-2*pd)/1.15)),pts=[];
    for(let i=0;i<=n;i++){const t=pd+(len-2*pd)*i/n;pts.push(vert?[x0+.5,z0+t]:[x0+t,z0+.5])}
    pts.forEach(q=>post(q[0],q[1]));
    for(let k=0;k<n;k++){const a=pts[k],b=pts[k+1];[.52,.86].forEach(y=>fr.push({x:(a[0]+b[0])/2,y,z:(a[1]+b[1])/2,s:[Math.hypot(b[0]-a[0],b[1]-a[1]),1,1],r:vert?Math.PI/2:(sr()-.5)*.02}))}};
  for(let z=1;z<H-1;z++)for(let x=0;x<W;x++){if(!inner(x,z)||!horiz(x,z)||(inner(x-1,z)&&horiz(x-1,z)))continue;let l=1;while(inner(x+l,z)&&horiz(x+l,z))l++;run(x,z,l,false)}
  for(let x=0;x<W;x++)for(let z=1;z<H-1;z++){if(!inner(x,z)||horiz(x,z)||(inner(x,z-1)&&!horiz(x,z-1)))continue;let l=1;while(inner(x,z+l)&&!horiz(x,z+l))l++;run(x,z,l,true)}}
 [0,1].forEach(i=>regDM(BX,[WSM[i],WSM[i],WTM,WSM[i],WSM[i],WSM[i]],wl[i]));
 {const AOM=new T.MeshBasicMaterial({map:AOR,color:dlin(0x6e2c1a),transparent:true,opacity:.42,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  inst(AQ,AOM,ao,0,0);regDM(AQ,AOM,aow,0,0)/* 壁の足もとの影も、壁といっしょに消える */}
 const VM=std({vertexColors:true,roughness:.85}),VMF=std({vertexColors:true,roughness:.85,flatShading:true});

 /* 丸太の柵：太めの杭(渦巻きの切り口)＋横木＋縄。杭は直径.6・高さ1.25(本家の画面比から) */
 const [postG,railG]=(()=>{const wd=(wy,nx,ny)=>mix3(dcol(0xa4633a,1),dcol(0xd8a060,0),ss(.3,.85,ny)).map(v=>v*(.8+.2*Math.min(1,wy/.5)));
  return[mrg([[new T.CylinderGeometry(.27,.31,1.25,12),mx(0,.625,0),(a,b,c,nx,ny,nz,wx,wy)=>wd(wy,nx,ny)],
   [new T.CylinderGeometry(.275,.275,.07,12),mx(0,1.25,0),()=>dcol(0xe8b878,0)],[new T.CylinderGeometry(.17,.17,.08,12),mx(0,1.265,0),()=>dcol(0xf8dca6,0)],
   [new T.TorusGeometry(.3,.045,6,14),mx(0,.9,0,1,1,1,Math.PI/2,0,0),()=>dcol(0xd8b070,.5)]]),
   mrg([[new T.BoxGeometry(1,.14,.12),mx(0,0,0),(a,b,c,nx,ny,nz,wx,wy)=>wd(wy+.5,nx,ny)]])]})();
 inst(postG,VM,fp);inst(railG,VM,fr);

 /* ---------- 池(水)：茶色い縁＋明るい青。まとまりごとに角丸の長方形 ---------- */
 const rrS=(w,h,r)=>{const s=new T.Shape(),a=-w/2,b=-h/2;s.moveTo(a+r,b);s.lineTo(a+w-r,b);s.absarc(a+w-r,b+r,r,-Math.PI/2,0,false);s.lineTo(a+w,b+h-r);s.absarc(a+w-r,b+h-r,r,0,Math.PI/2,false);s.lineTo(a+r,b+h);s.absarc(a+r,b+h-r,r,Math.PI/2,Math.PI,false);s.lineTo(a,b+r);s.absarc(a+r,b+r,r,Math.PI,Math.PI*1.5,false);return s};
 const ringS=(w1,h1,r1,w2,h2,r2)=>{const s=rrS(w1,h1,r1);s.holes.push(rrS(w2,h2,r2));return s};
 const SH=SHINE,flat=(geo)=>{geo.rotateX(-Math.PI/2);return geo};
  /* 水：マスの形のとおりに描く。つながった水のかたまりの「外周」をたどって角丸にする(外接四角形にはしない)。
     1マスだけの水は1マスの角丸、L字や十字なら本家のようにそのままの形になり、水でないマス(たる・木箱・床)が水の中に入ることはない */
  {const isW=(x,z)=>x>=0&&z>=0&&x<W&&z<H&&g[z][x]=='~',Vk=(x,z)=>x+','+z,seen=new Set(),grp=new T.Group();gs.add(grp);
   const corners=vs=>{const n=vs.length,o=[];for(let i=0;i<n;i++){const p=vs[(i+n-1)%n],c=vs[i];if(p.dx!=c.dx||p.dz!=c.dz)o.push({x:c.x,z:c.z,ix:p.dx,iz:p.dz,ox:c.dx,oz:c.dz})}return o};
   const area=cs=>{let a=0;cs.forEach((c,i)=>{const q=cs[(i+1)%cs.length];a+=c.x*q.z-q.x*c.z});return a};
   /* 外周を d だけ水の内側へずらし(負なら外側)、角を半径 r で丸めた形 */
   const pathOf=(cs,d,r)=>{const n=cs.length,V=cs.map(c=>({x:c.x+d*(-c.iz-c.oz),z:c.z+d*(c.ix+c.ox)})),k=.5523,s=new T.Shape();
    const rr=V.map((v,i)=>{const a=V[(i+n-1)%n],b=V[(i+1)%n];return Math.min(r,Math.hypot(v.x-a.x,v.z-a.z)/2,Math.hypot(b.x-v.x,b.z-v.z)/2)});
    const A=i=>[V[i].x-cs[i].ix*rr[i],V[i].z-cs[i].iz*rr[i]],B=i=>[V[i].x+cs[i].ox*rr[i],V[i].z+cs[i].oz*rr[i]];
    const b0=B(0);s.moveTo(b0[0],-b0[1]);
    for(let j=1;j<=n;j++){const i=j%n,a=A(i),b=B(i),c=cs[i],q=rr[i]*k;
     s.lineTo(a[0],-a[1]);s.bezierCurveTo(a[0]+c.ix*q,-(a[1]+c.iz*q),b[0]-c.ox*q,-(b[1]-c.oz*q),b[0],-b[1])}
    return s};
   for(let z0=0;z0<H;z0++)for(let x0=0;x0<W;x0++){if(!isW(x0,z0)||seen.has(z0*W+x0))continue;
    const comp=[],st=[[x0,z0]];seen.add(z0*W+x0);
    while(st.length){const[a,b]=st.pop();comp.push([a,b]);[[1,0],[-1,0],[0,1],[0,-1]].forEach(([dx,dz])=>{const nx=a+dx,nz=b+dz;if(isW(nx,nz)&&!seen.has(nz*W+nx)){seen.add(nz*W+nx);st.push([nx,nz])}})}
    /* 水のマスのふちの辺を、水が進行方向の「内側(n=(-dz,dx))」に来る向きで集める */
    const E=new Map(),addE=(x,z,dx,dz)=>{const k=Vk(x,z);if(!E.has(k))E.set(k,[]);E.get(k).push({x,z,dx,dz,used:false})};
    comp.forEach(([x,z])=>{if(!isW(x,z-1))addE(x,z,1,0);if(!isW(x+1,z))addE(x+1,z,0,1);if(!isW(x,z+1))addE(x+1,z+1,-1,0);if(!isW(x-1,z))addE(x,z+1,0,-1)});
    const loops=[];
    E.forEach(list=>list.forEach(e0=>{if(e0.used)return;const vs=[];let e=e0;
     while(e&&!e.used){e.used=true;vs.push({x:e.x,z:e.z,dx:e.dx,dz:e.dz});
      const c=(E.get(Vk(e.x+e.dx,e.z+e.dz))||[]).filter(q=>!q.used),cur=e;
      e=c.length>1?(c.find(q=>q.dx==-cur.dz&&q.dz==cur.dx)||c[0]):c[0]}
     if(vs.length>=4)loops.push(corners(vs))}));
    const Ls=loops.map(cs=>({cs,hole:area(cs)<0})),outers=Ls.filter(l=>!l.hole),holes=Ls.filter(l=>l.hole);
    if(!outers.length)continue;
    const owner=h=>{const p=h.cs[0];return outers.find(o=>{const xs=o.cs.map(c=>c.x),zs=o.cs.map(c=>c.z);return p.x>=Math.min(...xs)&&p.x<=Math.max(...xs)&&p.z>=Math.min(...zs)&&p.z<=Math.max(...zs)})||outers[0]};
    /* ふち取り：外周の外側(-.02)〜内側(+dI)の帯。島(穴)のまわりは内外が逆になる */
    const ring=(l,dO,rO,dI,rI)=>{const a=pathOf(l.cs,dO,rO),b=pathOf(l.cs,dI,rI);if(l.hole){b.holes.push(a);return b}a.holes.push(b);return a};
    const rimM=std({color:new T.Color(...dcol(0x95503a,.3)),roughness:.9});
    Ls.forEach(l=>{const rim=new T.Mesh(flat(new T.ExtrudeGeometry(ring(l,-.02,.6,.1,.44),{depth:.1,bevelEnabled:false})),rimM);rim.castShadow=false;rim.receiveShadow=true;grp.add(rim);
     const edge=new T.Mesh(flat(new T.ShapeGeometry(ring(l,.08,.44,.21,.32))),new T.MeshBasicMaterial({color:dlin(0x5cbdf6)}));edge.position.y=.056;grp.add(edge)});
    outers.forEach(o=>{const s=pathOf(o.cs,.08,.44);holes.filter(h=>owner(h)===o).forEach(h=>s.holes.push(pathOf(h.cs,.08,.44)));
     const fill=new T.Mesh(flat(new T.ShapeGeometry(s)),new T.MeshBasicMaterial({color:dlin(0x2297e3)}));fill.position.y=.05;grp.add(fill)});
   }}

 /* ---------- 飾り：サボテン・髑髏・平たい岩・草・木箱(アリーナの外) ---------- */
 const cacS=mrg([[new T.SphereGeometry(1,18,12),   /* 軽量化：アリーナ外の飾りの分割数を下げる */mx(0,.34,0,.37,.33,.37),(lx,ly,lz,nx,ny,nz,wx,wy)=>gc(0x2a7a48,0x5cc275,(wy-.02)/.62,.5).map(v=>v*(1+.07*Math.cos(Math.atan2(lz,lx)*9)))]]
  .concat(Array.from({length:6},(_,i)=>{const a=i/6*6.283;return[new T.SphereGeometry(1,8,6),mx(Math.cos(a)*.11,.7,Math.sin(a)*.11,.09,.045,.09),()=>dcol(0xe2303c,.3)]}))
  .concat([[new T.SphereGeometry(1,8,6),mx(0,.72,0,.06,.05,.06),()=>dcol(0xffd23a,.3)]]));
 const cacB=(()=>{const cy=(r,h)=>new T.CylinderGeometry(r,r*1.05,h,12,1),sp=()=>new T.SphereGeometry(1,14,9),cf=(lx,ly,lz,nx,ny,nz,wx,wy)=>gc(0x1f7a45,0x52bd6e,wy/2.1,.5).map(v=>v*(1+.09*Math.cos(Math.atan2(lz,lx)*8)));
  return mrg([[cy(.4,1.9),mx(0,.95,0),cf],[sp(),mx(0,1.9,0,.4,.38,.4),cf],[cy(.24,.8),mx(.62,1.05,0,1,1,1,0,0,Math.PI/2),cf],[cy(.25,.9),mx(.98,1.5,0),cf],[sp(),mx(.98,1.95,0,.25,.26,.25),cf],
   [cy(.22,.7),mx(-.58,.7,0,1,1,1,0,0,Math.PI/2),cf],[cy(.23,.8),mx(-.9,1.05,0),cf],[sp(),mx(-.9,1.45,0,.23,.24,.23),cf]])})();
 /* 大きな丸サボテン：花なしのリブつき球。半径1の球を埋め込んで置く */
 const cacR=mrg([[new T.SphereGeometry(1,20,14),mx(0,.62,0,1,.9,1),(lx,ly,lz,nx,ny,nz,wx,wy)=>gc(0x2a7a48,0x5cc275,(wy+.3)/1.8,.5).map(v=>v*(1+.08*Math.cos(Math.atan2(lz,lx)*10)))]]);
 const skullG=mrg([[new T.SphereGeometry(1,12,9),mx(0,.26,0,.3,.22,.28),()=>dcol(0xf1e6cc,.5)],[new T.SphereGeometry(1,10,8),mx(0,.2,.3,.15,.13,.22),()=>dcol(0xeadcbc,.5)],
  [new T.SphereGeometry(1,8,6),mx(-.11,.3,.22,.07,.07,.05),()=>dcol(0x3a2a22,.5)],[new T.SphereGeometry(1,8,6),mx(.11,.3,.22,.07,.07,.05),()=>dcol(0x3a2a22,.5)],
  [new T.ConeGeometry(.07,.62,8),mx(-.5,.42,0,1,1,1,0,0,1.0),()=>dcol(0xe8d8b4,.5)],[new T.ConeGeometry(.07,.62,8),mx(.5,.42,0,1,1,1,0,0,-1.0),()=>dcol(0xe8d8b4,.5)]]);
 const slabG=(()=>{const g0=new T.CylinderGeometry(1,1.12,.42,5,1),p=g0.attributes.position;for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)*(1+(hsh(i,1,2)-.5)*.3),p.getY(i),p.getZ(i)*(1+(hsh(i,3,4)-.5)*.3));g0.computeVertexNormals();
  return paint(g0,(x,y,z,nx,ny)=>ny>.5?dcol(0xec8a74,0):mix3(dcol(0xb5503f,1),dcol(0xd8705c,1),Math.max(0,Math.min(1,y+.5))))})();
 const tuftG=mgc(Array.from({length:9},(_,i)=>{const a=i/9*6.283+sr()*.5,r=.02+sr()*.1,h=.22+sr()*.28,b=new T.ConeGeometry(.1+sr()*.04,h,3,1,true);b.translate(0,h/2,0);b.rotateX(.1+sr()*.3);b.rotateY(a);b.translate(Math.cos(a)*r,0,Math.sin(a)*r);return b}),0xf07a14,0xffc83c,.45);
 /* ---------- 峡谷：アリーナの左右は、深い谷(赤い地層の壁)と、その向こうの岩台地。本家の見た目に合わせた地形メッシュ(頂点色＋地層テクスチャ)。高さは CNY.sh(x,z) で取れる ---------- */
 function makeCanyon(env){
 const {W,H,LOW,dcol,mix3,ss,hsh}=env;
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const lerp=(a,b,t)=>a+(b-a)*t;
 /* 単調な3次エルミート補間(端は水平)。谷底は極小点で水平になる */
 const pchip=(xs,ys)=>{const n=xs.length,d=[],m=[];for(let i=0;i<n-1;i++)d[i]=(ys[i+1]-ys[i])/(xs[i+1]-xs[i]);
  m[0]=0;m[n-1]=0;for(let i=1;i<n-1;i++)m[i]=d[i-1]*d[i]<=0?0:(d[i-1]+d[i])/2;
  for(let i=0;i<n-1;i++){if(d[i]===0){m[i]=m[i+1]=0;continue}const a=m[i]/d[i],b=m[i+1]/d[i],s=a*a+b*b;if(s>9){const t=3/Math.sqrt(s);m[i]=t*a*d[i];m[i+1]=t*b*d[i]}}
  return x=>{if(x<=xs[0])return ys[0];if(x>=xs[n-1])return ys[n-1];let i=0;while(x>xs[i+1])i++;const h=xs[i+1]-xs[i],t=(x-xs[i])/h,t2=t*t,t3=t2*t;
   return(2*t3-3*t2+1)*ys[i]+(t3-2*t2+t)*h*m[i]+(-2*t3+3*t2)*ys[i+1]+(t3-t2)*h*m[i+1]}};
 const wob=(z,a,b)=>Math.sin(z*.31+a)*.26+Math.sin(z*.83+b)*.14+Math.sin(z*1.9+a*b)*.05;
 /* 谷の断面(u=アリーナの縁から外への距離)。ふち→肩→谷底→向こう側の壁→岩棚 */
 const prof=(u,z,L)=>{const o1=wob(z,.7+L,2.1),o2=wob(z,2.2+L,.4),o3=wob(z,4.1+L,1.3);
  const xs=[.38+o1*.3,.8+o1*.45,1.25+o2*.4,1.8+o2*.5,2.5+o3*.6,3.12+o3*.7,3.55+o3*.8],ys=[0,-1.3,-3.0,-3.3,-1.9,-.5,-.35];
  for(let i=1;i<xs.length;i++)if(xs[i]<=xs[i-1]+.05)xs[i]=xs[i-1]+.05;
  return pchip(xs,ys)(u)};
 /* 岩台地(まるい岩の台。てっぺんは平ら) */
 const MESA=[
  [[5.9,26.6,2.4,1.05],[4.5,17.8,1.3,.45],[5.6,8.6,2.1,.8],[3.9,2.4,1.5,.5],[6.2,13.4,1.2,.35]],
  [[4.7,25.2,2.7,1.15],[2.8,22.4,.95,.4],[5.7,16.2,1.5,.5],[5.2,7.4,2.2,.9],[3.3,3.2,1.2,.45]]];
 const mesa=(u,z,L)=>{let a=0;for(const[cu,cz,r,hh]of MESA[L]){const dx=u-cu,dz=(z-cz)*.9,d=Math.hypot(dx,dz),th=Math.atan2(dz,dx),re=r*(1+.1*Math.sin(th*3+cu)+.06*Math.sin(th*5+cz));
   const m=1-ss(re-.55,re,d);if(m>0)a=Math.max(a,hh*m)}return a};
 /* 左の座標系(u=-x)での高さ。L=0 左, 1 右 */
 const th=z=>{const d=z<0?-z:z>H?z-H:0;return d<.55?-.03:d<4.7?-.9:d<8.3?-1.7:LOW};
 const hU=(u,z,L)=>{let y=prof(u,z,L);
  if(u>3.5){const f=ss(5.8,9.3,u);y=lerp(y,LOW,f)+.12*Math.sin(u*1.3+z*.7)*(1-f)*ss(3.8,4.8,u)}
  y+=mesa(u,z,L)*(1-ss(7.2,9,u));
  if(z<0||z>H)y=Math.min(y,th(z)-.03);
  return y};
 /* 世界座標(x,z)での高さ。左側 x<0・右側 x>W 以外は null */
 const sh=(x,z)=>{if(x<0)return hU(-x,z,0);if(x>W)return hU(x-W,z,1);return 0};
 /* ---- 色 ---- */
 /* 地層の縞(テクスチャの1周期=4つの層)。f=0..1 → 明るさの係数。層ごとに少し濃淡があり、層の境目に暗い線とそのすぐ下の明るい線 */
 const strataMul=f=>{f=f-Math.floor(f);const q=Math.floor(f*4),g=f*4-q,base=[.9,.96,.86,.82][q];
  let m=base;if(g<.06)m=base*(.7+.3*ss(0,.06,g));else if(g<.17)m=base+(1-base)*Math.sin((g-.06)/.11*Math.PI);return m};
 const TAN=0xe8b383,TAN2=0xe3a97c,LIP=0xf6b888,RIM=0xf0bd90;
 const cc=new Map();const dc=(h,k)=>{const key=h*2+(k?1:0);let v=cc.get(key);if(!v){v=dcol(h,k||0);cc.set(key,v)}return v};
 /* 縞テクスチャの v 座標(高さ+なみ打ち)。壁の面の上でなめらかに変わる */
 const uvv=(y,z,L)=>y*.7+Math.sin(z*.9+y*1.3+L)*.07+Math.sin(z*.37+2+L*3)*.1;
 const colorAt=(u,z,y,ny,L)=>{
  /* 壁の色: 谷の壁=明るい赤ピンク、岩台地の側面=少し濃い赤茶 */
  const k=ss(-1.3,-.15,y)*ss(3.7,4.6,u);
  let wall=mix3(dc(0xdc6b5d,1),dc(0xbd5b4b,1),k);
  const d=ss(0,3.4,-y)*.12;wall=wall.map((v,i)=>v*(1-d)*1.1*(L?[.84,.78,.74][i]:1));   /* 谷底ほど暗く / 縞テクスチャの平均(≒.9)を補う */
  let top;if(u<.55)top=dc(u<.45?LIP:RIM,0);else{const q=.5+.5*Math.sin(u*.9+z*.35);top=mix3(dc(TAN,0),dc(TAN2,0),q*.7);if(ny<.985)top=mix3(top,dc(RIM,0),clamp((.985-ny)*14,0,.8))}
  return mix3(wall,top,ss(.55,.9,ny))};
 /* ---- メッシュ ---- */
 const build=L=>{
  /* 軽量化：遠い所とz方向の格子を少し粗く(なめらかな地形なので見た目はほぼ同じで、三角形は約3割減) */
  const us=[];for(let u=.05;u<4.6;u+=.08)us.push(u);for(let u=4.6;u<8;u+=.18)us.push(u);for(let u=8;u<9.45;u+=.45)us.push(u);
  const zs=[];for(let z=-3;z<=H+3+1e-6;z+=.25)zs.push(z);
  const nu=us.length,nz=zs.length,P=new Float32Array(nu*nz*3),N=new Float32Array(nu*nz*3),C=new Float32Array(nu*nz*3),UV=new Float32Array(nu*nz*2),NY=new Float32Array(nu*nz);
  const hh=(u,z)=>hU(u,z,L);
  for(let j=0;j<nz;j++)for(let i=0;i<nu;i++){const u=us[i],z=zs[j],y=hh(u,z),e=.04;
   const dyu=(hh(u+e,z)-hh(u-e,z))/(2*e),dyz=(hh(u,z+e)-hh(u,z-e))/(2*e);let nx=-dyu,ny=1,nz_=-dyz;const l=Math.hypot(nx,ny,nz_);nx/=l;ny/=l;nz_/=l;
   const n=j*nu+i,k=n*3,wx=L?W+u:-u,wnx=L?nx:-nx;P[k]=wx;P[k+1]=y;P[k+2]=z;N[k]=wnx;N[k+1]=ny;N[k+2]=nz_;NY[n]=ny;
   const c=colorAt(u,z,y,ny,L);C[k]=c[0];C[k+1]=c[1];C[k+2]=c[2];UV[n*2]=z*.12;UV[n*2+1]=uvv(y,z,L)}
  /* 面を「壁(縞テクスチャつき)」と「上面(頂点色のみ)」に分ける */
  const wl=[],tp=[];
  for(let j=0;j<nz-1;j++)for(let i=0;i<nu-1;i++){const a=j*nu+i,b=a+1,c=a+nu,d=c+1;
   const t1=L===0?[a,b,c]:[a,c,b],t2=L===0?[b,d,c]:[b,c,d];
   for(const t of[t1,t2]){const ny=(NY[t[0]]+NY[t[1]]+NY[t[2]])/3;(ny<.86?wl:tp).push(...t)}}
  const all=wl.concat(tp),I=nu*nz>65000?Uint32Array.from(all):Uint16Array.from(all);
  return{P,N,C,UV,I,nWall:wl.length,nu,nz,zs}};
 const strataTable=n=>{const a=[];for(let i=0;i<n;i++)a.push(strataMul(i/n));return a};
 return{sh,build,hU,strataMul,strataTable};
}
 const CNY=(()=>{const c=makeCanyon({W,H,LOW,dcol,mix3,ss,hsh});
  const sc=document.createElement('canvas');sc.width=8;sc.height=256;{const x=sc.getContext('2d');for(let i=0;i<256;i++){const m=Math.round(255*c.strataMul(1-(i+.5)/256));x.fillStyle='rgb('+m+','+m+','+m+')';x.fillRect(0,i,8,1)}}
  const st=new T.CanvasTexture(sc);st.wrapS=st.wrapT=T.RepeatWrapping;st.anisotropy=AN;
  const mTop=std({vertexColors:true,roughness:.95}),mWall=std({map:st,vertexColors:true,roughness:.95});
  /* 軽量化：峡谷は左右で約7万三角形あり、1枚だと画面外まで全部描かれる。z方向の帯(約7マスごと)に分けて、
     画面に入っている帯だけ描く(頂点データは共有、見た目は完全に同じ) */
  [0,1].forEach(Lr=>{const b=c.build(Lr),pos=new T.BufferAttribute(b.P,3),nor=new T.BufferAttribute(b.N,3),
   col=new T.BufferAttribute(b.C,3),uv=new T.BufferAttribute(b.UV,2),ROWS=20;
   for(let j0=0;j0<b.nz-1;j0+=ROWS){const j1=Math.min(b.nz-1,j0+ROWS);
    for(let ub=0;ub<2;ub++){const wall=[],top=[];
     const pick=(from,to,out)=>{for(let i=from;i<to;i+=3){const r=Math.min(b.I[i],b.I[i+1],b.I[i+2])/b.nu|0;
      if(r<j0||r>=j1)continue;
      const u=((Lr?b.P[b.I[i]*3]-W:-b.P[b.I[i]*3])+(Lr?b.P[b.I[i+1]*3]-W:-b.P[b.I[i+1]*3])+(Lr?b.P[b.I[i+2]*3]-W:-b.P[b.I[i+2]*3]))/3;
      if((u>=3.2)===!!ub)out.push(b.I[i],b.I[i+1],b.I[i+2])}};
     pick(0,b.nWall,wall);pick(b.nWall,b.I.length,top);
     if(!wall.length&&!top.length)continue;
     const idx=wall.concat(top),g=new T.BufferGeometry();
     g.setAttribute('position',pos);g.setAttribute('normal',nor);g.setAttribute('color',col);g.setAttribute('uv',uv);
     g.setIndex(new T.BufferAttribute(b.nu*b.nz>65000?Uint32Array.from(idx):Uint16Array.from(idx),1));
     if(wall.length)g.addGroup(0,wall.length,1);if(top.length)g.addGroup(wall.length,top.length,0);
     const z0=b.zs[j0],z1=b.zs[j1],uc=ub?6.3:1.6,uw=ub?6.3:3.2;
     g.boundingSphere=new T.Sphere(new T.Vector3(Lr?W+uc:-uc,-1,(z0+z1)/2),Math.hypot(uw,4.5,z1-z0)/2+.2);
     const m=new T.Mesh(g,[mTop,mWall]);m.castShadow=false;gs.add(m);cullReg(m,z0-1,z1+1)}}});
  return c})();
 const D={cacS:[],cacB:[],cacR:[],skull:[],slab:[],tuft:[],crate:[]};   /* D.cacS はアリーナ外の飾りだけ。マップ内の c(cs) は壊せるので混ぜずに regDM する */
 /* 柵の外の地面の高さ：.55マスまで砂のでっぱり(y=0)→岩棚(-.9)→さらに下(-1.7)→低地。zはマスの座標(上=負) */
 const th=z=>{const d=z<0?-z:z>H?z-H:0;return d<.55?0:d<4.7?-.9:d<8.3?-1.7:LOW};
 const put=(k,x,y,z,s,r)=>D[k].push({x,y,z,s:[s,s,s],r:r==null?sr()*6.28:r});
 /* 上側(敵陣)の飾りを作り、180°回転したものを下側(自陣)に置く */
 const both=f=>{f(a=>a,b=>b);f(a=>W-a,b=>H-b)};
 both((fx,fz)=>{
  [[1.5,-1.1,.47],[2.6,-1.0,.47],[2.05,-1.05,1.41],[3.3,-2.1,.47]].forEach(([x,z,y])=>put('crate',fx(x),y+th(fz(z)),fz(z),.94,(sr()-.5)*.3));
  [[18.1,-1.0,.47],[19.2,-1.1,.47],[19.8,-2.1,.47],[18.65,-1.05,1.41]].forEach(([x,z,y])=>put('crate',fx(x),y+th(fz(z)),fz(z),.94,(sr()-.5)*.3));
  [[4.3,-.4,1.1],[5.1,-.25,.9],[14.0,-.4,1.1],[14.7,-.3,.85],[9.5,-2.1,1.0],[11.5,-2.7,.9]].forEach(([x,z,s])=>put('cacS',fx(x),th(fz(z)),fz(z),s));
  /* 手前の低地の大きな丸サボテン(自陣側の世界座標 x=-2.8,2.2,4.6,15.6,22.8 に当たる) */
  [[23.8,-2.9,2.0],[18.8,-3.0,.9],[16.4,-2.9,1.4],[5.4,-3.1,1.1],[-1.8,-2.2,2.4]].forEach(([x,z,s])=>put('cacR',fx(x),th(fz(z)),fz(z),s));
  put('skull',fx(-4.6),CNY.sh(fx(-4.6),fz(2.6)),fz(2.6),1.5,.6);put('skull',fx(7),th(fz(-2.6)),fz(-2.6),1.1,-.4);
  for(let i=0;i<12;i++){const za=-1.5-sr()*6,zb=-.3-sr()*8;put('slab',fx(1+sr()*19),th(fz(za))+.2,fz(za),.35+sr()*.45);put('tuft',fx(sr()*21),th(fz(zb)),fz(zb),.8+sr()*.7)}
  for(let i=0;i<8;i++)put('tuft',fx(-.3+sr()*.4),0,fz(sr()*17),.8+sr()*.5)});
  /* 谷の向こう(岩台地・岩棚)の飾り。サボテン・平たい岩・草は、地形の高さ CNY.sh の上に置く */
  const okSpot=(x,z)=>{const y=CNY.sh(x,z);return y>-.9&&[[.4,0],[-.4,0],[0,.4],[0,-.4]].every(([a,b])=>Math.abs(CNY.sh(x+a,z+b)-y)<.2)};
  [[0,[[5.9,26.4,'cacB',1.25],[3.9,33.3,'cacS',1.3],[5.6,8.4,'cacB',1.4],[4.5,17.8,'cacB',.95],[6.2,3.2,'cacB',1.15],[6.0,31.6,'cacB',1.05]]],
   [1,[[5.0,24.6,'cacB',1.5],[2.9,22.4,'cacB',1.0],[3.9,32.4,'cacB',1.3],[5.5,7.2,'cacB',1.35],[6.3,14,'cacB',1.0],[3.4,3.4,'cacS',1.1]]]].forEach(([Lr,a])=>a.forEach(([u,z,k,sz])=>{const x=Lr?W+u:-u;put(k,x,CNY.sh(x,z),z,sz)}));
  for(const Lr of[0,1])for(let i=0,n=0;n<16&&i<300;i++){const u=3.6+sr()*5,z=-1+sr()*(H+2),x=Lr?W+u:-u;if(!okSpot(x,z))continue;n++;put('slab',x,CNY.sh(x,z)+.2,z,.4+sr()*.5);if(sr()<.7){const tx=x+(sr()-.5)*1.4;put('tuft',tx,CNY.sh(tx,z),z,.8+sr()*.7)}}
 regDM(cacS,VM,cs);inst(cacS,VM,D.cacS);inst(cacB,VM,D.cacB);inst(cacR,VM,D.cacR);inst(skullG,VM,D.skull);inst(slabG,VMF,D.slab);inst(tuftG,std({vertexColors:true,roughness:.95,side:2}),D.tuft,0,0);/* 草むら(BMAT=個体色あり)と材質を共有すると、three.js r128 が instanceColor 無しの房を描く時に例外→以降の描画が全部止まる */inst(CRG,std({map:CT,vertexColors:true,roughness:.75}),D.crate);

 /* ---------- 崖：左右は上の峡谷メッシュ(CNY)。手前(自陣)と奥(敵陣)は赤い地層の段々 ---------- */
 {
  /* 手前(自陣)と奥(敵陣)：柵の外は砂のでっぱり.55マス→崖→1段下の岩棚(y=-.9)→さらに下(-1.7)→低地。以前は平らな砂が9マス続いていた */
  const TPAL=[['#e6b183',.22],['#d99b6d',.14],['#e0a679',.18],['#c98c5f',.16],['#d89b6e',.16],['#b97d55',.14]],CS2=strata(TPAL,1,'#f3cca4'),side2=std({map:CS2,roughness:.95}),
   top2=std({color:new T.Color(...dcol(0xeb9e72,0)),roughness:.95}),cmat2=[side2,side2,top2,side2,side2,side2],cl2=[];
  for(const m of[0,1]){const f=z=>m?H-z:z;
   [[-.275,.55,-.03],[-2.6,4.2,-.9],[-6.45,3.7,-1.7]].forEach(([cz,d,tp])=>{for(let x=-7;x<W+7;){const len=1.6+sr()*1.4,h=tp-LOW+sr()*.1,d2=d*(.97+sr()*.06),k=.95+sr()*.08;cl2.push({x:x+len/2,y:tp-h/2,z:f(cz),s:[len*1.02,h,d2],r:0,c:new T.Color(k,k*.98,k*.97)});x+=len}})}
  inst(BX,cmat2,cl2)}

 /* ---------- 見た目の仕上げ：水面を動かす(中央の鉱山を隠すかどうかはモードで決めるので、下の方でまとめて) ---------- */
 {const s0=stageFx;stageFx=dt=>{s0(dt);SH.offset.x+=dt*.035;SH.offset.y+=dt*.012}}
}

/* ===== お菓子テーマ：強奪(ヘイスト)のお菓子の国の見た目(本家のスクリーンショットを見ながら再現。21×33) =====
   床=青緑のひし形タイル / 壁(W)=オレンジのハート型クッキー(壊せる) / ブッシュ(b)=ピンク赤の葉(上の共通処理で配置済み)
   L=青いロリポップ / M=ピンクのマシュマロ / Y=さくらんぼ  (通れない・弾も止める・壁を壊せる攻撃で壊れる)
   P=ピンクのねじれロープ  (通れないが弾は通る・壊れない)
   まわり=青緑の帯・巨大ロリポップ・わたあめの雲・虹・キャンディケイン・お城の門・カップケーキ・ドーナツ・チョココイン など */
if(THC){
 const LOWY=-.6,rg2=(a,b)=>a+(b-a)*sr(),TAU=Math.PI*2;
 const hcc=(h,k)=>new T.Color(...dcol(h,k==null?.35:k)),rf=h=>dcol(h,.35),hsm=(h,k,r,o)=>std(Object.assign({color:hcc(h,k),roughness:r==null?.7:r},o||{}));
 const mixc=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
 const paintG=(geo,f)=>{const p=geo.attributes.position,n=p.count,c=new Float32Array(n*3);for(let i=0;i<n;i++){const v=f(p.getX(i),p.getY(i),p.getZ(i),i);c[i*3]=v[0];c[i*3+1]=v[1];c[i*3+2]=v[2]}geo.setAttribute('color',new T.BufferAttribute(c,3));return geo};
 /* ねじれたうねうね形(マシュマロ・ロープ用)：軸まわりに n 本のうねを作って、高さに合わせてねじる。うねの山=明るい色 / 谷=濃い色 */
 const ridge=(geo,n,dep,tw,lo,hi)=>{const p=geo.attributes.position,k=p.count,R=new Float32Array(k);for(let i=0;i<k;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),r=Math.hypot(x,z),q=Math.cos(n*a+tw*y);R[i]=q;const q2=r*(1+dep*q);p.setXYZ(i,Math.cos(a)*q2,y,Math.sin(a)*q2)}geo.computeVertexNormals();return paintG(geo,(x,y,z,i)=>mixc(lo,hi,(R[i]+1)/2))};
 const vmat=(o)=>std(Object.assign({vertexColors:true,roughness:.6},o||{}));
 const grp=(x,y,z,s,ry)=>{const gr=new T.Group();gr.position.set(x,y,z);if(s)gr.scale.setScalar(s);if(ry)gr.rotation.y=ry;gs.add(gr);cullReg(gr,z-3,z+3);return gr};   /* 軽量化：飾りは動かないので、画面外の物は描画・影から外す */
 const mesh=(geo,mat,gr,x,y,z,sx,sy,sz)=>{const m=new T.Mesh(geo,mat);m.position.set(x||0,y||0,z||0);if(sx!=null)m.scale.set(sx,sy==null?sx:sy,sz==null?sx:sz);gr.add(m);return m};
 const swirl=(a,b)=>cv(256,256,x=>{x.fillStyle=a;x.fillRect(0,0,256,256);x.strokeStyle=b;x.lineWidth=26;x.lineCap='round';for(let i=-2;i<6;i++){x.beginPath();x.moveTo(-20,i*64);x.bezierCurveTo(70,i*64+10,150,i*64+50,276,i*64+64);x.stroke()}},1,1,.3);
 const BALL=[[0x2f8cff,0x9cc8ff],[0x2fd36e,0xa6f2c4],[0xffa11a,0xffd78a],[0xff3d7e,0xffa6c6],[0x9b45f0,0xd4aaff]];
 const swT=BALL.map(([a,b])=>swirl('#'+a.toString(16).padStart(6,'0'),'#'+b.toString(16).padStart(6,'0')));
 /* ---------- 床：青緑のひし形タイル(2マスで1つのひし形) ---------- */
 {const FLT=cv(256,256,x=>{x.fillStyle='#3a7d87';x.fillRect(0,0,256,256);x.lineJoin='round';
   x.fillStyle='#43898f';x.beginPath();x.moveTo(128,4);x.lineTo(252,128);x.lineTo(128,252);x.lineTo(4,128);x.closePath();x.fill();
   x.lineWidth=8;x.strokeStyle='#58a3ac';x.stroke();
   x.lineWidth=3;x.strokeStyle='#2c6a74';x.beginPath();x.moveTo(128,22);x.lineTo(234,128);x.lineTo(128,234);x.lineTo(22,128);x.closePath();x.stroke()},W/2,H/2,0);
  const pl=new T.Mesh(new T.PlaneGeometry(W+.1,H+.1),std({map:FLT,roughness:1}));pl.rotation.x=-Math.PI/2;pl.position.set(W/2,0,H/2);pl.receiveShadow=true;gs.add(pl)}
 /* ---------- 出撃位置：暗い円盤＋ふちの輪(自陣=青 / 敵陣=ピンク) ---------- */
 (SD?[]:[[SPW.b,0x3aa8ff,0x0a2a6c],[SPW.t,0xff5a8a,0x5a0f3a]]).forEach(([pp,c,d])=>pp.forEach(([x,z])=>{const m=new T.Mesh(new T.CircleGeometry(.8,32),new T.MeshBasicMaterial({color:dlin(d),transparent:true,opacity:.7,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.set(x,.02,z);gs.add(m);const r=new T.Mesh(new T.RingGeometry(.66,.84,40),new T.MeshBasicMaterial({color:dlin(c),transparent:true,opacity:.95,depthWrite:false}));r.rotation.x=-Math.PI/2;r.position.set(x,.025,z);gs.add(r)}));
 /* ---------- 壁(W)：オレンジのハート型クッキー(上面=ハート / 側面=オレンジの上にクリームの層) ---------- */
 {const hheart=(x,cx,cy,s)=>{x.beginPath();x.moveTo(cx,cy+s*.9);x.bezierCurveTo(cx-s*1.5,cy+s*.1,cx-s*1.1,cy-s*1.0,cx,cy-s*.35);x.bezierCurveTo(cx+s*1.1,cy-s*1.0,cx+s*1.5,cy+s*.1,cx,cy+s*.9);x.closePath()};
  const CKT=cv(256,256,x=>{x.fillStyle='#f7a31f';x.fillRect(0,0,256,256);x.fillStyle='#fbb23a';x.fillRect(12,12,232,232);
    x.strokeStyle='#e58a0c';x.lineWidth=8;x.strokeRect(6,6,244,244);
    hheart(x,128,132,64);x.fillStyle='#ffd36e';x.fill();x.lineWidth=7;x.strokeStyle='#e8860a';x.stroke();
    x.fillStyle='#fff3c8';x.beginPath();x.ellipse(96,102,15,9,-.6,0,7);x.fill()},1,1,0);
  const CKS=cv(256,256,x=>{const q=x.createLinearGradient(0,0,0,256);q.addColorStop(0,'#fff0dc');q.addColorStop(.55,'#fbd9c4');q.addColorStop(1,'#e9aa98');x.fillStyle=q;x.fillRect(0,0,256,256);
    x.fillStyle='#f7a31f';x.beginPath();x.moveTo(0,0);x.lineTo(256,0);x.lineTo(256,104);for(let i=7;i>=0;i--)x.quadraticCurveTo(i*32+16,104+34,i*32,104);x.closePath();x.fill();
    x.strokeStyle='#d9820d';x.lineWidth=5;x.beginPath();x.moveTo(256,104);for(let i=7;i>=0;i--)x.quadraticCurveTo(i*32+16,104+34,i*32,104);x.stroke();
    x.fillStyle='rgba(255,255,255,.28)';x.fillRect(0,0,256,18)},1,1,1);
  const sd=std({map:CKS,roughness:.9}),tp=std({map:CKT,roughness:.85});
  const wl=[],aw=[];for(let z=0;z<H;z++)for(let x=0;x<W;x++)if(g[z][x]=='W'){wl.push({tx:x,tz:z,x:x+.5,y:.5,z:z+.5,s:[1,1,1],r:0});aw.push({tx:x,tz:z,x:x+.5,y:.014,z:z+.62,s:[1.8,1,1.85]})}
  regDM(rbox(.09,3,0),[sd,sd,tp,sd,sd,sd],wl);   /* 軽量化：丸み分割4→3(192→108三角形) */
  regDM(AQ,new T.MeshBasicMaterial({map:AOR,color:dlin(0x5e1744),transparent:true,opacity:.42,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),aw,0,0)}
 /* ---------- マップの中の飾り(L=ロリポップ M=マシュマロ Y=さくらんぼ=壊せる壁判定 / P=ロープ=通れないが弾は通る・壊れない)：本家のスクショの形に合わせる。L/M/Y は樽(B)と同じ DM.obj 方式で登録し、壊れたら縮んで消える ---------- */
 {const stickG=new T.CylinderGeometry(.07,.07,1,8),donutG=new T.TorusGeometry(.36,.16,10,20),ballG=new T.SphereGeometry(.55,18,14),hlG=new T.SphereGeometry(.1,10,8);   /* 軽量化：小さな飾りの分割数を下げる(見た目はほぼ同じ) */
  const mmG=(()=>{const q=new T.SphereGeometry(1,20,15);q.scale(.42,.52,.42);return ridge(q,5,.13,4,rf(0xf07aa8),rf(0xffd6e8))})(),mmM=vmat({roughness:.55});
  const hlM=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.85}),pinkM=hsm(0xff8fb3,.4,.5),whiteM=hsm(0xfff3f6,.4),blueM=std({color:hcc(0x2f8cff,.3),roughness:.25,emissive:hcc(0x2f8cff,.3),emissiveIntensity:.1});
  const cherM=std({color:hcc(0xe0123a,.3),roughness:.28,emissive:hcc(0xe0123a,.3),emissiveIntensity:.12}),stemM=hsm(0x5b6b2a,.4),ballGc=new T.SphereGeometry(.5,18,14);
  const stemC=new T.CatmullRomCurve3([[0,.42,0],[.03,.7,0],[.18,.86,.04],[.38,.84,.08]].map(a=>new T.Vector3(...a))),stemG=new T.TubeGeometry(stemC,12,.045,6,false);
  const done=new Set();
  for(let z=0;z<H;z++)for(let x=0;x<W;x++){const t=g[z][x],X=x+.5,Z=z+.5;
   if(t=='L'){const gr=grp(X,0,Z);DM[z*W+x]={ins:[],obj:gr};const d=mesh(donutG,pinkM,gr,0,.17,0);d.rotation.x=Math.PI/2;mesh(stickG,whiteM,gr,0,.6,0,1,1.1,1);mesh(ballG,blueM,gr,0,1.18,0);mesh(hlG,hlM,gr,-.2,1.42,.34)}
   else if(t=='M'){const gr=grp(X,0,Z,1,((x*7+z*3)%6)*.5);DM[z*W+x]={ins:[],obj:gr};mesh(mmG,mmM,gr,0,.52,0)}
   else if(t=='Y'){const gr=grp(X,0,Z);DM[z*W+x]={ins:[],obj:gr};mesh(ballGc,cherM,gr,0,.5,0);mesh(stemG,stemM,gr,0,.5,0);mesh(hlG,hlM,gr,-.17,.78,.3)}
   else if(t=='P'&&!done.has(z*W+x)){let n=0;while(x+n<W&&g[z][x+n]=='P'){done.add(z*W+x+n);n++}
    const q=new T.CylinderGeometry(.45,.45,n-.06,16,n*10,false);   /* 軽量化：ロープの分割数を下げる */ridge(q,3,.14,2.6,rf(0xbf1a5e),rf(0xff6aa0));q.rotateZ(Math.PI/2);
    const m=mesh(q,vmat({roughness:.5}),grp(x+n/2,0,Z),0,.46,0)}}}
 /* ---------- アリーナの縁(オレンジ×紫のしま模様。角が丸い)と、そのまわりの青緑の帯 ---------- */
 {const RIMT=cv(128,128,x=>{x.fillStyle='#f6a11c';x.fillRect(0,0,128,128);x.fillStyle='#8f3fc4';for(let i=-2;i<4;i++){x.beginPath();x.moveTo(i*40,0);x.lineTo(i*40+20,0);x.lineTo(i*40+20-128,128);x.lineTo(i*40-128,128);x.closePath();x.fill()}},110,1,.5);
  const pts=[],R0=.9,x0=-.3,z0=-.3,x1=W+.3,z1=H+.3,arc=(cx,cz,a0)=>{for(let i=0;i<=6;i++){const a=a0+i/6*Math.PI/2;pts.push(new T.Vector3(cx+Math.cos(a)*R0,0,cz+Math.sin(a)*R0))}};
  arc(x1-R0,z0+R0,-Math.PI/2);arc(x1-R0,z1-R0,0);arc(x0+R0,z1-R0,Math.PI/2);arc(x0+R0,z0+R0,Math.PI);
  const rimG=new T.TubeGeometry(new T.CatmullRomCurve3(pts,true),240,.27,7,true)   /* 軽量化：縁の分割数を下げる(6720→3360三角形) */,rim=new T.Mesh(rimG,std({map:RIMT,roughness:.55}));rim.scale.set(1,.8,1);rim.position.y=.12;gs.add(rim);
  const TP=cv(128,128,x=>{x.fillStyle='#22ad9f';x.fillRect(0,0,128,128);for(let i=0;i<2;i++)for(let j=0;j<2;j++){x.fillStyle='#2ec5b5';x.beginPath();x.moveTo(i*64+10,j*64+4);x.lineTo(i*64+54,j*64+4);x.quadraticCurveTo(i*64+60,j*64+4,i*64+60,j*64+12);x.lineTo(i*64+60,j*64+52);x.quadraticCurveTo(i*64+60,j*64+60,i*64+52,j*64+60);x.lineTo(i*64+12,j*64+60);x.quadraticCurveTo(i*64+4,j*64+60,i*64+4,j*64+52);x.lineTo(i*64+4,j*64+12);x.quadraticCurveTo(i*64+4,j*64+4,i*64+12,j*64+4);x.fill()}},1,1,.3);
  const band=(w,d,x,z)=>{const t=TP.clone();t.needsUpdate=true;t.repeat.set(w/1.6,d/1.6);const m=new T.Mesh(new T.BoxGeometry(w,.9,d),std({map:t,roughness:.6}));m.position.set(x,-.38,z);m.receiveShadow=true;gs.add(m)};
  band(W+7,2.6,W/2,-2);band(W+7,2.6,W/2,H+2);band(2.6,H+1,-2,H/2);band(2.6,H+1,W+2,H/2);
  /* 帯のふちに並ぶピンクの丸いタイル */
  const tl=[];for(let x=-.2;x<W+.4;x+=1.35){tl.push({x,z:-1.05},{x,z:H+1.05})}for(let z=1;z<H;z+=1.35){tl.push({x:-1.05,z},{x:W+1.05,z})}
  inst(rbox(.16,2,0),std({roughness:.55}),tl.map(o=>({x:o.x,y:.3,z:o.z,s:[.85,.4,.55],r:0,cc:hcc(0xff8fc2,.4)})),0,0)}
 /* ---------- 地面(ピンク→桃色のグラデーション)と わたあめの雲 ---------- */
 {const GT=cv(32,256,x=>{const q=x.createLinearGradient(0,0,0,256);q.addColorStop(0,'#f08cc8');q.addColorStop(.42,'#ff9fcd');q.addColorStop(.58,'#ffa5cc');q.addColorStop(1,'#ffcfae');x.fillStyle=q;x.fillRect(0,0,32,256)},1,1,.25);
  const lw=new T.Mesh(new T.PlaneGeometry(240,260),std({map:GT,roughness:1}));lw.rotation.x=-Math.PI/2;lw.position.set(W/2,LOWY,H/2+10);gs.add(lw);
  const CP=[0xff86c2,0xff9fd0,0xffb7da,0xffd6ec],P=[],NV=[];
  const per=d=>{const a=sr()*(2*(W+H+4*d)),q=W+2*d,w=H+2*d;let x,z;if(a<q){x=-d+a;z=-d}else if(a<q+w){x=W+d;z=-d+(a-q)}else if(a<2*q+w){x=W+d-(a-q-w);z=H+d}else{x=-d;z=H+d-(a-2*q-w)}return[x,z]};
  const blobs=[];for(let i=0;i<70;i++){const[x0,z0]=per(rg2(4.2,17)),n=3+Math.floor(sr()*3);for(let j=0;j<n;j++){const r=rg2(1,2.8);blobs.push([x0+rg2(-1.6,1.6),LOWY+r*.55+rg2(0,.5),z0+rg2(-1.6,1.6),r])}}
  const lo=rf(0xff8cc6),hi=rf(0xffe2f1);
  const gl=blobs.map(([x,y,z,r])=>{const q=new T.SphereGeometry(1,11,8);q.scale(r,r*.8,r);q.translate(x,y,z);return[z,paintG(q,(px,py,pz)=>mixc(lo,hi,Math.max(0,Math.min(1,(py-LOWY)/(r*1.5)))))]});
  /* 軽量化：雲は合計で数万三角形あるので、z方向の帯ごとにまとめて画面外の帯は描かない */
  const bands=new Map();gl.forEach(([z,q])=>{const k=Math.floor(z/7);if(!bands.has(k))bands.set(k,[]);bands.get(k).push([z,q])});
  bands.forEach(list=>{const pos=[],nor=[],col=[];let z0=1e9,z1=-1e9;
   list.forEach(([z,q])=>{z0=Math.min(z0,z);z1=Math.max(z1,z);const a=q.toNonIndexed();for(const k of['position','normal','color']){const arr=a.attributes[k].array;(k=='position'?pos:k=='normal'?nor:col).push(...arr)}});
   const cg=new T.BufferGeometry();cg.setAttribute('position',new T.BufferAttribute(new Float32Array(pos),3));cg.setAttribute('normal',new T.BufferAttribute(new Float32Array(nor),3));cg.setAttribute('color',new T.BufferAttribute(new Float32Array(col),3));
   const cm=new T.Mesh(cg,vmat({roughness:.9}));gs.add(cm);cullReg(cm,z0-3,z1+3)})}
 /* ---------- 巨大ロリポップ(帯の上にずらり：上下は4色、左右はしま模様) ---------- */
 {const bg=new T.SphereGeometry(1,20,14),sg=new T.CylinderGeometry(1,1,1,10),dg=new T.TorusGeometry(.8,.32,10,22),dm=hsm(0xff8fb3,.4,.5),sm=hsm(0xfff3f6,.4);   /* 軽量化：巨大ロリポップの分割数を下げる */
  const lol=(x,z,i,s)=>{const gr=grp(x,0,z,s||1);const d=mesh(dg,dm,gr,0,.3,0);d.rotation.x=Math.PI/2;mesh(sg,sm,gr,0,1.45,0,.1,2.9,.1);const b=mesh(bg,std({map:swT[i%5],color:hcc(0xffffff,.3),roughness:.28}),gr,0,3.1,0,.95,.95,.95);b.rotation.set(rg2(-.3,.3),rg2(0,6),rg2(-.3,.3))};
  for(let x=1.5,i=0;x<W;x+=3.6,i++){lol(x,-2.1,i);lol(x,H+2.1,i+2)}
  for(let z=2.5,i=0;z<H;z+=4.4,i++){lol(-2.1,z,i+1);lol(W+2.1,z,i+3)}}
 /* ---------- 虹のかべ・キャンディケイン ---------- */
 const rainbow=(x,z,ry,h)=>{const gr=grp(x,LOWY,z,1,ry);[0x8e2de2,0x3b5bff,0x29c7c0,0x29c76f,0xffe135,0xff9f1c,0xff3b3b].forEach((c,i)=>{const b=mesh(rbox(.12,2,0),hsm(c,.4,.55),gr,(i-3)*.55,(h||5)/2,0,.55,h||5,1.1)})};
 const CT=cv(64,64,x=>{x.fillStyle='#ffffff';x.fillRect(0,0,64,64);x.fillStyle='#ef3b57';x.beginPath();x.moveTo(0,0);x.lineTo(32,0);x.lineTo(64,64);x.lineTo(32,64);x.closePath();x.fill();x.beginPath();x.moveTo(-32,0);x.lineTo(0,0);x.lineTo(32,64);x.lineTo(0,64);x.closePath();x.fill()},12,1,.4);
 const cane=(x,z,h,ry,rz)=>{const gr=grp(x,LOWY,z,1,ry);gr.rotation.z=rz||0;const cu=new T.CatmullRomCurve3([[0,0,0],[0,h*.5,0],[0,h,0],[.25,h+.55,0],[.85,h+.8,0],[1.4,h+.45,0],[1.55,h-.2,0]].map(a=>new T.Vector3(...a)));mesh(new T.TubeGeometry(cu,32,.34,10,false),std({map:CT,roughness:.35}),gr,0,0,0)};
 rainbow(-5.4,4.5,0,6);rainbow(W+5.4,4.5,0,6);rainbow(-5.4,H-4.5,0,6);rainbow(W+5.4,H-4.5,0,6);rainbow(-6,16.5,0,5);rainbow(W+6,16.5,0,5);
 cane(-4,-3.5,5.5,0,.08);cane(W+2.4,-3.6,5.5,3.14,-.08);cane(-4.2,12,4.5,0,0);cane(W+2.6,22,4.5,3.14,0);cane(-3.9,H+3.4,5.5,0,.06);cane(W+2.3,H+3.6,5.5,3.14,-.06);
 /* ---------- 上(敵陣)のうしろ：お城の門(虹の門・しまの柱・ハートの飾り・ピンクと紫のお家) ---------- */
 {const gr=grp(W/2,LOWY,-8.5);
  [0x8e2de2,0x3b5bff,0x29c76f,0xffe135,0xff9f1c,0xff3b3b].forEach((c,i)=>mesh(rbox(.1,2,0),hsm(c,.4,.55),gr,(i-2.5)*.78,2.9,0,.78,5.8,1));
  const PT=cv(64,64,x=>{x.fillStyle='#fff';x.fillRect(0,0,64,64);x.fillStyle='#ff7fae';x.beginPath();x.moveTo(0,0);x.lineTo(32,0);x.lineTo(64,64);x.lineTo(32,64);x.closePath();x.fill();x.beginPath();x.moveTo(-32,0);x.lineTo(0,0);x.lineTo(32,64);x.lineTo(0,64);x.closePath();x.fill()},1,8,.4),pm=std({map:PT,roughness:.4}),gold=hsm(0xffc53a,.35,.35,{metalness:.25});
  for(const sx of[-1,1]){mesh(new T.CylinderGeometry(.75,.75,7.4,16),pm,gr,sx*3.6,3.7,.2);mesh(new T.SphereGeometry(.75,14,10),gold,gr,sx*3.6,7.5,.2);mesh(new T.SphereGeometry(.5,12,9),gold,gr,sx*3.6,1.2,.95)}
  mesh(rbox(.1,2,0),hsm(0xf06bb0,.4,.6),gr,0,6.4,-.1,8.4,.9,1.2);
  for(const sx of[-1,1]){const h=grp(W/2+sx*10.5,LOWY,-8.2);mesh(rbox(.08,2,0),hsm(sx<0?0x7a2fd0:0xf06bb0,.4,.6),h,0,2.3,0,4,4.6,3.6);mesh(new T.SphereGeometry(1,14,9),hsm(0xffc53a,.4,.5),h,0,4.8,0,2.2,1.1,1.9);const dr=new T.Mesh(new T.PlaneGeometry(1.3,1.7),new T.MeshBasicMaterial({color:dlin(0xffa030)}));dr.position.set(0,1.1,1.84);h.add(dr);const w2=new T.Mesh(new T.PlaneGeometry(.9,.9),new T.MeshBasicMaterial({color:dlin(0xffd060)}));w2.position.set(1.1,3,1.84);h.add(w2)}}
 /* ---------- 下(自陣)のうしろ：チョココイン・包み紙のキャンディ・ドーナツ・カップケーキ・アイス ---------- */
 {const gold=hsm(0xe9a620,.35,.4,{metalness:.2}),choc=hsm(0x6b3a1e,.4,.7);
  const coin=(x,z,ry)=>{const gr=grp(x,LOWY+1.1,z,1,ry);gr.rotation.x=-.8;mesh(new T.CylinderGeometry(1.7,1.7,.3,28),gold,gr,0,0,0);mesh(new T.CylinderGeometry(1.25,1.25,.34,24),choc,gr,0,.04,0);mesh(new T.TorusGeometry(1.7,.14,8,28),gold,gr,0,.14,0).rotation.x=Math.PI/2};
  coin(6.4,H+5.4,.3);coin(15.6,H+5.6,-.4);
  const ST=cv(64,64,x=>{x.fillStyle='#2e6bff';x.fillRect(0,0,64,64);x.fillStyle='#ffa11a';for(let i=-1;i<4;i++){x.beginPath();x.moveTo(i*32,0);x.lineTo(i*32+16,0);x.lineTo(i*32+16+64,64);x.lineTo(i*32+64,64);x.closePath();x.fill()}},3,1,.35);
  const candy=(x,z,ry,rz)=>{const gr=grp(x,LOWY+.9,z,1.5,ry);gr.rotation.z=rz||0;const pm=hsm(0x9b45f0,.4,.5);const b=mesh(new T.CylinderGeometry(.6,.6,1.5,16),std({map:ST,roughness:.4}),gr,0,0,0);b.rotation.z=Math.PI/2;for(const s of[-1,1]){const c=mesh(new T.ConeGeometry(.55,.9,12),pm,gr,s*1.1,0,0);c.rotation.z=-s*Math.PI/2}};
  candy(-1.6,H+4.4,.4,.5);candy(11,H+5.6,-.2,.1);candy(20.5,H+4.3,.8,-.6);
  const donut=(x,z)=>{const gr=grp(x,LOWY+.9,z,1.7,.5);gr.rotation.x=-.5;mesh(new T.TorusGeometry(.85,.4,12,24),hsm(0xc98a4a,.4,.6),gr,0,0,0);const ic=mesh(new T.TorusGeometry(.85,.34,12,24),hsm(0xfff0e6,.45,.45),gr,0,.1,0);ic.scale.z=.6;for(let i=0;i<16;i++){const a=rg2(0,TAU),r=rg2(.62,1.05),sp=mesh(rbox(.04,1,0),hsm(0xffffff,.4),gr,Math.cos(a)*r,.45,Math.sin(a)*r,.08,.05,.22);sp.rotation.y=rg2(0,3)}};
  donut(-4.2,H+3.2);
  const cup=(x,z,s)=>{const gr=grp(x,LOWY,z,s||1.9);const w=new T.CylinderGeometry(.66,.46,.9,24,1);ridge(w,14,.05,0,rf(0x1fa89a),rf(0x56dccb));mesh(w,vmat({roughness:.6}),gr,0,.45,0);const cm=hsm(0xfff0f6,.5,.5);mesh(new T.SphereGeometry(.7,14,10),cm,gr,0,1.05,0,1,.75,1);mesh(new T.SphereGeometry(.52,14,10),cm,gr,0,1.45,0,1,.75,1);mesh(new T.SphereGeometry(.36,14,9),cm,gr,0,1.8,0,1,.8,1);mesh(new T.SphereGeometry(.2,12,9),std({color:hcc(0xe0123a,.3),roughness:.3}),gr,0,2.15,0)};
  cup(-4.8,6,2);cup(W+4.8,10,2);cup(-5,H-12,2);cup(W+5,H-4,2);
  const cone=(x,z)=>{const gr=grp(x,LOWY,z,1.9);mesh(new T.ConeGeometry(.6,1.5,16),hsm(0xe7b25a,.4,.6),gr,0,.75,0).rotation.x=Math.PI;const mm=hsm(0x9fe8cf,.45,.5);mesh(new T.SphereGeometry(.75,14,10),mm,gr,0,1.6,0,1,.7,1);mesh(new T.SphereGeometry(.58,14,10),mm,gr,0,2.05,0,1,.7,1);mesh(new T.SphereGeometry(.4,14,9),mm,gr,0,2.4,0,1,.8,1);mesh(new T.SphereGeometry(.2,12,9),std({color:hcc(0xe0123a,.3),roughness:.3}),gr,0,2.75,0)};
  cone(W+3.8,H+3.6);
  const bar=(x,z,ry,rz)=>{const gr=grp(x,LOWY,z,1.6,ry);gr.rotation.z=rz||0;mesh(rbox(.12,2,0),hsm(0x5a3220,.4,.6),gr,0,2.4,0,1.5,2.4,.6);mesh(rbox(.1,2,0),hsm(0xf3e4c8,.45,.6),gr,0,2.4,.28,1.1,1.9,.12);mesh(rbox(.05,2,0),hsm(0xd9a96a,.4,.7),gr,0,.7,0,.34,1.4,.2)};
  bar(-5.4,H-3.5,.3,.45);bar(W+5.6,3.4,-.2,-.3)}

}

/* ===== おもちゃテーマ：ブロスタ「パズルワールド」風のおもちゃの国(スクリーンショットを見ながら再現。21×33・180°回転の点対称) =====
   床=ジグソーパズル柄の青紫 + 3×3マスのパネル(ドット・赤いX・ドクロ・王冠・星)。パネルは床の絵なので歩ける
   壁(通れない・弾も止める・壁を壊せる攻撃で壊れる)：A=ピンクのブロック / E=水色のブロック / D=サイコロ / N=ポーン / H=ナイト(馬)
   ブッシュ(b)は壁ではない(上の共通処理で配置済み・隠れられる・壁を壊せる攻撃で壊れて、炎で燃える)
   まわり=青いマス目の地面・チェス盤・トランプ・大きなサイコロ・パズルのピース・テトリス・○×ゲーム・六角タイル・虹のアーチ・PUZZLE WORLD の台座 など */
if(THY){
 const LOWY=-.5,PI=Math.PI,TAU=PI*2;
 /* ★どこか1つの飾りで例外が出ても、他の部分とゲームは止めない(画面にエラーは出さない) */
 const tr=f=>{try{f()}catch(e){try{console.warn('おもちゃテーマ:',e)}catch(_){}}};
 const hcc=(h,k)=>new T.Color(...dcol(h,k==null?.35:k)),hsm=(h,k,r,o)=>std(Object.assign({color:hcc(h,k),roughness:r==null?.42:r,specular:0x555566},o||{}));
 const grp=(x,y,z,s,ry,a,b)=>{const gr=new T.Group();gr.position.set(x,y,z);if(s)gr.scale.setScalar(s);if(ry)gr.rotation.y=ry;gs.add(gr);cullReg(gr,z-(a==null?4:a),z+(b==null?4:b));return gr};
 const mesh=(geo,mt,gr,x,y,z,sx,sy,sz)=>{const m=new T.Mesh(geo,mt);m.position.set(x||0,y||0,z||0);if(sx!=null)m.scale.set(sx,sy==null?sx:sy,sz==null?sx:sz);gr.add(m);return m};
 const rrect=(x,a,b,c,d,r)=>{x.beginPath();x.moveTo(a+r,b);x.arcTo(a+c,b,a+c,b+d,r);x.arcTo(a+c,b+d,a,b+d,r);x.arcTo(a,b+d,a,b,r);x.arcTo(a,b,a+c,b,r);x.closePath()};
 const lathe=(pts,seg)=>new T.LatheGeometry(pts.map(p=>new T.Vector2(p[0],p[1])),seg||14);
 /* ブロック(ピンク・水色…)の4色ぶん：[上のふち, 上のへこみ, 横のふち, 横のへこみ]。画像から色を取った */
 const CB={pink:['#e74e9e','#cf0f72','#b8307c','#780b44'],cyan:['#46b9f0','#0a86d0','#2a86b8','#06527f'],yellow:['#ffe46a','#f2b81c','#c99a22','#9a6a08'],green:['#7be66a','#2fb83c','#3b9a40','#16661c'],
  orange:['#ffa84a','#f07a16','#c8661c','#8a3e08'],red:['#ff6a7a','#e32a46','#b5354a','#7a0f24'],blue:['#6a8cff','#2f55e6','#3a54b8','#1a2c80'],purple:['#c07aff','#8f3fe0','#7a46b8','#4a1a80']};
 const cubeMats=n=>{const c=CB[n],mk=(rim,ins,k)=>cv(128,128,x=>{x.fillStyle=rim;x.fillRect(0,0,128,128);x.fillStyle=ins;rrect(x,22,22,84,84,8);x.fill();
    x.fillStyle='rgba(0,0,0,.22)';x.fillRect(22,22,84,9);x.fillRect(22,22,9,84);x.fillStyle='rgba(255,255,255,.14)';x.fillRect(22,97,84,9);x.fillRect(97,22,9,84);
    const q=x.createLinearGradient(0,0,128,128);q.addColorStop(0,'rgba(255,255,255,.32)');q.addColorStop(.34,'rgba(255,255,255,0)');q.addColorStop(.78,'rgba(0,0,30,.12)');q.addColorStop(1,'rgba(255,255,255,.08)');x.fillStyle=q;x.fillRect(0,0,128,128);
    x.fillStyle='rgba(255,255,255,.5)';rrect(x,30,28,42,12,6);x.fill();
    for(let i=0;i<90;i++){x.fillStyle=sr()<.5?'rgba(255,255,255,.1)':'rgba(0,0,40,.08)';x.fillRect(sr()*128,sr()*128,1.4,1.4)}},1,1,k);
  const tt=mk(c[0],c[1],0),ts=mk(c[2],c[3],1);
  const tp=std({map:tt,bumpMap:tt,bumpScale:.12,roughness:.24,specular:0x777788}),sd=std({map:ts,bumpMap:ts,bumpScale:.12,roughness:.3,specular:0x666677});return[sd,sd,tp,sd,sd,sd]};   /* 面の順番=+x,-x,上,下,+z,-z */
 const CUBM={},cubeM=n=>CUBM[n]||(CUBM[n]=cubeMats(n)),cubeG=rbox(.08,3,0);
 const aoMat=new T.MeshBasicMaterial({map:AOR,color:dlin(0x14124a),transparent:true,opacity:.42,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});

 /* ---------- 床：ジグソーパズル柄(2×2ピース=3マスでくり返す) ---------- */
 tr(()=>{const S=384,P=192;
  const knob=(x,x0,y0,x1,y1,s)=>{const dx=x1-x0,dy=y1-y0,L=Math.hypot(dx,dy),ux=dx/L,uy=dy/L,nx=-uy*s,ny=ux*s,p=(a,b)=>[x0+(ux*a+nx*b)*L,y0+(uy*a+ny*b)*L];
   x.beginPath();x.moveTo(x0,y0);let q=p(.4,0);x.lineTo(q[0],q[1]);
   let c1=p(.41,.06),c2=p(.44,.07),e=p(.425,.12);x.bezierCurveTo(c1[0],c1[1],c2[0],c2[1],e[0],e[1]);
   for(let k=0;k<=24;k++){const a=(215-250*k/24)*PI/180;q=p(.5+.095*Math.cos(a),.17+.095*Math.sin(a));x.lineTo(q[0],q[1])}
   c1=p(.56,.07);c2=p(.59,.06);e=p(.6,0);x.bezierCurveTo(c1[0],c1[1],c2[0],c2[1],e[0],e[1]);x.lineTo(x1,y1);x.stroke()};
  const JT=cv(S,S,x=>{x.fillStyle='#4a4c9f';x.fillRect(0,0,S,S);x.fillStyle='rgba(255,255,255,.035)';x.fillRect(0,0,P,P);x.fillRect(P,P,P,P);x.lineJoin='round';x.lineCap='round';
   const draw=(ox,oy,col,lw)=>{x.strokeStyle=col;x.lineWidth=lw;for(let i=0;i<2;i++)for(let j=0;j<2;j++){knob(x,i*P+ox,j*P+oy,i*P+ox,(j+1)*P+oy,(i+j)%2?1:-1);knob(x,i*P+ox,j*P+oy,(i+1)*P+ox,j*P+oy,(i+j)%2?-1:1)}};
   wrap(S,(a,b)=>{x.save();x.translate(a,b);draw(2,2,'#6466bb',3);draw(0,0,'#383a88',4);x.restore()});
   const q=x.createLinearGradient(0,0,S,S);q.addColorStop(0,'rgba(255,255,255,.07)');q.addColorStop(.5,'rgba(255,255,255,0)');q.addColorStop(1,'rgba(10,10,50,.1)');x.fillStyle=q;x.fillRect(0,0,S,S);
   for(let i=0;i<900;i++){x.fillStyle=sr()<.5?'rgba(220,228,255,.09)':'rgba(24,26,84,.1)';x.fillRect(sr()*S,sr()*S,1.6,1.6)}},W/3,H/3,0);
  const pl=new T.Mesh(new T.PlaneGeometry(W+.1,H+.1),std({map:JT,bumpMap:JT,bumpScale:.18,roughness:.82,specular:0x33334d}));pl.rotation.x=-PI/2;pl.position.set(W/2,0,H/2);pl.receiveShadow=true;gs.add(pl)});

 /* ---------- 床のパネル(3×3マス)：ドット / 赤いX / 赤いドクロ / 王冠 / 星 / ？ ---------- */
 tr(()=>{
  const star=(x,cx,cy,R,r)=>{x.beginPath();for(let i=0;i<10;i++){const a=-PI/2+i*PI/5,q=i%2?r:R;x[i?'lineTo':'moveTo'](cx+Math.cos(a)*q,cy+Math.sin(a)*q)}x.closePath()};
  const tileTex=(face,edge,sym)=>cv(256,256,x=>{rrect(x,8,14,240,236,34);x.fillStyle='rgba(18,16,70,.38)';x.fill();rrect(x,8,8,240,236,34);x.fillStyle=edge;x.fill();rrect(x,12,10,232,220,30);x.fillStyle=face;x.fill();
    x.fillStyle='rgba(255,255,255,.1)';rrect(x,20,16,216,70,24);x.fill();if(sym)sym(x);
    const q=x.createLinearGradient(0,0,256,256);q.addColorStop(0,'rgba(255,255,255,.16)');q.addColorStop(.4,'rgba(255,255,255,0)');q.addColorStop(1,'rgba(10,10,50,.12)');x.fillStyle=q;rrect(x,12,10,232,220,30);x.fill()},1,1,0);
  const dot=x=>{x.fillStyle='#2b2e7c';x.beginPath();x.arc(128,126,26,0,TAU);x.fill();x.fillStyle='#f1f1fb';x.beginPath();x.arc(128,121,24,0,TAU);x.fill()};
  const xs=x=>{x.lineCap='round';x.strokeStyle='#ad2147';x.lineWidth=46;x.beginPath();x.moveTo(78,84);x.lineTo(178,184);x.moveTo(178,84);x.lineTo(78,184);x.stroke();x.strokeStyle='#fff0f3';x.lineWidth=40;x.beginPath();x.moveTo(78,78);x.lineTo(178,178);x.moveTo(178,78);x.lineTo(78,178);x.stroke()};
  const skull=x=>{x.fillStyle='#ad2147';x.beginPath();x.ellipse(128,128,56,52,0,0,TAU);x.fill();rrect(x,100,152,56,48,12);x.fill();
   x.fillStyle='#fff0f3';x.beginPath();x.ellipse(128,120,56,52,0,0,TAU);x.fill();rrect(x,100,144,56,48,12);x.fill();
   x.fillStyle='#e73362';for(const s of[-1,1]){x.save();x.translate(128+s*24,124);x.rotate(s*.45);x.beginPath();x.ellipse(0,0,15,20,0,0,TAU);x.fill();x.restore()}
   x.beginPath();x.moveTo(128,148);x.lineTo(119,166);x.lineTo(137,166);x.closePath();x.fill();x.strokeStyle='#e73362';x.lineWidth=5;x.beginPath();x.moveTo(114,176);x.lineTo(114,190);x.moveTo(128,176);x.lineTo(128,190);x.moveTo(142,176);x.lineTo(142,190);x.stroke()};
  const crown=x=>{const p=[[66,176],[66,98],[98,134],[128,84],[158,134],[190,98],[190,176]];x.lineJoin='round';
   for(const[dy,c]of[[8,'#b9780f'],[0,'#fbd36b']]){x.fillStyle=c;x.beginPath();p.forEach((q,i)=>x[i?'lineTo':'moveTo'](q[0],q[1]+dy));x.closePath();x.fill();rrect(x,66,172+dy,124,26,6);x.fill();for(const q of[[66,98],[128,84],[190,98]]){x.beginPath();x.arc(q[0],q[1]+dy,10,0,TAU);x.fill()}}};
  const stars=x=>{for(const[dy,c]of[[8,'#b9780f'],[0,'#fbd36b']]){x.fillStyle=c;star(x,128,128+dy,64,28);x.fill()}};
  const qm=x=>{x.font='bold 150px "Arial Black",Impact,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillStyle='#b9780f';x.fillText('?',128,142);x.fillStyle='#fff3c4';x.fillText('?',128,134)};
  const TT={dot:tileTex('#585cc4','#33367f',dot),X:tileTex('#e73362','#a61f46',xs),skull:tileTex('#e73362','#a61f46',skull),crown:tileTex('#e4a123','#a8730f',crown),star:tileTex('#e4a123','#a8730f',stars),yel:tileTex('#e4a123','#a8730f',qm)};
  /* どのパネルをどこに置くか：3×3マスずつ。上端(ふち)から数えた段 jj と、左右対称の列 ii で決める(21×33なら 7×11枚) */
  const nI=Math.floor(W/3),nJ=Math.floor(H/3),ox=(W-nI*3)/2,oz=(H-nJ*3)/2,L={};
  for(let j=0;j<nJ;j++)for(let i=0;i<nI;i++){const ii=Math.min(i,nI-1-i),jj=Math.min(j,nJ-1-j),cen=nI%2===1&&i===(nI-1)/2,mid=nJ%2===1&&j===(nJ-1)/2;let k=null;
   if(mid)k=ii===0?'skull':cen?'star':ii===1?'dot':null;
   else if(jj===0)k=ii===0?'X':cen?'crown':'dot';
   else if(jj===1||jj===4)k=(ii===0||cen)?'dot':null;
   else if(jj===3)k=ii===0?'yel':cen?'dot':null;
   if(k)(L[k]=L[k]||[]).push({x:ox+i*3+1.5,y:.016,z:oz+j*3+1.5,s:[3,1,3],r:0})}
  for(const k in L)inst(AQ,std({map:TT[k],roughness:1,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),L[k],0,1)});

 /* ---------- 出撃位置：暗い円盤＋ふちの輪(自陣=青 / 敵陣=ピンク) ---------- */
 tr(()=>{(SD?[]:[[SPW.b,0x3aa8ff,0x0a2a6c],[SPW.t,0xff5a8a,0x5a0f3a]]).forEach(([pp,c,d])=>pp.forEach(([x,z])=>{const m=new T.Mesh(new T.CircleGeometry(.8,32),new T.MeshBasicMaterial({color:dlin(d),transparent:true,opacity:.7,depthWrite:false}));m.rotation.x=-PI/2;m.position.set(x,.03,z);gs.add(m);const r=new T.Mesh(new T.RingGeometry(.66,.84,40),new T.MeshBasicMaterial({color:dlin(c),transparent:true,opacity:.95,depthWrite:false}));r.rotation.x=-PI/2;r.position.set(x,.035,z);gs.add(r)}))});

 /* ---------- 壁：ブロック(A ピンク / E 水色)・サイコロ(D)・ポーン(N)・ナイト(H)。どれも通れない・弾を止める・壁を壊せる攻撃で壊れる(regDM で登録) ---------- */
 tr(()=>{
  const Ls={A:[],E:[],D:[],N:[],H:[]},ao=[];
  for(let z=0;z<H;z++)for(let x=0;x<W;x++){const t=g[z][x];if(Ls[t]){Ls[t].push({x:x+.5,z:z+.5,tx:x,tz:z});ao.push({x:x+.5,y:.014,z:z+.6,s:[1.7,1,1.75],r:0,tx:x,tz:z})}}
  if(ao.length)regDM(AQ,aoMat,ao,0,0);   /* 足もとの影も壁といっしょに消える */
  const blk=(arr,n)=>{if(arr.length)regDM(cubeG,cubeM(n),arr.map(o=>({x:o.x,y:.49,z:o.z,s:[.98,.98,.98],r:0,tx:o.tx,tz:o.tz})))};
  blk(Ls.A,'pink');blk(Ls.E,'cyan');
  /* サイコロ：青い体に白い絵(ドクロ・X・矢印・？)。マスごとに面の組み合わせを変える */
  {const gl=(x,k)=>{x.save();x.fillStyle='#f4faff';x.strokeStyle='#f4faff';x.lineCap='round';x.lineJoin='round';
    if(k==='skull'){x.beginPath();x.ellipse(64,58,31,29,0,0,TAU);x.fill();rrect(x,46,72,36,28,7);x.fill();x.fillStyle='#1d5fb0';for(const s of[-1,1]){x.beginPath();x.ellipse(64+s*13,60,8,10,s*.4,0,TAU);x.fill()}x.beginPath();x.moveTo(64,70);x.lineTo(59,80);x.lineTo(69,80);x.fill()}
    else if(k==='x'){x.lineWidth=17;x.beginPath();x.moveTo(36,36);x.lineTo(92,92);x.moveTo(92,36);x.lineTo(36,92);x.stroke()}
    else if(k==='q'){x.font='bold 104px "Arial Black",Impact,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('?',64,70)}
    else{x.translate(64,64);x.rotate(k==='ar'?PI/2:k==='ad'?PI:k==='al'?-PI/2:0);x.translate(-64,-64);x.beginPath();x.moveTo(64,24);x.lineTo(98,62);x.lineTo(78,62);x.lineTo(78,102);x.lineTo(50,102);x.lineTo(50,62);x.lineTo(30,62);x.closePath();x.fill()}
    x.restore()};
   const DF={},dface=(k,top)=>{const key=k+(top?'t':'s');if(!DF[key]){const t=cv(128,128,x=>{x.fillStyle=top?'#2f86e0':'#1d62b4';x.fillRect(0,0,128,128);x.fillStyle=top?'#46a4f6':'#2f86e0';rrect(x,8,8,112,112,22);x.fill();gl(x,k);
     const q=x.createLinearGradient(0,0,128,128);q.addColorStop(0,'rgba(255,255,255,.3)');q.addColorStop(.36,'rgba(255,255,255,0)');q.addColorStop(1,'rgba(0,10,50,.14)');x.fillStyle=q;x.fillRect(0,0,128,128);
     x.fillStyle='rgba(255,255,255,.45)';rrect(x,18,14,40,11,5);x.fill()},1,1,top?0:1);
    DF[key]=std({map:t,bumpMap:t,bumpScale:.1,roughness:.22,specular:0x8899bb})}return DF[key]};
   const DV=[['x','skull','skull','q','ar','skull'],['ar','al','skull','x','ar','q'],['skull','ar','x','skull','x','al'],['al','x','au','skull','skull','ar'],['q','skull','skull','ar','al','x'],['skull','au','x','q','ad','skull']];
   const byV=DV.map(()=>[]);for(const o of Ls.D)byV[(o.tx*7+o.tz*13)%6].push({x:o.x,y:.47,z:o.z,s:[.94,.94,.94],r:0,tx:o.tx,tz:o.tz});
   byV.forEach((arr,i)=>{if(arr.length)regDM(cubeG,DV[i].map((k,j)=>dface(k,j===2)),arr)})}
  /* ポーン(赤) */
  if(Ls.N.length){const pg=lathe([[0,0],[.4,0],[.42,.06],[.36,.11],[.3,.14],[.2,.32],[.16,.52],[.2,.6],[.3,.65],[.24,.71],[.14,.73],[.18,.81],[.25,.92],[.23,1.06],[.14,1.17],[0,1.2]],18);
   regDM(pg,hsm(0xd9264f,.3,.22),Ls.N.map(o=>({x:o.x,y:0,z:o.z,s:[1,1,1],r:0,tx:o.tx,tz:o.tz})))}
  /* ナイト(ピンク)：台座＋馬の頭(横から見た形を厚みをつけて押し出す) */
  if(Ls.H.length){const bg=lathe([[0,0],[.42,0],[.44,.07],[.36,.14],[.3,.18],[.2,.34],[.2,.5],[.3,.56],[.34,.62],[.0,.62]],18);
   const sh=new T.Shape();sh.moveTo(-.22,0);sh.lineTo(.24,0);sh.lineTo(.16,.2);sh.lineTo(.2,.3);sh.lineTo(.38,.34);sh.lineTo(.4,.46);sh.lineTo(.14,.76);sh.lineTo(.02,.92);sh.lineTo(-.03,.76);sh.lineTo(-.16,.72);sh.lineTo(-.27,.3);sh.closePath();
   const hg=new T.ExtrudeGeometry(sh,{depth:.26,bevelEnabled:true,bevelThickness:.04,bevelSize:.04,bevelSegments:1,curveSegments:4});hg.translate(0,0,-.13);
   const pm=hsm(0xe88bb4,.3,.26);regDM(bg,pm,Ls.H.map(o=>({x:o.x,y:0,z:o.z,s:[1,1,1],r:0,tx:o.tx,tz:o.tz})));
   regDM(hg,pm,Ls.H.map(o=>({x:o.x,y:.58,z:o.z,s:[1.05,1.05,1.05],r:o.x<W/2?0:PI,tx:o.tx,tz:o.tz})))}
 });

 /* ---------- アリーナの縁(濃い青のふち＋ブロックの出っぱり)と、そのまわりの青いマス目の地面 ---------- */
 tr(()=>{
  const GT=cv(128,128,x=>{x.fillStyle='#2b78e0';x.fillRect(0,0,128,128);x.strokeStyle='#4f9df4';x.lineWidth=6;x.strokeRect(0,0,128,128);x.strokeStyle='#2468c8';x.lineWidth=2;x.beginPath();x.moveTo(64,0);x.lineTo(64,128);x.moveTo(0,64);x.lineTo(128,64);x.stroke()},(W+100)/2,(H+110)/2,0);
  const lw=new T.Mesh(new T.PlaneGeometry(W+100,H+110),std({map:GT,bumpMap:GT,bumpScale:.15,roughness:.85,specular:0x2c3a66}));lw.rotation.x=-PI/2;lw.position.set(W/2,LOWY,H/2);gs.add(lw);
  const rm=hsm(0x2b3190,.35,.5),cap=hsm(0x4a52d0,.4,.4);
  const rim=(w,d,x,z)=>{mesh(new T.BoxGeometry(w,.9,d),rm,gs,x,LOWY+.45,z);mesh(new T.BoxGeometry(w,.08,d),cap,gs,x,LOWY+.94,z)};
  rim(1.4,H+2.8,-.7,H/2);rim(1.4,H+2.8,W+.7,H/2);rim(W,1.4,W/2,-.7);rim(W,1.4,W/2,H+.7);
  const st=[];for(let x=.5;x<W;x+=1){st.push({x,y:LOWY+1.02,z:-.7,s:[1,1,1],r:0},{x,y:LOWY+1.02,z:H+.7,s:[1,1,1],r:0})}for(let z=.5;z<H;z+=1){st.push({x:-.7,y:LOWY+1.02,z,s:[1,1,1],r:0},{x:W+.7,y:LOWY+1.02,z,s:[1,1,1],r:0})}
  inst(new T.CylinderGeometry(.3,.3,.14,10),hsm(0x6a72f0,.4,.4),st,0,1)});

 /* ---------- まわりの飾り ---------- */
 const CUBL={},polyAdd=(shape,col,x,z,ry,sc,y0)=>{const SH={I:[[0,0],[1,0],[2,0],[3,0]],L:[[0,0],[0,1],[0,2],[1,2]],T:[[0,0],[1,0],[2,0],[1,1]],S:[[1,0],[2,0],[0,1],[1,1]],O:[[0,0],[1,0],[0,1],[1,1]]}[shape];
  let mx=0,mz=0;SH.forEach(c=>{mx+=c[0];mz+=c[1]});mx/=SH.length;mz/=SH.length;const cs=Math.cos(ry),sn=Math.sin(ry);
  SH.forEach(c=>{const lx=(c[0]-mx)*sc,lz=(c[1]-mz)*sc;(CUBL[col]=CUBL[col]||[]).push({x:x+lx*cs+lz*sn,y:(y0==null?LOWY:y0)+sc*.49,z:z-lx*sn+lz*cs,s:[sc*.98,sc*.98,sc*.98],r:ry})})};
 /* チェス盤＋駒(左) */
 tr(()=>{const bx=-5.4,bz=17,bw=7.2,bd=14.4,gr=grp(bx,LOWY,bz,1,0,10,10);
  mesh(new T.BoxGeometry(bw+.9,.55,bd+.9),hsm(0x23275a,.35,.5),gr,0,.275,0);
  const CT=cv(256,256,x=>{x.fillStyle='#e8ebf6';x.fillRect(0,0,256,256);x.fillStyle='#3a3d63';x.fillRect(0,0,128,128);x.fillRect(128,128,128,128)},2,4,0);
  const top=new T.Mesh(new T.PlaneGeometry(bw,bd),std({map:CT,bumpMap:CT,bumpScale:.12,roughness:.34,specular:0x555566}));top.rotation.x=-PI/2;top.position.set(0,.57,0);top.receiveShadow=true;gr.add(top);
  const PG={pawn:lathe([[0,0],[.42,0],[.44,.08],[.34,.16],[.2,.4],[.18,.55],[.3,.62],[.2,.7],[.28,.9],[.18,1.1],[0,1.14]]),rook:lathe([[0,0],[.5,0],[.5,.12],[.36,.2],[.3,.9],[.44,.98],[.44,1.3],[.3,1.3],[.3,1.2],[0,1.2]]),
   bishop:lathe([[0,0],[.46,0],[.46,.1],[.3,.2],[.2,.8],[.34,.9],[.2,1.0],[.3,1.25],[.12,1.55],[0,1.58]]),queen:lathe([[0,0],[.5,0],[.5,.12],[.32,.22],[.2,1.0],[.4,1.25],[.46,1.6],[.2,1.5],[.1,1.7],[0,1.72]]),
   king:lathe([[0,0],[.5,0],[.5,.12],[.32,.22],[.2,1.0],[.42,1.25],[.38,1.6],[.2,1.7],[0,1.72]])};
  const WM=hsm(0xe6e9f4,.4,.35),BM_=hsm(0x2a2c44,.4,.35);
  [['rook',1,-2.4,-4.2],['bishop',1,0,-2.2],['queen',1,2.2,-5.2],['pawn',1,-2.2,0],['pawn',1,.4,1.6],['king',0,2.4,3.2],['pawn',0,-1.2,5.2],['rook',0,1.6,6.2],['bishop',0,-2.6,3.4],['pawn',1,2.4,0.2]].forEach(([k,w,px,pz])=>{mesh(PG[k],w?WM:BM_,gr,px,.57,pz,1.15)});
  /* 金のコイン */
  const gold=hsm(0xf0b52a,.35,.35,{metalness:.2});for(let i=0;i<4;i++)mesh(new T.CylinderGeometry(.62,.62,.16,18),gold,gr,3.1,.66,-5+i*1.6)});
 /* 虹のアーチ(左上)：ピンク・黄・緑・青 */
 tr(()=>{const gr=grp(-7.6,LOWY,2,1,PI/2,8,8);[[0xf0509a,3.4],[0xffc531,4.2],[0x32c24a,5],[0x2f8cff,5.8]].forEach(([c,R])=>{const m=mesh(new T.TorusGeometry(R,.52,10,36,PI),hsm(c,.4,.45),gr,0,0,0);m.rotation.y=0});});
 /* トランプ(右)：立てかけた大きなカード(スペード・クローバー) */
 tr(()=>{const mk=(suit)=>cv(256,364,x=>{x.fillStyle='#f4f5fa';rrect(x,0,0,256,364,24);x.fill();x.strokeStyle='#cfd2e6';x.lineWidth=6;rrect(x,6,6,244,352,20);x.stroke();x.fillStyle='#262a46';x.save();x.translate(128,182);
    if(suit==='s'){x.beginPath();x.moveTo(0,-84);x.bezierCurveTo(70,-20,84,10,46,40);x.bezierCurveTo(26,56,6,44,4,28);x.lineTo(14,74);x.lineTo(-14,74);x.lineTo(-4,28);x.bezierCurveTo(-6,44,-26,56,-46,40);x.bezierCurveTo(-84,10,-70,-20,0,-84);x.fill()}
    else{for(const[a,b]of[[0,-40],[-38,18],[38,18]]){x.beginPath();x.arc(a,b,34,0,TAU);x.fill()}x.beginPath();x.moveTo(-10,10);x.lineTo(10,10);x.lineTo(18,84);x.lineTo(-18,84);x.closePath();x.fill()}
    x.restore();x.font='bold 46px "Arial Black",sans-serif';x.textAlign='center';x.fillText('A',36,60)},1,1,0);
  const ed=hsm(0xe4e6f2,.4,.5);[[W+6.2,6.5,.4,'s'],[W+7.4,11.2,.15,'c'],[W+6.4,15.4,-.2,'s']].forEach(([x,z,ry,s])=>{const gr=grp(x,LOWY,z,1,ry,4,4),fc=std({map:mk(s),roughness:.5});const c=mesh(new T.BoxGeometry(3.3,4.8,.14),[ed,ed,ed,ed,fc,ed],gr,0,2.2,0);c.rotation.x=-.3})});
 /* 大きなサイコロ(右)：白に黒い点 / ピンクに白い点 */
 tr(()=>{const pip=(n,bg,fg)=>cv(128,128,x=>{x.fillStyle=bg;x.fillRect(0,0,128,128);x.fillStyle=fg;const P={1:[[64,64]],2:[[34,34],[94,94]],3:[[34,34],[64,64],[94,94]],4:[[34,34],[94,34],[34,94],[94,94]],5:[[34,34],[94,34],[64,64],[34,94],[94,94]],6:[[34,30],[94,30],[34,64],[94,64],[34,98],[94,98]]}[n];P.forEach(q=>{x.beginPath();x.arc(q[0],q[1],13,0,TAU);x.fill()})},1,1,.5);
  const dm=(bg,fg)=>[3,4,1,6,2,5].map(n=>std({map:pip(n,bg,fg),roughness:.4})),WD=dm('#f2f3fa','#262a46'),PD=dm('#ff5ca8','#fff4fa'),G=rbox(.1,3,0);
  [[W+4.4,2.6,3.2,.5,WD],[W+8,20,2.8,-.4,PD],[W+6.8,-3.2,2.6,.2,PD]].forEach(([x,z,s,ry,mt])=>{const m=mesh(G,mt,gs,x,LOWY+s/2,z,s);m.rotation.set(.08,ry,.05)})});
 /* ○×ゲームの盤(右) */
 tr(()=>{const gr=grp(W+5.6,LOWY,26,1,.1,6,6);
  const BT=cv(256,256,x=>{x.fillStyle='#c98a46';x.fillRect(0,0,256,256);x.fillStyle='rgba(120,70,20,.2)';for(let i=0;i<8;i++)x.fillRect(0,i*32+8,256,8);x.fillStyle='#6a4220';x.fillRect(80,10,9,236);x.fillRect(167,10,9,236);x.fillRect(10,80,236,9);x.fillRect(10,167,236,9)},1,1,0);
  mesh(new T.BoxGeometry(7.4,.6,7.4),[hsm(0x7a4a22,.4),hsm(0x7a4a22,.4),std({map:BT,roughness:.7}),hsm(0x7a4a22,.4),hsm(0x7a4a22,.4),hsm(0x7a4a22,.4)],gr,0,.3,0);
  const xm=hsm(0x2f3350,.4,.4),om=hsm(0xc8cde0,.4,.3,{metalness:.2});
  [[-2.4,-2.4],[0,2.4],[2.4,0]].forEach(([a,b])=>{for(const s of[-1,1]){const m=mesh(new T.BoxGeometry(2.3,.5,.55),xm,gr,a,.85,b);m.rotation.y=s*PI/4}});
  [[2.4,-2.4],[-2.4,0],[0,0]].forEach(([a,b])=>{const m=mesh(new T.TorusGeometry(.85,.3,10,22),om,gr,a,.75,b);m.rotation.x=PI/2})});
 /* パズルのピース(平たい板＋出っぱり) */
 tr(()=>{const pc=(x,z,ry,c,s)=>{const gr=grp(x,LOWY,z,s||1,ry,3,3),m=hsm(c,.4,.5);mesh(new T.BoxGeometry(3,.6,3),m,gr,0,.3,0);mesh(new T.CylinderGeometry(.62,.62,.6,14),m,gr,1.9,.3,0);mesh(new T.CylinderGeometry(.62,.62,.6,14),m,gr,0,.3,-1.9);
   mesh(new T.CylinderGeometry(.5,.5,.62,14),hsm(0x14124a,.3,.6),gr,-1.5,.31,0)};
  pc(W+8.6,-6.4,.3,0xf2c21c,1.1);pc(W+8.2,8.6,-.4,0x2f8cff,1);pc(-8.4,28,.5,0x32c24a,1.1);pc(-4.2,H+6,-.2,0xf2c21c,1);pc(W+7.2,H+4.2,.2,0xf0509a,1.1);pc(-8.4,-5,.3,0x32c24a,1)});
 /* テトリスのブロック(色ごとにまとめて描く) */
 tr(()=>{[['I','cyan',W+3.6,H-5.2,PI/2,1.05],['L','pink',W+6.4,H-9.4,.35,1.05],['S','green',W+4.2,12.4,.5,1],['O','orange',W+3.4,20.2,0,1.05],['I','red',W+8.6,13.8,PI/2,1],['T','yellow',W+3.8,H+3.4,.2,1.1],
   ['L','blue',-3.2,H+3.8,PI,1.05],['T','purple',-7.2,H-3,.4,1.05],['I','cyan',-4.4,-4.8,0,1.05],['S','pink',-3.8,6.6,.3,1],['O','yellow',W+3.4,-2.6,0,1.05],['L','green',-8.6,26.4,-.5,1]].forEach(a=>polyAdd(...a));
  for(const n in CUBL)inst(cubeG,cubeM(n),CUBL[n])});
 /* 六角タイルと大きなポーン(下の左右・上) */
 tr(()=>{const hx=hsm(0xff9a2a,.4,.5),HG=new T.CylinderGeometry(.98,.98,.34,6),cols=[0xff9a2a,0xe9402f,0xffd23a,0x32c24a,0x2f8cff],byC=cols.map(()=>[]);
  const put=(cx,cz,n)=>{for(let i=0;i<n;i++)for(let j=0;j<3;j++){const x=cx+i*1.72+(j%2)*.86,z=cz+j*1.5;byC[(i*2+j*3)%cols.length].push({x,y:LOWY+.17,z,s:[1,1,1],r:0})}};
  put(W+1.8,H+1.8,5);put(-9,H+1.6,4);put(W+2.4,-8,3);cols.forEach((c,i)=>{if(byC[i].length)inst(HG,hsm(c,.4,.45),byC[i],0,1)});
  const pawnG=PG0();function PG0(){return lathe([[0,0],[.4,0],[.42,.06],[.36,.11],[.3,.14],[.2,.32],[.16,.52],[.2,.6],[.3,.65],[.24,.71],[.14,.73],[.18,.81],[.25,.92],[.23,1.06],[.14,1.17],[0,1.2]],16)}
  [[W+3.4,H+4.6,0x32c24a,1.8],[-3.6,H+2.6,0xff9a2a,1.8],[W+9.4,-2.4,0x2f8cff,2.2],[-2.8,-3.6,0x2f8cff,1.8],[-4.4,H-7,0xe9402f,1.5],[W+6.2,H-3,0xe9402f,1.8]].forEach(([x,z,c,s])=>mesh(pawnG,hsm(c,.3,.35),gs,x,LOWY,z,s))});
 /* 「PUZZLE WORLD」の台座(下=自陣のうしろ / 上=敵陣のうしろ) */
 tr(()=>{const sign=t=>cv(512,128,x=>{const q=x.createLinearGradient(0,0,512,0);q.addColorStop(0,'#2a2f9a');q.addColorStop(1,'#6a2fc8');x.fillStyle=q;rrect(x,0,0,512,128,22);x.fill();x.strokeStyle='#ff5ccf';x.lineWidth=8;rrect(x,6,6,500,116,18);x.stroke();
    x.font='bold 70px "Arial Black",Impact,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillStyle='#4a1a80';x.fillText(t,258,70,440);x.fillStyle='#ffffff';x.fillText(t,256,64,440)},1,1,0);
  const ped=(x,z,txt)=>{const gr=grp(x,LOWY,z,.85,0,6,6);mesh(new T.CylinderGeometry(4.2,4.6,.9,28),hsm(0x2a6cf0,.35,.4),gr,0,.45,0);mesh(new T.CylinderGeometry(3.8,3.95,.42,28),hsm(0xf040b4,.35,.35),gr,0,1.1,0);mesh(new T.CylinderGeometry(3.3,3.3,.3,28),hsm(0x1a2060,.35,.5),gr,0,1.46,0);
   const sg=new T.Mesh(new T.PlaneGeometry(6.2,1.55),std({map:sign(txt),roughness:.6}));sg.position.set(0,2.4,-1.2);sg.rotation.x=-.5;gr.add(sg);
   for(const s of[-1,1])mesh(new T.CylinderGeometry(.3,.3,2.1,10),hsm(0xffd23a,.4,.4),gr,s*3.2,2.1,-1.3)};
  ped(W/2,H+5.4,'PUZZLE WORLD');ped(W/2,-5.4,'WELCOME')});
}


/* ===== クリスマステーマ：ブロスタ「クリスマス」風の雪のおもちゃの国(スクリーンショットを見ながら再現) =====
   床=紺色にひび割れ
   壁(通れない・弾も止める)：I=アイスブロック / G=プレゼント = 壁を壊せる攻撃で壊れる / T=Xブロック(うすい紫) = 絶対に壊れない
   ブッシュ(b)だけは壁ではない(上の共通処理で配置済み・雪をかぶった白い草・隠れられる)
   A〜E=ワープ装置(上の WARP が位置を持っている。床なので歩ける。ここでは見た目だけ作る)
   まわり=雪の地面・クリスマスツリー・プレゼント・キャンディケイン・赤い線路・金色の大きな門(上=敵陣)・氷のタレットと電飾(下=自陣)・降る雪 */
if(THX){
 const LOWY=-.5,PI=Math.PI,TAU=PI*2;
 /* ★どこか1つの飾りで例外が出ても、他の部分とゲームは止めない(画面にエラーは出さない) */
 const tr=f=>{try{f()}catch(e){try{console.warn('クリスマステーマ:',e)}catch(_){}}};
 const hcc=(h,k)=>new T.Color(...dcol(h,k==null?.35:k)),hsm=(h,k,r,o)=>std(Object.assign({color:hcc(h,k),roughness:r==null?.6:r},o||{}));
 const grp=(x,y,z,s,ry,a,b)=>{const gr=new T.Group();gr.position.set(x,y,z);if(s)gr.scale.setScalar(s);if(ry)gr.rotation.y=ry;gs.add(gr);cullReg(gr,z-(a==null?4:a),z+(b==null?4:b));return gr};
 const mesh=(geo,mt,gr,x,y,z,sx,sy,sz)=>{const m=new T.Mesh(geo,mt);m.position.set(x||0,y||0,z||0);if(sx!=null)m.scale.set(sx,sy==null?sx:sy,sz==null?sx:sz);gr.add(m);return m};
 const rrect=(x,a,b,c,d,r)=>{x.beginPath();x.moveTo(a+r,b);x.arcTo(a+c,b,a+c,b+d,r);x.arcTo(a+c,b+d,a,b+d,r);x.arcTo(a,b+d,a,b,r);x.arcTo(a,b,a+c,b,r);x.closePath()};

 /* ---------- 飾りを「頂点色つきの1つのジオメトリ」にまとめる道具(描画の回数を減らす)。色は「ライティング後にその色に見える反射率」に直して入れる ---------- */
 const _m=new T.Matrix4(),_q=new T.Quaternion(),_e=new T.Euler(),_v=new T.Vector3(),_s=new T.Vector3(),_n=new T.Matrix3();
 const Coll=()=>({p:[],n:[],c:[],z0:1e9,z1:-1e9});
 /* hex=色(null ならジオメトリが持っている頂点色をそのまま使う) / o={s:大きさ(数 or [x,y,z]),rx,ry,rz,k:光の係数,basic:光らせる(ライトの影響を受けない色)} */
 const cadd=(C,geo,hex,x,y,z,o)=>{o=o||{};
  const sc=o.s==null?[1,1,1]:Array.isArray(o.s)?o.s:[o.s,o.s,o.s];
  _e.set(o.rx||0,o.ry||0,o.rz||0,'YXZ');_q.setFromEuler(_e);_v.set(x,y,z);_s.set(sc[0],sc[1],sc[2]);_m.compose(_v,_q,_s);_n.getNormalMatrix(_m);
  const g2=geo.index?geo.toNonIndexed():geo,pa=g2.attributes.position,na=g2.attributes.normal,ca=hex==null?g2.attributes.color:null;
  const col=hex==null?null:o.basic?(()=>{const c=dlin(hex);return[c.r,c.g,c.b]})():dcol(hex,o.k==null?.4:o.k);
  for(let i=0;i<pa.count;i++){
   _v.fromBufferAttribute(pa,i).applyMatrix4(_m);C.p.push(_v.x,_v.y,_v.z);if(_v.z<C.z0)C.z0=_v.z;if(_v.z>C.z1)C.z1=_v.z;
   _v.fromBufferAttribute(na,i).applyMatrix3(_n).normalize();C.n.push(_v.x,_v.y,_v.z);
   if(ca)C.c.push(ca.getX(i),ca.getY(i),ca.getZ(i));else C.c.push(col[0],col[1],col[2])}};
 const cgeo=C=>{const g2=new T.BufferGeometry();g2.setAttribute('position',new T.Float32BufferAttribute(C.p,3));g2.setAttribute('normal',new T.Float32BufferAttribute(C.n,3));g2.setAttribute('color',new T.Float32BufferAttribute(C.c,3));return g2};
 /* z方向の帯(7マスごと)に分けてまとめる：画面に入っている帯だけ描かれる */
 const Bands=()=>{const M=new Map();return{
  add(geo,hex,x,y,z,o){const k=Math.floor(z/7);let C=M.get(k);if(!C){C=Coll();M.set(k,C)}cadd(C,geo,hex,x,y,z,o)},
  flush(mt){M.forEach(C=>{if(!C.p.length)return;const m=new T.Mesh(cgeo(C),mt);m.castShadow=false;m.receiveShadow=false;gs.add(m);cullReg(m,C.z0-2,C.z1+2)})}}};
 const SCN=Bands(),GLW=Bands();   /* SCN=ふつうの飾り / GLW=光る飾り(電飾・星・ゲートの赤い円) */
 const BX=new T.BoxGeometry(1,1,1),CYL=(a,b,h,n)=>new T.CylinderGeometry(a,b,h,n||12),CON=(r,h,n)=>new T.ConeGeometry(r,h,n||14),SPH=(r,n)=>new T.SphereGeometry(r,n||10,Math.ceil((n||10)*.7));
 const fmod=(a,b)=>((a%b)+b)%b;

 /* ---------- 床：紺色にひび割れ(8×8マスでくり返す) ---------- */
 tr(()=>{const S=512,CR=[];
  for(let i=0;i<22;i++){let x=sr()*S,y=sr()*S,a=sr()*TAU;const pts=[[x,y]],n=6+Math.floor(sr()*6),st=14+sr()*16;
   for(let j=0;j<n;j++){a+=(sr()-.5)*1.3;x+=Math.cos(a)*st;y+=Math.sin(a)*st;pts.push([x,y])}CR.push(pts)}
  const FT=cv(S,S,x=>{x.fillStyle='#3b4685';x.fillRect(0,0,S,S);
   x.fillStyle='rgba(255,255,255,.025)';for(let i=0;i<40;i++){x.beginPath();x.ellipse(sr()*S,sr()*S,20+sr()*50,12+sr()*30,sr()*PI,0,TAU);x.fill()}
   x.lineCap='round';x.lineJoin='round';
   const draw=(dx,dy,col,lw)=>{x.strokeStyle=col;x.lineWidth=lw;for(const pts of CR){x.beginPath();pts.forEach((q,i)=>x[i?'lineTo':'moveTo'](q[0]+dx,q[1]+dy));x.stroke()}};
   wrap(S,(a,b)=>{x.save();x.translate(a,b);draw(2,2,'#2b3568',4);draw(0,0,'#5964a6',2.4);x.restore()})},W/8,H/8,0);
  const pl=new T.Mesh(new T.PlaneGeometry(W+.1,H+.1),std({map:FT,roughness:1}));pl.rotation.x=-PI/2;pl.position.set(W/2,0,H/2);pl.receiveShadow=true;gs.add(pl)});

 /* ---------- 出撃位置：暗い円盤＋ふちの輪(自陣=青 / 敵陣=ピンク) ---------- */
 tr(()=>{(SD?[]:[[SPW.b,0x3aa8ff,0x0a2a6c],[SPW.t,0xff5a8a,0x5a0f3a]]).forEach(([pp,c,d])=>pp.forEach(([x,z])=>{const m=new T.Mesh(new T.CircleGeometry(.8,32),new T.MeshBasicMaterial({color:dlin(d),transparent:true,opacity:.7,depthWrite:false}));m.rotation.x=-PI/2;m.position.set(x,.03,z);gs.add(m);const r=new T.Mesh(new T.RingGeometry(.66,.84,40),new T.MeshBasicMaterial({color:dlin(c),transparent:true,opacity:.95,depthWrite:false}));r.rotation.x=-PI/2;r.position.set(x,.035,z);gs.add(r)}))});

 /* ---------- 壁のブロックの絵(アイス・X)：[上のふち, 上のへこみ, 横のふち, 横のへこみ] ---------- */
 const CBK={ice:['#58d4ff','#1fb0f4','#2a96d8','#0e72b6'],xb:['#f4efff','#dcd3fb','#cbc1f1','#b4a8e8']};
 const cubeMats=n=>{const c=CBK[n],mk=(rim,ins,k,top)=>cv(128,128,x=>{x.fillStyle=rim;x.fillRect(0,0,128,128);x.fillStyle=ins;rrect(x,22,22,84,84,8);x.fill();
   x.fillStyle='rgba(0,0,0,.2)';x.fillRect(22,22,84,9);x.fillRect(22,22,9,84);x.fillStyle='rgba(255,255,255,.16)';x.fillRect(22,97,84,9);x.fillRect(97,22,9,84);
   if(n==='ice'&&top){x.fillStyle='rgba(255,255,255,.28)';rrect(x,30,30,34,14,6);x.fill()}   /* 上の面に、つるっとした光 */
   if(n==='xb'){x.lineCap='round';x.strokeStyle=top?'#a89be2':'#9d90db';x.lineWidth=top?17:13;x.beginPath();x.moveTo(44,44);x.lineTo(84,84);x.moveTo(84,44);x.lineTo(44,84);x.stroke();
    x.strokeStyle='rgba(255,255,255,.55)';x.lineWidth=4;x.beginPath();x.moveTo(42,40);x.lineTo(82,80);x.stroke()}},1,1,k);
  const tp=std({map:mk(c[0],c[1],0,1),roughness:.45}),sd=std({map:mk(c[2],c[3],1,0),roughness:.5});return[sd,sd,tp,sd,sd,sd]};   /* 面の順番=+x,-x,上,下,+z,-z */
 const CUBM={},cubeM=n=>CUBM[n]||(CUBM[n]=cubeMats(n)),cubeG=rbox(.08,3,0);
 const aoMat=new T.MeshBasicMaterial({map:AOR,color:dlin(0x0e1642),transparent:true,opacity:.42,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});

 /* ---------- プレゼントの形(赤い箱＋金のリボン＋リボンの結び目)。1マス＝1個。頂点色つき ---------- */
 const giftG=(()=>{const C=Coll(),R=0xe0213f,RD=0xb8132e,GD=0xf6c63a;
  cadd(C,BX,R,0,.37,0,{s:[.9,.74,.9]});cadd(C,BX,RD,0,.78,0,{s:[.97,.16,.97]});   /* 箱とふた */
  cadd(C,BX,GD,0,.4,0,{s:[.2,.76,.92]});cadd(C,BX,GD,0,.4,0,{s:[.92,.76,.2]});   /* 横まわりのリボン */
  cadd(C,BX,GD,0,.79,0,{s:[.22,.18,.99]});cadd(C,BX,GD,0,.79,0,{s:[.99,.18,.22]});   /* ふたのリボン */
  cadd(C,SPH(.15,8),GD,-.13,.97,0,{s:[1.3,.8,.7],rz:.55});cadd(C,SPH(.15,8),GD,.13,.97,0,{s:[1.3,.8,.7],rz:-.55});cadd(C,SPH(.09,8),0xe0a81c,0,.93,0);   /* 結び目 */
  return cgeo(C)})();
 const giftMat=std({vertexColors:true,roughness:.5});

 /* ---------- 壁：アイスブロックI / プレゼントG / XブロックT。どれも通れない・弾を止める。I と G は壁を壊せる攻撃で壊れる(regDM で登録)。T(Xブロック)だけは絶対に壊れない(登録しない・TC にも入れない) ---------- */
 tr(()=>{
  const Ls={I:[],G:[],T:[]},ao=[],aoT=[];
  for(let z=0;z<H;z++)for(let x=0;x<W;x++){const t=g[z][x];if(Ls[t]){Ls[t].push({x:x+.5,z:z+.5,tx:x,tz:z});(t==='T'?aoT:ao).push({x:x+.5,y:.014,z:z+.6,s:[1.7,1,1.75],r:0,tx:x,tz:z})}}
  if(ao.length)regDM(AQ,aoMat,ao,0,0);   /* 壊せるマスの足もとの影は壁といっしょに消える */
  if(aoT.length)inst(AQ,aoMat,aoT,0,0);
  const blk=(arr,n,brk)=>{if(arr.length)(brk?regDM:inst)(cubeG,cubeM(n),arr.map(o=>({x:o.x,y:.49,z:o.z,s:[.98,.98,.98],r:0,tx:o.tx,tz:o.tz})))};
  blk(Ls.I,'ice',1);blk(Ls.T,'xb',0);
  if(Ls.G.length)regDM(giftG,giftMat,Ls.G.map(o=>({x:o.x,y:0,z:o.z,s:[1,1,1],r:(fmod(o.tx*7+o.tz*13,5)-2)*.05,tx:o.tx,tz:o.tz})))});

 /* ---------- ワープ装置の見た目：本家ブロスタ風。八角形の金属フレーム＋四隅の留め具＋中央の暖色に光る円形パッド。
    組の色(A=赤 B=青 C=緑 D=黄 E=紫)はパッド外周の輪と光の柱の外側で示し、パッド自体は画像のようにオレンジ/ピンクに光る。
    待機=暖色にゆっくり脈打つ / 乗っている=白い円が広がって明るくなる / 開いている=暖色の光の柱＋回る輪 / 使えない=灰色で戻っていく ---------- */
 tr(()=>{if(!WARP.pads.length)return;
  const frameM=hsm(0x7d879c,.32,.45),frameD=hsm(0x49536b,.3,.5),brkM=hsm(0x39425a,.3,.5),boltM=hsm(0xc7d2e4,.4,.35);
  const oct=new T.CylinderGeometry(.82,.9,.13,8),octIn=new T.CylinderGeometry(.68,.72,.16,8),disc=new T.CylinderGeometry(.6,.6,.06,32),brk=new T.BoxGeometry(.34,.18,.32),bolt=new T.CylinderGeometry(.07,.07,.07,10);
  const ringG=new T.TorusGeometry(.63,.045,8,40);ringG.rotateX(PI/2);
  const spinG=new T.TorusGeometry(.72,.035,8,40);spinG.rotateX(PI/2);
  const chgG=new T.CircleGeometry(.58,28);chgG.rotateX(-PI/2);
  const cdG=new T.CircleGeometry(.62,28);cdG.rotateX(-PI/2);
  const beamG=new T.CylinderGeometry(.58,.66,3.6,24,1,true),beam2G=new T.CylinderGeometry(.34,.42,3.6,20,1,true);
  const padTex=(()=>{const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');
   const g=x.createRadialGradient(128,128,6,128,128,128);
   g.addColorStop(0,'#fff6e8');g.addColorStop(.22,'#ffd9c2');g.addColorStop(.45,'#ff9d8a');g.addColorStop(.68,'#ff6a4a');g.addColorStop(.88,'#c93a2e');g.addColorStop(1,'#7e2018');
   x.fillStyle=g;x.fillRect(0,0,256,256);
   x.strokeStyle='rgba(255,240,220,.5)';for(const r of[34,62,92,116]){x.lineWidth=r>100?5:3;x.beginPath();x.arc(128,128,r,0,7);x.stroke()}
   for(let i=0;i<90;i++){const a=Math.random()*7,r=14+Math.random()*104;x.fillStyle=Math.random()<.6?'rgba(255,255,255,.75)':'rgba(255,190,140,.8)';x.beginPath();x.arc(128+Math.cos(a)*r,128+Math.sin(a)*r,1+Math.random()*2.6,0,7);x.fill()}
   const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;return t})();
  for(const p of WARP.pads){const col=WARP.COL[p.q.ch],gr=new T.Group();gr.position.set(p.x,0,p.z);gs.add(gr);cullReg(gr,p.z-3,p.z+3);
   mesh(oct,frameD,gr,0,.05,0).rotation.y=PI/8;
   mesh(octIn,frameM,gr,0,.1,0).rotation.y=PI/8;
   for(const a of[PI/4,3*PI/4,5*PI/4,7*PI/4]){const bx=Math.cos(a)*.8,bz=Math.sin(a)*.8;
    mesh(brk,brkM,gr,bx,.12,bz).rotation.y=-a;
    mesh(bolt,boltM,gr,bx,.23,bz)}
   const rm=new T.MeshBasicMaterial({color:dlin(col)}),rg=mesh(ringG,rm,gr,0,.19,0);
   const dm=new T.MeshBasicMaterial({map:padTex}),d=mesh(disc,dm,gr,0,.16,0);
   const cm=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.7,depthWrite:false}),ch=mesh(chgG,cm,gr,0,.2,0);ch.visible=false;
   const bm=new T.MeshBasicMaterial({color:dlin(col),transparent:true,opacity:.3,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}),bs=mesh(beamG,bm,gr,0,1.8,0);bs.visible=false;
   const wm=new T.MeshBasicMaterial({color:dlin(0xff8a5a),transparent:true,opacity:.42,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}),ws=mesh(beam2G,wm,gr,0,1.8,0);ws.visible=false;
   const sm=new T.MeshBasicMaterial({color:dlin(0xffc9a8),transparent:true,opacity:.85,depthWrite:false,blending:T.AdditiveBlending}),sp=mesh(spinG,sm,gr,0,.32,0);sp.visible=false;
   const km=new T.MeshBasicMaterial({color:0x2a2f45,transparent:true,opacity:.66,depthWrite:false}),cd=mesh(cdG,km,gr,0,.215,0);cd.visible=false;
   p.v={d,dm,rg,rm,ch,cm,bs,bm,ws,wm,sp,sm,cd,km,c:dlin(col)}}
  let ta=0;
  WARP.vis=dt=>{ta+=dt;const C=WARP.C;
   for(const p of WARP.pads){const v=p.v,q=p.q;if(!v)continue;const st=q.st;
    if(st==='cool'){v.dm.color.setRGB(.34,.37,.46);v.rm.color.setRGB(.3,.33,.42);v.bs.visible=v.ws.visible=v.sp.visible=false;v.ch.visible=false;v.cd.visible=q.t>0;v.cd.scale.setScalar(Math.max(.05,q.t/C.cool))}
    else if(st==='open'){const f=Math.min(1,q.t/.4),pu=1.25+.18*Math.sin(ta*11+p.k*2);
     v.dm.color.setRGB(pu,pu*.92,pu*.85);v.rm.color.copy(v.c).multiplyScalar(1.5);v.cd.visible=false;v.ch.visible=false;
     v.bs.visible=v.ws.visible=v.sp.visible=true;v.bs.rotation.y+=dt*3;v.ws.rotation.y-=dt*4.4;v.sp.rotation.y+=dt*5.2;
     v.sp.position.y=.32+.16*Math.sin(ta*6+p.k*2);v.sp.scale.setScalar(1+.07*Math.sin(ta*9));
     v.bm.opacity=(.26+.1*Math.sin(ta*9+p.k*2))*f;v.wm.opacity=(.4+.14*Math.sin(ta*12+p.k))*f;v.sm.opacity=.85*f;
     v.bs.scale.set(1,.8+.2*f,1);v.ws.scale.set(1,.8+.2*f,1)}
    else{const pu=.82+.18*Math.sin(ta*3+p.tx*.7+p.tz*.5),k=p.dw/C.stand;
     v.dm.color.setRGB(pu+k*.55,pu*.94+k*.42,pu*.9+k*.3);v.rm.color.copy(v.c).multiplyScalar(.85+.3*k);
     v.bs.visible=v.ws.visible=v.sp.visible=false;v.cd.visible=false;
     v.ch.visible=k>.01;if(k>.01){v.ch.scale.setScalar(Math.max(.05,Math.min(1,k)));v.cm.opacity=.45+.35*k}}}};
 });
 /* ---------- アリーナの縁：氷色の低い壁＋雪のふち(まわりの雪の地面) ---------- */
 tr(()=>{
  const gnd=new T.Mesh(new T.PlaneGeometry(W+140,H+140),std({color:hcc(0xdce8ff,.35),roughness:1}));gnd.rotation.x=-PI/2;gnd.position.set(W/2,LOWY,H/2);gs.add(gnd);
  const rm=hsm(0x2aa6e8,.35,.5),cap=hsm(0xf2f8ff,.4,.5);
  const rim=(w,d,x,z)=>{mesh(new T.BoxGeometry(w,.9,d),rm,gs,x,LOWY+.45,z);mesh(new T.BoxGeometry(w+.12,.12,d+.12),cap,gs,x,LOWY+.95,z)};
  rim(1.4,H+2.8,-.7,H/2);rim(1.4,H+2.8,W+.7,H/2);rim(W,1.4,W/2,-.7);rim(W,1.4,W/2,H+.7)});

 /* ---------- まわりの飾りの部品 ---------- */
 const TREE=(()=>{const C=Coll(),gC=[0x1b7f36,0x229a42,0x2ab34b,0x35c957],BA=[0xe0293a,0x4a58ff,0x8a3ad8,0xffd23f,0xff7a2a];
  cadd(C,CYL(.3,.38,1,8),0x6b3d1e,0,.5,0);
  for(let i=0;i<4;i++){const r=1.8-i*.38,h=1.55-i*.1,y0=.75+i*1.05;
   cadd(C,CON(r,h,14),gC[i],0,y0+h/2,0);
   cadd(C,CON(r*.6,h*.55,14),0xf2f8ff,0,y0+h-h*.275,0,{s:[1.05,1,1.05]});   /* 段の先にのった雪 */
   for(let j=0;j<4;j++){const a=sr()*TAU,tt=.2+sr()*.3,rr=r*(1-tt)+.04;cadd(C,SPH(.14,8),BA[Math.floor(sr()*BA.length)],Math.cos(a)*rr,y0+h*tt,Math.sin(a)*rr)}}   /* かざりの玉 */
  return cgeo(C)})();
 const STAR=(()=>{const C=Coll();cadd(C,new T.OctahedronGeometry(.3),0xffd23f,0,5.15,0,{basic:1,s:[1,1.25,.6]});return cgeo(C)})();
 const GIFTS=(()=>{const C=Coll();   /* 3つ積んだプレゼントの山(大小) */
  const add=(x,y,z,s,ry)=>cadd(C,giftG,null,x,y,z,{s,ry});add(0,0,0,1.5,.2);add(1.45,0,.2,1.15,-.3);add(.55,1.5,.1,1.05,.5);add(-1.2,0,.5,.9,.9);return cgeo(C)})();
 const CANE=(()=>{const C=Coll(),pts=[[0,0,0],[0,1.1,0],[0,1.9,0],[.2,2.45,0],[.62,2.62,0],[.98,2.32,0],[1.02,1.9,0]].map(a=>new T.Vector3(...a)),cu=new T.CatmullRomCurve3(pts),N=16;
  for(let i=0;i<N;i++){const t0=i/N,t1=(i+1)/N,sub=new T.CatmullRomCurve3([cu.getPoint(t0),cu.getPoint((t0+t1)/2),cu.getPoint(t1)]);cadd(C,new T.TubeGeometry(sub,3,.13,8,false),i%2?0xffffff:0xe0293a,0,0,0)}
  return cgeo(C)})();
 const MOUND=(()=>{const C=Coll();cadd(C,SPH(1,12),0xeef4ff,0,0,0,{s:[1,.42,1],k:.35});return cgeo(C)})();

 tr(()=>{
  /* 左右：ツリー・プレゼントの山・キャンディケイン・雪の山 + 赤い線路 */
  const nz=Math.max(4,Math.round(H/5.5));
  for(let i=0;i<nz;i++){const z=1.5+i*(H-3)/(nz-1);
   for(const sd of[-1,1]){const s=.95+sr()*.35,tx=(sd<0?-3.4:W+3.4)+(sr()-.5)*.6,tz=z+(sr()-.5)*1.2,ry=sr()*TAU;
    SCN.add(TREE,null,tx,LOWY,tz,{s,ry});GLW.add(STAR,null,tx,LOWY,tz,{s});   /* 星は木といっしょに同じ大きさ・同じ場所 */
    SCN.add(MOUND,null,tx+sd*.9,LOWY,tz+.4,{s:[2.0,1.1,2.0]});
    const gz=z+(H-3)/(nz-1)/2;   /* ツリーとツリーのあいだ */
    if(gz<H-1){if((i+(sd<0?0:1))%2===0)SCN.add(GIFTS,null,(sd<0?-4.2:W+4.2),LOWY,gz,{s:.7,ry:sd*.5});
     else SCN.add(CANE,null,(sd<0?-1.9:W+1.9),LOWY,gz,{s:.9,ry:sd<0?.2:PI-.2})}}}
  for(const sd of[-1,1]){const tx=sd<0?-7.4:W+7.4,z0=-14,z1=H+14,len=z1-z0;
   SCN.add(BX,0x3b4256,tx,LOWY+.15,(z0+z1)/2,{s:[3.2,.3,len]});   /* 線路の台 */
   for(let z=z0+.4;z<z1;z+=.9)SCN.add(BX,0x6a7186,tx,LOWY+.36,z,{s:[2.9,.12,.4]});   /* まくらぎ */
   for(const rx of[-1.15,1.15])for(let z=z0;z<z1;z+=6)SCN.add(BX,0xd8282f,tx+rx,LOWY+.5,Math.min(z1,z+3),{s:[.26,.3,Math.min(6,z1-z)]});   /* 赤いレール */
   const car=(z)=>{SCN.add(BX,0xd8282f,tx,LOWY+.95,z,{s:[1.9,.9,2.3]});SCN.add(BX,0xf2f2f6,tx,LOWY+1.45,z,{s:[2.0,.12,2.4]});SCN.add(SPH(.45,10),0x8a93a6,tx,LOWY+1.85,z);SCN.add(BX,0x8a93a6,tx,LOWY+1.35,z,{s:[.7,.5,.5]})};   /* コースターの車両(ロボットをのせて) */
   car(sd<0?H*.28:H*.7);car(sd<0?H*.78:H*.22)}
  /* 上(敵陣のうしろ)：金色の大きな門・青い屋根のお家・プレゼントの山・おもちゃ棚・ロープ付きの支柱・赤く光る円 */
  {const cx=W/2,gz=-8.4;
   SCN.add(BX,0x2f67bd,cx,LOWY+4.2,gz-2.2,{s:[W+16,8.4,1.6]});   /* うしろの壁 */
   for(const sd of[-1,1]){const hx=cx+sd*(W/2+3.2);
    SCN.add(BX,0x3b7bd8,hx,LOWY+3.4,gz-.6,{s:[7,6.8,6]});SCN.add(CON(5.6,4.8,4),0x2457b8,hx,LOWY+6.8+2.4,gz-.6,{ry:PI/4});SCN.add(CON(3.4,2.6,4),0xf2f8ff,hx,LOWY+6.8+3.6,gz-.6,{ry:PI/4})}   /* 青い屋根(雪つき) */
   SCN.add(new T.TorusGeometry(4.5,.6,10,30,PI),0xf2b51d,cx,LOWY+3.2,gz,{s:[1,1,.9],k:.3});   /* 金のアーチ */
   for(const sd of[-1,1])SCN.add(CYL(.62,.7,3.2,12),0xf2b51d,cx+sd*4.5,LOWY+1.6,gz,{k:.3});
   const half=new T.CircleGeometry(4,30,0,PI);SCN.add(half,0x86d4ff,cx,LOWY+3.2,gz-.05,{k:.3});   /* 窓(うす青) */
   const bat=new T.Shape(),BP=[[0,.5],[.35,1.1],[.7,.55],[1.5,1.0],[2.3,.9],[3.1,1.7],[2.9,.4],[2.2,-.2],[1.4,-.1],[.8,-.7],[0,-.4]];
   bat.moveTo(0,BP[0][1]);for(let i=1;i<BP.length;i++)bat.lineTo(BP[i][0],BP[i][1]);for(let i=BP.length-2;i>=1;i--)bat.lineTo(-BP[i][0],BP[i][1]);bat.closePath();
   SCN.add(new T.ShapeGeometry(bat),0x0b1230,cx,LOWY+4.5,gz+.05,{s:1.15,k:.2});   /* こうもりのシルエット */
   for(const dx of[-3.2,0,3.2]){GLW.add(new T.CircleGeometry(.62,20),0xff3a4a,cx+dx,LOWY+.55,-1.7,{rx:-PI/2,basic:1})}   /* 赤く光る円 */
   for(const sd of[-1,1]){SCN.add(GIFTS,null,cx+sd*7.4,LOWY,gz+3.2,{s:1.3,ry:sd*.4});SCN.add(GIFTS,null,cx+sd*10.5,LOWY,gz+2,{s:1.1,ry:-sd*.3});
    SCN.add(BX,0xf2b51d,cx+sd*5.6,LOWY+.6,gz+3.8,{s:[1.8,1.2,1.2]});   /* 金のおもちゃ棚 */
    [0xe0293a,0x2f8cff,0xffd23f].forEach((c,i)=>SCN.add(BX,c,cx+sd*5.6+(i-1)*.5,LOWY+1.55,gz+3.8,{s:.42}))}
   /* ロープ付きの支柱 */
   const pz=-3.5,px=[];for(let x=1.2;x<W-.5;x+=2.4)px.push(x);
   px.forEach((x,i)=>{SCN.add(CYL(.1,.13,1.2,8),0xf2b51d,x,LOWY+.6,pz);SCN.add(SPH(.19,8),0xf2b51d,x,LOWY+1.25,pz);
    if(i<px.length-1){const x2=px[i+1],cu=new T.CatmullRomCurve3([new T.Vector3(x,LOWY+1.1,pz),new T.Vector3((x+x2)/2,LOWY+.82,pz),new T.Vector3(x2,LOWY+1.1,pz)]);SCN.add(new T.TubeGeometry(cu,6,.06,6,false),0x6b3dd8,0,0,pz)}})}
  /* 下(自陣のうしろ)：氷のタレット・雪の山・電飾(まるい電球と雪の結晶) */
  {const bz=H+.55;
   [.2,.5,.8].forEach(f=>{const x=W*f;SCN.add(BX,0x2f6fe0,x,LOWY+1.1,bz,{s:[1.3,.8,1.2]});SCN.add(CYL(.38,.38,1,12),0x5a6a88,x,LOWY+1.75,bz,{rz:PI/2,s:[1,1.2,1]});SCN.add(BX,0x2457b8,x,LOWY+1.75,bz+.2,{s:[.95,.8,.9]})});
   for(let x=-3,i=0;x<W+3;x+=.9,i++){const u=fmod(x+3,3.6)/3.6,y=LOWY+2.35-.6*Math.sin(u*PI);GLW.add(SPH(.14,6),i%2?0xffa23a:0xffd23f,x,y,H+2.4,{basic:1})}
   for(let x=-.5;x<W+3;x+=3.6){const y=LOWY+2.15;for(const a of[0,PI/3,2*PI/3])GLW.add(BX,0x7fe0ff,x,y,H+2.45,{s:[.09,.8,.09],rz:a,basic:1})}
   for(let x=-6;x<W+7;x+=3.3)SCN.add(MOUND,null,x,LOWY,H+4.6+sr()*1.5,{s:[2.6,1.8,2.2]})}
  SCN.flush(std({vertexColors:true,roughness:.75}));GLW.flush(new T.MeshBasicMaterial({vertexColors:true}))});

 /* ---------- 降る雪(小さな白い点) ---------- */
 let SNOWF=null;
 tr(()=>{const N=380,pos=new Float32Array(N*3),sp=new Float32Array(N),X0=-14,X1=W+14,Z0=-14,Z1=H+14;
  for(let i=0;i<N;i++){pos[i*3]=X0+sr()*(X1-X0);pos[i*3+1]=sr()*16;pos[i*3+2]=Z0+sr()*(Z1-Z0);sp[i]=.7+sr()*1.1}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));
  const pt=new T.Points(geo,new T.PointsMaterial({color:0xffffff,size:.17,transparent:true,opacity:.85,depthWrite:false,sizeAttenuation:true}));pt.frustumCulled=false;gs.add(pt);
  let ta=0;SNOWF=dt=>{ta+=dt;for(let i=0;i<N;i++){pos[i*3+1]-=sp[i]*dt;pos[i*3]+=Math.sin(ta*.7+i)*.3*dt;if(pos[i*3+1]<0){pos[i*3+1]=16;pos[i*3]=X0+sr()*(X1-X0);pos[i*3+2]=Z0+sr()*(Z1-Z0)}}geo.attributes.position.needsUpdate=true}});
 {const s0=stageFx;stageFx=dt=>{s0(dt);try{if(WARP.vis)WARP.vis(dt);if(SNOWF)SNOWF(dt)}catch(e){}}}
}

/* ===== 宇宙テーマ：夜空にういた、しずかで神秘的な星の舞台 =====
   SFではなく「ロマンチックな夜空」。メカや金属は使わず、星雲・星座・月の石・星のかけら・輪っかのある惑星・オーロラ・流れ星で飾る。
   床=星雲と星座がうつる夜空のような床
   壁(通れない・弾も止める)：O=ムーンストーン(月の岩) = 壁を壊せる攻撃で壊れる / J=スターストーン(光る星の水晶) = 壁を壊せる攻撃で壊れる / Q=ミニ惑星(輪っかのある惑星の像) = 絶対に壊れない
   ブッシュ(b)は壁ではない(上の共通処理で配置済み・星明かりの草・隠れられる・壊せる・燃える)
   まわり(枠外)=星屑がただよう虚空・大きな輪っか付きの惑星と三日月・オーロラ・うかぶ小さな島・ときどき流れ星・足もとにはつららのような水晶の岩 */
if(THS){
 const PI=Math.PI,TAU=PI*2;
 /* ★どこか1つの飾りで例外が出ても、他の部分とゲームは止めない(画面にエラーは出さない) */
 const tr=f=>{try{f()}catch(e){try{console.warn('宇宙テーマ:',e)}catch(_){}}};
 const hcc=(h,k)=>new T.Color(...dcol(h,k==null?.35:k)),hsm=(h,k,r,o)=>std(Object.assign({color:hcc(h,k),roughness:r==null?.6:r},o||{}));
 const fmod=(a,b)=>((a%b)+b)%b,RR=(a,b)=>a+(b-a)*sr(),pick=a=>a[Math.floor(sr()*a.length)];
 const grp=(x,y,z,s,ry,a,b)=>{const gr=new T.Group();gr.position.set(x,y,z);if(s)gr.scale.setScalar(s);if(ry)gr.rotation.y=ry;gs.add(gr);cullReg(gr,z-(a==null?4:a),z+(b==null?4:b));return gr};
 const mesh=(geo,mt,gr,x,y,z,sx,sy,sz)=>{const m=new T.Mesh(geo,mt);m.position.set(x||0,y||0,z||0);if(sx!=null)m.scale.set(sx,sy==null?sx:sy,sz==null?sx:sz);gr.add(m);return m};
 const TM={t:0},ANI=[];   /* TM.t=経過時間 / ANI=毎フレーム動かす物(星のまたたき・うかぶ島・流れ星など) */

 /* ---------- 飾りを「頂点色つきの1つのジオメトリ」にまとめる道具(描画の回数を減らす)。色は「ライティング後にその色に見える反射率」に直して入れる ---------- */
 const _m=new T.Matrix4(),_q=new T.Quaternion(),_e=new T.Euler(),_v=new T.Vector3(),_s=new T.Vector3(),_n=new T.Matrix3();
 const Coll=()=>({p:[],n:[],c:[],z0:1e9,z1:-1e9});
 /* hex=色(null ならジオメトリが持っている頂点色をそのまま使う) / o={s:大きさ(数 or [x,y,z]),rx,ry,rz,k:光の係数,basic:光らせる(ライトの影響を受けない色)} */
 const cadd=(C,geo,hex,x,y,z,o)=>{o=o||{};
  const sc=o.s==null?[1,1,1]:Array.isArray(o.s)?o.s:[o.s,o.s,o.s];
  _e.set(o.rx||0,o.ry||0,o.rz||0,'YXZ');_q.setFromEuler(_e);_v.set(x,y,z);_s.set(sc[0],sc[1],sc[2]);_m.compose(_v,_q,_s);_n.getNormalMatrix(_m);
  const g2=geo.index?geo.toNonIndexed():geo,pa=g2.attributes.position,na=g2.attributes.normal,ca=hex==null?g2.attributes.color:null;
  const col=hex==null?null:o.basic?(()=>{const c=dlin(hex);return[c.r,c.g,c.b]})():dcol(hex,o.k==null?.4:o.k);
  for(let i=0;i<pa.count;i++){
   _v.fromBufferAttribute(pa,i).applyMatrix4(_m);C.p.push(_v.x,_v.y,_v.z);if(_v.z<C.z0)C.z0=_v.z;if(_v.z>C.z1)C.z1=_v.z;
   _v.fromBufferAttribute(na,i).applyMatrix3(_n).normalize();C.n.push(_v.x,_v.y,_v.z);
   if(ca)C.c.push(ca.getX(i),ca.getY(i),ca.getZ(i));else C.c.push(col[0],col[1],col[2])}};
 const cgeo=C=>{const g2=new T.BufferGeometry();g2.setAttribute('position',new T.Float32BufferAttribute(C.p,3));g2.setAttribute('normal',new T.Float32BufferAttribute(C.n,3));g2.setAttribute('color',new T.Float32BufferAttribute(C.c,3));return g2};
 /* z方向の帯(7マスごと)に分けてまとめる：画面に入っている帯だけ描かれる */
 const Bands=()=>{const M=new Map();return{
  add(geo,hex,x,y,z,o){const k=Math.floor(z/7);let C=M.get(k);if(!C){C=Coll();M.set(k,C)}cadd(C,geo,hex,x,y,z,o)},
  flush(mt){M.forEach(C=>{if(!C.p.length)return;const m=new T.Mesh(cgeo(C),mt);m.castShadow=false;m.receiveShadow=false;gs.add(m);cullReg(m,C.z0-2,C.z1+2)})}}};
 const SCN=Bands(),GLW=Bands(),HALO=[];   /* SCN=ふつうの飾り / GLW=光る飾り / HALO=ぼんやり光の輪を付ける場所 [x,y,z,色,大きさ] */
 const BX=new T.BoxGeometry(1,1,1),CYL=(a,b,h,n)=>new T.CylinderGeometry(a,b,h,n||12),CON=(r,h,n)=>new T.ConeGeometry(r,h,n||14),SPH=(r,n)=>new T.SphereGeometry(r,n||10,Math.ceil((n||10)*.7)),OCT=r=>new T.OctahedronGeometry(r);
 /* 色の足し算(反射率の線形補間) */
 const mixc=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];

 /* ---------- 光のテクスチャ(ライトの影響を受けない・白で描いて色はあとから付ける) ---------- */
 const GLOW=cv(128,128,x=>{const q=x.createRadialGradient(64,64,0,64,64,64);q.addColorStop(0,'rgba(255,255,255,1)');q.addColorStop(.22,'rgba(255,255,255,.55)');q.addColorStop(.55,'rgba(255,255,255,.14)');q.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=q;x.fillRect(0,0,128,128)});
 const DOT=cv(64,64,x=>{const q=x.createRadialGradient(32,32,0,32,32,32);q.addColorStop(0,'rgba(255,255,255,1)');q.addColorStop(.3,'rgba(255,255,255,.85)');q.addColorStop(.7,'rgba(255,255,255,.12)');q.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=q;x.fillRect(0,0,64,64)});
 const GLINT=cv(128,128,x=>{const q=x.createRadialGradient(64,64,0,64,64,26);q.addColorStop(0,'rgba(255,255,255,1)');q.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=q;x.fillRect(0,0,128,128);
  x.globalCompositeOperation='lighter';const h=x.createLinearGradient(0,0,128,0);h.addColorStop(0,'rgba(255,255,255,0)');h.addColorStop(.5,'rgba(255,255,255,.95)');h.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=h;x.fillRect(0,62.5,128,3);
  const v=x.createLinearGradient(0,0,0,128);v.addColorStop(0,'rgba(255,255,255,0)');v.addColorStop(.5,'rgba(255,255,255,.95)');v.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=v;x.fillRect(62.5,0,3,128)});   /* 4方向にのびるキラリ */
 const spr=(tex,x,y,z,sx,sy,o)=>{o=o||{};const m=new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false,fog:false,opacity:o.a==null?1:o.a,blending:o.add?T.AdditiveBlending:T.NormalBlending,color:o.c==null?0xffffff:o.c,rotation:o.rot||0});
  const s=new T.Sprite(m);s.position.set(x,y,z);s.scale.set(sx,sy==null?sx:sy,1);gs.add(s);return s};

 /* ---------- 床：夜空をうつした床(星雲のにじみ・ちいさな星・きらめく星・星座の線)。8.9×8.9マスでくり返す ---------- */
 tr(()=>{const S=512,NP=[[110,70,230],[40,160,220],[210,80,170],[60,80,210],[130,100,255],[34,190,180]],NB=[],ST=[],CS=[];
  for(let i=0;i<9;i++)NB.push({x:sr()*S,y:sr()*S,r:90+sr()*140,c:NP[i%NP.length],a:.13+sr()*.1});
  for(let i=0;i<150;i++)ST.push({x:sr()*S,y:sr()*S,r:.5+sr()*1.1,a:.35+sr()*.55,c:sr()<.18?'#ffe9b8':sr()<.35?'#bfe8ff':'#ffffff'});
  for(let i=0;i<8;i++)ST.push({x:sr()*S,y:sr()*S,r:1.5+sr()*1.1,a:.95,c:'#ffffff',big:1});
  for(let k=0;k<3;k++){let x=sr()*S,y=sr()*S;const pts=[[x,y]];for(let j=0;j<4;j++){x+=(sr()-.25)*70;y+=(sr()-.5)*60;pts.push([x,y])}CS.push(pts)}
  const FT=cv(S,S,x=>{const g0=x.createLinearGradient(0,0,S,S);g0.addColorStop(0,'#10123e');g0.addColorStop(.5,'#171452');g0.addColorStop(1,'#201658');x.fillStyle=g0;x.fillRect(0,0,S,S);
   wrap(S,(a,b)=>{x.save();x.translate(a,b);
    x.globalCompositeOperation='lighter';
    for(const n of NB){const q=x.createRadialGradient(n.x,n.y,0,n.x,n.y,n.r),c=n.c;q.addColorStop(0,`rgba(${c[0]},${c[1]},${c[2]},1)`);q.addColorStop(1,`rgba(${c[0]},${c[1]},${c[2]},0)`);x.globalAlpha=n.a;x.fillStyle=q;x.fillRect(n.x-n.r,n.y-n.r,n.r*2,n.r*2)}
    x.globalCompositeOperation='source-over';
    x.lineWidth=1;x.strokeStyle='rgba(190,210,255,.28)';for(const pts of CS){x.globalAlpha=1;x.beginPath();pts.forEach((q,i)=>x[i?'lineTo':'moveTo'](q[0],q[1]));x.stroke();x.fillStyle='rgba(235,242,255,.9)';for(const q of pts){x.beginPath();x.arc(q[0],q[1],2.2,0,TAU);x.fill()}}
    for(const s of ST){x.globalAlpha=s.a;x.fillStyle=s.c;x.beginPath();x.arc(s.x,s.y,s.r,0,TAU);x.fill();
     if(s.big){x.globalAlpha=.55;x.strokeStyle=s.c;x.lineWidth=1;x.beginPath();x.moveTo(s.x-6,s.y);x.lineTo(s.x+6,s.y);x.moveTo(s.x,s.y-6);x.lineTo(s.x,s.y+6);x.stroke()}}
    x.restore()})},W/8.9,H/8.9,0);
  const pl=new T.Mesh(new T.PlaneGeometry(W+.1,H+.1),std({map:FT,roughness:.4,specular:0x6a74ff}));pl.rotation.x=-PI/2;pl.position.set(W/2,0,H/2);pl.receiveShadow=true;gs.add(pl)});

 /* ---------- 出撃位置：やわらかく光る輪(自陣=青 / 敵陣=ピンク) ---------- */
 tr(()=>{(SD?[]:[[SPW.b,0x7fb4ff,0x0a1a5a],[SPW.t,0xff8ad8,0x4a0f4a]]).forEach(([pp,c,d])=>pp.forEach(([x,z])=>{const m=new T.Mesh(new T.CircleGeometry(.8,32),new T.MeshBasicMaterial({color:dlin(d),transparent:true,opacity:.7,depthWrite:false}));m.rotation.x=-PI/2;m.position.set(x,.03,z);gs.add(m);const r=new T.Mesh(new T.RingGeometry(.66,.84,40),new T.MeshBasicMaterial({color:dlin(c),transparent:true,opacity:.95,depthWrite:false}));r.rotation.x=-PI/2;r.position.set(x,.035,z);gs.add(r)}))});

 /* ---------- 壁の形：ムーンストーン(O) / スターストーン(J) / ミニ惑星(Q) ----------
    壊れるもの(O・J)は、崩れる演出のために「ジオメトリの中心が原点・置く高さ y=.5前後」にしてある(足もとの y<.05 だと影の扱いになる) */
 const hh=(x,y,z)=>Math.sin(x*7.3+1.1)*Math.sin(y*6.1+.4)*Math.sin(z*7.7+2.3);   /* 同じ場所には同じ値を返す、なめらかなゆらぎ */
 const moonG=(()=>{const C=Coll(),cr=[[.35,.3,.35],[-.4,.1,.3],[.05,.46,-.1],[.3,-.2,-.4]].map(c=>{const l=Math.hypot(c[0],c[1],c[2]);return c.map(v=>v/l*.5)});
  const lo=dcol(0x7f83b8,.4),hi=dcol(0xdadcf8,.4);
  const mkRock=(r,seed,sq)=>{let ge=new T.IcosahedronGeometry(r,2);ge=ge.index?ge.toNonIndexed():ge;const pa=ge.attributes.position,col=new Float32Array(pa.count*3);
   for(let i=0;i<pa.count;i++){let x=pa.getX(i),y=pa.getY(i),z=pa.getZ(i);const l=Math.hypot(x,y,z),nx=x/l,ny=y/l,nz=z/l;let d=.045*hh(nx+seed,ny,nz),sh=0;
    for(const c of cr){const cd=Math.hypot(nx*.5-c[0],ny*.5-c[1],nz*.5-c[2]);if(cd<.19){const k=1-cd/.19;d-=.06*k*k*(3-2*k);sh=Math.max(sh,k*k)}}   /* クレーター */
    const rr=r+d*(r/.5);pa.setXYZ(i,nx*rr,ny*rr*sq,nz*rr);
    const t=Math.max(0,Math.min(1,.55+ny*.35+hh(nx*2,ny*2,nz*2+seed)*.25-sh*.55)),c=mixc(lo,hi,t);col[i*3]=c[0];col[i*3+1]=c[1];col[i*3+2]=c[2]}
   ge.setAttribute('color',new T.BufferAttribute(col,3));ge.computeVertexNormals();return ge};
  cadd(C,mkRock(.5,0,.84),null,0,0,0);cadd(C,mkRock(.16,3,.9),null,.3,-.36,.3);cadd(C,mkRock(.11,5,.9),null,-.32,-.4,.3);   /* 大きな月の岩と、まわりの小石 */
  return cgeo(C)})();
 const moonMat=std({vertexColors:true,roughness:.8,specular:0x333355});
 const starG=(()=>{const C=Coll(),B=-.5;   /* 星のかけら：光る水晶が束になって生えている。足もとの暗い石の台つき */
  cadd(C,CYL(.46,.5,.12,8),0x2c2a66,0,B+.06,0);
  const spec=[[0,0,1.28,.0,.0,0x8fdcff,0xeaf8ff],[.2,.12,.84,.2,-.3,0xb79cff,0xf2e8ff],[-.22,.1,.72,-.25,.25,0xffa6e8,0xffe6f8],[.02,-.26,.6,.1,.45,0x9ff2e6,0xe6fff9],[-.12,.28,.52,-.3,-.35,0xcfc2ff,0xffffff]];
  const crys=(c1,c2,h)=>{const K=Coll(),bh=h*.66,th=h*.34;cadd(K,CYL(.12,.15,bh,6),c1,0,bh/2,0);cadd(K,CON(.12,th,6),c2,0,bh+th/2,0);return cgeo(K)};   /* 1本の水晶(下から上へ) */
  for(const[x,z,h,tx,tz,c1,c2]of spec)cadd(C,crys(c1,c2,h),null,x,B+.1,z,{rx:tx,rz:tz});   /* ふもとを軸にして傾ける */
  return cgeo(C)})();
 const starMat=new T.MeshPhongMaterial({vertexColors:true,emissive:0x2a3a9a,shininess:80,specular:0xffffff});
 const planetG=(()=>{const C=Coll(),B=-.5;   /* ミニ惑星：石の台の上にうかぶ、輪っかのある小さな惑星。しま模様は頂点の色で描く */
  cadd(C,CYL(.34,.42,.22,12),0x2d2a66,0,B+.11,0);cadd(C,CYL(.37,.37,.04,16),0xe7c46a,0,B+.24,0);
  const a=dcol(0xd7b4ff,.4),b=dcol(0xffc8dc,.4),c=dcol(0x8a6ad8,.4);let sg=new T.SphereGeometry(.31,20,14);sg=sg.index?sg.toNonIndexed():sg;const pa=sg.attributes.position,col=new Float32Array(pa.count*3);
  for(let i=0;i<pa.count;i++){const y=pa.getY(i)/.31,t=.5+.5*Math.sin(y*7+.6),cc=y>.55?c:mixc(a,b,t);col[i*3]=cc[0];col[i*3+1]=cc[1];col[i*3+2]=cc[2]}
  sg.setAttribute('color',new T.BufferAttribute(col,3));cadd(C,sg,null,0,B+.66,0);
  cadd(C,new T.TorusGeometry(.47,.028,6,36),0xf2d78a,0,B+.66,0,{rx:PI/2+.38,rz:.28});cadd(C,new T.TorusGeometry(.53,.018,6,36),0xffc2ee,0,B+.66,0,{rx:PI/2+.38,rz:.28});
  return cgeo(C)})();
 const planetMat=new T.MeshPhongMaterial({vertexColors:true,emissive:0x221a50,shininess:50,specular:0x888899});
 const aoMat=new T.MeshBasicMaterial({map:AOR,color:dlin(0x06061e),transparent:true,opacity:.5,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});

 /* ---------- 壁：O と J は壁を壊せる攻撃で壊れる(regDM で登録・TC にも入れてある)。Q(ミニ惑星)だけは絶対に壊れない(登録しない・TC にも入れない) ---------- */
 tr(()=>{
  const Ls={O:[],J:[],Q:[]},ao=[],aoQ=[],glow=[];
  for(let z=0;z<H;z++)for(let x=0;x<W;x++){const t=g[z][x];if(Ls[t]){Ls[t].push({x:x+.5,z:z+.5,tx:x,tz:z});(t==='Q'?aoQ:ao).push({x:x+.5,y:.014,z:z+.6,s:[1.7,1,1.75],r:0,tx:x,tz:z});if(t==='J')glow.push([x+.5,.75,z+.5,x,z])}}
  if(ao.length)regDM(AQ,aoMat,ao,0,0);   /* 壊せるマスの足もとの影は壁といっしょに消える */
  if(aoQ.length)inst(AQ,aoMat,aoQ,0,0);
  if(Ls.O.length)regDM(moonG,moonMat,Ls.O.map(o=>({x:o.x,y:.44,z:o.z,s:[1,1,1],r:fmod(o.tx*53+o.tz*31,628)/100,tx:o.tx,tz:o.tz})));
  if(Ls.J.length)regDM(starG,starMat,Ls.J.map(o=>({x:o.x,y:.5,z:o.z,s:[1,1,1],r:fmod(o.tx*41+o.tz*17,628)/100,tx:o.tx,tz:o.tz})));
  if(Ls.Q.length)inst(planetG,planetMat,Ls.Q.map(o=>({x:o.x,y:.5,z:o.z,s:[1,1,1],r:fmod(o.tx*29+o.tz*47,628)/100,tx:o.tx,tz:o.tz})));
  /* スターストーンのまわりのぼんやりした光(1つの Points にまとめて、ゆっくり脈うつ) */
  if(glow.length){const pos=new Float32Array(glow.length*3);glow.forEach((p,i)=>{pos[i*3]=p[0];pos[i*3+1]=p[1];pos[i*3+2]=p[2]});
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));
   const mt=new T.PointsMaterial({color:0x8fb8ff,size:3.4,map:GLOW,transparent:true,opacity:.5,depthWrite:false,blending:T.AdditiveBlending,sizeAttenuation:true,fog:false}),pt=new T.Points(geo,mt);pt.frustumCulled=false;gs.add(pt);
   const alive=glow.map(()=>true);
   ANI.push(()=>{mt.opacity=.42+.14*Math.sin(TM.t*1.7);let ch=0;glow.forEach((p,i)=>{if(alive[i]&&g[p[4]][p[3]]!=='J'){alive[i]=false;pos[i*3+1]=-99;ch=1}});if(ch)geo.attributes.position.needsUpdate=true})}});   /* 壊れたスターストーンの光は消す */

 /* ---------- アリーナの縁：夜の岩の台座(横から見ると地層とひかる水晶の筋)＋ふちの光る線＋星あかり ---------- */
 tr(()=>{
  const strata=cv(256,256,x=>{x.fillStyle='#1c1b52';x.fillRect(0,0,256,256);
   for(let i=0;i<16;i++){const y=sr()*256,h=6+sr()*26;x.fillStyle=`rgba(${Math.floor(40+sr()*40)},${Math.floor(36+sr()*30)},${Math.floor(110+sr()*70)},${.18+sr()*.2})`;x.fillRect(0,y,256,h)}
   x.lineCap='round';x.lineJoin='round';
   for(let k=0;k<6;k++){let px=sr()*256,py=-4;x.beginPath();x.moveTo(px,py);while(py<260){py+=14+sr()*18;px+=(sr()-.5)*26;x.lineTo(px,py)}
    x.shadowColor='rgba(140,190,255,.8)';x.shadowBlur=5;x.strokeStyle='rgba(150,190,255,.32)';x.lineWidth=1.2;x.stroke();x.shadowBlur=0}},1,1,1);
  const sideM=rep=>{const t=strata.clone();t.needsUpdate=true;t.repeat.set(rep,1);return std({map:t,roughness:.9})},topM=hsm(0x2a2a70,.35,.7);
  const curb=(w,d,x,z,rep)=>{const s=sideM(rep);mesh(new T.BoxGeometry(w,3.4,d),[s,s,topM,topM,s,s],gs,x,-1.3,z)};   /* 面の順番=+x,-x,上,下,+z,-z */
  curb(1.4,H+2.8,-.7,H/2,(H+2.8)/4);curb(1.4,H+2.8,W+.7,H/2,(H+2.8)/4);curb(W,1.4,W/2,-.7,W/4);curb(W,1.4,W/2,H+.7,W/4);
  /* ふちの光る線 */
  for(const[x,z,w,d]of[[-.1,H/2,.1,H+2.8],[W+.1,H/2,.1,H+2.8],[W/2,-.1,W,.1],[W/2,H+.1,W,.1],[-1.32,H/2,.07,H+2.8],[W+1.32,H/2,.07,H+2.8],[W/2,-1.32,W+2.8,.07],[W/2,H+1.32,W+2.8,.07]])GLW.add(BX,0xb8c8ff,x,.42,z,{s:[w,.05,d],basic:1});
  /* 星あかり：ふちに沿って、小さな星の形の灯りを2.1マスごとに */
  const SL=[0xffe9a8,0xbfe8ff,0xffc2ee];let ci=0;
  const lamp=(x,z)=>{const c=SL[ci++%3];GLW.add(OCT(.14),c,x,.58,z,{basic:1,s:[1,1.4,1]});HALO.push([x,.6,z,c,1])};
  for(let x=.8;x<W;x+=2.1){lamp(x,-.7);lamp(x,H+.7)}for(let z=.8;z<H;z+=2.1){lamp(-.7,z);lamp(W+.7,z)}
  /* 四隅の細い水晶の塔と、てっぺんの光の玉 */
  for(const[cx,cz]of[[-.7,-.7],[W+.7,-.7],[-.7,H+.7],[W+.7,H+.7]]){SCN.add(CON(.34,2.4,7),0x2c2a78,cx,.4+1.2,cz);SCN.add(CON(.26,1.3,7),0x4a42a8,cx,.4+.65,cz,{s:[1.5,.5,1.5]});
   GLW.add(SPH(.26,10),0xe8ecff,cx,2.95,cz,{basic:1});HALO.push([cx,2.95,cz,0xc8d4ff,2.6])}
  /* 台座の下にぶらさがる、つららのような岩と水晶のさきっぽ */
  const RK=[0x23205e,0x2a2670,0x1c1a4e],TP=[0x9fe8ff,0xd2bcff,0xffc2ee];
  const stal=(x,z)=>{const h=RR(1.6,4.4),r=RR(.34,.72),c=pick(RK);SCN.add(CON(1,1,7),c,x,-3.0-h/2,z,{rx:PI,s:[r,h,r]});const tc=pick(TP);GLW.add(OCT(.13),tc,x,-3.0-h-.04,z,{basic:1,s:[.8,1.7,.8]});HALO.push([x,-3.0-h,z,tc,1.2])};
  for(let x=-1.2;x<W+1.4;x+=1.7){stal(x,H+.55+(sr()-.5)*.6);stal(x,-.55+(sr()-.5)*.6)}for(let z=0;z<H;z+=1.7){stal(-.65+(sr()-.5)*.5,z);stal(W+.65+(sr()-.5)*.5,z)}});

 /* ---------- 虚空(枠外の背景)：下に広がる星雲の夜空＋やわらかな雲の層(視差で奥行きが出る) ---------- */
 tr(()=>{const NC=[[107,63,216],[42,165,217],[212,79,176],[58,71,200],[138,92,255],[39,201,184]];
  const NEB=cv(1024,1024,x=>{const g0=x.createLinearGradient(0,0,0,1024);g0.addColorStop(0,'#05061c');g0.addColorStop(.5,'#0b0a30');g0.addColorStop(1,'#120b38');x.fillStyle=g0;x.fillRect(0,0,1024,1024);
   x.globalCompositeOperation='lighter';
   for(let i=0;i<30;i++){const px=sr()*1024,py=sr()*1024,r=120+sr()*220,c=NC[i%NC.length],q=x.createRadialGradient(px,py,0,px,py,r);q.addColorStop(0,`rgba(${c[0]},${c[1]},${c[2]},1)`);q.addColorStop(1,`rgba(${c[0]},${c[1]},${c[2]},0)`);x.globalAlpha=.1+sr()*.11;x.fillStyle=q;x.fillRect(px-r,py-r,r*2,r*2)}
   x.save();x.translate(512,512);x.rotate(-.5);   /* 天の川：斜めに流れる細かい光の帯 */
   for(let i=0;i<2200;i++){const u=(sr()+sr()+sr()-1.5)*620,v=(sr()+sr()-1)*95;x.globalAlpha=sr()*.4;x.fillStyle=sr()<.3?'#ffd9f0':sr()<.6?'#cfe4ff':'#ffffff';const s=1+sr()*2;x.fillRect(u,v,s,s)}
   const mw=x.createLinearGradient(0,-140,0,140);mw.addColorStop(0,'rgba(180,160,255,0)');mw.addColorStop(.5,'rgba(190,170,255,.16)');mw.addColorStop(1,'rgba(180,160,255,0)');x.globalAlpha=1;x.fillStyle=mw;x.fillRect(-760,-140,1520,280);x.restore();
   x.globalCompositeOperation='source-over';x.globalAlpha=.2;x.fillStyle='#04051a';x.save();x.translate(512,512);x.rotate(-.5);for(let i=0;i<8;i++){x.beginPath();x.ellipse((sr()-.5)*900,(sr()-.5)*50,60+sr()*120,10+sr()*16,0,0,TAU);x.fill()}x.restore()});   /* 暗い星間の筋 */
  const far=new T.Mesh(new T.PlaneGeometry(W+170,H+180),new T.MeshBasicMaterial({map:NEB,fog:false}));far.rotation.x=-PI/2;far.position.set(W/2,-9,H/2);gs.add(far);
  const CL=cv(512,512,x=>{x.globalCompositeOperation='lighter';for(let i=0;i<16;i++){const px=sr()*512,py=sr()*512,r=70+sr()*110,c=NC[i%NC.length],q=x.createRadialGradient(px,py,0,px,py,r);q.addColorStop(0,`rgba(${c[0]},${c[1]},${c[2]},1)`);q.addColorStop(1,`rgba(${c[0]},${c[1]},${c[2]},0)`);x.globalAlpha=.1+sr()*.1;x.fillStyle=q;x.fillRect(px-r,py-r,r*2,r*2)}});
  const mid=new T.Mesh(new T.PlaneGeometry(W+110,H+120),new T.MeshBasicMaterial({map:CL,transparent:true,opacity:.75,depthWrite:false,blending:T.AdditiveBlending,fog:false}));mid.rotation.x=-PI/2;mid.position.set(W/2,-4.5,H/2);gs.add(mid)});

 /* ---------- 星屑：下の虚空に3つの大きさの星(それぞれ別のタイミングでまたたく)・きらめく大きな星・ぼんやりした光の玉・舞い上がる星のちり ---------- */
 tr(()=>{
  const SC=[0xffffff,0xffffff,0xbfe4ff,0xffe9b8,0xffc9f0,0xcfc2ff];
  const layer=(N,size,tex,opa,y0,y1,ph,speed)=>{const pos=new Float32Array(N*3),col=new Float32Array(N*3);
   for(let i=0;i<N;i++){pos[i*3]=RR(-38,W+38);pos[i*3+1]=RR(y0,y1);pos[i*3+2]=RR(-36,H+36);const c=dlin(SC[i%SC.length]);col[i*3]=c.r;col[i*3+1]=c.g;col[i*3+2]=c.b}
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('color',new T.BufferAttribute(col,3));
   const mt=new T.PointsMaterial({size,map:tex,vertexColors:true,transparent:true,opacity:opa,depthWrite:false,blending:T.AdditiveBlending,sizeAttenuation:true,fog:false}),pt=new T.Points(geo,mt);pt.frustumCulled=false;gs.add(pt);
   ANI.push(()=>{mt.opacity=opa*(.72+.28*Math.sin(TM.t*speed+ph))});return{pos,geo}};
  layer(900,.18,DOT,.95,-8.6,-.4,0,1.1);layer(380,.3,DOT,.9,-8.6,-.4,2.1,.8);layer(110,.58,GLINT,.85,-8.6,-.4,4.2,1.5);
  layer(26,2.6,GLOW,.2,-6,3,1,.5);   /* ぼんやり光る玉(ボケ) */
  /* 舞い上がる星のちり：アリーナの上をゆっくりのぼる */
  {const N=70,pos=new Float32Array(N*3),sp=new Float32Array(N),X0=-3,X1=W+3,Z0=-3,Z1=H+3;
   for(let i=0;i<N;i++){pos[i*3]=RR(X0,X1);pos[i*3+1]=RR(.3,6);pos[i*3+2]=RR(Z0,Z1);sp[i]=RR(.12,.4)}
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));
   const mt=new T.PointsMaterial({color:0xcfe0ff,size:.16,map:DOT,transparent:true,opacity:.55,depthWrite:false,blending:T.AdditiveBlending,sizeAttenuation:true,fog:false}),pt=new T.Points(geo,mt);pt.frustumCulled=false;gs.add(pt);
   ANI.push(dt=>{for(let i=0;i<N;i++){pos[i*3+1]+=sp[i]*dt;pos[i*3]+=Math.sin(TM.t*.5+i)*.12*dt;if(pos[i*3+1]>6.5){pos[i*3+1]=.3;pos[i*3]=RR(X0,X1);pos[i*3+2]=RR(Z0,Z1)}}geo.attributes.position.needsUpdate=true})}});

 /* ---------- 大きな天体：輪っかのある惑星・三日月・青い小さな惑星(スプライト＝いつもこちらを向く絵。すべて夜空に浮かぶ) ---------- */
 tr(()=>{
  const ringedTex=cv(512,512,x=>{const cx=256,cy=256,r=118,ring=front=>{x.save();x.translate(cx,cy);x.rotate(-.38);x.scale(1,.27);
    for(const[a,b,c]of[[1.5,1.62,'rgba(255,224,170,.9)'],[1.67,1.9,'rgba(255,190,224,.7)'],[1.95,2.06,'rgba(200,182,255,.6)']]){x.beginPath();x.arc(0,0,b*r,front?0:PI,front?PI:TAU,false);x.arc(0,0,a*r,front?PI:TAU,front?0:PI,true);x.closePath();x.fillStyle=c;x.fill()}x.restore()};
   let q=x.createRadialGradient(cx,cy,r*.7,cx,cy,r*2.15);q.addColorStop(0,'rgba(190,150,255,.4)');q.addColorStop(1,'rgba(190,150,255,0)');x.fillStyle=q;x.fillRect(0,0,512,512);
   ring(false);
   x.save();x.beginPath();x.arc(cx,cy,r,0,TAU);x.clip();
   q=x.createRadialGradient(cx-42,cy-48,8,cx,cy,r*1.05);q.addColorStop(0,'#f6e2ff');q.addColorStop(.45,'#bf92f2');q.addColorStop(1,'#5a3aa8');x.fillStyle=q;x.fillRect(cx-r,cy-r,r*2,r*2);
   for(let i=0;i<9;i++){const y=cy-r+i*(r*2/9);x.fillStyle=i%2?'rgba(255,205,225,.2)':'rgba(120,80,210,.18)';x.beginPath();x.moveTo(cx-r,y);for(let u=-r;u<=r;u+=12)x.lineTo(cx+u,y+Math.sin(u*.045+i)*4);x.lineTo(cx+r,y+r/4.5);x.lineTo(cx-r,y+r/4.5);x.closePath();x.fill()}
   q=x.createRadialGradient(cx+72,cy+64,30,cx+72,cy+64,r*1.5);q.addColorStop(0,'rgba(8,4,40,.82)');q.addColorStop(1,'rgba(8,4,40,0)');x.fillStyle=q;x.fillRect(cx-r,cy-r,r*2,r*2);x.restore();
   x.strokeStyle='rgba(255,255,255,.3)';x.lineWidth=2;x.beginPath();x.arc(cx,cy,r-1,PI*1.05,PI*1.65);x.stroke();
   ring(true)});
  const moonTex=cv(512,512,x=>{let q=x.createRadialGradient(236,262,40,236,262,250);q.addColorStop(0,'rgba(255,240,200,.42)');q.addColorStop(.5,'rgba(255,230,190,.12)');q.addColorStop(1,'rgba(255,230,190,0)');x.fillStyle=q;x.fillRect(0,0,512,512);
   const c2=document.createElement('canvas');c2.width=c2.height=512;const y=c2.getContext('2d');   /* 三日月：まるい月から、ずらした円をくりぬく */
   q=y.createLinearGradient(130,130,380,380);q.addColorStop(0,'#fffbe8');q.addColorStop(1,'#ffe3b0');y.fillStyle=q;y.beginPath();y.arc(256,256,132,0,TAU);y.fill();
   y.globalCompositeOperation='destination-out';y.beginPath();y.arc(256+58,256-20,118,0,TAU);y.fill();
   x.drawImage(c2,0,0)});
  const blueTex=cv(256,256,x=>{const cx=128,cy=128,r=58;let q=x.createRadialGradient(cx,cy,r*.8,cx,cy,r*2.1);q.addColorStop(0,'rgba(120,200,255,.42)');q.addColorStop(1,'rgba(120,200,255,0)');x.fillStyle=q;x.fillRect(0,0,256,256);
   x.save();x.beginPath();x.arc(cx,cy,r,0,TAU);x.clip();q=x.createRadialGradient(cx-20,cy-22,4,cx,cy,r*1.05);q.addColorStop(0,'#d8f6ff');q.addColorStop(.5,'#5fb8f0');q.addColorStop(1,'#25388f');x.fillStyle=q;x.fillRect(cx-r,cy-r,r*2,r*2);
   x.strokeStyle='rgba(255,255,255,.28)';x.lineWidth=3;for(let i=0;i<4;i++){x.beginPath();x.moveTo(cx-r,cy-30+i*20);x.bezierCurveTo(cx-20,cy-44+i*20,cx+20,cy-16+i*20,cx+r,cy-32+i*20);x.stroke()}
   q=x.createRadialGradient(cx+34,cy+30,14,cx+34,cy+30,r*1.5);q.addColorStop(0,'rgba(4,6,40,.8)');q.addColorStop(1,'rgba(4,6,40,0)');x.fillStyle=q;x.fillRect(cx-r,cy-r,r*2,r*2);x.restore()});
  const pl=spr(ringedTex,-8.6,-3.4,H*.34,19.5,19.5);const mo=spr(moonTex,W+9,-2.4,H*.6,15,15);const bl=spr(blueTex,W+4.2,-6.6,H*.12,7.5,7.5);
  ANI.push(()=>{pl.material.rotation=.06*Math.sin(TM.t*.12);mo.material.opacity=.92+.08*Math.sin(TM.t*.5)});
  /* 星雲のかすみ：虚空にただよう大きなやわらかい光(カメラは真上近くから見下ろすので、見えるのは左右と北のがわ) */
  [[-12,-5,H*.74,0xd44fb0,26,.2],[W+13,-6,H*.3,0x2aa5d9,28,.2],[W*.5,-7,-9,0x6b3fd8,34,.2],[-7,-6,H*.08,0x8a5cff,22,.18],[W+8,-5,H*.9,0xff9ad8,22,.15],[-9,-6,H*.5,0x27c9b8,24,.14]].forEach(([x,y,z,c,s,a])=>spr(GLOW,x,y,z,s,s,{c,a,add:1}));
  /* オーロラ：左右と北のはしに、ゆれる緑〜青〜むらさきの光のカーテン */
  const AUR=cv(512,160,x=>{x.globalCompositeOperation='lighter';
   for(let i=0;i<46;i++){const px=i*512/46+sr()*8,top=22+Math.sin(i*.35)*14+sr()*8,h=70+sr()*70,q=x.createLinearGradient(0,top,0,top+h),t=i/46;
    const c=t<.33?[90,255,190]:t<.66?[90,200,255]:[190,140,255];q.addColorStop(0,`rgba(${c[0]},${c[1]},${c[2]},0)`);q.addColorStop(.25,`rgba(${c[0]},${c[1]},${c[2]},.55)`);q.addColorStop(1,`rgba(${c[0]},${c[1]},${c[2]},0)`);x.fillStyle=q;x.fillRect(px,top,512/46+1.5,h)}});
  const au=spr(AUR,-9.5,-1.4,H*.8,18,9,{a:.5,add:1,rot:.12}),au2=spr(AUR,W+9.5,-1.4,H*.28,18,9,{a:.5,add:1,rot:-.12}),au3=spr(AUR,W/2,-3.5,-5.5,32,7.5,{a:.34,add:1});
  ANI.push(()=>{au.material.opacity=.45+.15*Math.sin(TM.t*.4);au2.material.opacity=.45+.15*Math.sin(TM.t*.33+1);au3.material.opacity=.3+.1*Math.sin(TM.t*.27+2)});
  /* 流れ星：ときどき、すっと流れる */
  const STK=cv(256,24,x=>{const q=x.createLinearGradient(0,0,256,0);q.addColorStop(0,'rgba(255,255,255,0)');q.addColorStop(.8,'rgba(210,225,255,.7)');q.addColorStop(1,'rgba(255,255,255,1)');x.fillStyle=q;x.beginPath();x.moveTo(0,12);x.lineTo(240,7);x.lineTo(256,12);x.lineTo(240,17);x.closePath();x.fill();
   const h=x.createRadialGradient(244,12,0,244,12,12);h.addColorStop(0,'rgba(255,255,255,1)');h.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=h;x.fillRect(220,0,36,24)});
  const SS=[0,1,2].map(i=>({s:spr(STK,0,0,0,5,.5,{a:0,add:1}),t:-1-i*2.2,L:1,vx:0,vz:0,x:0,y:0,z:0,on:false}));
  ANI.push(dt=>{for(const o of SS){o.t+=dt;
   if(!o.on){if(o.t<0){o.s.material.opacity=0;continue}
    o.on=true;o.t=0;o.L=RR(.8,1.3);o.x=RR(-6,W+6);o.z=RR(-4,H+4);o.y=RR(-1,2);const a=RR(-.3,.5),sp=RR(13,18);o.vx=-Math.cos(a)*sp;o.vz=Math.sin(a)*sp;o.s.material.rotation=Math.atan2(-o.vz*.8,o.vx)}   /* 左下へ向かって流れる */
   if(o.t>o.L){o.on=false;o.t=-RR(2.5,6);o.s.material.opacity=0;continue}
   const k=o.t/o.L;o.s.position.set(o.x+o.vx*o.t,o.y,o.z+o.vz*o.t);o.s.material.opacity=Math.sin(k*PI)*.95}})});

 /* ---------- うかぶ小さな島：ゆっくり上下しながら、てっぺんに光る水晶が生えている ---------- */
 tr(()=>{
  const rg=new T.IcosahedronGeometry(1,1),pa=rg.attributes.position;for(let i=0;i<pa.count;i++){const x=pa.getX(i),y=pa.getY(i),z=pa.getZ(i),l=Math.hypot(x,y,z),d=1+.22*hh(x/l,y/l,z/l);pa.setXYZ(i,x*d,y*d,z*d)}rg.computeVertexNormals();
  const rockM=std({color:hcc(0x302c78,.35),roughness:.9,flatShading:true}),cr=OCT(1);
  const cmat=[0x9fe8ff,0xd2bcff,0xffc2ee].map(c=>new T.MeshBasicMaterial({color:dlin(c)}));
  const islet=(x,y,z,s,ph)=>{const g1=grp(x,y,z,s,sr()*TAU,6,6);mesh(rg,rockM,g1,0,0,0,1.25,.62,1.1);
   for(let k=0;k<3;k++){const a=k*2.1+sr(),rr=RR(.1,.5),h=RR(.5,.95),c=mesh(cr,cmat[k%3],g1,Math.cos(a)*rr,.4+h*.5,Math.sin(a)*rr,.14,h*.55,.14);c.rotation.z=(sr()-.5)*.5;c.rotation.x=(sr()-.5)*.5}
   const h=new T.Sprite(new T.SpriteMaterial({map:GLOW,color:0xa8b8ff,transparent:true,opacity:.5,depthWrite:false,blending:T.AdditiveBlending,fog:false}));h.position.set(0,.9,0);h.scale.set(3.2,3.2,1);g1.add(h);
   ANI.push(dt=>{g1.position.y=y+Math.sin(TM.t*.6+ph)*.24;g1.rotation.y+=dt*.07})};
  [[-4.6,-1.2,H*.12,.9],[-6.5,-.4,H*.55,1.3],[-5.2,-2,H*.86,.8],[-10,-2.4,H*.2,1.1],[W+5,-1.4,H*.22,1.1],[W+6.4,-.6,H*.46,.8],[W+5.4,-1.8,H*.8,1.2],[W+10,-2.2,H*.62,.9],[W*.72,-1.6,-4.4,1.1],[W*.25,-2,-5.2,.8]].forEach(([x,y,z,s],i)=>islet(x,y,z,s,i*1.3))});

 /* ---------- まとめて出す ---------- */
 tr(()=>{SCN.flush(std({vertexColors:true,roughness:.8}));GLW.flush(new T.MeshBasicMaterial({vertexColors:true}));
  if(HALO.length){const pos=new Float32Array(HALO.length*3),col=new Float32Array(HALO.length*3);HALO.forEach((p,i)=>{pos[i*3]=p[0];pos[i*3+1]=p[1];pos[i*3+2]=p[2];const c=dlin(p[3]);col[i*3]=c.r;col[i*3+1]=c.g;col[i*3+2]=c.b});
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('color',new T.BufferAttribute(col,3));
   const mt=new T.PointsMaterial({size:2.6,map:GLOW,vertexColors:true,transparent:true,opacity:.5,depthWrite:false,blending:T.AdditiveBlending,sizeAttenuation:true,fog:false}),pt=new T.Points(geo,mt);pt.frustumCulled=false;gs.add(pt);
   ANI.push(()=>{mt.opacity=.42+.12*Math.sin(TM.t*1.3)})}});
 {const s0=stageFx;stageFx=dt=>{s0(dt);TM.t+=dt;for(const f of ANI){try{f(dt)}catch(e){}}}}
}

/* ---------- 中央の鉱山(ジェムの湧く所)は、エメラルドハントのルールの時だけ見せる(テーマには関係しない) ---------- */
if(KO||HS||WO||SD||HZ){mine.visible=false;beam.visible=false;ml.visible=false;MS.forEach(q=>{q.visible=false})}

/* ---------- 強奪のルールの時だけ作る金庫のモデル(テーマには関係しない) ---------- */
if(HS){
 /* ---------- 金庫のモデル：下の強奪ロジック(hsMake)から呼ぶ。dcol/std はこの { } の中でしか使えないのでここで作る ---------- */
 /* 大きさ：横1.0 × 奥行き0.9 × 高さ1.0 (1マスにぴったり。当たり判定のタイルと同じ大きさ) */
 HSMK=team=>{
  const grp=new T.Group(),cc=h=>new T.Color(...dcol(h,.3)),m=(h,o)=>std(Object.assign({color:cc(h),roughness:.5},o||{})),bxg=new T.BoxGeometry(1,1,1),cyg=new T.CylinderGeometry(1,1,1,20);
  const body=new T.Mesh(rbox(.08,3,0),[m(0x6aa6ee),m(0x6aa6ee),m(0xb4d6ff,{roughness:.4}),m(0x3f6fc0),m(0x6aa6ee),m(0x558ddc)]);body.scale.set(1,1,.9);body.position.y=.5;body.castShadow=true;grp.add(body);
  const pl=new T.Mesh(bxg,m(0x4a82d6));pl.scale.set(.78,.74,.04);pl.position.set(0,.5,.46);grp.add(pl);
  const dial=new T.Mesh(cyg,m(0xffc53a,{roughness:.35,metalness:.3}));dial.scale.set(.2,.1,.2);dial.rotation.x=Math.PI/2;dial.position.set(0,.5,.5);grp.add(dial);
  const dl2=new T.Mesh(cyg,m(0xffe27a,{roughness:.3}));dl2.scale.set(.11,.08,.11);dl2.rotation.x=Math.PI/2;dl2.position.set(0,.5,.55);grp.add(dl2);
  const hd=new T.Mesh(bxg,m(0xffd86a));hd.scale.set(.36,.06,.06);hd.position.set(0,.5,.6);grp.add(hd);
  const lk=new T.Mesh(bxg,m(0x9aa6bd));lk.scale.set(.22,.1,.16);lk.position.set(.3,1.05,.1);grp.add(lk);
  const rc=team?0xff5a4a:0x4fd8ff,ring=new T.Mesh(new T.RingGeometry(.8,.96,40),new T.MeshBasicMaterial({color:dlin(rc),transparent:true,opacity:.8,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.03;grp.add(ring);
  const disc=new T.Mesh(new T.CircleGeometry(.8,36),new T.MeshBasicMaterial({color:dlin(rc),transparent:true,opacity:.2,depthWrite:false}));disc.rotation.x=-Math.PI/2;disc.position.y=.025;grp.add(disc);
  return{grp,body}};
}

}
['#bb','#br'].forEach(s=>{for(let i=0;i<10;i++)$(s).append(document.createElement('i'))});
const HUDUI={gb:$('#gb'),gr:$('#gr'),bb:Array.from($('#bb').children),br:Array.from($('#br').children),clock:$('#clock'),cdb:$('#cdb'),sup:$('#sup'),ammo:Array.from($('#ammo').children)};
function bushUpd(dt){const p=P0,on=p.alive&&inBush(p.x,p.z);let ch=0;
 /* ブッシュに入っているキャラ(自分・味方・見えている敵)の足もとは、本家のように草がぺたんと寝て、キャラの周りだけ丸く見える。
    見えていない敵(root.visible=false)では寝かさない＝位置がばれない。足もとの輪は寝た草に埋もれないよう少し持ち上げる */
 const FL=[];for(const u of U){const ib=u.alive&&inBush(u.x,u.z),rg=u.root.rg,dk=u.root.dk;if(rg&&u.ibr!==ib){u.ibr=ib;rg.material.depthTest=!ib;rg.material.transparent=!!ib;rg.renderOrder=ib?20:0;if(dk)dk.visible=!ib}}
 /* 軽量化：寝かせる対象が無く、寝ている草も残っていない時は620個の全走査をしない */
 if(FL.length||bushUpd.act){let act=0;
 for(let i=0;i<bush.length;i++){const b=bush[i];if(b.dead)continue;let t=0;for(let j=0;j<FL.length;j++){const d=Math.hypot(b.x-FL[j].x,b.z-FL[j].z);if(d<1.8){const k=Math.max(0,Math.min(1,(d-.9)/.9)),v=1-k*k*(3-2*k);if(v>t)t=v}}
  if(b.f!=t){b.f+=(t-b.f)*Math.min(1,dt*9);if(Math.abs(t-b.f)<.02)b.f=t;bd.position.set(b.x,0,b.z);bd.rotation.set(0,b.r,0);bd.scale.set(b.s,b.s*(1-.93*b.f),b.s);bd.updateMatrix();BM.setMatrixAt(i,bd.matrix);ch=1}if(b.f)act=1}
 bushUpd.act=act}
 /* BM.setMatrixAt が帯ごとに更新済み */const m=bp.material;m.opacity+=(0-m.opacity)*Math.min(1,dt*9);bp.visible=m.opacity>.02;bp.position.set(p.x,.02,p.z);for(let i=HF.length-1;i>=0;i--){const h=HF[i];h.t-=dt;h.s.position.y+=dt*(h.n?1:1.6);if(h.u){h.s.position.x=h.u.x;h.s.position.z=h.u.z}h.s.material.opacity=Math.min(1,h.t*2);if(h.t<=0){gs.remove(h.s);if(h.n&&!h.k)h.s.material.map.dispose();h.s.material.dispose();HF.splice(i,1)}}for(let i=NV.length-1;i>=0;i--){const n=NV[i];n.t-=dt;const k=1-Math.max(0,n.t)/.45;n.m.scale.setScalar(Math.max(.2,n.r*2*k));n.m.material.opacity=1-k;if(n.t<=0){gs.remove(n.m);n.m.geometry.dispose();n.m.material.dispose();NV.splice(i,1)}}}
function setOp(u,o){u.op=o;u.opa=o;u.body.traverse(m=>{if(!m.isMesh)return;if(isOL(m)){m.visible=o>=1;return}const tr=o<1;if(m.userData.sk!=null)m.visible=m.userData.sk?!tr:tr;   /* 軽量化：不透明の間は1つにまとめたメッシュ、半透明の間は(重なり順が従来どおりになるよう)骨ごとのメッシュで描く */
if(m.material.transparent!==tr){m.material.transparent=tr;m.material.needsUpdate=true}m.material.opacity=o})}   /* 透明/不透明が切り替わる時だけ材質を更新(毎フレーム更新すると、ブッシュの出入りのたびに重くなる) */
/* エメラルドを持っている数のバッジ(本家風)：名前の真上に紫の六角形＋白い数字。10個以上は数字を少し小さくする
   GSP_S=バッジの大きさ / GSP_UP=名前タグの基準点からバッジの中心までの高さ(大きくするほど上へ)
   位置はワールドの高さではなく sprite.center(画面上のずれ)で決める。見下ろしカメラでも名前と重ならない */
const GSP_S=.84,GSP_UP=.96;
/* ソロバトルロイヤルのエナジー(パワーキューブ)のバッジは「アイコン＋数字」の横長(本家風)。GASP=横長の倍率。
   アイコンの絵は index.html と同じフォルダの energy.png を使う(置いていないときは下の内蔵アイコンで代用) */
const GASP=SD?2:1,ENIMG=SD?(()=>{const i=new Image();i.onload=()=>{try{for(const u of U)u.gl=-1}catch(e){}};i.src='energy.png';return i})():null;
function gspSize(sp,s){sp.scale.set(s*GASP,s,1);sp.center.y=.5-GSP_UP/s}
function enFallback(x,l,t,s){const c=l+s/2,m=t+s/2,r=s*.46;x.beginPath();x.moveTo(c,m-r);x.lineTo(c+r,m);x.lineTo(c,m+r);x.lineTo(c-r,m);x.closePath();x.lineWidth=8;x.strokeStyle='#0f3a1a';x.stroke();x.fillStyle='#3acd6b';x.fill();
 x.beginPath();[[.2,-.64],[-.32,.08],[.02,.08],[-.2,.64],[.34,-.12],[.04,-.12]].forEach((p,i)=>x[i?'lineTo':'moveTo'](c+p[0]*r,m+p[1]*r));x.closePath();x.lineWidth=4;x.strokeStyle='#7a4a00';x.stroke();x.fillStyle='#ffe14a';x.fill()}
function gspDrawEn(x,n){const W=256,H=128,ih=100,t=String(n),fs=t.length>1?78:88;x.clearRect(0,0,W,H);x.lineJoin='round';x.lineCap='round';x.font='900 '+fs+'px MiSans,sans-serif';
 const ok=ENIMG&&ENIMG.complete&&ENIMG.naturalWidth>0,iw=ok?Math.round(ih*ENIMG.naturalWidth/ENIMG.naturalHeight):ih,gap=8,tw=x.measureText(t).width,tot=iw+gap+tw,k=Math.min(1,(W-10)/tot),l=(W-tot*k)/2/k;
 x.save();x.translate(0,H/2);x.scale(k,k);x.translate(0,-H/2);   /* 横にはみ出すときだけ縮める */
 if(ok)x.drawImage(ENIMG,l,(H-ih)/2,iw,ih);else enFallback(x,l,(H-ih)/2,ih);
 x.textAlign='left';x.textBaseline='middle';x.lineWidth=14;x.strokeStyle='#0b1a12';x.strokeText(t,l+iw+gap,H/2+4);x.fillStyle='#fff';x.fillText(t,l+iw+gap,H/2+4);x.restore()}
function gspDraw(x,n){if(SD){gspDrawEn(x,n);return}const GK=['#2a0a58','#1c0640','#d38cff','#7a2ee0','#a24cf5','#5b17bd','#14042e'],C=64,R=46,hex=r=>{x.beginPath();for(let i=0;i<6;i++){const a=i*Math.PI/3-Math.PI/2;x[i?'lineTo':'moveTo'](C+r*Math.cos(a),C+r*Math.sin(a))}x.closePath()};
 x.clearRect(0,0,128,128);x.lineJoin='round';
 x.save();x.shadowColor='rgba(255,205,90,.85)';x.shadowBlur=14;hex(R);x.fillStyle=GK[0];x.fill();x.restore();   /* まわりの淡い金色の光 */
 hex(R);x.lineWidth=5;x.strokeStyle=GK[1];x.stroke();x.fillStyle=GK[0];x.fill();   /* 外ぶち(濃い紫) */
 hex(R-5);const g=x.createLinearGradient(0,C-R,0,C+R);g.addColorStop(0,GK[2]);g.addColorStop(1,GK[3]);x.fillStyle=g;x.fill();   /* 宝石の面取り部分 */
 hex(R-13);const h=x.createLinearGradient(0,C-R,0,C+R);h.addColorStop(0,GK[4]);h.addColorStop(1,GK[5]);x.fillStyle=h;x.fill();   /* 中の面 */
 const t=String(n);x.font='900 '+(t.length>1?50:60)+'px MiSans,sans-serif';x.textAlign='center';x.textBaseline='middle';x.lineWidth=9;x.strokeStyle=GK[6];x.strokeText(t,C,C+3);x.fillStyle='#fff';x.fillText(t,C,C+3)}
function gsp(n,tex){const c=tex&&tex.image&&tex.image.getContext?tex.image:document.createElement('canvas');if(c.width!=128*GASP||c.height!=128){c.width=128*GASP;c.height=128}gspDraw(c.getContext('2d'),n);if(!tex){tex=new T.CanvasTexture(c);tex.encoding=T.sRGBEncoding}else tex.needsUpdate=true;return tex}
const HF=[],NV=[];
const PT=cv(64,64,x=>{x.fillStyle='#3dff5a';x.strokeStyle='#fff';x.lineWidth=7;x.lineJoin='round';x.beginPath();[[22,4],[42,4],[42,22],[60,22],[60,42],[42,42],[42,60],[22,60],[22,42],[4,42],[4,22],[22,22]].forEach((p,i)=>x[i?'lineTo':'moveTo'](...p));x.closePath();x.stroke();x.fill()});
/* ダメージ数字：同じ数字(と色)のテクスチャは使い回す。散弾や連射で毎ヒット新しい画像を作ってGPUへ送るとカクつくため */
const DNC=new Map();
function dnumTex(v){const t=String(Math.round(v)),y=v>=1200?1:0,k=t+'|'+y;let m=DNC.get(k);if(m)return m;const c=document.createElement('canvas');c.width=192;c.height=64;const x=c.getContext('2d');x.font='900 44px MiSans,system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';x.lineWidth=8;x.strokeStyle='#5a1a00';x.lineJoin='round';x.strokeText(t,96,34);x.fillStyle=y?'#ffe14a':'#ffffff';x.fillText(t,96,34);m=new T.CanvasTexture(c);DNC.set(k,m);if(DNC.size>64){const k0=DNC.keys().next().value,o=DNC.get(k0);DNC.delete(k0);o.dispose()}return m}
function dnum(e,v){const sp=new T.Sprite(new T.SpriteMaterial({map:dnumTex(v),transparent:true,depthTest:false}));sp.scale.set(1.5,.5,1);sp.position.set(e.x+(Math.random()-.5)*.6,1.9*(e.c.sc||1),e.z);sp.renderOrder=14;gs.add(sp);HF.push({s:sp,t:.8,n:1,k:1})}
function hnum(u,v){const c=document.createElement('canvas');c.width=192;c.height=64;const x=c.getContext('2d');x.font='900 46px MiSans,system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';x.lineWidth=8;x.strokeStyle='#0a3a14';x.lineJoin='round';x.strokeText('+'+v,96,34);x.fillStyle='#6dff7a';x.fillText('+'+v,96,34);const s=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),transparent:true,depthTest:false}));s.scale.set(1.5,.5,1);s.position.set(u.x,1.3*(u.c.sc||1),u.z);s.renderOrder=14;gs.add(s);HF.push({s,t:1.1,n:1,u})}
function heal(u){if(u.team!=P0.team&&!vis(u,P0))return;const s=new T.Sprite(new T.SpriteMaterial({map:PT,transparent:true,depthTest:false})),k=.35+rnd()*.25;s.scale.set(k,k,1);s.position.set(u.x+(rnd()-.5)*.9,.4+rnd()*.5,u.z+(rnd()-.5)*.6);s.renderOrder=13;gs.add(s);HF.push({s,t:.9});fx(u.x,.4,u.z,0x6dff7a,2)}
function nova(u,s){if(!s.skSup)snd(u.c.ss,u.x,u.z);   /* さやかは着地音をLP側で鳴らす */if(s.rev)for(const e of U)if(!e.alive&&e.team==u.team&&!e.rem&&!e.dsb){e.alive=true;e.root.visible=true;e.hp=e.mx*.6;e.x=u.x;e.z=u.z;e.ammo=AMX(e);e.rt=0;e.lh=0;fx(e.x,1,e.z,0x6dff7a,16);if(e.isP)msg('ナースに蘇生された！',1500)}VFX.nova(u,s);if(HS&&s.d)hsAoe(u.x,u.z,s.r,s.d,u,s.nc);shake=Math.max(shake,s.sm||s.slam?.5:.25);for(const e of U){if(!e.alive||Math.hypot(e.x-u.x,e.z-u.z)>s.r)continue;if(e.team==u.team){if(!e.rem){const b0=e.hp;e.hp=Math.min(e.mx,e.hp+(s.h||0));u.stt.hl+=e.hp-b0}if(s.h)for(let i=0;i<4;i++)heal(e)}else{if(s.d)dmg(e,s.d,u,s.nc);if(e.alive){if(s.fz&&!e.rem){e.fz=s.fz;e.dash=null;e.q=[]}if(s.kb&&!e.c.hv){const ka=Math.atan2(e.z-u.z,e.x-u.x);if(s.sm){if(!e.rem){knock(e,ka,s.kb);e.q=[]}fx(e.x,.6,e.z,0xffffff,8)}else knock(e,ka,s.kb,1)}}}}}
const rr=(x,a,b,w,h,r,c)=>{r=Math.min(r,w/2,h/2);x.fillStyle=c;x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath();x.fill()};
function nbUpd(u){if(tm-u.bt<.07)return;u.bt=tm;const k=Math.ceil(u.cc?u.cc.hp:u.hp)+(u.cc?'c':'')+'|'+Math.floor(u.ammo*4)+'|'+Math.round((u.frost||0)*24)+'|'+(u.tf&&u.c.tf?Math.ceil(Math.max(0,u.tf.t)*30):-1)+'|'+(u.c.stg?(u.stg|0):-1)+'|'+(u.c.s&&u.c.s.shsum&&!u.sow?(u.shs|0):-1)+'|'+(u.c.a.mdash&&u.isP?Math.floor((u.mlc||0)*10):-1);if(k==u.bk)return;u.bk=k;
 /* 画像をsRGBとして扱い、トーンマップなしで描いた色のまま出す(色がうすく見える問題の対策)。
    1ピクセル＝0.009375の大きさ。バーの幅130px＝約1.2＝キャラとほぼ同じ幅(本家と同じ) */
 if(!u.nbc){u.nbc=document.createElement('canvas');u.nbc.width=256;u.nbc.height=128;u.nb.scale.set(2.4,1.2,1);u.nb.position.y-=.197;const tx=new T.CanvasTexture(u.nbc);tx.encoding=T.sRGBEncoding;u.nb.material.map=tx;u.nb.material.toneMapped=false}
 const x=u.nbc.getContext('2d'),col=u.cc?'#3fd8ff':u.isP?'#4ccf33':u.team?'#ff3b30':'#2f9bff',n=Math.ceil(u.cc?u.cc.hp:u.hp),RIM='#141c30',hr=Math.max(0,Math.min(1,u.cc?u.cc.hp/u.cc.mx:u.hp/u.mx)),L=63,W=130;x.clearRect(0,0,256,128);
 x.textAlign='center';x.textBaseline='middle';x.lineJoin='round';
 /* 名前(いちばん上) */
 x.font='bold 24px MiSans,sans-serif';x.lineWidth=5;x.strokeStyle='#000';x.fillStyle=u.ncol||(u.isP?'#5cff3a':u.team?'#ff8f86':'#8fd0ff');x.strokeText(u.nm,128,15);x.fillText(u.nm,128,15);
 /* HPバー：太くて丸い。濃い縁取り＋上にツヤ */
 rr(x,L,42,W,24,11,RIM);rr(x,L+2,44,W-4,20,9,'#26324a');
 if(hr>0){const w=Math.max(20,(W-4)*hr);rr(x,L+2,44,w,20,9,col);rr(x,L+6,46,Math.max(8,w-8),6,3,'rgba(255,255,255,.38)')}
 /* HPの数字：バーの上端に少し重ねる */
 x.font='900 27px MiSans,sans-serif';x.lineWidth=6;x.strokeStyle='#0a1a33';x.fillStyle='#fff';x.strokeText(n,128,36);x.fillText(n,128,36);
 /* リロード(弾数)バー：バーのすぐ下に3つ。太くて縁取りあり */
 if(!u.tur){rr(x,L,65,W,16,7,RIM);{const am=AMX(u),stp=129/am,bw=stp-3;for(let i=0;i<am;i++){const sx=L+2+i*stp,f=Math.max(0,Math.min(1,u.ammo-i));rr(x,sx,67,bw,12,4,'#4a2a14');if(f>0){const w=Math.max(8,bw*f);rr(x,sx,67,w,12,4,'#f07a1e');rr(x,sx+2,68,Math.max(4,w-4),4,2,'rgba(255,255,255,.4)')}}}}
 /* 長距離ダッシュのゲージ(モーティス・自分だけ)：黄色でたまり、満タンで赤 */
 if(u.c.a.mdash&&u.isP){const f=Math.max(0,Math.min(1,(u.mlc||0)/u.c.a.chg));rr(x,L,80,W,16,7,RIM);rr(x,L+2,82,W-4,12,5,'#272850');if(f>0){const w=Math.max(10,(W-4)*f);rr(x,L+2,82,w,12,5,f>=1?'#ff2f6e':'#ffe03a');rr(x,L+4,83,Math.max(4,w-4),4,2,'rgba(255,255,255,.45)')}}
 /* 変身(必殺技)の継続ゲージ：弾数バーの下に黄色。残り時間に合わせて減る */
 if(u.tf&&u.c.tf){const f=Math.max(0,Math.min(1,u.tf.t/u.c.tf.t));rr(x,L,80,W,16,7,RIM);rr(x,L+2,82,W-4,12,5,'#272850');if(f>0){const w=Math.max(10,(W-4)*f);rr(x,L+2,82,w,12,5,'#ffe03a');rr(x,L+4,83,Math.max(4,w-4),4,2,'rgba(255,255,255,.45)')}}
 if((u.frost||0)>.001){const f=Math.min(1,u.frost),fz=u.fz>0;x.beginPath();x.arc(30,16,13,0,6.283);x.fillStyle='#0a1c3a';x.fill();x.beginPath();x.moveTo(30,16);x.arc(30,16,11,-Math.PI/2,-Math.PI/2+6.283*f);x.closePath();x.fillStyle=fz?'#ffffff':'#4fd8ff';x.fill();x.lineWidth=3;x.strokeStyle=fz?'#bff6ff':'#1a7fb0';x.beginPath();x.arc(30,16,13,0,6.283);x.stroke()}
 /* 強化段階の矢印(マヒル)：HPバーの右に黄色い ^ 。0段階=1本、1段階=2本、2段階=3本、3段階=4本(上へ重ねる) */
 if(u.c.stg){const n=(u.stg|0)+1;x.lineJoin='round';x.lineCap='round';for(let i=n-1;i>=0;i--){const cx=222,cy=62-i*11;x.beginPath();x.moveTo(cx-15,cy+7);x.lineTo(cx,cy-6);x.lineTo(cx+15,cy+7);x.strokeStyle='#3a2300';x.lineWidth=11;x.stroke();x.strokeStyle='#ffd21f';x.lineWidth=6;x.stroke()}}
 /* シャドウのストック数(シリウス)：HPバーの右に丸いバッジ(本家のレベル表示と同じ位置)。必殺技ボタンには出さない */
 if(u.c.s&&u.c.s.shsum&&!u.sow){const cx=216,cy=55,k=Math.min(9,u.shs|0);
  x.beginPath();x.arc(cx,cy,19,0,6.283);x.fillStyle='#0a1232';x.fill();
  x.beginPath();x.arc(cx,cy,16.5,0,6.283);x.fillStyle='#4f8bf0';x.fill();
  x.beginPath();x.arc(cx,cy,13.5,0,6.283);x.fillStyle='#16276a';x.fill();
  x.font='900 22px MiSans,sans-serif';x.lineWidth=4;x.strokeStyle='#08102e';x.fillStyle='#fff';x.strokeText(k,cx,cy+1);x.fillText(k,cx,cy+1)}
 u.nb.material.map.needsUpdate=true;u.nb.material.needsUpdate=true}

/* ---------- キャラ生成 ---------- */
function eyes(b,y,z,w,pc){[-1,1].forEach(s=>{P(b,SP,0xffffff,s*.11*w,y,z,[.075,.085,.05],{no:1});P(b,SP,pc||0x221133,s*.11*w,y-.005,z+.04,[.04,.05,.03],{no:1})})}
/* ---------- ハイグラ（ブロスタ風）キャラ：トゥーン階調＋太い輪郭＋光沢ハイライト＋リムライト ---------- */
const TG=new T.DataTexture(new Uint8Array([120,120,120,255,168,168,168,255,216,216,216,255,255,255,255,255]),4,1,T.RGBAFormat);TG.minFilter=TG.magFilter=T.NearestFilter;TG.needsUpdate=true;
const OLQ={},isOL=m=>m.material==OL||m.material.userData.ol;
function olm(w){if(!OLQ[w]){const m=new T.MeshBasicMaterial({color:0x160a24,side:T.BackSide});m.userData.ol=1;m.customProgramCacheKey=()=>'ol'+w;m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','vec3 transformed=position+normalize(normal)*'+w.toFixed(3)+';')};OLQ[w]=m}return OLQ[w]}
function tmat(c,o){const gl=o.gl==null?.45:o.gl,rm=o.rim==null?.4:o.rim,m=new T.MeshToonMaterial({color:c,gradientMap:TG,emissive:c,emissiveIntensity:o.e||0});m.customProgramCacheKey=()=>'tq'+gl+rm;
 m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <tonemapping_fragment>','{vec3 N_=normalize(vNormal),V_=normalize(vViewPosition);gl_FragColor.rgb*=.78+.22*smoothstep(-.7,.7,N_.y);gl_FragColor.rgb+=vec3(1.,.96,.88)*pow(1.-max(dot(N_,V_),0.),3.)*'+rm.toFixed(2)+';gl_FragColor.rgb+=smoothstep(.42,.58,pow(max(dot(N_,normalize(vec3(-.35,.65,.68))),0.),14.))*'+gl.toFixed(2)+';}\n#include <tonemapping_fragment>')};return m}
function Q(b,g,c,x,y,z,o){o=o||{};const m=new T.Mesh(g,tmat(c,o));m.position.set(x,y,z);if(o.r)m.rotation.set(o.r[0],o.r[1],o.r[2]);m.castShadow=true;m.userData.e=o.e||0;if(o.ol!==0)m.add(new T.Mesh(g,olm(o.ol||.03)));b.add(m);return m}
const gS=(x,y,z,n)=>new T.SphereGeometry(1,n||22,n?Math.ceil(n*.7):16).scale(x,y,z),gL=(p,n)=>new T.LatheGeometry(p.map(a=>new T.Vector2(a[0],a[1])),n||24),
 gD=(r,h,e,n)=>{e=e||Math.min(r,h/2)*.6;return gL([[0,-h/2],[r-e,-h/2],[r,-h/2+e],[r,h/2-e],[r-e,h/2],[0,h/2]],n||24)},gT=(R,t,a)=>new T.TorusGeometry(R,t,10,24,a||6.283),
 bnd=(g,y0,k)=>{const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);if(y>y0)p.setZ(i,p.getZ(i)-k*(y-y0)*(y-y0))}return g};
function gB(w,h,d,r){const g=new T.BoxGeometry(w,h,d,8,8,8),p=g.attributes.position,n=g.attributes.normal,a=new T.Vector3(w/2-r,h/2-r,d/2-r),v=new T.Vector3(),c=new T.Vector3(),k=new T.Vector3();for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);c.copy(v).clamp(k.copy(a).negate(),a);k.copy(v).sub(c).normalize();n.setXYZ(i,k.x,k.y,k.z);v.copy(c).addScaledVector(k,r);p.setXYZ(i,v.x,v.y,v.z)}return g}
/* 顔：大きな目（ハイライト付き）＋太い眉＋口 */
function hface(b,y,z,o){o=o||{};const w=o.w||1,k=o.s||1;[-1,1].forEach(s=>{const x=s*.15*w;
 Q(b,gS(.1*k,.125*k,.06,14),0xffffff,x,y,z,{ol:.012,gl:.9,rim:.05});
 Q(b,gS(.064*k,.092*k,.04,12),o.pc||0x1b1022,x*.93,y-.012,z+.036,{ol:0,gl:.8,rim:0});
 Q(b,gS(.026,.032,.02,8),0xffffff,x*.93-s*.012,y+.04,z+.068,{ol:0,e:1,gl:0,rim:0});
 Q(b,gB(.19,.05,.06,.022),o.br||0x2a1608,x,y+.18*k,z-.02,{r:[0,0,s*(o.bt==null?.15:o.bt)],ol:.012,gl:.2,rim:0})});
 if(o.m)Q(b,gT(.075,.018,Math.PI),0x2a0f18,0,y-.17,z+(o.mz==null?.03:o.mz),{r:[0,0,Math.PI],ol:0,gl:0,rim:0})}
const HK={2:.84},HQ={
/* エルゼ：魔女ガンナー */
0:(q,b)=>{
 [-1,1].forEach(s=>{q(gS(.13,.1,.17,14),0x3b1f6e,s*.14,.1,.04);q(gD(.115,.06,.02,16),0xff6bd6,s*.14,.21,0);q(gS(.14,.15,.14,14),0x7a3cff,s*.33,.76,0);q(gS(.12,.2,.12,12),0x7a3cff,s*.35,.64,.05,{r:[0,0,s*.2]});q(gS(.11,.3,.12,12),0xff6bd6,s*.44,.8,-.08,{r:[0,0,-s*.2]})});
 q(gS(.09,.09,.09,12),0xffd9c0,-.31,.5,.16,{gl:.3});q(gS(.09,.09,.09,12),0xffd9c0,.33,.6,.3,{gl:.3});
 q(gL([[0,.2],[.3,.22],[.4,.3],[.34,.5],[.25,.72],[.17,.84],[0,.86]]),0x7a3cff,0,0,0);q(gD(.3,.07,.03),0xff6bd6,0,.74,0,{e:.35});q(gS(.09,.09,.04,12),0xffd23f,0,.74,.28,{e:.5,gl:1});
 q(gS(.4,.37,.37),0xffd9c0,0,1.1,0,{gl:.35});q(gS(.44,.4,.4),0xff6bd6,0,1.16,-.1);q(gS(.42,.18,.32,16),0xff6bd6,0,1.29,.07,{r:[.3,0,0]});
 [-1,1].forEach(s=>q(gS(.1,.28,.13,12),0xff6bd6,s*.38,.98,0));
 q(gD(.62,.06,.03,32),0x4a2a9a,0,1.36,0,{r:[-.08,0,0]});q(bnd(gL([[0,1.34],[.36,1.36],[.33,1.5],[.25,1.66],[.16,1.8],[.07,1.9],[0,1.94]]),1.5,.9),0x5b2fc0,0,0,0);
 q(gD(.35,.08,.03),0xff6bd6,0,1.45,0,{e:.3});q(gS(.09,.09,.04,12),0xffd23f,0,1.45,.35,{e:.6,gl:1});
 hface(b,1.12,.31,{pc:0x4a2090,bt:-.12,m:1});
 q(gB(.13,.14,.5,.05),0x3a2d4a,.34,.6,.46,{gl:.7});q(gD(.05,.55,.02,14),0xffc83a,.34,.62,.78,{r:[Math.PI/2,0,0],gl:1});q(gS(.07,.07,.07,10),0x66e8ff,.34,.62,1.07,{e:1.3,ol:0})},
/* スーリシャム：ガンスリンガー */
1:(q,b)=>{
 [-1,1].forEach(s=>{q(gS(.11,.15,.12,14),0x22304a,s*.13,.22,0);q(gS(.125,.1,.18,14),0x6b3b1a,s*.13,.08,.05);q(gS(.12,.2,.13,14),0x2a5cff,s*.34,.66,.04,{r:[0,0,s*.25]});
  q(gS(.09,.09,.09,12),0xe8b48a,s*.4,.52,.2,{gl:.3});q(gB(.08,.13,.38,.03),0x70778a,s*.4,.55,.38,{gl:1});q(gB(.07,.2,.09,.03),0x6b3b1a,s*.4,.44,.22,{r:[.3,0,0]});
  q(gS(.08,.17,.11,12),0x6b3b1a,s*.35,1.0,.03)});
 q(gL([[0,.3],[.27,.32],[.31,.48],[.29,.7],[.2,.82],[0,.84]]),0x2a5cff,0,0,0);q(gS(.19,.27,.1,14),0xf4f4f4,0,.6,.22);
 q(gD(.3,.07,.03),0x6b3b1a,0,.38,0);q(gB(.1,.08,.04,.02),0xffd23f,0,.38,.3,{gl:1,e:.3});
 q(gT(.2,.06),0xe23b3b,0,.84,0,{r:[Math.PI/2,0,0]});q(gS(.11,.13,.05,12),0xe23b3b,0,.76,.2);q(gS(.07,.07,.02,10),0xffd23f,.14,.68,.29,{e:.5,gl:1});
 q(gS(.38,.36,.36),0xe8b48a,0,1.08,0,{gl:.35});q(gS(.05,.05,.06,10),0xd9986c,0,1.03,.35,{gl:.3,ol:.012});q(gS(.4,.3,.34),0x6b3b1a,0,1.2,-.1);
 q(gD(.66,.06,.03,32),0x7a3f18,0,1.3,0,{r:[.06,0,0]});q(gL([[0,1.28],[.36,1.3],[.36,1.5],[.31,1.62],[.15,1.6],[0,1.56]]),0x9a5224,0,0,0);
 q(gD(.37,.08,.03),0xd62828,0,1.38,0);q(gB(.1,.09,.04,.02),0xffd23f,0,1.38,.37,{e:.5,gl:1});
 hface(b,1.07,.31,{bt:.25,m:1})},
/* ゴウエモン：パワーファイター（ルチャ風マスク） */
2:(q,b)=>{const SK=0xf2993f,RD=0xd62828,GD=0xffd23f;
 [-1,1].forEach(s=>{q(gS(.17,.22,.17,14),0x2a4fd0,s*.2,.22,0);q(gS(.2,.11,.26,14),RD,s*.2,.09,.05);q(gD(.17,.07,.02,16),GD,s*.2,.2,0,{e:.3,gl:1});
  q(gS(.2,.22,.2,14),SK,s*.56,.9,0,{gl:.3});q(gS(.16,.28,.16,14),SK,s*.6,.68,.06,{r:[.15,0,s*.12],gl:.3});q(gD(.18,.13,.03,16),GD,s*.62,.5,.12,{r:[.35,0,0],e:.3,gl:1});
  q(gS(.22,.21,.22,16),SK,s*.64,.34,.22,{gl:.3});q(gS(.17,.14,.1,12),0xffad5a,s*.17,.86,.36,{gl:.3});
  q(gL([[0,0],[.1,.01],[.07,.26],[0,.4]],14),0xffffff,s*.2,1.48,-.02,{r:[0,0,-s*.5]})});
 q(gL([[0,.34],[.3,.36],[.4,.5],[.45,.76],[.37,1.0],[0,1.04]]),SK,0,0,0,{gl:.3});q(gL([[0,.3],[.34,.3],[.42,.38],[.41,.56],[0,.58]]),0x2a4fd0,0,0,0);
 q(gD(.44,.1,.04),GD,0,.52,0,{e:.3,gl:1});q(gS(.1,.09,.04,12),RD,0,.52,.42,{e:.4,gl:1});
 q(gS(.37,.33,.34),RD,0,1.22,0);q(gS(.27,.16,.14,14),SK,0,1.1,.26,{gl:.3});q(gS(.06,.12,.28,10),GD,0,1.5,-.02,{e:.4});
 hface(b,1.25,.29,{br:GD,bt:.5,s:1.1,m:1,mz:.1})},
/* グレナーデ：爆弾ゴブリン */
5:(q,b)=>{const G=0x7fbf4a,OR=0xff8a1a,Y=0xffd23f;
 [-1,1].forEach(s=>{q(gS(.1,.14,.1,12),0x4a3020,s*.16,.15,0);q(gS(.12,.09,.17,12),0x2a1a10,s*.16,.07,.06);q(gS(.09,.17,.09,12),G,s*.37,.66,.04,{r:[0,0,s*.4],gl:.3});q(gS(.1,.1,.1,12),G,s*.42,.52,.12,{gl:.3});
  q(gL([[0,0],[.1,.01],[.075,.2],[0,.46]],14).scale(1,1,.45),G,s*.36,1.12,0,{r:[0,0,-s*1.25],gl:.3});q(gS(.03,.055,.03,8),0xfff6dd,s*.11,.9,.33,{ol:.01,gl:.8})});
 q(gS(.36,.33,.33),OR,0,.58,0,{e:.12});q(gS(.2,.22,.1,12),G,0,.54,.27,{gl:.3});q(gD(.34,.07,.03),0x2a2a2a,0,.4,0);
 [-1,0,1].forEach(s=>q(gS(.08,.08,.08,10),0x222230,s*.2,.4,.3-Math.abs(s)*.1,{gl:.8}));
 q(gS(.4,.34,.36),G,0,1.05,0,{gl:.3});q(gS(.07,.08,.08,10),0x5fa030,0,1.0,.37,{gl:.3,ol:.015});
 q(gS(.4,.23,.38),Y,0,1.37,-.02,{e:.1,gl:1});q(gD(.45,.05,.02,28),0xe0a818,0,1.3,.04,{r:[.15,0,0],gl:.8});q(gS(.1,.1,.06,12),0xffffff,0,1.42,.36,{e:1.4,ol:.015});
 hface(b,1.07,.31,{w:1.1,s:1.15,pc:0x111111,br:0x2a5a1a,bt:.35,m:1});
 q(gS(.17,.17,.17,14),0x2a2a36,.4,.72,.34,{gl:.9});q(gD(.02,.12,.008,8),0x886644,.4,.9,.34,{ol:.01});q(gS(.07,.07,.07,8),0xff9a2b,.4,.99,.34,{e:1.8,ol:0})}
};
Object.assign(HK,{9:.95,10:.9});Object.assign(HQ,{
/* アカリリュウ：ファントムスナイパー */
3:(q,b)=>{
 q(gL([[0,.05],[.2,.08],[.42,.18],[.38,.45],[.28,.75],[.22,.9],[0,.95]]),0x14b8a6,0,0,0,{e:.1});q(gS(.12,.2,.12,12),0x14b8a6,0,.14,-.3,{r:[.7,0,0]});q(gT(.31,.03),0x66fff0,0,.55,0,{r:[Math.PI/2,0,0],e:1,ol:0});q(gS(.34,.12,.3,14),0x0e4f5c,0,.92,0);
 [-1,1].forEach(s=>q(gS(.1,.17,.1,12),0x14b8a6,s*.31,.72,.05,{r:[0,0,s*.3]}));q(gS(.09,.09,.09,12),0x9ff2e8,-.3,.55,.15,{gl:.3});q(gS(.09,.09,.09,12),0x9ff2e8,.46,.78,.24,{gl:.3});
 q(gS(.4,.37,.37),0x0e4f5c,0,1.1,0);q(bnd(gL([[0,1.3],[.2,1.34],[.12,1.55],[0,1.68]],16),1.35,1.2),0x0e4f5c,0,0,0);q(gS(.27,.24,.12,14),0x07121a,0,1.08,.28,{ol:0,rim:0});
 [-1,1].forEach(s=>q(gS(.085,.06,.03,10),0x66fff0,s*.11,1.1,.385,{e:1.5,ol:0,r:[0,0,s*.3]}));
 q(gD(.025,1.5,.01,10),0x3b2a5a,.5,.8,.25);q(gS(.14,.14,.14,14),0x66fff0,.5,1.65,.25,{e:1.3,ol:.02});q(gT(.19,.016),0x66fff0,.5,1.65,.25,{e:1,ol:0,r:[Math.PI/3,0,0]})},
/* ユニバード：ファイアブランド */
4:(q,b)=>{
 [-1,1].forEach(s=>{q(gS(.1,.15,.11,14),0xd9381e,s*.14,.2,0);q(gS(.125,.09,.17,14),0xff8a1a,s*.14,.07,.05);q(gS(.1,.18,.11,12),0x2a2a33,s*.34,.64,.05,{r:[0,0,s*.25]})});
 q(gS(.095,.095,.095,12),0xffc83a,-.39,.5,.15,{e:.2});q(gS(.095,.095,.095,12),0xffc83a,.34,.58,.3,{e:.2});
 q(gL([[0,.3],[.26,.32],[.3,.48],[.27,.7],[.2,.8],[0,.82]]),0x2a2a33,0,0,0);q(gD(.305,.06),0xffc83a,0,.55,0,{e:.4});
 q(gS(.37,.35,.35),0xf2c09a,0,1.08,0,{gl:.35});hface(b,1.08,.31,{pc:0xff6a2b,bt:.3,m:1});
 q(gT(.265,.035),0x222222,0,1.33,0,{r:[Math.PI/2,0,0]});[-1,1].forEach(s=>{q(gT(.1,.03),0x222222,s*.13,1.35,.26,{r:[-.35,0,0]});q(gS(.1,.09,.04,12),0x66f0ff,s*.13,1.35,.26,{e:1.2,ol:0,gl:1,r:[-.35,0,0]})});
 q(gS(.36,.18,.32),0xff6a2b,0,1.38,-.06,{e:.4});
 for(let i=0;i<6;i++){const a=(i-2.5)*.42,h=.36+(i%3)*.08;q(gL([[0,0],[.1,.01],[.07,h*.55],[0,h]],12),i%2?0xffd23f:0xff6a2b,Math.sin(a)*.22,1.46+Math.cos(a)*.03,-.08,{e:1,ol:.02,r:[-.15,0,-a*.8]})}
 q(gD(.14,.4,.05,16),0xd9381e,0,.7,-.34);q(gB(.1,.1,.5,.04),0x333344,.34,.58,.42,{gl:.7});q(gS(.09,.09,.12,10),0xff9a2b,.34,.58,.74,{e:1.5,ol:0});q(gS(.05,.05,.07,8),0xffe070,.34,.58,.79,{e:1.8,ol:0})},
/* エマ：疾風の忍者 */
6:(q,b)=>{const NV=0x26264a,RD=0xe02a3a,SV=0xc0c8d8;
 [-1,1].forEach(s=>{q(gS(.09,.14,.1,14),0x1c1c3a,s*.12,.2,0);q(gS(.11,.08,.16,12),0x111122,s*.12,.07,.05);q(gS(.09,.17,.1,12),NV,s*.32,.62,.05,{r:[0,0,s*.3]})});
 q(gS(.085,.085,.085,12),0xf2c09a,-.37,.5,.15,{gl:.3});q(gS(.085,.085,.085,12),0xf2c09a,.38,.6,.28,{gl:.3});
 q(gL([[0,.28],[.24,.3],[.27,.46],[.24,.7],[.17,.8],[0,.82]]),NV,0,0,0);q(gD(.265,.08),RD,0,.46,0,{e:.3});q(gT(.2,.06),RD,0,.82,0,{r:[Math.PI/2,0,0],e:.2});q(gB(.1,.45,.04,.02),RD,-.1,.62,-.28,{r:[.4,0,0],e:.2});
 q(gS(.37,.35,.35),NV,0,1.1,0);q(gS(.3,.12,.12,14),0xf2c09a,0,1.1,.25,{gl:.3});hface(b,1.11,.3,{pc:RD,br:0x0e0e22,bt:.4});
 q(gT(.335,.045),RD,0,1.27,0,{r:[Math.PI/2,0,0],e:.3});q(gB(.14,.08,.03,.02),SV,0,1.27,.34,{gl:1});
 q(gB(.07,.3,.03,.012),RD,-.08,1.18,-.4,{r:[.5,0,.2],e:.3});q(gB(.07,.3,.03,.012),RD,.08,1.1,-.42,{r:[.6,0,-.2],e:.3});
 q(gB(.05,.8,.03,.012),SV,0,.78,-.3,{r:[0,0,.7],gl:1});q(gB(.07,.2,.05,.02),0x3a1a1a,-.28,1.14,-.3,{r:[0,0,.7]});
 q(gB(.34,.07,.03,.012),SV,.42,.62,.34,{r:[0,0,Math.PI/4],gl:1});q(gB(.34,.07,.03,.012),SV,.42,.62,.34,{r:[0,0,-Math.PI/4],gl:1});q(gD(.04,.05,.015,10),0x333344,.42,.62,.34,{r:[Math.PI/2,0,0]})},
/* アルタオーロ：氷の女王 */
7:(q,b)=>{const IC=0x7ad8ff,WH=0xeaf7ff,SK=0xfde8ee;
 [-1,1].forEach(s=>{q(gS(.12,.09,.16,12),WH,s*.14,.07,.06);q(gS(.1,.18,.1,12),IC,s*.32,.68,.05,{r:[0,0,s*.3],e:.15});q(gS(.1,.28,.13,12),WH,s*.38,.95,0)});
 q(gS(.09,.085,.09,12),SK,-.34,.52,.14,{gl:.3});q(gS(.09,.085,.09,12),SK,.39,.62,.28,{gl:.3});
 q(gL([[0,.1],[.34,.12],[.46,.22],[.36,.5],[.26,.74],[.17,.86],[0,.88]]),IC,0,0,0,{e:.2});q(gT(.44,.06),0xdff6ff,0,.2,0,{r:[Math.PI/2,0,0]});q(gD(.27,.06,.02),0xffffff,0,.74,0);
 q(gS(.37,.35,.35),SK,0,1.08,0,{gl:.35});q(gS(.42,.4,.4),WH,0,1.06,-.12);q(gS(.36,.5,.2),WH,0,.85,-.3);q(gS(.4,.17,.3,16),WH,0,1.27,.07,{r:[.3,0,0]});
 hface(b,1.1,.31,{pc:0x3aa0ff,bt:.05,m:1});q(gT(.24,.035),0x9be8ff,0,1.4,0,{r:[Math.PI/2,0,0],e:.8,ol:.015});
 for(let i=0;i<5;i++){const a=(i-2)*.45;q(gL([[0,0],[.06,0],[.04,.12],[0,.26+(i==2?.12:0)]],10),0x9be8ff,Math.sin(a)*.24,1.4,Math.cos(a)*.17,{e:1,ol:.015,r:[0,0,-a*.7]})}
 q(gD(.03,1.5,.012,10),0xcfefff,.46,.8,.28,{e:.3});q(gS(.1,.22,.1,8),0x66e8ff,.46,1.7,.28,{e:1.3,ol:.02});
 [[-.5,.5,.3],[.55,1.3,-.2],[-.4,1.5,.2]].forEach(([x,y,z])=>q(gL([[0,0],[.06,0],[0,.2]],8),0xbff3ff,x,y,z,{e:.9,ol:0,r:[0,0,x]}))},
/* アルトマーレ：メディックナース */
8:(q,b)=>{const PK=0xff7ab8,SK=0xffe0cc,HR=0xff9ad0;
 [-1,1].forEach(s=>{q(gS(.09,.14,.1,14),0xf5f5ff,s*.13,.2,0);q(gS(.12,.08,.17,12),PK,s*.13,.07,.05);q(gS(.13,.14,.13,14),0xffffff,s*.32,.76,0);q(gS(.1,.18,.1,12),0xffffff,s*.34,.62,.05,{r:[0,0,s*.25]});q(gS(.12,.28,.12,12),HR,s*.45,.9,-.05,{r:[0,0,s*.25]})});
 q(gS(.09,.09,.09,12),SK,-.36,.5,.14,{gl:.3});q(gS(.09,.09,.09,12),SK,.34,.58,.28,{gl:.3});
 q(gL([[0,.28],[.32,.3],[.38,.4],[.3,.6],[.22,.78],[.16,.84],[0,.86]]),0xffffff,0,0,0);q(gD(.24,.06),PK,0,.74,0,{e:.3});q(gB(.1,.03,.02,.01),0xff4f6a,0,.6,.315,{ol:0,e:.5});q(gB(.03,.1,.02,.01),0xff4f6a,0,.6,.315,{ol:0,e:.5});
 q(gS(.38,.36,.36),SK,0,1.1,0,{gl:.35});q(gS(.42,.38,.38),HR,0,1.15,-.1);q(gS(.4,.17,.3,16),HR,0,1.28,.08,{r:[.3,0,0]});
 q(gD(.26,.1,.03),0xffffff,0,1.47,.03);q(gB(.1,.03,.02,.01),0xff4f6a,0,1.47,.27,{ol:0,e:.5});q(gB(.03,.1,.02,.01),0xff4f6a,0,1.47,.27,{ol:0,e:.5});
 hface(b,1.11,.31,{pc:0xff4f9a,bt:-.1,m:1});
 q(gD(.065,.2,.02,12),0xe8f6ff,.34,.6,.27,{r:[Math.PI/2,0,0],gl:1});q(gD(.065,.3,.02,12),PK,.34,.6,.52,{r:[Math.PI/2,0,0],e:1,gl:1});q(gL([[0,0],[.03,0],[.015,.2],[0,.3]],8),0xcccccc,.34,.6,.67,{r:[Math.PI/2,0,0],gl:1,ol:.01});q(gD(.075,.03,.01,12),0xe8f6ff,.34,.6,.15,{r:[Math.PI/2,0,0]})},
/* ヴァルアフィ：鉄壁の騎士 */
9:(q,b)=>{const ST=0xaab4d0,GD=0xffd23f;
 [-1,1].forEach(s=>{q(gS(.11,.15,.12,14),0x8a93b0,s*.15,.2,0,{gl:.9});q(gS(.13,.09,.19,12),0x4a5270,s*.15,.07,.06,{gl:.8});q(gS(.07,.07,.07,10),GD,s*.15,.32,.1,{e:.3,gl:1});
  q(gS(.2,.16,.2,14),ST,s*.44,.92,0,{gl:.9});q(gT(.17,.03),GD,s*.44,.95,0,{r:[Math.PI/2,0,0],e:.3,ol:.015});q(gS(.1,.17,.1,12),ST,s*.43,.68,.06,{r:[0,0,s*.2],gl:.9})});
 q(gS(.1,.1,.1,12),0x8a93b0,-.47,.52,.14,{gl:.9});q(gS(.1,.1,.1,12),0x8a93b0,.5,.52,.22,{gl:.9});
 q(gL([[0,.3],[.3,.32],[.4,.45],[.4,.68],[.3,.85],[0,.88]]),ST,0,0,0,{gl:.9});q(gD(.34,.07),GD,0,.42,0,{e:.3,gl:1});q(gS(.08,.08,.03,10),0x4ab0ff,0,.7,.4,{e:1.3,ol:0});
 q(gS(.37,.35,.34),ST,0,1.1,0,{gl:.9});q(gB(.3,.08,.04,.02),0x1a2038,0,1.1,.34,{ol:0,rim:0});[-1,1].forEach(s=>q(gS(.05,.027,.02,8),0x66f0ff,s*.1,1.1,.365,{e:1.6,ol:0}));
 q(gS(.05,.1,.3,10),GD,0,1.45,0,{e:.3,gl:1});q(gS(.1,.16,.32,12),0xe03a3a,0,1.52,-.12,{e:.3,r:[.4,0,0]});
 q(gB(.08,.95,.03,.012),0xe8eeff,.52,1.0,.3,{r:[.35,0,0],gl:1,e:.3});q(gB(.26,.06,.06,.02),GD,.52,.55,.22,{r:[.35,0,0],e:.3,gl:1});
 q(gD(.3,.06,.02,24),0x3a5bd0,-.58,.72,.16,{r:[0,0,Math.PI/2],gl:.8});q(gT(.3,.03),GD,-.58,.72,.16,{r:[0,Math.PI/2,0],e:.3,ol:.015});q(gS(.08,.08,.08,10),GD,-.63,.72,.16,{e:.5,gl:1})},
/* イヴクロース：ガトリング鬼軍曹 */
10:(q,b)=>{const GD=0xd0a020,SK=0xd9a066;
 [-1,1].forEach(s=>{q(gS(.12,.15,.13,14),0x4a5a3a,s*.16,.2,0);q(gS(.14,.1,.19,12),0x2a2a2a,s*.16,.07,.06);q(gS(.13,.2,.13,12),0x56673f,s*.45,.68,.04,{r:[0,0,s*.3]})});
 q(gS(.1,.1,.1,12),SK,-.5,.5,.14,{gl:.3});q(gS(.1,.1,.1,12),SK,.4,.6,.3,{gl:.3});
 q(gL([[0,.3],[.32,.32],[.42,.48],[.4,.7],[.3,.84],[0,.86]]),0x56673f,0,0,0);q(gD(.36,.07),0x333333,0,.4,0);q(gS(.07,.07,.03,10),GD,0,.4,.38,{e:.3,gl:1});
 [-1,1].forEach(s=>q(gB(.06,.8,.04,.02),GD,0,.65,.38,{r:[0,0,s*.75],e:.3,gl:.8}));
 q(gS(.37,.33,.34),SK,0,1.1,0,{gl:.35});q(gS(.3,.2,.2,14),0x4a2a12,0,.93,.14);q(gS(.18,.05,.06,10),0x4a2a12,0,1.0,.33);hface(b,1.15,.3,{pc:0x331100,br:0x2a1a0a,bt:.45});
 q(gS(.38,.18,.36),0x5a6a4a,0,1.44,0,{gl:.7});q(gD(.4,.05,.02,24),0x3a4a2a,0,1.3,.02);q(gS(.07,.07,.02,10),GD,0,1.45,.36,{e:.5,gl:1});
 q(gB(.22,.22,.5,.06),0x333344,.36,.62,.34,{gl:.7});[[0,.06],[.06,-.04],[-.06,-.04]].forEach(([dx,dy])=>q(gD(.035,.5,.012,8),0x8a8a9a,.36+dx,.62+dy,.74,{r:[Math.PI/2,0,0],gl:1,ol:.015}));
 q(gD(.09,.06,.02,12),GD,.36,.62,.82,{r:[Math.PI/2,0,0],e:.3,gl:1});q(gD(.16,.1,.03,16),GD,.56,.62,.26,{r:[0,0,Math.PI/2],e:.3,gl:.8})},
/* ディザレッジ：電撃ロボ */
11:(q,b)=>{const WH=0xe8f2ff,CY=0x66f0ff;
 [-1,1].forEach(s=>{q(gS(.1,.14,.11,14),0x2a3a5a,s*.13,.2,0);q(gB(.18,.08,.24,.03),WH,s*.13,.07,.04);q(gS(.07,.17,.07,12),WH,s*.36,.68,.1,{r:[.4,0,s*.2]});q(gS(.12,.12,.12,12),0x8ae6ff,s*.4,.58,.26,{e:1.7,ol:0});
  q(gS(.07,.09,.03,10),CY,s*.12,1.13,.35,{e:1.8,ol:0});q(gD(.1,.08,.03,14),0x9aa8c0,s*.36,1.1,0,{r:[0,0,Math.PI/2]})});
 q(gB(.5,.42,.4,.12),WH,0,.62,0);q(gB(.46,.07,.36,.03),0x2a3a5a,0,.4,0);q(gS(.12,.12,.05,12),CY,0,.65,.2,{e:1.6,ol:0});q(gT(.17,.02),CY,0,.65,.2,{e:1,ol:0});
 q(gB(.7,.55,.6,.18),WH,0,1.1,0);q(gB(.54,.36,.1,.1),0x0a1530,0,1.1,.29,{ol:0,gl:.9});q(gT(.08,.014,Math.PI),CY,0,1.05,.35,{r:[0,0,Math.PI],e:1.5,ol:0});
 q(gD(.02,.18,.008,8),0x9aa8c0,0,1.46,0);q(gS(.08,.08,.08,12),0xffe14a,0,1.6,0,{e:1.6,ol:.015});q(gT(.13,.015),0xffe14a,0,1.6,0,{r:[Math.PI/2,0,0],e:1,ol:0});
 q(gB(.06,.3,.03,.012),0xffe14a,-.05,.72,-.22,{r:[0,0,.5],e:1.3,ol:0});q(gB(.06,.26,.03,.012),0xffe14a,.03,.6,-.22,{r:[0,0,-.5],e:1.3,ol:0})}
});
/* ベリー：アイスクリーム屋さん(紫のワンピース・虹色の髪・アイスのコーン)。※簡易モデル。専用の3Dモデルを GOD[16] に入れるとそちらに置き換わる */
HQ[16]=(q,b)=>{const PU=0x8a5cf0,PD=0x6a3fd0,SK=0xffe0cc,PK=0xff8ac8,TL=0x5ae8d8,YL=0xffe066,WF=0xe9b96a;
 [-1,1].forEach(s=>{q(gS(.09,.14,.1,14),0xf5f0ff,s*.13,.2,0);q(gS(.12,.08,.17,12),PK,s*.13,.07,.05);q(gS(.13,.14,.13,14),PD,s*.32,.76,0);q(gS(.1,.18,.1,12),PU,s*.34,.62,.05,{r:[0,0,s*.25]})});
 q(gS(.09,.09,.09,12),SK,-.36,.5,.14,{gl:.3});q(gS(.09,.09,.09,12),SK,.34,.58,.28,{gl:.3});
 q(gL([[0,.28],[.32,.3],[.4,.4],[.3,.6],[.22,.78],[.16,.84],[0,.86]]),PU,0,0,0);q(gD(.24,.06),PK,0,.74,0,{e:.3});q(gT(.34,.035),0xffffff,0,.3,0,{r:[Math.PI/2,0,0]});
 q(gS(.38,.36,.36),SK,0,1.1,0,{gl:.35});q(gS(.42,.4,.4),TL,0,1.15,-.1);q(gS(.4,.17,.3,16),PK,0,1.28,.08,{r:[.3,0,0]});
 q(gS(.14,.12,.14,12),YL,.28,1.28,-.02);q(gS(.14,.12,.14,12),YL,-.28,1.28,-.02);
 q(gL([[0,0],[.09,0],[.07,.2],[.04,.42],[0,.55]],10),PK,0,1.2,-.38,{r:[-1.1,0,0],e:.2});q(gL([[0,0],[.07,0],[.05,.2],[0,.45]],10),YL,.1,1.18,-.36,{r:[-1.2,0,.4]});
 hface(b,1.11,.31,{pc:0x5a34b4,bt:-.1,m:1});
 q(gL([[0,0],[.13,.32],[0,.32]],14),WF,.34,.58,.24,{r:[.5,0,0],gl:.6});q(gS(.17,.15,.17,14),0x9af0ff,.34,.93,.4,{e:.35,gl:.9});q(gS(.14,.12,.14,14),PK,.34,1.06,.46,{e:.35,gl:.9});q(gS(.045,.045,.045,8),0xff3b5c,.34,1.16,.5,{e:.5,ol:.01})};
/* スナネム(id21)：ねむそうな砂の精(オリジナルデザイン)。ナイトキャップ・砂時計のペンダント・まくら。※簡易モデル。専用の3Dモデルを GOD[21] に入れるとそちらに置き換わる */
HQ[21]=(q,b)=>{const NV=0x4a3fb0,NL=0x7a6cff,SK=0xffe3cf,SD=0xe6c98a,GD=0xffd45a,CR=0xf4efe6;
 [-1,1].forEach(s=>{q(gS(.12,.08,.17,12),SD,s*.13,.07,.05);q(gS(.09,.14,.1,14),CR,s*.13,.2,0);q(gS(.13,.14,.13,14),NV,s*.32,.76,0);q(gS(.1,.18,.1,12),NL,s*.34,.62,.05,{r:[0,0,s*.25]})});
 q(gS(.09,.09,.09,12),SK,-.36,.5,.14,{gl:.3});q(gS(.09,.09,.09,12),SK,.34,.58,.28,{gl:.3});
 q(gL([[0,.28],[.32,.3],[.4,.4],[.3,.6],[.22,.78],[.16,.84],[0,.86]]),NV,0,0,0);q(gD(.24,.06),GD,0,.74,0,{e:.3});q(gT(.34,.035),CR,0,.3,0,{r:[Math.PI/2,0,0]});
 q(gS(.38,.36,.36),SK,0,1.1,0,{gl:.35});q(gS(.42,.4,.4),SD,0,1.15,-.1);q(gS(.4,.17,.3,16),SD,0,1.28,.08,{r:[.3,0,0]});
 q(gL([[0,0],[.36,0],[.3,.18],[.2,.42],[.1,.62],[0,.72]],20),NV,0,1.3,-.03,{r:[-.42,0,0]});q(gT(.35,.05),CR,0,1.31,-.02,{r:[Math.PI/2-.42,0,0]});q(gS(.1,.1,.1,12),GD,0,1.97,-.34,{e:.7,ol:.01});
 hface(b,1.11,.31,{pc:0x3a2f80,br:0x6a5a30,bt:-.2,m:1});[-1,1].forEach(s=>q(gS(.115,.065,.075,12),SK,s*.15,1.19,.33,{ol:0,gl:.3}));   /* まぶた(ねむそうな半目) */
 q(gD(.06,.02,.01,10),GD,0,.74,.34);q(gD(.06,.02,.01,10),GD,0,.5,.34);q(gS(.065,.11,.045,12),0xcfe8ff,0,.62,.35,{e:.5,gl:.9,ol:.01});q(gS(.045,.05,.03,10),SD,0,.57,.36,{e:.3,ol:0});   /* 砂時計のペンダント */
 q(gB(.34,.22,.26,.09),CR,.4,.6,.3,{r:[.2,.3,.25],gl:.5});q(gS(.05,.05,.03,8),GD,.4,.6,.44,{e:.6,ol:0})};   /* まくら */
/* ---------- ゴウエモン：Bedrock geo.json / animation.json ローダー ---------- */
/* テクスチャだけ差し替えるスキン：GOD[m]={from:本体のモデルID,png:テクスチャ} は、本体のモデル(geo)・アニメ(anim)・設定(cfg)をそのまま共有して絵(png)だけ入れ替える
   （converter の「PNGだけ登録」で作られる。cfg を書けば sc などを上書き可。本体が無いものは無効として捨てる） */
for(const k of Object.keys(GOD)){const d=GOD[k];if(d&&d.from!=null){const b=GOD[d.from];if(b&&b.geo&&b.anim&&d.png)GOD[k]=Object.assign({},b,d,{geo:b.geo,anim:b.anim,cfg:Object.assign({},b.cfg,d.cfg)});else delete GOD[k]}}
const GO=(function makeGO(T,GOD,tmat,OL){
 const D=Math.PI/180,V=a=>[a[0],a[1],-a[2]],setR=(o,r)=>o.rotation.set(r[0]*D,-r[1]*D,-r[2]*D);
 const Q={anim_time:0,life_time:0},M={sin:x=>Math.sin(x*D),cos:x=>Math.cos(x*D),abs:Math.abs,min:Math.min,max:Math.max,sqrt:Math.sqrt,pow:Math.pow,floor:Math.floor,ceil:Math.ceil,round:Math.round,pi:Math.PI,clamp:(x,a,b)=>Math.min(b,Math.max(a,x)),lerp:(a,b,t)=>a+(b-a)*t,mod:(a,b)=>a%b};
 const mol=s=>{if(typeof s=='number'){const g=()=>s;g.v=s;return g}const j=String(s).toLowerCase().replace(/\bquery\./g,'Q.').replace(/\bq\./g,'Q.').replace(/\bmath\./g,'M.');
  if(!/^[\w\s.+\-*\/()%,]*$/.test(j))return()=>0;try{const f=new Function('Q','M','return ('+j+')');f(Q,M);return()=>f(Q,M)}catch(e){return()=>0}};
 function cubeGeo(c,TW,TH){
  const[w,h,d]=c.size,inf=c.inflate||0,o=c.origin,mir=!!c.mirror;
  const x0=o[0]-inf,x1=o[0]+w+inf,y0=o[1]-inf,y1=o[1]+h+inf,z0=-(o[2]+d)-inf,z1=-o[2]+inf,W=x1-x0,H=y1-y0,Dp=z1-z0;
  const cx=(x0+x1)/2,cy=(y0+y1)/2,cz=(z0+z1)/2,uv=c.uv||[0,0],pf=!Array.isArray(uv);let u=0,v=0;if(!pf)[u,v]=uv;
  const tl={north:[u+d,v+d,w,h],south:[u+2*d+w,v+d,w,h],east:[u,v+d,d,h],west:[u+d+w,v+d,d,h],up:[u+d,v,w,d],down:[u+d+w,v,w,d]};
  const F=[['north',[x0,y1,z1],[1,0,0],[0,-1,0],W,H],['south',[x1,y1,z0],[-1,0,0],[0,-1,0],W,H],['east',[x0,y1,z0],[0,0,1],[0,-1,0],Dp,H],
   ['west',[x1,y1,z1],[0,0,-1],[0,-1,0],Dp,H],['up',[x0,y1,z0],[1,0,0],[0,0,1],W,Dp],['down',[x0,y0,z1],[1,0,0],[0,0,-1],W,Dp]];
  const P=[],UV=[],I=[],pfT=n=>{const q=uv[n];if(!q)return[0,0,0,0];const z=q.uv_size||(n=='east'||n=='west'?[d,h]:n=='up'||n=='down'?[w,d]:[w,h]);return[q.uv[0],q.uv[1],z[0],z[1]]};
  for(const[n,t,r,dn,rl,dl]of F){if(rl<=0||dl<=0)continue;
   let k=n;if(mir&&n=='east')k='west';else if(mir&&n=='west')k='east';
   const[tx,ty,tw,th]=pf?pfT(n):tl[k];
   let a=tx,b=tx+tw;if(mir&&!pf)[a,b]=[b,a];
   const TL=t,TR=t.map((e,i)=>e+r[i]*rl),BL=t.map((e,i)=>e+dn[i]*dl),BR=TR.map((e,i)=>e+dn[i]*dl),n0=P.length/3;
   [[TL,a,ty],[BL,a,ty+th],[BR,b,ty+th],[TR,b,ty]].forEach(([p,pu,pv])=>{P.push(p[0]-cx,p[1]-cy,p[2]-cz);UV.push(pu/TW,1-pv/TH)});
   I.push(n0,n0+1,n0+2,n0,n0+2,n0+3)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(UV,2));g.setIndex(I);g.computeVertexNormals();
  return{g,c:[cx,cy,cz],s:[W,H,Dp]}}
 /* 数値だけのキーフレームは先に値の配列(cv)にしておく：毎フレームの式評価と配列生成をなくす(返す配列は読み取り専用) */
 const cst=f=>f.every(g=>g.v!==undefined)?f.map(g=>g.v):null;
 const chan=v=>{if(typeof v=='number'||typeof v=='string')v=[v,v,v];if(Array.isArray(v)){const f=v.map(mol);return{f,cv:cst(f)}}return{ks:Object.entries(v).map(([t,a])=>{const f=(Array.isArray(a)?a:a.post||a.pre||[0,0,0]).map(mol);return{t:+t,f,cv:cst(f)}}).sort((a,b)=>a.t-b.t)}};
 const ev=(f,t)=>{Q.anim_time=Q.life_time=t;return f.map(g=>g())};
 function samp(ch,t){if(ch.f)return ch.cv||ev(ch.f,t);const k=ch.ks,n=k.length;if(t<=k[0].t)return k[0].cv||ev(k[0].f,t);if(t>=k[n-1].t)return k[n-1].cv||ev(k[n-1].f,t);
  for(let i=0;i<n-1;i++)if(t<=k[i+1].t){const A=k[i],B=k[i+1],q=(t-A.t)/(B.t-A.t),a=A.cv||ev(A.f,t),b=B.cv||ev(B.f,t),r=new Array(a.length);for(let j=0;j<a.length;j++){const x=a[j];r[j]=x+(b[j]-x)*q}return r}}
 const LP=new WeakMap(),pose=(c,t)=>{const o={};if(!c)return o;const LL=LP.get(c);if(LL>0)t=t%LL;for(const b in c){o[b]={};for(const k in c[b])o[b][k]=samp(c[b][k],t)}return o};
 const ID={rotation:[0,0,0],position:[0,0,0],scale:[1,1,1]};
 function mix(A,B,w,skip){const o={...A};for(const b in B){if(b==skip)continue;const a=A[b]||{},r={};for(const k in ID){const x=a[k]||ID[k],y=B[b][k]||ID[k];r[k]=x.map((e,i)=>e+(y[i]-e)*w)}o[b]={...a,...r}}return o}
 const cache={};
 function prep(id){if(cache[id])return cache[id];const d=GOD[id],G=d.geo['minecraft:geometry'][0],TW=G.description.texture_width,TH=G.description.texture_height,tex=new T.Texture(),im=new Image();
  im.onload=()=>{tex.image=im;tex.needsUpdate=true};im.src=d.png;tex.magFilter=tex.minFilter=T.NearestFilter;tex.encoding=T.sRGBEncoding;
  const clips={},wn=[d.cfg.idle,d.cfg.walk,d.cfg.atk].filter(Boolean),only=wn.some(n=>d.anim.animations[n]);   /* ゲームが使うのは idle/walk/atk の3本だけ。残りは変換(new Function)もメモリ確保もしない */
  for(const[n,a]of Object.entries(d.anim.animations)){if(only&&!wn.includes(n))continue;const c={};for(const[b,v]of Object.entries(a.bones||{})){c[b]={};for(const k in v)c[b][k]=chan(v[k])}let LL=+a.animation_length||0;if(!LL)for(const bv of Object.values(a.bones||{}))for(const vv of Object.values(bv))if(vv&&typeof vv=='object'&&!Array.isArray(vv))for(const kk in vv)LL=Math.max(LL,+kk||0);LP.set(c,a.loop===true?LL:0);clips[n]=c}
  return cache[id]={G,TW,TH,tex,clips,c:d.cfg}}
 /* ===== 自動フィット =====
    idleで浮遊したときの「一番低い位置」を地面のすぐ上(HOVER)に合わせ、浮きすぎ/めり込みを自動補正。
    大きすぎるモデルは MAXH(高さ) / MAXW(横幅・はみ出す武器や尻尾は除外)に収まるまで縮小(拡大はしない)。
    ★ ただし models.js の cfg に "free":1 があるモデルはこの縮小をしない(scの数値がそのまま大きさになる)。
    数値はワールド単位。好みに合わせてここだけ調整してください。 */
 const FIT={HOVER:.08,MAXH:1.75,MAXW:1.9};
 function fitModel(R,grp,m,SC){
  if(!m.fit){
   let k=1,y=4*SC;
   try{
    const I=m.clips[m.c.idle],tv=new T.Vector3(),inv=new T.Matrix4(),mm=new T.Matrix4(),xs=[],zs=[];let lo=1e9,hi=-1e9;
    const idleSpan=LP.get(I)||0,scanEnd=idleSpan===0?.01:Number.isInteger(idleSpan)?idleSpan:30;
    for(let t=0,n=0;t<scanEnd;t+=.25,n++){ /* 静止ポーズは1回、整数秒周期のidleは1周期だけ走査 */
     apply(R,pose(I,t));grp.updateMatrixWorld(true);inv.copy(grp.matrixWorld).invert();
     for(const me of R.meshes){mm.multiplyMatrices(inv,me.matrixWorld);if(Math.abs(mm.determinant())<1e-9)continue;
      const p=me.geometry.attributes.position;
      for(let i=0;i<p.count;i++){tv.fromBufferAttribute(p,i).applyMatrix4(mm);if(tv.y<lo)lo=tv.y;if(tv.y>hi)hi=tv.y;if(n%4==0){xs.push(tv.x);zs.push(tv.z)}}}}
    const q=(a,f)=>{a=Float32Array.from(a).sort();return a[Math.min(a.length-1,Math.floor(a.length*f))]};
    const h=(hi-lo)*SC,w=Math.max(q(xs,.97)-q(xs,.03),q(zs,.97)-q(zs,.03))*SC;
    const kk=m.c.free?1:Math.min(1,FIT.MAXH/h,FIT.MAXW/w),yy=FIT.HOVER-lo*SC*kk;   /* cfg.free=1 のモデルは縮小しない＝sc の数値どおりの大きさ */
    if(isFinite(kk)&&isFinite(yy)&&kk>0){k=kk;y=yy}
    apply(R,pose(I,0));
   }catch(e){console.error(e)}
   m.fit={k,y}}
  grp.scale.setScalar(SC*m.fit.k);grp.position.set(0,m.fit.y,0)}
 function mergeBoneGeometries(parts){
  if(parts.length===1)return parts[0];
  let vertexCount=0,indexCount=0;
  for(const geo of parts){vertexCount+=geo.attributes.position.count;indexCount+=geo.index?geo.index.count:geo.attributes.position.count}
  const positions=new Float32Array(vertexCount*3),normals=new Float32Array(vertexCount*3),uvs=new Float32Array(vertexCount*2);
  const IndexArray=vertexCount>65535?Uint32Array:Uint16Array,indices=new IndexArray(indexCount);let vertexOffset=0,indexOffset=0;
  for(const geo of parts){const p=geo.attributes.position.array,n=geo.attributes.normal.array,uv=geo.attributes.uv.array,ix=geo.index?geo.index.array:null,count=geo.attributes.position.count;
   positions.set(p,vertexOffset*3);normals.set(n,vertexOffset*3);uvs.set(uv,vertexOffset*2);
   if(ix){for(let i=0;i<ix.length;i++)indices[indexOffset+i]=ix[i]+vertexOffset;indexOffset+=ix.length}else{for(let i=0;i<count;i++)indices[indexOffset+i]=vertexOffset+i;indexOffset+=count}
   vertexOffset+=count;geo.dispose()}
  const merged=new T.BufferGeometry();merged.setAttribute('position',new T.BufferAttribute(positions,3));merged.setAttribute('normal',new T.BufferAttribute(normals,3));merged.setAttribute('uv',new T.BufferAttribute(uvs,2));merged.setIndex(new T.BufferAttribute(indices,1));merged.computeBoundingBox();merged.computeBoundingSphere();return merged}
/* ===== 軽量化：骨ごとに分かれていたメッシュを「1つのSkinnedMesh」にまとめる(GPUスキニング) =====
    見た目(形・テクスチャ・色・影)は今までと同じまま、1体あたり約56回あった描画命令を1回にする(影の描画と合わせて毎フレーム約110回→2回)。
    ・元の骨ごとのメッシュは捨てずに残す。普段は非表示(＝描画コストなし)で、「半透明(ブッシュ・ステルス)」と「大きさの測定」にだけ使う
      → 半透明の時の重なり順や、結果画面・選択画面のキャラの大きさ合わせは今までと同じ
    ・安全装置：組み立てたあとに「骨ごとのメッシュと同じ位置に出るか」を数値で照合し、少しでもずれたら今までの方式に戻す(例外が出た時も同じ)
    ・?noskin=1 を付けて開くと、この軽量化を使わず今までの方式で動く(比べたい時用) */
 const SKIN={on:!/[?&]noskin=1/.test(location.search)};
 const SKINST=window.SKINST;   /* ?debug=1 の表示用：まとめた数 / 作ったキャラ数 / 照合NGで従来方式に戻った数 */
 const GLCAP=()=>{try{return !!R.capabilities.floatVertexTextures}catch(e){return false}};   /* ここの R は描画エンジン(WebGLRenderer)。骨の行列をテクスチャで渡せない古い端末では使わない */
 const restPose=Rg=>{for(const b in Rg.nodes){const g=Rg.nodes[b];g.position.set(...g.userData.base);setR(g,g.userData.rest);g.scale.set(1,1,1)}};
 function skinUndo(Rg){const s=Rg.sk;if(!s)return;try{if(s.parent)s.parent.remove(s);s.geometry.dispose();if(s.skeleton)s.skeleton.dispose();s.material.dispose()}catch(e){}Rg.sk=null;for(const me of Rg.meshes){me.visible=true;me.userData.sk=null;me.userData.px=0}}
 function skinBuild(Rg,grp,m){
  if(!SKIN.on||!Rg.meshes.length||!GLCAP())return;
  SKINST.n++;
  const ms=Rg.meshes,tmp=new T.Matrix4(),nm=new T.Matrix3(),v=new T.Vector3();
  restPose(Rg);grp.updateMatrixWorld(true);   /* 基準の姿勢は「何も動かしていない素の姿勢」(待機で大きさ0になる骨があっても、あとで元の大きさに戻れるように) */
  const inv=new T.Matrix4().copy(grp.matrixWorld).invert();
  let vc=0,ic=0;for(const me of ms){const g=me.geometry;vc+=g.attributes.position.count;ic+=g.index?g.index.count:g.attributes.position.count}
  const pos=new Float32Array(vc*3),nor=new Float32Array(vc*3),uv=new Float32Array(vc*2),si=new Uint16Array(vc*4),sw=new Float32Array(vc*4),idx=new(vc>65535?Uint32Array:Uint16Array)(ic),bones=[],seg=[];
  let vo=0,io=0;
  ms.forEach((me,bi)=>{const g=me.geometry,p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv,ix=g.index,cnt=p.count;
   tmp.multiplyMatrices(inv,me.matrixWorld);nm.getNormalMatrix(tmp);
   for(let i=0;i<cnt;i++){const k=vo+i;
    v.fromBufferAttribute(p,i).applyMatrix4(tmp);pos[k*3]=v.x;pos[k*3+1]=v.y;pos[k*3+2]=v.z;
    v.fromBufferAttribute(n,i).applyMatrix3(nm).normalize();nor[k*3]=v.x;nor[k*3+1]=v.y;nor[k*3+2]=v.z;
    uv[k*2]=u.getX(i);uv[k*2+1]=u.getY(i);si[k*4]=bi;sw[k*4]=1}
   if(ix){for(let i=0;i<ix.count;i++)idx[io+i]=ix.getX(i)+vo;io+=ix.count}else{for(let i=0;i<cnt;i++)idx[io+i]=vo+i;io+=cnt}
   bones.push(me.parent);seg.push({me,vo,cnt});vo+=cnt});
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('normal',new T.BufferAttribute(nor,3));geo.setAttribute('uv',new T.BufferAttribute(uv,2));
  geo.setAttribute('skinIndex',new T.BufferAttribute(si,4));geo.setAttribute('skinWeight',new T.BufferAttribute(sw,4));geo.setIndex(new T.BufferAttribute(idx,1));
  geo.boundingBox=new T.Box3();   /* 空の箱：Box3.setFromObject(root) に混ざらないようにする(大きさの測定は骨ごとのメッシュが担当) */
  geo.boundingSphere=new T.Sphere(new T.Vector3(),1e4);
  const mt=tmat(0xffffff,{gl:.3,rim:.3});mt.map=mt.emissiveMap=m.tex;mt.alphaTest=.5;mt.shadowSide=T.FrontSide;mt.skinning=true;
  if(!m.dmS){m.dmS=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:m.tex,alphaTest:.5});m.dmS.skinning=true}
  const sm=new T.SkinnedMesh(geo,mt);sm.frustumCulled=false;sm.castShadow=true;sm.customDepthMaterial=m.dmS;sm.userData.e=.3;sm.userData.sk=1;
  grp.add(sm);grp.updateMatrixWorld(true);
  sm.bind(new T.Skeleton(bones),sm.matrixWorld);
  Rg.sk=sm;for(const me of ms){me.visible=false;me.userData.sk=0;me.userData.px=1}
  /* 照合：three.js のスキニング式(bindMatrixInverse × 骨の行列 × 骨の逆行列 × bindMatrix)をCPUで計算し、骨ごとのメッシュの位置と比べる */
  const e=new T.Vector3(),a=new T.Vector3(),sk=sm.skeleton;
  const same=()=>{sm.updateMatrixWorld(true);let bad=0;
   seg.forEach((sg,k)=>{if(Math.abs(sg.me.matrixWorld.determinant())<1e-9)return;
    for(const i of[0,sg.cnt>>1,sg.cnt-1]){
     e.fromBufferAttribute(sg.me.geometry.attributes.position,i).applyMatrix4(sg.me.matrixWorld);
     const q=sg.vo+i;a.set(pos[q*3],pos[q*3+1],pos[q*3+2]).applyMatrix4(sm.bindMatrix).applyMatrix4(sk.boneInverses[k]).applyMatrix4(sk.bones[k].matrixWorld).applyMatrix4(sm.bindMatrixInverse).applyMatrix4(sm.matrixWorld);
     if(!(a.distanceTo(e)<1e-3))bad++}});
   return bad===0};
  let good=same();
  const c=m.c;
  for(const[cl,t]of[[m.clips[c.idle],.37],[m.clips[c.walk],.61],[m.clips[c.atk],(c.a0||0)+((c.a1||0)-(c.a0||0))*.5]]){
   if(!good||!cl)continue;apply(Rg,pose(cl,t));grp.updateMatrixWorld(true);good=same()}
  restPose(Rg);grp.updateMatrixWorld(true);
  if(!good){SKINST.ng++;console.error('スキニング照合NG：従来の描画に戻します',m.c.idle);skinUndo(Rg)}else SKINST.ok++}
 function build(body,id){
  const m=prep(id),G=m.G,SC=m.c.sc,grp=new T.Group();grp.scale.setScalar(SC);grp.position.y=4*SC;body.add(grp);
  const mt=tmat(0xffffff,{gl:.3,rim:.3});mt.map=mt.emissiveMap=m.tex;mt.alphaTest=.5;
   /* 影をモデルの見た目どおりの形にする：three r128 の影は、テクスチャの透明部分(alphaTest)を見ない＝どの立方体も「まるごと四角い箱」の影になっていた。
      影専用の深度マテリアルにも同じテクスチャと alphaTest を持たせ、透明な所は影にしない。shadowSide=FrontSide は、光に向いた面(=見えている側の面)の絵で影を作るため(薄い板の裏面に別の絵が入っていても影がずれない) */
   mt.shadowSide=T.FrontSide;if(!m.dm)m.dm=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:m.tex,alphaTest:.5});
  const nodes={},R={nodes,m,grp,t:0,ww:0,a:null,pf:0,meshes:[]};
  for(const b of G.bones){const g=new T.Group();g.rotation.order='ZYX';g.userData.pv=V(b.pivot||[0,0,0]);g.userData.rest=b.rotation||[0,0,0];nodes[b.name]=g}
  for(const b of G.bones){const g=nodes[b.name],par=b.parent&&nodes[b.parent],pv=g.userData.pv,pp=par?par.userData.pv:[0,0,0];
   (par||grp).add(g);g.userData.base=[pv[0]-pp[0],pv[1]-pp[1],pv[2]-pp[2]];g.position.set(...g.userData.base);setR(g,g.userData.rest);
   const parts=[];
   for(const c of b.cubes||[]){const{g:geo,c:ce}=cubeGeo(c,m.TW,m.TH);
    if(c.rotation){const cp=V(c.pivot||b.pivot||[0,0,0]),cg=new T.Group();cg.rotation.order='ZYX';cg.position.set(cp[0]-pv[0],cp[1]-pv[1],cp[2]-pv[2]);setR(cg,c.rotation);cg.updateMatrix();geo.applyMatrix4(new T.Matrix4().multiplyMatrices(cg.matrix,new T.Matrix4().makeTranslation(ce[0]-cp[0],ce[1]-cp[1],ce[2]-cp[2])))}
    else geo.translate(ce[0]-pv[0],ce[1]-pv[1],ce[2]-pv[2]);
    parts.push(geo)}
   if(parts.length){const geo=mergeBoneGeometries(parts),me=new T.Mesh(geo,mt);me.castShadow=true;me.customDepthMaterial=m.dm;me.userData.e=.3;R.meshes.push(me);g.add(me)}}
  try{skinBuild(R,grp,m)}catch(e){console.error(e);skinUndo(R);restPose(R)}
  fitModel(R,grp,m,SC);
  /* 待機ポーズ(0秒)を必ず当てる。fitModelの測定結果がキャッシュ済みだと骨が素の姿勢(rest)のままになり、
     キャラ選択画面の大きさ測定(bodyBox)が素の姿勢基準になって、待機アニメが始まった瞬間に巨大化/縮小して見えた。
     スキンは初回ビルドで測定時に待機ポーズが当たっていたため正常に見えていた */
  try{if(m.clips[m.c.idle])apply(R,pose(m.clips[m.c.idle],0))}catch(e){}
  return R}
 /* ===== 軽量ポーズ計算 =====
    以前は 毎フレーム「待機・歩き・攻撃」のポーズを骨ごとにオブジェクト/配列で作ってからブレンドしていた(1体あたり数百個の使い捨て配列)。
    ここでは骨ごとの参照を最初に1回だけ作り、毎フレームは数値を直接ブレンドして骨へ書き込む(配列を作らない)。結果は以前と同じ。 */
 const ID3=[ID.rotation,ID.position,ID.scale],vA=[0,0,0],vB=[0,0,0],o3=[[0,0,0],[0,0,0],[0,0,0]];
 const clT=(c,t)=>{const L=LP.get(c);return L>0?t%L:t};
 function sampTo(ch,t,o,d){
  if(ch.f){const v=ch.cv||ev(ch.f,t);o[0]=v[0];o[1]=v[1];o[2]=v[2];return}
  const k=ch.ks,n=k.length;let v;
  if(t<=k[0].t){v=k[0].cv||ev(k[0].f,t);o[0]=v[0];o[1]=v[1];o[2]=v[2];return}
  if(t>=k[n-1].t){v=k[n-1].cv||ev(k[n-1].f,t);o[0]=v[0];o[1]=v[1];o[2]=v[2];return}
  for(let i=0;i<n-1;i++)if(t<=k[i+1].t){const A=k[i],B=k[i+1],q=(t-A.t)/(B.t-A.t),a=A.cv||ev(A.f,t),b=B.cv||ev(B.f,t);for(let j=0;j<3;j++){const x=a[j];o[j]=x+(b[j]-x)*q}return}
  o[0]=d[0];o[1]=d[1];o[2]=d[2]}
 function ents(R,I,Wk,At){
  if(R.en)return R.en;
  const names=new Set();for(const c of[I,Wk,At])if(c)for(const b in c)names.add(b);
  const en=[],ch=(c,b)=>c&&c[b]?[c[b].rotation,c[b].position,c[b].scale]:null;
  for(const b of names){const g=R.nodes[b];if(!g)continue;en.push({b,g,rs:g.userData.rest,bs:g.userData.base,I:ch(I,b),W:ch(Wk,b),A:ch(At,b)})}
  return R.en=en}
 function blend(R,I,Wk,At,a,sk){
  const uw=R.ww>.01,st=!a&&!uw;
  if(st&&R.st&&R.t===R.lt)return;   /* 静止中(待機のまま時間も進んでいない)は前フレームと同じポーズなので何もしない */
  R.st=st;R.lt=R.t;
  const en=ents(R,I,Wk,At),ua=!!a&&!!At,tI=I?clT(I,R.t):0,tW=uw&&Wk?clT(Wk,R.t*1.7):0,tA=ua?clT(At,a.ct):0,ww=R.ww,aw=a?a.w:0;
  for(let i=0;i<en.length;i++){
   const E=en[i],hw=uw&&E.W,ha=ua&&E.A&&E.b!==sk;
   if(!E.I&&!hw&&!ha)continue;
   for(let k=0;k<3;k++){
    const d=ID3[k];
    if(E.I&&E.I[k])sampTo(E.I[k],tI,vA,d);else{vA[0]=d[0];vA[1]=d[1];vA[2]=d[2]}
    if(hw){if(E.W[k])sampTo(E.W[k],tW,vB,d);else{vB[0]=d[0];vB[1]=d[1];vB[2]=d[2]}vA[0]+=(vB[0]-vA[0])*ww;vA[1]+=(vB[1]-vA[1])*ww;vA[2]+=(vB[2]-vA[2])*ww}
    if(ha){if(E.A[k])sampTo(E.A[k],tA,vB,d);else{vB[0]=d[0];vB[1]=d[1];vB[2]=d[2]}vA[0]+=(vB[0]-vA[0])*aw;vA[1]+=(vB[1]-vA[1])*aw;vA[2]+=(vB[2]-vA[2])*aw}
    const o=o3[k];o[0]=vA[0];o[1]=vA[1];o[2]=vA[2]}
   const g=E.g,rs=E.rs,bs=E.bs,r=o3[0],s=o3[2],p=o3[1];
   g.rotation.set((rs[0]+r[0])*D,-(rs[1]+r[1])*D,-(rs[2]+r[2])*D);g.scale.set(s[0],s[1],s[2]);g.position.set(bs[0]+p[0],bs[1]+p[1],bs[2]-p[2])}}
 function tick(R,u,dt,renderPose){
  const m=R.m,c=m.c,I=m.clips[c.idle],Wk=m.clips[c.walk]||I,At=m.clips[c.atk],a0=c.a0,a1=c.a1,sk=c.skip||'';
  if(u&&(u.fz>0||!u.alive))dt=0;R.t+=dt;
  R.ww+=(((u&&u.mvg)?1:0)-R.ww)*Math.min(1,dt*9);
  let a=R.a;
  if(u){if(At&&u.lp){if(!a||a.k!='leap')a=R.a={k:'leap',w:0,ct:a0}}
   else if(a&&a.k=='leap'&&!a.e)a.e=1;
   else if(At&&u.fa>R.pf+.15&&(!a||(a.k=='punch'&&a.t>.1)))a=R.a={k:'punch',t:0,w:a?a.w:0,ct:a0};
   R.pf=u.fa}
  if(a){if(a.k=='leap'){if(u&&u.lp){a.ct=a0+(a1-a0)*Math.min(1,u.lp.t/u.lp.T);a.w=Math.min(1,a.w+dt*8)}else{a.ct=Math.min(a1,a.ct+dt*(a1-a0)*2);a.w-=dt*4;if(a.w<=0)R.a=a=null}}
   else{a.t+=dt;const p=a.t/.45;a.ct=a0+(a1-a0)*Math.min(1,p);a.w=a.t<.07?a.t/.07:p<.7?1:Math.max(0,(1-p)/.3);if(p>=1)R.a=a=null}}
  if(renderPose===false)return;
  blend(R,I,Wk,At,a,sk)}
 function apply(R,P){for(const b in P){const g=R.nodes[b];if(!g)continue;const p=P[b],r=p.rotation||ID.rotation,s=p.scale||ID.scale,o=p.position||ID.position,rs=g.userData.rest,bs=g.userData.base;
   setR(g,[rs[0]+r[0],rs[1]+r[1],rs[2]+r[2]]);g.scale.set(s[0],s[1],s[2]);g.position.set(bs[0]+o[0],bs[1]+o[1],bs[2]-o[2])}}
 return{build,tick}})(T,GOD,tmat,OL);/*GO-END*/

function mk(id,team){
 const root=new T.Group(),mdl=new T.Group(),body=new T.Group();mdl.add(body);root.add(mdl);root.mdl=mdl;root.body=body;
 const A=(gm,c,x,y,z,s,o)=>P(body,gm,c,x,y,z,s,o),L=(c,w)=>{A(CY,c,-.15*(w||1),.2,0,[.12*(w||1),.4,.12*(w||1)]);A(CY,c,.15*(w||1),.2,0,[.12*(w||1),.4,.12*(w||1)])};
 const old=!HQ[id];if(GOD[id]){try{root.rig=GO.build(body,id)}catch(e){console.error(e)}}if(!old&&!root.rig){const g=new T.Group();g.scale.setScalar(HK[id]||1);body.add(g);HQ[id]((...a)=>Q(g,...a),g)}
 if(old&&id==0){L(0x3a2466);A(CN,0x7a3cff,0,.6,0,[.42,.75,.38]);A(CY,0xff6bd6,0,.74,0,[.27,.07,.25],{e:.5});A(SP,0xffd9c0,0,1.12,0,[.32,.3,.3]);eyes(body,1.14,.25,1,0x7a3cff);
  A(SP,0xff6bd6,0,1.22,-.08,[.34,.22,.3]);[-1,1].forEach(s=>{A(SP,0xff6bd6,s*.36,1.02,-.05,[.15,.3,.15]);A(SP,0xffd9c0,s*.3,.62,.12,[.09,.09,.09])});
  A(CY,0x2a1a55,0,1.36,0,[.54,.04,.54]);A(CN,0x4a2a9a,0,1.72,0,[.3,.72,.3],{r2:[-.15,0,0]});A(CY,0xff6bd6,0,1.41,0,[.32,.07,.32],{e:.5});A(SP,0x66e8ff,0,1.43,.3,[.07,.07,.07],{e:1.2,no:1});
  A(BX,0x333344,.34,.62,.38,[.1,.11,.7]);A(CY,0xffc83a,.34,.62,.74,[.07,.5,.07],{r2:[Math.PI/2,0,0],e:.3});}
 if(old&&id==1){L(0x22304a);A(CY,0x2a5cff,0,.62,0,[.3,.55,.26]);A(CY,0xf2f2f2,0,.62,.02,[.31,.3,.26]);A(SP,0xffd23f,.12,.75,.27,[.07,.07,.02],{e:.6,no:1});
  A(CY,0xff3b3b,0,.92,0,[.23,.1,.21]);A(CN,0xff3b3b,0,.86,.2,[.08,.18,.05],{r2:[3.14,0,0]});A(SP,0xe8b48a,0,1.12,0,[.3,.29,.28]);eyes(body,1.13,.25,.95);
  A(SP,0xd2691e,0,1.25,-.05,[.31,.16,.3]);A(CY,0x6b3b1a,0,1.34,0,[.58,.04,.58]);A(CY,0x8b4a1f,0,1.47,0,[.3,.2,.3]);A(CY,0xffd23f,0,1.41,0,[.31,.05,.31],{e:.5});
  [-1,1].forEach(s=>{A(CY,0x2a5cff,s*.32,.62,.05,[.08,.3,.08],{r2:[0,0,s*.3]});A(BX,0x555566,s*.34,.5,.32,[.08,.13,.4]);A(BX,0xffd23f,s*.34,.4,.18,[.08,.2,.09],{e:.3})});}
 if(old&&id==2){L(0x1a3a8a,1.3);A(CY,0x2a4fd0,0,.42,0,[.4,.22,.36]);A(CY,0xffd23f,0,.54,0,[.4,.08,.37],{e:.4});A(SP,0xff8a2b,0,.82,0,[.52,.46,.4]);A(SP,0xff8a2b,0,1.12,.03,[.28,.26,.26]);
  A(BX,0xd62828,0,1.14,.22,[.48,.2,.1]);[-1,1].forEach(s=>{A(BX,0xffd23f,s*.12,1.16,.28,[.1,.04,.03],{e:1.2,no:1});A(CN,0xffffff,s*.25,1.42,0,[.07,.3,.07],{r2:[0,0,-s*.5]});A(SP,0xff8a2b,s*.5,.98,0,[.2,.2,.2]);A(SP,0xff8a2b,s*.6,.62,.18,[.27,.27,.27]);A(CY,0xffd23f,s*.6,.8,.14,[.2,.08,.2],{e:.4,r2:[.4,0,0]})});}
 if(old&&id==3){A(CN,0x14b8a6,0,.58,0,[.5,1.15,.44]);A(TR,0x66fff0,0,.55,0,[.5,.5,.5],{e:1,r2:[Math.PI/2,0,0],no:1});A(SP,0x0e4f5c,0,1.12,0,[.36,.35,.34]);A(CN,0x0e4f5c,0,1.5,-.1,[.2,.42,.2],{r2:[-.5,0,0]});
  A(SP,0x07121a,0,1.09,.17,[.26,.24,.2],{no:1});[-1,1].forEach(s=>{A(SP,0x66fff0,s*.1,1.11,.33,[.06,.04,.03],{e:1.5,no:1});A(SP,0x0f6a73,s*.34,.9,0,[.16,.14,.16])});
  A(CY,0x3b2a5a,.5,.8,.25,[.04,1.6,.04]);A(SP,0x66fff0,.5,1.65,.25,[.14,.14,.14],{e:1.3,no:1});}
 if(old&&id==4){L(0x3a1a1a);[-1,1].forEach(s=>A(BX,0xff8a1a,s*.15,.07,.06,[.15,.12,.2]));A(CY,0xd9381e,0,.45,0,[.28,.2,.25]);A(CY,0x2a2a33,0,.68,0,[.3,.4,.26]);A(CY,0xffc83a,0,.62,.02,[.31,.12,.26],{e:.5});
  A(SP,0xf2c09a,0,1.12,0,[.31,.3,.29]);eyes(body,1.11,.25,1,0xff6a2b);A(TR,0x222222,0,1.3,.1,[.3,.3,.3],{r2:[1.1,0,0],no:1});A(SP,0x66f0ff,0,1.31,.33,[.1,.06,.03],{e:1.2,no:1});
  for(let i=0;i<6;i++){const a=(i-2.5)*.42;A(CN,i%2?0xffd23f:0xff6a2b,Math.sin(a)*.22,1.5+Math.cos(a)*.05,-.06,[.1,.45+(i%3)*.1,.1],{e:1,r2:[0,0,-a*.8]})}A(SP,0xff6a2b,0,1.2,-.1,[.33,.24,.3],{e:.5});
  [-1,1].forEach(s=>{A(CY,0xd9381e,s*.12,.72,-.3,[.1,.34,.1]);A(SP,0xffc83a,s*.3,.62,.1,[.09,.09,.09])});A(BX,0x333344,.32,.6,.35,[.1,.12,.6]);A(CN,0xff9a2b,.32,.6,.75,[.1,.25,.1],{r2:[Math.PI/2,0,0],e:1.5,no:1})}
 if(old&&id==5){[-1,1].forEach(s=>{A(CY,0x4a3020,s*.17,.18,0,[.13,.36,.13]);A(SP,0x2a1a10,s*.17,.06,.06,[.15,.1,.2])});A(SP,0x7fbf4a,0,.62,0,[.42,.4,.38]);A(CY,0xff8a1a,0,.66,0,[.37,.34,.33],{e:.15});A(CY,0x222222,0,.5,0,[.38,.07,.34]);
  [-1,0,1].forEach(s=>A(SP,0x222222,s*.2,.44,.3-Math.abs(s)*.08,[.09,.09,.09]));
  A(SP,0x7fbf4a,0,1.12,0,[.35,.3,.31]);eyes(body,1.14,.27,1.4,0x222222);A(SP,0x5fa030,0,1.07,.31,[.07,.06,.06]);[-1,1].forEach(s=>{A(CN,0x7fbf4a,s*.38,1.15,0,[.07,.24,.12],{r2:[0,0,-s*1.4]});A(SP,0x7fbf4a,s*.4,.65,.1,[.1,.1,.1])});
  A(SP,0xffd23f,0,1.3,0,[.36,.2,.34]);A(CY,0xe8b020,0,1.25,0,[.4,.04,.4]);A(SP,0xffffff,0,1.33,.3,[.08,.08,.05],{e:1.6,no:1});
  A(SP,0x333333,0,.75,-.32,[.22,.22,.2]);A(SP,0x2a2a33,.4,.66,.3,[.2,.2,.2]);A(CY,0x886644,.4,.88,.3,[.025,.1,.025]);A(SP,0xff9a2b,.4,.98,.3,[.07,.07,.07],{e:1.8,no:1})}
 if(old&&id==6){L(0x1c1c3a,.9);A(CY,0x26264a,0,.62,0,[.27,.5,.23]);A(CY,0xe02a3a,0,.5,0,[.28,.08,.25],{e:.3});A(CY,0x26264a,0,.9,0,[.2,.1,.18]);
  A(SP,0x26264a,0,1.1,0,[.3,.29,.28]);A(BX,0xf2c09a,0,1.12,.28,[.22,.07,.03],{no:1});[-1,1].forEach(s=>{A(SP,0xffffff,s*.1,1.12,.295,[.06,.04,.03],{no:1,e:.6});A(SP,0xe02a3a,s*.1,1.12,.315,[.025,.03,.02],{no:1,e:1.2})});
  A(CY,0xe02a3a,0,1.25,0,[.31,.07,.29],{e:.3});A(BX,0xc0c8d8,0,1.25,.3,[.07,.04,.015],{e:.3});A(SP,0x111122,0,1.24,-.3,[.1,.1,.2]);A(BX,0xe02a3a,-.1,.95,-.4,[.09,.03,.5],{r2:[.5,0,0],e:.3});
  A(BX,0xc0c8d8,0,.78,-.28,[.04,.8,.05],{r2:[0,0,.7],e:.2});A(BX,0x333344,.26,.58,-.28,[.08,.16,.06],{r2:[0,0,.7]});
  [-1,1].forEach(s=>{A(SP,0x26264a,s*.3,.64,.12,[.09,.09,.09]);A(CY,0xd0d8e8,s*.4,.7,.28,[.17,.02,.17],{e:.4,r2:[Math.PI/2,0,s*.5]})})}
 if(old&&id==7){A(CN,0xdff6ff,0,.2,0,[.58,.3,.52]);A(CN,0x7ad8ff,0,.55,0,[.44,.95,.4],{e:.2});A(TR,0xffffff,0,.95,0,[.28,.28,.28],{r2:[Math.PI/2,0,0],e:.3});A(SP,0xfde8ee,0,1.13,0,[.31,.3,.29]);eyes(body,1.14,.26,1,0x3aa0ff);
  A(SP,0xeaf7ff,0,1.2,-.07,[.35,.32,.33]);A(SP,0xeaf7ff,0,.85,-.26,[.26,.5,.17]);[-1,1].forEach(s=>{A(SP,0xeaf7ff,s*.3,.98,.02,[.1,.34,.1]);A(SP,0xfde8ee,s*.3,.64,.12,[.09,.09,.09])});
  for(let i=0;i<5;i++){const a=(i-2)*.42;A(CN,0x9be8ff,Math.sin(a)*.24,1.45+(i==2?.12:0)-Math.abs(a)*.1,0,[.07,.28+(i==2?.14:0),.07],{e:1,r2:[0,0,-a*.7]})}
  A(CY,0xcfefff,.46,.8,.2,[.035,1.6,.035],{e:.3});A(CN,0x66e8ff,.46,1.74,.2,[.12,.3,.12],{e:1.3,no:1});A(CN,0x66e8ff,.46,1.5,.2,[.12,.26,.12],{e:1.3,r2:[Math.PI,0,0],no:1});
  [[-.5,.5,.3],[.55,1.3,-.2],[-.4,1.5,.2]].forEach(([x,y,z])=>A(CN,0xbff3ff,x,y,z,[.06,.2,.06],{e:.9,no:1,r2:[0,0,x]}))}
 if(old&&id==8){L(0xf5f5ff,.9);[-1,1].forEach(s=>A(SP,0xff7ab8,s*.15,.06,.06,[.14,.09,.19]));A(CN,0xffffff,0,.55,0,[.42,.8,.38]);A(CY,0xff7ab8,0,.74,0,[.28,.07,.26],{e:.3});A(SP,0xff4f9a,-.045,.69,.31,[.055,.055,.03],{e:.8,no:1});A(SP,0xff4f9a,.045,.69,.31,[.055,.055,.03],{e:.8,no:1});A(CN,0xff4f9a,0,.63,.31,[.075,.08,.03],{r2:[0,0,Math.PI],e:.8,no:1});
  A(SP,0xffe0cc,0,1.12,0,[.32,.3,.3]);eyes(body,1.13,.26,1.05,0xff4f9a);A(SP,0xff9ad0,0,1.2,-.06,[.35,.3,.34]);A(SP,0xff9ad0,0,1.28,.14,[.3,.12,.18]);[-1,1].forEach(s=>A(SP,0xff9ad0,s*.3,1.05,0,[.1,.2,.1]));
  A(CY,0xffffff,0,1.45,0,[.3,.1,.26]);A(BX,0xff4f6a,0,1.46,.26,[.12,.04,.02],{no:1,e:.4});A(BX,0xff4f6a,0,1.46,.26,[.04,.12,.02],{no:1,e:.4});
  A(BX,0xffffff,0,.72,-.3,[.34,.3,.14]);A(BX,0xff4f6a,0,.72,-.38,[.16,.05,.02],{no:1});A(BX,0xff4f6a,0,.72,-.38,[.05,.16,.02],{no:1});
  A(CY,0xe8f6ff,.34,.6,.4,[.07,.5,.07],{r2:[Math.PI/2,0,0]});A(CY,0xff7ab8,.34,.6,.4,[.05,.3,.05],{r2:[Math.PI/2,0,0],e:1,no:1});A(CN,0xcccccc,.34,.6,.82,[.03,.28,.03],{r2:[Math.PI/2,0,0]});A(SP,0xffe0cc,.3,.64,.1,[.09,.09,.09])}
 if(old&&id==9){L(0x8a93b0,1.2);[-1,1].forEach(s=>A(BX,0x4a5270,s*.17,.07,.06,[.17,.12,.24]));A(SP,0xaab4d0,0,.74,0,[.42,.42,.35]);A(CY,0xffd23f,0,.5,0,[.4,.07,.34],{e:.3});A(SP,0x4ab0ff,0,.76,.3,[.09,.09,.04],{e:1.3,no:1});[-1,1].forEach(s=>{A(SP,0xaab4d0,s*.44,.98,0,[.2,.17,.2]);A(TR,0xffd23f,s*.44,.98,0,[.17,.17,.17],{r2:[Math.PI/2,0,0],e:.3,no:1})});
  A(SP,0xaab4d0,0,1.14,0,[.3,.3,.28]);A(BX,0x1a2038,0,1.14,.26,[.3,.08,.04],{no:1});[-1,1].forEach(s=>A(SP,0x66f0ff,s*.1,1.14,.285,[.05,.025,.02],{e:1.6,no:1}));A(CY,0xffd23f,0,1.4,0,[.06,.1,.3],{e:.3});A(SP,0xe03a3a,0,1.5,-.05,[.1,.14,.3],{e:.3});
  A(BX,0xe8eeff,.5,.95,.32,[.07,.9,.03],{r2:[.35,0,0],e:.3});A(BX,0xffd23f,.5,.55,.2,[.22,.05,.05],{r2:[.35,0,0],e:.3});A(CY,0x3a5bd0,-.46,.72,.14,[.33,.05,.33],{r2:[0,0,Math.PI/2]});A(SP,0xffd23f,-.5,.72,.14,[.09,.09,.09],{e:.8,no:1})}
 if(old&&id==10){L(0x4a5a3a,1.3);A(SP,0x56673f,0,.7,0,[.44,.44,.37]);[-1,1].forEach(s=>A(BX,0xd0a020,0,.72,.3,[.05,.75,.04],{r2:[0,0,s*.75],e:.3}));A(CY,0x333333,0,.48,0,[.4,.07,.34]);
  A(SP,0xd9a066,0,1.12,0,[.3,.28,.27]);A(SP,0x4a2a12,0,.98,.08,[.28,.2,.24]);A(SP,0x4a2a12,0,1.04,.3,[.16,.04,.04]);eyes(body,1.17,.25,.95,0x331100);[-1,1].forEach(s=>A(BX,0x2a1a0a,s*.1,1.25,.27,[.11,.03,.02],{r2:[0,0,s*.35],no:1}));
  A(SP,0x5a6a4a,0,1.34,0,[.34,.2,.32]);A(CY,0x3a4a2a,0,1.27,0,[.35,.04,.33]);
  A(BX,0x333344,.3,.62,.3,[.22,.22,.5]);[[0,.06],[.06,-.04],[-.06,-.04]].forEach(([dx,dy])=>A(CY,0x8a8a9a,.3+dx,.62+dy,.72,[.035,.5,.035],{r2:[Math.PI/2,0,0]}));A(CY,0xd0a020,.5,.62,.2,[.16,.1,.16],{r2:[0,0,Math.PI/2],e:.3});A(SP,0xd9a066,.28,.7,.05,[.1,.1,.1])}
 if(old&&id==11){L(0x2a3a5a,.9);A(CY,0xe8f2ff,0,.62,0,[.3,.34,.27]);A(SP,0x66f0ff,0,.66,.27,[.12,.12,.05],{e:1.6,no:1});A(TR,0x66f0ff,0,.66,.26,[.17,.17,.17],{e:1,no:1});A(CY,0x2a3a5a,0,.42,0,[.28,.07,.25]);
  A(BX,0xe8f2ff,0,1.1,0,[.32,.27,.28]);A(BX,0x0a1530,0,1.1,.27,[.28,.13,.03],{no:1});[-1,1].forEach(s=>{A(SP,0x66f0ff,s*.07,1.1,.3,[.045,.045,.02],{e:1.8,no:1});A(TR,0x9aa8c0,s*.3,1.1,0,[.12,.12,.12],{r2:[0,Math.PI/2,0],no:1});A(CY,0xe8f2ff,s*.38,.7,.1,[.07,.28,.07],{r2:[.5,0,0]});A(SP,0x8ae6ff,s*.4,.62,.28,[.12,.12,.12],{e:1.7,no:1})});
  A(CY,0x9aa8c0,0,1.38,0,[.025,.18,.025]);A(SP,0xffe14a,0,1.52,0,[.07,.07,.07],{e:1.6,no:1});A(TR,0xffe14a,0,1.52,0,[.14,.14,.14],{e:1,r2:[Math.PI/2,0,0],no:1});
  A(BX,0xffe14a,-.05,.72,-.2,[.06,.3,.03],{r2:[0,0,.5],e:1.3,no:1});A(BX,0xffe14a,.03,.6,-.2,[.06,.26,.03],{r2:[0,0,-.5],e:1.3,no:1})}
 if(id==12&&!root.rig){const ph=new T.Mesh(new T.BoxGeometry(.5,1.6,.5),new T.MeshBasicMaterial({visible:false}));ph.position.y=.8;body.add(ph)}
 body.scale.setScalar(((CH[id]||CH[parseInt(id)])||{}).sc||1);
 const rg=new T.Mesh(new T.RingGeometry(.5,.64,28),new T.MeshBasicMaterial({color:team==null?0xffd23f:team?0xff4a4a:0x37a3ff,side:2}));rg.rotation.x=-Math.PI/2;rg.position.y=.03;root.add(rg);const dk=new T.Mesh(new T.CircleGeometry(.62,28),rg.material.clone());dk.material.transparent=true;dk.material.opacity=.28;dk.rotation.x=-Math.PI/2;dk.position.y=.025;root.add(dk);root.rg=rg;root.dk=dk;
 return root}

/* ---------- 状態 ---------- */
let state='home',hT=0,sel=0,pv=null,U=[],B=[],G=[],FX=[],P0,tg=[0,0],cdv=[null,null],cdk=[12,12],tleft=180,gt=4,shake=0,tm=0,jv={x:0,z:0},aim={on:0};
const kb={};
const SPZ={b:SPW.b[0][1],t:SPW.t[0][1]};
const spawn=(t,i)=>{if(SD){const q=SDSP[i%SDSP.length];return{x:q[0],z:q[1]}}const p=(t?SPW.t:SPW.b)[i];return{x:p[0],z:p[1]}};
/* ノックアウト(本家ルール)：復活なし／相手を全滅させたらラウンド勝ち／最大3ラウンドで先に2勝／時間がたつと毒ガスが迫る
   RT=毒ガスが閉じきる秒数 GS=毒ガスが動き出す秒数 BRK=ラウンド終了後の余韻 PRE=次ラウンド開始前の「ラウンドN」表示 */
const KR={RT:90,GS:60,GX:8,GZ:15,BRK:2.8,PRE:1.8,res:[],ph:0,pt:0,t:0,seq:0,lock:false,done:false,gas:0,gw:false,te:0,fs:0};
/* デュエル：ラウンド開始から18秒たつと毒ガスが外側から迫る(本家は2秒で1マス ≒ 0.5マス/秒)。GS=ガス開始 / RT=ガスが真ん中まで来る時間 */
if(DU){KR.GS=18;KR.RT=18+Math.round(Math.max(W,H)/2/.5);KR.GX=W/2;KR.GZ=H/2;KR.BRK=2.4;KR.PRE=1.6}
/* デュエルの状態：u[チーム][出す順番0〜2]=ユニット / act=いま出ているキャラの番号 / sup=ウルトゲージ(%)の持ち越し */
const DUS={u:[[],[]],act:[0,0],sup:[0,0]};
const DULK='gemrush_duel_lu_v1';
let DULU=[0,1,2],duPick=-1;   /* DULU=自分の出す3体(キャラ番号・出る順)。duPick=いま選び直している枠(-1=なし) */

const BB=new T.MeshBasicMaterial({color:0x7ad8ff}),BR=new T.MeshBasicMaterial({color:0xff8a6a}),GM=new T.MeshStandardMaterial({color:0xb25cff,emissive:0x8a2be2,emissiveIntensity:1.1,roughness:.15,metalness:.3,flatShading:true});
/* ---------- スキン（キャラ選択画面の左右の矢印で切り替え） ----------
   スキン一覧は models.js の GSK={キャラID:[{m:モデルID(GODのキー),n:スキン名},…]}（モデルconverter.html の「スキン」で追加・モデル指定）。
   ページ0＝通常モデル、ページ1以降＝GSKの並び順。選んだスキンはキャラごとに localStorage に保存。
   モデル(GOD[m])が未登録のスキンは通常モデルのまま表示する。一覧アイコンは ch{モデルID}.png があればそれ、無ければ3Dから自動生成 */
const SKN=(()=>{try{return typeof GSK=='object'&&GSK?GSK:{}}catch(e){return{}}})(),SKKEY='gemrush_skin_v1';
const skinList=ci=>{const a=SKN[ci];return Array.isArray(a)?a.filter(s=>s&&s.m!=null&&s.m!==''):[]},skinPages=ci=>1+skinList(ci).length;
let SKSEL={};const skinPrune=o=>{const r={};if(o&&typeof o=='object')for(const k in o)if(+k>=0&&+k<CH.length&&skinPages(+k)>1)r[k]=o[k];return r};try{SKSEL=skinPrune(JSON.parse(localStorage.getItem(SKKEY)))}catch(e){}   /* 削除済みキャラ(旧44花帆/45/46)のスキン選択を残さない */
const skinPg=ci=>{const n=skinPages(ci),p=SKSEL[ci]|0;return p>0&&p<n?p:0},saveSK=()=>{try{localStorage.setItem(SKKEY,JSON.stringify(SKSEL))}catch(e){}};
const skinModel=(ci,pg)=>{if(!pg)return ci;const s=skinList(ci)[pg-1];return s&&GOD[s.m]?s.m:ci};
/* BOT専用: スキンがあるキャラは8%で通常と違うランダムなスキンを使う(プレイヤーの選択には影響しない) */
const botSkinMid=ci=>{const a=skinList(ci).filter(x=>GOD[x.m]);return a.length&&Math.random()<.08?a[Math.floor(Math.random()*a.length)].m:ci};
/* ===== マルチ：スキンを相手に伝える =====
   mySkinSm(ci)  ＝自分が今そのキャラで選んでいるスキンのモデルID(通常スキンなら空文字) → ロビーのカードの sm に入れて全員へ
   skinMid(ci,sm)＝届いた sm を確かめて、使うモデルIDを返す。「そのキャラのスキン一覧(GSK)にあり、モデル(GOD)がある」時だけ採用、それ以外は通常モデル(ci)
   skinCardDiff(ci,mid)＝キャラ一覧のカード(＝自分のスキン選択の絵)と違うモデルなら、そのモデルID。VSカットイン・ルームの顔絵を専用に撮る必要があるか */
const mySkinSm=ci=>{const m=skinModel(ci,skinPg(ci));return m===ci?'':String(m)};
const skinMid=(ci,sm)=>{if(sm==null||sm==='')return ci;const s=skinList(ci).find(x=>String(x.m)===String(sm));return s&&Object.prototype.hasOwnProperty.call(GOD,s.m)&&GOD[s.m]?s.m:ci};
const skinCardDiff=(ci,mid)=>mid!==skinModel(ci,skinPg(ci))?mid:null;
let pvId=-1,pvSk=0,vw=0,vwSk=0;
function setPv(i,pg){if(pg==null)pg=skinPg(i);pvId=i;pvSk=pg;if(pv){ps.remove(pv);disposeCharacterRoot(pv)}pv=mk(skinModel(i,pg),null);pv.scale.setScalar(state=='home'?1.8:2.1);pv.position.x=0;ps.add(pv)}
const setSel=i=>{sel=i;$('#hci').textContent=CH[i].ic};
pc.position.set(0,2.4,9.5);pc.lookAt(0,1.1,0);
const pf=new T.Mesh(new T.CylinderGeometry(2,2.2,.2,32),mat(0x5b2bb5,.4));pf.position.set(-3.2,-.1,0);ps.add(pf);setPv(0);setSel(0);if(DU){duLoad();setSel(DULU[0])}
const psh=new T.Mesh(new T.CircleGeometry(1.5,32).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x04245a,transparent:true,opacity:.3,depthWrite:false}));psh.scale.set(1.25,1,.45);psh.position.y=.01;ps.add(psh);
const DBG=ps.background,HBG=(()=>{const c=document.createElement('canvas');c.width=1024;c.height=512;const x=c.getContext('2d'),g=x.createRadialGradient(505,215,10,505,215,640);g.addColorStop(0,'#33b0ff');g.addColorStop(.45,'#1b86f8');g.addColorStop(1,'#0b4fd2');x.fillStyle=g;x.fillRect(0,0,1024,512);
 /* ドクロ柄：絵文字をやめて、背景より少し濃い青の影絵にして控えめに */
 const sk=new Path2D();sk.moveTo(-.3,.46);sk.lineTo(-.3,.3);sk.bezierCurveTo(-.5,.18,-.52,-.12,-.4,-.3);sk.bezierCurveTo(-.3,-.48,.3,-.48,.4,-.3);sk.bezierCurveTo(.52,-.12,.5,.18,.3,.3);sk.lineTo(.3,.46);sk.closePath();
 sk.moveTo(-.05,.04);sk.ellipse(-.17,.04,.12,.13,0,0,7);sk.moveTo(.29,.04);sk.ellipse(.17,.04,.12,.13,0,0,7);
 sk.moveTo(0,.14);sk.lineTo(-.05,.25);sk.lineTo(.05,.25);sk.closePath();
 sk.rect(-.15,.34,.04,.12);sk.rect(-.02,.34,.04,.12);sk.rect(.11,.34,.04,.12);
 let sd=7;const rnd=()=>(sd=sd*16807%2147483647)/2147483647;
 x.fillStyle='rgba(6,48,168,.10)';
 for(let r=0;r<6;r++)for(let q=-1;q<8;q++){const px=q*150+(r%2?75:0)+(rnd()-.5)*30,py=r*105+20+(rnd()-.5)*24,s=62+rnd()*18;x.save();x.translate(px,py);x.rotate((rnd()-.5)*.9);x.scale(s,s*.9);x.fill(sk,'evenodd');x.restore()}
 const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;return t})();
/* ホーム背景：haike1.mp4 をループ再生（canvas を透明にして背面の動画を見せる。動画が無ければ従来の青背景） */
const HV=(()=>{const v=document.getElementById('hv'),o={ok:!!v&&!v.error};const pl=()=>{const q=v.play();if(q&&q.catch)q.catch(()=>{})};
 o.set=on=>{if(!v)return;v.hidden=!on;if(on&&o.ok)pl();else v.pause()};
 if(v){v.addEventListener('error',()=>{o.ok=false;v.hidden=true;v.pause();if(state=='home')ps.background=HBG});['pointerup','touchend','keydown'].forEach(e=>addEventListener(e,()=>{if(o.ok&&state=='home'&&v.paused)pl()}))}
 return o})();
/* マルチのルームから「キャラ変更」でキャラ一覧を開いている間は 1。一覧・詳細の「戻る」「選択」はホームではなくルームへ戻る */
let charPick=0;
function pickChar(){charPick=1;setView('list')}
function duRoomPick(i){duPick=i;charPick=1;setView('list')}   /* デュエルのルーム：自分のi番目の枠のキャラを選び直す */
function duHomePick(i){duPick=i;charPick=2;setView('list')}   /* デュエルのホーム：同じ */
function endPick(){charPick=0;duPick=-1;$('#dtry').style.display=''}
function setView(m){try{wxOff()}catch(e){}if(m!='list'&&m!='select'&&charPick)endPick();state=m;const h=m=='home',d=m=='select';if(charPick)$('#dtry').style.display='none';
 $('#home').hidden=!h;$('#mr').hidden=m!='room';$('#cl').hidden=m!='list';$('#dt').hidden=!d;{const ms=$('#ms');if(ms)ms.hidden=m!='maps'}{const pf=$('#pf');if(pf)pf.hidden=m!='profile'}if(m!='profile'&&window.PFUI)PFUI.close();if(!d)$('#dp').hidden=true;
 if(h&&(pvId!=sel||pvSk!=skinPg(sel)))setPv(sel);
 ps.background=(h&&HV.ok)?null:HBG;HV.set(h);pf.visible=false;psh.visible=h||d;psh.scale.set(1.25,1,.45);if(pv.rg){pv.rg.visible=pv.dk.visible=!d}
 pv.position.x=0;pv.scale.setScalar(h?1.8:2.1);pv.rotation.y=0;pc.position.set(0,2.4,9.5);pc.lookAt(0,h?1.55:1.75,0);
 if(m=='list')openList();if(DU)try{duUi()}catch(e){}if(m=='maps'&&window.MSUI)MSUI.open();if(m=='profile'&&window.PFUI)PFUI.open();if(d){fillDetail();fitDetail()}}
setView('home');

/* ---------- トロフィー / ランク（キャラごと・localStorageに保存） ---------- */
const TKEY='gemrush_trophies_v1';
let TRO=CH.map(()=>0);try{const a=JSON.parse(localStorage.getItem(TKEY));if(Array.isArray(a))TRO=CH.map((_,i)=>Math.max(0,+(a[i===44&&a.length>=47?45:i===45&&a.length>=47?-1:i])||0))}catch(e){}
const saveTR=()=>{try{localStorage.setItem(TKEY,JSON.stringify(TRO))}catch(e){}};
/* ---------- 外枠(index.html)との連携：マップ切替を「再読み込み」ではなく「表示の入れ替え」だけで行う ----------
   ・裏に待機している間(GF.p)は描画・動画・音を止める(最初の数フレームだけ描いてシェーダー等を準備しておく)
   ・手前に出る時(act)：トロフィーを読み直し、選択中のキャラを引き継いでホームを表示、BGM再開 */
const GF={bg:/[?&]bg=1/.test(location.search),p:false,w:6,
act(o){GF.p=false;RZ.small=0;applyRes(true);try{rs()}catch(e){}kick();try{sfxWarm()}catch(e){}try{thumbs()}catch(e){}   /* 裏で縮めていた描画バッファを戻し、ループ・効果音の準備・サムネ生成を再開 */
  try{const a=JSON.parse(localStorage.getItem(TKEY));if(Array.isArray(a))TRO=CH.map((_,i)=>Math.max(0,+(a[i===44&&a.length>=47?45:i===45&&a.length>=47?-1:i])||0))}catch(e){}
  if(o&&typeof o.sel=='number'&&CH[o.sel])setSel(o.sel);
  if(DU){try{duLoad();setSel(DULU[0])}catch(e){}}   /* デュエル：ほかの画面で変えた3体を読み直す */
  try{skinReload()}catch(e){console.error(e)}
  try{if(window.PF)PF.reload()}catch(e){}
  try{setView('home')}catch(e){console.error(e)}
  try{if(o&&o.room&&window.MRUI)MRUI.adopt(o.room)}catch(e){console.error(e)}   /* マルチ：ルームのマップが変わった時は、同じルームのままこの画面へ引き継ぐ */
  try{au();bgm('menu',.6,o&&o.bo)}catch(e){}},   /* o.bo=外枠から教えてもらった「メニューBGMがここまで進んでいる秒数」→続きから流す */
 off(){GF.p=true;GF.w=2;
  try{bgm(null)}catch(e){}
  try{if(AC&&AC.state=='running')AC.suspend()}catch(e){}
  try{setView('home');HV.set(false)}catch(e){}}};
addEventListener('message',e=>{if(window.parent===window||e.source!==window.parent)return;const d=e.data;if(!d||typeof d!='object')return;if(d.gf=='active')GF.act(d);else if(d.gf=='inactive')GF.off()});
if(GF.bg){GF.p=true;GF.w=6;try{HV.set(false)}catch(e){}}

const rkTh=r=>r<=5?(r-1)*10:40+(r-5)*20,rkOf=t=>{let r=1;while(r<35&&t>=rkTh(r+1))r++;return r};   /* ランクrに必要なトロフィー数 */
const rkCol=r=>r<5?'#8793b0':r<10?'#9aa8d8':r<15?'#b87333':r<20?'#c0c8d4':'#e6b325';   /* ランク10=銅 / 15=銀 / 20=金(質感は style.css の .rk-cu/.rk-ag/.rk-au) */
const rkTier=r=>r>=20?'au':r>=15?'ag':r>=10?'cu':'';
const rkCode=ci=>{const r=rkOf(TRO[ci]||0);return r>=20?3:r>=15?2:r>=10?1:0};   /* マルチ同期用: 0=なし / 1=銅(ランク10) / 2=銀(15) / 3=金(20) */
function rkApply(el,r){if(!el)return;el.style.setProperty('--c',rkCol(r));el.classList.remove('rk-cu','rk-ag','rk-au');const t=rkTier(r);if(t)el.classList.add('rk-'+t)}
const rkInfo=t=>{const r=rkOf(t),a=rkTh(r),b=r>=35?null:rkTh(r+1);return{r,max:b,p:b?Math.min(100,Math.round(t/b*100)):100}};
function trophyResult(w){const id=(DU&&DUS.u[0][0]?DUS.u[0][0]:P0).c.id,o=TRO[id],d=w==0?8:w==1?-3:0,n=Math.max(0,o+d);TRO[id]=n;saveTR();return{o,n,d:n-o,r0:rkOf(o),r1:rkOf(n)}}   /* 勝ち+8 / 負け-3 / 引き分け0 */

/* ---------- タップ（pointerupで即反応。直後のclickは重複しないよう無視） ---------- */
let TAPT=0;
function tap(el,fn){let d=null;
 el.addEventListener('pointerdown',e=>{d={x:e.clientX,y:e.clientY}});
 el.addEventListener('pointerup',e=>{if(!d)return;const m=Math.hypot(e.clientX-d.x,e.clientY-d.y);d=null;if(m<16){TAPT=performance.now();fn(e)}});
 el.addEventListener('pointercancel',()=>{d=null});
 el.addEventListener('click',e=>{if(performance.now()-TAPT<700)return;TAPT=performance.now();fn(e)})}

/* ---------- キャラ一覧 / 詳細 ---------- */
const UT=[3,3,2,4,2,3,3,4,5,4,3,3,3,4,3,3,4,3]; /* 有用性(1〜5)：手動設定。攻撃性・防衛性はキャラのデータから自動計算 */
const dpsOf=c=>{const a=c.a;if(a.frog)return(a.d+a.td)*.8/c.rl;if(a.tent)return c.s.d*2/c.rl;if(a.en)return a.d/a.gap*.5;if(a.yoyo)return a.d/(c.rl+(a.cy||1.4));return a.d*(a.n||a.sh||1)/c.rl*(a.pierce?1.1:1)},DPSMAX=Math.max(...CH.filter(c=>!c.a.gspin&&!c.a.snow&&!c.a.tent).map(dpsOf)),HPMAX=Math.max(...CH.map(c=>c.hp/(1-(c.dr||0))));
const rate=c=>[Math.max(1,Math.min(5,dpsOf(c)/DPSMAX*5)),Math.max(1,Math.min(5,c.hp/(1-(c.dr||0))/HPMAX*5)),UT[c.id]||3];
const CI=[],THU={},NEED={},THB=new T.Color(0x9fd8f7);
function refreshCards(){CI.forEach((d,i)=>{const t=TRO[i],k=rkInfo(t),ch=d.querySelector('.ch'),rk=d.querySelector('.rk');ch.innerHTML='<i class="tri"></i> '+t;ch.style.setProperty('--hp',k.p+'%');rkApply(rk,k.r);rk.querySelector('b').textContent=k.r})}
/* 一覧の表示順だけ入れ替える(ID・保存データ・CH配列は変えない)。
   エルドメキア(42)はエルゼ(0)の次、アグレア(40)はアルタオーロ(7)の前、エクリア(32)はカシオペア(15)の前。
   それ以外は従来の並び(カザリリュウ28がアカリリュウ3の次、ラ・ゼロ14とカシオペア15は逆)を維持 */
const LORDER=[0,42,1,2,3,28,4,5,6,40,7,8,9,10,11,12,13,32,15,14,16,17,18,19,20,21,22,23,24,25,26,27,29,30,31,33,34,35,36,37,38,39,41,43,44,45],LORD=i=>{const k=LORDER.indexOf(i);return k<0?LORDER.length+i:k};
const cardSrc=i=>{const s=skinList(i)[skinPg(i)-1];return 'ch'+(s?s.m:CH[i].id)+'.png'};
function refreshCardSkin(i){const d=CI[i];if(!d)return;const im=d.querySelector('img'),cp=d.querySelector('.cp');cp.classList.remove('im');NEED[i]=0;THU[i]=0;im.src=cardSrc(i)}
function skinReload(){let o={};try{o=JSON.parse(localStorage.getItem(SKKEY))||{}}catch(e){}const old=SKSEL;SKSEL=skinPrune(o);CI.forEach((_,i)=>{if((old[i]|0)!=(SKSEL[i]|0))refreshCardSkin(i)})}
function buildList(){const g=$('#cg');$('#clc').textContent=CH.length+'/'+CH.length;
 try{$('#cl').style.backgroundImage='url('+HBG.image.toDataURL('image/jpeg',.8)+')'}catch(e){}
 CH.forEach((c,i)=>{const d=document.createElement('div');d.className='cd';d.style.order=LORD(i);
  d.innerHTML=`<div class="ch tx"></div><div class="rk"><i><small>ランク</small><b></b></i></div><div class="cp"><span>${c.ic}</span><img alt=""><canvas></canvas></div><div class="cn tx">${c.n}<small>${c.role}</small></div><div class="sl" hidden>選択中</div>`;
  CI[i]=d;{const im=d.querySelector('img'),cp=d.querySelector('.cp');im.onload=()=>{cp.classList.add('im');if(window.PFUI)PFUI.refresh()};im.onerror=()=>{NEED[i]=1;THU[i]=0;thumbs()};im.src=cardSrc(i)}   /* 一覧アイコン：chX.png（X=キャラID）。無ければ3Dから自動生成 */
  d.onclick=()=>{if(performance.now()-TAPT<700)return;TAPT=performance.now();sfx('cli',.9);openDetail(i)};g.append(d)});
 refreshCards();
 /* タップ＝pointerupで即オープン／ドラッグでスクロール（画面回転モードでも動くよう自前処理） */
 let dr=null,vy=0,raf=0;
 g.addEventListener('pointerdown',e=>{const y=gp(e).y;dr={y,s:g.scrollTop,m:0,l:y,c:e.target.closest('.cd')};vy=0;cancelAnimationFrame(raf)});
 addEventListener('pointermove',e=>{if(!dr)return;const y=gp(e).y;if(Math.abs(y-dr.y)>10)dr.m=1;if(dr.m){g.scrollTop=dr.s-(y-dr.y);vy=y-dr.l;dr.l=y}});
 addEventListener('pointerup',()=>{if(!dr)return;const d=dr;dr=null;TAPT=performance.now();
  if(d.m){const f=()=>{if(Math.abs(vy)<.4)return;g.scrollTop-=vy;vy*=.94;raf=requestAnimationFrame(f)};f()}
  else if(d.c){sfx('cli',.9);openDetail(CI.indexOf(d.c))}});
 addEventListener('pointercancel',()=>{dr=null})}
/* 3Dモデルから上半身のサムネイルを撮ってカードに描く（テクスチャ未読込のモデルは後で再挑戦） */
function makeThumb(i){
 if(state!='home'&&state!='list'&&state!='select'&&state!='room'&&state!='profile')return false;
 if(RZ.small)return false;   /* 縮小中の描画バッファでは撮れない */
 const root=mk(skinModel(i,skinPg(i)),null);root.rotation.y=.3;ps.add(root);
 const ob=ps.background,vs=[pv.visible,pf.visible,psh.visible];let ok=false;
 try{
  if(!root.rig||root.rig.m.tex.image){
   if(root.rig)GO.tick(root.rig,null,0);
   const bb=new T.Box3().setFromObject(root),hg=bb.max.y-bb.min.y,hf=hg*.58,cy=bb.max.y+hg*.06-hf/2,src=R.domElement,H=src.height,Wc=Math.min(src.width,Math.round(H*1.75)),ar=Wc/H;
   const tc=new T.PerspectiveCamera(30,src.width/src.height,.1,60),dist=hf/2/Math.tan(15*Math.PI/180),cx=(.5-.36)*ar*hf;
   tc.position.set(cx,cy,dist);tc.lookAt(cx,cy,0);
   pv.visible=pf.visible=psh.visible=false;ps.background=THB;R.render(ps,tc);
   const cv=CI[i].querySelector('canvas');cv.width=360;cv.height=Math.round(360/ar);
   cv.getContext('2d').drawImage(src,(src.width-Wc)/2,0,Wc,H,0,0,cv.width,cv.height);
   CI[i].querySelector('.cp').classList.add('ld');ok=true}
 }catch(e){console.error(e)}
 pv.visible=vs[0];pf.visible=vs[1];psh.visible=vs[2];ps.background=ob;ps.remove(root);disposeCharacterRoot(root);return ok}
/* マルチ：相手が選んでいるスキンの顔絵を、モデルIDごとに1枚だけ撮ってためる(ルームで撮る。試合が始まってからは撮れないので、ルームにいる間に用意する)。
   makeThumb と同じ撮り方で、カードではなく SKTH[モデルID].cv(canvas)に描く */
const SKTH={};
function makeSkinThumb(mid){
 if(state!='home'&&state!='list'&&state!='select'&&state!='room'&&state!='profile')return false;
 if(RZ.small)return false;
 const root=mk(mid,null);root.rotation.y=.3;ps.add(root);
 const ob=ps.background,vs=[pv&&pv.visible,pf&&pf.visible,psh&&psh.visible];let ok=false;
 try{
  if(!root.rig||root.rig.m.tex.image){
   if(root.rig)GO.tick(root.rig,null,0);
   const bb=new T.Box3().setFromObject(root),hg=bb.max.y-bb.min.y,hf=hg*.58,cy=bb.max.y+hg*.06-hf/2,src=R.domElement,H=src.height,Wc=Math.min(src.width,Math.round(H*1.75)),ar=Wc/H;
   const tc=new T.PerspectiveCamera(30,src.width/src.height,.1,60),dist=hf/2/Math.tan(15*Math.PI/180),cx=(.5-.36)*ar*hf;
   tc.position.set(cx,cy,dist);tc.lookAt(cx,cy,0);
   if(pv)pv.visible=false;if(pf)pf.visible=false;if(psh)psh.visible=false;ps.background=THB;R.render(ps,tc);
   const cv=document.createElement('canvas');cv.width=360;cv.height=Math.round(360/ar);
   cv.getContext('2d').drawImage(src,(src.width-Wc)/2,0,Wc,H,0,0,cv.width,cv.height);
   SKTH[mid]={cv};ok=true}
 }catch(e){console.error(e)}
 if(pv)pv.visible=vs[0];if(pf)pf.visible=vs[1];if(psh)psh.visible=vs[2];ps.background=ob;ps.remove(root);disposeCharacterRoot(root);return ok}
/* 顔絵がまだ無ければ撮るよう頼む(テクスチャの読み込み待ちなどで撮れない時は、少し待って何度かやり直す) */
function skinThumbReq(mid){
 if(mid==null)return;const e=SKTH[mid]||(SKTH[mid]={cv:null,n:0,t:0});if(e.cv||e.t||e.n>40)return;
 e.t=setTimeout(()=>{e.t=0;e.n++;let ok=false;try{ok=makeSkinThumb(mid)}catch(x){console.error(x)}if(ok){if(window.MRUI)try{MRUI.refresh()}catch(x){}if(window.PFUI)try{PFUI.refresh()}catch(x){}}else skinThumbReq(mid)},e.n?400:30)}
/* 1回に2体ずつ少しずつ生成（タップ操作を妨げない） */
let thT=0,thN=0;
function thumbs(){clearTimeout(thT);if(RZ.small){thT=setTimeout(thumbs,1500);return}   /* 裏のフレームでは手前に出てから生成(回数を消費しない) */
 if(thN++>300)return;let n=0,got=0,miss=0;
 for(let i=0;i<CH.length;i++){if(THU[i]||!NEED[i])continue;if(n>=2){miss++;continue}n++;if(makeThumb(i)){THU[i]=1;got++;if(window.MRUI)MRUI.refresh();if(window.PFUI)PFUI.refresh()}else miss++}
 if(miss)thT=setTimeout(thumbs,got?40:250)}
function openList(){CI.forEach((e,j)=>{const on=DU?DULU.includes(j):j==sel;e.classList.toggle('on',on);e.querySelector('.sl').hidden=!on});refreshCards();$('#cg').scrollTop=0;thumbs()}
function openDetail(i){vw=i;vwSk=skinPg(i);setPv(i,vwSk);setView('select')}
function fillDetail(){const c=CH[vw],r=rate(c),t=TRO[vw],k=rkInfo(t);
 $('#dn').textContent=c.n;$('#dr span').textContent=c.role;fitName();$('#dd').textContent=fillTpl(c.da,c);$('#dsn').textContent=c.su;
 rkApply($('#dk .rk'),k.r);$('#dk .rk b').textContent=k.r;$('#dkt').innerHTML='<i class="tri"></i> '+t+(k.max?'/'+k.max:'');$('#dk .trb').style.setProperty('--hp',k.p+'%');
 [['a',r[0]],['d',r[1]],['u',r[2]]].forEach(([k,v])=>{$('#sr'+k+' .sb').innerHTML=[0,1,2,3,4].map(j=>`<i><u style="width:${Math.round(Math.max(0,Math.min(1,v-j))*100)}%"></u></i>`).join('')});
 $('#dpb').innerHTML=statusHTML(c);skinUI()}
/* ---------- キャラクターステータス画面 ---------- */
/* 移動速度の段階分けは editor.html の TS.sp.cls と同じ境目(sp＝マス/秒のまま判定) */
const spdL=v=>v<2.175?'超低速':v<2.425?'低速':v<2.585?'普通':v<2.76?'高速':'超高速',rngL=v=>v<=4.8?'短距離':v<=7.6?'中距離':v<=9?'長距離':'超長距離',rldL=v=>v<=1.3?'超高速':v<=1.45?'高速':v<=1.95?'普通':v<=2.3?'低速':'超低速';
/* 表示用：fmt=小数の丸め / rngN・rldN=「段階＋数値」 / fillTpl=説明文の {a.d} {s.t} {tf.heal%} を“いまの数値”に置き換える。
   ★ステータス画面と説明文は、ここでゲーム中と同じ値(c.a / c.s / c.tf…)から毎回つくる。数字を手書きしないこと
   （以前はセイリュウ等だけ stA/stS に数字を手書きしていたため、攻撃力を変えても表示が変わらなかった） */
const fmt=v=>typeof v==='number'?Math.round(v*100)/100:v,rngT=v=>v<4.25?'とても短い':v<5.5?'短い':v<6.5?'普通':v<8?'長い':'とても長い',rngN=v=>rngT(v)+' '+fmt(v)+'マス',   /* 段階はエディター(editor.html)の射程5段階と同じ */rldN=v=>rldL(v)+' '+fmt(v)+'秒';
const fillTpl=(t,c)=>String(t==null?'':t).replace(/\{([\w.]+)(%?)\}/g,(m,p,pc)=>{let v=c;for(const k of p.split('.'))v=v==null?v:v[k];return typeof v!=='number'?m:pc?Math.round(v*100)+'%':fmt(v)});
const BURST=(()=>{const R=[1,.42,.74,.42,.95,.42,.68,.42,1,.42,.74,.42,.9,.42];return R.map((r,i)=>{const a=-Math.PI/2+i/R.length*Math.PI*2;return(12+Math.cos(a)*r*10.5).toFixed(1)+','+(12.6+Math.sin(a)*r*10.5).toFixed(1)}).join(' ')})();
const BIC={g:'<path d="M12 21.2C5 16.2 2.2 12.8 2.2 9.2a4.9 4.9 0 0 1 9.8-1.6 4.9 4.9 0 0 1 9.8 1.6c0 3.6-2.8 7-9.8 12z" fill="#fff"/>',b:`<polygon points="${BURST}" fill="#fff" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>`};
const BDG=(k,ic,c1,c2)=>`<svg class="kv" viewBox="0 0 110 100"><defs><linearGradient id="bg${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><polygon points="2,14 96,10 84,98 1,100" fill="#06143c"/><polygon points="10,5 106,1 92,88 8,92" fill="url(#bg${k})"/><polyline points="12,7 104,3" stroke="#fff" stroke-opacity=".5" stroke-width="3" fill="none"/><g transform="translate(19,13) scale(2.7)">${BIC[ic]}</g></svg>`;
const stBox=(l,v)=>`<div class="ks"><small>${l}</small><b>${v}</b></div>`;
function atkStats(c){if(c.stA)return c.stA;   /* stA は「特別に文字で上書きしたい時だけ」。通常は書かない(書くと数値と食い違う) */
 const a=c.a,n=a.n||a.sh||1;
  if(a.fnxA)return[['中心のダメージ',a.d],['側面のダメージ',a.d2],['射程',rngL(a.rng)],['リロード速度',rldL(c.rl)]];   /* フィンクス：本家の画面と同じ(弾の速さ・弾数・DPSは出さない) */
  if(a.ray)return[['ダメージ',a.d],['ダメージ',a.d1],['最大刻印ダメージ',a.dm],['射程',rngL(a.rng)],['リロード速度',rldL(c.rl)]];   /* レイ：本家の画面と同じ(弾の速さ・弾数・DPSは出さない) */
  if(a.frog)return[['避雷針ダメージ',a.d],['三角形の範囲ダメージ',a.td],['三角形の縁ダメージ',a.te],['射程',rngL(a.rng)]];   /* サンダーフロッグ：本家の画面と同じ4項目(弾の速さ・弾数・DPSは出さない) */
  if(a.xshot)return[['ダメージ',a.n+' x '+a.d],['射程',rngL(a.rng)],['リロード速度',rldL(c.rl)]];   /* クロノア：到達点で両方当てるのが本命 */
  if(a.tent)return[['ダメージ','なし'],['射程',rngL(a.rng)],['リロード速度',rldL(c.rl)],['触手の最大数',a.max+'本']];   /* サイクス：触手を生やすだけ(ダメージは必殺技) */
  if(a.snow)return[['ダメージ',a.n+' x '+a.d],['射程',rngL(a.rng)],['リロード速度',rldL(c.rl)]];   /* ゲイル：本家の画面にあるDPS・弾数・弾の速さは出さず、他キャラと同じ3項目 */
  if(a.gspin)return[['ダメージ',a.d],['射程',rngL(a.rng)],['リロード速度',rldL(c.rl)]];   /* ジジ：本家の画面にある「移動速度上昇」やDPSなどは出さず、他キャラと同じ3項目 */
  if(a.bin)return[['爆弾ダメージ',a.bn+' × '+a.bd],['打撃ダメージ',a.d],['射程',rngL(a.rng)],['リロード速度',rldL(c.rl)],['弾数',a.am||3]];if(a.melt)return[['毎秒ダメージ',a.dps],['射程',rngT(a.rng)],['リロード速度',rldL(c.rl)],['毎秒の回復量',a.hps]];   /* ベリー：本家の表示に合わせて4項目・数字(6.33マス/2.4秒など)なし */
 if(c.tf)return[['弾丸ごとのダメージ',a.d],['射程',rngN(a.rng)],['リロード速度',rldN(c.rl)],['弾数',a.am||3],['DPS',Math.round(a.d/c.rl)]];   /* 変身キャラ(セイリュウ) */
  if(a.orb)return[['ダメージ',a.d],['射程',rngL(a.rng)],['リロード速度',rldL(c.rl)]];   /* オービット(コスモ)：3発合計ではなく基本ダメージ */
  if(a.cres)return[['ダメージ',a.d],['回る刃のダメージ',a.bd],['射程',rngL(a.rng)],['リロード速度',rldL(c.rl)]];   /* セレーネ：投げる刃と回る刃 */
 if(a.yoyo)return[['ダメージ',a.d],['射程',rngL(a.rng)],['リロード速度',rldL(fmt(c.rl+a.rng/a.v+a.rng/(a.vb||a.v*1.25)))]];   /* ヨーヨー(チャーリー)：戻るまで次を投げられないので リロード＋往復時間 */
 return[['ダメージ',a.spin?`${a.d}～${a.edge}`:a.en?`${a.d} x 連続`:n>1?`${n} x ${a.d}`:`${a.d}`],['射程',rngL(a.rng)],['リロード速度',rldL(c.rl)]]}
function supStats(c){if(c.stS)return c.stS;const s=c.s,n=s.n||s.sh||1,o=[];
  if(s.ntSup)return[['破片ダメージ',s.ntPd],['リングの持続',s.t+'秒'],['射程',rngL(s.rng)]];
  if(s.rew)return[['エリアの持続',s.t+'秒']];   /* クロノア：巻き戻し(HPは記録した状態そのままに戻る) */
  if(s.hook)return[['ダメージ',s.d],['叩きつけ',s.slam],['射程',rngL(s.rng)]];   /* アンカー：1人に当たるのはフック1本＋叩きつけ */
  if(s.fnx)return[['弾のダメージ(自分)','+'+Math.round(s.fd*100)+'%'],['弾の速度(味方)','+'+Math.round(s.fa*100)+'%'],['弾の速度(敵)','-'+Math.round(s.fe*100)+'%'],['効果時間',s.t+'秒'],['射程',rngL(s.rng)]];   /* フィンクス */
  if(s.endg)return[['ダメージ',s.d],['ダメージ',s.d1],['最大刻印ダメージ',s.dm],['射程',rngL(s.rng)]];   /* レイ */
  if(s.stake)return[['電撃ダメージ',s.d],['爆発ダメージ',s.xd],['杭の数',s.n+'本'],['射程',rngL(s.rng)]];   /* サンダーフロッグ */
  if(s.tentAct)return[['ダメージ',s.d],['連続ヒット追加','+'+s.cmb],['範囲',s.ar+'マス'],['起動の間隔',s.gap+'秒']];   /* サイクス */
  if(s.wave)return[['ダメージ',s.d],['射程',rngL(s.rng)]];   /* ゲイル：他キャラと同じ2項目(弾の速さ・チャージ数は出さない) */
  if(s.cresSup)return[['ダッシュダメージ',s.d],['刃のダメージ',s.bd],['射程',rngL(s.rng)]];   /* セレーネ：ダッシュ本体と広がった刃 */
  if(s.phase)return[['効果時間',s.t+'秒']];   /* スペクタ */
  if(s.magSup)return[['ダメージ',s.d],['磁石になる時間',s.mgt+'秒'],['射程',rngL(s.rng)]];   /* マグナ：1人に当たるのは1発だけ */
  if(s.windSup)return[['移動速度','+'+Math.round(s.ws*100)+'%'],['効果時間',s.t+'秒']];   /* ツムジ */
  if(s.bats)return[['ダメージ',s.d],['ダメージ回復',Math.round(s.drain*100)+'%'],['射程',rngL(s.rng)]];   /* モーティス */
  if(s.shsum)return[['影のダメージ',Math.round(s.sdm*100)+'%'],['影の体力',Math.round(s.shp*100)+'%'],['射程',rngL(s.rng)]];if(s.surge)return[['ダメージ',s.d],['射程',rngL(s.rng)],['必殺技チャージに必要なヒット数',c.sch]];   /* サージ */
  if(s.roll)return[['ダメージ / 回復',s.d],['射程',rngL(s.rng)],['毎秒ダメージ',s.dps],['毎秒の回復量',s.hps]];   /* ベリー：本家の表示に合わせて4項目・数字なし */
 if(c.tf){const k=c.tf;o.push(['ダッシュダメージ',s.d],['剣ダメージ',k.d]);   /* 変身キャラ(セイリュウ) */
  if(k.heal)o.push(['ダメージ回復',Math.round(k.heal*100)+'%']);
  o.push(['効果時間',fmt(k.t)+'秒']);
  if(k.spd&&k.spd!==1)o.push(['移動速度',(k.spd>1?'+':'')+Math.round((k.spd-1)*100)+'%']);
  o.push(['射程',rngN(s.rng)],['必殺技チャージに必要なヒット数',c.sch]);return o}
 if(s.scrappy)return[['タレットのHP',s.thp],['タレットのダメージ',s.td],['攻撃範囲',rngL(s.tr)],['設置範囲',rngL(s.rng)]];   /* ジェシー：DPSや弾の速さは出さない */
  if(s.cocoon)return[['マユのHP',s.chp],['射程',rngL(s.rng)]];   /* マユ(チャーリー) */
 if(s.d)o.push(['ダメージ',s.can?`${s.d} /秒`:s.oil?`${s.d} x 継続`:s.tur?`${s.d} x 連射`:n>1?`${n} x ${s.d}`:`${s.d}`]);
 o.push(['射程',rngL(s.rng)]);
 if(s.chain)o.push(['連鎖数',s.chain+'体']);
 if(s.mine)o.push(['設置数',s.mine+'個']);if(s.hits)o.push(['チャージヒット数',s.hits+'ヒット']);
 const t=s.t||s.fz||s.rv;if(t)o.push(['効果時間',t+'秒']);
 if(s.h>0)o.push(['回復量',s.h]);
 return o.slice(0,4)}

function statusHTML(c){
 const card=(k,lb,nm,ds,st,bd)=>`<div class="kc k${k.toUpperCase()}">${bd}<div class="kh"><small>${lb}</small><b>${nm}</b></div><div class="kd">${ds}</div><div class="kg">${st.map(x=>stBox(...x)).join('')}</div></div>`;
 return `<div class="kr"><div class="kc kT">${BDG('g','g','#37e24c','#0fa524')}<div class="kg">${stBox('HP',c.hp)}${stBox('移動速度',spdL(c.sp))}</div></div></div>`+
  `<div class="kr kw">${card('a','通常攻撃',c.an||'通常攻撃',fillTpl(c.da,c),atkStats(c),BDG('p','b','#ff5f8c','#e0295b'))}${card('s','必殺技',c.su,fillTpl(c.ds,c),supStats(c),BDG('y','b','#ffd53d','#f0a600'))}</div>`+
  (c.pa?`<div class="kn">特性：${c.pa}</div>`:'')}

/* 名前が左パネルからはみ出す時だけ、文字を縮めて収める */
function fitName(){const n=$('#dn'),l=$('#dl');if(!n||!l)return;n.style.fontSize='';
 const ml=parseFloat(getComputedStyle(n).marginLeft)||0,av=l.offsetWidth-ml-4;
 if(av>20&&n.offsetWidth>av)n.style.fontSize=(parseFloat(getComputedStyle(n).fontSize)*av/n.offsetWidth)+'px'
 const sb=$('#dsn');if(sb){sb.style.fontSize='';if(sb.clientWidth>20&&sb.scrollWidth>sb.clientWidth)sb.style.fontSize=(parseFloat(getComputedStyle(sb).fontSize)*sb.clientWidth/sb.scrollWidth)+'px'}}   /* 必殺技名も1行に収める */
/* モデルの実際の頂点から範囲を測る（Box3.setFromObjectは回転した腕・爪の箱ごと測って横幅を大きく見積もり、キャラが小さくなっていた）。リング・影は除外 */
function bodyBox(root){root.updateMatrixWorld(true);const b=new T.Box3(),v=new T.Vector3();
 root.traverse(o=>{if(!o.isMesh||o.isSkinnedMesh||o===root.rg||o===root.dk||(!o.visible&&!(o.userData&&o.userData.px))||!o.geometry)return;const p=o.geometry.attributes.position;if(!p)return;
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);b.expandByPoint(v)}});
 return b.isEmpty()?new T.Box3(new T.Vector3(-.5,0,-.5),new T.Vector3(.5,1.7,.5)):b}
/* 詳細画面(本家風)：キャラは「画面の上から約20%〜足元が約90%」で左右パネルの間の中央・下寄りに置き、足元に小さな影を敷く */
function fitDetail(){
 if(state!='select'||!pv)return;
 try{fitDetail2()}catch(e){console.error(e);try{pv.scale.setScalar(1.9);pv.position.set(0,0,0);pc.position.set(0,2.4,9.5);pc.lookAt(0,1.2,0)}catch(_){}}}
function fitDetail2(){
 fitName();
 const D=9.5,TOP=.60,BOT=skinPages(pvId)>1?-.70:-.80,vh=2*D*Math.tan(17.5*Math.PI/180),vw2=vh*pc.aspect;
 const dt=$('#dt'),dl=$('#dl'),dr=$('#drt'),AWd=Math.max(1,dt.offsetWidth),lE=dl.offsetLeft+dl.offsetWidth,rS=dr.offsetLeft;skinPos(lE,rS);   /* 左パネルの右端〜右パネルの左端＝キャラを置ける幅 */
 const free=Math.max(.3,Math.min(.55,(rS-lE)/AWd)),xc=Math.max(-.2,Math.min(.2,((lE+rS)/2/AWd)*2-1));
 pv.rotation.y=0;pv.scale.setScalar(1);pv.position.set(0,0,0);if(pv.rig)GO.tick(pv.rig,null,0);pv.updateMatrixWorld(true);
 const bb=bodyBox(pv),y0=Math.min(0,bb.min.y),dvh=(CH[pvId]||{}).dvh,h0=Math.max(.1,dvh||(bb.max.y-y0)),   /* CH の dvh があれば、実際の高さの代わりにその高さを基準に大きさを決める(平べったいキャラが巨大化するのを防ぐ) */w0=Math.max(.1,bb.max.x-bb.min.x),smax=vw2*free*.96/w0,v=new T.Vector3(),cx=-xc*vw2/2,pr=y=>v.set(0,y,0).project(pc).y;
 let s=Math.min(1.9,smax),ty=y0*s+h0*s/2;
 for(let k=0;k<10;k++){
  pc.position.set(cx,ty+.7,D);pc.lookAt(cx,ty,0);pc.updateMatrixWorld(true);
  const yt=pr((y0+h0)*s),yb=pr(y0*s);
  s=Math.min(s*(TOP-BOT)/Math.max(.05,yt-yb),smax);
  ty+=(yb-BOT)*vh/2}   /* 足元を常に BOT(約90%) に固定。横幅の制限で小さくなる時も、足元は下のまま */
 pv.scale.setScalar(s);pv.position.set(0,0,0);pc.position.set(cx,ty+.7,D);pc.lookAt(cx,ty,0);pc.updateMatrixWorld(true);
 /* 足元の影：キャラの大きさに合わせる（本家は足元に小さな楕円） */
 const rad=Math.max(.5,h0*s*.25);psh.position.set(0,.01,0);psh.scale.set(rad/1.5,1,rad/1.5*.55)}
addEventListener('resize',()=>{if(state=='select')fitDetail()});
tap($('#clb'),()=>{sfx('clib',.9);setView(charPick==1?'room':'home')});tap($('#clh'),()=>{sfx('clib',.9);setView(charPick==1?'room':'home')});
tap($('#dtb'),()=>{sfx('clib',.9);setView('list')});tap($('#dth'),()=>{sfx('clib',.9);setView(charPick==1?'room':'home')});
tap($('#dsel'),()=>{sfx('cli',.9);setSel(vw);pickSkin(vw,vwSk);if(DU){duSet(duPick>=0?duPick:0,vw);setSel(DULU[0])}if(charPick==1){try{MRUI.setChar(vw)}catch(e){console.error(e)}setView('room')}else setView('home')});
tap($('#dtry'),()=>{setSel(vw);pickSkin(vw,vwSk);sfx('ma',1);bgm(null);startGame()});
tap($('#di'),()=>{sfx('cli',.9);$('#dp').hidden=false});tap($('#dx'),()=>{$('#dp').hidden=true});tap($('#dp'),e=>{if(e.target==$('#dp'))$('#dp').hidden=true});
/* ---- 詳細画面のスキン切替：キャラの左右の矢印・下のドット・スキン名（スキンが2ページ以上あるキャラだけ表示） ---- */
$('#dt').insertAdjacentHTML('beforeend','<div id="dsk" hidden><button class="dsa l" id="dska" aria-label="前のスキン"><svg viewBox="0 0 24 40"><path d="M19 3 5 20l14 17"/></svg></button><button class="dsa r" id="dskb" aria-label="次のスキン"><svg viewBox="0 0 24 40"><path d="M5 3l14 17L5 37"/></svg></button><b id="dsm" class="tx"></b><div id="dsd"></div></div>');
function skinPos(l,r){const k=$('#dsk');if(k){k.style.left=l+'px';k.style.width=Math.max(0,r-l)+'px'}}
function skinUI(){const k=$('#dsk');if(!k)return;const n=skinPages(vw);k.hidden=n<2;if(n<2)return;
 $('#dsd').innerHTML=Array.from({length:n},(_,j)=>'<i'+(j==vwSk?' class="on"':'')+'></i>').join('');
 const s=vwSk?skinList(vw)[vwSk-1]:null;$('#dsm').innerHTML=(s?(s.n||'スキン'+vwSk):'通常スキン').replace(/[<&]/g,c=>c=='<'?'&lt;':'&amp;')+(sel==vw&&skinPg(vw)==vwSk?'<em>選択中</em>':'')}
function skinGo(d){const n=skinPages(vw);if(n<2||state!='select')return;sfx('cli',.9);vwSk=(vwSk+d+n)%n;setPv(vw,vwSk);if(pv.rg)pv.rg.visible=pv.dk.visible=false;pv.rotation.y=0;fitDetail();skinUI()}
function pickSkin(ci,pg){if(skinPg(ci)==pg)return;if(pg)SKSEL[ci]=pg;else delete SKSEL[ci];saveSK();refreshCardSkin(ci)}
tap($('#dska'),()=>skinGo(-1));tap($('#dskb'),()=>skinGo(1));
addEventListener('keydown',e=>{if(state!='select'||!$('#dp').hidden)return;if(e.key=='ArrowLeft')skinGo(-1);else if(e.key=='ArrowRight')skinGo(1)});
buildList();setTimeout(thumbs,900);

/* ---- 復活バリア(本家風の白い泡)：復活してから2.5秒、ダメージも状態異常も受けない。復活直後はリロード1発分が溜まった状態 ---- */
const RSH_T=2.5;
function rsMat(){return new T.ShaderMaterial({uniforms:{o:{value:1}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
 vertexShader:`varying vec3 vN;varying vec3 vV;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
 fragmentShader:`uniform float o;varying vec3 vN;varying vec3 vV;void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.);vec3 c=mix(vec3(.72,.86,1.),vec3(1.),f);gl_FragColor=vec4(c*(.2+f*.9)*o,(.16+f*.7)*o);}`})}
function rsUpd(u,dt){const m=u.rsm;if(!m)return;
 if(u.rsh>0){u.rsh-=dt;if(u.rsh<=0){u.rsh=0;fx(u.x,1,u.z,0xffffff,10)}}
 const on=u.rsh>0,bl=on&&u.rsh<.8&&Math.sin(u.rsh*30)<0,v=on&&!bl;   /* 消える直前は点滅 */
 if(m.visible!==v)m.visible=v;
 if(on){m.scale.setScalar(1.3*(u.c.sc||1)*(1+.035*Math.sin(tm*9)));m.material.uniforms.o.value=Math.min(1,(RSH_T-u.rsh)*6)}}
function mkUnit(ci,team,i,isP,mid){const c=CH[ci],md=mid==null?(isP?skinModel(ci,skinPg(ci)):ci):mid,r=mk(md,team);const s=spawn(team,i);r.position.set(s.x,0,s.z);gs.add(r);if(isP)[r.rg,r.dk].forEach(m=>{m.material.color.setHex(0x4cff7a);m.scale.setScalar(1.2)});
 const hb=new T.Group(),pg=new T.PlaneGeometry(1,1);pg.translate(.5,0,0);const bg=new T.Mesh(pg,new T.MeshBasicMaterial({color:0,transparent:true,opacity:.6,depthTest:false})),fg=new T.Mesh(pg,new T.MeshBasicMaterial({color:isP?0x4cff7a:team?0xff4a4a:0x37a3ff,depthTest:false}));
 bg.scale.set(1.2,.18,1);bg.position.x=-.6;fg.position.set(-.55,0,.01);fg.scale.set(1.1,.12,1);bg.renderOrder=9;fg.renderOrder=10;hb.add(bg,fg);hb.position.y=2.1*(c.sc||1)+.2;r.add(hb);const gp0=new T.Sprite(new T.SpriteMaterial({transparent:true,depthTest:false,toneMapped:false}));gspSize(gp0,GSP_S);gp0.position.y=hb.position.y+.203;gp0.visible=false;gp0.renderOrder=11;r.add(gp0);const nb=new T.Sprite(new T.SpriteMaterial({depthTest:false,transparent:true}));nb.scale.set(2.4,.9,1);nb.position.y=hb.position.y+.4;nb.renderOrder=12;r.add(nb);hb.visible=false;
 const u={c,mid:md,team,x:s.x,z:s.z,hp:c.hp,mx:c.hp,ammo:c.a.am||3,sup:0,gems:0,dir:team?Math.PI/2:-Math.PI/2,root:r,mdl:r.mdl,body:r.body,hb,fg,alive:true,rt:0,q:[],rc:0,rv:0,lh:9,fl:0,isP,gsp:gp0,gl:0,nb,nm:isP?'あなた':c.n,bt:0,bk:'',at:0,cd:0,pk:{x:s.x,z:s.z},pt:.5,rn:0,fa:0,dash:null,si:i,fz:0,bn:0,bf:null,sl:0,lp:null,stt:{k:0,d:0,dm:0,hl:0}};{const ic=new T.Mesh(BX,new T.MeshBasicMaterial({color:0x9be8ff,transparent:true,opacity:.55,depthWrite:false}));ic.scale.set(1.1,1.7,1.1);ic.position.y=.85;ic.visible=false;r.add(ic);u.ice=ic;const sh=new T.Mesh(SP,VFX.shieldMat());sh.scale.setScalar(1.1*(c.sc||1));sh.position.y=.8;sh.visible=false;r.add(sh);u.shd=sh;const rb=new T.Mesh(SP,rsMat());rb.scale.setScalar(1.3*(c.sc||1));rb.position.y=.85;rb.renderOrder=3;rb.visible=false;r.add(rb);u.rsm=rb;u.rsh=0}if(c.a&&c.a.tent)setTimeout(()=>{try{tentWarm()}catch(e){}},400);if(c.a&&c.a.gspin)setTimeout(()=>{try{whWarm()}catch(e){}},400);   /* ジジの回転エフェクトの絵を、最初に回る前に描いておく */
 if(!isP&&md!==ci&&skinList(ci).some(x=>String(x.m)===String(md)))u.skp=skinCardDiff(ci,md);
 U.push(u);return u}
/* ================= デュエル(1対1・3体を順番に出す・本家ルール) =================
   ・自分も相手も3体を選ぶ。戦うのは「1対1」。ラウンドは、どちらか(または両方)のキャラがやられたら終わり
   ・勝ったほうのキャラはそのまま残り、やられたほうは次の1体が出てくる(相打ちなら両方とも次へ)
   ・相手の3体を先に全部倒したほうの勝ち(同時に最後の1体がやられたら引き分け)
   ・ウルトゲージは「%」のまま次のキャラへ引き継ぐ(やられた時も、勝って残った時も、そのままの量)
   ・ラウンドが変わると、位置・体力・弾・壁やブッシュは元に戻る(ゲージだけ持ち越し)
   ・ラウンド開始から18秒たつと、外側から毒ガスが迫ってくる(ノックアウトと同じ仕組み)
   ・U の中には両チーム3体ずつ(計6体)が最初から入っていて、出場中の1体ずつだけが動く。残りは待機(u.dsb=1)。やられたキャラは u.dout=1
   ・ラウンドの進行(ガス・合図・マルチの時計・決着の同期)は、ノックアウトの koStart / koRoundEnd / koAfter / koReset / koStep をそのまま使う */
function duLoad(){let a=null;try{a=JSON.parse(localStorage.getItem(DULK))}catch(e){}
 if(Array.isArray(a)&&a.some(v=>v===45||v===46)&&!localStorage.getItem('pokesta_id45v2')){try{localStorage.setItem('pokesta_id45v2','1')}catch(e){}const keep=[];for(const v of a){const m=v===45?44:v;if(m>=0&&m<CH.length&&v!==44&&v!==46&&!keep.includes(m))keep.push(m)}for(let i=0;keep.length<3;i++)if(!keep.includes(i))keep.push(i);DULU=keep.slice(0,3);duSave();return}   /* 旧編成(45=さやか/44=花帆/46=姫芽)の移行。44だけの編成は現行のさやかとしてそのまま */
 DULU=duOk(a)?a.slice():duDef()}
function duDef(){const n=CH.length,a=[sel];for(let i=1;a.length<3&&i<=n;i++){const c=(sel+i)%n;if(!a.includes(c))a.push(c)}return a}
function duOk(a){return Array.isArray(a)&&a.length===3&&a.every(v=>Number.isInteger(v)&&v>=0&&v<CH.length)&&new Set(a).size===3}
function duSave(){try{localStorage.setItem(DULK,JSON.stringify(DULU));localStorage.setItem('pokesta_id45v2','1')}catch(e){}}
/* i番目の枠をキャラ ci にする。すでに別の枠にいるキャラなら、その枠と入れ替える(同じキャラを2体出せない) */
function duSet(i,ci){const j=DULU.indexOf(ci);if(j>=0&&j!==i)DULU[j]=DULU[i];DULU[i]=ci;duSave();try{duUi()}catch(e){}}
function duSkins(){return DULU.map(ci=>mySkinSm(ci))}
/* ホームの「たたかう3体」カード */
function duUi(){
 const box=$('#dul');if(!box)return;box.hidden=!(DU&&state=='home');if(!DU)return;
 duUi.dirty=false;
 box.querySelectorAll('.dlc').forEach((el,i)=>{const ci=DULU[i],c=CH[ci],p=el.querySelector('.dlp');p.innerHTML='';
  try{const v=vsPortrait({c,skp:null,dmine:1});p.append(v);if(v.querySelector('span'))duUi.dirty=true}catch(e){p.textContent=c.ic;duUi.dirty=true}
  el.querySelector('.dln').textContent=c.n;p.style.setProperty('--pc',c.col)})}
/* シングル：自分の3体(選んだ順) と 相手のBOT3体(ランダム・重ならない) */
function duUnits(){
 const nm=(window.PF&&PF.name&&PF.name())||'あなた',pool=[...CH.keys()];
 for(let k=pool.length-1;k>0;k--){const j=Math.floor(Math.random()*(k+1));[pool[k],pool[j]]=[pool[j],pool[k]]}
 DULU.forEach((ci,i)=>{const u=mkUnit(ci,0,i,false,skinModel(ci,skinPg(ci)));u.pn=nm;u.nm='あなた';u.dmine=1});
 pool.slice(0,3).forEach((ci,i)=>{const u=mkUnit(ci,1,i,false,botSkinMid(ci));u.pn='ボット'})}
/* 6体が揃ったあと：出場キャラ(1番目)を決める。マルチでも同じ(mp-game.js の makeUnits のあとに呼ぶ) */
function duInit(){
 DUS.u=[[null,null,null],[null,null,null]];
 for(const u of U){if(u.sow||u.isBox||u.tur||u.si==null||u.si>2)continue;DUS.u[u.team][u.si]=u;u.dout=0}
 DUS.act=[0,0];DUS.sup=[0,0];duShow()}
/* 出場中は動く・待機中とやられた後は隠す。自分の出場キャラを P0 にする(緑のリング・操作の対象・ウルトボタンの絵) */
function duShow(){
 for(let t=0;t<2;t++)DUS.u[t].forEach((u,i)=>{if(!u)return;const on=i===DUS.act[t]&&!u.dout;u.dsb=on?0:1;if(!on){u.alive=false;u.root.visible=false;u.hb.visible=false}});
 const a=DUS.u[0][DUS.act[0]];
 DUS.u[0].forEach(u=>{if(u&&!u.rem)duSetP(u,u===a)});
 if(a)P0=a;
 const b=$('#sup b');if(b&&P0)b.textContent=P0.c.ic;
 hud.supValue=null;hud.rwback=null}
function duSetP(u,on){
 u.isP=on;u.bk='';const c=on?0x4cff7a:0x37a3ff;
 [u.root.rg,u.root.dk].forEach(m=>{if(m){m.material.color.setHex(c);m.scale.setScalar(on?1.2:1)}});
 if(u.fg)u.fg.material.color.setHex(c)}
const duLeft=t=>DUS.u[t].filter(u=>u&&!u.dout).length;
/* 自分から見た試合の結果：0=自分の勝ち 1=相手の勝ち -1=引き分け(最後の1体どうしが相打ち) */
function duWin(){const a=duLeft(0),b=duLeft(1);return!a&&!b?-1:!a?1:0}
/* ラウンド決着(w: 0=自分側が勝った 1=相手側が勝った -1=相打ち)。やられたほうの出場キャラは「やられた」印を付ける。ウルトゲージは両方とも持ち越しに記録 */
function duRoundEnd(w){
 KR.res.push(w);
 const lose=w<0?[0,1]:[1-w];
 for(let t=0;t<2;t++){const u=DUS.u[t][DUS.act[t]];if(!u)continue;DUS.sup[t]=Math.max(0,Math.min(100,u.sup||0));if(lose.includes(t))u.dout=1}
 KR.done=!duLeft(0)||!duLeft(1)}
/* 次のラウンド：やられたほうは次の1体に交代(勝ったほうはそのまま)。新しく出るキャラにウルトゲージ(%)を引き継ぐ */
function duSwap(){
 const prev=P0;
 for(let t=0;t<2;t++){const cur=DUS.u[t][DUS.act[t]];
  if(cur&&cur.dout){let n=DUS.act[t]+1;while(n<3&&DUS.u[t][n]&&DUS.u[t][n].dout)n++;
   if(n<3&&DUS.u[t][n]){DUS.act[t]=n;DUS.u[t][n].sup=DUS.sup[t]}}}
 duShow();
 if(P0!==prev&&P0.sup>=1)msg('ウルトゲージ '+Math.floor(P0.sup)+'% を引き継ぎ！',2200)}
/* VSカットインの「プレイヤー名」(左下=自分 / 右上=相手)。キャラの名前は顔の下に出る */
function duVsNames(){
 [['#vsr',3],['#vsb',0]].forEach(([q,i])=>{const e=$(q);if(!e)return;let t=e.querySelector('.vpn');if(!t){t=document.createElement('b');t.className='vpn tx';e.append(t)}t.textContent=(U[i]&&U[i].pn)||''})}
if(DU){
 document.documentElement.classList.add('du-mode');
 const dl=$('#dul');
 if(dl){dl.querySelectorAll('.dlc').forEach((el,i)=>tap(el,()=>{sfx('cli',.9);duHomePick(i)}));
  setInterval(()=>{if(state=='home'&&duUi.dirty)try{duUi()}catch(e){}},1200)}
 try{duUi()}catch(e){}}
function startGame(){au();land();if(!W0)snapWorld();state='intro';$('#sup b').textContent=CH[sel].ic;$('#cl').hidden=true;$('#dt').hidden=true;$('#home').hidden=true;$('#mr').hidden=true;$('#hud').hidden=true;ps.remove(pv);
 if(SD){SDM.units()}else if(MPG.on)MPG.makeUnits();else if(DU)duUnits();else{P0=mkUnit(sel,0,1,true);{/* 味方2体・敵3体とも毎回ランダム。自分・味方同士・敵同士でキャラが被らないように、シャッフルした候補から順に取る */const pool=[...CH.keys()].filter(k=>k!==sel);for(let k=pool.length-1;k>0;k--){const j=Math.floor(Math.random()*(k+1));[pool[k],pool[j]]=[pool[j],pool[k]]}mkUnit(pool[0],0,0,false,botSkinMid(pool[0]));mkUnit(pool[1],0,2,false,botSkinMid(pool[1]));for(let i=0;i<3;i++)mkUnit(pool[2+i],1,i,false,botSkinMid(pool[2+i]))}
 U.forEach((u,i)=>{u.pn=['あなた','ボット4','ボット5','ボット1','ボット2','ボット3'][i]})}
 if(DU)duInit();
 const am=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2).translate(0,0,.5),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.35,depthWrite:false}));am.visible=false;am.position.y=.06;gs.add(am);aim.m=am;{const f=new T.Mesh(fanGeo(.3),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.32,depthWrite:false,side:2}));f.visible=false;f.position.y=.06;gs.add(f);aim.f=f}{const t=new T.Mesh(dropGeo(9,1.5),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.32,depthWrite:false,side:2}));t.visible=false;t.position.y=.06;gs.add(t);aim.t=t}aim.c=[0,1,2,3,4].map(()=>{const g=new T.Group(),f=new T.Mesh(new T.CircleGeometry(1,32).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xff5a4a,transparent:true,opacity:.3,depthWrite:false})),r=new T.Mesh(new T.RingGeometry(.93,1,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false}));g.add(f,r);g.position.y=.07;g.visible=false;gs.add(g);return g});aimReset();introInit()}
/* ---------- バトル前イントロ: 相手陣地 → 自陣へカメラが降りる → go.mp3 + BATTLE!! → 操作開始 ---------- */
const IN={t:0,cz:3,go:0,h:null,vs:0,v0:0};
function introInit(){IN.t=0;IN.cz=3;IN.go=0;IN.vs=SD?2:0;$('#bt').hidden=true;$('#vs').hidden=true;if(!SD)vsBuild();IN.h=sfx('intro',1);U.forEach(u=>{u.bt=-9})}
function introStep(dt){IN.t+=dt;if(MPG.on)IN.t=MPG.introT();
 if(!introStep.c){introStep.c=1;try{R.compile(gs,cam)}catch(e){}}   /* 入場の間に、シーン内の全シェーダーを先にコンパイルしておく(試合中に新しい物が映った瞬間のカクつき・フリーズを防ぐ) */
 const k=Math.min(1,Math.max(0,(IN.t-(SD?.2:.5))/(SD?1.2:2.5))),e=k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;if(SD)IN.cz=Math.min(H-KCAM.zm,Math.max(KCAM.zm,P0.z));else{const a0=KV?KCAM.zm:3,a1=KV?H-KCAM.zm:H-6.5;IN.cz=a0+(a1-a0)*e}
 for(const u of U){u.root.position.set(u.x,0,u.z);u.root.visible=!u.dsb;u.mdl.rotation.y=Math.PI/2-u.dir;if(u.root.rig)GO.tick(u.root.rig,u,dt);u.hb.quaternion.copy(cam.quaternion);nbUpd(u)}
 /* カメラがマップ中央あたりを通る時に VS カットイン（baio.mp3） */
 if(!IN.vs&&IN.t>=1.35){IN.vs=1;IN.v0=IN.t;vsShow()}
 if(IN.vs==1&&IN.t-IN.v0>=1.6){IN.vs=2;vsHide()}
 if(k>=1&&!IN.go){IN.go=1;IN.g0=IN.t;if(IN.vs==1){IN.vs=2;vsHide()}if(IN.h){IN.h.stop(.25);IN.h=null}sfx('go',1);$('#bt').hidden=false}
 if(IN.go&&IN.t-IN.g0>=1.4)beginBattle()}
/* ---------- VS カットイン（相手=右上の赤、自チーム=左下の青） ---------- */
/* 通常スキンの顔絵：chX.png(X=キャラID)。無ければ3Dで撮った顔絵(SKTH)、それも無ければ絵文字。撮れていない時は撮るよう頼んでおく */
function nrmFace(ci){
 const mk2=()=>{const th=SKTH[ci];if(th&&th.cv){const cv=document.createElement('canvas');cv.width=th.cv.width;cv.height=th.cv.height;cv.getContext('2d').drawImage(th.cv,0,0);return cv}return null};
 const n=new Image();n.alt='';
 n.onerror=()=>{const r=mk2()||(()=>{const sp=document.createElement('span');sp.textContent=CH[ci].ic;skinThumbReq(ci);return sp})();if(n.parentNode)n.replaceWith(r)};
 n.src='ch'+CH[ci].id+'.png';return n}
function vsPortrait(u){
 const ci=CH.indexOf(u.c),cp=CI[ci]&&CI[ci].querySelector('.cp'),box=document.createElement('div');box.className='vp';
 /* ボット(自分でも人間の相手でもないキャラ)と、プロフィールのアイコン(u.nrm)は、自分が選んでいるスキンに関係なく、いつも通常スキンの顔絵にする */
 try{if(u.skp==null&&ci>=0&&(u.nrm||(!u.isP&&!u.rem&&u.team!=null&&!u.dmine))&&skinPg(ci)>0){box.append(nrmFace(ci));return box}}catch(e){}
 try{
  if(u.skp!=null){const th=SKTH[u.skp];if(th&&th.cv){const cv=document.createElement('canvas');cv.width=th.cv.width;cv.height=th.cv.height;cv.getContext('2d').drawImage(th.cv,0,0);box.append(cv);return box}}   /* マルチの相手：選んでいるスキンの顔絵(あれば) */
  if(cp&&cp.classList.contains('im')){const im=cp.querySelector('img'),n=new Image();n.src=im.src;box.append(n);return box}
  if(cp&&cp.classList.contains('ld')){const sc=cp.querySelector('canvas'),cv=document.createElement('canvas');cv.width=sc.width;cv.height=sc.height;cv.getContext('2d').drawImage(sc,0,0);box.append(cv);return box}
 }catch(e){}
 const sp=document.createElement('span');sp.textContent=u.c.ic;box.append(sp);return box}
function vsBuild(){
 const row=(sel,ids)=>{const r=$(sel);r.innerHTML='';ids.forEach((i,k)=>{const u=U[i],d=vsPortrait(u);{const ci=CH.indexOf(u.c);const t=(ci>=0&&(u.isP||u.dmine))?rkTier(rkOf(TRO[ci]||0)):(u.rkt||'');if(t)d.classList.add('vp-'+t)}   /* 自分は自分のランク、マルチ相手は同期された区分(u.rkt)。BOT・旧バージョン相手は黒枠のまま */const n=document.createElement('b');n.className='vn tx';n.textContent=DU?u.c.n:u.pn;if(u.ncol&&!DU)n.style.color=u.ncol;d.append(n);d.style.setProperty('--i',k);r.append(d)})};
 if(DU){row('#vsr .vpr',[3,4,5]);row('#vsb .vpr',[0,1,2]);duVsNames();return}
 row('#vsr .vpr',[5,4,3]);row('#vsb .vpr',[2,1,0])}
function vsShow(){const v=$('#vs');v.classList.remove('on','out');v.hidden=false;void v.offsetWidth;v.classList.add('on');sfx('baio',1)}
function vsHide(){const v=$('#vs');v.classList.add('out');setTimeout(()=>{if(v.classList.contains('out')){v.hidden=true;v.classList.remove('on','out')}},320)}
function beginBattle(){aimReset();wxReset();cdv=[null,null];cdk=[12,12];step.pn=0;state='play';$('#bt').hidden=true;$('#vs').hidden=true;$('#hud').hidden=false;kfClear();if(KO)koStart();else if(HS)hsStart();else if(WO)woStart();else if(HZ)hzStart();else if(SD){sdKc=0;kfClear();SDM.start()}try{R.compile(gs,cam)}catch(e){}hud();bgm(btlBgm(),.5)}
tap($('#hp'),()=>{sfx('ma',1);bgm(null);startGame()});tap($('#hmp'),()=>{sfx('cli',.9);if(window.MRUI)MRUI.open()});tap($('#hc'),()=>{sfx('cli',.9);setView('list')});
function msg(t,ms){const m=$('#msg');m.textContent=t;m.style.opacity=1;clearTimeout(m.t);m.t=setTimeout(()=>m.style.opacity=0,ms)}

/* ---------- 戦闘 ---------- */
const hit=(x,z,r)=>solid(x-r,z-r)||solid(x+r,z-r)||solid(x-r,z+r)||solid(x+r,z+r);
/* ---- ルー：凍結ゲージ（スノーコーン1発=15.73%、満タンで1.5秒凍結、2秒間受けないと毎秒5%減少）---- */
const FZT=1.5;
function addFrost(e,a){if(e.isBox||e.tur||!e.alive||e.lp||e.fz>0||e.rem||e.rsh>0)return;e.frost=Math.min(1,(e.frost||0)+a);e.fq=2;if(e.frost>=1)freezeUnit(e)}
function freezeUnit(e){if(e.rem)return;e.frost=1;e.fz=FZT;e.fzF=1;e.q=[];e.dash=null;e.str=0;e.kn=null;e.iv={x:0,z:0};snd('freeze',e.x,e.z);fx(e.x,.9,e.z,0xbff6ff,16);fx(e.x,.5,e.z,0x79eaff,10);if(e.isP)msg('凍結！',900)}
/* 氷の上では慣性が強く、急に曲がれない・止まれない */
function drive(u,dt,vx,vz){const iv=u.iv||(u.iv={x:0,z:0}),sk=u.c.a.skate;   /* 村野さやか: 氷の上を滑る慣性。加速(ska)は速め、減速(skd)はゆっくりで止まるのに時間がかかる */
 if(sk||u.oi>0){const cur=Math.hypot(iv.x,iv.z),tgt=Math.hypot(vx,vz),rate=sk?(tgt>cur?(u.c.a.ska||2.4):(u.c.a.skd||1.15)):1.6,k=Math.min(1,dt*rate);iv.x+=(vx-iv.x)*k;iv.z+=(vz-iv.z)*k}else{iv.x=vx;iv.z=vz}
 const sx=u.x,sz=u.z;mv(u,iv.x*dt,iv.z*dt);
 if(sk||u.oi>0){if(Math.abs(u.x-sx)<Math.abs(iv.x*dt)*.4)iv.x=sk?0:iv.x*-.25;if(Math.abs(u.z-sz)<Math.abs(iv.z*dt)*.4)iv.z=sk?0:iv.z*-.25;if(Math.hypot(iv.x,iv.z)>.4)u.mvg=1}}   /* さやかは壁にぶつかるとその方向の速度が止まる */
function mv(u,dx,dz){if(u.rem&&!u.dash)return;if(u.phaseT>0){u.x=Math.max(.6,Math.min(W-.6,u.x+dx));u.z=Math.max(.6,Math.min(H-.6,u.z+dz));return}   /* スペクタ：すり抜け中は壁を無視(マップの外には出ない) */const r=u.c.wr!=null?u.c.wr:.34; if(!hit(u.x+dx,u.z,r))u.x+=dx;if(!hit(u.x,u.z+dz,r))u.z+=dz}
/* ---------- 壁の破壊（外周の#は壊れない） ---------- */
const TC={R:0xcdbff3,C:0xf4a533,K:0xe650e0,B:0x9a5a2a,W:THC?0xffa730:0xe0764f,L:0x2f8cff,M:0xff8fb3,Y:0xe0123a,c:0x3fae5f,
 ...(THY?{A:0xff6fae,E:0x4cd0ff,D:0x2f86e0,N:0xd9264f,H:0xe88bb4}:{}),   /* おもちゃ：ブロック・サイコロ・ポーン・ナイト */
 ...(THX?{I:0x9fe4ff,G:0xe0213f}:{}),
 ...(THS?{O:0xcfd2f5,J:0x9fe8ff}:{}),   /* 宇宙：ムーンストーン・スターストーン。Q(ミニ惑星)は絶対に壊れないので、ここには入れない */   /* クリスマス：アイスブロック・プレゼント。T(Xブロック)は絶対に壊れないので、ここには入れない */
 b:THS?0xb8fff0:THX?0xeaf3ff:THY?0x3ccf5a:THC?0xe0407a:THD?0x9bbf4a:0x2fd6b0}   /* ブッシュ(全テーマ共通で壊せる) */   /* 壊せるマスの破片の色。L/M/Y(お菓子)と c(サボテン)も壁判定で、壊れたら通れる */,ZMX=new T.Matrix4().makeScale(0,0,0),dO=new T.Object3D();
/* 壊れるマスの素材(崩壊演出と音の種類)。テーマで同じ文字でも素材が違う(W=砂漠の岩/お菓子のクッキー) */
const WBST=t=>t=='R'?'rock':t=='C'||t=='B'?'crate':t=='K'?'crystal':t=='W'?(THC?'cookie':'desert'):t=='L'?'candy':t=='M'?'mallow':t=='Y'?'cherry':t=='c'?'cactus':t=='I'?'ice':t=='G'?'gift':t=='O'?'moon':t=='J'?'starstone':t=='b'?'leaf':'plastic';
const WBSND={rock:'crack',desert:'crack',crate:'brkWood',crystal:'brkCrystal',cookie:'brkCookie',candy:'brkCandy',mallow:'brkSoft',cherry:'brkSoft',cactus:'brkSoft',plastic:'brkPlastic',ice:'brkIce',gift:'brkGift',leaf:'brkLeaf',moon:'crack',starstone:'brkCrystal'};
/* 素材別の崩壊音。brkT/bushT の中で鳴らすので、自分の攻撃でも他の端末からの知らせ(brkT経由)でも同じ音が1回だけ鳴る。
   まとめて壊れた時は短時間に重ねない(同じ素材110ms・違う素材55msまで間引く) */
let wbSndT=0,wbSndN='';function wbSnd(st,x,z){const n=WBSND[st]||'crack',now=performance.now();if(now-wbSndT<(n===wbSndN?110:55))return;wbSndT=now;wbSndN=n;try{snd(n,x,z,.95)}catch(e){}}
/* 1マスだけ壊す(演出つき)。マルチプレイで他の端末から「壊れた」と知らされたときにも使う */
function brkT(tx,tz){if(tx<1||tz<1||tx>=W-1||tz>=H-1)return 0;const t=g[tz][tx],d=DM[tz*W+tx];if(!TC[t])return 0;
 if(t=='b')return bushT(tx,tz,0);   /* ブッシュ：壊れて(葉が散って)なくなる。焼くのは scorchT */   /* DM(見た目)が無いテーマ違いのマスでも、TC にある文字は壊れて通れるようにする */
 g[tz][tx]='.';delete DM[tz*W+tx];if(d)DY.push({d,t:0});const st=WBST(t);try{VFX.wallBreak(tx+.5,tz+.5,st,TC[t])}catch(e){fx(tx+.5,.6,tz+.5,TC[t],10)}wbSnd(st,tx+.5,tz+.5);if(MPG.on&&MPG.wallBroken)MPG.wallBroken(tx,tz);return 1}
/* o=壊した攻撃の持ち主：自分の端末のユニットなら、壊したマスを他の端末へ知らせる */
function brk(x,z,r,o){let n=0;const bt=[];
 for(let tz=Math.floor(z-r);tz<=Math.floor(z+r);tz++)for(let tx=Math.floor(x-r);tx<=Math.floor(x+r);tx++){
  if(tx<1||tz<1||tx>=W-1||tz>=H-1)continue;const t=g[tz][tx];if(!TC[t])continue;
  if(Math.hypot(Math.max(Math.abs(x-tx-.5)-.5,0),Math.max(Math.abs(z-tz-.5)-.5,0))>r)continue;
  if(brkT(tx,tz)){n++;bt.push([tx,tz])}}
 if(n){/* 崩壊音は brkT 側で素材別に鳴る(ここで crack を重ねない) */if(Math.hypot(x-P0.x,z-P0.z)<11)shake=Math.max(shake,.22);if(o&&!o.rem&&MPG.on)MPG.sendWall(bt)}return n}
/* ---------- ブッシュを焼く（ユニバードのジェットダッシュ） ---------- */
const SY=[];
/* 1マスのブッシュだけ焼く(演出つき)。マルチプレイで他の端末から「焼けた」と知らされたときにも使う */
function bushT(tx,tz,burn){if(tx<1||tz<1||tx>=W-1||tz>=H-1||g[tz][tx]!='b')return 0;
 g[tz][tx]='.';bsKill(tx,tz);
 bush.forEach((b,i)=>{if(!b.dead&&Math.floor(b.x)==tx&&Math.floor(b.z)==tz){b.dead=1;SY.push({b,i,t:0,d:Math.random()*.2,brk:burn?0:1})}});
 if(burn){fx(tx+.5,.5,tz+.5,0xff6a1a,10);fx(tx+.5,.6,tz+.5,0xffd23f,6);fx(tx+.5,.4,tz+.5,0x333333,4)}
 else{try{VFX.wallBreak(tx+.5,tz+.5,'leaf',TC.b)}catch(e){fx(tx+.5,.5,tz+.5,TC.b,12)}wbSnd('leaf',tx+.5,tz+.5);if(MPG.on&&MPG.wallBroken)MPG.wallBroken(tx,tz)}   /* 壊したマスは壁と同じ一覧に入れて、取りこぼした端末にもそろえる */
 return 1}
function scorchT(tx,tz){return bushT(tx,tz,1)}
/* o=焼いた攻撃の持ち主：自分の端末のユニットなら、焼いたマスを他の端末へ知らせる */
function scorch(x,z,r,q,o){let n=0;const bt=[];
 for(let tz=Math.floor(z-r);tz<=Math.floor(z+r);tz++)for(let tx=Math.floor(x-r);tx<=Math.floor(x+r);tx++){
  if(tx<1||tz<1||tx>=W-1||tz>=H-1||g[tz][tx]!='b')continue;
  if(Math.hypot(Math.max(Math.abs(x-tx-.5)-.5,0),Math.max(Math.abs(z-tz-.5)-.5,0))>r)continue;
  if(scorchT(tx,tz)){n++;bt.push([tx,tz])}}
 if(n&&!q)snd('flame',x,z);if(n&&o&&!o.rem&&MPG.on)MPG.sendBurn(bt);return n}
function byUpd(dt){for(let i=SY.length-1;i>=0;i--){const y=SY[i],b=y.b;y.t+=dt;const k=Math.min(1,Math.max(0,(y.t-y.d)/.5));
  if(k>0&&Math.random()<dt*18)fx(b.x,.35,b.z,y.brk?TC.b:Math.random()<.5?0xff7a1a:0xffd23f,1);   /* 壊れたブッシュは葉が散る・焼けたブッシュは火花 */
  bd.position.set(b.x,0,b.z);bd.rotation.set(0,b.r,0);bd.scale.set(b.s*(1-k*.6),b.s*(1-k),b.s*(1-k*.6));bd.updateMatrix();BM.setMatrixAt(y.i,k>=1?ZMX:bd.matrix);
  if(k>=1)SY.splice(i,1)}}
/* 壊れたブロックの崩落: 一瞬ふわっと浮いてから、傾きながら沈んで潰れる(高さが先に潰れ、横は少し残る)。
   足もとの影(o.y<.05 の地面デカール)は傾けずにその場で縮むだけ。見た目だけの変更で当たり判定は brkT の時点で消えている */
function dyUpd(dt){for(let i=DY.length-1;i>=0;i--){const y=DY[i];y.t+=dt;const k=Math.min(1,y.t/.55),e=k*k*(3-2*k),
  pop=Math.sin(Math.min(1,k*2.6)*Math.PI)*.07,sy=Math.max(.001,Math.pow(1-e,1.35)),sx=Math.max(.001,1-e*e*.92);
 for(const[m,j,o]of y.d.ins){const hsh=((o.tx||0)*37+(o.tz||0)*17)%10/10-.5;
  if(o.y<.05){dO.position.set(o.x,o.y,o.z);dO.scale.set(o.s[0]*sx,o.s[1],o.s[2]*sx);dO.rotation.set(o.rx||0,o.r||0,o.rz||0)}
  else{dO.position.set(o.x+hsh*e*.22,o.y*(1-e*.55)+pop-e*.32,o.z+hsh*e*.16);
   dO.scale.set(o.s[0]*sx,o.s[1]*sy,o.s[2]*sx);
   dO.rotation.set((o.rx||0)+e*hsh*1.5,(o.r||0)+e*(hsh>0?.9:-.9),(o.rz||0)+e*hsh*1.9)}
  dO.updateMatrix();m.setMatrixAt(j,k>=1?ZMX:dO.matrix);m.instanceMatrix.needsUpdate=true}
 if(y.d.obj){const ob=y.d.obj;if(y.s0==null){y.s0=ob.scale.x;y.rx0=ob.rotation.x;y.rz0=ob.rotation.z;y.y0=ob.position.y}
  ob.scale.set(y.s0*sx,y.s0*sy,y.s0*sx);ob.rotation.x=y.rx0+e*.55;ob.rotation.z=y.rz0+e*.4;ob.position.y=y.y0+pop-e*.3;
  if(k>=1)gs.remove(ob)}
 if(k>=1)DY.splice(i,1)}}
const vis=(e,v)=>{const d=Math.hypot(e.x-v.x,e.z-v.z);if(e.bf&&e.bf.k=='stealth')return d<4||e.vf>0;if(e.sgt!=null&&tm-e.sgt<.3&&!(d<3.2||e.vf>0||e.rv>0))return false;return !inBush(e.x,e.z)||e.rv>0||d<((v.c&&v.c.sn)||3.2)};
function fx(x,y,z,c,n){VFX.burst(x,y,z,c,n)}
function flash(e){e.root.traverse(o=>{if(o.isMesh&&o.material.emissive&&!isOL(o)){o.material.emissive.setHex(0xffffff);o.material.emissiveIntensity=.9}});e.fl=.08}
function unf(e){e.root.traverse(o=>{if(o.isMesh&&o.material.emissive&&!isOL(o)){o.material.emissive.copy(o.material.color);o.material.emissiveIntensity=o.userData.e||0}})}
function dmg(e,d,o,nc,h,src){if(o&&o.sow)o=o.sow;if(e.isBox)return SDM.boxHit(e,d,o,nc,h);if(SD&&o&&o.cubes)d*=1+SDM.CFG.cubeDmg*o.cubes;if(e.lp||KR.lock||e.cc)return;if(e.rsh>0){fx(e.x,1,e.z,0xffffff,3);return}   /* 復活バリア中は無敵 */
 const er=e.rem,or=o.rem;if(o.c.rage)d*=1+(1-Math.max(0,o.hp)/o.mx)*o.c.rage;if(e.c.dr)d*=1-e.c.dr;if(e.bf&&e.bf.k=='guard')d*=.3;if(o.c.ls&&!or){const b0=o.hp;o.hp=Math.min(o.mx,o.hp+d*o.c.ls);o.stt.hl+=o.hp-b0}if((e.bf&&e.bf.k=='stealth')||(e.sgt!=null&&tm-e.sgt<.3))e.vf=.5;if(tm-(e.hs||0)>.08){e.hs=tm;snd(/Fist|punch/.test(o.c.sf)?'punch':'hit',e.x,e.z)}if(!or)o.stt.dm+=Math.max(0,Math.min(d,e.hp));if(!er){if(e.ryS>0){const ab=Math.min(e.ryS,d);e.ryS-=ab;d-=ab;if(ab>0)VFX.ryAbs(e.x,e.z,e.team!==P0.team)}e.hp-=d}if(o===P0&&d>=1)dnum(e,d);if(!er)e.lh=0;if(!nc&&!or)o.sup=addSup(o.sup,h?100/o.c.sch*h:d*chr(o.c));o.rv=1;flash(e);fx(e.x,1,e.z,0xffd23f,6);if(e.isP)shake=.25;if(!er&&e.hp<=0){if(e.alive&&o!==e&&!e.sow){o.stt.k++;woKill(e,o)}die(e,o)}}
function die(e,o,net){if(e.rem&&!net)return;if(e.gg)ggClear(e,1);ncClear(e);e.gcs=0;e.gct=null;e.spn=0;if(e.gwm)e.gwm.visible=false;if(e.sow){e.alive=false;e.root.visible=false;e.q=[];e.kn=null;e.lp=null;e.dash=null;e.bf=null;if(e.tur)turBreak(e);else fx(e.x,1,e.z,0x8a6cff,14);return}if(e.c&&e.c.s&&e.c.s.shsum){e.shs=0;e.shc=0;e.sup=0}if(SD&&!e.isBox&&e.alive)SDM.onDie(e,o);if(MPG.on&&!e.rem&&e.alive)MPG.sendDie(e,o);if(e.alive&&!e.rem)e.stt.d++;deathSnd(e);e.mlc=0;e.dash=null;   /* ダッシュ中にやられたら止める(残すと復活した瞬間に残りのダッシュが再開する。セレーネの必殺技ダッシュ含む) */e.rsh=0;e.alive=false;e.root.visible=false;e.rt=3.5;e.kn=null;e.bf=null;e.stg=0;if(e.tf)tfEnd(e,1);if(e.cc)ccEnd(e,1);if(e.yoy)yyKill(e.yoy);e.fz=0;e.fzF=0;e.q=[];e.frost=0;e.fq=0;e.oi=0;e.iv=null;e.bn=0;e.lp=null;if(!e.rem)for(let i=0;i<e.gems;i++)sg(e.x,e.z);e.gems=0;e.gl=0;e.gsp.visible=false;fx(e.x,1,e.z,0xffffff,18);if(e.isP)msg('やられた！',1500)}
function sg(x,z,p){if(x===MX&&z===MZ)mineBurst();gemSnd(x,z);const a=Math.random()*6.28,s=2+Math.random()*2.5;p=p||{vx:Math.cos(a)*s,vz:Math.sin(a)*s,o:Math.random()*6};const m=mkGem();m.position.set(x,.5,z);gs.add(m);const q={x,z,vx:p.vx,vz:p.vz,m,o:p.o};if(p.id!=null)q.id=p.id;G.push(q);if(MPG.on&&p.id==null)q.id=MPG.gemNew(q)}
/* ====== SFXE-BEGIN : キャラ別の効果音エンジン(下の snd() から使う) ====== */
/* ====================================================================
   SFXE : 手続き型(プロシージャル)効果音エンジン
   ・外部の音声ファイル不要。サンプルを純粋なDSPで計算して AudioBuffer 用に返す
   ・銃声=衝撃波+低域の爆発音+残響、炎=乱流ノイズ、電撃=ランダムに途切れる放電…のように
     「実際の音の成り立ち」を層(レイヤー)にして重ねて作る
   ・乱数は種つき(seed)なので毎回同じ音になる
   ==================================================================== */
const SFXE=(()=>{
'use strict';
const SR=32000,PI2=Math.PI*2,NY=SR*.46,N=s=>Math.max(1,Math.round(s*SR)),dBv=d=>Math.pow(10,d/20);

/* ---------- 乱数・ノイズ ---------- */
function PRNG(seed){let a=seed>>>0;return function(){a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
function rmsOf(x){let s=0;for(let i=0;i<x.length;i++)s+=x[i]*x[i];return Math.sqrt(s/Math.max(1,x.length))}
/* 区間のRMSを v にそろえる(層ごとの音量バランスを取りやすくする) */
function L(x,v){const r=rmsOf(x);if(r>1e-9){const g=(v==null?.5:v)/r;for(let i=0;i<x.length;i++)x[i]*=g}return x}
function mkC(seed){
 const r=PRNG(seed),C={r,rr:(a,b)=>a+(b-a)*r()};
 C.white=n=>{const o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=r()*2-1;return L(o,.5)};
 C.pink=n=>{const o=new Float32Array(n);let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;
  for(let i=0;i<n;i++){const w=r()*2-1;b0=.99886*b0+w*.0555179;b1=.99332*b1+w*.0750759;b2=.969*b2+w*.153852;b3=.8665*b3+w*.3104856;b4=.55*b4+w*.5329522;b5=-.7616*b5-w*.016898;o[i]=b0+b1+b2+b3+b4+b5+b6+w*.5362;b6=w*.115926}
  return L(o,.5)};
 C.brown=n=>{const o=new Float32Array(n);let y=0;for(let i=0;i<n;i++){y=(y+.02*(r()*2-1))/1.02;o[i]=y}return L(o,.5)};
 return C}

/* ---------- フィルタ(RBJ biquad)。周波数は数値 or 時間関数 f(t) ---------- */
function coef(type,f,q){
 f=Math.max(10,Math.min(f,NY));const w=PI2*f/SR,cw=Math.cos(w),sw=Math.sin(w),al=sw/(2*q);let b0,b1,b2,a0,a1,a2;
 if(type==='lp'){b0=(1-cw)/2;b1=1-cw;b2=b0}
 else if(type==='hp'){b0=(1+cw)/2;b1=-(1+cw);b2=b0}
 else{b0=al;b1=0;b2=-al}   /* bp : ピークゲイン0dB */
 a0=1+al;a1=-2*cw;a2=1-al;return[b0/a0,b1/a0,b2/a0,a1/a0,a2/a0]}
function flt(x,type,f,q){
 q=q||.707;const n=x.length,y=new Float32Array(n),fn=typeof f==='function';let x1=0,x2=0,y1=0,y2=0,c=coef(type,fn?f(0):f,q);
 for(let i=0;i<n;i++){
  if(fn&&(i&15)===0)c=coef(type,f(i/SR),q);
  const v=x[i],o=c[0]*v+c[1]*x1+c[2]*x2-c[3]*y1-c[4]*y2;x2=x1;x1=v;y2=y1;y1=o;y[i]=o}
 return y}
/* 周波数の動かし方: sweep=a→bへ指数的にd秒で移動 / decay=aからbへtauで収束 */
const sweep=(a,b,d)=>t=>t>=d?b:a*Math.pow(b/a,t/d);
const decay=(a,b,tau)=>t=>b+(a-b)*Math.exp(-t/tau);

/* ---------- 発振器(FM可)。f は数値 or f(t) ---------- */
function osc(n,f,wave,fm){
 const y=new Float32Array(n),fn=typeof f==='function'?f:()=>f;let ph=0,ph2=0;
 for(let i=0;i<n;i++){const t=i/SR,fr=fn(t);ph+=PI2*fr/SR;let p=ph;
  if(fm){ph2+=PI2*fr*fm.r/SR;p+=(typeof fm.i==='function'?fm.i(t):fm.i)*Math.sin(ph2)}
  if(wave==='saw'){let q=(p/PI2)%1;if(q<0)q+=1;y[i]=2*q-1}
  else if(wave==='tri')y[i]=(2/Math.PI)*Math.asin(Math.sin(p));
  else if(wave==='sq')y[i]=Math.sin(p)>=0?1:-1;
  else y[i]=Math.sin(p)}
 return y}
/* ベル/金属: 部分音 [倍率,音量,減衰tau] を足し合わせる(非整数倍率=金属的) */
function bell(dur,f,parts,r){
 const n=N(dur),y=new Float32Array(n);
 for(const[ra,g,tau]of parts){const w=PI2*f*ra/SR,p0=r?r()*PI2:0;if(f*ra>NY)continue;
  for(let i=0;i<n;i++){const t=i/SR;y[i]+=g*Math.sin(w*i+p0)*Math.exp(-t/tau)}}
 const a=N(.0006);for(let i=0;i<a&&i<n;i++)y[i]*=i/a;return y}

/* ---------- エンベロープ・ミックス ---------- */
function ex(x,tau,att){for(let i=0;i<x.length;i++){const t=i/SR;x[i]*=(att?Math.min(1,t/att):1)*Math.exp(-t/tau)}return x}
function sh(x,pts){let k=0;for(let i=0;i<x.length;i++){const t=i/SR;while(k<pts.length-2&&t>pts[k+1][0])k++;const a=pts[k],b=pts[Math.min(k+1,pts.length-1)];
  const u=b[0]>a[0]?Math.max(0,Math.min(1,(t-a[0])/(b[0]-a[0]))):1;x[i]*=a[1]+(b[1]-a[1])*u}return x}
function mul(x,fn){for(let i=0;i<x.length;i++)x[i]*=fn(i/SR,i);return x}
function sat(x,d){const k=Math.tanh(d);for(let i=0;i<x.length;i++)x[i]=Math.tanh(x[i]*d)/k;return x}
function zero(sec){return new Float32Array(N(sec))}
function add(d,s,g,at){const o=Math.round((at||0)*SR),n=s.length,fn=Math.min(N(.04),n>>2);g=g==null?1:g;
 for(let i=0;i<n;i++){const k=i+o;if(k>=d.length)break;if(k<0)continue;
  /* 層の末尾 fn サンプルは余弦でフェードアウト */
  const e=n-1-i;d[k]+=s[i]*g*(e<fn?.5-.5*Math.cos(Math.PI*e/fn):1)}return d}

/* ---------- 空間系: 全域通過・FDN残響・エコー ---------- */
function ap(x,d,g){const n=x.length,y=new Float32Array(n),b=new Float32Array(d);let k=0;for(let i=0;i<n;i++){const z=b[k],v=x[i]-g*z;y[i]=z+g*v;b[k]=v;if(++k>=d)k=0}return y}
/* 8本のディレイ+ハウスホルダー行列の残響。rt=残響秒 damp=高域の減衰 wet=残響の大きさ(原音比) pre=プリディレイ size=部屋の大きさ */
function verb(x,o){
 const rt=o.rt||1,dm=o.damp==null?.4:o.damp,wet=o.wet==null?.25:o.wet,sz=o.size||1,pre=N(o.pre||0),
  tail=N(o.tail==null?Math.min(2.2,rt*1.1):o.tail),n=x.length+tail,M=8,
  D=[23.3,29.1,34.7,41.3,47.9,55.7,63.1,71.9].map(ms=>{let d=Math.round(ms*sz*SR/1000);if(d%2===0)d++;return d}),
  buf=D.map(d=>new Float32Array(d)),ix=new Int32Array(M),lp=new Float32Array(M),ot=new Float32Array(M),
  g=D.map(d=>Math.pow(10,-3*d/(SR*rt))),sg=[1,-1,1,1,-1,1,-1,-1],u=ap(ap(x,151,.5),227,.5);let w=new Float32Array(n);
 for(let i=0;i<n;i++){
  const j=i-pre,inp=(j>=0&&j<u.length)?u[j]:0;let s=0;
  for(let k=0;k<M;k++){ot[k]=buf[k][ix[k]];s+=ot[k]}
  s*=2/M;let y=0;
  for(let k=0;k<M;k++){const v=(ot[k]-s)*g[k];lp[k]=v*(1-dm)+lp[k]*dm;buf[k][ix[k]]=inp*.35+lp[k];if(++ix[k]>=D[k])ix[k]=0;y+=sg[k]*ot[k]}
  w[i]=y}
 if(o.hp!==0)w=flt(w,'hp',o.hp||160,.7);
 let ew=0,ed=0;for(let i=0;i<n;i++)ew+=w[i]*w[i];for(let i=0;i<x.length;i++)ed+=x[i]*x[i];
 const sc=ew>0?wet*Math.sqrt(ed/ew):0,out=new Float32Array(n);
 for(let i=0;i<n;i++)out[i]=(i<x.length?x[i]:0)+w[i]*sc;
 return out}
/* 遠くの反響(やまびこ)。taps=[[秒,音量,ローパスHz],...] */
function echo(x,taps){let mx=0;for(const t of taps)mx=Math.max(mx,t[0]);const out=new Float32Array(x.length+N(mx)+16);out.set(x);
 for(const[s,g,lp]of taps)add(out,lp?flt(x,'lp',lp,.7):x,g,s);return out}

/* ---------- 共通の部品(複数の音で使い回す) ---------- */
/* 発砲・爆発の基本: 衝撃波のクラック + 本体の爆風 + 低域の爆発音(+ごろごろ) */
function blast(C,o){
 const y=zero(o.T);
 if(o.crack){let x=C.white(N(.06));x=L(flt(x,'hp',o.crackHp||1500,.7),.5);ex(x,o.crackTau||.01);add(y,x,o.crack)}
 if(o.body){let x=C.white(N(o.bodyTau*7));x=L(flt(x,'lp',decay(o.bodyF0||8000,o.bodyF1||900,o.bodyFT||.05),.8),.5);ex(x,o.bodyTau);add(y,x,o.body)}
 if(o.boom){let x=osc(N(o.boomTau*5),decay(o.bf0,o.bf1,o.bfT||.07),'sin');ex(x,o.boomTau,.002);sat(x,o.drive||2);add(y,x,o.boom)}
 if(o.rum){let x=C.brown(N(o.rumTau*5));x=L(flt(x,'lp',o.rumF||300,.7),.5);ex(x,o.rumTau,.01);add(y,x,o.rum)}
 return y}
/* 破片・瓦礫のぱらぱら音をランダムな時刻にばらまく */
function scatter(C,y,o){
 for(let k=0;k<o.n;k++){
  const t=o.t0+(o.t1-o.t0)*Math.pow(C.r(),o.skew||1),f=o.f0*Math.pow(o.f1/o.f0,C.r()),tau=C.rr(o.tau0,o.tau1),
   g=C.rr(o.g0,o.g1)*(o.fall?Math.exp(-(t-o.t0)/o.fall):1);
  let x=C.white(N(tau*7));x=L(flt(x,'bp',f,o.q||3),.5);ex(x,tau);add(y,x,g,t)}
 return y}
/* ランダムな長さでON/OFFするゲート(導火線・放電のパチパチ感)。周期を揺らして音程感を消す */
function gate(C,x,rate,p,lo){let i=0,g=1;while(i<x.length){const h=Math.max(1,Math.round(SR/rate*C.rr(.4,1.8)));g=C.r()<p?1:C.r()*lo;for(let j=0;j<h&&i<x.length;j++)x[i++]*=g}return x}
/* 電気のアーク(放電): ランダムに途切れる高域ノイズ + うなり + 下降チャープ + 破裂音 */
function arc(C,dur,o){
 o=o||{};const n=N(dur),y=zero(dur);
 let x=C.white(n);x=L(flt(x,'hp',o.hp||1800,.7),.5);
 x=gate(C,x,o.rate||900,.55,.22);
 ex(x,dur*.38,.0008);add(y,x,1);
 let b=osc(n,t=>(o.f0||118)*(1-.28*t/dur),'saw');b=L(flt(b,'lp',4200,.7),.5);sat(b,4);ex(b,dur*.42,.002);add(y,b,o.buzz==null?.4:o.buzz);
 let c=osc(N(.08),decay(4300,420,.02),'sin');ex(c,.03,.0005);add(y,c,o.chirp==null?.45:o.chirp);
 let s=C.white(N(.012));s=L(flt(s,'hp',3000,.7),.5);ex(s,.0022);add(y,s,.8);
 return y}
/* 爆発(small/big) */
function explosion(C,big){
 const k=big?1.5:1,T=big?2.9:1.9,y=zero(T);
 add(y,blast(C,{T,crack:.95,crackTau:.012*k,crackHp:1200,body:1.2,bodyTau:.09*k,bodyF0:7000,bodyF1:700,bodyFT:.12*k,
  boom:1.4,bf0:big?82:112,bf1:big?24:34,bfT:.16*k,boomTau:.38*k,drive:2.3,rum:.95,rumTau:.42*k,rumF:260}));
 let x=C.pink(N(1.5*k));x=L(flt(x,'lp',decay(3800,260,.28*k),.7),.5);ex(x,.4*k,.01);add(y,x,.8);
 scatter(C,y,{n:big?28:15,t0:.08,t1:big?1.7:.95,skew:1.6,f0:600,f1:4200,q:3,tau0:.006,tau1:.02,g0:.12,g1:.42,fall:big?.7:.4});
 return echo(verb(y,{rt:big?1.5:1.0,damp:.45,wet:.3,pre:.01,size:big?1.3:1}),[[big?.3:.21,.16,2500],[big?.62:.43,.08,1800]])}

/* ---------- 仕上げ: DC除去・無音トリム・音量そろえ(最も大きい80ms区間のRMS基準)・ソフトクリップ ---------- */
function fin(x,o){
 o=o||{};let y=flt(flt(x,'hp',o.hp||30,.7),'lp',o.lp||11000,.6),pk=0;
 for(let i=0;i<y.length;i++){const a=Math.abs(y[i]);if(a>pk)pk=a}
 if(pk<1e-7)return new Float32Array(16);
 let end=y.length;const thr=pk*.003;while(end>64&&Math.abs(y[end-1])<thr)end--;
 y=y.slice(0,Math.min(y.length,end+N(.02)));
 const fo=Math.min(y.length>>1,N(o.fo||.035));for(let i=0;i<fo;i++)y[y.length-1-i]*=i/fo;
 const fi=Math.min(y.length>>1,N(.0004));for(let i=0;i<fi;i++)y[i]*=i/fi;
 const W=Math.min(N(.08),y.length),H=N(.02),ps=new Float64Array(y.length+1);for(let i=0;i<y.length;i++)ps[i+1]=ps[i]+y[i]*y[i];
 let mx=0;for(let s=0;s+W<=y.length;s+=H){const r=Math.sqrt((ps[s+W]-ps[s])/W);if(r>mx)mx=r}
 const g=dBv(o.lv==null?-15:o.lv)/Math.max(mx,1e-6);
 for(let i=0;i<y.length;i++){const v=y[i]*g,a=Math.abs(v);y[i]=a<.72?v:Math.sign(v)*(.72+.28*Math.tanh((a-.72)/.28))}
 return y}

/* ====================================================================
   各キャラ・各技の音のレシピ
   def(名前, 目標音量dB(最も大きい80ms区間のRMS), レシピ関数, オプション)
     pv=再生ごとの音程ゆらぎ(±) / mx=同時に鳴らせる数 / vr=バリエーション数
     st=連続再生の1発目に使う別名, sg=「連続」とみなす間隔(秒)
   ==================================================================== */
const DEF={};
const def=(name,lv,f,o)=>{DEF[name]=Object.assign({f,lv,pv:.04,mx:6,vr:1},o||{})};

/* ============ エルゼ : ショットガン ============ */
/* 通常: 5発の散弾。銃口の衝撃波(クラック)→爆風→低い爆発音→部屋の反響→ポンプ操作の金属音 */
def('elzeShot',-14,C=>{
 const y=zero(1.6);
 const b=blast(C,{T:.9,crack:1,crackTau:.008,crackHp:1800,body:1.15,bodyTau:.05,bodyF0:9000,bodyF1:1000,bodyFT:.06,boom:1.1,bf0:150,bf1:48,bfT:.07,boomTau:.13,drive:2.2,rum:.55,rumTau:.2,rumF:380});
 add(y,echo(verb(b,{rt:.8,damp:.5,wet:.35,pre:.008}),[[.14,.22,2800],[.33,.11,2200]]));
 const clk=(t,f,g)=>{let x=C.white(N(.03));x=L(flt(x,'bp',f,2.2),.5);ex(x,.006);add(y,x,g,t);add(y,bell(.09,f*1.35,[[1,.5,.02],[2.3,.25,.011]],C.r),g*.6,t)};
 clk(.42,1700,.3);clk(.53,2300,.36);
 return y},{pv:.03,mx:4});

/* ウルト: スーパースター。9発の星弾。より重い爆風 + 星がきらめきながら散る */
def('elzeStar',-12,C=>{
 const y=zero(2.0);
 const b=blast(C,{T:1.0,crack:1,crackTau:.01,crackHp:1500,body:1.3,bodyTau:.075,bodyF0:8000,bodyF1:800,bodyFT:.09,boom:1.3,bf0:118,bf1:36,bfT:.1,boomTau:.22,drive:2.4,rum:.7,rumTau:.3,rumF:320});
 add(y,echo(verb(b,{rt:1.0,damp:.45,wet:.33,pre:.01}),[[.16,.2,2600],[.36,.1,2000]]));
 [1568,2093,2637,3136,4186].forEach((f,i)=>add(y,bell(.7,f*(1+C.rr(-.004,.004)),[[1,1,.3],[2.01,.3,.16],[3.02,.12,.09]],C.r),.2,.015+i*.028));
 let x=C.white(N(.45));x=L(flt(x,'bp',sweep(900,5200,.36),1.4),.5);sh(x,[[0,0],[.05,1],[.2,.7],[.45,0]]);add(y,x,.42,.02);
 return y},{pv:.03,mx:3});

/* ============ スーリシャム : 魔導弾 ============ */
/* 通常: 魔力が弾けて飛び出す音。下降するFMチャープ(=弾が飛ぶ)+金属的な魔力のリング+風切り+胸に響く低音 */
def('magicBolt',-21,C=>{
 const y=zero(.9);
 let x=C.white(N(.02));x=L(flt(x,'bp',3800,1.2),.5);ex(x,.003);add(y,x,.45);
 x=osc(N(.28),decay(2300,620,.03),'sin',{r:1.41,i:t=>.5+3*Math.exp(-t/.05)});ex(x,.075,.001);add(y,x,.8);
 x=osc(N(.22),decay(1150,310,.035),'tri');ex(x,.06,.001);add(y,x,.3);
 x=bell(.8,880,[[1,.35,.32],[2.76,.2,.2],[5.4,.12,.12],[8.93,.06,.07]],C.r);mul(x,t=>1+.25*Math.sin(t*PI2*14));add(y,x,.55,.006);
 x=C.white(N(.2));x=L(flt(x,'bp',sweep(600,2800,.14),1.6),.5);sh(x,[[0,0],[.02,1],[.07,.6],[.2,0]]);add(y,x,.5);
 x=osc(N(.15),decay(190,70,.03),'sin');ex(x,.06,.001);add(y,x,.55);
 return verb(y,{rt:1.1,damp:.3,wet:.28,pre:.012})},{pv:.05,mx:8,vr:2});

/* ウルト: 魔導バースト。爆発的な衝撃とともに撃ち出す連射(12発)。1発を短く重くして連射でも濁らない */
def('magicBurst',-19,C=>{
 const y=zero(.9);
 let x=C.white(N(.18));x=L(flt(x,'lp',decay(7500,800,.04),.8),.5);ex(x,.045);add(y,x,.85);
 x=C.white(N(.02));x=L(flt(x,'bp',3000,1),.5);ex(x,.003);add(y,x,.5);
 x=osc(N(.3),decay(160,44,.045),'sin');ex(x,.1,.001);sat(x,2.2);add(y,x,1);
 x=osc(N(.22),decay(1700,300,.035),'sin',{r:1.41,i:t=>.4+2.6*Math.exp(-t/.04)});ex(x,.06,.001);add(y,x,.75);
 x=bell(.45,660,[[1,.35,.2],[2.76,.2,.12],[5.4,.1,.07]],C.r);add(y,x,.5,.004);
 x=C.white(N(.12));x=L(flt(x,'bp',sweep(500,2400,.09),1.5),.5);sh(x,[[0,0],[.015,1],[.12,0]]);add(y,x,.4);
 return verb(y,{rt:.55,damp:.4,wet:.16,pre:.006})},{pv:.05,mx:12,vr:2});

/* ============ ゴウエモン : 拳 ============ */
/* 通常: 空気を押しのける風切り → 重い拳の衝撃(ドンッ)→ 衝撃波の低い余韻 */
def('goeFist',-14,C=>{
 const y=zero(.9);
 let x=C.white(N(.14));x=L(flt(x,'bp',sweep(350,1600,.1),1.2),.5);sh(x,[[0,0],[.05,1],[.1,.8],[.14,0]]);add(y,x,.5);
 x=osc(N(.5),decay(160,52,.05),'sin');ex(x,.11,.002);sat(x,1.6);add(y,x,1.2,.09);
 x=C.white(N(.4));x=L(flt(x,'lp',1100,.8),.5);ex(x,.05);add(y,x,.7,.09);
 x=C.white(N(.03));x=L(flt(x,'hp',2000,.7),.5);ex(x,.004);add(y,x,.25,.09);
 x=C.brown(N(1));x=L(flt(x,'lp',220,.7),.5);ex(x,.2,.01);add(y,x,.45,.1);
 return verb(y,{rt:.5,damp:.5,wet:.12,pre:.006})},{pv:.04,mx:4});

/* ジャンプの踏み込み: 地面を蹴る低い音 + 空気を切って上昇する風 */
def('goeLeap',-24,C=>{
 const y=zero(.7);
 let x=osc(N(.3),decay(125,68,.04),'sin');ex(x,.08,.002);sat(x,1.5);add(y,x,.8);
 x=C.white(N(.55));x=L(flt(x,'bp',sweep(250,1500,.4),1.1),.5);sh(x,[[0,0],[.08,1],[.2,.8],[.5,0]]);add(y,x,.6,.02);
 x=C.white(N(.05));x=L(flt(x,'lp',900,.8),.5);ex(x,.012);add(y,x,.5);
 return y},{pv:.04,mx:3});

/* ウルト(着地): ボディプレス。地面を砕く重低音 + 瓦礫が飛び散る */
def('goeSlam',-10,C=>{
 const y=zero(2.4);
 add(y,blast(C,{T:2.2,crack:.6,crackTau:.01,crackHp:1500,body:1.0,bodyTau:.14,bodyF0:5000,bodyF1:250,bodyFT:.14,boom:1.4,bf0:76,bf1:28,bfT:.18,boomTau:.55,drive:2.5,rum:.85,rumTau:.45,rumF:170}));
 let x=C.white(N(.4));x=L(flt(x,'bp',900,1),.5);ex(x,.06);add(y,x,.5,.005);
 scatter(C,y,{n:16,t0:.12,t1:1.2,skew:1.8,f0:600,f1:3500,q:4,tau0:.006,tau1:.016,g0:.12,g1:.4,fall:.5});
 return verb(y,{rt:1.1,damp:.5,wet:.22,pre:.01,size:1.1})},{pv:.03,mx:2});

/* ============ アカリリュウ : 亡霊の狙撃 ============ */
/* 通常: 長射程のライフル。超音速のクラック → 銃口の爆風 → 低い発射音 → 遠くへ響く反響。ほんのり幽霊の息づかい */
def('akariSnipe',-13.5,C=>{
 const y=zero(2.0);
 let b=blast(C,{T:.7,crack:1.25,crackTau:.006,crackHp:1800,body:.95,bodyTau:.04,bodyF0:9000,bodyF1:1200,bodyFT:.05,boom:.9,bf0:100,bf1:50,bfT:.08,boomTau:.22,drive:1.8,rum:.3,rumTau:.2,rumF:300});
 add(y,echo(verb(b,{rt:1.5,damp:.45,wet:.34,pre:.02,size:1.2}),[[.21,.28,3000],[.47,.16,2400],[.82,.09,1800]]));
 let x=C.white(N(.3));x=L(flt(x,'bp',sweep(4800,1800,.25),5),.5);ex(x,.09,.002);add(y,x,.16,.01);
 x=osc(N(1.0),t=>1000+620*(t/1.0)+16*Math.sin(t*PI2*5.5),'sin');sh(x,[[0,0],[.25,1],[.5,.6],[1,0]]);add(y,x,.06,.03);
 x=C.white(N(.9));x=L(flt(x,'bp',1300,9),.5);sh(x,[[0,0],[.3,1],[.9,0]]);add(y,x,.1,.05);
 return y},{pv:.03,mx:3});

/* ウルト(ポピンズ): 傘がぽんっと開き、ふわっと跳び上がる。かわいい上昇音と爆弾を置く小さな金属音 */
def('poppins',-19,C=>{
 const y=zero(1.5);
 let x=osc(N(.25),decay(520,160,.03),'sin');ex(x,.07,.001);add(y,x,.9);
 x=C.white(N(.15));x=L(flt(x,'bp',1500,1),.5);ex(x,.03);add(y,x,.5);
 x=C.white(N(.4));x=L(flt(x,'hp',600,.7),.5);mul(x,t=>.5+.5*Math.sin(t*PI2*45)*Math.exp(-t/.1));ex(x,.12,.005);add(y,x,.4,.02);
 x=C.white(N(.7));x=L(flt(x,'bp',sweep(300,2400,.5),1.1),.5);sh(x,[[0,0],[.1,1],[.3,.9],[.7,0]]);add(y,x,.6,.03);
 x=osc(N(.6),t=>600*Math.pow(2.5,Math.min(1,t/.35))*(1+.015*Math.sin(t*PI2*6)),'sin');sh(x,[[0,0],[.04,1],[.35,.7],[.6,0]]);add(y,x,.16,.05);
 add(y,bell(.7,2093,[[1,1,.45],[2.76,.3,.2]],C.r),.12,.09);add(y,bell(.7,2637,[[1,1,.45],[2.76,.3,.2]],C.r),.1,.15);
 for(let i=0;i<4;i++){let t=C.white(N(.05));t=L(flt(t,'bp',2800+i*160,5),.5);ex(t,.01);add(y,t,.3,.12+i*.07)}
 return verb(y,{rt:.8,damp:.4,wet:.18,pre:.008})},{pv:.03,mx:2});

/* ============ ユニバード : 炎 ============ */
/* 通常: 火炎放射。乱流ガスの低いゴォーという轟音 + 高域のシュー + ぱちぱちという火花。
   Hann窓の0.34秒の粒を0.1秒おきに重ねて「途切れない連続音」にする(連射なので) */
function flameBody(C,n){
 const y=new Float32Array(n);
 add(y,L(flt(C.pink(n),'lp',1500,.7),.5),.9);add(y,L(flt(C.brown(n),'lp',260,.8),.5),1.1);add(y,L(flt(C.white(n),'bp',3000,.8),.5),.28);
 const m=L(flt(C.white(n),'lp',22,.7),.5);mul(y,(t,i)=>Math.max(.2,1+.7*m[i]));
 for(let k=0;k<Math.round(n/SR*30);k++){let x=C.white(N(.003));x=L(flt(x,'hp',1800,.7),.5);ex(x,.0012);add(y,x,C.rr(.12,.45),C.rr(0,n/SR-.01))}
 return y}
def('flameJet',-25,C=>{
 const n=N(.34),y=flameBody(C,n);for(let i=0;i<n;i++)y[i]*=.5-.5*Math.cos(PI2*i/(n-1));return y},
 {pv:.05,mx:6,vr:3,st:'flameStart',sg:.3});
/* 1発目だけ: ボッと着火する音 + 立ち上がる轟音 */
def('flameStart',-22,C=>{
 const T=.6,y=zero(T);
 let x=osc(N(.4),decay(72,46,.08),'sin');ex(x,.14,.004);sat(x,2);add(y,x,.8);
 x=C.white(N(.4));x=L(flt(x,'lp',decay(2600,700,.1),.8),.5);ex(x,.16,.012);add(y,x,.9);
 const b=flameBody(C,N(.55));sh(b,[[0,0],[.05,.8],[.35,.8],[.55,0]]);add(y,b,.9,.02);
 return y},{pv:.03,mx:2});

/* ウルト: 燃料オイルを撒く。液体がべちゃっと広がる音 + どろっとした気泡のぼこぼこ */
def('oilSpill',-18,C=>{
 const y=zero(1.4);
 let x=C.white(N(.45));x=L(flt(flt(x,'bp',700,.8),'lp',2200,.7),.5);ex(x,.1,.006);add(y,x,.9);
 for(let k=0;k<7;k++){const f0=C.rr(170,430),t=C.rr(.03,.65),g=C.rr(.3,.6);x=osc(N(.2),s=>f0*(1+1.2*Math.min(1,s/.05)),'sin');ex(x,.04,.002);add(y,x,g,t)}
 x=C.pink(N(.9));x=L(flt(x,'lp',900,.8),.5);mul(x,t=>.65+.35*Math.sin(t*PI2*5.3+1));ex(x,.35,.03);add(y,x,.4,.05);
 x=C.white(N(.5));x=L(flt(x,'hp',5000,.7),.5);ex(x,.2);add(y,x,.1,.05);
 return verb(y,{rt:.5,damp:.5,wet:.12,pre:.005})},{pv:.04,mx:2});

/* オイルに着火: ボワッと燃え広がる */
def('ignite',-17,C=>{
 const y=zero(1.1);
 let x=C.white(N(.8));x=L(flt(x,'lp',decay(3200,520,.25),.8),.5);ex(x,.25,.02);add(y,x,.95);
 x=osc(N(.4),decay(92,58,.1),'sin');ex(x,.15,.005);sat(x,2);add(y,x,.7);
 add(y,flameBody(C,N(.8)),.35,.05);return y},{pv:.04,mx:2});

/* ============ グレナーデ : ダイナマイト ============ */
/* 導火線のシュワシュワ(火花)の部品 */
function fuse(C,dur){const n=N(dur);let x=C.white(n);x=gate(C,L(flt(x,'hp',3200,.7),.5),110,.6,.25);
 for(let k=0;k<Math.round(dur*60);k++){let s=C.white(N(.002));s=L(flt(s,'hp',4500,.7),.5);ex(s,.0008);add(x,s,C.rr(.4,1),C.rr(0,dur-.01))}
 return sh(x,[[0,.2],[.05,1],[dur*.8,.8],[dur,0]])}
/* 通常: ダイナマイトをぽいっと投げる。投げる風切り + 手元の放り + 導火線の火花 */
def('dynaThrow',-22,C=>{
 const y=zero(.8);
 let x=C.white(N(.3));x=L(flt(x,'bp',sweep(400,1100,.2),1),.5);sh(x,[[0,0],[.08,1],[.18,.6],[.3,0]]);add(y,x,.45);
 x=osc(N(.2),decay(130,80,.05),'sin');ex(x,.05,.002);add(y,x,.5);
 x=C.white(N(.05));x=L(flt(x,'lp',1500,.8),.5);ex(x,.01);add(y,x,.35);
 add(y,fuse(C,.55),.45,.02);
 return y},{pv:.05,mx:4,vr:2});
/* ウルト: 巨大な樽爆弾。重い樽を放り上げる低い音 + 樽の胴鳴り + 大きな風切り + 導火線 */
def('barrelThrow',-17,C=>{
 const y=zero(1.2);
 let x=osc(N(.4),decay(95,45,.06),'sin');ex(x,.16,.002);sat(x,1.8);add(y,x,1);
 x=C.white(N(.25));x=L(flt(x,'lp',700,.8),.5);ex(x,.08);add(y,x,.6);
 for(const f of[180,320,520]){let r=C.white(N(.03));r=L(r,.5);let z=flt(r,'bp',f,7);ex(z,.1);add(y,L(z,.5),.35,.005)}
 x=C.white(N(.7));x=L(flt(x,'bp',sweep(250,800,.5),1),.5);sh(x,[[0,0],[.12,1],[.3,.8],[.7,0]]);add(y,x,.6);
 add(y,bell(.4,520,[[1,.5,.1],[2.27,.3,.06],[4.43,.2,.04]],C.r),.15,.01);
 add(y,fuse(C,.8),.5,.03);
 return verb(y,{rt:.5,damp:.5,wet:.12,pre:.005})},{pv:.03,mx:2});

/* 爆発(ダイナマイト/樽/地雷/爆弾): 衝撃波+爆風+低音+轟音+飛び散る破片+反響 */
def('boom',-10,C=>explosion(C,false),{pv:.07,mx:6,vr:2});
def('boomBig',-8,C=>explosion(C,true),{pv:.04,mx:2});

/* ============ エマ : 手裏剣 ============ */
/* 通常: 4枚を扇状に投げる。1枚ごとに鋭い風切り「シュッ」+ 金属の細い余韻 */
def('shuriken',-22,C=>{
 const y=zero(.35);
 let x=C.white(N(.12));x=L(flt(x,'bp',sweep(2200,6200,.06),2.5),.5);ex(x,.035,.008);add(y,x,.7);
 x=C.white(N(.1));x=L(flt(x,'hp',4000,.7),.5);ex(x,.03);add(y,x,.25);
 add(y,bell(.3,3150,[[1,.14,.09],[1.37,.1,.06],[2.16,.06,.04]],C.r),1);
 x=osc(N(.08),decay(600,300,.02),'sin');ex(x,.02,.001);add(y,x,.2);
 return y},{pv:.06,mx:8,vr:2});
/* ウルト(煙玉): ぽんっと破裂 → しゅうう…と煙が広がる + 布がはためく */
def('smokeBomb',-18,C=>{
 const y=zero(1.6);
 let x=osc(N(.3),decay(280,80,.03),'sin');ex(x,.06,.001);sat(x,1.6);add(y,x,.8);
 x=C.white(N(.25));x=L(flt(x,'lp',3000,.8),.5);ex(x,.035);add(y,x,.8);
 x=C.pink(N(1.3));x=L(flt(x,'bp',sweep(2800,1100,1.0),.7),.5);sh(x,[[0,0],[.03,1],[.4,.8],[1.3,0]]);add(y,x,.6);
 x=C.white(N(.5));x=L(flt(x,'hp',500,.7),.5);mul(x,t=>.6+.4*Math.sin(t*PI2*(22+t*8)));ex(x,.15,.01);add(y,x,.25,.03);
 x=C.brown(N(.8));x=L(flt(x,'lp',200,.7),.5);ex(x,.2,.01);add(y,x,.5);
 return verb(y,{rt:.6,damp:.5,wet:.15,pre:.006})},{pv:.04,mx:2});

/* ============ アルタオーロ : 氷 ============ */
/* 通常: 氷のコーンを投げる。冷たい風切り + ガラスのような高い響き + 雪を踏むようなさくさく音 */
def('iceCone',-21,C=>{
 const y=zero(.8);
 let x=C.white(N(.2));x=L(flt(x,'bp',sweep(3000,8000,.12),1.8),.5);ex(x,.06,.01);add(y,x,.5);
 add(y,bell(.6,2637*(1+C.rr(-.01,.01)),[[1,.28,.22],[2.32,.2,.14],[4.25,.12,.1],[6.63,.08,.07]],C.r),1,.004);
 for(let k=0;k<12;k++){let s=C.white(N(.004));s=L(flt(s,'hp',6000,.7),.5);ex(s,.0014);add(y,s,C.rr(.08,.2),C.rr(.01,.28))}
 x=C.white(N(.1));x=L(flt(x,'lp',1200,.8),.5);ex(x,.04);add(y,x,.4);
 x=osc(N(.1),decay(220,110,.04),'sin');ex(x,.04,.001);add(y,x,.35);
 return verb(y,{rt:.9,damp:.15,wet:.2,pre:.008})},{pv:.05,mx:5,vr:2});

/* ウルト(投げる): シロップ缶。缶の中で液体がちゃぷちゃぷ + ブリキの音 + 放り投げる風切り */
def('syrupCan',-18,C=>{
 const y=zero(1.2);
 let x=C.white(N(.7));x=L(flt(x,'bp',sweep(350,1300,.5),1),.5);sh(x,[[0,0],[.1,1],[.3,.8],[.7,0]]);add(y,x,.5);
 x=C.pink(N(.7));x=L(flt(x,'bp',t=>1100+600*Math.sin(t*PI2*5.2),1.2),.5);mul(x,t=>.6+.4*Math.sin(t*PI2*5.2+1.6));ex(x,.3,.01);add(y,x,.45,.02);
 add(y,bell(.4,650,[[1,.5,.1],[2.27,.3,.06],[4.23,.2,.04]],C.r),.2,0);add(y,bell(.4,740,[[1,.5,.1],[2.27,.3,.06],[4.23,.2,.04]],C.r),.14,.19);
 x=osc(N(.2),decay(150,70,.04),'sin');ex(x,.07,.002);add(y,x,.5);
 return y},{pv:.04,mx:2});
/* ウルト(着地): 缶が地面に当たり、シロップがはじけて一気に凍りつく。きらきらと氷の面が広がる */
def('iceField',-13,C=>{
 const y=zero(2.2);
 add(y,bell(.8,380,[[1,.5,.35],[2.29,.3,.2],[4.0,.2,.12],[6.2,.12,.08]],C.r),.55);
 let x=C.white(N(.02));x=L(flt(x,'hp',2000,.7),.5);ex(x,.005);add(y,x,.5);
 x=C.white(N(.3));x=L(flt(x,'bp',1800,1),.5);ex(x,.08);add(y,x,.6);
 x=C.white(N(.5));x=L(flt(x,'lp',600,.8),.5);ex(x,.12);add(y,x,.4,.02);
 x=osc(N(.5),decay(88,50,.1),'sin');ex(x,.2,.003);sat(x,1.8);add(y,x,.7);
 for(let k=0;k<44;k++){const t=.08+1.1*Math.pow(C.r(),1.2);let s=C.white(N(.005));s=L(flt(s,'hp',C.rr(4500,7500),.7),.5);ex(s,.0016);add(y,s,C.rr(.1,.3)*Math.exp(-t*.7),t)}
 [3135,4186,5274].forEach((f,i)=>{let b=bell(1.0,f,[[1,1,.5],[2.32,.2,.25]],C.r);sh(b,[[0,0],[.3,1],[1,.6]]);add(y,b,.1,.1+i*.09)});
 return verb(y,{rt:1.2,damp:.2,wet:.22,pre:.01})},{pv:.03,mx:2});
/* 凍結(敵が凍りつく): 氷が張る「ピキッ」+ ガラスの響き + 固まる鈍い音 */
def('freeze',-14,C=>{
 const y=zero(1.4);
 let x=C.white(N(.06));x=L(flt(x,'hp',2500,.7),.5);ex(x,.012);add(y,x,.7);
 add(y,bell(.9,2200,[[1,.3,.4],[1.43,.2,.25],[2.23,.12,.15],[3.1,.08,.09]],C.r),1,.004);
 x=osc(N(.3),decay(125,60,.05),'sin');ex(x,.1,.002);sat(x,1.6);add(y,x,.6);
 for(let k=0;k<16;k++){let s=C.white(N(.004));s=L(flt(s,'hp',C.rr(4000,7500),.7),.5);ex(s,.0014);add(y,s,C.rr(.1,.3),C.rr(.03,.6))}
 return verb(y,{rt:.8,damp:.2,wet:.2,pre:.008})},{pv:.04,mx:3});

/* ============ アルトマーレ : 医療 ============ */
/* 通常: 空気圧式の注射ダート。プシュッという空気の抜け + ダートが飛ぶ細い風切り + 小さな金属音 */
def('nurseDart',-22,C=>{
 const y=zero(.45);
 let x=C.white(N(.12));x=L(flt(flt(x,'hp',1200,.7),'lp',6500,.7),.5);ex(x,.03,.002);add(y,x,.7);
 x=osc(N(.1),decay(300,120,.03),'sin');ex(x,.03,.001);add(y,x,.35);
 x=osc(N(.2),decay(3200,2200,.08),'sin');ex(x,.06,.004);add(y,x,.12,.02);
 add(y,bell(.1,2600,[[1,1,.015]],C.r),.2,.004);
 return y},{pv:.06,mx:5});
/* ウルト(ナースコール): 病院のナースコールのような「ピンポーン」2音のチャイム + 癒やしのきらめきが広がる */
def('nurseCall',-14,C=>{
 const y=zero(2.6),bp=[[1,.5,.9],[2.0,.18,.5],[2.76,.15,.35],[4.07,.08,.2],[5.4,.05,.12]];
 add(y,bell(1.6,1318.5,bp,C.r),.55);add(y,bell(2.0,1046.5,bp,C.r),.6,.3);
 [523.3,659.3,784,987.8,1174.7].forEach((f,i)=>{[1,1.002].forEach(d=>{let p=osc(N(1.8),f*d,'sin');sh(p,[[0,0],[.35,1],[.9,.7],[1.8,0]]);add(y,p,.05,.1+i*.02)})});
 for(let k=0;k<14;k++){add(y,bell(.4,C.rr(3000,6200),[[1,1,.12],[2.4,.2,.06]],C.r),C.rr(.06,.14),.2+C.r()*1.3)}
 let x=C.white(N(.7));x=L(flt(x,'bp',sweep(800,3500,.5),1.2),.5);sh(x,[[0,0],[.2,1],[.7,0]]);add(y,x,.22);
 x=osc(N(.3),decay(110,70,.05),'sin');ex(x,.12,.004);add(y,x,.35);
 return verb(y,{rt:1.6,damp:.3,wet:.3,pre:.012})},{pv:.015,mx:2});

/* ============ ヴァルアフィ : 鉄 ============ */
/* 通常: 鉄の籠手での素早い3連パンチ。風切り + 鈍い衝撃 + 鉄の金属的な響き */
def('ironFist',-14.5,C=>{
 const y=zero(.7);
 let x=C.white(N(.1));x=L(flt(x,'bp',sweep(600,2800,.08),1.3),.5);sh(x,[[0,0],[.025,1],[.06,.6],[.1,0]]);add(y,x,.5);
 x=osc(N(.4),decay(135,60,.04),'sin');ex(x,.08,.002);sat(x,1.7);add(y,x,1,.06);
 x=C.white(N(.2));x=L(flt(x,'lp',1700,.8),.5);ex(x,.035);add(y,x,.6,.06);
 add(y,bell(.4,680,[[1,.28,.14],[2.53,.18,.09],[4.33,.1,.06]],C.r),1,.06);
 x=C.white(N(.01));x=L(flt(x,'hp',2500,.7),.5);ex(x,.0025);add(y,x,.4,.06);
 return verb(y,{rt:.4,damp:.5,wet:.1,pre:.004})},{pv:.05,mx:5,vr:2});
/* ウルト(アイアンガード): 鋼鉄の盾板を打ち鳴らす「ガァン」+ エネルギーが立ち上がる唸り + 重く固まる低音 */
def('ironGuard',-13,C=>{
 const y=zero(2.0);
 add(y,bell(1.5,310,[[1,.45,.7],[2.52,.3,.5],[4.3,.25,.35],[6.5,.18,.25],[9.3,.12,.15]],C.r),.6);
 let x=C.white(N(.03));x=L(flt(x,'hp',1500,.7),.5);ex(x,.006);add(y,x,.55);
 x=osc(N(1.5),t=>110*Math.pow(2,Math.min(1,t/.5)),'saw');x=L(flt(x,'lp',1600,.8),.5);mul(x,t=>1+.2*Math.sin(t*PI2*9));sh(x,[[0,0],[.15,1],[.6,.55],[1.5,0]]);sat(x,1.5);add(y,x,.35);
 x=osc(N(.5),decay(98,55,.06),'sin');ex(x,.16,.003);sat(x,1.9);add(y,x,.9);
 x=C.white(N(.9));x=L(flt(x,'bp',sweep(1000,5000,.6),1.2),.5);sh(x,[[0,0],[.3,1],[.55,.6],[.9,0]]);add(y,x,.18);
 return verb(y,{rt:1.0,damp:.4,wet:.2,pre:.01})},{pv:.02,mx:2});

/* ============ G1(id0〜9)共通の当たり音など: 旧合成音のみだったものをSFXE化 ============
   hit=弾が当たる音(全キャラ共通で呼ばれる) / punch=ゴウエモン・ヴァルアフィの拳が当たる音
   flame=ユニバードのオイル炎・ブッシュが燃える音 / crack=壁が壊れる音(ゴウエモン着地・樽など)
   ※mp3指定(MPS/MSFB)の音名は一切触っていない。呼び出し側は従来の snd('hit') 等のまま。 */
/* hit: 肉に当たる鈍い衝撃(短いノイズの破裂+体の共鳴の低いドン)。頻繁に鳴るので短く・控えめに */
def('hit',-20,C=>{
 const y=zero(.45);
 let x=C.white(N(.05));x=L(flt(x,'lp',decay(3200,700,.012),.8),.5);ex(x,.012);add(y,x,.8);
 x=C.white(N(.16));x=L(flt(x,'bp',650,1),.5);ex(x,.035,.001);add(y,x,.65);
 x=osc(N(.3),decay(230,92,.025),'sin');ex(x,.07,.001);sat(x,1.7);add(y,x,.9);
 x=C.white(N(.008));x=L(flt(x,'hp',3500,.7),.5);ex(x,.0018);add(y,x,.3);
 return verb(y,{rt:.28,damp:.55,wet:.1,pre:.003})},{pv:.07,mx:8,vr:3});
/* punch: 鉄/拳の重い一撃。革と肉の衝撃+深い低音+わずかな金属の余韻(ヴァルアフィの籠手) */
def('punch',-16,C=>{
 const y=zero(.7);
 let x=C.white(N(.07));x=L(flt(x,'lp',decay(2600,420,.016),.8),.5);ex(x,.016);add(y,x,.95);
 x=C.white(N(.22));x=L(flt(x,'bp',480,.9),.5);ex(x,.05,.001);add(y,x,.8);
 x=osc(N(.45),decay(168,46,.04),'sin');ex(x,.11,.0015);sat(x,2);add(y,x,1.15);
 x=C.brown(N(.6));x=L(flt(x,'lp',200,.7),.5);ex(x,.16,.006);add(y,x,.5,.01);
 add(y,bell(.3,720,[[1,.16,.07],[2.53,.09,.045]],C.r),.55,.004);
 return verb(y,{rt:.4,damp:.5,wet:.12,pre:.004})},{pv:.06,mx:6,vr:3});
/* flame: 燃え広がる炎のゴォー+パチパチ。連続音の粒(Hann窓)にして重なっても途切れない */
def('flame',-26,C=>{
 const n=N(.42),y=flameBody(C,n);for(let i=0;i<n;i++)y[i]*=.5-.5*Math.cos(PI2*i/(n-1));return y},
 {pv:.05,mx:5,vr:2});
/* crack: 石壁が砕ける音。亀裂のパチッ→崩れる瓦礫のガラガラ→低い地響き */
def('crack',-14,C=>{
 const y=zero(1.5);
 let x=C.white(N(.05));x=L(flt(x,'hp',1600,.7),.5);ex(x,.008);add(y,x,.85);
 x=C.white(N(.4));x=L(flt(x,'lp',decay(4200,500,.07),.8),.5);ex(x,.09,.002);add(y,x,1);
 x=osc(N(.5),decay(128,44,.06),'sin');ex(x,.16,.002);sat(x,2);add(y,x,.95,.01);
 x=C.brown(N(1.1));x=L(flt(x,'lp',240,.7),.5);ex(x,.3,.01);add(y,x,.6,.02);
 scatter(C,y,{n:18,t0:.03,t1:.85,skew:1.5,f0:700,f1:4200,q:3.5,tau0:.005,tau1:.018,g0:.14,g1:.45,fall:.45});
 return verb(y,{rt:.7,damp:.5,wet:.18,pre:.006})},{pv:.05,mx:4,vr:2});

/* ============ 壁崩壊の素材別音(brkT/bushT から素材で選んで鳴らす。mp3指定なし) ============
   crack=岩(洞窟・砂漠) / brkWood=木箱・樽 / brkCrystal=結晶 / brkCookie=クッキー壁 /
   brkCandy=ロリポップ / brkSoft=マシュマロ・さくらんぼ・サボテン / brkPlastic=おもちゃのブロック・サイコロ・駒 /
   brkIce=アイスブロック / brkGift=プレゼント / brkLeaf=ブッシュ */
/* brkWood: 木が割れる音。乾いた割れ目+板の共鳴(低い木の胴鳴り)+木片のぱらぱら */
def('brkWood',-15,C=>{
 const y=zero(1.1);
 let x=C.white(N(.04));x=L(flt(x,'hp',900,.7),.5);ex(x,.006);add(y,x,.8);
 x=C.white(N(.3));x=L(flt(x,'bp',decay(1800,500,.05),1.1),.5);ex(x,.07,.001);add(y,x,.95);
 add(y,bell(.5,196,[[1,.5,.09],[2.76,.28,.05],[5.4,.14,.025]],C.r),.8,.002);
 x=osc(N(.4),decay(140,58,.05),'sin');ex(x,.1,.001);sat(x,1.8);add(y,x,.7,.004);
 scatter(C,y,{n:14,t0:.02,t1:.6,skew:1.5,f0:600,f1:3200,q:3,tau0:.005,tau1:.016,g0:.12,g1:.4,fall:.35});
 return verb(y,{rt:.5,damp:.55,wet:.14,pre:.005})},{pv:.06,mx:4,vr:2});
/* brkCrystal: 結晶が砕ける音。高いベルの部分音が散らばって、ガラスのような余韻 */
def('brkCrystal',-17,C=>{
 const y=zero(1.3);
 let x=C.white(N(.03));x=L(flt(x,'hp',3200,.7),.5);ex(x,.005);add(y,x,.7);
 add(y,bell(.9,1560,[[1,.4,.22],[2.02,.3,.16],[2.94,.22,.11],[4.2,.14,.07],[5.9,.08,.04]],C.r),.9);
 add(y,bell(.7,2340,[[1,.3,.14],[2.7,.16,.08],[4.6,.08,.04]],C.r),.6,.015);
 scatter(C,y,{n:16,t0:.01,t1:.7,skew:1.4,f0:2600,f1:9000,q:6,tau0:.004,tau1:.014,g0:.1,g1:.34,fall:.4});
 return verb(y,{rt:.8,damp:.35,wet:.2,pre:.005})},{pv:.05,mx:4,vr:2});
/* brkCookie: クッキーが崩れる音。乾いてざくざくした高域の砕け+粉の落ちる音。低音は控えめ */
def('brkCookie',-17,C=>{
 const y=zero(.95);
 let x=C.white(N(.05));x=L(flt(x,'hp',1800,.7),.5);ex(x,.009);add(y,x,.85);
 x=C.white(N(.4));x=L(flt(x,'bp',decay(3600,1400,.06),.9),.5);ex(x,.08,.001);add(y,x,.9);
 x=C.pink(N(.6));x=L(flt(x,'lp',decay(2400,700,.12),.7),.5);ex(x,.16,.004);add(y,x,.5,.01);
 scatter(C,y,{n:20,t0:.015,t1:.65,skew:1.3,f0:1500,f1:6500,q:2.6,tau0:.004,tau1:.013,g0:.12,g1:.38,fall:.38});
 return verb(y,{rt:.4,damp:.6,wet:.1,pre:.004})},{pv:.07,mx:4,vr:2});
/* brkCandy: 硬い飴が割れる音。クッキーより高く澄んだ割れ+小さなベルの余韻 */
def('brkCandy',-16,C=>{
 const y=zero(1.0);
 let x=C.white(N(.03));x=L(flt(x,'hp',2600,.7),.5);ex(x,.006);add(y,x,.8);
 x=C.white(N(.25));x=L(flt(x,'bp',decay(4200,1800,.04),1.4),.5);ex(x,.055,.001);add(y,x,.85);
 add(y,bell(.6,1980,[[1,.32,.13],[2.4,.18,.08],[3.9,.1,.045]],C.r),.7,.004);
 scatter(C,y,{n:14,t0:.01,t1:.55,skew:1.4,f0:2200,f1:8000,q:5,tau0:.004,tau1:.012,g0:.1,g1:.32,fall:.35});
 return verb(y,{rt:.55,damp:.45,wet:.14,pre:.004})},{pv:.06,mx:4,vr:2});
/* brkSoft: マシュマロ・さくらんぼ・サボテンの柔らかい潰れ。低域のぽふっ+湿った潰れ音 */
def('brkSoft',-20,C=>{
 const y=zero(.8);
 let x=C.white(N(.22));x=L(flt(x,'lp',decay(1500,320,.05),.8),.5);ex(x,.07,.004);add(y,x,.9);
 x=osc(N(.3),decay(240,86,.045),'sin');ex(x,.09,.003);sat(x,1.5);add(y,x,.75,.005);
 x=C.pink(N(.45));x=L(flt(x,'bp',sweep(500,1500,.18),1.2),.5);ex(x,.14,.006);add(y,x,.45,.01);
 scatter(C,y,{n:7,t0:.03,t1:.4,skew:1.2,f0:500,f1:1600,q:2,tau0:.008,tau1:.02,g0:.08,g1:.22,fall:.3});
 return verb(y,{rt:.35,damp:.65,wet:.09,pre:.004})},{pv:.08,mx:4,vr:2});
/* brkPlastic: プラスチックのブロックが割れる音。中空のこんこんという胴鳴り+硬い割れ目 */
def('brkPlastic',-17,C=>{
 const y=zero(.95);
 let x=C.white(N(.03));x=L(flt(x,'hp',1400,.7),.5);ex(x,.005);add(y,x,.8);
 add(y,bell(.55,620,[[1,.5,.07],[1.9,.3,.045],[3.3,.16,.025],[5.1,.08,.014]],C.r),.95,.002);
 add(y,bell(.4,940,[[1,.3,.05],[2.6,.14,.028]],C.r),.55,.02);
 x=C.white(N(.2));x=L(flt(x,'bp',decay(2600,900,.04),1.2),.5);ex(x,.05,.001);add(y,x,.7,.003);
 scatter(C,y,{n:12,t0:.02,t1:.55,skew:1.5,f0:900,f1:4200,q:3.5,tau0:.004,tau1:.013,g0:.1,g1:.34,fall:.35});
 return verb(y,{rt:.45,damp:.55,wet:.12,pre:.004})},{pv:.06,mx:4,vr:2});
/* brkIce: 氷が砕ける音。鋭い亀裂→高い破片の散らばり→冷たい余韻 */
def('brkIce',-16,C=>{
 const y=zero(1.25);
 let x=C.white(N(.04));x=L(flt(x,'hp',2800,.7),.5);ex(x,.007);add(y,x,.9);
 x=C.white(N(.35));x=L(flt(x,'bp',decay(5200,2200,.05),1.1),.5);ex(x,.07,.001);add(y,x,.85);
 add(y,bell(.85,2620,[[1,.3,.18],[1.98,.2,.12],[3.1,.12,.07],[4.7,.06,.035]],C.r),.75,.006);
 scatter(C,y,{n:18,t0:.01,t1:.75,skew:1.35,f0:3000,f1:10000,q:6,tau0:.003,tau1:.012,g0:.1,g1:.36,fall:.42});
 return verb(y,{rt:.75,damp:.4,wet:.18,pre:.005})},{pv:.05,mx:4,vr:2});
/* brkGift: プレゼントが破れる音。紙の破れ(帯域が上がるノイズ)+紙吹雪のさらさら+箱の潰れ */
def('brkGift',-18,C=>{
 const y=zero(1.05);
 let x=C.white(N(.32));x=L(flt(x,'bp',sweep(700,3400,.16),1.1),.5);sh(x,[[0,0],[.02,1],[.2,.75],[.32,0]]);add(y,x,.95);
 x=C.white(N(.25));x=L(flt(x,'lp',decay(1600,420,.05),.8),.5);ex(x,.06,.002);add(y,x,.6,.01);
 x=osc(N(.3),decay(170,70,.05),'sin');ex(x,.08,.002);sat(x,1.6);add(y,x,.55,.012);
 scatter(C,y,{n:16,t0:.05,t1:.8,skew:1.1,f0:2400,f1:7500,q:2.2,tau0:.006,tau1:.02,g0:.07,g1:.24,fall:.5});
 return verb(y,{rt:.45,damp:.6,wet:.11,pre:.004})},{pv:.07,mx:4,vr:2});
/* brkLeaf: ブッシュが散る音。葉のざわめき(高域ノイズのうねり)+柔らかい落ち葉 */
def('brkLeaf',-22,C=>{
 const y=zero(.85);
 let x=C.pink(N(.6));x=L(flt(x,'bp',sweep(1600,3200,.25),.8),.5);sh(x,[[0,0],[.05,1],[.35,.7],[.6,0]]);add(y,x,.9);
 x=C.white(N(.4));x=L(flt(x,'hp',3800,.7),.5);ex(x,.13,.006);add(y,x,.4);
 scatter(C,y,{n:10,t0:.02,t1:.55,skew:1.2,f0:2000,f1:6000,q:2,tau0:.006,tau1:.018,g0:.06,g1:.2,fall:.4});
 return verb(y,{rt:.35,damp:.65,wet:.08,pre:.004})},{pv:.08,mx:4,vr:2});

/* ============ イヴクロース : ロケット ============ */
/* 通常: ロケット弾。ボッと点火 → 加速しながら遠ざかるモーターの轟音(カットオフが上がる)+ ほんの少しの笛音 */
def('rocket',-18,C=>{
 const y=zero(1.6);
 let x=C.white(N(.4));x=L(flt(x,'lp',decay(1800,600,.1),.8),.5);ex(x,.12,.01);add(y,x,.9);
 x=osc(N(.4),decay(88,55,.1),'sin');ex(x,.12,.004);sat(x,2);add(y,x,.7);
 const E=[[0,0],[.03,.7],[.4,1],[.9,.45],[1.4,0]];
 x=C.pink(N(1.4));x=L(flt(x,'lp',sweep(500,3500,.9),.9),.5);sh(x,E);add(y,x,1,.03);
 x=C.white(N(1.4));x=L(flt(x,'hp',2500,.7),.5);sh(x,E);add(y,x,.3,.03);
 x=C.brown(N(1.2));x=L(flt(x,'lp',180,.7),.5);sh(x,[[0,0],[.05,1],[.6,.6],[1.2,0]]);add(y,x,.8,.02);
 x=osc(N(1.3),t=>190*Math.pow(3.8,Math.min(1,t/1.0)),'saw');x=L(flt(x,'lp',1400,.8),.5);sh(x,E);add(y,x,.1,.05);
 return verb(y,{rt:.9,damp:.45,wet:.18,pre:.01})},{pv:.03,mx:3});

/* ウルト(溜め): 空気を吸い込みながら高まる唸り(0.3秒) */
def('shockCharge',-24,C=>{
 const y=zero(.34);
 let x=osc(N(.34),sweep(160,900,.3),'sin');sh(x,[[0,0],[.3,1],[.34,0]]);add(y,x,.6);
 x=osc(N(.34),sweep(80,450,.3),'saw');x=L(flt(x,'lp',900,.8),.5);sh(x,[[0,0],[.3,1],[.34,0]]);add(y,x,.3);
 x=C.white(N(.34));x=L(flt(x,'bp',sweep(500,3200,.3),1.2),.5);sh(x,[[0,0],[.3,1],[.34,0]]);add(y,x,.45);
 return y},{pv:.02,mx:2});
/* ウルト(ショックウェーブ): 全方位への衝撃波。腹に響く超低音 + 押し出される空気の壁 + 地面のひび */
def('shockwave',-10,C=>{
 const y=zero(2.4);
 let x=osc(N(1.8),decay(80,26,.22),'sin');ex(x,.5,.003);sat(x,2.2);add(y,x,1.3);
 x=C.white(N(.9));x=L(flt(x,'lp',decay(6000,300,.13),.8),.5);ex(x,.13,.002);add(y,x,1);
 x=C.white(N(.6));x=L(flt(x,'bp',sweep(900,5000,.45),1.2),.5);sh(x,[[0,0],[.02,1],[.16,.6],[.6,0]]);add(y,x,.55,.02);
 x=C.white(N(.05));x=L(flt(x,'hp',2000,.7),.5);ex(x,.01);add(y,x,.4);
 x=C.brown(N(2));x=L(flt(x,'lp',200,.7),.5);ex(x,.5,.01);add(y,x,.6);
 return echo(verb(y,{rt:1.4,damp:.45,wet:.25,pre:.012,size:1.2}),[[.25,.15,2200]])},{pv:.03,mx:2});

/* ============ ディザレッジ : 電撃 ============ */
/* 通常: 電気のアーク。ばちばち途切れる放電 + 50Hz級のうなり + 一瞬の下降チャープ + 破裂音 */
def('arcZap',-20,C=>verb(arc(C,.32,{}),{rt:.4,damp:.4,wet:.1,pre:.004}),{pv:.06,mx:5,vr:2});
/* ウルト(チェインライトニング): 雷。鋭い落雷の破裂音 → 枝分かれして走るアークの連鎖 → 持続する放電のうなり → ごろごろと転がる雷鳴 */
def('lightning',-13,C=>{
 const y=zero(2.7);
 let x=C.white(N(.4));x=L(flt(x,'hp',900,.7),.5);ex(x,.03);add(y,x,1.2);
 x=C.white(N(.15));x=L(flt(x,'lp',decay(9000,1200,.04),.8),.5);ex(x,.05);add(y,x,.9);
 for(let k=0;k<9;k++)add(y,arc(C,.17,{rate:C.rr(700,1100)}),.7*(1-k*.07),.02+k*.055+C.rr(-.012,.012));
 x=osc(N(.9),t=>100+9*Math.sin(t*PI2*40),'saw');x=L(flt(x,'lp',3500,.7),.5);sat(x,3);
 gate(C,x,140,.6,.3);ex(x,.3,.01);add(y,x,.3,.03);
 x=C.brown(N(2.4));x=L(flt(x,'lp',decay(900,120,.6),.8),.5);mul(x,t=>1+.3*Math.sin(t*PI2*6.5+1)*Math.exp(-t/1.2));sh(x,[[0,0],[.06,1],[.5,.8],[2.4,0]]);add(y,x,.9,.06);
 x=osc(N(.9),decay(92,40,.12),'sin');ex(x,.2,.004);sat(x,2);add(y,x,.7);
 return verb(y,{rt:1.5,damp:.45,wet:.25,pre:.01})},{pv:.03,mx:2});

/* ============ セイリュウ : 通常攻撃(星のきらきら弾)。※ウルト関連の音(変身・ダッシュ・剣)はそのまま ============ */
def('nova',-21,C=>{
 const y=zero(1.2),bp=[[1,1,.3],[2.01,.35,.18],[3.0,.15,.1],[4.2,.08,.06]];
 [1318.5,1661.2,1976,2637].forEach((f,i)=>add(y,bell(.8,f,bp,C.r),.3,.004+i*.04));
 let x=C.white(N(.4));x=L(flt(x,'bp',sweep(2500,7000,.25),1.3),.5);sh(x,[[0,0],[.03,1],[.12,.6],[.4,0]]);add(y,x,.35);
 x=osc(N(.2),decay(230,110,.05),'sin');ex(x,.06,.002);add(y,x,.4);
 for(let k=0;k<12;k++){let s=C.white(N(.004));s=L(flt(s,'hp',C.rr(6500,9500),.7),.5);ex(s,.0015);add(y,s,C.rr(.06,.16),C.rr(.02,.55))}
 return verb(y,{rt:1.0,damp:.15,wet:.3,pre:.01})},{pv:.04,mx:4});

/* ============ クロノア : 時の旅人 ============ */
/* 通常: 左右2発の光弾。ベルの二重奏が交差するように音程が寄る＋風切り */
def('chrShot',-21,C=>{
 const y=zero(.9),bp=[[1,1,.3],[2.76,.3,.16],[5.4,.12,.08]];
 add(y,bell(.7,1046.5,bp,C.r),.3);add(y,bell(.7,1567.98,bp,C.r),.26,.03);
 add(y,bell(.6,1318.5,bp,C.r),.24,.11);   /* 交点で重なる音 */
 let x=C.white(N(.3));x=L(flt(x,'bp',sweep(1400,5200,.22),1.3),.5);sh(x,[[0,0],[.04,1],[.3,0]]);add(y,x,.32);
 x=osc(N(.22),sweep(880,1760,.18),'sin');sh(x,[[0,0],[.05,.8],[.22,0]]);add(y,x,.22);
 x=osc(N(.18),decay(220,110,.05),'sin');ex(x,.07,.002);add(y,x,.36);
 return verb(y,{rt:.9,damp:.25,wet:.3,pre:.01})},{pv:.03,mx:5,vr:2});
/* 命中: 時計の針が弾ける高いピン */
def('chrHit',-23,C=>{
 const y=zero(.6),bp=[[1,1,.24],[3.4,.24,.12],[6.1,.1,.06]];
 add(y,bell(.5,2093,bp,C.r),.34);add(y,bell(.4,2637,bp,C.r),.18,.02);
 let x=C.white(N(.05));x=L(flt(x,'hp',5200,.7),.5);ex(x,.009);add(y,x,.42);
 x=osc(N(.12),decay(440,180,.03),'sin');ex(x,.045,.001);add(y,x,.32);
 return verb(y,{rt:.6,damp:.3,wet:.22,pre:.006})},{pv:.09,mx:6,vr:2});
/* 交点で両方命中: 和音が開く＋きらめきの爆ぜ */
def('chrCross',-17,C=>{
 const y=zero(1.4),bp=[[1,1,.4],[2.01,.34,.22],[3.02,.15,.11]];
 [1046.5,1318.5,1567.98,2093].forEach((f,i)=>add(y,bell(1,f,bp,C.r),.3,i*.035));
 add(y,blast(C,{T:.6,crack:.5,crackTau:.008,crackHp:2400,body:.7,bodyTau:.05,bodyF0:7000,bodyF1:900,bodyFT:.06,boom:.8,bf0:180,bf1:55,bfT:.08,boomTau:.14,drive:1.8}));
 scatter(C,y,{n:14,t0:.02,t1:.6,skew:1.4,f0:2600,f1:8200,q:4,tau0:.005,tau1:.014,g0:.08,g1:.26,fall:.4});
 return verb(y,{rt:1.1,damp:.22,wet:.32,pre:.01})},{pv:.04,mx:3,vr:2});
/* ウルト発動: 時間が逆回転する下降グリッサンド＋逆再生風のうねり */
def('chrRew',-14,C=>{
 const y=zero(1.8),bp=[[1,1,.4],[2.76,.26,.2]];
 [2093,1567.98,1318.5,1046.5,783.99,523.25].forEach((f,i)=>add(y,bell(1.1,f,bp,C.r),.26,i*.09));
 let x=osc(N(.85),sweep(1760,220,.7),'sin');mul(x,t=>.55+.45*Math.sin(t*PI2*13));sh(x,[[0,0],[.08,1],[.7,.7],[.85,0]]);add(y,x,.42);
 x=C.white(N(.9));x=L(flt(x,'bp',sweep(5200,500,.75),1.2),.5);sh(x,[[0,0],[.1,.9],[.75,.6],[.9,0]]);add(y,x,.38);
 x=osc(N(.8),decay(98,49,.3),'sin');ex(x,.34,.01);sat(x,1.6);add(y,x,.7,.15);
 return verb(y,{rt:1.4,damp:.3,wet:.34,pre:.012,size:1.1})},{pv:.02,mx:2});
/* 巻き戻し到着: 上昇する和音＋柔らかい着地 */
def('chrArr',-16,C=>{
 const y=zero(1.5),bp=[[1,1,.42],[2.01,.32,.24],[3.02,.14,.12]];
 [523.25,783.99,1046.5,1318.5].forEach((f,i)=>add(y,bell(1.1,f,bp,C.r),.3,i*.07));
 let x=C.white(N(.4));x=L(flt(x,'bp',sweep(600,4200,.3),1.2),.5);sh(x,[[0,0],[.06,.9],[.4,0]]);add(y,x,.3);
 x=osc(N(.5),decay(147,65,.14),'sin');ex(x,.2,.003);sat(x,1.6);add(y,x,.65);
 scatter(C,y,{n:10,t0:.03,t1:.55,skew:1.3,f0:2200,f1:7600,q:4,tau0:.005,tau1:.013,g0:.07,g1:.2,fall:.45});
 return verb(y,{rt:1.2,damp:.26,wet:.3,pre:.01})},{pv:.02,mx:2});

/* 時間エリア設置: 時計の針が止まるカチッ＋記録される和音 */
def('chrPlace',-16,C=>{
 const y=zero(1.3),bp=[[1,1,.4],[2.76,.26,.2]];
 [783.99,1046.5,1318.5].forEach((f,i)=>add(y,bell(.9,f,bp,C.r),.28,i*.09));
 let x=C.white(N(.08));x=L(flt(x,'hp',3000,.7),.5);ex(x,.006);add(y,x,.6);
 x=osc(N(.6),sweep(520,1040,.5),'sin');mul(x,t=>.5+.5*Math.sin(t*PI2*9));sh(x,[[0,0],[.1,1],[.6,.5]]);add(y,x,.3);
 x=osc(N(.5),decay(130,65,.2),'sin');ex(x,.16,.003);sat(x,1.5);add(y,x,.55,.02);
 scatter(C,y,{n:8,t0:.02,t1:.5,skew:1.2,f0:2400,f1:7600,q:4,tau0:.005,tau1:.012,g0:.06,g1:.18,fall:.45});
 return verb(y,{rt:1.1,damp:.28,wet:.3,pre:.01})},{pv:.02,mx:2});
/* 時間エリア消滅: 音程が崩れて消える */
def('chrExpire',-19,C=>{
 const y=zero(1.1),bp=[[1,1,.36],[2.4,.22,.18]];
 [1318.5,1046.5,783.99].forEach((f,i)=>add(y,bell(.8,f,bp,C.r),.24,i*.13));
 let x=C.white(N(.5));x=L(flt(x,'bp',sweep(3600,420,.6),1.2),.5);sh(x,[[0,0],[.08,.8],[.5,0]]);add(y,x,.3);
 x=osc(N(.7),sweep(660,165,.65),'sin');sh(x,[[0,0],[.1,.7],[.7,0]]);add(y,x,.26);
 return verb(y,{rt:1,damp:.3,wet:.26,pre:.01})},{pv:.03,mx:2});
/* ============ ヴェネラ : 毒の錬金術師 ============ */
/* 通常: 細いダートが空気を切る。鋭い風切り＋金属の芯＋毒のしずく */
def('venShot',-23,C=>{
 const y=zero(.6);
 let x=C.white(N(.14));x=L(flt(x,'bp',sweep(5200,1500,.09),1.6),.5);sh(x,[[0,0],[.015,1],[.14,0]]);add(y,x,.55);
 x=osc(N(.13),decay(1750,430,.025),'saw');x=L(flt(x,'lp',4200,.7),.5);ex(x,.04,.001);add(y,x,.3);
 add(y,bell(.4,1318.5,[[1,.5,.16],[2.76,.22,.09]],C.r),.22,.035);
 x=osc(N(.1),decay(240,110,.03),'sin');ex(x,.04,.001);add(y,x,.3);
 return verb(y,{rt:.5,damp:.4,wet:.14,pre:.005})},{pv:.06,mx:8,vr:2});
/* 毒が重なる: 泡がぷくっと弾けて、音程が上がる(重なるほど高く聞こえる) */
def('venHit',-24,C=>{
 const y=zero(.7);
 let x=osc(N(.18),t=>520*Math.pow(2.1,Math.min(1,t/.11))*(1+.03*Math.sin(t*PI2*22)),'sin');sh(x,[[0,0],[.02,1],[.18,0]]);add(y,x,.5);
 x=C.white(N(.16));x=L(flt(x,'bp',sweep(900,2600,.12),2.2),.5);mul(x,t=>.4+.6*Math.abs(Math.sin(t*PI2*31))*Math.exp(-t/.09));sh(x,[[0,0],[.03,1],[.16,0]]);add(y,x,.4);
 add(y,bell(.45,1760,[[1,.45,.18],[3.4,.16,.08]],C.r),.2,.045);
 return verb(y,{rt:.6,damp:.35,wet:.2,pre:.006})},{pv:.12,mx:6,vr:2});
/* ウルト発動: 毒が沸き立つ上昇音＋低い合図 */
def('venSup',-17,C=>{
 const y=zero(1.6);
 let x=osc(N(.65),t=>210*Math.pow(3.4,Math.min(1,t/.42))*(1+.025*Math.sin(t*PI2*9)),'sin');sh(x,[[0,0],[.06,1],[.45,.8],[.65,0]]);add(y,x,.55);
 x=C.white(N(.7));x=L(flt(x,'bp',sweep(500,3200,.5),1.4),.5);mul(x,t=>.35+.65*Math.abs(Math.sin(t*PI2*17+Math.sin(t*40)))*Math.exp(-t/.4));sh(x,[[0,0],[.1,1],[.7,0]]);add(y,x,.45,.03);
 [659.25,987.77,1318.5].forEach((f,i)=>add(y,bell(.8,f,[[1,.5,.26],[2.76,.2,.13]],C.r),.24,.08+i*.09));
 x=osc(N(.7),decay(110,52,.16),'sin');ex(x,.24,.003);sat(x,1.7);add(y,x,.8,.06);
 return verb(y,{rt:1.1,damp:.35,wet:.28,pre:.01})},{pv:.03,mx:2});
/* 起爆: 毒が爆ぜる。湿った爆発＋泡のはじけ＋酸のしぶき */
def('venBoom',-13,C=>{
 const y=zero(1.8);
 add(y,blast(C,{T:1.1,crack:.7,crackTau:.009,crackHp:1600,body:1.1,bodyTau:.07,bodyF0:5200,bodyF1:420,bodyFT:.08,boom:1.15,bf0:128,bf1:38,bfT:.1,boomTau:.24,drive:2.3,rum:.6,rumTau:.34,rumF:260}));
 let x=C.white(N(.5));x=L(flt(x,'bp',sweep(2800,700,.34),1.5),.5);mul(x,t=>.3+.7*Math.abs(Math.sin(t*PI2*23))*Math.exp(-t/.22));sh(x,[[0,0],[.03,1],[.5,0]]);add(y,x,.5,.02);
 scatter(C,y,{n:12,t0:.05,t1:.55,skew:1.6,f0:900,f1:4200,q:3.5,tau0:.005,tau1:.013,g0:.1,g1:.3,fall:.5});
 x=osc(N(.4),decay(880,190,.07),'saw');x=L(flt(x,'lp',2600,.7),.5);ex(x,.11,.002);add(y,x,.3,.015);
 return verb(y,{rt:1.0,damp:.45,wet:.24,pre:.01})},{pv:.05,mx:4,vr:2});

/* ============ アンカー : 引っ張る狩人 ============ */
/* 通常: フックがうなりながら飛ぶ。繰り出しの金属音＋風切り */
def('wireShot',-21,C=>{
 const y=zero(.8);
 let x=C.white(N(.24));x=L(flt(x,'bp',sweep(750,3600,.16),1.5),.5);sh(x,[[0,0],[.03,1],[.24,0]]);add(y,x,.55);
 x=osc(N(.3),t=>300+620*Math.min(1,t/.16)+26*Math.sin(t*PI2*38),'sq');x=L(flt(x,'lp',2400,.7),.5);sh(x,[[0,0],[.03,.8],[.3,0]]);add(y,x,.2);
 for(let i=0;i<5;i++){let t=C.white(N(.03));t=L(flt(t,'bp',2600+i*420,6),.5);ex(t,.007);add(y,t,.2,.02+i*.032)}
 add(y,bell(.5,2093,[[1,.4,.2],[2.9,.16,.1]],C.r),.16,.06);
 x=osc(N(.16),decay(190,85,.04),'sin');ex(x,.06,.002);add(y,x,.42);
 return verb(y,{rt:.7,damp:.4,wet:.18,pre:.006})},{pv:.05,mx:5,vr:2});
/* ウルト: フック5本を扇状に＋重い繰り出し */
def('wireSup',-16,C=>{
 const y=zero(1.5);
 [0,.045,.09,.135,.18].forEach(d=>{
  let x=C.white(N(.26));x=L(flt(x,'bp',sweep(750,3800,.17),1.5),.5);sh(x,[[0,0],[.03,1],[.26,0]]);add(y,x,.5,d);
  x=osc(N(.3),t=>300+640*Math.min(1,t/.16)+26*Math.sin(t*PI2*38),'sq');x=L(flt(x,'lp',2400,.7),.5);sh(x,[[0,0],[.03,.8],[.3,0]]);add(y,x,.18,d);
  for(let i=0;i<4;i++){let t=C.white(N(.03));t=L(flt(t,'bp',2600+i*460,6),.5);ex(t,.007);add(y,t,.17,d+.02+i*.032)}});
 let x=osc(N(.7),decay(146.83,65.4,.18),'sin');ex(x,.24,.003);sat(x,1.8);add(y,x,.85,.04);
 x=C.brown(N(1));x=L(flt(x,'lp',520,.7),.5);sh(x,[[0,0],[.1,1],[1,0]]);add(y,x,.4,.06);
 return verb(y,{rt:1.0,damp:.42,wet:.24,pre:.01})},{pv:.03,mx:2});
/* 刺さる: 金属の食い込み＋ワイヤーが張る高いうなり */
def('wireLatch',-20,C=>{
 const y=zero(.9);
 let x=C.white(N(.05));x=L(flt(x,'hp',2400,.7),.5);ex(x,.006);add(y,x,.65);
 add(y,bell(.6,1396.9,[[1,.7,.24],[2.4,.34,.13],[4.1,.15,.07]],C.r),.42,.004);
 x=osc(N(.55),t=>880+120*Math.sin(t*PI2*13)*Math.exp(-t/.2),'sin');sh(x,[[0,0],[.02,.9],[.55,0]]);add(y,x,.26,.02);
 x=osc(N(.2),decay(260,92,.045),'sin');ex(x,.07,.002);sat(x,1.5);add(y,x,.6,.005);
 x=C.white(N(.14));x=L(flt(x,'bp',sweep(3200,1100,.1),1.6),.5);sh(x,[[0,0],[.02,1],[.14,0]]);add(y,x,.35,.01);
 return verb(y,{rt:.8,damp:.35,wet:.22,pre:.007})},{pv:.05,mx:5,vr:2});
/* 巻き上げ: ラチェットが高速で回って敵を引きずる */
def('wirePull',-20,C=>{
 const y=zero(.8);
 for(let i=0;i<14;i++){let t=C.white(N(.025));t=L(flt(t,'bp',1800+i*160,5),.5);ex(t,.006);add(y,t,.3-i*.012,i*.032)}
 let x=osc(N(.5),t=>320+900*Math.min(1,t/.42)+34*Math.sin(t*PI2*44),'sq');x=L(flt(x,'lp',2600,.7),.5);sh(x,[[0,0],[.04,.85],[.5,0]]);add(y,x,.2);
 x=C.white(N(.5));x=L(flt(x,'bp',sweep(900,3400,.42),1.4),.5);sh(x,[[0,0],[.05,.8],[.5,0]]);add(y,x,.34);
 x=osc(N(.3),decay(196,82,.08),'sin');ex(x,.12,.002);add(y,x,.42,.05);
 return verb(y,{rt:.6,damp:.4,wet:.16,pre:.005})},{pv:.05,mx:4,vr:2});
/* 叩きつけ: 重い着地＋砂煙＋金属の余韻 */
def('wireSlam',-12,C=>{
 const y=zero(1.6);
 add(y,blast(C,{T:1,crack:.8,crackTau:.01,crackHp:1400,body:1.2,bodyTau:.08,bodyF0:6000,bodyF1:500,bodyFT:.09,boom:1.35,bf0:120,bf1:34,bfT:.13,boomTau:.3,drive:2.2,rum:.8,rumTau:.34,rumF:240}));
 add(y,bell(.8,698.46,[[1,.5,.3],[2.4,.26,.16],[4.1,.12,.08]],C.r),.34,.01);
 let x=C.pink(N(.6));x=L(flt(x,'lp',decay(2400,300,.2),.7),.5);ex(x,.22,.008);add(y,x,.55,.02);
 scatter(C,y,{n:12,t0:.03,t1:.6,skew:1.5,f0:500,f1:3200,q:3,tau0:.006,tau1:.018,g0:.1,g1:.32,fall:.5});
 return verb(y,{rt:1,damp:.45,wet:.24,pre:.01})},{pv:.03,mx:3,vr:2});
/* 壁フックで自分が引き寄せられる: 巻き取り＋風切り */
def('wireWall',-18,C=>{
 const y=zero(.9);
 for(let i=0;i<10;i++){let t=C.white(N(.025));t=L(flt(t,'bp',2200+i*190,5),.5);ex(t,.006);add(y,t,.26,i*.04)}
 let x=C.white(N(.55));x=L(flt(x,'bp',sweep(700,4200,.45),1.3),.5);sh(x,[[0,0],[.05,1],[.55,0]]);add(y,x,.5);
 x=osc(N(.45),sweep(420,1180,.4),'tri');sh(x,[[0,0],[.05,.8],[.45,0]]);add(y,x,.24);
 x=osc(N(.2),decay(174,76,.06),'sin');ex(x,.09,.002);add(y,x,.4);
 return verb(y,{rt:.7,damp:.4,wet:.18,pre:.006})},{pv:.04,mx:3,vr:2});

/* ============ サクガンドス : 岩職人の地震(ずんどこずんどこいえい！/聞こえませーん) ============ */
/* ずんどこ: 拍を刻む二段の踏み鳴らし+岩盤の割れる音+石を刻むノミの音+地鳴り */
def('quakeShot',-15,C=>{
 const y=zero(1.5);
 /* ずん(1拍目): 重い踏み込み */
 add(y,blast(C,{T:.95,crack:.85,crackTau:.009,crackHp:1500,body:1.2,bodyTau:.07,bodyF0:5200,bodyF1:420,bodyFT:.08,boom:1.35,bf0:118,bf1:36,bfT:.11,boomTau:.27,drive:2.3,rum:.9,rumTau:.38,rumF:230}));
 /* どこ(2拍目): 少し軽く速い踏み鳴らしが拍を刻む */
 add(y,blast(C,{T:.7,crack:.6,crackTau:.007,crackHp:1900,body:.85,bodyTau:.055,bodyF0:4600,bodyF1:520,bodyFT:.06,boom:.95,bf0:132,bf1:44,bfT:.08,boomTau:.19,drive:2.1,rum:.55,rumTau:.26,rumF:250}),.8,.21);
 let x=C.brown(N(.85));x=L(flt(x,'lp',decay(900,200,.3),.7),.5);ex(x,.34,.004);add(y,x,.66,.02);
 /* 岩を刻むノミ: 硬い石の打撃が細かく散る */
 scatter(C,y,{n:14,t0:.02,t1:.7,skew:1.4,f0:900,f1:5200,q:4.5,tau0:.004,tau1:.014,g0:.08,g1:.3,fall:.5});
 add(y,bell(.5,1244,[[1,.4,.16],[2.76,.22,.09],[5.4,.1,.045]],C.r),.26,.03);
 x=osc(N(.5),decay(88,39,.12),'sin');ex(x,.24,.004);sat(x,1.9);add(y,x,.72,.01);
 return echo(verb(y,{rt:1.05,damp:.45,wet:.26,pre:.009}),[[.34,.1,1600]])},{pv:.04,mx:4,vr:2});
/* 地震波が当たる: 岩盤が砕けて崩れる */
def('quakeHit',-16,C=>{
 const y=zero(1.15);
 add(y,blast(C,{T:.85,crack:.8,crackTau:.008,crackHp:1700,body:1.1,bodyTau:.06,bodyF0:5600,bodyF1:460,bodyFT:.07,boom:1.2,bf0:132,bf1:42,bfT:.09,boomTau:.22,drive:2.2,rum:.6,rumTau:.3,rumF:250}));
 scatter(C,y,{n:16,t0:.01,t1:.62,skew:1.5,f0:700,f1:4800,q:4,tau0:.004,tau1:.016,g0:.09,g1:.34,fall:.45});
 let x=C.brown(N(.5));x=L(flt(x,'lp',520,.7),.5);ex(x,.2,.003);add(y,x,.55,.01);
 add(y,bell(.45,988,[[1,.36,.14],[2.76,.18,.08]],C.r),.24,.02);
 return verb(y,{rt:.9,damp:.44,wet:.24,pre:.008})},{pv:.05,mx:5,vr:2});
/* 聞こえませーん: 大地を割る最大級の衝撃+叫びのような共鳴+音波の反響が何重にも返る */
def('quakeSup',-10,C=>{
 const y=zero(2.6);
 add(y,blast(C,{T:1.6,crack:1,crackTau:.012,crackHp:1100,body:1.5,bodyTau:.1,bodyF0:6500,bodyF1:380,bodyFT:.12,boom:1.7,bf0:102,bf1:28,bfT:.15,boomTau:.44,drive:2.6,rum:1.1,rumTau:.58,rumF:215}));
 /* 叫びの共鳴: フォルマントを掃く低い声のようなうなり */
 let x=osc(N(1.1),sweep(196,147,.9),'saw');x=L(flt(x,'bp',sweep(720,420,.9),2.2),.5);mul(x,t=>.55+.45*Math.sin(t*PI2*9));sh(x,[[0,0],[.08,1],[.7,.75],[1.1,0]]);add(y,x,.62,.03);
 x=osc(N(1.0),sweep(98,73,.85),'saw');x=L(flt(x,'lp',sweep(900,380,.85),.9),.5);sh(x,[[0,0],[.07,.9],[1.0,0]]);add(y,x,.5,.03);
 let b=C.brown(N(1.4));b=L(flt(b,'lp',decay(1100,170,.45),.7),.5);mul(b,t=>.7+.3*Math.sin(t*PI2*11));ex(b,.6,.006);add(y,b,.74,.03);
 scatter(C,y,{n:22,t0:.03,t1:1.25,skew:1.5,f0:500,f1:4400,q:3.6,tau0:.005,tau1:.02,g0:.1,g1:.36,fall:.6});
 x=osc(N(1.0),decay(98,38,.22),'sin');ex(x,.45,.006);sat(x,2);add(y,x,.86,.02);
 return echo(verb(y,{rt:1.45,damp:.46,wet:.3,pre:.011,size:1.2}),[[.28,.18,2200],[.56,.11,1600],[.88,.06,1100]])},{pv:.03,mx:3,vr:2});

/* ============ ミリオーネ : 影の幽霊(シャドークロー/フェイズナイト) ============ */
/* シャドークロー: 影が裂ける深い風切り+4本の爪が金属を引っ掻く音+冷たい残響 */
def('ghClaw',-19,C=>{
 const y=zero(1.05);
 /* 影の風切り: 低い帯域から裂けるように下降 */
 let x=C.pink(N(.5));x=L(flt(x,'bp',sweep(2600,420,.38),1.6),.5);sh(x,[[0,0],[.03,1],[.22,.8],[.5,0]]);add(y,x,.68);
 x=C.white(N(.34));x=L(flt(x,'bp',sweep(5200,900,.3),1.8),.5);sh(x,[[0,0],[.02,.95],[.34,0]]);add(y,x,.5,.01);
 /* 4本の爪: 少しずつずれた金属の引っ掻き */
 [0,.045,.09,.135].forEach((t,i)=>{
  let c=C.white(N(.22));c=L(flt(c,'bp',sweep(6800-i*700,1500,.18),3.2),.5);ex(c,.07,.001);add(y,c,.42,t);
  add(y,bell(.55,2093-i*262,[[1,.4,.2],[3.9,.18,.1],[7.1,.07,.045]],C.r),.3,t+.005)});
 /* 影のうなり: 不協和な低いFMが沈む */
 x=osc(N(.55),decay(392,98,.1),'sin',{r:2.76,i:t=>.5+2.6*Math.exp(-t/.07)});ex(x,.17,.002);add(y,x,.56,.01);
 add(y,bell(.8,587,[[1,.44,.34],[3.9,.18,.15],[7.1,.07,.06]],C.r),.32,.03);
 x=osc(N(.3),decay(110,46,.06),'sin');ex(x,.12,.002);sat(x,1.6);add(y,x,.5);
 return verb(y,{rt:1.25,damp:.28,wet:.38,pre:.012})},{pv:.06,mx:5,vr:2});
/* シャドークローが当たる: 影に切り裂かれる音+幽霊のささやき */
def('ghHit',-16,C=>{
 const y=zero(1.15);
 let x=C.white(N(.26));x=L(flt(x,'bp',sweep(6200,800,.2),1.7),.5);sh(x,[[0,0],[.015,1],[.26,0]]);add(y,x,.66);
 [0,.05,.1].forEach((t,i)=>{let c=C.white(N(.2));c=L(flt(c,'bp',sweep(7400-i*900,1700,.16),3.4),.5);ex(c,.06,.001);add(y,c,.4,t)});
 x=osc(N(.48),decay(1047,196,.08),'sin',{r:3.9,i:t=>.6+3*Math.exp(-t/.055)});ex(x,.14,.001);add(y,x,.66);
 add(y,bell(.9,740,[[1,.5,.4],[3.9,.22,.18],[7.1,.09,.08]],C.r),.38,.004);
 /* ささやき: 震える息 */
 x=C.pink(N(.6));x=L(flt(x,'bp',sweep(800,2200,.48),2),.5);mul(x,t=>.5+.5*Math.sin(t*PI2*11));sh(x,[[0,0],[.07,.9],[.6,0]]);add(y,x,.36,.03);
 x=osc(N(.3),decay(165,55,.06),'sin');ex(x,.11,.002);sat(x,1.7);add(y,x,.6);
 return verb(y,{rt:1.3,damp:.26,wet:.4,pre:.012})},{pv:.06,mx:5,vr:2});
/* フェイズナイト: 夜の帳が降り、実体が影に溶けて上がっていく+冷たい短調の鐘 */
def('ghSup',-14,C=>{
 const y=zero(1.9);
 let x=C.pink(N(1.1));x=L(flt(x,'bp',sweep(420,4600,.9),1.3),.5);mul(x,t=>.55+.45*Math.sin(t*PI2*6));sh(x,[[0,0],[.12,1],[.8,.85],[1.1,0]]);add(y,x,.6);
 x=osc(N(1.05),sweep(220,880,.88),'sin',{r:1.5,i:t=>.3+1.8*Math.sin(Math.PI*Math.min(1,t/.95))});sh(x,[[0,0],[.14,.88],[1.05,0]]);add(y,x,.46);
 /* 夜の鐘: 短調の下降アルペジオ */
 [880,698,587,440].forEach((f,i)=>add(y,bell(1.3,f,[[1,.5,.5],[3.9,.18,.2],[7.1,.07,.08]],C.r),.34,.05+i*.11));
 x=C.white(N(.7));x=L(flt(x,'hp',6200,.7),.5);x=gate(C,x,520,.5,.25);sh(x,[[0,0],[.1,.8],[.7,0]]);add(y,x,.26,.08);
 x=osc(N(.85),decay(110,49,.2),'sin');ex(x,.32,.01);sat(x,1.6);add(y,x,.5,.05);
 return echo(verb(y,{rt:1.7,damp:.22,wet:.44,pre:.014,size:1.15}),[[.42,.12,2400]])},{pv:.03,mx:3,vr:2});
/* フェイズナイト終了: 影から実体が戻る下降音+爪の交差 */
def('ghEnd',-20,C=>{
 const y=zero(1.0);
 let x=C.pink(N(.55));x=L(flt(x,'bp',sweep(4000,520,.46),1.4),.5);sh(x,[[0,0],[.05,.92],[.55,0]]);add(y,x,.54);
 x=osc(N(.52),sweep(880,262,.44),'sin',{r:1.5,i:t=>.3+1.4*Math.sin(Math.PI*Math.min(1,t/.52))});sh(x,[[0,0],[.06,.85],[.52,0]]);add(y,x,.4);
 [0,.06].forEach((t,i)=>{let c=C.white(N(.2));c=L(flt(c,'bp',sweep(6600,1600,.18),3.2),.5);ex(c,.06,.001);add(y,c,.34,.12+t)});
 add(y,bell(.7,587,[[1,.46,.3],[3.9,.17,.12]],C.r),.32,.18);
 x=osc(N(.28),decay(147,62,.06),'sin');ex(x,.11,.003);sat(x,1.6);add(y,x,.55,.2);
 return verb(y,{rt:1.05,damp:.28,wet:.36,pre:.01})},{pv:.05,mx:4,vr:2});

/* ============ アグレア : 磁気爆弾(マグネットボム/ジオ・バスター) ============ */
/* マグネットボム: コイルの充電唸り+金属片が集まる音+放電して飛び出す */
def('magShot',-19,C=>{
 const y=zero(1.0);
 let x=osc(N(.42),sweep(196,784,.32),'saw');x=L(flt(x,'lp',sweep(550,2800,.32),.9),.5);mul(x,t=>.62+.38*Math.sin(t*PI2*46));sh(x,[[0,0],[.04,.95],[.42,0]]);add(y,x,.52);
 add(y,arc(C,.3,{hp:2200,rate:1100,buzz:.3,chirp:.35}),.4,.05);
 x=C.white(N(.32));x=L(flt(x,'bp',sweep(1100,5000,.26),1.5),.5);sh(x,[[0,0],[.03,.92],[.32,0]]);add(y,x,.44,.01);
 /* 金属片が吸い寄せられる小さな衝突 */
 scatter(C,y,{n:8,t0:.01,t1:.3,skew:1.3,f0:2600,f1:8200,q:4.5,tau0:.003,tau1:.011,g0:.06,g1:.24,fall:.35});
 add(y,bell(.65,1175,[[1,.5,.32],[2.76,.27,.16],[5.4,.12,.07]],C.r),.36,.02);
 x=osc(N(.22),decay(185,73,.045),'sin');ex(x,.08,.002);sat(x,1.7);add(y,x,.55);
 return verb(y,{rt:.85,damp:.34,wet:.26,pre:.007})},{pv:.05,mx:6,vr:2});
/* 磁石が付く: 強く吸い付く金属の衝撃+電弧+唸りが残る */
def('magHit',-17,C=>{
 const y=zero(1.25);
 add(y,bell(.9,1568,[[1,.64,.4],[2.76,.36,.2],[5.4,.17,.09],[8.9,.08,.045]],C.r),.54);
 add(y,bell(.8,1047,[[1,.44,.3],[2.76,.22,.14]],C.r),.36,.008);
 let x=C.white(N(.12));x=L(flt(x,'hp',4200,.7),.5);ex(x,.035);add(y,x,.55);
 add(y,arc(C,.34,{hp:2400,rate:1200,buzz:.34,chirp:.3}),.42,.02);
 x=osc(N(.8),sweep(330,233,.62),'saw');x=L(flt(x,'lp',1250,.9),.5);mul(x,t=>.58+.42*Math.sin(t*PI2*38));sh(x,[[0,0],[.05,.82],[.8,0]]);add(y,x,.38,.02);
 x=osc(N(.26),decay(220,84,.045),'sin');ex(x,.09,.001);sat(x,1.8);add(y,x,.55);
 scatter(C,y,{n:8,t0:.01,t1:.36,skew:1.5,f0:2400,f1:8400,q:4.2,tau0:.003,tau1:.012,g0:.06,g1:.24,fall:.4});
 return verb(y,{rt:.95,damp:.32,wet:.28,pre:.007})},{pv:.05,mx:5,vr:2});
/* 磁石同士がぶつかる: 磁気爆弾の炸裂+金属の衝撃+放電 */
def('magClang',-13,C=>{
 const y=zero(1.5);
 add(y,blast(C,{T:.9,crack:.7,crackTau:.008,crackHp:2600,body:.9,bodyTau:.055,bodyF0:6400,bodyF1:700,bodyFT:.07,boom:1.05,bf0:150,bf1:46,bfT:.08,boomTau:.2,drive:2.2,rum:.45,rumTau:.24,rumF:300}));
 add(y,bell(1.1,988,[[1,.7,.48],[2.76,.42,.24],[5.4,.21,.11],[8.9,.09,.05]],C.r),.58);
 add(y,bell(1.0,1480,[[1,.52,.4],[2.76,.3,.18]],C.r),.42,.012);
 add(y,arc(C,.42,{hp:2000,rate:1000,buzz:.4,chirp:.4}),.5,.01);
 scatter(C,y,{n:13,t0:.01,t1:.55,skew:1.5,f0:2000,f1:9000,q:4.5,tau0:.003,tau1:.014,g0:.07,g1:.3,fall:.45});
 return echo(verb(y,{rt:1.1,damp:.32,wet:.3,pre:.008}),[[.3,.1,2600]])},{pv:.04,mx:4,vr:2});
/* ジオ・バスター: 大地の磁気が集束する巨大コイルの放電+地響き */
def('magSup',-13,C=>{
 const y=zero(2.1);
 let x=osc(N(1.1),sweep(147,587,.88),'saw');x=L(flt(x,'lp',sweep(460,3000,.88),.85),.5);mul(x,t=>.6+.4*Math.sin(t*PI2*40));sh(x,[[0,0],[.11,.97],[1.1,0]]);add(y,x,.62);
 add(y,arc(C,.85,{hp:1800,rate:950,buzz:.42,chirp:.42}),.52,.08);
 [784,988,1319,1568].forEach((f,i)=>add(y,bell(1.2,f,[[1,.54,.48],[2.76,.27,.22],[5.4,.12,.1]],C.r),.38,.06+i*.09));
 x=C.white(N(.8));x=L(flt(x,'bp',sweep(850,5600,.68),1.4),.5);sh(x,[[0,0],[.06,.92],[.8,0]]);add(y,x,.5,.03);
 /* 金属片の雨 */
 scatter(C,y,{n:16,t0:.04,t1:1.05,skew:1.35,f0:2200,f1:9200,q:4.5,tau0:.004,tau1:.016,g0:.06,g1:.26,fall:.55});
 let o=osc(N(.95),decay(147,46,.18),'sin');ex(o,.36,.005);sat(o,1.8);add(y,o,.74,.04);
 let b=C.brown(N(.9));b=L(flt(b,'lp',decay(700,180,.35),.7),.5);ex(b,.4,.006);add(y,b,.5,.05);
 return echo(verb(y,{rt:1.35,damp:.34,wet:.32,pre:.01,size:1.15}),[[.36,.12,2200]])},{pv:.03,mx:3,vr:2});

/* ============ フラペストリー : 翠の風(ウィンディア/テイルウィンド) ============ */
/* ウィンディア: 渦を巻く突風+葉擦れ+風鈴のような高音 */
def('wndShot',-19,C=>{
 const y=zero(.95);
 let x=C.white(N(.48));x=L(flt(x,'bp',sweep(650,3800,.36),1.2),.5);mul(x,t=>.7+.3*Math.sin(t*PI2*13));sh(x,[[0,0],[.05,1],[.27,.85],[.48,0]]);add(y,x,.7);
 x=C.pink(N(.42));x=L(flt(x,'bp',sweep(1500,4600,.32),1.8),.5);x=gate(C,x,460,.6,.3);sh(x,[[0,0],[.04,.92],[.42,0]]);add(y,x,.44,.01);
 /* 葉が舞う細かい擦れ */
 scatter(C,y,{n:9,t0:.02,t1:.5,skew:1.2,f0:3400,f1:9200,q:2.6,tau0:.008,tau1:.024,g0:.04,g1:.16,fall:.5});
 [1568,2093].forEach((f,i)=>add(y,bell(.55,f,[[1,.42,.22],[3.02,.17,.1]],C.r),.26,.03+i*.07));
 x=osc(N(.22),decay(233,104,.045),'tri');ex(x,.08,.002);add(y,x,.36);
 return verb(y,{rt:.85,damp:.32,wet:.28,pre:.008})},{pv:.06,mx:6,vr:2});
/* 味方に風が乗る: 上昇する渦巻き風+明るい鐘の上昇 */
def('wndAlly',-18,C=>{
 const y=zero(1.1);
 let x=C.white(N(.62));x=L(flt(x,'bp',sweep(850,5000,.5),1.3),.5);mul(x,t=>.7+.3*Math.sin(t*PI2*11));sh(x,[[0,0],[.07,1],[.62,0]]);add(y,x,.58);
 [1047,1319,1568,2093].forEach((f,i)=>add(y,bell(.75,f,[[1,.52,.32],[3.02,.21,.15]],C.r),.36,i*.06));
 x=C.pink(N(.46));x=L(flt(x,'bp',sweep(1900,5200,.38),1.8),.5);x=gate(C,x,500,.6,.3);sh(x,[[0,0],[.05,.88],[.46,0]]);add(y,x,.36,.02);
 scatter(C,y,{n:8,t0:.03,t1:.55,skew:1.2,f0:3600,f1:9400,q:2.6,tau0:.008,tau1:.024,g0:.04,g1:.15,fall:.5});
 return verb(y,{rt:1.0,damp:.28,wet:.34,pre:.01})},{pv:.04,mx:6,vr:2});
/* テイルウィンド: 大きな渦が味方全体を押す突風+葉擦れ+明るい和音 */
def('wndSup',-13,C=>{
 const y=zero(2.1);
 let x=C.white(N(1.4));x=L(flt(x,'bp',sweep(400,3600,1.1),1.15),.5);mul(x,t=>.58+.42*Math.sin(t*PI2*2.8));sh(x,[[0,0],[.15,1],[.95,.88],[1.4,0]]);add(y,x,.84);
 x=C.pink(N(1.2));x=L(flt(x,'bp',sweep(1150,5600,1.0),1.6),.5);x=gate(C,x,420,.62,.3);sh(x,[[0,0],[.13,.92],[1.2,0]]);add(y,x,.5,.03);
 [784,988,1175,1568,2093].forEach((f,i)=>add(y,bell(1.3,f,[[1,.56,.54],[3.02,.25,.26]],C.r),.4,.08+i*.09));
 let o=osc(N(1.0),decay(196,92,.32),'sin');ex(o,.36,.012);sat(o,1.5);add(y,o,.55,.05);
 scatter(C,y,{n:18,t0:.05,t1:1.3,skew:1.25,f0:2800,f1:9600,q:2.8,tau0:.008,tau1:.026,g0:.04,g1:.18,fall:.65});
 return echo(verb(y,{rt:1.5,damp:.28,wet:.36,pre:.012,size:1.15}),[[.4,.1,3000]])},{pv:.03,mx:3,vr:2});

/* ============ エルドメキア : 全属性プリズム(エヴォルヴショット/はじけるせんこう) ============ */
/* エヴォルヴショット: 進化するように音が駆け上がるガラスの塊+全属性のきらめき */
def('splitShot',-19,C=>{
 const y=zero(1.05);
 let x=C.white(N(.4));x=L(flt(x,'bp',sweep(950,5200,.32),1.5),.5);sh(x,[[0,0],[.03,.97],[.4,0]]);add(y,x,.54);
 /* 進化の駆け上がり: 五音階を速く上がる鐘 */
 [1047,1319,1568,2093].forEach((f,i)=>add(y,bell(.65,f,[[1,.5,.3],[3.02,.24,.15],[6.1,.1,.07]],C.r),.38,.01+i*.05));
 x=osc(N(.34),sweep(660,1760,.3),'sin',{r:3.02,i:t=>.4+2*Math.sin(Math.PI*Math.min(1,t/.34))});ex(x,.13,.001);add(y,x,.44,.01);
 scatter(C,y,{n:8,t0:.03,t1:.45,skew:1.3,f0:3200,f1:10200,q:5,tau0:.003,tau1:.012,g0:.05,g1:.2,fall:.45});
 x=osc(N(.2),decay(262,104,.035),'tri');ex(x,.07,.001);sat(x,1.5);add(y,x,.42);
 return verb(y,{rt:1.05,damp:.26,wet:.36,pre:.01})},{pv:.05,mx:6,vr:2});
/* はじけるせんこう(分裂): ガラスが砕けて全属性の破片が扇状にはじける */
def('splitGo',-15,C=>{
 const y=zero(1.35);
 let x=C.white(N(.22));x=L(flt(x,'hp',3400,.7),.5);ex(x,.07);add(y,x,.64);
 [1319,1568,1976,2637,3136].forEach((f,i)=>add(y,bell(.85,f,[[1,.54,.4],[3.02,.25,.18],[6.1,.11,.08]],C.r),.42,i*.04));
 scatter(C,y,{n:20,t0:.01,t1:.7,skew:1.35,f0:2600,f1:10400,q:5,tau0:.003,tau1:.014,g0:.07,g1:.32,fall:.5});
 x=C.white(N(.46));x=L(flt(x,'bp',sweep(1500,6200,.36),1.4),.5);sh(x,[[0,0],[.03,.88],[.46,0]]);add(y,x,.48,.02);
 x=osc(N(.28),decay(349,117,.045),'sin');ex(x,.1,.001);sat(x,1.7);add(y,x,.52);
 return echo(verb(y,{rt:1.15,damp:.24,wet:.38,pre:.01}),[[.3,.1,3400]])},{pv:.04,mx:5,vr:2});
/* 破片が当たる: 小さなガラスの打撃+属性の閃き */
def('splitHit',-18,C=>{
 const y=zero(.95);
 add(y,bell(.65,1976,[[1,.57,.33],[3.02,.27,.15],[6.1,.12,.07]],C.r),.5);
 add(y,bell(.55,2637,[[1,.4,.24],[3.02,.18,.11]],C.r),.34,.03);
 let x=C.white(N(.13));x=L(flt(x,'hp',4400,.7),.5);ex(x,.04);add(y,x,.5);
 scatter(C,y,{n:9,t0:.01,t1:.38,skew:1.35,f0:3000,f1:10400,q:5,tau0:.003,tau1:.012,g0:.06,g1:.26,fall:.42});
 x=osc(N(.18),decay(294,117,.035),'sin');ex(x,.06,.001);sat(x,1.5);add(y,x,.44);
 return verb(y,{rt:.95,damp:.24,wet:.34,pre:.008})},{pv:.06,mx:6,vr:2});
/* 大きなエヴォルヴショット: 重いガラスの塊+進化のファンファーレ */
def('splitSup',-14,C=>{
 const y=zero(1.9);
 let x=C.white(N(.78));x=L(flt(x,'bp',sweep(650,4600,.62),1.35),.5);sh(x,[[0,0],[.05,.97],[.78,0]]);add(y,x,.64);
 [784,1047,1319,1568,2093,2637].forEach((f,i)=>add(y,bell(1.2,f,[[1,.56,.5],[3.02,.27,.22],[6.1,.12,.1]],C.r),.44,.04+i*.07));
 x=osc(N(.68),sweep(440,1320,.58),'sin',{r:3.02,i:t=>.3+2*Math.sin(Math.PI*Math.min(1,t/.68))});sh(x,[[0,0],[.07,.88],[.68,0]]);add(y,x,.46,.02);
 let o=osc(N(.8),decay(175,55,.16),'sin');ex(o,.3,.004);sat(o,1.7);add(y,o,.7,.03);
 scatter(C,y,{n:16,t0:.04,t1:1.1,skew:1.3,f0:2400,f1:10200,q:5,tau0:.004,tau1:.016,g0:.06,g1:.26,fall:.58});
 return echo(verb(y,{rt:1.45,damp:.24,wet:.4,pre:.012,size:1.15}),[[.38,.12,3000]])},{pv:.03,mx:3,vr:2});
/* はじけるせんこう(必殺・分裂): 最大級のガラスの破砕+全属性の閃光 */
def('splitSupGo',-12,C=>{
 const y=zero(1.8);
 add(y,blast(C,{T:.8,crack:.65,crackTau:.008,crackHp:3000,body:.8,bodyTau:.05,bodyF0:7000,bodyF1:800,bodyFT:.06,boom:.9,bf0:165,bf1:52,bfT:.07,boomTau:.18,drive:2.1,rum:.35,rumTau:.2,rumF:320}));
 let x=C.white(N(.3));x=L(flt(x,'hp',3000,.7),.5);ex(x,.09);add(y,x,.72);
 [988,1319,1568,1976,2637,3136,3951].forEach((f,i)=>add(y,bell(1.1,f,[[1,.58,.48],[3.02,.28,.22],[6.1,.13,.1]],C.r),.46,i*.045));
 scatter(C,y,{n:26,t0:.01,t1:1.0,skew:1.3,f0:2200,f1:10800,q:5,tau0:.003,tau1:.016,g0:.07,g1:.34,fall:.55});
 x=C.white(N(.68));x=L(flt(x,'bp',sweep(1100,6600,.5),1.35),.5);sh(x,[[0,0],[.04,.92],[.68,0]]);add(y,x,.56,.02);
 x=osc(N(.55),decay(233,55,.11),'sin');ex(x,.2,.002);sat(x,1.8);add(y,x,.74);
 return echo(verb(y,{rt:1.5,damp:.24,wet:.42,pre:.012,size:1.18}),[[.34,.13,3200],[.68,.07,2400]])},{pv:.03,mx:3,vr:2});

/* ============ アンドロメダ / ラ・ゼロ / カシオペア : 共通の光弾と重い発射音 ============ */
/* 通常(dart): 宇宙の光弾が飛び出す。風切りが上がる + FMの下降チャープ + 星のきらめき + 軽い低音の押し出し */
def('dart',-21,C=>{
 const y=zero(.85);
 let x=C.white(N(.02));x=L(flt(x,'bp',4200,1.2),.5);ex(x,.003);add(y,x,.4);
 x=C.white(N(.26));x=L(flt(x,'bp',sweep(900,4600,.16),1.5),.5);sh(x,[[0,0],[.03,1],[.1,.55],[.26,0]]);add(y,x,.55);
 x=osc(N(.3),decay(1980,660,.035),'sin',{r:1.5,i:t=>.4+2.6*Math.exp(-t/.045)});ex(x,.085,.001);add(y,x,.7);
 x=osc(N(.22),decay(990,330,.04),'tri');ex(x,.065,.001);add(y,x,.28);
 add(y,bell(.7,1568,[[1,.32,.26],[2.76,.18,.15],[5.4,.1,.08]],C.r),.42,.008);
 add(y,bell(.6,2093,[[1,.24,.2],[3.01,.12,.1]],C.r),.3,.045);
 x=osc(N(.16),decay(210,82,.03),'sin');ex(x,.06,.001);sat(x,1.8);add(y,x,.55);
 for(let k=0;k<9;k++){let q=C.white(N(.004));q=L(flt(q,'hp',C.rr(6500,9800),.7),.5);ex(q,.0015);add(y,q,C.rr(.05,.14),C.rr(.02,.42))}
 return verb(y,{rt:.85,damp:.22,wet:.24,pre:.01})},{pv:.05,mx:6,vr:2});
/* 必殺(big): ブラックホール/コクーン/エリアの玉を放つ重い発射。低い衝撃 + 押し出される空気 + 上がる唸り + 宇宙の残響 */
def('big',-14,C=>{
 const y=zero(1.7);
 let x=C.white(N(.3));x=L(flt(x,'lp',decay(5200,420,.06),.8),.5);ex(x,.07);add(y,x,.9);
 x=osc(N(.8),decay(118,36,.11),'sin');ex(x,.3,.003);sat(x,2.2);add(y,x,1.15);
 x=C.brown(N(1.1));x=L(flt(x,'lp',240,.7),.5);ex(x,.34,.01);add(y,x,.7);
 x=C.white(N(.65));x=L(flt(x,'bp',sweep(280,1750,.5),1.1),.5);sh(x,[[0,0],[.06,.8],[.3,1],[.65,0]]);add(y,x,.5,.02);
 x=osc(N(.6),sweep(240,880,.5),'sin',{r:2.01,i:t=>.3+1.4*Math.exp(-t/.18)});sh(x,[[0,0],[.1,.7],[.4,.6],[.6,0]]);add(y,x,.34,.03);
 add(y,bell(.9,523,[[1,.4,.4],[2.76,.22,.24],[5.4,.12,.13]],C.r),.4,.01);
 add(y,bell(.8,784,[[1,.3,.32],[3.01,.15,.16]],C.r),.3,.09);
 return echo(verb(y,{rt:1.25,damp:.35,wet:.3,pre:.012,size:1.15}),[[.22,.13,2200]])},{pv:.03,mx:3});

/* ============ ミントウサギ : 回転ダッシュ ============ */
/* 必殺(dash): とけたアイスをまき散らして転がる。回転に合わせたうねる風切り + しずくのぱちゃぱちゃ + 甘いきらめき */
def('dash',-18,C=>{
 const y=zero(1.15);
 let x=C.pink(N(.95));x=L(flt(x,'bp',t=>620+1500*Math.pow(.5+.5*Math.sin(t*PI2*7.5),1.6),1.1),.5);
 mul(x,t=>(.35+.65*Math.pow(.5+.5*Math.sin(t*PI2*7.5+1.2),1.4))*Math.min(1,t/.05));sh(x,[[0,0],[.08,1],[.62,.85],[.95,0]]);add(y,x,.85);
 x=C.white(N(.5));x=L(flt(x,'hp',2600,.7),.5);mul(x,t=>.5+.5*Math.sin(t*PI2*15));sh(x,[[0,0],[.05,.8],[.5,0]]);add(y,x,.3,.02);
 for(let k=0;k<16;k++){const t=.03+k*.045+C.rr(-.012,.012);let q=C.white(N(.03));q=L(flt(q,'bp',C.rr(900,2400),2.4),.5);ex(q,.009);add(y,q,C.rr(.14,.3)*(1-k*.03),t)}   /* しずくがはねる */
 x=osc(N(.3),decay(190,74,.05),'sin');ex(x,.1,.002);sat(x,1.7);add(y,x,.6);
 add(y,bell(.55,2637,[[1,.26,.2],[3.01,.12,.1]],C.r),.34,.06);
 add(y,bell(.5,3136,[[1,.22,.17],[3.01,.1,.08]],C.r),.28,.24);
 add(y,bell(.45,2093,[[1,.2,.16]],C.r),.24,.44);
 return verb(y,{rt:.6,damp:.35,wet:.16,pre:.006})},{pv:.04,mx:2});

/* ============ セイリュウ : 変身・解除・剣の命中(※ダッシュと剣の振りはmp3指定のため対象外) ============ */
/* 変身(novaForm): 星のアルペジオが駆け上がり、光の柱が立つ。最後に腹に響く低音と星のシャワー */
def('novaForm',-13,C=>{
 const y=zero(2.1);
 [523,659,784,1047,1319,1568].forEach((f,i)=>{add(y,bell(1.0,f,[[1,.55,.42],[2.01,.28,.24],[3.02,.13,.13],[4.2,.07,.08]],C.r),.5,i*.062);
  add(y,bell(.8,f*2,[[1,.2,.3],[3.01,.08,.14]],C.r),.3,i*.062+.012)});
 let x=C.white(N(.8));x=L(flt(x,'bp',sweep(600,6800,.62),1.3),.5);sh(x,[[0,0],[.12,.5],[.5,1],[.8,0]]);add(y,x,.5);
 x=osc(N(.85),sweep(196,1568,.68),'sin');sh(x,[[0,0],[.2,.5],[.6,.85],[.85,0]]);add(y,x,.3);
 x=osc(N(.9),decay(118,34,.16),'sin');ex(x,.34,.004);sat(x,2.1);add(y,x,1.05,.34);
 x=C.white(N(.4));x=L(flt(x,'lp',decay(6500,500,.07),.8),.5);ex(x,.09);add(y,x,.75,.36);
 for(let k=0;k<22;k++){let q=C.white(N(.004));q=L(flt(q,'hp',C.rr(6800,10200),.7),.5);ex(q,.0016);add(y,q,C.rr(.06,.17),C.rr(.3,1.35))}
 add(y,bell(1.1,2093,[[1,.4,.5],[2.01,.2,.3],[4.2,.1,.16]],C.r),.42,.42);
 return echo(verb(y,{rt:1.5,damp:.22,wet:.34,pre:.012,size:1.2}),[[.26,.14,3000]])},{pv:.02,mx:2});
/* 解除(novaEnd): 星の音が降りてきて、光がほどける。やわらかい下降の風切り */
def('novaEnd',-19,C=>{
 const y=zero(1.4);
 [1319,988,784].forEach((f,i)=>add(y,bell(.85,f,[[1,.5,.38],[2.01,.24,.22],[3.02,.11,.12]],C.r),.46,i*.085));
 let x=C.white(N(.6));x=L(flt(x,'bp',sweep(5200,700,.5),1.3),.5);sh(x,[[0,0],[.06,.8],[.34,.55],[.6,0]]);add(y,x,.4);
 x=osc(N(.55),sweep(880,220,.48),'sin');sh(x,[[0,0],[.08,.7],[.55,0]]);add(y,x,.26);
 x=osc(N(.4),decay(150,58,.07),'sin');ex(x,.14,.002);add(y,x,.5,.05);
 for(let k=0;k<12;k++){let q=C.white(N(.004));q=L(flt(q,'hp',C.rr(6500,9800),.7),.5);ex(q,.0015);add(y,q,C.rr(.05,.13)*(1-k*.05),C.rr(.02,.8))}
 return verb(y,{rt:1.1,damp:.28,wet:.3,pre:.01})},{pv:.03,mx:2});
/* 剣の命中(swordHit): 星の刃が当たる金属の響き + 切り裂く風切り + 重い衝撃 */
def('swordHit',-18,C=>{
 const y=zero(.85);
 let x=C.white(N(.14));x=L(flt(x,'bp',sweep(5200,1500,.1),1.8),.5);ex(x,.03,.002);add(y,x,.65);
 x=C.white(N(.03));x=L(flt(x,'hp',3600,.7),.5);ex(x,.006);add(y,x,.5);
 add(y,bell(.65,2093*(1+C.rr(-.006,.006)),[[1,.6,.3],[2.76,.34,.18],[5.4,.2,.1],[8.93,.1,.05]],C.r),.65);
 add(y,bell(.5,3136,[[1,.3,.2],[3.9,.15,.1]],C.r),.4,.012);
 x=osc(N(.22),decay(175,54,.035),'sin');ex(x,.075,.001);sat(x,2);add(y,x,.85);
 for(let k=0;k<8;k++){let q=C.white(N(.004));q=L(flt(q,'hp',C.rr(7000,10500),.7),.5);ex(q,.0014);add(y,q,C.rr(.06,.15),C.rr(.01,.3))}
 return verb(y,{rt:.7,damp:.25,wet:.2,pre:.006})},{pv:.05,mx:6,vr:2});
/* ============ グループ3(id20〜29)の追加: mp3指定のない音だけをSFXE化 ============
   ※ taraCard/taraHole/taraBH・galeShot/galeForce・tentGrow/tentHit・gigiSpin/gigiOut/gigiBack は
     mp3指定(MPS)のためここには登録しない。tentSlam は MSFB のフォールバック先のため触らない。
     id23プラナハンドの通常/必殺は ironFist/smokeBomb(登録済み)+gi系mp3のため追加なし。 */

/* リオシャラン: 黒い穴の爆発。重力が弾ける低い衝撃+紫の鈴の下降+破片 */
def('taraBoom',-11,C=>{
 const y=zero(2.2);
 add(y,blast(C,{T:1.4,crack:.7,crackTau:.01,crackHp:1400,body:1.1,bodyTau:.11,bodyF0:6500,bodyF1:420,bodyFT:.13,boom:1.5,bf0:96,bf1:26,bfT:.16,boomTau:.42,drive:2.4,rum:.8,rumTau:.4,rumF:200}));
 [1568,1175,880,659].forEach((f,i)=>add(y,bell(.9,f,[[1,.5,.34],[2.76,.24,.18],[5.4,.1,.09]],C.r),.34,i*.055));
 let x=osc(N(.7),decay(320,54,.16),'sin',{r:1.5,i:t=>1.6*Math.exp(-t/.2)});ex(x,.3,.004);add(y,x,.5,.01);
 x=C.white(N(.8));x=L(flt(x,'bp',sweep(3800,420,.65),1.1),.5);sh(x,[[0,0],[.06,1],[.8,0]]);add(y,x,.42,.02);
 scatter(C,y,{n:14,t0:.06,t1:.9,skew:1.6,f0:900,f1:5200,q:4,tau0:.005,tau1:.016,g0:.08,g1:.3,fall:.45});
 return echo(verb(y,{rt:1.3,damp:.42,wet:.3,pre:.01,size:1.15}),[[.24,.14,2200]])},{pv:.03,mx:3,vr:2});

/* プレアデス通常: 悪夢のブレス。砂のざらつき+小石のはじけ+低い唸り */
def('sandPebble',-21,C=>{
 const y=zero(.85);
 let x=C.pink(N(.42));x=L(flt(x,'bp',sweep(420,2600,.3),.9),.5);sh(x,[[0,0],[.05,1],[.2,.75],[.42,0]]);add(y,x,.85);
 x=C.white(N(.3));x=L(flt(x,'hp',3600,.7),.5);ex(x,.09,.004);add(y,x,.4);
 scatter(C,y,{n:9,t0:.01,t1:.3,skew:1.2,f0:1800,f1:6400,q:5,tau0:.003,tau1:.01,g0:.1,g1:.34,fall:.18});
 x=osc(N(.45),decay(210,92,.12),'tri',{r:1.5,i:t=>.8*Math.exp(-t/.15)});ex(x,.16,.006);add(y,x,.42);
 x=osc(N(.5),t=>740+260*Math.sin(t*PI2*7),'sin');sh(x,[[0,0],[.12,.7],[.5,0]]);add(y,x,.1,.03);
 return verb(y,{rt:.7,damp:.45,wet:.2,pre:.007})},{pv:.06,mx:6,vr:2});
/* プレアデス必殺(投げる): 黒い夢の玉。うなる風+鎖のじゃらつき */
def('sandStorm',-19,C=>{
 const y=zero(1.1);
 let x=C.pink(N(.65));x=L(flt(x,'bp',sweep(300,2400,.5),1),.5);sh(x,[[0,0],[.1,1],[.4,.8],[.65,0]]);add(y,x,.9);
 x=osc(N(.7),sweep(140,420,.55),'sine');sh(x,[[0,0],[.15,.8],[.7,0]]);add(y,x,.5);
 x=osc(N(.7),t=>880+420*Math.sin(t*PI2*5.2),'sin');sh(x,[[0,0],[.2,.6],[.7,0]]);add(y,x,.12,.04);
 scatter(C,y,{n:12,t0:.03,t1:.55,skew:1,f0:2600,f1:7600,q:6,tau0:.004,tau1:.012,g0:.07,g1:.26,fall:.5});
 return verb(y,{rt:.9,damp:.4,wet:.26,pre:.009})},{pv:.04,mx:3,vr:2});
/* プレアデス必殺(着地): 闇が開く衝撃+不協和な鈴+鎖が弾ける */
def('sandStormLand',-12,C=>{
 const y=zero(2.4);
 add(y,blast(C,{T:1.5,crack:.55,crackTau:.012,crackHp:1100,body:1.05,bodyTau:.14,bodyF0:4800,bodyF1:280,bodyFT:.16,boom:1.4,bf0:82,bf1:24,bfT:.18,boomTau:.5,drive:2.4,rum:.9,rumTau:.48,rumF:170}));
 let x=C.pink(N(1.3));x=L(flt(x,'lp',decay(2600,240,.4),.75),.5);ex(x,.42,.015);add(y,x,.75,.02);
 [466,554,698,932].forEach((f,i)=>add(y,bell(1.2,f*(1+C.rr(-.006,.006)),[[1,.42,.5],[2.76,.2,.26],[5.4,.08,.12]],C.r),.3,.03+i*.07));
 scatter(C,y,{n:20,t0:.04,t1:1.1,skew:1.5,f0:2200,f1:8200,q:6,tau0:.004,tau1:.014,g0:.08,g1:.34,fall:.55});
 x=osc(N(1),decay(118,44,.3),'saw');x=L(flt(x,'lp',700,.8),.5);sat(x,2);ex(x,.4,.01);add(y,x,.4,.02);
 return echo(verb(y,{rt:1.5,damp:.42,wet:.32,pre:.012,size:1.25}),[[.3,.13,1800]])},{pv:.03,mx:2,vr:2});

/* カワイーブ通常: 水色クリスタルの星。FMのきらめき+ガラスの鈴+電気の芯 */
def('jessieShot',-20,C=>{
 const y=zero(.9);
 let x=osc(N(.3),decay(2900,840,.04),'sin',{r:2.76,i:t=>.5+3.2*Math.exp(-t/.045)});ex(x,.085,.001);add(y,x,.75);
 add(y,bell(.8,2093,[[1,.5,.34],[2.76,.28,.2],[5.4,.14,.11],[8.93,.06,.06]],C.r),.5,.004);
 x=C.white(N(.16));x=L(flt(x,'bp',sweep(1800,6200,.12),1.6),.5);sh(x,[[0,0],[.02,1],[.16,0]]);add(y,x,.42);
 x=osc(N(.18),decay(420,150,.035),'tri');ex(x,.06,.001);add(y,x,.34);
 return verb(y,{rt:.85,damp:.3,wet:.27,pre:.009})},{pv:.05,mx:6,vr:2});
/* カワイーブ跳ね返り: 高い跳ね返りのピン */
def('jessieBounce',-22,C=>{
 const y=zero(.65);
 add(y,bell(.55,2637*(1+C.rr(-.01,.01)),[[1,.6,.24],[2.76,.3,.14],[5.4,.12,.07]],C.r),.65);
 let x=osc(N(.16),sweep(1500,3100,.11),'sin',{r:2.01,i:t=>1.8*Math.exp(-t/.05)});ex(x,.06,.001);add(y,x,.45,.005);
 x=C.white(N(.06));x=L(flt(x,'hp',5200,.7),.5);ex(x,.014);add(y,x,.32);
 return verb(y,{rt:.6,damp:.3,wet:.22,pre:.006})},{pv:.06,mx:6,vr:2});
/* カワイーブ必殺(投げる): がらくたの玉。風切り+金属のじゃらつき */
def('jessieScrap',-20,C=>{
 const y=zero(.95);
 let x=C.white(N(.5));x=L(flt(x,'bp',sweep(500,2100,.4),1.1),.5);sh(x,[[0,0],[.08,1],[.5,0]]);add(y,x,.7);
 scatter(C,y,{n:10,t0:.02,t1:.45,skew:1,f0:1400,f1:5600,q:5,tau0:.005,tau1:.016,g0:.08,g1:.3,fall:.4});
 [880,1319].forEach((f,i)=>add(y,bell(.45,f,[[1,.34,.18],[3.9,.18,.09],[7.2,.07,.05]],C.r),.3,.05+i*.13));
 x=osc(N(.3),sweep(300,620,.26),'tri');sh(x,[[0,0],[.06,.8],[.3,0]]);add(y,x,.28);
 return verb(y,{rt:.65,damp:.42,wet:.18,pre:.007})},{pv:.05,mx:3,vr:2});
/* カワイーブ必殺(着地): 幼虫タレット設置。重い着地+金属の組み上がり+起動の電子音 */
def('jessieLand',-15,C=>{
 const y=zero(1.5);
 add(y,blast(C,{T:.8,crack:.6,crackTau:.008,crackHp:1600,body:.95,bodyTau:.07,bodyF0:5600,bodyF1:600,bodyFT:.08,boom:1.15,bf0:128,bf1:42,bfT:.09,boomTau:.24,drive:2.1,rum:.5,rumTau:.24,rumF:300}));
 [740,1108,1479].forEach((f,i)=>add(y,bell(.6,f,[[1,.42,.24],[3.9,.2,.12],[7.2,.08,.06]],C.r),.42,i*.055));
 scatter(C,y,{n:12,t0:.02,t1:.6,skew:1.5,f0:1200,f1:6000,q:5,tau0:.005,tau1:.016,g0:.08,g1:.32,fall:.35});
 let x=osc(N(.34),sweep(420,1250,.28),'saw');x=L(flt(x,'bp',1600,2.2),.5);sh(x,[[0,0],[.05,.8],[.34,0]]);add(y,x,.3,.16);
 [1568,2093].forEach((f,i)=>add(y,bell(.5,f,[[1,.5,.22],[2.01,.22,.12]],C.r),.34,.42+i*.09));
 return verb(y,{rt:.8,damp:.42,wet:.2,pre:.008})},{pv:.04,mx:3,vr:2});
/* タレットの弾: 短い酸のペウ */
def('jessieTur',-24,C=>{
 const y=zero(.5);
 let x=osc(N(.14),decay(1900,620,.025),'sin',{r:2.4,i:t=>.4+2.4*Math.exp(-t/.03)});ex(x,.045,.001);add(y,x,.7);
 x=C.white(N(.07));x=L(flt(x,'hp',4600,.7),.5);ex(x,.016);add(y,x,.4);
 add(y,bell(.3,1568,[[1,.32,.12],[2.76,.14,.07]],C.r),.3,.003);
 return verb(y,{rt:.4,damp:.4,wet:.14,pre:.005})},{pv:.07,mx:8,vr:2});
/* タレット破壊: 金属と結晶が砕けて崩れる */
def('jessieBreak',-14,C=>{
 const y=zero(1.6);
 add(y,blast(C,{T:.9,crack:.8,crackTau:.009,crackHp:1800,body:1,bodyTau:.09,bodyF0:6800,bodyF1:500,bodyFT:.1,boom:1.2,bf0:110,bf1:36,bfT:.11,boomTau:.3,drive:2.3,rum:.6,rumTau:.3,rumF:260}));
 [988,740,554].forEach((f,i)=>add(y,bell(.8,f*(1+C.rr(-.01,.01)),[[1,.44,.3],[3.9,.22,.15],[7.2,.09,.07]],C.r),.42,i*.06));
 scatter(C,y,{n:22,t0:.01,t1:.95,skew:1.6,f0:1600,f1:8600,q:5,tau0:.004,tau1:.015,g0:.08,g1:.36,fall:.5});
 let x=osc(N(.5),decay(620,130,.12),'saw');x=L(flt(x,'lp',1800,.8),.5);ex(x,.18,.004);add(y,x,.34,.03);
 return verb(y,{rt:.95,damp:.44,wet:.24,pre:.009})},{pv:.04,mx:3,vr:2});

/* ユノ通常: サイコエネルギーの玉。上昇するFM+ガラスの鈴+空気の裂け */
def('mandyShot',-20,C=>{
 const y=zero(.9);
 let x=osc(N(.34),sweep(820,2600,.22),'sin',{r:1.41,i:t=>.4+2.6*Math.sin(Math.PI*Math.min(1,t/.34))});ex(x,.1,.002);add(y,x,.72);
 add(y,bell(.75,1568,[[1,.42,.3],[2.76,.22,.17],[5.4,.1,.09]],C.r),.42,.01);
 x=C.white(N(.2));x=L(flt(x,'bp',sweep(1400,5600,.16),1.5),.5);sh(x,[[0,0],[.03,1],[.2,0]]);add(y,x,.44);
 x=osc(N(.2),decay(260,96,.04),'tri');ex(x,.07,.001);add(y,x,.4);
 return verb(y,{rt:.9,damp:.3,wet:.27,pre:.01})},{pv:.05,mx:6,vr:2});
/* ユノ必殺: サイコ光線。爆発的な放出+下降する太い光線+放電のパチパチ+残響 */
def('mandyRay',-11,C=>{
 const y=zero(2.2);
 add(y,blast(C,{T:1.2,crack:1,crackTau:.008,crackHp:1700,body:1.2,bodyTau:.09,bodyF0:8200,bodyF1:700,bodyFT:.1,boom:1.35,bf0:118,bf1:34,bfT:.13,boomTau:.36,drive:2.4,rum:.7,rumTau:.34,rumF:280}));
 let x=osc(N(.85),decay(2600,180,.16),'saw',{r:1.5,i:t=>1.4*Math.exp(-t/.25)});x=L(flt(x,'lp',decay(6800,900,.3),.8),.5);sat(x,2.6);ex(x,.34,.003);add(y,x,.85,.01);
 x=C.white(N(.9));x=L(flt(x,'hp',2400,.7),.5);x=gate(C,x,1100,.5,.18);ex(x,.3,.004);add(y,x,.55,.01);
 x=osc(N(.7),decay(1500,240,.14),'sin',{r:2.76,i:t=>2*Math.exp(-t/.18)});ex(x,.26,.002);add(y,x,.5,.02);
 [2093,2637,3136].forEach((f,i)=>add(y,bell(.8,f,[[1,.4,.3],[2.76,.18,.16]],C.r),.26,.03+i*.04));
 return echo(verb(y,{rt:1.25,damp:.4,wet:.3,pre:.01,size:1.15}),[[.26,.13,2400]])},{pv:.03,mx:2,vr:2});

/* ゼルドアーナ: 壁にぶつかって気絶。星が回る鈴のうねり+鈍い衝撃 */
def('galeStun',-18,C=>{
 const y=zero(1.1);
 let x=osc(N(.32),decay(190,64,.05),'sin');ex(x,.11,.002);sat(x,1.8);add(y,x,.95);
 x=C.white(N(.14));x=L(flt(x,'lp',1600,.8),.5);ex(x,.04);add(y,x,.55);
 [2093,2637,2093,3136].forEach((f,i)=>add(y,bell(.55,f,[[1,.52,.24],[2.76,.24,.13]],C.r),.36,.04+i*.11));
 x=osc(N(.7),t=>1180+520*Math.sin(t*PI2*6.5),'sin');sh(x,[[0,0],[.15,.55],[.7,0]]);add(y,x,.13,.05);
 return verb(y,{rt:.7,damp:.36,wet:.2,pre:.007})},{pv:.04,mx:4,vr:2});

/* サイクス通常: ぬるっと投げる。粘る水音+泡の上昇+しずく */
def('tentFire',-21,C=>{
 const y=zero(.85);
 let x=C.pink(N(.4));x=L(flt(x,'bp',sweep(380,1500,.32),1),.5);sh(x,[[0,0],[.06,1],[.4,0]]);add(y,x,.8);
 for(let k=0;k<5;k++){const f0=C.rr(220,520),t=C.rr(.01,.3);x=osc(N(.16),s=>f0*(1+1.5*Math.min(1,s/.045)),'sin');ex(x,.035,.002);add(y,x,C.rr(.28,.52),t)}
 x=osc(N(.3),sweep(240,560,.24),'tri');sh(x,[[0,0],[.06,.75],[.3,0]]);add(y,x,.36);
 return verb(y,{rt:.55,damp:.5,wet:.16,pre:.006})},{pv:.06,mx:5,vr:2});
/* サイクス必殺(呼び起こし): 深い脈動+泡が沸き上がる */
def('tentCall',-15,C=>{
 const y=zero(1.5);
 for(let i=0;i<3;i++){let x=osc(N(.5),decay(118-i*12,52,.09),'sin');ex(x,.17,.004);sat(x,2);add(y,x,.9-i*.16,i*.17)}
 let x=C.pink(N(1));x=L(flt(x,'lp',decay(900,260,.4),.8),.5);mul(x,t=>.65+.35*Math.sin(t*PI2*4.6));ex(x,.38,.02);add(y,x,.6,.02);
 for(let k=0;k<9;k++){const f0=C.rr(180,460),t=C.rr(.03,.75);x=osc(N(.18),s=>f0*(1+1.6*Math.min(1,s/.05)),'sin');ex(x,.04,.002);add(y,x,C.rr(.24,.48),t)}
 add(y,bell(.9,660,[[1,.3,.36],[2.76,.14,.18]],C.r),.26,.3);
 return verb(y,{rt:1,damp:.48,wet:.26,pre:.01,size:1.1})},{pv:.03,mx:2,vr:2});
/* サイクス触手の回転: 大きな風切り+濡れた尾 */
def('tentSwing',-17,C=>{
 const y=zero(.95);
 let x=C.white(N(.55));x=L(flt(x,'bp',sweep(320,3400,.42),1.1),.5);sh(x,[[0,0],[.16,1],[.34,.85],[.55,0]]);add(y,x,.95);
 x=C.pink(N(.5));x=L(flt(x,'lp',sweep(500,1800,.4),.8),.5);sh(x,[[0,0],[.18,.9],[.5,0]]);add(y,x,.6,.02);
 x=osc(N(.45),sweep(150,340,.36),'tri');sh(x,[[0,0],[.16,.7],[.45,0]]);add(y,x,.34);
 for(let k=0;k<4;k++){const f0=C.rr(300,640);x=osc(N(.14),s=>f0*(1+1.3*Math.min(1,s/.04)),'sin');ex(x,.03,.002);add(y,x,.26,.3+k*.05)}
 return verb(y,{rt:.6,damp:.48,wet:.17,pre:.007})},{pv:.05,mx:4,vr:2});
/* サイクス触手が崩れる: ぐしゃっと潰れてしずくが落ちる */
def('tentBreak',-17,C=>{
 const y=zero(1.2);
 let x=C.pink(N(.55));x=L(flt(x,'lp',decay(1500,240,.18),.8),.5);ex(x,.2,.006);add(y,x,.9);
 x=osc(N(.5),decay(420,72,.11),'sin',{r:1.5,i:t=>1.2*Math.exp(-t/.14)});ex(x,.18,.003);add(y,x,.62);
 for(let k=0;k<7;k++){const f0=C.rr(260,720),t=C.rr(.04,.55);x=osc(N(.15),s=>f0*(1+1.4*Math.min(1,s/.04)),'sin');ex(x,.032,.002);add(y,x,C.rr(.2,.42),t)}
 x=C.brown(N(.7));x=L(flt(x,'lp',320,.7),.5);ex(x,.26,.01);add(y,x,.45,.02);
 return verb(y,{rt:.7,damp:.5,wet:.18,pre:.007})},{pv:.05,mx:4,vr:2});

/* プラゴルーグ通常(投げる): 銅の避雷針。風切り+銅の鈴のうなり */
def('frogJump',-21,C=>{
 const y=zero(.85);
 let x=C.white(N(.4));x=L(flt(x,'bp',sweep(600,2800,.32),1.2),.5);sh(x,[[0,0],[.07,1],[.4,0]]);add(y,x,.66);
 add(y,bell(.65,1180,[[1,.42,.26],[2.94,.24,.15],[5.43,.11,.08],[8.2,.05,.05]],C.r),.44,.01);
 x=osc(N(.3),sweep(320,720,.24),'tri');sh(x,[[0,0],[.06,.7],[.3,0]]);add(y,x,.3);
 return verb(y,{rt:.6,damp:.42,wet:.18,pre:.006})},{pv:.05,mx:5,vr:2});
/* プラゴルーグ着地: 避雷針が突き刺さる。金属の衝撃+地面の鈍音+放電 */
def('frogLand',-17,C=>{
 const y=zero(1.1);
 add(y,blast(C,{T:.7,crack:.65,crackTau:.007,crackHp:1900,body:.85,bodyTau:.055,bodyF0:6000,bodyF1:650,bodyFT:.07,boom:1.05,bf0:136,bf1:46,bfT:.08,boomTau:.2,drive:2,rum:.42,rumTau:.2,rumF:320}));
 add(y,bell(.85,1320,[[1,.5,.34],[2.94,.3,.2],[5.43,.15,.11],[8.2,.07,.06]],C.r),.55,.004);
 add(y,arc(C,.22,{hp:2600,rate:1200,buzz:.3,chirp:.34}),.42,.01);
 scatter(C,y,{n:8,t0:.02,t1:.45,skew:1.5,f0:900,f1:5200,q:4,tau0:.005,tau1:.014,g0:.07,g1:.28,fall:.3});
 return verb(y,{rt:.75,damp:.42,wet:.2,pre:.007})},{pv:.04,mx:5,vr:2});
/* プラゴルーグ電撃: 三角形・杭を走る放電+低いうなり */
def('frogZap',-13,C=>{
 const y=zero(1.2);
 add(y,arc(C,.42,{hp:1700,rate:950,buzz:.5,chirp:.5}),1);
 let x=osc(N(.4),decay(150,54,.07),'sin');ex(x,.14,.002);sat(x,2.1);add(y,x,.8,.01);
 add(y,bell(.7,1760,[[1,.36,.26],[2.94,.18,.14]],C.r),.34,.02);
 x=C.white(N(.3));x=L(flt(x,'hp',4200,.7),.5);x=gate(C,x,1400,.45,.16);ex(x,.11,.002);add(y,x,.5,.01);
 return verb(y,{rt:.8,damp:.4,wet:.24,pre:.008})},{pv:.05,mx:5,vr:2});
/* プラゴルーグ必殺(杭を打つ): 銅の杭の打ち込み */
def('frogStake',-18,C=>{
 const y=zero(.95);
 add(y,blast(C,{T:.6,crack:.7,crackTau:.006,crackHp:2100,body:.8,bodyTau:.045,bodyF0:6400,bodyF1:720,bodyFT:.06,boom:.95,bf0:150,bf1:52,bfT:.07,boomTau:.16,drive:2,rum:.36,rumTau:.16,rumF:340}));
 add(y,bell(.7,1046,[[1,.48,.28],[2.94,.27,.16],[5.43,.13,.09]],C.r),.5,.003);
 add(y,arc(C,.16,{hp:2800,rate:1300,buzz:.24,chirp:.28}),.34,.012);
 return verb(y,{rt:.65,damp:.42,wet:.18,pre:.006})},{pv:.05,mx:6,vr:2});
/* プラゴルーグ必殺(爆発): 杭の電撃爆発 */
def('frogBoom',-10,C=>{
 const y=zero(2.3);
 add(y,blast(C,{T:1.5,crack:1,crackTau:.009,crackHp:1500,body:1.25,bodyTau:.12,bodyF0:7600,bodyF1:460,bodyFT:.14,boom:1.5,bf0:92,bf1:26,bfT:.17,boomTau:.46,drive:2.5,rum:.85,rumTau:.44,rumF:210}));
 add(y,arc(C,.55,{hp:1500,rate:900,buzz:.55,chirp:.55}),.85,.01);
 [1320,1046,784].forEach((f,i)=>add(y,bell(.9,f,[[1,.4,.32],[2.94,.2,.18],[5.43,.09,.1]],C.r),.36,i*.05));
 scatter(C,y,{n:18,t0:.05,t1:1.05,skew:1.6,f0:800,f1:6800,q:4,tau0:.005,tau1:.017,g0:.08,g1:.36,fall:.5});
 return echo(verb(y,{rt:1.35,damp:.42,wet:.3,pre:.011,size:1.2}),[[.27,.13,2100]])},{pv:.03,mx:3,vr:2});

/* カザリリュウ通常: 刻印の光弾。鋭い発射+FMの下降+残響 */
def('rayShot',-20,C=>{
 const y=zero(.95);
 let x=C.white(N(.05));x=L(flt(x,'hp',2600,.7),.5);ex(x,.008);add(y,x,.65);
 x=osc(N(.3),decay(3200,520,.04),'sin',{r:2.01,i:t=>.5+3*Math.exp(-t/.04)});ex(x,.08,.001);add(y,x,.78);
 x=C.white(N(.22));x=L(flt(x,'bp',sweep(5200,1400,.18),1.4),.5);sh(x,[[0,0],[.025,1],[.22,0]]);add(y,x,.5);
 x=osc(N(.2),decay(300,92,.04),'tri');ex(x,.07,.001);add(y,x,.42);
 add(y,bell(.6,2093,[[1,.36,.24],[2.76,.16,.13]],C.r),.34,.006);
 return echo(verb(y,{rt:.9,damp:.36,wet:.26,pre:.009}),[[.18,.12,2600]])},{pv:.04,mx:6,vr:2});
/* カザリリュウ刻印: ロックオンの電子音 */
def('rayMark',-22,C=>{
 const y=zero(.7);
 [1760,2637].forEach((f,i)=>add(y,bell(.45,f,[[1,.55,.2],[2.01,.24,.11]],C.r),.5,i*.085));
 let x=osc(N(.2),sweep(1200,2400,.16),'sin');sh(x,[[0,0],[.04,.7],[.2,0]]);add(y,x,.26);
 return verb(y,{rt:.55,damp:.32,wet:.2,pre:.006})},{pv:.03,mx:5,vr:2});
/* カザリリュウ必殺(狙い): 充電が上がる音+シールドのきらめき+刻みの加速 */
def('rayCharge',-16,C=>{
 const y=zero(1.7);
 let x=osc(N(1.35),sweep(220,1760,1.25),'sin',{r:2.01,i:t=>.3+1.7*Math.sin(Math.PI*Math.min(1,t/1.35))});sh(x,[[0,0],[.18,.75],[1.1,.95],[1.35,0]]);add(y,x,.52);
 x=osc(N(1.35),sweep(110,880,1.25),'saw');x=L(flt(x,'lp',sweep(700,5200,1.25),1),.5);sh(x,[[0,0],[.2,.6],[1.35,0]]);add(y,x,.34);
 x=C.white(N(1.2));x=L(flt(x,'bp',sweep(600,4600,1.1),1.6),.5);sh(x,[[0,0],[.25,.65],[1.2,0]]);add(y,x,.36,.05);
 for(let i=0;i<9;i++){const t=.08+1.05*Math.pow(i/8,1.6);let q=C.white(N(.025));q=L(flt(q,'bp',2200+i*320,4),.5);ex(q,.006);add(y,q,.3,t)}
 add(y,bell(1,1568,[[1,.4,.4],[2.76,.18,.22]],C.r),.3,.55);
 return verb(y,{rt:.9,damp:.34,wet:.26,pre:.01})},{pv:.02,mx:2,vr:1});
/* カザリリュウ必殺(発射): ミサイル一斉発射 */
def('rayEnd',-12,C=>{
 const y=zero(1.9);
 add(y,blast(C,{T:1,crack:.85,crackTau:.009,crackHp:1600,body:1.1,bodyTau:.09,bodyF0:7000,bodyF1:600,bodyFT:.1,boom:1.25,bf0:104,bf1:32,bfT:.13,boomTau:.34,drive:2.3,rum:.65,rumTau:.32,rumF:260}));
 for(let i=0;i<5;i++){const t=i*.07;let x=C.pink(N(.7));x=L(flt(x,'bp',sweep(420,2600,.55),1),.5);sh(x,[[0,0],[.09,1],[.7,0]]);add(y,x,.52,t);
  x=osc(N(.5),sweep(300,980,.42),'tri');sh(x,[[0,0],[.08,.7],[.5,0]]);add(y,x,.26,t)}
 let x=C.white(N(.5));x=L(flt(x,'hp',3000,.7),.5);x=gate(C,x,1000,.5,.2);ex(x,.18,.003);add(y,x,.42,.02);
 return echo(verb(y,{rt:1.1,damp:.42,wet:.28,pre:.01,size:1.1}),[[.24,.12,2200]])},{pv:.03,mx:2,vr:2});
/* カザリリュウ必殺(着弾): ミサイルの爆発 */
def('rayBoom',-12,C=>{
 const y=zero(1.9);
 add(y,blast(C,{T:1.3,crack:.9,crackTau:.01,crackHp:1400,body:1.15,bodyTau:.11,bodyF0:6800,bodyF1:480,bodyFT:.12,boom:1.4,bf0:98,bf1:28,bfT:.15,boomTau:.4,drive:2.4,rum:.75,rumTau:.38,rumF:230}));
 let x=C.pink(N(.9));x=L(flt(x,'lp',decay(3200,300,.3),.75),.5);ex(x,.3,.01);add(y,x,.7,.01);
 scatter(C,y,{n:16,t0:.04,t1:.9,skew:1.6,f0:700,f1:5600,q:4,tau0:.005,tau1:.017,g0:.08,g1:.34,fall:.45});
 add(y,bell(.8,1568,[[1,.36,.3],[2.76,.16,.16]],C.r),.3,.02);
 return echo(verb(y,{rt:1.15,damp:.44,wet:.28,pre:.01}),[[.22,.12,2000]])},{pv:.04,mx:5,vr:2});

/* リアミソラ通常: ステラキャノン。時計の刻み+星のFM弾 */
def('fnxShot',-20,C=>{
 const y=zero(.9);
 let x=C.white(N(.03));x=L(flt(x,'bp',4200,3),.5);ex(x,.006);add(y,x,.5);
 x=osc(N(.3),decay(2600,760,.04),'sin',{r:3.02,i:t=>.5+2.8*Math.exp(-t/.04)});ex(x,.08,.001);add(y,x,.72);
 add(y,bell(.75,1976,[[1,.44,.3],[3.02,.22,.17],[6.1,.1,.09]],C.r),.44,.005);
 x=C.white(N(.18));x=L(flt(x,'bp',sweep(2000,5800,.14),1.5),.5);sh(x,[[0,0],[.02,1],[.18,0]]);add(y,x,.42);
 x=osc(N(.18),decay(340,120,.035),'tri');ex(x,.06,.001);add(y,x,.36);
 return verb(y,{rt:.85,damp:.3,wet:.26,pre:.009})},{pv:.05,mx:7,vr:2});
/* リアミソラ必殺(投げる): 時計の玉。刻みながら上昇するうなり */
def('fnxThrow',-18,C=>{
 const y=zero(1.15);
 let x=osc(N(.75),sweep(420,1568,.65),'sin',{r:3.02,i:t=>.4+1.8*Math.sin(Math.PI*Math.min(1,t/.75))});sh(x,[[0,0],[.12,.85],[.75,0]]);add(y,x,.55);
 x=C.white(N(.6));x=L(flt(x,'bp',sweep(700,3400,.55),1.3),.5);sh(x,[[0,0],[.1,.9],[.6,0]]);add(y,x,.5);
 for(let i=0;i<6;i++){let q=C.white(N(.025));q=L(flt(q,'bp',3600+i*240,4.5),.5);ex(q,.006);add(y,q,.34,i*.11)}
 add(y,bell(.8,1319,[[1,.4,.34],[3.02,.2,.18]],C.r),.36,.08);
 return verb(y,{rt:.85,damp:.32,wet:.26,pre:.009})},{pv:.04,mx:3,vr:2});
/* リアミソラ必殺(着地): 時間フィールドが開く。深い鈴の和音+逆再生のような膨らみ+刻み */
def('fnxLand',-14,C=>{
 const y=zero(2);
 let x=C.pink(N(.9));x=L(flt(x,'bp',sweep(300,2800,.7),1),.5);sh(x,[[0,0],[.55,1],[.9,0]]);add(y,x,.72);
 x=osc(N(.8),decay(132,48,.18),'sin');ex(x,.3,.01);sat(x,2);add(y,x,.85,.28);
 [659,988,1319,1976].forEach((f,i)=>add(y,bell(1.3,f,[[1,.44,.55],[3.02,.2,.3],[6.1,.09,.15]],C.r),.38,.3+i*.07));
 for(let i=0;i<8;i++){let q=C.white(N(.025));q=L(flt(q,'bp',3200+i*200,4.5),.5);ex(q,.006);add(y,q,.28,.34+i*.09)}
 x=C.white(N(.7));x=L(flt(x,'hp',5200,.7),.5);ex(x,.24,.01);add(y,x,.34,.3);
 return echo(verb(y,{rt:1.4,damp:.32,wet:.32,pre:.012,size:1.15}),[[.34,.12,2600]])},{pv:.03,mx:2,vr:2});
/* ============ ヴェネラ : 毒が溜まっていない(拒否) ============ */
/* 空の瓶を叩く乾いた音+下がる二音 */
def('venDeny',-20,C=>{
 const y=zero(.55);
 add(y,bell(.4,880,[[1,.6,.14],[2.76,.24,.07]],C.r),.4);
 add(y,bell(.42,659.25,[[1,.55,.16],[2.76,.2,.08]],C.r),.36,.11);
 let x=C.white(N(.05));x=L(flt(x,'hp',3200,.7),.5);ex(x,.007);add(y,x,.4);
 x=osc(N(.22),sweep(330,196,.18),'tri');sh(x,[[0,0],[.02,.7],[.22,0]]);add(y,x,.3,.02);
 return verb(y,{rt:.5,damp:.4,wet:.14,pre:.004})},{pv:.02,mx:3});

/* ============ ヴェルタ/グレイア : 位置交換(羽根と印) ============ */
/* 通常: 羽根が空気を切る+紫の印のベルが二重に寄る */
def('swpShot',-21,C=>{
 const y=zero(.9);
 let x=C.white(N(.3));x=L(flt(x,'bp',sweep(900,4200,.2),1.4),.5);mul(x,t=>.65+.35*Math.sin(t*PI2*26));sh(x,[[0,0],[.04,1],[.3,0]]);add(y,x,.5);
 add(y,bell(.65,880,[[1,.55,.28],[2.76,.22,.14],[5.4,.1,.07]],C.r),.3,.01);
 add(y,bell(.65,1318.5,[[1,.45,.26],[2.76,.18,.12]],C.r),.24,.07);
 x=osc(N(.24),sweep(660,1320,.18),'sin');sh(x,[[0,0],[.05,.75],[.24,0]]);add(y,x,.24);
 x=osc(N(.18),decay(220,110,.05),'sin');ex(x,.07,.002);add(y,x,.34);
 return verb(y,{rt:.85,damp:.28,wet:.28,pre:.009})},{pv:.04,mx:5,vr:2});
/* 印が付く: 羽根が刺さるピン+印の和音が固定される */
def('swpMark',-19,C=>{
 const y=zero(.9);
 let x=C.white(N(.06));x=L(flt(x,'hp',4200,.7),.5);ex(x,.008);add(y,x,.5);
 [1567.98,2093].forEach((f,i)=>add(y,bell(.7,f,[[1,.55,.3],[2.76,.2,.14]],C.r),.34,i*.05));
 x=osc(N(.3),t=>1046.5*(1+.06*Math.sin(t*PI2*18)*Math.exp(-t/.12)),'sin');sh(x,[[0,0],[.03,.85],[.3,0]]);add(y,x,.3,.03);
 x=C.white(N(.22));x=L(flt(x,'bp',sweep(2600,900,.16),1.5),.5);mul(x,t=>.6+.4*Math.sin(t*PI2*30));sh(x,[[0,0],[.03,.8],[.22,0]]);add(y,x,.32,.02);
 return verb(y,{rt:.8,damp:.3,wet:.26,pre:.008})},{pv:.05,mx:4,vr:2});
/* 位置交換: 二つの場所で羽根がはじけ、音程が交差して入れ替わる */
def('swpGo',-14,C=>{
 const y=zero(1.6);
 let x=osc(N(.55),sweep(523.25,1567.98,.42),'sin',{r:2.01,i:t=>.4+1.6*Math.sin(Math.PI*Math.min(1,t/.55))});sh(x,[[0,0],[.06,.9],[.55,0]]);add(y,x,.5);
 x=osc(N(.55),sweep(1567.98,523.25,.42),'sin');sh(x,[[0,0],[.06,.75],[.55,0]]);add(y,x,.38,.02);
 [523.25,1046.5,783.99,1567.98].forEach((f,i)=>add(y,bell(.9,f,[[1,.55,.36],[2.76,.22,.18]],C.r),.3,i*.055));
 x=C.white(N(.6));x=L(flt(x,'bp',sweep(700,5200,.45),1.3),.5);mul(x,t=>.55+.45*Math.sin(t*PI2*22));sh(x,[[0,0],[.07,1],[.6,0]]);add(y,x,.52);
 scatter(C,y,{n:12,t0:.02,t1:.55,skew:1.4,f0:2400,f1:8000,q:4,tau0:.005,tau1:.013,g0:.07,g1:.24,fall:.45});
 x=osc(N(.6),decay(130,58,.16),'sin');ex(x,.22,.004);sat(x,1.7);add(y,x,.78,.05);
 return verb(y,{rt:1.2,damp:.28,wet:.32,pre:.01,size:1.05})},{pv:.02,mx:2,vr:2});
/* 印が無い(拒否): 羽根が空を切って下がる */
def('swpDeny',-20,C=>{
 const y=zero(.55);
 let x=C.white(N(.2));x=L(flt(x,'bp',sweep(3200,900,.15),1.5),.5);mul(x,t=>.6+.4*Math.sin(t*PI2*28));sh(x,[[0,0],[.03,.9],[.2,0]]);add(y,x,.42);
 add(y,bell(.4,740,[[1,.55,.15],[2.76,.2,.08]],C.r),.36);
 add(y,bell(.42,554.37,[[1,.5,.17],[2.76,.18,.09]],C.r),.34,.1);
 return verb(y,{rt:.5,damp:.38,wet:.16,pre:.004})},{pv:.02,mx:3});

/* ============ ポルタ/エルスリーズ : ポータル(空間の裂け目) ============ */
/* 通常: 裂け目をまとった弾。渦巻く風切り+空間のうなり */
def('prtShot',-21,C=>{
 const y=zero(.85);
 let x=C.white(N(.32));x=L(flt(x,'bp',sweep(600,3800,.22),1.35),.5);mul(x,t=>.55+.45*Math.sin(t*PI2*19+Math.sin(t*50)));sh(x,[[0,0],[.04,1],[.32,0]]);add(y,x,.55);
 x=osc(N(.3),t=>420*Math.pow(3,Math.min(1,t/.2))*(1+.04*Math.sin(t*PI2*24)),'sin',{r:3.02,i:t=>.3+1.4*Math.exp(-t/.09)});sh(x,[[0,0],[.04,.85],[.3,0]]);add(y,x,.36);
 add(y,bell(.6,1174.66,[[1,.5,.26],[3.02,.2,.13]],C.r),.26,.03);
 x=osc(N(.18),decay(196,92,.05),'sin');ex(x,.07,.002);add(y,x,.36);
 return verb(y,{rt:.8,damp:.3,wet:.26,pre:.008})},{pv:.05,mx:5,vr:2});
/* ポータルを開く: 空間が裂けて渦が立ち上がる上昇音+深い共鳴 */
def('prtOpen',-14,C=>{
 const y=zero(1.8);
 let x=osc(N(.8),sweep(196,783.99,.62),'sin',{r:2.01,i:t=>.4+2*Math.sin(Math.PI*Math.min(1,t/.8))});sh(x,[[0,0],[.08,.95],[.8,0]]);add(y,x,.58);
 x=C.white(N(.85));x=L(flt(x,'bp',sweep(420,3600,.68),1.25),.5);mul(x,t=>.5+.5*Math.sin(t*PI2*15+Math.sin(t*34)*2));sh(x,[[0,0],[.1,1],[.85,0]]);add(y,x,.55);
 [392,783.99,1174.66].forEach((f,i)=>add(y,bell(1,f,[[1,.55,.4],[3.02,.22,.2]],C.r),.3,.1+i*.09));
 x=osc(N(.9),decay(98,46,.28),'sin');ex(x,.34,.01);sat(x,1.7);add(y,x,.82,.12);
 scatter(C,y,{n:10,t0:.08,t1:.7,skew:1.3,f0:2200,f1:7600,q:4,tau0:.005,tau1:.013,g0:.06,g1:.2,fall:.5});
 return verb(y,{rt:1.35,damp:.28,wet:.34,pre:.011,size:1.1})},{pv:.02,mx:2,vr:2});
/* ポータルを通る: 吸い込まれて反対側へ抜けるドップラー風の往復 */
def('prtWarp',-19,C=>{
 const y=zero(.8);
 let x=osc(N(.24),sweep(1567.98,392,.18),'sin');sh(x,[[0,0],[.03,.9],[.24,0]]);add(y,x,.46);
 x=osc(N(.26),sweep(392,1567.98,.2),'sin');sh(x,[[0,0],[.04,.85],[.26,0]]);add(y,x,.4,.13);
 x=C.white(N(.42));x=L(flt(x,'bp',t=>t<.16?sweep(3600,600,.16)(t):sweep(600,3600,.2)(t-.16),1.4),.5);sh(x,[[0,0],[.05,.9],[.42,0]]);add(y,x,.46);
 add(y,bell(.5,1046.5,[[1,.5,.24],[3.02,.18,.12]],C.r),.26,.16);
 return verb(y,{rt:.7,damp:.32,wet:.24,pre:.007})},{pv:.06,mx:5,vr:2});

/* ============ フローリア/ルグリーダ : 開花と進化(花・葉・種) ============ */
/* つぼみの種: 葉が空気を切る+種の芯の木質のピン */
def('evoSeed',-21,C=>{
 const y=zero(.7);
 let x=C.white(N(.22));x=L(flt(x,'bp',sweep(1400,4600,.15),1.5),.5);mul(x,t=>.6+.4*Math.sin(t*PI2*24));sh(x,[[0,0],[.03,1],[.22,0]]);add(y,x,.48);
 add(y,bell(.5,880,[[1,.55,.2],[2.76,.22,.1]],C.r),.32,.01);
 add(y,bell(.45,1318.5,[[1,.4,.16],[3.4,.14,.08]],C.r),.2,.05);
 x=osc(N(.16),decay(262,131,.04),'tri');ex(x,.06,.002);add(y,x,.34);
 return verb(y,{rt:.65,damp:.34,wet:.2,pre:.006})},{pv:.05,mx:5,vr:2});
/* 花びらの扇: 花びらがはためく風切り+明るい和音の断片 */
def('evoPetal',-21,C=>{
 const y=zero(.75);
 let x=C.white(N(.3));x=L(flt(x,'bp',sweep(2600,1100,.22),1.45),.5);mul(x,t=>.45+.55*Math.abs(Math.sin(t*PI2*21)));sh(x,[[0,0],[.04,1],[.3,0]]);add(y,x,.52);
 [1318.5,1046.5,1567.98].forEach((f,i)=>add(y,bell(.55,f,[[1,.5,.24],[2.76,.18,.12]],C.r),.26,i*.045));
 x=osc(N(.2),sweep(784,1174.66,.15),'tri');sh(x,[[0,0],[.04,.7],[.2,0]]);add(y,x,.26);
 return verb(y,{rt:.7,damp:.32,wet:.22,pre:.007})},{pv:.05,mx:5,vr:2});
/* 大きな花: 花が開く低い風圧+満開の和音+花粉のきらめき */
def('evoBloom',-18,C=>{
 const y=zero(1.2);
 let x=C.white(N(.55));x=L(flt(x,'bp',sweep(700,2800,.42),1.3),.5);mul(x,t=>.5+.5*Math.sin(t*PI2*13));sh(x,[[0,0],[.07,1],[.55,0]]);add(y,x,.6);
 [523.25,783.99,1046.5,1318.5].forEach((f,i)=>add(y,bell(.85,f,[[1,.55,.36],[2.76,.2,.18]],C.r),.3,i*.06));
 x=osc(N(.5),decay(131,58,.14),'sin');ex(x,.2,.004);sat(x,1.6);add(y,x,.7,.03);
 scatter(C,y,{n:10,t0:.03,t1:.6,skew:1.3,f0:2600,f1:8200,q:4.5,tau0:.005,tau1:.013,g0:.06,g1:.2,fall:.45});
 return verb(y,{rt:1,damp:.3,wet:.28,pre:.009})},{pv:.04,mx:3,vr:2});
/* 開花の種を投げる: 重い種が放物線を描くうなり+葉のはためき */
def('evoSup',-18,C=>{
 const y=zero(1);
 let x=C.white(N(.5));x=L(flt(x,'bp',sweep(500,2200,.4),1.35),.5);mul(x,t=>.5+.5*Math.sin(t*PI2*16));sh(x,[[0,0],[.06,1],[.5,0]]);add(y,x,.58);
 x=osc(N(.42),sweep(392,783.99,.34),'sin',{r:2.01,i:t=>.3+1.2*Math.sin(Math.PI*Math.min(1,t/.42))});sh(x,[[0,0],[.06,.85],[.42,0]]);add(y,x,.42);
 [659.25,987.77].forEach((f,i)=>add(y,bell(.7,f,[[1,.5,.3],[2.76,.18,.15]],C.r),.28,.04+i*.07));
 x=osc(N(.4),decay(147,65,.12),'sin');ex(x,.17,.004);sat(x,1.6);add(y,x,.66,.02);
 return verb(y,{rt:.9,damp:.32,wet:.26,pre:.009})},{pv:.04,mx:3,vr:2});
/* 種が爆ぜて開花: 湿った爆発+花びらが一斉に開く和音 */
def('evoBoom',-12,C=>{
 const y=zero(1.9);
 add(y,blast(C,{T:1.1,crack:.65,crackTau:.009,crackHp:1500,body:1.15,bodyTau:.08,bodyF0:5600,bodyF1:380,bodyFT:.09,boom:1.25,bf0:138,bf1:36,bfT:.11,boomTau:.27,drive:2.2,rum:.7,rumTau:.36,rumF:240}));
 [783.99,1046.5,1318.5,1567.98].forEach((f,i)=>add(y,bell(.95,f,[[1,.55,.38],[2.76,.2,.19]],C.r),.3,.02+i*.05));
 let x=C.white(N(.55));x=L(flt(x,'bp',sweep(900,3200,.42),1.4),.5);mul(x,t=>.5+.5*Math.abs(Math.sin(t*PI2*19)));sh(x,[[0,0],[.06,.9],[.55,0]]);add(y,x,.48,.03);
 scatter(C,y,{n:14,t0:.04,t1:.7,skew:1.4,f0:1800,f1:7200,q:4,tau0:.005,tau1:.014,g0:.08,g1:.26,fall:.5});
 return verb(y,{rt:1.15,damp:.36,wet:.28,pre:.01})},{pv:.04,mx:3,vr:2});
/* 進化: 芽吹きの上昇アルペジオ+花粉のきらめき */
def('evoUp',-15,C=>{
 const y=zero(1.6);
 [523.25,659.25,783.99,1046.5,1318.5].forEach((f,i)=>add(y,bell(1,f,[[1,.55,.42],[2.76,.2,.2]],C.r),.32,i*.075));
 let x=C.white(N(.7));x=L(flt(x,'bp',sweep(1200,5200,.58),1.35),.5);mul(x,t=>.5+.5*Math.sin(t*PI2*17));sh(x,[[0,0],[.09,.95],[.7,0]]);add(y,x,.46);
 x=osc(N(.6),decay(156,65,.18),'sin');ex(x,.24,.006);sat(x,1.5);add(y,x,.6,.08);
 scatter(C,y,{n:12,t0:.05,t1:.8,skew:1.3,f0:2800,f1:8800,q:4.5,tau0:.005,tau1:.013,g0:.06,g1:.22,fall:.5});
 return verb(y,{rt:1.2,damp:.28,wet:.3,pre:.01})},{pv:.02,mx:2,vr:2});

/* ============ セレーネ/エルカストル : 三日月の葉の刃 ============ */
/* 刃を投げる: 葉の刃が高速回転するうなり(振幅変調)+金属の芯 */
def('cresShot',-21,C=>{
 const y=zero(.75);
 let x=C.white(N(.34));x=L(flt(x,'bp',sweep(3400,1000,.26),1.5),.5);mul(x,t=>.35+.65*Math.abs(Math.sin(t*PI2*34)));sh(x,[[0,0],[.03,1],[.34,0]]);add(y,x,.6);
 x=osc(N(.26),decay(2637,1174.66,.045),'sin',{r:3.02,i:t=>.4+2.2*Math.exp(-t/.05)});ex(x,.09,.001);add(y,x,.4);
 add(y,bell(.5,2093,[[1,.45,.2],[3.4,.16,.1]],C.r),.24,.015);
 x=osc(N(.16),decay(247,117,.04),'tri');ex(x,.06,.002);add(y,x,.32);
 return verb(y,{rt:.65,damp:.34,wet:.2,pre:.006})},{pv:.06,mx:6,vr:2});
/* 回る刃が増える: 刃が輪に加わる上昇のピン */
def('cresGain',-19,C=>{
 const y=zero(.85);
 [1567.98,2093,2637].forEach((f,i)=>add(y,bell(.65,f,[[1,.55,.28],[3.4,.18,.13]],C.r),.32,i*.05));
 let x=C.white(N(.3));x=L(flt(x,'bp',sweep(1800,5600,.24),1.5),.5);mul(x,t=>.4+.6*Math.abs(Math.sin(t*PI2*30)));sh(x,[[0,0],[.04,.9],[.3,0]]);add(y,x,.42);
 x=osc(N(.28),sweep(784,1567.98,.22),'sin');sh(x,[[0,0],[.04,.75],[.28,0]]);add(y,x,.3,.02);
 return verb(y,{rt:.75,damp:.32,wet:.24,pre:.007})},{pv:.04,mx:4,vr:2});
/* 刃が最大で更新: 満ちた輪の高い固定音 */
def('cresFull',-19,C=>{
 const y=zero(.8);
 add(y,bell(.7,2093,[[1,.6,.32],[2.01,.3,.18],[3.4,.16,.1]],C.r),.42);
 add(y,bell(.65,3135.96,[[1,.45,.24],[3.4,.14,.1]],C.r),.28,.05);
 let x=C.white(N(.08));x=L(flt(x,'hp',5200,.7),.5);ex(x,.01);add(y,x,.45);
 x=C.white(N(.28));x=L(flt(x,'bp',sweep(2400,6400,.22),1.5),.5);mul(x,t=>.4+.6*Math.abs(Math.sin(t*PI2*32)));sh(x,[[0,0],[.04,.85],[.28,0]]);add(y,x,.38,.02);
 return verb(y,{rt:.75,damp:.3,wet:.24,pre:.007})},{pv:.03,mx:4,vr:2});
/* 回る刃が触れる: 刃がかすめる鋭い斬撃 */
def('cresHit',-20,C=>{
 const y=zero(.65);
 let x=C.white(N(.2));x=L(flt(x,'bp',sweep(5200,1300,.15),1.6),.5);mul(x,t=>.4+.6*Math.abs(Math.sin(t*PI2*38)));sh(x,[[0,0],[.02,1],[.2,0]]);add(y,x,.62);
 x=osc(N(.16),decay(2093,880,.03),'saw');x=L(flt(x,'lp',5200,.7),.5);ex(x,.05,.001);add(y,x,.28);
 add(y,bell(.45,2637,[[1,.45,.18],[3.4,.15,.09]],C.r),.26,.01);
 x=osc(N(.14),decay(294,131,.035),'tri');ex(x,.05,.001);add(y,x,.34);
 return verb(y,{rt:.55,damp:.36,wet:.18,pre:.005})},{pv:.08,mx:6,vr:2});
/* 刃を広げてダッシュ: 大きな風切り+広がる刃のうなり+踏み込み */
def('cresSup',-14,C=>{
 const y=zero(1.5);
 let x=C.white(N(.7));x=L(flt(x,'bp',sweep(650,4600,.55),1.3),.5);mul(x,t=>.4+.6*Math.abs(Math.sin(t*PI2*27)));sh(x,[[0,0],[.07,1],[.7,0]]);add(y,x,.72);
 [783.99,1174.66,1567.98,2093].forEach((f,i)=>add(y,bell(.85,f,[[1,.5,.34],[3.4,.18,.16]],C.r),.28,i*.05));
 x=osc(N(.6),decay(156,65,.16),'sin');ex(x,.24,.004);sat(x,1.8);add(y,x,.82,.03);
 scatter(C,y,{n:10,t0:.02,t1:.55,skew:1.4,f0:2600,f1:8400,q:4.5,tau0:.005,tau1:.013,g0:.07,g1:.24,fall:.45});
 return verb(y,{rt:1.1,damp:.32,wet:.28,pre:.01})},{pv:.03,mx:2,vr:2});
/* ダッシュ本体が当たる: 体当たりの衝撃+刃の斬撃 */
def('cresDashHit',-17,C=>{
 const y=zero(.95);
 add(y,blast(C,{T:.7,crack:.6,crackTau:.008,crackHp:2000,body:.9,bodyTau:.06,bodyF0:6000,bodyF1:600,bodyFT:.07,boom:1,bf0:160,bf1:48,bfT:.09,boomTau:.18,drive:2}));
 let x=C.white(N(.24));x=L(flt(x,'bp',sweep(4600,1200,.18),1.55),.5);mul(x,t=>.4+.6*Math.abs(Math.sin(t*PI2*36)));sh(x,[[0,0],[.02,.95],[.24,0]]);add(y,x,.5,.01);
 add(y,bell(.55,1975.53,[[1,.5,.22],[3.4,.16,.1]],C.r),.3,.02);
 return verb(y,{rt:.8,damp:.36,wet:.22,pre:.007})},{pv:.05,mx:4,vr:2});
/* 刃が消える: 回転が落ちて葉が散る */
def('cresEnd',-21,C=>{
 const y=zero(.75);
 let x=C.white(N(.36));x=L(flt(x,'bp',sweep(3800,900,.3),1.5),.5);mul(x,t=>.35+.65*Math.abs(Math.sin(t*PI2*(30-46*t))));sh(x,[[0,0],[.04,.9],[.36,0]]);add(y,x,.46);
 add(y,bell(.55,1567.98,[[1,.45,.24],[3.4,.14,.11]],C.r),.26);
 add(y,bell(.5,1046.5,[[1,.4,.22],[3.4,.12,.1]],C.r),.22,.1);
 return verb(y,{rt:.65,damp:.36,wet:.2,pre:.006})},{pv:.04,mx:4,vr:2});

/* ============ ドッカン/ネビュロスタ : 大砲(砲弾・反動・自分を発射) ============ */
/* 砲弾と反動: 大砲の発砲(衝撃波+砲身の共鳴+反動のうなり) */
def('cnShot',-13,C=>{
 const y=zero(1.6);
 add(y,blast(C,{T:1.1,crack:.85,crackTau:.011,crackHp:1300,body:1.25,bodyTau:.085,bodyF0:6500,bodyF1:520,bodyFT:.09,boom:1.4,bf0:118,bf1:34,bfT:.12,boomTau:.3,drive:2.3,rum:.8,rumTau:.36,rumF:250}));
 add(y,bell(.8,466.16,[[1,.45,.3],[2.4,.22,.15],[4.1,.1,.08]],C.r),.3,.008);
 let x=C.white(N(.4));x=L(flt(x,'bp',sweep(900,2600,.3),1.4),.5);sh(x,[[0,0],[.05,.8],[.4,0]]);add(y,x,.36,.02);
 scatter(C,y,{n:10,t0:.05,t1:.6,skew:1.5,f0:600,f1:3400,q:3,tau0:.006,tau1:.016,g0:.09,g1:.3,fall:.5});
 return verb(y,{rt:1.05,damp:.44,wet:.26,pre:.01})},{pv:.05,mx:4,vr:2});
/* 砲弾が当たる: 鉄球の衝撃+破片 */
def('cnHit',-15,C=>{
 const y=zero(1.2);
 add(y,blast(C,{T:.85,crack:.7,crackTau:.009,crackHp:1600,body:1.05,bodyTau:.07,bodyF0:5600,bodyF1:460,bodyFT:.08,boom:1.2,bf0:148,bf1:40,bfT:.1,boomTau:.24,drive:2.2,rum:.6,rumTau:.3,rumF:260}));
 add(y,bell(.65,587.33,[[1,.45,.26],[2.4,.2,.13]],C.r),.28,.01);
 scatter(C,y,{n:12,t0:.03,t1:.55,skew:1.5,f0:700,f1:3800,q:3.2,tau0:.006,tau1:.016,g0:.09,g1:.3,fall:.45});
 return verb(y,{rt:.9,damp:.44,wet:.24,pre:.009})},{pv:.06,mx:5,vr:2});
/* 自分を発射: 最大級の大砲+飛び出す風切り */
def('cnSup',-10,C=>{
 const y=zero(2.2);
 add(y,blast(C,{T:1.5,crack:.95,crackTau:.013,crackHp:1100,body:1.4,bodyTau:.11,bodyF0:7000,bodyF1:420,bodyFT:.13,boom:1.6,bf0:96,bf1:27,bfT:.16,boomTau:.42,drive:2.5,rum:1,rumTau:.48,rumF:230}));
 add(y,bell(1,349.23,[[1,.5,.4],[2.4,.24,.2],[4.1,.11,.1]],C.r),.34,.01);
 let x=C.white(N(.8));x=L(flt(x,'bp',sweep(600,4200,.62),1.3),.5);sh(x,[[0,0],[.08,.95],[.8,0]]);add(y,x,.5,.06);
 x=osc(N(.7),sweep(196,784,.55),'sin');sh(x,[[0,0],[.08,.7],[.7,0]]);add(y,x,.36,.06);
 scatter(C,y,{n:16,t0:.06,t1:.9,skew:1.5,f0:500,f1:3600,q:3,tau0:.006,tau1:.018,g0:.1,g1:.34,fall:.6});
 return verb(y,{rt:1.3,damp:.46,wet:.28,pre:.011,size:1.15})},{pv:.03,mx:2,vr:2});
/* 着地爆発: 地面を砕く最大の衝撃+瓦礫の雨 */
def('cnLand',-9,C=>{
 const y=zero(2.4);
 add(y,blast(C,{T:1.7,crack:.95,crackTau:.014,crackHp:1000,body:1.45,bodyTau:.12,bodyF0:6800,bodyF1:360,bodyFT:.14,boom:1.7,bf0:104,bf1:25,bfT:.17,boomTau:.46,drive:2.5,rum:1.05,rumTau:.52,rumF:220}));
 let x=C.pink(N(.9));x=L(flt(x,'lp',decay(3000,280,.3),.7),.5);ex(x,.34,.01);add(y,x,.62,.02);
 add(y,bell(.9,415.3,[[1,.45,.36],[2.4,.2,.18]],C.r),.3,.015);
 scatter(C,y,{n:20,t0:.05,t1:1.1,skew:1.5,f0:450,f1:3600,q:3,tau0:.006,tau1:.02,g0:.1,g1:.36,fall:.65});
 return echo(verb(y,{rt:1.4,damp:.46,wet:.3,pre:.011,size:1.2}),[[.26,.14,2200],[.52,.07,1600]])},{pv:.03,mx:2,vr:2});

/* ============ ハレ女 : 晴れの天気魔法(ソーラーショット/サンテラス・バースト/天気変化) ============ */
/* ソーラーショット: 暖かい鐘の打撃+日差しが駆け上がるきらめき+光の風切り */
def('hareShot',-19,C=>{
 const y=zero(1.05);
 add(y,bell(.8,1319,[[1,.52,.36],[2.76,.26,.18],[5.4,.11,.08]],C.r),.44);
 add(y,bell(.7,1976,[[1,.4,.26],[3.02,.18,.12]],C.r),.32,.02);
 let x=C.white(N(.38));x=L(flt(x,'bp',sweep(1100,5600,.3),1.4),.5);sh(x,[[0,0],[.03,.95],[.38,0]]);add(y,x,.52);
 x=osc(N(.36),sweep(880,1760,.3),'sin',{r:2.01,i:t=>.3+1.6*Math.sin(Math.PI*Math.min(1,t/.36))});ex(x,.14,.001);add(y,x,.4,.01);
 scatter(C,y,{n:8,t0:.02,t1:.45,skew:1.3,f0:3600,f1:10200,q:4.5,tau0:.003,tau1:.012,g0:.05,g1:.18,fall:.45});
 x=osc(N(.2),decay(294,117,.04),'tri');ex(x,.07,.001);sat(x,1.5);add(y,x,.42);
 return verb(y,{rt:.95,damp:.24,wet:.34,pre:.008})},{pv:.05,mx:6,vr:2});
/* ソーラーショット着弾: 日差しが弾ける鐘+花びらが散るような細かいきらめき */
def('hareHit',-18,C=>{
 const y=zero(.95);
 add(y,bell(.7,1568,[[1,.56,.34],[2.76,.28,.16],[5.4,.12,.07]],C.r),.5);
 add(y,bell(.6,2349,[[1,.38,.22],[3.02,.16,.1]],C.r),.34,.025);
 let x=C.white(N(.14));x=L(flt(x,'hp',4200,.7),.5);ex(x,.04);add(y,x,.5);
 scatter(C,y,{n:10,t0:.01,t1:.4,skew:1.35,f0:3200,f1:10400,q:4.5,tau0:.003,tau1:.012,g0:.06,g1:.24,fall:.42});
 x=osc(N(.18),decay(330,131,.035),'sin');ex(x,.06,.001);sat(x,1.5);add(y,x,.44);
 return verb(y,{rt:.9,damp:.24,wet:.32,pre:.008})},{pv:.06,mx:6,vr:2});
/* サンテラス・バースト: 晴れ渡る上昇音+鐘の合唱+巨大な日差しの衝撃 */
def('hareSup',-8,C=>{
 const y=zero(2.6);
 add(y,blast(C,{T:1.35,crack:1.15,crackTau:.016,crackHp:3600,body:1.5,bodyTau:.1,bodyF0:7600,bodyF1:420,bodyFT:.13,boom:1.65,bf0:185,bf1:32,bfT:.15,boomTau:.4,drive:2.7,rum:.85,rumTau:.42,rumF:240}));
 [523,784,988,1175,1568,1976,2637,3136].forEach((f,i)=>add(y,bell(1.8,f,[[1,.62,.75],[2.76,.32,.38],[5.4,.15,.18]],C.r),.55,.02+i*.06));
 let x=C.white(N(1.15));x=L(flt(x,'bp',sweep(600,7600,.85),1.45),.5);sh(x,[[0,0],[.05,1],[1.1,0]]);add(y,x,.78,.02);
 x=osc(N(1.0),sweep(392,2637,.9),'sin',{r:2.4,i:t=>.35+2.4*Math.sin(Math.PI*Math.min(1,t/1.0))});sh(x,[[0,0],[.07,1],[1.0,0]]);add(y,x,.58,.03);
 scatter(C,y,{n:34,t0:.02,t1:1.35,skew:1.25,f0:2600,f1:11800,q:4.8,tau0:.003,tau1:.016,g0:.08,g1:.36,fall:.65});
 let o=osc(N(1.2),decay(220,38,.24),'sin');ex(o,.5,.004);sat(o,1.9);add(y,o,.95,.02);
 o=osc(N(.7),decay(110,36,.3),'tri');ex(o,.42,.005);sat(o,1.8);add(y,o,.8,.05);
 return echo(verb(y,{rt:1.9,damp:.2,wet:.48,pre:.012,size:1.3}),[[.34,.16,3400],[.68,.1,2600],[1.05,.06,1900]])},{pv:.03,mx:3,vr:2});
/* 天気が晴れになる: 雲が晴れる風+明るい鐘の上昇 */
def('wxSunny',-20,C=>{
 const y=zero(1.3);
 let x=C.white(N(.7));x=L(flt(x,'bp',sweep(600,4200,.55),1.2),.5);sh(x,[[0,0],[.1,.9],[.7,0]]);add(y,x,.5);
 [1047,1319,1568].forEach((f,i)=>add(y,bell(.9,f,[[1,.5,.42],[2.76,.22,.2]],C.r),.38,.05+i*.09));
 scatter(C,y,{n:8,t0:.05,t1:.6,skew:1.3,f0:3800,f1:10200,q:4,tau0:.003,tau1:.012,g0:.04,g1:.16,fall:.5});
 return verb(y,{rt:1.1,damp:.24,wet:.36,pre:.01})},{pv:.03,mx:2,vr:2});
/* 天気が雨になる: 遠い雨音+低い鐘の下降 */
def('wxRain',-21,C=>{
 const y=zero(1.4);
 let x=C.pink(N(1.0));x=L(flt(x,'lp',sweep(2600,900,.8),.7),.5);x=gate(C,x,700,.65,.35);sh(x,[[0,0],[.12,.9],[1.0,0]]);add(y,x,.62);
 [880,698,587].forEach((f,i)=>add(y,bell(.9,f,[[1,.42,.4],[3.9,.15,.18]],C.r),.3,.05+i*.1));
 let o=osc(N(.6),decay(147,73,.16),'sin');ex(o,.26,.008);add(y,o,.4,.04);
 return verb(y,{rt:1.2,damp:.4,wet:.34,pre:.012})},{pv:.03,mx:2,vr:2});
/* 天気が曇りになる: 雲がかかる柔らかい風+中音の鐘 */
def('wxCloudy',-21,C=>{
 const y=zero(1.2);
 let x=C.white(N(.65));x=L(flt(x,'bp',sweep(2400,700,.55),1.1),.5);sh(x,[[0,0],[.09,.88],[.65,0]]);add(y,x,.48);
 [988,784].forEach((f,i)=>add(y,bell(.85,f,[[1,.44,.38],[2.76,.18,.17]],C.r),.34,.05+i*.1));
 return verb(y,{rt:1.05,damp:.32,wet:.32,pre:.01})},{pv:.03,mx:2,vr:2});


/* ============ 村野さやか : 氷上(スケートの刃・氷の刃・回転ジャンプ) ============ */
/* 氷の刃: 冷たい風切り+氷の結晶の鐘 */
def('sayaShot',-19,C=>{
 const y=zero(.95);
 let x=C.white(N(.36));x=L(flt(x,'bp',sweep(2600,9800,.28),1.5),.5);sh(x,[[0,0],[.03,.95],[.36,0]]);add(y,x,.56);
 add(y,bell(.7,2093,[[1,.46,.3],[3.9,.18,.14],[7.1,.08,.06]],C.r),.4);
 add(y,bell(.6,3136,[[1,.32,.2],[3.9,.12,.09]],C.r),.28,.02);
 x=osc(N(.3),sweep(1568,2637,.24),'sin',{r:2.4,i:t=>.3+1.6*Math.sin(Math.PI*Math.min(1,t/.3))});ex(x,.1,.001);add(y,x,.3,.01);
 scatter(C,y,{n:12,t0:.02,t1:.45,skew:1.3,f0:4800,f1:13600,q:5.5,tau0:.002,tau1:.011,g0:.06,g1:.2,fall:.45});
 let z=C.white(N(.3));z=L(flt(z,'bp',sweep(1400,5200,.26),1.8),.5);sh(z,[[0,0],[.04,.8],[.3,0]]);add(y,z,.34);   /* 刃を振り抜く風切り */
 add(y,bell(.55,1047,[[1,.4,.3],[3.9,.14,.12]],C.r),.3);   /* 低い結晶の芯 */
 return verb(y,{rt:.95,damp:.16,wet:.42,pre:.007})},{pv:.05,mx:6,vr:2});
/* 氷の刃着弾: 氷が砕ける音+結晶の鐘 */
def('sayaHit',-17,C=>{
 const y=zero(1.0);
 add(y,blast(C,{T:.6,crack:.8,crackTau:.008,crackHp:4200,body:.8,bodyTau:.05,bodyF0:7200,bodyF1:900,bodyFT:.06,boom:.7,bf0:240,bf1:80,bfT:.08,boomTau:.18,drive:2}));
 add(y,bell(.65,2349,[[1,.5,.3],[3.9,.2,.14]],C.r),.44);
 scatter(C,y,{n:14,t0:.01,t1:.5,skew:1.4,f0:4600,f1:13000,q:5,tau0:.002,tau1:.012,g0:.07,g1:.26,fall:.5});
 return verb(y,{rt:.9,damp:.2,wet:.36,pre:.008})},{pv:.06,mx:6,vr:2});
/* 滑走: スケートの刃が氷を削る音 */
def('sayaSkate',-20,C=>{   /* 滑走音: 前回より大きく・刃の共鳴と氷のきらめきを追加 */
 const y=zero(.7);
 let x=C.white(N(.55));x=L(flt(x,'bp',sweep(1800,3400,.45),1.6),.5);x=gate(C,x,900,.7,.4);sh(x,[[0,0],[.08,.9],[.55,0]]);add(y,x,.5);
 x=C.pink(N(.5));x=L(flt(x,'hp',2400,.7),.5);sh(x,[[0,0],[.06,.7],[.5,0]]);add(y,x,.34,.03);
 scatter(C,y,{n:10,t0:.03,t1:.5,skew:1.2,f0:5200,f1:13200,q:5,tau0:.002,tau1:.01,g0:.05,g1:.16,fall:.5});
 add(y,bell(.5,2637,[[1,.22,.18],[3.9,.08,.07]],C.r),.16,.05);   /* 刃が氷に触れる高い共鳴 */
 let z=C.white(N(.5));z=L(flt(z,'bp',sweep(3200,1500,.5),2.2),.5);sh(z,[[0,0],[.1,.7],[.5,0]]);add(y,z,.3,.08);   /* 滑り終わりの擦れる音 */
 return verb(y,{rt:.75,damp:.26,wet:.3,pre:.006})},{pv:.08,mx:4,vr:2});
/* 回転ジャンプ: 氷を蹴る音+回転する上昇音+鐘の駆け上がり */
def('sayaSup',-13,C=>{
 const y=zero(1.9);
 let x=C.white(N(.85));x=L(flt(x,'bp',sweep(900,8200,.65),1.45),.5);mul(x,t=>.45+.55*Math.abs(Math.sin(t*PI2*7)));sh(x,[[0,0],[.05,.95],[.82,0]]);add(y,x,.62,.02);
 [880,1175,1568,2093,2637].forEach((f,i)=>add(y,bell(1.25,f,[[1,.48,.5],[3.9,.2,.24],[7.1,.08,.1]],C.r),.42,.04+i*.08));   /* 鐘の駆け上がりを1音追加 */
 x=osc(N(.72),sweep(587,2349,.66),'sin',{r:2.4,i:t=>.35+2.1*Math.sin(Math.PI*Math.min(1,t/.72))});sh(x,[[0,0],[.06,.95],[.7,0]]);add(y,x,.48,.03);
 scatter(C,y,{n:20,t0:.02,t1:.95,skew:1.25,f0:4200,f1:12800,q:5,tau0:.002,tau1:.013,g0:.07,g1:.3,fall:.6});
 let o=osc(N(.5),decay(262,98,.1),'tri');ex(o,.2,.002);sat(o,1.5);add(y,o,.5);
 return verb(y,{rt:1.35,damp:.18,wet:.44,pre:.01})},{pv:.04,mx:3,vr:2});
/* トリプルアクセル回転: 1回転ごとに風を切る音+氷の刃の閃き */
def('sayaSpin',-16,C=>{
 const y=zero(.55);
 let x=C.white(N(.4));x=L(flt(x,'bp',sweep(1400,7600,.3),1.6),.5);mul(x,t=>.4+.6*Math.abs(Math.sin(t*PI2*3)));sh(x,[[0,0],[.04,.95],[.4,0]]);add(y,x,.6);
 add(y,bell(.45,2637,[[1,.42,.24],[3.9,.16,.1],[7.1,.07,.05]],C.r),.36,.03);
 scatter(C,y,{n:10,t0:.02,t1:.38,skew:1.3,f0:5000,f1:13400,q:5.5,tau0:.002,tau1:.01,g0:.06,g1:.22,fall:.5});
 x=osc(N(.34),sweep(1175,2349,.3),'sin',{r:2.4,i:t=>.3+1.8*Math.sin(Math.PI*Math.min(1,t/.34))});ex(x,.12,.001);add(y,x,.34,.01);
 return verb(y,{rt:.7,damp:.18,wet:.4,pre:.006})},{pv:.06,mx:4,vr:2});
/* 回転ジャンプ着地: 氷が砕けて刃が撒かれる音+鐘の合唱 */
def('sayaLand',-11,C=>{
 const y=zero(2.1);
 add(y,blast(C,{T:1.05,crack:.95,crackTau:.01,crackHp:3800,body:1.15,bodyTau:.08,bodyF0:7000,bodyF1:620,bodyFT:.1,boom:1.2,bf0:175,bf1:40,bfT:.12,boomTau:.32,drive:2.4,rum:.55,rumTau:.36,rumF:250}));
 [659,988,1319,1760,2349,3136].forEach((f,i)=>add(y,bell(1.6,f,[[1,.56,.64],[3.9,.24,.3],[7.1,.1,.14]],C.r),.48,.015+i*.045));
 let x=C.white(N(.9));x=L(flt(x,'bp',sweep(700,9000,.68),1.45),.5);sh(x,[[0,0],[.05,1],[.86,0]]);add(y,x,.64,.02);
 scatter(C,y,{n:30,t0:.02,t1:1.1,skew:1.3,f0:4000,f1:13200,q:5,tau0:.002,tau1:.014,g0:.08,g1:.34,fall:.62});
 let o=osc(N(.9),decay(175,44,.22),'sin');ex(o,.42,.004);sat(o,1.7);add(y,o,.74,.02);
 return echo(verb(y,{rt:1.6,damp:.18,wet:.46,pre:.011,size:1.2}),[[.3,.13,3800],[.6,.07,3000]])},{pv:.03,mx:3,vr:2});


/* シオンレムゥ: 楽器の音。金属的な非整数倍音(bellの2.76倍等)と高域の粒(scatter)は使わず、
   ピアノ=整数倍音+ハンマーの打鍵ノイズを低域で丸めた音 / ハープ=弦をはじく柔らかい減衰、で作り分ける。
   発射=ピアノ単音 / 跳ね返り=ハープの上昇音(ド→ミ→ソ→ド) / 着弾=ピアノの和音を短く /
   金色着弾=ハープのアルペジオ / 破片=高音ハープのピチカート / リング出現=ハープのグリッサンド+ピアノ和音 /
   金色化=ハープの速い上昇アルペジオ / 破裂=ピアノの和音が弾けてハープが駆け下りる */
const ntPiano=(C,f,dur,g)=>{ /* ピアノ: 整数倍音が順に消える+打鍵の柔らかいノイズ */
 const y=bell(dur,f,[[1,.62,dur*.42],[2,.3,dur*.26],[3,.16,dur*.16],[4,.08,dur*.1],[5,.04,dur*.06]],C.r);
 let x=C.pink(N(.03));x=L(flt(x,'lp',1400,.7),.5);ex(x,.012,.001);add(y,x,.32);
 return L(flt(y,'lp',5200,.6),g==null?.5:g)};
const ntHarp=(C,f,dur,g)=>{ /* ハープ: 基音中心で長く澄んで減衰、爪で弦をはじく小さな引っかかり */
 const y=bell(dur,f,[[1,.66,dur*.55],[2,.2,dur*.3],[3,.07,dur*.16]],C.r);
 let x=C.pink(N(.02));x=L(flt(x,'bp',1800,1.1),.5);ex(x,.008,.0008);add(y,x,.2);
 return L(flt(y,'lp',4200,.6),g==null?.5:g)};
/* 発射: ピアノでミ(E5)を1音、余韻に上のソを薄く */
def('noteShot',-18,C=>{
 const y=zero(1.1);
 add(y,ntPiano(C,659,1.0,.62),.95);
 add(y,ntHarp(C,988,.8,.3),.5,.05);
 return verb(y,{rt:.9,damp:.45,wet:.3,pre:.006})},{pv:.02,mx:6,vr:2});
/* 壁跳ね返り: ハープではじく音が跳ねるたび上がる(ミ→ソ→ド→ミ)。発射のピアノとは音色が違う */
[['noteBounce1',784],['noteBounce2',1047],['noteBounce3',1319]].forEach(([nm,f],i)=>def(nm,-17,C=>{
 const y=zero(1.0);
 add(y,ntHarp(C,f,.95,.6),1);
 add(y,ntHarp(C,f*1.5,.7,.26),.55,.035);
 if(i===2)add(y,ntPiano(C,523,.8,.3),.6,0);   /* 3回目は低いドのピアノが土台に入って重くなる */
 return verb(y,{rt:.85,damp:.42,wet:.32,pre:.006})},{pv:.02,mx:6,vr:2}));
/* 着弾: ピアノのド+ミの和音を短く止める(発射の単音より低く厚い) */
def('noteHit',-16,C=>{
 const y=zero(.85);
 add(y,ntPiano(C,523,.75,.6),1);
 add(y,ntPiano(C,659,.7,.42),.8,.012);
 let x=C.pink(N(.05));x=L(flt(x,'lp',700,.7),.5);ex(x,.03,.001);add(y,x,.4);
 return verb(y,{rt:.7,damp:.5,wet:.26,pre:.005})},{pv:.02,mx:6,vr:2});
/* 金色音符着弾: ハープでドミソドと駆け上がるアルペジオ(着弾のピアノ和音とは別物に聞こえる) */
def('noteGoldHit',-15,C=>{
 const y=zero(1.3);
 [523,659,784,1047].forEach((f,i)=>add(y,ntHarp(C,f,1.05,.52),.95,.055*i));
 add(y,ntPiano(C,262,.9,.34),.7,0);
 return verb(y,{rt:1.05,damp:.4,wet:.36,pre:.007})},{pv:.02,mx:5,vr:2});
/* 破片着弾: 高い弦を1本だけはじく短いピチカート */
def('noteShardHit',-19,C=>{
 const y=zero(.6);
 add(y,ntHarp(C,1568,.5,.5),1);
 return verb(y,{rt:.5,damp:.45,wet:.24,pre:.004})},{pv:.03,mx:8,vr:2});
/* リング出現: ハープのグリッサンド(ドから1オクターブ駆け上がる)+ピアノの和音が開く */
def('noteSup',-13,C=>{
 const y=zero(2.0);
 [523,587,659,698,784,880,988,1047].forEach((f,i)=>add(y,ntHarp(C,f,1.25,.44),.9,.045*i));
 [262,392,523].forEach((f,i)=>add(y,ntPiano(C,f,1.5,.4),.75,.3+.02*i));
 return verb(y,{rt:1.25,damp:.42,wet:.38,pre:.009})},{pv:.015,mx:3,vr:2});
/* リングを通って金色化: ハープの速い上昇アルペジオ+ピアノの高いド(きらめくが金属ではない) */
def('noteGold',-15,C=>{
 const y=zero(1.15);
 [784,988,1175,1568].forEach((f,i)=>add(y,ntHarp(C,f,.9,.5),.95,.04*i));
 add(y,ntPiano(C,2093,.7,.3),.6,.16);
 return verb(y,{rt:.95,damp:.4,wet:.36,pre:.006})},{pv:.02,mx:5,vr:2});
/* 金色音符の破裂: ピアノの和音が弾けて、ハープが6音駆け下りる(破片6方向と対応) */
def('noteBurst',-14,C=>{
 const y=zero(1.5);
 [392,523,659,784].forEach((f,i)=>add(y,ntPiano(C,f,1.1,.5),.95,.015*i));
 [1568,1319,1175,988,784,659].forEach((f,i)=>add(y,ntHarp(C,f,.85,.44),.9,.05+.045*i));
 let x=C.pink(N(.14));x=L(flt(x,'lp',900,.7),.5);ex(x,.06,.001);add(y,x,.5);
 return echo(verb(y,{rt:1.1,damp:.42,wet:.38,pre:.008}),[[.26,.1,2600]])},{pv:.02,mx:4,vr:2});


['iceCone','iceField','freeze','nurseCall','nova','shuriken','chrShot','chrHit','chrCross','chrRew','chrArr','chrPlace','chrExpire','venShot','venHit','wireShot','wireLatch','wirePull','wireSlam','wireWall','magHit','magClang','ghClaw','ghHit','splitShot','splitGo','splitHit','wndAlly','splitSup','noteShot','noteBounce1','noteBounce2','noteBounce3','noteHit','noteGoldHit','noteShardHit','noteSup','noteGold','noteBurst','splitSupGo','dart','dash','novaForm','novaEnd','swordHit'].forEach(n=>{DEF[n].lp=14500});
['iceCone','iceField','freeze','nurseCall','nova','shuriken','taraBoom','sandPebble','jessieShot','jessieBounce','mandyShot','mandyRay','galeStun','frogJump','frogLand','frogZap','frogStake','frogBoom','rayShot','rayMark','rayCharge','fnxShot','fnxThrow','fnxLand','chrShot','chrHit','chrCross','chrRew','chrArr','chrPlace','chrExpire','venShot','venHit','wireShot','wireLatch','wirePull','wireSlam','wireWall','magHit','magClang','ghClaw','ghHit','splitShot','splitGo','splitHit','wndAlly','splitSup','splitSupGo'].forEach(n=>{DEF[n].lp=14500});
['iceCone','iceField','freeze','nurseCall','nova','shuriken','chrShot','chrHit','chrCross','chrRew','chrArr','chrPlace','chrExpire','venShot','venHit','wireShot','wireLatch','wirePull','wireSlam','wireWall','magHit','magClang','ghClaw','ghHit','splitShot','splitGo','splitHit','wndAlly','splitSup','splitSupGo','swpShot','swpMark','prtShot','prtOpen','prtWarp','evoSeed','evoPetal','evoUp','cresShot','cresGain','cresFull','cresHit','cresSup','cresEnd','hareShot','hareHit','hareSup','wxSunny','wxRain','wxCloudy','sayaShot','sayaHit','sayaSkate','sayaSup','sayaSpin','sayaLand',].forEach(n=>{DEF[n].lp=14500});
/* ============ 旧合成音のままだった共通音をSFXE化 ============
   pistol=カワイーブのタレットの射撃 / gem=宝石・キューブ拾得 / die=死亡(mp3が無い時) / sup=必殺技ゲージ満タン(mp3が無い時)
   ※mp3指定キャラの音名(MPS/MSFB)はここでも一切触っていない。 */
/* pistol: 小さい金属の銃。短い発砲音+機関部のカチャッ+薬莢の小さな金属音。連射でも濁らない短さ */
def('pistol',-21,C=>{
 const y=zero(.55);
 add(y,blast(C,{T:.4,crack:.85,crackTau:.006,crackHp:2600,body:.85,bodyTau:.032,bodyF0:8200,bodyF1:1500,bodyFT:.04,boom:.7,bf0:210,bf1:82,bfT:.045,boomTau:.07,drive:1.9,rum:.25,rumTau:.09,rumF:420}));
 let x=C.white(N(.025));x=L(flt(x,'bp',2400,2.4),.5);ex(x,.005);add(y,x,.4,.045);
 x=C.white(N(.02));x=L(flt(x,'bp',3300,2.8),.5);ex(x,.004);add(y,x,.34,.085);
 add(y,bell(.22,C.rr(4200,5200),[[1,.5,.05],[2.7,.22,.028],[4.9,.1,.015]],C.r),.16,.12);
 return verb(y,{rt:.45,damp:.5,wet:.14,pre:.004})},{pv:.055,mx:6,vr:2});
/* gem: 宝石を拾う音。クリスタルの2音+きらめきの粒。頻繁に鳴るので短く控えめに */
def('gem',-20,C=>{
 const y=zero(.65),f0=C.rr(.97,1.03);
 add(y,bell(.5,1568*f0,[[1,.8,.22],[2.76,.28,.12],[5.4,.1,.06]],C.r),.55);
 add(y,bell(.55,2093*f0,[[1,.8,.26],[2.76,.26,.14],[5.4,.09,.07]],C.r),.5,.055);
 add(y,bell(.5,2637*f0,[[1,.55,.2],[3.01,.16,.09]],C.r),.32,.11);
 scatter(C,y,{n:7,t0:.01,t1:.3,skew:1.2,f0:5200,f1:12500,q:6,tau0:.002,tau1:.007,g0:.05,g1:.16,fall:.4});
 let x=C.white(N(.16));x=L(flt(x,'bp',sweep(2400,5600,.12),1.6),.5);sh(x,[[0,0],[.03,1],[.16,0]]);add(y,x,.2);
 return verb(y,{rt:.7,damp:.2,wet:.24,pre:.005})},{pv:.03,mx:4,vr:2});
/* die: 倒れる音(mp3が無い時のフォールバック)。弾けるポップ+落ちていく幽霊のような下降音+煙 */
def('die',-15,C=>{
 const y=zero(1.3);
 let x=osc(N(.3),decay(420,90,.045),'sin');ex(x,.11,.0015);sat(x,1.8);add(y,x,.95);
 x=C.white(N(.22));x=L(flt(x,'lp',decay(5200,650,.05),.8),.5);ex(x,.055);add(y,x,.8);
 x=osc(N(.85),t=>880*Math.pow(.32,Math.min(1,t/.7))*(1+.012*Math.sin(t*PI2*7)),'sin',{r:1.5,i:t=>1.6*Math.exp(-t/.3)});
 sh(x,[[0,0],[.04,1],[.45,.55],[.85,0]]);add(y,x,.34,.03);
 x=C.pink(N(.8));x=L(flt(x,'bp',sweep(1600,420,.6),.8),.5);sh(x,[[0,0],[.06,1],[.8,0]]);add(y,x,.42,.04);
 scatter(C,y,{n:10,t0:.02,t1:.55,skew:1.4,f0:900,f1:5200,q:3.5,tau0:.004,tau1:.014,g0:.07,g1:.26,fall:.45});
 return verb(y,{rt:.9,damp:.4,wet:.26,pre:.008})},{pv:.04,mx:3,vr:2});
/* sup: 必殺技が使えるようになった合図(mp3が無い時のフォールバック)。駆け上がる3音のチャイム */
def('sup',-16,C=>{
 const y=zero(1.1);
 [1046.5,1318.5,1568,2093].forEach((f,i)=>add(y,bell(.8,f,[[1,.75,.34],[2.76,.24,.18],[5.4,.08,.09]],C.r),.5-i*.05,i*.07));
 let x=C.white(N(.4));x=L(flt(x,'bp',sweep(1200,4800,.32),1.3),.5);sh(x,[[0,0],[.06,1],[.4,0]]);add(y,x,.26,.01);
 x=osc(N(.3),decay(196,98,.06),'sin');ex(x,.12,.002);add(y,x,.4);
 scatter(C,y,{n:8,t0:.05,t1:.5,skew:1.1,f0:5600,f1:12800,q:6,tau0:.002,tau1:.008,g0:.04,g1:.13,fall:.5});
 return verb(y,{rt:1.0,damp:.25,wet:.3,pre:.006})},{pv:.012,mx:1});
['pistol','gem','die','sup'].forEach(n=>{DEF[n].lp=14500});

/* ============ 共通マスタリング(素材感の底上げ) ============
   高域のエキサイター(空気感・トランジェント)+低域の胴鳴り+中域の張り+短い初期反射(部屋の質感)を
   薄く重ねる。音量は fin() が従来どおり lv にそろえるので、大きさは変わらない。
   ※mp3指定キャラの音(MPS/MSFBの音名と、そのキャラが使う共有音)と壁崩壊音 crack は対象外=無変更。
   連続音(炎・天気・滑走)は初期反射で濁るため反射だけ除く。 */
const SND_KEEP=/^(nova|sword|mahi|shiri|tara|gigi|geno|gale|tent)/,SND_KEEP2={magicBolt:1,smokeBomb:1,goeLeap:1,goeSlam:1,crack:1};
function polish(x,name){
 if(SND_KEEP.test(name)||SND_KEEP2[name])return x;
 const y=Float32Array.from(x);
 const hi=sat(flt(x,'hp',3400,.7),1.5),lo=flt(x,'lp',170,.7),mid=flt(x,'bp',1900,.75);
 for(let i=0;i<y.length;i++)y[i]+=hi[i]*.09+lo[i]*.16+mid[i]*.05;
 if(!/^(flame|wx|sayaSkate)/.test(name)){
  const rf=flt(x,'lp',2600,.7),d1=N(.009),d2=N(.017);
  for(let i=d1;i<y.length;i++)y[i]+=rf[i-d1]*.065;
  for(let i=d2;i<y.length;i++)y[i]+=rf[i-d2]*.04}
 return y}
function seedOf(name,k){let h=2166136261;for(let i=0;i<name.length;i++){h^=name.charCodeAt(i);h=Math.imul(h,16777619)}return(h^(k*7919+1))>>>0}   /* 音の乱数の種。名前から決めるので毎回同じ音になる(これが無いとSFXE全体が例外で無音になる) */
function render(name,k){const d=DEF[name];if(!d)return null;k=k||0;return fin(polish(d.f(mkC(seedOf(name,k)),k),name),{lv:d.lv,lp:d.lp})}
return{SR,DEF,render,names:Object.keys(DEF)};
})();
/* ====== SFXE-END ====== */
/* ---------- 効果音(WebAudio合成) ---------- */
let AC,NB;
function mkAC(){if(AC)return;try{AC=new(window.AudioContext||window.webkitAudioContext)();NB=AC.createBuffer(1,AC.sampleRate,AC.sampleRate);const d=NB.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}catch(e){}}
function au(){mkAC();if(AC&&AC.state=='suspended'){const p=AC.resume();p&&p.catch&&p.catch(()=>{})}}
/* ---------- mp3 再生 (index.html と同じフォルダに置く) ---------- */
const mpN=['dashs','swords','menu','ma','intro','go','death','ame','panic','heal','emes','ur','cli','clib','baio','win','make','sweets','killm','killt','royal','mahi1','mahi2','shiri1','shiri2','shiri3','tara1','tara2','tara3','gi1','gi2','gi3','ju1','ju2','zel1','zel2','sy1','sy2','Xmas','space'],mpBuf={},mpEl={};let bgmN=null,bgmV=1,bgmH=null,bgmOf=null;
function mpLoad(){mkAC();mpN.forEach(n=>{
 const fb=()=>{const a=new Audio(n+'.mp3');a.preload='auto';a.onerror=()=>{a.bad=1};mpEl[n]=a;bgmTry()};
 if(!AC||!window.fetch){fb();return}
 fetch(n+'.mp3').then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(b=>new Promise((ok,ng)=>{const p=AC.decodeAudioData(b,ok,ng);p&&p.catch&&p.catch(ng)})).then(b=>{mpBuf[n]=b;bgmTry()}).catch(fb)})}
const mpHas=n=>!!(mpBuf[n]||(mpEl[n]&&!mpEl[n].bad));
/* 効果音:v=音量 0-1, loop=ループ。戻り値は stop(フェード秒) を持つハンドル(未読込なら null) */
function sfx(n,v,loop,off){v=v==null?1:v;if(v<=.02)return null;
 if(AC&&mpBuf[n]){const s=AC.createBufferSource(),g=AC.createGain();s.buffer=mpBuf[n];s.loop=!!loop;g.gain.value=Math.min(1,v);s.connect(g);g.connect(AC.destination);s.start(0,off>0&&s.buffer.duration?off%s.buffer.duration:0);   /* off=途中から再生(マップ切替でBGMを続けるため) */
  return{stop(f){try{const t=AC.currentTime;if(f){g.gain.setValueAtTime(Math.min(1,v),t);g.gain.linearRampToValueAtTime(0,t+f);s.stop(t+f+.02)}else s.stop()}catch(e){}}}}
 const a=mpEl[n];if(a&&!a.bad){const c=loop?a:a.cloneNode();c.loop=!!loop;c.volume=Math.min(1,v);if(loop)try{c.currentTime=off>0&&c.duration?off%c.duration:0}catch(e){}const p=c.play();p&&p.catch&&p.catch(()=>{});return{stop(){c.pause()}}}
 return null}
/* バトル中のBGM：クリスマステーマのマップ=Xmas.mp3(無ければ ame.mp3) / お菓子テーマのマップ=sweets.mp3(無ければ ame.mp3) / それ以外=ame.mp3。エメラルドハントのカウントダウン中(panic)は、テーマに関係なくそのまま */
const btlBgm=()=>THS&&mpHas('space')?'space':THX&&mpHas('Xmas')?'Xmas':THC&&mpHas('sweets')?'sweets':'ame';
function bgm(n,v,off){if(n==bgmN&&bgmH)return;if(bgmH){bgmH.stop(.15);bgmH=null}bgmN=n;bgmV=v==null?1:v;bgmOf=off>0?{o:off,t:performance.now()}:null;bgmTry();
 try{if(window.top!==window)parent.postMessage({gf:'bgm',n:n},'*')}catch(e){}}   /* いま何のBGMかを外枠に知らせる(マップ切替で曲を頭から鳴らし直さないため) */
function bgmTry(){if(bgmN&&!bgmH){const o=bgmOf?bgmOf.o+(performance.now()-bgmOf.t)/1000:0;bgmH=sfx(bgmN,bgmV,1,o);if(bgmH)bgmOf=null}}
mpLoad();
/* ---------- SFXE の再生: 事前にAudioBufferへレンダリングして鳴らす ---------- */
const SB={},SLAST={},SACT={};let SBUS=null,SVOX=0;const SFXE_OK=typeof SFXE!=='undefined';
/* 合成音の出力先: 大乱戦で音が重なっても割れないよう、小さい音は素通し・大きすぎる合計だけをなめらかに丸めるソフトクリップを通す(音量は変えない) */
function sbus(){if(SBUS)return SBUS;const g=AC.createGain();g.gain.value=.5;const w=AC.createWaveShaper(),n=2048,c=new Float32Array(n);
 for(let i=0;i<n;i++){const v=(i/(n-1)*2-1)*2,a=Math.abs(v);c[i]=a<.6?v:Math.sign(v)*(.6+.4*Math.tanh((a-.6)/.4))}
 w.curve=c;g.connect(w);w.connect(AC.destination);return SBUS=g}
function sbuf(n,k){const key=n+'#'+k;let b=SB[key];if(b)return b;const x=SFXE.render(n,k);if(!x||!AC)return null;b=AC.createBuffer(1,x.length,SFXE.SR);b.getChannelData(0).set(x);return SB[key]=b}
/* v=0〜1(距離で小さくなる)。遠い音ほどこもる(高域が減る)。連射の「機関銃感」を消すため音程と音量を毎回少しゆらす */
function fxPlay(n,v){
 if(!SFXE_OK||!AC)return 0;let d=SFXE.DEF[n];if(!d)return 0;const now=AC.currentTime;
 if(d.st&&SFXE.DEF[d.st]){const first=now-(SLAST[n]==null?-9:SLAST[n])>d.sg;SLAST[n]=now;if(first){n=d.st;d=SFXE.DEF[n]}}
 if((SACT[n]||0)>=d.mx||SVOX>=40)return 1;
 const b=sbuf(n,d.vr>1?(Math.random()*d.vr|0):0);if(!b)return 0;
 const s=AC.createBufferSource(),g=AC.createGain(),bus=sbus();
 s.buffer=b;s.playbackRate.value=1+(Math.random()*2-1)*d.pv;g.gain.value=Math.min(1,v)*(.92+Math.random()*.16);
 if(v<.97){const f=AC.createBiquadFilter();f.type='lowpass';f.frequency.value=1500+13000*Math.pow(v,1.7);s.connect(f);f.connect(g)}else s.connect(g);
 g.connect(bus);SACT[n]=(SACT[n]||0)+1;SVOX++;s.onended=()=>{SACT[n]--;SVOX--};s.start(0);return 1}
/* 起動直後に空き時間で全部レンダリングしておく(初回の発砲で処理が重くならないように) */
function sfxWarm(){if(!SFXE_OK||sfxWarm.s)return;sfxWarm.s=1;const Q=[];for(const n of SFXE.names)for(let k=0;k<SFXE.DEF[n].vr;k++)Q.push([n,k]);let i=0;
 const idle=window.requestIdleCallback?f=>requestIdleCallback(f,{timeout:1500}):f=>setTimeout(f,40);
 const go=()=>{if(i>=Q.length||!AC)return;if(state=='play'||state=='intro'||GF.p){setTimeout(go,400);return}   /* 試合中・裏待機中は合成しない(カクつきと無駄な処理を避ける) */
  try{sbuf(Q[i][0],Q[i][1])}catch(e){}i++;idle(go)};setTimeout(()=>idle(go),1500)}
if(!GF.bg)sfxWarm();   /* 裏で先読みされるフレームは、手前に出た時に始める */
document.addEventListener('visibilitychange',()=>{if(!AC)return;try{document.hidden?AC.suspend():AC.resume()}catch(e){}});
/* 最初に画面のどこかをタップ → 全画面+横向き → メニューBGM */
let tap1=0;
function firstTap(){if(tap1)return;tap1=1;au();let d=0;const go=()=>{if(d)return;d=1;if(state=='home'||state=='select'||state=='list'||state=='maps'||state=='profile')bgm('menu',.6)};land(go);setTimeout(go,1200)}
['pointerup','keydown'].forEach(e=>addEventListener(e,firstTap));
/* 距離で減衰する自然回復/エメラルド/死亡の音 */
function healSnd(u){if(!u.isP)return;sfx('heal',.9)}
function gemSnd(x,z){if(tm-(gemSnd.t==null?-9:gemSnd.t)<.12)return;const v=1-Math.hypot(x-P0.x,z-P0.z)/13;if(v<=.05)return;gemSnd.t=tm;sfx('emes',Math.min(1,v+.15))}
function deathSnd(e){const LS=(SD&&SDM.spec())||P0,v=e.isP?1:Math.max(0,1-Math.hypot(e.x-LS.x,e.z-LS.z)/20);if(mpHas('death')){sfx('death',v)}else snd('die',e.x,e.z)}
addEventListener('pointerdown',au);addEventListener('keydown',au);
/* 効果音をmp3で差し替える対応表：dashs.mp3=セイリュウのダッシュ / swords.mp3=セイリュウの剣 */
const MPS={novaDash:'dashs',sword:'swords',mahiShot:'mahi1',mahiLeap:'mahi2',shiriShot:['shiri1','shiri2'],shiriSum:'shiri3',taraCard:'tara1',taraHole:'tara2',taraBH:'tara3',gigiSpin:'gi1',gigiOut:'gi2',gigiBack:'gi3',genoDash:'ju1',genoBats:'ju2',galeShot:'zel1',galeForce:'zel2',tentGrow:'sy1',tentHit:'sy2'},MSFB={tentHit:'tentSlam',mahiShot:'magicBolt',mahiLeap:'goeLeap',shiriShot:'magicBolt',shiriSum:'novaForm',gigiOut:'smokeBomb',gigiBack:'smokeBomb',genoDash:'goeLeap',genoBats:'smokeBomb'};   /* gi1.mp3=ジジの通常攻撃で回り始める時(回り続けている間は鳴らさない) / gi2.mp3=ジジの必殺技でワープする時 / gi3.mp3=ジジの必殺技で元の位置へ戻る時 / ju1.mp3=ジュノサイドの通常攻撃(ダッシュ)の度 / ju2.mp3=ジュノサイドの必殺技でコウモリが飛んでいく時(mp3が無ければ従来の音) */   /* sy1.mp3=サイクスの触手が生えた時 / sy2.mp3=サイクスのウルトで起動した触手が敵に当たった時(敵に当たらなかった時は従来の音。mp3が無ければ従来の音) */   /* zel1.mp3=ゼルドアーナの通常攻撃 / zel2.mp3=ゼルドアーナのウルト(mp3が無ければ従来の音) */   /* mahi1.mp3=マヒルの通常攻撃 / mahi2.mp3=マヒルの必殺技でジャンプする時(mp3が無ければ従来の音)
   shiri1.mp3+shiri2.mp3=シリウスの通常攻撃(2つ同時に鳴らす) / shiri3.mp3=シリウスの必殺技(影を呼び出す時)。配列で書くと同時に鳴る
   tara1.mp3=タラの通常攻撃(カードを飛ばす時) / tara2.mp3=タラのウルトでカードを投げる時 / tara3.mp3=カードが着弾して渦ができる時(mp3が無ければ従来の合成音) */
function snd(n,x,z,k){if(!AC||AC.state!='running')return;const LS=(SD&&SDM.spec())||P0;const v=(x==null?1:Math.max(0,1-Math.hypot(x-LS.x,z-LS.z)/18))*(k==null?1:k);if(v<.05)return;const mf=MPS[n];if(mf){const L=[].concat(mf).filter(mpHas);if(L.length){L.forEach(q=>sfx(q,Math.min(1,v)));return}}if(MSFB[n])n=MSFB[n];
 if(SFXE_OK&&SFXE.DEF[n]){try{if(fxPlay(n,Math.min(1,v)))return}catch(e){}}   /* 新エンジンで鳴らす。失敗したら下の旧合成音へ */
 const t=AC.currentTime,m=AC.createGain();m.gain.value=v*.5;m.connect(AC.destination);
 const nb=(dur,f,ty,vol,f2)=>{const s=AC.createBufferSource();s.buffer=NB;const fl=AC.createBiquadFilter();fl.type=ty;fl.frequency.setValueAtTime(f,t);if(f2)fl.frequency.exponentialRampToValueAtTime(f2,t+dur);const g=AC.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(fl);fl.connect(g);g.connect(m);s.start(t);s.stop(t+dur+.05)};
 const os=(ty,f1,f2,dur,vol,dl)=>{const o=AC.createOscillator(),g=AC.createGain(),s=t+(dl||0);o.type=ty;o.frequency.setValueAtTime(f1,s);o.frequency.exponentialRampToValueAtTime(f2,s+dur);g.gain.setValueAtTime(vol,s);g.gain.exponentialRampToValueAtTime(.001,s+dur);o.connect(g);g.connect(m);o.start(s);o.stop(s+dur+.05)};
 const S={shot:()=>{nb(.3,2800,'lowpass',1.3,250);os('sine',150,40,.28,1.1)},
 pistol:()=>{nb(.09,5000,'highpass',.8);nb(.14,2200,'lowpass',.9,500);os('square',420,80,.08,.25)},
 punch:()=>{os('sine',170,35,.22,1.4);nb(.12,500,'lowpass',1.2,150);nb(.18,300,'bandpass',.5,1800)},
 laser:()=>{os('sawtooth',1500,120,.35,.35);os('sine',900,200,.35,.5);nb(.12,6000,'highpass',.4)},
 flame:()=>{nb(.14,1200,'bandpass',.7,500)},big:()=>{nb(.5,1500,'lowpass',1.2,200);os('sine',200,50,.4,1)},
 lob:()=>{nb(.3,400,'bandpass',.5,1600);os('sine',300,500,.2,.3)},boom:()=>{nb(.7,900,'lowpass',1.6,80);os('sine',100,25,.6,1.4)},
 star:()=>{nb(.09,7000,'highpass',.6,2500);os('triangle',2400,900,.08,.2)},
 ice:()=>{os('triangle',2600,1300,.25,.4);os('sine',3500,1800,.2,.25,.03);nb(.15,6000,'highpass',.3)},
 dart:()=>{os('sine',900,1500,.1,.4);nb(.06,5000,'highpass',.4)},slash:()=>{nb(.18,3000,'bandpass',.8,800);os('sawtooth',400,150,.12,.25)},zap:()=>{os('sawtooth',1800,300,.15,.3);nb(.1,4000,'highpass',.5)},hit:()=>{os('square',260,70,.07,.35);nb(.05,1500,'bandpass',.5)},gem:()=>{os('sine',900,1500,.1,.4);os('sine',1350,2000,.12,.3,.07)},
 crack:()=>{nb(.5,1400,'lowpass',1.4,100);os('square',150,40,.28,.45);nb(.3,3500,'bandpass',.5,700)},die:()=>{os('sawtooth',500,40,.5,.5);nb(.4,1500,'lowpass',.6,100)},dash:()=>{nb(.4,300,'bandpass',.9,2500)},poof:()=>{nb(.6,2600,'bandpass',.9,250);os('sine',600,200,.3,.3)},bolt:()=>{os('sawtooth',2600,200,.25,.35);nb(.3,5000,'highpass',.7);os('square',1400,120,.2,.2,.06)},hole:()=>{os('sine',90,28,.9,1.3);nb(.8,200,'lowpass',.6,1400)},mine:()=>{os('square',800,800,.05,.3);os('square',1000,1000,.05,.3,.1);os('sine',200,100,.15,.5,.2)},guard:()=>{os('triangle',180,420,.35,.7);os('sine',110,60,.4,.9);nb(.2,3000,'bandpass',.4)},freeze:()=>{os('triangle',3200,500,.6,.45);nb(.5,7000,'highpass',.6);os('sine',200,60,.5,.8)},
 nova:()=>{os('sine',1320,1980,.14,.30);os('sine',1760,2640,.18,.22,.03);os('triangle',880,1320,.12,.22);os('sine',2349,3136,.2,.16,.07);nb(.14,7000,'highpass',.32,3200);os('sine',220,110,.12,.5)},
  sword:()=>{nb(.24,1100,'bandpass',.95,5600);nb(.2,5200,'highpass',.34,2000);os('sawtooth',720,170,.17,.2);os('sine',2093,3136,.2,.2,.05);os('sine',130,52,.22,.75,.06)},
  swordHit:()=>{os('square',1800,900,.05,.22);os('sine',2600,1300,.16,.3);os('sine',3951,3951,.12,.12,.02);nb(.07,3500,'bandpass',.7,900);os('sine',160,60,.12,.65)},
  novaDash:()=>{nb(.38,380,'bandpass',.9,4200);os('sawtooth',300,1300,.3,.18);os('sine',1500,3200,.32,.16,.05)},
  novaForm:()=>{[523,659,784,1047,1319,1568].forEach((f,i)=>{os('sine',f,f*1.004,.5,.3,i*.06);os('triangle',f*2,f*2.01,.35,.1,i*.06)});nb(.7,2500,'highpass',.34,9000);os('sine',110,45,.55,.95,.25);os('sine',2093,2093,.8,.16,.4)},
  novaEnd:()=>{[1319,988,784].forEach((f,i)=>os('sine',f,f*.98,.26,.2,i*.07));nb(.3,6000,'bandpass',.28,1500)},
  taraCard:()=>{nb(.1,5200,'highpass',.6,2400);os('triangle',1900,2900,.08,.26);os('sine',1100,1700,.1,.2,.02)},
  taraHole:()=>{os('sine',420,820,.3,.45);nb(.32,2400,'bandpass',.5,900);os('triangle',1300,420,.34,.22,.05)},
  taraBH:()=>{os('sine',70,240,.7,1.1);os('sawtooth',90,320,.7,.16);nb(.7,260,'lowpass',.7,2400)},
  sandPebble:()=>{nb(.09,3600,'highpass',.55,1400);os('triangle',980,520,.06,.2);nb(.05,900,'bandpass',.4,400)},
  sandStorm:()=>{nb(.4,600,'bandpass',.6,2600);os('sine',160,340,.32,.28);os('triangle',620,260,.3,.14,.04)},
  sandStormLand:()=>{os('sine',95,38,.9,.9);nb(1,420,'lowpass',.9,110);os('sawtooth',210,96,.8,.12,.03);os('sine',1480,520,.8,.12,.12);os('triangle',2200,740,.6,.08,.2)},
  mandyShot:()=>{os('sine',1400,2300,.12,.22);os('triangle',720,1500,.1,.2,.02);os('sine',2800,3600,.06,.14,.05);nb(.07,6500,'highpass',.4,2800)},
  mandyRay:()=>{os('sawtooth',2400,160,.26,.9);os('sine',1200,80,.3,1);os('triangle',3300,1500,.14,.7,.04);nb(.55,5200,'highpass',.5,700);os('sine',600,1200,.12,.6,.1)},
  galeShot:()=>{nb(.2,2600,'bandpass',.5,900);os('sine',520,220,.16,.22);os('triangle',1100,1700,.08,.08,.03);nb(.08,6000,'highpass',.3,3000)},
  galeForce:()=>{nb(.9,500,'bandpass',.8,3200);nb(.6,3200,'highpass',.4,900);os('sawtooth',160,70,.7,.18);os('sine',110,45,.8,.5);os('triangle',1500,700,.5,.1,.05)},
  galeStun:()=>{os('triangle',900,300,.14,.34);os('sine',1500,2300,.1,.14,.05);nb(.07,2200,'bandpass',.5,800)},
  jessieShot:()=>{os('sawtooth',1500,260,.16,.28);os('sine',900,1800,.1,.3,.02);nb(.08,5200,'highpass',.5,2400)},
  jessieBounce:()=>{os('sine',1800,2600,.07,.22);nb(.05,6000,'highpass',.35,3000)},
  jessieScrap:()=>{nb(.22,500,'bandpass',.6,1800);os('triangle',320,640,.18,.3)},
  tentFire:()=>{nb(.16,700,'bandpass',.7,1800);os('sine',260,520,.14,.32);os('sine',520,880,.08,.2,.07)},   /* サイクス：ぬるっと投げる */
 tentGrow:()=>{os('sine',90,200,.35,.7);nb(.35,500,'bandpass',.8,2200);os('triangle',300,700,.2,.22,.12);os('sine',640,300,.12,.18,.2)},   /* ぼこっ・ぬるぬる生える */
 tentCall:()=>{os('sine',110,70,.5,.6);nb(.5,300,'lowpass',.8,900)},   /* 必殺技：触手を呼び起こす */
 tentSwing:()=>{nb(.4,900,'bandpass',.9,3200);os('sawtooth',180,420,.34,.12);os('sine',140,60,.3,.4)},   /* 触手が回るヒュン */
 tentSlam:()=>{os('sine',160,40,.26,1.2);nb(.18,1800,'bandpass',.8,300);os('square',320,90,.1,.22);nb(.1,4500,'highpass',.4)},   /* べちっ(ダメージの瞬間) */
 tentBreak:()=>{os('sine',420,70,.32,.5);nb(.34,1400,'bandpass',.7,200);os('triangle',900,200,.2,.2,.04)},   /* ぐしゃっと崩れる */
 frogJump:()=>{os('sine',220,540,.12,.35);os('triangle',440,900,.08,.2,.05);nb(.06,3000,'bandpass',.4,1200)},   /* サンダーフロッグ：ぴょん */
 frogLand:()=>{os('sine',180,60,.14,.5);nb(.12,1600,'bandpass',.7,400);os('sawtooth',900,300,.08,.15)},
 frogZap:()=>{nb(.25,6000,'highpass',.7,1800);os('sawtooth',1400,200,.2,.28);os('square',2200,500,.12,.18)},   /* 三角形・電撃がはしる */
 frogStake:()=>{os('square',200,70,.1,.5);nb(.1,2500,'bandpass',.8,600);os('sine',1200,1800,.1,.2,.03)},   /* 杭を打つ */
 frogBoom:()=>{os('sine',140,28,.55,1.3);nb(.5,1800,'lowpass',1.4,100);nb(.25,7000,'highpass',.6,2000);os('sawtooth',1800,200,.3,.3)},   /* 杭の爆発 */
 rayShot:()=>{os('sawtooth',2400,260,.12,.22);os('sine',1100,180,.18,.3);nb(.07,6000,'highpass',.5)},   /* レイ：通常攻撃 */
 rayMark:()=>{os('sine',1300,2200,.09,.2);os('triangle',2600,3600,.07,.12,.05)},   /* 刻印がつく */
 rayCharge:()=>{os('sawtooth',110,880,1.1,.18);os('sine',260,1500,1.2,.2);nb(1,500,'bandpass',.25,4000)},   /* エンドゲーム：狙い始め */
 rayEnd:()=>{nb(.5,3000,'highpass',.9);os('sawtooth',1900,90,.45,.3);os('sine',220,38,.7,.7);os('square',900,150,.25,.15)},   /* エンドゲーム：ミサイル発射 */
 rayBoom:()=>{nb(.32,1500,'lowpass',.8,220);os('sine',170,40,.5,.6);os('square',620,90,.16,.16)},   /* エンドゲーム：ミサイル着弾 */
 fnxShot:()=>{os('triangle',1500,640,.1,.2);os('sine',2600,900,.14,.14);nb(.06,5200,'highpass',.35)},   /* フィンクス：通常攻撃 */
 fnxThrow:()=>{os('sine',500,1500,.35,.22);os('triangle',250,900,.4,.16);nb(.2,3200,'bandpass',.2,1600)},   /* タイムトラベル：玉を投げる */
 fnxLand:()=>{nb(.5,1400,'lowpass',.55,220);os('sine',160,60,.6,.5);os('triangle',880,1760,.5,.2,.05);os('sine',1320,660,.8,.16,.12)},   /* タイムトラベル：フィールドができる */
 jessieLand:()=>{os('square',180,60,.14,.4);nb(.2,2400,'bandpass',.7,500);os('triangle',900,500,.12,.2,.05);os('sine',1400,2000,.1,.2,.12)},
  jessieTur:()=>{os('square',1100,500,.05,.18);nb(.04,5000,'highpass',.4)},
  jessieBreak:()=>{nb(.4,1800,'lowpass',1.2,120);os('sawtooth',400,60,.35,.4);nb(.2,5000,'bandpass',.5,1200)},
  taraBoom:()=>{os('sine',150,28,.6,1.5);nb(.6,1700,'lowpass',1.6,90);nb(.22,6500,'highpass',.5,2200)},
  chrShot:()=>{os('sine',1047,1568,.24,.24);os('sine',1568,1047,.24,.2,.02);os('triangle',1319,1319,.2,.14,.1);nb(.18,2600,'bandpass',.24,5200)},   /* クロノア：2発の光弾が交差する */
  chrHit:()=>{os('sine',2093,2637,.12,.2);os('triangle',3136,3951,.09,.1,.02);nb(.05,6000,'highpass',.2,3200)},   /* クロノア：光弾が当たる */
  chrCross:()=>{[1047,1319,1568,2093].forEach((f,i)=>os('sine',f,f*1.01,.4,.24,i*.04));nb(.22,4200,'bandpass',.3,9000);os('sine',196,82,.3,.42)},   /* クロノア：交点で両方命中 */
  chrRew:()=>{[2093,1568,1319,1047,784,523].forEach((f,i)=>os('sine',f,f*.94,.42,.24,i*.08));nb(.7,4200,'bandpass',.3,500);os('sine',98,49,.7,.44,.1)},   /* クロノア：巻き戻し発動 */
  chrArr:()=>{[523,784,1047,1319].forEach((f,i)=>os('sine',f,f*1.01,.42,.24,i*.06));nb(.3,900,'bandpass',.24,4200);os('sine',147,65,.4,.4)},   /* クロノア：巻き戻し到着 */
  chrPlace:()=>{[784,1047,1319].forEach((f,i)=>os('sine',f,f*1.01,.4,.24,i*.09));nb(.12,3000,'highpass',.3);os('sine',130,65,.35,.4,.02)},   /* クロノア：時間エリア設置 */
  chrExpire:()=>{[1319,1047,784].forEach((f,i)=>os('sine',f,f*.94,.4,.2,i*.13));nb(.5,3600,'bandpass',.22,420)},   /* クロノア：時間エリア消滅 */
  venShot:()=>{nb(.09,5200,'highpass',.4,1800);os('sawtooth',1700,420,.09,.16);os('sine',880,1320,.07,.14,.03)},   /* ヴェネラ：ダートを撃つ */
  venHit:()=>{os('sine',660,990,.12,.2);os('triangle',1320,1760,.1,.12,.04);nb(.14,2400,'bandpass',.3,700)},   /* ヴェネラ：毒が重なる */
  venSup:()=>{os('sine',220,660,.4,.34);os('triangle',440,1320,.36,.18,.05);nb(.45,600,'bandpass',.34,3000);os('sine',110,55,.5,.5,.08)},   /* ヴェネラ：起爆の合図 */
  venBoom:()=>{nb(.4,1600,'lowpass',1,160);os('sine',180,42,.36,.8);os('sawtooth',900,180,.22,.2,.02);nb(.2,6500,'highpass',.34,2400)},   /* ヴェネラ：毒が爆ぜる */
  venDeny:()=>{os('square',220,180,.09,.16);os('square',185,150,.11,.16,.11)},   /* ヴェネラ：毒が溜まっていない */
  wireShot:()=>{nb(.16,800,'bandpass',.55,3400);os('square',300,900,.12,.14);os('sine',1800,2600,.08,.12,.05)},   /* アンカー：ワイヤーを撃つ */
  wireSup:()=>{[0,.045,.09,.135,.18].forEach(d=>{nb(.16,800,'bandpass',.5,3400);os('square',300,900,.12,.13,d)});os('sine',147,73,.4,.5,.05)},   /* アンカー：フック5本を扇状に */
  wireLatch:()=>{os('square',1400,700,.06,.24);os('sine',2100,2800,.1,.18,.03);nb(.07,5000,'highpass',.4,2200);os('sine',240,90,.14,.4,.02)},   /* アンカー：フックが刺さる */
  wirePull:()=>{for(let i=0;i<8;i++)os('square',900+i*160,700+i*160,.05,.13,i*.04);nb(.4,1200,'bandpass',.34,3600);os('sine',220,90,.3,.3,.03)},   /* アンカー：巻き上げて引っ張る */
  wireSlam:()=>{nb(.45,1100,'lowpass',1.1,110);os('sine',150,36,.42,.95);os('square',420,90,.14,.24);nb(.18,3600,'bandpass',.4,700)},   /* アンカー：叩きつけ */
  wireWall:()=>{nb(.4,800,'bandpass',.5,4200);os('triangle',420,1180,.36,.2);for(let i=0;i<6;i++)os('square',1200+i*180,900+i*180,.04,.1,i*.05)},   /* アンカー：壁へ引き寄せられる */
  swpShot:()=>{os('sine',880,1760,.16,.22);os('sine',1760,880,.16,.18,.09);nb(.14,3600,'bandpass',.3,7200)},   /* ヴェルタ：印の弾 */
  swpMark:()=>{os('triangle',1568,2093,.14,.24);os('sine',2093,1568,.14,.2,.08);nb(.08,5200,'highpass',.25,2600)},   /* ヴェルタ：印が付く */
  swpGo:()=>{[523,1047,784,1568].forEach((f,i)=>os('sine',f,f*1.6,.3,.26,i*.05));nb(.35,900,'bandpass',.4,5400);os('sine',130,65,.4,.5,.06)},   /* ヴェルタ：位置交換 */
  swpDeny:()=>{os('square',240,190,.09,.15);os('square',190,150,.11,.15,.1)},   /* ヴェルタ：印が無い */
  prtShot:()=>{nb(.18,700,'bandpass',.45,4200);os('sine',420,1260,.18,.2);os('triangle',840,1680,.12,.12,.04)},   /* ポルタ：裂け目の弾 */
  prtOpen:()=>{os('sine',196,784,.55,.4);os('triangle',392,1175,.5,.22,.05);nb(.55,500,'bandpass',.4,3600);os('sine',98,49,.6,.5,.1)},   /* ポルタ：ポータルを開く */
  prtWarp:()=>{os('sine',1568,392,.22,.26);os('sine',392,1568,.22,.2,.1);nb(.2,2400,'bandpass',.3,600)},   /* ポルタ：ポータルを通る */
  evoSeed:()=>{nb(.1,3000,'bandpass',.35,5200);os('sine',880,1568,.14,.2);os('triangle',1760,2637,.1,.1,.04)},   /* フローリア：つぼみの種 */
  evoPetal:()=>{nb(.14,4200,'bandpass',.4,1400);os('triangle',1319,880,.16,.18);os('sine',1976,1319,.14,.12,.05)},   /* フローリア：花びらの扇 */
  evoBloom:()=>{nb(.3,900,'bandpass',.5,3200);[523,784,1047].forEach((f,i)=>os('triangle',f,f*1.5,.34,.2,i*.07));os('sine',131,65,.4,.45,.05)},   /* フローリア：大きな花 */
  evoSup:()=>{nb(.22,600,'bandpass',.45,2400);os('sine',392,784,.3,.26);os('triangle',784,1568,.26,.16,.08)},   /* フローリア：開花の種を投げる */
  evoBoom:()=>{nb(.4,1100,'lowpass',.8,200);os('sine',196,49,.45,.7);[784,1047,1319,1568].forEach((f,i)=>os('triangle',f,f*1.01,.3,.16,i*.05))},   /* フローリア：種が爆ぜて開花 */
  evoUp:()=>{[523,659,784,1047,1319].forEach((f,i)=>os('triangle',f,f*1.01,.42,.24,i*.07));nb(.4,3600,'highpass',.25,8000)},   /* フローリア：進化 */
  cresShot:()=>{nb(.16,3200,'bandpass',.55,900);os('triangle',2637,1175,.16,.16);os('sine',3520,1760,.12,.1,.02)},   /* セレーネ：三日月の刃を投げる */
  cresGain:()=>{[1568,2093,2637].forEach((f,i)=>os('triangle',f,f*1.01,.24,.2,i*.05));nb(.18,5200,'highpass',.3,9000)},   /* セレーネ：回る刃が増える */
  cresFull:()=>{os('square',2093,2093,.07,.14);os('triangle',3136,3136,.16,.16,.05);nb(.08,6400,'highpass',.35,3000)},   /* セレーネ：刃が最大で古い刃が更新される */
  cresHit:()=>{nb(.12,4600,'bandpass',.6,1200);os('sawtooth',2093,880,.1,.13);os('triangle',2637,1319,.09,.12,.02)},   /* セレーネ：回る刃が触れる */
  cresSup:()=>{nb(.42,700,'bandpass',.85,5200);[784,1175,1568,2093].forEach((f,i)=>os('triangle',f,f*1.4,.3,.18,i*.05));os('sine',156,78,.4,.4,.04)},   /* セレーネ：刃を広げてダッシュ */
  cresDashHit:()=>{os('square',1319,659,.09,.2);nb(.14,3800,'bandpass',.55,1100);os('triangle',1976,988,.1,.13,.02)},   /* セレーネ：ダッシュ本体が当たる */
  cresEnd:()=>{os('triangle',1568,1047,.18,.12);nb(.1,4200,'highpass',.25,1600)},   /* セレーネ：刃が消える */
  cnShot:()=>{nb(.35,700,'lowpass',1.2,120);os('sine',120,38,.32,.95);nb(.12,2600,'bandpass',.4,500)},   /* ドッカン：砲弾と反動 */
  cnHit:()=>{os('sine',150,45,.24,.8);nb(.22,1200,'lowpass',.8,180);os('square',300,90,.1,.2)},   /* ドッカン：砲弾が当たる */
  cnSup:()=>{nb(.6,500,'lowpass',1.5,80);os('sine',98,30,.55,1.3);nb(.5,900,'bandpass',.6,3600)},   /* ドッカン：自分を発射 */
  cnLand:()=>{nb(.7,800,'lowpass',1.6,60);os('sine',130,28,.65,1.4);nb(.3,3000,'bandpass',.5,400)},   /* ドッカン：着地爆発 */
  sup:()=>{[600,800,1000,1300].forEach((f,i)=>os('triangle',f,f*1.01,.12,.4,i*.07))},
 win:()=>{[523,659,784,1046].forEach((f,i)=>os('triangle',f,f*1.01,.3,.5,i*.12))},lose:()=>{[400,330,260,200].forEach((f,i)=>os('triangle',f,f*.99,.35,.5,i*.18))}};
 S[n]&&S[n]()}
const BC={},bm=u=>u.c.bc?(BC[u.c.bc]||(BC[u.c.bc]=new T.MeshBasicMaterial({color:u.c.bc}))):u.team?BR:BB;
const BCS={},bmS=u=>{const h=VFX.skH(u);if(!h||!u.c.bc)return bm(u);const k=u.c.bc+'_'+skKey(h);return BCS[k]||(BCS[k]=new T.MeshBasicMaterial({color:mtHex(u.c.bc,h)}))};   /* スキンの「通常攻撃の色」をかけた弾の色(エマの手裏剣)。敵・色なしは bm と同じ */
function boom(b){const big=b.big,R=b.aoe+.4,bk=b.br||b.brk;snd(b.evoSup?'evoBoom':big?'boomBig':'boom',b.x,b.z);if(b.evoSup)VFX.evoBoomFx(b);if(bk){if(big)scorch(b.x,b.z,bk,1,b.o);brk(b.x,b.z,bk,b.o)}   /* 大きな爆発はブッシュを先に焼く(残りは brk が壊す) */
 VFX.explode(b,R);if(HS)hsAoe(b.x,b.z,R,b.d,b.o,b.nc);if(Math.hypot(b.x-P0.x,b.z-P0.z)<(big?14:10))shake=Math.max(shake,big?.55:.3);
 for(const e of U){if(e.team==b.o.team||!e.alive||e.lp)continue;const dx=e.x-b.x,dz=e.z-b.z,l=Math.hypot(dx,dz);if(l>=R)continue;dmg(e,b.d,b.o,b.nc,0,b);   /* 爆発の中心が盾の正面かどうかで判定する */
  if(e.alive&&b.kb&&!e.c.hv){knock(e,l>.05?Math.atan2(dz,dx):(b.a||0),b.kb);fx(e.x,.6,e.z,0xffd23f,8)}}}
/* ---------- 投擲（ダイナマイク型）：ドラッグ距離＝着弾距離 ---------- */
const MKF=new T.CircleGeometry(1,40).rotateX(-Math.PI/2),MKR=new T.RingGeometry(.94,1,48).rotateX(-Math.PI/2);
const lobD=(s,r)=>r==null?s.rng:1+(s.rng-1)*Math.max(0,Math.min(1,r));   /* 引き量0〜1 → 着弾距離(1〜最大射程) */
const aimR=(dd,el)=>Math.max(0,Math.min(1,dd/Math.max(64,el.clientWidth*.85)));
function lobPts(u,a,D,s){const n=s.n||1,px=-Math.sin(a),pz=Math.cos(a),o=[];for(let j=0;j<n;j++){const off=n>1?(j-(n-1)/2)*(s.sep||.8):0;o.push({x:Math.max(.6,Math.min(W-.6,u.x+Math.cos(a)*D+px*off)),z:Math.max(.6,Math.min(H-.6,u.z+Math.sin(a)*D+pz*off))})}return o}
function lobAuto(u,s,nm){if(nm){const o=objTgt(u,s.rng);if(o){const dx=o.x-u.x,dz=o.z-u.z;return{a:Math.atan2(dz,dx),D:Math.max(.8,Math.min(s.rng,Math.hypot(dx,dz)))}}}const e=(nm&&SD&&nearP(u,s.rng))||near(u,s.rng);if(!e){if(HS){const z=hsSafeNear(u,s.rng);if(z)return{a:Math.atan2(z.z-u.z,z.x-u.x),D:Math.max(.8,Math.min(s.rng,Math.hypot(z.x-u.x,z.z-u.z)))}}return{a:u.dir,D:s.rng}}const dx=e.x-u.x,dz=e.z-u.z;return{a:Math.atan2(dz,dx),D:Math.max(.8,Math.min(s.rng,Math.hypot(dx,dz)))}}
/* ジャンプの着地点：指定した距離へ。壁の中やマップの外になる時は、立てる所まで手前に戻す */
function leapEnd(u,a,D){for(let d=D;d>0;d-=.2){const x=u.x+Math.cos(a)*d,z=u.z+Math.sin(a)*d;if(!hit(x,z,.4))return{x,z}}return{x:u.x,z:u.z}}
function autoShot(u,sp){const s=sp?u.c.s:u.c.a;if(sp&&s.ntSup){const e=near(u,9.5);atk(u,e?Math.atan2(e.z-u.z,e.x-u.x):u.dir,1,2.4);return}if(s.splitA){const e=near(u,s.rng);atk(u,e?Math.atan2(e.z-u.z,e.x-u.x):u.dir,sp,e?Math.max(s.smin,Math.min(s.rng-s.fr,Math.hypot(e.x-u.x,e.z-u.z)-1.15)):(s.rng-s.fr)*.7);return}if(sp&&(s.phase||s.windSup)){const e=near(u,9);atk(u,e?Math.atan2(e.z-u.z,e.x-u.x):u.dir,1);return}if(sp&&s.cresSup){const e=near(u,s.rng+1);atk(u,e?Math.atan2(e.z-u.z,e.x-u.x):u.dir,1,e?Math.max(2.2,Math.min(s.rng,Math.hypot(e.x-u.x,e.z-u.z)+1.65)):null);return}   /* 敵の少し先までダッシュして、着いた所で敵が刃の輪に入るようにする */if(!sp&&s.xshot){const e=near(u,s.rng);atk(u,e?Math.atan2(e.z-u.z,e.x-u.x):u.dir,0,e?Math.hypot(e.x-u.x,e.z-u.z):s.rng);return}if(sp&&s.bats){const e=near(u,s.rng-3);atk(u,e?Math.atan2(e.z-u.z,e.x-u.x):u.dir,1);return}if(sp&&s.piper){const e=near(u,12);atk(u,e?Math.atan2(u.z-e.z,u.x-e.x):u.dir+Math.PI,1);return}if(s.lob||s.bin||s.tent||(sp&&(s.grav||s.bh||s.storm||s.scrappy||s.gigi||s.stake||s.fnx||s.portal||s.selfLaunch||s.leap||s.skSup))){const l=lobAuto(u,s,!sp);atk(u,l.a,sp,l.D)}else atk(u,autoAim(u,!sp),sp)}
function mkCloud(){const g=new T.Group();[[0,0,0,.34],[.2,-.02,-.2,.26],[-.2,-.02,-.18,.27],[.05,.14,-.32,.2],[0,-.04,.2,.22]].forEach(([x,y,z,r])=>P(g,SP,0xf6fbff,x,y,z,[r,r,r],{e:.3,no:1}));P(g,SP,0xc8d6f0,0,-.12,-.05,[.3,.18,.3],{e:.1,no:1});return g}
function mkCone(){const g=new T.Group();P(g,CN,0xe9c27d,0,0,-.2,[.17,.5,.17],{r2:[-Math.PI/2,0,0]});P(g,SP,0x8fe8ff,0,0,.12,[.2,.2,.2],{e:.35});P(g,SP,0xffffff,0,.07,.2,[.11,.11,.11],{e:.3,no:1});return g}
function mkCan(){const g=new T.Group(),pv=new T.Group();g.add(pv);g.userData.pv=pv;P(pv,CY,0x6fd8ff,0,0,0,[.3,.5,.3],{e:.3});P(pv,CY,0xffffff,0,.26,0,[.31,.06,.31],{no:1});P(pv,CY,0xff6aa8,0,0,0,[.315,.14,.315],{no:1,e:.2});return g}
/* 缶が着地：滑る氷のエリアを作る */
function canLand(b){snd('iceField',b.x,b.z);VFX.ring(b.x,b.z,.3,b.zr*1.1,.5,0xbff6ff,.95);VFX.burst(b.x,.4,b.z,0xbff6ff,24);mkZone({k:'ice',x:b.x,z:b.z,r:b.zr,t:b.zt,t0:b.zt,d:b.zd,tk:.5,o:b.o})}
function blastFxC(x,z,R){const m=new T.Mesh(new T.RingGeometry(.3,.5,40),new T.MeshBasicMaterial({color:0xbff6ff,transparent:true,side:2,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.set(x,.12,z);gs.add(m);NV.push({m,t:.45,r:R})}
function mkDyna(big){const g=new T.Group(),pv=new T.Group(),X=[Math.PI/2,0,0];g.add(pv);g.userData.pv=pv;
 if(big){P(pv,CY,0x8a5a2a,0,0,0,[.36,.7,.36],{r2:X});[-.24,.24].forEach(z=>P(pv,CY,0x3a3a46,0,0,z,[.38,.08,.38],{r2:X,no:1}));P(pv,CY,0xd62828,0,0,0,[.385,.12,.385],{r2:X,e:.25,no:1});P(pv,CY,0x886644,0,.38,0,[.03,.2,.03],{no:1});P(pv,SP,0xff9a2b,0,.52,0,[.1,.1,.1],{e:2,no:1})}
 else{P(pv,CY,0xd62828,0,0,0,[.1,.52,.1],{r2:X});P(pv,CY,0xf0e0b0,0,0,0,[.108,.12,.108],{r2:X,no:1});P(pv,CY,0x886644,0,0,.33,[.022,.14,.022],{r2:X,no:1});P(pv,SP,0xff9a2b,0,0,.43,[.07,.07,.07],{e:2,no:1})}
 return g}
/* 弾の部品を頂点カラー付き1ジオメトリに統合する(チーム別にキャッシュ共有)。
   部品ごとにメッシュ+輪郭を出すと種爆弾だけで14ドローコールになるため。形・色・輪郭は従来通り */
const BULM=new T.MeshPhongMaterial({vertexColors:true,shininess:28,specular:0x2a2a2a});
function mergeParts(parts){const pos=[],nor=[],col=[],m4=new T.Matrix4(),nm=new T.Matrix3(),v=new T.Vector3(),c=new T.Color();
 for(const[geo,hex,e,x,y,z,sc,rot]of parts){const g=geo.index?geo.toNonIndexed():geo;
  m4.compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(...(rot||[0,0,0]))),new T.Vector3(...sc));
  nm.getNormalMatrix(m4);c.setHex(hex).multiplyScalar(.72+(e||0));   /* 発光分を頂点カラーに焼き込む */
  const pa=g.attributes.position,na=g.attributes.normal;
  for(let i=0;i<pa.count;i++){v.fromBufferAttribute(pa,i).applyMatrix4(m4);pos.push(v.x,v.y,v.z);
   v.fromBufferAttribute(na,i).applyMatrix3(nm).normalize();nor.push(v.x,v.y,v.z);col.push(c.r,c.g,c.b)}}
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
 g.setAttribute('color',new T.Float32BufferAttribute(col,3));return g}
function mergedBullet(geo){const g=new T.Group(),m=new T.Mesh(geo,BULM),l=new T.Mesh(geo,OL);l.scale.setScalar(1.08);g.add(m,l);return g}   /* 影はVFXの地面の光/影で出すので castShadow は付けない */
const SEEDG={},CNBG={};
function mkSeedBomb(team){const g=new T.Group(),pv=new T.Group();g.add(pv);g.userData.pv=pv;
 if(!SEEDG[team]){const pc=team?0xff3a26:0xff5a9e,lc=team?0x8a1a10:0x2e9e4f,parts=[[SP,lc,.25,0,0,0,[.3,.36,.3]],[CN,0xffc84a,.6,0,.42,0,[.13,.3,.13]],[SP,team?0xffb08a:0xffd0e4,.8,0,.3,0,[.14,.14,.14]]];
  for(let i=0;i<5;i++){const a=i/5*Math.PI*2;parts.push([CN,pc,.45,Math.cos(a)*.26,.14,Math.sin(a)*.26,[.15,.42,.15],[Math.sin(a)*.8,0,-Math.cos(a)*.8]])}
  SEEDG[team]=mergeParts(parts)}
 pv.add(mergedBullet(SEEDG[team]));return g}
function mkCannonBall(team){
 if(!CNBG[team]){const iron=team?0x4a1414:0x2e2a33,brass=team?0xff7a3a:0xd8a03a;
  CNBG[team]=mergeParts([[SP,iron,.08,0,0,0,[.34,.34,.34]],[TR,brass,.35,0,0,0,[.33,.33,.33],[0,Math.PI/2,0]],[SP,0xfff0d8,.5,-.12,.16,.22,[.09,.07,.05]],[CY,brass,.3,0,.3,-.1,[.07,.16,.07]]])}
 return mergedBullet(CNBG[team])}
function blastFx(x,z,R){[[0xffb040,R],[0xffffff,R*.7]].forEach(([c,r])=>{const m=new T.Mesh(new T.RingGeometry(.3,.5,40),new T.MeshBasicMaterial({color:c,transparent:true,side:2,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.set(x,.12,z);gs.add(m);NV.push({m,t:.45,r})})}
/* ---------- ノックバック：本家のように「ふっ飛んで、だんだん減速して止まる」 ----------
   距離d(マス)を T秒かけて進む。最初が最速で、そこから減速(イージングアウト)。
   KN_P を大きくするほど「最初に勢いよく飛び、最後はゆっくり止まる」。 KN_T0/KN_TD で飛んでいる時間を調整。
   壁に当たったらそこで止まる。ノックバックは必ずこの knock() を通す(座標を直接ずらさない＝瞬間移動の原因) */
const KN_P=2.4,KN_T0=.26,KN_TD=.05,KN_TMAX=.7;
function knock(e,a,d,keepDash,st){if(e.rem||e.c.hv||e.cc||e.rsh>0||!(d>0))return;e.kn={a,d,d0:d,t:0,T:Math.min(KN_TMAX,KN_T0+KN_TD*d),p:0,st:st||0};if(!keepDash)e.dash=null}   /* st=壁・障害物にぶつかった時に気絶する秒数(ゲイルの必殺技。0なら気絶しない) */
function KN(u,dt){const k=u.kn;if(k.v!=null&&k.d0==null){k.d0=k.d;k.T=Math.max(.2,k.d/k.v);k.t=0;k.p=0}
 k.t+=dt;const s=Math.min(1,k.t/k.T),q=k.d0*(1-Math.pow(1-s,KN_P)),m=q-k.p;k.p=q;u.mvg=0;
 if(m>1e-5){const x=u.x,z=u.z,n=Math.ceil(m/.12),c=Math.cos(k.a)*m/n,w=Math.sin(k.a)*m/n;let wb=0;for(let i=0;i<n;i++){if(k.st&&!wb&&wallBlk(u,c,w))wb=1;mv(u,c,w)}if(wb){u.kn=null;stunUnit(u,k.st);return}if(Math.abs(u.x-x)+Math.abs(u.z-z)<m*.3){u.kn=null;return}}
 if(s>=1)u.kn=null}
/* ---------- ゲイル：気絶 / 吹雪の波の当たり判定 ----------
   押し戻された敵が「壁・障害物」にぶつかった時に stunUnit を呼ぶ(KN の中)。水(~)は障害物とみなさず、ぶつかっても気絶しない。
   気絶中は凍結と同じく動く・撃つ・必殺技がすべてできない(u.fz を使う)が、氷の塊は出さずに頭の上で星が回る(u.stn)。
   壁にほとんど平行にこすっただけ(進行方向の3割未満が止められた時)は「ぶつかった」とみなさない。 */
const solidW=(x,z)=>solid(x,z)&&tile(Math.floor(x),Math.floor(z))!=='~',hitW=(x,z,r)=>solidW(x-r,z-r)||solidW(x+r,z-r)||solidW(x-r,z+r)||solidW(x+r,z+r);
function wallBlk(u,dx,dz){const r=u.c.wr!=null?u.c.wr:.34,L=Math.hypot(dx,dz)||1;return(Math.abs(dx)>L*.3&&hitW(u.x+dx,u.z,r))||(Math.abs(dz)>L*.3&&hitW(u.x,u.z+dz,r))}
function stunUnit(e,t){if(!e.alive||e.rem||e.isBox||e.tur||e.cc||e.rsh>0||e.lp||!(t>0)||(e.fz>0&&e.fzF))return;
 e.fz=Math.max(e.fz,t);e.stn=Math.max(e.stn||0,t);e.dash=null;e.q=[];e.str=0;e.iv={x:0,z:0};
 snd('galeStun',e.x,e.z);VFX.stunHit(e.x,e.z);if(e.isP)msg('気絶！',900)}
/* 吹雪の波(幅 b.wv)：弾の位置を通り過ぎた敵に当たる。横は「波の半分の幅＋相手の大きさ」、進行方向は「いまの位置〜前のフレームの位置」(速いので取りこぼさないように) */
function wvHit(b,e,dt){const sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,rx=e.x-b.x,rz=e.z-b.z,al=rx*dx+rz*dz,lt=Math.abs(-rx*dz+rz*dx),er=e.c.hr!=null?e.c.hr:.4;return lt<b.wv/2+er&&al<.4&&al>-(sp*dt+.4)}
/* ★弾（スーパースター用）とノックバック */
const SHG=(()=>{const sh=new T.Shape();for(let i=0;i<8;i++){const r=i%2?.3:1,an=Math.PI/4*i,x=Math.cos(an)*r,y=Math.sin(an)*r;i?sh.lineTo(x,y):sh.moveTo(x,y)}sh.closePath();const g=new T.ExtrudeGeometry(sh,{depth:.12,bevelEnabled:false});g.center();g.rotateX(Math.PI/2);return g})();
const FANG={};function fanGeo(spr){const k=spr.toFixed(3);if(FANG[k])return FANG[k];const h=spr/2,N=18,p=[0,0,0],ix=[];for(let i=0;i<=N;i++){const t=-h+2*h*i/N;p.push(Math.sin(t),0,Math.cos(t));if(i)ix.push(0,i,i+1)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);return FANG[k]=g}
/* ---------- エルゼ専用：扇形の照準(通常攻撃=白 / 必殺技=黄色い縁＋足元の黄色いリング) ----------
   扇の開き＝弾の広がり(a.spr / s.spr)、長さ＝射程(rng)。中心ほど透明で、遠いほど濃い。
   ★balance.js が a / s を丸ごと置き換えても動くよう、データのフラグではなく id===0 で判定(他キャラに使うなら a.cv / s.cv を 1 に) */
const CNG={};
function coneGeo(spr,W){const k=spr.toFixed(3)+'_'+W;if(CNG[k])return CNG[k];
 const h=spr/2,N=24,fp=[0,0,0],fa=[0],fi=[];
 for(let i=0;i<=N;i++){const a=-h+2*h*i/N;fp.push(Math.sin(a),0,Math.cos(a));fa.push(1);if(i)fi.push(0,i,i+1)}
 const gf=new T.BufferGeometry();gf.setAttribute('position',new T.Float32BufferAttribute(fp,3));gf.setAttribute('al',new T.Float32BufferAttribute(fa,1));gf.setIndex(fi);
 const pts=[[0,0]];for(let i=0;i<=N;i++){const a=-h+2*h*i/N;pts.push([Math.sin(a),Math.cos(a)])}
 const bp=[],ba=[],bi=[];
 for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];let dx=b[0]-a[0],dz=b[1]-a[1];const L=Math.hypot(dx,dz)||1;let nx=-dz/L,nz=dx/L;if(nx*(0-a[0])+nz*(.6-a[1])<0){nx=-nx;nz=-nz}
  const o=bp.length/3;bp.push(a[0],0,a[1],b[0],0,b[1],b[0]+nx*W,0,b[1]+nz*W,a[0]+nx*W,0,a[1]+nz*W);ba.push(1,1,1,1);bi.push(o,o+1,o+2,o,o+2,o+3)}
 const gb=new T.BufferGeometry();gb.setAttribute('position',new T.Float32BufferAttribute(bp,3));gb.setAttribute('al',new T.Float32BufferAttribute(ba,1));gb.setIndex(bi);
 return CNG[k]={f:gf,b:gb}}
const coneMat=()=>new T.ShaderMaterial({uniforms:{col:{value:new T.Vector3(1,1,1)},op:{value:.5}},vertexShader:'attribute float al;varying float vA;void main(){vA=al;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 col;uniform float op;varying float vA;void main(){gl_FragColor=vec4(col,vA*op);}',transparent:true,depthWrite:false,side:2});
function mkConeAim(){const g=new T.Group(),d=coneGeo(.35,.012),fill=new T.Mesh(d.f,coneMat()),bd=new T.Mesh(d.b,coneMat());fill.renderOrder=3;bd.renderOrder=4;g.add(fill,bd);g.visible=false;gs.add(g);
 const ring=new T.Group(),mt=new T.MeshBasicMaterial({color:0xffd51f,transparent:true,opacity:.95,depthWrite:false,side:2});
 [.3,2.45,4.6].forEach(a=>ring.add(new T.Mesh(new T.RingGeometry(.92,1.06,18,1,a,1.75).rotateX(-Math.PI/2),mt)));ring.visible=false;gs.add(ring);
 return{g,fill,bd,ring,k:''}}
const coneOn=(p,s0,ln,TK)=>!!(aim.on&&p.alive&&!ln&&!TK&&s0.spr&&(s0.cv||p.c.id===0));
/* エイム状態の初期化：前試合の向き・表示を持ち越さない(試合開始・終了で呼ぶ) */
function aimReset(){aim.on=0;aim.sp=0;aim.d=1;if(P0)aim.a=P0.dir;try{HOLD.on=0}catch(e){}
 if(aim.m)aim.m.visible=false;if(aim.f)aim.f.visible=false;if(aim.t)aim.t.visible=false;
 (aim.c||[]).forEach(c=>c.visible=false);if(aim.e){aim.e.g.visible=false;aim.e.ring.visible=false}}
function coneUpd(e,on,p,s0,sup){e.g.visible=on;e.ring.visible=on&&sup;if(!on)return;
 const W=sup?.022:.012,k=s0.spr.toFixed(3)+'_'+W;
 if(e.k!==k){e.k=k;const d=coneGeo(s0.spr,W);e.fill.geometry=d.f;e.bd.geometry=d.b}
 const fu=e.fill.material.uniforms,bu=e.bd.material.uniforms;
 if(sup){fu.col.value.set(1,.96,.72);fu.op.value=.5;bu.col.value.set(1,.8,.12);bu.op.value=1}
 else{fu.col.value.set(1,1,1);fu.op.value=.42;bu.col.value.set(1,1,1);bu.op.value=.7}
 const _cd=s0.gh?s0.rng:quakeDist(p,aim.a,s0.rng);e.g.position.set(p.x,.06,p.z);e.g.rotation.y=Math.PI/2-aim.a;e.g.scale.set(_cd,1,_cd);e.ring.position.set(p.x,.07,p.z)}
const STG=(()=>{const sh=new T.Shape();for(let i=0;i<10;i++){const r=i%2?.45:1,an=Math.PI/5*i,x=Math.sin(an)*r,y=Math.cos(an)*r;i?sh.lineTo(x,y):sh.moveTo(x,y)}sh.closePath();const g=new T.ExtrudeGeometry(sh,{depth:.35,bevelEnabled:false});g.center();g.rotateX(Math.PI/2);return g})(),STM=new T.MeshBasicMaterial({color:0xffd23f}),KQ=[];
function kback(e,a,d,st){knock(e,a,d,0,st);fx(e.x,.6,e.z,0xffd23f,8)}
function bul(u,s,a,ox,oz,grp){ox=ox==null?u.x:ox;oz=oz==null?u.z:oz;const sz=s.size||.2,m=s.evoSup?mkSeedBomb(u.team):s.cannon?mkCannonBall(u.team):s.bats?mkBats(u.team):s.cocoon?mkSilk():s.tarot?mkTarot():s.bh?mkTarot(3):s.storm?mkNightOrb(u.team):s.scrappy?mkScrapBall():s.fnx?mkFnxOrb(u):s.fnxA?mkFnxBolt(u):s.lob?(s.can?mkCan():s.gm?mkDie():s.melt?mkScoop(u.team,VFX.skH(u)):mkDyna(s.big)):s.cone?mkCone():s.cloud?mkCloud():new T.Mesh(s.blade?SHG:s.star?STG:SP,s.star?STM:(s.blade?bmS(u):bm(u)));if(s.lob||s.cone||s.cloud||s.cocoon||s.bats||s.tarot||s.cannon||s.evoSup){}else if(s.blade){m.scale.setScalar(sz*2.3);const l=new T.Mesh(SHG,OL);l.scale.setScalar(1.22);m.add(l)}else if(s.star){m.scale.setScalar(sz*1.7);const l=new T.Mesh(STG,OL);l.scale.setScalar(1.18);m.add(l)}else m.scale.set(sz,sz,sz*(s.pierce?3.5:1.4));m.position.set(ox,.9,oz);m.rotation.y=Math.PI/2-a;gs.add(m);
 let mk=null,tx=0,tz=0;if(s.lob){tx=ox+Math.cos(a)*s.rng;tz=oz+Math.sin(a)*s.rng;const R=s.gm||s.melt||s.bh||s.storm||s.scrappy||s.fnx?s.r:s.aoe+.4,f=new T.Mesh(MKF,new T.MeshBasicMaterial({color:s.fnx?(u.team?0xff3a3a:0xffd84a):s.bh||s.storm?(s.storm&&u.team?0xff3a3a:0x7a2cff):s.can||s.melt?(u.team?0xff4a3a:0x4ad0ff):s.gm?0x4a9cff:s.big?0xff2a1a:0xff4a3a,transparent:true,opacity:.34,depthWrite:false})),r=new T.Mesh(MKR,new T.MeshBasicMaterial({color:s.fnx?(u.team?0xffb0a0:0xfff3b0):s.bh||s.storm?(s.storm&&u.team?0xffb0a0:0xe0c0ff):s.can||s.melt?(u.team?0xffb0a0:0xd8f8ff):s.gm?0xcfe6ff:0xffb0a0,transparent:true,opacity:.9,depthWrite:false}));f.scale.set(.05,1,.05);mk=new T.Group();mk.add(f,r);mk.scale.set(R,1,R);mk.position.set(tx,.06,tz);mk.userData.f=f;gs.add(mk)}
 B.push({mk,tx,tz,big:s.big,nc:s.nc,x:ox,z:oz,vx:Math.cos(a)*s.v,vz:Math.sin(a)*s.v,l:s.rng,d:s.d,o:u,p:s.pierce,h:new Set(),m,r:(s.hr!=null?s.hr:sz+.15),lob:s.lob,aoe:s.aoe,cloud:s.cloud,ac:s.ac,can:s.can,ml:s.melt&&s.lob?s:null,bh:s.bh?s:null,sto:s.storm?s:null,fnx:s.fnx?s:null,one:s.one,zr:s.r,zt:s.t,zd:s.d,cone:s.cone,fr:s.frost,hl:(s.heal||s.windA)?1:0,wnd:s.windA?s:null,qk:(s.quakeA||s.quakeSup)?1:0,mgt:(s.magA||s.magSup)?s.mgt:0,mgs:s.mgs||0,mgd:s.mgd||0,shard:s.shard?1:0,s0:s.rng,bn:s.bn||0,gh:s.gh,rp:s.ramp||0,brn:s.burn,kb:s.kb||0,kbd:s.kbd||0,wv:s.wave?s.w:0,stn:s.stun||0,sbn:(s.wave&&!s.quakeA&&!s.quakeSup)?1:0,brk:s.brk||0,star:s.star||s.blade,fl:s.fl,z0:sz,grp:grp||new Set(),pup:s.pup||0,mg:s.grav?1:0,gm:s.gm?1:0,hn:s.hn||0,hg:s.hg,hc:s.hc,cc:s.cocoon?s:null,sp:s.juice?s:null,chm:s.chm||1,ry:s.ray?s:null,rg:(s.ray&&u.ryG!=null)?u.ryG:-1,jn:s.jn||0,jk:s.jk||.75,jr:s.jr||4.5,jv:s.jv||s.v,psn:s.psn||0,hk:s.hook?s:null,hsup:!!s.slam,xk:s.xshot?1:0,swp:s.swp||0,cb:s.cres||0,cn:s.cannon||0,blm:s.blm||0,blmd:s.blmd||0,evoSup:s.evoSup||0,nt:!!s.ntA,ntShard:!!s.ntShard,ntGold:0,ntN:0,ntLeft:s.ntB||0,ntScale:1});VFX.bInit(B[B.length-1],u,s,a);if(s.cocoon){const bb=B[B.length-1];bb.vk='silk';bb.m.visible=true}}
function atk(u,ang,sp,aimDist){if(u.fz>0||u.lp||KR.lock||u.gcs>0||(!sp&&u.rye))return;let s=sp?u.c.s:atkSpec(u);if(!sp&&s.fc){const R=(u.rem&&aimDist!=null)?Math.max(.5,Math.min(u.c.a.rng,aimDist)):s.rng;s={...s,rng:R};aimDist=R}   /* マンディ：集中力ゲージで伸びた今の射程で撃つ(他の端末にも同じ射程を送る) */if(!sp&&s.en){if(u.ammo<.05)return;u.str=Math.max(u.str||0,.3);u.sa=ang;u.dir=ang;u.fa=.4;return}if(sp){if(!u.rem){if(u.sup<100)return;if(s.det&&!psnTargets(u,s).length){if(u.isP)msg('毒が溜まっていない！',900);snd('venDeny',u.x,u.z);return}if(s.swap&&!swpTarget(u,s)){snd('swpDeny',u.x,u.z);return}if(s.shsum&&(u.shs|0)<1)return;if(s.tentAct&&!tentReady(u))return;u.sup=(s.tentAct||s.stake||s.endg||s.rew)?100:0}}else{if(!u.rem){if((u.acd||0)>0)return;if(u.ammo<1)return;u.ammo-=1;u.acd=u.c.ad||.6}if(u.bf&&u.bf.k=='stealth')u.bf=null}if(!sp&&s.ray){try{aimDist=rayShotG(u,ang,aimDist)}catch(e){console.error(e);aimDist=null;u.ryG=null}}   /* レイ：撃った瞬間のロックオンゲージを弾に持たせる(他の端末にも aimDist で送る) */
if(!sp&&s.mdash&&!u.rem)aimDist=s.rng;   /* ダッシュ距離(通常/長距離)を他の端末にも伝える */ if(!sp&&s.saya){const iv=u.iv||{x:0,z:0},ratio=u.rem?(aimDist!=null?Math.max(0,Math.min(1,aimDist)):0):Math.max(0,Math.min(1,Math.hypot(iv.x,iv.z)/Math.max(.1,spd(u))));if(!u.rem)aimDist=ratio;s={...s,d:Math.round(s.d*(1+(s.skb||0)*ratio))}}   /* 村野さやか: 速く滑っているほど氷の刃が強い(割合は aimDist で他端末にも送る) */
if(MPG.on&&!u.rem)MPG.sendAtk(u,ang,sp,aimDist);if(!sp&&u.tf&&u.c.tf){u.dir=ang;u.fa=.45;u.rv=1.2;u.lh=0;sword(u,ang);return}

 if(!sp&&s.spin){u.dir=ang;u.fa=.3;u.rc=.22;u.q.push({t:s.wind||.22,f:()=>{snd(u.c.sf,u.x,u.z);fx(u.x,.65,u.z,0xd4a36a,18);for(const e of U){if(!e.alive||e.team==u.team)continue;const d=Math.hypot(e.x-u.x,e.z-u.z);if(d>s.aoe)continue;dmg(e,d<s.aoe*.48?s.d:s.edge,u)}mkZone({k:'ants',x:u.x,z:u.z,r:2,t:3,t0:3,o:u})}});return}
 u.dir=ang;u.fa=.4;u.rv=1.2;u.lh=0;
 if(!sp&&s.cannon&&!u.rem)knock(u,ang+Math.PI,.65);   /* ドッカン：砲弾の反動で自分が下がる(壁で止まる) */
 if(!sp&&s.mdash){mdStart(u,ang,s,aimDist);return}
 if(!sp&&s.claw){const sh=s.sh||1;u.fa=Math.max(u.fa,(s.gap||0)*(sh-1)+.15);for(let i=0;i<sh;i++)u.q.push({t:(s.gap||0)*i,f:()=>{if(!u.alive||u.fz>0)return;if(i){u.dir=ang;u.fa=.4;u.rv=1.2;u.lh=0}meleeGo(u,ang,s)}});return}   /* ミリオーネの爪(扇範囲の近接)。連射数shと連射間隔gapで連続攻撃にする */
 if(s.splitA){splitFire(u,s,ang,aimDist,sp);return}   /* フラクタ：狙った距離で分裂する弾(通常も必殺技も) */
 if(sp&&spc(u,ang,s,aimDist))return;if(!sp&&s.xshot){chrFire(u,s,ang,aimDist);return}if(!sp&&s.frog){try{frogFire(u,s,ang,aimDist)}catch(e){console.error(e)}return}if(!sp&&s.fnxA){try{fnxFire(u,s,ang)}catch(e){console.error(e)}return}if(!sp&&s.tent){tentFire(u,s,ang,aimDist);return}if(!sp&&s.bin){binFire(u,s,ang,aimDist);return}if(s.nova){if(s.wind){u.fa=Math.max(u.fa,s.wind+.2);snd('shockCharge',u.x,u.z);fx(u.x,.8,u.z,0xffffff,14);VFX.charge(u,s);u.q.push({t:s.wind,f:()=>{if(!u.alive)return;if(s.brk)brk(u.x,u.z,s.brk,u);nova(u,s)}})}else nova(u,s);return}if(s.dash){snd('dash',u.x,u.z);u.dash={t:.5,a:ang,h:new Set(),d:s.d,v:s.dv||13};return}if(s.antDash){snd('dash',u.x,u.z);u.dash={t:.6,a:ang,h:new Set(),d:s.d,v:s.v,ants:1,at:0};return}
 if(s.orb){orbFire(u,s,ang);return}if(s.yoyo){yoyoFire(u,s,ang);return}if(s.lob){const D=aimDist==null?s.rng:Math.max(.8,Math.min(s.rng,aimDist)),LS=lobPts(u,ang,D,s),gr=new Set();LS.forEach((p,j)=>u.q.push({t:j*.07,f:()=>{snd(s.sf||(sp?u.c.ss:u.c.sf),u.x,u.z);const o=LS.length>1?(j-(LS.length-1)/2)*.35:0,sx=u.x-Math.sin(ang)*o,sz=u.z+Math.cos(ang)*o;bul(u,{...s,rng:Math.max(.3,Math.hypot(p.x-sx,p.z-sz))},Math.atan2(p.z-sz,p.x-sx),sx,sz,gr);u.rc=.12}}));return}
 if(s.sweep){const n=s.n,gr=new Set();u.fa=Math.max(u.fa,s.gap*(n-1)+.15);for(let i=0;i<n;i++)u.q.push({t:s.gap*i,f:()=>{if(!u.alive)return;snd(s.sf||(sp?u.c.ss:u.c.sf),u.x,u.z);bul(u,s,ang+(n>1?(i/(n-1)-.5)*s.spr:0),null,null,gr);u.rc=.12}});return}
 const sh=s.sh||1,n=s.n||1,grp=new Set();if(s.cone)u.fa=Math.max(u.fa,(s.gap||0)*(sh-1)+.15);for(let i=0;i<sh;i++)u.q.push({t:(s.gap||0)*i,f:()=>{if(s.fist){if(!u.alive||u.fz>0)return;if(i){u.dir=ang;u.fa=.4;u.rv=1.2;u.lh=0}}snd(s.sf||(sp?u.c.ss:u.c.sf),u.x,u.z);for(let j=0;j<n;j++){const a=ang+(n>1?(j/(n-1)-.5)*s.spr:0)+(Math.random()-.5)*(s.jit||0);if(s.pair){const off=j?1:-1,side=ang+Math.PI/2;bul(u,s,a,u.x+Math.cos(side)*s.pair*off,u.z+Math.sin(side)*s.pair*off,grp)}else if(s.wall&&n>1){const side=ang+Math.PI/2,off=(j/(n-1)-.5)*s.w;bul(u,s,ang,u.x+Math.cos(side)*off,u.z+Math.sin(side)*off,grp)}else bul(u,s,a,null,null,grp)}u.rc=.12}})}  
/* エナジー式（アンバー型）：撃っている間だけ燃料が減り、少し止めると回復 */
function enUpd(u,dt){const s=u.c.a;
 if(u.isP&&HOLD.on&&state=='play'){u.str=Math.max(u.str||0,.1);u.sa=aim.on&&!aim.sp?aim.a:autoAim(u,1)}
 if((u.str||0)>0&&u.ammo>.02&&u.fz<=0&&!u.lp&&!u.dash){u.str-=dt;u.dir=u.sa;u.fa=.25;u.rv=1.2;u.lh=0;u.rc=.1;u.ammo=Math.max(0,u.ammo-dt/s.ed);u.nf=s.ew;u.ft=(u.ft||0)-dt;
  for(let k=0;k<3&&u.ft<=0;k++){u.ft+=s.gap;if((u.fc=(u.fc||0)+1)%2==1)snd(u.c.sf,u.x,u.z);bul(u,s,u.sa+(Math.random()-.5)*s.jit)}}
 else{u.str=0;u.ft=0;u.nf=(u.nf||0)-dt;if(u.nf<=0)u.ammo=Math.min(3,u.ammo+dt/s.er)}}
/* ============ ジジ ============
   ◆通常攻撃(ピルエットパワー)：アンバー型のゲージ。押している間だけ回転(gsUpd)。gap秒ごとに周囲へダメージ(gsTick)。回転中は移動速度アップ(spd の u.spn)
     見た目(白い外円＋青いギア円盤＋回る刃)は下の mkWhirl / gsWhirl / WHL / WHD
   ◆必殺技(シャドーパペット)：1回目＝溜め(u.gcs)のあと指定エリアへ出現(ggGo)し、u.gg(戻れる状態)が始まる。
     u.gg の間は必殺技が再チャージ済み(u.sup=100)。もう一度押すと元の位置へ戻る(gigiBack)。時間切れ(ggUpd)や、やられると状態は消える(ggClear)。 */
function gsTick(u,s){
 if((u.fc=(u.fc||0)+1)%2==1&&!mpHas('gi1'))snd(u.c.sf,u.x,u.z);   /* gi1.mp3 がある時は、回転中に従来の音を繰り返さない */
 if(HS&&s.d)hsAoe(u.x,u.z,s.rng,s.d,u,s.nc);   /* 見た目は gsWhirl の円盤が出し続けるので、ダメージのたびに広がる輪は出さない */
 for(const e of U){if(!e.alive||e.team==u.team)continue;const hr=e.c&&e.c.hr!=null?e.c.hr:.4;if(Math.hypot(e.x-u.x,e.z-u.z)>s.rng+hr)continue;dmg(e,s.d,u)}}
/* 回転の見た目：本家のスクリーンショットのように「白い外円＋青いギア模様の円盤＋回る水色の刃」を地面に重ねて出す。
   絵は canvas で描いて(最初に1回だけ。全員で共有)、平らな板(WHP)に貼って回している。絵の中の 1.0 = 射程(rng)の大きさ。
   絵の端は射程の WHR 倍(いちばん外側の光の輪まで入れてある)。
   見た目を変えたい時は WHL(層の一覧)と WHD(各層の絵)を触る：
     WHL … s=回る速さ(rad/秒。マイナス=時計回り) / o=濃さ / y=地面からの高さ(足もとの輪 y=.03 より低くして、輪が上に見えるようにしてある) */
const WHR=1.2,WHP=new T.PlaneGeometry(WHR*2,WHR*2).rotateX(-Math.PI/2),WHT={},
 WHL=[{k:'base',s:0,o:1,y:.01},{k:'gear',s:2.2,o:.92,y:.013},{k:'str',s:7,o:.85,y:.016},{k:'big',s:-11,o:.88,y:.019},{k:'inn',s:-16,o:1,y:.022}];
SHARED_GEOMETRIES.add(WHP);
/* 渦の刃：頭(太くて明るい)から尻尾(細くて青い)へ向かう三日月形。
   a0=頭の角度 / sw=尻尾までの角度 / r0→r1=頭から尻尾までの半径 / w=頭の太さ / d=1:時計回りに進む刃・-1:反時計回り / c0→c1=頭と尻尾の色 / dot=頭に白い光の玉をつける */
function whBlade(x,a0,sw,r0,r1,w,d,c0,c1,dot){
 const N=28,P=[];
 for(let i=0;i<=N;i++){const t=i/N,a=a0-d*sw*t,r=r0+(r1-r0)*t;P.push({x:Math.cos(a)*r,y:Math.sin(a)*r,w:w*Math.pow(1-t,.9)*Math.min(1,.4+t*5)})}   /* 頭は細め→すぐ太くなり→尻尾へ向かって細くなる木の葉形 */
 for(let i=0;i<=N;i++){const p=P[i],q=P[Math.min(N,i+1)],o=P[Math.max(0,i-1)],tx=q.x-o.x,ty=q.y-o.y,l=Math.hypot(tx,ty)||1;p.nx=-ty/l;p.ny=tx/l}
 const path=m=>{x.beginPath();x.moveTo(P[0].x+P[0].nx*P[0].w*m,P[0].y+P[0].ny*P[0].w*m);
  for(let i=1;i<=N;i++)x.lineTo(P[i].x+P[i].nx*P[i].w*m,P[i].y+P[i].ny*P[i].w*m);
  for(let i=N;i>=0;i--)x.lineTo(P[i].x-P[i].nx*P[i].w*m,P[i].y-P[i].ny*P[i].w*m);
  x.closePath()},
  cap=m=>{x.beginPath();x.arc(P[0].x,P[0].y,P[0].w*m,0,Math.PI*2)};
 [[2.6,.1],[1.7,.16]].forEach(([m,al])=>{x.fillStyle='rgba(110,210,255,'+al+')';path(m);x.fill();cap(m);x.fill()});   /* まわりのぼんやりした光 */
 const g=x.createLinearGradient(P[0].x,P[0].y,P[N].x,P[N].y);g.addColorStop(0,c0);g.addColorStop(1,c1);
 x.fillStyle=g;path(1);x.fill();cap(1);x.fill();
 x.strokeStyle='rgba(225,248,255,.6)';x.lineWidth=.009;path(1);x.stroke();
 if(dot){const h=P[0],gr=x.createRadialGradient(h.x,h.y,0,h.x,h.y,w*1.9);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.35,'rgba(235,252,255,.8)');gr.addColorStop(1,'rgba(150,230,255,0)');x.fillStyle=gr;x.beginPath();x.arc(h.x,h.y,w*1.9,0,Math.PI*2);x.fill()}}
/* 各層の絵(中心が(0,0)・射程=1 の座標で描く) */
const WHD={
 /* 動かない土台：外側の光の輪 → 白い外円 → 青い円盤 */
 base(x){const A=Math.PI*2,ci=r=>{x.beginPath();x.arc(0,0,r,0,A)};let g;
  g=x.createRadialGradient(0,0,.96,0,0,1.2);g.addColorStop(0,'rgba(80,165,255,.34)');g.addColorStop(.6,'rgba(80,165,255,.12)');g.addColorStop(1,'rgba(80,165,255,0)');x.fillStyle=g;ci(1.2);x.fill();
  x.strokeStyle='rgba(120,200,255,.28)';x.lineWidth=.07;ci(1.13);x.stroke();x.strokeStyle='rgba(175,225,255,.85)';x.lineWidth=.02;ci(1.13);x.stroke();
  g=x.createRadialGradient(0,0,.7,0,0,1);g.addColorStop(0,'rgba(215,235,255,.4)');g.addColorStop(.7,'rgba(230,243,255,.6)');g.addColorStop(1,'rgba(255,255,255,.82)');x.fillStyle=g;ci(1);x.fill();
  x.strokeStyle='rgba(255,255,255,.95)';x.lineWidth=.028;ci(.985);x.stroke();
  g=x.createRadialGradient(0,0,0,0,0,.84);g.addColorStop(0,'rgba(45,140,245,.9)');g.addColorStop(.3,'rgba(26,80,208,.94)');g.addColorStop(.65,'rgba(18,48,176,.96)');g.addColorStop(1,'rgba(10,24,126,.97)');x.fillStyle=g;ci(.84);x.fill();
  x.strokeStyle='rgba(110,185,255,.6)';x.lineWidth=.024;ci(.83);x.stroke()},
 /* 円盤のギア模様(ゆっくり逆向きに回る) */
 gear(x){const A=Math.PI*2,n=12,ro=.83,ri=.71,tw=A/n,pl=(r,a)=>[Math.cos(a)*r,Math.sin(a)*r];
  x.beginPath();
  for(let i=0;i<n;i++){const a=i*tw;let p=pl(ri,a-tw*.26);x.lineTo(p[0],p[1]);p=pl(ro,a-tw*.17);x.lineTo(p[0],p[1]);p=pl(ro,a+tw*.17);x.lineTo(p[0],p[1]);p=pl(ri,a+tw*.26);x.lineTo(p[0],p[1]);x.arc(0,0,ri,a+tw*.26,a+tw*.74)}
  x.closePath();x.moveTo(.56,0);x.arc(0,0,.56,0,A);   /* 中を抜く(evenodd) */
  x.fillStyle='rgba(55,110,240,.55)';x.fill('evenodd');x.strokeStyle='rgba(140,195,255,.55)';x.lineWidth=.012;x.stroke();
  x.strokeStyle='rgba(90,160,255,.45)';x.lineWidth=.018;x.beginPath();x.arc(0,0,.56,0,A);x.stroke();
  for(let i=0;i<6;i++){const p=pl(.635,i*A/6+.26);x.fillStyle='rgba(8,22,100,.85)';x.beginPath();x.arc(p[0],p[1],.045,0,A);x.fill();x.strokeStyle='rgba(130,190,255,.4)';x.lineWidth=.008;x.stroke()}},
 /* 反対向きに流れる細い筋 */
 str(x){for(let i=0;i<6;i++)whBlade(x,i*Math.PI/3+.2,1.1,.66,.9,.028,-1,'#d9f4ff','#7fc4ff',0)},
 /* 外側の大きな刃(4枚) */
 big(x){for(let i=0;i<4;i++)whBlade(x,i*Math.PI/2,1.3,.5,.98,.1,1,'#8fdcff','#2a6ff0',0)},
 /* 内側の小さな刃(3枚・頭に白い光) */
 inn(x){for(let i=0;i<3;i++)whBlade(x,i*Math.PI*2/3+.4,1.7,.26,.5,.052,1,'#f2fdff','#4cc3ff',1)}};
function whDraw(f,h){const S=512,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d');x.translate(S/2,S/2);x.scale(S/2/WHR,S/2/WHR);f(x);if(h)mtTexHue(c,h);const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=AN;return t}
const whTex=(k,h)=>{const kk=h?k+'#'+skKey(h):k;return WHT[kk]||(WHT[kk]=whDraw(WHD[k],h))},   /* h＝スキンの色相(通常攻撃の色)。0なら元の青 */
 whWarm=()=>WHL.forEach(l=>whTex(l.k));   /* whWarm=ジジが出た時に先に絵を描いておく(最初に回る瞬間にカクつかないように) */
function mkWhirl(R,h){const g=new T.Group();
 g.userData={R,k:0,ls:WHL.map(l=>{const m=new T.Mesh(WHP,new T.MeshBasicMaterial({map:whTex(l.k,h),transparent:true,opacity:0,depthWrite:false}));m.position.y=l.y;g.add(m);return m})};
 g.scale.set(R,1,R);g.visible=false;return g}
/* 回り始めはふわっと広がり、止めるとすっと消える(d.k=0〜1) */
function gsWhirl(u,s,on,dt){let w=u.gwm;if(!w){if(!on)return;w=u.gwm=mkWhirl(s.rng,VFX.skH(u)||0);u.root.add(w)}
 const d=w.userData,k=d.k=Math.max(0,Math.min(1,d.k+(on?dt*9:-dt*12)));
 if(k<=0){if(w.visible)w.visible=false;return}
 w.visible=true;const R=d.R*(.7+.3*(1-Math.pow(1-k,3)));w.scale.set(R,1,R);
 d.ls.forEach((m,i)=>{const l=WHL[i];m.rotation.y+=l.s*dt;m.material.opacity=l.o*k})}
function gsUpd(u,dt){const s=u.c.a;
 if(u.isP&&HOLD.on&&state=='play'&&!(u.gcs>0))u.str=Math.max(u.str||0,.1);
 u.ft=Math.max(-.02,(u.ft||0)-dt);   /* ダメージの間隔：ボタンを連打しても gap 秒より速くは当たらない */
 if((u.str||0)>0&&u.ammo>.02&&u.fz<=0&&!u.lp&&!u.dash&&!(u.gcs>0)&&!u.cc){
  if(!u.gso){u.gso=1;if(mpHas('gi1'))snd('gigiSpin',u.x,u.z)}   /* 回り始めの1回だけ gi1.mp3(回り続けている間は鳴らさない。止まるとまた次の回り始めで鳴る) */
  u.str-=dt;u.spa=(u.spa||0)+dt*19;u.dir=u.spa;u.sa=u.spa;u.fa=.25;u.rv=1.2;u.lh=0;u.rc=.1;
  u.ammo=Math.max(0,u.ammo-dt/s.ed);u.nf=s.ew;u.spn=.15;
  for(let k=0;k<2&&u.ft<=0;k++){u.ft+=s.gap;gsTick(u,s)}
  gsWhirl(u,s,1,dt)}
 else{u.gso=0;u.str=0;u.spn=Math.max(0,(u.spn||0)-dt);u.nf=(u.nf||0)-dt;if(u.nf<=0)u.ammo=Math.min(3,u.ammo+dt/s.er);gsWhirl(u,s,0,dt)}}
/* 元の位置の目印(青い円＋星)。味方にだけ見える */
function ggMark(x,z,R){const g=new T.Group(),m=(c,o)=>new T.MeshBasicMaterial({color:c,transparent:true,opacity:o,depthWrite:false}),
 f=new T.Mesh(MKF,m(0x2a8cff,.3)),r=new T.Mesh(MKR,m(0xbfe6ff,.9)),st=new T.Mesh(STG,m(0x4ad8ff,.95));
 f.scale.set(R,1,R);r.scale.set(R,1,R);st.scale.set(.7,.2,.7);st.position.y=.05;g.add(f,r,st);g.position.set(x,.06,z);g.userData={r,st};gs.add(g);return g}
function ggClear(u,ex){const g=u.gg;if(g&&g.mk){gs.remove(g.mk);g.mk.traverse(o=>{if(o.isMesh&&o.material)o.material.dispose()})}u.gg=null;if(ex&&!u.rem)u.sup=0}
function gigiSup(u,a,s,aimDist){
 if(u.gg){gigiBack(u,s);return 1}
 const D=aimDist==null?s.rng:Math.max(1,Math.min(s.rng,aimDist)),p=fpt(u.x,u.z,a,D);
 u.gct={x:p.x,z:p.z};u.gcs=s.w;u.str=0;u.dash=null;u.rc=.15;
 snd(u.c.ss,u.x,u.z);VFX.ring(u.x,u.z,.3,1.8,s.w,0x7ab4ff,.9);VFX.ring(p.x,p.z,s.r,.3,s.w,0x7ab4ff,.7);return 1}
function ggGo(u,t,s){const ox=u.x,oz=u.z;
 VFX.ring(ox,oz,.3,2.2,.4,0x7ab4ff,.9);fx(ox,.9,oz,0x7ab4ff,16);
 u.x=t.x;u.z=t.z;u.kn=null;u.dash=null;
 snd('gigiOut',u.x,u.z);VFX.ring(u.x,u.z,.3,s.r,.4,0x7ab4ff,.9);   /* ワープした瞬間 = gi2.mp3 */fx(u.x,.9,u.z,0xcfe8ff,18);
 u.gg={t:s.t,ox,oz,mk:ggMark(ox,oz,s.r)};if(!u.rem)u.sup=100}
function gigiBack(u,s){const g=u.gg,seen=new Set(),hx=u.x,hz=u.z;
 const area=(x,z,r)=>{if(!(r>0))return;VFX.ring(x,z,.3,r,.35,0xffffff,.9);fx(x,.8,z,0x7ab4ff,18);if(HS&&s.d)hsAoe(x,z,r,s.d,u,1);
  for(const e of U){if(!e.alive||e.team==u.team||seen.has(e))continue;const hr=e.c&&e.c.hr!=null?e.c.hr:.4;if(Math.hypot(e.x-x,e.z-z)>r+hr)continue;seen.add(e);dmg(e,s.d,u,1)}};   /* 必殺技のダメージでは必殺技ゲージは溜まらない */
 area(hx,hz,s.rh);area(g.ox,g.oz,s.ro);
 shake=Math.max(shake,.3);u.x=g.ox;u.z=g.oz;u.kn=null;u.dash=null;snd('gigiBack',u.x,u.z);   /* 元の位置へ戻る瞬間 = gi3.mp3 */
 VFX.ring(u.x,u.z,.3,1.8,.3,0x7ab4ff,.9);ggClear(u)}
function ggUpd(u,dt){const s=u.c.s;
 if(u.gcs>0){u.gcs-=dt;u.str=0;if(u.gcs<=0){u.gcs=0;const t=u.gct;u.gct=null;
   if(t&&u.alive&&!(u.fz>0)&&!u.cc&&!u.lp)ggGo(u,t,s);else if(!u.rem)u.sup=0}}   /* 溜め中に凍結などで止められたら失敗(チャージは戻らない) */
 const g=u.gg;if(g){g.t-=dt;const m=g.mk,bl=g.t<.8&&Math.sin(g.t*30)<0;m.visible=!bl&&u.team==P0.team;m.userData.r.material.opacity=.6+.3*Math.sin(tm*10);m.userData.st.rotation.y+=dt*2.2;
  if(g.t<=0){fx(g.ox,.5,g.oz,0x7ab4ff,10);ggClear(u,1)}}}   /* 3秒たったら、もう戻れない(再チャージも消える) */
function near(u,rng){let b=null,bd=rng+3;for(const e of U){if(e.team==u.team||!e.alive||e.cc||!vis(e,u))continue;const d=Math.hypot(e.x-u.x,e.z-u.z);if(d<bd){bd=d;b=e}}return b}
/* near と同じ条件で、パワーボックス(isBox)をのぞいた「本物の敵キャラ」だけ。バトロワの通常攻撃のオートエイムで、近くに敵がいるのにボックスを狙わないために使う */
function nearP(u,rng){let b=null,bd=rng+3;for(const e of U){if(e.isBox||e.team==u.team||!e.alive||e.cc||!vis(e,u))continue;const d=Math.hypot(e.x-u.x,e.z-u.z);if(d<bd){bd=d;b=e}}return b}
/* 通常攻撃のオートエイム：射程内に 金庫(ギガ＝宝箱) / パワーボックス があれば、敵より優先してそっちを狙う(必殺技のオートエイムは今までどおり敵だけ)。
   優先をやめて「敵が先」に戻したい時は AIM_OBJ_FIRST を 0 にする */
const AIM_OBJ_FIRST=1;
function objTgt(u,rng){if(!AIM_OBJ_FIRST)return null;let t=null,bd=1e9;
 if(HS){const S=hsSafeNear(u,rng);if(S){t=S;bd=Math.hypot(S.x-u.x,S.z-u.z)}}
 if(SD&&window.SDM&&!(SDM.state&&SDM.state.over)&&!nearP(u,rng)){const R=SDM.CFG.boxR;for(const e of SDM.boxes()){if(!e.alive)continue;const d=Math.hypot(e.x-u.x,e.z-u.z);if(d-R<rng+.8&&d<bd){bd=d;t=e}}}
 return t}
function autoAim(u,nm){if(nm){const o=objTgt(u,atkRng(u));if(o)return Math.atan2(o.z-u.z,o.x-u.x)}const e=(nm&&SD&&nearP(u,atkRng(u)))||near(u,atkRng(u));return e?Math.atan2(e.z-u.z,e.x-u.x):HS?hsAim(u,u.dir):u.dir}

/* ---------- キャラ固有ギミック ---------- */
const ZN=[],BL=[],BLM=new T.MeshBasicMaterial({color:0xbff6ff,transparent:true}),MAG=[],GMZ=[],MLT=[];
/* ============ ハレ女(id43)：戦場の天気 ============
   ハレ女が試合にいる時だけ有効。天気は 曇り→晴れ→雨→曇り… と3つを一巡して巡り(各wwt秒、同じ天気は続けて来ない)、
   必殺技サンテラス・バーストで快晴(wct秒)になる。快晴の後は曇りから再開。
   晴れ/快晴=威力・速度・射程アップ＋リロード高速化＋光線が太く貫通 / 雨=威力・速度・射程ダウン＋リロード低速化＋光線が細い。
   敵チームのハレ女も同じ天気の影響を受ける(必殺技で天気を変えると相手も強くなる読み合い)。
   マルチ: 状態パックに天気コード+残り時間を載せて全端末でそろえる(mp-game.js)。
   ラウンド切替(koReset)・試合開始(beginBattle)で曇りにリセット。死亡・復活では天気は続く */
const WXSEQ=['cloudy','sunny','rain'],WXNM={cloudy:'曇り',sunny:'晴れ',rain:'雨',clear:'快晴'},WXIC={cloudy:'☁️',sunny:'☀️',rain:'🌧️',clear:'🌻'};
const WX={on:false,cur:'cloudy',prev:'cloudy',t:11,seq:0,blend:1,ui:null,ov:null,lastHud:''};
const wxP=()=>{const c=CH.find(x=>x.id===43);return c?c.a:{wwt:11,wct:6}};
const wxActive=()=>typeof U!=='undefined'&&U.some(u=>u&&u.c&&u.c.id===43&&!u.isBox);
const wxCode=()=>WX.cur==='sunny'?1:WX.cur==='rain'?2:WX.cur==='clear'?3:0;
function wxNextName(){return WX.cur==='clear'?'曇り':WXNM[WXSEQ[(WX.seq+1)%WXSEQ.length]]}
function wxReset(){WX.on=wxActive();WX.seq=0;WX.cur='cloudy';WX.prev='cloudy';WX.blend=1;WX.t=wxP().wwt||11;wxApply();wxHud(true)}
function wxSet(cur,t,quiet){if(WX.cur===cur&&Math.abs(WX.t-t)<.01)return;WX.prev=WX.cur;WX.cur=cur;WX.t=t;WX.blend=0;WX.seq=Math.max(0,WXSEQ.indexOf(cur));
 if(!quiet&&WX.on&&state==='play'&&typeof P0!=='undefined'&&P0)snd(cur==='sunny'||cur==='clear'?'wxSunny':cur==='rain'?'wxRain':'wxCloudy',P0.x,P0.z,.8);
 wxApply();wxHud(true)}
function wxClear(u){if(!WX.on)wxReset();WX.on=true;wxSet('clear',wxP().wct||6,true);
 if(u){const ec=u.team?0xff5a4a:0xffc83a;VFX.ring(u.x,u.z,.3,4.8,.7,ec,.98);VFX.ring(u.x,u.z,.2,3.4,.9,u.team?0xffb08a:0xffe9a8,.85);VFX.ring(u.x,u.z,.45,6.2,.55,ec,.7);VFX.flash(u.x,u.z,u.team?0xff7a4a:0xffd23f,3.6);VFX.burst(u.x,1.1,u.z,ec,34);VFX.sparks(u.x,1.1,u.z,u.team?0xffb08a:0xffe9a8,22,9,7,.07);fx(u.x,1.2,u.z,u.team?0xff8a5a:0xffd23f,40)}}
function wxSync(code,remain){const cur=['cloudy','sunny','rain','clear'][code|0]||'cloudy';WX.on=true;
 if(WX.cur!==cur){WX.prev=WX.cur;WX.cur=cur;WX.blend=0;WX.seq=Math.max(0,WXSEQ.indexOf(cur));wxApply();wxHud(true)}
 if(remain!=null&&Math.abs(WX.t-remain)>1.2)WX.t=Math.max(.1,remain)}
function wxUpd(dt){if(!WX.on){if(state==='play'&&wxActive())wxReset();else return}
 WX.t-=dt;WX.blend=Math.min(1,WX.blend+dt/1.4);
 if(WX.t<=0){if(WX.cur==='clear'){WX.seq=0;wxSet('cloudy',wxP().wwt||11)}else{WX.seq=(WX.seq+1)%WXSEQ.length;wxSet(WXSEQ[WX.seq],wxP().wwt||11)}}
 wxApply();wxHud();
 if(typeof P0!=='undefined'&&P0&&state==='play')VFX.wxAmb(WX.cur,P0.x,P0.z,dt)}
/* 天気ごとの空の色・光の強さ。テーマ色を少しだけ天気側へ寄せる(マップの色は壊さない) */
const WXSKY={cloudy:{bg:0x8a90a8,k:.22,dl:.92},sunny:{bg:0xffe9a8,k:.3,dl:1.22},rain:{bg:0x4a5a78,k:.34,dl:.72},clear:{bg:0xfff3b0,k:.42,dl:1.38}};
let wxBaseBg=null,wxBaseDl=1.2;
const wxMine=()=>typeof P0!=='undefined'&&P0&&P0.c&&P0.c.id===43;   /* マイカハレ(id43)を使っている本人か。マルチでも各端末の自分のキャラ(P0)で判定する */
function wxApply(){if(wxBaseBg==null){wxBaseBg=gs.background.getHex();wxBaseDl=dl.intensity}
 /* 雨・曇りで画面を暗くする効果(空色・光・画面の覆い)はマイカハレ使用者だけ。他のキャラの画面は暗くならない(雨粒などの演出は全員そのまま) */
 const mine=wxMine(),eff=st=>{const w=WXSKY[st]||WXSKY.cloudy;return mine||st==='sunny'||st==='clear'?w:{bg:wxBaseBg,k:0,dl:1}};
 const a=eff(WX.prev),b=eff(WX.cur),t=WX.on?WX.blend:0;
 const ca=new T.Color(wxBaseBg),cb=new T.Color(a.bg),cc=new T.Color(b.bg);
 const mix=cb.lerp(cc,t),k=(a.k+(b.k-a.k)*t)*(WX.on?1:0);
 gs.background.copy(ca.lerp(mix,k));if(gs.fog)gs.fog.color.copy(gs.background);
 dl.intensity=wxBaseDl*(WX.on?(a.dl+(b.dl-a.dl)*t):1);
 if(WX.ov){const o=WX.ov;const darkOff=!mine&&(WX.cur==='rain'||WX.cur==='cloudy');o.style.transition=darkOff?'none':'';o.style.opacity=WX.on?1:0;   /* 非本人への暗転は遷移の残りも出さない(デュエル交代直後) */
  o.style.background=!mine&&(WX.cur==='rain'||WX.cur==='cloudy')?'transparent':WX.cur==='rain'?'linear-gradient(180deg,rgba(60,80,125,.30),rgba(60,80,125,.10) 55%,transparent)':WX.cur==='cloudy'?'linear-gradient(180deg,rgba(140,150,170,.14),transparent 55%)':WX.cur==='clear'?'radial-gradient(ellipse 90% 55% at 50% -10%,rgba(255,220,110,.34),rgba(255,200,80,.10) 55%,transparent 75%)':'radial-gradient(ellipse 90% 55% at 50% -10%,rgba(255,224,130,.24),transparent 70%)'}}
/* 試合外では天気チップ・天気演出を確実に消す(ホームに戻ってもタイマーが残らないように) */
function wxOff(){WX.on=false;if(WX.ui)WX.ui.style.display='none';if(WX.ov){WX.ov.style.opacity=0;WX.ov.style.display='none'}try{wxApply()}catch(e){}}
/* 画面端の天気表示(アイコン+名前+次の天気+残りゲージ)。画面中央には出さない。
   タイマーはハレ女を使っている本人にだけ見せる(天気演出は全員に見える) */
function wxHud(force){if(!WX.ui){const app=document.querySelector('#app')||document.body;if(!app)return;
  const ov=document.createElement('div');ov.id='wxov';ov.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:3;opacity:0;transition:opacity 1.2s,background 1.2s';app.append(ov);WX.ov=ov;
  const d=document.createElement('div');d.id='wxhud';
  d.style.cssText='position:absolute;top:64px;left:8px;z-index:6;pointer-events:none;background:rgba(20,16,40,.62);border:1.5px solid rgba(255,210,90,.55);border-radius:12px;padding:4px 10px 6px;color:#fff;font:700 13px system-ui,sans-serif;text-align:center;min-width:86px;display:none';
  d.innerHTML='<div id="wxnm"></div><div style="height:5px;background:#fff3;border-radius:3px;margin-top:3px;overflow:hidden"><div id="wxbar" style="height:100%;background:linear-gradient(90deg,#ffd23f,#ff9a2e);border-radius:3px"></div></div><div id="wxnx" style="font-size:10px;opacity:.85;margin-top:2px"></div>';
  app.append(d);WX.ui=d;WX.nm=d.querySelector('#wxnm');WX.bar=d.querySelector('#wxbar');WX.nx=d.querySelector('#wxnx')}
 const show=WX.on&&state==='play'&&typeof P0!=='undefined'&&P0&&P0.c&&P0.c.id===43;WX.ui.style.display=show?'block':'none';if(WX.ov)WX.ov.style.display=WX.on&&state==='play'?'block':'none';if(!show)return;
 const total=WX.cur==='clear'?(wxP().wct||6):(wxP().wwt||11),frac=Math.max(0,Math.min(1,WX.t/total));
 const key=WX.cur+'|'+Math.ceil(WX.t);if(force||key!==WX.lastHud){WX.lastHud=key;
  WX.nm.textContent=WXIC[WX.cur]+' '+WXNM[WX.cur]+' '+Math.ceil(WX.t)+'秒';
  WX.nx.textContent='次は'+wxNextName()}
 WX.bar.style.width=(frac*100).toFixed(1)+'%'}
/* 天気で変わる通常攻撃の性能(atkSpec から使う)。エイム表示もこの spec を読むので太さが追従する */
function wxSpec(a){const cur=WX.on?WX.cur:'cloudy';
 if(cur==='sunny')return{...a,d:a.wsd||900,rng:a.wsrng||9.5,wxrl:a.wsrl||1.35,size:.3,hr:.42,pierce:1,wxst:cur,aw:.85};
 if(cur==='clear')return{...a,d:a.wcd||980,rng:a.wcrng||10,wxrl:a.wcrl||1.2,size:.34,hr:.48,pierce:1,wxst:cur,aw:1.0};
 if(cur==='rain')return{...a,d:a.wrd||620,rng:a.wrrng||7.5,wxrl:a.wrrl||1.9,size:.19,hr:.27,pierce:0,wxst:cur,aw:.42};
 return{...a,wxrl:null,wxst:cur,aw:.6}}
/* 天気で変わるリロード時間(秒)。曇りは通常の rl */
const wxRl=u=>{if(!u.c||u.c.id!==43||!WX.on)return u.c.rl;const a=u.c.a;
 return WX.cur==='sunny'?(a.wsrl||1.35):WX.cur==='clear'?(a.wcrl||1.2):WX.cur==='rain'?(a.wrrl||1.9):u.c.rl};
const wxSpd=u=>{if(!WX.on||!u.c||u.c.id!==43)return 1;const a=u.c.a;
 return WX.cur==='sunny'?1+(a.wsp||.12):WX.cur==='clear'?1+(a.wcp||.2):WX.cur==='rain'?1+(a.wrp==null?-.06:a.wrp):1};

const SPK=1.15,   /* 移動速度：キャラの sp は「マス/秒」(キャラ詳細・バランスツールと同じ数字)。ゲーム内の速さにするときだけ SPK 倍する */
 spd=u=>(u.rye?.55:1)*(u.stg>=1&&u.c.stg?u.c.stg.sp:u.c.sp)*SPK*(u.tf?u.c.tf.spd:1)*(u.sl>0?.55:1)*(u.spn>0&&u.c.a.sb?1+u.c.a.sb:1)*(u.bf&&u.bf.k=='blaze'?1.55:1)*(u.c.id===10&&ZN.some(q=>q.k=='ants'&&q.o.team===u.team&&Math.hypot(q.x-u.x,q.z-u.z)<q.r)?1.25:1)*(u.c.bs&&inBush(u.x,u.z)?u.c.bs:1)*(u.windT>0?1+(u.windS||.3):1)*(u.phaseT>0?1.3:1)*wxSpd(u)*(u.c.a.skv||1);   /* 村野さやか: 滑走の最高速度は少し速い */   /* ツムジの風 / ハレ女は天気で速度が変わる */
const useSup=(u,d)=>{const s=u.c.s;if(s.tf&&u.tf)return 0;if(s.rev)return U.some(a=>a.team==u.team&&a!=u&&(a.alive?a.hp<a.mx*.45&&Math.hypot(a.x-u.x,a.z-u.z)<s.r:1));return d<(s.air||s.rng)};
function burn(e,o){if(e.isBox||e.rem||e.rsh>0)return;e.bn=2;e.bo=o}
function fpt(x,z,a,d){let px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;for(let i=0;i<80&&d>0&&(hit(px,pz,.4)||px<.45||pz<.45||px>W-.45||pz>H-.45);i++){d=Math.max(0,d-.2);px=x+Math.cos(a)*d;pz=z+Math.sin(a)*d}return{x:Math.max(.45,Math.min(W-.45,px)),z:Math.max(.45,Math.min(H-.45,pz))}}   /* 壁の中・場外には置けない(端から最大射程を狙っても戻し切る。エイム表示も同じ fpt なので表示と一致) */
function tgt(u,a,rng){let bd=1e9,d=rng*.8;for(const e of U){if(e.team==u.team||!e.alive||!vis(e,u))continue;const dx=e.x-u.x,dz=e.z-u.z,l=Math.hypot(dx,dz);if(l>rng+1.5)continue;let df=Math.atan2(dz,dx)-a;df=Math.abs(Math.atan2(Math.sin(df),Math.cos(df)));if(df<.45&&l<bd){bd=l;d=Math.min(l,rng)}}return fpt(u.x,u.z,a,d)}
function bolt(p,q){VFX.bolt(p,q)}
function chain(u,a,s){let c=null,bs=1e9;for(const e of U){if(e.team==u.team||!e.alive||e.lp||!vis(e,u))continue;const dx=e.x-u.x,dz=e.z-u.z,dd=Math.hypot(dx,dz);if(dd>s.rng)continue;let df=Math.atan2(dz,dx)-a;df=Math.abs(Math.atan2(Math.sin(df),Math.cos(df)));const sc=dd+df*5;if(sc<bs){bs=sc;c=e}}
 if(!c)return 0;const seen=new Set([c]);let p={x:u.x,z:u.z},e=c,dm=s.d;snd(u.c.ss,u.x,u.z);
 for(let i=0;i<s.chain&&e;i++){bolt(p,e);VFX.zapHit(e.x,e.z);dmg(e,dm,u);if(e.alive&&!e.rem){e.fz=Math.max(e.fz,.4);e.q=[]}dm*=.85;seen.add(e);p=e;let n=null,nd=s.hop;for(const f of U){if(f.team==u.team||!f.alive||f.lp||seen.has(f))continue;const dd=Math.hypot(f.x-e.x,f.z-e.z);if(dd<nd){nd=dd;n=f}}e=n}
 shake=Math.max(shake,.2);return 1}
let OID=0;
/* 燃料(オイル)の水たまりの絵。丸い円ではなく、ふちがゆらいだ不定形で、青黒くてつやがある(canvasで描いて使い回す)。
   重ねて撒くので、1個ずつの模様は控えめ(輪っかの重なりに見えないように)。
   kind: base=本体 / gloss=てかり(一部の水たまりだけ) / sheen=虹色のぎらつき(加算) / glow=狙いが当たる時の光(加算) */
const OILT={};let OILG=null;
function oilTex(v,kind){const key=kind+v;if(OILT[key])return OILT[key];
 const S=256,C=S/2,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d');
 const ph=[v*1.7+.3,v*2.9+1.1,v*4.1+2.2],rad=a=>.8+.07*Math.sin(a*2+ph[0])+.05*Math.sin(a*3+ph[1])+.035*Math.sin(a*5+ph[2]);
 const blob=k=>{x.beginPath();for(let i=0;i<=56;i++){const a=i/56*Math.PI*2,r=rad(a)*C*k,px=C+Math.cos(a)*r,py=C+Math.sin(a)*r;i?x.lineTo(px,py):x.moveTo(px,py)}x.closePath()};
 /* ふちをぼかして描く: 図形を画面の外に置き、影(shadowBlur)だけをこちらへずらして写す */
 const soft=(col,blur,k,op)=>{x.save();x.globalCompositeOperation=op||'source-over';x.shadowColor=col;x.shadowBlur=blur;x.shadowOffsetX=S*2;x.translate(-S*2,0);blob(k);x.fillStyle='#000';x.fill();x.restore()};
 if(kind=='base'){
  soft('rgba(7,20,58,.93)',18,.96);
  x.globalCompositeOperation='source-atop';
  const g=x.createRadialGradient(C*.85,C*.78,C*.04,C,C,C*.9);g.addColorStop(0,'rgba(48,110,215,.32)');g.addColorStop(.6,'rgba(24,64,150,.14)');g.addColorStop(1,'rgba(10,30,90,0)');x.fillStyle=g;x.fillRect(0,0,S,S)}
 else if(kind=='gloss'){x.save();blob(.9);x.clip();x.lineCap='round';
  x.strokeStyle='rgba(205,232,255,.55)';x.lineWidth=6;x.beginPath();x.arc(C,C,C*.56,Math.PI*1.08,Math.PI*1.4);x.stroke();
  x.lineWidth=3.5;x.beginPath();x.arc(C,C,C*.4,Math.PI*1.16,Math.PI*1.3);x.stroke();
  const g=x.createRadialGradient(C*.7,C*.62,0,C*.7,C*.62,C*.2);g.addColorStop(0,'rgba(255,255,255,.7)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,S,S);x.restore()}
 else if(kind=='sheen'){x.save();blob(.9);x.clip();x.lineCap='round';
  for(const[b,col,a0,len]of[[.34,'rgba(70,200,255,.28)',1.1,2.4],[.56,'rgba(140,100,255,.26)',3.4,2.2],[.7,'rgba(60,240,200,.2)',.2,2.4]]){x.strokeStyle=col;x.lineWidth=C*.2;x.beginPath();x.arc(C+Math.sin(v+b*9)*C*.06,C,C*b,a0+v*.5,a0+v*.5+len);x.stroke()}
  x.restore()}
 else soft('rgba(110,200,255,.55)',20,.95);   /* glow: 全体がうっすら青白く光る */
 const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;return OILT[key]=t}
function mkZone(o){const m=new T.Group(),F=(g,c,op,add)=>{const x=new T.Mesh(g,new T.MeshBasicMaterial({color:c,transparent:true,opacity:op,depthWrite:false,side:2,blending:add?T.AdditiveBlending:T.NormalBlending}));x.rotation.x=-Math.PI/2;return x};
 if(o.k=='bh'||o.k=='storm'){}else if(o.k=='hole'){const d=F(new T.CircleGeometry(o.r,40),0x14002a,.8),r1=F(new T.RingGeometry(o.r*.88,o.r,48),0xb46bff,.95,1),r2=F(new T.RingGeometry(o.r*.3,o.r*.55,6),0xe0a0ff,.8,1);d.position.y=.03;r1.position.y=.05;r2.position.y=.06;m.add(d,r1,r2);o.sp=r2}
 else if(o.k=='oil'){
   /* 燃料 = 青黒くてつやのあるオイルの水たまり。本体 + うっすら虹色のぎらつき(+ 一部だけてかり) */
   if(!OILG){OILG=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);SHARED_GEOMETRIES.add(OILG)}
   const v=((o.gid||0)+(o.vi||0))%3,sz=o.r*2.8,P=(kind,add,ro,y)=>{const x=new T.Mesh(OILG,new T.MeshBasicMaterial({map:oilTex(v,kind),transparent:true,depthWrite:false,opacity:0,blending:add?T.AdditiveBlending:T.NormalBlending}));x.scale.set(sz,1,sz);x.position.y=y;x.renderOrder=ro;x.rotation.y=(v-1)*.45+(o.vi||0)*.35;return x};
   const bs=P('base',0,10,.03),sh=P('sheen',1,11,.04);m.add(bs,sh);o.mat=bs.material;o.sh=sh.material;
   if((o.vi||0)%3==1){const gs2=P('gloss',0,12,.045);m.add(gs2);o.gm=gs2.material}}   /* てかりは6個のうち2個だけ(全部につけると輪っかが重なって見える) */
 else if(o.k=='fire'){const d=F(new T.CircleGeometry(o.r,18),0xff6a1a,.6,1),c=F(new T.CircleGeometry(o.r*.5,14),0xffd23f,.7,1);d.position.y=.04;c.position.y=.05;m.add(d,c);o.mat=d.material;o.mat2=c.material}
 else if(o.k=='ice'||o.k=='ants'){const c=o.k=='ice'?0x79eaff:0x8acb5a,d=F(new T.CircleGeometry(o.r,32),c,.28,1),r=F(new T.RingGeometry(o.r*.88,o.r,32),c,.72,1);d.position.y=.035;r.position.y=.05;m.add(d,r);o.mat=d.material;o.mat2=r.material;if(o.k=='ice'){const r3=F(new T.RingGeometry(o.r*.45,o.r*.5,6),0xffffff,.45,1);r3.position.y=.045;m.add(r3);o.sp=r3}}
 else if(o.k=='pbomb'){const b=new T.Mesh(SP,mat(0x2a2a38,0,.5));b.scale.setScalar(.24);b.position.y=.24;const l=new T.Mesh(SP,new T.MeshBasicMaterial({color:0xff3b3b}));l.scale.setScalar(.1);l.position.y=.5;const d=F(new T.CircleGeometry(o.R,32),0xff4a3a,.22,1),r=F(new T.RingGeometry(o.R*.93,o.R,40),0xffd0c0,.8,1);d.position.y=.04;r.position.y=.05;m.add(b,l,d,r);o.led=l;o.ring=r}
 else if(o.k=='mine'){const b=new T.Mesh(CY,mat(0x444455,0,.5));b.scale.set(.36,.14,.36);b.position.y=.08;const l=new T.Mesh(SP,new T.MeshBasicMaterial({color:0xff3b3b}));l.scale.setScalar(.12);l.position.y=.2;const r=F(new T.RingGeometry(.9,1,24),0xff6a3a,.35,1);r.position.y=.03;m.add(b,l,r);o.led=l}
 else{const b=new T.Mesh(CY,mat(0x555566,0,.5));b.scale.set(.5,.3,.5);b.position.y=.15;const h=new T.Mesh(BX,mat(0xd0a020,.2,.5));h.scale.set(.5,.35,.5);h.position.y=.45;const br=new T.Group(),g=new T.Mesh(BX,mat(0x333344,0,.5));g.scale.set(.14,.14,.8);g.position.z=.45;br.add(g);br.position.y=.5;const r=F(new T.RingGeometry(.55,.7,20),o.o.team?0xff4a4a:0x37a3ff,.9);r.position.y=.03;m.add(b,h,br,r);o.br=br}
 m.position.set(o.x,0,o.z);gs.add(m);o.m=m;ZN.push(o);VFX.zInit(o);return o}
function sayaCapClear(u){for(const e of U)if(e.sayaCap===u)e.sayaCap=null}   /* さやかがやられた/ラウンドが替わったら巻き込みを解く */
function LP(u,dt){const l=u.lp;l.t+=dt;VFX.leapTick(u,l,dt);const k=Math.min(1,l.t/l.T);const q=k*k*(3-2*k);   /* ゆっくり浮かび、空中でいちばん速く、着地はふわっと減速(以前は最初が最速で瞬間移動に見えた) */u.x=l.sx+(l.ex-l.sx)*q;u.z=l.sz+(l.ez-l.sz)*q;u.mvg=0;
 if(l.s.skSup){const cr=l.s.cr||1.9,spins=l.s.spins||3;
  for(const e of U){if(e.team===u.team||!e.alive||e.isBox||e.sow||e.lp||e.cc||e.sayaCap)continue;
   if(Math.hypot(e.x-u.x,e.z-u.z)<cr){e.sayaCap=u;e.kn=null;e.dash=null;e.q=[];if(e.iv)e.iv={x:0,z:0};l.cap.push(e);
    if(u.team===P0.team||vis(e,P0))fx(e.x,1,e.z,0x9ad8ff,10)}}   /* 巻き込む: 近づいた敵を捕まえて一緒に連れていく */
  const rot=k*spins*Math.PI*2;
  l.cap=l.cap.filter(e=>e.alive&&e.sayaCap===u);
  l.cap.forEach((e,i)=>{const a=rot+i*2.4;e.x=u.x+Math.cos(a)*1.05;e.z=u.z+Math.sin(a)*1.05;e.mvg=0;if(e.iv)e.iv={x:0,z:0}});
  while(l.spin<spins&&k>=(l.spin+1)/(spins+1)){l.spin++;snd('sayaSpin',u.x,u.z);
   if(u.team===P0.team||vis(u,P0))VFX.sayaSpinFx(u,dt);
   for(const e of l.cap)if(e.alive){dmg(e,l.s.spinD||260,u,1);if(u.team===P0.team||vis(e,P0))fx(e.x,1.1,e.z,0xbff6ff,12)}}   /* 回るたびに連続ダメージ */
 }if(!l.s.piper)u.dir=Math.atan2(l.ez-l.sz,l.ex-l.sx);if(k>=1){u.lp=null;if(l.s.piper){fx(u.x,.3,u.z,0xffffff,10);return}if(l.s.selfLaunch)VFX.cnLandFx(u);if(l.s.skSup){snd('sayaLand',u.x,u.z);if(u.team===P0.team||vis(u,P0))VFX.sayaLandFx(u);
   for(const e of(l.cap||[])){if(e.sayaCap===u)e.sayaCap=null;if(e.alive){const p=chrFree(e.x,e.z);e.x=p.x;e.z=p.z}}l.cap=[]}   /* 着地で巻き込んだ敵を放す(壁・水の中に残さない)。直後のnovaで着地ダメージ */if(l.s.brk&&!u.rem)brk(u.x,u.z,l.s.brk,u);   /* 壁を壊すのは持ち主の端末だけ。マルチの分身(rem)の着地で壊すと、位置ずれで余分な壁まで壊れて全員に広がる(壊れた壁は持ち主から知らされる) */nova(u,{r:l.s.r,d:l.s.d,h:0,kb:l.s.kb||2.2,slam:1,nc:l.s.surge?1:0,skSup:l.s.skSup});if(l.s.surge&&!u.rem&&u.alive)surgeUp(u)}}
/* ---------- セイリュウ：変身（ノヴァチェンジ） ----------
   ・必殺技＝ダッシュ(480ダメージ)→アルティメットフォームに変身(7秒)
   ・変身中：移動速度+25%／通常攻撃が剣(扇形130°・1760ダメージ)に変化／与えたダメージの30%を回復
   ・変身後モデルは converter.html のスロット「セイリュウ（変身後）」で登録(GOD['12t'])。未登録なら透明のまま */
/* ---------- セイリュウ：爪痕エフェクト（星竜が爪で引っ掻く） ----------
   先細りの弧を4本、横にさっと描く(描画範囲を伸ばして「引っ掻く動き」にする)。白い芯＋金色の光。当たった敵にも3本の爪痕を残す */
const CLW=[];
function clawGeo(R,w,a0,a1,N){const P=[],I=[];for(let i=0;i<=N;i++){const t=i/N,a=a0+(a1-a0)*t,wd=w*Math.pow(Math.sin(Math.PI*Math.pow(Math.min(.999,Math.max(.001,t)),.7)),.8),ro=R+wd/2,ri=R-wd/2;P.push(Math.sin(a)*ri,0,Math.cos(a)*ri,Math.sin(a)*ro,0,Math.cos(a)*ro);if(i){const k=(i-1)*2;I.push(k,k+1,k+2,k+1,k+3,k+2)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setIndex(I);return g}
function clawFx(x,y,z,rotY,tilt,defs,sw,fu){const g=new T.Group(),ti=new T.Group(),mo={transparent:true,depthWrite:false,side:2,blending:T.AdditiveBlending},cm=new T.MeshBasicMaterial({color:0xffffff,...mo}),gm=new T.MeshBasicMaterial({color:0xffc94a,...mo}),parts=[];
 g.position.set(x,y,z);g.rotation.y=rotY;ti.rotation.z=tilt;g.add(ti);
 defs.forEach(([R,w,a0,a1,dz])=>{const N=16,core=new T.Mesh(clawGeo(R,w,a0,a1,N),cm),glow=new T.Mesh(clawGeo(R,w*2.6,a0,a1,N),gm);[core,glow].forEach(m=>{m.position.z=dz||0;m.renderOrder=15;m.geometry.setDrawRange(0,0);ti.add(m)});parts.push({core,glow,N})});
 gs.add(g);CLW.push({g,parts,cm,gm,t:0,sw,fu})}
function clawSwing(u,ang,reach,half){const f=u._cf=!u._cf,defs=[.5,.68,.84,1].map((k,i)=>{const sp=half*(.97-.07*i),R0=(reach-.27)*k;return f?[R0,.2,-sp,sp,0]:[R0,.2,sp,-sp,0]});
 clawFx(u.x,.95,u.z,Math.PI/2-ang,f?.38:-.38,defs,.13,u)}
function clawMark(e,a){clawFx(e.x,1,e.z,Math.PI/2-a+.55,0,[-1,0,1].map(k=>[1.7,.13,-.3,.3,-1.7+k*.3]),.08,null)}
/* ---------- セイリュウ：剣の当たり判定を白い半透明で自動表示（実際の判定＝扇形(射程reach・角度arc)＋足元の円0.9） ---------- */
const SZN=[],SZC=new T.CircleGeometry(.9,24).rotateX(-Math.PI/2);
function swordZone(u,ang,reach,half){const mt=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.38,depthWrite:false,side:2}),f=new T.Mesh(fanGeo(half*2),mt),c=new T.Mesh(SZC,mt);
 f.position.set(u.x,.06,u.z);f.rotation.y=Math.PI/2-ang;f.scale.set(reach,1,reach);c.position.set(u.x,.06,u.z);f.renderOrder=c.renderOrder=3;gs.add(f,c);SZN.push({f,c,mt,u,t:0})}
function swordZoneUpd(dt){for(let i=SZN.length-1;i>=0;i--){const s=SZN[i];s.t+=dt;if(s.u&&s.u.alive){s.f.position.set(s.u.x,.06,s.u.z);s.c.position.set(s.u.x,.06,s.u.z)}
 const k=s.t<.12?1:Math.max(0,1-(s.t-.12)/.22);s.mt.opacity=.38*k;if(k<=0){gs.remove(s.f,s.c);s.mt.dispose();SZN.splice(i,1)}}}
function clawUpd(dt){swordZoneUpd(dt);for(let i=CLW.length-1;i>=0;i--){const c=CLW[i];c.t+=dt;
 c.parts.forEach((p,k)=>{const q=Math.min(1,Math.max(0,(c.t-k*.016)/c.sw)),n=Math.ceil(q*p.N)*6;p.core.geometry.setDrawRange(0,n);p.glow.geometry.setDrawRange(0,n)});
 const f=c.t<c.sw+.05?1:Math.max(0,1-(c.t-c.sw-.05)/.2);c.cm.opacity=f;c.gm.opacity=f*.55;
 if(c.fu&&c.fu.alive)c.g.position.set(c.fu.x,c.g.position.y,c.fu.z);
 if(f<=0){gs.remove(c.g);c.parts.forEach(p=>{p.core.geometry.dispose();p.glow.geometry.dispose()});c.cm.dispose();c.gm.dispose();CLW.splice(i,1)}}}
function setForm(u,f){const r=u.root,rs=r.rigs||(r.rigs=[r.rig||null,null]);
 if(f&&!rs[1]){const id=u.c.tf.form;if(GOD[id]){try{rs[1]=GO.build(u.body,id)}catch(e){console.error(e)}}}
 if(f&&!rs[1])return;
 if(rs[0]&&rs[0].grp)rs[0].grp.visible=!f;if(rs[1]&&rs[1].grp)rs[1].grp.visible=!!f;
 r.rig=f?rs[1]:rs[0];if(r.rig)r.rig.t=0;u.opa=null;u.body.position.set(0,0,0);u.body.rotation.z=0}
function tfStart(u){if(!u.alive)return;u.tf={t:u.c.tf.t};setForm(u,1);snd('novaForm',u.x,u.z);VFX.tfStart(u);if(u.isP)shake=Math.max(shake,.45)}
function tfEnd(u,quiet){u.tf=null;setForm(u,0);if(!quiet){snd('novaEnd',u.x,u.z);VFX.tfEnd(u)}}
function sword(u,ang){const K=u.c.tf,reach=K.reach,half=K.arc*Math.PI/360;
 snd('sword',u.x,u.z);VFX.slash(u,ang,reach,half);
 swordZone(u,ang,reach,half);clawSwing(u,ang,reach,half);
 u.q.push({t:.09,f:()=>{if(!u.alive)return;let n=0;
  for(const e of U){if(!e.alive||e.team==u.team||e.lp)continue;const dx=e.x-u.x,dz=e.z-u.z,d=Math.hypot(dx,dz),hr=e.c.hr!=null?e.c.hr:.4;if(d>reach+hr)continue;
   if(d>.9){let da=Math.atan2(dz,dx)-ang;da=Math.atan2(Math.sin(da),Math.cos(da));if(Math.abs(da)>half+Math.asin(Math.min(1,hr/d)))continue}
   const dealt=e.rem?K.d:Math.max(0,Math.min(K.d,e.hp));dmg(e,K.d,u,0,1);n++;snd('swordHit',e.x,e.z);VFX.slashHit(e,ang);clawMark(e,ang);
   if(!u.rem&&dealt>0){const h0=u.hp;u.hp=Math.min(u.mx,u.hp+dealt*K.heal);const g=u.hp-h0;if(g>0){u.stt.hl+=g;if(u.team==P0.team)hnum(u,Math.round(g));heal(u)}}}
  if(HS)hsSword(u,ang,reach,half,K.d);
if(n&&u.isP)shake=Math.max(shake,.28)}})}
/* ============ 新キャラ3体(クロノア/ヴェネラ/アンカー)の仕組み ============
   クロノア：∞の字にカーブする2発が途中で交差し、到達点で合流する通常攻撃(chrFire)。必殺技は時間エリアを置いてから戻る2段階(rewGo)。
     エリアは設置中だけ敵にも見え、8秒で消えるとゲージも消費される。
   ヴェネラ：毒スタック(e.psn、最大5・4.5秒で消える)。毒は0.5秒ごとに継続ダメージ。必殺技で一斉起爆(detGo)。
   アンカー：通常フックはダメージだけ(引っ張らない)。壁に当たれば自分が引き寄せられる(hookWall)。引っ張りは必殺技だけ。
     必殺技は扇状のフックで全員を引き寄せ、着地で叩きつける(pullUpd)。引っ張り中だけワイヤーが見える。 */
const PULLS=[];   /* 引っ張り中の記録 {o:引く側,e:引かれる敵(壁移動はnull),pt:壁の点,sup:必殺技か,t:経過} */
function ncClear(u){sayaCapClear(u);u.sayaCap=null;u.psn=0;u.psnT=0;u.swpT=0;u.swpO=null;u.phaseT=0;u.magT=0;u.magS=0;u.magO=null;u.windT=0;u.windS=0;cresClear(u);   /* セレーネ：やられた/ラウンドが替わったら回る刃も広がりも消す(残すと復活した瞬間に刃が回り続ける) */chrClear(u);   /* フローリアの進化(u.evo)は試合中ずっと続くのでここでは消さない */if(u.dash&&u.dash.hk)u.dash=null;
 for(let i=PULLS.length-1;i>=0;i--)if(PULLS[i].o===u||PULLS[i].e===u)PULLS.splice(i,1)}   /* 死亡・ラウンド切替・試合終了の後片付け */
/* ---- クロノア ---- */
/* ∞カーブの軌道(参考画像の形): 自分の両側から出た2発が途中で交差し、到達点で合流する。
   t=0..1、前方=D*t、横ずれ=sd*(0.38*(1-t)^2 + amp*sin(2πt))。t=0で両側、t≒0.5で交差、t=1で到達点に収束。
   弾もエイム表示も chrCurve の同じ点列を使うので、表示と実際の軌道が一致する。
   弾は弧長で等速に進む(chrBulMove)ので、途中で不自然に加速・減速・横滑りしない */
const chrAimD=(s,r)=>2.4+(s.rng-2.4)*Math.max(0,Math.min(1,r));   /* エイムの引き量0〜1 → 到達点までの距離 */
function chrCurve(ox,oz,ang,sd,D){
 const N=144,amp=Math.min(1.35,Math.max(.5,D*.17)),ca=Math.cos(ang),sa=Math.sin(ang),pts=[],lens=[0];
 for(let i=0;i<=N;i++){const t=i/N,lat=sd*(.38*(1-t)*(1-t)+amp*Math.sin(2*Math.PI*t)),f=D*t;
  pts.push([ox+ca*f-sa*lat,oz+sa*f+ca*lat]);
  if(i)lens.push(lens[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]))}
 return{pts,lens,total:lens[N],D,ox,oz,ang,sd,amp,N}}
/* 弧長distの位置と接線方向。位置も接線も解析式で計算する(点列の線形補間だと
   接線が区間ごとに折れて、弾の向きと尾がカクカク・垂直に曲がって見えるため)。
   弧長→t の変換だけ細かい表(144分割)で補間し、位置は式そのもので出すので滑らか */
function chrAt(cv,dist){
 const{lens,total,D,ox,oz,ang,sd,amp,N}=cv,d=Math.max(0,Math.min(total,dist));
 let lo=0,hi=lens.length-1;while(lo<hi-1){const mid=(lo+hi)>>1;if(lens[mid]<=d)lo=mid;else hi=mid}
 const seg=(lens[hi]-lens[lo])||1,t=(lo+(d-lens[lo])/seg)/N;
 const ca=Math.cos(ang),sa=Math.sin(ang),f=D*t;
 const lat=sd*(.38*(1-t)*(1-t)+amp*Math.sin(2*Math.PI*t));
 const dlat=sd*(-.76*(1-t)+amp*2*Math.PI*Math.cos(2*Math.PI*t));   /* d(lat)/dt */
 let tx=ca*D-sa*dlat,tz=sa*D+ca*dlat;const L=Math.hypot(tx,tz)||1;tx/=L;tz/=L;
 return{x:ox+ca*f-sa*lat,z:oz+sa*f+ca*lat,tx,tz}}
function chrFire(u,s,ang,aimDist){snd(u.c.sf,u.x,u.z);VFX.chrCast(u,ang);
 const D=Math.max(2.4,Math.min(s.rng,aimDist==null?s.rng:aimDist)),grp=new Set(),xg={h:{}};
 [-1,1].forEach(sd=>{const cv=chrCurve(u.x,u.z,ang,sd,D),p0=cv.pts[0];
  bul(u,s,ang,p0[0],p0[1],grp);
  const b=B[B.length-1];b.xg=xg;b.xs=sd;b.xc=cv;b.xd=0;b.l=cv.total;b.s0=cv.total;
  const q=chrAt(cv,0);b.vx=q.tx*s.v;b.vz=q.tz*s.v});u.rc=.12}
/* カーブ弾の移動: 弧長を弾速で進め、位置は軌道上の点。速度ベクトルは接線方向(VFXと向き用) */
function chrBulMove(b,dt){const s=b.o.c.a;
 b.xd=Math.min(b.xc.total,(b.xd||0)+s.v*dt);
 const q=chrAt(b.xc,b.xd);b.x=q.x;b.z=q.z;b.vx=q.tx*s.v;b.vz=q.tz*s.v;
 b.m.rotation.y=Math.PI/2-Math.atan2(b.vz,b.vx)}
/* 2発とも同じ敵に当たったら合流命中として特別な演出(ダメージは2発ぶんのまま) */
function chrHit(b,e){snd('chrHit',e.x,e.z);const g=b.xg;if(!g||e.isBox)return;
 const k=U.indexOf(e),prev=g.h[k];g.h[k]={sd:b.xs,t:tm};
 if(prev&&prev.sd!==b.xs&&tm-prev.t<.16){snd('chrCross',e.x,e.z);VFX.chrCrossFx(e,b.o);if(b.o&&b.o.isP)shake=Math.max(shake,.22)}}
/* エイム表示: 画像のような∞の字の2本カーブ(白い芯＋色の下地)。到達点まで途切れず描き、端は細く丸く。
   壁に当たる場合はその手前で綺麗に止める。到達点には金の輪 */
const CHRAIM={g:null,seg:144};
function chrAimMk(){const seg=CHRAIM.seg,g=new T.Group(),meshes=[],caps=[];
 for(let c=0;c<2;c++)for(let layer=0;layer<2;layer++){
  const geo=new T.BufferGeometry(),pos=new Float32Array((seg+1)*2*3),ix=[];
  for(let i=0;i<seg;i++){const a=i*2;ix.push(a,a+1,a+2,a+1,a+3,a+2)}
  geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setIndex(ix);
  const m=new T.Mesh(geo,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false,side:2}));
  m.renderOrder=layer?5:4;m.frustumCulled=false;g.add(m);meshes.push(m)}
 for(let c=0;c<2;c++){const cap=new T.Mesh(new T.CircleGeometry(.13,20).rotateX(-Math.PI/2),
   new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.95,depthWrite:false,side:2}));
  cap.renderOrder=6;cap.frustumCulled=false;g.add(cap);caps.push(cap)}
 const ring=new T.Mesh(new T.RingGeometry(.42,.56,28).rotateX(-Math.PI/2),
  new T.MeshBasicMaterial({color:0xffd84a,transparent:true,opacity:.95,depthWrite:false,side:2}));
 ring.renderOrder=6;ring.frustumCulled=false;g.add(ring);
 g.visible=false;gs.add(g);CHRAIM.g=g;CHRAIM.meshes=meshes;CHRAIM.caps=caps;CHRAIM.ring=ring}
function chrAimUpd(p,on,ang,s,D){if(!on){if(CHRAIM.g)CHRAIM.g.visible=false;return}
 if(!CHRAIM.g)chrAimMk();
 const seg=CHRAIM.seg,en=p.team!==0;
 const cols=en?[0xff2a1a,0xff7a2a]:[0x37c8ff,0xffd84a],core=en?0xffe2d6:0xffffff;
 CHRAIM.g.visible=true;let cutAll=false;
 [-1,1].forEach((sd,ci)=>{
  const cv=chrCurve(p.x,p.z,ang,sd,D),pts=cv.pts;let cut=seg;
  for(let i=3;i<=seg;i++){if(bsolid(pts[i][0],pts[i][1])){cut=i-1;break}}
  if(cut<seg)cutAll=true;
  for(let layer=0;layer<2;layer++){const m=CHRAIM.meshes[ci*2+layer],pos=m.geometry.attributes.position.array;
   m.material.color.setHex(layer?core:cols[ci]);m.material.opacity=layer?.95:.5;
   const w0=layer?.085:.16;
   for(let i=0;i<=seg;i++){const j=Math.min(i,cut),q=pts[j],qn=pts[Math.min(cut,j+1)],qp=pts[Math.max(0,j-1)];
    let tx=qn[0]-qp[0],tz=qn[1]-qp[1];const L=Math.hypot(tx,tz)||1;tx/=L;tz/=L;
    const taper=Math.pow(Math.sin(Math.PI*Math.min(1,Math.max(0,j/cut))),.35);   /* 両端を細くして丸い端に見せる */
    const w=w0*(.18+.82*taper),nx=-tz*w,nz=tx*w,o=i*6;
    pos[o]=q[0]+nx;pos[o+1]=.07+layer*.012;pos[o+2]=q[1]+nz;
    pos[o+3]=q[0]-nx;pos[o+4]=.07+layer*.012;pos[o+5]=q[1]-nz}
   m.geometry.attributes.position.needsUpdate=true}
  const cap=CHRAIM.caps[ci],e=pts[cut];
  cap.position.set(e[0],.09,e[1]);cap.material.color.setHex(core);
  const cs=cut<seg?.8:1;cap.scale.set(cs,1,cs)});
 const tx=p.x+Math.cos(ang)*D,tz=p.z+Math.sin(ang)*D;
 CHRAIM.ring.visible=!cutAll;
 CHRAIM.ring.position.set(tx,.08,tz);
 const pulse=1+.12*Math.sin(tm*7);CHRAIM.ring.scale.set(pulse,1,pulse);
 CHRAIM.ring.material.color.setHex(en?0xff4636:0xffd84a)}
function chrFree(x,z){if(!hit(x,z,.34))return{x,z};
 /* 厚い壁の中が指定されても壁の中で止まらないよう、見つかるまで広く探す(通常は最初の輪で見つかる) */
 for(let r=.4;r<10;r+=.4){const n=r<2.4?8:16;for(let i=0;i<n;i++){const a=i/n*Math.PI*2,nx=x+Math.cos(a)*r,nz=z+Math.sin(a)*r;if(nx<.4||nz<.4||nx>W-.4||nz>H-.4)continue;if(!hit(nx,nz,.34))return{x:nx,z:nz}}}
 return{x:Math.max(.5,Math.min(W-.5,x)),z:Math.max(.5,Math.min(H-.5,z))}}
/* 時間エリアの後片付け(死亡・ラウンド切替・試合終了)。設置中に消えたらゲージも消費扱い */
function chrClear(u){if(u.rw){u.rw=null;if(!u.rem)u.sup=0}u.rwLock=0}
function chrUpd(u,dt){if(u.c.id!==30)return;
 u.rwLock=Math.max(0,(u.rwLock||0)-dt);
 if(!u.rw||!u.alive)return;
 u.rw.t-=dt;
 if(u.rw.t<=0){const m=u.rw;u.rw=null;if(!u.rem)u.sup=0;
  snd('chrExpire',m.x,m.z);VFX.chrExpireFx(u,m);
  return}
 VFX.chrMarkFx(u,u.rw,dt,u.rw.t/(u.c.s.t||8))}   /* 設置中だけ表示。残り時間で輪が縮む */
/* 必殺技2段階: 1回目=時間エリア設置(ゲージ消費なし) / 2回目=記録した位置とHPへ戻る(ここで消費) */
function rewGo(u,s){
 if(!u.rw){u.rw={x:u.x,z:u.z,hp:u.hp,t:s.t||8};u.rwLock=.4;
  snd('chrPlace',u.x,u.z);VFX.chrPlaceFx(u,u.rw);
  return 1}
 if((u.rwLock||0)>0)return 1;   /* 置いた直後の誤爆防止 */
 const m=u.rw;u.rw=null;if(!u.rem)u.sup=0;
 const p=chrFree(m.x,m.z);
 snd(u.c.ss,u.x,u.z);VFX.chrRewFx(u,m);
 const gain=u.rem?0:Math.min(u.mx,m.hp)-u.hp;   /* HPは記録した状態そのままに戻る(上限なし。記録時より多ければその分減る) */
 u.x=p.x;u.z=p.z;u.kn=null;u.dash=null;u.iv={x:0,z:0};u.rv=1.2;u.lh=0;
 if(!u.rem)u.hp=Math.min(u.mx,m.hp);
 if(gain>0){u.stt.hl+=gain;if(u.team==P0.team)hnum(u,Math.round(gain));heal(u)}
 snd('chrArr',u.x,u.z);VFX.chrArrFx(u,m);
 return 1}
/* ---- ヴェネラ ---- */
function psnApply(e,o){if(e.isBox||e.rsh>0||!e.alive)return;
 e.psn=Math.min(5,(e.psn||0)+1);e.psnT=4.5;e.psnO=o;
 snd('venHit',e.x,e.z,.55+.13*e.psn);VFX.psnHit(e,o,e.psn)}
function psnUpd(e,dt){if(!e.psn)return;if(!e.alive){e.psn=0;return}
 e.psnT-=dt;if(e.psnT<=0){VFX.psnEnd(e);e.psn=0;return}
 VFX.psnTick(e,dt);e.psnQ=(e.psnQ||0)-dt;
 if(e.psnQ<=0){e.psnQ=.5;if(e.psnO)dmg(e,28*e.psn,e.psnO,0)}}   /* 毒の継続ダメージ(必殺技も少し溜まる) */
function psnTargets(u,s){return U.filter(e=>e.team!=u.team&&e.alive&&e.psn>0&&Math.hypot(e.x-u.x,e.z-u.z)<=s.rng)}
function detGo(u,s){const ts=psnTargets(u,s);snd(u.c.ss,u.x,u.z);VFX.detCast(u);
 for(const e of ts){const n=e.psn;e.psn=0;e.psnT=0;
  snd('venBoom',e.x,e.z,.6+.12*n);VFX.psnBoom(e,u,n);dmg(e,s.d*n,u,1)}
 if(ts.length&&u.isP)shake=Math.max(shake,.3);return 1}
/* ---- アンカー ---- */
/* 引っ張る先：自分の前(frontマス)。必殺技は着地が重ならないよう横にずらす */
function hookHit(b,e){const o=b.o,s=b.hk;if(!o||!e.alive||e.isBox||e.cc||e.c.hv||e.rsh>0)return;
 const a=Math.atan2(b.vz,b.vx),sup=b.hsup;
 if(!sup){   /* 通常攻撃は引っ張らないし減速もしない。ダメージだけ(引っ張りは必殺技だけ) */
  snd('wireLatch',e.x,e.z);VFX.hookLatchFx(o,e,0);return}
 let slot=0;if(sup)slot=PULLS.filter(q=>q.o===o&&q.sup).length;
 const off=sup?[0,-.78,.78,-1.5,1.5][slot%5]:0,px=-Math.sin(a),pz=Math.cos(a);
 let tx=o.x+Math.cos(a)*s.front+px*off,tz=o.z+Math.sin(a)*s.front+pz*off;
 for(let f=s.front;f>.6&&hit(tx,tz,.34);f-=.3){tx=o.x+Math.cos(a)*f+px*off;tz=o.z+Math.sin(a)*f+pz*off}   /* 着地が壁の中なら手前に寄せる */
 const dx=tx-e.x,dz=tz-e.z,d=Math.hypot(dx,dz);if(d<.25)return;
 snd('wireLatch',e.x,e.z);snd('wirePull',e.x,e.z);VFX.hookLatchFx(o,e,sup);
 knock(e,Math.atan2(dz,dx),Math.min(d,s.pull||5.5),1);   /* 引っ張り距離に上限あり。壁越しには引けない(弾が壁で止まる) */
 PULLS.push({o,e,sup,t:0,slam:sup?s.slam:0,dur:Math.min(.7,.26+.05*Math.min(d,s.pull||5.5))})}
/* フックが壁に当たった：自分が壁の手前まで引き寄せられる(通常攻撃だけ) */
function hookWall(b){const o=b.o;if(!o||!o.alive||o.kn||o.lp)return;
 if(b.h&&b.h.size)return;   /* 敵やエナジーボックス等を貫通して壁に当たった時は移動しない(何にも当たらず直接壁に当たった時だけ引き寄せ) */
 const a=Math.atan2(b.vz,b.vx),D=Math.hypot(b.x-o.x,b.z-o.z);
 let d=0;while(d<D){const nd=Math.min(D,d+.15);if(hit(o.x+Math.cos(a)*nd,o.z+Math.sin(a)*nd,.34))break;d=nd}
 if(d<.7)return;   /* 近すぎる壁では動かない */
 snd('wireLatch',b.x,b.z);snd('wireWall',o.x,o.z);VFX.hookLatchFx(o,{x:b.x,z:b.z},0);
 o.dir=a;o.dash={t:d/16,a,h:new Set(),d:0,v:16,hk:1};   /* dashの仕組みで移動(壁にめり込まない) */
 PULLS.push({o,e:null,pt:{x:b.x,z:b.z},sup:0,t:0,slam:0})}
function pullUpd(dt){for(let i=PULLS.length-1;i>=0;i--){const q=PULLS[i],o=q.o;q.t+=dt;
  if(!q.e){   /* 壁への引き寄せ中 */
   if(!o.alive||!o.dash||!o.dash.hk||q.t>1.2){PULLS.splice(i,1);continue}
   VFX.pullTick(o,q.pt,dt,0);continue}
  const e=q.e;
  if(!e.alive||!o.alive){PULLS.splice(i,1);continue}
  if((e.kn||e.rem)&&q.t<(q.dur||1)){VFX.pullTick(o,e,dt,q.sup);continue}   /* 引っ張り中だけワイヤーが見える(マルチの分身は時間で判定) */
  PULLS.splice(i,1);
  if(q.slam){snd('wireSlam',e.x,e.z);VFX.slamFx(o,e);dmg(e,q.slam,o,1);if(o.isP)shake=Math.max(shake,.3)}}}   /* 着地で叩きつけ */

/* ============ 新キャラ5体(id33〜37)の仕組み ============
   ヴェルタ: 通常で印→必殺技で位置交換。ポルタ: 入口/出口ポータル(味方と味方の弾)。
   フローリア: 必殺技で進化。セレーネ: 命中で増える周回刃＋刃を広げるダッシュ。ドッカン: 自分を発射。 */
const PRTS=[];   /* ポータル {o,ax,az,bx,bz,t} */
function swpMark(e,o){if(e.isBox||e.rsh>0||!e.alive)return;e.swpT=4;e.swpO=o;snd('swpMark',e.x,e.z);VFX.swpMarkFx(e,o)}
function swpTarget(u,s){let best=null,bd=1e9;for(const e of U){if(e.team===u.team||!e.alive||e.isBox||e.lp||e.swpO!==u||!(e.swpT>0))continue;   /* 掴まれ中・投げられ中は交換しない(掴み手に引き戻されて消費だけされるため) */   /* 飛行中の敵は着地してから(交換しても飛行の軌道に上書きされ、印とゲージだけ消費されてしまう) */const d=Math.hypot(e.x-u.x,e.z-u.z);if(d<=(s?s.rng:12)&&d<bd){bd=d;best=e}}return best}
function swpGo(u,s){const e=swpTarget(u,s);if(!e)return 1;e.swpT=0;e.swpO=null;
 const ux=u.x,uz=u.z,ex=e.x,ez=e.z;
 snd(u.c.ss,u.x,u.z);VFX.swpFx(u,e);
 const pu=chrFree(ex,ez),pe=chrFree(ux,uz);
 u.x=pu.x;u.z=pu.z;e.x=pe.x;e.z=pe.z;u.kn=null;e.kn=null;u.dash=null;u.iv={x:0,z:0};e.iv={x:0,z:0};u.rv=1.2;u.lh=0;
 snd('swpGo',e.x,e.z);dmg(e,s.d,u,1);if(u.isP)shake=Math.max(shake,.25);return 1}
function prtGo(u,a,s,aimDist){const D=aimDist==null?s.rng:Math.max(1.5,Math.min(s.rng,aimDist)),p=chrFree(Math.max(.6,Math.min(W-.6,u.x+Math.cos(a)*D)),Math.max(.6,Math.min(H-.6,u.z+Math.sin(a)*D)));
 for(let i=PRTS.length-1;i>=0;i--)if(PRTS[i].o===u)PRTS.splice(i,1);
 PRTS.push({o:u,ax:u.x,az:u.z,bx:p.x,bz:p.z,t:s.t});
 snd(u.c.ss,u.x,u.z);VFX.prtOpenFx(u,p);return 1}
function prtBul(b,dt){if(!PRTS.length||b.lob)return;b.ptCd=Math.max(0,(b.ptCd||0)-(dt||.016));if(b.ptCd>0)return;
 for(const q of PRTS){if(!b.o||b.o.team!==q.o.team)continue;
  if(Math.hypot(b.x-q.ax,b.z-q.az)<1){b.x=q.bx;b.z=q.bz;b.ptCd=.6;snd('prtWarp',b.x,b.z,.7);VFX.prtWarpFx(b.x,b.z,q.o);return}
  if(Math.hypot(b.x-q.bx,b.z-q.bz)<1){b.x=q.ax;b.z=q.az;b.ptCd=.6;snd('prtWarp',b.x,b.z,.7);VFX.prtWarpFx(b.x,b.z,q.o);return}}}
function evoUp(u){const before=u.evo||0;if(before<2){u.evo=before+1;snd('evoUp',u.x,u.z);VFX.evoUpFx(u)}}
function blmBoom(b){if(b._blm)return;b._blm=1;snd('evoBoom',b.x,b.z);VFX.blmFx(b);
 for(const e of[...U]){if(!b.o||e.team===b.o.team||!e.alive||e.lp||b.h.has(e))continue;   /* パワーボックスにも当たる(他の範囲攻撃と同じ) */
  if(Math.hypot(e.x-b.x,e.z-b.z)<=b.blm+.4)dmg(e,b.blmd,b.o,1)}}
/* ---- セレーネ ---- */
/* 回る刃の状態: u.orbs=[{t:残り秒,off:自分の角度のずれ}] / u.orbN=枚数 / u.orbAng=回転角 / u.orbR=今の半径 / u.orbWide=広がっている残り秒。
   枚数はマルチで状態同期する(mp-game.js の pack/apply → cresSync)。角度は各端末で回すので、刃の接触ダメージは
   受けた側の持ち主の端末で決まる(dmg が rem のHPを減らさない仕組み)。 */
function cresClear(u){u.orbs=null;u.orbN=0;u.orbWide=0;u.orbCd=null;u.orbR=null}
function cresSync(u,n){if(!u.c.a.cres)return;if(!u.orbs)u.orbs=[];n=Math.max(0,Math.min(3,n|0));
 while(u.orbs.length<n)u.orbs.push({t:u.c.a.bt||7,off:0});while(u.orbs.length>n)u.orbs.pop();u.orbN=u.orbs.length}
function cresSeen(u){return u.team===P0.team||vis(u,P0)}   /* ブッシュ内の敵の刃・粒子で位置がばれないように、見えている時だけ出す */
function cresGain(o,e){if(!o||!o.alive||!e||e.isBox||e.c.hv||!o.c.a.cres)return;const a=o.c.a;if(!o.orbs)o.orbs=[];
 if(o.orbR==null)o.orbR=a.br;
 if(o.orbs.length<3){o.orbs.push({t:a.bt||7,off:Math.atan2(e.z-o.z,e.x-o.x)-(o.orbAng||0)});
  if(cresSeen(o)){snd('cresGain',o.x,o.z,.65+.18*o.orbs.length);VFX.cresGainFx(o,o.orbs.length,0)}}
 else{let mi=0;o.orbs.forEach((q,i)=>{if(q.t<o.orbs[mi].t)mi=i});o.orbs[mi].t=a.bt||7;   /* 最大の時は一番古い刃が新しくなる */
  if(cresSeen(o)){snd('cresFull',o.x,o.z);VFX.cresGainFx(o,3,1)}}
 o.orbN=o.orbs.length}
/* ダッシュで実際に進める距離(壁の手前で止まる)。エイム表示も同じ cresEnd を使うので表示と挙動が一致する */
function cresEnd(u,a,D){let d=0;while(d<D){const nd=Math.min(D,d+.15);if(hit(u.x+Math.cos(a)*nd,u.z+Math.sin(a)*nd,.34))break;d=nd}
 return{d,x:u.x+Math.cos(a)*d,z:u.z+Math.sin(a)*d}}
function cresGo(u,a,s,aimDist){const D=aimDist==null?s.rng:Math.max(1.2,Math.min(s.rng,aimDist)),e=cresEnd(u,a,D);
 u.dash={t:Math.max(.08,e.d/s.v),a,h:new Set(),d:s.d,v:s.v,r:s.w/2,cresSup:1};u.dir=a;u.kn=null;u.orbWide=s.bt||1.5;
 if(u.orbR==null)u.orbR=u.c.a.br;
 snd('cresSup',u.x,u.z);if(cresSeen(u))VFX.cresCastFx(u,a);u.rc=.15;return 1}
function cresUpd(u,dt){if(!u.c.a.cres)return;
 if(u.orbWide>0)u.orbWide=Math.max(0,u.orbWide-dt);
 if(!u.alive){if(u.orbs&&u.orbs.length){u.orbs=[];u.orbN=0}return}
 if(!u.orbs)u.orbs=[];
 for(let i=u.orbs.length-1;i>=0;i--){u.orbs[i].t-=dt;
  if(u.orbs[i].t<=0){u.orbs.splice(i,1);if(cresSeen(u)){snd('cresEnd',u.x,u.z,.6);VFX.cresEndFx(u)}}}
 u.orbN=u.orbs.length;const n=u.orbN;if(!n)return;
 const a=u.c.a,s=u.c.s,wide=u.orbWide>0,targetR=wide?s.br:a.br;
 if(u.orbR==null)u.orbR=a.br;
 u.orbR+=(targetR-u.orbR)*Math.min(1,dt*(wide?11:7));   /* 広がる時は素早く、戻る時はなめらかに半径が変わる */
 if(u.fz>0||u.cc)return;   /* 凍結・コクーン中は刃も止まる */
 u.orbAng=(u.orbAng||0)+dt*Math.PI*2/(wide?.9:2);   /* 1周の秒数: 通常2秒 / 広がっている間0.9秒(ダッシュで通り過ぎる間にも刃が当たる速さ) */
 for(let i=0;i<n;i++){const q=u.orbs[i],tg=i*Math.PI*2/n;let df=tg-q.off;df=Math.atan2(Math.sin(df),Math.cos(df));q.off+=df*Math.min(1,dt*6)}   /* 枚数が変わっても刃が跳ばずに等間隔へ寄る */
 const R=u.orbR,bd=wide?s.bd:a.bd,cdT=wide?.4:.5,hitR=wide?1.3:1;
 for(const e of U){if(e.team===u.team||!e.alive||e.lp||e.cc||e.isBox)continue;
  const dist=Math.hypot(e.x-u.x,e.z-u.z);
  if(dist>R+hitR||dist<R-hitR)continue;   /* 刃の当たりは半径1(広がっている間は刃も大きく1.3)。輪の内側(自分のすぐそば)と外側は当たらない */
  let touch=false;for(let i=0;i<n;i++){const ba=u.orbAng+u.orbs[i].off;
   if(Math.hypot(e.x-(u.x+Math.cos(ba)*R),e.z-(u.z+Math.sin(ba)*R))<hitR){touch=true;break}}
  if(!touch)continue;
  if(!u.orbCd)u.orbCd=new Map();if((u.orbCd.get(e)||0)>tm)continue;u.orbCd.set(e,tm+cdT);
  snd('cresHit',e.x,e.z);if(e.team===P0.team||vis(e,P0))VFX.cresHitFx(e,u,wide);
  dmg(e,bd,u,1)}   /* 回る刃では必殺技ゲージは溜まらない(溜めるのは投げる刃の命中) */
 if(cresSeen(u))VFX.cresTickFx(u,dt)}
/* ドッカンの着地点：fpt は壁の奥・マップ外でも途中までしか戻らず着地できてしまうので、立てる所まで戻す leapEnd を使う(エイム表示も同じ cnEnd) */
const cnEnd=(u,a,D)=>leapEnd(u,a,D);
function cnGo(u,a,s,aimDist){const D=aimDist==null?s.rng:Math.max(1.5,Math.min(s.rng,aimDist)),p=cnEnd(u,a,D),dist=Math.hypot(p.x-u.x,p.z-u.z);
 u.lp={t:0,T:.5+dist*.085,sx:u.x,sz:u.z,ex:p.x,ez:p.z,s};u.dir=a;u.dash=null;u.kn=null;
 snd('cnSup',u.x,u.z);VFX.cnLaunchFx(u);if(u.isP)shake=Math.max(shake,.4);u.rc=.15;return 1}
/* ============ 新キャラ5体(id38〜42)の仕組み ============
   ドドン: 地面を叩いて地震波を前方へ走らせる近距離タンク(波は壁で止まる)。
   スペクタ: 必殺技で壁をすり抜ける近距離アサシン。
   マグナ: 磁石の弾が当たった敵同士が引き合い、ぶつかると追加ダメージ。
   ツムジ: 味方の移動速度を上げる支援。
   フラクタ: 狙った距離で扇状に分裂する弾を撃つ遠距離。 */
function losClear(x0,z0,x1,z1){const d=Math.hypot(x1-x0,z1-z0),n=Math.max(1,Math.ceil(d/.25));
 for(let i=1;i<n;i++){const k=i/n;if(bsolid(x0+(x1-x0)*k,z0+(z1-z0)*k))return false}return true}
const angDiff=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
/* 扇範囲の近接(スペクタの爪)。壁の向こうには当たらない */
function meleeGo(u,ang,s){
 snd(u.c.sf,u.x,u.z);VFX.meleeCastFx(u,ang,s);
 if(HS)hsAoe(u.x+Math.cos(ang)*s.rng*.5,u.z+Math.sin(ang)*s.rng*.5,s.rng*.55,s.d,u,0);
 for(const e of U){if(e.team===u.team||!e.alive||e.lp||e.cc)continue;
  const dx=e.x-u.x,dz=e.z-u.z,d=Math.hypot(dx,dz),hr=e.c.hr!=null?e.c.hr:.4;
  if(d>s.rng+hr)continue;
  if(d>.5&&angDiff(Math.atan2(dz,dx),ang)>s.spr/2+.12)continue;
  if(!e.isBox&&!(u.phaseT>0&&hit(u.x,u.z,.34))&&!losClear(u.x,u.z,e.x,e.z))continue;   /* ミリオーネ：ウルトで壁の中にいる間は、壁の向こうの敵にも爪が当たる */
  dmg(e,s.d,u,0,1,u);snd('ghHit',e.x,e.z,.9)}
 u.rc=.15;return 1}
/* ---- ドドン ---- */
/* 地震波が壁に当たるまでの距離(エイム表示を実際の波の届く所までで止めるため) */
function quakeDist(u,a,rng){let lo=0;for(let d=.15;d<=rng;d+=.15){if(bsolid(u.x+Math.cos(a)*d,u.z+Math.sin(a)*d)){let hi=d;for(let k=0;k<7;k++){const m=(lo+hi)/2;if(bsolid(u.x+Math.cos(a)*m,u.z+Math.sin(a)*m))hi=m;else lo=m}return Math.max(.3,lo)}lo=d}return rng}
/* ---- スペクタ ---- */
function phaseGo(u,s){u.phaseT=s.t;snd('ghSup',u.x,u.z);VFX.ghSupFx(u);u.rc=.15;return 1}
/* ---- マグナ ---- */
/* 磁石になる: 同じ持ち主の磁石が付いた敵同士だけが引き合う。1人だけなら何も起きない */
function magApply(e,o,b){if(!e.alive||e.isBox||e.sow||e.cc||e.rsh>0||e.lp)return;
 if(!(e.magT>0)||b.mgs>=(e.magS||0)){e.magS=b.mgs;e.magD=b.mgd;e.magO=o;e.magTeam=o.team;e.magSup=b.isS?1:0}   /* magSup=必殺技の磁石か(スキンの色をかけるかの判定用) */
 e.magT=Math.max(e.magT||0,b.mgt);
 snd('magHit',e.x,e.z);if(e.team===P0.team||vis(e,P0))VFX.magHitFx(e,o,b.isS)}
function magClear(u){u.magT=0;u.magS=0;u.magO=null;u.magSup=0}
/* 磁石同士がぶつかる: 両方に追加ダメージを与えて磁石は終わる。
   マルチではHPの持ち主の端末がそれぞれ自分の分を引くので、両方とも分身(rem)の画面では判定しない */
function magClang(a,b){const o=a.magO||b.magO,sup=a.magSup||b.magSup,d=a.magD||b.magD||120,mx=(a.x+b.x)/2,mz=(a.z+b.z)/2;
 magClear(a);magClear(b);
 snd('magClang',mx,mz);VFX.magClangFx(mx,mz,o?o.team!==P0.team:a.team===P0.team,o,sup);
 if(o){if(a.alive)dmg(a,d,o,1,0,o);if(b.alive)dmg(b,d,o,1,0,o)}}
/* ---- ツムジ ---- */
function windApply(e,ws,wt,o,sup){if(!e.alive||e.isBox)return;
 e.windT=Math.max(e.windT||0,wt);e.windS=Math.max(e.windT>wt?(e.windS||0):0,ws);e.windO=o;e.windSup=sup?1:0;   /* windO/windSup=スキンの色をかけるかの判定用 */
 if(e.team===P0.team||vis(e,P0))VFX.wndApplyFx(e,o,sup)}
function windSupGo(u,s){snd('wndSup',u.x,u.z);VFX.wndSupFx(u);
 for(const e of U)if(e.team===u.team&&e.alive&&!e.sow&&!e.isBox)windApply(e,s.ws,s.t,u,1);
 u.rc=.15;return 1}
/* ---- フラクタ ---- */
/* エイムの引き量0〜1 → 分裂する距離(最短〜「射程−分裂後の射程」) */
const splitAimD=(s,r)=>s.smin+Math.max(0,(s.rng-s.fr)-s.smin)*Math.max(0,Math.min(1,r));
/* 壁際で分裂地点がビクビクしないための安定化:
   目標距離が前回から±0.18マス以内なら前回の距離を維持する(壁の角で壁までの距離が小刻みに変わっても往復しない)。
   大きく動いた時だけ滑らかに追従する。壁より先には決して出さない。 */
function splitStableD(u,a,s,r){
 const wall=quakeDist(u,a,s.rng),target=Math.min(splitAimD(s,r),wall);
 const prev=u._spD,pa=u._spA;
 let d;
 if(prev==null||pa==null||Math.abs(Math.atan2(Math.sin(a-pa),Math.cos(a-pa)))>.4)d=target;
 else if(Math.abs(target-prev)<=.18)d=Math.min(prev,wall);
 else d=prev+(target-prev)*.3;
 d=Math.max(s.smin,Math.min(d,wall));
 u._spD=d;u._spA=a;return d}
/* 分裂前の弾はダメージなしで敵をすり抜け、狙った距離(壁に当たればその場所)で扇状に分裂する */
function splitFire(u,s,ang,aimDist,sp){
 const D=Math.max(s.smin,Math.min(s.rng-s.fr,aimDist==null?(s.rng-s.fr)*.7:aimDist));
 snd(sp?u.c.ss:u.c.sf,u.x,u.z);
 bul(u,{...s,d:0,n:1,rng:D,pierce:1,fan:0},ang);
 const b=B[B.length-1];b.split={s,ang};b.grp=new Set();
 u.rc=.12;return 1}
function splitGo(b){const q=b.split;if(!q)return;b.split=null;const s=q.s,u=b.o;
 snd(s.splitSup?'splitSupGo':'splitGo',b.x,b.z);VFX.splitFx(b);
 const fs={...s,splitA:0,splitSup:0,supShard:s.splitSup?1:0,shard:1,d:s.d,rng:s.fr,v:s.fv,size:.18,pierce:0,fan:0};   /* supShard＝必殺技の破片(スキンの色をかけない判定用。vfx.js の hB/hU) */
 for(let j=0;j<s.n;j++){const a=q.ang+(s.n>1?(j/(s.n-1)-.5)*s.spr:0);
  bul(u,fs,a,b.x,b.z,b.grp)}}
/* ---- 新5体の毎フレーム更新 ---- */
function nc6Upd(dt){
 for(const u of U){
  if(u.phaseT>0){u.phaseT-=dt;
   if(u.alive&&(u.team===P0.team||vis(u,P0)))VFX.ghTickFx(u,dt);
   if(u.phaseT<=0){u.phaseT=0;
    if(u.alive&&hit(u.x,u.z,.34)){const p=chrFree(u.x,u.z);u.x=p.x;u.z=p.z}
    if(u.alive){snd('ghEnd',u.x,u.z,.8);if(u.team===P0.team||vis(u,P0))VFX.ghEndFx(u)}}}
  if(u.magT>0){u.magT-=dt;
   if(u.magT<=0)magClear(u);
   else if(u.alive&&(u.team===P0.team||vis(u,P0)))VFX.magTickFx(u,dt)}
  if(u.windT>0){u.windT-=dt;if(u.windT<=0){u.windT=0;u.windS=0}
   else if(u.alive&&u.mvg&&(u.team===P0.team||vis(u,P0)))VFX.wndTickFx(u,dt)}}
 /* マグナの引き合い: 同じ持ち主の磁石が付いた敵同士が近づく。遠い(7マス以上)と引かれない。
    壁で止まる・ダッシュ/気絶/凍結/ノックバック中は引かれないので、離れる・壁を挟む・ダッシュで対策できる */
 const mg=U.filter(u=>u.alive&&u.magT>0&&!u.isBox&&!u.sow);
 for(let i=0;i<mg.length;i++)for(let j=i+1;j<mg.length;j++){const a=mg[i],b=mg[j];
  if(a.magTeam!==b.magTeam||a.team===a.magTeam||b.team===b.magTeam)continue;
  if(Math.hypot(a.x-b.x,a.z-b.z)<.9&&!(a.rem&&b.rem))magClang(a,b)}
 for(const u of mg){if(u.rem||!u.alive||!(u.magT>0)||u.lp||u.cc||u.fz>0||u.kn||u.dash||u.rsh>0)continue;
  let vx=0,vz=0;
  for(const e of mg){if(e===u||e.magTeam!==u.magTeam||e.team===u.magTeam)continue;
   const dx=e.x-u.x,dz=e.z-u.z,d=Math.hypot(dx,dz);if(d<.9||d>7)continue;
   const k=(d<4.5?1:1-(d-4.5)/2.5)/d;vx+=dx*k;vz+=dz*k}
  const l=Math.hypot(vx,vz);if(l>.01){const sp=Math.min(u.magS||1.5,l*(u.magS||1.5));mv(u,vx/l*sp*dt,vz/l*sp*dt);u.mvg=1}}}
function nc5Upd(dt){nc6Upd(dt);
 for(const u of U){if(u.ptCd>0)u.ptCd=Math.max(0,u.ptCd-dt);
  if(u.swpT>0){u.swpT-=dt;if(u.alive&&u.swpO&&(u.team===P0.team||u.swpO.team===P0.team||vis(u,P0)))VFX.swpTickFx(u,u.swpO,dt);if(u.swpT<=0)u.swpO=null}
  if(u.c.id===35&&u.alive&&(u.team===P0.team||vis(u,P0)))VFX.evoTickFx(u,dt);
  if(u.alive)cresUpd(u,dt);
  if(u.alive&&u.lp&&u.lp.s.selfLaunch)VFX.cnFlyFx(u,dt);if(u.alive&&u.lp&&u.lp.s.skSup&&(u.team===P0.team||vis(u,P0)))VFX.sayaSpinFx(u,dt);}
 for(let i=NOTER.length-1;i>=0;i--){const q=NOTER[i];q.t-=dt;
  if(q.t<=0){VFX.noteRingEndFx(q);NOTER.splice(i,1);continue}
  VFX.noteRingTickFx(q,dt)}
 for(let i=PRTS.length-1;i>=0;i--){const q=PRTS[i];q.t-=dt;
  if(q.t<=0||!q.o.alive){VFX.prtEndFx(q);PRTS.splice(i,1);continue}
  VFX.prtTickFx(q,dt);
  for(const u of U){if(u.team!==q.o.team||!u.alive||u.sow||u.lp||u.ptCd>0||u.rem)continue;   /* 分身は持ち主の端末で飛ばして位置同期する(各端末で勝手に飛ばすと引き戻される) */
   if(Math.hypot(u.x-q.ax,u.z-q.az)<1){const p=chrFree(q.bx,q.bz);u.x=p.x;u.z=p.z;u.ptCd=1.2;u.iv={x:0,z:0};snd('prtWarp',u.x,u.z);VFX.prtWarpFx(u.x,u.z,q.o)}
   else if(Math.hypot(u.x-q.bx,u.z-q.bz)<1){const p=chrFree(q.ax,q.az);u.x=p.x;u.z=p.z;u.ptCd=1.2;u.iv={x:0,z:0};snd('prtWarp',u.x,u.z);VFX.prtWarpFx(u.x,u.z,q.o)}}}}
/* シオンレムゥ: 音符のリング(設置物)。自分の通常攻撃だけが通ると金色化する。味方・敵の弾は素通り */
const NOTER=[];
function noteRingGo(u,a,s,aimDist){const d=Math.max(1.6,Math.min(s.rng,aimDist||2.4));
 let x=u.x+Math.cos(a)*d,z=u.z+Math.sin(a)*d;const f=chrFree(x,z);x=f.x;z=f.z;
 for(let i=NOTER.length-1;i>=0;i--)if(NOTER[i].o===u)NOTER.splice(i,1);   /* 自分の古いリングは置き換え */
 NOTER.push({o:u,x,z,a,r:s.r,t:s.t,t0:s.t,ntG:s.ntG,ntPd:s.ntPd,ntPr:s.ntPr,ntPn:s.ntPn});   /* a=設置方向。縦リングはこの方向を向く門型に立つ(判定は従来どおり半径rの円) */
 VFX.noteRingOpenFx(NOTER[NOTER.length-1]);return 1}
function noteGold(b,q){b.ntGold=1;b.d=Math.round(b.d*(1+q.ntG));b.ntPd=q.ntPd;b.ntPr=q.ntPr;b.ntPn=q.ntPn;
 if(b.nc6)b.nc6.big=1;   /* 金色は必殺由来なのでスキン色で回さない */
 snd('noteGold',b.x,b.z,1);VFX.noteGoldFx(b)}
function noteBurst(b){const n=b.ntPn||6,a0=Math.atan2(b.vz,b.vx),grp=new Set();
 snd('noteBurst',b.x,b.z,1);VFX.noteBurstFx(b);
 for(let i=0;i<n;i++)bul(b.o,{ntShard:1,child:1,one:1,d:b.ntPd||260,v:16,rng:b.ntPr||3.2,size:.16,hr:.24},a0+i/n*Math.PI*2,b.x,b.z,grp)}
function noteBounce(b){b.ntLeft--;b.ntN++;const s=b.o.c.a;
 b.d=Math.round(b.d*(1+(s.ntD||.5)));b.ntScale*=1+(s.ntS||.18);b.r=(s.hr||.34)*b.ntScale;
 b.l=Math.max(b.l,s.ntR||5.5);   /* 跳ね返った後は残り射程が少なくても最低ntRマス飛ぶ(壁際で跳ねてすぐ消えない) */
 snd('noteBounce'+Math.min(3,b.ntN),b.x,b.z,1);VFX.noteBounceFx(b)}
function segDist(px,pz,x0,z0,x1,z1){const dx=x1-x0,dz=z1-z0,L2=dx*dx+dz*dz||1e-9;
 let t=((px-x0)*dx+(pz-z0)*dz)/L2;t=Math.max(0,Math.min(1,t));
 return Math.hypot(px-(x0+dx*t),pz-(z0+dz*t))}
function noteRingPass(b,px,pz){if(!b.nt||b.ntGold)return;
 for(const q of NOTER)if(q.o===b.o&&segDist(q.x,q.z,px,pz,b.x,b.z)<q.r){noteGold(b,q);return}}
function notePath(u,a,s){let x=u.x+Math.cos(a)*.55,z=u.z+Math.sin(a)*.55,dx=Math.cos(a),dz=Math.sin(a),
 left=s.rng,bnc=s.ntB||0,gold=0;const segs=[];let sx=x,sz=z;
 const ring=NOTER.find(q=>q.o===u);
 while(left>0){const step=Math.min(.05,left),nx=x+dx*step,nz=z+dz*step;
  if(bsolid(nx,nz)){segs.push({x0:sx,z0:sz,x1:x,z1:z,gold});
   if(gold||bnc<=0)return segs;bnc--;
   const wx=bsolid(nx,z),wz=bsolid(x,nz);if(wx||!wz)dx=-dx;if(wz||!wx)dz=-dz;
   sx=x;sz=z;continue}
  if(ring&&!gold&&segDist(ring.x,ring.z,x,z,nx,nz)<ring.r){
   segs.push({x0:sx,z0:sz,x1:nx,z1:nz,gold:0});gold=1;sx=nx;sz=nz}
  x=nx;z=nz;left-=step}
 segs.push({x0:sx,z0:sz,x1:x,z1:z,gold});return segs}
function spc(u,a,s,aimDist){ if(s.ntSup)return noteRingGo(u,a,s,aimDist); if(s.skSup){const D=aimDist==null?s.rng:Math.max(1.2,Math.min(s.rng,aimDist)),p=leapEnd(u,a,D),dist=Math.hypot(p.x-u.x,p.z-u.z);
  u.lp={t:0,T:.55+dist*.09,sx:u.x,sz:u.z,ex:p.x,ez:p.z,s,cap:[],spin:0};u.dir=a;u.dash=null;u.kn=null;u.iv={x:0,z:0};
  snd('sayaSup',u.x,u.z);if(u.team===P0.team||vis(u,P0))VFX.sayaJumpFx(u);u.rc=.15;return 1}   /* 村野さやか: トリプルアクセル。壁・水を飛び越え(leapEndで立てる所に着地)、敵を巻き込んで連れていく */if(s.wxSup){wxClear(u);return 0}   /* ハレ女：天気を快晴にしてから大光線は通常の弾として飛ぶ */if(s.phase)return phaseGo(u,s);if(s.windSup)return windSupGo(u,s);if(s.swap)return swpGo(u,s);if(s.portal)return prtGo(u,a,s,aimDist);if(s.evoSup){evoUp(u);return 0}   /* フローリア：進化してから、開花の種は通常の投擲として飛ぶ */if(s.cresSup)return cresGo(u,a,s,aimDist);if(s.selfLaunch)return cnGo(u,a,s,aimDist);if(s.rew)return rewGo(u,s);if(s.det)return detGo(u,s);if(s.fnx){try{return fnxThrow(u,a,s,aimDist)}catch(e){console.error(e);return 1}}if(s.endg){try{return rayEndGo(u,s)}catch(e){console.error(e);return 1}}if(s.stake){try{return stakeGo(u,a,s,aimDist)}catch(e){console.error(e);return 1}}if(s.gigi)return gigiSup(u,a,s,aimDist);if(s.tentAct)return tentGo(u,s);if(s.bats){snd(u.c.id===19?'genoBats':u.c.ss,u.x,u.z);bul(u,s,a);   /* コウモリが飛んでいく時 = ju2.mp3 */const q=B[B.length-1];q.drain=s.drain;batTick(q.m,q);u.rc=.15;return 1}
 if(s.shsum)return shSummon(u,a,s);if(s.roll)return rollStart(u,a,s);
  /* スナネム：悪夢の砂嵐を山なりに投げる。着地点に砂嵐のゾーン(stormLand) */
  /* ジェシー：がらくタレットを山なりに投げる。着地点にタレット(scrapLand) */
  if(s.scrappy){const D=aimDist==null?s.rng:Math.max(.8,Math.min(s.rng,aimDist)),p=fpt(u.x,u.z,a,D);snd(u.c.ss,u.x,u.z);bul(u,{...s,lob:1,rng:Math.max(.3,Math.hypot(p.x-u.x,p.z-u.z))},Math.atan2(p.z-u.z,p.x-u.x));const bb=B[B.length-1];bb.scr=s;if(bb.mk){bb.mk.children[0].material.color.setHex(0xffc040);bb.mk.children[1].material.color.setHex(0xfff0b0)}u.rc=.15;return 1}
  if(s.storm){const D=aimDist==null?s.rng:Math.max(.8,Math.min(s.rng,aimDist)),p=fpt(u.x,u.z,a,D);snd(u.c.ss,u.x,u.z);bul(u,{...s,lob:1,rng:Math.max(.3,Math.hypot(p.x-u.x,p.z-u.z))},Math.atan2(p.z-u.z,p.x-u.x));u.rc=.15;return 1}
  /* タラ：紫のカードを山なりに投げる。着地点に黒い穴(bhLand) */
  if(s.bh){const D=aimDist==null?s.rng:Math.max(.8,Math.min(s.rng,aimDist)),p=fpt(u.x,u.z,a,D);snd(u.c.ss,u.x,u.z);bul(u,{...s,lob:1,aoe:s.r,rng:Math.max(.3,Math.hypot(p.x-u.x,p.z-u.z))},Math.atan2(p.z-u.z,p.x-u.x));u.rc=.15;return 1}
  if(s.grav){const D=aimDist==null?s.rng:Math.max(.8,Math.min(s.rng,aimDist)),p=gravEnd(u,a,D);snd(u.c.ss,u.x,u.z);bul(u,{...s,rng:Math.max(.3,Math.hypot(p.x-u.x,p.z-u.z))},a);const bb=B[B.length-1];bb.ex=p.x;bb.ez=p.z;u.rc=.15;return 1}
  if(s.cocoon){snd(u.c.ss,u.x,u.z);bul(u,s,a);u.rc=.15;return 1}
  if(s.tf){u.dash={t:s.rng/s.dv,a,h:new Set(),d:s.d,v:s.dv,r:s.w/2,tf:1};u.dir=a;u.kn=null;snd('novaDash',u.x,u.z);VFX.dashStart(u,a);return 1}
 if(s.piper){const D=aimDist==null?s.rng:Math.max(1,Math.min(s.rng,aimDist)),p=fpt(u.x,u.z,a,D);snd(u.c.ss,u.x,u.z);u.lp={t:0,T:s.T,sx:u.x,sz:u.z,ex:p.x,ez:p.z,s};u.dir=a+Math.PI;u.dash=null;fx(u.x,.4,u.z,0xffffff,14);VFX.leapStart(u,s);
  [[1.1,0],[-1.1,0],[0,1.1],[0,-1.1]].slice(0,s.n).forEach((o,i)=>{let x=u.x+o[0],z=u.z+o[1];if(hit(x,z,.3)){x=u.x;z=u.z}mkZone({k:'pbomb',x,z,t:s.fuse+i*.06,d:s.d,aoe:s.aoe,br:s.brk,kb:s.kb,R:s.aoe+.4,o:u})});return 1}
 if(s.rv){for(const e of U)if(e.team!=u.team&&e.alive){e.rv=Math.max(e.rv,s.rv);if(e.bf&&e.bf.k=='stealth')e.bf=null}fx(u.x,1,u.z,0x66fff0,24);return 0}
 if(s.buff){u.bf={k:s.buff,t:s.t};snd(u.c.ss,u.x,u.z);fx(u.x,.8,u.z,u.c.bc||0xffffff,24);VFX.buff(u,s.buff);if(s.buff=='guard')for(const e of U)if(e.alive&&e.team==u.team&&e!=u&&!e.bf&&Math.hypot(e.x-u.x,e.z-u.z)<s.r){e.bf={k:'guard',t:s.t};fx(e.x,.8,e.z,0x7aa8ff,10)}return 1}
 if(s.ice){const p=tgt(u,a,s.rng);snd(u.c.ss,p.x,p.z);mkZone({k:'ice',x:p.x,z:p.z,r:s.r,t:s.t,t0:s.t,d:s.d,tk:0,o:u});return 1}
 if(s.oil){snd(u.c.ss,u.x,u.z);VFX.oilSpray(u,a);const gid=++OID;let n=0;for(let i=0;i<s.oil;i++){const d=s.st+i*s.sp,x=u.x+Math.cos(a)*d,z=u.z+Math.sin(a)*d;if(hit(x,z,.3))break;mkZone({k:'oil',gid,x,z,r:s.r,t:s.t,t0:s.t,d:s.d,ft:s.ft,o:u,vi:n});n++}if(!n)mkZone({k:'oil',gid,x:u.x,z:u.z,r:s.r,t:s.t,t0:s.t,d:s.d,ft:s.ft,o:u});return 1}
 if(s.zone){const p=tgt(u,a,s.rng);snd(u.c.ss,p.x,p.z);mkZone({k:s.zone,x:p.x,z:p.z,r:s.r,t:s.t,t0:s.t,d:s.d,tk:0,o:u});return 1}
 if(s.mine){snd(u.c.ss,u.x,u.z);for(let i=0;i<s.mine;i++){const m=fpt(u.x,u.z,a+(i-(s.mine-1)/2)*.6,s.rng*(i==1?.55:.9));mkZone({k:'mine',x:m.x,z:m.z,t:s.t,d:s.d,aoe:s.aoe,a:.7,o:u,br:s.brk})}return 1}
 if(s.tur){const p=fpt(u.x,u.z,a,1.6);snd(u.c.ss,p.x,p.z);mkZone({k:'tur',x:p.x,z:p.z,t:s.t,d:s.d,rg:8,fc:.3,o:u});return 1}
 if(s.leap){const p=aimDist==null?tgt(u,a,s.rng):leapEnd(u,a,Math.max(1,Math.min(s.rng,aimDist)));u.lp={t:0,T:Math.max(.75,.55+Math.hypot(p.x-u.x,p.z-u.z)*.06),sx:u.x,sz:u.z,ex:p.x,ez:p.z,s};snd(u.c.id===17?'mahiLeap':'goeLeap',u.x,u.z);   /* 遠くへ跳ぶほど長く滞空 */VFX.leapStart(u,s);return 1}
 if(s.chain){if(!chain(u,a,s))u.sup=100;return 1}
 return 0}
/* ============ ジェシー ============
   通常攻撃：敵・パワーボックス・金庫に当たると、近くの敵かパワーボックスへ跳ね返る(jBounce)。ダメージは跳ね返るごとに jk 倍。必殺技チャージは最初の1発だけ
   必殺技：着地点にタレット(u.tur)ができる(scrapLand→mkTur)。タレットは持ち主(u.sow)の味方ユニットで、自動で撃つ(turAI)。
     ダメージ・撃破は持ち主のものとして数える(dmg の o.sow の処理)。壊されるか、もう一度必殺技を使うまで残る */
function mkScrapBall(){const g=new T.Group(),pv=new T.Group();g.add(pv);g.userData.pv=pv;P(pv,SP,0x9aa6b8,0,0,0,[.3,.3,.3],{e:.15});P(pv,CY,0xffb13b,0,0,0,[.34,.12,.34],{e:.3});P(pv,BX,0xd04a3a,.16,.1,0,[.12,.12,.12]);P(pv,BX,0x55d0ff,-.1,-.1,.14,[.1,.1,.1],{e:1,no:1});return g}
/* 壁にさえぎられていないか(弾が通れるか) */
function jLos(x0,z0,x1,z1){const d=Math.hypot(x1-x0,z1-z0),n=Math.max(1,Math.ceil(d/.3));for(let i=1;i<n;i++){const k=i/n;if(bsolid(x0+(x1-x0)*k,z0+(z1-z0)*k))return false}return true}
function jBounce(b,e){
 const o=b.o;if(!(b.jn>0)||!o)return;
 /* 跳ね返り先：射程(jr)内の一番近い敵・パワーボックス。誰もいなければ、一番近い敵(距離は問わない。ブッシュに隠れた敵は除く)の方向へ飛ばす */
 const ok=q=>q!==e&&q.team!=o.team&&q.alive&&!q.lp&&!q.cc&&!b.h.has(q)&&vis(q,o);
 let t=null,bd=b.jr;
 for(const q of U){if(!ok(q))continue;const d=Math.hypot(q.x-e.x,q.z-e.z);if(d<bd&&jLos(e.x,e.z,q.x,q.z)){bd=d;t=q}}
 let rng=bd+1.2;
 if(!t){bd=Infinity;for(const q of U){if(q.isBox||!ok(q))continue;const d=Math.hypot(q.x-e.x,q.z-e.z);if(d<bd){bd=d;t=q}}rng=b.jr+1.2}
 if(!t)return;
 const a=Math.atan2(t.z-e.z,t.x-e.x);
 bul(o,{d:Math.round(b.d*b.jk),v:b.jv,rng,size:b.z0,child:1},a,e.x,e.z);
 const nb=B[B.length-1];nb.h=new Set(b.h);nb.sbn=1;nb.jc=1;nb.jn=b.jn-1;nb.jk=b.jk;nb.jr=b.jr;nb.jv=b.jv;
 fx(e.x,.9,e.z,mtHex(0x8ae8ff,VFX.skH(o)),6);snd('jessieBounce',e.x,e.z,.6)}   /* 跳ね返りは通常攻撃なのでスキンの色(敵はskHが0で元の色) */
function mkTur(o,x,z,s){
 const u=mkUnit(o.c.id,o.team,o.si,false,o.c.id+'t');
 u.c={...o.c,hv:1,hr:.6,rgd:1e9,dr:0};   /* 吹き飛ばされない・自然回復しない・当たり判定は少し大きめ */
 u.sow=o;u.tur=1;u.x=x;u.z=z;u.pk={x,z};u.iv={x:0,z:0};u.root.position.set(x,0,z);
 u.mx=u.hp=s.thp;u.nm='タレット';u.ammo=0;u.acd=0;u.sup=0;u.rsh=0;u.bk='';u.dir=o.dir;u.tcd=.5;u.goto=null;
 return u}
function scrapLand(b){
 const o=b.o,s=b.scr;snd('jessieLand',b.tx,b.tz);
 let x=b.tx,z=b.tz;
 if(hit(x,z,.5)){let ok=0;for(let r=.5;r<=2.5&&!ok;r+=.5)for(let k=0;k<8;k++){const a=k*Math.PI/4,px=b.tx+Math.cos(a)*r,pz=b.tz+Math.sin(a)*r;if(!hit(px,pz,.5)){x=px;z=pz;ok=1;break}}if(!ok){x=o.x;z=o.z}}
 for(let i=U.length-1;i>=0;i--){const q=U[i];if(q.tur&&q.sow===o)shKill(q,1)}   /* 前のタレットは消える(1体まで) */
 mkTur(o,x,z,s);
 fx(x,.5,z,0xffc040,16);VFX.ring(x,z,.3,1.6,.4,0xffc040,.9);
 if(Math.hypot(x-P0.x,z-P0.z)<10)shake=Math.max(shake,.2)}
function turBreak(u){fx(u.x,.8,u.z,0xffc040,22);fx(u.x,.5,u.z,0xffffff,10);VFX.ring(u.x,u.z,.3,2,.4,0xffc040,.9);snd('jessieBreak',u.x,u.z)}
function turAI(u,dt){
 const o=u.sow,s=o&&o.c.s;if(!s||!s.scrappy)return;
 u.mvg=0;u.tcd=(u.tcd||0)-dt;
 let e=null,bd=s.tr;   /* 一番近い敵(壁の向こう・ブッシュの中は狙わない) */
 for(const q of U){if(q.team==u.team||!q.alive||q.lp||q.cc||q.isBox)continue;const d=Math.hypot(q.x-u.x,q.z-u.z);if(d<bd&&vis(q,u)&&jLos(u.x,u.z,q.x,q.z)){bd=d;e=q}}
 if(!e)return;
 const a=Math.atan2(e.z-u.z,e.x-u.x);u.dir=a;
 if(u.tcd>0)return;
 u.tcd=s.ti;u.fa=Math.max(u.fa,.25);u.rc=.1;
 snd('jessieTur',u.x,u.z,.5);
 bul(u,{d:s.td,v:s.tv,rng:s.tr+.3,size:.16,tb:1},a);
 B[B.length-1].sbn=1}   /* タレットの弾では必殺技はたまらない */
/* ============ サイクス：触手 ============
   ◆通常攻撃「這いより触手」：狙った地点に、少し遅れて(dl秒後)触手が生える。触手そのものにダメージは無い。
     rng=射程(マス) / dl=生えるまでの遅れ(秒) / r=狙いの円・足もとの水たまりの大きさ(マス) / max=マップに残せる触手の数
     (超えると古い順に崩れて消える。崩れる時にダメージは無い) / lw=エイム線の太さ / v=ボットが「動く敵の少し先」を狙うための目安の速さ
   ◆必殺技「触手乱舞」：★常にチャージ済み(sup は 100 のまま)。マップにある自分の触手を、自分に近い順に起動する。1本目はすぐ、次からは gap 秒おき。
     起動した触手は回転して、触手から ar マス以内の敵に d ダメージ(範囲ダメージ)。攻撃し終えた触手は、そのまま崩れて消える(音なし)。
     同じ敵が cmw 秒以内にまた触手のダメージを受けると、そのたびに +cmb ダメージ(最大 cmx 回ぶん重なる)。
     d=ダメージ / cmb=連続ヒットの追加ダメージ / cmw=連続ヒットになる時間(秒) / cmx=追加が重なる最大回数
     ar=範囲(マス) / gap=次の触手を起動するまでの間隔(秒)
     wd=ふりかぶり(秒) / sw=回転の時間(秒) / ht=回転の何割のところでダメージが出るか(0〜1) / rt=回転のあとに元の姿勢へ戻る時間(秒)
     cd=必殺技を撃ち終わってから、また使えるまでの秒数(0=すぐ。0より大きいとボタンのゲージが cd 秒かけて溜まる)
   ★触手の持ち主がやられると、その触手は崩れる。ラウンドの切り替え・試合終了でも消える(clearField → tentClear)。
   ★見た目：tnBuild(曲がる管の形) / tnSkin(水色の肌＋黒い丸の吸盤) / tnPud(足もとの水たまり)。キャラ本体のモデルは未作成(透明)。作る時は HQ[26] か GOD[26] を追加する。 */
const TNT=[],TN={N:16,M:14,L:2.7,R0:.4,ST:[.24,.42,.59,.74,.86]};let TNID=0,TNTX=null,TNPD=null,TNTXR=null,TNPDR=null;   /* …R＝敵のサイクス用(赤)。味方・自分は従来の水色 */
const TNA={b0:1.3,b1:-.5,lm:1.1,lg:.38},TNK=28;   /* 回転(薙ぎ払い)中の姿勢：根もとの傾き(1.3＝ほぼ水平に倒れ込む) / 先端までの傾きの変化(マイナス＝先がくるんと持ち上がる) / 長さの倍率 / 先端の遅れ(ムチのしなり) */
const tnR=x=>TN.R0*Math.pow(Math.max(0,1-x*.97),.82)+.03*(1-x),   /* 触手の太さ(半径)：根もとが太く、先が細い */
 tnE=k=>k<=0?0:k>=1?1:k*k*(3-2*k),   /* なめらかな 0→1 */
 tnB=k=>{if(k<=0)return 0;if(k>=1)return 1;const c=1.9;return 1+(c+1)*Math.pow(k-1,3)+c*Math.pow(k-1,2)},   /* 行き過ぎてから戻る(生える時のぷるん) */
 tnL=(a,b,k)=>a+(b-a)*k,
 TNI=(()=>{const N=TN.N,M=TN.M,ix=[];for(let i=0;i<N;i++)for(let j=0;j<M;j++){const a=i*(M+1)+j,b=a+1,c=a+M+1,d=c+1;ix.push(a,b,c,b,d,c)}return ix})(),
 TNPG=new T.PlaneGeometry(2,2).rotateX(-Math.PI/2);
/* 触手の形：根もと(0,0,0)から上へ伸びる、先ほど細い管。角度 th(x)=「縦からの傾き」を先へ向かって積み重ねて曲線にする。
   o={lm:長さの倍率 / b0:根もとの傾き / b1:先端までの傾きの変化 / w:くねりの大きさ / ph:くねりの位相 / rs:太さの倍率 / lg:先端の横の遅れ(ムチ)}
   P={pos,nrm}(Float32Array)に書き込み、先端の位置を返す。面の向き：j=0 が「吸盤のある面(+z側)の裏」、j=M/2 が吸盤の面 */
function tnBuild(P,o){const N=TN.N,M=TN.M,L=TN.L*Math.max(.02,o.lm),ds=L/N,pos=P.pos,nrm=P.nrm,lg=o.lg||0;let px=0,py=-.04,k=0;
 for(let i=0;i<=N;i++){const x=i/N,th=o.b0+o.b1*x+o.w*Math.sin(o.ph+3.2*x)*Math.min(1,x*2.2),sn=Math.sin(th),cs=Math.cos(th),
   r=(i==N?.012:i==0?.02:tnR(x))*o.rs,pz=-lg*L*x*x,dr=Math.max(-3,Math.min(0,(tnR(Math.min(1,x+1/N))-tnR(x))*o.rs/Math.max(ds,.25)));
  for(let j=0;j<=M;j++){const f=(j/M-.5)*Math.PI*2,sf=Math.sin(f),cf=Math.cos(f),dx=sf*cs,dy=-sf*sn,dz=cf;
   pos[k]=px+r*dx;pos[k+1]=py+r*dy;pos[k+2]=pz+r*dz;
   let nx=dx-dr*sn,ny=dy-dr*cs,nz=dz;const l=Math.hypot(nx,ny,nz)||1;nrm[k]=nx/l;nrm[k+1]=ny/l;nrm[k+2]=nz/l;k+=3}
  px+=ds*sn;py+=ds*cs}
 return{x:px,y:py}}
/* 触手の肌：水色。吸盤＝白いふちの黒い丸(参考画像)を、吸盤の面(u=.5)に縦に並べる。丸く見えるように、太さに合わせて楕円で描く */
function tnSkin(r){if(r?TNTXR:TNTX)return r?TNTXR:TNTX;
 const C=r?{g:['#9a1620','#c52a30','#ff6a5c'],hi:'rgba(255,170,150,.22)',lo:'rgba(80,0,16,.34)',ring:'rgba(255,205,195,.45)',rim:'#fff5f2',dot:'rgba(255,150,130,.5)'}:{g:['#139a98','#26bdb4','#5fe3d6'],hi:'rgba(140,255,240,.22)',lo:'rgba(0,60,80,.34)',ring:'rgba(190,255,245,.45)',rim:'#f4fffb',dot:'rgba(130,255,240,.5)'};   /* r=敵(赤) */
 const W=256,H=512,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
 let g=x.createLinearGradient(0,0,W,0);g.addColorStop(0,C.g[0]);g.addColorStop(.25,C.g[1]);g.addColorStop(.5,C.g[2]);g.addColorStop(.75,C.g[1]);g.addColorStop(1,C.g[0]);x.fillStyle=g;x.fillRect(0,0,W,H);
 g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,C.hi);g.addColorStop(.35,'rgba(0,0,0,0)');g.addColorStop(1,C.lo);x.fillStyle=g;x.fillRect(0,0,W,H);   /* 先ほど明るく、根もとほど深い色 */
 TN.ST.forEach((v,i)=>{const r=tnR(v),rs=.46*r*(i==TN.ST.length-1?.78:1),hw=rs*W/(2*Math.PI*r),hh=rs*H/TN.L,cx=W/2,cy=(1-v)*H;
  const el=(k,f,s,w)=>{x.beginPath();x.ellipse(cx,cy,hw*k,hh*k,0,0,Math.PI*2);if(f){x.fillStyle=f;x.fill()}if(s){x.strokeStyle=s;x.lineWidth=w;x.stroke()}};
  el(1.6,C.ring);el(1.24,null,C.rim,3.4);el(1,'#07131b');
  x.beginPath();x.ellipse(cx-hw*.28,cy-hh*.32,hw*.3,hh*.22,0,0,7);x.fillStyle=C.dot;x.fill()});
 const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=AN;t.wrapS=T.RepeatWrapping;if(r)TNTXR=t;else TNTX=t;return t}
/* 足もとの水たまり：水色のぬめり。ふちは明るく、中心(触手の根もと)は深い色の穴 */
function tnPud(r){if(r?TNPDR:TNPD)return r?TNPDR:TNPD;
 const C=r?{g:['#6a0b14','#b71f2a','#dc4650','#f89898'],ed:'rgba(78,6,14,.9)',in:'rgba(62,5,12,.6)',gl:'rgba(255,235,232,.55)'}:{g:['#0b6a74','#1fb7b3','#46dccf','#98f8ea'],ed:'rgba(6,66,78,.9)',in:'rgba(5,48,62,.6)',gl:'rgba(230,255,252,.55)'};   /* r=敵(赤) */
 const S=256,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d'),cx=S/2,cy=S/2;
 const blob=(r,wob,ph)=>{x.beginPath();for(let i=0;i<=72;i++){const a=i/72*Math.PI*2,k=1+wob*(Math.sin(a*3+ph)*.55+Math.sin(a*5+2+ph)*.3+Math.sin(a*8+1)*.15);const px=cx+Math.cos(a)*r*k,py=cy+Math.sin(a)*r*k;i?x.lineTo(px,py):x.moveTo(px,py)}x.closePath()};
 blob(S*.455,.07,.6);let g=x.createRadialGradient(cx,cy,S*.04,cx,cy,S*.47);g.addColorStop(0,C.g[0]);g.addColorStop(.42,C.g[1]);g.addColorStop(.8,C.g[2]);g.addColorStop(1,C.g[3]);x.fillStyle=g;x.fill();
 x.lineWidth=6;x.strokeStyle=C.ed;x.stroke();
 blob(S*.3,.09,2.1);x.fillStyle=C.in;x.fill();
 x.fillStyle=C.gl;[[.62,-.5,.05],[.22,-.74,.035],[-.7,.18,.04],[-.28,.7,.03]].forEach(([a,b,r])=>{x.beginPath();x.ellipse(cx+a*S*.5,cy+b*S*.5,r*S*1.15,r*S*.75,.5,0,7);x.fill()});   /* つやのつぶ */
 const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=AN;if(r)TNPDR=t;else TNPD=t;return t}
const tnFx=(t,k,raw)=>{const c=t.rd?[0xff7a6a,0xd02a2a,0xff6a5a,0xff4a3a][k]:[0x6ff0e0,0x1fb7b3,0x7ff5e6,0x45f0e0][k];return raw||!t.h?c:mtHex(c,t.h)};   /* 触手まわりの粒・リングの色。0=粒 1=濃い粒 2=生える輪 3=攻撃の輪。敵は赤 */
/* スキンの「通常攻撃の色」(GSK の fx)：触手の肌・足もとの水たまりの絵を、色相をずらして作り直す(色相ごとに使い回す)。t.h＝撃った人のスキンの色相(敵は0＝赤いまま) */
const TNH={};
function tnHue(kind,r,h){const k=kind+(r?'r':'b')+skKey(h);if(TNH[k])return TNH[k];
 const src=(kind==='s'?tnSkin:tnPud)(r).image,cv=document.createElement('canvas');cv.width=src.width;cv.height=src.height;cv.getContext('2d').drawImage(src,0,0);mtTexHue(cv,h);
 const t=new T.CanvasTexture(cv);t.encoding=T.sRGBEncoding;t.anisotropy=AN;if(kind==='s')t.wrapS=T.RepeatWrapping;return TNH[k]=t}
const tentWarm=()=>{tnSkin();tnPud();tnSkin(1);tnPud(1)};   /* 水色(自分・味方)と赤(敵)の両方を先に作っておく */
/* 薙ぎ払いの軌跡：地面に敷く三日月のリボン(縁は水色・芯は暗い色)。先端の角度 phi から、うしろへ span ラジアン分(うしろほど薄い)。r0〜r1 が内〜外の半径、a が濃さ */
function tnTr(P,phi,span,r0,r1,a){for(let i=0;i<=TNK;i++){const k=i/TNK,f=phi-span*k,c=Math.cos(f),s=Math.sin(f),al=a*Math.pow(1-k,1.35),j=i*6;
 P.pos[j]=c*r0;P.pos[j+1]=0;P.pos[j+2]=s*r0;P.pos[j+3]=c*r1;P.pos[j+4]=0;P.pos[j+5]=s*r1;P.al[i*2]=al;P.al[i*2+1]=al}}
function tnTrMat(r){return new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
 vertexShader:`attribute float al;attribute float v;varying float vA;varying float vV;void main(){vA=al;vV=v;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying float vA;varying float vV;void main(){vec3 col=mix(vec3(.07,.04,.17),${r?'vec3(1.,.42,.36)':'vec3(.5,1.,.94)'},smoothstep(.35,1.,vV));float e=smoothstep(0.,.15,vV)*(1.-smoothstep(.92,1.,vV));gl_FragColor=vec4(col,vA*e*.8);}`})}
/* 触手1本ぶんの見た目(足もとの水たまり＋曲がる触手＋範囲の警告リング)を作る */
function tentVis(t){const o=t.o,g=new T.Group(),rd=o.team!==P0.team?1:0,h=rd?0:(VFX.skH(o)||0);t.rd=rd;t.h=h;g.position.set(t.x,0,t.z);   /* rd=敵のサイクスの触手(赤) */
 const pud=new T.Mesh(TNPG,new T.MeshBasicMaterial({map:h?tnHue('p',rd,h):tnPud(rd),transparent:true,depthWrite:false,opacity:0}));pud.position.y=.055;pud.renderOrder=2;pud.scale.setScalar(.01);g.add(pud);
 const arm=new T.Group(),N=TN.N,M=TN.M,n=(N+1)*(M+1),P={pos:new Float32Array(n*3),nrm:new Float32Array(n*3)},uv=new Float32Array(n*2);g.add(arm);
 for(let i=0;i<=N;i++)for(let j=0;j<=M;j++){const k=(i*(M+1)+j)*2;uv[k]=j/M;uv[k+1]=i/N}
 const geo=new T.BufferGeometry(),uva=new T.BufferAttribute(uv,2).setUsage(T.DynamicDrawUsage);geo.setAttribute('position',new T.BufferAttribute(P.pos,3).setUsage(T.DynamicDrawUsage));geo.setAttribute('normal',new T.BufferAttribute(P.nrm,3).setUsage(T.DynamicDrawUsage));geo.setAttribute('uv',uva);geo.setIndex(TNI);
 const mt=tmat(0xffffff,{gl:.95,rim:.3});mt.map=h?tnHue('s',rd,h):tnSkin(rd);const mesh=new T.Mesh(geo,mt);mesh.frustumCulled=false;mesh.castShadow=true;const ol=new T.Mesh(geo,olm(.028));ol.frustumCulled=false;mesh.add(ol);arm.add(mesh);
 const wf=new T.Mesh(MKF,new T.MeshBasicMaterial({color:0xff4a3a,transparent:true,opacity:.14,depthWrite:false})),wr=new T.Mesh(MKR,new T.MeshBasicMaterial({color:0xff4a3a,transparent:true,opacity:.7,depthWrite:false})),warn=new T.Group();warn.add(wf,wr);warn.position.y=.075;warn.visible=false;g.add(warn);
 const K=TNK,TP={pos:new Float32Array((K+1)*6),al:new Float32Array((K+1)*2)},tg=new T.BufferGeometry(),tv=new Float32Array((K+1)*2),ti=[];
 for(let i=0;i<=K;i++){tv[i*2]=0;tv[i*2+1]=1}for(let i=0;i<K;i++){const a=i*2;ti.push(a,a+1,a+2,a+1,a+3,a+2)}
 tg.setAttribute('position',new T.BufferAttribute(TP.pos,3).setUsage(T.DynamicDrawUsage));tg.setAttribute('al',new T.BufferAttribute(TP.al,1).setUsage(T.DynamicDrawUsage));tg.setAttribute('v',new T.BufferAttribute(tv,1));tg.setIndex(ti);
 const tr=new T.Mesh(tg,tnTrMat(rd));tr.frustumCulled=false;tr.renderOrder=3;tr.position.y=.09;tr.visible=false;g.add(tr);
 t.g=g;t.pud=pud;t.arm=arm;t.P=P;t.geo=geo;t.mt=mt;t.warn=warn;t.wf=wf;t.wr=wr;t.tr=tr;t.TP=TP;t.UV=uv;t.uva=uva;t.uo=0;gs.add(g)}
function tentFree(t){if(!t.g)return;gs.remove(t.g);t.geo.dispose();t.mt.dispose();t.tr.geometry.dispose();t.tr.material.dispose();t.pud.material.dispose();t.wf.material.dispose();t.wr.material.dispose();t.g=null}
function tentClear(){for(const t of TNT)tentFree(t);TNT.length=0;for(const u of U){u.tcu=0;u.tsb=0}}
/* 通常攻撃：着地点(壁の中なら手前)を決めて、「生える前の水たまり」を作る。dl 秒たつと生える(tentEmerge) */
function tentFire(u,s,ang,aimDist){const D=aimDist==null?s.rng:Math.max(.8,Math.min(s.rng,aimDist)),p=fpt(u.x,u.z,ang,D);
 snd('tentFire',u.x,u.z);u.fa=Math.max(u.fa,.4);u.rc=.15;
 const t={o:u,x:p.x,z:p.z,st:'pre',age:0,born:0,seed:Math.random()*6.28,yaw:(Math.random()-.5)*1.1,qt:null,hd:0,id:++TNID};tentVis(t);TNT.push(t);fx(p.x,.12,p.z,tnFx(t,0),4)}
/* 生える：マップに最大 max 本。超える時は一番古い触手から崩れる */
function tentEmerge(t){const o=t.o,a=o.c.a,mine=TNT.filter(q=>q.o===o&&q!==t&&q.st!=='pre'&&q.st!=='die').sort((x,y)=>x.born-y.born);
 while(mine.length>=a.max)tentBreak(mine.shift());
 t.st='grow';t.age=0;t.born=tm;snd('tentGrow',t.x,t.z);VFX.ring(t.x,t.z,.2,a.r*1.5,.4,tnFx(t,2),.85);fx(t.x,.3,t.z,tnFx(t,0),14);fx(t.x,.5,t.z,0xffffff,5);
 if(Math.hypot(t.x-P0.x,t.z-P0.z)<8)shake=Math.max(shake,.12)}
/* 崩れて消える(ダメージなし) */
function tentBreak(t,quiet){if(t.st==='die')return;t.st='die';t.age=0;t.qt=null;t.hd=1;if(t.warn)t.warn.visible=false;if(!quiet)snd('tentBreak',t.x,t.z,.8);fx(t.x,.6,t.z,tnFx(t,0),12);fx(t.x,.3,t.z,tnFx(t,1),8)}
/* 必殺技を撃てるか：触手が1本以上あって、起動の最中ではなく、クールダウン中でもない */
function tentReady(u){if(u.tcu&&tm<u.tcu)return false;let n=0;for(const t of TNT){if(t.o!==u)continue;if(t.qt!=null||t.st==='act')return false;if(t.st==='grow'||t.st==='idle')n++}return n>0}
/* 必殺技：自分に近い順に並べて、1本目はすぐ・次からは gap 秒おきに起動(tntUpd の qt) */
function tentGo(u,s){const L=TNT.filter(t=>t.o===u&&(t.st==='grow'||t.st==='idle')&&t.qt==null).sort((a,b)=>Math.hypot(a.x-u.x,a.z-u.z)-Math.hypot(b.x-u.x,b.z-u.z));
 L.forEach((t,i)=>{t.qt=tm+i*s.gap});if(L.length)snd('tentCall',u.x,u.z);u.fa=Math.max(u.fa,.5);u.rc=.15;return 1}
function tentStart(t){t.st='act';t.age=0;t.qt=null;t.hd=0;snd('tentSwing',t.x,t.z);
 const c=t.o.team!==P0.team?0xff4a3a:0x45f0e0;t.wf.material.color.setHex(c);t.wr.material.color.setHex(c)}
/* 回転の途中(ht)で、触手から ar マス以内の敵に範囲ダメージ。連続ヒットで追加ダメージ */
function tentHit(t){const o=t.o,s=o.c.s,R=s.ar;snd(U.some(e=>e.team!=o.team&&e.alive&&!e.lp&&Math.hypot(e.x-t.x,e.z-t.z)<=R)?'tentHit':'tentSlam',t.x,t.z);   /* 敵に当たる時=sy2.mp3 / 空振り=従来の音 */
 VFX.ring(t.x,t.z,.6,R,.35,tnFx(t,3,1),.8);fx(t.x,.4,t.z,tnFx(t,0,1),12);if(Math.hypot(t.x-P0.x,t.z-P0.z)<11)shake=Math.max(shake,.28);
 if(HS)hsAoe(t.x,t.z,R,s.d,o,0);
 for(const e of U){if(e.team==o.team||!e.alive||e.lp)continue;const dx=e.x-t.x,dz=e.z-t.z;if(Math.hypot(dx,dz)>R)continue;
  let d=s.d;if(!e.isBox){const c=e.tcb;let n=0;if(c&&c.o===o&&tm-c.t<=s.cmw)n=Math.min(s.cmx,c.n+1);e.tcb={o,t:tm,n};d+=n*s.cmb;if(n>0)fx(e.x,1.4,e.z,0xffe27a,6)}
  dmg(e,d,o);fx(e.x,.9,e.z,tnFx(t,0,1),8)}}
/* 毎フレーム：状態の進行と見た目 */
function tntUpd(dt){
 for(const u of U){const s=u.c.s;if(!s||!s.tentAct)continue;
  const busy=TNT.some(t=>t.o===u&&(t.qt!=null||t.st==='act'));if(u.tsb&&!busy&&s.cd>0)u.tcu=tm+s.cd;u.tsb=busy;   /* 撃ち終わったらクールダウン開始 */
  u.sup=s.cd>0&&u.tcu&&tm<u.tcu?Math.max(0,100*(1-(u.tcu-tm)/s.cd)):100}   /* ★常にチャージ済み(cd>0 の時だけ、ボタンのゲージが溜まっていく) */
 for(let i=TNT.length-1;i>=0;i--){const t=TNT[i],o=t.o,a=o.c.a,s=o.c.s;t.age+=dt;
  if(!o.alive&&t.st!=='die'){if(t.st==='pre'){tentFree(t);TNT.splice(i,1);continue}tentBreak(t)}
  if(t.st==='pre'){if(t.age>=a.dl)tentEmerge(t);else if(Math.random()<dt*14)fx(t.x+(Math.random()-.5)*a.r,.1,t.z+(Math.random()-.5)*a.r,tnFx(t,0),1)}
  else if(t.st==='grow'){if(t.age>=.4)t.st='idle'}
  if((t.st==='grow'||t.st==='idle')&&t.qt!=null&&tm>=t.qt)tentStart(t);
  if(t.st==='act'){if(!t.hd&&t.age>=s.wd+s.sw*s.ht){t.hd=1;tentHit(t)}if(t.age>=s.wd+s.sw+s.rt){t.warn.visible=false;tentBreak(t,1)}}   /* 攻撃し終えた触手は、音なしでそのまま崩れて消える */
  tentDraw(t);
  if(t.st==='die'&&t.age>=.55){tentFree(t);TNT.splice(i,1)}}}
function tentDraw(t){const a=t.o.c.a,s=t.o.c.s,ph=tm*2.4+t.seed,sw=Math.sin(ph),q=t.age;
 let lm=1,b0=.3,b1=-.7,w=.28,rs=1,yaw=t.yaw,pu=1,po=.92,pp=ph,lag=0,tr=0,spn=0,ro=0;
 if(t.st==='pre'){const k=Math.min(1,q/a.dl);lm=.02;pu=.2+.8*tnE(k)+.04*Math.sin(q*30);po=.3+.6*k}
 else if(t.st==='grow'){const g=Math.min(1,q/.4);lm=tnB(g);b0=.3+(1-g)*.5;w=.28*g;rs=.75+.25*tnE(g);pu=1+.12*Math.sin(g*Math.PI)}
 else if(t.st==='act'){const wd=s.wd,sd=s.sw,rt=s.rt;
  if(q<wd){const k=tnE(q/wd);b0=tnL(.3,-.55,k);b1=tnL(-.7,.75,k);w=tnL(.28,.1,k);lm=tnL(1,.8,k);rs=tnL(1,1.08,k)}   /* ためる：のけぞって縮む */
  else if(q<wd+sd){const k=(q-wd)/sd,lp=tnE(Math.min(1,k/.22)),om=6*k*(1-k)*Math.PI*2/sd,fd=tnE(Math.min(1,k/.15))*(1-tnE(Math.max(0,(k-.82)/.18)));
   b0=tnL(-.55,TNA.b0,lp);b1=tnL(.75,TNA.b1,lp);w=.14+.1*Math.sin(k*Math.PI);pp=ph+k*14;lm=tnL(.8,TNA.lm,lp)+.06*Math.sin(k*Math.PI);rs=tnL(1.08,.95,lp);ro=.25*lp;
   lag=TNA.lg*tnE(Math.min(1,k/.4))*(1-tnE(Math.max(0,(k-.85)/.15)));yaw=t.yaw-Math.PI*2*tnE(k);tr=.9*fd;spn=Math.min(2.4,om*.09)}   /* たたきつけながら1周する：先端が遅れてムチのようにしなる＋地面に三日月の軌跡 */
  else{const k=tnE(Math.min(1,(q-wd-sd)/rt));b0=tnL(TNA.b0,.3,k);b1=tnL(TNA.b1,-.7,k);w=tnL(.14,.28,k);pp=ph+14*(1-k);lm=tnL(TNA.lm,1,k);rs=tnL(.95,1,k);ro=.25*(1-k);yaw=t.yaw-Math.PI*2}
  pu=1.02;if(t.warn.visible||!t.hd){t.warn.visible=!t.hd;if(!t.hd){t.warn.scale.set(s.ar,1,s.ar);t.wr.material.opacity=.5+.3*Math.sin(tm*28)}}}
 else if(t.st==='die'){const g=Math.min(1,q/.5);lm=Math.max(.02,1-tnE(g)*.98);b0=.3+g*.9;b1=-.7-g*.3;w=.28+g*.4;rs=1-.35*g;pu=1-.6*g;po=.92*(1-g)}
 else{lm=1+.02*Math.sin(ph*1.7);b0=.3+.07*sw;b1=-.7+.12*Math.sin(ph*.8+1);w=.28+.07*Math.sin(ph*.6);pu=1+.025*Math.sin(ph*1.3)}
 t.arm.visible=t.st!=='pre';
 if(t.st!=='pre'){const tip=tnBuild(t.P,{lm,b0,b1,w,ph:pp,rs,lg:lag});t.geo.attributes.position.needsUpdate=true;t.geo.attributes.normal.needsUpdate=true;t.arm.rotation.y=yaw;
  if(Math.abs(ro-t.uo)>.002||(ro===0&&t.uo!==0)){t.uo=ro;const M=TN.M,U=t.UV;for(let i=0;i<=TN.N;i++)for(let j=0;j<=M;j++)U[(i*(M+1)+j)*2]=j/M+ro;t.uva.needsUpdate=true}   /* 薙ぎ払いの間は、吸盤の面が上を向く(参考動画) */
  if(tr>0){const R1=Math.min(tip.x*1.02,s.ar+.15);tnTr(t.TP,-yaw,spn,Math.max(.4,R1*.66),R1,tr);t.tr.geometry.attributes.position.needsUpdate=true;t.tr.geometry.attributes.al.needsUpdate=true;t.tr.visible=true}else if(t.tr.visible)t.tr.visible=false}
 const wob=.04*Math.sin(tm*5+t.seed);t.pud.scale.set(Math.max(.01,pu*a.r*(1+wob)),1,Math.max(.01,pu*a.r*(1-wob)));t.pud.material.opacity=po}

/* ============ サンダーフロッグ ============
   数値：HP3500 / 移動2.5マス/秒 / 射程8.67マス / カエルの速さ11.67マス/秒（本家の表示どおり）。モデルは未設定(透明)。ガジェット・スターパワーなし。
   ◆通常攻撃「トライアングルトリック」(2発で1セット。a.am=2)
     1発目：カエルが狙った地点へジャンプして着地。着地点の周囲(fr マス)の敵に d ダメージ。そのまま hold 秒その場で待つ(待っている間だけ2発目が使える)。
     2発目：2匹目のカエルがジャンプして着地(ここも d ダメージ)。tw0 秒後、「1匹目・2匹目・自分」を結ぶ三角形に電撃が走る。
            三角形の中の敵に td ダメージ。三角形の辺のそば(tw マス以内)の敵には te ダメージ(辺のほうが大きい。足し算ではなく大きいほう)。
            そのあと2匹のカエルは自分のところへジャンプして戻る(rt 秒)。2発目を撃たずに hold 秒たつと、1匹目だけ戻る。
     d=カエルのダメージ / td=三角形の中のダメージ / te=三角形の辺のダメージ / fr=カエルの着地の範囲(マス) / tw=辺の太さ(マス) / v=カエルの速さ(マス/秒)
     ★a.lob=1 は「ボットが壁越しに狙える投げ物として扱う」のと、エイムの円の表示を借りるための印。弾(B)は作らず、カエルは下の FRG で動かす。
     ★1ヒット＝必殺技チャージ1回ぶん(dmg の h=1)。カエルの着地・三角形はそれぞれ1ヒット。
   ◆必殺技「サンダーステーク」：5本の杭を1本ずつ置く → 置き終わると電撃が1本目から順に杭へ走る → 最後の杭に届くと全部の杭が爆発して消える
     ・1回目に必殺技を撃つと u.stk(杭の状態)ができ、必殺技は「チャージ済みのまま」(u.sup=100)。もう一度撃つたびに次の杭を置く(狙った場所・射程 rng まで)。
       n 本目(最後)を置くと sup が0になる。最初の杭から lim 秒たっても置き終わっていなければ、その時点の杭で電撃を始める。
     ・電撃：zv(マス/秒)で杭から杭へ移動。通り道(頭が通った所から zr マス以内)の敵に d ダメージ(同じ敵には1回だけ)。
     ・爆発：最後の杭に届いて bw 秒後、すべての杭が爆発。どれかの杭から er マス以内の敵に xd ダメージ(同じ敵には1回だけ)。杭の足もとの円＝爆発の範囲。
     ・やられると杭はその場で消える。ラウンドの切り替え・試合終了でも消える(clearField → frogClear)。ボットは frogUpd の中で、敵を囲むように残りの杭を置く(stkBotPut)。
   ★見た目：投げるのは銅の避雷針(frMk)。名前の frog…／カエル は最初の設計のなごりで、中身は「避雷針」のこと(変数名・音の名前は変更なし)。
   ★ユニットに付ける変数：u.frgW(待っているカエル) / u.stk(杭の状態)。※ u.fg はゲーム本体のHPバーなので使わない。
   ★見た目：カエル(frMk)・杭(stMk)・杭どうしを結ぶ光(stLink)。電撃・光る三角形・着地・爆発などのエフェクトは vfx.js の「サンダーフロッグ」の章(VFX.fbolt / ftri / ftriMk / fland / fhit / fnode / fboom など)。
   　エイム中の三角形の予告は frAimUpd(VFX.ftriMk の光る面)。2発目を撃ったあと、ためのあいだ(tw0)にも同じ光る面が出て、頂点がパチパチする。 */
const FRG=[],FRT=[];let FRK=null,FRA=null;
const frHr=e=>e.c&&e.c.hr!=null?e.c.hr:.4;
const frD2=(px,pz,ax,az,bx,bz)=>{const dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz;let t=l>1e-9?((px-ax)*dx+(pz-az)*dz)/l:0;t=t<0?0:t>1?1:t;return Math.hypot(px-ax-dx*t,pz-az-dz*t)};
const frIn=(px,pz,a,b,c)=>{const d1=(px-b.x)*(a.z-b.z)-(a.x-b.x)*(pz-b.z),d2=(px-c.x)*(b.z-c.z)-(b.x-c.x)*(pz-c.z),d3=(px-a.x)*(c.z-a.z)-(c.x-a.x)*(pz-a.z),ng=d1<0||d2<0||d3<0,ps=d1>0||d2>0||d3>0;return!(ng&&ps)};
/* 強奪：相手の金庫(円)に、線分(x0,z0)-(x1,z1)から w マス以内ならダメージ。三角形の縁・杭をはしる電撃は、いままで敵キャラにしか当たらず金庫に入らなかった */
function frHsLine(o,x0,z0,x1,z1,w,d,nc,seen){if(!HS||!o||!HSS.on||HSS.over||!(d>0))return;const S=HSS.s[1-o.team];if(!S||S.hp<=0||(seen&&seen.has(S)))return;
 if(frD2(S.x,S.z,x0,z0,x1,z1)>w+HSR.hit)return;if(seen)seen.add(S);hsDmg(S.team,d,o,nc,1)}
function frKit(){if(FRK)return FRK;
 const cm=(c,e,em)=>new T.MeshStandardMaterial({color:c,roughness:.5,metalness:.22,emissive:em,emissiveIntensity:e}),
  k={g:new T.SphereGeometry(1,14,10),cy:new T.CylinderGeometry(1,1,1,10),bx:new T.BoxGeometry(1,1,1),
  cu:cm(0xe07a52,.45,0x5a2410),cuL:cm(0xf4a584,.5,0x7a3a20),cuD:cm(0x9a4a30,.4,0x3a1408),   /* 銅色：ふつう / 明るい / 暗い(帯や影) */
  orb:new T.MeshBasicMaterial({color:0xdcfaff}),orbR:new T.MeshBasicMaterial({color:0xffd8cf})};   /* orbR=敵(赤みの白) */
 [k.g,k.cy,k.bx].forEach(g=>SHARED_GEOMETRIES.add(g));FRK=k;return k}
/* 銅の避雷針：細い軸＋てっぺんの四角(ゴーレムのアンテナと同じ形)。原点＝いちばん下の先端(地面に刺さる所)。高さ約1.06マス */
function frMk(){const K=frKit(),g=new T.Group(),bx=(m,sx,sy,sz,y)=>{const b=new T.Mesh(K.bx,m);b.scale.set(sx,sy,sz);b.position.y=y;g.add(b)};
 bx(K.cuD,.04,.14,.04,.07);      /* 先の細い杭(地面に刺さる) */
 bx(K.cu,.075,.72,.075,.5);      /* 軸 */
 bx(K.cuD,.11,.05,.11,.34);      /* 軸の帯 */
 bx(K.cuD,.17,.07,.17,.17);      /* 根もとの鍔 */
 bx(K.cuL,.2,.2,.2,.96);         /* てっぺんの四角 */
 bx(K.cuD,.208,.045,.208,.96);   /* てっぺんの帯 */
 g.rotation.order='YXZ';         /* 向き(y)→傾き(x)→ゆれ(z) の順。投げている間は先端を進行方向へ向ける */
 return g}
function frFree(f){if(f.m&&f.m.parent)f.m.parent.remove(f.m);f.m=null;if(f.tg){f.tg.free();f.tg=null}}
/* 避雷針が地面に刺さる：周囲の敵に範囲ダメージ */
function frLand(f){const o=f.o,s=f.s,R=s.fr;VFX.fe(o,1);   /* 敵のサンダーフロッグの電気は赤(VFX.fe で色を切り替える) */
 snd('frogLand',f.tx,f.tz);VFX.fland(f.tx,f.tz,R);
 if(Math.hypot(f.tx-P0.x,f.tz-P0.z)<10)shake=Math.max(shake,.14);
 if(HS)hsAoe(f.tx,f.tz,R,s.d,o,0);
 for(const e of U){if(e.team==o.team||!e.alive||e.lp)continue;if(Math.hypot(e.x-f.tx,e.z-f.tz)>R+frHr(e))continue;dmg(e,s.d,o,0,1);VFX.fhit(e.x,e.z)}}
/* 三角形に電撃：A=1匹目 / B=2匹目 / 頂点の3つめ=いまの自分の位置 */
function frTri(o,A,B){VFX.fe(o,1);const s=o.c.a,P={x:o.x,z:o.z},a={x:A.tx,z:A.tz,y:.85},b={x:B.tx,z:B.tz,y:.85},cx=(a.x+b.x+P.x)/3,cz=(a.z+b.z+P.z)/3;
 snd('frogZap',cx,cz);if(Math.hypot(cx-P0.x,cz-P0.z)<11)shake=Math.max(shake,.22);
 VFX.ftri(a,b,P);const tr=VFX.ftriMk(.07,1.15);tr.set(a,b,P);   /* 太い電撃・頂点の光＋青むらさきに光る三角形の面(ふちほど明るい) */
 FRT.push({tr,t:0,bt:.09,pts:[a,b,P],o});
 for(const e of U){if(e.team==o.team||!e.alive||e.lp)continue;
  const hr=frHr(e),de=Math.min(frD2(e.x,e.z,a.x,a.z,b.x,b.z),frD2(e.x,e.z,b.x,b.z,P.x,P.z),frD2(e.x,e.z,P.x,P.z,a.x,a.z));
  let d=0;if(de<=s.tw+hr)d=s.te;else if(frIn(e.x,e.z,a,b,P))d=s.td;
  if(d>0){dmg(e,d,o,0,1);VFX.fhit(e.x,e.z)}}
 /* 金庫：縁(幅tw)に触れれば縁ダメージ、三角形の中なら範囲ダメージ */
 if(HS&&HSS.on&&!HSS.over){const S=HSS.s[1-o.team];if(S&&S.hp>0){
  const de=Math.min(frD2(S.x,S.z,a.x,a.z,b.x,b.z),frD2(S.x,S.z,b.x,b.z,P.x,P.z),frD2(S.x,S.z,P.x,P.z,a.x,a.z));
  let d=0;if(de<=s.tw+HSR.hit)d=s.te;else if(frIn(S.x,S.z,a,b,P))d=s.td;
  if(d>0)hsDmg(S.team,d,o,0,1)}}}
/* 通常攻撃：待っているカエルが居なければ1発目、居れば2発目 */
function frogFire(u,s,ang,aimDist){
 const D=aimDist==null?s.rng:Math.max(.8,Math.min(s.rng,aimDist)),p=fpt(u.x,u.z,ang,D),dist=Math.hypot(p.x-u.x,p.z-u.z),f0=u.frgW,
  A=f0&&f0.m&&!f0.back&&(f0.st==='wait'||(f0.st==='jump'&&f0.role===1))?f0:null,m=frMk();
 m.position.set(u.x,.9,u.z);gs.add(m);
 const f={o:u,s,m,st:'jump',role:A?2:1,mate:A,sx:u.x,sz:u.z,tx:p.x,tz:p.z,t:0,T:Math.max(.28,dist/s.v),h:.9+dist*.1,hold:s.hold,back:0,claimed:0,zt:0,tg:null};
 FRG.push(f);if(A){A.claimed=1;u.frgW=null}else u.frgW=f;
 snd(u.c.sf,u.x,u.z);u.fa=Math.max(u.fa,.4);u.rc=.15}
/* カエルが自分のところへ戻る(まだ飛んでいる最中なら、着地してから戻る) */
function frBack(f){if(!f||f.st==='ret'||!f.m)return;if(f.st==='jump'){f.back=1;return}
 f.st='ret';f.t=0;f.T=f.s.rt;f.sx=f.m.position.x;f.sz=f.m.position.z;if(f.o.frgW===f)f.o.frgW=null}
/* エイム中、2発目なら「1匹目・狙っている場所・自分」の三角形を予告する(t=[x,z,…]。撃たない時は null) */
function frAimUpd(p,t){VFX.fe(p,1);const f=p.frgW,on=!!(t&&f&&f.m&&!f.back&&(f.st==='wait'||f.st==='jump'));
 if(!on){if(FRA)FRA.m.visible=false;return}
 if(!FRA){FRA=VFX.ftriMk(.07,.55);FRA.m.renderOrder=4}
 FRA.hue(VFX.skH(p));FRA.set({x:f.tx,z:f.tz},{x:t[0],z:t[1]},{x:p.x,z:p.z});FRA.t(tm);FRA.m.visible=true}   /* スキンの色相(その試合の自分のスキン)を毎回かけ直す */

/* ---- 必殺技：杭 ---- */
function stMk(u){const K=frKit(),c=u.team!==P0.team?0xff4a3a:0x45f0e0,er=u.c.s.er,g=new T.Group();g.add(frMk());   /* 杭＝地面に刺さった銅の避雷針 */
 const cap=new T.Mesh(K.g,new T.MeshBasicMaterial({color:c}));cap.scale.setScalar(.14);cap.position.y=1.2;g.add(cap);   /* てっぺんの上に浮かぶ、チームの色のエネルギー玉 */
 const rg=new T.Mesh(MKF,new T.MeshBasicMaterial({color:c,transparent:true,opacity:.1,depthWrite:false}));rg.scale.set(er,1,er);rg.position.y=.03;g.add(rg);
 const rm=new T.Mesh(MKR,new T.MeshBasicMaterial({color:c,transparent:true,opacity:.55,depthWrite:false}));rm.scale.set(er,1,er);rm.position.y=.035;g.add(rm);
 g.userData={cap,rg,rm};return g}
function stLink(a,b,c){const K=frKit(),dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz)||.01,m=new T.Mesh(K.bx,new T.MeshBasicMaterial({color:c,transparent:true,opacity:.28,blending:T.AdditiveBlending,depthWrite:false}));
 m.position.set((a.x+b.x)/2,.95,(a.z+b.z)/2);m.scale.set(L,.04,.04);m.rotation.y=-Math.atan2(dz,dx);gs.add(m);return m}
function stkFree(u){const k=u.stk;if(!k)return;
 for(const q of k.L){if(q.m){gs.remove(q.m);const d=q.m.userData;[d.cap,d.rg,d.rm].forEach(x=>x.material.dispose())}if(q.ln){gs.remove(q.ln);q.ln.material.dispose()}}
 if(k.hd)gs.remove(k.hd);u.stk=null}
/* 必殺技ボタン：杭を1本置く(最後の1本を置いたら電撃の準備に入る) */
function stakeGo(u,a,s,aimDist){
 const D=aimDist==null?s.rng:Math.max(.8,Math.min(s.rng,aimDist)),p=fpt(u.x,u.z,a,D);
 let k=u.stk;if(!k)k=u.stk={L:[],st:'put',t:0,gd:0,bn:tm+.6,i:0,d:0,bt:0,wt:0,hit:new Set(),ph:Math.random()*6.28,hd:null,it:0};
 if(k.st!=='put'||tm<k.gd||k.L.length>=s.n)return 1;   /* 連打で同じ場所に2本置かない */
 k.gd=tm+.2;
 const m=stMk(u);m.position.set(p.x,3,p.z);gs.add(m);
 const q={x:p.x,z:p.z,m,age:0,ld:0,ln:null,pl:0};
 if(k.L.length)q.ln=stLink(k.L[k.L.length-1],q,u.team!==P0.team?0xff4a3a:0x7affd0);
 k.L.push(q);snd(u.c.ss,p.x,p.z);u.fa=Math.max(u.fa,.4);u.rc=.15;
 if(u.isP)msg('杭 '+k.L.length+' / '+s.n,900);
 if(k.L.length>=s.n){if(!u.rem)u.sup=0;k.st='wait';k.wt=.55}else if(!u.rem)u.sup=100;   /* 置き終わるまでは、必殺技はチャージ済みのまま */
 return 1}
/* ボット：敵を囲むように残りの杭を置く(1本目は ult の判断で置かれている) */
function stkBotPut(u,k,s){let e=null,bd=1e9;for(const q of U){if(q.team===u.team||!q.alive||q.isBox)continue;const d=Math.hypot(q.x-u.x,q.z-u.z);if(d<bd&&d<=s.rng+2){bd=d;e=q}}
 const c0=k.L[k.L.length-1],cx=e?e.x:c0.x,cz=e?e.z:c0.z,a=k.L.length*Math.PI*2/s.n+k.ph,r=e?1.7:2.4,tx=cx+Math.cos(a)*r,tz=cz+Math.sin(a)*r;
 atk(u,Math.atan2(tz-u.z,tx-u.x),1,Math.min(s.rng,Math.hypot(tx-u.x,tz-u.z)));k.bn=tm+.5}
/* 爆発：どれかの杭から er マス以内の敵に xd ダメージ(1人1回) */
function stkBoom(u){VFX.fe(u);const k=u.stk,s=u.c.s,R=s.er;let near=false;
 snd('frogBoom',k.L[0].x,k.L[0].z);
 for(const q of k.L){VFX.fboom(q.x,q.z,R);VFX.flash(q.x,q.z,u.team?0xff9a9a:0x9ab8ff,3.8);if(HS)hsAoe(q.x,q.z,R,s.xd,u,1);if(Math.hypot(q.x-P0.x,q.z-P0.z)<12)near=true}
 if(near)shake=Math.max(shake,.45);
 for(const e of U){if(e.team==u.team||!e.alive||e.lp)continue;let md=1e9;for(const q of k.L)md=Math.min(md,Math.hypot(e.x-q.x,e.z-q.z));if(md<=R+frHr(e)){dmg(e,s.xd,u,1);VFX.fhit(e.x,e.z)}}
 stkFree(u)}
function stkUpd(u,dt){VFX.fe(u);const k=u.stk,s=u.c.s;
 if(!u.alive){stkFree(u);if(!u.rem)u.sup=0;return}
 k.t+=dt;
 const pu=1+.14*Math.sin(tm*14);
 for(const q of k.L){if(!q.ld){q.age+=dt;const a=Math.min(1,q.age/.16);q.m.position.y=3*(1-a)*(1-a);if(a>=1){q.ld=1;q.m.position.y=0;VFX.fstake(q.x,q.z)}}
  q.m.userData.cap.scale.setScalar(.14*pu*(1+q.pl));if(q.ld)VFX.fcap(q.x,q.z,Math.min(1,q.pl));q.pl=Math.max(0,q.pl-dt*3)}
 k.it-=dt;if(k.it<=0&&k.L.length>1&&k.st!=='boom'){k.it=.15;const i=Math.floor(Math.random()*(k.L.length-1));if(k.L[i].ld&&k.L[i+1].ld)VFX.fidle(k.L[i],k.L[i+1])}
 if(k.st==='put'){
  if(k.L.length&&k.t>=s.lim){k.st='wait';k.wt=.3}   /* 時間切れ：いまある杭で始める */
  else if(!u.isP&&!u.rem&&k.L.length<s.n&&tm>=k.bn)stkBotPut(u,k,s)}
 else if(k.st==='wait'){k.wt-=dt;
  if(k.wt<=0){if(k.L.length<2){k.st='boom';k.wt=s.bw}else{k.st='zap';k.i=0;k.d=0;k.bt=0;const K=frKit();k.hd=new T.Mesh(K.g,u.team?K.orbR:K.orb);k.hd.scale.setScalar(.28);k.hd.position.set(k.L[0].x,.8,k.L[0].z);gs.add(k.hd);k.L[0].pl=1;VFX.fnode(k.L[0].x,k.L[0].z,1);snd('frogZap',k.L[0].x,k.L[0].z)}}}
 else if(k.st==='zap'){
  const A=k.L[k.i],B=k.L[k.i+1];
  if(!B){k.st='boom';k.wt=s.bw;return}
  const dx=B.x-A.x,dz=B.z-A.z,L=Math.hypot(dx,dz)||.01,d0=k.d;k.d=Math.min(L,k.d+s.zv*dt);
  const hx=A.x+dx*k.d/L,hz=A.z+dz*k.d/L,px=A.x+dx*d0/L,pz=A.z+dz*d0/L;
  k.hd.position.set(hx,.8,hz);
  for(const e of U){if(e.team==u.team||!e.alive||e.lp||k.hit.has(e))continue;if(frD2(e.x,e.z,px,pz,hx,hz)<=s.zr+frHr(e)){k.hit.add(e);dmg(e,s.d,u,1);VFX.fhit(e.x,e.z)}}
  frHsLine(u,px,pz,hx,hz,s.zr,s.d,1,k.hit);   /* 金庫にも電撃(1回の電撃で1回だけ・必殺技は必殺技ゲージをためない) */
  VFX.fhead(hx,hz);
  k.bt-=dt;if(k.bt<=0){k.bt=.05;const tl=Math.max(0,k.d-2.4);VFX.fbolt({x:A.x+dx*tl/L,z:A.z+dz*tl/L},{x:hx,z:hz},{y:.6,w:1.5,life:.14,jit:.5})}
  if(k.d>=L){B.pl=1;VFX.fnode(B.x,B.z,.9);snd('frogZap',B.x,B.z);k.i++;k.d=0;if(k.i>=k.L.length-1){k.st='boom';k.wt=s.bw}}}
 else if(k.st==='boom'){k.wt-=dt;for(const q of k.L)q.pl=Math.max(q.pl,.5+.5*Math.sin(tm*40));if(k.wt<=0)stkBoom(u)}}
/* 毎フレーム：カエル・三角形の光・杭 */
function frogUpd(dt){
 for(let i=FRG.length-1;i>=0;i--){const f=FRG[i],o=f.o,s=f.s,m=f.m;VFX.fe(o,1);
  if(!m){FRG.splice(i,1);continue}
  if(!o.alive){frFree(f);if(o.frgW===f)o.frgW=null;FRG.splice(i,1);continue}
  f.t+=dt;
  if(f.st==='jump'){const k=Math.min(1,f.t/f.T),dx=f.tx-f.sx,dz=f.tz-f.sz;   /* 手から投げる：先端を進行方向へ向けて飛び、最後はまっすぐ下を向いて地面に刺さる */
   m.position.set(f.sx+dx*k,(1-k)*.9+Math.sin(k*Math.PI)*f.h*.6,f.sz+dz*k);m.rotation.y=Math.atan2(dx,dz);m.rotation.x=-(1.57+.5)*(1-k*k);m.rotation.z=0;
   if(k>=1){m.position.y=0;m.rotation.x=0;frLand(f);f.t=0;if(f.role===2)f.st='tw';else{f.st='wait';if(f.back){f.back=0;frBack(f)}}}}
  else if(f.st==='wait'){m.position.y=0;m.rotation.z=.14*Math.exp(-f.t*9)*Math.sin(f.t*45)+.012*Math.sin(tm*38+i);   /* 刺さった直後にブルッと揺れ、そのあとは帯電して小刻みに震える */
   if(!f.claimed){f.hold-=dt;if(f.hold<=0){frBack(f);continue}}
   VFX.fcap(f.tx,f.tz,.25);f.zt-=dt;if(f.zt<=0){f.zt=.09+Math.random()*.08;VFX.fzap(f.tx,f.tz,.95)}}
  else if(f.st==='tw'){m.position.y=0;m.rotation.z=.05*Math.sin(tm*60);const A=f.mate;
   if(!f.tg)f.tg=VFX.ftriMk(.07,.5);
   f.tg.set({x:A.tx,z:A.tz},{x:f.tx,z:f.tz},{x:o.x,z:o.z});f.tg.t(tm);f.tg.a(.35+1.1*Math.min(1,f.t/s.tw0));
   VFX.fcap(f.tx,f.tz,Math.min(1,f.t/s.tw0));
   f.zt-=dt;if(f.zt<=0){f.zt=.05;VFX.fzap(f.tx,f.tz,.95);VFX.fzap(A.tx,A.tz,.95);VFX.fzap(o.x,o.z)}   /* 三角形の3つの頂点でパチパチ(ためのあいだ) */
   if(f.t>=s.tw0){f.tg.free();f.tg=null;frTri(o,A,f);frBack(A);frBack(f)}}
  else if(f.st==='ret'){const k=Math.min(1,f.t/f.T),ex=o.x,ez=o.z;   /* 引き抜かれて、先端を前にして自分の手もとへ飛んで戻る */
   m.position.set(f.sx+(ex-f.sx)*k,Math.sin(k*Math.PI)*.7+k*.9,f.sz+(ez-f.sz)*k);m.rotation.y=Math.atan2(ex-f.sx,ez-f.sz);m.rotation.x=-1.4*Math.min(1,k*4);m.rotation.z=0;m.scale.setScalar(1-.5*k*k);
   if(k>=1){fx(ex,.8,ez,mtHex(o.team?0xff9a8a:0x9aeaff,VFX.skH(o)),6);frFree(f);FRG.splice(i,1)}}}
 for(let i=FRT.length-1;i>=0;i--){const q=FRT[i];q.t+=dt;VFX.fe(q.o,1);const k=Math.min(1,q.t/.6);q.tr.a(Math.pow(1-k,1.4)*(q.t<.1?1:.85));q.tr.t(q.t);q.bt-=dt;
  if(q.bt<=0&&q.t<.4){q.bt=.09;VFX.ftriPulse(q.pts[0],q.pts[1],q.pts[2])}   /* 光っているあいだ、電撃がパチパチ走り直す */
  if(q.t>=.6){q.tr.free();FRT.splice(i,1)}}
 for(const u of U)if(u.stk)stkUpd(u,dt)}
/* ラウンドの切り替え・試合終了：カエル・三角形・杭をぜんぶ片づける */
function frogClear(){for(const f of FRG)frFree(f);FRG.length=0;for(const q of FRT)q.tr.free();FRT.length=0;
 for(const u of U){u.frgW=null;if(u.stk)stkFree(u)}if(FRA)FRA.m.visible=false}

/* ============ レイ(id28)：偉大なる刻印 / エンドゲーム ============
   数値は本家の表示どおり(レベル1)：HP3500 / 移動2.5マス/秒 / 射程10マス / 弾の速さ13.33マス/秒 / リロード1.8秒 / 弾数3
   ・通常攻撃「偉大なる刻印」：エイム中に出る“青い三角(扇)”の中に敵が入っている間、その敵をロックオンする。
       ロックオンのゲージは mk秒(1.1秒)かけて満タンまで上がる(扇の中にいる間だけ上がる。出たら dc秒(1秒)で満タン→0までゆっくり減り、mt秒(2秒)でロックオン自体が消える)
       撃った瞬間に、扇の中にいる(自分の刻印のついた)いちばん近い敵のゲージを弾に持たせる(rayShotG)。使ったゲージは0に戻る。
       当たった時のダメージ(rayHit)：ゲージなし=d(900) / ゲージあり=d1(1000)〜dm(1800)。ゲージが溜まっているほど大きい
       ※「当たったら刻印がつく」ではない。弾の飛び方・壁・当たり判定・マルチ同期はふつうの弾と同じ
       ※マルチ：撃った人の端末が決めたゲージを、攻撃の知らせ(MPG.sendAtk の aimDist)に乗せて送る。相手の端末も同じダメージになる
   ・必殺技「エンドゲーム」：at秒(3秒)かけて狙う。この間 最大HPの shd(30%)のシールドを得て、射程内で見えている敵を全員ロックオンし続ける。
       時間になる(もう一度押すと早く撃てる)と、射程内で見えている敵全員へ“ミサイル”が一斉に飛んでいき(rymUpd)、当たると爆発してダメージ。
       ダメージはロックオンのゲージ次第(900 / 1000〜1800)。ゲージは撃った瞬間の値で決まる。
       狙っている間は通常攻撃ができず、移動が遅くなる(spd の 0.55倍)。倒されたら中断。撃ったあとシールドは sht秒(4秒)残る。
       sup は狙っている間 100 のまま(もう一度押せるように)。撃った時に 0 になる(atk 側で s.endg を tentAct/stake と同じ扱いにしている)
   ・シールド：u.ryS が残っている間、dmg() の中でHPより先にここから減る(HPバーの下に泡で表示)
   ★ユニットに付ける変数：u.ryM(自分についたロックオン) / u.rye(狙っている最中) / u.ryS・ryS0・ryT・ryB(シールドの残り・最初の量・期限・泡) / u.ryG(いま撃つ弾のゲージ)
   ★見た目：ロックオンのリング(ryMkMat：歯車のようなリング＋進み具合) / シールドの泡(ryShMesh) / エイムの扇(rayAimUpd) / ミサイル本体(ryMslMesh)。
     光・煙・爆発などは vfx.js の「レイ」の章(VFX.ryMk / ryHit / ryAura / ryShield / ryAbs / ryFire / ryLaunch / ryMsl / ryBoom と、弾の見た目 vk='ray')
   ★ボット：bot-ai.js の ultKind='endg'。通常攻撃は「いちばん近い敵を常にロックオン」している扱い。必殺技を撃つタイミングは rayUpd の中。
   ★ラウンドの切り替え・試合終了：clearField → rayClear
   ※モデルは未設定(透明)。GOD[28] を models.js に追加すれば表示される。ガジェット・スターパワーなし */
let RYQ=null,RYSG=null,RYA=null,RYMG=null;   /* 共有の形：ロックオンのリング用の板 / シールドの玉 / エイム表示(扇・範囲リング) / ミサイルの玉 */
const RYR=new Set();   /* いま出しているリング・泡・ミサイル(ユニットが先に消えても片づけられるよう、ここに覚えておく) */
const RYMS=[];   /* いま飛んでいるミサイル */
function ryDrop(m){if(m){gs.remove(m);if(m.material)m.material.dispose();else if(m.children)for(const c of m.children)if(c.material)c.material.dispose();RYR.delete(m)}}
const ryRed=u=>!!u&&u.team!==P0.team;   /* 敵のレイは赤、味方は青 */
function ryMkMat(red){
 return new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
  uniforms:{uP:{value:0},uT:{value:0},uA:{value:1},uR:{value:red?1:0}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 vUv;uniform float uP,uT,uA,uR;
void main(){vec2 p=(vUv-.5)*2.;float r=length(p);if(r>1.)discard;
 float th=atan(p.x,p.y);float an=(th<0.?th+6.2831853:th)/6.2831853;
 float full=smoothstep(.985,1.,uP);
 float tooth=smoothstep(.3,.55,.5+.5*cos(th*16.+uT*.6));
 float ro=mix(.9,.9+.09*tooth,full),ri=.74;
 float band=smoothstep(ri-.03,ri,r)*(1.-smoothstep(ro-.025,ro,r));
 float arc=mix(step(an,uP),1.,full);
 vec3 cB=mix(vec3(.2,.72,1.),vec3(1.,.34,.28),uR),cW=mix(vec3(.88,.98,1.),vec3(1.,.9,.86),uR),cF=mix(vec3(.36,.14,.7),vec3(.5,.06,.14),uR);
 float fill=1.-smoothstep(ri-.12,ri,r);
 vec3 col=cF;float al=fill*(.42+.2*full);
 float track=band*(1.-arc);col=mix(col,mix(vec3(.08,.16,.4),vec3(.3,.04,.08),uR),track);al=max(al,track*.55);
 float ringA=band*arc;col=mix(col,mix(cB,cW,.2+.4*full*(1.-smoothstep(ri,ro,r))),ringA);al=max(al,ringA);
 float q1=(r-ri)*16.,q2=(r-ro)*14.;float gl=exp(-q1*q1)*.4*arc+exp(-q2*q2)*.3*arc;col+=cB*gl;al=max(al,gl*.7);
 gl_FragColor=vec4(col,al*uA);}`});
}
function ryMkMesh(red){if(!RYQ){RYQ=new T.PlaneGeometry(2,2);RYQ.rotateX(-Math.PI/2)}
 const m=new T.Mesh(RYQ,ryMkMat(red));m.renderOrder=3;m.frustumCulled=false;gs.add(m);RYR.add(m);return m}
function ryMkFree(k){if(k.mesh){ryDrop(k.mesh);k.mesh=null}if(k.e&&k.e.ryM===k)k.e.ryM=null}
function ryMkUpd(k,e){const red=ryRed(k.o);
 if(!k.mesh||k.red!==red){ryDrop(k.mesh);k.mesh=ryMkMesh(red);k.red=red}
 const m=k.mesh,uu=m.material.uniforms,R=1.15*((e.c&&e.c.sc)||1)+.1;
 m.position.set(e.x,.1,e.z);m.scale.set(R,1,R);uu.uP.value=k.m;uu.uT.value=tm*3;uu.uA.value=Math.min(1,Math.max(0,(k.x-tm)*2.5));m.visible=!!e.alive}
/* ロックオンをつける(すでに自分のロックオンがあれば、期限だけのばす)。hold=この秒数だけ残る / lk=最後に扇の中にいた時刻(ゲージはこの直後だけ上がる) */
function rayMarkSet(e,o,s,hold){if(e.isBox)return null;let k=e.ryM;const h=hold||s.mt||2;
 if(k&&k.o===o){k.x=Math.max(k.x,tm+h);k.lk=tm;return k}
 if(k){if(tm-k.lk<.3&&tm<k.x&&k.o.alive)return null;ryMkFree(k)}   /* 別のレイがいま扇の中に入れている敵は、横取りしない(毎フレーム取り合いになるのを防ぐ) */
 k=e.ryM={o,e,m:0,x:tm+h,lk:tm,mk:s.mk||1.1,dc:s.dc||1,mesh:null,red:null,sp:0};
 VFX.ryMk(e.x,e.z,ryRed(o),o,!!hold);snd('rayMark',e.x,e.z);return k}   /* hold付き=必殺技のロックオン(元の色) / なし=通常攻撃の刻印(スキンの色) */
/* 敵(e)が、o から角度 a に伸びる“青い扇”の中にいるか。扇は手前が細く(w0)、先へいくほど広がる(w1)。見た目(rayAimUpd)と同じ形 */
function ryInWedge(o,e,a,s){const dx=e.x-o.x,dz=e.z-o.z,c=Math.cos(a),sn=Math.sin(a),t=dx*c+dz*sn;
 if(t<0||t>s.rng+.3)return false;
 const n=Math.abs(-dx*sn+dz*c),w=(s.w0||.5)+((s.w1||1.8)-(s.w0||.5))*Math.min(1,t/s.rng);
 return n<=w/2+.35*((e.c&&e.c.sc)||1)}
/* 扇の中にいる敵をロックオン(ゲージが上がり始める)。o=撃つ人 */
function ryLockOn(e,o,s,hold){const k=e.ryM;
 if(k&&k.o===o){if(k.sp)return k;k.x=Math.max(k.x,tm+(hold||s.mt||2));
  const g=tm-k.lk;if(g>0&&g<=.25)k.m=Math.min(1,k.m+g/k.mk);   /* ゲージは「扇の中にいた時間」ぶんだけ上がる(出ている間は止まる)。前回からの経過が長すぎる時は、その間は数えない */
  k.lk=tm;return k}
 return rayMarkSet(e,o,s,hold)}
const ryCan=(e,o)=>e.team!==o.team&&e.alive&&!e.isBox&&!e.lp&&!e.cc&&!(e.rsh>0);   /* ロックオンできる相手 */
/* 通常攻撃を撃った瞬間：扇の中にいる自分のロックオンのうち、いちばん近い敵のゲージを弾に持たせる(使ったゲージは0に戻る)。
   戻り値＝マルチで相手の端末に送る値(ゲージ 0〜1 / なしは null)。atk の中から呼ばれる。リモートのレイは、送られてきた値をそのまま使う */
function rayShotG(u,ang,ad){const s=u.c.a;let g=null;
 if(u.rem){if(ad!=null&&ad>=0)g=Math.min(1,ad)}
 else{let bd=1e9,be=null;
  for(const e of U){const k=e.ryM;if(!k||k.o!==u||k.sp||!e.alive||tm>=k.x)continue;
   if(!ryInWedge(u,e,ang,s))continue;const d=Math.hypot(e.x-u.x,e.z-u.z);if(d<bd){bd=d;be=e}}
  if(be){const k=be.ryM;g=Math.round(Math.min(1,k.m)*100)/100;k.m=0;k.x=Math.max(k.x,tm+(s.mt||2))}}
 u.ryG=g;return g}
/* 通常弾が敵に当たった時のダメージ(本体の弾ループから呼ぶ)：ゲージなし=d / ゲージあり=d1〜dm(撃った瞬間のゲージで決まる) */
function rayHit(e,b){const s=b.ry,g=b.rg;if(e.isBox||g==null||g<0)return s.d;
 VFX.ryHit(e.x,e.z,g,ryRed(b.o),b.o);return Math.round(s.d1+(s.dm-s.d1)*Math.min(1,g))}
/* ---- シールドの泡 ---- */
function ryShMesh(red){if(!RYSG)RYSG=new T.SphereGeometry(1,20,14);
 const m=new T.Mesh(RYSG,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uA:{value:1},uC:{value:new T.Color(red?0xff6a5a:0x5ac8ff)}},
  vertexShader:'varying vec3 vN,vV;void main(){vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}',
  fragmentShader:'varying vec3 vN,vV;uniform vec3 uC;uniform float uA;void main(){float f=pow(max(0.,1.-abs(dot(normalize(vN),normalize(vV)))),2.2);gl_FragColor=vec4(uC+f*.5,(.1+.55*f)*uA);}'}));
 m.renderOrder=6;m.frustumCulled=false;gs.add(m);RYR.add(m);return m}
function ryShFree(u){if(u.ryB){ryDrop(u.ryB);u.ryB=null}}
function ryShUpd(u){const red=ryRed(u);if(!u.ryB||u.ryBr!==red){ryShFree(u);u.ryB=ryShMesh(red);u.ryBr=red}
 const b=u.ryB,sc=(u.c&&u.c.sc)||1,f=Math.min(1,u.ryS/(u.ryS0||1)),R=(1.05+.05*Math.sin(tm*6))*sc;
 b.position.set(u.x,.85*sc,u.z);b.scale.set(R,R*1.15,R);
 b.material.uniforms.uA.value=(.45+.55*f)*(u.ryT-tm<.6?Math.max(0,(u.ryT-tm)/.6):1);b.visible=!!u.alive}
/* ---- 必殺技 ---- */
/* 1回目=狙い始める(シールド＋ロックオン開始)。狙っている最中にもう一度=早撃ち。spc から呼ばれる */
function rayEndGo(u,s){const k=u.rye;
 if(!k){u.rye={t:0,fire:0,s,bj:Math.random()*1.2,aq:0};u.ryS=u.ryS0=Math.round(u.mx*s.shd);u.ryT=1e9;
  VFX.ryShield(u.x,u.z,ryRed(u));snd('rayCharge',u.x,u.z);return 1}
 if(!k.fire&&k.t>=.25)k.fire=1;return 1}
/* ---- ミサイル：青い弾体(白い先端・暗い尾)。向きは進む方向へ ---- */
function ryMslMesh(red){if(!RYMG)RYMG=new T.SphereGeometry(1,12,8);
 const g=new T.Group(),part=(sx,sy,sz,z,col)=>{const m=new T.Mesh(RYMG,new T.MeshBasicMaterial({color:col}));m.scale.set(sx,sy,sz);m.position.set(0,0,z);m.frustumCulled=false;g.add(m)};
 part(.14,.14,.46,0,red?0xff4a3a:0x3aa4ff);   /* 本体 */
 part(.1,.1,.2,.42,0xffffff);                /* 先端(白) */
 part(.12,.12,.12,-.38,red?0x4a1218:0x16264e);   /* 尾(暗い) */
 part(.34,.025,.16,-.3,red?0xffb0a0:0x9ad8ff);part(.025,.34,.16,-.3,red?0xffb0a0:0x9ad8ff);   /* 尾びれ(十字) */
 part(.07,.07,.09,-.5,0xffffff);                                                              /* ふき出し口の白い光 */
 g.renderOrder=5;g.frustumCulled=false;gs.add(g);RYR.add(g);return g}
/* 射程内で見えている敵全員へ、ミサイルを一斉に発射する(ダメージは着弾した時に入る) */
function rayFireAll(u,k){const s=k.s,R=s.rng,red=ryRed(u);u.rye=null;if(!u.rem)u.sup=0;u.ryT=tm+(s.sht||4);
 snd('rayEnd',u.x,u.z);VFX.ryFire(u.x,u.z,red);if(Math.hypot(u.x-P0.x,u.z-P0.z)<14)shake=Math.max(shake,.3);
 u.fa=.5;u.rv=1.2;let i=0;
 for(const e of U){if(e.team===u.team||!e.alive||e.isBox||e.lp||e.cc)continue;if(Math.hypot(e.x-u.x,e.z-u.z)>R||!vis(e,u))continue;
  const mk=e.ryM&&e.ryM.o===u?e.ryM:null,m=mk?Math.min(1,mk.m):0,d=Math.round(mk?s.d1+(s.dm-s.d1)*m:s.d),dist=Math.hypot(e.x-u.x,e.z-u.z);
  const D=Math.min(.8,Math.max(.4,dist/16))+Math.random()*.06;
  if(mk){mk.sp=1;mk.x=Math.max(mk.x,tm+D+i*.07+.15);mk.lk=tm}   /* ミサイルが当たるまでリングは残す(ほかの通常攻撃には使わせない) */
  RYMS.push({o:u,e,d,m,sx:u.x,sz:u.z,tx:e.x,tz:e.z,t:-i*.07,D,sd:(i%2?1:-1)*(.14+Math.random()*.2),ar:1.1+dist*.07,mesh:null,red,on:0,px:u.x,py:1.2,pz:u.z,sq:0,dx:0,dy:0,dz:1});
  i++}}
/* 毎フレーム：飛んでいるミサイルを動かす。相手に向かって少し曲がりながら、だんだん速くなって着弾する */
function rymUpd(dt){
 for(let i=RYMS.length-1;i>=0;i--){const ms=RYMS[i],e=ms.e,o=ms.o;ms.t+=dt;if(ms.t<0)continue;
  const hit=()=>{   /* 着弾：爆発＋ダメージ(狙った敵が生きていれば) */
   const ex=ms.tx,ez=ms.tz;VFX.ryBoom(ex,ez,ms.m,ms.red);snd('rayBoom',ex,ez);
   if(Math.hypot(ex-P0.x,ez-P0.z)<12)shake=Math.max(shake,.18+.12*ms.m);
   if(e.alive)dmg(e,ms.d,o,1);
   if(e.ryM&&e.ryM.o===o)ryMkFree(e.ryM);
   if(ms.mesh)ryDrop(ms.mesh);RYMS.splice(i,1)};
  if(e.alive){ms.tx=e.x;ms.tz=e.z}
  const s=Math.min(1,ms.t/ms.D);
  if(!ms.on){ms.on=1;ms.mesh=ryMslMesh(ms.red);VFX.ryLaunch(ms.sx,1.2,ms.sz,ms.red,ms.tx,ms.tz)}
  if(s>=1||ms.t>ms.D+1.5){hit();continue}
  const ee=Math.pow(s,1.55),dx0=ms.tx-ms.sx,dz0=ms.tz-ms.sz,dist=Math.hypot(dx0,dz0)||.1,off=ms.sd*Math.sin(Math.PI*ee)*dist;   /* 横にふくらむ曲がり方 */
  const x=ms.sx+dx0*ee-dz0/dist*off,z=ms.sz+dz0*ee+dx0/dist*off,y=1.2+(.9-1.2)*ee+ms.ar*Math.sin(Math.PI*ee);
  let vx=x-ms.px,vy=y-ms.py,vz=z-ms.pz;const vl=Math.hypot(vx,vy,vz);
  if(vl>1e-4){ms.dx=vx/vl;ms.dy=vy/vl;ms.dz=vz/vl}
  ms.px=x;ms.py=y;ms.pz=z;
  const m=ms.mesh;m.position.set(x,y,z);m.lookAt(x+ms.dx,y+ms.dy,z+ms.dz);m.visible=true;
  VFX.ryMsl(ms,x,y,z,ms.dx,ms.dy,ms.dz,ms.red,dt)}}
/* 毎フレーム：ロックオンのゲージ / シールド / 狙っている最中 / ミサイルの処理 */
function rayUpd(dt){
 for(const u of U){if(u.isBox)continue;
  if(u.ryS>0||u.ryB){if(u.ryS>0&&u.alive&&tm<=u.ryT)ryShUpd(u);else{ryShFree(u);u.ryS=0}}
  const k=u.rye;
  if(k){
   if(!u.alive){u.rye=null;if(!u.rem)u.sup=0;ryShFree(u);u.ryS=0}
   else{k.t+=dt;const s=k.s,red=ryRed(u);
    for(const e of U){if(!ryCan(e,u))continue;
     if(Math.hypot(e.x-u.x,e.z-u.z)>s.rng||!vis(e,u))continue;
     ryLockOn(e,u,s,.8)}
    if((k.aq-=dt)<=0){k.aq=.09;VFX.ryAura(u.x,u.z,Math.min(1,k.t/s.at),red)}
    let go=!!k.fire||k.t>=s.at;
    if(!go&&!u.rem&&u!==P0){if(k.t>=1.3+k.bj||(u.ryS<=0&&k.t>1.2))go=true}   /* ボット：ゲージがたまった頃に撃つ(シールドが割れたら早めに) */
    if(go)rayFireAll(u,k)}}
  else if(u.alive&&!u.rem&&u!==P0&&u.c&&u.c.a&&u.c.a.ray){   /* ボットのレイ：いちばん近い敵を狙い続けている(＝扇の中に入れている)扱い */
   const s=u.c.a;let bd=1e9,be=null;
   for(const e of U){if(!ryCan(e,u))continue;const d=Math.hypot(e.x-u.x,e.z-u.z);if(d<=s.rng&&d<bd&&vis(e,u)){bd=d;be=e}}
   if(be)ryLockOn(be,u,s)}
  const m=u.ryM;
  if(m){if(!u.alive||tm>=m.x)ryMkFree(m);else{if(!m.sp&&m.m>0&&tm-m.lk>.15)m.m=Math.max(0,m.m-dt/m.dc);   /* 扇から出たら、ゲージはゆっくり減る(dc秒で満タン→0) */
   ryMkUpd(m,u)}}}
 rymUpd(dt)}
/* ---- エイム表示：通常攻撃=細長い青い扇(中に入った敵をロックオン) / 必殺技(押している間・狙っている間)=射程の円 ---- */
function rayAimUpd(p,s0,on,sp,a){
 const wantW=!!(on&&p.alive&&s0&&s0.ray&&!sp&&!p.rye),wantR=!!(p.alive&&p.c.s&&p.c.s.endg&&((on&&sp)||p.rye));
 if(!wantW&&!wantR){if(RYA){RYA.w.visible=false;RYA.r.visible=false}return}
 if(!RYA){
  const wg=new T.PlaneGeometry(1,1);wg.rotateX(-Math.PI/2);wg.translate(0,0,.5);
  const w=new T.Mesh(wg,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{uA:{value:1},uC:{value:new T.Color(0x66b8ff)},uW0:{value:.5},uW1:{value:1.8}},
   vertexShader:'varying float vZ,vX;uniform float uW0,uW1;void main(){vec3 q=position;vZ=q.z;vX=q.x*2.;q.x*=mix(uW0,uW1,q.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);}',
   fragmentShader:'varying float vZ,vX;uniform float uA;uniform vec3 uC;void main(){float e=abs(vX);float edge=1.-smoothstep(.55,1.,e);float rim=smoothstep(.7,1.,e)*(1.-smoothstep(.97,1.,e));float a=mix(.5,.26,vZ)*(.55+.45*edge)+rim*.3*(1.-vZ*.5);gl_FragColor=vec4(uC+rim*.4,a*uA*smoothstep(0.,.06,vZ));}'}));
  w.renderOrder=2;w.frustumCulled=false;gs.add(w);
  const rg=new T.RingGeometry(.982,1,128);rg.rotateX(-Math.PI/2);
  const r=new T.Mesh(rg,new T.MeshBasicMaterial({color:0xffd23f,transparent:true,opacity:.95,depthWrite:false,side:T.DoubleSide}));r.renderOrder=2;r.frustumCulled=false;gs.add(r);
  RYA={w,r}}
 RYA.w.visible=wantW;RYA.r.visible=wantR;
 if(wantW){const w=RYA.w,u=w.material.uniforms;w.position.set(p.x,.06,p.z);w.rotation.y=Math.PI/2-a;w.scale.set(1,1,s0.rng);u.uW0.value=s0.w0||.5;u.uW1.value=s0.w1||1.8;
  /* 扇の中に入っている敵をロックオン(ゲージが溜まり始める) */
  for(const e of U){if(!ryCan(e,p))continue;if(!ryInWedge(p,e,a,s0)||!vis(e,p))continue;ryLockOn(e,p,s0)}}
 if(wantR){const r=RYA.r,R=p.c.s.rng;r.position.set(p.x,.07,p.z);r.scale.set(R,1,R);r.material.color.setHex(p.rye?0x6ad0ff:0xffd23f)}}
/* ラウンドの切り替え・試合終了：ロックオン・シールド・ミサイル・狙い中の状態をぜんぶ片づける */
function rayClear(){RYMS.length=0;for(const m of [...RYR])ryDrop(m);for(const u of U){u.ryM=null;u.ryB=null;u.ryS=0;u.rye=null;u.ryG=null}
 if(RYA){RYA.w.visible=false;RYA.r.visible=false}}

/* ============ フィンクス(id29)：クロノキャスト / タイムトラベル ============
   数値は本家の表示どおり(レベル1)：HP3700 / 移動2.67マス/秒 / 射程8.33マス / リロード1.3秒 / 弾数3
   ・通常攻撃「クロノキャスト」：長射程の弾丸を3発(中心・左・右)。ダメージは 中心=a.d(900) / 側面=a.d2(450)。fnxFire
       エイム中は、半透明の白い帯が3本(中心が太く、両側は細い)出る(fnxAimUpd)
   ・必殺技「タイムトラベル」：s.rng(7.33)マス先へ時計の玉を投げ(弾の速さ s.v=6.67)、着地点に半径 s.r(3)マスの“時間のフィールド”を s.t(7)秒つくる(fnxLand)。
       フィールドの中を飛んでいる弾は、毎フレーム fnxK が「撃った人がフィンクスの味方か」で判定する：
         敵の弾 = 速さ ×(1-fe) (=-70%)  /  自分と味方の弾 = 速さ ×(1+fa) (=+30%)  /  フィンクス本人の弾 = さらにダメージ ×(1+fd) (=+25%)
       ・ダメージ増は「フィールドの中を通った弾」に付き(b.fdm)、そのあとフィールドを出ても残る。速さの変化は中にいる間だけ。
       ・フィールドは持ち主が倒されても時間いっぱい残る。同じ持ち主の新しいフィールドができたら、古いほうはすぐ消える。
       ・時計の長針：着地した瞬間は6時(真下)を向き、時計回り(6時→9時→12時)に180度回って、残り0秒(消える瞬間)にちょうど12時(真上)になる(fnxVisUpd の φ)
   ★見た目：フィールド = fnxVis(板6枚。絵は canvas で最初に1回だけ描く fnxDraw / 進み具合の弧だけシェーダー)。
            弾 = mkFnxBolt(3Dの三角のかけら) + vfx.js の vk='fnx' / 投げる玉 = mkFnxOrb + vk='fnxO'
   ★敵のフィンクスは赤(fnxRed)。必殺技の色はスキンで変えない(通常攻撃の色だけスキン対応)。
   ★マルチ：atk(sp)は相手の端末でも走る(撃った方向と aimDist を送っている)ので、フィールドも各端末で同じ場所にできる。ダメージは当てられた側の端末が決める
   ★ボット：bot-ai.js の ultKind='fnx'
   ★ラウンドの切り替え・試合終了：clearField → fnxClear
   ※モデルは未設定(透明)。GOD[29] を models.js に追加すれば表示される。ガジェット・スターパワーなし */
const FNXF=[],FNXFO=.45,FNXPD=1.18,FNXTAU=Math.PI*2;   /* いま出ているフィールド / 消えるときの秒 / 板の大きさ(フィールド半径の何倍か) */
let FNXG=null,FNXA=null;   /* 共有の板の形 / エイム表示(3本の帯) */
const FNXTX={},FNXBM={};   /* 絵のキャッシュ(味方=青 / 敵=赤) / 弾の色つき材質のキャッシュ */
const fnxRed=u=>!!u&&u.team!==P0.team;
/* ---- 弾の時間：フィールドの中の弾の「進む速さの倍率」を返す(ふつうは1)。弾のループから毎フレーム呼ばれる ---- */
function fnxK(b){
 const o=b.o;if(!o)return 1;
 let sl=0,fa=0,ow=0;
 for(const f of FNXF){if(f.st!==1)continue;
  if(Math.hypot(b.x-f.x,b.z-f.z)>=f.r)continue;
  if(f.o.team===o.team){if(f.s.fa>fa)fa=f.s.fa;if(o===f.o&&f.s.fd>ow)ow=f.s.fd}
  else if(f.s.fe>sl)sl=f.s.fe}
 if(ow&&!b.fdm)b.fdm=1+ow;
 const k=(1+fa)*(1-sl),pk=b.fkp||1;
 if(k!==pk){b.fkp=k;if(pk===1)VFX.fnxWarp(b.x,b.z,k,!!o.team)}   /* 入った瞬間に時計の波紋(出るときは出さない) */
 return k}
/* ---- 通常攻撃：3発。中心=強い / 両側=半分 ---- */
function fnxFire(u,s,ang){
 const grp=new Set(),sd={...s,d:s.d2,size:s.size2,child:1};
 snd(u.c.sf,u.x,u.z);
 for(let j=0;j<3;j++)bul(u,j==1?s:sd,ang+(j-1)*s.spr*.5,null,null,grp);
 u.rc=.12}
/* ---- 必殺技：時計の玉を投げる(山なり)。着地したら fnxLand ---- */
function fnxThrow(u,a,s,aimDist){
 const D=aimDist==null?s.rng:Math.max(.8,Math.min(s.rng,aimDist)),p=fpt(u.x,u.z,a,D),L=Math.max(.3,Math.hypot(p.x-u.x,p.z-u.z));
 snd(u.c.ss,u.x,u.z);
 bul(u,{...s,lob:1,rng:L},Math.atan2(p.z-u.z,p.x-u.x));
 u.rc=.15;return 1}
function fnxLand(b){
 const s=b.fnx,o=b.o,red=fnxRed(o);
 snd('fnxLand',b.tx,b.tz);if(Math.hypot(b.tx-P0.x,b.tz-P0.z)<12)shake=Math.max(shake,.25);
 for(const f of FNXF)if(f.o===o&&f.st===1){f.st=2;f.fo=0;VFX.fnxFEnd(f.x,f.z,f.r,f.red)}   /* 同じ人の古いフィールドはすぐ消す */
 const f={o,s,x:b.tx,z:b.tz,r:s.r,t:s.t,st:1,age:0,fo:0,red,ph:Math.random()*6.28,g:null,L:null,am:null};
 fnxVis(f);FNXF.push(f);
 VFX.fnxLandFx(f.x,f.z,f.r,red)}
/* ---- 毎フレーム：残り時間 / 見た目 ---- */
function fnxUpd(dt){
 for(let i=FNXF.length-1;i>=0;i--){const f=FNXF[i];
  if(f.st===1){f.t-=dt;f.age+=dt;if(f.t<=0){f.t=0;f.st=2;f.fo=0;VFX.fnxFEnd(f.x,f.z,f.r,f.red)}}   /* 時間切れ＝針が12時を指した瞬間に、効果が切れて消え始める */
  else f.fo+=dt;
  fnxVisUpd(f,dt);
  if(f.st===2&&f.fo>=FNXFO){fnxFree(f);FNXF.splice(i,1)}}}
/* ---- 見た目：板を6枚(もや / 光の輪 / 外の黒い輪 / 記号の輪 / 針 / 進み具合の弧) ---- */
function fnxGlyph(x,i,u,col){
 x.beginPath();
 switch(i%12){
  case 0:x.arc(0,0,u,0,FNXTAU);x.moveTo(-u,u);x.lineTo(u,-u);break;                                       /* 丸に斜線 */
  case 1:x.moveTo(u*.5,u);x.lineTo(u*.5,-u*.3);x.arc(0,-u*.3,u*.5,0,Math.PI,true);break;                  /* かぎ */
  case 2:x.arc(0,-u*.5,u*.4,0,FNXTAU);x.moveTo(0,-u*.1);x.lineTo(0,u);x.moveTo(0,u*.45);x.lineTo(u*.45,u*.45);x.moveTo(0,u*.85);x.lineTo(u*.32,u*.85);break;   /* 鍵 */
  case 3:x.moveTo(0,-u);x.lineTo(u*.9,u*.7);x.lineTo(-u*.9,u*.7);x.closePath();break;                     /* 三角 */
  case 4:x.arc(0,0,u*.9,0,FNXTAU);x.moveTo(-u*.9,0);x.lineTo(u*.9,0);x.moveTo(0,-u*.9);x.lineTo(0,u*.9);break;   /* 丸に十字 */
  case 5:x.arc(0,0,u,-Math.PI/2,Math.PI/2);x.arc(-u*.35,0,u*.82,Math.PI/2,-Math.PI/2,true);break;       /* 三日月 */
  case 6:x.moveTo(-u,-u*.1);x.lineTo(0,-u*.85);x.lineTo(u,-u*.1);x.moveTo(-u,u*.7);x.lineTo(0,-u*.05);x.lineTo(u,u*.7);break;   /* 二重のやま */
  case 7:x.moveTo(0,-u);x.lineTo(u*.7,0);x.lineTo(0,u);x.lineTo(-u*.7,0);x.closePath();break;             /* ひし形 */
  case 8:x.arc(0,0,u*.3,0,Math.PI*1.6);x.arc(0,0,u*.62,Math.PI*1.6,Math.PI*3.4);x.arc(0,0,u*.95,Math.PI*3.4,Math.PI*5);break;   /* うずまき */
  case 9:x.arc(0,-u*.1,u*.7,0,Math.PI);x.moveTo(0,u*.6);x.lineTo(0,u);x.moveTo(-u*.7,-u*.1);x.lineTo(-u*.7,-u);x.moveTo(u*.7,-u*.1);x.lineTo(u*.7,-u);x.moveTo(0,-u*.1);x.lineTo(0,-u);break;   /* Ψ */
  case 10:x.moveTo(-u*.7,-u);x.lineTo(u*.7,-u);x.lineTo(0,0);x.lineTo(-u*.7,u);x.lineTo(u*.7,u);x.lineTo(0,0);x.closePath();break;   /* 砂時計 */
  default:x.arc(0,0,u*.9,0,FNXTAU);x.moveTo(u*.22,0);x.arc(0,0,u*.22,0,FNXTAU)}                           /* 丸に点 */
 x.stroke()}
function fnxDraw(kind,red){
 const S=512,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d');x.translate(S/2,S/2);x.scale(S/2,S/2);
 const C=red?{cy:'#ff8a6e',bl:'#ff3a3a',pu:'#d02050',wh:'#fff0ea',go:'#ffd0a0',pk:'#ffa090',dk:'12,2,8',h0:'200,40,70',h1:'255,80,60'}
            :{cy:'#5ae6ff',bl:'#3d7dff',pu:'#9a5cff',wh:'#effcff',go:'#ffd84a',pk:'#ff7ac8',dk:'10,6,44',h0:'120,60,240',h1:'64,160,255'};
 const k=1/FNXPD;   /* フィールドの半径(板の端=1) */
 const ring=(r,w,col,bl,al)=>{x.save();x.globalAlpha=al==null?1:al;x.shadowColor=col;x.shadowBlur=bl;x.strokeStyle=col;x.lineWidth=w;x.beginPath();x.arc(0,0,r,0,FNXTAU);x.stroke();x.restore()};
 x.lineCap='round';x.lineJoin='round';
 if(kind==='base'){   /* 紫と青のもや */
  let g=x.createRadialGradient(0,0,0,0,0,k);g.addColorStop(0,`rgba(${C.h0},.2)`);g.addColorStop(.55,`rgba(${C.h0},.27)`);g.addColorStop(.9,`rgba(${C.h1},.34)`);g.addColorStop(1,`rgba(${C.h1},0)`);
  x.fillStyle=g;x.beginPath();x.arc(0,0,k,0,FNXTAU);x.fill();
  g=x.createRadialGradient(0,0,k*.72,0,0,k*1.1);g.addColorStop(0,`rgba(${C.dk},0)`);g.addColorStop(.7,`rgba(${C.dk},.3)`);g.addColorStop(1,`rgba(${C.dk},0)`);
  x.fillStyle=g;x.beginPath();x.arc(0,0,k*1.1,0,FNXTAU);x.fill();
  for(let i=0;i<5;i++){x.strokeStyle=`rgba(${C.h1},.08)`;x.lineWidth=.07;x.beginPath();x.arc(0,0,k*(.25+.14*i),i*1.3,i*1.3+2.3);x.stroke()}
 }else if(kind==='glow'){   /* 二重の光の輪 / 目盛り / 十字線 / まんなかの輪 */
  ring(k*.965,.022,C.cy,16);ring(k*.965,.008,C.wh,4,.9);ring(k*.915,.013,C.bl,12);ring(k*.915,.004,C.cy,3,.9);
  x.save();x.setLineDash([.05,.045]);ring(k*.34,.006,C.cy,6,.5);x.restore();
  for(let i=0;i<60;i++){const a=i/60*FNXTAU,mj=i%5===0,r0=k*(mj?.80:.83),r1=k*.865;
   x.save();x.globalAlpha=mj?.95:.55;x.strokeStyle=mj?C.wh:C.cy;x.lineWidth=mj?.016:.006;x.shadowColor=C.cy;x.shadowBlur=mj?8:3;
   x.beginPath();x.moveTo(Math.sin(a)*r0,-Math.cos(a)*r0);x.lineTo(Math.sin(a)*r1,-Math.cos(a)*r1);x.stroke();x.restore()}
  for(let i=0;i<4;i++){const a=i*Math.PI/2;x.save();x.globalAlpha=.42;x.strokeStyle=C.cy;x.lineWidth=.006;x.shadowColor=C.cy;x.shadowBlur=4;
   x.beginPath();x.moveTo(Math.sin(a)*k*.11,-Math.cos(a)*k*.11);x.lineTo(Math.sin(a)*k*.56,-Math.cos(a)*k*.56);x.stroke();x.restore()}
  ring(k*.062,.02,C.go,12);ring(k*.04,.011,C.pk,8);
  x.save();x.fillStyle=C.wh;x.shadowColor=C.go;x.shadowBlur=10;x.beginPath();x.arc(0,0,k*.018,0,FNXTAU);x.fill();x.restore();
 }else if(kind==='glyph'){   /* 時計の記号の輪(ゆっくり回る) */
  x.save();x.setLineDash([.03,.05]);ring(k*.72,.005,C.cy,4,.4);ring(k*.56,.005,C.cy,4,.4);x.restore();
  for(let i=0;i<12;i++){x.save();x.rotate(i/12*FNXTAU);x.translate(0,-k*.64);x.strokeStyle=C.cy;x.lineWidth=.011;x.shadowColor=C.cy;x.shadowBlur=7;fnxGlyph(x,i,k*.065,C.cy);x.restore()}
 }else if(kind==='outer'){   /* 外がわの、黒く区切られた輪(ゆっくり回る) */
  for(let i=0;i<8;i++){const a0=i/8*FNXTAU+.09,a1=(i+1)/8*FNXTAU-.2;
   x.beginPath();x.arc(0,0,k*1.09,a0,a1);x.arc(0,0,k*1.0,a1,a0,true);x.closePath();x.fillStyle=`rgba(${C.dk},.8)`;x.fill();
   x.save();x.globalAlpha=.85;x.strokeStyle=C.cy;x.lineWidth=.007;x.shadowColor=C.cy;x.shadowBlur=5;x.beginPath();x.arc(0,0,k*1.0,a0,a1);x.stroke();
   x.fillStyle=C.wh;x.beginPath();x.arc(Math.cos(a0)*k*1.0,Math.sin(a0)*k*1.0,.012,0,FNXTAU);x.fill();x.restore()}
 }else if(kind==='hand'){   /* 長針(先が上=12時向き。矢じりつき) */
  const Lh=k*.87,tl=k*.1;
  for(let p=0;p<2;p++){x.save();x.shadowColor=C.cy;x.shadowBlur=p?4:18;
   const g=x.createLinearGradient(0,tl,0,-Lh);g.addColorStop(0,C.go);g.addColorStop(.3,C.wh);g.addColorStop(1,p?C.wh:C.cy);x.fillStyle=g;
   x.beginPath();x.moveTo(-.014,tl);x.lineTo(.014,tl);x.lineTo(.006,-Lh*.84);x.lineTo(-.006,-Lh*.84);x.closePath();x.fill();
   x.beginPath();x.moveTo(0,-Lh);x.lineTo(.052,-Lh*.82);x.lineTo(0,-Lh*.87);x.lineTo(-.052,-Lh*.82);x.closePath();x.fill();
   x.beginPath();x.arc(0,tl,.022,0,FNXTAU);x.fill();x.restore()}}
 return c}
function fnxTex(kind,red){
 const kk=kind+(red?'r':'b');if(FNXTX[kk])return FNXTX[kk];
 const t=new T.CanvasTexture(fnxDraw(kind,red));t.encoding=T.sRGBEncoding;t.anisotropy=AN;return FNXTX[kk]=t}
function fnxVis(f){
 const red=f.red,R=f.r*FNXPD,g=new T.Group();g.position.set(f.x,0,f.z);
 if(!FNXG){FNXG=new T.PlaneGeometry(2,2);FNXG.rotateX(-Math.PI/2);SHARED_GEOMETRIES.add(FNXG)}
 const mk=(kind,add,y,ro)=>{const m=new T.Mesh(FNXG,new T.MeshBasicMaterial({map:fnxTex(kind,red),transparent:true,opacity:0,depthWrite:false,blending:add?T.AdditiveBlending:T.NormalBlending}));
  m.position.y=y;m.renderOrder=ro;m.scale.set(R,1,R);m.frustumCulled=false;g.add(m);return m};
 const L={base:mk('base',0,.03,2),glow:mk('glow',1,.034,3),outer:mk('outer',0,.038,4),glyph:mk('glyph',1,.042,5)};
 /* 進み具合の弧(輪に沿って、6時から針の位置まで) */
 const am=new T.Mesh(FNXG,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
  uniforms:{uP:{value:0},uA:{value:0},uK:{value:1/FNXPD},uC:{value:new T.Color(red?0xff9a7a:0x7aeaff)}},
  vertexShader:'varying vec2 vP;void main(){vP=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 vP;uniform float uP,uA,uK;uniform vec3 uC;void main(){float rr=length(vP)/uK;float band=smoothstep(.875,.9,rr)*(1.-smoothstep(.935,.96,rr));'
   +'float ps=atan(vP.x,-vP.y);if(ps<0.)ps+=6.2831853;float d=ps-3.1415927;float inside=step(0.,d)*step(d,uP);float t=d/max(uP,.001);'
   +'float a=band*inside*(.25+.75*t);gl_FragColor=vec4(uC*(1.+.7*t),a*uA);}'}));
 am.position.y=.05;am.renderOrder=6;am.scale.set(R,1,R);am.frustumCulled=false;g.add(am);
 L.hand=mk('hand',1,.056,7);
 f.g=g;f.L=L;f.am=am;gs.add(g);fnxVisUpd(f,0)}
function fnxVisUpd(f,dt){
 const L=f.L;if(!L)return;
 const ap=Math.min(1,f.age/.45),ez=1-Math.pow(1-ap,3);
 let sc=.2+.8*ez,al=Math.min(1,ap*2.2);
 if(f.st===2){const q=Math.min(1,f.fo/FNXFO);al*=1-q;sc*=1+.08*q}
 const p=f.st===1?Math.max(0,Math.min(1,1-f.t/f.s.t)):1,ph=Math.PI+Math.PI*p;   /* 針の角度 φ：6時(π)から時計回りに π だけ進み、残り0秒で12時(2π) */
 f.g.scale.set(sc,1,sc);
 L.hand.rotation.y=-ph;L.outer.rotation.y=-tm*.35;L.glyph.rotation.y=tm*.22;
 const pu=.88+.12*Math.sin(tm*4+f.ph);
 L.base.material.opacity=.9*al;L.glow.material.opacity=al*pu;L.outer.material.opacity=.95*al;L.glyph.material.opacity=.85*al*pu;L.hand.material.opacity=al;
 f.am.material.uniforms.uP.value=Math.PI*p;f.am.material.uniforms.uA.value=al;
 if(f.st===1&&dt>0){
  const rr=f.r*.87*sc;
  VFX.fnxTick(f.x,f.z,f.r*sc,f.red,dt,al,f.x+Math.sin(ph)*rr,f.z-Math.cos(ph)*rr)}}
function fnxFree(f){if(f.g){gs.remove(f.g);f.g.traverse(c=>{if(c.material)c.material.dispose()});f.g=null;f.L=null;f.am=null}}
function fnxClear(){for(const f of FNXF)fnxFree(f);FNXF.length=0;if(FNXA)FNXA.forEach(m=>{m.visible=false})}
/* ---- 弾・投げる玉の3Dモデル ---- */
function fnxTriGeo(ax,az,bx,bz,cx,cz){const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array([ax,0,az,bx,0,bz,cx,0,cz]),3));return g}
let FNXTR=null;
const fnxBM=c=>FNXBM[c]||(FNXBM[c]=new T.MeshBasicMaterial({color:c,side:T.DoubleSide}));
function mkFnxBolt(u){   /* 水色の矢じり形の三角のかけらのかたまり + うしろに続く紫の三角 (敵は赤) */
 if(!FNXTR)FNXTR=fnxTriGeo(0,1.7,-1.05,-.75,1.05,-.75);
 const red=fnxRed(u),h=red?0:VFX.skH(u),H=c=>mtHex(c,h),g=new T.Group();
 const A=red?0xff5a4a:H(0x4ad8ff),W=red?0xffe8e0:H(0xe8fbff),B=red?0xb01830:H(0x8a4cff),Bl=red?0xff7a6a:H(0xc09aff);
 const add=(c,x,y,z,ry,s)=>{const m=new T.Mesh(FNXTR,fnxBM(c));m.position.set(x,y,z);m.rotation.y=ry;m.scale.set(s,1,s);g.add(m)};
 add(A,0,0,0,0,1);add(W,0,.12,.2,0,.5);add(A,-1.1,.04,-.9,.35,.5);add(A,1.1,.04,-.9,-.35,.5);
 add(B,0,.02,-2,0,.65);add(Bl,.55,.0,-3,-.3,.5);add(B,-.5,.0,-3.8,.5,.4);add(Bl,.1,.02,-4.6,0,.3);
 return g}
function mkFnxOrb(u){   /* 投げる時計の玉：光る芯 + 交差する2つの輪 */
 const red=fnxRed(u),g=new T.Group(),pv=new T.Group();g.add(pv);g.userData.pv=pv;
 P(pv,SP,red?0xffe8e0:0xe8fbff,0,0,0,[.2,.2,.2],{e:1.2,no:1});
 P(pv,TR,red?0xff5a4a:0x6a5cff,0,0,0,[.36,.36,.36],{e:1.4,no:1,r2:[Math.PI/2,0,0]});
 P(pv,TR,red?0xffb0a0:0x58e0ff,0,0,0,[.3,.3,.3],{e:1.4,no:1});
 return g}
/* ---- エイム表示：通常攻撃=半透明の白い帯が3本 ---- */
function fnxAimUpd(p,s0,on,sp,a){
 const want=!!(on&&p.alive&&s0&&s0.fnxA&&!sp);
 if(!want){if(FNXA)FNXA.forEach(m=>{m.visible=false});return}
 if(!FNXA){
  const g=new T.PlaneGeometry(1,1);g.rotateX(-Math.PI/2);g.translate(0,0,.5);
  FNXA=[0,1,2].map(()=>{const m=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{uA:{value:1}},
   vertexShader:'varying float vZ,vX;void main(){vZ=position.z;vX=position.x*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying float vZ,vX;uniform float uA;void main(){float e=abs(vX);float edge=1.-smoothstep(.5,1.,e);float a=mix(.5,.2,vZ)*(.5+.5*edge);gl_FragColor=vec4(vec3(1.),a*uA*smoothstep(0.,.05,vZ));}'}));
   m.renderOrder=2;m.frustumCulled=false;gs.add(m);return m})}
 FNXA.forEach((m,j)=>{const w=(j==1?s0.size:s0.size2)*2.1;m.visible=true;m.position.set(p.x,.06,p.z);m.rotation.y=Math.PI/2-(a+(j-1)*s0.spr*.5);m.scale.set(w,1,s0.rng)})}

/* ============ シリウス ============
   u.shs = ストック中のシャドウ数(0〜3) / u.shc = 次のストックまでのヒット数
   シャドウ = 本体と同じキャラの味方ユニット(u.sow に持ち主)。本体が倒されるか試合が終わると消える */
const SHN=3;let shUi=null,shMk=null;
function mkStarBomb(m){const pv=m.userData.pv;pv.children.forEach(c=>{c.visible=false});P(pv,SP,0x5aa8ff,0,0,0,[.3,.3,.3],{e:1});P(pv,SP,0xffffff,0,0,0,[.16,.16,.16],{e:1.6})}
function binFire(u,s,ang,aimDist){
 const D=aimDist==null?s.rng:Math.max(.8,Math.min(s.rng,aimDist)),vol={c:0};
 u.dir=ang;u.fa=.4;u.rv=1.2;u.lh=0;u.rc=.12;
 snd(u.c.sf,u.x,u.z,u.sow?.5:1);   /* シャドウは音量を半分に(3体で連射しても割れないように) */
 /* シャドーストライク：まっすぐ飛ぶ単体攻撃 */
 bul(u,{d:s.d,v:s.v,rng:s.rng,size:s.size||.22},ang);
 {const b=B[B.length-1];b.vol=vol;b.sbn=1}
 /* スターボム：壁を越えて着弾し、範囲ダメージ(爆風はbn回) */
 bul(u,{lob:1,d:s.bd,v:s.bv,rng:D,aoe:s.aoe,size:.3},ang);
 {const b=B[B.length-1];b.vol=vol;b.sbn=1;b.nc=1;b.bin=s;if(b.m&&b.m.userData&&b.m.userData.pv)mkStarBomb(b.m)}}
function binPulse(b,first){
 const o=b.o,R=b.aoe+.4;let n=0;
 if(first){VFX.explode(b,R);snd('boom',b.x,b.z);if(Math.hypot(b.x-P0.x,b.z-P0.z)<10)shake=Math.max(shake,.3)}
 else{const pc=mtHex(o.team?0xff5a48:0x7ab4ff,VFX.skH(o));VFX.ring(b.x,b.z,.3,R,.35,pc,.9);fx(b.x,.8,b.z,pc,12)}   /* 2回目以降の爆風：敵は赤(skHが0)。通常攻撃なのでスキンの色もかける */
 if(HS)hsAoe(b.x,b.z,R,b.d,o,1);
 for(const e of U){if(e.team==o.team||!e.alive||e.lp)continue;if(Math.hypot(e.x-b.x,e.z-b.z)<R){dmg(e,b.d,o,1);if(!e.isBox)n++}}   /* 箱にもダメージは入るが、ヒット数(=ストック)には数えない */
 return n}
function binBoom(b){
 const o=b.o,s=b.bin,n=binPulse(b,1);if(n)binHit(b.vol,o);
 for(let i=1;i<(s.bn||1);i++){const c={x:b.x,z:b.z,o,d:b.d,aoe:b.aoe};o.q.push({t:.4*i,f:()=>{binPulse(c,0)}})}}
function binHit(vol,o){if(!vol||vol.c||!o||o.rem||o.sow)return;vol.c=1;shAdd(o)}
function shAdd(o){
 const S=o.c.s;if(!S||!S.shsum)return;
 if((o.shs|0)>=SHN){o.shc=0;o.sup=100;return}
 const need=S.hits||4;o.shc=(o.shc|0)+1;
 if(o.shc>=need){o.shc=0;o.shs=(o.shs|0)+1;fx(o.x,1,o.z,0x8a7cff,10)}
 o.sup=(o.shs|0)>=1?100:o.shc/need*100}
function shList(o){return U.filter(u=>u.sow===o&&u.alive&&!u.tur)}
function shKill(u,quiet){const i=U.indexOf(u);if(i>=0)U.splice(i,1);if(!quiet)fx(u.x,1,u.z,0x8a6cff,14);if(u.root.parent)u.root.parent.remove(u.root);disposeUnit(u)}
function shClear(){for(let i=U.length-1;i>=0;i--)if(U[i].sow)shKill(U[i],1)}
function shUpd(dt){for(let i=U.length-1;i>=0;i--){const u=U[i];if(!u.sow)continue;if(!u.alive||(!u.sow.alive&&!u.tur)||state!='play')shKill(u,!u.alive||!!u.tur)}}
function shMake(o,i,n,a){
 const u=mkUnit(o.c.id,o.team,o.si,false),off=i-(n-1)/2,px=-Math.sin(a),pz=Math.cos(a);
 let x=o.x+Math.cos(a)*1.4+px*off*1.3,z=o.z+Math.sin(a)*1.4+pz*off*1.3;if(hit(x,z,.34)){x=o.x;z=o.z}
 u.x=x;u.z=z;u.pk={x,z};u.root.position.set(x,0,z);u.sow=o;u.sidx=i;u.sn=n;u.goto=null;u.sfc=.1+i*.12;u.dir=a;
 u.mx=u.hp=Math.round(o.mx*(o.c.s.shp||.6));u.nm='シャドウ';u.ncol='#b9a8ff';u.ammo=AMX(u);u.acd=0;u.sup=0;u.rsh=0;u.bk='';return u}
function shSummon(u,a,s){
 const n=Math.min(SHN,u.shs|0);if(n<1)return 1;
 u.shs=0;u.shc=0;u.sup=0;
 const old=shList(u);while(old.length+n>SHN)shKill(old.shift());
 snd(u.c.ss,u.x,u.z);fx(u.x,.9,u.z,0x8a7cff,22);VFX.ring(u.x,u.z,.3,2.6,.5,0x8a7cff,.9);u.fa=Math.max(u.fa,.35);
 for(let i=0;i<n;i++)shMake(u,i,n,a);
 return 1}
function shGo(o,x,z,net){
 if(MPG.on&&!net&&o&&!o.rem&&MPG.sendShGo)MPG.sendShGo(o,x,z);
 for(const u of shList(o))u.goto=x==null?null:{x,z};
 if(x!=null){VFX.ring(x,z,.3,1.4,.45,0xb9a8ff,.9);fx(x,.6,z,0xb9a8ff,10)}else for(const u of shList(o))fx(u.x,.9,u.z,0xb9a8ff,8)}
function shShot(u,e,a,L){
 /* 本体と同じ攻撃(シャドーストライク＋スターボム)を、影のダメージ倍率(sdm)で撃つ。弾数を使い、リロードで回復する */
 const o=u.sow,k=o.c.s.sdm||.55,A=o.c.a;
 u.ammo-=1;u.acd=A.ad||.6;
 binFire(u,{...A,d:Math.round(A.d*k),bd:Math.round(A.bd*k)},a,Math.max(.8,L))}
function shAI(u,dt){
 const o=u.sow;if(!o||!o.alive||u.fz>0||u.cc)return;
 const S=o.c.s,k=u.sidx|0;let tx,tz;
 if(u.goto){const a=k*2.094+.6;tx=u.goto.x+Math.cos(a)*.9;tz=u.goto.z+Math.sin(a)*.9;if(hit(tx,tz,.34)){tx=u.goto.x;tz=u.goto.z}}
 else{const a=o.dir+Math.PI+(k-((u.sn||1)-1)/2)*.95;tx=o.x+Math.cos(a)*1.8;tz=o.z+Math.sin(a)*1.8}
 const dx=tx-u.x,dz=tz-u.z,d=Math.hypot(dx,dz);let vx=0,vz=0;
 if(d>.35){const f=Math.min(1.8,.8+d*.25),sp=spd(o)*f;vx=dx/d*sp;vz=dz/d*sp;u.mvg=1;if(u.fa<=0)u.dir=Math.atan2(dz,dx)}
 drive(u,dt,vx,vz);
 u.sfc=(u.sfc==null?.1:u.sfc)-dt;
 if(u.sfc<=0){const R=o.c.a.rng,e=(u.ammo>=1&&(u.acd||0)<=0&&!u.lp)?near(u,R):null;
  if(e){const ex=e.x-u.x,ez=e.z-u.z,L=Math.hypot(ex,ez);if(L<=R){shShot(u,e,Math.atan2(ez,ex),L);u.sfc=.05}else u.sfc=.1}   /* 弾がある間は撃てるだけ撃つ(本体と同じ連射間隔) */
  else u.sfc=.1}}
/* 影ボタン(タップ＝呼び戻し / ドラッグして離す＝その地点へ移動)と、必殺技ボタンのストック数 */
function shUiInit(){
 const hd=$('#hud'),sp=$('#sup');if(!hd||!sp)return;
 const b=document.createElement('div');b.id='shc';b.textContent='👥';
 b.style.cssText='position:absolute;display:none;right:calc(env(safe-area-inset-right,0px) + 236px);bottom:calc(env(safe-area-inset-bottom,0px) + 34px);width:66px;height:66px;border-radius:50%;background:radial-gradient(#9a8cff,#4a3cc0);border:4px solid #1c1470;box-shadow:0 0 0 6px #7a6cff33;color:#fff;font-size:30px;line-height:58px;text-align:center;z-index:5;touch-action:none;user-select:none;-webkit-user-select:none;pointer-events:auto';
 hd.appendChild(b);
 const n=document.createElement('i');n.id='shn';
 n.style.cssText='position:absolute;right:-4px;bottom:-4px;min-width:26px;height:26px;border-radius:13px;background:#ffd23f;color:#3a2300;font:900 17px/26px sans-serif;font-style:normal;text-align:center;border:2px solid #7a4a00;display:none;z-index:6;pointer-events:none';
 /* 必殺技ボタンの数字は廃止(HPバー右のバッジに移動)。n は画面に付けない */
 shUi={b,n,id:null,o:null,on:0,aim:0,a:0,d:0};
 b.onpointerdown=e=>{shUi.id=e.pointerId;try{b.setPointerCapture(e.pointerId)}catch(x){}shUi.o=gp(e);shUi.on=0;shUi.aim=0};
 b.onpointermove=e=>{if(e.pointerId!=shUi.id)return;const q=gp(e),dx=q.x-shUi.o.x,dy=q.y-shUi.o.y,dd=Math.hypot(dx,dy);if(dd>16)shUi.on=1;
  if(shUi.on){if(dd<cancelR(b))shUi.aim=0;else{shUi.aim=1;shUi.a=Math.atan2(dy,dx);shUi.d=aimR(dd,b)}}};
 b.onpointerup=e=>{if(e.pointerId!=shUi.id)return;shUi.id=null;const was=shUi.aim,on=shUi.on;shUi.aim=0;shUi.on=0;
  if(state!='play'||!P0.alive||!P0.c.s.shsum)return;
  if(on){if(was){const t=leapEnd(P0,shUi.a,1+11*shUi.d);shGo(P0,t.x,t.z)}}else shGo(P0,null)};
 b.onpointercancel=()=>{shUi.id=null;shUi.aim=0;shUi.on=0}}
function shHud(){
 if(!shUi)return;const p=P0,sir=!!(p&&p.c&&p.c.s&&p.c.s.shsum),live=sir&&p.alive?shList(p).length:0;
 const bd=live>0?'block':'none';if(shUi.b.style.display!==bd)shUi.b.style.display=bd;
 const k=sir?(p.shs|0):0,t=k>0?String(k):'';if(shUi.n.textContent!==t)shUi.n.textContent=t;
 const nd=k>0?'block':'none';if(shUi.n.style.display!==nd)shUi.n.style.display=nd;
 const on=!!(shUi.aim&&live>0&&p.alive);
 if(on&&!shMk){shMk=new T.Mesh(new T.RingGeometry(.8,1,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xb9a8ff,transparent:true,opacity:.9,depthWrite:false}));shMk.position.y=.07;gs.add(shMk)}
 if(shMk){shMk.visible=on;if(on){const q=leapEnd(p,shUi.a,1+11*shUi.d);shMk.position.x=q.x;shMk.position.z=q.z}}}

/* ============ サージ ============
   u.stg = いまの強化段階(0〜3)。通常攻撃の射程と分裂数は atkSpec で段階に合わせる。 */
/* ============ マンディ：集中力ゲージ ============
   止まっている間 u.foc(0〜1)が ft 秒で満タンになり、通常攻撃の射程が r0 → rng に伸びる。動くと fd/秒で減る。
   見た目：足もとに黄色い円弧(ゲージ)。満タンで水色の輪に変わり、くるくる回る(fcRing) */
const fcRng=u=>{const a=u.c.a;return a.r0+(a.rng-a.r0)*Math.max(0,Math.min(1,u.foc||0))},FCG=[];
const fcGeo=n=>FCG[n]||(FCG[n]=(()=>{const g=new T.RingGeometry(.82,.94,48,1,Math.PI/2,Math.PI*2*Math.max(.001,n/24));g.rotateX(-Math.PI/2);SHARED_GEOMETRIES.add(g);return g})());
let FCS=null;const fcSwirl=()=>FCS||(FCS=(()=>{const g=new T.RingGeometry(.99,1.1,16,1,0,1.05);g.rotateX(-Math.PI/2);SHARED_GEOMETRIES.add(g);return g})());
function fcMk(u){const g=new T.Group(),m=new T.Mesh(fcGeo(24),new T.MeshBasicMaterial({color:0xffd23f,transparent:true,opacity:.95,depthWrite:false,side:T.DoubleSide})),w=new T.Group();
 for(let i=0;i<3;i++){const a=new T.Mesh(fcSwirl(),new T.MeshBasicMaterial({color:0x9ae4ff,transparent:true,opacity:.9,depthWrite:false,side:T.DoubleSide}));a.rotation.y=i*Math.PI*2/3;w.add(a)}
 g.add(m,w);g.position.y=.07;g.visible=false;g.renderOrder=2;u.root.add(g);return u.fcr={g,m,w,n:24}}
function fcUpd(u,dt){const a=u.c.a,f0=u.foc||0;let f=f0;
 if(u.mvg||u.fz>0||u.lp||u.dash)f=Math.max(0,f-dt*(a.fd||3));else f=Math.min(1,f+dt/(a.ft||1.2));
 u.foc=f;if(f>=1&&f0<1&&!u.rem&&u.alive)VFX.ring(u.x,u.z,.4,1.7,.3,0x7ad8ff,.8);   /* 満タンになった瞬間に輪が広がる */
 let r=u.fcr;if(!r){if(f<=.02)return;r=fcMk(u)}
 const on=f>.02&&u.alive;r.g.visible=on;if(!on)return;
 const n=Math.max(1,Math.round(f*24));if(r.n!==n){r.n=n;r.m.geometry=fcGeo(n)}
 const full=f>=.999;r.m.material.color.setHex(full?0x7ad8ff:0xffd23f);r.w.visible=full;if(full)r.w.rotation.y-=dt*3.4}
function atkRng(u){if(u.c.id===35||u.c.a.wx)return atkSpec(u).rng;if(u.c.a.fc)return fcRng(u);if(u.c.a.mdash)return atkSpec(u).rng;if(u.tf&&u.c.tf)return u.c.tf.reach;return u.stg>=2&&u.c.stg?u.c.stg.rng:u.c.a.rng}
function atkSpec(u){const a=u.c.a;if(a.wx)return wxSpec(a);if(u.c.id===35)return(u.evo||0)===1?a.e1:(u.evo||0)===2?a.e2:a;
const k=u.c.stg;if(a.fc)return{...a,rng:fcRng(u)};if(a.mdash)return mdLong(u)?{...a,rng:a.lrng}:a;if(!a.juice||!k||!(u.stg>=2))return a;return{...a,rng:k.rng,sn:u.stg>=3?k.sn:a.sn}}
/* 浮動小数の誤差で 99.999…% のまま必殺技が撃てなくならないようにする */
function addSup(v,add){const n=v+add;return n>99.999?100:n}
/* 命中した弾を分裂させる。2つ＝真横(左右90度) / 6つ＝左右に3つずつ(45・90・135度)。hit=当たった相手(分裂弾はその相手には当たらない) */
function surgeSplit(b,hit){const s=b.sp,u=b.o;if(!s||!u)return;b.sp=null;
 const base=Math.atan2(b.vz,b.vx),n=s.sn||2,side=Math.max(1,Math.round(n/2));
 const child={d:s.d*(s.sd||.5),v:s.v,rng:s.sr||3.5,size:(s.size||.3)*.7,chm:.5,child:1};
 for(const dir of[-1,1])for(let i=0;i<side;i++){const off=side>1?Math.PI/4+i*(Math.PI/2)/(side-1):Math.PI/2;
  bul(u,child,base+dir*off,b.x,b.z,new Set());B[B.length-1].h.add(hit)}
 fx(b.x,.9,b.z,mtHex(0x8fe4ff,VFX.skH(u)),8)}   /* 分裂は通常攻撃なのでスキンの色 */
function setStage(u,n){u.stg=Math.max(0,Math.min(3,n|0))}
function surgeUp(u){const before=u.stg|0;setStage(u,before+1);if(u.stg===before)return;
 VFX.ring(u.x,u.z,.2,1.6,.45,u.c.bc,.95);fx(u.x,1,u.z,u.c.bc,18);
 if(u.isP)msg(['移動速度アップ！','射程アップ！','分裂弾が増えた！'][u.stg-1],1200)}
/* ============ コスモ ============
   通常攻撃「オービット」: 3発が1つの中心点のまわりを回りながら進む。進むほど輪が広がり、サイズ・ダメージが増える(ramp:1 → 1000〜2000)
   必殺技「グラビティプル」: ブラックホールを直線に撃ち出す(敵は通り抜け、壁の手前か射程の終点で停止)。止まった地点の地面に重力エリアを設置(6秒)。エリアに入った味方の弾は近くの敵を自動追尾(magHome) */
function orbFire(u,s,ang){snd(u.c.sf,u.x,u.z);const n=s.n||3,gr=new Set(),ph=ang+Math.PI/2;u.fa=Math.max(u.fa,.35);u.rc=.12;
 for(let i=0;i<n;i++){bul(u,s,ang,null,null,gr);const b=B[B.length-1];b.pk=i;b.orb={cx:b.x,cz:b.z,ph:ph+i*Math.PI*2/n,w:s.orw||8,r0:s.or0||.15,r1:s.or1||1.3}}}
function orbMove(b,dt){const o=b.orb,k=Math.max(0,Math.min(1,1-b.l/b.s0));o.cx+=b.vx*dt;o.cz+=b.vz*dt;o.ph+=o.w*dt;const R=o.r0+(o.r1-o.r0)*Math.pow(k,.85);b.x=o.cx+Math.cos(o.ph)*R;b.z=o.cz+Math.sin(o.ph)*R;b.r=b.z0*(.55+.95*k)*1.25+.14}
/* ============ チャーリー ============
   通常攻撃「ヨーヨー」: 前方へ投げる(弾数1)。敵(貫通しない)か壁に当たる、または射程の限界で手元へ戻る。戻り中は当たり判定なし。
     戻ってくるまで次は投げられず、手元に戻った瞬間からリロード(rl秒)が始まる。
   必殺技「コクーン」: 糸玉を直線に投げ、最初に当たった敵をマユに閉じ込める(貫通しない)。
     マユの中の敵は行動不能＆ダメージ無効。マユのHPは最大値の cdk(25%)/秒で減り、0で解放＋rd(800)ダメージ */
const YY=[],YTM=new T.MeshBasicMaterial({color:0x41e3fa,transparent:true,opacity:.9,depthWrite:false}),YTMR=new T.MeshBasicMaterial({color:0xff4a3a,transparent:true,opacity:.9,depthWrite:false}),YV=new T.Vector3(),YUP=new T.Vector3(0,1,0);
function mkYoyo(){const g=new T.Group(),sp=new T.Group(),Z=[0,0,Math.PI/2];g.add(sp);g.userData.sp=sp;
 [-1,1].forEach(q=>P(sp,CY,0xff5f9e,q*.11,0,0,[.3,.06,.3],{r2:Z,e:.35}));P(sp,CY,0xffe27a,0,0,0,[.1,.2,.1],{r2:Z,e:.6,no:1});
 [-1,1].forEach(q=>P(sp,TR,0xffffff,q*.15,0,0,[.3,.3,.5],{r2:[0,Math.PI/2,0],no:1,e:.5}));return g}
function mkSilk(){const g=new T.Group();P(g,SP,0xf6f0e2,0,0,0,[.36,.36,.36],{e:.45});
 P(g,TR,0xb8a4ee,0,0,0,[.4,.4,.55],{r2:[Math.PI/2,0,0],no:1,e:.35});P(g,TR,0xb8a4ee,0,0,0,[.4,.4,.55],{r2:[0,Math.PI/2,0],no:1,e:.35});return g}
function yoyoFire(u,s,ang){if(u.yoy||!u.alive)return;snd(u.c.sf,u.x,u.z);u.fa=Math.max(u.fa,.35);u.rc=.12;
 const m=mkYoyo(),t=new T.Mesh(CY,u.team?YTMR:YTM);m.position.set(u.x,.9,u.z);m.rotation.y=Math.PI/2-ang;t.visible=false;gs.add(m);gs.add(t);
 const y={o:u,x:u.x,z:u.z,a:ang,ph:0,l:s.rng,v:s.v,vb:s.vb||s.v*1.25,d:s.d,r:s.hr||s.size||.6,m,t,sp:0,hh:new Set(),dead:0,fr:0};
 m.visible=false;u.yoy=y;YY.push(y)}
function yyKill(y){if(!y||y.fr)return;y.fr=1;y.dead=1;gs.remove(y.m);gs.remove(y.t);
 y.m.traverse(o=>{if(o.isMesh&&o.material&&o.material!==OL)o.material.dispose()});if(y.o&&y.o.yoy===y)y.o.yoy=null}
function yyTurn(y,wall){if(y.ph)return;y.ph=1;VFX.yoyoTurn(y,wall);fx(y.x,.9,y.z,wall?0xffffff:mtHex(0xffe27a,VFX.skH(y.o)),wall?5:3);if(wall)VFX.ring(y.x,y.z,.15,.8,.2,0xffffff,.7)}
function yoyoUpd(dt){for(let i=YY.length-1;i>=0;i--){const y=YY[i],o=y.o;
  if(y.dead){YY.splice(i,1);continue}
  if(!o.alive){yyKill(y);YY.splice(i,1);continue}
  y.sp+=dt*24;y.m.userData.sp.rotation.x=y.sp;
  if(y.ph==0){
   const st=Math.min(y.v*dt,y.l),cx=Math.cos(y.a),cz=Math.sin(y.a);y.x+=cx*st;y.z+=cz*st;y.l-=st;
   if(bsolid(y.x,y.z)&&!gmIn(o.team,y.x,y.z)){y.x-=cx*st;y.z-=cz*st;yyTurn(y,1)}
   else{
    if(HS&&hsBul({o,dead:0,h:y.hh,x:y.x,z:y.z,vx:cx*y.v,vz:cz*y.v,r:y.r,d:y.d,s0:1,l:1,rp:0,p:0}))yyTurn(y,0);
    if(!y.ph)for(const e of U){if(!e.alive||e.lp||e.cc||e.team==o.team||y.hh.has(e))continue;
     if(Math.hypot(e.x-y.x,e.z-y.z)<y.r+(e.c.hr!=null?e.c.hr:.4)){y.hh.add(e);dmg(e,y.d,o,0,1);yyTurn(y,0);break}}
    if(!y.ph&&y.l<=.001)yyTurn(y,0)}}
  else{
   const dx=o.x-y.x,dz=o.z-y.z,d=Math.hypot(dx,dz),st=y.vb*dt;
   if(d<=st+.45){VFX.ring(o.x,o.z,.2,1,.25,mtHex(o.team?0xff9a8a:0x8ff0ff,VFX.skH(o)),.8);yyKill(y);YY.splice(i,1);continue}
   y.x+=dx/d*st;y.z+=dz/d*st;y.a=Math.atan2(dz,dx);y.m.rotation.y=Math.PI/2-y.a}
  y.m.position.set(y.x,.9,y.z);
  {const dx=y.x-o.x,dz=y.z-o.z,L=Math.hypot(dx,dz);if(L>.12){y.t.visible=true;y.t.position.set((o.x+y.x)/2,.9,(o.z+y.z)/2);y.t.scale.set(.036,L,.036);YV.set(dx/L,0,dz/L);y.t.quaternion.setFromUnitVectors(YUP,YV)}else y.t.visible=false}
  VFX.yoyoTick(y,dt);if(Math.random()<dt*28)fx(y.x,.9,y.z,mtHex(o.team?0xff8a7a:0x8ff0ff,VFX.skH(o)),1)}}
function mkCocoon(sc){const g=new T.Group();P(g,SP,0xf6f0e2,0,.86*sc,0,[.64*sc,.86*sc,.64*sc],{e:.3,r:.8});
 [-.72,-.28,.2,.62].forEach(t=>{const r=.64*Math.sqrt(1-t*t)*1.03*sc;P(g,TR,0xbcaef0,0,(.86+t*.86)*sc,0,[r,r,.5*sc],{r2:[Math.PI/2,0,0],no:1,e:.25})});
 P(g,SP,0xffffff,-.2*sc,1.3*sc,.3*sc,[.1*sc,.16*sc,.05*sc],{no:1,e:.8});return g}
function ccApply(e,o,s){if(e.isBox||e.tur||!e.alive||e.cc||e.lp||e.rsh>0)return;
 const mx=s.chp||4200,sc=e.c.sc||1,m=mkCocoon(sc);
 e.cc={hp:mx,mx,o,dk:s.cdk||.25,rd:s.rd||800,m,t:0};
 e.fz=Math.max(e.fz,.2);e.dash=null;e.kn=null;e.q=[];e.str=0;e.bn=0;e.bf=null;e.iv={x:0,z:0};
 e.root.add(m);e.body.visible=false;e.bk='';
 snd(o.c.ss,e.x,e.z);VFX.ring(e.x,e.z,.3,2,.45,0xf6f0e2,.9);VFX.burst(e.x,1,e.z,0xf6f0e2,20);VFX.flash(e.x,e.z,0xfff2c0,2);
 if(e.isP)msg('マユに閉じ込められた！',1500);else if(o.isP)msg('コクーン命中！',1200)}
function ccEnd(u,quiet){const c=u.cc;if(!c)return;u.cc=null;u.root.remove(c.m);
 c.m.traverse(o=>{if(o.isMesh&&o.material&&o.material!==OL)o.material.dispose()});
 u.body.visible=true;u.bk='';if(u.fz>0&&!u.fzF)u.fz=0;
 if(quiet)return;
 snd('big',u.x,u.z);VFX.ring(u.x,u.z,.3,2.4,.4,0xffffff,.95);VFX.burst(u.x,1,u.z,0xf6f0e2,26);VFX.flash(u.x,u.z,0xfff2c0,2.4);if(u.isP)shake=Math.max(shake,.3);
 if(u.alive)dmg(u,c.rd,c.o,1,0)}
function ccUpd(dt){for(const u of U){const c=u.cc;if(!c)continue;if(!u.alive){ccEnd(u,1);continue}
  c.t+=dt;c.hp-=c.mx*c.dk*dt;const lo=c.hp/c.mx<.3;c.m.rotation.z=Math.sin(c.t*(lo?38:12))*(lo?.09:.04);c.m.scale.y=1+Math.sin(c.t*7)*.02;
  if(c.hp<=0){c.hp=0;ccEnd(u,0)}}}
const MAG_STICK=true;   /* true: 一度エリアに入った弾は、エリアを出たあとも追尾し続ける / false: エリアの中にいる間だけ追尾 */
/* エリア内に入った味方の弾に追尾(b.hm=旋回速度)を付け、追尾中の弾は近くの敵へ向きを変える */
function magHome(b,dt){if(b.lob||b.mg||b.dead||!b.o)return;
 let q0=null;
 if(MAG.length)for(const q of MAG){if(q.t<=0||q.o.team!==b.o.team)continue;if(Math.hypot(b.x-q.x,b.z-q.z)<q.r){q0=q;break}}
 if(q0){if(!b.hm)VFX.burst(b.x,.9,b.z,b.o.team?0xffa090:0x9ac8ff,4);b.hm=q0.hm;b.hs=q0.sk}else if(!MAG_STICK)b.hm=0;
 if(!b.hm)return;
 let t=null,bd=b.hs||8;
 for(const e of U){if(!e.alive||e.team==b.o.team||e.lp||e.cc||b.h.has(e)||!vis(e,b.o))continue;const d=Math.hypot(e.x-b.x,e.z-b.z);if(d<bd&&bclear(b.x,b.z,e.x,e.z)){bd=d;t=e}}
 if(!t)return;
 const ca=Math.atan2(b.vz,b.vx);let df=Math.atan2(t.z-b.z,t.x-b.x)-ca;df=Math.atan2(Math.sin(df),Math.cos(df));
 const tn=Math.max(-b.hm*dt,Math.min(b.hm*dt,df)),sp=Math.hypot(b.vx,b.vz),na=ca+tn;
 b.vx=Math.cos(na)*sp;b.vz=Math.sin(na)*sp;b.m.rotation.y=Math.PI/2-na}
/* 発射位置から角度a方向へ距離Dまで進み、壁(弾を止めるブロック)の手前で止まる地点を返す */
function gravEnd(u,a,D){const c=Math.cos(a),s=Math.sin(a);let d=0;while(d<D){const nd=Math.min(D,d+.1);if(bsolid(u.x+c*nd,u.z+s*nd))break;d=nd}return{x:u.x+c*d,z:u.z+s*d}}
/* 2点の間に壁がなければtrue(追尾の対象選びで、壁の向こうの敵を除外する) */
function bclear(x1,z1,x2,z2){const dx=x2-x1,dz=z2-z1,n=Math.ceil(Math.hypot(dx,dz)/.4);for(let i=1;i<n;i++)if(bsolid(x1+dx*i/n,z1+dz*i/n))return false;return true}
function magNew(o,x,z){for(const q of MAG)if(q.o===o)q.t=Math.min(q.t,0);const s=o.c.s,q={o,x,z,r:s.r,t:s.t,t0:s.t,d:s.d,hm:s.hm||9,sk:s.sk||8};MAG.push(q);return q}
/* ブラックホールが止まった地点(射程の終点、または壁の手前)にグラビティエリアを置く。設置時に範囲内の敵へ d ダメージ(d:0で無効) */
function magLand(b){let x=b.ex!=null?b.ex:b.x,z=b.ez!=null?b.ez:b.z,n=0;const L=Math.hypot(b.vx,b.vz)||1;while(bsolid(x,z)&&n++<40){x-=b.vx/L*.05;z-=b.vz/L*.05}const q=magNew(b.o,x,z);snd('big',x,z);VFX.ring(x,z,.3,q.r*1.2,.5,q.o.team?0xff6a5a:0x8ac0ff,.95);VFX.burst(x,.4,z,q.o.team?0xff4a3a:0x7ab4ff,22);VFX.flash(x,z,q.o.team?0xff3a2a:0x5a8cff,2);
 if(q.d>0)for(const f of U){if(!f.alive||f.team==q.o.team||f.lp)continue;if(Math.hypot(f.x-x,f.z-z)<q.r*.85){dmg(f,q.d,q.o,0,1);VFX.burst(f.x,1,f.z,q.o.team?0xff4a3a:0x7ab4ff,12)}}
 }
function magUpd(dt){for(let i=MAG.length-1;i>=0;i--){const q=MAG[i];q.t-=dt;VFX.magTick(q,dt);if(q.t<=0){VFX.magEnd(q);MAG.splice(i,1)}}}
/* ============ ミープル ============
   通常攻撃「ブームヘイヴン」: 一番近くの敵をわずかに追尾する強力な弾。a.hn=旋回速度(rad/秒) / a.hg=敵を探す距離 / a.hc=狙える角度(rad)。hn:0 で追尾なし
   必殺技「ゲームマスター」: 20面ダイスを壁越しに投げ(射程 s.rng・弾速 s.v)、着地点に半径 s.r のエリアを s.t 秒間設置。
                              エリアの中にいる味方の弾は障害物を貫通する(gmPass)。壁の中に着地する時は、立てる所まで手前に戻す */
const GM_STICK=false;   /* true: 一度エリアに入った弾は、エリアを出たあとも貫通し続ける / false: エリアの中にいる間だけ貫通(出た時に壁の中なら消える) */
const DIEG=new T.IcosahedronGeometry(1,0);
function mkDie(){const g=new T.Group(),pv=new T.Group();g.add(pv);g.userData.pv=pv;P(pv,DIEG,0x8a6cff,0,0,0,[.3,.3,.3],{e:.55});return g}
/* 一番近い敵へ、旋回速度 b.hn を上限にゆっくり向きを変える(進行方向から b.hc rad 以内・b.hg マス以内の敵だけが対象) */
function selfHome(b,dt){if(!b.hn||b.lob||b.dead||!b.o)return;
 const ca=Math.atan2(b.vz,b.vx),dif=(e)=>{const d=Math.atan2(e.z-b.z,e.x-b.x)-ca;return Math.atan2(Math.sin(d),Math.cos(d))};
 let t=null,bd=b.hg||6;
 for(const e of U){if(!e.alive||e.team==b.o.team||e.lp||e.cc||b.h.has(e)||!vis(e,b.o))continue;const d=Math.hypot(e.x-b.x,e.z-b.z);if(d>=bd)continue;if(Math.abs(dif(e))>(b.hc||.6))continue;if(!b.gh&&!bclear(b.x,b.z,e.x,e.z))continue;bd=d;t=e}
 if(!t)return;
 const tn=Math.max(-b.hn*dt,Math.min(b.hn*dt,dif(t))),sp=Math.hypot(b.vx,b.vz),na=ca+tn;
 b.vx=Math.cos(na)*sp;b.vz=Math.sin(na)*sp;b.m.rotation.y=Math.PI/2-na}
/* (x,z)が、チームteamのゲームマスターのエリアの中ならtrue */
function gmIn(team,x,z){for(const q of GMZ)if(q.t>0&&q.o.team===team&&Math.hypot(x-q.x,z-q.z)<q.r)return true;return false}
/* エリアの中にいる味方の弾は壁を貫通(b.gh)。エリアを出たら元に戻す */
function gmPass(b){if(b.lob||b.dead||!b.o||(!GMZ.length&&!b.gz))return;
 if(gmIn(b.o.team,b.x,b.z)){if(!b.gz){b.gz=1;b.gh0=b.gh;VFX.burst(b.x,.9,b.z,0xb8d8ff,4)}b.gh=1}
 else if(b.gz&&!GM_STICK){b.gz=0;b.gh=b.gh0}}
/* ダイスが着地：壁の中なら手前に戻して、そこにエリアを置く(同じ持ち主の前のエリアは消える) */
function gmLand(b){let x=b.x,z=b.z,n=0;const L=Math.hypot(b.vx,b.vz)||1;while(bsolid(x,z)&&n++<60){x-=b.vx/L*.05;z-=b.vz/L*.05}
 for(const o of GMZ)if(o.o===b.o)o.t=Math.min(o.t,0);
 const q={o:b.o,x,z,r:b.zr,t:b.zt,t0:b.zt};GMZ.push(q);
 snd('big',x,z);VFX.ring(x,z,.3,q.r*1.2,.5,0x8ac0ff,.95);VFX.burst(x,.4,z,0x9ac8ff,22);VFX.flash(x,z,0x5a8cff,2)}
function gmUpd(dt){for(let i=GMZ.length-1;i>=0;i--){const q=GMZ[i];q.t-=dt;VFX.gmTick(q,dt);if(q.t<=0){VFX.gmEnd(q);GMZ.splice(i,1)}}gmFade()}
/* ===== ゲームマスターのエリアの中の壁を、味方の画面でだけ半透明にする =====
   エリアの中にいる味方の弾は壁を貫通する(gmPass)ので、貫通できる壁を味方には透かして見せる(敵チームの画面ではそのまま)。
   やり方：壁(壊せるブロック・岩・木箱・結晶・樽)の描画マテリアルに「エリアの円の中 かつ 弾を止めるマス(bsolid)の上」だけ透明度を下げる処理を足す(GMFADE)。
   ふだんは今まで通り不透明で描画し、味方のエリアがある間だけ透明描画に切り替える。
   GM_SEETHRU=false で、この透過表示だけを止められる。GM_SEEA=透けたときの見えやすさ(1=不透明 / 0=完全に透明)。 */
const GM_SEETHRU=true,GM_SEEA=.4;
const GMV={on:0,mats:[],k:new Uint8Array(W*H*4)};
GMV.tex=new T.DataTexture(GMV.k,W,H,T.RGBAFormat);GMV.tex.minFilter=GMV.tex.magFilter=T.NearestFilter;GMV.tex.generateMipmaps=false;
GMV.u={uGMZ:{value:[0,1,2,3].map(()=>new T.Vector4())},uGMN:{value:0},uGMK:{value:GMV.tex},uGMS:{value:new T.Vector2(W,H)},uGMA:{value:GM_SEEA}};
const GMFADE=`{float gmf=0.;
 for(int i=0;i<4;i++){if(i>=uGMN)break;vec4 z=uGMZ[i];float d=length(vGMW.xz-z.xy);gmf=max(gmf,(1.-smoothstep(z.z-.4,z.z,d))*z.w);}
 if(gmf>0.){float m=0.;vec2 o=vec2(.07,0.);
  for(int k=0;k<5;k++){vec2 p=vGMW.xz+(k==1?o:(k==2?-o:(k==3?o.yx:(k==4?-o.yx:vec2(0.)))));vec2 uv=p/uGMS;if(uv.x>0.&&uv.y>0.&&uv.x<1.&&uv.y<1.)m=max(m,texture2D(uGMK,uv).r);}
  gl_FragColor.a*=1.-gmf*m*(1.-uGMA);}}`;
/* マテリアル1つに、ワールド座標の受け渡しと上のGMFADEを足す(元のonBeforeCompileがあれば、それも先に実行する) */
function gmPatch(m){
 if(!m||m.userData.gmp||m.isShaderMaterial||!(m.isMeshStandardMaterial||m.isMeshBasicMaterial||m.isMeshLambertMaterial||m.isMeshPhongMaterial))return;
 m.userData.gmp=1;const prev=m.onBeforeCompile;
 m.onBeforeCompile=function(sh,r){if(prev)prev.call(this,sh,r);Object.assign(sh.uniforms,GMV.u);
  sh.vertexShader='varying vec3 vGMW;\n'+sh.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n vec4 gmw=vec4(transformed,1.0);\n#ifdef USE_INSTANCING\n gmw=instanceMatrix*gmw;\n#endif\n vGMW=(modelMatrix*gmw).xyz;');
  sh.fragmentShader='varying vec3 vGMW;\nuniform vec4 uGMZ[4];uniform int uGMN;uniform sampler2D uGMK;uniform vec2 uGMS;uniform float uGMA;\n'+sh.fragmentShader.replace('#include <dithering_fragment>','#include <dithering_fragment>\n'+GMFADE)};
 const pk=prev?String(prev):'';m.customProgramCacheKey=()=>'gm1|'+pk;
 m.needsUpdate=true;GMV.mats.push(m)}
/* マップの壁(DMに登録してある壊せる/弾を止めるブロック)のマテリアルを全部パッチする。マップができたあとに1回だけ */
function gmWorld(){const ms=new Set();
 for(const k in DM){const d=DM[k];if(d.ins)for(const a of d.ins)ms.add(a[0]);if(d.obj)d.obj.traverse(o=>{if(o.isMesh)ms.add(o)})}
 ms.forEach(o=>{for(const m of Array.isArray(o.material)?o.material:[o.material])gmPatch(m)})}
/* 透明描画に切り替えた版のシェーダーを先に作っておく(最初のエリアを置いた瞬間にカクつかないように) */
function gmWarm(){if(!GMV.mats.length||!R.compile)return;const ms=GMV.mats.filter(m=>!m.transparent);ms.forEach(m=>{m.transparent=true;m.needsUpdate=true});R.compile(gs,cam);ms.forEach(m=>{m.transparent=false;m.needsUpdate=true})}
if(GM_SEETHRU){try{gmWorld();setTimeout(()=>{try{gmWarm()}catch(e){}},2500)}catch(e){console.warn('[GM] 壁の透過表示の準備に失敗(透過表示だけ無効になります)',e);GMV.mats.length=0}}
/* 毎フレーム：自分のチームのエリアを(最大4つ)シェーダーへ渡し、弾を止めるマスの表(GMV.tex)を更新。エリアがある間だけ壁を透明描画にする */
function gmFade(){if(!GMV.mats.length)return;
 const vt=P0?P0.team:0,Z=GMV.u.uGMZ.value;let n=0;
 for(const q of GMZ){if(q.t<=0||q.o.team!==vt||n>=4)continue;Z[n++].set(q.x,q.z,q.r,Math.max(0,Math.min(1,(q.t0-q.t)*4,q.t*3.3)))}
 GMV.u.uGMN.value=n;
 if(n){const k=GMV.k;for(let z=0;z<H;z++)for(let x=0;x<W;x++)k[(z*W+x)*4]=bsolid(x+.5,z+.5)?255:0;GMV.tex.needsUpdate=true}
 const on=n>0;if(on!==!!GMV.on){GMV.on=on?1:0;for(const m of GMV.mats){if(m.userData.gmT===undefined)m.userData.gmT=m.transparent;if(!m.userData.gmT){m.transparent=on;m.needsUpdate=true}}}}
/* 通常攻撃の照準：手前が細く、先端が丸く広がるしずく形 */
function dropGeo(R,rho){const c=Math.max(rho+.05,R-rho),th=Math.asin(-rho/c),t0=th,t1=Math.PI-th,N=28,p=[0,0,0],ix=[];for(let i=0;i<=N;i++){const t=t0+(t1-t0)*i/N;p.push(Math.cos(t)*rho,0,c+Math.sin(t)*rho);if(i)ix.push(0,i,i+1)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);return g}
/* ============ ベリー : とろけるアイス ============
   ★水たまりの継続ダメージ・継続回復は「重ならない」
     同じ相手が何個の水たまりに入っていても、受けるのは1個分だけ(敵=毎秒dps / 味方=毎秒hps。いちばん強い1つだけを採用)。
     ベリーが2人いて水たまりが重なっても同じ。通常攻撃の水たまり同士・必殺技の道・その組み合わせ、すべて重ならない。
   ・継続ダメージでは必殺技チャージは溜まらない(着弾の直撃だけが1ヒット)
   ・ベリー自身は自分の水たまりでは回復しない(MELT_SELF を true にすると回復する)。味方のベリーの水たまりでは回復する */
const MELT_TK=1,MELT_SELF=false;   /* 継続ダメージ・回復を反映する間隔(秒)。本家どおり1秒ごとに「毎秒ダメージ(660)」「毎秒の回復量(330)」をまとめて1回ぶん反映する。ここを短くすると1回あたりが dps×間隔 に割れて小さくなる(.4だと264ずつ) */
/* スキンの「通常攻撃の色」(models.js の GSK の fx)は、光の粒(vfx.js)だけでなく、3Dのアイス・水たまりの絵・火花にも反映する。
   h＝色相を回す量(ラジアン)。VFX.skH(撃つ人) で受け取る(敵は0＝赤いまま)。0なら元の色のまま。
   h>=10000 は虹(fx:"rainbow")の合図で、10000を引いた分が「いまの色相シフト」。回したあと白を48%混ぜて淡いパステルにする(vfx.js のシェーダ rb と同じ) */
const skKey=h=>h>=5000?'rb'+Math.round((h-10000)*180/Math.PI/10)%36:Math.round(h*100);   /* 色・絵のキャッシュ用キー。虹は10度きざみに丸めて、時間で色が巡ってもキャッシュが増え続けないようにする */
function mtRot(r,g,b,h){if(h>=5000){const q=mtRot(r,g,b,h-10000);return[q[0]+(1-q[0])*.48,q[1]+(1-q[1])*.48,q[2]+(1-q[2])*.48]}
 if(h>=10){const i=Math.round(h-10),l=r*.3+g*.59+b*.11,k=Math.min(1,Math.max(0,l*1.6+.1));return[(i>>8&15)/15*k,(i>>4&15)/15*k,(i&15)/15*k,l]}   /* h>=10＝その色に染める(黒を指定すれば黒)。元の明るさlを4つ目で返す */
 const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,d=mx-mn;if(d<1e-4)return[r,g,b];
 const s=d/(1-Math.abs(2*l-1));let hh=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;hh=((hh*60+h*180/Math.PI)%360+360)%360;
 const C=(1-Math.abs(2*l-1))*s,X=C*(1-Math.abs((hh/60)%2-1)),m=l-C/2,q=hh<60?[C,X,0]:hh<120?[X,C,0]:hh<180?[0,C,X]:hh<240?[0,X,C]:hh<300?[X,0,C]:[C,0,X];
 return[q[0]+m,q[1]+m,q[2]+m]}
const mtHex=(c,h)=>{if(!h)return c;const q=mtRot((c>>16&255)/255,(c>>8&255)/255,(c&255)/255,h);return(Math.round(q[0]*255)<<16)|(Math.round(q[1]*255)<<8)|Math.round(q[2]*255)};
function mtTexHue(cv,h){const x=cv.getContext('2d'),im=x.getImageData(0,0,cv.width,cv.height),d=im.data;
 for(let i=0;i<d.length;i+=4){if(!d[i+3])continue;const q=mtRot(d[i]/255,d[i+1]/255,d[i+2]/255,h);if(h>=10&&h<5000){const w=.14*q[3];q[0]+=w;q[1]+=w;q[2]+=w}   /* 黒に染める時も、絵の細かい模様が見えるよう、元の明るい所をほんの少し明るく残す */
  d[i]=(q[0]*255+.5)|0;d[i+1]=(q[1]*255+.5)|0;d[i+2]=(q[2]*255+.5)|0}
 x.putImageData(im,0,0);return cv}
let MLTH=null;   /* スキン色の水たまりの絵(色相ごとに4種類を使い回す) */
let MLTX=null,MLTXR=null;                       /* 円形の水たまりの絵(4種類を使い回す) */
function mkScoop(en,h){const g=new T.Group(),pv=new T.Group();g.add(pv);g.userData.pv=pv;   /* en=敵(赤いアイス) */
 P(pv,CN,0xe9c27d,0,-.2,0,[.17,.4,.17],{r2:[Math.PI,0,0]});P(pv,SP,mtHex(en?0xff6a5a:0x9af0ff,h),0,.04,0,[.27,.25,.27],{e:.35});P(pv,SP,mtHex(en?0xffa89a:0xff9ad8,h),0,.2,0,[.2,.17,.2],{e:.35});P(pv,SP,mtHex(en?0xffd23f:0xff3b5c,h),0,.32,0,[.07,.07,.07],{e:.5});return g}
/* 水たまりの絵：水色のとろとろ＋白いうず＋カラフルなスプリンクル。W×H のカプセル形(W=Hなら円) */
function meltTex(W,H,seed,en){const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
 let sd=(seed|0)*9301+49297;const rn=()=>{sd=(sd*9301+49297)%233280;return sd/233280};
 const r=H/2,st=p=>{x.beginPath();x.moveTo(r,p);x.lineTo(W-r,p);x.arc(W-r,r,r-p,-Math.PI/2,Math.PI/2);x.lineTo(r,H-p);x.arc(r,r,r-p,Math.PI/2,Math.PI*1.5);x.closePath()};
 x.clearRect(0,0,W,H);
 st(H*.02);x.fillStyle=en?'rgba(255,60,50,.5)':'rgba(44,170,255,.5)';x.fill();
 st(H*.07);x.fillStyle=en?'rgba(255,100,90,.62)':'rgba(84,206,255,.62)';x.fill();
 st(H*.2);x.fillStyle=en?'rgba(255,170,160,.55)':'rgba(150,236,255,.55)';x.fill();
 st(H*.045);x.strokeStyle=en?'rgba(255,235,230,.85)':'rgba(225,250,255,.85)';x.lineWidth=H*.035;x.stroke();
 x.lineCap='round';
 const n=Math.max(3,Math.round(W/H*3));
 for(let i=0;i<n;i++){const cx=H*.5+(W-H)*(n>1?i/(n-1):.5)+(rn()-.5)*H*.2,cy=H*(.36+rn()*.28),rr=H*(.13+rn()*.14),a0=rn()*6.28;
  x.strokeStyle='rgba(255,255,255,'+(.4+rn()*.3).toFixed(2)+')';x.lineWidth=H*(.025+rn()*.02);
  x.beginPath();x.arc(cx,cy,rr,a0,a0+Math.PI*(.7+rn()*.7));x.stroke();
  x.lineWidth=H*.02;x.beginPath();x.arc(cx,cy,rr*.55,a0+2,a0+2+Math.PI*.8);x.stroke()}
 const cols=en?['#ffe066','#ffffff','#ffb0a0','#ff9ad8','#ffd27a']:['#ff6fb5','#ffe066','#7affc8','#ffffff','#b48cff'];
 for(let i=0,m=Math.round(W*H/2600)+5;i<m;i++){const px=H*.2+rn()*(W-H*.4),py=H*.2+rn()*H*.6,dx=px-Math.max(r,Math.min(W-r,px)),dy=py-r;
  if(Math.hypot(dx,dy)>r*.78)continue;
  x.save();x.translate(px,py);x.rotate(rn()*6.28);x.fillStyle=cols[(rn()*cols.length)|0];const l=H*.075,w=H*.024;x.fillRect(-l/2,-w/2,l,w);x.restore()}
 return c}
/* 水たまりを作る。(ax,az)→(bx,bz)のカプセル形(同じ点なら円)。gr>0 なら gr 秒かけて道がのびる(必殺技) */
function meltNew(o,ax,az,bx,bz,r,t,dps,hps,gr,h){
 const len=Math.hypot(bx-ax,bz-az),cap=len>.05,en=!!o.team;let tex,sh=0;   /* en=敵のミントウサギの水たまり(赤) */
 if(!cap){if(h){const k=(en?'r':'b')+skKey(h);MLTH=MLTH||{};if(!MLTH[k])MLTH[k]=[1,2,3,4].map(i=>new T.CanvasTexture(mtTexHue(meltTex(160,160,i,en?1:0),h)));tex=MLTH[k][(Math.random()*4)|0]}else if(en){if(!MLTXR)MLTXR=[1,2,3,4].map(i=>new T.CanvasTexture(meltTex(160,160,i,1)));tex=MLTXR[(Math.random()*4)|0]}else{if(!MLTX)MLTX=[1,2,3,4].map(i=>new T.CanvasTexture(meltTex(160,160,i)));tex=MLTX[(Math.random()*4)|0]}sh=1}
 else tex=new T.CanvasTexture(meltTex(Math.max(64,Math.min(1024,Math.round((len+2*r)*40))),Math.round(2*r*40),(Math.random()*999)|0,en));
 const g=new T.PlaneGeometry(len+2*r,2*r).rotateX(-Math.PI/2).translate(len/2,0,0),mat=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,opacity:0,side:2}),mesh=new T.Mesh(g,mat),grp=new T.Group();
 mesh.renderOrder=2;grp.add(mesh);grp.position.set(ax,.05,az);grp.rotation.y=-Math.atan2(bz-az,bx-ax);gs.add(grp);
 const q={o,ax,az,bx,bz,r,len,t,t0:t,age:0,dps,hps,gr:gr||0,m:grp,mat,g,tex,sh,en,h:h||0};MLT.push(q);return q}
/* 点(x,z)が水たまりの中か(カプセル形。のびている途中は、のびた分だけ) */
function meltIn(q,x,z,pad){const g=q.gr>0?Math.min(1,q.age/q.gr):1,dx=q.bx-q.ax,dz=q.bz-q.az,L2=dx*dx+dz*dz,R=q.r+(pad||0);
 if(L2<1e-6)return Math.hypot(x-q.ax,z-q.az)<R;
 const k=Math.max(0,Math.min(g,((x-q.ax)*dx+(z-q.az)*dz)/L2));return Math.hypot(x-(q.ax+dx*k),z-(q.az+dz*k))<R}
/* 回復(ベリーの水たまり・着弾・ダッシュ共通)。回復した量は「回復量」の記録にも入る */
function healBy(o,e,amt){if(!e.alive||e.isBox)return 0;let g=0;
 if(!e.rem){const b0=e.hp;e.hp=Math.min(e.mx,e.hp+amt);g=e.hp-b0;if(o&&!o.rem&&o.stt)o.stt.hl+=g}
 else if(o&&!o.rem&&o.stt)o.stt.hl+=Math.max(0,Math.min(e.mx-e.hp,amt));
 heal(e);return g}
function meltSpark(q){const g=q.gr>0?Math.min(1,q.age/q.gr):1,k=Math.random()*g,x=q.ax+(q.bx-q.ax)*k,z=q.az+(q.bz-q.az)*k,a=Math.random()*6.28,d=Math.sqrt(Math.random())*q.r*.8;
 VFX.sparks(x+Math.cos(a)*d,.12,z+Math.sin(a)*d,mtHex((q.en?[0xff8ad8,0xffe27a,0xff8a6a,0xffffff]:[0xff8ad8,0xffe27a,0x9affd8,0xffffff])[(Math.random()*4)|0],q.h),1,.4,1.6,.05)}
function meltClear(){MLT.forEach(q=>{gs.remove(q.m);q.g.dispose();q.mat.dispose();if(!q.sh)q.tex.dispose()});MLT.length=0}
function meltUpd(dt){
 for(let i=MLT.length-1;i>=0;i--){const q=MLT[i];q.t-=dt;q.age=q.t0-q.t;
  const fd=Math.min(1,q.t*1.3);q.mat.opacity=Math.max(0,fd*Math.min(1,q.age*5));
  if(q.len>.05)q.m.scale.x=Math.max(.02,q.gr>0?Math.min(1,q.age/q.gr):1);
  else{const sc=Math.min(1,q.age*6+.25);q.m.scale.set(sc,1,sc);q.m.children[0].rotation.y+=dt*.5}
  if(Math.random()<dt*10*fd)meltSpark(q);
  if(q.t<=0){gs.remove(q.m);q.g.dispose();q.mat.dispose();if(!q.sh)q.tex.dispose();MLT.splice(i,1)}}
 /* ★重ならない：1人につき「入っている敵の水たまり」から1つ・「入っている味方の水たまり」から1つだけを選んで反映する */
 for(const u of U){
  if(!u.alive||u.lp){u.mdt=0;u.mht=0;continue}   /* パワーボックス(isBox)も対象：敵として継続ダメージを受ける(回復はしない) */
  let en=null,al=null;
  if(MLT.length)for(const q of MLT){if(!meltIn(q,u.x,u.z,u.isBox?(u.c.hr||.6):0))continue;
   if(q.o.team!==u.team){if(!en||q.dps>en.dps)en=q}
   else if(!u.isBox&&(MELT_SELF||q.o!==u)){if(!al||q.hps>al.hps)al=q}}
  if(en){u.mdt=(u.mdt||0)+dt;if(u.mdt>=MELT_TK){u.mdt-=MELT_TK;dmg(u,en.dps*MELT_TK,en.o,1)}}else u.mdt=0;
  if(al&&u.hp<u.mx){u.mht=(u.mht||0)+dt;if(u.mht>=MELT_TK){u.mht-=MELT_TK;healBy(al.o,u,al.hps*MELT_TK)}}else u.mht=0}
 /* 強奪の金庫：敵チームの水たまりの中にある間、1秒ごとに毎秒ダメージ分(660)を受ける。重ならない(いちばん強い1つ)。マルチでは hsDmg が自分の持ち主のキャラ分だけ全員へ配る */
 if(HS&&HSS.on&&!HSS.over&&MLT.length)for(const S of HSS.s){if(!S||S.hp<=0)continue;let en=null;
  for(const q of MLT){if(q.o.team===S.team||!meltIn(q,S.x,S.z,HSR.hit))continue;if(!en||q.dps>en.dps)en=q}
  if(en){S.mdt=(S.mdt||0)+dt;if(S.mdt>=MELT_TK){S.mdt-=MELT_TK;hsDmg(S.team,en.dps*MELT_TK,en.o,1,0)}}else S.mdt=0}}
/* 通常攻撃が着地：範囲内の敵にダメージ、味方を回復して、水たまりを作る(壁の中なら手前に戻す) */
function meltLand(b){const s=b.ml,o=b.o,hh=VFX.skH(o)||0;let x=b.tx,z=b.tz,n=0;const L=Math.hypot(b.vx,b.vz)||1;
 while(bsolid(x,z)&&n++<60){x-=b.vx/L*.05;z-=b.vz/L*.05}
 b.x=x;b.z=z;
 snd('iceField',x,z);VFX.ring(x,z,.3,s.r*1.1,.5,mtHex(o.team?0xffc0b8:0xbff6ff,hh),.95);VFX.burst(x,.4,z,mtHex(o.team?0xff6a5a:0x8ae8ff,hh),18);VFX.burst(x,.6,z,mtHex(0xff8ad8,hh),8);
 if(HS)hsAoe(x,z,s.r,b.d,o,0);
 for(const e of U){if(!e.alive||e.lp)continue;const l=Math.hypot(e.x-x,e.z-z);if(l>=s.r)continue;
  if(e.team!==o.team)dmg(e,b.d,o,0,1);
  else if(e!==o&&!e.isBox)healBy(o,e,b.d*(s.hl||.5))}
 meltNew(o,x,z,x,z,s.r,s.t,s.dps,s.hps,0,hh)}
/* 必殺技：回転ダッシュ。進める所まで(壁の手前まで)の長さを先に決め、その道に水たまりをのばしていく */
function dashEnd(u,a,D){const c=Math.cos(a),s=Math.sin(a);let d=0;while(d<D){const nd=Math.min(D,d+.2);if(hit(u.x+c*nd,u.z+s*nd,.34))break;d=nd}return{x:u.x+c*d,z:u.z+s*d,d}}
function rollStart(u,a,s){const e=dashEnd(u,a,s.rng),T0=Math.max(.08,e.d/s.dv);
 snd(u.c.ss,u.x,u.z);u.dir=a;u.kn=null;
 u.dash={t:T0,a,h:new Set(),d:s.d,v:s.dv,r:s.w/2,roll:1,s,at:0};
 meltNew(u,u.x,u.z,e.x,e.z,s.w/2,s.t,s.dps,s.hps,T0);
 VFX.ring(u.x,u.z,.2,1.8,.35,u.team?0xff6a5a:0x8ae8ff,.9);VFX.burst(u.x,.8,u.z,0xff8ad8,14);VFX.burst(u.x,.8,u.z,u.team?0xff6a5a:0x8ae8ff,14);return 1}
/* ============ モーティス ============
   u.mlc = 長距離ダッシュのたまり具合(秒) */
function mdLong(u){return!!(u.c.a.mdash&&(u.mlc||0)>=u.c.a.chg)}
function mdCharge(u,dt){const a=u.c.a;if(!a.mdash||u.rem)return;u.mlc=(u.ammo>=AMX(u)-.001&&!u.dash)?Math.min(a.chg,(u.mlc||0)+dt):0}
function mdStart(u,a,s,dist){const D=dist==null?s.rng:dist;u.mlc=0;snd(u.c.id===19?'genoDash':u.c.sf,u.x,u.z);   /* ジュノサイドの通常攻撃の度に ju1.mp3 */u.dir=a;u.fa=Math.max(u.fa,D/s.v+.15);u.kn=null;
 u.dash={md:1,a,left:D,t:D/s.v,v:s.v,d:s.d,r:s.w/2,h:new Set()};VFX.burst(u.x,.6,u.z,u.c.bc,10)}
/* 細かく刻んで進む(敵や壁をすり抜けないように)。壁に当たって進めなくなったら終了 */
function mdTick(u,d,dt){const step=Math.min(d.left,d.v*dt),n=Math.max(1,Math.ceil(step/.2)),ox=u.x,oz=u.z,dx=Math.cos(d.a)*step/n,dz=Math.sin(d.a)*step/n;u.mvg=1;u.dir=d.a;
 for(let i=0;i<n;i++){mv(u,dx,dz);
  for(const e of U){if(e.team==u.team||!e.alive||e.lp||e.cc||d.h.has(e))continue;if(Math.hypot(e.x-u.x,e.z-u.z)>=d.r+(e.c.hr!=null?e.c.hr:.4))continue;d.h.add(e);dmg(e,d.d,u,0,1);VFX.burst(e.x,.9,e.z,0xffffff,8)}
  if(HS)hsDash(u,d)}
 VFX.sparks(u.x,.7,u.z,u.c.bc,2,3,2,.07);d.left-=step;d.t=d.left/d.v;
 if(d.left<=.001||(step>.01&&Math.hypot(u.x-ox,u.z-oz)<step*.1))u.dash=null}
/* 必殺技の回復：実際に減らせたHPの分だけ回復する */
function mdDrain(b,e,hp0){const o=b.o;if(!o||o.rem||!o.alive||e.isBox)return;
 const dealt=e.rem?Math.max(0,Math.min(b.d,e.hp)):Math.max(0,hp0-Math.max(0,e.hp));if(dealt<=0)return;
 const g=healBy(o,o,dealt*b.drain);if(g>0&&o.team==P0.team)hnum(o,Math.round(g))}
/* ---------- コウモリの群れ(必殺技の見た目) ----------
   形は全部ここで作る(画像なし)。胴体・頭・耳・目 + 左右の翼(肩と手首の2関節で羽ばたく)。味方=青 / 敵=赤。
   見た目を変えたいとき：色=BATPAL / 群れの並びと大きさ=BATSWARM(横,前後,大きさ) / 羽ばたきの速さ・角度=batTick */
const BATPAL=[{f:0x338cd0,b:0x18538f,bone:0x0b2f5e,rim:0x66bdf5,dk:0x0a2448,lt:0x2a70b6,eye:0xd8f6ff},
 {f:0xe45a4c,b:0x9c282c,bone:0x56111a,rim:0xff9c88,dk:0x470e17,lt:0xbc3c3a,eye:0xfff2d0}];
const BATSWARM=[[0,.38,.56],[-.5,.1,.43],[.52,.14,.45],[.1,-.18,.5],[-.28,-.34,.4],[.44,-.4,.38],[-.78,-.36,.3],[.8,-.5,.28],[0,-.72,.37],[.34,-.98,.24],[-.46,-.96,.25],[-.1,-1.42,.2],[.3,-1.76,.16],[-.32,-2.08,.13],[.08,-2.44,.1]];
const BATC={};
function batGeos(k){if(BATC[k])return BATC[k];const pl=BATPAL[k];
 const lin=h=>[16,8,0].map(n=>Math.pow((h>>n&255)/255,2.2)),mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),C={};for(const n in pl)C[n]=lin(pl[n]);
 let P=[],Q=[];
 const tri=(a,b,c,ca,cb,cc)=>{P.push(...a,...b,...c);Q.push(...ca,...(cb||ca),...(cc||ca))};
 const done=()=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(Q,3));P=[];Q=[];return g};
 /* 曲線(2次ベジェ)の点列 */
 const curve=(a,c,b,n)=>Array.from({length:n},(_,i)=>{const t=(i+1)/n,u=1-t;return[u*u*a[0]+2*u*t*c[0]+t*t*b[0],u*u*a[1]+2*u*t*c[1]+t*t*b[1]]});
 /* へこみのある多角形を三角形に分ける(耳切り法)。p=[横,前後] */
 const poly=(p,y,col)=>{const cr=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);let s=0;p.forEach((a,i)=>{const b=p[(i+1)%p.length];s+=a[0]*b[1]-b[0]*a[1]});
  const id=p.map((_,i)=>i);if(s<0)id.reverse();const V=a=>[a[0],y,a[1]],put=(a,b,c)=>tri(V(a),V(b),V(c),col(a),col(b),col(c));
  for(let g=0;id.length>3&&g<500;g++){const n=id.length,i=g%n,a=p[id[(i+n-1)%n]],b=p[id[i]],c=p[id[(i+1)%n]];if(cr(a,b,c)<=0)continue;
   if(id.some(j=>{const q=p[j];return q!==a&&q!==b&&q!==c&&cr(a,b,q)>=0&&cr(b,c,q)>=0&&cr(c,a,q)>=0}))continue;put(a,b,c);id.splice(i,1)}
  if(id.length==3)put(p[id[0]],p[id[1]],p[id[2]])};
 /* 太さのある線(骨・ふち)。w0→w1 でだんだん細くする */
 const line=(p,w0,w1,y,col)=>{for(let i=0;i<p.length-1;i++){const a=p[i],b=p[i+1],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,nx=-dz/l/2,nz=dx/l/2,
   u=w0+(w1-w0)*i/(p.length-1),v=w0+(w1-w0)*(i+1)/(p.length-1),A=[a[0]+nx*u,y,a[1]+nz*u],B_=[a[0]-nx*u,y,a[1]-nz*u],D=[b[0]+nx*v,y,b[1]+nz*v],E=[b[0]-nx*v,y,b[1]-nz*v];tri(A,B_,D,col);tri(B_,E,D,col)}};
 const skin=a=>mix(C.b,C.f,Math.max(0,Math.min(1,(a[1]+.26)/.52)));
 /* 翼の内側(肩→手首) */
 const t1=[[.42,-.24],...curve([.42,-.24],[.22,-.07],[0,-.22],8)];
 const arm=[[0,.1],...curve([0,.1],[.13,.1],[.2,.08],4),...curve([.2,.08],[.31,.14],[.42,.27],5)];
 poly([...arm,...t1],0,skin);
 line(t1,.016,.016,.004,C.rim);line(arm,.07,.042,.008,C.bone);line([[.2,.08],[.28,-.13]],.016,.006,.006,C.bone);
 const inner=done();
 /* 翼の外側(手首→指先)。後ろのふちは指の間が弓なりにへこむ */
 const w=[0,.27],tip=[.72,-.08],f4=[.43,-.29],f5=[0,-.24],lead=[w,...curve(w,[.52,.29],tip,10)],e1=[tip,...curve(tip,[.48,-.03],f4,8)],e2=[f4,...curve(f4,[.19,-.05],f5,8)];
 poly([...lead,...e1.slice(1),...e2.slice(1)],0,skin);
 line(e1,.015,.015,.004,C.rim);line(e2,.015,.015,.004,C.rim);
 line(lead,.048,.008,.008,C.bone);line([w,[.3,.03],f4],.027,.007,.006,C.bone);line([w,[.04,0],f5],.027,.007,.006,C.bone);
 tri([-.02,.01,.28],[.02,.01,.37],[.06,.01,.27],C.bone);   /* 親指のかぎ爪 */
 const outer=done();
 /* 胴体・頭(上ほど明るくして立体に見せる) */
 const ball=(cx,cy,cz,rx,ry,rz,lo,hi,N=10,M=8)=>{const V=(i,j)=>{const a=i/N*Math.PI*2,b=j/M*Math.PI-Math.PI/2,nx=Math.cos(b)*Math.cos(a),ny=Math.sin(b),nz=Math.cos(b)*Math.sin(a);
    return[[cx+nx*rx,cy+ny*ry,cz+nz*rz],mix(lo,hi,Math.max(0,Math.min(1,.4+.55*ny+.2*nz)))]};
  for(let i=0;i<N;i++)for(let j=0;j<M;j++){const a=V(i,j),b=V(i+1,j),c=V(i+1,j+1),d=V(i,j+1);tri(a[0],b[0],c[0],a[1],b[1],c[1]);tri(a[0],c[0],d[0],a[1],c[1],d[1])}};
 ball(0,.02,-.02,.12,.095,.25,C.dk,C.lt);ball(0,.055,.25,.105,.09,.11,C.dk,C.lt);ball(0,.045,.35,.047,.04,.05,C.dk,C.lt);
 for(const s of[-1,1]){const a=[s*.015,.11,.24],b=[s*.13,.07,.23],c=[s*.075,.1,.34],d=[s*.2,.23,.43];   /* とがった耳 */
  tri(a,b,d,C.lt,C.dk,C.rim);tri(b,c,d,C.dk,C.lt,C.rim);tri(c,a,d,C.lt,C.lt,C.rim);
  ball(s*.047,.125,.33,.017,.015,.017,C.eye,C.eye,6,4);
  tri([s*.04,0,-.23],[s*.07,0,-.3],[s*.07,0,-.22],C.bone)}   /* 足 */
 poly([[-.1,-.16],[.1,-.16],[.04,-.27],[0,-.33],[-.04,-.27]],-.01,()=>C.b);   /* 尾の膜 */
 const body=done();
 return BATC[k]={body,inner,outer}}
const BATM=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),BATSH=new T.MeshBasicMaterial({map:AOC,color:0x080210,transparent:true,opacity:.34,depthWrite:false});
function mkBats(team){const G=batGeos(team?1:0),g=new T.Group();
 const sh=new T.Mesh(AQ,BATSH);sh.position.y=-.84;g.add(sh);g.sh=sh;   /* 地面の影 */
 g.bats=BATSWARM.map(([x,z,s],i)=>{const o=new T.Group(),W=[],O=[];o.add(new T.Mesh(G.body,BATM));
  for(const side of[1,-1]){const root=new T.Group(),a=new T.Group(),b=new T.Group();root.scale.set(side,1,1);root.position.x=side*.08;
   a.add(new T.Mesh(G.inner,BATM));b.position.x=.42;b.add(new T.Mesh(G.outer,BATM));a.add(b);root.add(a);o.add(root);W.push(a);O.push(b)}
  g.add(o);return{o,W,O,x,z,s,y:((i*7)%5-2)*.07,ph:i*2.4}});
 return g}
/* 毎フレーム：出た瞬間に群れが広がる → 羽ばたきながら少しずつ揺れる → 射程の終わりで小さくなって消える */
function batTick(g,b){const t=b.ta||0,gr=Math.min(1,t/.18),sp=.25+.75*gr,fd=Math.max(.15,Math.min(1,b.l/b.s0/.12));
 for(const q of g.bats){const p=t*(20+(.56-q.s)*14)+q.ph,f=Math.sin(p),w=.1+f*.62,v=Math.sin(p-1.1)*.7;
  q.W[0].rotation.z=q.W[1].rotation.z=w;q.O[0].rotation.z=q.O[1].rotation.z=v;
  q.o.position.set(q.x*sp+Math.sin(t*7+q.ph)*.08,q.y-f*q.s*.1,q.z*sp+Math.cos(t*5.5+q.ph*1.7)*.08);
  q.o.rotation.set(0,q.x*.45+Math.sin(q.ph*1.7)*.42+Math.sin(t*4+q.ph)*.18,Math.sin(t*6+q.ph*2.3)*.2);
  q.o.scale.setScalar(q.s*(.6+.4*gr)*fd)}
 g.sh.position.z=-.6*sp;g.sh.scale.set(2*sp*fd,1,2.4*sp*fd)}
function rollTick(u,d,dt){d.at-=dt;if(d.at<=0){d.at=.035;VFX.sparks(u.x,.7,u.z,[0xff8ad8,u.team?0xff6a5a:0x8ae8ff,0xffe27a,0xffffff][(Math.random()*4)|0],2,3,2,.07)}
 for(const e of U){if(e===u||e.team!==u.team||!e.alive||e.isBox||e.lp||d.h.has(e))continue;
  if(Math.hypot(e.x-u.x,e.z-u.z)<(d.r||1.5)){d.h.add(e);healBy(u,e,d.s.heal)}}}
/* ============ タラ ============
   通常攻撃「トリプルタロット」: カードの見た目は mkTarot(スプライト) と vfx.js の taraFx。
   必殺技「グラビティ」: 紫のカードを山なりに投げる(spc の s.bh) → 着地(bhLand) → 黒い穴のゾーン(k:'bh')ができる。
     s.dl 秒かけて範囲(s.r)内の敵を中心へ引き寄せ(bhUpd。残り時間ちょうどで中心に着く速さ)、最後に爆発(bhBoom)。 */
const TAROT_T=[];let TAROT_I=0;
function tarotTex(v){const c=document.createElement('canvas');c.width=96;c.height=144;const g=c.getContext('2d'),P=v==3,gr=g.createLinearGradient(0,0,0,144);
 if(P){gr.addColorStop(0,'#c58cff');gr.addColorStop(.55,'#6a2cd8');gr.addColorStop(1,'#1c0846')}
 else if(v==0){gr.addColorStop(0,'#fff0a0');gr.addColorStop(.5,'#ff8ad0');gr.addColorStop(1,'#6a6cff')}   /* 1枚だけカラフル */
 else{gr.addColorStop(0,'#d6fbff');gr.addColorStop(.5,'#43cbff');gr.addColorStop(1,'#2a6cff')}
 g.fillStyle=gr;g.fillRect(0,0,96,144);
 g.strokeStyle='#fff';g.lineWidth=7;g.strokeRect(4,4,88,136);g.lineWidth=2;g.strokeStyle='rgba(255,255,255,.8)';g.strokeRect(13,13,70,118);
 const cx=48,cy=72;g.fillStyle='#fff';g.shadowColor=P?'#e0b8ff':'#bff4ff';g.shadowBlur=8;g.beginPath();   /* 中央の4方向の星 */
 g.moveTo(cx,cy-30);g.quadraticCurveTo(cx+3,cy-3,cx+22,cy);g.quadraticCurveTo(cx+3,cy+3,cx,cy+30);g.quadraticCurveTo(cx-3,cy+3,cx-22,cy);g.quadraticCurveTo(cx-3,cy-3,cx,cy-30);g.fill();g.shadowBlur=0;
 if(P){g.fillStyle='#1c0846';g.beginPath();g.ellipse(cx,cy,9,5,0,0,6.283);g.fill();g.fillStyle='#ffd0ff';g.beginPath();g.arc(cx,cy,3,0,6.283);g.fill()}   /* 必殺技のカードは目 */
 g.fillStyle=v==0?'#ffe45a':'#fff';[[24,26],[72,26],[24,118],[72,118]].forEach(p=>{g.beginPath();g.arc(p[0],p[1],3,0,6.283);g.fill()});
 const t=new T.CanvasTexture(c);t.anisotropy=4;return t}
/* カード：画面に正対するスプライト。向きと回転は vfx.js の taraFx が毎フレーム合わせる。v=0〜2 通常攻撃(色ちがい) / v=3 必殺技(紫) */
function mkTarot(v){if(v==null)v=TAROT_I++%3;
 const g=new T.Group(),sp=new T.Sprite(new T.SpriteMaterial({map:TAROT_T[v]||(TAROT_T[v]=tarotTex(v)),transparent:true,depthWrite:false,toneMapped:false}));
 sp.scale.set(v==3?.78:.58,v==3?1.12:.86,1);g.add(sp);g.userData.spr=sp;g.userData.pv=new T.Group();return g}
function bhLand(b){const s=b.bh;snd('taraBH',b.tx,b.tz);mkZone({k:'bh',x:b.tx,z:b.tz,r:s.r,t:s.dl,t0:s.dl,d:s.d,ex:s.ex,kb:s.kb,br:s.brk,o:b.o})}
function bhUpd(q,dt){const o=q.o;
 if(q.t>0){const t=Math.max(q.t,dt);
  for(const e of U){if(!e.alive||e.isBox||e.team==o.team||e.lp||e.cc||e.rem||e.rsh>0||e.c.hv)continue;
   const dx=q.x-e.x,dz=q.z-e.z,d=Math.hypot(dx,dz);if(d>q.r||d<.05)continue;
   const k=Math.min(d,d*dt/t,14*dt);mv(e,dx/d*k,dz/d*k)}}   /* 爆発の瞬間にちょうど中心へ着く速さ(最大14マス/秒)。壁には止められる */
 else if(!q.bm){q.bm=1;bhBoom(q)}}
function bhBoom(q){const o=q.o,R=q.ex+.3;snd('taraBoom',q.x,q.z);VFX.bhBoom(q);
 if(q.br)brk(q.x,q.z,q.br,o);
 if(HS)hsAoe(q.x,q.z,R,q.d,o,1);
 if(Math.hypot(q.x-P0.x,q.z-P0.z)<11)shake=Math.max(shake,.45);
 for(const e of U){if(e.team==o.team||!e.alive||e.lp)continue;
  const dx=e.x-q.x,dz=e.z-q.z,l=Math.hypot(dx,dz);if(l>=R)continue;
  dmg(e,q.d,o,1);   /* 必殺技のダメージでは必殺技チャージは溜まらない */
  if(!e.isBox&&e.alive&&q.kb&&!e.c.hv){knock(e,l>.05?Math.atan2(dz,dx):Math.random()*6.283,q.kb);fx(e.x,.6,e.z,0xd08aff,8)}}}
/* ============ スナネム ============
   必殺技「ナイトメアストーム」: 山なりの弾(mkNightOrb)が着地(stormLand)すると、悪夢の砂嵐のゾーン(k:'storm')ができる。
     ・q.t 秒の間、範囲(q.r)内の味方は敵から見えなくなる(e.sgt に今の時刻を入れ続ける。vis()が「0.3秒以内に入っていたか」を見る)。
       ただし 敵が3.2マス以内にいる／攻撃した直後／攻撃を受けた直後 は見えてしまう(ブッシュと同じ)
     ・範囲内の敵(箱も)に毎秒 q.dps ダメージ(0.5秒ごとにまとめて。必殺技チャージは溜まらない)
     ・見た目は vfx.js の stormInit / stormTick / stormEnd */
function mkNightOrb(en){const g=new T.Group(),pv=new T.Group(),ey=en?0xff4a3a:0x8ae8ff,tp=en?0xff3a5a:0x7a6cff;   /* en=敵(赤) */g.add(pv);g.userData.pv=pv;
 P(pv,SP,0x120a2c,0,0,0,[.34,.34,.34],{e:.4});
 P(pv,SP,ey,.13,.1,.28,[.07,.1,.04],{e:1.6,no:1});P(pv,SP,ey,-.13,.1,.28,[.07,.1,.04],{e:1.6,no:1});
 P(pv,SP,tp,0,.34,0,[.1,.1,.1],{e:1.2,no:1});return g}
function stormLand(b){const s=b.sto;snd('sandStormLand',b.tx,b.tz);if(Math.hypot(b.tx-P0.x,b.tz-P0.z)<12)shake=Math.max(shake,.35);
 mkZone({k:'storm',x:b.tx,z:b.tz,r:s.r,t:s.t,t0:s.t,dps:s.dps,tk:0,o:b.o})}
function stormUpd(q,dt){const o=q.o;q.tk-=dt;const tick=q.tk<=0;if(tick)q.tk+=.5;
 if(q.t<=0)return;
 for(const e of U){if(!e.alive||e.lp)continue;if(Math.hypot(e.x-q.x,e.z-q.z)>=q.r)continue;
  if(e.team==o.team){if(!e.isBox)e.sgt=tm}                       /* 味方：隠す */
  else if(tick&&!(e.rsh>0))dmg(e,q.dps*.5,o,1)}}                  /* 敵：毎秒dps(0.5秒ごと) */
function zst(dt){magUpd(dt);gmUpd(dt);meltUpd(dt);
 for(let i=BL.length-1;i>=0;i--){const l=BL[i];l.t-=dt;l.m.material.opacity=Math.max(0,l.t*3.3);if(l.t<=0){gs.remove(l.m);l.m.material.dispose();BL.splice(i,1)}}
 for(let i=ZN.length-1;i>=0;i--){const q=ZN[i],o=q.o;q.t-=dt;VFX.zTick(q,dt);
  if(q.k=='bh')bhUpd(q,dt);else if(q.k=='storm')stormUpd(q,dt);else if(q.k=='hole'){q.m.scale.setScalar(Math.min(1,(q.t0-q.t)*4+.15));q.sp.rotation.z+=dt*4;q.tk-=dt;const tk=q.tk<=0;if(tk)q.tk=.4;
   for(const e of U){if(!e.alive||e.team==o.team||e.lp)continue;const dx=q.x-e.x,dz=q.z-e.z,d=Math.hypot(dx,dz);if(d>q.r)continue;if(!e.c.hv&&d>.3){const k=Math.min(d,3*dt);mv(e,dx/d*k,dz/d*k)}if(tk)dmg(e,q.d*.4,o)}}
  else if(q.k=='oil'){q.m.scale.setScalar(Math.min(1,(q.t0-q.t)*5+.2));
    /* 見た目: ゆっくり虹色にぎらつく。消えるときはじわっと薄くなる */
    {const pu=.5+.5*Math.sin(tm*3+q.x*1.7+q.z),fd=Math.min(1,q.t*1.2);
     if(q.mat)q.mat.opacity=.93*fd;if(q.gm)q.gm.opacity=.9*fd;if(q.sh)q.sh.opacity=(.4+.3*pu)*fd}
    if(!q.ign)for(const b of B)if(b.o===o&&b.fl&&!b.dead&&Math.hypot(b.x-q.x,b.z-q.z)<q.r+b.z0){snd('ignite',q.x,q.z);for(const z of ZN)if(z.k=='oil'&&z.gid==q.gid&&!z.ign){z.ign=1;z.t=0;mkZone({k:'fire',x:z.x,z:z.z,r:z.r,t:z.ft,t0:z.ft,d:z.d,tk:0,sd:Math.hypot(z.x-q.x,z.z-q.z)*.1,o})}if(o.isP)msg('着火！',900);break}}
  else if(q.k=='ice'){const sc=Math.min(1,(q.t0-q.t)*5+.2);q.m.scale.setScalar(sc);const fd=Math.min(1,q.t*1.2);q.mat.opacity=(.25+.08*Math.sin(tm*5))*fd;q.mat2.opacity=.72*fd;q.sp.rotation.z+=dt*.6;q.tk-=dt;const tick=q.tk<=0;if(tick)q.tk=.5;
   for(const e of U)if(e.alive&&e.team!=o.team&&!e.lp&&Math.hypot(e.x-q.x,e.z-q.z)<q.r){e.oi=.2;addFrost(e,.126*dt);if(tick)dmg(e,q.d*.5,o,1)}}
  else if(q.k=='ants'){q.mat.opacity=.2+.07*Math.sin(tm*6);for(const e of U)if(e.alive&&e.team!=o.team&&!e.lp&&Math.hypot(e.x-q.x,e.z-q.z)<q.r){e.sl=Math.max(e.sl,.25);q.tk-=dt;if(q.tk<=0){q.tk=.6;dmg(e,q.d||150,o)}}}
  else if(q.k=='fire'){if(q.sd!=null){q.sd-=dt;if(q.sd<=0){q.sd=null;scorch(q.x,q.z,q.r+.3,1,o)}}if(q.d){q.tk-=dt;if(q.tk<=0){q.tk=.4;for(const e of U)if(e.alive&&e.team!=o.team&&!e.lp&&Math.hypot(e.x-q.x,e.z-q.z)<q.r)dmg(e,q.d,o)}}const f=Math.min(1,q.t*1.2);q.mat.opacity=.6*f;q.mat2.opacity=.7*f;q.m.scale.setScalar(.92+Math.sin(tm*14+q.x*3)*.08);for(const e of U)if(e.alive&&e.team!=o.team&&!e.lp&&Math.hypot(e.x-q.x,e.z-q.z)<q.r)burn(e,o)}
  else if(q.k=='pbomb'){q.led.scale.setScalar(.1+.05*Math.sin(tm*40));q.ring.material.opacity=.5+.4*Math.sin(tm*30);if(q.t<=0&&!q.bm){q.bm=1;boom({x:q.x,z:q.z,o,aoe:q.aoe,d:q.d,br:q.br,kb:q.kb})}}
  else if(q.k=='mine'){q.a-=dt;q.m.visible=o.team==0||Math.hypot(q.x-P0.x,q.z-P0.z)<3.5;q.led.scale.setScalar(.12+.04*Math.sin(tm*8));if(q.a<=0)for(const e of U)if(e.alive&&e.team!=o.team&&!e.lp&&Math.hypot(e.x-q.x,e.z-q.z)<1.05){boom({x:q.x,z:q.z,o,aoe:q.aoe,d:q.d,br:q.br});q.t=0;break}}
  else if(q.k=='tur'){q.fc-=dt;let b=null,bd=q.rg;for(const e of U){if(!e.alive||e.team==o.team||e.lp||!vis(e,{x:q.x,z:q.z}))continue;const d=Math.hypot(e.x-q.x,e.z-q.z);if(d<bd){bd=d;b=e}}
   if(b){const a=Math.atan2(b.z-q.z,b.x-q.x);q.br.rotation.y=Math.PI/2-a;if(q.fc<=0){q.fc=.2;bul(o,{d:q.d,v:24,rng:q.rg+1,size:.15},a+(rnd()-.5)*.12,q.x,q.z);snd('pistol',q.x,q.z)}}}
  if(q.t<=0){if(q.k=='storm')VFX.stormEnd(q);gs.remove(q.m);disposeCharacterRoot(q.m);ZN.splice(i,1)}}}
function ai(u,dt){if(u.sow)return u.tur?turAI(u,dt):shAI(u,dt);if(window.BOTAI){try{return BOTAI.run(u,dt)}catch(e){if(!window.__botErr){window.__botErr=1;console.error('[BOTAI] エラーのため古いAIで動かします',e)}}}   /* 新AI(bot-ai.js)。無い/エラーの時だけ下の古いAIが動く */
 u.at-=dt;u.cd-=dt;u.pt-=dt;
 if(u.at<=0){u.at=.35+Math.random()*.3;u.st=Math.random()<.5?1:-1;u.en=near(u,atkRng(u));let bg=99;u.gx=MX+(Math.random()-.5)*2;u.gz=MZ+(u.team?-1.5:1.5);
  for(const q of G){const d=Math.hypot(q.x-u.x,q.z-u.z);if(d<bg){bg=d;u.gx=q.x;u.gz=q.z}}
  if(tg[u.team]>=10&&u.gems>0){u.gx=MX;u.gz=u.team?SPZ.t+.5:SPZ.b-.5}if(KO)koGoal(u);else if(HS){const z=HSS.s[1-u.team];if(z){u.gx=z.x;u.gz=z.z+(u.team?-5:5)}}else if(HZ){const Z=HZZ.zs[0];if(Z){u.gx=Z.cx;u.gz=Z.cz}}else if(WO){let bd=1e9;for(const e of U)if(e.team!=u.team&&e.alive){const d=Math.hypot(e.x-u.x,e.z-u.z);if(d<bd){bd=d;u.gx=e.x;u.gz=e.z}}}}
 let mx=u.gx-u.x,mz=u.gz-u.z;const e=u.en;
 if(e&&e.alive){const dx=e.x-u.x,dz=e.z-u.z,d=Math.hypot(dx,dz)||1,rg=atkRng(u);
  if(d<rg+1.5){const k=d>rg*.7?1:(d<rg*.4&&u.c.id!=2&&u.c.id!=12?-1:0);mx=dx/d*k-dz/d*u.st*.7;mz=dz/d*k+dx/d*u.st*.7;
   if(u.cd<=0&&(d<rg||(u.sup>=100&&useSup(u,d)))){const a=Math.atan2(dz,dx)+(Math.random()-.5)*.14;u.cd=Math.min(.3+Math.random()*.3,(u.c.ad||.6)+Math.random()*.1);if(u.sup>=100&&useSup(u,d))atk(u,u.c.s.piper?a+Math.PI:a,1,u.c.s.piper?null:d);else if(d<rg)atk(u,a,0,d)}}}
 if(u.pt<=0){u.pt=.5;if(Math.hypot(u.x-u.pk.x,u.z-u.pk.z)<.15&&Math.hypot(mx,mz)>.3){u.rn=.9;u.ra=Math.random()*6.28}u.pk={x:u.x,z:u.z}}
 if(u.rn>0){u.rn-=dt;mx=Math.cos(u.ra);mz=Math.sin(u.ra)}
 const l=Math.hypot(mx,mz);let vx=0,vz=0;if(l>.2){const s=spd(u)*.92;vx=mx/l*s;vz=mz/l*s;u.mvg=1;if(u.fa<=0)u.dir=Math.atan2(mz,mx)}drive(u,dt,vx,vz)}


/* ================= ノックアウト：ラウンド制(本家ルール) =================
   ・倒されたら、そのラウンドが終わるまで復活しない
   ・相手チームを全滅させたらそのラウンドの勝ち。先に2ラウンド取ったチームが勝ち(最大3ラウンド)
   ・ラウンドの途中で時間がたつと、マップの外側から毒ガスが迫ってくる(中にいないとダメージ)
   ・両チームが同時に全滅したら引き分けで、そのラウンドはやり直し
   ・ラウンドが変わると、位置・体力・弾・壁やブッシュが元に戻る(ゲージは持ち越し)
   ・上のHUD：左右にキャラ3体の顔(やられたらバツ)、真ん中に3ラウンド分のアイコン(自分チームの勝ち=青／敵の勝ち=赤) */
const KGSVG=(()=>{let t='';for(let i=0;i<8;i++)t+=`<rect x="27" y="1.5" width="10" height="13" rx="2.6" transform="rotate(${i*45} 32 32)"/>`;return`<svg viewBox="0 0 64 64" aria-hidden="true"><g class="kg" stroke-width="3.2" stroke-linejoin="round">${t}<circle cx="32" cy="32" r="22"/></g><circle class="kc" cx="32" cy="32" r="13.5" stroke-width="3"/><circle class="kd" cx="32" cy="32" r="5.5"/></svg>`})();
const KOUI={map:new Map(),mid:[],bn:null};
function koUiInit(){
 document.documentElement.classList.add('ko-mode');if(DU)document.documentElement.classList.add('du-mode');
 const kt=document.createElement('div');kt.id='kot';
 kt.innerHTML='<div class="kobar l"></div><div class="kobar r"></div><div class="kofs l"></div><div class="kofs r"></div><div class="komid">'+[0,1,2].map(()=>'<i class="kor">'+KGSVG+'</i>').join('')+'</div>';
 $('#top').append(kt);KOUI.mid=Array.from(kt.querySelectorAll('.kor'));
 const b=document.createElement('div');b.id='kobn';$('#hud').append(b);KOUI.bn=b}
const koWins=t=>KR.res.filter(r=>r===t).length;
const koAlive=t=>{if(DU){const u=DUS.u[t][DUS.act[t]];return u&&u.alive?1:0}let n=0;for(const u of U)if(u.team===t&&u.alive)n++;return n};
const koHp=t=>{if(DU){const u=DUS.u[t][DUS.act[t]];return u&&u.alive&&u.mx?Math.max(0,u.hp)/u.mx:0}let h=0,m=0;for(const u of U)if(u.team===t){m+=u.mx;if(u.alive)h+=Math.max(0,u.hp)}return m?h/m:0};
/* 左上＝自分のチーム(青)、右上＝相手チーム(赤)。顔はVSカットインと同じ素材 */
function koTopBuild(){
 const kt=$('#kot');KOUI.map=new Map();
 [0,1].forEach(t=>{const box=kt.querySelector('.kofs.'+(t?'r':'l'));box.innerHTML='';
  U.filter(u=>u.team==t&&!u.sow).forEach(u=>{const f=document.createElement('div');f.className='kof '+(t?'e':'a');const vp=vsPortrait(u);while(vp.firstChild)f.append(vp.firstChild);box.append(f);KOUI.map.set(u,f)})})}
function koHud(){for(const[u,f]of KOUI.map){const d=DU?!!u.dout:!u.alive;if(f.classList.contains('dead')!==d)f.classList.toggle('dead',d);if(DU){const c=!u.dout&&!u.dsb;if(f.classList.contains('cur')!==c)f.classList.toggle('cur',c)}}}
/* 真ん中の3つのアイコン：決着済み＝勝ったほうの色(自分チーム青/敵赤)、いまのラウンド＝白、まだ＝うす色 */
function koUi(){KOUI.mid.forEach((el,i)=>{const r=KR.res[i],c=r!=null?'kor w'+(r==0?'a':'e'):(i==KR.res.length&&!KR.done)?'kor cur':'kor';if(el.className!==c)el.className=c})}
function koBanner(t,c,ms){const b=KOUI.bn;if(!b)return;b.className='';void b.offsetWidth;b.innerHTML='<b class="tx">'+t+'</b>';b.className='on '+(c||'');clearTimeout(b._t);b._t=setTimeout(()=>{b.className=''},ms)}
/* 毒ガス：マップの外側(四辺)から、安全な長方形が小さくなっていく */
const KGAS=KO?(()=>{const g=new T.Group(),fm=new T.MeshBasicMaterial({color:0x7fd83c,transparent:true,opacity:.42,depthWrite:false,side:2,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}),wm=new T.MeshBasicMaterial({color:0xb9ff7a,transparent:true,opacity:.22,depthWrite:false,side:2}),fl=[],wl=[];
 for(let i=0;i<4;i++){const f=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),fm),w=new T.Mesh(new T.PlaneGeometry(1,1),wm);f.position.y=.1;f.renderOrder=3;w.renderOrder=3;g.add(f,w);fl.push(f);wl.push(w)}
 g.visible=false;gs.add(g);return{g,fl,wl,fm}})():null;
function koGasSet(p){const K=KGAS;if(!K)return;if(p<=0){K.g.visible=false;return}K.g.visible=true;
 const ix=p*KR.GX,iz=p*KR.GZ,ih=H-2*iz,iw=W-2*ix,[t,b,l,r]=K.fl,[wt,wb,wl,wr]=K.wl;K.fm.opacity=.4+.07*Math.sin(tm*3);
 t.position.x=W/2;t.position.z=iz/2;t.scale.set(W,1,Math.max(.01,iz));b.position.x=W/2;b.position.z=H-iz/2;b.scale.set(W,1,Math.max(.01,iz));
 l.position.x=ix/2;l.position.z=H/2;l.scale.set(Math.max(.01,ix),1,ih);r.position.x=W-ix/2;r.position.z=H/2;r.scale.set(Math.max(.01,ix),1,ih);
 wt.position.set(W/2,1.2,iz);wt.scale.set(iw,2.4,1);wb.position.set(W/2,1.2,H-iz);wb.scale.set(iw,2.4,1);
 wl.rotation.y=wr.rotation.y=Math.PI/2;wl.position.set(ix,1.2,H/2);wl.scale.set(ih,2.4,1);wr.position.set(W-ix,1.2,H/2);wr.scale.set(ih,2.4,1)}
function koStart(){KR.res=[];KR.ph=0;KR.lock=false;KR.done=false;KR.t=0;KR.gas=0;KR.gw=false;KR.seq=0;KR.pt=0;koTopBuild();koUi();koGasSet(0);if(MPG.on)MPG.setRound(MPG.bt0,0)}
function koClear(){if(DU){DUS.u=[[],[]];DUS.act=[0,0];DUS.sup=[0,0]}KR.res=[];KR.ph=0;KR.lock=false;KR.done=false;KR.t=0;KR.gas=0;KR.gw=false;KR.seq=0;KR.pt=0;koGasSet(0);if(KOUI.bn){clearTimeout(KOUI.bn._t);KOUI.bn.className=''}}
/* ボットの目標：最初は自陣の前で構え、しばらくしたら一番近い敵へ向かう。毒ガスが来たら中央へ戻る */
function koGoal(u){let b=null,bd=1e9;for(const e of U){if(e.team==u.team||!e.alive)continue;const d=Math.hypot(e.x-u.x,e.z-u.z);if(d<bd){bd=d;b=e}}
 if(b&&(KR.t>5||bd<14)){u.gx=b.x+(Math.random()-.5)*2;u.gz=b.z+(Math.random()-.5)*2}else{u.gx=MX+(u.si-1)*4;u.gz=MZ+(u.team?-5:5)}
 if(KR.gas>0){const ix=KR.gas*KR.GX+1.5,iz=KR.gas*KR.GZ+1.5;if(u.x<ix||u.x>W-ix||u.z<iz||u.z>H-iz){u.gx=MX;u.gz=MZ}}}
/* ラウンド決着(w: 0=自分チーム 1=相手チーム -1=引き分け)。マルチでは ts=ホストが決めた時刻 */
function koRoundEnd(w,ts,q){
 if(KR.ph!=0||state!='play')return;if(q!=null&&q!==KR.seq)return;
 KR.seq++;KR.ph=1;KR.lock=true;
 if(DU)duRoundEnd(w);else{if(w>=0)KR.res.push(w);KR.done=koWins(0)>=2||koWins(1)>=2}
 KR.te=MPG.on?(ts||MPG.now()):0;KR.pt=KR.BRK;KR.fs=KR.te+(KR.BRK+KR.PRE)*1000;
 if(MPG.on)MPG.setRound(KR.fs,KR.te+KR.BRK*1000);
 aimReset();try{jEnd()}catch(e){}U.forEach(u=>{u.bn=0;u.str=0});$('#msg').style.opacity=0;
 koUi();
 const ms=KR.BRK*1000;
 if(w==0)koBanner(KR.done?'勝利！':'ラウンド勝利！','w',ms);else if(w==1)koBanner(KR.done?'敗北':'ラウンド敗北','l',ms);else koBanner(DU&&!KR.done?'相打ち！':'引き分け','',ms)}
/* 余韻のあと：試合が決まっていたら結果画面へ、まだなら次のラウンドの準備 */
function koAfter(){
 if(KR.done){KR.ph=3;end(DU?duWin():(koWins(0)>=2?0:1));return}
 if(DU)duSwap();
 koReset();KR.ph=2;KR.pt=KR.PRE;koUi();koBanner('ラウンド '+(KR.res.length+1),'',KR.PRE*1000)}
function koGo(){KR.ph=0;KR.lock=false;KR.t=0;KR.gw=false;koBanner('GO!','g',900);try{sfx('go',1)}catch(e){}}
/* 次のラウンドへ：全員を初期位置・全回復に戻し、弾・エフェクト・壊れた壁・焼けたブッシュも元に戻す(ゲージは持ち越し) */
function koReset(){wxReset();shClear();
 clearField();KR.gas=0;KR.gw=false;koGasSet(0);
 for(const u of U){if(DU&&u.dsb){u.alive=false;u.root.visible=false;continue}const s=spawn(u.team,u.si);u.x=s.x;u.z=s.z;u.hp=u.mx;u.ammo=AMX(u);if(u.gg)ggClear(u);u.gcs=0;u.gct=null;u.spn=0;if(u.cc)ccEnd(u,1);if(u.yoy)yyKill(u.yoy);u.alive=true;u.rt=0;u.gems=0;u.gl=0;u.gsp.visible=false;u.dir=u.team?Math.PI/2:-Math.PI/2;
  u.bf=null;ncClear(u);u.stg=0;u.mlc=0;u.fz=0;u.stn=0;u.fzF=0;u.frost=0;u.fq=0;u.q=[];u.dash=null;u.kn=null;u.lp=null;u.bn=0;u.iv=null;u.str=0;u.oi=0;u.sl=0;u.rc=0;u.rv=0;u.lh=9;u.vf=0;u.at=0;u.cd=.5;u.pk={x:s.x,z:s.z};u.rn=0;u.fa=0;u.hq=0;u.dieTs=0;u.nt=null;u._pk=null;u.gq=0;u.en=null;u.fl=0;u.ib=false;
  u.ice.visible=false;u.shd.visible=false;u.rsh=0;if(u.rsm)u.rsm.visible=false;u.root.visible=true;u.root.position.set(u.x,0,u.z);u.mdl.rotation.y=Math.PI/2-u.dir;try{unf(u);setOp(u,1)}catch(e){}}
 jv={x:0,z:0};shake=0}
/* 毎フレームのラウンド進行 */
function koStep(dt){
 if(KR.ph==1){const l=MPG.on?(KR.te+KR.BRK*1000-MPG.now())/1000:(KR.pt-=dt);if(l<=0)koAfter();return}
 if(KR.ph==2){const l=MPG.on?(KR.fs-MPG.now())/1000:(KR.pt-=dt);if(l<=0)koGo();return}
 if(KR.ph!=0)return;
 KR.t=MPG.on?Math.max(0,MPG.roundT()):KR.t+dt;
 const p=Math.max(0,Math.min(1,(KR.t-KR.GS)/(KR.RT-KR.GS)));
 if(p>0&&!KR.gw){KR.gw=true;msg('毒ガスが迫ってくる！',2000)}
 KR.gas=p;koGasSet(p);
 if(p>0){const ix=p*KR.GX,iz=p*KR.GZ;
  for(const u of U){if(!u.alive||u.rem)continue;
   if(u.x<ix||u.x>W-ix||u.z<iz||u.z>H-iz){u.gq=(u.gq||0)-dt;if(u.gq<=0){u.gq=.5;if(!u.cc&&!(u.rsh>0))u.hp-=u.mx*(.04+.06*p);u.lh=0;fx(u.x,1,u.z,0x8be04a,6);if(u===P0)shake=Math.max(shake,.12);if(u.hp<=0){u.hp=0;die(u,null)}}}else u.gq=0}}
 /* 決着：全滅したほうの負け。時間をだいぶ過ぎても決まらなければ、残り体力の多いほう */
 const a0=koAlive(0),a1=koAlive(1);let w=-2;
 if(!a0||!a1)w=a0?0:a1?1:-1;
 else if(KR.t>=KR.RT+15){const h0=koHp(0),h1=koHp(1);w=h0>h1?0:h1>h0?1:-1}
 if(w!=-2){if(!MPG.on)koRoundEnd(w);else MPG.reqRound(w,KR.seq)}}
if(KO)koUiInit();
/* ================= 強奪(ヘイスト) =================
   ・それぞれのチームの後ろに「金庫」がある(HP 40000)。相手の金庫を先に壊したチームの勝ち
   ・制限時間(2:30)内に壊せなければ、金庫のHPの残りが多いほうの勝ち(同じなら引き分け)
   ・やられても少しすると復活する(ジェムグラブと同じ)。金庫に攻撃を当てても必殺技ゲージが溜まる
   ・数字を変えたい時は下の HSR を書き換える(HP=金庫のHP / T=制限時間(秒) / hit=金庫に弾が当たる半径。金庫は1マス(1.0)なので0.7=角まで届く大きさ)
   ・金庫は通常攻撃・投げ物の爆発・範囲技・ダッシュ・剣で壊せる。ブッシュや壁(クッキー)に隠れても弾は金庫に届く */
const HSR={HP:40000,T:150,hit:.7,pos:[HSP[0],HSP[1]]};   /* pos[0]=自分チームの金庫(下) / pos[1]=相手チームの金庫(上)。位置はマップの S から(HSP) */
const HSS={s:[null,null],t:0,over:0,fin:0,w:-1,on:false,ui:null};
function hsUiInit(){
 document.documentElement.classList.add('hs-mode');
 const t=document.createElement('div');t.id='hst';
 t.innerHTML='<div class="hsb l"><i></i><b class="tx">100%</b></div><div class="hsb r"><i></i><b class="tx">100%</b></div>';
 $('#top').append(t);
 HSS.ui=['.hsb.l','.hsb.r'].map(q=>{const e=t.querySelector(q);return{e,f:e.querySelector('i'),b:e.querySelector('b'),p:-1}});
 const b=document.createElement('div');b.id='kobn';$('#hud').append(b);KOUI.bn=b}
function hsRR(x,a,b,w,h,r,c){x.fillStyle=c;x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath();x.fill()}
/* 金庫の上に出る「HPの数字＋5つに分かれたバー」 */
function hsPlate(S){const c=S.pc,x=c.getContext('2d');x.clearRect(0,0,256,84);
 const n=Math.max(0,Math.ceil(S.hp)),r=Math.max(0,S.hp/S.mx);
 x.font='900 40px MiSans,system-ui,sans-serif';x.textAlign='center';x.textBaseline='middle';x.lineWidth=8;x.lineJoin='round';x.strokeStyle='#10203a';x.strokeText(String(n),128,22);x.fillStyle='#ffffff';x.fillText(String(n),128,22);
 const bx=16,by=46,bw=224,bh=24,N=5,gp=4,sw=(bw-gp*(N-1))/N;
 hsRR(x,bx-5,by-5,bw+10,bh+10,9,'#10203a');
 for(let i=0;i<N;i++){const f=Math.max(0,Math.min(1,r*N-i)),sx=bx+i*(sw+gp);x.fillStyle='#22345c';x.fillRect(sx,by,sw,bh);if(f>0){x.fillStyle=S.team?'#ff4b55':'#33c6ff';x.fillRect(sx,by,sw*f,bh);x.fillStyle='rgba(255,255,255,.38)';x.fillRect(sx,by,sw*f,bh*.38)}}
 S.tex.needsUpdate=true}
function hsMake(team){
 const p=HSR.pos[team],{grp,body}=HSMK(team);grp.position.set(p.x,0,p.z);gs.add(grp);
 const c=document.createElement('canvas');c.width=256;c.height=84;const tex=new T.CanvasTexture(c);tex.encoding=T.sRGBEncoding;
 const sp=new T.Sprite(new T.SpriteMaterial({map:tex,transparent:true,depthTest:false}));sp.scale.set(2.3,.75,1);sp.position.set(0,1.8,0);sp.renderOrder=12;grp.add(sp);
 const S={team,x:p.x,z:p.z,hp:HSR.HP,mx:HSR.HP,grp,body,pc:c,tex,plate:sp,hit:0,hs:-9};hsPlate(S);return S}
function hsInit(){for(let t=0;t<2;t++)HSS.s[t]=hsMake(t)}
function hsStart(){HSS.on=true;HSS.over=0;HSS.fin=0;HSS.t=0;HSS.w=-1;tleft=HSR.T;KR.lock=false;
 HSS.s.forEach(S=>{S.hp=S.mx;S.hit=0;S.grp.visible=true;S.grp.scale.setScalar(1);S.plate.visible=true;hsPlate(S)});
 msg('相手の金庫を壊せ！',2400)}
function hsClear(){if(!HS)return;HSS.on=false;HSS.over=0;HSS.fin=0;KR.lock=false;HSS.s.forEach(S=>{if(!S)return;S.hp=S.mx;S.hit=0;S.grp.visible=true;S.grp.scale.setScalar(1);S.plate.visible=true;hsPlate(S)});if(KOUI.bn){clearTimeout(KOUI.bn._t);KOUI.bn.className=''}}
/* 金庫にダメージ(t=金庫のチーム番号 / o=攻撃したキャラ / h=1なら「1ヒット」として必殺技ゲージを溜める) */
/* マルチ：金庫へのダメージは「自分が持ち主のキャラの攻撃」の分だけ数えて全員へ配る(他の人の分は届いた通知=hsNetで反映)。HPは全員の合計で同じになる */
function hsDmg(t,d,o,nc,h){if(MPG.on){const S=HSS.s[t];if(!o||o.rem||!S||!HSS.on||HSS.over||S.hp<=0||!(d>0))return;MPG.sendSafe(t,Math.min(d,S.hp))}hsApply(t,d,o,nc,h)}
function hsNet(t,d){hsApply(t,d,null,1,0)}
function hsApply(t,d,o,nc,h){const S=HSS.s[t];if(!S||!HSS.on||HSS.over||S.hp<=0||!(d>0))return;
 d=Math.min(d,S.hp);S.hp-=d;S.hit=.12;
 if(o&&!o.rem){if(!nc)o.sup=addSup(o.sup,h?100/o.c.sch*h:d*chr(o.c));o.rv=1}
 if(o===P0&&d>=1)dnum({x:S.x+(Math.random()-.5)*.8,z:S.z+.5,c:{sc:1.1}},d);
 if(tm-S.hs>.08){S.hs=tm;snd('hit',S.x,S.z)}
 fx(S.x+(Math.random()-.5)*.8,1.1,S.z+.6,0xffd23f,3);
 hsPlate(S);
 if(S.hp<=0){S.hp=0;hsPlate(S);hsBreak(t)}}
function hsBreak(t){const S=HSS.s[t];HSS.over=1;HSS.w=1-t;HSS.fin=1.7;KR.lock=true;
 S.grp.visible=false;snd('boomBig',S.x,S.z);shake=Math.max(shake,.9);
 for(let i=0;i<7;i++){const a=i/7*6.28,r=Math.random()*.9;fx(S.x+Math.cos(a)*r,.8+Math.random()*1.2,S.z+Math.sin(a)*r,i%2?0xffd23f:0xffffff,22)}
 try{VFX.ring(S.x,S.z,.5,6.5,.9,0xffe27a,.95);VFX.explode({x:S.x,z:S.z,big:1},3)}catch(e){}
 msg(t?'相手の金庫を破壊した！':'自分の金庫が破壊された！',1600)}
/* 敵の金庫が射程(rng)の中なら返す */
function hsSafeNear(u,rng){const S=HSS.s[1-u.team];if(!HSS.on||HSS.over||!S||S.hp<=0)return null;return Math.hypot(S.x-u.x,S.z-u.z)<rng+1.2?S:null}
function hsAim(u,def){const S=hsSafeNear(u,atkRng(u));return S?Math.atan2(S.z-u.z,S.x-u.x):def}
/* 弾 → 金庫(弾が消えたら true) */
function hsBul(b){const o=b.o;if(!o||b.dead||!HSS.on||HSS.over)return false;const S=HSS.s[1-o.team];if(!S||S.hp<=0||b.h.has(S))return false;
 /* 速い弾が1フレームで金庫をまたいでも当たるように、前フレームの位置からの線分で距離を測る */
 const dt=HSS.dt||.017,x0=b.x-b.vx*dt,z0=b.z-b.vz*dt,dx=b.x-x0,dz=b.z-z0,l2=dx*dx+dz*dz,k=l2>1e-9?Math.max(0,Math.min(1,((S.x-x0)*dx+(S.z-z0)*dz)/l2)):1;
 if(Math.hypot(x0+dx*k-S.x,z0+dz*k-S.z)>HSR.hit+(b.r||.2)*.5)return false;
 b.h.add(S);hsDmg(S.team,b.d*(1+(b.s0-b.l)/b.s0*(b.rp||0)),o,b.jc?1:0,b.chm||1);if(b.sp)surgeSplit(b,S);if(b.jn>0)jBounce(b,S);   /* ジェシー：金庫に当たっても跳ね返る(跳ね返った弾では必殺技はたまらない) */
 if(!b.p){b.dead=1;VFX.bEnd(b,1);return true}return false}
/* 爆発・範囲技 → 金庫 */
function hsAoe(x,z,R,d,o,nc){if(!o||!HSS.on||HSS.over||!(d>0))return;const S=HSS.s[1-o.team];if(S&&S.hp>0&&Math.hypot(S.x-x,S.z-z)<R+.6)hsDmg(S.team,d,o,nc,0)}
function hsSword(u,ang,reach,half,d){const S=HSS.s[1-u.team];if(!S||S.hp<=0||!HSS.on||HSS.over)return;const dx=S.x-u.x,dz=S.z-u.z,l=Math.hypot(dx,dz);if(l>reach+.8)return;
 if(l>.9){let da=Math.atan2(dz,dx)-ang;da=Math.atan2(Math.sin(da),Math.cos(da));if(Math.abs(da)>half+Math.asin(Math.min(1,.8/l)))return}
 hsDmg(S.team,d,u,0,1)}
function hsDash(u,d){const S=HSS.s[1-u.team];if(!S||S.hp<=0||!HSS.on||HSS.over||d.h.has(S))return;if(Math.hypot(S.x-u.x,S.z-u.z)<(d.r||1.3)+.9){d.h.add(S);hsDmg(S.team,d.d,u,0,1)}}
/* 毎フレーム：金庫のぷるぷる・時間切れの判定・決着のあと結果画面へ */
function hsStep(dt){
 if(!HSS.on)return;HSS.dt=dt;
 for(const S of HSS.s){if(S.hit>0)S.hit=Math.max(0,S.hit-dt);S.grp.scale.setScalar(1+S.hit*1.4)}
 if(HSS.over){HSS.fin-=dt;if(HSS.fin<=0&&state=='play'){if(!MPG.on){HSS.on=false;end(HSS.w)}else if(MPG.reqEnd(HSS.w))HSS.on=false}return}   /* マルチ：終了はホストが決めて全員へ知らせる */
 HSS.t=MPG.on?Math.max(0,MPG.elapsed()):HSS.t+dt;tleft=Math.max(0,HSR.T-HSS.t);   /* マルチ：全員同じサーバー時刻で進める */
 if(tleft<=0){const a=HSS.s[0].hp,b=HSS.s[1].hp,w=a>b?0:b>a?1:-1;HSS.over=1;HSS.w=w;HSS.fin=1.8;KR.lock=true;msg(w==0?'タイムアップ！金庫のHPが多い自分チームの勝ち':w==1?'タイムアップ！金庫のHPが多い相手チームの勝ち':'タイムアップ！同点',1700)}}
function hsHud(){const U0=HSS.ui;if(!U0||!HSS.s[0])return;for(let t=0;t<2;t++){const S=HSS.s[t],u=U0[t],p=Math.max(0,Math.ceil(S.hp/S.mx*100));if(u.p!==p){u.p=p;u.f.style.width=p+'%';u.b.textContent=p+'%'}}}
if(HS){hsUiInit();hsInit()}
/* ================= 殲滅(ウォーム：チームデスマッチ) =================
   先に相手チームを10回キルしたほうの勝ち。制限時間は3分(エメラルドハントと同じ時計)。時間切れ→キルが多いほうの勝ち。
   同点で時間切れ→サドンデス(次にキルしたチームの勝ち)。やられても少しすると復活する(エメラルドハントと同じ)。
   キル数は各キャラの stt.k(撃破数)をチームごとに足したもの。マルチでも全員の画面で同じ値になる(撃破は全員へ配られるため) */
const WOS={ot:false,done:false,KILL:10};
if(WO)document.documentElement.classList.add('wo-mode');
if(SD)document.documentElement.classList.add('sd-mode');
/* ---- キルログ(全モード)：自チームがキル＝左上(青) / 相手チームがキル＝右上(赤)。killm.mp3=自チームのキル / killt.mp3=自チームがやられた時 ---- */
const KFI={
 sk:'<svg viewBox="0 0 32 32"><path d="M16 3C9.9 3 5 7.4 5 13.2c0 3.3 1.5 5.6 3.5 7V27h15v-6.8c2-1.4 3.5-3.7 3.5-7C27 7.4 22.1 3 16 3z" fill="#fff" stroke="#0a1840" stroke-width="2" stroke-linejoin="round"/><circle cx="11.5" cy="14" r="3" fill="#0a1840"/><circle cx="20.5" cy="14" r="3" fill="#0a1840"/><path d="M14 20h4l-2 3z" fill="#0a1840"/><path d="M12 27v-3M16 27v-3M20 27v-3" stroke="#0a1840" stroke-width="1.6"/></svg>',
 gun:'<svg viewBox="0 0 32 32"><path d="M3 8h19l4 4h4v6h-5l-1.5 8h-6l1.5-8H3z" fill="#8fc4ff" stroke="#0a1840" stroke-width="2" stroke-linejoin="round"/><rect x="6" y="19" width="9" height="7" rx="2" fill="#ff9a2e" stroke="#0a1840" stroke-width="2"/><rect x="6" y="11" width="9" height="3" rx="1.5" fill="#fff" opacity=".75"/></svg>'};
const KF={max:3,life:4200};let sdKc=0;   /* ソロバトルロイヤルの通算キル数(奇数回目だけ効果音) */
function kfClear(){for(const id of['#kfL','#kfR']){const c=$(id);if(c)c.innerHTML=''}}
function kfPort(u,c,dead){
 const d=document.createElement('div');d.className='kfp '+c;
 try{const ch=vsPortrait(u).firstElementChild;if(ch)d.append(ch)}catch(e){}
 const n=document.createElement('i');n.textContent=u.pn||'';if(u.ncol)n.style.color=u.ncol;d.append(n);
 if(dead){const x=document.createElement('em');x.innerHTML=KFI.sk;d.append(x)}
 return d}
function woKill(v,k){
 if(!v||!k||k===v||k.team===v.team||state!='play')return;
 const mine=SD||k.team==P0.team;   /* ソロバトルロイヤル：誰のキルでも全部「左上・青」 */
 if(SD){if(++sdKc%2)try{sfx('killm',1)}catch(e){}}   /* ソロ：1回目・3回目・5回目…のキルだけ killm */
 else try{sfx(mine?'killm':'killt',1)}catch(e){}   /* 効果音(killm/killt)と左上/右上のキルログ表示は全モード共通 */
 try{
  const col=$(mine?'#kfL':'#kfR');if(!col)return;
  const side=u=>SD||u.team==P0.team?'b':'r',el=document.createElement('div');el.className='kf'+(mine?'':' r');
  const sk=document.createElement('div');sk.className='kfs';sk.innerHTML=KFI.sk;
  const gn=document.createElement('div');gn.className='kfg';gn.innerHTML=KFI.gun;
  if(mine)el.append(sk);
  el.append(kfPort(k,side(k),0),gn,kfPort(v,side(v),1));
  if(!mine)el.append(sk);
  col.append(el);while(col.children.length>KF.max)col.firstChild.remove();
  setTimeout(()=>{el.classList.add('out');setTimeout(()=>el.remove(),380)},KF.life)
 }catch(e){console.error(e)}}
function woStart(){WOS.ot=false;WOS.done=false;tg=[0,0];kfClear()}
function woStep(dt){
 tg=[0,0];for(const u of U)tg[u.team]+=u.stt.k;
 if(WOS.done)return true;
 tleft-=dt;if(MPG.on)tleft=MPG.left();   /* 殲滅でも制限時間(3分)を減らす。マルチはサーバー時刻に合わせる */
 tleft=Math.max(0,tleft);
 const lead=tg[0]>tg[1]?0:tg[1]>tg[0]?1:-1;
 let w=null;
 if((tg[0]>=WOS.KILL||tg[1]>=WOS.KILL)&&lead>=0)w=lead;
 else if(tleft<=0){if(lead>=0)w=lead;else if(!WOS.ot){WOS.ot=true;msg('同点！サドンデス（次にキルしたチームの勝ち）',2400)}}
 if(w===null)return false;
 if(!MPG.on){WOS.done=true;end(w);return true}
 return !!MPG.reqEnd(w)}

/* ================= ホットゾーン(3vs3・ゾーン占拠メーター) =================
   ブロスタと同じ「占拠メーター」方式。ゾーンは、マップの Z のマスと同じ広さの「丸いゾーン」(HZZ.zs[].r が半径・中心は cx,cz)。
   ・メーターはチームごとに 0〜100%。ゾーンの中に「生きたキャラ」が1人でもいるチームのメーターが、0.5秒ごとに約1%(=毎秒 RATE %)上がる
   ・両チームが同じゾーンに同時に入っていてもOK(敵がいても邪魔されない)。何人乗っても上がる速さは同じ。タレットなど、キャラ以外の召喚物は数えない
   ・上がったメーターは戻らない。先に100%にしたチームの勝ち。時間切れはメーターが多いチームの勝ち。同点なら延長(先に差がついたチームの勝ち)
   ・ゾーンが複数あるマップでは、乗っているゾーンの数だけメーターが上がる
   見た目：ゾーンの左半分=青(自分チーム) / 右半分=赤(相手)。上がった分だけ、真下から上へ向かってふちが濃く塗られていく(戻らない)。
   100%になったほうの半分は、しま模様と星の「MAX」の見た目になる。左上のゲージの絵は hot2.png(青・自分) / hot1.png(赤・相手)
   やられても少しすると復活する。メーターはそれぞれの画面で、キャラの位置から同じ式で数える(マルチの終了判定は殲滅と同じ MPG.reqEnd) */
const HZS={s:[0,0],done:false,ot:false,WIN:100,RATE:2,ctl:[]};   /* s=メーター(%) / RATE=1秒に上がる量(%)＝0.5秒で1% */
if(HZ)document.documentElement.classList.add('wo-mode','hz-mode');
const HZN=180,HZK=12,HZV={t:0},HZT={},   /* HZN=半周の分割数(進み具合をなめらかに見せる) / HZK=半周に並べる矢印の数 */
 HZC=[{fill:0x3a6cff,tint:0x3f7bff,chev:0xcfe6ff,ring:'rgba(70,140,255,.95)'},{fill:0xff3d6b,tint:0xff4d68,chev:0xffd0d8,ring:'rgba(255,90,112,.95)'}];
/* 半周のリング(side:-1=左=青 / +1=右=赤)。s=0が真下 → s=1が真上。u=ふちに沿って k 回くり返す / v=内側0〜外側1 */
function hzArc(side,r0,r1,n,k){const p=[],uv=[],ix=[];
 for(let i=0;i<=n;i++){const s=i/n,a=Math.PI*s,sn=Math.sin(a)*side,cs=Math.cos(a);p.push(sn*r0,0,cs*r0,sn*r1,0,cs*r1);uv.push(s*k,0,s*k,1)}
 for(let i=0;i<n;i++){const o=i*2;ix.push(o,o+1,o+2,o+1,o+3,o+2)}
 const ge=new T.BufferGeometry();ge.setAttribute('position',new T.Float32BufferAttribute(p,3));ge.setAttribute('uv',new T.Float32BufferAttribute(uv,2));ge.setIndex(ix);return ge}
function hzTex(S,f,rep){const c=document.createElement('canvas');c.width=c.height=S;f(c.getContext('2d'),S/2,S/2-6);const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=AN;if(rep)t.wrapS=T.RepeatWrapping;return t}
function hzStar(x,cx,cy,r){x.beginPath();for(let i=0;i<10;i++){const q=i%2?r*.45:r,w=i*Math.PI/5-Math.PI/2;x[i?'lineTo':'moveTo'](cx+Math.cos(w)*q,cy+Math.sin(w)*q)}x.closePath();x.fill()}
const hzM=(ge,hex,op,map,y,ro)=>{const m=new T.Mesh(ge,new T.MeshBasicMaterial({color:new T.Color(hex).convertSRGBToLinear(),map:map||null,transparent:true,opacity:op,depthWrite:false,side:T.DoubleSide,fog:false}));m.position.y=y;m.renderOrder=ro;return m};
function hzBuild(){
 /* 土台：暗い円＋外の細い輪(左半分=青 / 右半分=赤) */
 HZT.base=hzTex(512,(x,C,R)=>{
  /* 内側は「真っ黒」にしない：床がすけて見える薄い半透明(黒30%)。ふちの帯だけ少し濃くする */
  x.fillStyle='rgba(0,0,0,.3)';x.beginPath();x.arc(C,C,R,0,7);x.fill();
  x.fillStyle='rgba(0,28,56,.43)';x.beginPath();x.arc(C,C,R,0,7);x.arc(C,C,R*.8,0,7,true);x.fill('evenodd');
  x.lineWidth=R*.014;
  x.strokeStyle=HZC[0].ring;x.beginPath();x.arc(C,C,R,Math.PI/2,Math.PI*1.5);x.stroke();
  x.strokeStyle=HZC[1].ring;x.beginPath();x.arc(C,C,R,-Math.PI/2,Math.PI/2);x.stroke()});
 /* MAXの見た目：ふちの帯が明るくなって、しま模様と星が出る。内側も少し光る */
 HZT.max=[0,1].map(t=>hzTex(512,(x,C,R)=>{
  x.save();x.beginPath();x.rect(t?C:0,0,C,2*C);x.clip();
  const a=t?'255,70,100':'60,150,255',g=x.createRadialGradient(C,C,R*.1,C,C,R*.82);g.addColorStop(0,`rgba(${a},.08)`);g.addColorStop(1,`rgba(${a},.5)`);
  x.fillStyle=g;x.beginPath();x.arc(C,C,R*.82,0,7);x.fill();
  x.save();x.beginPath();x.arc(C,C,R,0,7);x.arc(C,C,R*.8,0,7,true);x.clip('evenodd');
  x.fillStyle=t?'#ff5a78':'#3db8ff';x.fillRect(0,0,2*C,2*C);
  x.translate(C,C);x.rotate(.33);x.fillStyle='rgba(255,255,255,.26)';for(let k=-R*1.6;k<R*1.6;k+=R*.26)x.fillRect(-R*1.4,k,R*2.8,R*.13);
  x.restore();
  x.fillStyle='rgba(255,255,255,.88)';const w0=t?-Math.PI/2:Math.PI/2;
  for(let k=0;k<6;k++){const w=w0+.36+k*(Math.PI-.72)/5;hzStar(x,C+Math.cos(w)*R*.9,C+Math.sin(w)*R*.9,R*.052)}
  x.lineWidth=R*.016;x.strokeStyle='rgba(255,255,255,.7)';x.beginPath();x.arc(C,C,R,0,7);x.stroke();
  x.restore()}));
 /* 占拠中に、ふちの上を流れる矢印(進む向き=下から上) */
 HZT.chev=[0,1].map(()=>hzTex(64,x=>{x.lineWidth=9;x.lineCap=x.lineJoin='round';x.strokeStyle='#fff';x.beginPath();x.moveTo(18,12);x.lineTo(42,32);x.lineTo(18,52);x.stroke()},1));
 for(const Z of HZZ.zs){
  const g=new T.Group(),r=Z.r,pl=new T.PlaneGeometry(r*2.048,r*2.048),V={tint:[],fill:[],chev:[],max:[]};pl.rotateX(-Math.PI/2);
  g.add(hzM(pl,0xffffff,1,HZT.base,.05,1));
  for(let t=0;t<2;t++){const sd=t?1:-1,
   tint=hzM(hzArc(sd,r*.8,r,60,1),HZC[t].tint,.2,null,.052,2),
   fill=hzM(hzArc(sd,r*.8,r,HZN,1),HZC[t].fill,.95,null,.054,3),
   chev=hzM(hzArc(sd,r*.8,r,60,HZK),HZC[t].chev,.6,HZT.chev[t],.056,4),
   mx=hzM(pl,0xffffff,1,HZT.max[t],.058,5);
   fill.visible=chev.visible=mx.visible=false;V.tint.push(tint);V.fill.push(fill);V.chev.push(chev);V.max.push(mx);g.add(tint,fill,chev,mx)}
  g.position.set(Z.cx,0,Z.cz);gs.add(g);Z.v=V}}
if(HZ)hzBuild();
/* ゾーンの見た目を今のメーターに合わせる(cn[ゾーン][チーム]=そのゾーンの中にいるキャラの数) */
function hzVis(dt,cn){HZV.t+=dt;const tt=HZV.t,pu=.5+.5*Math.sin(tt*6);
 for(let t=0;t<2;t++)HZT.chev[t].offset.x=-((tt*.7)%1);
 for(const Z of HZZ.zs){const V=Z.v;if(!V)continue;
  for(let t=0;t<2;t++){const p=Math.min(HZS.WIN,HZS.s[t]),on=cn[Z.id][t]>0,mx=p>=HZS.WIN-1e-6;
   V.fill[t].geometry.setDrawRange(0,Math.round(p/HZS.WIN*HZN)*6);V.fill[t].visible=p>0;
   V.tint[t].material.opacity=on?.3+.14*pu:.2;
   V.chev[t].visible=on&&!mx;V.chev[t].material.opacity=.45+.25*pu;
   V.max[t].visible=mx}}}
function hzStart(){HZS.s=[0,0];HZS.done=false;HZS.ot=false;HZS.ctl=[];tg=[0,0];kfClear();hzVis(0,HZZ.zs.map(()=>[0,0]));msg('ゾーンを占領しろ！',2400)}
/* 左上の占拠ゲージ(青=自分チーム / 赤=相手)。100%になったほうは白っぽいMAXの見た目 */
let HZH=null;
function hzHud(){if(!HZH)HZH=[0,1].map(t=>{const e=$('#hzg .hzr.'+(t?'r':'b'));return{e,fi:e.querySelector('.hzf'),tx:e.querySelector('b'),v:-1,w:-1,mx:null}});
 for(let t=0;t<2;t++){const H=HZH[t],p=Math.min(HZS.WIN,HZS.s[t]),v=Math.floor(p+1e-6),w=Math.round(p*10)/10,mx=p>=HZS.WIN-1e-6;
  if(H.v!==v){H.v=v;H.tx.textContent=v+'%'}
  if(H.w!==w){H.w=w;H.fi.style.width=w+'%'}
  if(H.mx!==mx){H.mx=mx;H.e.classList.toggle('max',mx)}}}
function hzStep(dt){
 const cn=HZZ.zs.map(()=>[0,0]);
 if(!HZS.done)for(const u of U){if(u.isBox||u.sow||u.tur||!u.alive)continue;const id=HZZ.at(u.x,u.z);if(id>=0)cn[id][u.team]++}
 for(const Z of HZZ.zs){const a=cn[Z.id][0],b=cn[Z.id][1];HZS.ctl[Z.id]=a&&b?2:a?0:b?1:-1;
  if(!HZS.done){if(a)HZS.s[0]+=dt*HZS.RATE;if(b)HZS.s[1]+=dt*HZS.RATE}}   /* 人数も敵の有無も関係なし。上がったメーターは戻らない */
 hzVis(dt,cn);
 tg=[Math.min(HZS.WIN,Math.floor(HZS.s[0])),Math.min(HZS.WIN,Math.floor(HZS.s[1]))];
 if(HZS.done)return true;
 tleft-=dt;if(MPG.on)tleft=MPG.left();
 tleft=Math.max(0,tleft);
 const lead=HZS.s[0]>HZS.s[1]+1e-9?0:HZS.s[1]>HZS.s[0]+1e-9?1:-1;   /* 同時に100%を超えた時は、そのまま上がり続けて先に差がついたほうの勝ち */
 let w=null;
 if((HZS.s[0]>=HZS.WIN||HZS.s[1]>=HZS.WIN)&&lead>=0)w=lead;
 else if(tleft<=0){if(lead>=0)w=lead;else if(!HZS.ot){HZS.ot=true;msg('同点！延長戦（先に差がついたチームの勝ち）',2400)}}
 if(w===null)return false;
 if(!MPG.on){HZS.done=true;end(w);return true}
 return !!MPG.reqEnd(w)}

function step(dt){tm+=dt;shUpd(dt);
 if(KO)koStep(dt);else if(HS)hsStep(dt);else if(WO){if(woStep(dt))return}else if(HZ){if(hzStep(dt))return}else if(SD){if(SDM.step(dt))return}else{
 tleft-=dt;if(MPG.on)tleft=MPG.left();gt-=dt;if(gt<=0){gt=5;if(G.length<22&&(!MPG.on||MPG.isHost()))sg(MX,MZ)}
 tg=[0,0];for(const u of U){tg[u.team]+=u.gems}
 for(let t=0;t<2;t++){if(tg[t]>=10){if(cdv[t]==null){cdv[t]=cdk[t];msg(t?'敵がカウントダウン開始！':'カウントダウン開始！',1500)}cdv[t]-=dt;cdk[t]=cdv[t];if(cdv[t]<=0){if(!MPG.on)return end(t);if(MPG.reqEnd(t))return;cdv[t]=.001;cdk[t]=.001}}else cdv[t]=null}
 const pn=cdv[0]!=null||cdv[1]!=null;if(pn!=!!step.pn){if(!pn||mpHas('panic')){step.pn=pn;bgm(pn?'panic':btlBgm(),pn?.6:.5)}}
 if(tleft<=0){const w=tg[0]>tg[1]?0:tg[1]>tg[0]?1:-1;if(!MPG.on)return end(w);if(MPG.reqEnd(w))return;tleft=.001}
 }
 for(const u of U){
  if(u.isBox)continue;if(!u.alive){if(u.rem||KO||SD)continue;u.rt-=dt;if(u.rt<=0){const s=spawn(u.team,u.si);u.x=s.x;u.z=s.z;u.hp=u.mx;u.ammo=Math.min(1,AMX(u));u.acd=0;u.foc=0;u.rsh=RSH_T;   /* 復活時はリロード1発分を最初から溜めておく(すぐ1発撃てる) */u.alive=true;u.root.visible=true;fx(u.x,1,u.z,0xffffff,12)}continue}
  u.mvg=0;u.sl-=dt;u.fz-=dt;if(u.stn>0){u.stn-=dt;if(u.alive)VFX.stunTick(u,dt)}if(u.cc&&u.fz<.15)u.fz=.15;u.oi=(u.oi||0)-dt;if(u.fz>0&&u.fzF)u.frost=Math.max(0,u.fz/FZT);else{if(u.fzF&&u.fz<=0){u.fzF=0;u.frost=0}u.fq=(u.fq||0)-dt;if(u.fq<=0)u.frost=Math.max(0,(u.frost||0)-dt*.05)}if(u.bf){u.bf.t-=dt;if(u.bf.t<=0)u.bf=null}if(u.tf){u.tf.t-=dt;if(u.tf.t<=0)tfEnd(u);else VFX.tfTick(u,dt)}u.ice.visible=u.fz>0&&!u.cc&&!(u.stn>0);u.shd.visible=!!(u.bf&&u.bf.k=='guard');rsUpd(u,dt);VFX.auraTick(u,dt);if(u.bn>0){u.bn-=dt;if(!u.rem&&!u.cc){u.hp-=180*dt;if(u.bo&&u.bo.stt&&!u.bo.rem)u.bo.stt.dm+=180*dt;u.lh=0;if(u.bo&&!u.bo.rem)u.bo.sup=Math.min(100,u.bo.sup+180*dt*chr(u.bo.c))}u.bq=(u.bq||0)-dt;if(u.bq<=0){u.bq=.12;fx(u.x,.9,u.z,0xff8a2b,1)}if(u.hp<=0&&!u.rem){if(u.bo&&u.bo!==u&&u.bo.stt){u.bo.stt.k++;woKill(u,u.bo)}die(u,u.bo);continue}}u.fa-=dt;u.rv-=dt;u.vf=Math.max(0,(u.vf||0)-dt);u.lh+=dt;if(u.cc)u.lh=0;   /* ラ・ゼロのコクーンに包まれている間は自然回復しない(「最後に被弾してからの経過」を0に戻し続ける。出た後はそこから3秒たってから回復が始まる) */
  u.rc=Math.max(0,u.rc-dt);if(!u.rem&&u.hp<u.mx&&u.lh>(u.c.rgd||3)){u.hq=(u.hq||0)-dt;if(u.hq<=0){u.hq=1;const hv=Math.min(u.mx-u.hp,Math.round(u.mx*.13));u.hp+=hv;for(let i=0;i<4;i++)heal(u);healSnd(u);if(u.team==P0.team)hnum(u,Math.round(hv))}}else u.hq=0;
  u.acd=(u.acd||0)-dt;if(u.c.a.en)(u.c.a.gspin?gsUpd:enUpd)(u,dt);else if(!u.rem){if(!(u.c.a.yoyo&&u.yoy))u.ammo=Math.min(AMX(u),u.ammo+dt/wxRl(u))}mdCharge(u,dt);if(u.gg||u.gcs>0)ggUpd(u,dt);psnUpd(u,dt);chrUpd(u,dt);
  for(const q of u.q){q.t-=dt;if(q.t<=0){q.f();q.done=1}}u.q=u.q.filter(q=>!q.done);
  if(u.fl>0){u.fl-=dt;if(u.fl<=0)unf(u)}
  if(u.lp)LP(u,dt);else if(u.kn)KN(u,dt);else if(u.fz>0){u.mvg=0;u.dash=null}else if(u.dash&&u.dash.md)mdTick(u,u.dash,dt);else if(u.dash){const d=u.dash;d.t-=dt;const s=d.v*dt,ox=u.x,oz=u.z,dx=Math.cos(d.a)*s,dz=Math.sin(d.a)*s;mv(u,dx,dz);if(d.ants){if(Math.abs(u.x-ox)<Math.abs(dx)*.5)d.a=Math.PI-d.a;if(Math.abs(u.z-oz)<Math.abs(dz)*.5)d.a=-d.a}u.mvg=1;u.dir=d.a;if(d.ants){d.at-=dt;if(d.at<=0){d.at=.12;mkZone({k:'ants',x:u.x,z:u.z,r:1.15,t:4,t0:4,d:150,tk:.6,o:u})}}
   if(d.roll){if(Math.hypot(u.x-ox,u.z-oz)<s*.3)d.t=Math.min(d.t,0);rollTick(u,d,dt)}if(HS)hsDash(u,d);
if(d.d>0)for(const e of U)if(!d.hk&&e.team!=u.team&&e.alive&&!d.h.has(e)&&Math.hypot(e.x-u.x,e.z-u.z)<(d.r||1.3)){d.h.add(e);dmg(e,d.d,u,(d.roll||d.cresSup)?1:0,1,u);if(d.cresSup)snd('cresDashHit',e.x,e.z);else if(!d.roll&&!d.cresSup)knock(e,Math.atan2(e.z-u.z,e.x-u.x),1,1)}
   if(d.t<=0){if(d.piper){for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;boom({x:u.x+Math.cos(a)*1.25,z:u.z+Math.sin(a)*1.25,o:u,aoe:1.45,d:900,br:d.s.brk})}}u.dash=null;fx(u.x,.3,u.z,d.roll?(u.team?0xff6a5a:0x8ae8ff):0xff8a2b,20);if(d.roll){VFX.ring(u.x,u.z,.2,1.8,.35,u.team?0xff6a5a:0x8ae8ff,.8);u.body.position.y=0}if(d.tf)tfStart(u)}}
  else if(u.isP){let x=jv.x,z=jv.z;if(kb.a||kb.arrowleft)x-=1;if(kb.d||kb.arrowright)x+=1;if(kb.w||kb.arrowup)z-=1;if(kb.s||kb.arrowdown)z+=1;if(KR.lock||u.gcs>0){x=0;z=0}
   const l=Math.hypot(x,z);let vx=0,vz=0;if(l>.12){const k=Math.min(1,l)/l*spd(u);vx=x*k;vz=z*k;u.mvg=1;if(u.fa<=0)u.dir=Math.atan2(z,x)}drive(u,dt,vx,vz)}
  else if(!u.rem){if(KR.lock||u.gcs>0)drive(u,dt,0,0);else ai(u,dt)}
  if(u.rem&&!u.lp&&!u.dash)MPG.move(u,dt);
  if(u.c.a.fc)fcUpd(u,dt);if(u.c.cg&&u.mvg)u.sup=Math.min(100,u.sup+u.c.cg*dt);if(u.bf&&u.bf.k=='blaze'&&u.mvg){u.tt=(u.tt||0)-dt;if(u.tt<=0){u.tt=.14;mkZone({k:'fire',x:u.x,z:u.z,r:.95,t:2.6,t0:2.6,o:u});scorch(u.x,u.z,u.c.s.bu||1.1,0,u)}}u.root.position.set(u.x,u.lp?Math.pow(Math.sin(Math.PI*Math.min(1,u.lp.t/u.lp.T)),.75)*(u.lp.s.ah||2.4):0,u.z);
  const tr=Math.PI/2-u.dir;let df=tr-u.mdl.rotation.y;df=Math.atan2(Math.sin(df),Math.cos(df));u.mdl.rotation.y+=df*Math.min(1,dt*14);if(u.lp&&u.lp.s.skSup)u.mdl.rotation.y+=dt*(u.lp.s.spins||3)*Math.PI*2/Math.max(.3,u.lp.T);   /* さやか: 滞空中にちょうどspins回転する */
  if(u.c.id===44&&u.alive&&!u.kn&&!u.lp&&!u.dash&&u.iv&&Math.hypot(u.iv.x,u.iv.z)>1.6&&(u.team===P0.team||vis(u,P0))){VFX.sayaTrailFx(u,dt);u.skSndT=(u.skSndT||0)-dt;if(u.skSndT<=0){u.skSndT=.5;snd('sayaSkate',u.x,u.z,.7)}}   /* さやか滑走の氷の軌跡と刃の音(隠れた敵のは出さない) */
  const visible=(SD ? (SDM.spec()||vis(u,P0)) : u.team==0||vis(u,P0));u.root.visible=visible;
  if(u.root.rig)GO.tick(u.root.rig,u,dt,visible);else{u.body.position.y=(u.mvg?Math.abs(Math.sin(tm*11))*.1:0);u.body.position.z=-u.rc*1.6;u.body.rotation.z=u.mvg?Math.sin(tm*11)*.06:0}if(u.dash&&u.dash.roll){u.mdl.rotation.y=tm*24;u.body.position.y=.3+Math.sin(tm*18)*.06}
  if(visible){const r=Math.max(0,u.hp/u.mx);u.fg.scale.x=1.1*r;u.hb.quaternion.copy(cam.quaternion)}
  {/* ブッシュの中に入っているキャラは半透明(本家と同じ)。ステルス中はさらに薄く。0.15秒ほどでふわっと切り替わる */const tg=(u.sow&&!u.tur)?.55:u.phaseT>0?.45:(u.bf&&u.bf.k=='stealth')?.45:(u.sgt!=null&&tm-u.sgt<.3)?.5:(visible&&u.alive&&inBush(u.x,u.z))?.6:1;let o=u.op==null?1:u.op;if(o!=tg){o+=(tg-o)*Math.min(1,dt*12);if(Math.abs(tg-o)<.02)o=tg}if(o!==u.opa)setOp(u,o)}if(visible){if(u.gl!=u.gems){if(u.gems>u.gl)gspSize(u.gsp,GSP_S*1.3);u.gl=u.gems;u.gsp.visible=u.gems>0;if(u.gems){u.gsp.material.map=gsp(u.gems,u.gsp.material.map);u.gsp.material.needsUpdate=true}}if(u.gsp.visible&&u.gsp.scale.y>GSP_S+.001)gspSize(u.gsp,Math.max(GSP_S,u.gsp.scale.y-dt*1.6));nbUpd(u)}
  if(!u.rem&&!u.sow)for(let i=G.length-1;i>=0;i--){const q=G[i];if(Math.hypot(q.x-u.x,q.z-u.z)<.85){u.gems++;snd('gem',u.x,u.z);gs.remove(q.m);if(q.m.children[4]&&q.m.children[4].material)q.m.children[4].material.dispose();G.splice(i,1);fx(u.x,1,u.z,0xd08aff,6);if(MPG.on)MPG.claim(q,u)}}}
 for(const q of G){let nx=q.x+q.vx*dt,nz=q.z+q.vz*dt;if(solid(nx,q.z))q.vx*=-.4;else q.x=nx;if(solid(q.x,nz))q.vz*=-.4;else q.z=nz;q.vx*=1-3*dt;q.vz*=1-3*dt;q.m.position.set(q.x,.5+Math.sin(tm*3+q.o)*.08,q.z);q.m.rotation.y+=dt*2}
 for(const b of B){if(b.ac&&!b.lob){const k=Math.max(0,Math.min(1,1-b.l/b.s0)),v=b.ac[0]+(b.ac[1]-b.ac[0])*Math.pow(k,b.ac[2]),m0=Math.hypot(b.vx,b.vz)||1;b.vx*=v/m0;b.vz*=v/m0}magHome(b,dt);selfHome(b,dt);const fk=FNXF.length?fnxK(b):1,sp=Math.hypot(b.vx,b.vz)*dt*fk;if(b.xk)chrBulMove(b,dt*fk);else if(b.orb)orbMove(b,dt*fk);else{b.x+=b.vx*dt*fk;b.z+=b.vz*dt*fk}b.l-=sp;prtBul(b,dt);noteRingPass(b,b.x-b.vx*dt,b.z-b.vz*dt);b.m.position.x=b.x;b.m.position.z=b.z;gmPass(b);VFX.bTick(b,dt);if(b.vk=='bats')batTick(b.m,b);
  if(b.lob){const k=1-Math.max(0,b.l)/b.s0;b.m.position.y=1+Math.sin(Math.PI*k)*(.6+Math.min(2.6,b.s0*.34));b.m.userData.pv.rotation.x+=dt*(b.big?5:12);if(b.mk){b.mk.userData.f.scale.set(Math.max(.05,k),1,Math.max(.05,k));b.mk.children[1].material.opacity=.65+.3*Math.sin(tm*14)}if(b.l<=0){b.x=b.tx;b.z=b.tz;b.a=Math.atan2(b.vz,b.vx);b.dead=1;if(b.can)canLand(b);else if(b.bh)bhLand(b);else if(b.scr)scrapLand(b);else if(b.sto)stormLand(b);else if(b.fnx)fnxLand(b);else if(b.ml)meltLand(b);else if(b.gm)gmLand(b);else if(b.bin)binBoom(b);else boom(b)}continue}if(b.l<=0){b.dead=1;if(b.ntGold)noteBurst(b);else if(b.split)splitGo(b);else VFX.bEnd(b,0);if(b.blm)blmBoom(b);if(b.mg)magLand(b);continue}if(b.gh&&b.s0>=20&&(b.x<-3||b.x>W+3||b.z<-3||b.z>H+3)){b.dead=1;VFX.bEnd(b,0);continue}if(b.brk&&!b.gh&&bsolid(b.x,b.z))brk(b.x,b.z,b.brk,b.o);if(b.star)b.m.rotation.y+=dt*(b.big?16:22);if(b.cc)b.m.rotation.x+=dt*14;if(b.cone&&Math.random()<dt*40)fx(b.x,.9,b.z,0xd8f8ff,1);if(b.rp>0&&!b.lob){const k=Math.max(0,Math.min(1,1-b.l/b.s0)),g=.55+.95*k;b.m.scale.set(b.z0*g,b.z0*g,b.z0*1.4*g)}if(b.cloud){const k=Math.max(0,Math.min(1,1-b.l/b.s0)),c=(.8+.5*k)*(1+.05*Math.sin(tm*25));b.m.scale.set(c,c,c*(1+k*1.1));if(Math.random()<dt*(20+60*k))fx(b.x,.9,b.z,0xffffff,1)}if(b.fl)b.m.scale.setScalar(b.z0*(1+(1-Math.max(0,b.l)/b.s0)*1.3));if(!b.gh&&bsolid(b.x,b.z)){
   if(b.nt&&b.ntGold){b.dead=1;b.x-=b.vx*dt;b.z-=b.vz*dt;noteBurst(b)}
   else if(b.nt&&b.ntLeft>0){const px=b.x-b.vx*dt,pz=b.z-b.vz*dt,sx=bsolid(b.x,pz),sz2=bsolid(px,b.z);
    if(sx||!sz2)b.vx*=-1;if(sz2||!sx)b.vz*=-1;
    b.x=px;b.z=pz;b.m.rotation.y=Math.PI/2-Math.atan2(b.vz,b.vx);noteBounce(b)}
   else if(b.bn>0){b.bn--;const px=b.x-b.vx*dt,pz=b.z-b.vz*dt,sx=bsolid(b.x,pz),sz=bsolid(px,b.z);if(sx||!sz)b.vx*=-1;if(sz||!sx)b.vz*=-1;b.x=px;b.z=pz;b.m.rotation.y=Math.PI/2-Math.atan2(b.vz,b.vx);VFX.bEnd(b,1)}else{b.dead=1;if(b.split)splitGo(b);else VFX.bEnd(b,1);if(b.blm)blmBoom(b);if(b.hk&&!b.hsup)hookWall(b);if(b.mg)magLand(b);continue}}
  if(HS&&!b.mg&&!b.split&&hsBul(b))continue;
for(const e of U){if(b.mg||b.split)break;if(!e.alive||e.lp||e.cc||b.h.has(e)||e==b.o||(b.one&&b.grp.has(e)))continue;const al=e.team==b.o.team;if(al&&!b.hl)continue;if(b.qk&&!losClear(b.x,b.z,e.x,e.z))continue;if((b.wv?wvHit(b,e,dt):Math.hypot(e.x-b.x,e.z-b.z)<b.r+(e.c.hr!=null?e.c.hr:.4))){b.h.add(e);if(b.one&&!(e.team==b.o.team))b.grp.add(e);if(al){if(b.wnd){windApply(e,b.wnd.ws,b.wnd.wt,b.o);snd('wndAlly',e.x,e.z,.85);VFX.bHit(b,e,1)}else{const b0=e.hp;if(e.rem){if(b.o&&!b.o.rem&&b.o.stt)b.o.stt.hl+=Math.max(0,Math.min(e.mx-e.hp,b.d*1.2))}else{e.hp=Math.min(e.mx,e.hp+b.d*1.2);if(b.o&&b.o.stt)b.o.stt.hl+=e.hp-b0}heal(e);heal(e);VFX.bHit(b,e,1)}}else{if(e.rsh>0){fx(e.x,1,e.z,0xffffff,4);if(!b.p){b.dead=1;break}continue}VFX.bHit(b,e,0);if(b.cc){ccApply(e,b.o,b.cc);b.dead=1;break}if(b.brn)burn(e,b.o);const hp0=e.hp;dmg(e,(b.ry?rayHit(e,b):b.d*(1+(b.s0-b.l)/b.s0*b.rp))*(b.fdm||1),b.o,b.sbn?1:0,b.chm,b);if(b.mgt&&e.alive)magApply(e,b.o,b);if(b.qk)snd('quakeHit',e.x,e.z,.9);if(b.shard)snd('splitHit',e.x,e.z,.85);if(b.vid===43)snd('hareHit',e.x,e.z,.9);if(b.vid===44)snd('sayaHit',e.x,e.z,.9);if(b.vid===45)snd(b.ntShard?'noteShardHit':b.ntGold?'noteGoldHit':'noteHit',e.x,e.z,.9);if(b.jn>0)jBounce(b,e);if(b.psn&&e.alive)psnApply(e,b.o);if(b.swp&&e.alive)swpMark(e,b.o);if(b.cb)cresGain(b.o,e);   /* セレーネ：投げた刃が当たったら回る刃が増える(倒した時も増える) */if(b.cn)snd('cnHit',e.x,e.z);if(b.hk&&e.alive)hookHit(b,e);if(b.xk)chrHit(b,e);if(b.drain)mdDrain(b,e,hp0);if(b.vol&&!e.isBox)binHit(b.vol,b.o);   /* パワーボックスを殴ってもシャドウのストック(=必殺技)は溜まらない */if(b.sp)surgeSplit(b,e);if(b.fr&&e.alive){addFrost(e,b.fr);fx(e.x,1,e.z,0xbff6ff,5)}if(b.kb&&e.alive&&!e.c.hv&&!b.grp.has(e)){b.grp.add(e);KQ.push([e,Math.atan2(b.vz,b.vx),b.kb,b.stn,b.kbd])}}if(!b.p){b.dead=1;break}}}}
 for(const[q,a,d,st,dl]of KQ)if(q.alive){if(dl)q.q.push({t:dl,f:()=>{if(q.alive)kback(q,a,d,st)}});else kback(q,a,d,st)}KQ.length=0;
 B=B.filter(b=>{if(b.dead){gs.remove(b.m);if(b.lob&&!b.evoSup)b.m.traverse(c=>{if(c.material&&c.material!==OL)c.material.dispose()})   /* 種爆弾・砲弾は共有ジオメトリ/マテリアルなので破棄しない */;if(b.mk){gs.remove(b.mk);b.mk.children.forEach(c=>c.material.dispose())}}return!b.dead});
 for(let i=FX.length-1;i>=0;i--){const f=FX[i];f.t-=dt;f.vy-=12*dt;f.m.position.x+=f.vx*dt;f.m.position.y=Math.max(.05,f.m.position.y+f.vy*dt);f.m.position.z+=f.vz*dt;f.m.material.opacity=f.t*2;if(f.t<=0){gs.remove(f.m);f.m.material.dispose();FX.splice(i,1)}}zst(dt);pullUpd(dt);nc5Upd(dt);wxUpd(dt);tntUpd(dt);try{frogUpd(dt)}catch(e){console.error(e)}try{rayUpd(dt)}catch(e){console.error(e)}try{fnxUpd(dt)}catch(e){console.error(e)}ccUpd(dt);yoyoUpd(dt);clawUpd(dt);dyUpd(dt);byUpd(dt);VFX.update(dt);shHud();
 hud()}
function hud(){if(KO)koHud();if(HS)hsHud();if(HZ)hzHud();if(SD)SDM.hud();const p=P0,gb=String(tg[0]),gr=String(tg[1]);if(HUDUI.gb.textContent!==gb)HUDUI.gb.textContent=gb;if(HUDUI.gr.textContent!==gr)HUDUI.gr.textContent=gr;
 for(let i=0;i<HUDUI.bb.length;i++){const on=(HZ?tg[0]/10:tg[0])>i;if(HUDUI.bb[i].classList.contains('l')!==on)HUDUI.bb[i].classList.toggle('l',on)}
 for(let i=0;i<HUDUI.br.length;i++){const on=(HZ?tg[1]/10:tg[1])>i;if(HUDUI.br[i].classList.contains('l')!==on)HUDUI.br[i].classList.toggle('l',on)}
 const m=Math.max(0,Math.ceil(tleft)),clock=Math.floor(m/60)+':'+String(m%60).padStart(2,'0');if(HUDUI.clock.textContent!==clock)HUDUI.clock.textContent=clock;
 const c=HZ?(HZS.ot?['延長戦！','#ffd23f']:['','']):WO?(WOS.ot?['サドンデス！','#ffd23f']:['','']):cdv[0]!=null?['💎 '+Math.ceil(cdv[0]),'#7ad8ff']:cdv[1]!=null?['⚠ 敵 '+Math.ceil(cdv[1]),'#ff7a6a']:['',''];if(HUDUI.cdb.textContent!==c[0])HUDUI.cdb.textContent=c[0];if(HUDUI.cdb.style.color!==c[1])HUDUI.cdb.style.color=c[1];
 const ready=p.sup>=100;if(hud.supValue!==p.sup){HUDUI.sup.style.setProperty('--sp',Math.max(0,Math.min(100,p.sup)).toFixed(1));hud.supValue=p.sup}if(HUDUI.sup.classList.contains('rdy')!==ready)HUDUI.sup.classList.toggle('rdy',ready);if(ready&&!hud.r&&!sfx('ur',1))snd('sup');hud.r=ready;
 const rwback=p.c.id===30&&!!p.rw;if(hud.rwback!==rwback){hud.rwback=rwback;HUDUI.sup.classList.toggle('rwback',rwback);
  const sb=HUDUI.sup.querySelector('b');if(sb)sb.textContent=rwback?'↩':'💀'}   /* クロノア：エリア設置中は「戻る」ボタン */
 for(let i=0;i<HUDUI.ammo.length;i++){{const ds=i<AMX(p)?'':'none';if(HUDUI.ammo[i].style.display!==ds)HUDUI.ammo[i].style.display=ds}const f=Math.max(0,Math.min(1,p.ammo-i)),pe=p.c.a.en&&f>0&&f<.999,filled=f>=.999,bg=pe?`linear-gradient(90deg,#ffd23f ${f*100}%,#fff4 ${f*100}%)`:'';if(HUDUI.ammo[i].classList.contains('f')!==filled)HUDUI.ammo[i].classList.toggle('f',filled);if(hud.ammoBg[i]!==bg){HUDUI.ammo[i].style.background=bg;hud.ammoBg[i]=bg}}}
hud.ammoBg=[];
/* ================= 試合終了 → 結果画面 → ホームへ戻る ================= */
function end(w){if(state=='end')return;state='end';try{wxOff()}catch(e){}bgm(null);RS.w=w;RS.t=0;RS.ph=0;aimReset();try{jEnd()}catch(e){}msg(w==0?'勝利！':w==1?'敗北':'引き分け',1100)}
/* 結果画面用の3Dシーン（バトルのキャラをそのまま並べ直して使う） */
const rsn=new T.Scene(),rc=new T.PerspectiveCamera(30,1.78,.1,80),RS={ph:0,t:0,t2:0,w:0,sx:.5,tx:.5,L:[[],[]],P:[[],[]],st:['',''],cv:null,tex:null,dirty:0,lf:0};
/* 照明の強さ（リザルト画面のキャラが眩しい時はここを下げる）。バトル中の照明は 環境1.05/半球.5/直射1.2 */
const RESL={a:.8,h:.38,d:.75};
rsn.add(new T.AmbientLight(0x9a8ad8,RESL.a),new T.HemisphereLight(0xb8a0ff,0x302040,RESL.h));
{const l=new T.DirectionalLight(0xfff0e0,RESL.d);l.position.set(3,8,12);rsn.add(l)}
const RIC={
 gun:'<svg viewBox="0 0 32 32"><path d="M3 8h19l4 4h4v6h-5l-1.5 8h-6l1.5-8H3z" fill="#8fc4ff" stroke="#0a1840" stroke-width="2" stroke-linejoin="round"/><rect x="6" y="19" width="9" height="7" rx="2" fill="#ff9a2e" stroke="#0a1840" stroke-width="2"/><rect x="6" y="11" width="9" height="3" rx="1.5" fill="#fff" opacity=".75"/></svg>',
 skull:'<svg viewBox="0 0 32 32"><path d="M16 3C9.9 3 5 7.4 5 13.2c0 3.3 1.5 5.6 3.5 7V27h15v-6.8c2-1.4 3.5-3.7 3.5-7C27 7.4 22.1 3 16 3z" fill="#fff" stroke="#0a1840" stroke-width="2" stroke-linejoin="round"/><circle cx="11.5" cy="14" r="3" fill="#0a1840"/><circle cx="20.5" cy="14" r="3" fill="#0a1840"/><path d="M14 20h4l-2 3z" fill="#0a1840"/><path d="M12 27v-3M16 27v-3M20 27v-3" stroke="#0a1840" stroke-width="1.6"/></svg>',
 dmg:'<svg viewBox="0 0 32 32"><path d="M16 2l3.4 7.2 7.8-1.6-3 7.4 6.3 4.7-7.9.9-.9 7.9L16 22.6l-5.7 4.9-.9-7.9-7.9-.9 6.3-4.7-3-7.4 7.8 1.6z" fill="#ffd23f" stroke="#0a1840" stroke-width="2" stroke-linejoin="round"/></svg>'};
const resHH=16*Math.tan(15*Math.PI/180);   /* 距離16・縦FOV30° のときの画面半分の高さ(ワールド単位) */

function resShow(){
 RS.ph=1;RS.t2=0;RS.lf=0;const w=RS.w;
 $('#msg').style.opacity=0;$('#hud').hidden=true;$('#vs').hidden=true;
 /* キャラを結果シーンへ移す（頭上バー・名前・リング等は外す） */
 U.forEach(u=>{[u.hb,u.nb,u.gsp,u.ice,u.shd,u.rsm,u.gwm,u.root.rg,u.root.dk].forEach(o=>{if(o&&o.parent)o.parent.remove(o)});   /* u.gwm=ジジの回転エフェクト(半径3.33マスの透明な板)。これが残ると大きさの計算に入って、ジジだけ極端に小さくなる */try{unf(u);setOp(u,1)}catch(e){}u.root.visible=true;rsn.add(u.root)});
 RS.L=[0,1].map(t=>U.filter(u=>u.team==t&&!u.sow).reverse());   /* 表示順はカットインと同じ（自分が一番右） */
 RS.st=[0,1].map(t=>w<0?'draw':w==t?'win':'lose');
 RS.tx=w==0?.6:w==1?.4:.5;RS.sx=.5;
 /* MVP（勝った側の最高スコア）/ 与ダメージNo.1 / 回復量No.1 */
 let mvp=null,dmx=null,hlx=null,best=-1e9;
 U.forEach(u=>{const s=u.stt;if(s.dm>0&&(!dmx||s.dm>dmx.stt.dm))dmx=u;if(s.hl>0&&(!hlx||s.hl>hlx.stt.hl))hlx=u;
  if(w>=0&&u.team==w){const sc=s.k*3000+s.dm+s.hl*.6-s.d*1500;if(sc>best){best=sc;mvp=u}}});
 /* ネームプレート */
 const P=$('#rp');P.innerHTML='';RS.P=[[],[]];
 RS.L.forEach((a,t)=>a.forEach((u,j)=>{const s=u.stt,el=document.createElement('div'),tags=[u===dmx?'与ダメージNo.1':'',u===hlx?'回復量No.1':''].filter(Boolean);
  el.className='rp'+((u.isP||u.dmine)?' me':'');el.style.setProperty('--d',(.25+(t?.35:0)+j*.1)+'s');
  el.innerHTML=(u===mvp?'<div class="rpm tx">MVP</div>':'')+
   `<div class="rpb"><div class="rpn tx"${u.ncol?` style="color:${u.ncol}"`:''}>${String(DU?u.c.n:u.pn).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')}</div><div class="rpg"><div class="rpc">${RIC.gun}<b class="tx">${s.k}</b></div><div class="rpc">${RIC.skull}<b class="tx">${s.d}</b></div></div><div class="rpc rpd">${RIC.dmg}<b class="tx">${Math.round(s.dm)}</b></div></div>`+
   (tags.length?`<div class="rpt tx">${tags.join('<br>')}</div>`:'');
  P.append(el);RS.P[t][j]=el}));
 /* タイトル・トロフィー */
 $('#et').textContent=w==0?'勝利！':w==1?'敗北':'引き分け';
 try{const t=trophyResult(w);$('#etr').innerHTML=`<i class="tri"></i> ${t.o} → ${t.n}（${t.d>=0?'+':''}${t.d}）`+(t.r1>t.r0?`<br>🎉 ランクアップ！ ランク${t.r1}`:'')}catch(e){console.error(e);$('#etr').textContent=''}
 $('#end').hidden=false;
 resLayout();
 /* BGM：勝ち=win.mp3 / 負け・引き分け=make.mp3（無ければ従来の合成音） */
 const bn=w==0?'win':'make';if(mpHas(bn))bgm(bn,.85);else snd(w==0?'win':'lose')}

/* キャラの大きさ・位置、プレートの位置、背景を画面サイズに合わせて決める */
function resLayout(){
 const W=AW,H=AH,hh=resHH,wpp=2*hh/H,CY=1.5,tx=RS.tx;
 rc.aspect=W/H;rc.updateProjectionMatrix();rc.position.set(0,CY,16);rc.lookAt(0,CY,0);
 const cw=1024,ch=Math.max(256,Math.round(cw*H/W));
 if(!RS.cv||RS.cv.height!=ch){RS.cv=document.createElement('canvas');RS.cv.width=cw;RS.cv.height=ch;if(RS.tex)RS.tex.dispose();RS.tex=new T.CanvasTexture(RS.cv);RS.tex.encoding=T.sRGBEncoding;RS.tex.minFilter=RS.tex.magFilter=T.LinearFilter;RS.tex.generateMipmaps=false;rsn.background=RS.tex}
 RS.dirty=1;
 const rg=[[.012,tx-.012],[tx+.012,.988]];   /* 左=自チーム(青) 右=相手(赤)。勝った側ほど広い */
 [0,1].forEach(t=>{
  const a=rg[t][0]*W,sl=(rg[t][1]-rg[t][0])*W/3,st=RS.st[t],pw=Math.min(sl*.94,H*.33);
  RS.L[t].forEach((u,j)=>{
   const cx=a+sl*(j+.5),r=u.root,m=u.mdl,lie=st=='lose';
   /* 勝ち/引き分け＝正面向きで立つ　負け＝横になって倒れる */
   m.rotation.set(0,lie?(j%2?.35:-.3):(t?[.4,-.05,-.5]:[.5,.05,-.4])[j],lie?(j%2?-1:1)*Math.PI/2:0);
   r.rotation.set(0,0,0);r.scale.setScalar(1);r.position.set(0,0,0);r.updateMatrixWorld(true);
   if(r.rig)GO.tick(r.rig,null,0);
   let bb=new T.Box3().setFromObject(r);const bw=Math.max(.1,bb.max.x-bb.min.x),bh=Math.max(.1,bb.max.y-bb.min.y);
   const hT=(lie?.26:st=='win'?.36:.32)*H*wpp,s=Math.min(hT/bh,sl*(lie?1.06:.95)*wpp/bw);
   r.scale.setScalar(s);r.updateMatrixWorld(true);bb=new T.Box3().setFromObject(r);
   u.rb={s,lx:(bb.min.x+bb.max.x)/2/s,ly:bb.min.y/s,x:(cx-W/2)*wpp,y:CY+(H/2-H*.6)*wpp};
   r.position.set(u.rb.x-u.rb.lx*s,u.rb.y-u.rb.ly*s,0)});
  RS.P[t].forEach((el,j)=>{el.style.left=(a+sl*(j+.5)-pw/2)+'px';el.style.top=(H*.625)+'px';el.style.width=pw+'px'})});
 resBG(RS.sx)}

/* 背景：左=青 右=赤 の斜めの境目（sx=境目の位置）。負けた側は少し暗く */
function resBG(sx){
 const cv=RS.cv,x=cv.getContext('2d'),w=cv.width,h=cv.height,xt=(sx+.04)*w,xb=(sx-.04)*w;
 let gr=x.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#3a93ff');gr.addColorStop(.6,'#1d62ea');gr.addColorStop(1,'#163fb8');x.fillStyle=gr;x.fillRect(0,0,w,h);
 gr=x.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#ee4422');gr.addColorStop(1,'#b3180f');x.fillStyle=gr;
 const poly=(pts)=>{x.beginPath();pts.forEach((p,i)=>x[i?'lineTo':'moveTo'](p[0],p[1]));x.closePath()};
 const L=[[0,0],[xt,0],[xb,h],[0,h]],Rr=[[xt,0],[w,0],[w,h],[xb,h]];
 poly(Rr);x.fill();
 /* 斜めの光の筋 */
 [L,Rr].forEach(pg=>{x.save();poly(pg);x.clip();x.fillStyle='rgba(255,255,255,.07)';[.05,.27,.46,.68,.86].forEach((c,i)=>{const o=.13*w,fw=(i%2?.045:.08)*w;poly([[c*w+o,0],[c*w+o+fw,0],[c*w-o+fw,h],[c*w-o,h]]);x.fill()});x.restore()});
 /* 負けた側を暗く */
 [0,1].forEach(t=>{if(RS.st[t]=='lose'){x.fillStyle='rgba(0,0,30,.22)';poly(t?Rr:L);x.fill()}});
 x.strokeStyle='rgba(255,255,255,.85)';x.lineWidth=h*.012;x.beginPath();x.moveTo(xt,0);x.lineTo(xb,h);x.stroke();
 RS.tex.needsUpdate=true}

/* 毎フレーム：境目スライド → キャラがポップイン → 勝った側は元気に弾む */
function resStep(dt){
 RS.t2+=dt;const t=RS.t2,k=Math.min(1,t/.5);
 if(k<1||RS.dirty){RS.sx=.5+(RS.tx-.5)*(1-Math.pow(1-k,3));resBG(RS.sx);RS.dirty=0}
 for(let tt=0;tt<2;tt++)RS.L[tt].forEach((u,j)=>{
  const r=u.root,b=u.rb,st=RS.st[tt];if(!b)return;
  const d=.2+(tt?.3:0)+j*.1,p=Math.max(0,Math.min(1,(t-d)/.4)),c1=1.70158,c3=c1+1,e=p<=0?0:1+c3*Math.pow(p-1,3)+c1*Math.pow(p-1,2),sc=b.s*Math.max(.001,e);
  r.visible=p>0;r.scale.setScalar(sc);
  const by=st=='win'&&p>=1?Math.abs(Math.sin(t*4.2+j*1.1))*.05*resHH:0;
  r.position.set(b.x-b.lx*sc,b.y-b.ly*sc+by,0);
  if(st!='lose'&&r.rig&&p>0)GO.tick(r.rig,null,dt)});
 R.render(rsn,rc)}

/* ---------- 「終了」→ ホーム（ページを再読み込みせずに世界を元に戻す） ---------- */
let W0=null;
function snapWorld(){   /* 最初のバトル開始前に、壊れる壁・ブッシュの初期状態を保存 */
 W0={g:g.map(r=>r.slice()),dm:Object.assign({},DM),ms:[],bm:BM.snap(),bs:BS.instanceMatrix.array.slice(),tr:[]};
  for(const k in DM){const o=DM[k].obj;if(o)W0.tr.push({o,p:o.position.clone(),r:o.rotation.clone(),s:o.scale.clone()})}
 for(const k in DM)(DM[k].ins||[]).forEach(([m])=>{if(!W0.ms.some(e=>e.m===m))W0.ms.push({m,a:m.instanceMatrix.array.slice()})})}
function clearField(){
 B.forEach(b=>{gs.remove(b.m);if(b.mk)gs.remove(b.mk)});B=[];
 G.forEach(q=>{gs.remove(q.m);if(q.m.children[4]&&q.m.children[4].material)q.m.children[4].material.dispose()});G=[];
 FX.forEach(f=>{gs.remove(f.m);if(f.m.material)f.m.material.dispose()});FX=[];
 ZN.forEach(q=>{gs.remove(q.m);disposeCharacterRoot(q.m)});ZN.length=0;PULLS.length=0;PRTS.length=0;NOTER.length=0;try{WARP.reset()}catch(e){}U.forEach(ncClear);MAG.length=0;GMZ.length=0;meltClear();tentClear();frogClear();rayClear();fnxClear();GMV.u.uGMN.value=0;
 BL.forEach(l=>gs.remove(l.m));BL.length=0;
 HF.forEach(h=>{gs.remove(h.s);if(h.n&&!h.k&&h.s.material.map)h.s.material.map.dispose();if(h.s.material)h.s.material.dispose()});HF.length=0;
 NV.forEach(n=>{gs.remove(n.m);disposeCharacterRoot(n.m)});NV.length=0;
 VFX.reset();SY.length=0;DY.length=0;KQ.length=0;
 if(W0){
  W0.g.forEach((r,i)=>{g[i]=r.slice()});
  for(const k in DM)delete DM[k];Object.assign(DM,W0.dm);
  W0.ms.forEach(e=>{e.m.instanceMatrix.array.set(e.a);e.m.instanceMatrix.needsUpdate=true});
  W0.tr.forEach(({o,p,r,s})=>{o.position.copy(p);o.rotation.copy(r);o.scale.copy(s);if(!o.parent)gs.add(o)});   /* 壊れる演出の傾き・沈み込みも元に戻す */
  BM.restore(W0.bm);BS.instanceMatrix.array.set(W0.bs);BS.instanceMatrix.needsUpdate=true;bush.forEach(b=>{b.f=0;b.dead=0})}
 bp.material.opacity=0;bp.visible=false;}
function resetWorld(){
 try{wxOff()}catch(e){}
 if(window.SDM)SDM.clear();
 U.forEach(u=>{if(u.root.parent)u.root.parent.remove(u.root);disposeUnit(u)});U=[];
 clearField();
 if(aim.m)gs.remove(aim.m);if(aim.f)gs.remove(aim.f);if(aim.t)gs.remove(aim.t);(aim.c||[]).forEach(c=>gs.remove(c));if(aim.e){gs.remove(aim.e.g);gs.remove(aim.e.ring)}aim={on:0};
 tleft=180;gt=4;tg=[0,0];cdv=[null,null];cdk=[12,12];shake=0;jv={x:0,z:0};hud.r=false;step.pn=0;WOS.ot=false;WOS.done=false;HZS.s=[0,0];HZS.done=false;HZS.ot=false;kfClear();koClear();hsClear()}
function leaveResult(){
 if(state!='end'||RS.ph!=1||RS.t2<1.2||RS.lf)return;RS.lf=1;   /* 表示直後の連打(攻撃ボタンの押しっぱなし等)では反応しない */
 sfx('cli',.9);bgm('menu',.6);   /* 勝ち/負けBGMを止めて、ホームのBGMだけにする */
 /* マルチ：ホームへ戻らず、同じルームのロビーへ戻る(通信が切れた時などは今まで通りホームへ) */
 const toRoom=!!(MPG.on&&!MPG.dropped&&window.MRUI&&MRUI.canReturn&&MRUI.canReturn());
 if(MPG.on){if(toRoom)MPG.toLobby();else MPG.leave()}
 try{resetWorld()}catch(e){console.error(e);location.reload();return}
 $('#end').hidden=true;$('#rp').innerHTML='';RS.ph=0;RS.lf=0;
 setPv(sel);if(toRoom){try{MRUI.returnToRoom()}catch(e){console.error(e);setView('home')}}else setView('home')}
tap($('#endb'),leaveResult);
addEventListener('resize',()=>{if(state=='end'&&RS.ph==1)resLayout()});


/* ---------- 入力 ---------- */
const jz=$('#zl'),jb=$('#joy'),jt=jb.firstChild;let jp=null,jo={x:0,y:0};
/* 浮動スティック：触った所に出現／指が外周を越えたら土台が指に追従／最大速度は小さい傾きで到達 */
const jPos=()=>{jb.style.left=(jo.x-JR)+'px';jb.style.top=(jo.y-JR)+'px';jb.style.bottom='auto'};
const jEnd=()=>{jp=null;jv={x:0,z:0};jb.classList.remove('on');jb.style.cssText='';jt.style.transform=''};
jz.onpointerdown=e=>{if(e.pointerType==='mouse')return;if(jp!=null)return;e.preventDefault();jp=e.pointerId;try{jz.setPointerCapture(jp)}catch(_){}jo=gp(e);jPos();jb.classList.add('on');jt.style.transform='';jv={x:0,z:0}};
jz.onpointermove=e=>{if(e.pointerId!=jp)return;const q=gp(e);let dx=q.x-jo.x,dy=q.y-jo.y,l=Math.hypot(dx,dy);
 if(l>JR){const k=(l-JR)/l;jo.x+=dx*k;jo.y+=dy*k;jPos();dx=q.x-jo.x;dy=q.y-jo.y;l=Math.hypot(dx,dy)}
 jt.style.transform=`translate(${dx}px,${dy}px)`;
 const m=l/JR;if(m<.12){jv={x:0,z:0};return}const f=Math.min(1,.3+(m-.12)/.28*.7);jv={x:dx/l*f,z:dy/l*f}};
jz.onpointerup=jz.onpointercancel=e=>{if(e.pointerId==jp)jEnd()};
jz.onlostpointercapture=e=>{if(e.pointerId==jp)jEnd()};
jz.oncontextmenu=e=>e.preventDefault();
const HOLD={on:0,t0:0};
const cancelR=el=>Math.max(16,el.clientWidth*.2);   /* キャンセル範囲の半径(css px)。ボタンの大きさの20%（最低16）。広げたいなら .2 を大きく */
function btn(el,sp){let id=null,o,on=0;
 el.onpointerdown=e=>{if(e.pointerType==='mouse')return;id=e.pointerId;window._btnPid=id;try{el.setPointerCapture(id)}catch(x){}o=gp(e);on=0;if(!sp&&state=='play'&&P0.alive&&P0.c.a.en){HOLD.on=1;HOLD.t0=performance.now()}};
 el.onpointermove=e=>{if(e.pointerId!=id)return;const q=gp(e),dx=q.x-o.x,dy=q.y-o.y,dd=Math.hypot(dx,dy);if(dd>16)on=1;
  /* エイム中に指を最初の位置(中心)付近まで戻したら＝キャンセル範囲：照準を消す（離しても撃たない） */
  if(on){if(dd<cancelR(el)){if(aim.sp===sp){aim.on=0;P0._spD=null}}else{aim.on=1;aim.sp=sp;aim.a=Math.atan2(dy,dx);aim.d=aimR(dd,el)}}};
 el.onpointerup=e=>{if(e.pointerId!=id)return;id=null;if(window._btnPid===e.pointerId)window._btnPid=null;aim.on=0;const hd=!sp&&HOLD.on;HOLD.on=0;if(hd&&performance.now()-HOLD.t0>=260)return;if(state!='play'||!P0.alive)return;const q=gp(e),dx=q.x-o.x,dy=q.y-o.y,dd=Math.hypot(dx,dy),s=sp?P0.c.s:P0.c.a;if(on&&dd<cancelR(el))return;   /* キャンセル範囲で離した → 攻撃も必殺技チャージ消費もしない */
  if(on)atk(P0,dd>3?Math.atan2(dy,dx):aim.a,sp,s.xshot?chrAimD(s,aimR(dd,el)):s.splitA?splitStableD(P0,dd>3?Math.atan2(dy,dx):aim.a,s,aimR(dd,el)):(s.lob||s.bin||s.tent||s.piper||s.grav||s.leap||s.bh||s.storm||s.scrappy||s.gigi||s.stake||s.fnx||s.portal||s.selfLaunch||s.cresSup||s.skSup||s.ntSup)?lobD(s,aimR(dd,el)):null);else autoShot(P0,sp)};
 el.onpointercancel=()=>{id=null;window._btnPid=null;aim.on=0;HOLD.on=0}}
btn($('#atk'),0);btn($('#sup'),1);shUiInit();
/* ---------- PC操作（キーボード＋マウス） ----------
   移動 WASD/矢印（従来通り）／マウスでエイム（着弾距離もマウス位置で調整）
   左クリック=通常攻撃（押しっぱなしで連射、長押し系は押している間発射）
   右クリック（離して発射）/Space/Shift=必殺技（マウス方向）
   J/マウス中ボタン=通常攻撃オートエイム、K=必殺技オートエイム
   E=影をマウス地点へ、Q=影を呼び戻す（影が出ているキャラのみ）
   Esc=戻る/閉じる、Enter=ホームでプレイ、F=全画面切替
   攻撃は従来の atk() を通るので、マルチの同期（発射位置・方向・着弾距離）もそのまま効く */
const PC={x:0,y:0,mouse:0,left:0,right:0,btn:0,touch:0,t0:0,gx:0,gz:0};
function pcGround(){ /* マウス位置→地面(y=0)のワールド座標 */
 const v=new T.Vector3(PC.x/AW*2-1,-(PC.y/AH)*2+1,.5).unproject(cam),d=v.sub(cam.position);
 if(Math.abs(d.y)<1e-6)return null;const t=-cam.position.y/d.y;if(t<0)return null;
 return{x:cam.position.x+d.x*t,z:cam.position.z+d.z*t}}
function pcAimUpd(force){
 if(!force&&(!PC.mouse||PC.touch||PC.btn||jp!=null||state!='play'||!P0||!P0.alive)){if(PC.mouse&&!PC.touch&&state=='play')aim.on=0;return}
 if(state!='play'||!P0||!P0.alive)return
 const g=pcGround();if(!g)return;PC.gx=g.x;PC.gz=g.z;
 const dx=g.x-P0.x,dz=g.z-P0.z,D=Math.hypot(dx,dz),sp=PC.right?1:0,s=sp?P0.c.s:atkSpec(P0),rng=s.rng||8;
 aim.on=1;aim.sp=sp;if(D>.15)aim.a=Math.atan2(dz,dx);else if(!isFinite(aim.a))aim.a=P0.dir;
 /* 着弾距離→引き量0〜1（表示・発射の両方で同じ換算を使う） */
 aim.d=!sp&&s.xshot?Math.max(0,Math.min(1,(D-2.4)/Math.max(.1,rng-2.4)))
  :s.splitA?Math.max(0,Math.min(1,(D-s.smin)/Math.max(.1,(rng-s.fr)-s.smin)))
  :Math.max(0,Math.min(1,(D-1)/Math.max(1,rng-1)))}
function pcFire(sp){
 if(state!='play'||!P0||!P0.alive)return;PC.mouse=1;PC.touch=0;pcAimUpd(1);
 if(!aim.on){aim.on=1;aim.sp=sp;if(!isFinite(aim.a))aim.a=P0.dir;if(!isFinite(aim.d))aim.d=1}
 const s=sp?P0.c.s:P0.c.a;
 atk(P0,aim.a,sp,s.xshot?chrAimD(s,aim.d):s.splitA?splitStableD(P0,aim.a,s,aim.d)
  :(s.lob||s.bin||s.tent||s.piper||s.grav||s.leap||s.bh||s.storm||s.scrappy||s.gigi||s.stake||s.fnx||s.portal||s.selfLaunch||s.cresSup||s.skSup||s.ntSup)?lobD(s,aim.d):null)}
function pcUpd(){ /* ループから毎フレーム: カメラ/自キャラが動いてもエイムがマウス位置に追従し、左押しっぱなしで連射する */
 if(!PC.mouse||PC.touch)return;pcAimUpd();
 if(PC.left&&state=='play'&&P0&&P0.alive&&!P0.c.a.en)pcFire(0)}
const pcUiTarget=e=>e.target&&e.target.closest&&e.target.closest('#shc,button,input,select,textarea,#st,#mp,#dp,#pn');
/* タップ直後にブラウザが出す疑似マウスイベントを無視(開始時に右下へエイムが出るバグの対策) */
let lastTouch=-1e9;['pointerdown','pointerup','pointercancel'].forEach(t=>addEventListener(t,e=>{if(e.pointerType!=='mouse'){lastTouch=performance.now();PC.touch=1}},true));
const emuMouse=()=>performance.now()-lastTouch<1000;
addEventListener('mousemove',e=>{if(emuMouse())return;const q=gp(e);PC.x=q.x;PC.y=q.y;PC.mouse=1;PC.touch=0});
addEventListener('mousedown',e=>{
 if(emuMouse())return;
 const q=gp(e);PC.x=q.x;PC.y=q.y;PC.mouse=1;PC.touch=0;
 if(state!='play'||pcUiTarget(e))return;
 if(e.button===0){PC.left=1;PC.t0=performance.now();
  if(P0&&P0.alive&&P0.c.a.en){PC.mouse=1;PC.touch=0;pcAimUpd(1);HOLD.on=1;HOLD.t0=PC.t0}else pcFire(0)}
 else if(e.button===2){PC.right=1;pcAimUpd()}
 else if(e.button===1){e.preventDefault();if(P0&&P0.alive)autoShot(P0,0)}});
addEventListener('mouseup',e=>{
 if(e.button===0){const was=PC.left;PC.left=0;
  if(was&&HOLD.on){HOLD.on=0;if(performance.now()-PC.t0<260&&state=='play'&&P0&&P0.alive)pcFire(0)}}
 else if(e.button===2){const was=PC.right;PC.right=0;if(was&&state=='play')pcFire(1)}});
addEventListener('contextmenu',e=>{if(state=='play')e.preventDefault()});
addEventListener('pointerdown',e=>{
 if(e.pointerType==='touch'){PC.touch=1;PC.left=PC.right=0;if(HOLD.on&&!(e.target&&e.target.closest&&e.target.closest('#atk')))HOLD.on=0}
 if(e.target&&e.target.closest&&e.target.closest(e.pointerType==='mouse'?'#shc':'#atk,#sup,#shc'))PC.btn=1});
addEventListener('pointerup',e=>{PC.btn=0;if(window._btnPid!=null&&e.pointerId===window._btnPid){window._btnPid=null;aim.on=0;HOLD.on=0}});addEventListener('pointercancel',e=>{PC.btn=0;PC.left=PC.right=0;if(window._btnPid!=null&&e.pointerId===window._btnPid){window._btnPid=null;aim.on=0;HOLD.on=0}});
addEventListener('blur',()=>{PC.left=PC.right=0;HOLD.on=0;for(const k in kb)kb[k]=0});
function pcEsc(){
 const vis=id=>{const el=$(id);return el&&!el.hidden};
 if(vis('#st')){$('#stx').click();return}
 if(vis('#mp')){$('#mp').hidden=true;return}
 if(vis('#dp')){$('#dx').click();return}
 if(vis('#pn')){$('#pnx').click();return}
 for(const id of['#clb','#dtb','#msb','#pfb','#mrb']){const el=$(id);if(el&&el.offsetParent!==null){el.click();return}}}
addEventListener('keydown',e=>{
 const k=e.key.toLowerCase();kb[k]=1;
 const typing=e.target&&(e.target.tagName=='INPUT'||e.target.tagName=='TEXTAREA');
 if(typing)return;
 if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault();
 if(e.repeat)return;
 if(k=='escape'){pcEsc();return}
 if(k=='f'&&IS_PC){try{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()}catch(x){}return}
 if(k=='enter'&&state=='home'&&$('#st').hidden){const hp=$('#hp');if(hp)hp.click();return}
 if(state!='play'||!P0||!P0.alive)return;
 if(k=='j')autoShot(P0,0);
 else if(k=='k')autoShot(P0,1);
 else if(k==' '||k=='shift'){if(PC.mouse&&!PC.touch)pcFire(1);else autoShot(P0,1)}
 else if((k=='e'||k=='q')&&P0.c.s.shsum&&shList(P0).length){
  if(k=='q')shGo(P0,null);else{pcAimUpd();const t=leapEnd(P0,aim.a,Math.max(1,Math.min(12,Math.hypot(PC.gx-P0.x,PC.gz-P0.z))));shGo(P0,t.x,t.z)}}});
addEventListener('keyup',e=>kb[e.key.toLowerCase()]=0);

/* ---------- ループ ---------- */
let last=performance.now(),loopT=0;const cameraTarget=new T.Vector3();
function kick(){if(loopT){clearTimeout(loopT);loopT=0;requestAnimationFrame(loop)}}
function loop(n){
 if(GF.p&&GF.w<=0){   /* 裏で待機中：描画せず、GPUメモリを空け、ループも間引く(手前に出る時は kick() ですぐ再開) */
  if(!RZ.small){RZ.small=1;try{R.setSize(1,1,false)}catch(e){}}
  loopT=setTimeout(()=>{loopT=0;requestAnimationFrame(loop)},150);return}
 requestAnimationFrame(loop);
 const raw=n-last,dt=Math.min(.05,raw/1e3);last=n;PERF.f+=(Math.min(raw,250)-PERF.f)*.08;if(GF.p)GF.w--;
 if(GLS.lost&&!MPG.on&&n-GLS.t<8000)return;   /* 描画が取り上げられている間は進めない(ソロのみ。8秒たっても戻らなければ続行) */
 /* ★追加：iPhone以外でも、重い時は自動で描画の細かさを下げ(AUQ)、軽ければ戻す。さらに影の更新を間引く(SHT) */
 if(state=='play'&&!GF.p){
  if(!IS_IOS){GOV.e+=(Math.min(raw,250)-GOV.e)*.06;const now=performance.now();
   if(GOV.e>(IS_PC?26:30)){AUQ.up=0;AUQ.dn+=raw;if(AUQ.dn>(IS_PC?450:900)&&AUQ.i<AUQ.lv.length-1){AUQ.dn=0;AUQ.i++;AUQ.k=AUQ.lv[AUQ.i];if(now-AUQ.lu<20000)AUQ.blk=1;AUQ.ld=now;GOV.e=16;try{applyRes(true)}catch(e){}}}   /* 軽量化：約33fps未満が0.9秒続いたら1段階下げる(以前は26fps未満2.5秒で、重い状態が長く続いていた) */
   else{AUQ.dn=0;if(AUQ.i>0&&!AUQ.blk&&GOV.e<19){AUQ.up+=raw;if(AUQ.up>12000){AUQ.up=0;AUQ.i--;AUQ.k=AUQ.lv[AUQ.i];AUQ.lu=now;GOV.e=16;try{applyRes(true)}catch(e){}}}else AUQ.up=0}}   /* 約52fps以上が12秒続いたら1段階戻す(戻した直後にまた重くなったら、以後は戻さない) */
  SHT.on=IS_PC?1:(SHT.on?(GOV.e>17.5?1:0):(GOV.e>19.5?1:0))}   /* 軽量化：PCは影を常時1フレームおき更新(影マップ描画が半分。キャラの影が1フレーム遅れるだけで見た目はほぼ同じ)。スマホは約51fps未満で間引き開始、約57fps以上で元に戻す */
 else{SHT.on=0;if(!IS_IOS)GOV.e=16}
 if(IS_IOS&&state=='play'&&!GF.p){   /* iPhone：重い状態(約18fps未満)が3秒続いたら、解像度を1段階ずつ自動で下げる(影・AAは作り直しが要るので触らない) */
  GOV.e+=(Math.min(raw,250)-GOV.e)*.06;if(GOV.e>55){GOV.t+=raw;if(GOV.t>3000){GOV.t=0;GOV.e=16;const r=GCFG.get('res');if(r>0){GCFG.set('res',r-1);try{applyRes()}catch(e){}}}}else GOV.t=0}
 if(state!='play'&&typeof WX!=='undefined'&&WX.on)wxOff();   /* 試合外の全画面で天気チップ・演出を消す(途中退出・ホーム戻り含む) */
 if(state=='list'||state=='room'||state=='maps'||state=='profile')return;
 if(state=='select'||state=='home'){hT+=dt*.8;pv.rotation.y=Math.sin(hT)*.4;if(pv.rig)GO.tick(pv.rig,null,dt);FXR(ps,pc);DIAG.frame(ps);return}
 if(state=='end'){RS.t+=dt;if(RS.ph==0&&RS.t>=1)resShow();if(RS.ph==1){resStep(dt);return}}
 if(state=='intro')introStep(dt);if(state=='play'){pcUpd();const _t=performance.now();step(dt);bushUpd(dt);if(WARP.on)try{WARP.upd(dt)}catch(e){console.error(e)}PERF.s+=(performance.now()-_t-PERF.s)*.08}if(MPG.on){try{MPG.tick(dt)}catch(e){console.error(e)}}stageFx(dt);
 const p=P0,sp=SD?SDM.spec():null,cp=sp||(KO&&!p.alive?(U.find(u=>u.team==p.team&&u.alive)||p):p);shake=Math.max(0,shake-dt);
 /* ノックアウト：注視点(cx,cz)は自キャラに追従するが、マップ端で止まる(本家と同じ)。横幅が足りる画面ではx固定 */
 const it=state=='intro',kh=KCAM.d*Math.sin(KCAM.pt),kz=KCAM.d*Math.cos(KCAM.pt),
  kp=Math.max(0,W/2+KCAM.mg-cam.aspect*Math.tan(cam.fov*Math.PI/360)*KCAM.d),
  cx=KV?W/2+Math.max(-kp,Math.min(kp,cp.x-W/2)):10.5+(p.x-10.5)*.35,
  cz=it?IN.cz:KV?Math.min(H-KCAM.zm,Math.max(KCAM.zm,cp.z)):Math.min(H-6.5,Math.max(6.5,p.z)),
  ch=KV?kh:15*CD,co=KV?kz:7*CD,cl=KV?kz:7*CD+1;
 if((loop.cn=(loop.cn||0)+1)%6===1)cullUpd(cz);   /* 軽量化：画面外の帯の表示切替(6フレームに1回で十分) */
 if(it)cam.position.set(cx,ch,cz+co);else cam.position.lerp(cameraTarget.set(cx+(Math.random()-.5)*shake,ch,cz+co+(Math.random()-.5)*shake),Math.min(1,dt*8));cam.lookAt(cam.position.x,0,cam.position.z-cl);
 {const lx=KV?cx:it?cx:p.x,lz=KV?cz:it?cz+1:p.z;dl.position.set(lx+6,18,lz+8);dl.target.position.set(lx,0,lz)}
 const am=aim.m,s0=aim.sp?p.c.s:atkSpec(p);let cs=[],ln=0,ad=0,ow=0;
 if(aim.on&&p.alive){const A=aim.a;
  if(aim.sp&&s0.ntSup){const D=Math.max(1.6,Math.min(s0.rng,lobD(s0,aim.d))),t=chrFree(p.x+Math.cos(A)*D,p.z+Math.sin(A)*D);cs=[[t.x,t.z,s0.r,0xd8d8e0]];ln=1;ad=Math.hypot(t.x-p.x,t.z-p.z);ow=.3}   /* シオンレムゥ必殺: 他のキャラと同じ白グレーの線+設置円だけ(縦リングのプレビューは出さない)。通常攻撃も汎用の白グレー帯のみで、跳ね返り先は表示しない */
  else if(!aim.sp&&s0.xshot){cs=[]}   /* クロノア：∞カーブ表示はchrAimUpdが到達点まで描く(直線エイムは出さない) */
  else if(aim.sp&&s0.rew){cs=p.rw?[[p.rw.x,p.rw.z,.95,0xffd84a]]:[[p.x,p.z,.95,0x37c8ff]]}   /* クロノア：設置中はエリア、未設置は足元(置く場所) */
  /* ジゴネビュラ：長細い白い帯＝まっすぐ飛ぶ弾(シャドーストライク)の射程(いつも最大射程ぶん)。丸＝投げる弾(スターボム)の着地点で、エイムの引き量で手前〜最大射程に動く */
  else if(s0.bin){const D=lobD(s0,aim.d);cs=lobPts(p,A,D,s0).map(q=>[q.x,q.z,s0.aoe+.4,0xffffff]);ln=1;ad=s0.rng;ow=.6}
  else if(s0.lob||s0.bin){const D=lobD(s0,aim.d);cs=lobPts(p,A,D,s0).map(q=>[q.x,q.z,s0.gm||s0.melt?s0.r:s0.aoe+.4,s0.frog?mtHex(0x7ad8ff,VFX.skH(p)):s0.evoSup?0xff5a9e:s0.can||s0.melt?0x4ad0ff:s0.gm?0x4a9cff:undefined]);ln=1;ad=D}
  else if(!aim.sp&&s0.tent){const D=lobD(s0,aim.d),t=fpt(p.x,p.z,A,D);cs=[[t.x,t.z,s0.r,0xeafffb]];ln=1;ad=Math.hypot(t.x-p.x,t.z-p.z);ow=s0.lw||0}   /* サイクス：太い白線の先に、触手が生える場所の円 */
  else if(!aim.sp&&s0.gspin)cs=[[p.x,p.z,s0.rng,mtHex(0x7ad8ff,VFX.skH(p))]];   /* ジジ：回転する範囲の円(線は出さない) */
  else if(aim.sp&&s0.gigi&&!p.gg){const D=lobD(s0,aim.d),t=fpt(p.x,p.z,A,D);cs=[[t.x,t.z,s0.r,0x7ad8ff]];ln=1;ad=Math.hypot(t.x-p.x,t.z-p.z)}   /* ジジ：出現するエリアの円(戻る時は照準なし) */
  else if(aim.sp&&s0.storm){const D=lobD(s0,aim.d),t=fpt(p.x,p.z,A,D);cs=[[t.x,t.z,s0.r,0x9a8cff]];ln=1;ad=Math.hypot(t.x-p.x,t.z-p.z)}   /* スナネム：着地点に砂嵐の範囲の円 */
  else if(aim.sp&&s0.fnx){const D=lobD(s0,aim.d),t=fpt(p.x,p.z,A,D);cs=[[t.x,t.z,s0.r,0xffd84a]];ln=1;ad=Math.hypot(t.x-p.x,t.z-p.z)}   /* フィンクス：時間のフィールドの円(黄色) */
  else if(aim.sp&&s0.stake){const D=lobD(s0,aim.d),t=fpt(p.x,p.z,A,D);cs=[[t.x,t.z,s0.er,0x7ad8ff]];ln=1;ad=Math.hypot(t.x-p.x,t.z-p.z)}   /* サンダーフロッグ：杭を置く場所(円＝爆発の範囲) */
  else if(aim.sp&&s0.scrappy){const D=lobD(s0,aim.d),t=fpt(p.x,p.z,A,D);cs=[[t.x,t.z,s0.r,0xffc040]];ln=1;ad=Math.hypot(t.x-p.x,t.z-p.z)}   /* ジェシー：タレットを置く場所に円 */
else if(aim.sp&&s0.bh){const D=lobD(s0,aim.d),t=fpt(p.x,p.z,A,D);cs=[[t.x,t.z,s0.r,0xffe08a]];ln=1;ad=Math.hypot(t.x-p.x,t.z-p.z)}   /* タラ：着地点に引き寄せ範囲の円 */
  else if(aim.sp&&s0.grav){const D=lobD(s0,aim.d),t=gravEnd(p,A,D);cs=[[t.x,t.z,s0.r,0x4a8cff]];ln=1;ad=Math.hypot(t.x-p.x,t.z-p.z)}
  else if(aim.sp&&s0.leap){const t=leapEnd(p,A,lobD(s0,aim.d));cs=[[t.x,t.z,s0.r,undefined]];ln=1;ad=Math.hypot(t.x-p.x,t.z-p.z)}
  else if(aim.sp&&s0.zone){const t=tgt(p,A,s0.rng);cs=[[t.x,t.z,s0.r]];ln=1}
  else if(aim.sp&&s0.piper){const D=lobD(s0,aim.d),t=fpt(p.x,p.z,A,D);ln=1;ad=D;cs=[[1.1,0],[-1.1,0],[0,1.1],[0,-1.1]].map(o=>[p.x+o[0],p.z+o[1],s0.aoe+.4]);cs.push([t.x,t.z,.8,0x7ad8ff])}
  else if(aim.sp&&s0.oil){let L=-1;for(let i=0;i<s0.oil;i++){const d=s0.st+i*s0.sp;if(hit(p.x+Math.cos(A)*d,p.z+Math.sin(A)*d,.3))break;L=d}
   cs=L<0?[[p.x,p.z,s0.r,0x4a9cff]]:[[p.x+Math.cos(A)*L,p.z+Math.sin(A)*L,s0.r,0x4a9cff]];ln=1;ad=(L<0?0:L)+s0.r;ow=s0.r*2}
  else if(aim.sp&&s0.mine)cs=[...Array(s0.mine).keys()].map(i=>{const m=fpt(p.x,p.z,A+(i-(s0.mine-1)/2)*.6,s0.rng*(i==1?.55:.9));return[m.x,m.z,s0.aoe]});
  else if(aim.sp&&s0.swap){const e=swpTarget(p,s0);cs=e?[[e.x,e.z,.95,0xb46bff]]:[[p.x,p.z,.95,0x8a8a9a]]}
  else if(aim.sp&&s0.portal){const D=lobD(s0,aim.d),t=chrFree(Math.max(.6,Math.min(W-.6,p.x+Math.cos(A)*D)),Math.max(.6,Math.min(H-.6,p.z+Math.sin(A)*D)));cs=[[t.x,t.z,s0.r,0x37c8ff],[p.x,p.z,s0.r,0x37c8ff]];ln=1;ad=Math.hypot(t.x-p.x,t.z-p.z)}
  else if(aim.sp&&s0.selfLaunch){const D=lobD(s0,aim.d),t=cnEnd(p,A,D);cs=[[t.x,t.z,s0.r,0xffb35a]];ln=1;ad=Math.hypot(t.x-p.x,t.z-p.z);VFX.trajFx(p,A,ad,s0,dt)}
  else if(aim.sp&&s0.cresSup){const e=cresEnd(p,A,lobD(s0,aim.d));cs=[[e.x,e.z,(p.orbN||0)>0?s0.br:s0.w/2,0x0fb5a8]];ln=1;ad=e.d;ow=s0.w}   /* セレーネ：ダッシュの通り道(幅=当たる幅)と、着いた所で広がる刃の輪。壁の手前で止まる所まで */
  else if(aim.sp&&s0.nova)cs=[[p.x,p.z,s0.r,s0.h?0x6dff7a:0x7ad8ff]]
  else if(s0.quakeA||s0.quakeSup){ln=1;ow=s0.w;ad=quakeDist(p,A,s0.rng);cs=[[p.x+Math.cos(A)*ad,p.z+Math.sin(A)*ad,s0.w/2,0x6e2f08]]}   /* ドドン：地震波の幅と、壁で止まる所までの長さ */
  else if(s0.splitA){const D=splitStableD(p,A,s0,aim.d);cs=[[p.x+Math.cos(A)*D,p.z+Math.sin(A)*D,.55,0xffd84a]];ln=1;ad=D}   /* フラクタ：分裂する場所(円)と、そこから開く扇(aim.f) */
  else if(aim.sp&&s0.skSup){const D=lobD(s0,aim.d),t=leapEnd(p,A,D);cs=[[t.x,t.z,s0.r,0x4a9ae8],[p.x,p.z,s0.cr||1.9,0x9ad8ff]];ln=1;ad=Math.hypot(t.x-p.x,t.z-p.z);ow=(s0.cr||1.9)*2;VFX.trajFx(p,A,ad,s0,dt)}   /* さやか: 着地円+巻き込み幅の帯+軌道ドット(実際の着地点と一致) */
  else if(aim.sp&&s0.phase)cs=[[p.x,p.z,1.6,0xa89aff]];   /* スペクタ：自分の周りの円だけ(向きは関係ない) */
  else if(aim.sp&&s0.windSup)cs=[[p.x,p.z,2,0x3ae88a]]}   /* ツムジ：味方全体が対象。自分の周りの円だけ */
 try{frAimUpd(p,(aim.on&&p.alive&&!aim.sp&&s0.frog&&cs[0])?cs[0]:null)}catch(e){console.error(e)}try{rayAimUpd(p,s0,!!(aim.on&&p.alive),aim.sp,aim.a)}catch(e){console.error(e)}try{fnxAimUpd(p,s0,!!(aim.on&&p.alive),aim.sp,aim.a)}catch(e){console.error(e)}try{chrAimUpd(p,!!(aim.on&&p.alive&&!aim.sp&&s0.xshot),aim.a,s0,chrAimD(s0,aim.d))}catch(e){console.error(e)} (aim.c||[]).forEach((g,i)=>{const c=cs[i];g.visible=!!c;if(c){g.position.x=c[0];g.position.z=c[1];g.scale.set(c[2],1,c[2]);g.children[0].material.color.setHex(c[3]||0xff5a4a)}});
 const TK=!aim.sp&&p.tf&&p.c.tf?p.c.tf:null,fan=!!(aim.on&&p.alive&&((TK||s0.fan)&&!ln||s0.splitA&&cs[0]));const dpo=!!(aim.t&&aim.on&&p.alive&&!aim.sp&&s0.orb);if(aim.t){aim.t.visible=dpo;if(dpo){if(aim.t.userData.k!==s0){aim.t.userData.k=s0;aim.t.geometry.dispose();aim.t.geometry=dropGeo(s0.rng,(s0.or1||1.3)+.2)}aim.t.position.set(p.x,.06,p.z);aim.t.rotation.y=Math.PI/2-aim.a}}const CV=coneOn(p,s0,ln,TK);if(CV&&!aim.e)aim.e=mkConeAim();if(aim.e)coneUpd(aim.e,CV,p,s0,!!aim.sp);am.visible=!fan&&!TK&&!dpo&&!CV&&!s0.xshot&&!!(aim.on&&p.alive&&(ln||(!s0.na&&!cs.length)));
 if(aim.f){aim.f.visible=fan;if(fan){aim.f.material.color.setHex(s0.evo===1?0xff8ac0:s0.splitA?0xffd84a:0xffffff);const sp0=TK?TK.arc*Math.PI/180:s0.spr,rg0=TK?TK.reach:s0.splitA?s0.fr:s0.rng;if(aim.f.userData.k!=sp0){aim.f.userData.k=sp0;aim.f.geometry=fanGeo(sp0)}aim.f.position.set(s0.splitA?cs[0][0]:p.x,.06,s0.splitA?cs[0][1]:p.z);aim.f.rotation.y=Math.PI/2-aim.a;const _fd=s0.splitA||s0.gh?rg0:quakeDist(p,aim.a,rg0);aim.f.scale.set(_fd,1,_fd)}}
 if(am.visible){const s=s0;am.material.color.setHex(s0.evo!=null?[0x7ae65a,0xff5a9e,0xffc84a][s0.evo]:s0.cres||s0.cresSup?0x0fb5a8:s0.cannon||s0.selfLaunch?0xffb35a:s0.quakeA||s0.quakeSup?0x7a3410:s0.claw||s0.phase?0xa89aff:s0.magA||s0.magSup?0x4a6aff:s0.windA||s0.windSup?0x3ae88a:s0.splitA?0xffd84a:s0.wx?(s0.wxst==='rain'?0x5a7aa8:s0.wxst==='cloudy'?0xb88a3a:0xf07d00):s0.wxSup?0xf07d00:s0.saya||s0.skSup?0x4a9ae8:s0.tent||s0.bin?0xffffff:s0.fnx?0xffd84a:s0.ntSup?0xd8d8e0:ow?0x4a9cff:s0.cocoon||s0.bats||s0.wave?0xffd23f:0xffffff);am.material.opacity=(s0.quakeA||s0.quakeSup||s0.wx||s0.wxSup||s0.saya)?.55:.35;am.position.x=p.x;am.position.z=p.z;am.rotation.y=Math.PI/2-aim.a;if(ln)am.scale.set(ow||.08,1,ad||Math.hypot(cs[0][0]-p.x,cs[0][1]-p.z));else am.scale.set(s.wx?s.aw:s.wxSup?1.25:s.tf||s.roll||s.mdash||s.bats||s.wall||s.wave||s.cresSup?s.w:(s.yoyo||s.cocoon)?s.hr*2:s.evo===2?1.05:s.saya?(s.hr||.32)*2:s.cannon?.75:s.n>1?Math.min(s.rng*(s.spr||.5),4):s.pierce?.7:.5,1,s.rng)}
 try{if(SHW){if(SHT.on){R.shadowMap.autoUpdate=false;SHT.f^=1;if(SHT.f)R.shadowMap.needsUpdate=true}else if(!R.shadowMap.autoUpdate){R.shadowMap.autoUpdate=true;R.shadowMap.needsUpdate=true}}
  const _r=performance.now();FXR(gs,cam);PERF.r+=(performance.now()-_r-PERF.r)*.08;if(raw>PERF.w)PERF.w=raw;if(raw>50)PERF.sp++;DIAG.frame(gs)}catch(e){DIAG.err('render',e)}}
requestAnimationFrame(loop);

/* マップ選択・ホームのイベント枠(i)は mapselect.js */
