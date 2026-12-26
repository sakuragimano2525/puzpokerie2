/* =====================================================================
   vfx.js : 高グラフィックス エフェクトエンジン
   - インスタンシング描画のパーティクル(加算/通常の2レイヤー)で 1〜2 draw call
   - 光球・ブルーム風グロー・ストリーク・稲妻・地面衝撃波・焼け跡・爆発ライト
   - script.js から VFX.xxx() を呼ぶだけ（three.js r128 / 画像素材なし・全部プログラム生成）
   ===================================================================== */
const VFX=(()=>{
const T=THREE,rnd=Math.random,PI=Math.PI,TAU=PI*2;
let gs=null,cam=null,light=null,lt=0,fr=0;
const lowEnd=(navigator.hardwareConcurrency||8)<=4||(window.matchMedia&&matchMedia('(pointer:fine) and (hover:hover)').matches&&(navigator.hardwareConcurrency||8)<=8)||Math.min(devicePixelRatio||1,2)>=3;   /* PCの8スレッド以下(内蔵GPU級が多い)は粒子を6割に */
const Q=lowEnd?.6:1,N=k=>Math.max(1,Math.round(k*Q));
const R=(a,b)=>a+rnd()*(b-a),H=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255];
const FLAME_W=.5;   /* ユニバードの炎の基準幅。攻撃範囲(エイム表示)の幅と同じ。炎の太さを変えたいときはこの数字だけ */

/* ---------- テクスチャアトラス(4x4, 各128px。白+アルファのみ) ----------
   座標は従来どおり64空間で書き、2倍に拡大して描く(輪郭・細部がシャープになる)。
   アルファの総量は従来と同等以下に抑え、明るい地面で白飛びしないようにする。
   芯は明るく、縁はシェーダ側で彩度を上げて輪郭を出す(FS参照)。 */
const TILE={glow:0,flare:1,smoke:2,ring:3,flame:4,shard:5,snow:6,streak:7,dot:8,cres:9,cross:10,star:11,hex:12,rays:13,blot:14,crack:15};
const CT={p0:0,p1:1,p2:2,bhc:3,ypl:4,spk:5,bhr:6,ybl:7,blob:13};   /* カラー素材アトラス(catlas)のタイル番号 */
function atlas(){const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');
 const tl=(i,f)=>{x.save();x.translate(i%4*128,Math.floor(i/4)*128);x.scale(2,2);x.beginPath();x.rect(0,0,64,64);x.clip();f();x.restore()};
 const rg=(r,st)=>{const g=x.createRadialGradient(32,32,0,32,32,r);st.forEach(s=>g.addColorStop(s[0],`rgba(255,255,255,${s[1]})`));return g};
 const poly=ps=>{x.beginPath();ps.forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]));x.closePath()};
 /* 0 glow: 締まった芯 + 中間の肩 + うすい外側ハロー(単調な円グラデにしない) */
 tl(0,()=>{x.fillStyle=rg(32,[[0,1],[.12,.82],[.3,.34],[.55,.13],[.8,.035],[1,0]]);x.fillRect(0,0,64,64);
  x.fillStyle=rg(13,[[0,.95],[.55,.5],[1,0]]);x.fillRect(0,0,64,64)});
 /* 1 flare: 先細りの回折スパイク(縦横+斜めの短いもの)+ 芯 */
 tl(1,()=>{x.fillStyle=rg(26,[[0,1],[.14,.85],[.4,.28],[1,0]]);x.fillRect(0,0,64,64);
  const spike=(a,L,w,al)=>{x.save();x.translate(32,32);x.rotate(a);const g=x.createLinearGradient(-L,0,L,0);
   g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.5,`rgba(255,255,255,${al})`);g.addColorStop(1,'rgba(255,255,255,0)');
   x.fillStyle=g;poly([[-L,0],[-L*.25,-w],[L*.25,-w],[L,0],[L*.25,w],[-L*.25,w]]);x.fill();x.restore()};
  spike(0,31,2.1,.95);spike(PI/2,31,2.1,.95);spike(PI/4,17,1.1,.4);spike(-PI/4,17,1.1,.4)});
 /* 2 smoke: 大小の塊 + うねる筋(平らな円の重なり感を消す) */
 tl(2,()=>{for(let i=0;i<16;i++){const a=rnd()*TAU,d=Math.sqrt(rnd())*15,cx=32+Math.cos(a)*d,cy=32+Math.sin(a)*d,r=7+rnd()*13,g=x.createRadialGradient(cx,cy,0,cx,cy,r);g.addColorStop(0,`rgba(255,255,255,${.2+rnd()*.16})`);g.addColorStop(.65,'rgba(255,255,255,.1)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64)}
  x.strokeStyle='rgba(255,255,255,.13)';x.lineCap='round';for(let i=0;i<5;i++){x.lineWidth=2+rnd()*3;x.beginPath();const y0=16+rnd()*32;x.moveTo(10+rnd()*8,y0);x.bezierCurveTo(24,y0+R(-9,9),40,y0+R(-9,9),50+rnd()*6,y0+R(-6,6));x.stroke()}
  x.globalCompositeOperation='destination-in';x.fillStyle=rg(31,[[0,1],[.72,.9],[1,0]]);x.fillRect(0,0,64,64)});
 /* 3 ring: 主輪(鋭いピーク)+ 内側の細い副輪 + 外側のうすいにじみ = 衝撃波の二重縁 */
 tl(3,()=>{x.fillStyle=rg(31.5,[[0,0],[.5,0],[.6,.1],[.68,.34],[.74,.16],[.8,.95],[.87,.55],[.94,.14],[1,0]]);x.fillRect(0,0,64,64)});
 /* 4 flame: しずく形の本体 + 明るい芯 + 左右の小さな舌 */
 tl(4,()=>{x.translate(32,40);
  const drop=(sx,sy,ox,oy,al)=>{x.save();x.translate(ox,oy);x.scale(sx,sy);const g=x.createRadialGradient(0,4,0,0,-4,30);
   g.addColorStop(0,`rgba(255,255,255,${al})`);g.addColorStop(.5,`rgba(255,255,255,${al*.55})`);g.addColorStop(1,'rgba(255,255,255,0)');
   x.fillStyle=g;x.beginPath();x.moveTo(0,-34);x.bezierCurveTo(13,-14,16,2,11,14);x.bezierCurveTo(6,24,-6,24,-11,14);x.bezierCurveTo(-16,2,-13,-14,0,-34);x.fill();x.restore()};
  drop(1,1,0,0,.92);drop(.55,.72,-8,4,.5);drop(.48,.66,8,5,.45);drop(.42,.6,0,7,.95)});
 /* 5 shard: 4方向の結晶。面ごとに明暗(左上=明 / 右下=やや薄)で立体感 */
 tl(5,()=>{x.fillStyle=rg(30,[[0,.4],[1,0]]);x.fillRect(0,0,64,64);
  const P=[[32,2],[38.5,25.5],[62,32],[38.5,38.5],[32,62],[25.5,38.5],[2,32],[25.5,25.5]];
  x.save();x.shadowColor='#fff';x.shadowBlur=10;x.fillStyle='rgba(255,255,255,.9)';poly(P);x.fill();x.restore();
  for(let i=0;i<8;i++){const a=P[i],b=P[(i+1)%8];x.fillStyle=`rgba(255,255,255,${i%2?.34:.72})`;poly([[32,32],a,b]);x.fill()}
  x.strokeStyle='rgba(255,255,255,.95)';x.lineWidth=1.1;x.lineJoin='round';poly(P);x.stroke();
  x.fillStyle=rg(9,[[0,1],[1,0]]);x.fillRect(0,0,64,64)});
 /* 6 snow: 主枝+小枝2段+中心の六角 */
 tl(6,()=>{x.strokeStyle='#fff';x.shadowColor='#fff';x.shadowBlur=8;x.lineCap='round';
  for(let i=0;i<6;i++){x.save();x.translate(32,32);x.rotate(i*PI/3);
   x.lineWidth=2.6;x.beginPath();x.moveTo(0,-3);x.lineTo(0,-27);x.stroke();
   x.lineWidth=1.9;x.beginPath();x.moveTo(0,-13);x.lineTo(-7.5,-20.5);x.moveTo(0,-13);x.lineTo(7.5,-20.5);x.stroke();
   x.lineWidth=1.3;x.beginPath();x.moveTo(0,-20);x.lineTo(-4.5,-25.5);x.moveTo(0,-20);x.lineTo(4.5,-25.5);x.stroke();x.restore()}
  x.lineWidth=1.6;x.beginPath();for(let i=0;i<6;i++){const a=i*PI/3+PI/6;x[i?'lineTo':'moveTo'](32+Math.cos(a)*5.5,32+Math.sin(a)*5.5)}x.closePath();x.stroke()});
 /* 7 streak: 中心の細い芯線 + 柔らかい鞘。両端はなめらかに消える(向きは対称のまま) */
 {const S=128,id=x.createImageData(S,S);for(let j=0;j<S;j++)for(let i=0;i<S;i++){const u=i/(S-1),v=j/(S-1),
   ex=Math.pow(Math.sin(PI*Math.min(1,Math.max(0,u))),.62),
   core=Math.exp(-Math.pow((v-.5)*9.5,2)),sheath=Math.exp(-Math.pow((v-.5)*3.6,2));
   const p=(j*S+i)*4;id.data[p]=id.data[p+1]=id.data[p+2]=255;
   id.data[p+3]=Math.round(255*Math.min(1,ex*(core*.95+sheath*.42)))}
  x.putImageData(id,3*128,128)}
 /* 8 dot: 硬い芯 + 縁の細い輪(粒がぼやけず「玉」に見える) */
 tl(8,()=>{x.fillStyle=rg(30,[[0,1],[.42,1],[.58,.72],[.72,.3],[.82,.34],[.92,.1],[1,0]]);x.fillRect(0,0,64,64)});
 /* 9 cres: 本体 + 内側の縁のハイライト弧 */
 tl(9,()=>{x.save();x.shadowColor='#fff';x.shadowBlur=14;x.fillStyle='#fff';
  x.beginPath();x.moveTo(9,3);x.quadraticCurveTo(67,32,9,61);x.quadraticCurveTo(35,32,9,3);x.fill();x.restore();
  x.strokeStyle='rgba(255,255,255,.85)';x.lineWidth=2;x.lineCap='round';
  x.beginPath();x.moveTo(15,10);x.quadraticCurveTo(38,32,15,54);x.stroke();
  x.fillStyle='rgba(255,255,255,.5)';x.beginPath();x.moveTo(9,3);x.quadraticCurveTo(50,32,9,61);x.quadraticCurveTo(35,32,9,3);x.fill()});
 /* 10 cross: 先細りの腕 + 芯の光 */
 tl(10,()=>{x.save();x.shadowColor='#fff';x.shadowBlur=14;x.fillStyle='#fff';
  const arm=a=>{x.save();x.translate(32,32);x.rotate(a);poly([[-4.6,2],[-2.2,-24],[0,-27],[2.2,-24],[4.6,2]]);x.fill();x.restore()};
  arm(0);arm(PI/2);arm(PI);arm(-PI/2);x.restore();x.fillStyle=rg(11,[[0,1],[1,0]]);x.fillRect(0,0,64,64)});
 /* 11 star: 面の明暗(とがりごとに左=明/右=薄)+ 輪郭 */
 tl(11,()=>{const P=[];for(let i=0;i<10;i++){const r=i%2?11.5:28.5,a=-PI/2+i*PI/5;P.push([32+Math.cos(a)*r,32+Math.sin(a)*r])}
  x.save();x.shadowColor='#fff';x.shadowBlur=14;x.fillStyle='rgba(255,255,255,.88)';poly(P);x.fill();x.restore();
  for(let i=0;i<10;i+=2){x.fillStyle='rgba(255,255,255,.5)';poly([[32,32],P[i],P[(i+1)%10]]);x.fill();
   x.fillStyle='rgba(255,255,255,.14)';poly([[32,32],P[(i+9)%10],P[i]]);x.fill()}
  x.strokeStyle='rgba(255,255,255,.95)';x.lineWidth=1.2;x.lineJoin='round';poly(P);x.stroke()});
 /* 12 hex: 二重の六角 + 頂点の点 + うすい面 */
 tl(12,()=>{const hex=r=>{x.beginPath();for(let i=0;i<6;i++){const a=i*PI/3+PI/6;x[i?'lineTo':'moveTo'](32+Math.cos(a)*r,32+Math.sin(a)*r)}x.closePath()};
  x.shadowColor='#fff';x.shadowBlur=8;x.fillStyle='rgba(255,255,255,.2)';hex(26.5);x.fill();
  x.strokeStyle='#fff';x.lineWidth=2.6;x.lineJoin='round';hex(26.5);x.stroke();
  x.shadowBlur=0;x.strokeStyle='rgba(255,255,255,.55)';x.lineWidth=1.2;hex(20);x.stroke();
  x.fillStyle='#fff';for(let i=0;i<6;i++){const a=i*PI/3+PI/6;x.beginPath();x.arc(32+Math.cos(a)*26.5,32+Math.sin(a)*26.5,2,0,TAU);x.fill()}});
 /* 13 rays: 長短のある細い放射 + 中心の光 */
 tl(13,()=>{x.translate(32,32);for(let i=0;i<18;i++){x.save();x.rotate(i/18*TAU+rnd()*.16);
   const L=(i%3?15:24)+rnd()*7,w=.035+rnd()*.05,g=x.createLinearGradient(0,0,L,0);
   g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(.55,'rgba(255,255,255,.45)');g.addColorStop(1,'rgba(255,255,255,0)');
   x.fillStyle=g;poly([[1,-1],[L,-L*w],[L,L*w],[1,1]]);x.fill();x.restore()}});
 /* 14 blot: 不定形の縁 + 斑点(焼け跡・影・もや用) */
 tl(14,()=>{for(let i=0;i<34;i++){const a=rnd()*TAU,d=Math.sqrt(rnd())*21,cx=32+Math.cos(a)*d,cy=32+Math.sin(a)*d,r=3.5+rnd()*9,g=x.createRadialGradient(cx,cy,0,cx,cy,r);g.addColorStop(0,`rgba(255,255,255,${.34+rnd()*.3})`);g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64)}
  for(let i=0;i<40;i++){const a=rnd()*TAU,d=Math.sqrt(rnd())*26;x.fillStyle=`rgba(255,255,255,${.12+rnd()*.25})`;x.beginPath();x.arc(32+Math.cos(a)*d,32+Math.sin(a)*d,.7+rnd()*1.8,0,TAU);x.fill()}
  x.globalCompositeOperation='destination-in';x.fillStyle=rg(31,[[0,1],[.68,.88],[.9,.45],[1,0]]);x.fillRect(0,0,64,64)});
 /* 15 crack: 主亀裂+枝分かれ2段(地面のひび) */
 tl(15,()=>{x.translate(32,32);x.strokeStyle='#fff';x.lineCap='round';x.lineJoin='round';
  for(let i=0;i<9;i++){x.save();x.rotate(i/9*TAU+rnd()*.3);
   x.lineWidth=2.4;x.beginPath();x.moveTo(2,0);let p=2,py=0;const pts=[[2,0]];
   while(p<29){p+=R(3.5,7);py+=R(-3,3);x.lineTo(p,py);pts.push([p,py])}x.stroke();
   for(const q of pts.slice(2)){if(rnd()<.45)continue;x.lineWidth=1.2;x.beginPath();x.moveTo(q[0],q[1]);
    const a=R(-1,1),l=R(5,11);x.lineTo(q[0]+Math.cos(a)*l,q[1]+Math.sin(a)*l);x.stroke()}
   x.restore()}});
 const t=new T.CanvasTexture(c);t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=4;return t}

/* ---------- カラー素材アトラス(4x4, 各128px, RGBA・乗算済みアルファ) ----------
   惑星3種 / ブラックホールの渦とリング / ヨーヨーの円盤と羽根 / 4方向キラキラ を「絵」として起動時に1回だけ焼く。
   以降は他のパーティクルと同じインスタンシングで描くので、追加の描画負荷はほぼ無し */
function catlas(){const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');
 const tl=(i,f)=>{x.save();x.translate(i%4*128+64,Math.floor(i/4)*128+64);x.beginPath();x.rect(-64,-64,128,128);x.clip();f();x.restore()};
 const rg=(cx,cy,r0,r1,st)=>{const g=x.createRadialGradient(cx,cy,r0,cx,cy,r1);st.forEach(a=>g.addColorStop(a[0],a[1]));return g};
 const lg=(x0,y0,x1,y1,st)=>{const g=x.createLinearGradient(x0,y0,x1,y1);st.forEach(a=>g.addColorStop(a[0],a[1]));return g};
 const circ=(cx,cy,r)=>{x.beginPath();x.arc(cx,cy,r,0,TAU)};
 const glw=(col,b)=>{x.shadowColor=col;x.shadowBlur=b};
 /* 楕円の輪(リング)  half: 0=全周 1=奥側(上半分) 2=手前側(下半分) */
 const arc=(rx,ry,rot,half,col,lw,gc,gb,al)=>{x.save();x.globalAlpha=al==null?1:al;x.rotate(rot);x.beginPath();x.ellipse(0,0,rx,ry,0,half==1?PI:0,half==1?TAU:half==2?PI:TAU);x.strokeStyle=col;x.lineWidth=lw;x.lineCap='round';glw(gc,gb);x.stroke();x.restore()};
 /* 帯状のリング(土星) */
 const band=(rx0,ry0,rx1,ry1,rot,half,col,al,gc,gb)=>{x.save();x.rotate(rot);x.beginPath();x.rect(-70,half==1?-70:0,140,70);x.clip();x.globalAlpha=al;x.beginPath();x.ellipse(0,0,rx1,ry1,0,0,TAU);x.moveTo(rx0,0);x.ellipse(0,0,rx0,ry0,0,0,TAU,true);x.fillStyle=col;glw(gc,gb);x.fill();x.restore()};
 /* うねる縞 */
 const sw=(y0,y1,w,col,R)=>{x.beginPath();x.moveTo(-R,y0);x.bezierCurveTo(-R*.35,y0-8,R*.35,y1-10,R,y1);x.strokeStyle=col;x.lineWidth=w;x.lineCap='round';x.stroke()};
 /* 球体：ベースのグラデ + 縞 + 右下の陰 + 縁のうすいライト + 左上のハイライト */
 const ball=(R,st,str)=>{circ(0,0,R);x.fillStyle=rg(-R*.34,-R*.4,R*.04,R*1.2,st);x.fill();
  x.save();circ(0,0,R);x.clip();str();x.fillStyle=rg(R*.28,R*.34,R*.35,R*1.15,[[0,'rgba(0,10,90,0)'],[1,'rgba(0,10,90,.4)']]);x.fillRect(-R,-R,R*2,R*2);x.restore();
  x.save();circ(0,0,R-.9);x.strokeStyle='rgba(200,240,255,.55)';x.lineWidth=1.5;x.stroke();x.restore();
  x.save();x.translate(-R*.4,-R*.44);x.rotate(-.62);x.fillStyle='rgba(255,255,255,.95)';glw('#fff',3);x.beginPath();x.ellipse(0,0,R*.2,R*.12,0,0,TAU);x.fill();x.restore()};
 /* 0: 惑星A 青むらさき + 白いリング + 水色の衛星 */
 tl(0,()=>{const R=30;
  arc(43,14,.06,1,'rgba(190,235,255,.95)',2.2,'#5ad0ff',6,.5);
  ball(R,[[0,'#a6b6ff'],[.4,'#4f5cf4'],[1,'#1c2bd6']],()=>{sw(-14,-10,5,'rgba(25,45,235,.75)',R);sw(-6,-2,8,'rgba(225,212,255,.9)',R);sw(5,11,5,'rgba(150,160,255,.65)',R);sw(15,19,6,'rgba(30,60,240,.55)',R)});
  arc(43,14,.06,2,'rgba(210,245,255,.98)',2.4,'#5ad0ff',7);
  x.save();circ(-23,23,7.6);x.fillStyle=rg(-25,21,.5,8.4,[[0,'#d8ffff'],[.35,'#22d6ff'],[1,'#0a70e8']]);glw('#38c8ff',7);x.fill();x.restore()});
 /* 1: 惑星B 水色 + 太い土星リング */
 tl(1,()=>{const R=30;
  band(31,8.5,47,16,.36,1,lg(-46,0,46,0,[[0,'#a8f4ff'],[.5,'#e8ffff'],[1,'#8ee6ff']]),.7,'#6adcff',6);
  ball(R,[[0,'#d2ffff'],[.4,'#2fe0fb'],[1,'#0f7af2']],()=>{sw(-10,3,9,'rgba(10,84,238,.8)',R);sw(12,22,5,'rgba(10,96,240,.6)',R);sw(-2,9,3,'rgba(170,255,255,.55)',R)});
  band(31,8.5,47,16,.36,2,lg(-46,0,46,0,[[0,'#bff8ff'],[.5,'#f2ffff'],[1,'#8ee6ff']]),1,'#6adcff',6)});
 /* 2: 惑星C 青 + 水色の波縞 + 外側のハロー輪 */
 tl(2,()=>{const R=29;
  circ(0,0,45);x.fillStyle=rg(0,0,28,45,[[0,'rgba(60,130,255,0)'],[1,'rgba(70,150,255,.3)']]);x.fill();
  ball(R,[[0,'#8defff'],[.38,'#2f84f6'],[1,'#1a3fd8']],()=>{for(const a of[[-7,2.2,5,'rgba(70,240,252,.92)'],[6,2.6,6.5,'rgba(48,232,248,.95)'],[17,2.2,4.5,'rgba(110,245,255,.8)']]){x.beginPath();for(let u=-R;u<=R;u+=3){const v=a[0]+Math.sin(u*.21+a[0])*a[1]+u*.1;u==-R?x.moveTo(u,v):x.lineTo(u,v)}x.strokeStyle=a[3];x.lineWidth=a[2];x.lineJoin='round';x.stroke()}});
  x.save();circ(0,0,44.5);x.strokeStyle='rgba(140,238,255,.88)';x.lineWidth=1.8;glw('#4ab8ff',6);x.stroke();x.restore();
  circ(0,0,40);x.strokeStyle='rgba(110,200,255,.28)';x.lineWidth=1.2;x.stroke()});
 /* 3: ブラックホール本体(暗い中心 + 水色の渦の腕)。ゲーム中はこれをぐるぐる回す */
 tl(3,()=>{
  circ(0,0,62);x.fillStyle=rg(0,0,4,62,[[0,'rgba(12,0,36,1)'],[.2,'rgba(24,0,64,1)'],[.33,'rgba(28,150,255,.97)'],[.52,'rgba(72,236,250,.88)'],[.72,'rgba(70,100,255,.5)'],[1,'rgba(100,60,255,0)']]);x.fill();
  x.fillStyle=rg(0,0,14,58,[[0,'rgba(225,255,255,0)'],[.3,'rgba(225,255,255,.5)'],[.7,'rgba(225,255,255,.42)'],[1,'rgba(225,255,255,0)']]);
  for(let a=0;a<3;a++){const o=[],q=[];for(let i=0;i<=26;i++){const t=i/26,r=14+t*44,an=a*TAU/3+t*3.6,w=3.6*(1-t*.5)*Math.min(1,t*6+.25);o.push([Math.cos(an)*(r+w),Math.sin(an)*(r+w)]);q.push([Math.cos(an)*(r-w),Math.sin(an)*(r-w)])}
   x.beginPath();o.forEach((v,i)=>i?x.lineTo(v[0],v[1]):x.moveTo(v[0],v[1]));q.reverse().forEach(v=>x.lineTo(v[0],v[1]));x.closePath();x.fill()}
  circ(0,0,17);x.fillStyle=rg(0,0,0,17,[[0,'#0a0020'],[.65,'#1a0044'],[1,'rgba(36,8,100,0)']]);x.fill();
  x.save();circ(0,0,15.5);x.strokeStyle='rgba(170,250,255,.4)';x.lineWidth=1.4;glw('#5ae8ff',4);x.stroke();x.restore()});
 /* 4: ヨーヨーの円盤(水色〜青のふち) */
 tl(4,()=>{
  circ(0,0,62);x.fillStyle=rg(0,0,40,62,[[0,'rgba(60,120,255,0)'],[.5,'rgba(80,130,255,.3)'],[1,'rgba(80,120,255,0)']]);x.fill();
  circ(0,0,51);x.fillStyle=rg(0,0,30,51,[[0,'#1c58ff'],[.6,'#1f8cff'],[.82,'#36d8ff'],[.93,'#b9f6ff'],[1,'#53b8ff']]);x.fill();
  circ(0,0,34);x.fillStyle=rg(0,0,0,34,[[0,'#14206e'],[.6,'#1a3cc8'],[1,'#1f6cff']]);x.fill();
  circ(0,0,48.5);x.strokeStyle='rgba(235,255,255,.75)';x.lineWidth=1.6;x.stroke()});
 /* 5: 4方向キラキラ(白。色は描画時に乗算で変える) */
 tl(5,()=>{x.fillStyle=rg(0,0,0,30,[[0,'rgba(255,255,255,.9)'],[.25,'rgba(255,255,255,.3)'],[1,'rgba(255,255,255,0)']]);x.fillRect(-64,-64,128,128);
  x.fillStyle='#fff';glw('#fff',10);x.beginPath();x.moveTo(0,-56);x.quadraticCurveTo(4,-4,56,0);x.quadraticCurveTo(4,4,0,56);x.quadraticCurveTo(-4,4,-56,0);x.quadraticCurveTo(-4,-4,0,-56);x.fill()});
 /* 6: ブラックホールのリング(奥側はうすく、手前側は明るく) */
 tl(6,()=>{
  arc(56,21,.46,0,'rgba(120,225,255,.22)',10,'#5ae0ff',12);
  arc(54,20,.46,1,'rgba(235,250,255,.8)',2.4,'#7ae4ff',8,.5);arc(54,20,.46,2,'#ffffff',3,'#7ae4ff',9);
  arc(47,16.5,.52,1,'rgba(210,235,255,.7)',1.5,'#9ad0ff',4,.4);arc(47,16.5,.52,2,'rgba(240,248,255,.95)',1.9,'#9ad0ff',5)});
 /* 7: ヨーヨーの羽根(暗い紺のうず巻き) + 中心のマゼンタ。ゲーム中はこれを高速回転 */
 tl(7,()=>{x.fillStyle='#0d1468';for(let i=0;i<7;i++){x.save();x.rotate(i*TAU/7);x.beginPath();x.moveTo(5,-2);x.bezierCurveTo(14,-13,31,-12,35,3);x.bezierCurveTo(24,-3,14,3,6,6);x.closePath();x.fill();x.restore()}
  circ(0,0,6.5);x.fillStyle=rg(0,0,0,6.5,[[0,'#ffd0ff'],[.5,'#e22cff'],[1,'#8a0ee0']]);glw('#ff5cff',8);x.fill()});
 /* 13: シリウスの尾の玉(濃い青のまるい玉 + 水色のくっきりしたふち + 左上の小さなハイライト)。13番は空きタイル */
 tl(13,()=>{const R=44;
  circ(0,0,R+4);x.fillStyle=rg(0,0,R-6,R+4,[[0,'rgba(60,200,255,.5)'],[1,'rgba(60,200,255,0)']]);x.fill();
  circ(0,0,R);x.fillStyle=rg(-R*.3,-R*.35,R*.05,R*1.25,[[0,'#4a6cff'],[.45,'#1a2cff'],[1,'#0c14d4']]);x.fill();
  x.save();circ(0,0,R-1.5);x.strokeStyle='rgba(120,226,255,.9)';x.lineWidth=3;glw('#38d4ff',6);x.stroke();x.restore();
  x.save();x.translate(-R*.38,-R*.42);x.rotate(-.7);x.fillStyle='rgba(210,245,255,.85)';x.beginPath();x.ellipse(0,0,R*.2,R*.1,0,0,TAU);x.fill();x.restore()});
 /* 8〜15番：敵のコスモ/ラ・ゼロ用に、0〜7番の青系の絵を赤系に塗り替えたもの(青〜紫〜マゼンタの色相だけ赤の範囲へ寄せる。白・灰色はそのまま) */
 {const tw=128;for(const i of[0,1,2,3,4,6,7]){const im=x.getImageData(i%4*tw,Math.floor(i/4)*tw,tw,tw),d=im.data;
  for(let k=0;k<d.length;k+=4){if(!d[k+3])continue;const r=d[k]/255,g=d[k+1]/255,b=d[k+2]/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),dl=mx-mn,s=mx?dl/mx:0;if(s<.1)continue;
   let h=dl==0?0:mx==r?((g-b)/dl+6)%6:mx==g?(b-r)/dl+2:(r-g)/dl+4;h*=60;if(h<150||h>330)continue;
   h=(355+Math.max(-30,Math.min(100,h-200))*.25)%360;const ch=mx*Math.min(1,s*1.08),hp=h/60,xx=ch*(1-Math.abs(hp%2-1)),mm=mx-ch;let r1=0,g1=0,b1=0;
   if(hp<1){r1=ch;g1=xx}else if(hp<2){r1=xx;g1=ch}else if(hp<3){g1=ch;b1=xx}else if(hp<4){g1=xx;b1=ch}else if(hp<5){r1=xx;b1=ch}else{r1=ch;b1=xx}
   d[k]=Math.round((r1+mm)*255);d[k+1]=Math.round((g1+mm)*255);d[k+2]=Math.round((b1+mm)*255)}
  x.putImageData(im,(i+8)%4*tw,Math.floor((i+8)/4)*tw)}}
 const t=new T.CanvasTexture(c);t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=4;t.premultiplyAlpha=true;return t}

/* ---------- スナネム通常攻撃用アトラス(4x4, 各128px, カラー・乗算済みアルファ) ----------
   0〜2   : 影の獣(左向き)  0=目をあけたA / 1=目をあけたB / 2=目を閉じた
   7      : ちいさな影のかたまり(目だけ)
   8〜10,15 : 0〜2,7 を左右反転した右向き(進む向きに合わせて使い分ける)
   3〜5   : 黒い煙のかたまり(星くずが混ざっている)   6 : 青い鎖(横向き・4つぶん)
   「黒い煙の体 + ギザギザの冠 + 青く光るひし形の目」を起動時に1回だけ描く(画像素材なし) */
function beastAtlas(){const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');
 const tl=(i,fl,f)=>{x.save();x.translate(i%4*128+64,Math.floor(i/4)*128+64);x.beginPath();x.rect(-64,-64,128,128);x.clip();if(fl)x.scale(-1,1);f();x.restore()};
 const lumps=ls=>{x.beginPath();ls.forEach(([a,b,r])=>{x.moveTo(a+r,b);x.arc(a,b,r,0,TAU)})};
 /* 黒い煙の体：外側の青いにじみ → 左上にだけ青い縁 → 暗い紺の本体 */
 const body=ls=>{
  x.save();x.shadowColor='rgba(40,120,255,.8)';x.shadowBlur=10;x.fillStyle='#0a0a2a';lumps(ls);x.fill();x.restore();
  x.save();x.translate(-2.4,-2.8);x.fillStyle='rgba(70,140,255,.95)';lumps(ls);x.fill();x.restore();
  const g=x.createRadialGradient(-10,-14,2,0,0,52);g.addColorStop(0,'#15174a');g.addColorStop(.55,'#090a2a');g.addColorStop(1,'#03031a');
  x.fillStyle=g;lumps(ls);x.fill()};
 /* 煙の中の星くず */
 const dust=(n,R0)=>{const cs=['rgba(190,225,255,.85)','rgba(255,230,140,.8)','rgba(255,170,220,.7)'];for(let i=0;i<n;i++){const a=rnd()*TAU,d=Math.sqrt(rnd())*R0,r=.7+rnd()*1.4;x.fillStyle=cs[i%3];x.beginPath();x.arc(Math.cos(a)*d,Math.sin(a)*d,r,0,TAU);x.fill()}};
 /* ギザギザの冠(目のまわりを上側にぐるっと囲む黒い影。ふちだけ青く光る) */
 const crown=(cx,cy,r0,r1,a0,a1,n,sd)=>{const st=(a1-a0)/n;x.beginPath();x.moveTo(cx+Math.cos(a0)*r0,cy+Math.sin(a0)*r0);
  for(let i=0;i<n;i++){const ac=a0+st*(i+.5),rr=r1*(.8+.2*Math.sin(i*2.3+sd));x.lineTo(cx+Math.cos(ac)*rr,cy+Math.sin(ac)*rr);x.lineTo(cx+Math.cos(a0+st*(i+1))*r0*1.08,cy+Math.sin(a0+st*(i+1))*r0*1.08)}
  x.arc(cx,cy,r0*.9,a1,a0,true);x.closePath();
  x.save();x.shadowColor='rgba(60,150,255,.7)';x.shadowBlur=5;x.fillStyle='#02020b';x.strokeStyle='rgba(90,170,255,.9)';x.lineWidth=2;x.lineJoin='round';x.fill();x.stroke();x.restore()};
 /* 青く光るひし形の目 */
 const eye=(cx,cy,a,b)=>{const dm=(k)=>{x.beginPath();x.moveTo(cx,cy-b*k);x.lineTo(cx+a*k,cy);x.lineTo(cx,cy+b*k);x.lineTo(cx-a*k,cy);x.closePath()};
  x.save();x.shadowColor='#38a0ff';x.shadowBlur=16;x.fillStyle='#2a8cff';dm(1);x.fill();x.fill();x.restore();
  const g=x.createRadialGradient(cx,cy,0,cx,cy,b);g.addColorStop(0,'#ffffff');g.addColorStop(.35,'#bff2ff');g.addColorStop(1,'#1f7cff');
  x.fillStyle=g;dm(1);x.fill();x.strokeStyle='rgba(150,225,255,.95)';x.lineWidth=1.4;x.lineJoin='round';x.stroke();
  x.fillStyle='rgba(255,255,255,.92)';dm(.45);x.fill()};
 /* 閉じた目(青い細いまぶた) */
 const lid=(cx,cy,w)=>{x.save();x.shadowColor='#38a0ff';x.shadowBlur=8;x.strokeStyle='rgba(120,200,255,.9)';x.lineWidth=2.4;x.lineCap='round';x.beginPath();x.moveTo(cx-w,cy-2);x.quadraticCurveTo(cx,cy+9,cx+w,cy-2);x.stroke();x.restore()};
 const BODY=[[[0,4,32],[-26,10,20],[24,12,21],[-12,-24,19],[16,-22,17],[2,30,18]],
  [[2,2,31],[-24,12,21],[26,8,19],[-8,-26,18],[14,-24,19],[-2,30,17]],
  [[0,6,32],[-26,12,20],[24,14,20],[-10,-20,17],[16,-16,16],[2,30,18]]];
 for(const fl of[0,1]){
  tl(0+fl*8,fl,()=>{body(BODY[0]);dust(9,36);crown(-6,4,14,37,PI*1.03,PI*1.97,6,0);eye(-6,5,12,20)});
  tl(1+fl*8,fl,()=>{body(BODY[1]);dust(9,36);crown(0,6,13,35,PI*1.05,PI*1.97,5,1.7);eye(1,7,11,18)});
  tl(2+fl*8,fl,()=>{body(BODY[2]);dust(9,36);crown(-4,12,12,33,PI*1.05,PI*1.95,5,3.1);lid(-4,13,14)});
  tl(7+fl*8,fl,()=>{body([[0,2,26],[-18,8,15],[17,8,16],[-2,-16,14]]);dust(5,26);crown(-2,4,10,26,PI*1.1,PI*1.9,4,.5);eye(-2,5,8,14)})}
 [[[0,0,30],[-20,8,20],[18,6,22],[-4,-20,18],[8,22,18]],[[-4,2,26],[18,-8,20],[-22,-4,17],[6,22,19],[-14,20,14]],[[0,0,34],[22,16,16],[-24,14,15],[-8,-26,16]]].forEach((ls,i)=>tl(3+i,0,()=>{body(ls);dust(10,34)}));
 /* 青い鎖：輪っか(正面)とバー(よこ向き)を交互に */
 tl(6,0,()=>{const ring=cx=>{x.save();x.shadowColor='#2f8cff';x.shadowBlur=7;x.strokeStyle='#8fd0ff';x.lineWidth=7;x.beginPath();x.ellipse(cx,0,19,12,0,0,TAU);x.stroke();x.restore();
   x.strokeStyle='#eaf8ff';x.lineWidth=2.2;x.beginPath();x.ellipse(cx,-.6,19,12,0,PI*1.05,PI*1.75);x.stroke()},
  bar=(cx,hl)=>{x.save();x.shadowColor='#2f8cff';x.shadowBlur=7;const g=x.createLinearGradient(0,-6,0,6);g.addColorStop(0,'#f2fbff');g.addColorStop(1,'#6aaeff');x.fillStyle=g;
   x.beginPath();x.moveTo(cx-hl+5,-5);x.lineTo(cx+hl-5,-5);x.arc(cx+hl-5,0,5,-PI/2,PI/2);x.lineTo(cx-hl+5,5);x.arc(cx-hl+5,0,5,PI/2,PI*1.5);x.closePath();x.fill();x.restore()};
  ring(-40);ring(16);bar(-12,19);bar(44,17)});
/* 12: ジェシーの通常攻撃の弾 = 水色のクリスタルの星(とがった8本 + 面ごとの明暗 + うす紫のにじみ)。12番は空きタイル */
 tl(12,0,()=>{
  const rg=(cx,cy,r0,r1,st)=>{const g=x.createRadialGradient(cx,cy,r0,cx,cy,r1);st.forEach(a=>g.addColorStop(a[0],a[1]));return g},glw=(col,b)=>{x.shadowColor=col;x.shadowBlur=b},circ=(cx,cy,r)=>{x.beginPath();x.arc(cx,cy,r,0,TAU)};
  const N8=8,pts=[];
  for(let i=0;i<N8*2;i++){const tip=i%2==0,k=i>>1,a=-PI/2+i*PI/N8+.12,r=tip?(k%2?40:58):17;pts.push([Math.cos(a)*r,Math.sin(a)*r,tip])}
  const poly=(ps)=>{x.beginPath();ps.forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]));x.closePath()};
  /* 紫のにじみ(外側) */
  x.save();x.shadowColor='rgba(150,84,255,1)';x.shadowBlur=20;x.fillStyle='#6cd0ff';poly(pts);x.fill();x.restore();
  /* 面：とがりごとに左半分=明るい水色 / 右半分=すこし濃い青 */
  for(let i=0;i<N8*2;i+=2){const t=pts[i],pv=pts[(i+N8*2-1)%(N8*2)],nx=pts[(i+1)%(N8*2)];
   poly([[0,0],pv,t]);x.fillStyle=(i/2)%2?'#9fe8ff':'#bdf3ff';x.fill();
   poly([[0,0],t,nx]);x.fillStyle=(i/2)%2?'#2f9cf0':'#47b4f6';x.fill()}
  /* 中心に向かう青い影(結晶のふかみ) */
  x.fillStyle=rg(0,0,0,30,[[0,'rgba(40,120,235,.0)'],[.55,'rgba(40,120,235,.34)'],[1,'rgba(40,120,235,0)']]);x.fillRect(-64,-64,128,128);
  /* ふちのハイライト(くっきりした水色〜白) */
  x.save();poly(pts);x.strokeStyle='rgba(225,250,255,.95)';x.lineWidth=2.2;x.lineJoin='round';glw('#a8e4ff',5);x.stroke();x.restore();
  /* 中心の白い芯 */
  x.fillStyle=rg(0,0,0,15,[[0,'rgba(255,255,255,1)'],[.5,'rgba(225,250,255,.8)'],[1,'rgba(190,236,255,0)']]);circ(0,0,15);x.fill()});
 /* 11・13・14: ゲイルの通常攻撃の雪玉 = ごつごつした氷のかたまり(上が明るい水色・下が青・面ごとの明暗・ふちにうすい紫のにじみ)。
    かたちを3種類にして、横にならべた時に同じ絵が続かないようにする。この3つは空きタイルだった */
 [[11,[1,.93,1,.9,.97,1,.9,.96,1,.91]],[13,[.95,1,.9,.98,1,.88,1,.94,.9,1]],[14,[1,.9,.96,1,.88,.98,.92,1,.95,.9]]].forEach(([ti,rs])=>tl(ti,0,()=>{
  const n=rs.length,P=rs.map((r,k)=>{const a=-PI/2+k*TAU/n;return[Math.cos(a)*50*r,Math.sin(a)*41*r]});
  const poly=ps=>{x.beginPath();ps.forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]));x.closePath()};
  x.lineJoin='round';x.lineCap='round';
  x.save();x.shadowColor='rgba(120,110,255,.9)';x.shadowBlur=12;x.fillStyle=x.strokeStyle='#46b0f4';x.lineWidth=5;poly(P);x.fill();x.stroke();x.restore();   /* 紫のにじみ */
  const g=x.createLinearGradient(0,-43,0,43);g.addColorStop(0,'#b9f4ff');g.addColorStop(.38,'#74d9ff');g.addColorStop(.72,'#46b0f4');g.addColorStop(1,'#2c82e6');
  x.save();x.fillStyle=x.strokeStyle=g;x.lineWidth=5;poly(P);x.fill();x.stroke();poly(P);x.clip();   /* 本体 */
  x.fillStyle='rgba(255,255,255,.26)';poly([P[8],P[9],P[0],P[1],[0,-4]]);x.fill();   /* 面の明暗 */
  x.fillStyle='rgba(30,90,220,.24)';poly([P[2],P[3],P[4],[2,6]]);x.fill();
  x.fillStyle='rgba(20,70,200,.2)';poly([P[5],P[6],P[7],[-4,6]]);x.fill();
  x.restore();
  x.save();x.strokeStyle='rgba(40,120,235,.85)';x.lineWidth=2.4;poly(P);x.stroke();   /* ふちどり */
  x.strokeStyle='rgba(235,252,255,.85)';x.lineWidth=2.2;x.beginPath();[P[7],P[8],P[9],P[0],P[1]].forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]));x.stroke();x.restore();
  x.save();x.translate(-17,-19);x.rotate(-.35);x.fillStyle='rgba(255,255,255,.88)';x.beginPath();x.ellipse(0,0,7,3.6,0,0,TAU);x.fill();x.restore()}));
 const t=new T.CanvasTexture(c);t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=4;t.premultiplyAlpha=true;return t}

/* ---------- ゲイル必殺技用アトラス(4x4, 各128px, カラー・乗算済みアルファ) ----------
   0 : 金色の立体の星(左下の面が淡い黄色・右上の面がオレンジ。先頭にならぶ星)
   1 : ぷっくりした丸みのある白い星(粒子の色で水色・青・紫・黄色に染めて、うしろに散らす)
   画像素材なし。起動時に1回だけ描く */
function galeAtlas(){const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');
 const tl=(i,f)=>{x.save();x.translate(i%4*128+64,Math.floor(i/4)*128+64);x.beginPath();x.rect(-64,-64,128,128);x.clip();f();x.restore()};
 const hx=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
 const RAMP=[[-1,'#ef9000'],[-.3,'#f8b400'],[.2,'#ffd72e'],[.7,'#ffee78'],[1,'#fffbd0']].map(a=>[a[0],hx(a[1])]);
 const ramp=b=>{b=Math.max(-1,Math.min(1,b));for(let i=0;i<RAMP.length-1;i++){const a=RAMP[i],q=RAMP[i+1];if(b<=q[0]){const k=(b-a[0])/(q[0]-a[0]);return'rgb('+a[1].map((v,j)=>Math.round(v+(q[1][j]-v)*k)).join(',')+')'}}return'rgb(255,251,208)'};
 const poly=ps=>{x.beginPath();ps.forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]));x.closePath()};
 tl(0,()=>{const RO=50,RI=27,tip=k=>{const a=-PI/2+k*TAU/5;return[Math.cos(a)*RO,Math.sin(a)*RO]},vl=k=>{const a=-PI/2+(k+.5)*TAU/5;return[Math.cos(a)*RI,Math.sin(a)*RI]};
  const sil=[];for(let k=0;k<5;k++)sil.push(tip(k),vl(k));
  x.lineJoin='round';x.lineCap='round';
  x.save();x.shadowColor='rgba(255,205,60,.85)';x.shadowBlur=12;x.fillStyle='#ffc83c';poly(sil);x.fill();x.restore();   /* 外側の黄色いにじみ */
  for(let k=0;k<5;k++)for(const[P,Q,bias]of[[tip(k),vl(k),-.14],[vl((k+4)%5),tip(k),.14]]){   /* とがりごとに左の面=明るい / 右の面=濃い。光は左下から */
   const mx=P[0]+Q[0],my=P[1]+Q[1],n=Math.hypot(mx,my),b=(mx*-.707+my*.707)/n*1.1+bias;
   x.fillStyle=x.strokeStyle=ramp(b);x.lineWidth=4;poly([[0,0],P,Q]);x.fill();x.stroke()}
  x.save();x.translate(17,-18);x.fillStyle='rgba(255,255,255,.85)';x.shadowColor='#fff';x.shadowBlur=3;x.beginPath();x.arc(0,0,2.2,0,TAU);x.fill();x.restore()});
 tl(1,()=>{const pts=[];for(let k=0;k<10;k++){const a=-PI/2+k*PI/5,r=k%2?29:48;pts.push([Math.cos(a)*r,Math.sin(a)*r])}
  x.lineJoin='round';x.fillStyle=x.strokeStyle='#fff';x.lineWidth=11;x.shadowColor='#fff';x.shadowBlur=6;poly(pts);x.fill();x.stroke()});
 const t=new T.CanvasTexture(c);t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=4;t.premultiplyAlpha=true;return t}

/* ---------- インスタンシング粒子レイヤー ---------- */
const VS=`attribute vec3 iPos;attribute vec3 iD;attribute vec4 iCol;attribute vec4 iP;attribute float iH;varying vec2 vUv;varying vec4 vCol;varying float vT;varying float vH;
void main(){vec2 q=position.xy;float sz=iP.x,rt=iP.y,m=iP.w;vec2 r=vec2(cos(rt)*q.x-sin(rt)*q.y,sin(rt)*q.x+cos(rt)*q.y);
vec4 a=modelViewMatrix*vec4(iPos,1.0);vec3 p=a.xyz;
if(m>.5&&m<1.5){vec4 b=modelViewMatrix*vec4(iPos+iD,1.0);vec2 d=b.xy-a.xy;float L=length(d);d=L>1e-4?d/L:vec2(1.,0.);vec2 n=vec2(-d.y,d.x);p=(a.xyz+b.xyz)*.5;p.xy+=d*q.x*(L+sz)+n*q.y*sz;}
else if(m>1.5){p=(modelViewMatrix*vec4(iPos+vec3(r.x,0.,r.y)*sz,1.0)).xyz;}
else{p.xy+=r*sz;}
vUv=q+.5;vCol=iCol;vT=iP.z;vH=iH;gl_Position=projectionMatrix*vec4(p,1.0);}`;
const FS=`uniform sampler2D tex;varying vec2 vUv;varying vec4 vCol;varying float vT;varying float vH;
vec3 hr(vec3 c,float a){float co=cos(a),si=sin(a),k=(1.-co)/3.,r=.57735*si;return clamp(mat3(co+k,k+r,k-r,k-r,co+k,k+r,k+r,k-r,co+k)*c,0.,1.);}
vec3 tn(vec3 c,float a){float i=floor(a-10.+.5);float r=floor(i/256.+.001)/15.,g=mod(floor(i/16.+.001),16.)/15.,b=mod(i,16.)/15.;float l=dot(c,vec3(.3,.59,.11));return vec3(r,g,b)*clamp(l*1.6+.1,0.,1.);}
vec3 rb(vec3 c,float a){return mix(hr(c,a-10000.),vec3(1.),.48);}
void main(){float ti=floor(vT+.5),c=mod(ti,4.),r=3.-floor(ti/4.);vec2 uv=(vec2(c,r)+clamp(vUv,.012,.988))/4.;vec4 t=texture2D(tex,uv);float al=vCol.a*t.a;if(al<.004)discard;vec3 cc=vCol.rgb;if(vH>5000.)cc=rb(cc,vH);else if(vH>9.5)cc=tn(cc,vH);else if(abs(vH)>.001)cc=hr(cc,vH);float lu=dot(cc,vec3(.3,.59,.11));cc=clamp(mix(vec3(lu),cc,1.+.55*(1.-t.a)),0.,1.);gl_FragColor=vec4(cc,al);}`;
/* カラーレイヤー用：テクスチャの色をそのまま使う(乗算済みアルファ。粒子色は乗算で色味を変える) */
const FS2=`uniform sampler2D tex;varying vec2 vUv;varying vec4 vCol;varying float vT;varying float vH;
vec3 hr(vec3 c,float a){float co=cos(a),si=sin(a),k=(1.-co)/3.,r=.57735*si;return clamp(mat3(co+k,k+r,k-r,k-r,co+k,k+r,k+r,k-r,co+k)*c,0.,1.);}
vec3 tn(vec3 c,float a){float i=floor(a-10.+.5);float r=floor(i/256.+.001)/15.,g=mod(floor(i/16.+.001),16.)/15.,b=mod(i,16.)/15.;float l=dot(c,vec3(.3,.59,.11));return vec3(r,g,b)*clamp(l*1.6+.1,0.,1.);}
vec3 rb(vec3 c,float a){return mix(hr(c,a-10000.),vec3(1.),.48);}
void main(){float ti=floor(vT+.5),c=mod(ti,4.),r=3.-floor(ti/4.);vec2 uv=(vec2(c,r)+clamp(vUv,.012,.988))/4.;vec4 t=texture2D(tex,uv);float al=t.a*vCol.a;if(al<.004)discard;vec3 cc=t.rgb*vCol.rgb;if(vH>5000.)cc=rb(cc,vH);else if(vH>9.5)cc=tn(cc,vH);else if(abs(vH)>.001)cc=hr(cc,vH);float lu=dot(cc,vec3(.3,.59,.11));cc=clamp(mix(vec3(lu),cc,1.+.3*(1.-t.a)),0.,1.);gl_FragColor=vec4(cc*vCol.a,al);}`;
let CURH=0;   /* いま出す粒子にかける色相シフト(ラジアン)。0＝そのまま。10〜4105＝「暗い色・無彩色(黒など)に染める」の合図(10+4bitRGB)。10000+角度＝虹(fx:"rainbow"。色相を回して白を48%混ぜた淡いパステル。明るい地面で加算すると白飛びして色が読めないので、黒に染める時と同じ通常の重ね方で出す。skinHue 参照)。スキンごとの通常攻撃の色(下の skinHue)で切り替わる */
const SZ=28;           /* 1粒子のシミュレーション領域 */
class Layer{
 constructor(cap,add,tex,order,rgb){this.cap=cap;this.n=0;this.i=0;this.s=new Float32Array(cap*SZ);
  this.pos=new Float32Array(cap*3);this.dd=new Float32Array(cap*3);this.col=new Float32Array(cap*4);this.pp=new Float32Array(cap*4);this.hh=new Float32Array(cap);
  const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3));g.setIndex([0,1,2,0,2,3]);
  this.A=[['iPos',this.pos,3],['iD',this.dd,3],['iCol',this.col,4],['iP',this.pp,4],['iH',this.hh,1]].map(([k,a,n])=>{const at=new T.InstancedBufferAttribute(a,n);at.setUsage(T.DynamicDrawUsage);g.setAttribute(k,at);return at});
  g.instanceCount=0;this.g=g;
  const m=new T.ShaderMaterial({uniforms:{tex:{value:tex}},vertexShader:VS,fragmentShader:rgb?FS2:FS,premultipliedAlpha:!!rgb,transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,blending:add?T.AdditiveBlending:T.NormalBlending});
  this.mesh=new T.Mesh(g,m);this.mesh.frustumCulled=false;this.mesh.renderOrder=order}
 clear(){this.s.fill(0);this.n=0;this.g.instanceCount=0}
 add(tile,x,y,z,vx,vy,vz,life,s0,s1,c0,c1,a0,a1,gr,dr,rot,rv,str,mode,fin){
  let k=this.i;this.i=(this.i+1)%this.cap;const s=this.s,o=k*SZ,A=H(c0),B=H(c1);
  s[o]=x;s[o+1]=y;s[o+2]=z;s[o+3]=vx;s[o+4]=vy;s[o+5]=vz;s[o+6]=Math.max(.016,life);s[o+7]=0;s[o+8]=s0;s[o+9]=s1;s[o+10]=rot||0;s[o+11]=rv||0;s[o+12]=gr||0;s[o+13]=dr||0;s[o+14]=str||0;s[o+15]=mode||0;s[o+16]=tile;
  s[o+17]=A[0];s[o+18]=A[1];s[o+19]=A[2];s[o+20]=B[0];s[o+21]=B[1];s[o+22]=B[2];s[o+23]=a0;s[o+24]=a1;s[o+25]=1;s[o+26]=fin==null?.035:fin;s[o+27]=CURH}
 update(dt){const s=this.s,P=this.pos,D=this.dd,C=this.col,Pp=this.pp,Hh=this.hh;let n=0;
  for(let k=0;k<this.cap;k++){const o=k*SZ;if(!s[o+25])continue;
   const age=s[o+7]+dt,life=s[o+6];if(age>=life){s[o+25]=0;continue}s[o+7]=age;const kk=age/life,m=s[o+15];
   if(m!=1){const dr=1/(1+s[o+13]*dt);s[o+3]*=dr;s[o+4]=(s[o+4]-s[o+12]*dt)*dr;s[o+5]*=dr;s[o]+=s[o+3]*dt;s[o+1]+=s[o+4]*dt;s[o+2]+=s[o+5]*dt;if(s[o+1]<.04&&s[o+12]>0){s[o+1]=.04;s[o+4]*=-.35;s[o+3]*=.7;s[o+5]*=.7}}
   const ee=kk*kk*(3-2*kk),a=(s[o+23]+(s[o+24]-s[o+23])*ee)*Math.min(1,age/s[o+26]),i3=n*3,i4=n*4,sc=s[o+8]+(s[o+9]-s[o+8])*ee;
   P[i3]=s[o];P[i3+1]=s[o+1];P[i3+2]=s[o+2];
   if(m==1){D[i3]=s[o+3];D[i3+1]=s[o+4];D[i3+2]=s[o+5]}else if(s[o+14]>0){D[i3]=-s[o+3]*s[o+14];D[i3+1]=-s[o+4]*s[o+14];D[i3+2]=-s[o+5]*s[o+14]}else{D[i3]=D[i3+1]=D[i3+2]=0}
   C[i4]=s[o+17]+(s[o+20]-s[o+17])*ee;C[i4+1]=s[o+18]+(s[o+21]-s[o+18])*ee;C[i4+2]=s[o+19]+(s[o+22]-s[o+19])*ee;C[i4+3]=a;
   Pp[i4]=sc;Pp[i4+1]=s[o+10]+s[o+11]*age;Pp[i4+2]=s[o+16];Pp[i4+3]=m==1||s[o+14]>0?1:m;Hh[n]=s[o+27];n++}
  this.n=n;this.g.instanceCount=n;const cn=Math.max(1,n);this.A.forEach(at=>{at.updateRange.count=cn*at.itemSize;at.needsUpdate=true})}}   /* 使っている粒子の分だけGPUへ送る(以前は上限数ぶん全部を毎フレーム送っていた) */
let LA=null,LN=null,LC=null,LB=null,LG=null;   /* LA=加算 / LN=通常 / LC=カラー(絵そのまま) / LB=スナネム専用カラー(影の獣・黒い煙・鎖。ゲイルの氷のかたまりも) / LG=ゲイル必殺技用カラー(金の星・ぷっくり星) */
const E=(L,t,x,y,z,vx,vy,vz,life,s0,s1,c0,c1,a0,a1,g,d,rot,rv,str,mode,fin)=>(L==4?LG:L==3?LB:L==2?LC:L?LN:CURH>9.5?LN:LA).add(t,x,y,z,vx,vy,vz,life,s0,s1,c0,c1,a0,a1,g,d,rot,rv,str,mode,fin);
/* EP: 毎フレーム出しっぱなしにする常駐スプライト用。フェードインなしで、60fpsでも30fpsでも同じ濃さに見える */
const EP=(...a)=>{a[21]=.001;return E(...a)};

/* ---------- キャラ別パレット ---------- */
const PL=[{c:0xb46bff,h:0xf2dcff},{c:0x3aa6ff,h:0xdaf1ff},{c:0xff8a2b,h:0xffe2b0},{c:0x4ff0e0,h:0xe6fffb},{c:0xff7a1a,h:0xffe27a},{c:0x9fe05a,h:0xfff0a8},{c:0xdfe8ff,h:0xffffff},{c:0x8ae8ff,h:0xffffff},{c:0xff7ab8,h:0xffe3f1},{c:0xb8c8ff,h:0xffffff},{c:0xffd23f,h:0xffffff},{c:0x8ae6ff,h:0xffffff},{c:0xffd45a,h:0xffffff},{c:0x5b9bff,h:0xdff0ff},{c:0x37d6c0,h:0xe8fffb},{c:0xa87bff,h:0xefe4ff},{c:0x6adfff,h:0xffd0ec},{c:0xff7a2a,h:0xffe6c0},{c:0x38d4ff,h:0xe6ffff}];   /* 18番=シリウス(水色) */
const foeU=u=>!!(u&&(typeof P0!=='undefined'&&P0?u.team!==P0.team:u.team));   /* 敵判定は自分のチーム基準(SDマルチはteam=座席番号なので真偽で見ない) */
const pal=id=>(id===46?{c:0x1e8cff,h:0xc4ecff}:id===47?{c:0xb4bed2,h:0xf4f6fc}:id===45?{c:0xd8a820,h:0xffe9a8}:id===44?{c:0x4a9ae8,h:0xd8f0ff}:id===43?{c:0xffb02e,h:0xffe9a8}:id===42?{c:0xf0c83a,h:0xfff6d8}:id===41?{c:0x2ec86a,h:0xc8f8d8}:id===40?{c:0x3a5ae8,h:0xd8e4ff}:id===39?{c:0x7a5ae8,h:0xd8ccff}:id===38?{c:0x8a5a30,h:0xe8d0a8}:id===37?{c:0xd8a03a,h:0xffe8c0}:id===36?{c:0x0fb5a8,h:0xd8f4f0}:id===35?{c:0xff5a9e,h:0xffd0e4}:id===34?{c:0x18b8ff,h:0xa8ecff}:id===33?{c:0xa64dff,h:0xd9b8ff}:id===32?{c:0xffc84a,h:0xfff3c8}:id===31?{c:0x52e65a,h:0xd8ffd0}:id===30?{c:0x4ad8ff,h:0xfff3c8}:id===29?{c:0x4ad8ff,h:0xe8fbff}:id===28?{c:0x4ab8ff,h:0xe8fbff}:id===27?{c:0x58dcff,h:0xe8fbff}:id===26?{c:0x45e8d8,h:0xe0fff8}:id===23?{c:0x7ab4ff,h:0xe8f4ff}:id===25?{c:0x6fc8ff,h:0xeaffff}:id===24?{c:0x2f8cff,h:0xc4ecff}:id===22?{c:0x55d0ff,h:0xf0fdff}:id===21?{c:0x9a86ff,h:0xf0e8ff}:id===20?{c:0x4ad8ff,h:0xffc8f0}:id===19?{c:0x3a9cff,h:0xdff4ff}:PL[id])||{c:0xffffff,h:0xffffff},tcol=u=>foeU(u)?0xff6a5a:0x6ac8ff;
/* マヒルの通常攻撃(分裂弾も)だけ氷のような水色。必殺技は元の色のまま */
const ICE={c:0x8fe4ff,h:0xeaffff},RED={c:0xff4636,h:0xffe2d6},pal2=(id,ult,u)=>id===16&&foeU(u)?RED:((id===20||id===21||id===22||id===23||id===24||id===25||id===26||id===27)&&foeU(u))?RED:id===25&&ult?{c:0xffd23f,h:0xfff6c8}:id===24&&ult?{c:0xb05cff,h:0xdfffe8}:id===20&&ult?{c:0xb060ff,h:0xf0d8ff}:id===17&&!ult?ICE:((id===13||id===14||id===19||id===30||id===31||id===32||id===33||id===34||id===35||id===36||id===37||id===38||id===39||id===40||id===41||id===42||id===43||id===44||id===45||id===46||id===47||id===48||(id===18&&!ult))&&foeU(u))?RED:pal(id);   /* 新キャラ3体も敵は赤 */   /* 敵(team≠0)のコスモ・ラ・ゼロは赤 */
const cs=()=>cam?cam.quaternion:null;

/* ---------- 基本パーツ ---------- */
function ring(x,z,r0,r1,life,c,a,y){const A=a==null?.9:a;E(0,TILE.ring,x,y||.09,z,0,0,0,life,r0*2,r1*2,c,c,A,0,0,0,0,0,0,2);E(0,TILE.ring,x,(y||.09)+.012,z,0,0,0,life*1.12,r0*1.1,r1*1.44,c,c,A*.34,0,0,0,0,0,0,2)}   /* 内側に遅れて広がる副輪で衝撃波の厚みを出す(外径は従来どおり) */
const rbHex=(c,a)=>{const co=Math.cos(a),si=Math.sin(a),k=(1-co)/3,r=.57735*si,q=H(c),cl=v=>Math.max(0,Math.min(1,v)),o=[cl((co+k)*q[0]+(k-r)*q[1]+(k+r)*q[2]),cl((k+r)*q[0]+(co+k)*q[1]+(k-r)*q[2]),cl((k-r)*q[0]+(k+r)*q[1]+(co+k)*q[2])];return o.reduce((v,x)=>v<<8|Math.round((x+(1-x)*.48)*255),0)};   /* 虹の合図(10000+角度)を実際の淡い色に戻す(ライト用。粒子側はシェーダの rb と同じ計算) */
function flash(x,z,c,i){if(!light)return;if(CURH>=5000)c=rbHex(c,CURH-10000);light.color.setHex(c);light.position.set(x,1.6,z);light.userData.i=Math.max(light.userData.i||0,i)}
function burst(x,y,z,c,n){n=N(n);const w=H(c);for(let i=0;i<n;i++){const a=rnd()*TAU,s=R(1.5,6),up=R(1,5),vx=Math.cos(a)*s,vz=Math.sin(a)*s;
  if(i%5===4)E(0,TILE.streak,x,y,z,vx,up,vz,R(.2,.4),.055,.02,0xffffff,c,1,0,10,1,0,0,.09,0);   /* 5粒に1粒は細い筋(破片の軌跡) */
  else E(0,i%7===3?TILE.shard:TILE.dot,x,y,z,vx,up,vz,R(.25,.55),R(.07,.15),.02,c,c,1,0,14,1.2,rnd()*TAU,R(-7,7),.05,0)}
 E(0,TILE.glow,x,y,z,0,0,0,.2,.2,Math.min(1.4,.5+n*.04),0xffffff,c,.8,0,0,0,0,0,0,0);
 if(c===0x6ff0e0||c===0x1fb7b3||c===0x7ff5e6||c===0x45f0e0){for(let i=0,m=N(5);i<m;i++){const a=rnd()*TAU,d=R(.2,.7);E(0,TILE.dot,x+Math.cos(a)*d,y+R(-.2,.3),z+Math.sin(a)*d,Math.cos(a)*R(.6,1.8),R(1.2,3),Math.sin(a)*R(.6,1.8),R(.4,.7),R(.1,.17),.02,0xe0fff8,c,.95,0,5,1,0,0,0,0)}ring(x,z,.12,.95,.32,c,.55)}}
/* ---------- 壁・壊れるブロックの崩壊(素材別)。既存のインスタンシング粒子層だけを使うので
   draw call は増えない(通常層=破片/粉塵、加算層=きらめき)。破片は重力で落ちて地面で1回跳ねる。
   style: rock/desert/crate/crystal/cookie/candy/mallow/cherry/cactus/plastic/ice/gift/leaf
   col: そのマスの代表色(プラスチック・葉・キャンディの色に使う) ---------- */
function wallBreak(x,z,style,col){
 const pv=CURH;CURH=0;   /* スキンの色相シフトを壁の破片にかけない */
 try{
  const shd=(c,k)=>{const q=H(c);return (Math.round(q[0]*k*255)<<16)|(Math.round(q[1]*k*255)<<8)|Math.round(q[2]*k*255)};
  const P={
   rock:{sh:[0x8a7fc8,0xcdbff3,0x55468a],du:0x9a86b8,gr:15,sz:1},
   desert:{sh:[0xb5503f,0xe89a6a,0x74331f],du:0xe8a878,gr:15,sz:1},
   crate:{sh:[0xc47a2a,0xf4a533,0x7a4a14],du:0xd8b088,gr:14,sz:.9},
   crystal:{sh:[0xe650e0,0xffb0f6,0x8a1aa8],du:0xc86ad8,gr:12,sz:.95,add:1},
   cookie:{sh:[0xf7a31f,0xffd36e,0xb85e0c],du:0xffe8c8,gr:13,sz:.95},
   candy:{sh:[col||0x2f8cff,0xffffff,shd(col||0x2f8cff,.55)],du:0xffe0ee,gr:13,sz:.85,add:1},
   mallow:{sh:[0xff8fb3,0xffd6e8,0xd84f86],du:0xffc8dc,gr:6,sz:1,soft:1},
   cherry:{sh:[0xe0123a,0xff7a96,0x7a0a22],du:0xffa8bc,gr:13,sz:.8,juice:1},
   cactus:{sh:[0x3fae5f,0x8ae89a,0x1c5c30],du:0xb8d8a0,gr:13,sz:.95,needle:1},
   plastic:{sh:[col||0xff6fae,0xffffff,shd(col||0xff6fae,.5)],du:0xd8d4f0,gr:14,sz:.95,gloss:1},
   ice:{sh:[0x9fe4ff,0xffffff,0x1f7ab8],du:0xeaf6ff,gr:13,sz:.95,add:1,snow:1},
   gift:{sh:[0xe0213f,0xf6c63a,0x8a1026],du:0xffe8ee,gr:13,sz:.9,confetti:1},
   leaf:{sh:[col||0x3ccf5a,0xd8ffd8,shd(col||0x3ccf5a,.5)],du:shd(col||0x3ccf5a,.75),gr:6.5,sz:1,leaf:1},
   moon:{sh:[0xb9bce6,0xf3f4ff,0x6a6fa0],du:0xdfe3ff,gr:14,sz:1},   /* 宇宙：ムーンストーン(月の岩) */
   starstone:{sh:[0x7fd9ff,0xffffff,0x6a4ad8],du:0xc8d8ff,gr:12,sz:.95,add:1},   /* 宇宙：スターストーン(光る星の水晶) */
   shroom:{sh:[0xff6ad0,0xf3e9ff,0x8a2a9a],du:0xf0b8e8,gr:7,sz:.95,soft:1},
   cart:{sh:[0xb87238,0x7a82a6,0x5a3416],du:0xd0b090,gr:15,sz:1},
   pot:{sh:[0xc4562a,0xf0a060,0x6a2a10],du:0xe8a878,gr:15,sz:.95},
   hay:{sh:[0xf2c23c,0xfff0a0,0xb07a14],du:0xf8e0a0,gr:6.5,sz:1,leaf:1},
   donut:{sh:[0xe8a250,0xff5a9c,0x7c4426],du:0xffd8b0,gr:10,sz:.95,confetti:1},
   pudding:{sh:[0xffd44c,0xfff4c0,0x9e4610],du:0xffe8b0,gr:7,sz:1,soft:1},
   ball:{sh:[0xf0364a,0xffffff,0x2b86ff],du:0xe0e0ff,gr:14,sz:.95,gloss:1},
   rings:{sh:[0xffc01e,0x34c454,0xf0364a],du:0xf0e8d0,gr:14,sz:.95,gloss:1},
   snowman:{sh:[0xffffff,0xdceaff,0x9ab8e0],du:0xf0f6ff,gr:10,sz:1,snow:1},
   xtree:{sh:[0x2fa856,0x6ad88a,0x0e5a2a],du:0xc8f0d0,gr:13,sz:.95,needle:1,confetti:1},
   crescent:{sh:[0xffe07a,0xffffff,0xc89a30],du:0xfff0c0,gr:12,sz:.95,add:1},
   fstar:{sh:[0xffc62c,0xfff4b0,0xff8a1a],du:0xffe8a0,gr:11,sz:.95,add:1}
  }[style]||{sh:[col||0xcccccc,0xffffff,0x666666],du:0xcccccc,gr:14,sz:1};
  /* 破片: マスの体積の中から四方へ飛んで、回転しながら落ちる */
  for(let i=0,n=N(P.soft?7:16);i<n;i++){const a=rnd()*TAU,s=R(.8,3.4),c=P.sh[i%3];
   E(1,P.leaf?TILE.cres:(i%2?TILE.blot:TILE.shard),x+R(-.34,.34),R(.2,.95),z+R(-.34,.34),Math.cos(a)*s,R(2,5),Math.sin(a)*s,
    R(.55,1),R(.3,.58)*P.sz,.1,c,P.sh[2],.96,.6,P.gr,P.leaf?1.5:.55,rnd()*TAU,R(-11,11),0,0)}
  /* 粉塵: 足もとから横へ広がってゆっくり消える */
  smoke(x,.32,z,P.du,P.soft?7:6,1.15,.95,1.8,P.soft?.5:.44);
  /* 地面のひび+粉塵の輪(崩れた跡が一瞬残る) */
  E(1,TILE.crack,x,.05,z,0,0,0,.8,1.9,2.3,shd(P.du,.5),shd(P.du,.5),.55,0,0,0,rnd()*TAU,0,0,2);
  ring(x,z,.3,1.35,.45,P.du,.32,.07);
  if(P.add||P.gloss)for(let i=0,n=N(6);i<n;i++){const a=rnd()*TAU,s=R(1,3);
   E(0,i%2?TILE.star:TILE.shard,x+R(-.3,.3),R(.4,1.1),z+R(-.3,.3),Math.cos(a)*s,R(1,3),Math.sin(a)*s,R(.35,.65),R(.16,.3),.03,0xffffff,P.sh[0],.95,0,7,1.2,rnd()*TAU,R(-9,9),0,0)}
  if(P.soft)for(let i=0,n=N(9);i<n;i++){const a=rnd()*TAU,s=R(.5,1.8);
   E(1,TILE.smoke,x+R(-.3,.3),R(.3,.9),z+R(-.3,.3),Math.cos(a)*s,R(1,2.6),Math.sin(a)*s,R(.7,1.1),R(.3,.45),R(.5,.7),P.sh[i%2],P.sh[0],.75,0,4.5,1.3,rnd()*TAU,R(-3,3),0,0)}
  if(P.juice){E(1,TILE.blot,x,.045,z,0,0,0,1.3,1.5,1.7,0xa80e30,0xa80e30,.55,0,0,0,rnd()*TAU,0,0,2);
   for(let i=0,n=N(8);i<n;i++){const a=rnd()*TAU,s=R(1.2,3.2);
    E(1,TILE.dot,x,.7,z,Math.cos(a)*s,R(1.5,3.5),Math.sin(a)*s,R(.45,.75),R(.09,.15),.04,0xff4a6a,0xa80e30,.95,.6,13,.7,0,0,0,0)}}
  if(P.needle)for(let i=0,n=N(10);i<n;i++){const a=rnd()*TAU,s=R(2.5,5.5);
   E(0,TILE.streak,x,R(.4,1),z,Math.cos(a)*s,R(.5,2.4),Math.sin(a)*s,R(.3,.55),.16,.03,0xf4ffe8,0x9ad88a,.9,0,9,1,a,0,.1,0)}
  if(P.snow)for(let i=0,n=N(9);i<n;i++){const a=rnd()*TAU,s=R(.4,1.6);
   E(0,TILE.snow,x+R(-.4,.4),R(.5,1.2),z+R(-.4,.4),Math.cos(a)*s,R(.4,1.8),Math.sin(a)*s,R(.8,1.3),R(.2,.34),.1,0xffffff,0xbfe8ff,.9,0,3.2,1.7,rnd()*TAU,R(-4,4),0,0)}
  if(P.confetti){const CC=[0xe0213f,0xf6c63a,0xffffff,0x2fb84f,0xff7ab8,0x3a8cff];
   for(let i=0,n=N(18);i<n;i++){const a=rnd()*TAU,s=R(.6,2.6);
    E(1,i%3?TILE.shard:TILE.dot,x+R(-.35,.35),R(.5,1.1),z+R(-.35,.35),Math.cos(a)*s,R(2.6,5.6),Math.sin(a)*s,
     R(.9,1.5),R(.14,.24),.1,CC[i%6],CC[(i+2)%6],.97,.7,3.4,2.1,rnd()*TAU,R(-14,14),0,0)}}
 }finally{CURH=pv}}

function sparks(x,y,z,c,n,sp,up,sz){n=N(n);for(let i=0;i<n;i++){const a=rnd()*TAU,s=R(.35,1)*sp;E(0,TILE.streak,x,y,z,Math.cos(a)*s,R(.15,1)*up,Math.sin(a)*s,R(.22,.62),(sz||.07)*R(.65,1.35),.015,0xffffff,c,1,0,R(9,15),.8,0,0,R(.05,.1),0)}}
const shade=(c,k)=>{const r=Math.min(255,((c>>16&255)*k)|0),g=Math.min(255,((c>>8&255)*k)|0),b=Math.min(255,((c&255)*k)|0);return(r<<16)|(g<<8)|b};
function smoke(x,y,z,c,n,sz,life,sp,a){n=N(n);for(let i=0;i<n;i++){const an=rnd()*TAU,s=R(.2,1)*sp,dk=i%2?shade(c,.68):c;E(1,TILE.smoke,x+R(-.2,.2),y+R(-.08,.14),z+R(-.2,.2),Math.cos(an)*s,R(.3,1.1),Math.sin(an)*s,R(.7,1)*life,sz*R(.42,.6),sz*R(1.3,1.7),dk,shade(c,.5),(a||.5)*R(.8,1.1),0,-.3,1.4,rnd()*TAU,R(-1.3,1.3),0,0)}}
function debris(x,z,n,c){n=N(n);for(let i=0;i<n;i++){const a=rnd()*TAU,s=R(1.2,5.2);E(1,TILE.shard,x,.3,z,Math.cos(a)*s,R(2.6,7.4),Math.sin(a)*s,R(.5,.95),R(.09,.22),.06,i%3?c:shade(c,1.35),0x2a1a10,1,.75,16,.6,rnd()*TAU,R(-10,10),0,0)}}
function scorch(x,z,r,c,life,a){const A=a==null?.6:a,cc=c||0x120a08;E(1,TILE.blot,x,.045,z,0,0,0,life||4,r*2,r*2.1,cc,cc,A,0,0,0,rnd()*TAU,0,0,2);E(1,TILE.blot,x+R(-.3,.3)*r,.05,z+R(-.3,.3)*r,0,0,0,(life||4)*.8,r*1.15,r*1.2,shade(cc,1.6),shade(cc,1.6),A*.55,0,0,0,rnd()*TAU,0,0,2)}

/* ---------- 弾の見た目 ---------- */
const isU=(u,s)=>s===u.c.s||(!!u.c.s&&s.d===u.c.s.d&&s.v===u.c.s.v&&s.rng!==u.c.a.rng);
const TURP={c:0xffb13b,h:0xfff0c0};   /* ジェシーのタレットの弾はオレンジ */
/* ---------- G1(id0〜9)エフェクト強化 ----------
   元のパレット(PL)はそのまま。形(結晶/魔法陣/拳の衝撃波/幽霊の尾/炎の芯/導火線/
   白い手裏剣の銀の輪郭/雪の結晶/十字/六角の鉄板)でコンセプトを出す。
   敵側は元の色の芯を残しつつ、赤い縁・赤い欠片を重ねて形で見分けられるようにする。
   粒子は既存インスタンシング(E/EP)+N()の低スペック削減のみ。 */
const G1R=0xff4636,G1RH=0xffe2d6,G1RD=0x7a1208;
function g1Seen(u){try{return !u||typeof P0==='undefined'||u.team===P0.team||vis(u,P0)}catch(e){return true}}   /* ブッシュ/透明の敵の位置を粒子で漏らさない */
function g1Muzzle(u,a,s,x,z,ult,p){const id=u.c.id,en=typeof P0!=='undefined'&&u.team!==P0.team,ca=Math.cos(a),sa=Math.sin(a),px=-sa,pz=ca,y=.95;
 if(id==0){for(let i=0,n=N(ult?10:6);i<n;i++){const aa=a+R(-.5,.5),v=R(3,8);E(0,TILE.shard,x,y,z,Math.cos(aa)*v,R(-.2,1.4),Math.sin(aa)*v,R(.25,.45),ult?.34:.26,.03,0xffffff,en?G1R:p.c,.95,0,4,2,rnd()*TAU,R(-9,9),0,0)}
  E(0,TILE.hex,x,y,z,0,0,0,.2,ult?1.5:1,ult?.4:.3,p.h,en?G1R:p.c,.8,0,0,0,a,3,0,0);ring(u.x,u.z,.15,ult?2.6:1.5,.32,en?G1R:p.c,.55)}
 else if(id==1){E(0,TILE.hex,x,y,z,0,0,0,.24,ult?1.7:1.15,ult?.5:.35,0xffffff,en?G1R:p.c,.9,0,0,0,a,ult?-7:7,0,0);
  for(let i=0,n=N(ult?8:5);i<n;i++){const aa=i/n*TAU+a;E(0,TILE.dot,x+Math.cos(aa)*.34,y+Math.sin(aa)*.22,z+Math.sin(aa)*.34,ca*R(2,4),R(.2,1),sa*R(2,4),R(.25,.4),.11,.02,p.h,en?G1R:p.c,1,0,0,1.5,0,0,0,0)}}
 else if(id==2||id==9){const c2=id==2?0xff8a2b:0xb8c8ff;ring(u.x,u.z,.2,id==2?1.9:1.5,.3,en?G1R:c2,.6);
  for(let i=0,n=N(7);i<n;i++){const aa=a+R(-.7,.7);E(1,TILE.smoke,u.x+Math.cos(aa)*.5,.22,u.z+Math.sin(aa)*.5,Math.cos(aa)*R(1.5,3.5),R(.3,1),Math.sin(aa)*R(1.5,3.5),R(.5,.85),.4,1.05,id==2?0x9a7a58:0x8a94b0,0x6a6258,.42,0,-.2,2,rnd()*TAU,R(-1.5,1.5),0,0)}
  if(id==9)for(let i=0,n=N(5);i<n;i++){const aa=a+(i/(n-1)-.5)*1.5;E(0,TILE.hex,x+Math.cos(aa)*.3,y+R(-.25,.25),z+Math.sin(aa)*.3,Math.cos(aa)*3,R(-.2,.6),Math.sin(aa)*3,.32,.3,.06,0xffffff,en?G1R:0x9ac0ff,.9,0,0,1.5,rnd()*TAU,R(-4,4),0,0)}}
 else if(id==3){E(1,TILE.smoke,x-ca*.25,y,z-sa*.25,-ca*1.2,R(.4,1),-sa*1.2,.75,.55,1.25,0x2a8a84,0x0a3a44,.5,0,-.4,1.6,rnd()*TAU,1.2,0,0);
  for(let i=0,n=N(5);i<n;i++)E(0,TILE.star,x,y,z,ca*R(2,5)+px*R(-1,1),R(-.2,1.2),sa*R(2,5)+pz*R(-1,1),R(.3,.5),.2,.03,0xffffff,en?G1R:p.c,.95,0,1,1.5,rnd()*TAU,R(-6,6),0,0);
  ring(u.x,u.z,.12,1.25,.3,en?G1R:p.c,.5)}
 else if(id==5){for(let i=0,n=N(6);i<n;i++)E(0,TILE.dot,x,y+.15,z,R(-1.6,1.6),R(1,3.2),R(-1.6,1.6),R(.25,.45),.1,.02,0xffffff,0xffa020,1,7,0,.5,0,0,0,0);
  smoke(u.x,.35,u.z,0x8a8078,4,.8,.7,1.6,.4);if(ult)ring(u.x,u.z,.25,2.3,.4,en?G1R:0xff8a1a,.75)}
 else if(id==6){E(1,TILE.smoke,x,y,z,-ca*.8,R(.3,.9),-sa*.8,.6,.45,1,0xd8dce8,0x9aa2b8,.45,0,-.3,1.6,rnd()*TAU,1.4,0,0);
  for(let i=0,n=N(4);i<n;i++){const aa=a+R(-.55,.55);E(0,TILE.cres,x,y,z,Math.cos(aa)*R(3,6),R(-.2,.7),Math.sin(aa)*R(3,6),.22,.55,.1,0xffffff,en?G1R:0xaec4ff,.9,0,0,1.5,aa,R(-7,7),0,0)}}
 else if(id==7){for(let i=0,n=N(6);i<n;i++){const aa=a+R(-.6,.6);E(0,TILE.snow,x,y,z,Math.cos(aa)*R(2,5),R(-.2,1.2),Math.sin(aa)*R(2,5),R(.35,.6),.26,.05,0xffffff,en?G1R:0x7ad8ff,.95,0,1,1.5,rnd()*TAU,R(-5,5),0,0)}
  E(1,TILE.smoke,x,y,z,ca*.6,R(.2,.7),sa*.6,.65,.5,1.1,0xd8f6ff,0x9ad8ff,.38,0,-.3,1.5,rnd()*TAU,1,0,0)}
 else if(id==8){E(0,TILE.cross,x,y,z,0,.4,0,.34,.5,.12,0xffffff,en?G1R:p.c,.95,0,0,1,0,0,0,0);
  for(let i=0,n=N(5);i<n;i++)E(0,TILE.star,x,y,z,ca*R(1.5,3.5)+px*R(-1,1),R(.2,1.4),sa*R(1.5,3.5)+pz*R(-1,1),R(.35,.55),.18,.03,0xffd0ec,en?G1R:p.c,.9,0,0,1.5,rnd()*TAU,R(-5,5),0,0)}}
function g1Tick(b,dt,L,dx,dz){const id=b.vid,x=b.x,z=b.z,y=b.m.position.y,en=!!(b.o&&typeof P0!=='undefined'&&b.o.team!==P0.team),nx=-dz,nz=dx,t=lt*9+(b.g1p||(b.g1p=rnd()*TAU));
 b.g1t=(b.g1t||0)-dt;const tick=b.g1t<=0;if(tick)b.g1t=.045;
 if(id==0){const ult=b.vk=='star';EP(0,TILE.hex,x,y,z,0,0,0,L,ult?.95:.62,ult?.95:.62,0xf2dcff,en?G1R:0xb46bff,.75,.75,0,0,t*.55,0,0,0);
  if(tick)E(0,ult?TILE.star:TILE.shard,x-dx*.25,y+R(-.12,.12),z-dz*.25,R(-.7,.7),R(-.1,.9),R(-.7,.7),R(.3,.5),ult?.3:.22,.03,0xffffff,en?G1R:(ult?0xffd23f:0xb46bff),.95,0,2,1.5,rnd()*TAU,R(-8,8),0,0)}
 else if(id==1){const o=.3;EP(0,TILE.dot,x+nx*Math.cos(t)*o,y+Math.sin(t)*o,z+nz*Math.cos(t)*o,0,0,0,L,.2,.2,0xdaf1ff,en?G1R:0x3aa6ff,1,1,0,0,0,0,0,0);
  EP(0,TILE.dot,x-nx*Math.cos(t)*o,y-Math.sin(t)*o,z-nz*Math.cos(t)*o,0,0,0,L,.16,.16,0xffffff,en?G1RH:0x7ac4ff,.9,.9,0,0,0,0,0,0,0);
  if(tick&&rnd()<.6)E(0,TILE.shard,x-dx*.3,y,z-dz*.3,R(-.5,.5),R(0,.8),R(-.5,.5),.35,.2,.02,0xffffff,en?G1R:0x3aa6ff,.9,0,0,2,rnd()*TAU,R(-7,7),0,0)}
 else if(id==2||id==9){const a=b.pa||Math.atan2(dz,dx),c2=id==2?0xff8a2b:0xb8c8ff;
  EP(1,TILE.cres,x-dx*.18,.86,z-dz*.18,0,0,0,L,id==2?3.1:2.6,id==2?3.1:2.6,id==2?0x8a3a08:0x5a6a8c,id==2?0x8a3a08:0x5a6a8c,.5,.5,0,0,a,0,0,2);   /* 暗い輪郭で拳の形を出す */
  if(en)EP(0,TILE.cres,x+dx*.22,.94,z+dz*.22,0,0,0,L,id==2?2.7:2.3,id==2?2.7:2.3,G1RH,G1R,.8,.8,0,0,a,0,0,2);
  if(tick){const sd=R(-1,1);E(0,TILE.streak,x+nx*sd*.8,.9+R(-.25,.25),z+nz*sd*.8,-dx*R(2,4),R(-.2,.4),-dz*R(2,4),.22,.07,.02,0xffffff,en?G1R:c2,.9,0,0,1.5,0,0,.12,0);
   if(id==9)E(0,TILE.hex,x-dx*.35,.95+R(-.3,.3),z-dz*.35,R(-.6,.6),R(.2,1),R(-.6,.6),.4,.28,.05,0xffffff,en?G1R:0x9ac0ff,.9,0,1,1.5,rnd()*TAU,R(-5,5),0,0);
   else E(1,TILE.smoke,x,.25,z,R(-.5,.5),R(.4,1.1),R(-.5,.5),.65,.45,1.1,0x9a7a58,0x6a5a4a,.4,0,-.2,1.8,rnd()*TAU,1.2,0,0)}}
 else if(id==3){EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.34,.34,0xe6fffb,en?G1R:0x4ff0e0,.75,.75,0,0,0,0,.16,0);
  if(tick){E(1,TILE.smoke,x-dx*.4,y+R(-.15,.15),z-dz*.4,-dx*.7,R(.3,.9),-dz*.7,R(.55,.85),.5,1.15,0x2a8a84,0x0a3a44,.42,0,-.5,1.6,rnd()*TAU,1.3,0,0);
   if(rnd()<.55)E(0,TILE.star,x-dx*.55,y+R(-.2,.25),z-dz*.55,R(-.4,.4),R(.2,.9),R(-.4,.4),.45,.2,.03,0xffffff,en?G1R:0x4ff0e0,.9,0,0,1.5,rnd()*TAU,R(-6,6),0,0)}}
 else if(id==4){if(b.vk=='flame'){EP(0,TILE.streak,x,.85,z,b.vx,0,b.vz,L,.2,.2,0xffffff,en?G1R:0xffd23f,.3,.3,0,0,0,0,.07,0);   /* 炎の白い芯 */
   if(tick){const sd=R(-.35,.35);E(0,TILE.flame,x+nx*sd,.75,z+nz*sd,dx*1.4,R(1.2,2.4),dz*1.4,R(.3,.5),.42,.95,0xffe9a0,en?G1RD:0xff3a06,.9,0,-1.2,1.6,R(-.3,.3),R(-2.5,2.5),0,0);
    if(rnd()<.5)E(0,TILE.dot,x,.35,z,R(-.8,.8),R(.6,1.6),R(-.8,.8),R(.5,.9),.08,.02,0xffe070,0xff6a10,.95,4,0,.6,0,0,0,0)}}}
 else if(id==5){const big=!!b.big,pu=.75+.25*Math.sin(lt*22+(b.g1p||0));
  EP(0,TILE.glow,x,y+.32,z,0,0,0,L,(big?.85:.55)*pu,(big?.85:.55)*pu,0xffd23f,en?G1R:0xff8a1a,.75,.75,0,0,0,0,0,0);   /* 導火線の火花の芯 */
  if(en)EP(0,TILE.ring,x,.09,z,0,0,0,L,big?2.4:1.5,big?2.4:1.5,G1R,G1R,.5,.5,0,0,0,0,0,2);
  if(tick){for(let i=0,n=N(big?3:2);i<n;i++)E(0,TILE.dot,x,y+.35,z,R(-1.8,1.8),R(.8,3),R(-1.8,1.8),R(.25,.45),.1,.02,0xffffff,0xffa020,1,8,0,.5,0,0,0,0);
   E(1,TILE.smoke,x-dx*.2,y+.25,z-dz*.2,R(-.3,.3),R(.4,1),R(-.3,.3),.7,big?.6:.42,big?1.4:.95,0x6a6a72,0x303038,.38,0,-.3,1.5,rnd()*TAU,1,0,0)}}
 else if(id==6){EP(1,TILE.cres,x,y,z,0,0,0,L,.85,.85,0x8a94b0,0x8a94b0,.55,.55,0,0,t*1.4,0,0,0);   /* 白い刃の銀の輪郭(白は白のまま) */
  EP(0,TILE.cres,x,y,z,0,0,0,L,.62,.62,0xffffff,en?G1R:0xdfe8ff,.95,.95,0,0,t*1.4+.5,0,0,0);
  if(tick)E(0,TILE.streak,x-dx*.3,y,z-dz*.3,-dx*2.5,R(-.2,.5),-dz*2.5,.2,.06,.02,0xffffff,en?G1R:0xaec4ff,.85,0,0,1.5,0,0,.1,0)}
 else if(id==7){if(b.vk=='cone'){EP(0,TILE.snow,x,y,z,0,0,0,L,.72,.72,0xffffff,en?G1R:0x8ae8ff,.95,.95,0,0,t*.8,0,0,0);
   if(tick){E(0,TILE.shard,x-dx*.3,y+R(-.15,.15),z-dz*.3,R(-.8,.8),R(0,1),R(-.8,.8),.45,.2,.03,0xffffff,en?G1R:0x7ad8ff,.95,0,5,1.5,rnd()*TAU,R(-7,7),0,0);
    E(1,TILE.smoke,x-dx*.35,y,z-dz*.35,-dx*.5,R(.2,.7),-dz*.5,.6,.45,1,0xd8f6ff,0x9ad8ff,.34,0,-.3,1.5,rnd()*TAU,1,0,0)}}
  else if(b.vk=='can'&&tick){E(0,TILE.snow,x,y+.2,z,R(-.7,.7),R(-.1,.7),R(-.7,.7),.55,.28,.06,0xffffff,en?G1R:0x9be8ff,.9,0,1,1.5,rnd()*TAU,R(-4,4),0,0);
   E(0,TILE.dot,x,y,z,R(-.5,.5),R(.3,1.1),R(-.5,.5),.5,.07,.02,0xcfe8ff,en?G1R:0x6ad0ff,.9,-1,.6,0,0,0,0,0)}}
 else if(id==8){EP(0,TILE.cross,x,y,z,0,0,0,L,.52,.52,0xffffff,en?G1R:0xff7ab8,.9,.9,0,0,Math.sin(t*.6)*.25,0,0,0);
  if(tick){E(0,TILE.star,x-dx*.3,y+R(-.1,.2),z-dz*.3,R(-.4,.4),R(.3,1),R(-.4,.4),.45,.2,.03,0xffd0ec,en?G1R:0xff7ab8,.9,0,0,1.5,rnd()*TAU,R(-5,5),0,0);
   E(1,TILE.smoke,x-dx*.35,y,z-dz*.35,-dx*.5,R(.3,.8),-dz*.5,.55,.4,.9,0xffc8e0,0xff8ac0,.3,0,-.4,1.5,rnd()*TAU,1,0,0)}}}
function g1Hit(b,e,heal){const id=b.vid,x=e.x,z=e.z,en=!!(b.o&&typeof P0!=='undefined'&&b.o.team!==P0.team);
 if(id==0){for(let i=0,n=N(7);i<n;i++){const a=rnd()*TAU,s=R(2,6);E(0,TILE.shard,x,1,z,Math.cos(a)*s,R(.5,3),Math.sin(a)*s,R(.35,.6),.3,.03,0xffffff,en?G1R:0xb46bff,.95,0,9,1.4,rnd()*TAU,R(-9,9),0,0)}ring(x,z,.15,1.6,.32,en?G1R:0xb46bff,.7)}
 else if(id==1){E(0,TILE.hex,x,1,z,0,0,0,.26,1.25,.4,0xffffff,en?G1R:0x3aa6ff,.9,0,0,0,rnd()*TAU,6,0,0);
  for(let i=0,n=N(6);i<n;i++){const a=i/n*TAU;E(0,TILE.dot,x,1,z,Math.cos(a)*R(2.5,4.5),R(.5,2),Math.sin(a)*R(2.5,4.5),.4,.12,.02,0xdaf1ff,en?G1R:0x3aa6ff,1,3,1.5,0,0,0,0,0)}}
 else if(id==2||id==9){const c2=id==2?0xff8a2b:0xb8c8ff;for(let i=0,n=N(6);i<n;i++){const a=rnd()*TAU;E(1,TILE.smoke,x+Math.cos(a)*.5,.3,z+Math.sin(a)*.5,Math.cos(a)*R(1.5,3.5),R(.4,1.2),Math.sin(a)*R(1.5,3.5),R(.55,.9),.45,1.15,id==2?0x9a7a58:0x8a94b0,0x6a6258,.45,0,-.2,2.2,rnd()*TAU,R(-1.5,1.5),0,0)}
  if(id==9)for(let i=0,n=N(5);i<n;i++){const a=rnd()*TAU,s=R(2,5);E(0,TILE.hex,x,1,z,Math.cos(a)*s,R(.5,3),Math.sin(a)*s,.45,.3,.05,0xffffff,en?G1R:0x9ac0ff,.95,0,8,1.4,rnd()*TAU,R(-6,6),0,0)}
  else ring(x,z,.2,2.1,.36,en?G1R:c2,.75)}
 else if(id==3){for(let i=0,n=N(5);i<n;i++)E(1,TILE.smoke,x+R(-.3,.3),.8,z+R(-.3,.3),R(-.8,.8),R(.8,2),R(-.8,.8),R(.6,.95),.5,1.2,0x2a8a84,0x0a3a44,.45,0,-.6,1.6,rnd()*TAU,1.3,0,0);
  for(let i=0,n=N(4);i<n;i++)E(0,TILE.star,x,1.1,z,R(-2,2),R(.5,2.5),R(-2,2),.5,.22,.03,0xffffff,en?G1R:0x4ff0e0,.95,0,3,1.5,rnd()*TAU,R(-6,6),0,0)}
 else if(id==4){for(let i=0,n=N(4);i<n;i++)E(0,TILE.dot,x+R(-.3,.3),.7,z+R(-.3,.3),R(-1,1),R(1.5,3.5),R(-1,1),R(.4,.8),.08,.02,0xffe070,en?G1R:0xff6a10,1,5,0,.6,0,0,0,0)}
 else if(id==6){for(let i=0,n=N(5);i<n;i++){const a=rnd()*TAU,s=R(2,5);E(0,TILE.cres,x,1,z,Math.cos(a)*s,R(.3,2),Math.sin(a)*s,.35,.5,.08,0xffffff,en?G1R:0xaec4ff,.9,0,6,1.5,a,R(-8,8),0,0)}}
 else if(id==7){E(0,TILE.snow,x,1,z,0,0,0,.4,.85,.25,0xffffff,en?G1R:0x8ae8ff,.95,0,0,1,rnd()*TAU,3,0,0);ring(x,z,.15,1.5,.34,en?G1R:0x8ae8ff,.65)}
 else if(id==8){for(let i=0,n=N(heal?6:4);i<n;i++)E(0,i%2?TILE.cross:TILE.star,x+R(-.45,.45),.55,z+R(-.45,.45),R(-.4,.4),R(1.6,3.2),R(-.4,.4),R(.6,1),.24,.05,heal?0xc8ffd0:0xffd0ec,heal?0x40ff70:(en?G1R:0xff7ab8),1,0,0,.8,0,R(-2,2),0,0)}}
function g1End(b,kind){const id=b.vid,x=b.x,z=b.z,en=!!(b.o&&typeof P0!=='undefined'&&b.o.team!==P0.team);if(kind!=1)return;
 if(id==0||id==1||id==3||id==6||id==7||id==8){const tile=id==6?TILE.cres:id==7?TILE.snow:id==8?TILE.cross:id==1?TILE.hex:TILE.shard,
  c=id==0?0xb46bff:id==1?0x3aa6ff:id==3?0x4ff0e0:id==6?0xaec4ff:id==7?0x7ad8ff:0xff7ab8;
  for(let i=0,n=N(5);i<n;i++){const a=rnd()*TAU,s=R(1.5,4.5);E(0,tile,x,.9,z,Math.cos(a)*s,R(.4,2.4),Math.sin(a)*s,R(.35,.6),.3,.04,0xffffff,en?G1R:c,.9,0,8,1.4,rnd()*TAU,R(-8,8),0,0)}}
 else if(id==2||id==9){debris(x,z,6,id==2?0x7a5a3a:0x6a748c);ring(x,z,.15,1.7,.32,en?G1R:(id==2?0xff8a2b:0xb8c8ff),.65)}}
function muzzle(u,a,s){if(!u||u._mf===fr)return;u._mf=fr;const id=u.c.id,ult=isU(u,s)&&!s.tb,p=(id===22&&s.tb)?TURP:pal2(id,ult,u),k=(.6+(s.size||.2)*1.6)*(ult?1.5:1)*(id==2||id==9?1.3:1),x=u.x+Math.cos(a)*.75,z=u.z+Math.sin(a)*.75,y=.95;
 E(0,TILE.flare,x,y,z,0,0,0,.14,k*1.9,k*.7,p.h,p.c,.92,0,0,0,a,0,0,0);   /* スパイクを射出方向に合わせ、白でなくキャラ色の芯にする */
 E(0,TILE.glow,x,y,z,0,0,0,.16,k*1.6,k*2.6,p.c,p.c,.7,0,0,0,0,0,0,0);
 const n=N(ult?9:5);for(let i=0;i<n;i++){const aa=a+R(-.45,.45),s2=R(4,11)*(ult?1.3:1);E(0,TILE.streak,x,y,z,Math.cos(aa)*s2,R(-.4,.9),Math.sin(aa)*s2,R(.12,.28),R(.05,.09),.015,p.h,p.c,1,0,3,1.5,0,0,R(.06,.11),0)}
 if(ult)ring(u.x,u.z,.3,2.4,.4,p.c,.7);
 if(id<=9)g1Muzzle(u,a,s,x,z,ult,p);
 if(id==21&&!ult)
 /* id10〜19の発射演出: コンセプトに合わせた粒を足すだけ(色は元のパレット、敵は赤系) */
 if(id==10){for(let i=0,n=N(6);i<n;i++){const aa=a+R(-.7,.7);E(0,TILE.star,x,y,z,Math.cos(aa)*R(1,3),R(.5,2),Math.sin(aa)*R(1,3),R(.35,.6),.26,.04,0xffffff,u.team?0xff6a4a:0xffd23f,.95,0,2,1,rnd()*TAU,R(-6,6),0,0)}E(0,TILE.snow,x,y+.18,z,R(-.4,.4),.7,R(-.4,.4),.55,.42,.14,0xffffff,0xffffff,.85,0,0,1,rnd()*TAU,1.5,0,0)}   /* イヴクロース: 金の星+雪の結晶 */
 if(id==11){for(let i=0,n=N(6);i<n;i++){const aa=a+R(-1,1),l=R(.5,1.2);E(0,TILE.streak,x,y,z,Math.cos(aa)*l,R(-.35,.35),Math.sin(aa)*l,.1,.09,.04,0xffffff,u.team?0xff7a5a:0x8ae6ff,1,0,0,0,0,0,0,1)}}   /* ディザレッジ: 放電の枝 */
 if(id==12){for(let i=0,n=N(5);i<n;i++){const aa=a+R(-.6,.6);E(0,TILE.star,x,y,z,Math.cos(aa)*R(1.5,3.5),R(.3,1.4),Math.sin(aa)*R(1.5,3.5),R(.3,.55),.24,.04,0xffffff,u.team?0xff7a4a:0xffd45a,.95,0,1.5,1,rnd()*TAU,R(-6,6),0,0)}}   /* セイリュウ: 星のかけら */
 if(id==13&&ult){for(let i=0,n=N(10);i<n;i++){const aa=i/n*TAU;E(0,TILE.dot,x+Math.cos(aa)*.9,y+R(-.2,.2),z+Math.sin(aa)*.9,-Math.cos(aa)*2.4,R(-.2,.5),-Math.sin(aa)*2.4,.32,.13,.03,u.team?0xffb08a:0xbfeaff,u.team?0xff3a2a:0x6a4cff,.95,0,0,0,0,0,0,0)}}   /* アンドロメダ必殺: 重力が粒を吸い込む */
 if(id==14){for(let i=0,n=N(5);i<n;i++){const aa=a+R(-.8,.8);E(0,TILE.dot,x,y,z,Math.cos(aa)*R(1,2.6),R(.2,1.2),Math.sin(aa)*R(1,2.6),R(.3,.5),.11,.02,0xffffff,u.team?0xff7a5a:(i%2?0xffd23f:0x37d6c0),.9,0,0,1,0,0,0,0)}}   /* ラ・ゼロ: 糸のきらめき(金+ティール) */
 if(id==15){for(let i=0,n=N(5);i<n;i++){const aa=a+R(-.7,.7);E(0,TILE.hex,x,y,z,Math.cos(aa)*R(1,2.8),R(.3,1.5),Math.sin(aa)*R(1,2.8),R(.35,.6),.3,.06,0xffffff,u.team?0xff7a5a:0xa87bff,.9,0,1.5,1,rnd()*TAU,R(-5,5),0,0)}}   /* カシオペア: 知識の六角形 */
 if(id==16&&!ult){for(let i=0,n=N(6);i<n;i++){const aa=a+R(-.8,.8);E(0,TILE.dot,x,y,z,Math.cos(aa)*R(.8,2.4),R(.8,2.2),Math.sin(aa)*R(.8,2.4),R(.35,.6),.13,.03,0xffffff,u.team?0xff8a7a:(i%2?0xff8ad8:0x8ae8ff),.95,0,7,1,0,0,0,0)}}   /* ミントウサギ: アイスのしずく */
 if(id==17&&!ult){E(0,TILE.snow,x,y+.12,z,R(-.3,.3),.8,R(-.3,.3),.5,.4,.13,0xffffff,u.team?0xffb0a0:0x8fe4ff,.9,0,0,1,rnd()*TAU,2,0,0);E(0,TILE.cres,x,y,z,Math.cos(a)*1.6,.4,Math.sin(a)*1.6,.3,.42,.1,0xffffff,u.team?0xff6a4a:0x8fe4ff,.85,0,0,1.5,rnd()*TAU,3,0,0)}   /* マヒル: 雪の結晶+月の欠片 */
 if(id==18){for(let i=0,n=N(4);i<n;i++){const aa=a+R(-.7,.7);E(0,TILE.cres,x,y,z,Math.cos(aa)*R(1.2,3),R(.2,1.2),Math.sin(aa)*R(1.2,3),R(.3,.5),.36,.07,0xffffff,u.team?0xff6a4a:0x38d4ff,.9,0,0,1.5,rnd()*TAU,R(-5,5),0,0)}}   /* ジゴネビュラ: 三日月の欠片 */
 if(id==19&&ult){for(let i=0,n=N(9);i<n;i++){const aa=a+R(-1,1);E(0,TILE.cres,x,y+R(-.2,.3),z,Math.cos(aa)*R(2,5),R(.5,2.2),Math.sin(aa)*R(2,5),R(.4,.7),.44,.09,0xffffff,u.team?0xff6a4a:(i%2?0x9a6cff:0x3a9cff),.9,0,2,1.2,rnd()*TAU,R(-7,7),0,0)}}   /* ジュノサイド必殺: コウモリの羽ばたき(三日月) */
 if(id==21&&!ult)snMuzzle(x,z,a,u.team);
 if(id===20||id===22||id===24||id===25||id===28||id===29){const en=!!u.team,cc=en?[0xff5a4a,0xffb0a0]:id===20?[TA_P,TA_C]:id===22?[JS_B,JS_A]:id===24?[MN_B,0xffffff]:id===25?[GL_B,GL_Y]:id===28?[0x4ab8ff,0xe8fbff]:[0x4ad8ff,0xffd84a];
  for(let i=0,n2=N(ult?6:4);i<n2;i++){const aa=a+R(-.7,.7),s2=R(1.2,3.4);spk(x,y+R(-.15,.25),z,R(.16,.3),cc[i%2],R(.3,.5),Math.cos(aa)*s2,R(.2,1),Math.sin(aa)*s2)}
  if(id===25)for(let i=0,n2=N(3);i<n2;i++)E(0,TILE.snow,x,y,z,Math.cos(a+R(-.5,.5))*R(1.5,3),R(.2,.8),Math.sin(a+R(-.5,.5))*R(1.5,3),R(.4,.65),.26,.08,0xffffff,en?0xffb0a0:GL_B,.95,0,1,1.2,rnd()*TAU,R(-4,4),0,0)}
 if(id===45){const C=nc6Pal(45,nc6Foe(u));for(let i=0,n=N(ult?22:8);i<n;i++){const aa=a+(i/(n-1)-.5)*(ult?TAU:1.3);
   E(1,TILE.dot,x,y,z,Math.cos(aa)*R(1.6,3.6)*(ult?1.7:1),R(.5,2)*(ult?1.6:1),Math.sin(aa)*R(1.6,3.6)*(ult?1.7:1),R(.34,.56),ult?.62:.44,.08,C.d,C.d,.96,0,2.6,1.15,aa,R(-7,7),0,0);
   E(0,TILE.cres,x,y+.08,z,Math.cos(aa)*R(1.2,2.8)*(ult?1.6:1),R(.7,2.2),Math.sin(aa)*R(1.2,2.8)*(ult?1.6:1),R(.36,.58),ult?.7:.5,.08,i%2?C.b:C.a,C.d,.95,0,2.2,1.15,aa+1.4,R(-8,8),0,0)}
  ring(u.x,u.z,.22,ult?4.6:1.8,.5,C.a,.92);if(ult){ring(u.x,u.z,.14,3.4,.7,C.b,.8,.08);flash(u.x,u.z,C.a,2.3);burst(u.x,1,u.z,C.b,24)}}
 if(id===44){const C=nc6Pal(44,nc6Foe(u));for(let i=0,n=N(ult?24:8);i<n;i++){const aa=a+(i/(n-1)-.5)*(ult?TAU:1.4);
   E(0,TILE.shard,x,y,z,Math.cos(aa)*R(2.4,5)*(ult?1.8:1),R(.4,2)*(ult?1.7:1),Math.sin(aa)*R(2.4,5)*(ult?1.8:1),R(.32,.54),ult?.85:.48,.07,i%2?C.b:C.a,C.d,.97,0,3,1.15,aa,R(-9,9),0,0)}
  ring(u.x,u.z,.2,ult?5.2:1.7,.48,C.a,.9);if(ult){ring(u.x,u.z,.14,3.8,.68,C.w,.8,.08);flash(u.x,u.z,C.a,2.2);burst(u.x,1,u.z,C.b,26)}}
 if(id===43){const C=nc6Pal(43,nc6Foe(u));for(let i=0,n=N(ult?26:8);i<n;i++){const aa=a+(i/(n-1)-.5)*(ult?2.1:1.5);
   E(0,TILE.shard,x,y,z,Math.cos(aa)*R(2.2,4.6)*(ult?2.0:1),R(.4,1.8)*(ult?1.7:1),Math.sin(aa)*R(2.2,4.6)*(ult?2.0:1),R(.34,.55),ult?.95:.46,.08,i%2?C.b:C.a,C.d,.97,0,2.2,1.15,aa,R(-7,7),0,0)}
  ring(u.x,u.z,.25,ult?5.6:2,.55,C.a,.95);if(ult){ring(u.x,u.z,.18,4.1,.75,C.b,.85,.08);ring(u.x,u.z,.4,7.2,.5,C.w,.6,.12);flash(u.x,u.z,C.a,2.6);burst(u.x,1,u.z,C.b,30);sparks(u.x,1,u.z,C.w,24,10,8,.07)}}
 if(id==4||id==2||id==9)return;flash(x,z,p.c,ult?1.4:.7)}
const WDM={};
function bInit(b,u,s,a){const id=u.c.id;b.vid=id;b.isS=isU(u,s)&&!s.tb;const p=(id===22&&s.tb)?TURP:pal2(id,b.isS,u);b.vc=p;b.ta=0;b.tc=tcol(u);
 const m=b.m;b.vk=s.bats?'bats':s.orb?'orbit':s.grav?'grav':s.lob?(s.can||s.melt?'can':s.gm?'die':'lob'):s.cone?'cone':s.cloud?(id===48?'storm':'cloud'):s.blade?'blade':s.star?'star':s.fl?'flame':(id==2||id==9)?'punch':'orb';
 if(id===18)b.vk=s.lob?'shiriB':'shiriS';
 if(id===20)b.vk=s.bh?'taraC':'tarot';
 if(id===24)b.vk=b.isS?'mSup':'mCan';if(id===25)b.vk=b.isS?'gWave':'gSnow';if(id===25&&!b.isS&&s.wall&&s.n>1)b.gsp=s.w/(s.n-1);   /* ゲイル通常攻撃：となりの雪玉との間隔(雪玉の大きさをこれに合わせて、くっつかないようにする) */   /* マンディ：通常=水色の玉+彗星の尾 / 必殺=緑の頭+銀河の尾 */
 if(id===22&&s.scrappy)b.vk='scrap';   /* ジェシー：投げるがらくた */
 if(id===22&&!s.scrappy&&!s.tb)b.vk='jstar';   /* ジェシー：通常攻撃(跳ね返りの弾も)=水色のクリスタルの星 + うす紫のオーラ。タレットの弾(s.tb)はオレンジの玉のまま */
 if(id===21)b.vk=s.storm?'nightO':'pebble';   /* スナネム：通常=影の獣(黒い煙・青い目・鎖) / 必殺=黒い夢の玉(山なり) */   /* タラ：通常=タロットカード / 必殺=紫のカード(山なり) */   /* シリウス：まっすぐ=シャドーストライク(三日月) / 山なり=スターボム(トゲ星) */
 if(s.fnxA)b.vk='fnx';if(s.fnx)b.vk='fnxO';   /* フィンクス：通常弾=三角のかけら(3Dは script.js の mkFnxBolt) / 必殺=時計の玉 */
 if(s.ray)b.vk='ray';
 if(id===30)b.vk='chr';   /* クロノア：交差する光弾 */
 if(id===31)b.vk='ven';   /* ヴェネラ：毒のダート */
 if(id===32)b.vk='wire';
 if(id>=38&&id<=45)nc6Fx(b,u,s,a);if(id===46){b.vk='water';const f=nc6Foe(u),k=f?1:0;m.geometry=WG;m.material=waterMat(f);m.rotation.y=Math.PI/2-a;m.scale.set(m.scale.x*1.35,m.scale.x*1.35,m.scale.x*3.2)}if(id===25||id===44){m.visible=true;m.geometry=IG;m.material=iceMat(nc6Foe(u));m.rotation.y=Math.PI/2-a;m.scale.set(.17,.11,.55)}if(id===31){m.visible=true;m.geometry=WG;m.material=poisonMat(nc6Foe(u));m.rotation.y=Math.PI/2-a;m.scale.set(.2,.2,.4)}if(id===47){b.vk='puff';m.visible=false}if(id===33)b.vk='swp';if(id===34)b.vk='prt';if(id===35)b.vk=s.evoSup?'evoSup':'evo'+(s.evo||0);if(id===36)b.vk='cres';if(id===37)b.vk='cn';   /* アンカー：ワイヤーのフック */   /* レイの通常弾：3Dの玉は消して、光の弾と尾(rayFx)で描く */
 if(b.vk=='chr'||b.vk=='ven'||b.vk=='wire'||b.vk=='swp'||b.vk=='prt'||b.vk=='evo0'||b.vk=='evo1'||b.vk=='evo2'||b.vk=='cres'||b.vk=='orb'||b.vk=='ray'||b.vk=='flame'||b.vk=='punch'||b.vk=='orbit'||b.vk=='grav'||b.vk=='shiriS'||b.vk=='shiriB'||b.vk=='jstar'||b.vk=='mCan'||b.vk=='mSup'||b.vk=='gSnow'||b.vk=='gWave'){m.visible=false}
 if(b.vk=='pebble'){m.visible=false;snInit(b)}   /* スナネムの通常弾：3Dの小石は消して、影のかたまり(snFx)で描く */
 if(b.vk=='punch'){b.pa=a}
 if(b.vk!='flame'&&!s.child)muzzle(u,a,s)}
/* ---------- キラキラ(4方向の星) ---------- */
function spk(x,y,z,sz,c,life,vx,vy,vz){E(2,CT.spk,x,y,z,vx||0,vy||0,vz||0,life,sz,sz*.15,c,c,1,0,0,1,rnd()*.8-.4,R(-2,2),0,0)}
/* ---------- コスモ：通常攻撃=惑星3種(輪っか/土星/縞) が回りながら進む / 必殺弾=リング付きブラックホール ---------- */
function orbitFx(b,dt,L){const x=b.x,z=b.z,y=b.m.position.y,k=Math.max(.5,b.m.scale.x/.2),t=lt,EN=!!(b.o&&b.o.team),RO=EN?8:0,K=(a,c)=>EN?c:a;
 if(b.vk=='orbit'){const pk=(b.pk||0)%3,D=.55*k+.15,S=D*2.13,G=K([0x5a5cff,0x42a0ff,0x3a86ff],[0xff3a30,0xff5a2e,0xff2e44])[pk];   /* D=惑星の直径(進むほど大きくなる) */
  EP(1,TILE.glow,x,y-.45,z+D*.25,0,0,0,L,D*1.7,D*1.7,K(0x2a0a40,0x400808),K(0x2a0a40,0x400808),.32,.32,0,0,0,0,0,0);                 /* 地面のうすい影 */
  EP(0,TILE.glow,x,y,z,0,0,0,L,D*2.8,D*2.8,G,G,1,1,0,0,0,0,0,0);                                          /* 青むらさきの外光 */
  EP(0,TILE.glow,x,y,z,0,0,0,L,D*1.7,D*1.7,K(0x7ad8ff,0xff9a7a),K(0x7ad8ff,0xff9a7a),.38,.38,0,0,0,0,0,0);
  EP(2,pk+RO,x,y,z,0,0,0,L,S,S,0xffffff,0xffffff,1,1,0,0,0,0,0,0);                                                  /* 惑星本体 */
  EP(0,TILE.ring,x,.12,z,0,0,0,L,D*2.3,D*2.3,G,G,.32,.32,0,0,t*2.2,0,0,2);                                          /* 足もとの軌道リング */
  if(b.ta>.04){b.ta=0;const a=rnd()*TAU,d=D*R(.55,.95);
   spk(x+Math.cos(a)*d,y+Math.sin(a)*d*.6,z+Math.sin(a)*d*.4,R(.2,.36)*(.7+.3*k),rnd()<.3?0xffe9b8:K(0xdff8ff,0xffeee8),R(.35,.55));
   E(0,TILE.dot,x+R(-.4,.4),y+R(-.3,.3),z+R(-.4,.4),R(-.3,.3),R(-.2,.4),R(-.3,.3),R(.5,.8),.1,.03,K(0x7af0ff,0xffa070),K(0x3a7cff,0xff3a2a),.9,0,0,.5,0,0,0,0);
   E(0,TILE.glow,x,y,z,R(-.2,.2),R(-.1,.3),R(-.2,.2),R(.3,.5),D*.9,.05,G,G,.4,0,0,2,0,0,0,0);
   E(0,TILE.dot,x-b.vx*.07,y+R(-.15,.15),z-b.vz*.07,-b.vx*.14,R(-.1,.25),-b.vz*.14,R(.35,.6),.13,.02,K(0xbfeaff,0xffc0a8),G,.85,0,0,1.2,0,0,0,0)}}   /* 惑星の尾に残る星のちり */
 else{
  EP(0,TILE.glow,x,y,z,0,0,0,L,4.2,4.2,K(0x5a3cff,0xff2a1a),K(0x5a3cff,0xff2a1a),.6,.6,0,0,0,0,0,0);                                    /* むらさきの後光 */
  EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.8,.8,K(0xa05cff,0xff6a3a),K(0x4a6cff,0xff2a1a),.34,.34,0,0,0,0,.17,0);                           /* 進んだ跡のむらさき */
  EP(2,CT.bhc+RO,x,y,z,0,0,0,L,2.5,2.5,0xffffff,0xffffff,1,1,0,0,-t*6,0,0,0);                                       /* 渦(回転) */
  EP(2,CT.bhr+RO,x,y,z,0,0,0,L,2.9,2.9,0xffffff,0xffffff,1,1,0,0,Math.sin(t*3.1)*.12,0,0,0);                        /* リング(ゆらゆら) */
  EP(0,TILE.glow,x,y,z,0,0,0,L,3,3,K(0x3ad8ff,0xff7a3a),K(0x3ad8ff,0xff7a3a),.16,.16,0,0,0,0,0,0);
  if(b.ta>.03){b.ta=0;const a=rnd()*TAU,d=R(.5,1.5);
   E(0,TILE.dot,x+Math.cos(a)*d,y+R(-.4,.4),z+Math.sin(a)*d,-b.vx*.1,R(-.1,.25),-b.vz*.1,R(.5,.85),R(.1,.2),.03,K(0x9ffaff,0xffb08a),K(0x3a9cff,0xff3a1a),1,0,0,0,0,0,0,0);
   if(rnd()<.35)spk(x+Math.cos(a)*d,y+R(-.3,.3),z+Math.sin(a)*d,R(.16,.28),K(0xbff8ff,0xffd0c0),R(.3,.5),-b.vx*.08,0,-b.vz*.08);
   E(0,TILE.streak,x+Math.cos(a)*d,y,z+Math.sin(a)*d,-Math.sin(a)*2.6-Math.cos(a)*1.6,R(-.1,.3),Math.cos(a)*2.6-Math.sin(a)*1.6,R(.3,.45),.09,.03,K(0xbfeaff,0xffc0a8),K(0x6a4cff,0xff3a2a),.9,0,0,0,0,0,0,1)}}}   /* 降着円盤を回りながら吸い込まれる粒 */
/* ---------- コスモ：グラビティエリア = うずまく渦(1枚のシェーダ板) ---------- */
const VM=new Set();let vgeo=null;
const VVS=`varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const VFS=`uniform float uT;uniform float uA;uniform float uE;varying vec2 vP;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){vec2 p=vP;float d=length(p);if(d>1.5)discard;float a=atan(p.y,p.x);
 float ph=a*2.+d*5.2-uT*1.5;float arm=.5+.5*sin(ph);arm*=arm;
 float arm2=.5+.5*sin(a*3.-d*7.+uT*.9+1.7);arm2*=arm2;
 float cz=smoothstep(0.,.3,d);arm=mix(.35,arm,cz);arm2=mix(.35,arm2,cz);
 float fl=smoothstep(0.,.9,d);
 vec3 col=vec3(.02,.025,.1);
 col+=vec3(.1,.24,.66)*arm*(.3+.9*fl);
 col+=vec3(.46,.2,.86)*arm2*(.16+.24*(1.-fl));
 col+=vec3(.16,.72,1.)*pow(arm,4.)*.55*fl;
 col+=vec3(.25,.55,1.)*exp(-pow((d-.55)/.012,2.))*.3;
 #ifndef LOW
 vec2 g=floor(p*34.);vec2 fc=fract(p*34.)-.5+(vec2(hs(g+3.1),hs(g+9.7))-.5)*.5;float hh=hs(g);
 col+=vec3(.75,.92,1.)*smoothstep(.15,0.,length(fc))*step(.93,hh)*(.5+.5*sin(uT*3.+hh*60.))*smoothstep(.06,.3,d);
 #endif
 col*=mix(.2,1.,smoothstep(.04,.42,d));
 float inn=smoothstep(1.,.962,d);
 float k=.5+.5*cos(a+.9-uT*.35);vec3 rc=mix(vec3(.88,1.,1.),vec3(.8,.58,1.),pow(k,1.5));
 float rim=exp(-pow((d-.94)/.042,2.)),r2=exp(-pow((d-.855)/.022,2.))*.5,ha=exp(-pow((d-.96)/.17,2.));
 vec2 fq=vec2(abs(p.x)-.97,p.y);float L1=abs(fq.x)/.5+abs(fq.y)/.085;
 float fs=pow(max(0.,1.-L1),1.4)*1.1+exp(-L1*2.6)*.22;fs*=.85+.15*sin(uT*4.);
 vec3 C=col*inn*.92+rc*rim*1.1+rc*r2*.55+vec3(.3,.55,1.)*ha*.36+vec3(.85,1.,1.)*fs;
 float A=clamp(inn*.92+rim+r2*.5+fs*.8,0.,1.);
 if(uE>.5){float w=min(C.r,min(C.g,C.b));vec3 q=C-w;C=vec3(q.b*1.1+q.r*.3,q.g*.42+q.r*.15,q.r*.3)+w*vec3(1.,.82,.78);}   /* 敵の渦: 青→赤(白い部分は白のまま) */
 gl_FragColor=vec4(C*uA,A*uA);}`;
function vortex(){const m=new T.Mesh(vgeo||(vgeo=new T.PlaneGeometry(3,3)),new T.ShaderMaterial({uniforms:{uT:{value:0},uA:{value:0},uE:{value:0}},vertexShader:VVS,fragmentShader:(lowEnd?'#define LOW\n':'')+VFS,transparent:true,depthWrite:false,premultipliedAlpha:true,side:T.DoubleSide}));
 m.rotation.x=-PI/2;m.renderOrder=-4;m.frustumCulled=false;VM.add(m);gs.add(m);return m}
function magTick(q,dt){const EN=!!(q.o&&q.o.team),K=(a,c)=>EN?c:a,x=q.x,z=q.z,r=q.r,age=q.t0-q.t,bn=Math.min(1,age*2.6+.05),ed=1-Math.pow(1-bn,3),f=ed*Math.min(1,q.t*2),L=dt*1.7;
 if(!q.fx){q.fx=vortex();q.fx.position.set(x,.05,z)}
 const m=q.fx,sc=r*(.3+.7*ed);m.scale.set(sc,sc,1);m.material.uniforms.uT.value=lt+q.x*.7;m.material.uniforms.uA.value=f;m.material.uniforms.uE.value=EN?1:0;
 if(rnd()<dt*34*f){const a=rnd()*TAU,rr=r*R(.55,.95),sp=rr*1.1,c=rnd()<.5?K(0x7af0ff,0xff9060):K(0xc6a0ff,0xff5060);E(0,TILE.dot,x+Math.cos(a)*rr,.12,z-Math.sin(a)*rr,-Math.sin(a)*sp-Math.cos(a)*rr*.5,R(.1,.4),-Math.cos(a)*sp+Math.sin(a)*rr*.5,R(.6,.9),.13,.02,c,c,.9,0,0,0,0,0,0,0)}
 if(rnd()<dt*9*f){const a=rnd()*TAU,rr=r*R(.2,.92);spk(x+Math.cos(a)*rr,R(.2,.9),z-Math.sin(a)*rr,R(.3,.55),rnd()<.5?0xffffff:K(0x9be8ff,0xffb0a0),R(.4,.7),0,R(.2,.6),0)}
 if(rnd()<dt*18*f){const a=rnd()*TAU,rr=r*R(.78,1),sp=rr*1.5;E(0,TILE.streak,x+Math.cos(a)*rr,.32,z-Math.sin(a)*rr,-Math.sin(a)*sp-Math.cos(a)*rr*.9,R(.05,.3),-Math.cos(a)*sp+Math.sin(a)*rr*.9,R(.35,.55),.09,.03,K(0xbfeaff,0xffc0a8),K(0x6a4cff,0xff3a2a),.9,0,0,0,0,0,0,1)}}   /* ふちから渦へ吸い込まれる光の筋 */
function magEnd(q){if(q.fx){gs.remove(q.fx);VM.delete(q.fx);q.fx.material.dispose();q.fx=null}const EN=!!(q.o&&q.o.team);for(let i=0,n=N(12);i<n;i++){const a=i/n*TAU,rr=q.r*R(.7,1);E(0,TILE.streak,q.x+Math.cos(a)*rr,.4,q.z+Math.sin(a)*rr,-Math.cos(a)*rr*2.2,R(.2,.8),-Math.sin(a)*rr*2.2,.34,.1,.03,EN?0xffc0a8:0xbfeaff,EN?0xff3a2a:0x6a4cff,.95,0,0,0,0,0,0,1)}   /* 消える瞬間に中心へ収縮する */
 ring(q.x,q.z,q.r*.5,q.r*1.2,.4,(q.o&&q.o.team?0xff5a4a:0x6ab4ff),.7);burst(q.x,.4,q.z,(q.o&&q.o.team?0xff8a6a:0x8ad0ff),10)}
/* ---------- ミープル：ゲームマスターのエリア ----------
   見た目：外側に濃い紺のうす暗い円 → その中に明るい青のふち取りの六角形。
   六角形の外周は三角形タイルが1周(上向き・下向きが交互)、すき間は暗い紺。中心は暗い紺で、★(星)。
   描いたテクスチャを床に敷くだけなので、半径は s.r(円の半径)に合わせて拡大縮小される。 */
let GMT=null,gmGeo=null;
function gmTex(){if(GMT)return GMT;const S=1024,C=S/2,cv=document.createElement('canvas');cv.width=cv.height=S;const g=cv.getContext('2d');
 const Rh=C*.905,Rt=Rh*.945,b=Rt/3,s3=Math.sqrt(3)/2;   /* Rh=六角形(ふち)の外接円 / Rt=三角形タイルを並べる六角形 / b=三角形の一辺 */
 const hexPath=r=>{g.beginPath();for(let i=0;i<6;i++){const a=i*PI/3,x=C+Math.cos(a)*r,y=C+Math.sin(a)*r;i?g.lineTo(x,y):g.moveTo(x,y)}g.closePath()};
 /* 1) 外側のうす暗い円(ふちはぼかす) */
 {const h=g.createRadialGradient(C,C,C*.8,C,C,C*.99);h.addColorStop(0,'rgba(54,42,132,.5)');h.addColorStop(.93,'rgba(54,42,132,.46)');h.addColorStop(1,'rgba(54,42,132,0)');g.fillStyle=h;g.beginPath();g.arc(C,C,C*.99,0,TAU);g.fill()}
 /* 2) 六角形の下地：中心ほど暗い紺(三角形のすき間にもこの色が見える) */
 {const d=g.createRadialGradient(C,C,0,C,C,Rh);d.addColorStop(0,'#1a2878');d.addColorStop(.45,'#213488');d.addColorStop(1,'#2e4cac');hexPath(Rh);g.fillStyle=d;g.fill()}
 /* 3) 三角形タイル：正三角形の格子の、いちばん外側の1周(30枚)だけを描く。格子の点は P(i,j) = i*e1 + j*e2 (e2はe1を60°回した向き) */
 const P=(i,j)=>[C+i*b+j*b/2,C-j*b*s3],hd=(i,j)=>Math.max(Math.abs(i),Math.abs(j),Math.abs(i+j)),hs=(a,c)=>{let h=Math.imul(a*374761393+c*668265263+91,1274126177);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296};
 const lerp=(a,c,t)=>a.map((v,i)=>v+(c[i]-v)*t),DEEP=[50,98,222],MID=[58,148,250],LITE=[104,218,255];
 const tris=[];for(let i=-4;i<=3;i++)for(let j=-4;j<=3;j++){
  [[[i,j],[i+1,j],[i,j+1],1],[[i+1,j],[i+1,j+1],[i,j+1],0]].forEach(t=>{const d=t.slice(0,3).map(v=>hd(v[0],v[1])),mx=Math.max(...d);if(mx===3)tris.push(t)})}
 const kk=.84;   /* 縮める割合(すき間の太さ) */
 tris.forEach(t=>{const pts=t.slice(0,3).map(v=>P(v[0],v[1])),cx=(pts[0][0]+pts[1][0]+pts[2][0])/3,cy=(pts[0][1]+pts[1][1]+pts[2][1])/3,up=t[3];
  const tt=Math.max(0,Math.min(1,.5+(-(cy-C)*.5-(cx-C)*.2)/Rt*.5+(hs(t[0][0]+9,t[0][1]+9+up*5)-.5)*.5+(up?.1:-.05))),c=tt<.5?lerp(DEEP,MID,tt*2):lerp(MID,LITE,(tt-.5)*2);
  const q=pts.map(p=>[cx+(p[0]-cx)*kk,cy+(p[1]-cy)*kk]),gr=g.createLinearGradient(0,cy-b*.5,0,cy+b*.5);
  gr.addColorStop(0,'rgb('+lerp(c,[255,255,255],.12).map(Math.round)+')');gr.addColorStop(1,'rgb('+c.map(Math.round)+')');
  g.beginPath();q.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.fillStyle=gr;g.strokeStyle=gr;g.lineWidth=b*.035;g.lineJoin='round';g.fill();g.stroke()});
 /* 4) 六角形のふち：太い明るい青＋内側に細いハイライト */
 g.save();g.shadowColor='rgba(60,160,255,.9)';g.shadowBlur=S*.02;hexPath(Rh);g.strokeStyle='#1d8cff';g.lineWidth=S*.017;g.lineJoin='miter';g.stroke();g.restore();
 hexPath(Rh-S*.011);g.strokeStyle='rgba(150,215,255,.5)';g.lineWidth=S*.003;g.stroke();
 /* 5) 中心：★(5つ角の星)。外側の頂点と内側の頂点を交互に結ぶ。角は丸めて、紺の下地になじむ青で塗る */
 {const Ro=Rh*.42,Ri=Ro*.45,cx=C,cy=C+Ro*.095,pts=[];   /* 星は見た目の重心が少し下にずれるので、ほんの少し下げて中心に置く */
  for(let i=0;i<10;i++){const a=-PI/2+i*PI/5,r=i%2?Ri:Ro;pts.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r])}
  g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();
  const mg=g.createLinearGradient(0,cy-Ro,0,cy+Ro);mg.addColorStop(0,'#3a58d0');mg.addColorStop(1,'#2a40b4');
  g.fillStyle=mg;g.strokeStyle=mg;g.lineWidth=Ro*.07;g.lineJoin='round';g.fill();g.stroke()}
 GMT=new T.CanvasTexture(cv);if(T.sRGBEncoding)GMT.encoding=T.sRGBEncoding;if(T.SRGBColorSpace)GMT.colorSpace=T.SRGBColorSpace;GMT.anisotropy=8;return GMT}
function gmTick(q,dt){const age=q.t0-q.t,bn=Math.min(1,age*3+.05),ed=1-Math.pow(1-bn,3);
 if(!q.fx){const m=new T.Mesh(gmGeo||(gmGeo=new T.PlaneGeometry(2,2)),new T.MeshBasicMaterial({map:gmTex(),transparent:true,depthWrite:false,side:T.DoubleSide}));
  m.rotation.x=-PI/2;m.position.set(q.x,.06,q.z);m.renderOrder=-4;m.frustumCulled=false;VM.add(m);gs.add(m);q.fx=m}
 const m=q.fx,sc=q.r*(.35+.65*ed),pulse=.9+.1*Math.sin(lt*3),end=q.t<1.5?(Math.sin(lt*20)>0?1:.45):1;
 m.scale.set(sc,sc,1);m.rotation.z=(1-ed)*1.4;m.material.opacity=ed*Math.min(1,q.t*2)*pulse*end;
 if(rnd()<dt*12*ed){const a=rnd()*TAU,rr=q.r*R(.1,.9);spk(q.x+Math.cos(a)*rr,R(.2,.9),q.z+Math.sin(a)*rr,R(.3,.5),rnd()<.5?0xffffff:0x9be8ff,R(.4,.7),0,R(.2,.6),0)}
 if(rnd()<dt*11*ed){const a=rnd()*TAU,rr=q.r*R(.15,.95),EN=!!(q.o&&q.o.team);E(0,TILE.hex,q.x+Math.cos(a)*rr,.15,q.z+Math.sin(a)*rr,R(-.2,.2),R(.7,1.6),R(-.2,.2),R(.7,1.1),R(.26,.42),.07,0xffffff,EN?0xff6a4a:(rnd()<.5?0xa87bff:0x6ab4ff),.85,0,-.4,1,rnd()*TAU,R(-2.5,2.5),0,0)}}   /* 知識の六角形が舞い上がる */
function gmEnd(q){if(q.fx){gs.remove(q.fx);VM.delete(q.fx);q.fx.material.dispose();q.fx=null}const EN=!!(q.o&&q.o.team);ring(q.x,q.z,q.r*.5,q.r*1.1,.4,EN?0xff5a4a:0x6ab4ff,.7);burst(q.x,.4,q.z,EN?0xff8a6a:0x8ad0ff,10);
 for(let i=0,n=N(10);i<n;i++){const a=rnd()*TAU,d=R(.2,q.r*.8);E(0,TILE.hex,q.x+Math.cos(a)*d,R(.2,.8),q.z+Math.sin(a)*d,Math.cos(a)*R(.5,1.6),R(1,2.4),Math.sin(a)*R(.5,1.6),R(.6,1),.34,.06,0xffffff,EN?0xff6a4a:0xa87bff,.9,0,3,1,rnd()*TAU,R(-5,5),0,0)}}   /* エリアが閉じる時に六角形が散る */
function bTick(b,dt){tick3(b,dt);if(b.vk=='flame'&&rnd()<dt*16)fire(b.x,b.m.position.y,b.z,R(.3,.5),.3,.6);if(b.o&&b.o.c&&b.o.c.id===11&&rnd()<dt*22){const s=Math.hypot(b.vx,b.vz)||1;zap({x:b.x-b.vx/s*1.5,z:b.z-b.vz/s*1.5},{x:b.x,z:b.z},{w:.7,y:b.m.position.y,life:.07,c:0x3aa0ff})}if(b.vk=='water'&&rnd()<dt*30)drop(b.x,b.m.position.y,b.z,R(-.4,.4),R(-.2,.5),R(-.4,.4),.04,.5,nc6Foe(b.o));const p=b.vc;if(!p)return;const x=b.x,z=b.z,y=b.m.position.y,sc=b.m.scale.x,vk=b.vk,c=p.c,hc=p.h,id=b.vid,sp=Math.hypot(b.vx,b.vz),dx=b.vx/(sp||1),dz=b.vz/(sp||1);b.ta+=dt;const L=dt*1.7;
 if(vk==='water'){E(1,TILE.dot,x,y+.08,z,0,0,0,.06,sc*.7,sc*.5,0xffffff,0xdff4ff,.95,.9,0,0,0,0,0,0);   /* シグレ: 水滴の照り返しと、後ろに落ちるしずく */
  if(Math.random()<dt*40)E(1,TILE.dot,x-dx*.3,y,z-dz*.3,(Math.random()-.5)*.8,.4,(Math.random()-.5)*.8,.35,.14,.05,hc,c,.9,0,9,.5,0,0,0,0);return}
 if(vk==='puff'){if((b.pf=(b.pf||0)+dt)>.03){b.pf=0;for(let i=0;i<2;i++)E(1,TILE.smoke,x+(Math.random()-.5)*sc,y+(Math.random()-.5)*sc*.6,z+(Math.random()-.5)*sc,0,.2,0,.22,sc*2.1,sc*2.6,hc,c,.85,0,0,0,Math.random()*6.28,0,0,0)}return}   /* マイカグモリ: もくもくした雲 */
 if(vk=='ray'){rayFx(b,dt,L);return}
 if(vk=='fnx'){fnxFx(b,dt,L);return}if(vk=='fnxO'){fnxOFx(b,dt,L);return}
 if(vk=='bats'){const EN=!!(b.o&&b.o.team),ac=EN?0xff8a6a:0x9a6cff;E(0,TILE.glow,x,y,z,0,0,0,L,2,2,c,c,.16,0,0,0,0,0,0,0);
  if(b.ta>.035){b.ta=0;const sd=R(-1,1);E(0,TILE.cres,x-dx*.4+dz*sd*.55,y+R(-.15,.3),z-dz*.4-dx*sd*.55,-b.vx*.12,R(.2,.9),-b.vz*.12,R(.3,.5),.36,.08,0xffffff,ac,.85,0,0,1.5,rnd()*TAU,R(-5,5),0,0);   /* 羽ばたきの残像 */
   E(0,TILE.dot,x-dx*.75,y+R(-.2,.25),z-dz*.75,-b.vx*.08,R(-.2,.45),-b.vz*.08,R(.35,.6),.12,.02,ac,c,.8,0,0,1,0,0,0,0)}return}
 if(vk=='orbit'||vk=='grav'){orbitFx(b,dt,L);return}
 if(vk=='shiriS'||vk=='shiriB'){shiriFx(b,dt,L);return}
 if(vk=='tarot'||vk=='taraC'){taraFx(b,dt,L);return}
  if(vk=='pebble'||vk=='nightO'){sandFx(b,dt,L);return}
 if(vk=='jstar'){jFx(b,dt,L);return}
  if(vk=='mCan'){mFx(b,dt,L);return}if(vk=='mSup'){mRay(b,dt,L);return}if(vk=='gSnow'){galeSnow(b,dt,L);return}if(vk=='gWave'){galeWave(b,dt,L);return}
 if(vk=='scrap'){const en=!!(b.o&&b.o.team);E(0,TILE.glow,x,y,z,0,0,0,L,1.1,1.1,en?0xff5a3a:0xffc040,en?0xd02a2a:0xff8a10,.3,0,0,0,0,0,0,0);EP(1,TILE.dot,x,.045,z,0,0,0,L,.8,.8,0x1a1034,0x1a1034,.22,.22,0,0,0,0,0,2);
  if(b.ta>.05){b.ta=0;spk(x,y+.2,z,R(.3,.5),en?0xff8a6a:0xffb13b,R(.4,.7),R(-.8,.8),R(.5,2),R(-.8,.8));
   E(0,TILE.dot,x+R(-.2,.2),y+R(-.2,.2),z+R(-.2,.2),R(-1,1),R(-.5,.5),R(-1,1),R(.25,.45),.09,.02,0xffffff,en?0xff5a3a:0xffb13b,1,0,4,1,0,0,0,0);
   if(rnd()<.6)E(1,TILE.smoke,x,y,z,R(-.3,.3),R(.1,.5),R(-.3,.3),R(.4,.65),.4,.95,0x9aa6b8,0x5a6474,.32,0,0,1.4,rnd()*TAU,R(-1,1),0,0)}return}
 if(id<=9)g1Tick(b,dt,L,dx,dz);
 if(vk=='orb'){const k=Math.max(.12,sc/.2),pr=b.p?1:0;
  E(0,TILE.glow,x,y,z,0,0,0,L,.9*k*2.3,.9*k*2.3,c,c,.55,.55,0,0,0,0,0,0);
  E(0,TILE.glow,x,y,z,0,0,0,L,.9*k*4.4,.9*k*4.4,b.tc,b.tc,.16,.16,0,0,0,0,0,0);
  E(0,TILE.flare,x,y,z,0,0,0,L,.62*k*1.4,.62*k*1.4,0xffffff,hc,.92,.92,0,0,lt*2.6+(b.ph||(b.ph=rnd()*TAU)),0,0,0);
  E(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.5*k*(id==3?1.6:1),.5*k,hc,c,.9,.9,0,0,0,0,(pr?.1:.055),0);
  if(b.ta>.025){b.ta=0;E(0,TILE.streak,x-dx*.22,y,z-dz*.22,-b.vx*.22,R(-.1,.3),-b.vz*.22,R(.22,.36),.34*k,.05,hc,c,.55,0,0,2.2,0,0,.085,0);   /* 残る尾は丸い光でなく方向のあるリボン */
   if(id==0||id==1||id==6||id==10)E(0,TILE.shard,x,y,z,R(-1,1),R(0,1.2),R(-1,1),.3,.28*k,.02,0xffffff,c,.9,0,0,2,rnd()*TAU,R(-6,6),0,0);
   if(id==22)E(0,TILE.star,x,y,z,R(-.6,.6),R(-.2,.7),R(-.6,.6),.38,.24,.04,0xffffff,0xffb13b,.95,0,0,1.6,rnd()*TAU,R(-6,6),0,0);
   if(id==8)E(0,TILE.cross,x,y,z,R(-.4,.4),.6,R(-.4,.4),.45,.2*k,.05,0xffd0e8,c,.8,0,0,1,0,0,0,0);
   if(id==3)E(1,TILE.smoke,x,y,z,R(-.3,.3),R(.1,.5),R(-.3,.3),.6,.5*k,1.1*k,c,0x0a3a44,.35,0,0,1.5,rnd()*TAU,1,0,0);
   if(id==11){const EN=!!(b.o&&b.o.team),ec=EN?0xff7a5a:c;for(let i=0;i<3;i++){const a=rnd()*TAU,l=R(.35,.95);E(0,TILE.streak,x,y,z,Math.cos(a)*l,R(-.3,.3),Math.sin(a)*l,.08,.11,.04,0xffffff,ec,1,0,0,0,0,0,0,1)}   /* 弾のまわりでばちばち放電(敵は赤) */
    if(rnd()<.4)E(0,TILE.dot,x+R(-.3,.3),y+R(-.25,.25),z+R(-.3,.3),R(-1.4,1.4),R(-.4,1),R(-1.4,1.4),R(.18,.32),.09,.02,0xffffff,ec,1,0,5,1,0,0,0,0)}
   if(id==15){const EN=!!(b.o&&b.o.team);E(0,TILE.hex,x,y,z,R(-.7,.7),R(-.2,.7),R(-.7,.7),R(.35,.55),.3,.06,0xffffff,EN?0xff7a5a:0xa87bff,.9,0,1,1.2,rnd()*TAU,R(-5,5),0,0);   /* 知識の六角形を落としながら進む */
    if(rnd()<.5)spk(x+R(-.25,.25),y+R(-.2,.3),z+R(-.25,.25),R(.18,.3),EN?0xffd0c0:0xe8dcff,R(.3,.5),-b.vx*.06,R(.1,.5),-b.vz*.06)}
   if(id==17){const EN=!!(b.o&&b.o.team);E(0,TILE.snow,x,y,z,R(-.6,.6),R(-.2,.6),R(-.6,.6),R(.4,.65),.3,.08,0xffffff,EN?0xffb0a0:0x8fe4ff,.95,0,1,1.2,rnd()*TAU,R(-4,4),0,0);   /* 雪の結晶+月の欠片(敵は赤) */
    if(rnd()<.45)E(0,TILE.cres,x,y,z,-b.vx*.08,R(.1,.6),-b.vz*.08,R(.3,.45),.36,.07,0xffffff,EN?0xff6a4a:0xbff2ff,.85,0,0,1.5,rnd()*TAU,R(-4,4),0,0)}}}
 else if(vk=='flame'){const pr=Math.max(0,Math.min(1,1-b.l/(b.s0||5.2))),wv=FLAME_W*(1.2+.7*pr);   /* 見える炎の幅：根元は細く、先端でも攻撃範囲に近い太さ */
  for(let i=0;i<N(2);i++){const rx=R(-.2,.2),rz=R(-.2,.2);E(0,TILE.flame,x+rx*.25,.8,z+rz*.25,dx*2+rx,R(.6,1.6),dz*2+rz,R(.28,.45),wv*.45,wv*R(1.3,1.7),0xffe9a0,0xff3a06,.95,0,.5,2,rnd()*.5-.25,R(-2,2),0,0)}
  E(0,TILE.glow,x,.8,z,0,0,0,L,wv*1.2,wv*1.9,0xff9a30,0xff5010,.28,0,0,0,0,0,0,0);
  if(rnd()<dt*14)E(1,TILE.smoke,x,.9,z,dx,R(.5,1.2),dz,R(.5,.8),wv*.6,wv*1.2,0x303038,0x18181c,.28,0,-.3,1.3,rnd()*TAU,1,0,0);
  if(rnd()<dt*18)E(0,TILE.dot,x,.9,z,R(-1.5,1.5),R(1,3),R(-1.5,1.5),R(.4,.8),.07,.02,0xffe070,0xff6a10,1,6,0,.5,0,0,0,0)}
 else if(vk=='punch'){const a=b.pa,k=Math.max(.5,sc/.42);
  E(0,TILE.cres,x,.9,z,0,0,0,L,k*(id==2?2.9:2.4),k*(id==2?3.3:2.8),hc,c,.95,0,0,0,a,0,0,2);
  E(0,TILE.cres,x-dx*.25,.88,z-dz*.25,0,0,0,L,k*3.2,k*3.6,c,c,.5,0,0,0,a,0,0,2);
  E(0,TILE.glow,x,.9,z,0,0,0,L,k*2.2,k*2.2,c,c,.28,0,0,0,0,0,0,0);
  if(b.ta>.03){b.ta=0;const side=R(-1,1);E(0,TILE.streak,x+dz*side*.9,.9,z-dx*side*.9,-b.vx*.1,R(0,.6),-b.vz*.1,.25,.08,.02,0xffffff,c,.9,0,0,2,0,0,.14,0);
   E(1,TILE.smoke,x+dz*side,.4,z-dx*side,R(-.4,.4),R(.3,.8),R(-.4,.4),.6,.35,.9,id==2?0x8a6a50:0x8a94b0,0x8a8a90,.3,0,0,1.5,rnd()*TAU,1,0,0)}}
 else if(vk=='star'||vk=='blade'){const bl=vk=='blade',cc=bl?0xe8f0ff:((b.o&&b.o.team)?0xff6a4a:0xffd23f);
  E(0,TILE.glow,x,y,z,0,0,0,L,sc*(bl?5:3.8),sc*(bl?5:3.8),cc,cc,.5,0,0,0,0,0,0,0);
  E(0,TILE.flare,x,y,z,0,0,0,L,sc*3,sc*3,0xffffff,cc,.9,.9,0,0,lt*7+(b.ph||(b.ph=rnd()*TAU)),0,0,0);
  if(b.ta>.03){b.ta=0;E(0,bl?TILE.streak:TILE.star,x,y,z,R(-1,1),R(-.3,.8),R(-1,1),.35,bl?.05:.2,.02,0xffffff,bl?0xaec4ff:0xffa020,.9,0,0,2,rnd()*TAU,R(-8,8),bl?.1:0,0);
   if(bl)E(0,TILE.streak,x,y,z,-b.vx*.4,0,-b.vz*.4,.16,.12,.02,0xffffff,0xff5a6a,.7,0,0,0,0,0,.1,0);
   else{E(0,TILE.streak,x,y,z,-b.vx*.32,0,-b.vz*.32,.2,.16,.03,0xffffff,cc,.85,0,0,0,0,0,.13,0);   /* 星弾の金の尾 */
    if(rnd()<.55)spk(x+R(-.3,.3),y+R(-.25,.35),z+R(-.3,.3),R(.2,.36),(b.o&&b.o.team)?0xffd0c0:(rnd()<.4?0xff9ad8:0xffe9b8),R(.35,.6),-b.vx*.05,R(.1,.6),-b.vz*.05)}}}
 else if(vk=='cone'){E(0,TILE.glow,x,y,z,0,0,0,L,1.4,1.4,0xaaf0ff,0x6ad0ff,.4,0,0,0,0,0,0,0);
  if(b.ta>.03){b.ta=0;E(0,TILE.snow,x,y,z,R(-.6,.6),R(-.2,.6),R(-.6,.6),.55,.28,.1,0xffffff,0x9be8ff,.9,0,0,1.5,rnd()*TAU,R(-4,4),0,0);E(1,TILE.smoke,x,y,z,R(-.3,.3),R(.1,.4),R(-.3,.3),.6,.35,.9,0xd8f6ff,0x9ad8ff,.28,0,0,1.5,rnd()*TAU,1,0,0)}}
 else if(vk=='storm'){const pv=CURH;CURH=0;const Y=stormC(b.o),now=performance.now(),puff=(px,py,pz,vx,vy,vz,life,s1)=>E(1,TILE.smoke,px,py,pz,vx,vy,vz,life,.45,s1,0x17151f,0x050408,.82,0,0,2,rnd()*TAU,R(-1.5,1.5),0,0);
  if(!b.pzs){b.pzs=1;for(let i=0;i<8;i++)puff(x,y,z,dx*R(1,4)+R(-1.5,1.5),R(.2,1.2),dz*R(1,4)+R(-1.5,1.5),R(.35,.65),1.3)}
  if(b.ta>.025){b.ta=0;puff(x-dx*R(.4,1)+R(-.25,.25),y+R(-.15,.25),z-dz*R(.4,1)+R(-.25,.25),R(-.5,.5),R(.2,.8),R(-.5,.5),R(.6,.95),R(1.2,1.7));
   if(rnd()<.35)E(0,TILE.star,x+R(-.5,.5),y+R(-.2,.4),z+R(-.5,.5),R(-2,2),R(0,2),R(-2,2),.22,.26,.03,0xffffff,Y,1,0,4,1,rnd()*TAU,R(-6,6),0,0)}
  if(!(b.pzt>now)){b.pzt=now+110;const g=rnd()*TAU,r=R(.7,1.05);zap({x,y,z},{x:x+Math.cos(g)*r,y:Math.max(.08,y+R(-.8,.4)),z:z+Math.sin(g)*r},{w:.7,c:Y,life:.09})}CURH=pv}
 else if(vk=='cloud'){const EN=!!(b.o&&b.o.team),G1=EN?0xffd0b8:0xfff2d0,G2=EN?0xff4a30:0xffd23f,ac=Math.min(1,sp/26);   /* ac=加速の度合い。速いほど排気が長く太い */
  E(0,TILE.glow,x,y,z,0,0,0,L,1.5,1.5,G1,G2,.38,0,0,0,0,0,0,0);
  E(0,TILE.flame,x-dx*(.3+ac*.35),y,z-dz*(.3+ac*.35),-dx*(1.5+ac*3),R(.2,.7),-dz*(1.5+ac*3),.3,.5+ac*.35,1+ac*.7,0xffffff,G2,.85,0,-.5,2.2,0,0,0,0);   /* ロケットの排気の炎 */
  if(b.ta>.03){b.ta=0;E(0,TILE.star,x,y,z,R(-.8,.8),R(0,1),R(-.8,.8),.5,.24,.04,0xffffff,G2,.95,0,0,2,rnd()*TAU,R(-5,5),0,0);
   E(1,TILE.smoke,x-dx*.35,y,z-dz*.35,-dx*(.6+ac*1.6)+R(-.3,.3),R(.1,.5),-dz*(.6+ac*1.6)+R(-.3,.3),.65,.5,1.15+ac*.6,EN?0xffb8a0:0xffffff,EN?0xff8a70:0xf0e8ff,.42,0,0,1.5,rnd()*TAU,1,0,0);
   if(rnd()<.5)E(0,TILE.snow,x-dx*.5+R(-.3,.3),y+R(-.1,.3),z-dz*.5+R(-.3,.3),-dx*1.2,R(-.2,.5),-dz*1.2,R(.45,.7),.3,.08,0xffffff,EN?0xffc8b8:0xffffff,.9,0,1.2,1.2,rnd()*TAU,R(-3,3),0,0)}}   /* 雪の結晶が舞う */
 else if(vk=='silk'){const EN=!!(b.o&&b.o.team),G2=EN?0xff4a30:0xffd23f;E(0,TILE.glow,x,y,z,0,0,0,L,1.5,1.5,EN?0xffd0b8:0xfff2c0,G2,.45,0,0,0,0,0,0,0);
  E(0,TILE.streak,x-dx*.4,y,z-dz*.4,-b.vx*.3,0,-b.vz*.3,.22,.14,.03,0xffffff,EN?0xff8a6a:0xb8a4ee,.8,0,0,0,0,0,.1,0);   /* 引かれる糸の尾 */
  if(b.ta>.03){b.ta=0;E(0,TILE.star,x,y,z,R(-.8,.8),R(0,1),R(-.8,.8),.5,.22,.04,0xffffff,G2,.95,0,0,2,rnd()*TAU,R(-5,5),0,0);
   E(1,TILE.smoke,x-dx*.3,y,z-dz*.3,R(-.3,.3),R(.1,.4),R(-.3,.3),.6,.4,.95,0xf6f0e0,EN?0xffc8c0:0xd8d0e8,.32,0,0,1.5,rnd()*TAU,1,0,0);
   if(rnd()<.5)E(0,TILE.dot,x+R(-.3,.3),y+R(-.2,.3),z+R(-.3,.3),-b.vx*.07,R(.1,.6),-b.vz*.07,R(.35,.55),.11,.02,0xffffff,EN?0xff8a6a:0xb8a4ee,.9,0,0,1.2,0,0,0,0)}}
 else if(vk=='die'){const EN=!!(b.o&&b.o.team);
  E(0,TILE.glow,x,y,z,0,0,0,L,1.5,1.5,EN?0xff8a6a:0x6ab4ff,EN?0xff3a2a:0x8a6aff,.4,0,0,0,0,0,0,0);
  EP(0,TILE.hex,x,y,z,0,0,0,L,1.25,1.25,0xffffff,EN?0xff6a4a:0xa87bff,.55,.55,0,0,lt*3.2,0,0,0);   /* 回る知識の六角形 */
  if(b.ta>.04){b.ta=0;spk(x+R(-.2,.2),y+R(-.2,.2),z+R(-.2,.2),R(.2,.4),rnd()<.5?0xffffff:(EN?0xffc8b8:0x9be8ff),.4,R(-.5,.5),R(.2,.8),R(-.5,.5));
   E(0,TILE.hex,x,y,z,R(-.6,.6),R(-.1,.6),R(-.6,.6),R(.4,.6),.3,.06,0xffffff,EN?0xff7a5a:0xa87bff,.85,0,1,1.2,rnd()*TAU,R(-5,5),0,0)}}
 else if(vk=='chr'){chrFx(b,dt,L)}
 else if(vk=='ven'){venFx(b,dt,L)}
 else if(vk=='wire'){wireFx(b,dt,L)}
 else if(vk=='swp'){nc5Fx(b,dt,L,SWC(!!(b.o&&b.o.team)),'swap')}
 else if(vk=='prt'){nc5Fx(b,dt,L,PRC(!!(b.o&&b.o.team)),'portal')}
 else if(vk=='evo0'||vk=='evo1'||vk=='evo2'||vk=='evoSup'){evoFx(b,dt,L)}
 else if(vk=='cres'){cresFx(b,dt,L)}
 else if(vk=='cn'){cnFx(b,dt,L)}
 else if(vk=='nc6'){nc6Tick(b,dt)}
 else if(vk=='lob'||vk=='can'){const can=vk=='can',big=b.big,mC=b.o&&b.o.team?0xff6a5a:0x6adfff,mS=b.o&&b.o.team?0xff9a8a:0x8ae8ff;   /* ミントウサギの通常攻撃：敵は赤 */
  E(0,TILE.glow,x,y,z,0,0,0,L,can?1.6:(big?2.2:1.2),can?1.6:(big?2.2:1.2),can?mC:0xff9a30,can?mC:0xff6010,.35,0,0,0,0,0,0,0);
  if(b.ta>.03){b.ta=0;if(can){const EN=!!(b.o&&b.o.team);E(0,TILE.snow,x,y,z,R(-.5,.5),R(-.2,.4),R(-.5,.5),.6,.32,.1,0xffffff,mS,.95,0,0,1.5,rnd()*TAU,R(-4,4),0,0);
    E(0,TILE.dot,x+R(-.25,.25),y-.15,z+R(-.25,.25),R(-.4,.4),R(-1.2,-.4),R(-.4,.4),R(.4,.65),.14,.04,0xffffff,EN?0xff8a7a:(rnd()<.5?0xff8ad8:0x8ae8ff),.95,0,8,.6,0,0,0,0);   /* とけたアイスのしずくが落ちる */
    if(rnd()<.5)spk(x+R(-.3,.3),y+R(-.1,.35),z+R(-.3,.3),R(.2,.34),EN?0xffd0c0:(rnd()<.5?0xffc8ec:0xffffff),R(.35,.55),R(-.5,.5),R(.2,.8),R(-.5,.5))}
   else{E(0,TILE.dot,x,y+.25,z,R(-1,1),R(1,3),R(-1,1),.35,.12,.02,0xffffff,0xffa020,1,8,0,.5,0,0,0,0);E(1,TILE.smoke,x,y,z,R(-.3,.3),R(.1,.4),R(-.3,.3),.7,big?.6:.4,big?1.5:1,0x808088,0x303038,.32,0,0,1.5,rnd()*TAU,1,0,0)}}}}
function bHit(b,e,heal){hit3(b,e.x,e.z);{const i=b.o&&b.o.c&&b.o.c.id;if(i==7||i==25||i==44)shatter(e.x,1,e.z,nc6Foe(b.o))}if(b.vk=='water'){splash(e.x,1,e.z,1,nc6Foe(b.o));return}if(b.vk=='swp'||b.vk=='prt'){const C=b.vk=='swp'?SWC(!!(b.o&&b.o.team)):PRC(!!(b.o&&b.o.team));nc5Pop(e.x,e.z,C,1);return}if(b.vk=='evo0'||b.vk=='evo1'||b.vk=='evo2'){evoPop(e.x,e.z,EVC(!!(b.o&&b.o.team),+b.vk[3]),1);return}if(b.vk=='cres'){cresPop(e.x,e.z,!!(b.o&&b.o.team),1);return}if(b.vk=='cn'){cnPop(e.x,e.z,!!(b.o&&b.o.team),1);return}if(b.vk=='nc6'){nc6Pop(b,0);return}if(b.vk=='ray'){rayImp(b,e);return}if(b.vk=='fnx'){fnxImp(b,e);return}if(b.vk=='pebble'){snHit(b,e.x,e.z);return}if(b.vk=='gSnow'){galePop(e.x,e.z,.9,!!(b.o&&b.o.team));return}if(b.vk=='gWave'){galeWaveHit(e.x,e.z,!!(b.o&&b.o.team));return}if(b.vk=='flame'){for(let i=0;i<N(2);i++)E(0,TILE.flame,e.x+R(-.2,.2),.8,e.z+R(-.2,.2),R(-.5,.5),R(1,2.5),R(-.5,.5),.4,.4,.9,0xffe08a,0xff3a06,.9,0,-1,1,0,0,0,0);if(b.vid==4)g1Hit(b,e,heal);return}const x=e.x,z=e.z,p=b.vc||pal(-1),c=heal?0x6dff7a:p.c,id=b.vid;
 E(0,TILE.flare,x,1,z,0,0,0,.16,1.6,.5,p.h,c,.95,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,1,z,0,0,0,.2,1.2,2.4,c,c,.62,0,0,0,0,0,0,0);
 ring(x,z,.12,1.05,.3,c,.5);   /* 着弾の地面波紋(当たり判定とは無関係の見た目のみ) */
 sparks(x,1,z,heal?0x6dff7a:p.h,b.vk=='punch'?12:7,7,5,.07);burst(x,1,z,c,b.vk=='punch'?8:5);
 if(b.vk=='orbit')for(let i=0,n=N(4);i<n;i++)spk(x+R(-.3,.3),R(.7,1.3),z+R(-.3,.3),R(.3,.5),(b.o&&b.o.team?0xffeee8:0xdff8ff),.4,R(-2,2),R(1,3),R(-2,2));
 {const EN=!!(b.o&&b.o.team);
  if(id==10)for(let i=0,n=N(7);i<n;i++){const a=rnd()*TAU,s=R(2,5.5);E(0,i%2?TILE.star:TILE.snow,x,1,z,Math.cos(a)*s,R(1,3.5),Math.sin(a)*s,R(.45,.75),.3,.05,0xffffff,EN?0xff7a4a:(i%2?0xffd23f:0xffffff),.95,0,6,1,rnd()*TAU,R(-6,6),0,0)}   /* 金の星と雪が弾ける */
  if(id==12)for(let i=0,n=N(6);i<n;i++){const a=rnd()*TAU,s=R(2,5);E(0,TILE.star,x,1,z,Math.cos(a)*s,R(1,3.5),Math.sin(a)*s,R(.4,.7),.3,.05,0xffffff,EN?0xff7a4a:(i%3?0xffd45a:0xff9ad8),.95,0,5,1,rnd()*TAU,R(-6,6),0,0)}   /* 星弾が弾ける */
  if(id==14){ring(x,z,.15,1.35,.32,EN?0xff6a4a:0xffd23f,.85);for(let i=0,n=N(7);i<n;i++){const a=rnd()*TAU,s=R(1.5,4.5);E(0,TILE.dot,x,.95,z,Math.cos(a)*s,R(.8,3),Math.sin(a)*s,R(.4,.65),.12,.02,0xffffff,EN?0xff8a6a:(i%2?0xb8a4ee:0x37d6c0),.95,0,6,1.2,0,0,0,0)}}   /* 糸が絡みつく */
  if(id==15)for(let i=0,n=N(6);i<n;i++){const a=rnd()*TAU,s=R(1.8,4.8);E(0,TILE.hex,x,1,z,Math.cos(a)*s,R(1,3.4),Math.sin(a)*s,R(.45,.7),.34,.06,0xffffff,EN?0xff7a5a:0xa87bff,.95,0,6,1,rnd()*TAU,R(-6,6),0,0)}   /* 六角形が散る */
  if(id==16){ring(x,z,.15,1.5,.35,EN?0xff6a5a:0xff8ad8,.8);for(let i=0,n=N(9);i<n;i++){const a=rnd()*TAU,s=R(1.5,5);E(0,TILE.dot,x,.85,z,Math.cos(a)*s,R(1.5,4.5),Math.sin(a)*s,R(.45,.75),.15,.04,0xffffff,EN?0xff8a7a:(i%2?0xff8ad8:0x8ae8ff),.95,0,9,.7,0,0,0,0)}}   /* アイスが飛び散る */
  if(id==17)for(let i=0,n=N(7);i<n;i++){const a=rnd()*TAU,s=R(2,5.5);E(0,i%2?TILE.snow:TILE.shard,x,1,z,Math.cos(a)*s,R(1,3.8),Math.sin(a)*s,R(.45,.75),.3,.05,0xffffff,EN?0xffb0a0:0x8fe4ff,.95,0,7,1,rnd()*TAU,R(-6,6),0,0)}   /* 氷の結晶が砕ける */
  if(id==19)for(let i=0,n=N(6);i<n;i++){const a=rnd()*TAU,s=R(2,5.5);E(0,TILE.cres,x,1,z,Math.cos(a)*s,R(.8,3.2),Math.sin(a)*s,R(.4,.65),.42,.08,0xffffff,EN?0xff6a4a:(i%2?0x9a6cff:0x3a9cff),.95,0,4,1.2,rnd()*TAU,R(-7,7),0,0)}}   /* コウモリの爪痕 */
 if(heal){for(let i=0;i<N(4);i++)E(0,TILE.cross,x+R(-.4,.4),.6,z+R(-.4,.4),0,R(1.5,3),0,.7,.22,.08,0xc8ffd0,0x40ff70,1,0,0,1,0,0,0,0)}
 if(b.vk=='punch'){ring(x,z,.2,1.8,.3,c,.8);E(0,TILE.rays,x,1,z,0,0,0,.22,1,3.2,0xffffff,c,.9,0,0,0,rnd()*TAU,0,0,0)}
 if(id==7||b.vk=='cone')for(let i=0;i<N(6);i++)E(0,TILE.shard,x,1,z,R(-3,3),R(1,4),R(-3,3),.5,.2,.04,0xffffff,0x7ad8ff,1,0,10,1,rnd()*TAU,R(-6,6),0,0);
 if(id==11)zapHit(x,z);
 if(b.vk=='shiriS'||b.vk=='shiriB')shiriPop(x,z,.85,!!(b.o&&b.o.team));
 if(b.vk=='tarot')taraPop(x,z,1,!!(b.o&&b.o.team));
 if(b.vk=='jstar')jPop(x,z,.9,!!(b.o&&b.o.team));
 if(b.vk=='chr')chrPop(x,z,!!(b.o&&b.o.team));
 if(b.vk=='ven')venPop(x,z,!!(b.o&&b.o.team));
 if(b.vk=='wire')wirePop(x,z,!!(b.o&&b.o.team));
 if(b.vk=='swp')nc5Pop(x,z,SWC(!!(b.o&&b.o.team)));
 if(b.vk=='prt')nc5Pop(x,z,PRC(!!(b.o&&b.o.team)));
if(b.vk=='mCan')mDrop(x,z,.9,!!(b.o&&b.o.team));if(b.vk=='mSup')mPop(x,z,1.5,!!(b.o&&b.o.team));
 if(id<=9)g1Hit(b,e,heal);
 flash(x,z,c,.6)}
/* ---------- ゲイル ----------
   通常攻撃「ポーラーボルテックス」：ごつごつした氷のかたまり(上が明るい水色・下が青)が横一列に、間をあけて並んで進む。後ろに紫〜水色の帯の尾・黄色い星・白いキラキラ・小さな氷のかけら。当たる/壁に当たると氷のかたまりとかけらが散る。
   必殺技「ゲイルフォース！」：波の先頭に金色の立体の星が横にずらっと並び(少し重なる)、後ろに青いもや・水色/青/紫/黄色のぷっくりした星・白いキラキラが長く続く(幅は弾の wv)。壁に当たると金の星がパッと開く。
   気絶：頭の上を黄色い星が回る(stunTick)。ぶつかった瞬間は stunHit。
   色を変えたい時は下の GL_ の値 */
const GL_A=0x6fc8ff,GL_B=0xcdeeff,GL_C=0x2f8cff,GL_D=0x1c4fb4,GL_Y=0xffd23f,GL_W=0xffffff;
/* ゲイルの雪玉1個 = ごつごつした氷のかたまり(beastAtlas の11/13/14番)。
   うしろに紫〜水色の帯の尾がのびて、黄色い星・白いキラキラ・小さな氷のかけら・オレンジの粉が散る。
   雪玉の大きさ = 「となりの雪玉との間隔」×GL_FILL。GL_FILL を上げると大きくなるが、1.2を超えるととなりとくっつく。
   尾の長さ = GL_TAIL(マス) / 紫の色 = GL_V・GL_V2 */
const GL_CH=[11,13,14],GL_FILL=1.05,GL_TAIL=2.1,GL_V=0x6a58ff,GL_V2=0xa496ff;
function galeSnow(b,dt,L){
 const en=!!(b.o&&b.o.team),x=b.x,z=b.z,y=b.m.position.y,sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,nx=-dz,nz=dx,sg=b.gsp||.36,S=Math.min(.46,Math.max(.16,sg*GL_FILL));
 if(b.gv==null){b.gv=((Math.floor((x*nx+z*nz)/sg+.37)%3)+3)%3;b.gp=rnd()*TAU}   /* 氷のかたち(横にならんだ順に3種類を使い分け) */
 const t=lt*6+b.gp;
 EP(1,TILE.dot,x,.045,z,0,0,0,L,S*1.5,S*1.5,0x1a2050,0x1a2050,.2,.2,0,0,0,0,0,2);                                    /* 地面の影 */
 EP(1,TILE.glow,x,y,z,0,0,0,L,S*2.4,S*2.4,en?0xd02a3a:GL_V,en?0xd02a3a:GL_V,.3,.3);                                                          /* うしろのむらさきのにじみ(氷の下に敷く)。敵は赤 */
 EP(1,TILE.streak,x,y,z,b.vx,0,b.vz,L,S*2,S*2,en?0xc01830:GL_V,en?0xff6a5a:GL_V2,.55,.55,0,0,0,0,GL_TAIL/sp,0);                             /* 尾：むらさきの太い帯。敵は赤 */
 EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,S,S,GL_V2,0xffffff,.38,.38,0,0,0,0,GL_TAIL*.6/sp,0);                          /* 尾：中心の明るい筋 */
 EP(3,GL_CH[b.gv],x,y,z,0,0,0,L,S,S,en?0xffd8d0:0xffffff,en?0xffd8d0:0xffffff,1,1,0,0,Math.sin(t*.7)*.1,0,0,0);                              /* 氷のかたまり本体。敵はうす赤に染める */
 if(b.ta>.05){b.ta=0;
  const o=R(.15,1.6),w=R(-1,1)*S*1.1,px=x-dx*o+nx*w,pz=z-dz*o+nz*w,py=y+R(-.18,.18),bx=-b.vx*.05,bz=-b.vz*.05;
  for(let i=0,m=rnd()<.5?2:1;i<m;i++){const o2=R(.05,1.8),w2=R(-1,1)*S*1.15;   /* オレンジと白の細かい粉 */
   E(0,TILE.dot,x-dx*o2+nx*w2,y+R(-.2,.2),z-dz*o2+nz*w2,bx*.8,R(-.1,.2),bz*.8,R(.25,.45),R(.05,.09),.02,rnd()<.6?0xffb050:0xffffff,0xff8a30,.95,0,0,0,0,0,0,0)}
  if(rnd()<.07){const s=S*R(.75,1.25);   /* 黄色い星(ゆっくり回る) */
   E(0,TILE.glow,px,py,pz,bx,0,bz,R(.4,.6),s*2.2,s*1.2,GL_Y,GL_Y,.4,0,0,0,0,0,0,0);
   E(0,TILE.star,px,py,pz,bx,R(0,.2),bz,R(.4,.6),s,s*.4,0xffe560,0xfff6b0,1,0,0,0,rnd()*TAU,R(-2.5,2.5),0,0)}
  if(rnd()<.1)E(0,TILE.shard,px,py,pz,bx,R(0,.2),bz,R(.3,.5),S*R(.5,.8),S*.2,0xffffff,GL_B,1,0,0,0,rnd()*TAU,R(-3,3),0,0);   /* 白い4つのキラキラ */
  if(rnd()<.08)E(3,GL_CH[(rnd()*3)|0],px,py,pz,bx+R(-.3,.3),R(.3,1),bz+R(-.3,.3),R(.5,.75),S*R(.28,.45),S*R(.2,.3),en?0xffd8d0:0xffffff,en?0xffd8d0:0xffffff,1,0,5,0,rnd()*TAU,R(-4,4),0,0);   /* 小さな氷のかけら */
  if(rnd()<.14)E(0,TILE.snow,px,py,pz,bx,R(.1,.6),bz,R(.45,.7),S*R(.55,.85),S*.22,0xffffff,en?0xffb0a0:GL_B,.95,0,.6,1.2,rnd()*TAU,R(-3,3),0,0);   /* 雪の結晶 */
  if(rnd()<.1)spk(px,py,pz,R(.18,.3),en?0xffb0a0:0xeaffff,R(.3,.5),bx,R(.1,.5),bz)
  if(rnd()<.012){const cs=S*R(.9,1.2),rot=rnd()*TAU,rv=R(-3,3);   /* 青い三日月のかけら(2枚重ねて立体っぽく) */
   E(1,TILE.cres,px,py,pz,bx,R(-.1,.2),bz,.7,cs,cs*.9,0x2c63e0,0x2c63e0,1,0,0,0,rot,rv,0,0);
   E(1,TILE.cres,px,py+.01,pz,bx,0,bz,.7,cs*.8,cs*.72,0x62b4ff,0x62b4ff,.95,0,0,0,rot+.12,rv,0,0)}}}
/* 当たった時・壁に当たった時：氷のかけらと雪の結晶が飛び散る。k=大きさ */
function galePop(x,z,k,en){
 const A=en?0xff6a5a:GL_A,C2=en?0xc01830:GL_C,B2=en?0xffc8c0:GL_B;
 E(0,TILE.flare,x,.95,z,0,0,0,.16,1.1*k,.4*k,GL_W,A,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,.95,z,0,0,0,.26,.9*k,2.6*k,A,C2,.6,0,0,0,0,0,0,0);ring(x,z,.15*k,1.2*k,.3,B2,.8);ring(x,z,.08*k,.8*k,.4,GL_Y,.55,.1);
 for(let i=0,n=N(5);i<n;i++){const a=rnd()*TAU,s=R(2,5.5)*k;E(0,TILE.shard,x,.9,z,Math.cos(a)*s,R(.4,2.6),Math.sin(a)*s,R(.3,.55),.3*k,.05,GL_W,A,1,0,6,1.4,rnd()*TAU,R(-8,8),0,0)}
 for(let i=0,n=N(4);i<n;i++){const a=rnd()*TAU,s=R(1.5,4)*k;E(3,GL_CH[i%3],x,.9,z,Math.cos(a)*s,R(1,3),Math.sin(a)*s,R(.4,.6),.2*k,.1*k,en?0xffd8d0:0xffffff,en?0xffd8d0:0xffffff,1,0,9,.3,rnd()*TAU,R(-8,8),0,0)}   /* 氷のかたまりも飛び散る */
 for(let i=0,n=N(5);i<n;i++)E(0,TILE.snow,x+R(-.3,.3),.9,z+R(-.3,.3),R(-1.6,1.6),R(.4,1.6),R(-1.6,1.6),R(.5,.8),.34*k,.12*k,GL_W,B2,1,0,1,1.2,rnd()*TAU,R(-5,5),0,0);
 for(let i=0,n=N(3);i<n;i++)spk(x+R(-.4,.4),R(.7,1.4),z+R(-.4,.4),R(.22,.42)*k,rnd()<.4?GL_Y:GL_W,R(.3,.5),R(-2,2),R(.5,2),R(-2,2))}
/* 必殺技の波：先頭に金色の立体の星が横一列(少し重なる)。うしろに青いもやが地面にまだらに残り、
   水色・青・紫・黄色のぷっくりした星と白い4つのキラキラ、オレンジの細かい粉が散る(幅は弾の wv)。
   GL_NS=先頭の星の数 / GL_STAR=うしろの星の色 / GL_HZ=もやの色 */
const GL_NS=5,GL_STAR=[0x58d8ff,0x58d8ff,0x58d8ff,0x6a9cff,0x6a9cff,0x8a82ff,0x8a82ff,0xffffff,0xffd23f],GL_HZ=0x3c88f4,GL_HZ2=0x5a64e8;
const GL_OVL=1.55,galeSS=W2=>Math.max(.5,W2*2*.86/(GL_NS-1)*GL_OVL);   /* 先頭の星1つの大きさ。GL_OVL=となりの星との重なり具合(1.3=ほぼ接する / 1.55=少し重なる / 大きいほど重なる) */
function galeWave(b,dt,L){
 const en=!!(b.o&&b.o.team),sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,nx=-dz,nz=dx,x=b.x,z=b.z,y=1,W2=(b.wv||3.4)/2,t=lt*7,ss=galeSS(W2),
  per=r=>{const n=r*dt,k=Math.floor(n);return k+(rnd()<n-k?1:0)};   /* 1秒あたり r 個になるように出す数 */
 const hd=[];for(let i=0;i<GL_NS;i++){const w=(i/(GL_NS-1)-.5)*2*W2*.86;hd.push({i,px:x+nx*w+dx*.15,pz:z+nz*w+dz*.15})}
 hd.sort((p,q)=>p.pz-q.pz);   /* 奥(画面の上)→手前(画面の下)の順に描いて、手前の星が上に重なるようにする */
 for(const h of hd){const ph=t+h.i*1.7,s=ss*(1+.05*Math.sin(ph*2));
  EP(1,TILE.streak,h.px,y,h.pz,b.vx,0,b.vz,L,ss*.9,ss*.9,en?0xc01830:0x3c78f0,en?0xff6a5a:0x6a8cff,.3,.3,0,0,0,0,4.2/sp,0);                 /* 尾：青い帯。敵は赤(金の星はそのまま) */
  EP(0,TILE.streak,h.px,y,h.pz,b.vx,0,b.vz,L,ss*.45,ss*.45,0xbfe4ff,0xffffff,.26,.26,0,0,0,0,2.4/sp,0);            /* 尾：明るい筋 */
  EP(1,TILE.glow,h.px,y,h.pz,0,0,0,L,s*2.4,s*2.4,0xffc850,0xffc850,.3,.3);                                        /* 星のまわりのあたたかい光(星の下に敷く) */
  EP(4,0,h.px,y,h.pz,0,0,0,L,s,s,0xffffff,0xffffff,1,1,0,0,Math.sin(ph)*.12)}                                      /* 金色の立体の星 */
 b.gd=(b.gd||0)+sp*dt;while(b.gd>.45){b.gd-=.45;   /* 通った道の地面に残る青いもや(まだら) */
  for(let i=0;i<3;i++){const w=R(-1,1)*W2*1.05,o=b.gd+R(0,.4);E(1,TILE.blot,x-dx*o+nx*w,.06,z-dz*o+nz*w,0,0,0,R(.55,.85),R(1.6,2.2),R(2.4,3.2),en?0xc0303a:GL_HZ,en?0x801020:GL_HZ2,.42,0,0,0,rnd()*TAU,R(-.3,.3),0,2)}}
 const at=()=>{const o=R(0,1.6),w=R(-1,1)*W2*1.05;return[x-dx*o+nx*w,z-dz*o+nz*w]};
 for(let i=0,n=per(50);i<n;i++){const[px,pz]=at(),py=y+R(-.45,.45),c=GL_STAR[(rnd()*GL_STAR.length)|0],s=R(.22,.5),lf=R(.45,.75),vx=-b.vx*.06,vz=-b.vz*.06;   /* ぷっくりした星(うしろに残る) */
  E(0,TILE.glow,px,py,pz,vx,0,vz,lf,s*2.2,s*1.2,c,c,.35,0,0,0,0,0,0,0);
  E(4,1,px,py,pz,vx,R(-.1,.3),vz,lf,s,s*.5,c,c,1,0,0,0,rnd()*TAU,R(-2,2),0,0)}
 for(let i=0,n=per(18);i<n;i++){const[px,pz]=at();E(0,TILE.shard,px,y+R(-.45,.45),pz,-b.vx*.05,R(0,.2),-b.vz*.05,R(.3,.5),R(.4,.8),R(.15,.3),0xffffff,GL_B,1,0,0,0,rnd()*TAU,R(-3,3),0,0)}   /* 白い4つのキラキラ(大きめ) */
 for(let i=0,n=per(6);i<n;i++){const[px,pz]=at();E(0,TILE.shard,px,y+R(-.45,.45),pz,-b.vx*.05,R(0,.2),-b.vz*.05,R(.3,.5),R(.2,.35),.08,GL_Y,0xfff0a0,1,0,0,0,rnd()*TAU,R(-3,3),0,0)}   /* 黄色い4つのキラキラ(小) */
 for(let i=0,n=per(110);i<n;i++){const o=R(0,2.8),w=R(-1,1)*W2*1.05;E(0,TILE.dot,x-dx*o+nx*w,y+R(-.5,.5),z-dz*o+nz*w,-b.vx*.03,R(-.1,.2),-b.vz*.03,R(.3,.55),R(.05,.09),.02,rnd()<.6?0xffb050:0xffe4a0,0xff8a30,.95,0,0,0,0,0,0,0)}   /* オレンジの細かい粉 */
 for(let i=0,n=per(25);i<n;i++){const[px,pz]=at();E(0,TILE.streak,px,y+R(-.4,.4),pz,dx*4,0,dz*4,R(.2,.32),R(.5,.8),.18,GL_W,en?0xff6a5a:GL_A,.6,0,0,0,0,0,.3,0)}   /* 風のすじ */
 for(let i=0,n=per(14);i<n;i++){const[px,pz]=at();E(0,TILE.snow,px,y+R(-.45,.45),pz,-b.vx*.05,R(0,.3),-b.vz*.05,R(.4,.65),R(.3,.5),.12,GL_W,en?0xffc8c0:GL_B,.95,0,.5,1,rnd()*TAU,R(-3,3),0,0)}}   /* 雪の結晶 */
/* 波が敵に当たった時 */
function galeWaveHit(x,z,en){galePop(x,z,1.1,en);
 for(let i=0,n=N(4);i<n;i++)E(4,0,x+R(-.4,.4),R(.8,1.6),z+R(-.4,.4),R(-2.5,2.5),R(.5,2.5),R(-2.5,2.5),R(.4,.7),.4,.12,0xffffff,0xffffff,1,0,2,1,rnd()*TAU,R(-6,6),0,0);
 for(let i=0,n=N(5);i<n;i++){const c=GL_STAR[(rnd()*7)|0];E(4,1,x+R(-.4,.4),R(.8,1.6),z+R(-.4,.4),R(-3,3),R(.5,2.5),R(-3,3),R(.4,.7),.3,.1,c,c,1,0,2,1,rnd()*TAU,R(-6,6),0,0)}}
/* 波が壁にぶつかった時(kind=1)・射程の限界で消える時(kind=0)：幅いっぱいに金の星がパッと開く */
function galeWaveEnd(b,kind){
 const en=!!(b.o&&b.o.team),sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,nx=-dz,nz=dx,W2=(b.wv||3.4)/2,ss=galeSS(W2);
 for(let i=0;i<GL_NS;i++){const w=(i/(GL_NS-1)-.5)*2*W2*.86,px=b.x+nx*w,pz=b.z+nz*w;
  E(4,0,px,1,pz,0,0,0,.32,ss,ss*(kind==1?1.9:1.4),0xffffff,0xffffff,1,0,0,0,R(-.2,.2),R(-1.5,1.5),0,0);
  E(0,TILE.glow,px,1,pz,0,0,0,.35,ss*1.2,ss*2.8,en?0xff6a5a:GL_A,en?0xc01830:GL_C,.5,0,0,0,0,0,0,0);
  for(let j=0,m=N(2);j<m;j++){const a=rnd()*TAU,s=R(1.5,4);E(0,TILE.shard,px,.9,pz,Math.cos(a)*s,R(.4,2.4),Math.sin(a)*s,R(.3,.55),.3,.05,GL_W,GL_A,1,0,6,1.4,rnd()*TAU,R(-8,8),0,0)}
  for(let j=0,m=N(3);j<m;j++){const a=rnd()*TAU,s=R(1.5,4),c=GL_STAR[(rnd()*7)|0];E(4,1,px,1,pz,Math.cos(a)*s,R(.4,2.4),Math.sin(a)*s,R(.4,.65),.34,.1,c,c,1,0,3,1,rnd()*TAU,R(-6,6),0,0)}}
 ring(b.x,b.z,.4,W2*1.2,.4,en?0xffc8c0:GL_B,.7);for(let i=0,n=N(8);i<n;i++){const w=R(-1,1)*W2;E(0,TILE.snow,b.x+nx*w,1,b.z+nz*w,R(-1.5,1.5),R(.5,2),R(-1.5,1.5),R(.5,.8),.36,.12,GL_W,en?0xffc8c0:GL_B,.95,0,2,1.1,rnd()*TAU,R(-5,5),0,0)}}
/* 気絶中：頭の上を黄色い星が3つ回る。毎フレーム呼ばれる */
function stunTick(u,dt){if(!u||!u.c)return;const sc=u.c.sc||1,y=1.85*sc+.15,r=.55*Math.max(1,sc*.85),L=dt*1.7,t=lt*5.5;
 for(let i=0;i<3;i++){const a=t+i*TAU/3,px=u.x+Math.cos(a)*r,pz=u.z+Math.sin(a)*r*.8,py=y+Math.sin(a*2+i)*.05;
  EP(0,TILE.glow,px,py,pz,0,0,0,L,.8,.8,GL_Y,GL_Y,.4,.4);
  EP(1,TILE.star,px,py,pz,0,0,0,L,.42,.42,GL_Y,GL_Y,1,1,0,0,a*1.5);
  EP(0,TILE.star,px,py,pz,0,0,0,L,.2,.2,GL_W,GL_W,.9,.9,0,0,a*1.5)}
 EP(0,TILE.ring,u.x,.09,u.z,0,0,0,L,1.5+Math.sin(t*2)*.18,1.5+Math.sin(t*2)*.18,GL_Y,GL_Y,.4,.4,0,0,0,0,0,2)}
/* 壁にぶつかって気絶した瞬間 */
function stunHit(x,z){ring(x,z,.3,1.8,.35,GL_Y,.8);E(0,TILE.flare,x,1.2,z,0,0,0,.2,1.8,.5,GL_W,GL_Y,1,0,0,0,rnd()*TAU,0,0,0);
 for(let i=0,n=N(8);i<n;i++){const a=rnd()*TAU,s=R(1.5,4);E(0,TILE.star,x,1.5,z,Math.cos(a)*s,R(1,3),Math.sin(a)*s,R(.4,.7),.4,.05,GL_Y,GL_W,1,0,5,1,rnd()*TAU,R(-6,6),0,0)}
 flash(x,z,GL_Y,.8)}
function bEnd(b,kind){hit3(b,b.x,b.z);{const i=b.o&&b.o.c&&b.o.c.id;if(i==7||i==25||i==44)shatter(b.x,b.m.position.y,b.z,nc6Foe(b.o))}if(b.vk=='water'){splash(b.x,b.m.position.y,b.z,.7,nc6Foe(b.o));return}if(b.vk=='flame')return;if(b.vk=='ray'){rayEndFx(b,kind);return}if(b.vk=='fnx'){fnxBEnd(b,kind);return}if(b.vk=='gSnow'){galePop(b.x,b.z,kind==1?.9:.6,!!(b.o&&b.o.team));return}if(b.vk=='gWave'){galeWaveEnd(b,kind);return}if(b.vk=='pebble'){snEnd(b,kind);return}if(b.vk=='shiriS'){shiriPop(b.x,b.z,kind==1?1:.6,!!(b.o&&b.o.team));return}if(b.vk=='tarot'){taraPop(b.x,b.z,kind==1?.9:.5,!!(b.o&&b.o.team));return}if(b.vk=='jstar'){jPop(b.x,b.z,kind==1?.9:.6,!!(b.o&&b.o.team));return}if(b.vk=='mCan'){mDrop(b.x,b.z,kind==1?.9:.6,!!(b.o&&b.o.team));return}
 if(b.vk=='chr'){chrPop(b.x,b.z,!!(b.o&&b.o.team),.6);return}
 if(b.vk=='ven'){venPop(b.x,b.z,!!(b.o&&b.o.team),.6);return}
 if(b.vk=='wire'){wirePop(b.x,b.z,!!(b.o&&b.o.team),.6);return}
 if(b.vk=='swp'){nc5Pop(b.x,b.z,SWC(!!(b.o&&b.o.team)),.6);return}
 if(b.vk=='prt'){nc5Pop(b.x,b.z,PRC(!!(b.o&&b.o.team)),.6);return}
 if(b.vk=='evo0'||b.vk=='evo1'||b.vk=='evo2'){evoPop(b.x,b.z,EVC(!!(b.o&&b.o.team),+b.vk[3]),.6);return}
 if(b.vk=='cres'){cresPop(b.x,b.z,!!(b.o&&b.o.team),.6);return}
 if(b.vk=='cn'){cnPop(b.x,b.z,!!(b.o&&b.o.team),.6);return}
 if(b.vk=='nc6'){nc6Pop(b,1);return}
if(b.vk=='mSup'){mPop(b.x,b.z,kind==1?1.2:.9,!!(b.o&&b.o.team));return}if(b.vid<=9)g1End(b,kind);
 {const EN=!!(b.o&&b.o.team),x=b.x,z=b.z,k=kind==1?1:.65;
  if(b.vk=='bats'){for(let i=0,n=N(7);i<n;i++){const a=rnd()*TAU,s=R(1.5,4.5)*k;E(0,TILE.cres,x,.95,z,Math.cos(a)*s,R(.8,3),Math.sin(a)*s,R(.4,.65),.44*k,.08,0xffffff,EN?0xff6a4a:(i%2?0x9a6cff:0x3a9cff),.95,0,4,1.2,rnd()*TAU,R(-7,7),0,0)}ring(x,z,.15,1.5*k,.32,EN?0xff6a4a:0x9a6cff,.8);return}
  if(b.vk=='storm'){const pv=CURH;CURH=0;const Y=stormC(b.o);E(0,TILE.flare,x,1,z,0,0,0,.18,1.8,.5,0xffffff,Y,1,0,0,0,rnd()*TAU,0,0,0);
   for(let i=0;i<3;i++){const a=rnd()*TAU,r=R(.7,1.2);zap({x,y:1,z},{x:x+Math.cos(a)*r,y:R(.1,1.3),z:z+Math.sin(a)*r},{w:.6,c:Y,life:.16})}
   smoke(x,.7,z,0x17151f,14,1.6,1,2.6,.85);ring(x,z,.2,1.6,.3,Y,.9);sparks(x,1,z,Y,16,8,5,.07);CURH=pv;return}
  if(b.vk=='cloud'){for(let i=0,n=N(8);i<n;i++){const a=rnd()*TAU,s=R(1.5,5)*k;E(0,i%2?TILE.star:TILE.snow,x,.95,z,Math.cos(a)*s,R(1,3.5),Math.sin(a)*s,R(.45,.75),.32*k,.05,0xffffff,EN?0xff7a4a:(i%2?0xffd23f:0xffffff),.95,0,6,1,rnd()*TAU,R(-6,6),0,0)}smoke(x,.6,z,0xffffff,4,1.1,.9,2,.32);return}
  if(b.vk=='silk'){ring(x,z,.15,1.4*k,.32,EN?0xff6a4a:0xffd23f,.85);for(let i=0,n=N(8);i<n;i++){const a=rnd()*TAU,s=R(1.5,4.5)*k;E(0,TILE.dot,x,.95,z,Math.cos(a)*s,R(.8,3.2),Math.sin(a)*s,R(.4,.65),.12,.02,0xffffff,EN?0xff8a6a:(i%2?0xb8a4ee:0xf6f0e2),.95,0,6,1.2,0,0,0,0)}return}
  if(b.vk=='die'){for(let i=0,n=N(8);i<n;i++){const a=rnd()*TAU,s=R(1.8,5)*k;E(0,TILE.hex,x,.95,z,Math.cos(a)*s,R(1,3.6),Math.sin(a)*s,R(.45,.7),.36*k,.06,0xffffff,EN?0xff7a5a:0xa87bff,.95,0,6,1,rnd()*TAU,R(-6,6),0,0)}ring(x,z,.15,1.6*k,.35,EN?0xff6a4a:0x6ab4ff,.85);return}}
 const p=b.vc||pal(-1),x=b.x,z=b.z;if(kind==1){sparks(x,.9,z,p.h,6,6,3,.06);E(0,TILE.flare,x,.9,z,0,0,0,.14,.9,.3,0xffffff,p.c,1,0,0,0,rnd()*TAU,0,0,0);E(1,TILE.smoke,x,.7,z,0,.4,0,.5,.3,.8,0xb0a8c0,0x8a8498,.3,0,0,1,rnd()*TAU,1,0,0)}
 else E(0,TILE.glow,x,.9,z,0,0,0,.2,.8,.2,p.c,p.c,.5,0,0,0,0,0,0,0)}

/* ---------- ジェシー：通常攻撃「ショックライフル」 ----------
   水色のクリスタルの星(beastAtlas の12番タイル)がゆっくり回りながら進む。まわりにうすい紫のオーラ。
   後ろに水色のかけらと、紫のけむり・キラキラが散る。当たる/壁に当たると星がパッと開いてかけらが飛び散る。
   跳ね返りの弾も同じ見た目。タレットの弾(オレンジ)は別。
   色を変えたいときは JS_B(星のまわりの水色) / JS_A(紫のオーラ) / JS_D(オーラの濃い紫)。大きさは S の 1.15 / オーラの濃さは各行の alpha */
const JS_B=0x6fdcff,JS_A=0xa874ff,JS_D=0x5a34d8;
/* ---------- マンディ ----------
   通常(mFx)：光る水色の玉＋青紫のにじみ＋彗星のように伸びる尾＋ちらちらした星のかけら
   必殺(mRay)：緑に光る頭＋白い芯＋太い紫の銀河の尾。通った跡に紫・青の星雲と星が残る
   色を変えたい時は下の MC_ の値を触る */
const MC_A=0x59d8ff,MC_B=0x6a4dff,MC_C=0xd7b8ff,MC_G=0x7dffa0,MC_P=0xb05cff,MC_D=0x3a8cff;
/* 通常弾：暗い紺色のツヤのある塊(青く光る芯＋紫のにじみ)＋後ろにまばらに落ちる紺色のしずく＋小さな水色の星
   暗い部分は「通常ブレンド(E(1,..))」、光る部分は「加算ブレンド(E(0,..))」→ 加算が上に重なるので、暗い体に青い光が乗る */
const MN_D=0x0a1450,MN_E=0x16268f,MN_B=0x2f8cff,MN_W=0xc4ecff,MN_V=0x6a2fd8;
function mFx(b,dt,L){
 const en=!!(b.o&&b.o.team),MD=en?0x4a0a18:MN_D,ME=en?0x8f1626:MN_E,MB=en?0xff5a4a:MN_B,MW=en?0xffe0d8:MN_W,MV=en?0xd02a3a:MN_V,
 x=b.x,z=b.z,y=b.m.position.y,k=Math.max(.7,(b.z0||.26)/.26),sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,nx=-dz,nz=dx,t=lt*9+b.x*.7,wb=1+.06*Math.sin(t);
 EP(1,TILE.dot,x,.045,z,0,0,0,L,.95*k,.95*k,0x1a1034,0x1a1034,.22,.22,0,0,0,0,0,2);                      /* 地面の影 */
 EP(0,TILE.glow,x,y,z,0,0,0,L,2.3*k,2.3*k,MV,MV,.3,.3);                                               /* 紫のにじみ(まわりの光) */
 EP(1,TILE.streak,x,y,z,b.vx,0,b.vz,L,.75*k,.5*k,MD,MD,.95,.95,0,0,0,0,.07,0);                       /* 後ろにとがった暗い尾 */
 EP(1,TILE.dot,x,y,z,0,0,0,L,1.15*k*wb,1.0*k*wb,MD,MD,1,1);                                          /* 紺色の本体 */
 EP(1,TILE.dot,x-dx*.12+nx*.26,y+.2,z-dz*.12+nz*.26,0,0,0,L,.46*k,.46*k,ME,ME,1,1);                  /* 耳のようなふくらみ(左) */
 EP(1,TILE.dot,x-dx*.12-nx*.26,y+.2,z-dz*.12-nz*.26,0,0,0,L,.46*k,.46*k,ME,ME,1,1);                  /* 耳のようなふくらみ(右) */
 EP(0,TILE.glow,x+dx*.18,y,z+dz*.18,0,0,0,L,.95*k,.95*k,MB,MB,.95,.95);                              /* 前側の青い光 */
 EP(0,TILE.flare,x+dx*.2,y,z+dz*.2,0,0,0,L,.55*k,.55*k,MW,MB,.9,.9,0,0,t*.3,0,0,0);                  /* 白っぽい芯 */
 b.mt=(b.mt||0)+dt;while(b.mt>.085){b.mt-=.085;const o=R(.05,.35),w=R(-.12,.12),s=R(.34,.5)*k,px=x-dx*o+nx*w,pz=z-dz*o+nz*w,py=y+R(-.08,.08);   /* 紺色のしずくを落とす */
  E(0,TILE.ring,px,py,pz,0,0,0,.9,s*1.25,s*.7,MB,ME,.55,0,0,0,0,0,0,0);                              /* しずくの薄い青のふち */
  E(1,TILE.dot,px,py,pz,nx*R(-.1,.1),R(-.05,.12),nz*R(-.1,.1),.9,s,s*.55,MD,MD,1,0,0,1,0,0,0,0)}
 if(rnd()<dt*16){const o=R(.2,1),w=R(-.4,.4);E(0,TILE.glow,x-dx*o+nx*w,y+R(-.2,.3),z-dz*o+nz*w,0,0,0,R(.4,.7),R(.1,.16),.03,en?0xffb0a0:0x9bdcff,en?0xffb0a0:0x9bdcff,1,0,0,0,0,0,0,0)}
 const oa=t*1.7;for(let i=0;i<2;i++){const aa=oa+i*PI;EP(0,TILE.star,x+Math.cos(aa)*.55*k,y+Math.sin(aa*2)*.14,z+Math.sin(aa)*.55*k,0,0,0,L,.26*k,.26*k,MW,MB,.9,.9,0,0,aa,0,0,0)}}   /* まわりを回るサイコの星 */
/* 通常弾が当たった時：紺色のしずくが飛び散る */
function mDrop(x,z,k,en){
 const MD=en?0x4a0a18:MN_D,MB=en?0xff5a4a:MN_B,MW=en?0xffe0d8:MN_W,MV=en?0xd02a3a:MN_V;
 E(1,TILE.dot,x,.9,z,0,0,0,.22,.5*k,1.5*k,MD,MD,.9,0,0,0,0,0,0,0);
 E(0,TILE.glow,x,.9,z,0,0,0,.2,.8*k,2.2*k,MB,MV,.7,0,0,0,0,0,0,0);ring(x,z,.15*k,1.1*k,.28,MB,.7);ring(x,z,.1*k,.75*k,.38,MV,.55,.1);
 for(let i=0,n=N(6);i<n;i++){const a=rnd()*TAU,s=R(1.2,3.2),sz=R(.28,.42)*k;E(1,TILE.dot,x,.8,z,Math.cos(a)*s,R(1,2.6),Math.sin(a)*s,R(.45,.7),sz,sz*.4,MD,MD,1,0,7,.6,0,0,0,0)}
 for(let i=0,n=N(5);i<n;i++)spk(x+R(-.3,.3),R(.6,1.2),z+R(-.3,.3),R(.14,.24)*k,i%2?MW:MB,R(.4,.65),R(-2.2,2.2),R(.8,2.6),R(-2.2,2.2))}
/* 必殺(シュガーレイ)：ミントグリーンの丸い頭＋前にのぞく紫の三日月＋地面にはりつく暗い藍色の帯(星屑入り・先が細く消える)
   帯＝地面に平らに貼る(mode 2)暗い雲を、進んだ道すじに置いていく。星屑・紫の光・紺色のしずくは、置いた場所に残って消える
   色の変更は下の MS_ の値 / 帯の長さは life(.26) と gap(置く間隔) / 帯の太さは s0(1.7) で調整 */
const MS_I=0x150f5e,MS_J=0x2b2aa8,MS_V=0xb04dff,MS_L=0xc3b5ff,MS_P=0x3b1f9a,MS_M=0x86e8a8,MS_G=0x3fae78,MS_H=0xd6ffe2;
function mRay(b,dt,L){
 const en=!!(b.o&&b.o.team),SI=en?0x4a0a18:MS_I,SJ=en?0xa01830:MS_J,SV=en?0xff5a4a:MS_V,SL=en?0xffc8c0:MS_L,SP2=en?0x7a1020:MS_P,SM=en?0xff9a8a:MS_M,SG=en?0xd02a3a:MS_G,SH=en?0xffe8e0:MS_H,
 x=b.x,z=b.z,y=b.m.position.y,sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,nx=-dz,nz=dx,wb=1+.04*Math.sin(lt*10+b.x*.5);
 /* 通った道すじ：一定の間隔(gap)ごとに、その場所へ帯の部品を置く */
 b.md=(b.md||0)+sp*dt;const gap=.12/Math.max(.5,Math.min(1,Q)),SC=en?[0xffffff,0xffb0a0,SV]:[0xffffff,0x9bdcff,MS_V];
 while(b.md>gap){b.md-=gap;const px=x-dx*b.md,pz=z-dz*b.md;
  E(1,TILE.blot,px,.05,pz,0,0,0,.26,1.7,.35,SI,SI,.92,0,0,0,rnd()*TAU,0,0,2);                          /* 暗い藍色の帯(だんだん細く・うすく) */
  E(0,TILE.glow,px,.06,pz,0,0,0,.22,1.3,.3,SJ,SJ,.2,0,0,0,0,0,0,2);                                    /* 帯のうすい青紫のつや */
  if(rnd()<.4){const w=R(-.45,.45);E(0,TILE.glow,px+nx*w,.1,pz+nz*w,0,0,0,R(.35,.6),R(.1,.16),.03,SC[(rnd()*3)|0],SC[(rnd()*3)|0],1,0,0,0,0,0,0,0)}   /* 星屑 */
  if(rnd()<.07){const w=R(-.8,.8);E(0,TILE.glow,px+nx*w,R(.12,.4),pz+nz*w,0,R(.1,.4),0,R(.4,.6),R(.3,.4),.1,SV,SV,1,0,0,0,0,0,0,0);E(0,TILE.glow,px+nx*w,R(.12,.4),pz+nz*w,0,0,0,R(.3,.5),.14,.03,0xffffff,0xffffff,1,0,0,0,0,0,0,0)}   /* 紫に光る点 */
  if(rnd()<.05){const w=R(-.9,.9),s=R(.34,.5),qx=px+nx*w,qz=pz+nz*w;                                        /* 紺色のしずく(通常弾と同じ) */
   E(0,TILE.ring,qx,.15,qz,0,0,0,.55,s*1.25,s*.7,en?0xff5a4a:MN_B,en?0x8f1626:MN_E,.55,0,0,0,0,0,0,0);
   E(1,TILE.dot,qx,.15,qz,nx*R(-.1,.1),R(-.05,.12),nz*R(-.1,.1),.55,s,s*.55,en?0x4a0a18:MN_D,en?0x4a0a18:MN_D,1,0,0,1,0,0,0,0)}}
 /* 頭 */
 EP(1,TILE.dot,x,.045,z,0,0,0,L,2.2,2.2,0x1a1034,0x1a1034,.25,.25,0,0,0,0,0,2);                               /* 地面の影 */
 EP(0,TILE.glow,x+dx*.3,y,z+dz*.3,0,0,0,L,4,4,SV,SV,.22,.22);                                            /* 紫のにじみ */
 EP(1,TILE.dot,x+dx*.36,y-.02,z+dz*.36,0,0,0,L,2.7,2.7,SL,SL,.95,.95);                                   /* 前にのぞく三日月(うすい紫のふち) */
 EP(1,TILE.dot,x+dx*.28,y-.02,z+dz*.28,0,0,0,L,2.55,2.55,SP2,SP2,1,1);                                     /* 三日月の中(濃い紫) */
 EP(1,TILE.dot,x-dx*.55,y+.5,z-dz*.55,0,0,0,L,1.1,1.1,SG,SG,1,1);                                        /* 後ろ上の葉っぱのような耳 */
 EP(1,TILE.dot,x-dx*.05,y-.05,z-dz*.05,0,0,0,L,2.35*wb,2.35*wb,SG,SG,1,1);                               /* 頭の濃い緑のふち */
 EP(1,TILE.dot,x,y,z,0,0,0,L,2.15*wb,2.15*wb,SM,SM,1,1);                                                 /* ミントグリーンの頭 */
 EP(1,TILE.dot,x-dx*.05,y+.18,z-dz*.05,0,0,0,L,1.1,1.1,SH,SH,.75,.75);
 const oa=lt*7;for(let i=0;i<3;i++){const aa=oa+i*TAU/3;EP(0,TILE.star,x+Math.cos(aa)*1.25,y+Math.sin(aa*2)*.22,z+Math.sin(aa)*1.25,0,0,0,L,.42,.42,SH,SV,.95,.95,0,0,aa,0,0,0)}
 if(rnd()<dt*22){const w=R(-1,1);E(0,TILE.streak,x-dx*R(.4,1.6)+nx*w,y+R(-.4,.4),z-dz*R(.4,1.6)+nz*w,dx*5,0,dz*5,R(.18,.3),.09,.02,0xffffff,SV,.85,0,0,0,0,0,.14,0)}}                                   /* 上側のつや */
function mPop(x,z,k,en){
 const A=en?0xff5a4a:MC_A,B2=en?0xc01838:MC_B,C2=en?0xffc8c0:MC_C;
 E(0,TILE.flare,x,.9,z,0,0,0,.16,1.5*k,.4*k,0xffffff,A,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,.9,z,0,0,0,.3,1.2*k,2.6*k,B2,A,.7,0,0,0,0,0,0,0);ring(x,z,.2*k,1.3*k,.3,A,.8);ring(x,z,.12*k,.9*k,.42,B2,.6,.1);
 for(let i=0,n=N(7);i<n;i++)spk(x+R(-.3,.3),R(.6,1.3),z+R(-.3,.3),R(.18,.34)*k,i%2?C2:0xffffff,R(.4,.7),R(-2.4,2.4),R(.8,3),R(-2.4,2.4));
 for(let i=0,n=N(6);i<n;i++){const a=rnd()*TAU,s=R(1.6,4);E(1,TILE.dot,x,.85,z,Math.cos(a)*s,R(.6,2.4),Math.sin(a)*s,R(.4,.65),R(.24,.38)*k,.1*k,en?0x4a0a18:MN_D,en?0x4a0a18:MN_D,.95,0,7,.6,0,0,0,0)}}
function jFx(b,dt,L){
 const en=!!(b.o&&b.o.team),JB=en?0xff8a6a:JS_B,JA=en?0xff5a4a:JS_A,JD=en?0x8f1626:JS_D,
 x=b.x,z=b.z,y=b.m.position.y,k=Math.max(.12,b.m.scale.x/.2),sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,t=lt+b.x*.37,q=1+Math.sin(t*28)*.04,S=1.15*k;
 EP(0,TILE.glow,x,y,z,0,0,0,L,S*3.6,S*3.6,b.tc,b.tc,.12,.12);                                  /* 味方は青、敵はうす赤のにじみ(ほかの弾と同じ目印) */
 EP(0,TILE.glow,x,y,z,0,0,0,L,S*3.2,S*3.2,JA,JA,.2,.2);                                    /* 大きくて薄い紫のオーラ(光る) */
 EP(1,TILE.glow,x,y,z,0,0,0,L,S*2.3,S*2.3,JD,JD,.34,.34);                                  /* 星のうしろの濃い紫(星が見えやすいように下に敷く) */
 EP(1,TILE.glow,x,y,z,0,0,0,L,S*1.7,S*1.7,JA,JA,.4,.4);                                    /* 星のふちの紫 */
 EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,S*.5,S*.42,JB,JA,.55,.55,0,0,0,0,.08,0);             /* 進んだ方向のうすい尾 */
 EP(3,12,x,y,z,0,0,0,L,S*q,S*q,en?0xffd8d0:0xffffff,en?0xffd8d0:0xffffff,1,1,0,0,t*1.9);                               /* クリスタルの星(ゆっくり回転) */
 EP(0,TILE.flare,x,y,z,0,0,0,L,S*.5,S*.5,0xffffff,JB,.7,.7,0,0,t*3.4,0,0,0);                 /* 中心のきらめき */
 if(b.ta>.035){b.ta=0;
  E(0,TILE.shard,x-dx*.35+R(-.25,.25),y+R(-.25,.3),z-dz*.35+R(-.25,.25),-b.vx*.05+R(-.5,.5),R(0,.6),-b.vz*.05+R(-.5,.5),R(.3,.5),.3*k,.04,0xffffff,JB,1,0,0,1.6,rnd()*TAU,R(-7,7),0,0);   /* 水色のかけら */
  if(rnd()<.6)E(1,TILE.smoke,x-dx*.5,y,z-dz*.5,R(-.2,.2),R(.1,.4),R(-.2,.2),R(.4,.6),.5*k,1.2*k,JA,JD,.26,0,0,1.5,rnd()*TAU,1,0,0);   /* 紫のけむり */
  if(rnd()<.5)spk(x-dx*R(.3,1.1)+R(-.35,.35),y+R(-.3,.5),z-dz*R(.3,1.1)+R(-.35,.35),R(.16,.34)*k,rnd()<.4?0xffffff:(en?0xffc8c0:0xc8ecff),R(.3,.5),-b.vx*.04,R(.1,.5),-b.vz*.04)}
 const oa=t*6;for(let i=0;i<2;i++){const aa=oa+i*PI;EP(0,TILE.shard,x+Math.cos(aa)*S*.72,y+Math.sin(aa*2)*.12,z+Math.sin(aa)*S*.72,0,0,0,L,.3*k,.3*k,0xffffff,JB,.95,.95,0,0,aa*2,0,0,0)}}
/* 当たった時・壁に当たった時：星がパッと開いて、水色のかけらと紫の光が飛び散る。k=大きさ */
function jPop(x,z,k,en){
 const JB=en?0xff8a6a:JS_B,JA=en?0xff5a4a:JS_A,JD=en?0x8f1626:JS_D;
 E(3,12,x,.95,z,0,0,0,.22,.9*k,2.2*k,en?0xffd8d0:0xffffff,en?0xffd8d0:0xffffff,1,0,0,0,rnd()*TAU,R(-3,3));
 E(0,TILE.glow,x,.9,z,0,0,0,.3,.8*k,3.2*k,JA,JD,.55,0);
 E(0,TILE.flare,x,.95,z,0,0,0,.16,.6*k,1.9*k,0xffffff,JB,1,0,0,0,rnd()*TAU);
 ring(x,z,.2*k,1.4*k,.28,JB,.85);ring(x,z,.1*k,1*k,.36,JA,.6,.1);
 for(let i=0,n=N(8);i<n;i++){const a=rnd()*TAU,s=R(2,6.5)*k;E(0,TILE.shard,x,.9,z,Math.cos(a)*s,R(.3,2.5),Math.sin(a)*s,R(.3,.55),.32*k,.05,0xffffff,JB,1,0,6,1.4,rnd()*TAU,R(-8,8),0,0)}
 for(let i=0,n=N(5);i<n;i++)spk(x+R(-.4,.4),R(.7,1.4),z+R(-.4,.4),R(.25,.5)*k,rnd()<.4?0xffffff:(en?0xffc8c0:0xc8ecff),R(.3,.5),R(-2,2),R(.5,2),R(-2,2));
 for(let i=0,n=N(4);i<n;i++){const a=i/n*TAU+rnd()*.5;E(0,TILE.streak,x,.9,z,Math.cos(a)*1.1,.5,Math.sin(a)*1.1,.16,.09,.05,0xffffff,JB,.9,0,0,0,0,0,0,1)}}

/* ---------- シリウス：通常攻撃 ----------
   シャドーストライク(まっすぐ飛ぶ弾) = 水色の三日月の斬撃 + 後ろに小さくなっていく濃い青の玉 + 水色のキラキラ
   スターボム(山なりに飛ぶ弾)         = 水色のトゲ星 + 同じ青い玉の尾
   色を変えたいときは SH_DEEP(玉の青) / SH_MID(水色) / SH_HI(着弾の閃光) と、本体の青 SH_B1(外) / SH_B2(本体) / SH_B3(芯)。
   尾の玉は SH_TR = [頭からの距離, 直径] の4つ。数や大きさを変えたいときはここ */
const SH_DEEP=0x1c30ff,SH_MID=0x38d4ff,SH_HI=0xe6ffff;
/* 弾の本体(三日月・トゲ星)の青：白く飛ばないよう、通常合成で3色を重ねる。外=濃い青 / 中=あざやかな水色 / 芯=うすい水色 */
const SH_B1=0x1f5cff,SH_B2=0x2fc4ff,SH_B3=0x9fe6ff;
const SHB={D:SH_DEEP,M:SH_MID,H:SH_HI,B1:SH_B1,B2:SH_B2,B3:SH_B3,G:0x1f6cff,S:0x9fe8ff,K:0x0a1a40},   /* 味方・自分(青) */
 SHR={D:0xc01818,M:0xff5a48,H:0xffe8e0,B1:0xb01020,B2:0xff4636,B3:0xffb4a4,G:0xff3a2a,S:0xffb0a0,K:0x400a0a};   /* 敵(赤)：D=玉の濃い色 M=明るい色 H=着弾の閃光 B1〜B3=本体の外/中/芯 G=にじみ S=キラキラ K=焦げ跡 */
const SH_TR=[[.68,.52],[1.16,.38],[1.56,.26],[1.9,.16]];
const SHQ=new T.Quaternion(),SHV=new T.Vector3();
/* 進行方向(ワールド)を、画面上の角度に直す。三日月を画面に向けて、とがった側を進行方向へ向けるのに使う */
function scrAng(dx,dz){if(!cam)return 0;SHQ.copy(cam.quaternion).conjugate();SHV.set(dx,0,dz).applyQuaternion(SHQ);return Math.atan2(SHV.y,SHV.x)}
function shiriFx(b,dt,L){
 const e=!!(b.o&&b.o.team),C=e?SHR:SHB;   /* 敵(team≠0)のシャドーストライク/スターボムは赤 */
 const bomb=b.vk=='shiriB',sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,nx=-dz,nz=dx,x=b.x,z=b.z,t=lt+b.x*.37,q=1+Math.sin(t*34)*.05;
 /* 山なりの弾は高さが変わるので、尾の玉の高さも弾の軌道(script.js の lob と同じ式)に合わせる */
 const ya=o=>{if(!bomb)return .9;const k=Math.max(0,Math.min(1,1-Math.max(0,b.l)/b.s0-o/Math.max(.5,b.s0)));return 1+Math.sin(PI*k)*(.6+Math.min(2.6,b.s0*.34))};
 const y=ya(0),g=Math.max(.2,Math.min(1,(b.s0-b.l)/1.9));   /* 撃った直後は尾を短く(本体の後ろに出ないように) */
 EP(0,TILE.glow,x,y,z,0,0,0,L,3.4,3.4,b.tc,b.tc,.12,.12);   /* 味方は青、敵はうす赤のにじみ */
 if(bomb){
  const w=t*4.5;
  EP(0,TILE.glow,x,y,z,0,0,0,L,2.3,2.3,C.G,C.G,.22,.22);
  EP(1,TILE.star,x,y,z,0,0,0,L,1.75*q,1.75*q,C.B1,C.B1,.9,.9,0,0,w);               /* 外側の濃い青 */
  EP(1,TILE.star,x,y,z,0,0,0,L,1.45*q,1.45*q,C.B2,C.B2,1,1,0,0,w);                 /* 水色の本体 */
  EP(1,TILE.star,x,y,z,0,0,0,L,.85*q,.85*q,C.B3,C.B3,.95,.95,0,0,-w*1.4)}          /* 中のうすい水色 */
 else{
  const a=scrAng(dx,dz),hx=x+dx*.12,hz=z+dz*.12;
  EP(0,TILE.glow,x,y,z,0,0,0,L,2.4,2.4,C.G,C.G,.2,.2);
  EP(1,TILE.cres,hx,y,hz,0,0,0,L,2.05*q,2.05*q,C.B1,C.B1,.9,.9,0,0,a);                     /* 外側の濃い青 */
  EP(1,TILE.cres,hx,y,hz,0,0,0,L,1.75*q,1.75*q,C.B2,C.B2,1,1,0,0,a);                       /* 水色の本体 */
  EP(1,TILE.cres,hx+dx*.03,y,hz+dz*.03,0,0,0,L,1.28*q,1.28*q,C.B3,C.B3,.95,.95,0,0,a)}     /* 中のうすい水色 */
 /* 尾：後ろへ向かって小さくなる青い玉(少しゆらゆら) */
 for(let i=0;i<SH_TR.length;i++){const o=SH_TR[i][0]*g,d=SH_TR[i][1]*(bomb?1.1:1)*(.45+.55*g),w=Math.sin(t*15+i*1.7)*.07*(i+1);
  {const px=x-dx*o+nx*w,py=ya(o),pz=z-dz*o+nz*w;   /* 青い玉の絵(CT.blob)は青だけなので、敵は赤い丸(ふち＋本体)で描く */
   if(e){EP(1,TILE.dot,px,py,pz,0,0,0,L,d*1.45,d*1.45,C.M,C.M,.95,.95);EP(1,TILE.dot,px,py,pz,0,0,0,L,d*1.08,d*1.08,C.D,C.D,1,1)}
   else EP(2,CT.blob,px,py,pz,0,0,0,L,d*1.4,d*1.4,0xffffff,0xffffff,1,1)}}
 if(!bomb)EP(1,TILE.cres,x-dx*.55,y,z-dz*.55,0,0,0,L,1.45,1.45,C.B1,C.B1,.32,.32,0,0,scrAng(dx,dz),0,0,0);   /* 三日月の残像 */
 else{const oa=t*7;EP(0,TILE.star,x+Math.cos(oa)*.95,y+Math.sin(oa*1.3)*.3,z+Math.sin(oa)*.95,0,0,0,L,.5,.5,0xffffff,C.M,.9,.9,0,0,-oa,0,0,0)}   /* スターボムのまわりを回る小さな星 */
 /* キラキラ(4方向の星) + 尾の途中に残る小さな青い粒 */
 if(b.ta>.04){b.ta=0;const o=R(.2,2.3)*g,w=R(-.8,.8);
  spk(x-dx*o+nx*w,ya(o)+R(-.1,.5),z-dz*o+nz*w,R(.16,.4),rnd()<.35?0xffffff:C.S,R(.3,.55),-b.vx*.04,R(.1,.5),-b.vz*.04);
  if(rnd()<.6)E(0,TILE.dot,x-dx*.6+R(-.15,.15),y+R(-.15,.15),z-dz*.6+R(-.15,.15),0,0,0,.3,.26,.04,C.M,C.D,.8,0);
  if(rnd()<.55)E(1,TILE.smoke,x-dx*R(.5,1.4),y+R(-.15,.2),z-dz*R(.5,1.4),-b.vx*.05,R(.15,.55),-b.vz*.05,R(.55,.9),.42,1.05,e?0x4a1010:0x1a1446,e?0x2a0808:0x0a0626,.42,0,-.3,1.4,rnd()*TAU,R(-1,1),0,0)}}   /* 影の煙が尾を引く */
/* 命中・壁に当たった時：トゲ星がパッと開いて、青い玉が飛び散る。k=大きさ */
function shiriPop(x,z,k,e){
 const C=e?SHR:SHB;
 E(0,TILE.star,x,.95,z,0,0,0,.22,.3*k,1.9*k,C.H,C.M,1,0,0,0,rnd()*TAU,R(-3,3));
 E(0,TILE.star,x,.95,z,0,0,0,.3,.2*k,1.3*k,C.M,C.D,.8,0,0,0,rnd()*TAU,R(-2,2));
 E(0,TILE.glow,x,.9,z,0,0,0,.25,.6*k,2.6*k,C.M,C.M,.6,0);
 ring(x,z,.2*k,1.3*k,.25,C.M,.8);
 for(let i=0,n=N(6);i<n;i++){const a=rnd()*TAU,s=R(1.5,4.5)*k;E(e?1:2,e?TILE.dot:CT.blob,x,.9,z,Math.cos(a)*s,R(.5,2.5),Math.sin(a)*s,R(.3,.5),.34*k*(e?1.3:1),.05,e?C.M:0xffffff,e?C.D:0xffffff,1,0,7,1.6)}
 for(let i=0,n=N(4);i<n;i++)spk(x+R(-.4,.4),R(.7,1.4),z+R(-.4,.4),R(.25,.5)*k,rnd()<.4?0xffffff:C.S,R(.3,.5),R(-2,2),R(.5,2),R(-2,2));
 for(let i=0,n=N(5);i<n;i++){const a=rnd()*TAU,s=R(2,5)*k;E(0,TILE.cres,x,.95,z,Math.cos(a)*s,R(.8,3),Math.sin(a)*s,R(.35,.6),.42*k,.08,C.H,C.M,.95,0,5,1.2,rnd()*TAU,R(-7,7),0,0)}}   /* 三日月の欠片が散る */
/* スターボムの爆発(青)：大きなトゲ星 + 衝撃波 + 飛び散る青い玉。r=爆風の半径 */
function shiriBurst(X,Z,r,e){
 const C=e?SHR:SHB;
 flash(X,Z,C.M,3);
 E(0,TILE.flare,X,.9,Z,0,0,0,.3,r*1.5,r*3.6,0xffffff,C.M,1,0,0,0,rnd()*TAU);
 E(0,TILE.glow,X,.8,Z,0,0,0,.45,r*1.5,r*3.4,C.H,C.D,.85,0);
 E(0,TILE.star,X,.9,Z,0,0,0,.4,r*.5,r*1.7,C.H,C.M,1,0,0,0,rnd()*TAU,R(-2,2));
 E(0,TILE.star,X,.9,Z,0,0,0,.5,r*.3,r*1.2,C.M,C.D,.8,0,0,0,rnd()*TAU,R(-1,1));
 ring(X,Z,r*.2,r*2.3,.42,C.M,.95,.1);ring(X,Z,r*.1,r*1.5,.55,C.D,.8,.11);
 E(0,TILE.rays,X,.12,Z,0,0,0,.28,r*1.2,r*3,0xffffff,C.M,.8,0,0,0,rnd()*TAU,0,0,2);
 for(let i=0,n=N(12);i<n;i++){const a=rnd()*TAU,s=R(1,3.2)*r;E(e?1:2,e?TILE.dot:CT.blob,X,.5,Z,Math.cos(a)*s,R(2,5),Math.sin(a)*s,R(.45,.75),r*.22*(e?1.3:1),r*.05,e?C.M:0xffffff,e?C.D:0xffffff,1,0,9,.5)}
 for(let i=0,n=N(24);i<n;i++){const a=rnd()*TAU,s=R(5,14);E(0,TILE.streak,X,.6,Z,Math.cos(a)*s,R(1,6),Math.sin(a)*s,R(.35,.8),.1,.02,0xffffff,C.M,1,0,16,.7,0,0,.09,0)}
 for(let i=0,n=N(6);i<n;i++)spk(X+R(-r,r)*.7,R(.5,1.8),Z+R(-r,r)*.7,R(.3,.6),rnd()<.4?0xffffff:C.S,R(.4,.7),R(-1,1),R(.5,2),R(-1,1));
 E(0,TILE.rays,X,.13,Z,0,0,0,.42,r*.8,r*2.2,0xffffff,C.D,.65,0,0,0,rnd()*TAU,-.8,0,2);   /* 地面を走る第二の放射 */
 for(let i=0,n=N(7);i<n;i++){const a=rnd()*TAU,d=R(.2,r*.85);E(1,TILE.smoke,X+Math.cos(a)*d,.35,Z+Math.sin(a)*d,Math.cos(a)*R(.4,1.2),R(.7,1.8),Math.sin(a)*R(.4,1.2),R(.8,1.3),.6,1.6,e?0x4a1010:0x1a1446,e?0x2a0808:0x0a0626,.45,0,-.3,1.2,rnd()*TAU,R(-1,1),0,0)}   /* 影の煙が立ちのぼる */
 scorch(X,Z,r*1.05,C.K,3,.5)}

/* ---------- タラ ----------
   通常攻撃「トリプルタロット」：水色に光るカード(script.js の mkTarot のスプライト)が進み、後ろにピンクと水色のキラキラが散る。当たると小さく弾ける。
   必殺技「グラビティ」：紫のカードがくるくる回りながら山なりに飛ぶ → 着地点にうずまく黒い穴(紫の渦)ができ、粒が中心へ吸い込まれ、最後に爆発。
   色を変えたいときは TA_C(カードの水色) / TA_P(ピンク) / TA_V(必殺技の紫) / TA_D(濃い紫) */
const TA_C=0x4ad8ff,TA_P=0xff6adf,TA_V=0xb060ff,TA_D=0x5a1cc8;
const TAP=en=>en?{c:0xff5a4a,p:0xff8a6a,v:0xd02a3a,d:0x7a1020,hi:0xffe0d8,sp:0xffc8c0}:{c:TA_C,p:TA_P,v:TA_V,d:TA_D,hi:0xf0d8ff,sp:0xd8a8ff};   /* 敵のリオシャランは赤 */
function taraFx(b,dt,L){
 const P=TAP(!!(b.o&&b.o.team)),sup=b.vk=='taraC',x=b.x,z=b.z,y=b.m.position.y,sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,nx=-dz,nz=dx,t=lt+b.x*.37,s=b.m.userData.spr;
 if(s)s.material.rotation=sup?t*9:scrAng(dx,dz)-PI/2;   /* 通常=進む向きに長い辺を合わせる / 必殺=回転 */
 if(sup){
  EP(1,TILE.blot,x,.05,z,0,0,0,L,1,1,0x000000,0x000000,.28,.28,0,0,0,0,0,2);   /* 地面の影 */
  EP(0,TILE.glow,x,y,z,0,0,0,L,3.2,3.2,P.v,P.v,.5,.5);
  EP(0,TILE.glow,x,y,z,0,0,0,L,1.5,1.5,P.hi,P.hi,.4,.4);
  if(b.ta>.03){b.ta=0;const a=rnd()*TAU,d=R(.3,.8);
   spk(x+Math.cos(a)*d,y+R(-.3,.3),z+Math.sin(a)*d*.6,R(.2,.4),rnd()<.4?0xffffff:P.sp,R(.3,.5),-b.vx*.05,R(.1,.5),-b.vz*.05);
   E(0,TILE.dot,x+R(-.3,.3),y+R(-.3,.3),z+R(-.3,.3),-b.vx*.1,R(-.1,.3),-b.vz*.1,R(.4,.7),.2,.03,P.v,P.d,.9,0)}
  const oa=t*9;for(let i=0;i<2;i++){const aa=oa+i*PI;EP(0,TILE.star,x+Math.cos(aa)*.62,y+Math.sin(aa*2)*.16,z+Math.sin(aa)*.62,0,0,0,L,.34,.34,P.hi,P.v,.95,.95,0,0,aa,0,0,0)}}
 else{
  EP(0,TILE.glow,x,y,z,0,0,0,L,1.8,1.8,P.c,P.c,.4,.4);
  EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.55,.55,0xffffff,P.c,.4,.4,0,0,0,0,.11,0);
  if(b.ta>.03){b.ta=0;const w=R(-.35,.35);
   E(0,TILE.dot,x-dx*.35+nx*w,y+R(-.15,.15),z-dz*.35+nz*w,R(-.3,.3),R(.1,.5),R(-.3,.3),R(.35,.55),.17,.03,P.p,P.v,.95,0);
   if(rnd()<.5)E(0,TILE.star,x-dx*.55+nx*w*1.4,y+R(-.2,.25),z-dz*.55+nz*w*1.4,-b.vx*.04,R(.1,.5),-b.vz*.04,R(.35,.55),R(.16,.26),.04,0xffffff,P.p,.95,0,0,1.4,rnd()*TAU,R(-5,5),0,0);
   if(rnd()<.55)spk(x-dx*.2+nx*w,y+R(-.2,.3),z-dz*.2+nz*w,R(.16,.3),rnd()<.5?0xffffff:P.sp,R(.3,.5),-b.vx*.04,R(.1,.4),-b.vz*.04)}}}
/* カードが当たった・壁にぶつかった時の小さな弾け。k=大きさ */
function taraPop(x,z,k,en){k=k||1;const P=TAP(en);
 E(0,TILE.flare,x,.95,z,0,0,0,.18,1.5*k,.4,0xffffff,P.c,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,.9,z,0,0,0,.22,.5*k,2.2*k,P.c,P.p,.7,0);
 ring(x,z,.15*k,1.15*k,.26,P.p,.8);ring(x,z,.1*k,.8*k,.36,P.c,.6,.1);
 for(let i=0,n=N(6);i<n;i++){const a=rnd()*TAU,s=R(2,5.5)*k;E(0,TILE.dot,x,.95,z,Math.cos(a)*s,R(.3,2.2),Math.sin(a)*s,R(.3,.5),.2*k,.03,i%2?P.p:P.c,0xffffff,1,0,7,1.5)}
 for(let i=0,n=N(4);i<n;i++){const a=rnd()*TAU,s=R(1.6,4)*k;E(0,TILE.shard,x,.95,z,Math.cos(a)*s,R(.4,2.4),Math.sin(a)*s,R(.35,.55),.26*k,.04,0xffffff,i%2?P.p:P.c,1,0,7,1.4,rnd()*TAU,R(-8,8),0,0)}
 for(let i=0,n=N(3);i<n;i++)spk(x+R(-.3,.3),R(.7,1.3),z+R(-.3,.3),R(.25,.45)*k,rnd()<.5?0xffffff:P.sp,R(.3,.5),R(-2,2),R(.5,2),R(-2,2))}
/* 黒い穴 = うずまく紫の渦(1枚のシェーダ板)。円の半径 = 引き寄せる範囲 */
const BVS=`varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const BFS=`uniform float uT;uniform float uA;varying vec2 vP;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){vec2 p=vP;float d=length(p);if(d>1.15)discard;float a=atan(p.y,p.x);
 float arm=.5+.5*sin(a*2.+d*7.-uT*2.4);arm=pow(arm,1.5);
 float arm2=.5+.5*sin(a*3.-d*9.+uT*1.5+1.7);arm2*=arm2;
 float fl=smoothstep(0.,.85,d);
 vec3 col=vec3(.04,0.,.1);
 col+=vec3(.34,.08,.74)*arm*(.3+.9*fl);
 col+=vec3(.56,.2,.95)*arm2*(.16+.24*(1.-fl));
 col+=vec3(.82,.45,1.)*pow(arm,4.)*.5*fl;
 #ifndef LOW
 vec2 g=floor(p*30.);vec2 fc=fract(p*30.)-.5+(vec2(hs(g+3.1),hs(g+9.7))-.5)*.5;float hh=hs(g);
 col+=vec3(.95,.88,1.)*smoothstep(.15,0.,length(fc))*step(.94,hh)*(.5+.5*sin(uT*3.+hh*60.))*smoothstep(.06,.3,d);
 #endif
 col*=mix(.15,1.,smoothstep(.03,.42,d));
 float inn=smoothstep(1.,.95,d);
 float rim=exp(-pow((d-.97)/.04,2.));
 float ha=exp(-pow((d-.98)/.14,2.));
 vec3 C=col*inn*.95+vec3(.85,.7,1.)*rim*.9+vec3(.5,.25,.9)*ha*.3;
 float A=clamp(inn*.93+rim+ha*.25,0.,1.);
 gl_FragColor=vec4(C*uA,A*uA);}`;
function bhMesh(){const m=new T.Mesh(vgeo||(vgeo=new T.PlaneGeometry(3,3)),new T.ShaderMaterial({uniforms:{uT:{value:0},uA:{value:0}},vertexShader:BVS,fragmentShader:(lowEnd?'#define LOW\n':'')+BFS,transparent:true,depthWrite:false,premultipliedAlpha:true,side:T.DoubleSide}));
 m.rotation.x=-PI/2;m.renderOrder=-4;m.frustumCulled=false;VM.add(m);gs.add(m);return m}
/* できた瞬間：紫の輪と閃光 */
function bhInit(o){const P=TAP(!!(o.o&&o.o.team)),x=o.x,z=o.z,r=o.r;flash(x,z,P.v,3);
 ring(x,z,r*.15,r*1.05,.35,P.sp,.9,.1);ring(x,z,r*.05,r*.7,.5,P.v,.7,.11);
 E(0,TILE.flare,x,.8,z,0,0,0,.3,.5,r*1.4,0xffffff,P.v,1,0,0,0,rnd()*TAU,0,0,0);
 for(let i=0,n=N(10);i<n;i++)spk(x+R(-r,r)*.6,R(.4,1.4),z+R(-r,r)*.6,R(.3,.5),rnd()<.5?0xffffff:P.sp,R(.4,.7),0,R(.2,.8),0);
 for(let i=0,n=N(10);i<n;i++){const a=i/n*TAU+rnd()*.4;E(0,TILE.streak,x+Math.cos(a)*r*.95,.45,z-Math.sin(a)*r*.95,-Math.cos(a)*r*1.6,0,Math.sin(a)*r*1.6,.34,.09,.04,0xffffff,P.v,.85,0,0,0,0,0,.1,0)}}
/* 引き寄せている間：渦が一気に広がり、粒が中心へ吸い込まれ、爆発の直前に小さく縮んで白く光る */
function bhTick(q,dt){const P=TAP(!!(q.o&&q.o.team)),x=q.x,z=q.z,r=q.r,age=q.t0-q.t,bn=Math.min(1,age*7+.05),ed=1-Math.pow(1-bn,3),sh=.3+.7*Math.max(0,Math.min(1,q.t/.2)),f=ed,L=dt*1.7,pu=1+Math.sin(lt*14)*.015;
 if(!q.fx){q.fx=bhMesh();q.fx.position.set(x,.05,z)}
 const m=q.fx,sc=r*ed*sh*pu;m.scale.set(sc,sc,1);m.material.uniforms.uT.value=lt+q.x*.7;m.material.uniforms.uA.value=f;
 if(rnd()<dt*60*f){const a=rnd()*TAU,rr=r*R(.5,1),life=R(.3,.5),sp=rr/life,c=rnd()<.5?P.sp:P.v;
  E(0,TILE.dot,x+Math.cos(a)*rr,.15+R(0,.5),z-Math.sin(a)*rr,-Math.cos(a)*sp*.8-Math.sin(a)*rr*.9,R(0,.3),Math.sin(a)*sp*.8-Math.cos(a)*rr*.9,life,.15,.02,c,c,.9,0)}
 if(rnd()<dt*22*f){const a=rnd()*TAU,rr=r*R(.6,1),life=R(.2,.35),sp=rr/life*.9;
  E(0,TILE.streak,x+Math.cos(a)*rr,.4,z-Math.sin(a)*rr,-Math.cos(a)*sp,0,Math.sin(a)*sp,life,.07,.02,0xffffff,P.v,.8,0,0,0,0,0,.08,0)}
 if(rnd()<dt*14*f){const a=rnd()*TAU,rr=r*R(.2,.95);spk(x+Math.cos(a)*rr,R(.3,1),z-Math.sin(a)*rr,R(.3,.55),rnd()<.5?0xffffff:P.sp,R(.4,.7),-Math.cos(a)*rr*1.2,R(.2,.6),Math.sin(a)*rr*1.2)}
 EP(0,TILE.glow,x,.5,z,0,0,0,L,r*.9*sh,r*.9*sh,P.d,P.d,.35*f,.35*f);
 for(let i=0;i<3;i++){const aa=lt*5.2+i*TAU/3,rr=r*.82*ed;EP(0,TILE.star,x+Math.cos(aa)*rr,.4,z-Math.sin(aa)*rr,0,0,0,L,.5,.5,P.hi,P.v,.85*f,.85*f,0,0,aa,0,0,0)}
 if(q.t<.2){const k=r*.4*(1-q.t/.2);EP(0,TILE.flare,x,.9,z,0,0,0,L,k,k,0xffffff,P.v,.9,.9)}}
/* 爆発：渦を消して、紫の衝撃波・光の筋・星のかけら。q.ex=爆発の半径 */
function bhBoom(q){const P=TAP(!!(q.o&&q.o.team)),X=q.x,Z=q.z,r=q.ex||1.8;
 if(q.fx){gs.remove(q.fx);VM.delete(q.fx);q.fx.material.dispose();q.fx=null}
 flash(X,Z,P.v,5);
 E(0,TILE.flare,X,.9,Z,0,0,0,.3,r*1.4,r*3.8,0xffffff,P.v,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,X,.8,Z,0,0,0,.5,r*1.5,r*3.6,P.hi,P.d,.9,0);
 ring(X,Z,r*.2,r*2.4,.45,P.sp,.95,.1);ring(X,Z,r*.1,r*1.6,.6,P.v,.8,.11);ring(X,Z,q.r*.35,q.r*1.3,.5,P.v,.55,.12);
 E(0,TILE.rays,X,.12,Z,0,0,0,.3,r*1.2,r*3.2,0xffffff,P.v,.8,0,0,0,rnd()*TAU,0,0,2);
 for(let i=0,n=N(26);i<n;i++){const a=rnd()*TAU,s=R(5,13);E(0,TILE.streak,X,.6,Z,Math.cos(a)*s,R(1,6),Math.sin(a)*s,R(.35,.8),.1,.02,0xffffff,P.v,1,0,14,.7,0,0,.09,0)}
 for(let i=0,n=N(8);i<n;i++){const a=rnd()*TAU,s=R(2,6);E(0,TILE.shard,X,.8,Z,Math.cos(a)*s,R(1,5),Math.sin(a)*s,R(.5,.9),.24,.04,0xffffff,P.p,1,0,8,1,rnd()*TAU,R(-6,6),0,0)}
 for(let i=0,n=N(8);i<n;i++)spk(X+R(-r,r)*.8,R(.4,1.8),Z+R(-r,r)*.8,R(.3,.6),rnd()<.4?0xffffff:P.sp,R(.4,.7),R(-1,1),R(.5,2),R(-1,1));
 smoke(X,.5,Z,P.d,6,1.5,1.4,r*.9,.45);
 scorch(X,Z,r*1.15,0x16062e,3.5,.6)}

/* =====================================================================
   スナネム：ナイトメアストーム(悪夢の砂嵐)
   ・地面に敷くシェーダー(stormMesh)：渦巻く紺と紫の闇 / 外周をまわる光る鎖の輪 / ゆっくりまばたきする大きな目
     (シェーダーの座標は 半径1＝砂嵐の半径 q.r)
   ・粒：立ちのぼる黒い煙 / 青い光の粒 / カラフルな星 / 鎖のかけら
   ・できた瞬間：閃光・衝撃の輪・鎖のかけらが外へ飛ぶ・影の獣(青い目の黒い影)が3体ぬるっと現れて消える
   色を変えたいときは SFS の vec3(...) を直接いじる(闇=col / 鎖=chainC / 目=iris) */
const SVS=`varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const SFS=`uniform float uT;uniform float uA;uniform float uR;varying vec2 vP;
#define RB(b,r) mix(b,r,uR)
#ifdef LOW
#define NE 3
#define OC 3
#else
#define NE 5
#define OC 4
#endif
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),f.x),f.y);}
float fb(vec2 p){float v=0.,a=.5;for(int i=0;i<OC;i++){v+=a*nz(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
mat2 rt(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float lnk(vec2 q,float hl,float hw,float tk){vec2 w=vec2(abs(q.x)-(hl-hw),abs(q.y));float sd=length(max(w,0.))+min(max(w.x,w.y),0.)-hw;return 1.-smoothstep(tk*.35,tk,abs(sd));}
void main(){vec2 p=vP;float d=length(p);if(d>1.2)discard;float a=atan(p.y,p.x);
 vec2 q1=rt(-uT*.32+(1.-d)*2.2)*p;float n1=fb(q1*2.6+vec2(uT*.12,0.));
 vec2 q2=rt(uT*.21+d*1.4)*p;float n2=fb(q2*4.4-vec2(0.,uT*.18));
 vec3 col=mix(RB(vec3(.015,.008,.07),vec3(.07,.008,.015)),RB(vec3(.09,.04,.26),vec3(.26,.04,.06)),n1);
 col+=RB(vec3(.2,.1,.62),vec3(.62,.1,.14))*pow(n2,2.0)*1.5;
 col+=RB(vec3(.05,.22,.85),vec3(.85,.12,.1))*smoothstep(.45,1.,d)*n1*.55;
 col*=.55+.45*smoothstep(0.,.5,d);
 float inn=(1.-smoothstep(.92,1.,d))*(.8+.16*n1);
 vec3 C=col*inn*.92;float A=clamp(inn*.92,0.,1.);
 vec3 eC=vec3(0.);float eA=0.;
 for(int i=0;i<NE;i++){float fi=float(i);
  float h1=hs(vec2(fi,1.3)),h3=hs(vec2(fi,4.1)),h4=hs(vec2(fi,5.9));
  float tt=uT*.11+h4;float life=fract(tt);float sd=floor(tt);
  float vis=smoothstep(0.,.14,life)*(1.-smoothstep(.82,1.,life));
  float ang=hs(vec2(fi+sd*7.1,8.3))*6.2831853;float rr=.16+.58*hs(vec2(fi+sd*3.7,2.2));
  vec2 ec=vec2(cos(ang),sin(ang))*rr;float sz=.16+.1*h3;
  vec2 e=rt(ang+1.5708+(h1-.5)*.8)*(p-ec)/sz;
  float ex=min(abs(e.x),1.2);
  float lh=.62*(1.-pow(min(ex,1.),1.6));
  float dd=abs(e.y)-lh;
  float cov=(1.-smoothstep(-.03,.06,dd))*(1.-smoothstep(.98,1.04,ex))*vis;
  float pu=1.-smoothstep(.8,1.,length(vec2(e.x/.16,e.y/.5)));
  vec3 iris=mix(RB(vec3(.1,.5,1.),vec3(1.,.2,.1)),RB(vec3(.75,1.,1.),vec3(1.,.85,.75)),clamp(1.-ex*.9,0.,1.));
  iris=mix(iris,RB(vec3(.09,.02,.28),vec3(.28,.02,.04)),pu);
  iris+=vec3(1.)*(1.-smoothstep(.05,.12,length(e-vec2(-.38,.2))))*.8;
  float gl=exp(-max(dd,0.)*7.)*(1.-smoothstep(.9,1.5,abs(e.x)))*.4*vis;
  eC+=iris*cov+RB(vec3(.15,.5,1.),vec3(1.,.2,.12))*gl*(1.-cov);eA=max(eA,max(cov,gl*.7));}
 C=C*(1.-eA)+eC;A=max(A,eA);
 float NL=88.;float R0=.955;
 float sc=a/6.2831853*NL+uT*.45;float rad=d-R0;float cell=floor(sc);float lk=0.;
 for(int k=-1;k<=1;k++){float c=cell+float(k);float u=(sc-c-.5)*(6.2831853*R0/NL);
  float par=mod(c,2.);
  float f1=lnk(vec2(u,rad),.052,.024,.0075);
  float f2=(1.-smoothstep(.003,.0085,abs(rad)))*(1.-smoothstep(.04,.052,abs(u)));
  lk=max(lk,mix(f1,f2,step(.5,par)));}
 float cg=exp(-pow(rad/.05,2.));
 vec3 chainC=mix(RB(vec3(.2,.6,1.),vec3(1.,.3,.2)),RB(vec3(.9,.98,1.),vec3(1.,.95,.92)),lk*lk);
 C+=chainC*lk*1.1+RB(vec3(.12,.4,1.),vec3(1.,.2,.1))*cg*.5;A=max(A,max(lk,cg*.35));
 float ha=exp(-pow((d-1.)/.12,2.));C+=RB(vec3(.12,.18,.7),vec3(.7,.12,.15))*ha*.25;A=clamp(max(A,ha*.2),0.,1.);
 gl_FragColor=vec4(C*uA,A*uA);}`;
function stormMesh(){const m=new T.Mesh(vgeo||(vgeo=new T.PlaneGeometry(3,3)),new T.ShaderMaterial({uniforms:{uT:{value:0},uA:{value:0},uR:{value:0}},vertexShader:SVS,fragmentShader:(lowEnd?'#define LOW\n':'')+SFS,transparent:true,depthWrite:false,premultipliedAlpha:true,side:T.DoubleSide}));
 m.rotation.x=-PI/2;m.renderOrder=-4;m.frustumCulled=false;VM.add(m);gs.add(m);return m}
const STC=[0xffe27a,0xff9ad8,0x9ae8ff,0xffffff],STR=[0xffe27a,0xff9ad8,0xff8a6a,0xffffff];   /* 舞う星の色(敵は青→赤) */
const SPB={f:0x6a7cff,r1:0x8ad0ff,r2:0x8a5cff,fl:0x6a8cff,ry:0x6a5cff,c0:0xcfeaff,c1:0x3a8cff,ey:0x4ad0ff,b0:0x0c0624,b1:0x04010e,sm:0x120a38,k0:0x1a0c46,k1:0x070218,tr:0x6ab8ff,d0:0x9adfff,d1:0x3a6cff,og:0x5a3cff,og2:0xbfd8ff,st:[0xffe27a,0xff9ad8,0x9ae8ff,0xffffff]},   /* 味方・自分(青) */
 SPR={f:0xff4a3a,r1:0xff7a6a,r2:0xc0303a,fl:0xff5040,ry:0xe03030,c0:0xffd0c8,c1:0xd0303a,ey:0xff4030,b0:0x240608,b1:0x0e0102,sm:0x380a10,k0:0x3a0c12,k1:0x1a0206,tr:0xff6a5a,d0:0xffb0a0,d1:0xd02a2a,og:0xff3a3a,og2:0xffc8c0,st:[0xffe27a,0xff9ad8,0xff9a8a,0xffffff]};   /* 敵のプレアデスの必殺技(赤) */
function stormInit(o){const x=o.x,z=o.z,r=o.r,P=o.o&&o.o.team?SPR:SPB;
 o.fx=stormMesh();o.fx.position.set(x,.05,z);o.fx.scale.set(.01,.01,1);o.fx.material.uniforms.uA.value=0;o.fx.material.uniforms.uR.value=P===SPR?1:0;
 flash(x,z,P.f,4);
 ring(x,z,r*.1,r*1.08,.5,P.r1,.95,.1);ring(x,z,r*.05,r*.8,.75,P.r2,.7,.11);
 E(0,TILE.flare,x,.8,z,0,0,0,.4,.8,r*1.5,0xffffff,P.fl,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.rays,x,.12,z,0,0,0,.5,r*.6,r*2.4,0xffffff,P.ry,.8,0,0,0,rnd()*TAU,.5,0,2);
 for(let i=0,n=N(36);i<n;i++){const a=rnd()*TAU,s=R(5,11);E(0,TILE.ring,x,.3+R(0,.5),z,Math.cos(a)*s,R(.5,3),Math.sin(a)*s,R(.5,.95),.14,.3,P.c0,P.c1,1,0,6,1.2,rnd()*TAU,R(-6,6),0,0)}   /* 鎖のかけら */
 for(let i=0;i<3;i++){const a=i/3*TAU+R(0,1),d=r*R(.12,.4),bx=x+Math.cos(a)*d,bz=z+Math.sin(a)*d,vx=Math.cos(a)*1.3,vz=Math.sin(a)*1.3,ex=-Math.sin(a)*.2,ez=Math.cos(a)*.2;   /* 影の獣 */
  E(1,TILE.smoke,bx,.9,bz,vx,.3,vz,1.6,1.2,2.8,P.b0,P.b1,.95,0,0,1,rnd()*TAU,R(-.4,.4),0,0);
  [-1,1].forEach(sg=>E(0,TILE.flare,bx+ex*sg,1.15,bz+ez*sg,vx,.3,vz,1.3,.5,.18,0xffffff,P.ey,1,0,0,1,rnd()*TAU,0,0,0))}
 smoke(x,.5,z,P.sm,10,2.2,1.8,r*.55,.65);
 for(let i=0,n=N(14);i<n;i++)spk(x+R(-r,r)*.7,R(.3,1.4),z+R(-r,r)*.7,R(.28,.5),P.st[(rnd()*4)|0],R(.7,1.2),R(-.4,.4),R(.4,1.2),R(-.4,.4))}
/* 持続中：闇が一気に広がり、終わる直前の0.9秒でふわっと消える */
function stormTick(q,dt){const m=q.fx;if(!m)return;const P=q.o&&q.o.team?SPR:SPB;const x=q.x,z=q.z,r=q.r,age=q.t0-q.t,gr=Math.min(1,age*3.4),ed=1-Math.pow(1-gr,3),fd=Math.min(1,q.t/.9),f=ed*fd,L=dt*1.7,sc=r*ed*(.97+.03*fd);
 m.scale.set(sc,sc,1);m.material.uniforms.uT.value=lt+q.x*.7;m.material.uniforms.uA.value=f;
 EP(0,TILE.ring,x,.07,z,0,0,0,L,sc*2,sc*2,P.tr,P.tr,.3*f,.3*f,0,0,0,0,0,2);
 if(rnd()<dt*16*f){const a=rnd()*TAU,rr=r*Math.sqrt(rnd())*.95;E(1,TILE.smoke,x+Math.cos(a)*rr,.2,z+Math.sin(a)*rr,-Math.sin(a)*.5,R(.4,.9),Math.cos(a)*.5,R(1.2,1.9),.9,2.4,P.k0,P.k1,.5*f,0,-.2,.8,rnd()*TAU,R(-.5,.5),0,0)}   /* 黒い煙 */
 if(rnd()<dt*18*f){const a=rnd()*TAU,rr=r*R(.2,.98);E(0,TILE.dot,x+Math.cos(a)*rr,.15+R(0,.6),z+Math.sin(a)*rr,-Math.sin(a)*1.4,R(.2,.8),Math.cos(a)*1.4,R(.7,1.2),.12,.02,P.d0,P.d1,.9,0,-.5,.3,0,0,0,0)}   /* 青い光の粒 */
 if(rnd()<dt*5*f){const a=rnd()*TAU,rr=r*Math.sqrt(rnd())*.9;spk(x+Math.cos(a)*rr,R(.3,1.1),z+Math.sin(a)*rr,R(.25,.45),P.st[(rnd()*4)|0],R(.6,1.1),R(-.3,.3),R(.3,.9),R(-.3,.3))}   /* 星 */
 if(rnd()<dt*7*f){const a=rnd()*TAU;E(0,TILE.ring,x+Math.cos(a)*r*.95,.2,z+Math.sin(a)*r*.95,-Math.sin(a)*1.2,R(.5,1.6),Math.cos(a)*1.2,R(.5,.9),.12,.24,P.c0,P.c1,.9,0,2,.6,rnd()*TAU,R(-4,4),0,0)}   /* 鎖のかけら */
 if(rnd()<dt*6*f){const a=rnd()*TAU,rr=r*Math.sqrt(rnd())*.9;E(0,TILE.cres,x+Math.cos(a)*rr,R(.35,1),z+Math.sin(a)*rr,-Math.sin(a)*.6,R(.2,.6),Math.cos(a)*.6,R(.6,1),R(.4,.65),.14,P.ey,P.r2,.9,0,0,1,rnd()*TAU,R(-2,2),0,0)}   /* 悪夢の三日月 */
 if(q.t<.9&&rnd()<dt*30){const a=rnd()*TAU,rr=r*Math.sqrt(rnd());E(1,TILE.smoke,x+Math.cos(a)*rr,.3,z+Math.sin(a)*rr,0,R(.5,1.2),0,R(.7,1.1),.8,2,P.k0,P.k1,.35,0,-.3,1,rnd()*TAU,.5,0,0)}}
function stormEnd(q){const P=q.o&&q.o.team?SPR:SPB;if(q.fx){gs.remove(q.fx);VM.delete(q.fx);q.fx.material.dispose();q.fx=null}
 smoke(q.x,.5,q.z,P.sm,N(8),2,1.4,q.r*.4,.5);ring(q.x,q.z,q.r*.9,q.r*1.15,.5,P.tr,.6,.1)}
/* =====================================================================
   スナネム：通常攻撃「ジャリ投げ」＝ 影の獣の群れ(黒い煙・青く光る目・青い鎖・星くず)
   ・扇状の7発のうち、SN_V に書いた番号の弾が「影の獣」(大きな黒い煙のかたまり。ギザギザの冠と、青く光るひし形の目)
     ほかの弾はちいさな影のかたまり。どれも後ろに 黒い煙の粒 / 青い鎖 / 星 / 青い光の粒 を引きながら飛ぶ
   ・絵は beastAtlas() が起動時に描く。獣の数・種類を変えたいときは SN_V だけ、大きさは snFx の hs の行
   ===================================================================== */
const SN_V={1:1,3:0,5:2};   /* 弾の番号(0〜6) : 獣の絵(0,1=目をあけた / 2=目を閉じた)。ここにない弾は小さな影のかたまり */
let cvF=-1;const cR=new T.Vector3(1,0,0),cU=new T.Vector3(0,1,0),cD=new T.Vector3();
function camVec(){if(cvF===fr||!cam)return;cvF=fr;cam.updateMatrixWorld();cR.setFromMatrixColumn(cam.matrixWorld,0);cU.setFromMatrixColumn(cam.matrixWorld,1)}   /* カメラの右・上(目の光を絵の目の位置に合わせるため) */
const snP=()=>3+((rnd()*3)|0);   /* 煙のかたまりの絵(3〜5)をランダムに選ぶ */
function snInit(b){let i=0;if(b.grp){i=b.grp._pi||0;b.grp._pi=i+1}b.pi=i;b.bv=SN_V[i]==null?-1:SN_V[i];b.ph=rnd()*TAU;b.fl=null;b.t1=b.t2=b.t3=0;b._hs=.4}
function snFx(b,dt,L){camVec();const en=!!(b.o&&b.o.team),SC=en?STR:STC,x=b.x,z=b.z,y=b.m.position.y,sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,t=lt+b.ph,bst=b.bv>=0;
 if(b.fl==null){cD.set(dx,0,dz).transformDirection(cam.matrixWorldInverse);b.fl=cD.x>0?1:0;b.ag=Math.atan2(cD.y,cD.x)}   /* 進む向き(画面上)を最初に1回だけ決める：右向きなら絵を左右反転 */
 const k=Math.max(0,Math.min(1,1-b.l/b.s0)),e=1-Math.pow(1-Math.min(1,k*2.4),3),
  hs=bst?.5+.55*e:.34+.2*e,   /* 頭の大きさ：飛びながらふくらむ(獣 .5→1.05 / 小さいかたまり .34→.54) */
  hy=y+Math.sin(t*10)*.05,tile=(bst?b.bv:7)+(b.fl?8:0);b._hs=hs;
 /* 頭：地面の影 / 後ろの青いにじみ / 黒い煙の体(絵) / 目の光 */
 EP(1,TILE.blot,x,.05,z,0,0,0,L,hs*1.1,hs*1.1,0x000000,0x000000,.3,.3,0,0,0,0,0,2);
 EP(1,TILE.glow,x,hy,z,0,0,0,L,hs*1.9,hs*1.9,en?0xc01830:0x2a5cff,en?0xc01830:0x2a5cff,.4,.4,0,0,0,0,0,0);
 EP(3,tile,x,hy,z,0,0,0,L,hs,hs,en?0xffc8c0:0xffffff,en?0xffc8c0:0xffffff,1,1,0,0,Math.sin(t*7)*.07,0,0,0);
 if(!bst||b.bv!=2){const ex=bst?(b.bv==1?.008:-.047):-.016,ey=bst?(b.bv==1?-.055:-.039):-.039,e0=b.fl?-ex:ex,pu=.75+.25*Math.sin(t*14),
   ox=(cR.x*e0+cU.x*ey)*hs,oy=(cR.y*e0+cU.y*ey)*hs,oz=(cR.z*e0+cU.z*ey)*hs;
  EP(0,TILE.glow,x+ox,hy+oy,z+oz,0,0,0,L,hs*.7,hs*.7,en?0xff5a4a:0x5ab8ff,en?0xff5a4a:0x5ab8ff,.5*pu,.5*pu,0,0,0,0,0,0);
  EP(0,TILE.flare,x+ox,hy+oy,z+oz,0,0,0,L,hs*.4,hs*.18,0xffffff,en?0xffc8c0:0xbfe8ff,.55*pu,.55*pu,0,0,0,0,0,0)}
 /* 尾：黒い煙の粒(小さくしぼむもの・ふくらむものが混ざる) */
 b.t1+=dt;if(b.t1>(bst?.028:.04)){b.t1=0;const s0=R(.34,.52)*(bst?1:.65),sh=rnd()<.6;
  E(3,snP(),x-dx*R(.05,.35)+R(-.18,.18),hy+R(-.2,.15),z-dz*R(.05,.35)+R(-.18,.18),-dx*R(.2,.7)+R(-.2,.2),R(.1,.5),-dz*R(.2,.7)+R(-.2,.2),R(.32,.5),s0,s0*(sh?.35:1.5),en?0xffc8c0:0xffffff,en?0xffc8c0:0xffffff,.95,0,0,1.6,rnd()*TAU,R(-2,2),0,0)}
 /* 尾：青い鎖(進む向きに合わせて横たわり、すっと消える) */
 b.t2+=dt;if(b.t2>(bst?.07:.1)){b.t2=0;const s0=R(.5,.72)*(bst?1:.7);
  E(3,6,x-dx*R(.1,.4)+R(-.12,.12),hy+R(-.25,.2),z-dz*R(.1,.4)+R(-.12,.12),-dx*R(.3,1),R(-.1,.3),-dz*R(.3,1),R(.26,.38),s0,s0*.8,en?0xffb0a0:0xffffff,en?0xffb0a0:0xffffff,1,0,0,1,b.ag+R(-.35,.35),R(-1,1),0,0)}
 /* 尾：カラフルな星 */
 b.t3+=dt;if(b.t3>.045){b.t3=0;if(rnd()<.7){const c=SC[(rnd()*4)|0];
  E(0,TILE.star,x-dx*R(0,.5)+R(-.4,.4),hy+R(-.35,.35),z-dz*R(0,.5)+R(-.4,.4),R(-.3,.3)-dx*.3,R(.2,.9),R(-.3,.3)-dz*.3,R(.35,.6),R(.16,.28)*(bst?1:.8),.05,c,c,1,0,0,1,rnd()*TAU,R(-4,4),0,0)}}
 /* 青い光の粒 */
 if(rnd()<dt*30)E(0,TILE.dot,x-dx*R(0,.3)+R(-.3,.3),hy+R(-.3,.3),z-dz*R(0,.3)+R(-.3,.3),0,R(.1,.5),0,R(.25,.45),R(.07,.12),.02,en?0xffc8c0:0xbfe8ff,en?0xd02a3a:0x3a7cff,.9,0,0,.5,0,0,0,0);
 if(bst&&rnd()<dt*10)E(0,TILE.cres,x-dx*.3,hy+R(-.2,.3),z-dz*.3,-dx*.6,R(.1,.4),-dz*.6,R(.35,.55),R(.3,.45),.12,en?0xff8a6a:0x9ae8ff,en?0xd02a3a:0x6a5cff,.9,0,0,1.2,rnd()*TAU,R(-3,3),0,0)}
/* 銃口：黒い煙がぼふっと広がり、鎖のかけらと星が散る */
function snMuzzle(x,z,a,en){
 const SC=en?STR:STC,tint=en?0xffc8c0:0xffffff;
 for(let i=0,n=N(5);i<n;i++){const aa=a+R(-.5,.5),s=R(1.5,4);E(3,snP(),x,.9+R(-.1,.15),z,Math.cos(aa)*s,R(.1,.6),Math.sin(aa)*s,R(.3,.45),.3,.8,tint,tint,.9,0,0,3,rnd()*TAU,R(-2,2),0,0)}
 for(let i=0,n=N(4);i<n;i++){const aa=a+R(-.6,.6),s=R(2,5),c=SC[(rnd()*4)|0];E(0,TILE.star,x,.95,z,Math.cos(aa)*s,R(.2,1.2),Math.sin(aa)*s,R(.3,.5),R(.16,.26),.05,c,c,1,0,0,1.5,rnd()*TAU,R(-5,5),0,0)}
 ring(x,z,.15,1.5,.32,en?0xff6a5a:0x6ab8ff,.7)}
/* 当たったとき：青い閃光・黒い煙・鎖のかけら・星 */
function snHit(b,x,z){const en=!!(b.o&&b.o.team),SC=en?STR:STC,tint=en?0xffc8c0:0xffffff,sp=Math.hypot(b.vx,b.vz)||1,ux=b.vx/sp,uz=b.vz/sp,y=1;
 flash(x,z,en?0xff5a4a:0x4a7cff,.9);
 E(0,TILE.flare,x,y,z,0,0,0,.18,1.3,.4,0xffffff,en?0xff6a5a:0x4ab0ff,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,y,z,0,0,0,.25,1,2.2,en?0xff5a4a:0x4a8cff,en?0x8f1626:0x2a3cff,.7,0,0,0,0,0,0,0);
 ring(x,z,.15,1.5,.35,en?0xff6a5a:0x6ab8ff,.8);ring(x,z,.1,1,.45,en?0xd02a3a:0x8a5cff,.55,.1);
 for(let i=0,n=N(4);i<n;i++){const a=rnd()*TAU,s=R(.6,2);E(3,snP(),x,y+R(-.1,.2),z,Math.cos(a)*s+ux*.8,R(.3,1.2),Math.sin(a)*s+uz*.8,R(.4,.6),.4,1.1,tint,tint,.95,0,0,2,rnd()*TAU,R(-2,2),0,0)}
 for(let i=0,n=N(3);i<n;i++){const a=rnd()*TAU,s=R(2,4.5);E(3,6,x,y,z,Math.cos(a)*s,R(.5,2.5),Math.sin(a)*s,R(.3,.5),.7,.5,en?0xffb0a0:0xffffff,en?0xffb0a0:0xffffff,1,0,5,2,rnd()*TAU,R(-6,6),0,0)}
 for(let i=0,n=N(7);i<n;i++){const a=rnd()*TAU,s=R(1.5,4.5),c=SC[(rnd()*4)|0];E(0,TILE.star,x,y,z,Math.cos(a)*s,R(.5,3),Math.sin(a)*s,R(.4,.7),R(.2,.34),.05,c,c,1,0,4,1.2,rnd()*TAU,R(-6,6),0,0)}}
/* 消えるとき(kind 0=射程切れ / 1=壁や敵に当たった)：獣はふわっとふくらんで消え、煙と星が散る */
function snEnd(b,kind){const en=!!(b.o&&b.o.team),SC=en?STR:STC,tint=en?0xffc8c0:0xffffff,x=b.x,z=b.z,y=b.m.position.y,hs=b._hs||.4,bst=b.bv>=0;
 if(bst)E(3,b.bv+(b.fl?8:0),x,y,z,b.vx*(kind==1?0:.18),.25,b.vz*(kind==1?0:.18),kind==1?.15:.28,hs,hs*(kind==1?1.35:1.3),tint,tint,1,0,0,1.5,0,0,0,0);
 for(let i=0,n=N(bst?4:2);i<n;i++)E(3,snP(),x+R(-.2,.2),y+R(-.1,.2),z+R(-.2,.2),R(-.5,.5)+b.vx*.08,R(.2,.8),R(-.5,.5)+b.vz*.08,R(.4,.6),hs*.6,hs*1.4,tint,tint,.9,0,0,1.5,rnd()*TAU,R(-2,2),0,0);
 for(let i=0,n=N(bst?5:2);i<n;i++){const a=rnd()*TAU,s=R(.8,2.6),c=SC[(rnd()*4)|0];E(0,TILE.star,x,y,z,Math.cos(a)*s,R(.3,1.6),Math.sin(a)*s,R(.35,.6),R(.16,.28),.05,c,c,1,0,2,1.3,rnd()*TAU,R(-5,5),0,0)}}
/* スナネムの弾：通常=影の獣(上の snFx) / 必殺=黒い夢の玉(紫の光・青い鎖のかけら) */
function sandFx(b,dt,L){const x=b.x,z=b.z,y=b.m.position.y,P=b.o&&b.o.team?SPR:SPB;
 if(b.vk=='pebble'){snFx(b,dt,L);return}
 EP(1,TILE.blot,x,.05,z,0,0,0,L,1,1,0x000000,0x000000,.28,.28,0,0,0,0,0,2);
 EP(0,TILE.glow,x,y,z,0,0,0,L,3,3,P.og,P.og,.55,.55);
 EP(0,TILE.glow,x,y,z,0,0,0,L,1.4,1.4,P.og2,P.og2,.35,.35);
 if(b.ta>.03){b.ta=0;const a=rnd()*TAU,d=R(.2,.55);
  E(1,TILE.smoke,x,y,z,R(-.3,.3),R(0,.4),R(-.3,.3),R(.5,.8),.5,1.3,P.k0,P.k1,.5,0,0,1.2,rnd()*TAU,1,0,0);
  E(0,TILE.ring,x+Math.cos(a)*d,y+R(-.2,.2),z+Math.sin(a)*d,R(-.5,.5),R(-.2,.5),R(-.5,.5),R(.35,.55),.12,.22,P.c0,P.c1,.9,0,0,.5,rnd()*TAU,R(-5,5),0,0);
  if(rnd()<.5)spk(x+R(-.4,.4),y+R(-.3,.3),z+R(-.4,.4),R(.18,.3),P.st[(rnd()*4)|0],R(.4,.7),R(-.4,.4),R(.2,.6),R(-.4,.4))}
 const oa=lt*4.4;for(let i=0;i<2;i++){const aa=oa+i*PI;EP(0,TILE.ring,x+Math.cos(aa)*.55,y+Math.sin(aa*2)*.14,z+Math.sin(aa)*.55,0,0,0,L,.34,.34,P.c0,P.c1,.9,.9,0,0,aa,0,0,0)}}

/* ---------- 爆発 ---------- */
function explode(b,Rd){{const i=b.o&&b.o.c?b.o.c.id:-1;if(i==3||i==5||i==37)boom(b.x,b.z,Rd,i==3)}const o=b.o,id=o&&o.c?o.c.id:-1,big=!!b.big,teal=id===3,hot=teal?0xffffff:0xffeaa0,mid=teal?0x4ff0e0:0xff8a1a,dk=teal?0x0a5a66:0x5a1408,X=b.x,Z=b.z,r=Rd;
 if(id===18&&!big){shiriBurst(X,Z,r,!!(o&&o.team));return}   /* シリウスのスターボムは青い爆発 */
 flash(X,Z,teal?0x60fff0:0xff9a40,big?6:3.4);
 E(0,TILE.flare,X,.9,Z,0,0,0,.3,r*1.6,r*4,0xffffff,hot,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,X,.8,Z,0,0,0,.45,r*1.5,r*3.6,hot,mid,.9,0,0,0,0,0,0,0);
 for(let i=0,n=N(big?16:9);i<n;i++){const a=rnd()*TAU,s=R(.6,2.6)*r;E(0,TILE.glow,X+Math.cos(a)*r*.2,.6,Z+Math.sin(a)*r*.2,Math.cos(a)*s,R(.5,2.5),Math.sin(a)*s,R(.35,.6),r*.7,r*1.7,hot,dk,.85,0,0,3.2,0,0,0,0)}
 for(let i=0,n=N(big?12:7);i<n;i++){const a=rnd()*TAU,s=R(.4,2)*r;E(0,TILE.flame,X,.4,Z,Math.cos(a)*s,R(2.2,5.5),Math.sin(a)*s,R(.4,.7),r*.5,r*1.1,hot,mid,1,-1.5,0,2,R(-.3,.3),R(-1,1),0,0)}
 ring(X,Z,r*.2,r*2.3,.42,hot,.95,.1);ring(X,Z,r*.1,r*1.6,.55,mid,.7,.11);
 E(0,TILE.rays,X,.12,Z,0,0,0,.28,r*1.2,r*3,0xffffff,mid,.8,0,0,0,rnd()*TAU,0,0,2);
 for(let i=0,n=N(big?44:24);i<n;i++){const a=rnd()*TAU,s=R(5,14)*(big?1.3:1);E(0,TILE.streak,X,.6,Z,Math.cos(a)*s,R(1,6),Math.sin(a)*s,R(.35,.8),.1,.02,0xffffff,mid,1,0,16,.7,0,0,.09,0)}
 smoke(X,.5,Z,teal?0x1a4a54:0x38302e,big?11:6,big?2.1:1.4,1.6,r*.9,.5);
 debris(X,Z,big?12:6,0x6a4a30);
 scorch(X,Z,r*1.15,teal?0x0a2a30:0x120a08,big?6:4,.65);
 E(0,TILE.crack,X,.05,Z,0,0,0,big?4:2.5,r*2,r*2,mid,0x200400,.6,0,0,0,rnd()*TAU,0,0,2);
 if(id===3){for(let i=0,n=N(10);i<n;i++){const a=rnd()*TAU,s=R(1,4)*r*.7;E(1,TILE.smoke,X+Math.cos(a)*r*.3,.5,Z+Math.sin(a)*r*.3,Math.cos(a)*s,R(1,2.6),Math.sin(a)*s,R(.7,1.1),.6,1.6,0x2a8a84,0x0a3a44,.5,0,-.6,1.8,rnd()*TAU,1.3,0,0)}
  for(let i=0,n=N(8);i<n;i++){const a=rnd()*TAU,s=R(2,6);E(0,TILE.star,X,.9,Z,Math.cos(a)*s,R(1,3.5),Math.sin(a)*s,R(.45,.75),.3,.04,0xffffff,(o&&typeof P0!=='undefined'&&o.team!==P0.team)?G1R:0x4ff0e0,.95,0,7,1.4,rnd()*TAU,R(-7,7),0,0)}}
 if(id===5){for(let i=0,n=N(big?14:8);i<n;i++){const a=rnd()*TAU,s=R(3,9)*(big?1.25:1);E(1,TILE.shard,X,.6,Z,Math.cos(a)*s,R(2.5,6.5),Math.sin(a)*s,R(.55,.95),big?.3:.2,.08,i%3?0xd62828:0x8a5a2a,0x3a1408,1,.75,15,.6,rnd()*TAU,R(-9,9),0,0)}
  for(let i=0,n=N(big?16:9);i<n;i++){const a=rnd()*TAU,s=R(4,11);E(0,TILE.dot,X,.7,Z,Math.cos(a)*s,R(1.5,5),Math.sin(a)*s,R(.4,.8),.1,.02,0xffffff,0xffa020,1,13,.7,0,0,0,0)}}}

/* ---------- nova (衝撃波・回復・着地) ---------- */
function nova(u,s){const id=u.c.id,p=pal(id),x=u.x,z=u.z,r=s.r;if(s.skSup)return;   /* さやかの着地は専用演出(sayaLandFx)だけ。汎用の橙爆発+黒い地割れを重ねない */
 if(s.slam&&id==17){const EN=!!u.team,CY=EN?0xff6a4a:0x8fe4ff;flash(x,z,CY,5);   /* マヒルの着地: 氷のひび+雪の噴水(元の橙色の火花も残す) */
  E(0,TILE.flare,x,.8,z,0,0,0,.3,r,r*3.2,0xffffff,CY,1,0,0,0,0,0,0,0);
  ring(x,z,.3,r*1.15,.5,0xffffff,1,.1);ring(x,z,.2,r*.85,.65,CY,.9,.11);ring(x,z,.1,r*1.5,.4,EN?0xff8a6a:0xff7a2a,.55,.12);
  E(1,TILE.crack,x,.05,z,0,0,0,4,r*2.2,r*2.2,0x10222e,0x10222e,.8,0,0,0,rnd()*TAU,0,0,2);E(0,TILE.crack,x,.06,z,0,0,0,1.3,r*2.1,r*2.2,CY,0x0a2a3a,.95,0,0,0,rnd()*TAU,0,0,2);
  for(let i=0,n=N(20);i<n;i++){const a=i/n*TAU+rnd()*.3;E(0,i%2?TILE.snow:TILE.shard,x+Math.cos(a)*r*.35,.3,z+Math.sin(a)*r*.35,Math.cos(a)*r*R(1,1.9),R(2.2,5),Math.sin(a)*r*R(1,1.9),R(.6,1),.34,.07,0xffffff,CY,.95,0,8,1,rnd()*TAU,R(-5,5),0,0)}
  for(let i=0,n=N(8);i<n;i++){const a=rnd()*TAU;E(0,TILE.cres,x,.6,z,Math.cos(a)*R(1.5,4),R(1.5,3.5),Math.sin(a)*R(1.5,4),R(.5,.8),.42,.08,0xffffff,CY,.9,0,5,1.2,rnd()*TAU,R(-6,6),0,0)}
  smoke(x,.3,z,EN?0xffd8d0:0xd8f6ff,6,1.4,1.1,r*.9,.32);sparks(x,.5,z,EN?0xffc0a0:0xffc060,14,9,5,.08);return}
 if(s.slam){flash(x,z,0xff9a40,6);
  E(0,TILE.flare,x,.8,z,0,0,0,.3,r,r*3.4,0xffffff,0xffc070,1,0,0,0,0,0,0,0);
  ring(x,z,.3,r*1.15,.5,0xffe0b0,1,.1);ring(x,z,.2,r*.85,.65,0xff8a2b,.8,.11);ring(x,z,.1,r*1.5,.38,0xffffff,.5,.12);
  E(1,TILE.crack,x,.05,z,0,0,0,5,r*2.3,r*2.3,0x1a0e08,0x1a0e08,.85,0,0,0,rnd()*TAU,0,0,2);E(0,TILE.crack,x,.06,z,0,0,0,1.4,r*2.2,r*2.3,0xff9a30,0x400800,.95,0,0,0,rnd()*TAU,0,0,2);
  scorch(x,z,r*.9,0x1a0e08,5,.5);
  for(let i=0,n=N(18);i<n;i++){const a=i/n*TAU+rnd()*.3;E(1,TILE.smoke,x+Math.cos(a)*r*.4,.25,z+Math.sin(a)*r*.4,Math.cos(a)*r*1.7,.5,Math.sin(a)*r*1.7,R(.7,1.1),.6,1.8,0x9a7a5a,0x6a5a4a,.5,0,0,3,rnd()*TAU,1,0,0)}
  debris(x,z,14,0x7a5a3a);sparks(x,.5,z,0xffc060,22,10,6,.09);
  if(id==2){const en=typeof P0!=='undefined'&&u.team!==P0.team;for(let i=0,n=N(14);i<n;i++){const a=i/n*TAU+rnd()*.25;E(1,TILE.smoke,x+Math.cos(a)*r*.55,.3,z+Math.sin(a)*r*.55,Math.cos(a)*r*R(1.4,2.1),R(.8,2.2),Math.sin(a)*r*R(1.4,2.1),R(.8,1.25),.65,2,0x9a7a58,0x6a5a4a,.52,0,-.2,2.6,rnd()*TAU,R(-1.5,1.5),0,0)}
   for(let i=0,n=N(10);i<n;i++){const a=rnd()*TAU,s=R(3,8);E(1,TILE.shard,x,.4,z,Math.cos(a)*s,R(3,7),Math.sin(a)*s,R(.55,.95),.24,.09,0x8a6a44,0x2a1a10,1,.8,16,.6,rnd()*TAU,R(-9,9),0,0)}
   ring(x,z,r*.35,r*1.75,.55,en?G1R:0xff8a2b,.8,.13)}return}
 if(s.rev||s.h){flash(x,z,0x7dffa0,3.4);
  ring(x,z,.2,r,.55,0x6dff7a,.95,.1);ring(x,z,.1,r*.7,.75,0xff9ad0,.8,.11);ring(x,z,.1,r*1.1,.4,0xffffff,.5,.12);
  E(0,TILE.glow,x,.1,z,0,0,0,.8,r*2,r*2.6,0x6dff7a,0x6dff7a,.35,0,0,0,0,0,0,2);
  E(0,TILE.streak,x,0,z,0,7,0,.6,r*.5,r*.15,0xffffff,0x6dff7a,.55,0,0,0,0,0,0,1);
  for(let i=0,n=N(22);i<n;i++){const a=rnd()*TAU,d=R(.3,r*.95);E(0,i%3?TILE.cross:TILE.star,x+Math.cos(a)*d,.2,z+Math.sin(a)*d,0,R(1.5,3.8),0,R(.8,1.4),R(.2,.34),.06,i%2?0xc8ffd0:0xffd0ec,i%2?0x40ff70:0xff7ab8,1,0,0,.6,0,R(-1,1),0,0)}
  if(id==8){for(let i=0,n=N(12);i<n;i++){const a=i/n*TAU;E(0,TILE.cross,x+Math.cos(a)*r*.72,.35,z+Math.sin(a)*r*.72,0,R(2,3.4),0,R(.9,1.3),.34,.07,0xffffff,0xff7ab8,1,0,0,.7,0,R(-1.5,1.5),0,0)}
   E(0,TILE.flare,x,1.1,z,0,0,0,.35,1.6,4.2,0xffffff,0xff9ad0,.9,0,0,0,0,0,0,0);ring(x,z,r*.5,r*1.25,.6,0xff7ab8,.7,.13)}return}
 if(id==10){const EN=!!u.team,G2=EN?0xff5a3a:0xffd23f,PK2=EN?0xff8a6a:0xff9ad0;flash(x,z,EN?0xffc0a0:0xfff0b0,5);
  [[.15,r*1,.55,0xffffff],[.1,r*.7,.75,G2],[.1,r*1.35,.4,PK2]].forEach(([a,b,l,c],i)=>ring(x,z,a,b,l,c,.95-i*.15,.1+i*.01));
  E(0,TILE.rays,x,.14,z,0,0,0,.4,r*1.2,r*3.3,0xffffff,G2,.9,0,0,0,rnd()*TAU,.6,0,2);E(0,TILE.glow,x,.1,z,0,0,0,.5,r*2,r*3.4,EN?0xffd0b8:0xfff0b0,G2,.55,0,0,0,0,0,0,2);
  E(0,TILE.flare,x,1,z,0,0,0,.3,r*.7,r*2.4,0xffffff,G2,1,0,0,0,0,0,0,0);
  E(0,TILE.streak,x,0,z,0,9,0,.55,r*.55,r*.12,0xffffff,G2,.6,0,0,0,0,0,0,1);   /* アイドルのスポットライトのような光の柱 */
  for(let i=0,n=N(28);i<n;i++){const a=i/n*TAU,s2=R(5,9);E(0,i%2?TILE.star:TILE.shard,x,.7,z,Math.cos(a)*s2,R(.4,2),Math.sin(a)*s2,R(.5,.9),.34,.06,0xffffff,i%2?G2:PK2,1,2,2,0,rnd()*TAU,R(-6,6),0,0)}
  for(let i=0,n=N(16);i<n;i++){const a=rnd()*TAU,d=R(.2,r*.7);E(0,TILE.snow,x+Math.cos(a)*d,.3,z+Math.sin(a)*d,Math.cos(a)*R(.5,2),R(2.5,5),Math.sin(a)*R(.5,2),R(.8,1.3),.34,.08,0xffffff,EN?0xffc8b8:0xffffff,.95,0,5.5,1,rnd()*TAU,R(-3,3),0,0)}   /* 雪の噴水 */
  sparks(x,.7,z,EN?0xffc0a0:0xfff0b0,16,11,3,.09);smoke(x,.3,z,EN?0xffd8d0:0xf0e8ff,6,1.5,1,r*.9,.3);return}
 flash(x,z,p.c,2.4);ring(x,z,.2,r,.5,p.c,.95,.1);ring(x,z,.1,r*.7,.65,0xffffff,.7,.11);burst(x,.7,z,p.c,18);sparks(x,.7,z,p.h,12,8,3,.08)}
function charge(u,s){const id=u.c.id,p=pal(id),x=u.x,z=u.z,w=s.wind||.3;
 E(0,TILE.glow,x,.1,z,0,0,0,w+.2,.5,(s.r||3)*1.6,p.c,p.c,.6,0,0,0,0,0,0,2);ring(x,z,s.r||3,.3,w,p.h,.9,.1);
 for(let i=0,n=N(22);i<n;i++){const a=rnd()*TAU,d=R(1.8,3.2),sp=d/w;E(0,i%2?TILE.star:TILE.dot,x+Math.cos(a)*d,R(.2,1.4),z+Math.sin(a)*d,-Math.cos(a)*sp,0,-Math.sin(a)*sp,w,.22,.05,0xffffff,p.c,1,0,0,0,rnd()*TAU,R(-4,4),0,0)}
 if(id==10)for(let i=0,n=N(12);i<n;i++){const a=rnd()*TAU,d=R(2.2,3.6),sp=d/w;E(0,TILE.snow,x+Math.cos(a)*d,R(.3,1.6),z+Math.sin(a)*d,-Math.cos(a)*sp,R(-.2,.4),-Math.sin(a)*sp,w,.32,.07,0xffffff,u.team?0xffc8b8:0xffffff,.95,0,0,0,rnd()*TAU,R(-3,3),0,0)}}   /* 溜めの間に雪の結晶が吸い込まれる */

/* ---------- 稲妻 ---------- */
function bolt(p,q){zap({x:p.x,z:p.z},{x:q.x,z:q.z},{w:1.4,c:0x3aa0ff});return;const a=[p.x,1.05,p.z],b=[q.x,1.05,q.z],d=Math.hypot(b[0]-a[0],b[2]-a[2])||1,nx=-(b[2]-a[2])/d,nz=(b[0]-a[0])/d;
 const one=(life,w,jit)=>{let px=a[0],py=a[1],pz=a[2];const n=Math.max(5,Math.round(d*1.5));for(let i=1;i<=n;i++){const k=i/n,j=i<n?R(-1,1)*jit:0,x=a[0]+(b[0]-a[0])*k+nx*j,y=a[1]+(b[1]-a[1])*k+(i<n?R(-.25,.25):0),z=a[2]+(b[2]-a[2])*k+nz*j;
   E(0,TILE.streak,px,py,pz,x-px,y-py,z-pz,life,w*3.4,w*3.4,0x4ac8ff,0x2a6aff,.55,.0,0,0,0,0,0,1);
   E(0,TILE.streak,px,py,pz,x-px,y-py,z-pz,life,w,w,0xffffff,0xbfeaff,1,0,0,0,0,0,0,1);
   if(i<n&&rnd()<.5)E(0,TILE.dot,x,y,z,R(-2,2),R(0,2),R(-2,2),.25,.1,.02,0xffffff,0x8ae6ff,1,6,1,0,0,0,0,0);
   if(i<n&&rnd()<.34)E(0,TILE.flare,x,y,z,0,0,0,life*1.15,w*5.5,w*1.6,0xffffff,0x6ad0ff,.95,0,0,0,rnd()*TAU,0,0,0);   /* 稲妻の節で光る玉 */
   if(i<n&&rnd()<.22){const bl=R(.5,1.4),ba=R(-1.2,1.2);E(0,TILE.streak,x,y,z,(b[0]-a[0])/d*bl*.6+nx*Math.sin(ba)*bl,R(-.3,.3),(b[2]-a[2])/d*bl*.6+nz*Math.sin(ba)*bl,life*.8,w*1.6,w*1.6,0xbfeaff,0x4ac8ff,.9,0,0,0,0,0,0,1)}
   px=x;py=y;pz=z}};
 one(.26,.13,.55);one(.17,.09,.8);one(.1,.07,.45);
 E(0,TILE.flare,a[0],a[1],a[2],0,0,0,.22,1.6,.4,0xffffff,0x4ac8ff,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.crack,q.x,.06,q.z,0,0,0,.5,2.6,2.8,0x8ae6ff,0x1a3a66,.75,0,0,0,rnd()*TAU,0,0,2);   /* 着弾点の地面を走る電気のひび */
 flash(q.x,q.z,0x8ae6ff,2.2)}
function zapHit(x,z){E(0,TILE.flare,x,1,z,0,0,0,.25,2.2,.6,0xffffff,0x6ad0ff,1,0,0,0,rnd()*TAU,0,0,0);ring(x,z,.2,1.7,.3,0x8ae6ff,.9);ring(x,z,.1,1.05,.45,0xffffff,.55,.11);sparks(x,1,z,0x9aeaff,14,8,5,.07);
 E(0,TILE.crack,x,.06,z,0,0,0,.55,2.4,2.6,0x8ae6ff,0x1a3a66,.8,0,0,0,rnd()*TAU,0,0,2);   /* 感電のひびが地面に残る */
 for(let i=0;i<N(6);i++){const a=rnd()*TAU;E(0,TILE.streak,x,.3,z,Math.cos(a)*R(.9,1.9),R(.6,1.6),Math.sin(a)*R(.9,1.9),.16,.1,.05,0xffffff,0x6ad0ff,1,0,0,0,0,0,0,1)}}

/* ---------- サンダーフロッグ：高画質の電撃 ----------
   本家の見た目：①白い芯＋水色の光＋紫のにじみの太いギザギザ電撃 ②電撃の上の楕円の光る玉 ③青むらさきにやわらかく光る三角形の面(ふちほど明るい)
   ④カエルや頂点のまわりにひろがる電気のひび割れ ⑤足もとから放射状に飛ぶ黄色〜オレンジの火花
   ※粒子は加算レイヤー(LA)に出す。1回の電撃は 約40〜60粒子。長い電撃を毎フレーム出さない(0.05秒おき以上) */
let FRE=0,FEH=0;   /* 1＝いま描くサンダーフロッグの電気は「敵」のもの(赤)。呼ぶ前に VFX.fe(持ち主) でセットする。FEH＝スキンの「通常攻撃の色」の色相(ラジアン)。VFX.fe(持ち主,1) のときだけ入る(必殺技の杭・電撃は fe(持ち主) なので元の色) */
const FRCB={pu:0x7a5cff,pu2:0x4a3cff,cy:0x58dcff,cy2:0x2a8cff,wh:0xffffff,ice:0xd8f2ff},   /* 味方・自分(青むらさき) */
 FRCR={pu:0xc02030,pu2:0x801020,cy:0xff6a4a,cy2:0xd02a2a,wh:0xffffff,ice:0xffe4dc},   /* 敵(赤) */
 FRC={};for(const k in FRCB)Object.defineProperty(FRC,k,{get:()=>FRE?FRCR[k]:FRCB[k]});
/* 青い色→赤い色(敵のときだけ)。R←B / G←Rとgを少し / B←Rを少し */
const fc=c=>{if(!FRE)return c;const r=c>>16&255,g=c>>8&255,b=c&255;return(b<<16)|(Math.min(255,Math.round(r*.5+g*.15))<<8)|Math.min(255,Math.round(r*.35+g*.08))};
/* 白い芯＋水色＋紫のギザギザ電撃を p→q へ。p,q={x,z,y?}。o:{y,w=太さの倍率,life,jit=ブレ幅,br=枝の数,fl=光る玉の出やすさ}  */
function fbolt(p,q,o){return zap(p,q,Object.assign({y:.5},o,{c:0}));o=o||{};const w=o.w||1,life=o.life||.16,y0=o.y==null?.5:o.y,py=p.y==null?y0:p.y,qy=q.y==null?y0:q.y,
 dx=q.x-p.x,dy=qy-py,dz=q.z-p.z,d=Math.hypot(dx,dy,dz)||.01,ux=dx/d,uy=dy/d,uz=dz/d;
 let hx=0,hy=1;if(Math.abs(uy)>.9){hx=1;hy=0}
 let n1x=uy*0-uz*hy,n1y=uz*hx-ux*0,n1z=ux*hy-uy*hx;const nl=Math.hypot(n1x,n1y,n1z)||1;n1x/=nl;n1y/=nl;n1z/=nl;
 const n2x=uy*n1z-uz*n1y,n2y=uz*n1x-ux*n1z,n2z=ux*n1y-uy*n1x;   /* 進行方向に垂直な2本の軸(ブレ用) */
 const n=Math.max(4,Math.min(26,Math.round(d*1.2)+2)),jit=(o.jit==null?.38:o.jit)*Math.min(1.25,.55+d*.1),pts=[];
 for(let i=0;i<=n;i++){const k=i/n,e=i===0||i===n?0:1,j1=R(-1,1)*jit*e,j2=R(-1,1)*jit*.45*e;
  pts.push([p.x+dx*k+n1x*j1+n2x*j2,py+dy*k+n1y*j1+n2y*j2,p.z+dz*k+n1z*j1+n2z*j2])}
 for(let i=0;i<n;i++){const A=pts[i],B=pts[i+1],vx=B[0]-A[0],vy=B[1]-A[1],vz=B[2]-A[2];
  E(0,TILE.streak,A[0],A[1],A[2],vx,vy,vz,life*1.25,1.3*w,1*w,FRC.pu,FRC.pu2,.5,0,0,0,0,0,0,1);       /* むらさきのにじみ */
  E(0,TILE.streak,A[0],A[1],A[2],vx,vy,vz,life*1.1,.5*w,.42*w,FRC.cy,FRC.cy2,.8,0,0,0,0,0,0,1);      /* 水色の光 */
  E(0,TILE.streak,A[0],A[1],A[2],vx,vy,vz,life,.2*w,.14*w,FRC.wh,FRC.ice,1,0,0,0,0,0,0,1)}           /* 白い芯 */
 const fl=o.fl==null?.5:o.fl;
 for(let i=1;i<n;i++){const A=pts[i];if(rnd()<fl){   /* 電撃の上の楕円の光る玉 */
   E(0,TILE.streak,A[0],A[1],A[2],ux*.5,uy*.5,uz*.5,life*1.15,.8*w,1.4*w,fc(0x9ae0ff),fc(0x6a7cff),.5,0,0,0,0,0,0,1);
   if(rnd()<.5)E(0,TILE.flare,A[0],A[1],A[2],0,0,0,life*1.1,.45*w,.9*w,FRC.wh,fc(0x9ae6ff),1,0,0,0,rnd()*TAU,0,0,0)}
  if(Q>.7&&rnd()<.3)E(0,TILE.dot,A[0],A[1],A[2],R(-2,2),R(0,2.4),R(-2,2),R(.18,.34),.11*w,.02,0xffffff,fc(0x8ae6ff),1,0,8,1,0,0,0,0)}
 if(o.ends!==false){E(0,TILE.flare,p.x,py,p.z,0,0,0,life*1.2,1.5*w,.5*w,FRC.wh,fc(0x6ad8ff),1,0,0,0,rnd()*TAU,0,0,0);E(0,TILE.flare,q.x,qy,q.z,0,0,0,life*1.2,1.5*w,.5*w,FRC.wh,fc(0x6ad8ff),1,0,0,0,rnd()*TAU,0,0,0)}
 const br=Q<.7?0:o.br==null?Math.min(3,Math.round(n/4)):o.br;   /* 枝分かれ */
 for(let b=0;b<br;b++){const A=pts[1+(rnd()*(n-1)|0)],bl=R(.5,1.3)*Math.min(1.4,.6+w*.5),s1=rnd()<.5?-1:1,
   ex=A[0]+(ux*.6+n1x*.8*s1)*bl+n2x*R(-.5,.5)*bl,ey=A[1]+(uy*.6+n1y*.8*s1)*bl+n2y*R(-.5,.5)*bl,ez=A[2]+(uz*.6+n1z*.8*s1)*bl+n2z*R(-.5,.5)*bl;
  fbolt({x:A[0],y:A[1],z:A[2]},{x:ex,y:Math.max(.05,ey),z:ez},{w:w*.45,life:life*.8,jit:.12,br:0,fl:.1,ends:false})}}
/* 足もと・頂点の火花：黄色〜オレンジの筋が放射状に飛ぶ */
function fspark(x,z,n,sp,y){n=N(n||10);for(let i=0;i<n;i++){const a=rnd()*TAU,s=R(.45,1)*(sp||6);
 E(0,TILE.streak,x,y==null?.12:y,z,Math.cos(a)*s,R(.8,3.2),Math.sin(a)*s,R(.22,.42),.1,.03,0xfff0a0,0xff7a1a,1,0,11,.8,0,0,.08,0)}
 for(let i=0,n2=N(Math.max(2,(n||10)*.45));i<n2;i++){const a=rnd()*TAU,s=R(.4,1)*(sp||6)*.8;   /* 銅の避雷針の火花 */
  E(0,TILE.dot,x,y==null?.14:y,z,Math.cos(a)*s,R(1,3.6),Math.sin(a)*s,R(.3,.55),R(.08,.13),.02,0xffd8b0,FRE?0xff6a4a:0xb87333,1,0,10,.7,0,0,0,0)}}
/* 頂点・カエルのまわりの電気：大きな光＋十字の光＋ひび割れ＋地面の輪＋足もとの火花 */
function fnode(x,z,s,y){s=s||1;const h=y==null?.55:y;   /* y＝光る高さ(避雷針のてっぺんなど。省略は.55) */
 E(0,TILE.glow,x,h,z,0,0,0,.3,1.1*s,3*s,fc(0xbfe8ff),FRC.pu,.6,0,0,0,0,0,0,0);
 E(0,TILE.flare,x,h+.05,z,0,0,0,.26,2.2*s,.8*s,fc(0xdff6ff),fc(0x6ad8ff),.85,0,0,0,rnd()*TAU,R(-4,4),0,0);
 for(let i=0,k=N(4);i<k;i++){const a=rnd()*TAU,r=R(.7,1.3)*s;fbolt({x,z,y:h},{x:x+Math.cos(a)*r,z:z+Math.sin(a)*r,y:R(.1,Math.max(1.1,h))},{w:.5,life:.2,br:0,fl:0,jit:.2,ends:false})}   /* 電気のクモの巣 */
 E(0,TILE.crack,x,.05,z,0,0,0,.42,1.4*s,2.6*s,fc(0xbfe8ff),fc(0x6a6cff),.45,0,0,0,rnd()*TAU,R(-2,2),0,2);
 ring(x,z,.2*s,1.7*s,.32,fc(0x8ab0ff),.7);fspark(x,z,10,6.5)}
/* 光る三角形の面：ふちほど明るい青むらさき。set(a,b,c)で頂点を動かせる / a(v)=濃さ / t(v)=ちらつき時間 / free()=片づけ */
const TRVS=`attribute vec3 bc;varying vec3 vB;void main(){vB=bc;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const TRFS=`uniform float uA,uT,uR,uH;varying vec3 vB;
vec3 hr(vec3 c,float a){float co=cos(a),si=sin(a),k=(1.-co)/3.,r=.57735*si;return clamp(mat3(co+k,k+r,k-r,k-r,co+k,k+r,k+r,k-r,co+k)*c,0.,1.);}
vec3 tn(vec3 c,float a){float i=floor(a-10.+.5);float r=floor(i/256.+.001)/15.,g=mod(floor(i/16.+.001),16.)/15.,b=mod(i,16.)/15.;float l=dot(c,vec3(.3,.59,.11));return vec3(r,g,b)*clamp(l*1.6+.1,0.,1.);}
float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){float e=min(min(vB.x,vB.y),vB.z);
 float ed=exp(-e*3.2),ed2=exp(-e*11.);
 vec2 q=vB.xy*2.2+vec2(uT*3.,-uT*2.);float nz=hh(floor(q))*.5+hh(floor(q*2.+7.))*.5;
 float fl=.84+.16*sin(uT*38.+vB.x*5.)*nz;
 vec3 inner=mix(vec3(.5,.26,1.),vec3(1.,.2,.18),uR)*(.55+.45*(1.-smoothstep(0.,1.4,e))),mid=mix(vec3(.3,.78,1.),vec3(1.,.42,.3),uR);
 vec3 c=inner*1.1+mid*ed*1.1+vec3(1.)*ed2*1.1;
 if(uH>5000.)c=mix(hr(c,uH-10000.),vec3(1.),.48);else if(uH>9.5)c=tn(c,uH);else if(abs(uH)>.001){float mx=max(1.,max(c.r,max(c.g,c.b)));c=hr(c/mx,uH)*mx;}
 gl_FragColor=vec4(c*fl,uA*(.62+.38*ed));}`;
function ftriMk(y,al){
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(9),3));g.setAttribute('bc',new T.BufferAttribute(new Float32Array(9),3));
 const m=new T.Mesh(g,new T.ShaderMaterial({uniforms:{uA:{value:al==null?1:al},uT:{value:0},uR:{value:FRE?1:0},uH:{value:FEH}},vertexShader:TRVS,fragmentShader:TRFS,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}));
 m.frustumCulled=false;m.renderOrder=3;
 const bl=h=>{const n=h>9.5?T.NormalBlending:T.AdditiveBlending;if(m.material.blending!==n){m.material.blending=n;m.material.needsUpdate=true}};bl(FEH);   /* 黒など暗い色は、加算だと見えないので通常の重ね方にする */
 const o={m,y:y==null?.07:y,
  set(a,b,c){const p=g.attributes.position,k=g.attributes.bc,Y=o.y;p.setXYZ(0,a.x,Y,a.z);p.setXYZ(1,b.x,Y,b.z);p.setXYZ(2,c.x,Y,c.z);p.needsUpdate=true;
   const ar=Math.abs((b.x-a.x)*(c.z-a.z)-(c.x-a.x)*(b.z-a.z)),la=Math.hypot(c.x-b.x,c.z-b.z)||1,lb=Math.hypot(a.x-c.x,a.z-c.z)||1,lc=Math.hypot(b.x-a.x,b.z-a.z)||1;   /* 頂点→向かいの辺までの高さ。補間すると「辺までの距離」になる */
   k.setXYZ(0,ar/la,0,0);k.setXYZ(1,0,ar/lb,0);k.setXYZ(2,0,0,ar/lc);k.needsUpdate=true;return o},
  a(v){m.material.uniforms.uA.value=v},t(v){m.material.uniforms.uT.value=v},hue(v){m.material.uniforms.uH.value=v||0;bl(v||0)},
  free(){if(m.parent)m.parent.remove(m);g.dispose();m.material.dispose()}};
 gs.add(m);return o}
/* 三角形に電撃が走った瞬間：3辺の太い電撃＋3頂点の光＋中央の光 */
function ftri(a,b,c){const P=[a,b,c];
 for(let i=0;i<3;i++){fbolt(P[i],P[(i+1)%3],{y:.4,w:1.5,life:.22,jit:.45});fnode(P[i].x,P[i].z,1,P[i].y)}
 const cx=(a.x+b.x+c.x)/3,cz=(a.z+b.z+c.z)/3;
 E(0,TILE.glow,cx,.3,cz,0,0,0,.45,2,5.5,fc(0x9a8cff),FRC.pu2,.4,0,0,0,0,0,0,0);flash(cx,cz,fc(0x9a8cff),3.4);
 for(let i=0,n=N(6);i<n;i++)spk(cx+R(-1,1),R(.4,1.3),cz+R(-1,1),R(.3,.55),FRE?0xffc8c0:0xd8f2ff,R(.4,.7),R(-1.5,1.5),R(.6,2),R(-1.5,1.5))}
/* 三角形のあいだ、パチパチ走り直す電撃(軽め) */
function ftriPulse(a,b,c){const P=[a,b,c];for(let i=0;i<3;i++)fbolt(P[i],P[(i+1)%3],{y:.4,w:1.15,life:.12,jit:.4,br:1,ends:false})}
/* カエルが着地：地面にひろがる衝撃・ひび割れ・放射状の電撃・火花 */
function fland(x,z,r){
 ring(x,z,.2,r*1.15,.34,fc(0x8af0ff),.95);ring(x,z,.1,r*.8,.45,fc(0x9a7cff),.7);
 E(0,TILE.crack,x,.05,z,0,0,0,.45,r*1.4,r*2.6,fc(0xbfe8ff),fc(0x6a8cff),.5,0,0,0,rnd()*TAU,0,0,2);
 E(0,TILE.glow,x,.4,z,0,0,0,.3,r*.8,r*2.2,fc(0xbfe8ff),FRC.pu,.55,0,0,0,0,0,0,0);
 E(0,TILE.flare,x,.5,z,0,0,0,.24,r*1.8,r*.7,fc(0xdff6ff),fc(0x6ad8ff),.85,0,0,0,rnd()*TAU,0,0,0);
 const k=N(4);for(let i=0;i<k;i++){const a=i/k*TAU+rnd()*.6;fbolt({x,z},{x:x+Math.cos(a)*r*.95,z:z+Math.sin(a)*r*.95},{y:.3,w:.75,life:.14,br:0,fl:.3,ends:false})}
 fspark(x,z,8,5);flash(x,z,fc(0x8ae6ff),2.2)}
/* 敵に当たった：光＋ひび割れ＋体のまわりの小さな電撃＋火花 */
function fhit(x,z){
 E(0,TILE.flare,x,1,z,0,0,0,.26,2.4,.7,FRC.wh,fc(0x7ad8ff),1,0,0,0,rnd()*TAU,R(-3,3),0,0);
 E(0,TILE.glow,x,.9,z,0,0,0,.3,.6,2,fc(0xaee0ff),FRC.pu,.6,0,0,0,0,0,0,0);
 for(let i=0,k=N(3);i<k;i++){const a=rnd()*TAU;fbolt({x,z,y:.15},{x:x+Math.cos(a)*.9,z:z+Math.sin(a)*.9,y:R(.6,1.4)},{w:.55,life:.12,br:0,fl:0,ends:false})}
 fspark(x,z,6,5,.5)}
/* 待っているカエル・ためのあいだ：まわりをパチパチ走る小さな電気(0.05〜0.15秒おきに呼ぶ) */
function fzap(x,z,h){h=h==null?.35:h;const a=rnd()*TAU,r=R(.5,.95);   /* h＝電気が出る高さ(避雷針のてっぺん＝.95)。そこから斜め下へ走る */
 fbolt({x,z,y:h},{x:x+Math.cos(a)*r,z:z+Math.sin(a)*r,y:R(.05,h*.8)},{w:.5,life:.1,br:0,fl:.2,jit:.15,ends:false});
 E(0,TILE.glow,x,h,z,0,0,0,.12,.6,1.1,fc(0xbff2ff),FRC.pu,.55,0,0,0,0,0,0,0)}
/* 杭を打った：衝撃の輪・ひび割れ・火花 */
function fstake(x,z){ring(x,z,.2,1.3,.3,fc(0x8af0ff),.9);
 E(0,TILE.crack,x,.05,z,0,0,0,.4,1,2.4,fc(0xbfe8ff),fc(0x6a8cff),.5,0,0,0,rnd()*TAU,0,0,2);
 E(0,TILE.flare,x,.8,z,0,0,0,.25,2,.6,FRC.wh,fc(0x6ad8ff),1,0,0,0,rnd()*TAU,0,0,0);
 fspark(x,z,8,5);smoke(x,.1,z,0x8a8a98,3,.8,.6,1.2,.35)}
/* 杭のてっぺん：毎フレーム呼ぶ。小さく脈打つ光(p=0〜1の強さ) */
function fcap(x,z,p){EP(0,TILE.glow,x,1.1,z,0,0,0,.07,.9+p*.6,1.1+p*.8,fc(0xbff2ff),FRC.pu,.7,.5,0,0,0,0,0,0);
 EP(0,TILE.flare,x,1.1,z,0,0,0,.07,.8+p*1.2,.9+p*1.2,FRC.wh,fc(0x7ad8ff),.9,.5,0,0,rnd()*TAU,0,0,0);
 EP(0,TILE.ring,x,.1,z,0,0,0,.07,1.15+p*.5,1.15+p*.5,FRE?0xff8a6a:0xd88a4a,FRE?0xff8a6a:0xd88a4a,.35+p*.3,.35+p*.3,0,0,lt*3,0,0,2)}   /* 銅の輪 */
/* 杭と杭のあいだを走る薄い電気(0.15秒おき) */
function fidle(a,b){fbolt({x:a.x,z:a.z,y:.9},{x:b.x,z:b.z,y:.9},{w:.4,life:.1,jit:.22,br:0,fl:.1,ends:false})}
/* 杭から杭へ走る電撃の「頭」：毎フレーム呼ぶ。大きな光の玉 */
function fhead(x,z){EP(0,TILE.glow,x,.8,z,0,0,0,.07,.9,1.3,fc(0xbfe8ff),FRC.pu,.55,0,0,0,0,0,0,0,0);
 EP(0,TILE.flare,x,.8,z,0,0,0,.07,1.5,2.1,fc(0xdff6ff),fc(0x9ae6ff),.8,0,0,0,rnd()*TAU,0,0,0)}
/* 最後の杭に届いて大爆発：天に昇る電撃・地面のひび割れ・二重の衝撃波・放射状の電撃・火花・光のドーム */
function fboom(x,z,r){
 ring(x,z,.3,r,.42,fc(0x8af0ff),1);ring(x,z,.2,r*1.25,.6,fc(0x9a7cff),.75);
 E(0,TILE.crack,x,.05,z,0,0,0,.6,r*1.5,r*3,fc(0xbfe8ff),fc(0x6a8cff),.5,0,0,0,rnd()*TAU,.6,0,2);
 E(0,TILE.glow,x,.8,z,0,0,0,.5,r*1,r*2.3,fc(0xbfe8ff),FRC.pu2,.5,0,0,0,0,0,0,0);
 E(0,TILE.flare,x,.9,z,0,0,0,.35,r*2.6,r*.9,fc(0xdff6ff),fc(0x6ad8ff),.8,0,0,0,rnd()*TAU,0,0,0);
 fbolt({x,z,y:0},{x,z,y:3.6},{w:1.6,life:.34,jit:.3,br:2,fl:.5});
 const k=N(4);for(let i=0;i<k;i++){const a=i/k*TAU+rnd()*.7;fbolt({x,z},{x:x+Math.cos(a)*r*.9,z:z+Math.sin(a)*r*.9},{y:.3,w:1,life:.2,jit:.3,br:0,fl:.3,ends:false})}
 fspark(x,z,16,8);scorch(x,z,r*.55,fc(0x0a1030),3.5,.4);
 for(let i=0,n=N(8);i<n;i++){const a=rnd()*TAU,s=R(2.5,6);E(0,TILE.shard,x,.8,z,Math.cos(a)*s,R(1.5,4.5),Math.sin(a)*s,R(.45,.8),.24,.04,0xffe8d0,FRE?0xff6a4a:0xb87333,1,0,9,1,rnd()*TAU,R(-7,7),0,0)}}

/* ============ レイ：ロックオンとミサイルのエフェクト ============
   味方=青 / 敵=赤。呼ぶ側が en(敵のレイか)を渡す。
   ・通常弾(vk='ray')：長い尾のある青白い光の弾(rayFx) → 当たると rayImp / 壁・射程の終わりは rayEndFx
   ・ロックオンがつく瞬間 ryMk / ゲージのある弾が当たった時 ryHit(ゲージが満タンに近いほど派手)
   ・必殺技：シールドを張る ryShield / 狙っている間の足もとの収束リング ryAura / 発射の瞬間 ryFire /
     ミサイルが飛び出す ryLaunch / 飛んでいる間の光・炎・煙の尾 ryMsl(毎フレーム) / 着弾の大きな青い爆発 ryBoom(k=その敵のゲージ) /
     シールドが攻撃を受け止めた時 ryAbs
   ※雷(fbolt)は使わない。ミサイル本体(青いカプセル)は script.js のレイの章(ryMslMesh)で作る3Dの部品 */
const RYC=en=>en?{a:0xff5a4a,b:0xb01830,w:0xffe4dc,c:0xff9a7a}:{a:0x4ab8ff,b:0x7a4cff,w:0xe8fbff,c:0x9ad8ff};
function rayFx(b,dt,L){
 const en=!!(b.o&&b.o.team),P=RYC(en),x=b.x,z=b.z,y=b.m.position.y,sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,len=Math.min(2.4,(b.s0||3)-(b.l||0)+.3);
 EP(0,TILE.glow,x,y,z,0,0,0,L,1.7,1.7,P.a,P.b,.5,.5,0,0,0,0,0,0);
 EP(0,TILE.flare,x,y,z,0,0,0,L,.95,.95,P.w,P.c,.95,.95,0,0,lt*9+(b.ph||(b.ph=rnd()*TAU)),0,0,0);
 E(0,TILE.streak,x-dx*len,y,z-dz*len,dx*len,0,dz*len,L*2.2,.55,.3,P.b,P.b,.6,0,0,0,0,0,0,1);          /* むらさきの太い尾 */
 E(0,TILE.streak,x-dx*len*.75,y,z-dz*len*.75,dx*len*.75,0,dz*len*.75,L*1.8,.24,.1,P.w,P.a,1,0,0,0,0,0,0,1);   /* 白い芯の尾 */
 b.rq=(b.rq||0)-dt;if(b.rq<=0){b.rq=.03;E(0,TILE.dot,x,y,z,R(-.8,.8),R(-.2,.9),R(-.8,.8),R(.25,.4),.1,.02,P.w,P.a,1,0,0,2,0,0,0,0);
  if(rnd()<.55)E(0,TILE.cross,x-dx*R(.3,1.1),y+R(-.2,.25),z-dz*R(.3,1.1),-dx*1.2,R(-.1,.4),-dz*1.2,R(.3,.5),R(.18,.3),.04,P.w,P.a,.95,0,0,1.6,rnd()*TAU,R(-4,4),0,0)}}
function rayImp(b,e){const en=!!(b.o&&b.o.team),P=RYC(en),x=e.x,z=e.z;
 E(0,TILE.flare,x,1,z,0,0,0,.16,1.8,.5,0xffffff,P.a,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,1,z,0,0,0,.22,1.2,2.6,P.a,P.b,.7,0,0,0,0,0,0,0);
 ring(x,z,.2,1.6,.3,P.a,.7);sparks(x,1,z,P.c,8,7,5,.07);burst(x,1,z,P.a,4)}
function rayEndFx(b,kind){const P=RYC(!!(b.o&&b.o.team));
 E(0,TILE.glow,b.x,.9,b.z,0,0,0,.2,.8,.2,P.a,P.a,.5,0,0,0,0,0,0,0);sparks(b.x,.9,b.z,P.c,kind==1?6:3,4,4,.06)}
/* 刻印がつく：足もとにリングが広がる */
function ryMk(x,z,en,o,sup){if(sup||!o)ryMk0(x,z,en);else hueU(o,()=>ryMk0(x,z,en))}   /* 通常攻撃の刻印だけスキンの色(必殺技のロックオンは元の色) */
function ryMk0(x,z,en){const P=RYC(en);ring(x,z,.2,1.7,.35,P.a,.9);ring(x,z,.1,1.1,.25,P.w,.7);
 E(0,TILE.flare,x,.9,z,0,0,0,.25,1.4,.4,P.w,P.a,1,0,0,0,rnd()*TAU,0,0,0);sparks(x,.5,z,P.c,6,4,3,.06);
 E(0,TILE.cross,x,1.25,z,0,.7,0,.42,.85,.3,P.w,P.a,.95,0,0,1,0,3.2,0,0);
 for(let i=0,n=N(4);i<n;i++){const a=i/n*TAU;E(0,TILE.streak,x+Math.cos(a)*1.15,.35,z+Math.sin(a)*1.15,-Math.cos(a)*2.4,.4,-Math.sin(a)*2.4,.3,.09,.04,P.w,P.a,.9,0,0,0,0,0,.1,0)}}
/* 刻印のついた敵に当てた：k=メーター(0〜1)。満タンに近いほど大きく光る */
function ryHit(x,z,k,en,o){if(o)hueU(o,()=>ryHit0(x,z,k,en));else ryHit0(x,z,k,en)}   /* 刻印に当てた通常攻撃 */
function ryHit0(x,z,k,en){const P=RYC(en),r=1.2+k*1.4;
 ring(x,z,.2,r,.3,P.w,.8);
 E(0,TILE.flare,x,1,z,0,0,0,.2,1.6+k*1.6,.4,P.w,P.a,1,0,0,0,rnd()*TAU,0,0,0);
 if(k>.95){E(0,TILE.glow,x,1,z,0,0,0,.28,1.4,3.4,P.a,P.b,.8,0,0,0,0,0,0,0);E(0,TILE.crack,x,.05,z,0,0,0,.4,r,r*1.8,P.w,P.a,.5,0,0,0,rnd()*TAU,0,0,2);sparks(x,1,z,P.w,12,9,5,.08)}
 else sparks(x,1,z,P.c,5+Math.round(k*5),7,4,.07);
 for(let i=0,n=N(3+Math.round(k*4));i<n;i++){const a=rnd()*TAU,s=R(1.8,4.5);E(0,TILE.shard,x,1,z,Math.cos(a)*s,R(.4,2.4),Math.sin(a)*s,R(.3,.5),.22,.04,P.w,P.a,1,0,7,1.3,rnd()*TAU,R(-8,8),0,0)}}
/* 必殺技：狙っている間の足もと(小さく集まってくるリングと、光のうず) */
function ryAura(x,z,k,en){const P=RYC(en);
 ring(x,z,2.2-1.2*k,.5,.45,P.a,.35+.4*k,.07);
 E(0,TILE.glow,x,.9,z,0,0,0,.3,1.2+k,2.2+k,P.a,P.b,.25+.25*k,0,0,0,0,0,0,0);
 for(let i=0,n=N(2);i<n;i++){const a=rnd()*TAU;E(0,TILE.dot,x+Math.cos(a)*1.8,.2,z+Math.sin(a)*1.8,-Math.cos(a)*3,R(1.5,3),-Math.sin(a)*3,.5,.14,.02,P.w,P.a,1,0,0,2,0,0,0,0)}
 const oa=lt*6;for(let i=0;i<3;i++){const aa=oa+i*TAU/3,rr=1.05-.45*k;E(0,TILE.cross,x+Math.cos(aa)*rr,.55,z+Math.sin(aa)*rr,0,0,0,.2,.34,.34,P.w,P.a,.85,0,0,0,aa,0,0,0)}}
/* シールドを張った瞬間 */
function ryShield(x,z,en){const P=RYC(en);ring(x,z,.3,2.6,.5,P.a,.9);ring(x,z,.2,1.8,.4,P.w,.7);
 E(0,TILE.glow,x,.9,z,0,0,0,.5,1.5,3.4,P.a,P.b,.7,0,0,0,0,0,0,0);
 E(0,TILE.flare,x,1,z,0,0,0,.4,2.4,.6,P.w,P.a,1,0,0,0,rnd()*TAU,0,0,0);sparks(x,.8,z,P.c,14,8,3,.07);
 for(let i=0,n=N(10);i<n;i++){const a=i/n*TAU;E(0,TILE.hex,x+Math.cos(a)*1.05,R(.35,1.45),z+Math.sin(a)*1.05,Math.cos(a)*1.8,R(-.2,.5),Math.sin(a)*1.8,.65,.4,.1,P.w,P.a,.9,0,0,1.6,a,R(-3,3),0,0)}}
/* シールドが攻撃を受け止めた */
function ryAbs(x,z,en){const P=RYC(en);ring(x,z,.9,1.5,.2,P.w,.8);sparks(x,1,z,P.c,5,6,3,.06);
 E(0,TILE.hex,x,1,z,0,0,0,.24,1.5,.5,P.w,P.a,.9,0,0,0,rnd()*TAU,R(-2,2),0,0)}
/* 撃つ瞬間(Rayの足もと)：衝撃のリングと、背中から光の筋が真上に吹き上がる */
function ryFire(x,z,en){const P=RYC(en);ring(x,z,.4,4.5,.5,P.w,.9);ring(x,z,.3,3,.4,P.a,.8);ring(x,z,.2,5.6,.65,P.b,.5,.08);
 E(0,TILE.flare,x,1,z,0,0,0,.3,3.2,.8,P.w,P.a,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,1,z,0,0,0,.4,2,4.4,P.a,P.b,.8,0,0,0,0,0,0,0);sparks(x,1,z,P.w,18,11,3,.08);
 E(0,TILE.streak,x,0,z,0,6.5,0,.35,1.3,.1,P.w,P.a,.9,0,0,0,0,0,0,1);                                       /* 真上に伸びる光の柱 */
 for(let i=0,n=N(8);i<n;i++){const a=rnd()*TAU,s=R(.3,1.6);E(0,TILE.streak,x+Math.cos(a)*.4,1.2,z+Math.sin(a)*.4,Math.cos(a)*s,R(7,12),Math.sin(a)*s,R(.3,.55),.12,.02,P.w,P.a,1,0,-9,.4,0,0,.09,0)}   /* 吹き上がる火花 */
 smoke(x,.6,z,0x9098b0,4,1.2,1.1,2,.35)}
/* ミサイルが飛び出す(Rayの胸もと：閃光と白い煙)。tx,tz があれば、狙われた敵の足もとに「ロックオン」の印が縮まって収束する */
function ryLaunch(x,y,z,en,tx,tz){const P=RYC(en);
 E(0,TILE.flare,x,y,z,0,0,0,.2,.8,1.9,P.w,P.a,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,y,z,0,0,0,.26,.6,1.9,P.a,P.b,.8,0,0,0,0,0,0,0);
 smoke(x,.9,z,0x9098b0,2,1,.9,1.2,.4);sparks(x,y,z,P.w,5,5,3,.06);
 if(tx!=null){ring(tx,tz,3.4,1.1,.28,P.a,.85,.1);ring(tx,tz,2.2,.7,.28,P.w,.7,.11);
  E(0,TILE.cross,tx,.12,tz,0,0,0,.34,2.6,1.1,P.w,P.a,.9,0,0,0,rnd()*TAU,2.5,0,2)}}
/* 飛んでいるミサイル(毎フレーム)：頭の光ときらめき・後ろに伸びる青白い炎・暗い煙の尾・火の粉。ms.sq=煙を出す間隔のタイマー */
function ryMsl(ms,x,y,z,dx,dy,dz,en,dt){const P=RYC(en),L=dt*1.7,tl=1.35;
 EP(0,TILE.glow,x,y,z,0,0,0,L,1.8,1.8,P.a,P.b,.55,.55,0,0,0,0,0,0);                 /* 頭のまわりの光 */
 EP(0,TILE.flare,x,y,z,0,0,0,L,1.05,1.05,P.w,P.c,1,1,0,0,rnd()*TAU,0,0,0);          /* 先端の白いきらめき */
 E(0,TILE.streak,x-dx*tl,y-dy*tl,z-dz*tl,dx*tl,dy*tl,dz*tl,L*1.8,.55,.28,P.b,P.a,.85,0,0,0,0,0,0,1);           /* 青むらさきの炎 */
 E(0,TILE.streak,x-dx*tl*.6,y-dy*tl*.6,z-dz*tl*.6,dx*tl*.6,dy*tl*.6,dz*tl*.6,L*1.6,.26,.1,P.w,P.a,1,0,0,0,0,0,0,1);   /* 白い芯 */
 if((ms.sq=(ms.sq||0)-dt)<=0){ms.sq=.035;
  E(1,TILE.smoke,x-dx*.45+R(-.08,.08),y-dy*.45,z-dz*.45+R(-.08,.08),R(-.25,.25),R(.1,.5),R(-.25,.25),R(.6,.95),.4,1.25,en?0x3a2024:0x2c3850,en?0x1a0c10:0x151c2c,.6,0,0,.7,rnd()*TAU,R(-1,1),0,0);   /* 暗い煙の尾 */
  E(0,TILE.dot,x,y,z,-dx*3+R(-1,1),-dy*3+R(-.4,1),-dz*3+R(-1,1),R(.2,.4),.1,.02,P.w,P.a,1,0,2,2,0,0,0,0)}   /* 火の粉 */
  /* 弾のまわりをくるくる回る光の粒(らせん)。進行方向に垂直な向きにずらして出す */
 const hl=Math.hypot(dx,dz)||1,nx=-dz/hl,nz=dx/hl,ph=lt*34+x*3,o1=Math.sin(ph)*.2,o2=Math.cos(ph)*.2;
 E(0,TILE.dot,x-dx*.3+nx*o1,y-dy*.3+o2,z-dz*.3+nz*o1,0,0,0,.2,.14,.03,P.w,P.a,1,0,0,0,0,0,0,0);
 E(0,TILE.dot,x-dx*.3-nx*o1,y-dy*.3-o2,z-dz*.3-nz*o1,0,0,0,.2,.1,.02,P.c,P.b,.9,0,0,0,0,0,0,0);
 if(rnd()<dt*20)E(0,TILE.flame,x-dx*.55,y-dy*.55,z-dz*.55,-dx*2.2+R(-.4,.4),-dy*2.2+R(-.2,.5),-dz*2.2+R(-.4,.4),R(.22,.36),.42,.1,P.w,P.a,.9,0,0,2,rnd()*TAU,R(-2,2),0,0)}
/* 着弾：大きな青い爆発(白い閃光 → 青い光の玉 → 衝撃波のリング → 火花と煙)。k=ゲージ(0〜1)。満タンに近いほど大きい。雷は使わない */
function ryBoom(x,z,k,en){const P=RYC(en),r=1.5+k*.9;
 flash(x,z,P.a,3.6);
 E(0,TILE.flare,x,1,z,0,0,0,.32,r*1.4,r*3.8,0xffffff,P.w,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,.9,z,0,0,0,.5,r*1.4,r*4,P.w,P.a,.95,0,0,0,0,0,0,0);
 E(0,TILE.glow,x,.9,z,0,0,0,.7,r*1.1,r*3.2,P.a,P.b,.75,0,0,0,0,0,0,0);
 E(0,TILE.star,x,1,z,0,0,0,.38,r*.5,r*1.8,0xffffff,P.a,1,0,0,0,rnd()*TAU,R(-2,2),0,0);
 for(let i=0,n=N(8);i<n;i++){const a=rnd()*TAU,s=R(.6,2.4)*r;E(0,TILE.glow,x+Math.cos(a)*r*.2,.7,z+Math.sin(a)*r*.2,Math.cos(a)*s,R(.4,2.2),Math.sin(a)*s,R(.35,.6),r*.7,r*1.6,P.c,P.b,.8,0,0,3.2,0,0,0,0)}
 ring(x,z,r*.2,r*2.4,.42,P.w,.95,.1);ring(x,z,r*.1,r*1.7,.55,P.a,.75,.11);
 E(0,TILE.rays,x,.12,z,0,0,0,.28,r*1.2,r*3,0xffffff,P.a,.8,0,0,0,rnd()*TAU,0,0,2);
 for(let i=0,n=N(24);i<n;i++){const a=rnd()*TAU,s=R(5,13);E(0,TILE.streak,x,.7,z,Math.cos(a)*s,R(1,6),Math.sin(a)*s,R(.35,.8),.1,.02,0xffffff,P.a,1,0,16,.7,0,0,.09,0)}
 smoke(x,.5,z,en?0x3a2024:0x1e2a40,5,1.7,1.5,r*.8,.5);
 E(0,TILE.streak,x,0,z,0,7,0,.4,r*.8,.08,P.w,P.a,.95,0,0,0,0,0,0,1);                                           /* 真上に伸びる光の柱 */
 E(0,TILE.cross,x,1,z,0,0,0,.32,r*.8,r*3.2,0xffffff,P.a,1,0,0,0,rnd()*TAU,R(-1.5,1.5),0,0);                      /* 十字のきらめき */
 E(0,TILE.flare,x,1,z,0,0,0,.14,r*3.2,r*.5,0xffffff,P.w,1,0,0,0,rnd()*TAU,0,0,0);                                /* 一瞬の強い白い閃光 */
 for(let i=0,n=N(6);i<n;i++){const a=rnd()*TAU,s=R(2,4.5)*r;E(0,TILE.glow,x+Math.cos(a)*r*.6,.8,z+Math.sin(a)*r*.6,Math.cos(a)*s*.3,R(.5,2),Math.sin(a)*s*.3,R(.5,.85),r*.5,r*1.1,P.w,P.b,.6,0,0,2.2,0,0,0,0)}   /* 遅れて広がる小さな光の玉 */
 scorch(x,z,r*1.05,en?0x2a0a0a:0x0a1428,3.5,.55);
 E(0,TILE.crack,x,.05,z,0,0,0,2.4,r*2,r*2,P.a,0x081028,.55,0,0,0,rnd()*TAU,0,0,2)}

/* ---------- フィンクス：クロノキャスト(通常弾) / タイムトラベル(時計の玉・時間のフィールド) ----------
   弾の本体は script.js の mkFnxBolt(3Dの三角のかけら)。ここでは光・尾・ちり・当たった時の演出だけを足す。
   色：味方=水色+紫 / 敵=赤+暗い赤(FXC)。通常攻撃の色はスキンの色相(bTick の外側の hwrap)で自動的に変わる。必殺技のフィールドはスキンで変えない */
const FXC=en=>en?{a:0xff5a4a,b:0xc01838,w:0xffe8e0,c:0xff9a7a,g:0xffc890}:{a:0x4ad8ff,b:0x8a4cff,w:0xe8fbff,c:0x9ae8ff,g:0xffd84a};
function fnxFx(b,dt,L){   /* 通常弾：青い光のまとまり + 紫の尾 + 三角のかけらのちり */
 const en=!!(b.o&&b.o.team),P=FXC(en),x=b.x,z=b.z,y=b.m.position.y,sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,k=Math.max(.7,(b.z0||.22)/.22);
 EP(0,TILE.glow,x,y,z,0,0,0,L,1.5*k,1.5*k,P.a,P.b,.45,.45,0,0,0,0,0,0);
 EP(0,TILE.flare,x,y,z,0,0,0,L,.8*k,.8*k,P.w,P.c,.9,.9,0,0,lt*7+(b.ph||(b.ph=rnd()*TAU)),0,0,0);
 E(0,TILE.streak,x-dx*1.2*k,y,z-dz*1.2*k,dx*1.2*k,0,dz*1.2*k,L*2,.5*k,.2,P.b,P.b,.5,0,0,0,0,0,0,1);
 E(0,TILE.streak,x-dx*.8*k,y,z-dz*.8*k,dx*.8*k,0,dz*.8*k,L*1.7,.2*k,.08,P.w,P.a,1,0,0,0,0,0,0,1);
 b.rq=(b.rq||0)-dt;
 if(b.rq<=0){b.rq=.035;
  E(0,TILE.shard,x-dx*.3,y,z-dz*.3,R(-.8,.8)-dx*1.5,R(-.1,.5),R(-.8,.8)-dz*1.5,R(.3,.5),.16*k,.02,rnd()<.5?P.b:P.a,P.b,1,0,0,2,rnd()*TAU,R(-6,6),0,0);
  if(rnd()<.6)E(0,TILE.dot,x-dx*R(.4,1),y+R(-.25,.3),z-dz*R(.4,1),-dx*.8,R(-.1,.4),-dz*.8,R(.3,.5),.11*k,.02,P.g,P.a,.95,0,0,1.4,0,0,0,0)}}
function fnxImp(b,e){   /* 当たった時：青い閃光 + 輪 + 三角のかけらが散る */
 const en=!!(b.o&&b.o.team),P=FXC(en),x=e.x,z=e.z,k=Math.max(.7,(b.z0||.22)/.22);
 E(0,TILE.flare,x,1,z,0,0,0,.16,1.5*k,.4,0xffffff,P.a,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,1,z,0,0,0,.22,1*k,2.3*k,P.a,P.b,.7,0,0,0,0,0,0,0);
 ring(x,z,.2,1.3*k,.28,P.a,.7);ring(x,z,.12,.85*k,.38,P.g,.6,.1);
 for(let i=0,n=N(4+Math.round(k*2));i<n;i++){const a=rnd()*TAU,s=R(2,6);E(0,TILE.shard,x,1,z,Math.cos(a)*s,R(-.5,2),Math.sin(a)*s,R(.25,.45),.2,.03,i%2?P.b:P.a,P.b,1,0,0,2.5,rnd()*TAU,R(-8,8),0,0)}
 sparks(x,1,z,P.c,5,6,4,.06)}
function fnxBEnd(b,kind){   /* 壁・射程切れで消える時 */
 const en=!!(b.o&&b.o.team),P=FXC(en);
 E(0,TILE.glow,b.x,b.m.position.y,b.z,0,0,0,.2,.8,1.6,P.a,P.b,.6,0,0,0,0,0,0,0);
 for(let i=0,n=N(kind==1?4:2);i<n;i++){const a=rnd()*TAU,s=R(1.5,4);E(0,TILE.shard,b.x,b.m.position.y,b.z,Math.cos(a)*s,R(0,1.5),Math.sin(a)*s,R(.25,.4),.16,.03,i%2?P.b:P.a,P.b,1,0,0,2.5,rnd()*TAU,R(-8,8),0,0)}}
function fnxOFx(b,dt,L){   /* 投げる時計の玉：光る球 + まわりを舞う光のつぶ */
 const en=!!(b.o&&b.o.team),P=FXC(en),x=b.x,z=b.z,y=b.m.position.y;
 EP(0,TILE.glow,x,y,z,0,0,0,L,2.2,2.2,P.b,P.a,.5,.5,0,0,0,0,0,0);
 EP(0,TILE.flare,x,y,z,0,0,0,L,1.2,1.2,P.w,P.c,.95,.95,0,0,lt*4+(b.ph||(b.ph=rnd()*TAU)),0,0,0);
 b.rq=(b.rq||0)-dt;
 if(b.rq<=0){b.rq=.03;const a=rnd()*TAU;
  E(0,TILE.dot,x+Math.cos(a)*.3,y,z+Math.sin(a)*.3,R(-.4,.4),R(-.3,.6),R(-.4,.4),R(.3,.5),.12,.02,rnd()<.5?P.w:P.g,P.a,1,0,0,2,0,0,0,0)}
 const ha=lt*7;E(0,TILE.streak,x,y,z,Math.cos(ha)*.62,Math.sin(ha)*.3,Math.sin(ha)*.62,L*1.6,.09,.05,P.g,P.a,.95,0,0,0,0,0,0,1);
 E(0,TILE.streak,x,y,z,Math.cos(ha*.42+1.2)*.42,Math.sin(ha*.42+1.2)*.2,Math.sin(ha*.42+1.2)*.42,L*1.6,.07,.04,P.w,P.b,.9,0,0,0,0,0,0,1)}
function fnxLandFx(x,z,r,en){   /* フィールドができた瞬間：輪が広がり、閃光と光のかけら */
 const P=FXC(en);
 ring(x,z,.3,r*1.12,.55,P.a,.9);ring(x,z,.2,r*.9,.45,P.w,.7);ring(x,z,.1,r*1.35,.7,P.b,.5,.08);
 E(0,TILE.flare,x,1,z,0,0,0,.4,3.4,.9,P.w,P.a,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,.8,z,0,0,0,.6,2,r*2.6,P.a,P.b,.7,0,0,0,0,0,0,0);
 sparks(x,.6,z,P.w,18,9,4,.08);flash(x,z,P.a,.8);
 for(let i=0,n=N(10);i<n;i++){const a=rnd()*TAU,s=R(3,6);E(0,TILE.shard,x,.5,z,Math.cos(a)*s,R(1,4),Math.sin(a)*s,R(.5,.9),.22,.04,P.a,P.b,1,0,10,1.4,rnd()*TAU,R(-8,8),0,0)}
 for(let i=0;i<12;i++){const a=i/12*TAU,big=i%3===0;E(0,TILE.streak,x+Math.cos(a)*r*.92,.16,z+Math.sin(a)*r*.92,Math.cos(a)*(big?.55:.32),0,Math.sin(a)*(big?.55:.32),.7,big?.13:.09,.05,P.g,P.a,.95,0,0,0,0,0,0,1)}}   /* 時計の目盛り */
function fnxTick(x,z,r,en,dt,al,tx,tz){   /* フィールドの毎フレーム：時間のちり / 白い星 / 針の先の光 */
 const P=FXC(en);
 if(rnd()<dt*26*al){const a=rnd()*TAU,d=Math.sqrt(rnd())*r*.95;
  E(0,TILE.dot,x+Math.cos(a)*d,.1,z+Math.sin(a)*d,R(-.15,.15),R(.5,1.1),R(-.15,.15),R(.9,1.5),.09,.02,rnd()<.5?P.w:P.c,P.a,.9,0,0,1,0,0,0,0)}
 if(rnd()<dt*7*al){const a=rnd()*TAU,d=R(.15,.95)*r;
  E(0,TILE.star,x+Math.cos(a)*d,.35,z+Math.sin(a)*d,0,R(.2,.5),0,R(.5,.9),.34,.02,P.w,P.c,1,0,0,0,rnd()*TAU,R(-1.5,1.5),0,0)}
 EP(0,TILE.glow,tx,.25,tz,0,0,0,dt*1.7,1.1,1.1,P.a,P.a,.55*al,.55*al,0,0,0,0,0,0);
 EP(0,TILE.flare,tx,.3,tz,0,0,0,dt*1.7,.8,.8,P.w,P.c,.9*al,.9*al,0,0,rnd()*TAU,0,0,0);
 if(rnd()<dt*8*al){const a=rnd()*TAU;E(0,TILE.streak,x+Math.cos(a)*r*.94,.16,z+Math.sin(a)*r*.94,Math.cos(a)*.4,0,Math.sin(a)*.4,.5,.1,.04,P.g,P.a,.85*al,0,0,0,0,0,0,1)}}
function fnxFEnd(x,z,r,en){   /* フィールドが消える瞬間(針が12時を指した時) */
 const P=FXC(en);
 ring(x,z,r*.6,r*1.1,.45,P.w,.8);
 E(0,TILE.glow,x,.5,z,0,0,0,.5,r*1.2,r*2.4,P.a,P.b,.5,0,0,0,0,0,0,0);
 sparks(x,.5,z,P.c,14,7,3,.07)}
function fnxWarp(x,z,k,en){   /* 弾がフィールドに入った瞬間：時計の波紋 */
 const P=FXC(en),sl=k<1;
 ring(x,z,.1,sl?.9:.7,.3,sl?P.b:P.a,.8,.1);ring(x,z,.06,sl?.6:.45,.42,P.g,.65,.11);
 E(0,TILE.flare,x,.9,z,0,0,0,.25,1.2,.3,P.w,sl?P.b:P.a,1,0,0,0,rnd()*TAU,0,0,0);
 for(let i=0,n=N(4);i<n;i++)spk(x+R(-.3,.3),R(.6,1.2),z+R(-.3,.3),R(.18,.3),i%2?P.g:P.w,R(.3,.5),R(-1.6,1.6),R(.5,1.8),R(-1.6,1.6))}

/* ---------- ジャンプ(ボディプレス/ポピンズ) ---------- */
function leapStart(u,s){const p=pal(u.c.id);if(u.c.id==2){ring(u.x,u.z,.25,2.2,.38,0xff8a2b,.7);debris(u.x,u.z,8,0x7a5a3a)}if(u.c.id==3)for(let i=0,n=N(7);i<n;i++)E(0,TILE.star,u.x,.6,u.z,R(-1.6,1.6),R(.6,2.2),R(-1.6,1.6),R(.45,.75),.24,.04,0xffffff,0x4ff0e0,.95,0,2,1.5,rnd()*TAU,R(-6,6),0,0);E(0,TILE.flare,u.x,.5,u.z,0,0,0,.25,1,2.5,0xffffff,p.c,1,0,0,0,0,0,0,0);ring(u.x,u.z,.2,1.8,.35,p.c,.8);smoke(u.x,.2,u.z,u.c.id==3?0x4a9a90:0x8a7a68,6,.9,.8,2.2,.45);sparks(u.x,.3,u.z,p.h,12,7,3,.07);if(u.c.id==17){ring(u.x,u.z,.15,1.25,.45,u.team?0xff6a4a:0x8fe4ff,.9,.11);for(let i=0,n=N(10);i<n;i++){const a=rnd()*TAU,sp=R(1.5,4);E(0,i%2?TILE.snow:TILE.cres,u.x,.4,u.z,Math.cos(a)*sp,R(1.5,3.8),Math.sin(a)*sp,R(.5,.85),.34,.07,0xffffff,u.team?0xffb0a0:0x8fe4ff,.95,0,5,1,rnd()*TAU,R(-4,4),0,0)}}}   /* マヒル: 雪と月の欠片を蹴って跳ぶ */
function leapTick(u,l,dt){const k=Math.min(1,l.t/l.T),p=pal(u.c.id),y=u.root.position.y;
 if(!l.s.piper){E(1,TILE.blot,l.ex,.05,l.ez,0,0,0,dt*2,1.5+k*l.s.r*1.4,1.5+k*l.s.r*1.4,0x000000,0x000000,.28*k+.05,0,0,0,0,0,0,2);ring(l.ex,l.ez,l.s.r*(1-k*.2),l.s.r*(1-k*.2),dt*2,0xff9a40,.35+.4*k,.08)}
 if(rnd()<dt*40)E(0,TILE.glow,u.x,y+.5,u.z,R(-.3,.3),R(-.3,.3),R(-.3,.3),.35,.8,.1,p.c,p.c,.45,0,0,1,0,0,0,0);
 if(u.c.id==3&&rnd()<dt*26)E(0,TILE.star,u.x+R(-.45,.45),y+R(.25,.8),u.z+R(-.45,.45),R(-.4,.4),R(-.6,.1),R(-.4,.4),.5,.24,.04,0xffffff,0x4ff0e0,.9,0,0,1.5,rnd()*TAU,R(-6,6),0,0);
 if(u.c.id==2&&rnd()<dt*30)E(1,TILE.smoke,u.x+R(-.4,.4),y+.25,u.z+R(-.4,.4),R(-.5,.5),R(-.4,.3),R(-.5,.5),.7,.5,1.2,0x9a7a58,0x6a5a4a,.42,0,-.2,1.8,rnd()*TAU,1.2,0,0);
 if(u.c.id==17&&rnd()<dt*30)E(0,rnd()<.5?TILE.snow:TILE.cres,u.x+R(-.35,.35),y+R(.2,.9),u.z+R(-.35,.35),R(-.5,.5),R(-.6,.2),R(-.5,.5),R(.45,.75),.32,.07,0xffffff,u.team?0xffb0a0:0x8fe4ff,.9,0,2.5,1,rnd()*TAU,R(-4,4),0,0)}   /* マヒル: 滞空中に雪と月の欠片がこぼれる */

/* ---------- バフ(スモーク/シールド) ---------- */
function buff(u,k){if(!g1Seen(u))return;const x=u.x,z=u.z,en=typeof P0!=='undefined'&&u.team!==P0.team;
 if(k=='stealth'){E(0,TILE.flare,x,.9,z,0,0,0,.2,1.5,3.4,0xffffff,0xc8b0ff,.9,0,0,0,0,0,0,0);ring(x,z,.2,2.6,.45,0xc8b0ff,.7);
  for(let i=0,n=N(16);i<n;i++){const a=i/n*TAU+rnd()*.4,s=R(1.2,3);E(1,TILE.smoke,x,.4,z,Math.cos(a)*s,R(.2,1),Math.sin(a)*s,R(1.1,1.8),.8,2,i%2?0x6a5a8a:0x3a3050,0x2a2640,.65,0,0,2.2,rnd()*TAU,R(-1,1),0,0)}
  sparks(x,.8,z,0xffd0ff,12,6,3,.06);flash(x,z,0xb090ff,1.8);
  for(let i=0,n=N(9);i<n;i++){const a=i/n*TAU;E(0,TILE.cres,x+Math.cos(a)*.85,.9,z+Math.sin(a)*.85,Math.cos(a)*R(1.5,3),R(.2,1.2),Math.sin(a)*R(1.5,3),.5,.55,.1,0xffffff,en?G1R:0xdfe8ff,.9,0,1,1.6,a,R(-6,6),0,0)}
  ring(x,z,1.6,.35,.5,en?G1R:0xdfe8ff,.55,.1)}
 else{flash(x,z,0x7aa8ff,2.6);ring(x,z,.2,2.2,.5,0x9ac0ff,.95);ring(x,z,.1,1.5,.6,0xffffff,.6);E(0,TILE.flare,x,.9,z,0,0,0,.25,1.5,3.2,0xffffff,0x7aa8ff,1,0,0,0,0,0,0,0);
  for(let i=0,n=N(14);i<n;i++){const a=i/n*TAU;E(0,TILE.hex,x+Math.cos(a)*1.1,R(.3,1.5),z+Math.sin(a)*1.1,Math.cos(a)*2.4,R(-.3,.5),Math.sin(a)*2.4,.7,.4,.12,0xffffff,en?G1R:0x7aa8ff,.9,0,0,2,rnd()*TAU,R(-3,3),0,0)}
  for(let i=0;i<6;i++){const a=i/6*TAU;E(0,TILE.hex,x+Math.cos(a)*.95,.95,z+Math.sin(a)*.95,0,R(.15,.5),0,.85,.62,.2,0xffffff,en?G1R:0x9ac0ff,.95,0,0,.8,a,1.2,0,0)}
  ring(x,z,.3,2.9,.55,en?G1R:0xb8c8ff,.65,.11)}}
function auraTick(u,dt){
 if(u.c&&(u.c.id===23||u.c.id===26)&&u.alive&&u.root&&u.root.visible){u._g3=(u._g3||0)-dt;
  if(u._g3<=0){u._g3=.07;const en=!!u.team,x=u.x,z=u.z;
   if(u.c.id===23){
    if(u.spn>0){const R2=(u.c.a&&u.c.a.rng)||3.33;for(let i=0,n=N(3);i<n;i++){const a=rnd()*TAU,px=x+Math.cos(a)*R2*R(.82,1),pz=z+Math.sin(a)*R2*R(.82,1);
      E(0,TILE.streak,px,R(.25,.8),pz,-Math.sin(a)*7,R(-.2,.5),Math.cos(a)*7,R(.2,.34),.1,.03,0xffffff,en?0xff6a5a:0x7ad8ff,.95,0,0,1.6,0,0,.12,0)}
     if(rnd()<.7)spk(x+R(-1,1)*2.4,R(.3,1.1),z+R(-1,1)*2.4,R(.2,.36),en?0xffb0a0:0xcfe8ff,R(.3,.5),R(-1,1),R(.3,1),R(-1,1))}
    else if(u.gcs>0){for(let i=0,n=N(3);i<n;i++){const a=rnd()*TAU,d=R(1.4,2.2);
      E(0,TILE.dot,x+Math.cos(a)*d,R(.2,1.2),z+Math.sin(a)*d,-Math.cos(a)*3.2,R(.4,1.2),-Math.sin(a)*3.2,.45,.13,.02,0xffffff,en?0xff6a5a:0x7ab4ff,.95,0,0,1.4,0,0,0,0)}}
    else if(u.gg){const a=lt*5;E(0,TILE.star,x+Math.cos(a)*.75,1.55+Math.sin(lt*6)*.1,z+Math.sin(a)*.75,0,0,0,.16,.34,.12,0xffffff,en?0xff6a5a:0x7ab4ff,.95,0,0,0,a,0,0,0)}}
   else if(rnd()<.75){const a=rnd()*TAU,d=R(.45,.85);
    E(0,TILE.dot,x+Math.cos(a)*d,R(.15,.7),z+Math.sin(a)*d,Math.cos(a)*.5,R(.8,1.7),Math.sin(a)*.5,R(.45,.75),R(.09,.15),.02,en?0xffc8c0:0xe0fff8,en?0xff5a4a:0x45e8d8,.9,0,2.5,.8,0,0,0,0)}}}
 const b=u.bf;if(!b||(b.k!='stealth'&&b.k!='guard'))return;if(!g1Seen(u))return;const en=typeof P0!=='undefined'&&u.team!==P0.team;u._at=(u._at||0)-dt;if(u._at>0)return;u._at=.09;const x=u.x,z=u.z;
 if(b.k=='stealth'){const a=rnd()*TAU;E(1,TILE.smoke,x+Math.cos(a)*.5,.3,z+Math.sin(a)*.5,R(-.3,.3),R(.5,1),R(-.3,.3),1.1,.5,1.3,0x5a4a7a,0x2a2640,.45,0,0,1,rnd()*TAU,1,0,0);if(rnd()<.35)E(0,TILE.star,x+R(-.5,.5),R(.3,1.4),z+R(-.5,.5),0,.5,0,.7,.16,.03,0xffffff,0xc8b0ff,.9,0,0,0,rnd()*TAU,R(-3,3),0,0)}
 else{const a=rnd()*TAU;E(0,TILE.hex,x+Math.cos(a)*.9,R(.2,1.5),z+Math.sin(a)*.9,0,R(.4,1),0,.6,.26,.08,0xffffff,en?G1R:0x7aa8ff,.7,0,0,0,rnd()*TAU,R(-2,2),0,0);
  for(let i=0;i<3;i++){const aa=lt*2.4+i*TAU/3;EP(0,TILE.hex,x+Math.cos(aa)*1.02,.95+Math.sin(lt*3+i)*.18,z+Math.sin(aa)*1.02,0,0,0,.16,.55,.55,0xffffff,en?G1R:0x9ac0ff,.9,.9,0,0,aa,0,0,0)}}}
/* フレネル＋六角グリッドのシールド素材 */
let SHM=null;function shieldMat(){return SHM||(SHM=new T.ShaderMaterial({uniforms:{t:{value:0},c:{value:new T.Color(0x7aa8ff)}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
 vertexShader:`varying vec3 vN;varying vec3 vV;varying vec2 vU;void main(){vU=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
 fragmentShader:`uniform float t;uniform vec3 c;varying vec3 vN;varying vec3 vV;varying vec2 vU;void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2);vec2 g=vU*vec2(46.,23.);vec2 h=abs(fract(g)-.5);float l=smoothstep(.42,.5,max(h.x*1.7,h.y*1.7+.0));float sc=smoothstep(.0,.25,fract(vU.y*2.-t*.6))*.35;gl_FragColor=vec4(c*(.35+f*1.6+l*.55+sc),.18+f*.75+l*.18);}`}))}

/* ---------- ゾーン(オイル/炎/氷/時限爆弾) ---------- */
const FL=new Set(['fire','ice']);   /* oil(燃料)は script.js 側の青いオイルの水たまり(canvas絵)をそのまま見せる。粒子だけだと暗くて見えなかった */
function zInit(o){if(o.k=='ice')iceField(o);const m=o.m;if(!m)return;if(o.k=='bh'){bhInit(o);return}
 if(o.k=='storm'){stormInit(o);return}
 m.children.forEach(c=>{const t=c.geometry&&c.geometry.type;if(!t)return;if(FL.has(o.k)&&(t=='CircleGeometry'||t=='RingGeometry'))c.visible=false;if(o.k=='pbomb'&&t=='CircleGeometry')c.visible=false});
 if(o.k=='ice'){const mt=new T.MeshStandardMaterial({color:0xbff4ff,emissive:0x4ac0ff,emissiveIntensity:.55,roughness:.15,metalness:.1,transparent:true,opacity:.82,flatShading:true});o.sk=[];
  for(let i=0,n=N(11);i<n;i++){const a=rnd()*TAU,d=Math.sqrt(rnd())*o.r*.92,h=R(.6,1.8)*(1-d/o.r*.5),s=new T.Mesh(new T.ConeGeometry(R(.12,.26),h,5),mt);s.position.set(Math.cos(a)*d,h/2,Math.sin(a)*d);s.rotation.set(R(-.25,.25),rnd()*TAU,R(-.25,.25));s.userData.h=h;m.add(s)}}
 if(o.k=='ice'){flash(o.x,o.z,0x7ad8ff,2.6);E(0,TILE.flare,o.x,.6,o.z,0,0,0,.3,1,o.r*1.2,0xffffff,0x7ad8ff,1,0,0,0,0,0,0,0);for(let i=0,n=N(16);i<n;i++){const a=rnd()*TAU,d=R(0,o.r);E(0,TILE.shard,o.x+Math.cos(a)*d,.3,o.z+Math.sin(a)*d,R(-2,2),R(2,6),R(-2,2),R(.6,1),.26,.06,0xffffff,0x7ad8ff,1,0,10,1,rnd()*TAU,R(-6,6),0,0)}}
 if(o.k=='ice'&&o.o&&o.o.c.id==7){for(let i=0,n=N(10);i<n;i++){const a=i/n*TAU;E(0,TILE.snow,o.x+Math.cos(a)*o.r*.7,.45,o.z+Math.sin(a)*o.r*.7,Math.cos(a)*R(1,2.4),R(.6,1.8),Math.sin(a)*R(1,2.4),R(.6,.95),.36,.08,0xffffff,0x8ae8ff,.95,0,2,1.4,rnd()*TAU,R(-5,5),0,0)}ring(o.x,o.z,o.r*.55,o.r*1.25,.5,0xeaffff,.7,.12)}
 if(o.k=='oil'){E(0,TILE.glow,o.x,.1,o.z,0,0,0,.4,o.r*.5,o.r*2.2,0x3a78ff,0x3a78ff,.4,0,0,0,0,0,0,2);ring(o.x,o.z,.2,o.r*1.1,.35,0x9fd4ff,.6);
  for(let i=0,n=N(10);i<n;i++){const a=rnd()*TAU,s=R(1,3);E(0,TILE.dot,o.x,.2,o.z,Math.cos(a)*s,R(2,4),Math.sin(a)*s,R(.4,.7),.09,.03,0xcfe8ff,0x3a7cff,1,0,9,0,0,0,0,0)}}}
/* ユニバードのウルト：燃料(青いオイル)を前方へ撒き散らす演出 */
function oilSpray(u,a){const x=u.x,z=u.z,ca=Math.cos(a),sa=Math.sin(a);
 for(let i=0,n=N(30);i<n;i++){const s=R(5,12),aa=a+R(-.26,.26);E(0,TILE.dot,x+ca*.5,R(.6,.95),z+sa*.5,Math.cos(aa)*s,R(1.2,3.2),Math.sin(aa)*s,R(.4,.75),.12,.04,0xbfe0ff,0x2a64ff,1,0,10,.3,0,0,0,0)}
 E(0,TILE.flare,x+ca*.5,.8,z+sa*.5,0,0,0,.18,.6,1.4,0xffffff,0x6aa8ff,.7,0,0,0,0,0,0,0);
 const en=typeof P0!=='undefined'&&u.team!==P0.team;for(let i=0,n=N(12);i<n;i++){const s2=R(3.5,9),aa=a+R(-.34,.34);E(0,TILE.streak,x+ca*.5,R(.45,.9),z+sa*.5,Math.cos(aa)*s2,R(.6,2),Math.sin(aa)*s2,R(.35,.6),.07,.02,0xd8f2ff,en?G1R:0x3a78ff,.9,7,0,.6,0,0,.08,0)}
 ring(x,z,.25,2.1,.38,en?G1R:0x6aa8ff,.6)}
function zTick(q,dt){if(q.k=='fire'&&rnd()<dt*q.r*14){const a=rnd()*TAU,d=Math.sqrt(rnd())*q.r*.9;fire(q.x+Math.cos(a)*d,R(.25,.5),q.z+Math.sin(a)*d,R(.3,.6),R(.4,.8),R(.7,1.6))}const k=q.k,x=q.x,z=q.z,r=q.r,L=dt*1.6,tm2=lt;if(k=='bh'){bhTick(q,dt);return}
 if(k=='storm'){stormTick(q,dt);return}
 if(k=='oil'){const f=Math.min(1,(q.t0-q.t)*5+.2)*Math.min(1,q.t*1.2),rr=r*f,pu=.5+.5*Math.sin(tm2*3+q.x*2);
  /* 燃料 = 青黒くてかるオイル。水面のさざ波と立ちのぼる気化ガス(うす青)で「燃えるもの」だと分かる。本体の絵は script.js(oilTex) */
  E(0,TILE.glow,x,.05,z,0,0,0,L,rr*2.2,rr*2.2,0x3a78ff,0x3a78ff,(.1+.05*pu)*f,0,0,0,0,0,0,2);
  if(rnd()<dt*3)E(1,TILE.ring,x+R(-.6,.6)*rr,.07,z+R(-.6,.6)*rr,0,0,0,.6,.05,.3,0x9fd4ff,0x9fd4ff,.35,0,0,0,0,0,0,2);
  if(rnd()<dt*5)E(1,TILE.smoke,x+R(-.6,.6)*rr,.15,z+R(-.6,.6)*rr,0,R(.3,.7),0,1.4,.3,.9,0xa8d0ff,0xdcefff,.12*f,0,0,.6,rnd()*TAU,.4,0,0);
  if(rnd()<dt*4)E(0,TILE.dot,x+R(-.7,.7)*rr,.15,z+R(-.7,.7)*rr,R(-.2,.2),R(.5,1.2),R(-.2,.2),R(.7,1.2),.06,.02,0xcfe8ff,0x4a90ff,1,-.5,.6,0,0,0,0,0);
  if(q.o&&q.o.c.id==4){const en=typeof P0!=='undefined'&&q.o.team!==P0.team;
   if(en)E(0,TILE.ring,x,.08,z,0,0,0,L,rr*2.05,rr*2.05,G1R,G1R,.5*f,.5*f,0,0,0,0,0,2);
   if(rnd()<dt*7){const a=rnd()*TAU,d=Math.sqrt(rnd())*rr*.8;E(0,TILE.ring,x+Math.cos(a)*d,.09,z+Math.sin(a)*d,0,R(.15,.4),0,R(.5,.9),.06,.34,0xd8f2ff,en?G1R:0x6ab4ff,.55*f,0,0,0,0,0,0,2)}
   if(rnd()<dt*5)E(0,TILE.streak,x+R(-.6,.6)*rr,.12,z+R(-.6,.6)*rr,R(1,2.2),0,R(-.4,.4),.45,.06,.02,0xffffff,en?G1R:0x9fd4ff,.5*f,0,0,0,0,0,.1,0)}}
 else if(k=='fire'){const f=Math.min(1,q.t*1.2),rr=r;
  E(0,TILE.glow,x,.1,z,0,0,0,L,rr*2.6,rr*2.6,0xff5a10,0xff5a10,.4*f,0,0,0,0,0,0,2);E(0,TILE.glow,x,.1,z,0,0,0,L,rr*1.4,rr*1.4,0xffc050,0xffc050,.4*f,0,0,0,0,0,0,2);
  for(let i=0,n=N(3);i<n;i++)if(rnd()<dt*34/3){const a=rnd()*TAU,d=Math.sqrt(rnd())*rr*.85;E(0,TILE.flame,x+Math.cos(a)*d,.1,z+Math.sin(a)*d,R(-.3,.3),R(1.4,3),R(-.3,.3),R(.4,.75),.5*f+.1,.9*f+.1,0xffe08a,0xff3a06,.95,0,-1,1,R(-.3,.3),0,0,0)}
  if(rnd()<dt*8)E(1,TILE.smoke,x+R(-.5,.5)*rr,.6,z+R(-.5,.5)*rr,0,R(.8,1.6),0,1.2,.5,1.4,0x2a2428,0x14121a,.35*f,0,0,.8,rnd()*TAU,1,0,0);
  if(rnd()<dt*14)E(0,TILE.dot,x+R(-.7,.7)*rr,.3,z+R(-.7,.7)*rr,R(-.5,.5),R(1,3),R(-.5,.5),R(.7,1.3),.07,.02,0xffe070,0xff4a10,1,-.5,.6,0,0,0,0,0);
  if(q.o&&q.o.c.id==4){if(rnd()<dt*20){const a=rnd()*TAU,d=Math.sqrt(rnd())*rr*.9;E(0,TILE.flame,x+Math.cos(a)*d,.08,z+Math.sin(a)*d,R(-.2,.2),R(.9,1.9),R(-.2,.2),R(.35,.6),.34*f+.08,.62*f+.08,0xbfe8ff,0x2a64ff,.8,0,-1.2,1.2,R(-.3,.3),0,0,0)}   /* オイルの青い炎の根元 */
   if(rnd()<dt*6){const a=rnd()*TAU,d=Math.sqrt(rnd())*rr*.6;E(0,TILE.streak,x+Math.cos(a)*d,.4,z+Math.sin(a)*d,0,R(2.5,4.5),0,.5,.07,.02,0xffe070,0xff6a10,.9,0,0,0,0,0,0,1)}}}
 else if(k=='ice'){const f=Math.min(1,q.t*1.2),sc=Math.min(1,(q.t0-q.t)*5+.2),rr=r*sc;
  E(0,TILE.glow,x,.05,z,0,0,0,L,rr*2.3,rr*2.3,0x7ad8ff,0x7ad8ff,(.2+.06*Math.sin(tm2*4))*f,0,0,0,0,0,0,2);
  E(0,TILE.hex,x,.055,z,0,0,0,L,rr*1.1,rr*1.1,0xd8f8ff,0xd8f8ff,.3*f,0,0,0,tm2*.15,0,0,2);E(0,TILE.crack,x,.06,z,0,0,0,L,rr*2,rr*2,0xeafcff,0xeafcff,.5*f,0,0,0,q.x*3,0,0,2);
  E(0,TILE.ring,x,.07,z,0,0,0,L,rr*2,rr*2,0xbff6ff,0xbff6ff,.7*f,0,0,0,0,0,0,2);
  if(rnd()<dt*16){const a=rnd()*TAU,d=Math.sqrt(rnd())*rr;E(0,rnd()<.5?TILE.snow:TILE.star,x+Math.cos(a)*d,.2,z+Math.sin(a)*d,R(-.2,.2),R(.5,1.5),R(-.2,.2),R(.9,1.5),.24,.06,0xffffff,0x9be8ff,.9*f,0,0,.5,rnd()*TAU,R(-2,2),0,0)}
  if(rnd()<dt*7)E(1,TILE.smoke,x+R(-.8,.8)*rr,.2,z+R(-.8,.8)*rr,R(-.3,.3),R(.2,.6),R(-.3,.3),1.4,.8,1.8,0xd8f6ff,0xa8dcff,.22*f,0,0,.5,rnd()*TAU,.5,0,0);
  if(q.sk)q.sk.forEach(s=>{s.scale.y=Math.min(1,(q.t0-q.t)*3.4+.05)*Math.min(1,q.t*1.5+.02)||.01});
  if(q.o&&q.o.c.id==7){const en=typeof P0!=='undefined'&&q.o.team!==P0.team;
   if(en)E(0,TILE.ring,x,.085,z,0,0,0,L,rr*2.08,rr*2.08,G1R,G1R,.55*f,.55*f,0,0,0,0,0,2);
   if(rnd()<dt*10){const a=rnd()*TAU,d=Math.sqrt(rnd())*rr;spk(x+Math.cos(a)*d,R(.25,.9),z+Math.sin(a)*d,R(.24,.42),en?G1RH:0xeaffff,R(.4,.7),R(-.3,.3),R(.3,.9),R(-.3,.3))}
   if(rnd()<dt*8){const a=rnd()*TAU;E(0,TILE.shard,x+Math.cos(a)*rr*.92,.25,z+Math.sin(a)*rr*.92,Math.cos(a)*R(.4,1.2),R(1,2.4),Math.sin(a)*R(.4,1.2),R(.5,.85),.24,.05,0xffffff,en?G1R:0x7ad8ff,.95,0,7,1.4,rnd()*TAU,R(-6,6),0,0)}}}
 else if(k=='pbomb'){const bl=.5+.5*Math.sin(tm2*38);E(0,TILE.glow,x,.5,z,0,0,0,L,1.1+bl*.5,1.1+bl*.5,0xff4a3a,0xff4a3a,.6,0,0,0,0,0,0,0);
  if(rnd()<dt*30)E(0,TILE.dot,x,.55,z,R(-1,1),R(1,3),R(-1,1),.3,.1,.02,0xffffff,0xffa030,1,8,0,0,0,0,0,0);E(0,TILE.ring,x,.07,z,0,0,0,L,q.R*2,q.R*2,0xff9a8a,0xff9a8a,.25+.25*bl,0,0,0,0,0,0,2)}}
/* ---------- セイリュウ：ダッシュ・剣・変身 ---------- */
const GD=0xffd45a,PK=0xff9ad8;
function dashStart(u,a){const x=u.x,z=u.z;E(0,TILE.flare,x,.6,z,0,0,0,.22,1.2,2.8,0xffffff,GD,1,0,0,0,0,0,0,0);ring(x,z,.2,1.3,.3,GD,.7);
 for(let i=0,n=N(10);i<n;i++){const aa=a+Math.PI+R(-.35,.35),s=R(3,8);E(0,TILE.streak,x,R(.3,1.3),z,Math.cos(aa)*s,0,Math.sin(aa)*s,R(.2,.4),.08,.02,0xffffff,i%2?GD:PK,1,0,0,1.5,0,0,.1,0)}
 for(let i=0,n=N(8);i<n;i++){const aa=a+Math.PI+R(-.55,.55);E(0,TILE.star,x,R(.3,1.4),z,Math.cos(aa)*R(1.5,4),R(.4,1.8),Math.sin(aa)*R(1.5,4),R(.4,.7),.3,.05,0xffffff,i%2?GD:PK,.95,0,2,1,rnd()*TAU,R(-6,6),0,0)}   /* 星の残像を置いて駆ける */
 ring(x,z,.15,1.9,.4,PK,.6,.11);
 sparks(x,.5,z,0xffffff,12,6,3,.07);flash(x,z,GD,1.6)}
function slash(u,a,reach,half){const x=u.x,z=u.z,dir=u._sd=(u._sd||1)*-1;   /* 振るたびに左右を入れ替える(爪痕の向きと合わせる) */
 for(let i=0;i<6;i++){const t=(i/5-.5)*2*half,aa=a+t,r=reach*.8,px=x+Math.cos(aa)*r,pz=z+Math.sin(aa)*r;
  E(0,TILE.streak,px,.95,pz,Math.cos(aa)*5,R(-.1,.2),Math.sin(aa)*5,.18,.4,.03,0xffffff,GD,1,0,0,2,0,0,.14,0)}
 for(let i=0;i<7;i++){const t=(i/6-.5)*2*half*.92,aa=a+t,r=reach*R(.62,.95),px=x+Math.cos(aa)*r,pz=z+Math.sin(aa)*r,ta=aa+dir*PI/2;
  E(0,TILE.cres,px,.95,pz,Math.cos(ta)*3.2,R(-.1,.4),Math.sin(ta)*3.2,.24,.85,.18,0xffffff,i%2?GD:PK,.9,0,0,2.2,scrAng(Math.cos(ta),Math.sin(ta)),dir*2.5,0,0)}   /* 扇の軌道に沿う三日月の斬撃 */
 for(let i=0,n=N(6);i<n;i++){const aa=a+R(-half,half)*.9,r=reach*R(.5,1);spk(x+Math.cos(aa)*r,R(.6,1.3),z+Math.sin(aa)*r,R(.24,.42),i%2?0xffe9b8:0xffc8ec,R(.35,.6),Math.cos(aa)*1.5,R(.3,1),Math.sin(aa)*1.5)}
 sparks(x+Math.cos(a)*reach*.7,.95,z+Math.sin(a)*reach*.7,0xffffff,8,6,2,.06);flash(x,z,GD,1.4)}
function slashHit(e,a){const x=e.x,z=e.z;E(0,TILE.flare,x,.95,z,0,0,0,.18,1.3,.4,0xffffff,GD,1,0,0,0,rnd()*TAU,0,0,0);
 for(let i=0,n=N(5);i<n;i++){const aa=a+R(-.7,.7);E(0,TILE.streak,x,.95,z,Math.cos(aa)*R(3,7),R(-.3,1.2),Math.sin(aa)*R(3,7),R(.18,.32),.09,.02,0xffffff,GD,1,0,2,1,0,0,.1,0)}
 for(let i=0,n=N(6);i<n;i++){const aa=a+R(-.9,.9),s=R(2,5);E(0,TILE.star,x,.95,z,Math.cos(aa)*s,R(.8,3),Math.sin(aa)*s,R(.35,.6),.3,.05,0xffffff,i%2?GD:PK,.95,0,5,1,rnd()*TAU,R(-6,6),0,0)}
 sparks(x,.95,z,GD,6,6,2,.06)}
function tfStart(u){const x=u.x,z=u.z;flash(x,z,GD,6);
 E(0,TILE.flare,x,1,z,0,0,0,.35,1.5,6,0xffffff,GD,1,0,0,0,0,0,0,0);E(0,TILE.glow,x,1.2,z,0,0,0,.6,2.5,4.5,GD,PK,.7,0,0,0,0,0,0,0);
 ring(x,z,.2,2.2,.5,GD,1,.1);ring(x,z,.1,1.6,.6,PK,.85,.11);ring(x,z,.1,2.8,.4,0xffffff,.6,.12);
 for(let i=0,n=N(26);i<n;i++){const aa=rnd()*TAU,s=R(1,3.5);E(0,TILE.star,x,.3,z,Math.cos(aa)*s,R(2,5.5),Math.sin(aa)*s,R(.8,1.3),.34,.05,0xffffff,i%2?GD:PK,1,0,3,.6,rnd()*TAU,R(-4,4),0,0)}
 for(let i=0,n=N(14);i<n;i++){const aa=i/n*TAU;E(0,TILE.streak,x+Math.cos(aa)*.4,.5,z+Math.sin(aa)*.4,Math.cos(aa)*9,R(.5,2),Math.sin(aa)*9,.35,.8,.05,0xffffff,GD,1,0,0,2,0,0,.18,0)}
 E(0,TILE.streak,x,0,z,0,10,0,.7,1.5,.25,0xffffff,GD,.65,0,0,0,0,0,0,1);   /* 変身の光の柱 */
 for(let i=0,n=N(12);i<n;i++){const aa=i/n*TAU;E(0,TILE.star,x+Math.cos(aa)*1.15,.5,z+Math.sin(aa)*1.15,-Math.sin(aa)*3.4,R(1.6,3),Math.cos(aa)*3.4,R(.8,1.2),.36,.06,0xffffff,i%2?GD:PK,1,0,1.2,.7,rnd()*TAU,R(-5,5),0,0)}   /* 星が渦巻いて昇る */
 sparks(x,.6,z,0xffffff,20,8,4,.08)}
function tfTick(u,dt){u._tt=(u._tt||0)-dt;if(u._tt>0)return;u._tt=.06;const x=u.x,z=u.z;
 E(0,TILE.star,x+R(-.5,.5),R(.2,1.7),z+R(-.5,.5),R(-.3,.3),R(.5,1.2),R(-.3,.3),.6,.24,.02,0xffffff,rnd()<.5?GD:PK,.95,0,0,1,rnd()*TAU,R(-3,3),0,0);
 if(rnd()<.5)spk(x+R(-.6,.6),R(.3,1.8),z+R(-.6,.6),R(.22,.38),rnd()<.5?0xffe9b8:0xffc8ec,R(.4,.65),R(-.3,.3),R(.4,1),R(-.3,.3));
 E(0,TILE.ring,x,.09,z,0,0,0,.14,2.3,2.3,GD,GD,.16,.16,0,0,lt*1.8,0,0,2);   /* 足もとの金の輪(既存の光と同じ範囲) */
 E(0,TILE.glow,x,.35,z,0,0,0,.14,1.6,1.6,GD,GD,.22,.22,0,0,0,0,0,0)}
function tfEnd(u){const x=u.x,z=u.z;ring(x,z,.2,2.2,.45,GD,.8);E(0,TILE.flare,x,.9,z,0,0,0,.2,1.5,.4,0xffffff,GD,1,0,0,0,0,0,0,0);
 for(let i=0,n=N(14);i<n;i++){const aa=rnd()*TAU;E(0,TILE.star,x,R(.4,1.5),z,Math.cos(aa)*R(.5,2),R(.5,2),Math.sin(aa)*R(.5,2),R(.5,.9),.26,.03,0xffffff,GD,.9,0,5,1,rnd()*TAU,R(-4,4),0,0)}
 for(let i=0,n=N(10);i<n;i++){const aa=rnd()*TAU,d=R(.3,1.1);E(0,TILE.star,x+Math.cos(aa)*d,R(1.6,2.6),z+Math.sin(aa)*d,R(-.4,.4),R(-.8,-.2),R(-.4,.4),R(.8,1.3),.3,.05,0xffffff,i%2?GD:PK,.9,0,1.6,.8,rnd()*TAU,R(-4,4),0,0)}}   /* 星が降って変身が解ける */

/* ---------- チャーリー：ヨーヨー = 青い渦の円盤(羽根が高速回転) + 水色の糸 + 残像 + キラキラ ---------- */
function yoyoTick(y,dt){hueU(y.o,()=>yoyoTick0(y,dt))}   /* 通常攻撃なのでスキンの色をかける(敵は skinHue が0を返すので赤のまま) */
function yoyoTick0(y,dt){const o=y.o,x=y.x,z=y.z,Y=.92,L=dt*1.7,S=1.62,t=lt,G=y.G||(y.G=[]),EN=!!(o&&o.team),RO=EN?8:0,K=(a,c)=>EN?c:a;
 y.ga=(y.ga||0)+dt;if(y.ga>.04){y.ga=0;G.unshift([x,z,t]);if(G.length>4)G.pop()}
 for(let i=0;i<G.length;i++){const g=G[i],al=.46*Math.pow(.6,i),sz=S*(1.08+i*.07);                     /* 残像：うしろほど大きくて薄い */
  EP(2,CT.ypl+RO,g[0],Y,g[1],0,0,0,L,sz,sz,K(0x6c8cff,0xff6a5a),K(0x6c8cff,0xff6a5a),al,al,0,0,0,0,0,0);
  EP(2,CT.ybl+RO,g[0],Y,g[1],0,0,0,L,sz*.92,sz*.92,K(0x8c98ff,0xff9a8a),K(0x8c98ff,0xff9a8a),al,al,0,0,-g[2]*16,0,0,0)}
 EP(0,TILE.glow,x,Y,z,0,0,0,L,S*1.6,S*1.6,K(0x2f7cff,0xff2a1a),K(0x2f7cff,0xff2a1a),.62,.62,0,0,0,0,0,0);
 EP(2,CT.ypl+RO,x,Y,z,0,0,0,L,S,S,0xffffff,0xffffff,1,1,0,0,0,0,0,0);
 EP(2,CT.ybl+RO,x,Y,z,0,0,0,L,S,S,0xffffff,0xffffff,1,1,0,0,-t*17,0,0,0);
 EP(0,TILE.glow,x,Y,z,0,0,0,L,.5,.5,K(0xff5cff,0xff9a3a),K(0xff5cff,0xff9a3a),.55,.55,0,0,0,0,0,0);
 const dx=x-o.x,dz=z-o.z;EP(0,TILE.streak,o.x,Y,o.z,dx,0,dz,L,.26,.26,K(0x38d4ff,0xff4a3a),K(0x38d4ff,0xff4a3a),.42,.42,0,0,0,0,0,1);   /* 糸のにじみ */
 {const ux=Math.cos(y.a||0),uz=Math.sin(y.a||0),vl=y.ph?(y.vb||15):(y.v||15);if(rnd()<dt*36){const sd=R(-1,1);
   E(0,TILE.streak,x-ux*.5-uz*sd*.45,Y+R(-.15,.2),z-uz*.5+ux*sd*.45,-ux*vl*.16,R(-.1,.3),-uz*vl*.16,R(.18,.3),.09,.03,0xffffff,K(0x6adfff,0xff6a5a),.85,0,0,1.5,0,0,.16,0);   /* 円盤の速度の筋 */
   if(rnd()<.5)E(0,TILE.star,x-ux*.4,Y+R(-.1,.3),z-uz*.4,-ux*vl*.07,R(.2,.9),-uz*vl*.07,R(.35,.6),.26,.05,0xffffff,EN?0xff8a6a:(rnd()<.5?0xff5f9e:0xffe27a),.9,0,2,1,rnd()*TAU,R(-6,6),0,0)}}   /* 桃色と黄色の星の欠片(本体の色) */
 if(rnd()<dt*24){const f=R(.1,1);spk(o.x+dx*f+R(-.5,.5),R(.7,1.4),o.z+dz*f+R(-.5,.5),R(.18,.32),rnd()<.7?K(0xdff8ff,0xffeee8):K(0x9be8ff,0xffb0a0),R(.3,.5))}}
function yoyoTurn(y,wall){hueU(y.o,()=>yoyoTurn0(y,wall))}
function yoyoTurn0(y,wall){const x=y.x,z=y.z,EN=!!(y.o&&y.o.team),K=(a,c)=>EN?c:a;E(0,TILE.flare,x,.92,z,0,0,0,.18,1.7,.5,0xffffff,K(0x4ad8ff,0xff4a3a),1,0,0,0,rnd()*TAU,0,0,0);ring(x,z,.2,1.4,.3,wall?0xffffff:K(0x6adfff,0xff6a5a),.85);
 ring(x,z,.1,1.05,.42,wall?0xffffff:K(0xff5f9e,0xff8a6a),.65,.11);
 for(let i=0,n=N(6);i<n;i++){const a=rnd()*TAU,s=R(2,5);spk(x,.92,z,R(.3,.5),K(0xdff8ff,0xffeee8),R(.35,.55),Math.cos(a)*s,R(.5,2),Math.sin(a)*s)}
 for(let i=0,n=N(8);i<n;i++){const a=i/n*TAU+R(-.2,.2),s=R(3,6.5);E(0,TILE.streak,x,.92,z,Math.cos(a)*s,R(-.2,.8),Math.sin(a)*s,R(.2,.34),.09,.03,0xffffff,K(0x6adfff,0xff6a5a),.95,0,0,1.5,0,0,.14,0)}   /* 折り返しの放射 */
 burst(x,.92,z,K(0x4ad8ff,0xff4a3a),6);flash(x,z,K(0x4ac8ff,0xff3a2a),1)}
function reset(){WD.forEach(d=>gs.remove(d.m));WD.length=0;if(LA){LA.clear();LN.clear();LC.clear();LB.clear();LG.clear()}VM.forEach(m=>{gs.remove(m);m.material.dispose()});VM.clear();if(light)light.userData.i=0}
function update(dt){fr++;lt+=dt;wUpd(dt);if(!LA)return;LA.update(dt);LN.update(dt);LC.update(dt);LB.update(dt);LG.update(dt);if(SHM)SHM.uniforms.t.value=lt;
 if(light){let i=light.userData.i||0;light.intensity=i*.45*(lowEnd?.7:1);light.userData.i=Math.max(0,i-dt*9)}}
function init(scene,camera){gs=scene;cam=camera;const t=atlas();LA=new Layer(Math.round(2600*Q),true,t,31);LN=new Layer(Math.round(900*Q),false,t,30);LC=new Layer(Math.round(620*Q),false,catlas(),32,1);LB=new Layer(Math.round(520*Q),false,beastAtlas(),30.5,1);LG=new Layer(Math.round(260*Q),false,galeAtlas(),30.6,1);gs.add(LN.mesh,LA.mesh,LC.mesh,LB.mesh,LG.mesh);   /* LG=30.6：ゲイル必殺技の金の星・ぷっくり星 */   /* LB=30.5：通常(30)の上・加算(31)の下 */
 light=new T.PointLight(0xffa050,0,11,2);light.position.set(0,1.6,0);light.userData.i=0;gs.add(light)}
/* ---------- スキンごとの通常攻撃の色 ----------
   models.js の GSK のスキン1件に "fx" を足すと、そのスキンで撃つ「通常攻撃」のエフェクト全体の色が変わる(必殺技は元の色のまま)。
     例  {"m":"2s1","n":"光るゴウエモン","fx":"#ff66cc"}   ← 好きな色(#rrggbb)。モデルconverter.html のスキン一覧の色ボタンでも設定できる
         {"m":"2s2","n":"ミドエモン","fx":120}               ← 数字＝色相をその角度ぶん回す(度)
         {"m":"42s1","n":"光るエルドメキア","fx":"rainbow"}  ← 虹("虹"でも可)。色相のシフト量が時間でゆっくり巡り(1周6秒)、白を混ぜた淡いパステルになる。どのスキンにも付けられる
   しくみ：そのキャラの通常攻撃の元の色 → fx の色になるように、エフェクトの粒子すべての色相を同じだけ回す(白・灰色は変わらない)。
   敵(team≠0)は今までどおり(赤いエフェクトのキャラは赤のまま)。 */

/* ---------- クロノア(id30)：時間 / ヴェネラ(id31)：毒 / アンカー(id32)：フック ----------
   味方は青・金・緑、敵は赤。色を変えたい時は CHC / VNC / WRC の値 */
const CHC=en=>en?{a:0xff2a1a,b:0xff7a2a,c:0xff4636,w:0xffe2d6,d:0x4a0810}:{a:0x37c8ff,b:0xffd84a,c:0x7a6cff,w:0xffffff,d:0x0a1a4a};
const VNC=en=>en?{a:0xff2a2a,b:0xff5a2a,c:0xff8a3a,w:0xffe0d0,d:0x4a0810}:{a:0x2ee65a,b:0x8aff2a,c:0x0ab898,w:0xf2ffe8,d:0x0a3a14};
const WRC=en=>en?{a:0xff4636,b:0xff8a6a,c:0xffd23f,w:0xffffff,d:0x3a3a46}:{a:0xffc84a,b:0xffe89a,c:0x37d8ff,w:0xffffff,d:0x3a3a46};
const hueU=(u,f)=>{const pv=CURH;CURH=skinHue(u);try{f()}finally{CURH=pv}};   /* 通常攻撃だけスキンの色をかける(必殺技はかけない既存ルール) */
/* クロノア：撃つ瞬間。左右2つの光＋時計の輪 */
function chrCast(u,ang){const C=CHC(u.team),x=u.x,z=u.z,px=-Math.sin(ang),pz=Math.cos(ang);
 hueU(u,()=>{ring(x,z,.2,1.9,.4,C.a,.85);ring(x,z,.12,1.3,.52,C.b,.6,.11);
  [-1,1].forEach(sd=>{const qx=x+px*.15*sd,qz=z+pz*.15*sd,c=sd<0?C.a:C.b;
   E(0,TILE.flare,qx,.95,qz,0,0,0,.18,1.1,2.4,C.w,c,1,0,0,0,rnd()*TAU,0,0,0);
   E(0,TILE.glow,qx,.95,qz,0,0,0,.3,1.2,2.8,c,c,.7,0,0,0,0,0,0,0)});
  for(let i=0;i<N(10);i++){const a=i/10*TAU;
   E(0,TILE.shard,x+Math.cos(a)*.62,.55,z+Math.sin(a)*.62,Math.cos(a)*1.4,R(1,2),Math.sin(a)*1.4,R(.4,.65),.3,.05,i%2?C.a:C.b,C.w,1,0,3,1.2,a,3,0,0)}
  E(0,TILE.hex,x,.95,z,0,0,0,.4,1.5,2.2,C.b,C.a,.7,0,0,0,0,2.2,0,0);
  burst(x,.85,z,C.a,10);sparks(x,.9,z,C.w,8,7,4,.06);flash(x,z,C.a,1)})}
/* クロノア：交差する光弾。左は青・右は金(敵は赤系)。
   弾は丸い光球で、尾は「今の接線方向へ真っ直ぐ伸びる直線(streak)」にはしない。
   直線の尾はカーブに対して垂直に曲がって見える(〇- の形)ため、尾は軌道そのもの
   (chrAt で弧長を遡った点)に沿って小さな光を並べ、曲線のまま後ろへ流れる形にする */
function chrFx(b,dt,L){const C=CHC(!!(b.o&&b.o.team)),x=b.x,z=b.z,y=b.m.position.y;
 const main=b.xs<0?C.a:C.b,sub=b.xs<0?C.b:C.a;
 const go=()=>{
  /* 尾：軌道上を遡って光を並べる(後ろほど小さく薄く)。間隔を細かくして点々に見せない */
  if(b.xc&&typeof chrAt==='function'){const back=Math.min(b.xd||0,1.5);
   for(let d=.09;d<=back;d+=.09){const q=chrAt(b.xc,(b.xd||0)-d),k=d/1.5,sz=.92*(1-k)+.14;
    EP(0,TILE.glow,q.x,y,q.z,0,0,0,L,sz,sz,k<.45?main:sub,k<.45?main:sub,.5*(1-k),.5*(1-k))}}
  /* 頭：丸い光球(向きの無い形なのでカーブでも垂直に曲がって見えない) */
  EP(0,TILE.glow,x,y,z,0,0,0,L,1.9,1.9,b.tc,b.tc,.14,.14);
  EP(1,TILE.glow,x,y,z,0,0,0,L,1,1,C.d,C.d,.45,.45);
  EP(0,TILE.glow,x,y,z,0,0,0,L,1.35,1.35,main,main,.72,.72);
  EP(0,TILE.glow,x,y,z,0,0,0,L,.78,.78,sub,sub,.55,.55);
  EP(0,TILE.dot,x,y,z,0,0,0,L,.46,.46,C.w,C.w,1,1);
  EP(0,TILE.hex,x,y,z,0,0,0,L,1.06,1.06,sub,main,.5,.5,0,0,-lt*2.4*(b.xs<0?1:-1),0,0,0);   /* 時計盤の六角枠(2発で逆回転) */
  for(let i=0;i<4;i++){const a=lt*3.2*(b.xs<0?1:-1)+i*PI/2;   /* 12/3/6/9時の目盛りが盤の周りを回る */
   EP(0,TILE.dot,x+Math.cos(a)*.56,y+Math.sin(a)*.3,z+Math.sin(a)*.56,0,0,0,L,i%2?.16:.24,i%2?.16:.24,i%2?sub:C.w,i%2?sub:C.w,.95,.95)}
  if(b.ta>.05){b.ta=0;
   if(rnd()<.6)spk(x+R(-.35,.35),y+R(-.3,.4),z+R(-.35,.35),R(.16,.3),rnd()<.4?C.w:main,R(.3,.5),0,R(.2,.7),0)}};
 hueU(b.o,go)}
function chrPop(x,z,en,k){k=k||1;const C=CHC(en);
 E(0,TILE.hex,x,.95,z,0,0,0,.34,1.25*k,.4*k,C.b,C.a,.85,0,0,0,rnd()*TAU,3.5,0,0);   /* 時計盤が割れて消える */
 E(0,TILE.flare,x,.95,z,0,0,0,.16,.95*k,2.1*k,C.w,C.a,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,.9,z,0,0,0,.3,1.05*k,2.7*k,C.a,C.b,.68,0,0,0,0,0,0,0);
 ring(x,z,.15,1.4*k,.32,C.a,.85);ring(x,z,.1,.95*k,.42,C.b,.6,.11);
 burst(x,.95,z,C.a,8*k);sparks(x,.95,z,C.w,9,8,5,.06);
 for(let i=0,n=N(4);i<n;i++)spk(x+R(-.4,.4),R(.7,1.4),z+R(-.4,.4),R(.24,.42)*k,rnd()<.4?C.w:C.b,R(.3,.5),R(-2,2),R(.5,2),R(-2,2));
 flash(x,z,C.a,.7*k)}
/* クロノア：交点で両方命中。和音の閃光＋時計の輪が開く */
function chrCrossFx(e,o){const C=CHC(o.team),x=e.x,z=e.z;
 hueU(o,()=>{E(0,TILE.flare,x,1,z,0,0,0,.24,1.9,4.6,C.w,C.b,1,0,0,0,rnd()*TAU,0,0,0);
  E(0,TILE.glow,x,1,z,0,0,0,.4,2,5,C.a,C.b,.8,0,0,0,0,0,0,0);
  E(0,TILE.rays,x,1,z,0,0,0,.32,1.6,5.2,C.w,C.a,.92,0,0,0,rnd()*TAU,3,0,0);
  ring(x,z,.2,2.6,.42,C.b,.95);ring(x,z,.14,1.9,.55,C.a,.75,.11);ring(x,z,.3,3.4,.36,C.w,.5,.12);
  for(let i=0,n=N(12);i<n;i++){const a=i/n*TAU;
   E(0,TILE.shard,x+Math.cos(a)*.5,.8,z+Math.sin(a)*.5,Math.cos(a)*R(2.4,3.6),R(1.4,2.8),Math.sin(a)*R(2.4,3.6),R(.45,.7),.36,.05,i%2?C.a:C.b,C.w,1,0,6,1.2,a,5,0,0)}
  burst(x,1,z,C.b,16);sparks(x,1,z,C.w,16,10,6,.07);
  for(let i=0;i<N(6);i++)spk(x+R(-.6,.6),R(.7,1.7),z+R(-.6,.6),R(.34,.58),rnd()<.4?C.w:C.b,R(.4,.65),R(-2.5,2.5),R(1,3.4),R(-2.5,2.5));
  flash(x,z,C.b,1.8)})}
/* クロノア：時間エリア(設置中だけ表示)。残り時間fracで外側の輪が縮み、切れる直前は速く点滅する */
function chrMarkFx(u,m,dt,frac){const C=CHC(u.team),x=m.x,z=m.z,L=dt*1.7;
 frac=frac==null?1:Math.max(0,Math.min(1,frac));
 const urgent=frac<.22,pulse=urgent?(Math.sin(lt*18)>0?1:.25):.82+.18*Math.sin(lt*5);
 const rr=.45+.75*frac;   /* 残り時間で縮む輪の半径 */
 EP(1,TILE.blot,x,.045,z,0,0,0,L,2.3,2.3,C.d,C.d,.36*pulse,.36*pulse,0,0,0,0,0,2);
 EP(0,TILE.ring,x,.09,z,0,0,0,L,2.1,2.1,C.b,C.b,.55*pulse,.55*pulse,0,0,0,0,0,2);
 EP(0,TILE.ring,x,.1,z,0,0,0,L,rr*2,rr*2,urgent?0xff4636:C.a,urgent?0xff4636:C.a,.95,.95,0,0,0,0,0,2);
 for(let i=0;i<12;i++){const a=lt*.9+i/12*TAU,px=x+Math.cos(a)*1.02,pz=z+Math.sin(a)*1.02,big=i%3===0;
  EP(0,TILE.dot,px,.14,pz,0,0,0,L,big?.3:.18,big?.3:.18,big?C.w:C.a,big?C.w:C.a,.95*pulse,.95*pulse)}
 EP(0,TILE.glow,x,.75,z,0,0,0,L,1.15,1.15,C.a,C.a,.3*pulse,.3*pulse);
 {const ha=-lt*.55,ma=-lt*3.1;   /* 時計の短針・長針(地面の盤の上を回る) */
  EP(0,TILE.streak,x,.16,z,Math.cos(ha)*.52,0,Math.sin(ha)*.52,L,.17,.17,C.b,C.b,.95*pulse,.95*pulse,0,0,0,0,0,1);
  EP(0,TILE.streak,x,.17,z,Math.cos(ma)*.84,0,Math.sin(ma)*.84,L,.12,.12,C.w,C.a,.95*pulse,.95*pulse,0,0,0,0,0,1);
  EP(0,TILE.hex,x,.13,z,0,0,0,L,1.72,1.72,C.a,C.b,.42*pulse,.42*pulse,0,0,lt*.55,0,0,2)}
 EP(0,TILE.flare,x,.85,z,0,0,0,L,.55,.55,C.w,C.b,.55*pulse,.55*pulse,0,0,lt*2.2,0,0,0);
 const d=Math.hypot(u.x-x,u.z-z);
 if(d>1.2){const seg=Math.min(10,Math.max(3,Math.round(d*1.4)));   /* 本体とエリアをつなぐうすい点線 */
  for(let i=1;i<seg;i++){const t=i/seg;
   EP(0,TILE.dot,x+(u.x-x)*t,.16,z+(u.z-z)*t,0,0,0,L,.14,.14,C.b,C.b,.34,.34)}}
 if(rnd()<dt*(urgent?30:14)){const a=rnd()*TAU;
  E(0,TILE.dot,x+Math.cos(a)*R(.2,.9),.25,z+Math.sin(a)*R(.2,.9),0,R(.8,1.7),0,R(.45,.75),.1,.03,C.w,C.a,.9,0,-1.2,1,0,0,0,0)}}
/* クロノア：時間エリア設置(時計の輪が刻まれる) */
function chrPlaceFx(u,m){const C=CHC(u.team),x=m.x,z=m.z;
 ring(x,z,.15,2.2,.5,C.b,.95);ring(x,z,.25,1.6,.42,C.a,.85,.08);ring(x,z,.1,2.9,.6,C.w,.5,.14);
 E(0,TILE.flare,x,1,z,0,0,0,.24,1.5,3.6,C.w,C.b,1,0,0,0,rnd()*TAU,2.5,0,0);
 for(let i=0,n=N(12);i<n;i++){const a=i/n*TAU;
  E(0,TILE.shard,x+Math.cos(a)*1.02,.35,z+Math.sin(a)*1.02,0,R(.8,1.6),0,R(.4,.65),.3,.05,i%3?C.a:C.w,C.b,1,0,3,1,a,3,0,0)}
 burst(x,.8,z,C.b,12);sparks(x,.9,z,C.w,10,8,5,.06);flash(x,z,C.b,1.4)}
/* クロノア：時間エリア消滅(輪が崩れて消える) */
function chrExpireFx(u,m){const C=CHC(u.team),x=m.x,z=m.z;
 ring(x,z,.3,1.4,.4,C.a,.6);
 for(let i=0,n=N(14);i<n;i++){const a=rnd()*TAU;
  E(0,TILE.shard,x+Math.cos(a)*R(.2,1),R(.3,1),z+Math.sin(a)*R(.2,1),Math.cos(a)*R(.4,1.2),R(.2,.9),Math.sin(a)*R(.4,1.2),R(.35,.6),.3,.05,i%2?C.a:C.b,C.d,.8,0,2.5,1,a,4,0,0)}
 burst(x,.7,z,C.a,8);flash(x,z,C.a,.8)}
/* クロノア：巻き戻し発動(出発点の残像が崩れる) */
function chrRewFx(u,m){const C=CHC(u.team),x=u.x,z=u.z;
 ring(x,z,.25,2.8,.45,C.a,.9);ring(x,z,.15,2,.6,C.b,.65,.11);ring(m.x,m.z,.2,2.2,.5,C.b,.9);
 E(0,TILE.flare,x,1,z,0,0,0,.24,1.7,4,C.w,C.a,1,0,0,0,rnd()*TAU,-3,0,0);
 E(0,TILE.rays,x,1,z,0,0,0,.34,1.5,4.6,C.w,C.c,.88,0,0,0,rnd()*TAU,-2.5,0,0);
 for(let i=0,n=N(16);i<n;i++){const a=i/n*TAU;
  E(0,TILE.shard,x+Math.cos(a)*.7,R(.4,1.3),z+Math.sin(a)*.7,Math.cos(a)*R(.6,1.6),R(1.6,3.2),Math.sin(a)*R(.6,1.6),R(.5,.85),.38,.05,i%2?C.a:C.b,C.w,1,0,4,1.2,a,-6,0,0)}
 burst(x,.9,z,C.a,18);sparks(x,.95,z,C.w,14,9,6,.07);flash(x,z,C.a,1.9)}
/* クロノア：巻き戻し到着(時計の輪＋回復の光) */
function chrArrFx(u,m){const C=CHC(u.team),x=u.x,z=u.z;
 ring(x,z,.2,2.6,.48,C.b,.95);ring(x,z,.14,1.8,.62,C.a,.7,.11);ring(x,z,.35,3.4,.4,C.w,.5,.12);
 E(0,TILE.flare,x,1,z,0,0,0,.24,1.8,4.4,C.w,C.b,1,0,0,0,rnd()*TAU,3,0,0);
 E(0,TILE.glow,x,.9,z,0,0,0,.42,1.9,4.8,C.b,C.a,.75,0,0,0,0,0,0,0);
 for(let i=0,n=N(14);i<n;i++){const a=i/n*TAU;
  E(0,TILE.shard,x+Math.cos(a)*.65,R(.35,1.2),z+Math.sin(a)*.65,Math.cos(a)*R(1.4,2.6),R(1.2,2.6),Math.sin(a)*R(1.4,2.6),R(.5,.8),.36,.05,i%2?C.b:C.a,C.w,1,0,5,1.2,a,6,0,0)}
 for(let i=0,n=N(6);i<n;i++)E(0,TILE.cross,x+R(-.55,.55),R(.5,1.3),z+R(-.55,.55),R(-.4,.4),R(1.4,2.4),R(-.4,.4),R(.55,.85),.3,.08,C.w,0x6dff7a,.95,0,-1.4,1,0,0,0,0);
 burst(x,.9,z,C.b,16);sparks(x,.95,z,C.w,14,9,6,.07);flash(x,z,C.b,2)}
/* ヴェネラ：毒ダート。暗い芯＋毒の光＋滴るしずく＋泡 */
function venFx(b,dt,L){const C=VNC(!!(b.o&&b.o.team)),x=b.x,z=b.z,y=b.m.position.y,sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp;
 EP(0,TILE.glow,x,y,z,0,0,0,L,1.7,1.7,b.tc,b.tc,.15,.15);
 EP(1,TILE.glow,x,y,z,0,0,0,L,1.05,1.05,C.d,C.d,.5,.5);
 EP(0,TILE.glow,x,y,z,0,0,0,L,1.25,1.25,C.a,C.a,.62,.62);
 EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.42,.3,C.b,C.a,.9,.9,0,0,0,0,.11,0);
 EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.2,.14,C.w,C.b,.95,.95,0,0,0,0,.16,0);
 EP(0,TILE.shard,x+dx*.22,y,z+dz*.22,0,0,0,L,.62,.62,C.w,C.b,1,1,0,0,lt*10,0,0,0);
 EP(0,TILE.flare,x,y,z,0,0,0,L,.62,.62,C.w,C.a,.95,.95,0,0,lt*6,0,0,0);
 for(let i=0;i<3;i++){const a=lt*7+i*TAU/3;   /* 毒の泡がダートの周りを回る */
  EP(0,TILE.ring,x+Math.cos(a)*.4,y+Math.sin(a*1.4)*.2,z+Math.sin(a)*.4,0,0,0,L,.3,.3,i?C.b:C.w,C.a,.85,.85,0,0,a,0,0,0)}
 if(b.ta>.03){b.ta=0;
  if(rnd()<.5)E(1,TILE.blot,x-dx*.4,.045,z-dz*.4,0,0,0,R(.5,.85),.55,.95,C.a,C.d,.34,0,0,0,rnd()*TAU,0,0,2);   /* 滴った毒のしみ */
  E(0,TILE.dot,x-dx*.3+R(-.16,.16),y-.15,z-dz*.3+R(-.16,.16),R(-.4,.4),-1.8,R(-.4,.4),R(.35,.55),.17,.05,C.b,C.a,.95,0,7,.4,0,0,0,0);
  E(0,TILE.glow,x-dx*.55,y+R(-.2,.2),z-dz*.55,R(-.3,.3),R(.1,.6),R(-.3,.3),R(.3,.5),.5,.06,C.a,C.c,.55,0,0,1.6,0,0,0,0);
  if(rnd()<.55)spk(x-dx*R(.3,.9),y+R(-.3,.4),z-dz*R(.3,.9),R(.18,.34),rnd()<.4?C.w:C.b,R(.3,.5),-b.vx*.04,R(.2,.8),-b.vz*.04);
  if(rnd()<.4)E(1,TILE.smoke,x-dx*.5,y,z-dz*.5,R(-.2,.2),R(.2,.6),R(-.2,.2),R(.45,.7),.42,1.05,C.a,C.d,.3,0,-.4,1.5,rnd()*TAU,1,0,0)}}
function venPop(x,z,en,k){k=k||1;const C=VNC(en);
 E(0,TILE.flare,x,.95,z,0,0,0,.16,.9*k,2*k,C.w,C.a,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,.9,z,0,0,0,.3,1*k,2.6*k,C.a,C.c,.7,0,0,0,0,0,0,0);
 ring(x,z,.15,1.35*k,.32,C.a,.85);ring(x,z,.1,.9*k,.42,C.b,.6,.11);
 burst(x,.95,z,C.a,9*k);sparks(x,.95,z,C.b,8,7,5,.07);
 for(let i=0,n=N(7);i<n;i++){const a=rnd()*TAU,s=R(1,3.4)*k;E(0,TILE.dot,x,.9,z,Math.cos(a)*s,R(1.5,3.6),Math.sin(a)*s,R(.4,.65),.16,.05,C.b,C.a,.95,0,9,1,0,0,0,0)}
 for(let i=0,n=N(3);i<n;i++)spk(x+R(-.4,.4),R(.7,1.4),z+R(-.4,.4),R(.24,.42)*k,rnd()<.4?C.w:C.b,R(.3,.5),R(-2,2),R(.5,2),R(-2,2));
 E(1,TILE.blot,x,.045,z,0,0,0,.8,1.1*k,1.7*k,C.a,C.d,.42,0,0,0,rnd()*TAU,0,0,2);   /* 毒のしぶき跡 */
 for(let i=0,n=N(3);i<n;i++)E(0,TILE.ring,x+R(-.35,.35),R(.6,1.1),z+R(-.35,.35),R(-.5,.5),R(.8,1.6),R(-.5,.5),R(.35,.55),.22,.55,C.b,C.a,.8,0,-1,1,rnd()*TAU,2,0,0);   /* はじける泡 */
 smoke(x,.8,z,C.d,3,.7,.7,1.2,.4);flash(x,z,C.a,.65*k)}
/* ヴェネラ：毒が重なる瞬間。泡の輪＋スタック数ぶんの光 */
function psnHit(e,o,n){const C=VNC(o.team),x=e.x,z=e.z;
 hueU(o,()=>{ring(x,z,.2,.95+.14*n,.36,C.a,.9);ring(x,z,.12,.65+.1*n,.46,C.b,.65,.11);
  E(0,TILE.cross,x,1.25,z,0,0,0,.4,.7+.12*n,.2,C.w,C.a,.95,0,0,0,rnd()*TAU,2,0,0);
  E(0,TILE.glow,x,.95,z,0,0,0,.3,1.1+.2*n,2.2+.3*n,C.a,C.c,.65,0,0,0,0,0,0,0);
  for(let i=0;i<N(5+n*2);i++){const a=rnd()*TAU;E(0,TILE.dot,x+Math.cos(a)*.4,.5,z+Math.sin(a)*.4,Math.cos(a)*R(.4,1.2),R(1.4,2.8),Math.sin(a)*R(.4,1.2),R(.45,.75),R(.12,.22),.04,C.b,C.a,.95,0,-1.5,1.2,0,0,0,0)}
  for(let i=0;i<N(2+n);i++)E(0,TILE.ring,x+R(-.4,.4),R(.7,1.3),z+R(-.4,.4),R(-.4,.4),R(1,2),R(-.4,.4),R(.35,.55),.2,.5,C.b,C.a,.85,0,-1.2,1,rnd()*TAU,2.5,0,0);   /* 重なるほど泡が増える */
  burst(x,.95,z,C.a,5+n);flash(x,z,C.a,.55+.1*n)})}
/* ヴェネラ：毒が溜まった敵。回る毒の玉(数=スタック)＋足元の輪＋泡 */
function psnTick(e,dt){const o=e.psnO,C=VNC(o?o.team:e.team?0:1),n=e.psn,x=e.x,z=e.z,L=dt*1.7;
 const warn=e.psnT<1?(Math.sin(lt*20)>0?1:.35):1;
 const go=()=>{EP(0,TILE.ring,x,.09,z,0,0,0,L,1.55,1.55,C.a,C.a,.55*warn,.55*warn,0,0,0,0,0,2);
  EP(1,TILE.blot,x,.05,z,0,0,0,L,1.7,1.7,C.d,C.d,.34*warn,.34*warn,0,0,0,0,0,2);
  for(let i=0;i<n;i++){const a=lt*2.6+i/n*TAU,px=x+Math.cos(a)*.64,pz=z+Math.sin(a)*.64,py=1.02+Math.sin(lt*5+i*2.1)*.16;
   EP(1,TILE.glow,px,py,pz,0,0,0,L,.46,.46,C.d,C.d,.55*warn,.55*warn);
   EP(0,TILE.glow,px,py,pz,0,0,0,L,.4,.4,C.a,C.a,.95*warn,.95*warn);
   EP(0,TILE.flare,px,py,pz,0,0,0,L,.3,.3,C.w,C.b,.9*warn,.9*warn,0,0,lt*4+i,0,0,0)}
  if(rnd()<dt*(9+7*n)){const a=rnd()*TAU;E(0,TILE.dot,x+Math.cos(a)*R(.1,.5),.35,z+Math.sin(a)*R(.1,.5),R(-.25,.25),R(1,2),R(-.25,.25),R(.5,.85),R(.11,.2),.04,C.b,C.a,.9*warn,0,-2,1.1,0,0,0,0)}
  if(rnd()<dt*5)E(1,TILE.smoke,x+R(-.3,.3),.8,z+R(-.3,.3),R(-.2,.2),R(.5,1),R(-.2,.2),R(.6,.95),.5,1.25,C.a,C.d,.3*warn,0,-.5,1.4,rnd()*TAU,1,0,0);
  if(rnd()<dt*(6+4*n))E(0,TILE.ring,x+R(-.45,.45),R(.4,.8),z+R(-.45,.45),0,R(.9,1.7),0,R(.5,.8),.18,.48,C.b,C.a,.75*warn,0,-1.6,1,0,0,0,0);   /* 沸き立つ泡 */
  if(rnd()<dt*4)spk(x+R(-.55,.55),R(.6,1.5),z+R(-.55,.55),R(.2,.36),rnd()<.4?C.w:C.b,R(.3,.5),0,R(.4,1),0)};
 if(o)hueU(o,go);else go()}
function psnEnd(e){const o=e.psnO,go=()=>{const C=VNC(o?o.team:0);smoke(e.x,.8,e.z,C.d,4,.8,.8,1.1,.42);ring(e.x,e.z,.3,1.1,.4,C.a,.5)};if(o)hueU(o,go);else go()}   /* 毒は通常攻撃由来なのでスキンの色 */
/* ヴェネラ：起爆の合図と、毒の爆発(スタックが多いほど大きい) */
function detCast(u){const C=VNC(u.team),x=u.x,z=u.z;
 ring(x,z,.3,3.2,.45,C.a,.9);ring(x,z,.2,2.2,.58,C.b,.65,.11);ring(x,z,.5,4.2,.36,C.w,.45,.12);
 E(0,TILE.flare,x,1,z,0,0,0,.22,1.6,3.6,C.w,C.a,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.rays,x,1,z,0,0,0,.34,1.4,4.4,C.w,C.b,.9,0,0,0,rnd()*TAU,2.5,0,0);
 for(let i=0,n=N(18);i<n;i++){const a=rnd()*TAU;E(0,TILE.dot,x+Math.cos(a)*.6,.4,z+Math.sin(a)*.6,Math.cos(a)*R(.6,1.8),R(2,4.2),Math.sin(a)*R(.6,1.8),R(.55,.9),R(.13,.24),.04,C.b,C.a,.95,0,-1,1.1,0,0,0,0)}
 burst(x,.9,z,C.a,18);sparks(x,.95,z,C.w,14,9,6,.07);flash(x,z,C.a,2)}
function psnBoom(e,o,n){poisonBurst(e.x,e.z,1+n*.2,nc6Foe(o));const C=VNC(o.team),x=e.x,z=e.z,k=.75+n*.22;
 E(0,TILE.flare,x,1,z,0,0,0,.22,1.6*k,4.2*k,C.w,C.a,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,.95,z,0,0,0,.4,1.8*k,4.6*k,C.a,C.c,.8,0,0,0,0,0,0,0);
 E(0,TILE.glow,x,.7,z,0,0,0,.55,2.6*k,5.2*k,C.b,C.a,.4,0,0,0,0,0,0,0);
 E(0,TILE.rays,x,1,z,0,0,0,.32,1.5*k,5*k,C.w,C.b,.92,0,0,0,rnd()*TAU,3,0,0);
 E(0,TILE.cross,x,1.35,z,0,0,0,.5,1.5*k,.35,C.w,C.a,.95,0,0,0,rnd()*TAU,2,0,0);
 ring(x,z,.3,2.5*k,.42,C.a,.95);ring(x,z,.2,1.8*k,.55,C.b,.75,.11);ring(x,z,.5,3.3*k,.36,C.w,.55,.12);
 burst(x,1,z,C.a,16+n*6);sparks(x,1,z,C.w,14+n*5,10,7,.08);
 for(let i=0;i<N(9+n*3);i++){const a=rnd()*TAU,s=R(1.5,5)*k;E(0,TILE.dot,x,.8,z,Math.cos(a)*s,R(2,5),Math.sin(a)*s,R(.5,.85),R(.14,.26),.05,C.b,C.a,.95,0,10,1,0,0,0,0)}
 for(let i=0;i<N(5);i++)spk(x+R(-.7,.7),R(.7,1.8),z+R(-.7,.7),R(.34,.58)*k,rnd()<.4?C.w:C.b,R(.4,.65),R(-2.5,2.5),R(1,3.4),R(-2.5,2.5));
 for(let i=0,n2=N(4+n);i<n2;i++)E(0,TILE.ring,x+R(-.7,.7),R(.5,1.4),z+R(-.7,.7),R(-1,1),R(1.2,2.6),R(-1,1),R(.45,.75),.3,.8,C.b,C.a,.85,0,-1,1,rnd()*TAU,3,0,0);   /* 起爆で泡が一斉にはじける */
 E(1,TILE.blot,x,.045,z,0,0,0,1.1,1.8*k,2.8*k,C.a,C.d,.45,0,0,0,rnd()*TAU,0,0,2);
 smoke(x,.8,z,C.d,6,1.1,1.1,2,.45);debris(x,z,6,C.d);scorch(x,z,1.15*k,C.d,3.5,.5);flash(x,z,C.a,1.7+.35*n)}
/* アンカー：フック。金属の芯＋光の尾＋後ろに繰り出されるワイヤー */
function wireFx(b,dt,L){const C=WRC(!!(b.o&&b.o.team)),x=b.x,z=b.z,y=b.m.position.y,sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp;
 EP(0,TILE.glow,x,y,z,0,0,0,L,1.8,1.8,b.tc,b.tc,.15,.15);
 EP(1,TILE.glow,x,y,z,0,0,0,L,1.1,1.1,C.d,C.d,.5,.5);
 EP(0,TILE.glow,x,y,z,0,0,0,L,1.35,1.35,C.a,C.a,.6,.6);
 EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.46,.34,C.a,C.c,.9,.9,0,0,0,0,.1,0);
 EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.2,.15,C.w,C.b,.95,.95,0,0,0,0,.15,0);
 EP(0,TILE.shard,x+dx*.24,y,z+dz*.24,0,0,0,L,.78,.78,C.w,C.a,1,1,0,0,lt*13,0,0,0);
 EP(0,TILE.flare,x,y,z,0,0,0,L,.7,.7,C.w,C.a,.95,.95,0,0,lt*7,0,0,0);
 EP(0,TILE.cross,x+dx*.3,y,z+dz*.3,0,0,0,L,.5,.5,C.w,C.b,.9,.9,0,0,lt*5,0,0,0);   /* 光の鎖の先端の十字 */
 if(b.o){const d=Math.hypot(x-b.o.x,z-b.o.z),seg=Math.min(9,Math.max(2,Math.round(d*1.2)));
  for(let i=1;i<seg;i++){const t=i/seg,px=x+(b.o.x-x)*t,pz=z+(b.o.z-z)*t,py=y-Math.sin(PI*t)*.16;
   EP(0,TILE.dot,px,py,pz,0,0,0,L,.17,.17,C.a,C.a,.75,.75);
   EP(0,TILE.glow,px,py,pz,0,0,0,L,.4,.4,C.a,C.a,.3,.3);
   EP(0,TILE.ring,px,py,pz,0,0,0,L,.34,.34,i%2?C.b:C.c,i%2?C.a:C.b,.8,.8,0,0,lt*6+(i%2?PI/2:0),0,0,0)}}   /* 繰り出される鎖の輪(交互にねじれる) */
 if(b.ta>.03){b.ta=0;sparks(x,y,z,C.w,2,4,3,.05);
  if(rnd()<.6)spk(x-dx*R(.3,.9),y+R(-.3,.4),z-dz*R(.3,.9),R(.18,.34),rnd()<.4?C.w:C.b,R(.3,.5),-b.vx*.04,R(.2,.8),-b.vz*.04);
  E(0,TILE.glow,x-dx*.5,y+R(-.2,.2),z-dz*.5,R(-.3,.3),R(.1,.6),R(-.3,.3),R(.28,.45),.5,.06,C.a,C.c,.5,0,0,1.8,0,0,0,0)}}
function wirePop(x,z,en,k){k=k||1;const C=WRC(en);
 E(0,TILE.flare,x,.95,z,0,0,0,.16,.95*k,2.1*k,C.w,C.a,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,.9,z,0,0,0,.3,1.05*k,2.7*k,C.a,C.c,.68,0,0,0,0,0,0,0);
 ring(x,z,.15,1.4*k,.32,C.a,.85);ring(x,z,.1,.95*k,.42,C.b,.6,.11);
 sparks(x,.95,z,C.w,12,9,6,.06);burst(x,.95,z,C.a,8*k);
 for(let i=0,n=N(6);i<n;i++){const a=rnd()*TAU,s=R(2,6)*k;E(0,TILE.shard,x,.95,z,Math.cos(a)*s,R(1,4),Math.sin(a)*s,R(.35,.6),.24*k,.05,C.w,C.a,.95,0,11,1.2,rnd()*TAU,R(-8,8),0,0)}
 flash(x,z,C.a,.7*k)}
function hookLatchFx(o,e,sup){const C=WRC(o.team),x=e.x,z=e.z;
 const go=()=>{ring(x,z,.2,1.7,.38,C.a,.95);ring(x,z,.12,1.15,.5,C.b,.7,.11);
  E(0,TILE.rays,x,1,z,0,0,0,.26,1.1,3.4,C.w,C.a,.9,0,0,0,rnd()*TAU,3,0,0);
  E(0,TILE.glow,x,.95,z,0,0,0,.32,1.3,3,C.a,C.c,.7,0,0,0,0,0,0,0);
  for(let i=0,n=N(5);i<n;i++){const a=i/5*TAU;E(0,TILE.ring,x+Math.cos(a)*.35,1,z+Math.sin(a)*.35,Math.cos(a)*R(1.2,2.4),R(.8,2),Math.sin(a)*R(1.2,2.4),R(.4,.6),.3,.1,i%2?C.b:C.c,C.a,.92,0,5,1.2,a,6,0,0)}   /* 食い込んだ鎖の輪がはじける */
  burst(x,.95,z,C.a,12);sparks(x,.95,z,C.w,12,9,6,.06);
  for(let i=0;i<N(4);i++)spk(x+R(-.5,.5),R(.7,1.5),z+R(-.5,.5),R(.3,.5),rnd()<.4?C.w:C.b,R(.35,.55),R(-2,2),R(1,3),R(-2,2));
  flash(x,z,C.a,1)};
 if(sup)go();else hueU(o,go)}
/* アンカー：引っ張り中のワイヤー。張り切った直線＋巻き上げの光＋引きずりの砂煙 */
function pullTick(u,e,dt,sup){const C=WRC(u.team),dx=e.x-u.x,dz=e.z-u.z,d=Math.hypot(dx,dz)||1,L=dt*1.7;
 const go=()=>{const seg=Math.min(16,Math.max(5,Math.round(d*1.8)));
  for(let i=0;i<=seg;i++){const t=i/seg,x=u.x+dx*t,z=u.z+dz*t,y=.95-Math.sin(PI*t)*.05;
   EP(0,TILE.glow,x,y,z,0,0,0,L,.62,.62,C.a,C.a,.5,.5);
   EP(0,TILE.dot,x,y,z,0,0,0,L,.24,.24,C.w,C.w,.97,.97);
   if(i%2===0)EP(0,TILE.ring,x,y,z,0,0,0,L,.42,.42,i%4?C.b:C.c,C.a,.85,.85,0,0,lt*9+i,0,0,0)}   /* 張り切った鎖の輪 */
  const pt=1-(lt*2.6)%1,pxx=u.x+dx*pt,pzz=u.z+dz*pt;   /* 巻き上げの光が自分の方へ走る */
  EP(0,TILE.flare,pxx,.95,pzz,0,0,0,L,.62,.62,C.w,C.a,.97,.97,0,0,lt*8,0,0,0);
  EP(0,TILE.ring,e.x,.09,e.z,0,0,0,L,1.5,1.5,C.a,C.a,.85,.85,0,0,0,0,0,2);
  EP(0,TILE.ring,u.x,.09,u.z,0,0,0,L,1.05,1.05,C.b,C.b,.55,.55,0,0,0,0,0,2);
  if(rnd()<dt*26){const a=Math.atan2(dz,dx);   /* 引きずられる足元の砂煙 */
   E(1,TILE.smoke,e.x+R(-.3,.3),.22,e.z+R(-.3,.3),Math.cos(a)*R(.6,1.4),R(.3,.9),Math.sin(a)*R(.6,1.4),R(.4,.7),.5,1.15,0xcbb28a,0x8a7452,.42,0,-.4,1.5,rnd()*TAU,1,0,0)}
  if(rnd()<dt*16)spk(u.x+dx*rnd(),R(.7,1.2),u.z+dz*rnd(),R(.2,.36),rnd()<.4?C.w:C.b,R(.3,.5),0,R(.4,1),0)};
 if(sup)go();else hueU(u,go)}
/* アンカー：叩きつけ。衝撃波＋砂煙＋破片 */
function slamFx(o,e){const C=WRC(o.team),x=e.x,z=e.z;
 ring(x,z,.25,3,.45,C.a,.95);ring(x,z,.15,2.1,.6,C.b,.7,.11);ring(x,z,.4,3.9,.38,C.w,.5,.12);
 E(0,TILE.flare,x,.7,z,0,0,0,.22,1.7,4.2,C.w,C.a,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,.55,z,0,0,0,.4,2,5,C.a,C.c,.75,0,0,0,0,0,0,0);
 E(0,TILE.rays,x,.8,z,0,0,0,.3,1.5,4.8,C.w,C.b,.9,0,0,0,rnd()*TAU,3,0,0);
 E(1,TILE.crack,x,.05,z,0,0,0,.85,2.6,3.6,C.d,C.d,.75,0,0,0,rnd()*TAU,0,0,2);   /* 叩きつけの地割れ */
 for(let i=0,n=N(5);i<n;i++){const a=i/5*TAU;E(0,TILE.ring,x+Math.cos(a)*.6,.8,z+Math.sin(a)*.6,Math.cos(a)*R(1.6,3),R(1,2.4),Math.sin(a)*R(1.6,3),R(.4,.65),.34,.12,C.b,C.a,.9,0,6,1.2,a,6,0,0)}   /* はじける鎖の輪 */
 smoke(x,.35,z,0xcbb28a,7,1.15,.85,2.2,.5);debris(x,z,7,C.d);scorch(x,z,1.05,C.d,3,.45);
 burst(x,.6,z,C.a,16);sparks(x,.7,z,C.w,14,10,6,.07);
 for(let i=0;i<N(5);i++)spk(x+R(-.6,.6),R(.5,1.4),z+R(-.6,.6),R(.32,.55),rnd()<.4?C.w:C.b,R(.4,.65),R(-2.5,2.5),R(1,3.4),R(-2.5,2.5));
 flash(x,z,C.a,1.8)}


/* ---------- 新キャラ5体(id33〜37) ---------- */
/* 弾の色: a=本体 b=差し色 w=明るい色(白ではなくキャラカラーの薄い色) d=濃い色。敵は全員赤系で、形で見分ける */
const SWC=en=>en?{a:0xff2a1a,b:0xff8a2a,w:0xffb08a,d:0x4a0a14}:{a:0xa64dff,b:0x2ec8ff,w:0xd9b8ff,d:0x2a0a5e};
const PRC=en=>en?{a:0xff3a26,b:0xff7a1a,w:0xffa88a,d:0x4a1008}:{a:0x18b8ff,b:0x6a5cff,w:0xa8ecff,d:0x0a2a6e};
function nc5Fx(b,dt,L,C,shape){const x=b.x,z=b.z,y=b.m.position.y,sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,nx=-dz,nz=dx,pu=1+.12*Math.sin(lt*16+(b.ph||(b.ph=rnd()*TAU)));
 EP(0,TILE.glow,x,.06,z,0,0,0,L,1.5,1.5,C.a,C.a,.16,.16,0,0,0,0,0,0,0,2);                              /* 地面の色付き光 */
 EP(0,TILE.glow,x,y,z,0,0,0,L,2*pu,2*pu,C.a,C.a,.3,.3);                                                /* 外側のにじみ(キャラカラー) */
 EP(1,TILE.glow,x,y,z,0,0,0,L,1.15,1.15,C.d,C.d,.55,.55);                                              /* 濃い下地で色を締める */
 EP(0,TILE.glow,x,y,z,0,0,0,L,1.35*pu,1.35*pu,C.a,C.b,.85,.85);                                        /* 本体(キャラカラー) */
 EP(0,TILE.glow,x+dx*.12,y+.05,z+dz*.12,0,0,0,L,.62,.62,C.w,C.w,.9,.9);                                 /* 小さな明るい芯(色付き) */
 EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.55,.4,C.a,C.b,.95,.95,0,0,0,0,.13,0);                             /* 尾:太い色帯 */
 EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.26,.18,C.b,C.w,.95,.95,0,0,0,0,.2,0);                             /* 尾:差し色の筋 */
 for(const sd of[-1,1]){const a2=lt*9*sd+(b.ph||0);                                                      /* 周りを回る小さな衛星 */
  EP(0,TILE.dot,x+Math.cos(a2)*.42,y+Math.sin(a2*1.3)*.22,z+Math.sin(a2)*.42,0,0,0,L,.3,.3,sd<0?C.b:C.a,sd<0?C.b:C.a,.95,.95)}
 if(shape=='swap'){const flap=Math.sin(lt*11+(b.ph||0))*.35;   /* 羽根:既存の三日月羽根に、小さい羽根を重ねて羽ばたかせる(上乗せ) */
  for(const sd of[-1,1]){EP(0,TILE.cres,x+nx*.34*sd,y,z+nz*.34*sd,0,0,0,L,.72,.72,sd<0?C.a:C.b,sd<0?C.b:C.a,1,1,0,0,lt*7*sd,0,0,0);
   EP(0,TILE.cres,x-dx*.22+nx*.46*sd,y+.1+flap*.16*sd,z-dz*.22+nz*.46*sd,0,0,0,L,.5,.5,sd<0?C.b:C.w,sd<0?C.a:C.b,.92,.92,0,0,lt*7*sd+flap*sd,0,0,0);
   EP(0,TILE.cres,x-dx*.44+nx*.34*sd,y-.06-flap*.1*sd,z-dz*.44+nz*.34*sd,0,0,0,L,.34,.34,C.w,sd<0?C.a:C.b,.85,.85,0,0,lt*7*sd-flap*sd,0,0,0)}}
 else if(shape=='portal'){EP(0,TILE.ring,x+dx*.15,y,z+dz*.15,0,0,0,L,.95,.95,C.b,C.a,1,1,0,0,lt*9,0,0,0);
  EP(0,TILE.ring,x+dx*.15,y,z+dz*.15,0,0,0,L,.6,.6,C.w,C.b,.9,.9,0,0,-lt*13,0,0,0);
  EP(0,TILE.hex,x+dx*.1,y,z+dz*.1,0,0,0,L,1.24,1.24,C.a,C.b,.55,.55,0,0,-lt*4.5,0,0,0);   /* 裂け目の六角枠 */
  for(let i=0;i<3;i++){const a=lt*10+i*TAU/3,rr=.5-.16*((lt*1.6+i/3)%1);   /* 渦に吸い込まれる光 */
   EP(0,TILE.dot,x+dx*.15+Math.cos(a)*rr,y+Math.sin(a*1.3)*.24,z+dz*.15+Math.sin(a)*rr,0,0,0,L,.2,.2,i?C.b:C.w,C.a,.95,.95)}}
 else if(shape=='tri'){EP(0,TILE.shard,x+dx*.18,y+.08,z+dz*.18,0,0,0,L,.9,.9,C.a,C.w,1,1,0,0,lt*10,0,0,0)}
 else{EP(0,TILE.ring,x+dx*.12,y,z+dz*.12,0,0,0,L,.75,.75,C.b,C.a,1,1,0,0,lt*9,0,0,0)}
 EP(0,TILE.flare,x,y,z,0,0,0,L,.55,.55,C.w,C.a,.8,.8,0,0,lt*7,0,0,0);
 if(b.ta>.025){b.ta=0;                                                                                  /* 残像と粒子(色付き) */
  E(0,TILE.glow,x-dx*.45,y+R(-.15,.15),z-dz*.45,0,R(.1,.5),0,R(.28,.42),.85,.06,C.a,C.b,.55,0,0,1.8,0,0,0,0);
  if(rnd()<.8)spk(x-dx*R(.3,1),y+R(-.35,.45),z-dz*R(.3,1),R(.2,.38),rnd()<.5?C.a:C.b,R(.3,.55),-b.vx*.05,R(.2,.9),-b.vz*.05);
  if(rnd()<.45)E(0,TILE.dot,x-dx*R(.2,.8)+nx*R(-.3,.3),y+R(-.3,.3),z-dz*R(.2,.8)+nz*R(-.3,.3),-b.vx*.04,R(.2,.8),-b.vz*.04,R(.3,.5),.14,.03,C.w,C.a,.95,0,0,1,0,0,0,0)}}
function nc5Pop(x,z,C,k){k=k||1;
 E(0,TILE.flare,x,.95,z,0,0,0,.16,1.1*k,2.4*k,C.w,C.a,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,.9,z,0,0,0,.3,1.25*k,3*k,C.a,C.b,.75,0,0,0,0,0,0,0);
 E(0,TILE.rays,x,.95,z,0,0,0,.26,1.2*k,3.4*k,C.a,C.b,.9,0,0,0,rnd()*TAU,3,0,0);
 ring(x,z,.15,1.6*k,.34,C.a,.9);ring(x,z,.1,1.05*k,.46,C.b,.65,.11);
 burst(x,.95,z,C.a,10*k);sparks(x,.95,z,C.b,10,8,5,.06);
 for(let i=0,n=N(6);i<n;i++)spk(x+R(-.45,.45),R(.6,1.5),z+R(-.45,.45),R(.26,.46)*k,i%2?C.a:C.b,R(.3,.55),R(-2.4,2.4),R(.5,2.4),R(-2.4,2.4));
 flash(x,z,C.a,.85*k)}
function swpMarkFx(e,o){const C=SWC(o.team);hueU(o,()=>{ring(e.x,e.z,.2,1.5,.38,C.a,.95);ring(e.x,e.z,.12,1,.5,C.b,.7,.11);
 for(let i=0,n=N(7);i<n;i++){const a=i/7*TAU;E(0,TILE.cres,e.x+Math.cos(a)*.45,R(.7,1.3),e.z+Math.sin(a)*.45,Math.cos(a)*R(.8,1.8),R(.8,2),Math.sin(a)*R(.8,1.8),R(.45,.7),.46,.08,i%2?C.a:C.b,i%2?C.b:C.w,.95,0,3,1,a,R(-5,5),0,0)}   /* 印と一緒に羽根が舞う */
 E(0,TILE.rays,e.x,1,e.z,0,0,0,.28,1.2,3.6,C.w,C.a,.9,0,0,0,rnd()*TAU,3,0,0);burst(e.x,.95,e.z,C.a,12);flash(e.x,e.z,C.a,1)})}
function swpTickFx(e,o,dt){hueU(o,()=>swpTickFx0(e,o,dt))}   /* 印は通常攻撃由来(交換=必殺技の swpFx は元の色) */
function swpTickFx0(e,o,dt){const C=SWC(o.team),x=e.x,z=e.z,L=dt*1.7,warn=e.swpT<1?(Math.sin(lt*20)>0?1:.3):1;
 EP(0,TILE.ring,x,.09,z,0,0,0,L,1.6,1.6,C.a,C.a,.8*warn,.8*warn,0,0,0,0,0,2);
 for(let i=0;i<2;i++){const a=lt*4+i*PI,fl=Math.sin(lt*9+i*PI)*.3;EP(0,TILE.cres,x+Math.cos(a)*.62,1.05,z+Math.sin(a)*.62,0,0,0,L,.55,.55,i?C.b:C.a,C.w,warn,warn,0,0,a*2,0,0,0);
  EP(0,TILE.cres,x+Math.cos(a)*.8,1.22+fl*.14,z+Math.sin(a)*.8,0,0,0,L,.36,.36,C.w,i?C.a:C.b,.88*warn,.88*warn,0,0,a*2+fl,0,0,0)}   /* 小さい羽根が羽ばたいて印を示す */
 if(rnd()<dt*8)spk(x+R(-.5,.5),R(.5,1.4),z+R(-.5,.5),R(.18,.32),rnd()<.4?C.w:C.b,R(.3,.5),0,R(.3,.8),0)}
function swpFx(u,e){const C=SWC(u.team);
 for(const q of[u,e]){ring(q.x,q.z,.25,2.6,.45,C.a,.95);ring(q.x,q.z,.15,1.8,.6,C.b,.7,.11);
  E(0,TILE.flare,q.x,1,q.z,0,0,0,.24,1.7,4.2,C.w,C.a,1,0,0,0,rnd()*TAU,3,0,0);
  E(0,TILE.rays,q.x,1,q.z,0,0,0,.34,1.5,4.8,C.w,C.b,.9,0,0,0,rnd()*TAU,-3,0,0);
  burst(q.x,.95,q.z,C.a,22);sparks(q.x,.95,q.z,C.b,16,9,6,.07);for(let i=0,n=N(8);i<n;i++){const a=i/8*TAU;E(0,TILE.cres,q.x+Math.cos(a)*.5,R(.6,1.4),q.z+Math.sin(a)*.5,Math.cos(a)*R(1,2.4),R(1,2.6),Math.sin(a)*R(1,2.4),R(.45,.7),.5,.08,i%2?C.a:C.b,i%2?C.b:C.a,.95,0,4,1,a,5,0,0)}flash(q.x,q.z,C.a,1.8)}
 const seg=14;for(let i=1;i<seg;i++){const t=i/seg;E(0,TILE.dot,u.x+(e.x-u.x)*t,.9+Math.sin(PI*t)*.7,u.z+(e.z-u.z)*t,0,0,0,.4,.22,.06,i%2?C.a:C.b,C.w,.95,0,0,1,0,0,0,0);
  if(i%3===0)E(0,TILE.cres,u.x+(e.x-u.x)*t,.95+Math.sin(PI*t)*.7,u.z+(e.z-u.z)*t,R(-.4,.4),R(.2,.8),R(-.4,.4),R(.45,.7),.42,.08,i%2?C.b:C.a,C.w,.92,0,2,1,rnd()*TAU,R(-5,5),0,0)}}   /* 入れ替わりの軌跡に羽根が残る */
function prtOpenFx(u,p){const C=PRC(u.team);
 for(const q of[u,p]){ring(q.x,q.z,.2,2.4,.5,C.a,.95);ring(q.x,q.z,.12,1.6,.62,C.b,.7,.11);
  E(0,TILE.flare,q.x,1,q.z,0,0,0,.26,1.6,4,C.w,C.a,1,0,0,0,rnd()*TAU,2.5,0,0);
  burst(q.x,.8,q.z,C.a,20);sparks(q.x,.9,q.z,C.b,14,8,5,.06);for(let i=0,n=N(10);i<n;i++){const a=i/10*TAU;E(0,TILE.dot,q.x+Math.cos(a)*.8,R(.4,1.3),q.z+Math.sin(a)*.8,Math.cos(a)*R(.6,1.8),R(.8,2.2),Math.sin(a)*R(.6,1.8),R(.5,.8),.22,.04,i%2?C.a:C.b,i%2?C.b:C.a,.95,0,2,1,0,0,0,0)}flash(q.x,q.z,C.a,1.5)}}
function prtTickFx(q,dt){const C=PRC(q.o.team),L=dt*1.7,warn=q.t<1.2?(Math.sin(lt*16)>0?1:.35):1;
 for(const p of[{x:q.ax,z:q.az},{x:q.bx,z:q.bz}]){
  EP(1,TILE.blot,p.x,.045,p.z,0,0,0,L,2.2,2.2,C.d,C.d,.4*warn,.4*warn,0,0,0,0,0,2);
  EP(0,TILE.ring,p.x,.09,p.z,0,0,0,L,2.2,2.2,C.a,C.a,.85*warn,.85*warn,0,0,0,0,0,2);
  EP(0,TILE.ring,p.x,.1,p.z,0,0,0,L,1.5,1.5,C.b,C.b,.7*warn,.7*warn,0,0,0,0,0,2);
  for(let i=0;i<10;i++){const a=lt*2.4+i/10*TAU;EP(0,TILE.dot,p.x+Math.cos(a)*.95,.5+Math.sin(a*2)*.25,p.z+Math.sin(a)*.95,0,0,0,L,.24,.24,i%2?C.b:C.w,i%2?C.b:C.w,.95*warn,.95*warn)}
  EP(0,TILE.glow,p.x,.75,p.z,0,0,0,L,1.25,1.25,C.a,C.a,.32*warn,.32*warn);
  EP(0,TILE.flare,p.x,.85,p.z,0,0,0,L,.6,.6,C.w,C.b,.6*warn,.6*warn,0,0,lt*3,0,0,0);
  for(let i=0;i<3;i++){const hy=.32+i*.42,hs=1.55-i*.28;   /* 立ち上がるポータルの輪の柱 */
   EP(0,TILE.ring,p.x,hy,p.z,0,0,0,L,hs,hs,i%2?C.b:C.a,i%2?C.a:C.w,(.5-i*.1)*warn,(.5-i*.1)*warn,0,0,lt*(3+i)+i,0,0,2)}
  EP(0,TILE.hex,p.x,.1,p.z,0,0,0,L,2.5,2.5,C.b,C.a,.4*warn,.4*warn,0,0,-lt*1.8,0,0,2);
  if(rnd()<dt*16){const a=rnd()*TAU;E(0,TILE.dot,p.x+Math.cos(a)*R(.2,.9),.25,p.z+Math.sin(a)*R(.2,.9),0,R(.9,1.9),0,R(.45,.75),.1,.03,C.w,C.a,.9,0,-1.4,1,0,0,0,0)}}}
function prtWarpFx(x,z,o){const C=PRC(o.team);ring(x,z,.15,1.8,.4,C.a,.9);ring(x,z,.1,1.2,.5,C.b,.65,.11);
 E(0,TILE.hex,x,.95,z,0,0,0,.34,1.3,.45,C.b,C.a,.85,0,0,0,rnd()*TAU,4,0,0);
 for(let i=0,n=N(6);i<n;i++){const a=i/6*TAU;E(0,TILE.dot,x+Math.cos(a)*.55,R(.5,1.3),z+Math.sin(a)*.55,-Math.cos(a)*R(1,2),R(.6,1.6),-Math.sin(a)*R(1,2),R(.35,.55),.16,.04,i%2?C.b:C.w,C.a,.95,0,0,1,0,0,0,0)}   /* 渦へ吸い込まれる光 */
 E(0,TILE.flare,x,1,z,0,0,0,.2,1.3,3.4,C.w,C.a,1,0,0,0,rnd()*TAU,3,0,0);burst(x,.9,z,C.a,12);flash(x,z,C.a,1.2)}
function prtEndFx(q){const C=PRC(q.o.team);for(const p of[{x:q.ax,z:q.az},{x:q.bx,z:q.bz}]){ring(p.x,p.z,.3,1.3,.4,C.a,.55);burst(p.x,.7,p.z,C.b,8)}}
/* フローリア: 花びらの形。段階で色が変わる(つぼみ=緑 / 開花=桃 / 満開=金と桃)。敵は赤い花びら */
const EVC=(en,st)=>en?[{a:0xc42a18,b:0xe85a2a,w:0xff9a6a,d:0x4a1008},{a:0xd81e2e,b:0xe84a3a,w:0xff8a7a,d:0x4a0810},{a:0xe85a10,b:0xd81e2e,w:0xffb04a,d:0x4a1408}][st]
 :[{a:0x2fa84a,b:0xe91e7f,w:0xa8e86a,d:0x14501e},{a:0xe91e7f,b:0xff5a9e,w:0xff9ec4,d:0x6e1038},{a:0xf59e0b,b:0xe91e7f,w:0xffd76a,d:0x7a3a08}][st];
/* セレーネ: ティールと銀の三日月刃。敵は赤い三日月刃(形で見分ける) */
const CRC=en=>en?{a:0xd81e2e,b:0xff8a5a,w:0xffc8a8,d:0x4a0a14}:{a:0x0fb5a8,b:0xc7d8e2,w:0xe8fffb,d:0x063a3d};
/* ドッカン: 真鍮とワインレッドと鉄の丸い砲弾＋煙の輪。敵は赤い真鍮 */
const CNC=en=>en?{a:0xff5a2a,b:0xd82a26,w:0xffd0a8,d:0x33141a}:{a:0xd8a03a,b:0xa83a4a,w:0xffe8c0,d:0x2e2a33};
function evoFx(b,dt,L){const en=!!(b.o&&b.o.team),st=b.vk=='evoSup'?1:+b.vk[3],C=EVC(en,st),x=b.x,z=b.z,y=b.m.position.y,sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,nx=-dz,nz=dx,ph=b.ph||(b.ph=rnd()*TAU);
 EP(0,TILE.glow,x,.06,z,0,0,0,L,st===2?2.2:1.3,st===2?2.2:1.3,C.a,C.a,.15,.15,0,0,0,0,0,0,0,2);
 if(b.vk=='evoSup'){EP(0,TILE.glow,x,y,z,0,0,0,L,1.7,1.7,C.a,C.b,.35,.35);
  EP(1,TILE.dot,x,y,z,0,0,0,L,.78,.78,C.b,C.a,1,1);EP(0,TILE.dot,x+dx*.18,y+.2,z+dz*.18,0,0,0,L,.3,.3,C.w,C.b,1,1);   /* 開花の種の芯 */
  for(const sd of[-1,1])EP(0,TILE.cres,x-dx*.16+nx*.34*sd,y+.12+Math.sin(lt*8)*.05*sd,z-dz*.16+nz*.34*sd,0,0,0,L,.62,.62,C.a,C.w,.95,.95,0,0,sd*.8+Math.atan2(dz,dx),0,0,0);   /* 種から芽吹く葉 */
  if(b.ta>.04){b.ta=0;for(let i=0;i<2;i++)E(0,TILE.cres,x+R(-.3,.3),y+R(-.2,.2),z+R(-.3,.3),R(-.6,.6),R(-.4,.6),R(-.6,.6),R(.4,.7),.42,.1,i?C.b:C.a,i?C.a:C.w,.95,0,1.5,1.2,rnd()*TAU,R(-5,5),0,0)}return}
 if(st===0){ /* つぼみ: 緑のしずく型＋両側の葉 */
  EP(1,TILE.dot,x,y,z,0,0,0,L,.62,.62,C.d,C.d,.9,.9);
  EP(1,TILE.dot,x+dx*.08,y+.04,z+dz*.08,0,0,0,L,.72,.72,C.a,C.b,.95,.95);
  EP(0,TILE.dot,x+dx*.3,y+.16,z+dz*.3,0,0,0,L,.3,.3,C.b,C.w,1,1);
  for(const sd of[-1,1])EP(0,TILE.cres,x-dx*.18+nx*.3*sd,y-.05,z-dz*.18+nz*.3*sd,0,0,0,L,.62,.62,C.a,C.d,.95,.95,0,0,sd*.9+Math.atan2(dz,dx),0,0,0);
  EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.3,.2,C.a,C.b,.8,.8,0,0,0,0,.1,0)}
 else if(st===1){ /* 花びら: 回る三日月型の花びら */
  const rot=lt*4+ph;
  EP(0,TILE.glow,x,y,z,0,0,0,L,1.25,1.25,C.a,C.b,.4,.4);
  EP(1,TILE.cres,x,y,z,0,0,0,L,1.05,1.05,C.a,C.b,1,1,0,0,rot,0,0,0);
  EP(1,TILE.cres,x,y+.03,z,0,0,0,L,.68,.68,C.b,C.a,.95,.95,0,0,rot+2.4,0,0,0);
  EP(0,TILE.dot,x,y+.05,z,0,0,0,L,.26,.26,en?0xffd0a0:0xffc84a,en?0xffd0a0:0xffc84a,1,1);
  EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.42,.3,C.a,C.w,.75,.75,0,0,0,0,.12,0);
  for(let i=0;i<3;i++){const a=lt*6+i*TAU/3;EP(0,TILE.dot,x+Math.cos(a)*.52,y+Math.sin(a*1.5)*.18,z+Math.sin(a)*.52,0,0,0,L,.16,.16,C.w,C.b,.95,.95)}}   /* 花粉が花びらの周りを回る */
 else{ /* 大きな花: 6枚の花びらが回る */
  const rot=lt*2.6+ph;
  EP(0,TILE.glow,x,y,z,0,0,0,L,2.5,2.5,C.b,C.a,.38,.38);
  for(let i=0;i<6;i++){const a=rot+i*PI/3;EP(1,TILE.cres,x+Math.cos(a)*.48,y+Math.sin(a*2)*.07,z+Math.sin(a)*.48,0,0,0,L,1.05,1.05,i%2?C.b:C.a,i%2?C.a:C.w,1,1,0,0,a+1.2,0,0,0)}
  EP(0,TILE.ring,x,y,z,0,0,0,L,1.55,1.55,C.a,C.w,.75,.75,0,0,-rot,0,0,0);
  EP(0,TILE.dot,x,y+.06,z,0,0,0,L,.52,.52,C.a,C.w,1,1);
  EP(0,TILE.flare,x,y+.06,z,0,0,0,L,.7,.7,C.w,C.a,.85,.85,0,0,rot*2,0,0,0);
  EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.7,.5,C.b,C.a,.7,.7,0,0,0,0,.14,0);
  EP(0,TILE.rays,x,y,z,0,0,0,L,1.7,1.7,C.w,C.a,.5,.5,0,0,-rot*1.4,0,0,0);   /* 満開の後光 */
  for(let i=0;i<5;i++){const a=-rot*1.6+i*TAU/5;EP(0,TILE.dot,x+Math.cos(a)*.82,y+Math.sin(a*2)*.14,z+Math.sin(a)*.82,0,0,0,L,.18,.18,i%2?C.w:C.b,C.a,.95,.95)}}   /* 花粉の輪 */
 if(b.ta>.04){b.ta=0;E(0,TILE.cres,x-dx*R(.3,.8)+nx*R(-.3,.3),y+R(-.25,.25),z-dz*R(.3,.8)+nz*R(-.3,.3),-b.vx*.04,R(-.3,.5),-b.vz*.04,R(.35,.6),st===2?.55:.38,.08,rnd()<.5?C.a:C.b,C.w,.9,0,1.2,1.2,rnd()*TAU,R(-6,6),0,0);
  if(rnd()<.6)spk(x-dx*R(.2,.9),y+R(-.4,.4),z-dz*R(.2,.9),R(.18,.34),rnd()<.5?C.w:C.b,R(.3,.55),-b.vx*.04,R(.2,.8),-b.vz*.04)}}
function evoPop(x,z,C,k){k=k||1;
 E(0,TILE.flare,x,.95,z,0,0,0,.18,1.1*k,2.2*k,C.w,C.a,.95,0,0,0,rnd()*TAU,0,0,0);
 ring(x,z,.15,1.5*k,.36,C.a,.9);ring(x,z,.1,1*k,.48,C.b,.65,.11);
 for(let i=0,n=N(7);i<n;i++){const a=i/7*TAU+R(-.2,.2);E(0,TILE.cres,x,.9,z,Math.cos(a)*R(1.6,3.2)*k,R(1,2.6),Math.sin(a)*R(1.6,3.2)*k,R(.45,.7),.5*k,.08,i%2?C.a:C.b,i%2?C.b:C.w,.95,0,5,1.2,a,R(-7,7),0,0)}
 burst(x,.9,z,C.a,8*k);flash(x,z,C.a,.8*k)}
function evoTickFx(u,dt){const st=u.evo||0,C=EVC(u.team,st),L=dt*1.7,n=st===0?1:st===1?3:5;
 for(let i=0;i<n;i++){const a=lt*2.2+i/n*TAU,px=u.x+Math.cos(a)*.64,pz=u.z+Math.sin(a)*.64,py=1.18+Math.sin(a*2)*.1;
  EP(0,TILE.cres,px,py,pz,0,0,0,L,st===2?.58:.46,st===2?.58:.46,i%2?C.b:C.a,i%2?C.a:C.w,.95,.95,0,0,a+1.2,0,0,0)}
 if(st===2)EP(0,TILE.dot,u.x,1.62,u.z,0,0,0,L,.34,.34,C.a,C.w,.95,.95);
 EP(0,TILE.ring,u.x,.08,u.z,0,0,0,L,1.5+st*.35,1.5+st*.35,C.b,C.a,.32,.32,0,0,lt*1.6,0,0,2);   /* 足元の花の輪(段階で大きく) */
 if(rnd()<dt*7)spk(u.x+R(-.6,.6),R(.5,1.6),u.z+R(-.6,.6),R(.16,.3),rnd()<.5?C.b:C.w,R(.35,.6),0,R(.4,1),0)}
function evoUpFx(u){const C=EVC(u.team,u.evo||0);
 ring(u.x,u.z,.25,2.8,.55,C.a,.95);ring(u.x,u.z,.15,2,.7,C.b,.7,.1);
 E(0,TILE.flare,u.x,1.2,u.z,0,0,0,.3,2,4.6,C.w,C.a,1,0,0,0,rnd()*TAU,2,0,0);
 for(let i=0,n=N(12);i<n;i++){const a=i/12*TAU;E(0,TILE.cres,u.x+Math.cos(a)*.4,R(.5,1.2),u.z+Math.sin(a)*.4,Math.cos(a)*R(.8,1.8),R(1.6,3),Math.sin(a)*R(.8,1.8),R(.55,.85),.55,.08,i%2?C.a:C.b,i%2?C.b:C.w,.95,0,3.5,1,a,R(-6,6),0,0)}
 for(let i=0,n=N(8);i<n;i++)spk(u.x+R(-.7,.7),R(.6,1.7),u.z+R(-.7,.7),R(.26,.44),rnd()<.5?C.w:C.b,R(.4,.65),R(-1.5,1.5),R(1,2.6),R(-1.5,1.5));   /* 進化の花粉 */
 burst(u.x,1,u.z,C.b,16);flash(u.x,u.z,C.a,1.8)}
function evoBoomFx(b){const C=EVC(!!(b.o&&b.o.team),1),x=b.x,z=b.z;
 ring(x,z,.3,4.4,.5,C.a,.95);ring(x,z,.2,3.2,.65,C.b,.7,.11);
 E(0,TILE.flare,x,.9,z,0,0,0,.26,1.9,4.6,C.w,C.a,.95,0,0,0,rnd()*TAU,2.5,0,0);
 E(1,TILE.blot,x,.045,z,0,0,0,.9,2.2,3.4,C.b,C.d,.4,0,0,0,rnd()*TAU,0,0,2);   /* 花びらの絨毯 */
 for(let i=0,n=N(12);i<n;i++){const a=i/12*TAU;E(0,TILE.cres,x,.7,z,Math.cos(a)*R(2.4,4.4),R(1.6,3.6),Math.sin(a)*R(2.4,4.4),R(.55,.9),.62,.08,i%2?C.a:C.b,i%2?C.b:C.w,.95,0,6,1.2,a,R(-7,7),0,0)}
 flash(x,z,C.a,1.7)}
function blmFx(b){hueU(b.o,()=>blmFx0(b))}   /* 進化2段階目の通常攻撃の開花 */
function blmFx0(b){const C=EVC(!!(b.o&&b.o.team),2),x=b.x,z=b.z,R2=b.blm||1.7;
 ring(x,z,.3,R2*2,.5,C.a,.95);ring(x,z,.2,R2*1.45,.65,C.b,.75,.11);
 E(0,TILE.flare,x,1,z,0,0,0,.26,1.8,4.4,C.w,C.b,1,0,0,0,rnd()*TAU,2.5,0,0);
 for(let i=0,n=N(10);i<n;i++){const a=i/10*TAU;E(0,TILE.cres,x,.9,z,Math.cos(a)*R(2,3.6),R(1.2,2.8),Math.sin(a)*R(2,3.6),R(.5,.8),.6,.08,i%2?C.b:C.a,i%2?C.a:C.w,.95,0,5,1.2,a,R(-7,7),0,0)}
 burst(x,.8,z,C.b,14);flash(x,z,C.a,1.6)}
function cresFx(b,dt,L){const en=!!(b.o&&b.o.team),C=CRC(en),x=b.x,z=b.z,y=b.m.position.y,sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,a=Math.atan2(dz,dx);
 EP(0,TILE.glow,x,.06,z,0,0,0,L,1.35,1.35,C.a,C.a,.15,.15,0,0,0,0,0,0,0,2);                              /* 地面のティールの光 */
 EP(1,TILE.cres,x,y,z,0,0,0,L,1.66,1.66,C.d,C.d,.95,.95,0,0,a,0,0,2);                                    /* 濃いティールの下地 */
 EP(1,TILE.cres,x+dx*.04,y+.02,z+dz*.04,0,0,0,L,1.46,1.46,C.a,C.a,1,1,0,0,a,0,0,2);                      /* ティールの刃身 */
 EP(1,TILE.cres,x+dx*.16,y+.04,z+dz*.16,0,0,0,L,1.08,1.08,C.b,C.b,.95,.95,0,0,a,0,0,2);                   /* 銀の刃先 */
 EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.5,.36,C.a,C.b,.9,.9,0,0,0,0,.16,0);                                /* 尾:ティールの帯 */
 EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.24,.16,C.b,C.w,.92,.92,0,0,0,0,.22,0);                             /* 尾:銀の筋 */
 EP(0,TILE.flare,x+dx*.3,y+.05,z+dz*.3,0,0,0,L,.52,.52,C.w,C.a,.75,.75,0,0,lt*7,0,0,0);
 for(let i=0;i<3;i++){const t=i/2;EP(0,TILE.dot,x+dx*(.34-t*.62),y+.07,z+dz*(.34-t*.62),0,0,0,L,.13,.13,C.w,C.b,.9,.9)}   /* 葉の葉脈の光 */
 EP(0,TILE.cres,x-dx*.42,y-.04,z-dz*.42,0,0,0,L,.72,.72,C.a,C.b,.7,.7,0,0,a+Math.sin(lt*12)*.22,0,0,2);   /* 残像の小さい葉 */
 if(b.ta>.03){b.ta=0;E(0,TILE.cres,x-dx*R(.35,.85),y+R(-.18,.18),z-dz*R(.35,.85),-b.vx*.05,R(-.2,.5),-b.vz*.05,R(.26,.4),.62,.08,rnd()<.5?C.a:C.b,C.w,.85,0,1,1.2,a,R(-5,5),0,0);
  if(rnd()<.65)spk(x-dx*R(.2,.9),y+R(-.35,.45),z-dz*R(.2,.9),R(.18,.34),rnd()<.5?C.w:C.b,R(.3,.55),-b.vx*.04,R(.2,.8),-b.vz*.04)}}
function cresPop(x,z,en,k){const C=CRC(en);k=k||1;
 E(0,TILE.flare,x,.95,z,0,0,0,.16,1.15*k,2.5*k,C.w,C.a,.96,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,.9,z,0,0,0,.3,1.3*k,3.1*k,C.a,C.b,.72,0,0,0,0,0,0,0);
 ring(x,z,.15,1.65*k,.35,C.a,.92);ring(x,z,.1,1.1*k,.48,C.b,.68,.11);
 for(let i=0,n=N(7);i<n;i++){const a=i/7*TAU+R(-.25,.25);E(0,TILE.cres,x,.9,z,Math.cos(a)*R(1.8,3.4)*k,R(1,2.6),Math.sin(a)*R(1.8,3.4)*k,R(.42,.68),.52*k,.08,i%2?C.b:C.a,i%2?C.a:C.w,.95,0,5,1.2,a,R(-7,7),0,0)}
 burst(x,.9,z,C.a,9*k);sparks(x,.95,z,C.b,10,8,5,.06);flash(x,z,C.a,.9*k)}
/* 回る刃: 本体(script.js の cresUpd)が決めた角度・半径の位置に、接線方向を向いた三日月刃を描く */
function cresTickFx(u,dt){if(u.orbWide>0)cresTickFx0(u,dt);else hueU(u,()=>cresTickFx0(u,dt))}   /* 回る刃は通常攻撃由来。広がっている間(必殺技)は元の色 */
function cresTickFx0(u,dt){const C=CRC(u.team),L=dt*1.7,n=u.orbN||0,RR=u.orbR||u.c.a.br,wide=u.orbWide>0,sc=wide?1.32:1;
 EP(0,TILE.ring,u.x,.07,u.z,0,0,0,L,RR*2,RR*2,C.a,C.a,wide?.34:.17,wide?.34:.17,0,0,0,0,0,0,0,2);          /* 刃が回る輪(当たる範囲の目安) */
 for(let i=0;i<n;i++){const q=u.orbs[i],ba=u.orbAng+q.off,bx=u.x+Math.cos(ba)*RR,bz=u.z+Math.sin(ba)*RR,ta=ba+PI/2;
  const warn=q.t<1.2?(Math.sin(lt*18)>0?1:.3):1;                                                          /* 消える直前は点滅 */
  EP(0,TILE.glow,bx,.06,bz,0,0,0,L,1.15*sc,1.15*sc,C.a,C.a,.18*warn,.18*warn,0,0,0,0,0,0,0,2);
  EP(1,TILE.cres,bx,.92,bz,0,0,0,L,1.56*sc,1.56*sc,C.d,C.d,.95*warn,.95*warn,0,0,ta,0,0,2);
  EP(1,TILE.cres,bx,.95,bz,0,0,0,L,1.38*sc,1.38*sc,C.a,C.a,warn,warn,0,0,ta,0,0,2);
  EP(1,TILE.cres,bx+Math.cos(ta)*.14*sc,.98,bz+Math.sin(ta)*.14*sc,0,0,0,L,1.02*sc,1.02*sc,C.b,C.b,.95*warn,.95*warn,0,0,ta,0,0,2);
  const tv=(wide?14.4:8.2);EP(0,TILE.streak,bx,.92,bz,Math.cos(ta)*tv,0,Math.sin(ta)*tv,L,.42*sc,.3*sc,C.a,C.b,.85*warn,.85*warn,0,0,0,0,.15,0);
  EP(0,TILE.flare,bx+Math.cos(ta)*.3*sc,.98,bz+Math.sin(ta)*.3*sc,0,0,0,L,.42*sc,.42*sc,C.w,C.a,.8*warn,.8*warn,0,0,lt*8+i,0,0,0);   /* 刃先のきらめき */
  EP(0,TILE.cres,bx-Math.cos(ta)*.5*sc,.86,bz-Math.sin(ta)*.5*sc,0,0,0,L,.8*sc,.8*sc,C.a,C.b,.55*warn,.55*warn,0,0,ta,0,0,2);   /* 刃の残像 */
  if(rnd()<dt*(wide?30:16))E(0,TILE.dot,bx+R(-.3,.3),R(.55,1.3),bz+R(-.3,.3),Math.cos(ta)*R(.5,1.4),R(.2,.8),Math.sin(ta)*R(.5,1.4),R(.3,.5),.13,.03,rnd()<.5?C.w:C.b,C.a,.92,0,0,1,0,0,0,0)}}
function cresGainFx(u,n,full){hueU(u,()=>cresGainFx0(u,n,full))}
function cresGainFx0(u,n,full){const C=CRC(u.team);
 ring(u.x,u.z,.2,1.15+n*.45,.42,C.a,.95);ring(u.x,u.z,.12,.8+n*.32,.56,C.b,.72,.11);
 E(0,TILE.flare,u.x,1.05,u.z,0,0,0,.2,1.15+n*.22,3+n*.5,C.w,C.a,.95,0,0,0,rnd()*TAU,2,0,0);
 for(let i=0;i<N(6+n*3);i++){const a=rnd()*TAU;E(0,TILE.cres,u.x+Math.cos(a)*.55,R(.6,1.3),u.z+Math.sin(a)*.55,Math.cos(a)*R(.6,1.6),R(1.2,2.6),Math.sin(a)*R(.6,1.6),R(.45,.7),.5,.08,i%2?C.b:C.a,i%2?C.a:C.w,.95,0,3.5,1,a,R(-6,6),0,0)}
 burst(u.x,.95,u.z,C.a,10+n*4);flash(u.x,u.z,C.a,1+n*.25)}
function cresEndFx(u){if(u.orbWide>0)cresEndFx0(u);else hueU(u,()=>cresEndFx0(u))}
function cresEndFx0(u){const C=CRC(u.team);
 ring(u.x,u.z,.35,.85,.4,C.b,.55);
 for(let i=0;i<N(5);i++){const a=rnd()*TAU;E(0,TILE.cres,u.x+Math.cos(a)*.7,R(.6,1.2),u.z+Math.sin(a)*.7,Math.cos(a)*R(.4,1),R(.4,1.2),Math.sin(a)*R(.4,1),R(.35,.55),.42,.07,C.b,C.a,.8,0,4,1.2,a,R(-5,5),0,0)}}
function cresHitFx(e,u,wide){if(wide)cresHitFx0(e,u,wide);else hueU(u,()=>cresHitFx0(e,u,wide))}
function cresHitFx0(e,u,wide){const C=CRC(u.team),k=wide?1.3:1;
 E(0,TILE.flare,e.x,.95,e.z,0,0,0,.15,1.1*k,2.4*k,C.w,C.a,.96,0,0,0,rnd()*TAU,3,0,0);
 E(0,TILE.rays,e.x,1,e.z,0,0,0,.26,1.25*k,3.5*k,C.a,C.b,.9,0,0,0,rnd()*TAU,3,0,0);
 ring(e.x,e.z,.15,1.55*k,.34,C.a,.92);
 for(let i=0,n=N(6);i<n;i++){const a=rnd()*TAU;E(0,TILE.cres,e.x,.9,e.z,Math.cos(a)*R(2,4)*k,R(1,2.6),Math.sin(a)*R(2,4)*k,R(.4,.62),.5*k,.08,i%2?C.b:C.a,i%2?C.a:C.w,.95,0,5,1.2,a,R(-7,7),0,0)}
 sparks(e.x,.95,e.z,C.b,11,9,6,.06);burst(e.x,.9,e.z,C.a,8*k);flash(e.x,e.z,C.a,.95*k)}
function cresCastFx(u,a){const C=CRC(u.team),dx=Math.cos(a),dz=Math.sin(a);
 ring(u.x,u.z,.25,2.9,.5,C.a,.95);ring(u.x,u.z,.15,2.1,.65,C.b,.72,.11);
 E(0,TILE.flare,u.x,1,u.z,0,0,0,.26,1.9,4.6,C.w,C.a,.96,0,0,0,rnd()*TAU,2.5,0,0);
 for(let i=0,n=N(12);i<n;i++){const aa=a+R(-.7,.7);E(0,TILE.cres,u.x+dx*R(0,.8)+R(-.45,.45),R(.5,1.35),u.z+dz*R(0,.8)+R(-.45,.45),Math.cos(aa)*R(4,8),R(.2,1.2),Math.sin(aa)*R(4,8),R(.35,.6),.55,.08,i%2?C.b:C.a,i%2?C.a:C.w,.95,0,2,1,aa,R(-6,6),0,0)}
 ring(u.x,u.z,.18,3.6,.42,C.b,.6,.16);   /* 広がった刃の輪の余波 */
 burst(u.x,.9,u.z,C.a,18);flash(u.x,u.z,C.a,1.7)}
function cnFx(b,dt,L){const en=!!(b.o&&b.o.team),C=CNC(en),x=b.x,z=b.z,y=b.m.position.y,sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp;
 if(b.m.userData.pv)b.m.userData.pv.rotation.x+=dt*9;else b.m.rotation.x+=dt*7;
 EP(1,TILE.dot,x,.05,z,0,0,0,L,1.05,1.05,0x1a1014,0x1a1014,.3,.3,0,0,0,0,0,0,0,2);
 EP(0,TILE.glow,x,y,z,0,0,0,L,1.35,1.35,C.a,C.b,.3,.3);
 EP(0,TILE.ring,x,y,z,0,0,0,L,.92,.92,C.b,C.a,.75,.75,0,0,lt*9,0,0,0);   /* 砲弾の真鍮の帯 */
 EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.34,.24,C.a,C.b,.55,.55,0,0,0,0,.09,0);   /* 火花の尾 */
 if(b.ta>.045){b.ta=0;
  E(0,TILE.ring,x-dx*.4,y,z-dz*.4,-b.vx*.06,.25,-b.vz*.06,R(.4,.6),.55,1.25,C.w,C.a,.55,0,-.4,1.6,0,0,0,0);   /* 煙の輪 */
  E(1,TILE.smoke,x-dx*.5,y+R(-.15,.15),z-dz*.5,-b.vx*.05,R(.2,.7),-b.vz*.05,R(.55,.85),.5,1.25,0xe8ded2,0x8a7a72,.42,0,-.3,1.5,rnd()*TAU,1,0,0);
  if(rnd()<.7)E(0,TILE.dot,x-dx*R(.2,.7),y+R(-.3,.3),z-dz*R(.2,.7),-b.vx*.08,R(.4,1.4),-b.vz*.08,R(.3,.5),.12,.03,C.a,C.b,.95,0,3,1,0,0,0,0)}}
function cnPop(x,z,en,k){const C=CNC(en);k=k||1;
 E(0,TILE.flare,x,.9,z,0,0,0,.18,1.3*k,2.8*k,C.w,C.a,1,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.glow,x,.85,z,0,0,0,.32,1.6*k,3.4*k,C.b,C.a,.7,0,0,0,0,0,0,0);
 ring(x,z,.18,1.9*k,.4,C.a,.9);ring(x,z,.12,1.3*k,.55,C.b,.65,.11);
 E(1,TILE.crack,x,.05,z,0,0,0,.7,1.9*k,2.7*k,C.d,C.d,.7,0,0,0,rnd()*TAU,0,0,2);   /* 着弾の地割れ */
 smoke(x,.5,z,0xd8ccc2,6,1.1,.8,2,.45);debris(x,z,6,C.d);burst(x,.8,z,C.a,12);sparks(x,.9,z,C.w,10,8,5,.06);
 flash(x,z,C.a,1*k)}
function cnLaunchFx(u){const C=CNC(u.team);
 ring(u.x,u.z,.3,3,.5,C.a,.95);ring(u.x,u.z,.2,2.1,.65,C.b,.7,.1);
 E(0,TILE.flare,u.x,.8,u.z,0,0,0,.26,2,4.6,C.w,C.a,1,0,0,0,rnd()*TAU,2,0,0);
 E(1,TILE.crack,u.x,.05,u.z,0,0,0,.9,2.8,3.8,C.d,C.d,.75,0,0,0,rnd()*TAU,0,0,2);   /* 発射の反動の地割れ */
 smoke(u.x,.45,u.z,0xe0d4c8,12,1.5,1,2.8,.5);debris(u.x,u.z,8,C.d);burst(u.x,.6,u.z,C.a,16);
 for(let i=0;i<3;i++)E(0,TILE.ring,u.x,.7+i*.35,u.z,0,.9,0,.55,.7+i*.25,1.7+i*.4,C.w,C.a,.5,0,-.3,1.4,0,0,0,0);
 flash(u.x,u.z,C.a,1.9)}
function cnFlyFx(u,dt){const C=CNC(u.team),l=u.lp,L=dt*1.7,k=Math.min(1,l.t/l.T),warn=k>.72?(Math.sin(lt*22)>0?1:.35):1;
 EP(0,TILE.ring,l.ex,.09,l.ez,0,0,0,L,l.s.r*2,l.s.r*2,0xff4a3a,0xff4a3a,.85*warn,.85*warn,0,0,0,0,0,0,0,2);
 EP(0,TILE.ring,l.ex,.1,l.ez,0,0,0,L,l.s.r*1.35,l.s.r*1.35,C.a,C.a,.7*warn,.7*warn,0,0,lt*2,0,0,0,0,2);
 EP(1,TILE.dot,l.ex,.05,l.ez,0,0,0,L,l.s.r*1.7,l.s.r*1.7,0x2a0d10,0x2a0d10,.28*warn,.28*warn,0,0,0,0,0,0,0,2);
 for(let i=0;i<8;i++){const a=lt*2.8+i*TAU/8;   /* 着地点の輪を回る目盛り(半径は爆発範囲そのまま) */
  EP(0,TILE.dot,l.ex+Math.cos(a)*l.s.r,.12,l.ez+Math.sin(a)*l.s.r,0,0,0,L,.24,.24,i%2?C.w:0xff4a3a,i%2?C.w:0xff4a3a,.95*warn,.95*warn)}
 const y=(u.root?u.root.position.y:0)+.9;
 if(rnd()<dt*46)E(1,TILE.smoke,u.x+R(-.25,.25),y+R(-.25,.25),u.z+R(-.25,.25),R(-.5,.5),R(-.4,.4),R(-.5,.5),R(.5,.85),.55,1.4,0xe8ded2,0x8a7a72,.45,0,-.2,1.5,rnd()*TAU,1,0,0);
 if(rnd()<dt*22)E(0,TILE.dot,u.x+R(-.35,.35),y+R(-.35,.35),u.z+R(-.35,.35),R(-1,1),R(-.5,1),R(-1,1),R(.3,.5),.13,.03,C.a,C.b,.95,0,2,1,0,0,0,0)}
function cnLandFx(u){const C=CNC(u.team),x=u.x,z=u.z;
 ring(x,z,.35,5,.55,C.a,.95);ring(x,z,.25,3.7,.7,C.b,.75,.11);ring(x,z,.5,6.2,.45,C.w,.5,.12);
 E(0,TILE.flare,x,.9,z,0,0,0,.3,2.4,5.6,C.w,C.a,1,0,0,0,rnd()*TAU,2,0,0);
 E(0,TILE.rays,x,1,z,0,0,0,.36,2,5.4,C.a,C.b,.9,0,0,0,rnd()*TAU,3,0,0);
 E(1,TILE.crack,x,.05,z,0,0,0,1.1,4.2,5.6,C.d,C.d,.8,0,0,0,rnd()*TAU,0,0,2);   /* 着地爆発の大きな地割れ */
 for(let i=0;i<3;i++)E(0,TILE.ring,x,.6+i*.4,z,0,1.1,0,.6,.9+i*.4,2+i*.5,C.w,C.a,.45,0,-.3,1.4,0,0,0,0);   /* 衝撃の煙の輪 */
 smoke(x,.5,z,0xd8ccc2,13,1.7,1.1,3.2,.5);debris(x,z,11,C.d);scorch(x,z,1.5,C.d,3.5,.5);
 burst(x,.7,z,C.a,22);sparks(x,.9,z,C.w,16,10,7,.07);flash(x,z,C.a,2.2)}
function trajFx(p,A,D,s,dt){const C=CNC(p.team),ca=Math.cos(A),sa=Math.sin(A),L=(dt||.016)*1.7;   /* loop側(VFX.updateの後)で出すので、寿命はdt連動にしないと低FPSで描かれる前に消える */
 for(let i=1;i<=15;i++){const t=i/16,x=p.x+ca*D*t,z=p.z+sa*D*t,y=.45+Math.pow(Math.sin(PI*t),.75)*(s.ah||3.4);
  EP(0,TILE.dot,x,y,z,0,0,0,L,.3,.3,C.d,C.d,.75,.75);
  EP(0,TILE.dot,x,y,z,0,0,0,L,.19,.19,C.a,C.w,.95,.95)}}

function sayaTrailFx(u,dt){const C=nc6Pal(44,nc6Foe(u)),iv=u.iv||{x:0,z:0},sp=Math.hypot(iv.x,iv.z);if(sp<1.6)return;   /* 滑走: 氷の軌跡と削れた氷の粒子 */
 const dx=iv.x/sp,dz=iv.z/sp,nx=-dz,nz=dx,L=dt*1.7;
 EP(1,TILE.streak,u.x,.06,u.z,iv.x,0,iv.z,L,1.05,1.05,C.d,C.d,.55,.55,0,0,0,0,.36,0);   /* 暗い氷の跡(明るい地面でも読める背面層) */
 EP(0,TILE.streak,u.x,.07,u.z,iv.x,0,iv.z,L,.78,.78,C.a,C.b,.9,.9,0,0,0,0,.4,0);
 for(const sd of[-1,1])EP(0,TILE.streak,u.x+nx*sd*.3,.08,u.z+nz*sd*.3,iv.x,0,iv.z,L,.34,.34,C.w,C.b,.95,.95,0,0,0,0,.42,0);   /* スケートの刃が刻む2本の白い線 */
 EP(0,TILE.ring,u.x,.06,u.z,0,0,0,L,1.45,1.45,C.a,C.a,.65,.65,0,0,lt*3,0,0,0,0,2);
 if(sp>2.6&&rnd()<dt*90){const sd=R(-1,1);E(0,TILE.snow,u.x+nx*sd*.4,.14,u.z+nz*sd*.4,-iv.x*.35+nx*sd*R(1,2.4),R(.8,2.2),-iv.z*.35+nz*sd*R(1,2.4),R(.3,.55),.36,.06,C.w,C.b,.92,0,5,1,rnd()*TAU,2,0,0)}   /* 速いほど雪煙が舞う */
 if(rnd()<dt*84){const sd=R(-1,1);
  E(0,TILE.shard,u.x+nx*sd*.34,.16,u.z+nz*sd*.34,-iv.x*.24+nx*sd*R(.6,1.6),R(.7,1.9),-iv.z*.24+nz*sd*R(.6,1.6),R(.32,.55),.34,.05,rnd()<.5?C.w:C.b,C.d,.94,0,4.5,1.1,rnd()*TAU,R(-10,10),0,0)}
 if(rnd()<dt*16)spk(u.x+R(-.45,.45),R(.25,.9),u.z+R(-.45,.45),R(.16,.3),rnd()<.5?C.w:C.b,R(.3,.52),-iv.x*.12,R(.4,1.1),-iv.z*.12)}
function sayaJumpFx(u){const C=nc6Pal(44,nc6Foe(u));   /* 回転ジャンプ発射: 氷を蹴って跳ぶ */
 ring(u.x,u.z,.22,3.6,.52,C.a,.95);ring(u.x,u.z,.14,2.5,.7,C.w,.8,.09);
 E(0,TILE.flare,u.x,.8,u.z,0,0,0,.25,1.8,4,C.w,C.a,1,0,0,0,rnd()*TAU,2,0,0);
 for(let i=0,n=N(20);i<n;i++){const aa=i/n*TAU+R(-.25,.25);
  E(0,TILE.shard,u.x,.55,u.z,Math.cos(aa)*R(1.8,3.8),R(2.2,5),Math.sin(aa)*R(1.8,3.8),R(.48,.82),.62,.07,i%2?C.w:C.b,C.d,.97,0,3.4,1.1,aa,R(-10,10),0,0)}
 burst(u.x,.7,u.z,C.b,18);flash(u.x,u.z,C.a,2)}
function sayaSpinFx(u,dt){const C=nc6Pal(44,nc6Foe(u)),y=(u.root?u.root.position.y:0)+.95,rot=lt*16;   /* 回転中: 氷の刃の輪と粒子 */
 const L=dt*1.7;
 EP(1,TILE.ring,u.x,y-.4,u.z,0,0,0,L,5,5,C.d,C.d,.5,.5,0,0,-rot*.8,0,0,0,0,2);
 EP(0,TILE.ring,u.x,y-.35,u.z,0,0,0,L,4.6,4.6,C.a,C.b,.7,.7,0,0,rot,0,0,0,0,2);
 EP(0,TILE.ring,u.x,.09,u.z,0,0,0,L,3.8,3.8,C.a,C.a,.55,.55,0,0,-rot*.7,0,0,0,0,2);   /* 巻き込み範囲(半径1.9) */
 EP(1,TILE.crack,u.x,.07,u.z,0,0,0,L,5.4,5.4,C.d,C.d,.6,.6,0,0,rot*.4,0,0,0,0,2);   /* 足もとの氷のひび */
 EP(0,TILE.ring,u.x,y+.55,u.z,0,0,0,L,3.4,3.4,C.w,C.b,.6,.6,0,0,-rot*1.3,0,0,0,0,2);   /* 上段の刃の輪 */
 for(let k=0;k<6;k++){const aa=rot+k*TAU/6;
  EP(0,TILE.shard,u.x+Math.cos(aa)*1.65,y+Math.sin(aa*2)*.3,u.z+Math.sin(aa)*1.65,0,0,0,L,1,1,k%2?C.b:C.a,C.d,.97,.97,0,0,aa+1.1,0,0,0);
  EP(0,TILE.streak,u.x+Math.cos(aa)*1.1,y,u.z+Math.sin(aa)*1.1,-Math.sin(aa)*9,0,Math.cos(aa)*9,L,.5,.22,C.b,C.w,.85,.85,0,0,0,0,.14,0)}
 if(rnd()<dt*56){const aa=rnd()*TAU;
  E(0,TILE.shard,u.x+Math.cos(aa)*R(.6,1.9),y+R(-.5,.6),u.z+Math.sin(aa)*R(.6,1.9),-Math.sin(aa)*R(2.5,5),R(-.4,1.2),Math.cos(aa)*R(2.5,5),R(.36,.62),.5,.06,rnd()<.5?C.w:C.b,C.d,.95,0,3.4,1.1,aa,R(-10,10),0,0)}}
function sayaLandFx(u){const C=nc6Pal(44,nc6Foe(u)),x=u.x,z=u.z;   /* 着地: 氷が砕けて刃が撒かれる */
 ring(x,z,.3,6.2,.6,C.a,.97);ring(x,z,.2,4.6,.75,C.w,.82,.1);ring(x,z,.45,7.6,.5,C.b,.55,.13);
 E(0,TILE.flare,x,.9,z,0,0,0,.3,2.3,5.4,C.w,C.a,1,0,0,0,rnd()*TAU,2,0,0);
 E(0,TILE.snow,x,1,z,0,0,0,.42,1.5,.45,C.w,C.a,.95,0,0,1,rnd()*TAU,3,0,0);
 for(let i=0,n=N(28);i<n;i++){const aa=i/n*TAU+R(-.18,.18);
  E(0,TILE.shard,x,.8,z,Math.cos(aa)*R(2.6,5.2),R(1.4,4),Math.sin(aa)*R(2.6,5.2),R(.48,.82),.68,.07,i%2?C.w:C.b,C.d,.97,0,3.6,1.1,aa,R(-10,10),0,0)}
 for(let i=0,n=N(10);i<n;i++){const aa=rnd()*TAU;spk(x+Math.cos(aa)*R(.3,1.8),R(.6,2),z+Math.sin(aa)*R(.3,1.8),R(.24,.44),rnd()<.5?C.w:C.b,R(.4,.66),Math.cos(aa)*1.5,R(1,2.4),Math.sin(aa)*1.5)}
 E(1,TILE.crack,x,.05,z,0,0,0,1.2,6.4,6.4,C.d,C.d,.85,0,0,rnd()*TAU,0,0,2);E(0,TILE.crack,x,.06,z,0,0,0,1.1,5.8,5.8,C.a,C.d,.9,0,0,rnd()*TAU,0,0,2);   /* 着地で氷が砕けるひび */
 for(let i=0,n=N(9);i<n;i++){const aa=i/n*TAU+R(-.2,.2);E(0,TILE.shard,x+Math.cos(aa)*2.1,.5,z+Math.sin(aa)*2.1,Math.cos(aa)*.7,R(2.4,4.2),Math.sin(aa)*.7,R(.55,.9),.5,.09,i%2?C.b:C.w,C.d,.97,0,4,1.1,aa,R(-4,4),0,0)}   /* 周囲に立つ氷の柱 */
 burst(x,.8,z,C.b,26);flash(x,z,C.a,2.6)}

const FXB={47:0xd8dde8,46:0x4a8fe0,5:0xff8a1a,14:0x2f7cff,23:0x2f78f0,26:0x2fd6c8,27:0x35d6ff,38:0x8a5a30,39:0x7a5ae8,40:0x3a5ae8,41:0x2ec86a,42:0xf0c83a,43:0xe07b00,44:0x0f5fd0,45:0x2a7ae8};   /* 38〜42は nc6Pal の主色(a)と必ず同じにすること。基準色が実際の攻撃色とずれると、スキンfxの色相シフトが別の色に化ける(ドドン: 基準が青灰・実際は琥珀だったため紫指定が緑になっていた)。5=グレナーデは爆発の橙(explode の mid)が主色でパレットの緑ではない。14=ラ・ゼロはヨーヨーの青い光が主色でパレットのティールではない */   /* 色(PL)を持たないキャラの「元の通常攻撃の色」＝色相を回すときの基準。26=サイクス(水色の触手) / 27=サンダーフロッグ(水色の電撃) */
const hueOf=c=>{const r=(c>>16&255)/255,g=(c>>8&255)/255,b=(c&255)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;if(d<.02)return null;let h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;return h*PI/3};
/* 虹(fx:"rainbow" / "虹")：返す値は「10000+いまの色相シフト(ラジアン)」の合図。粒子は出した瞬間の角度で焼かれるので、
   常駐粒子(EP)は毎フレーム新しい角度になり、長めの粒子は少し前の色が残って虹のグラデーションになる。
   角度は1/128周きざみ(script.js 側の色・絵のキャッシュが無限に増えないように)。1周＝RB_PERIOD 秒 */
const RB_PERIOD=6,rbCode=u=>{if(typeof P0!=='undefined'&&P0&&u.team!==P0.team)return 0;   /* 敵は赤のまま(マルチで敵チームが0でも虹をかけない) */
 const ph=((lt/RB_PERIOD)%1+1)%1;return 10000+Math.floor(ph*128)/128*TAU};
/* ポリトロンZの雷の色＝スキンの色指定(GSK の fx)。指定なしは黄色、敵はオレンジ */
function stormC(u){const D=0xffdc14;if(!u||!u.c)return D;if(u.team&&!u.isP)return 0xff7a10;
  const L=typeof GSK=='object'&&GSK?GSK[u.c.id]:null,e=Array.isArray(L)?L.find(k=>k&&String(k.m)===String(u.mid)):null,fx=e?e.fx:null,s=typeof fx=='string'?fx.trim():'';
  if(/^#?[0-9a-f]{6}$/i.test(s))return parseInt(s.replace('#',''),16);
  if(/^(rainbow|虹)$/i.test(s))return new T.Color().setHSL(Math.floor(performance.now()/250)%12/12,1,.55).getHex();
  if(typeof fx=='number'&&isFinite(fx))return new T.Color(D).offsetHSL(fx/360,0,0).getHex();
  return D}
function skinHue(u){
 if(!u||!u.c||(u.team&&!u.isP))return 0;   /* 敵は変えない。自分(isP)は、ソロのマルチ(チーム番号が0でない)でも変える */
 const mid=u.mid;if(u._fxk===mid&&u._fxg===u.c.id)return u._fxr?rbCode(u):u._fxh;
 let h=0,rb=0;
 try{
  const L=typeof GSK=='object'&&GSK?GSK[u.c.id]:null,e=Array.isArray(L)?L.find(k=>k&&String(k.m)===String(mid)):null,fx=e?e.fx:null;
  if(typeof fx=='string'&&/^(rainbow|虹)$/i.test(fx.trim())){rb=1;h=rbCode(u)}
  else if(typeof fx=='number'&&isFinite(fx))h=fx*PI/180;
  else if(typeof fx=='string'&&/^#?[0-9a-f]{6}$/i.test(fx.trim())){
   const cc=parseInt(fx.trim().replace('#',''),16),fr=(cc>>16&255)/255,fg=(cc>>8&255)/255,fb=(cc&255)/255,fm=Math.max(fr,fg,fb),fn=Math.min(fr,fg,fb);
   if(fm<.3||fm-fn<.02)h=10+((Math.round(fr*15)<<8)|(Math.round(fg*15)<<4)|Math.round(fb*15));   /* 黒・暗い色・白・灰色：色相を回しても黒にならないので、その色に染める(10以上の合図) */
   else{const tg=hueOf(cc),bs=hueOf(FXB[u.c.id]!=null?FXB[u.c.id]:pal2(u.c.id,false,u).c);
    if(tg!=null)h=tg-(bs==null?0:bs)}}
 }catch(err){}
 u._fxk=mid;u._fxg=u.c.id;u._fxh=h;u._fxr=rb;return h}
/* ============ 新キャラ5体(id38〜42)のエフェクト(攻撃名に合わせて作り直し) ============
   サクガンドス「ずんどこずんどこいえい！/聞こえませーん」=琥珀の地割れ・隆起岩盤・刻むような衝撃輪と音波の輪 /
   ミリオーネ「シャドークロー/フェイズナイト」=紫黒の影の爪痕が空間を切り裂き、影の霧と残像が残る /
   アグレア「マグネットボム/ジオ・バスター」=蹄鉄磁石のコアに金属片が集まり、電弧が走る磁気爆弾 /
   フラペストリー「ウィンディア/テイルウィンド」=翠の渦巻くリボンと舞う葉の突風 /
   エルドメキア「エヴォルヴショット/はじけるせんこう」=金のプリズムが全属性の色の破片をまとって進化し、弾けて閃く。
   敵側は全員赤系で形で判別できる。白い芯は使わない。スキン色は通常攻撃のみ(既存ルール)。 */
const QKC={a:0x8a5a30,b:0xc89858,w:0xe8d0a8,d:0x38220e},GHC={a:0x7a5ae8,b:0xb49aff,w:0xd8ccff,d:0x14082e},
MGC={a:0x3a5ae8,b:0x7aa8ff,w:0xd8e4ff,d:0x14245e},WNC={a:0x2ec86a,b:0x6ae89a,w:0xc8f8d8,d:0x0e5c30},
SPC={a:0xf0c83a,b:0xffe88a,w:0xfff6d8,d:0x6e5410},HRC={a:0xe07b00,b:0xffb02e,w:0xffe9a8,d:0x7a4a10},SYC={a:0x0f5fd0,b:0x3a9ae8,w:0xa8d8ff,d:0x0a2a52}   /* 明るい砂の上でも白飛びせず色が読めるよう、主色は濃く・白は控えめに */,NC6RED={a:0xff3a30,b:0xff7a4a,w:0xffb08a,d:0x7a100c},NTC={a:0xd8a820,b:0xf2f2f8,w:0xffe9a8,d:0x14141c},NTBLUE={a:0x2a7ae8,b:0x7ac0ff,w:0xd8ecff,d:0x102a52},NTGOLD={a:0xd8a820,b:0xffd84a,w:0xfff2c8,d:0x6e4a08},NTRING={a:0xffc83a,b:0xffe88a,w:0xffffff,d:0x8a5f08};   /* シオンレムゥ: リングは黒/金/白(NTC)。音符は跳ね返る前=青(NTBLUE、主色はFXB[45]と同じでスキン色の基準)、跳ね返った後=金(NTGOLD)、リング通過=白く光る金(NTRING+白芯と二重輪で跳ね返り金と区別)。敵側は赤 */
const nc6Pal=(id,foe)=>foe?NC6RED:id===38?QKC:id===39?GHC:id===40?MGC:id===41?WNC:id===43?HRC:id===44?SYC:id===45?NTC:SPC;
const nc6Foe=u=>!!(u&&typeof P0!=='undefined'&&P0&&u.team!==P0.team);
function nc6Fx(b,u,s,a){b.vk='nc6';b.m.visible=false;
 b.nc6={kind:(s.ntA||s.ntShard)?'note':(s.quakeA||s.quakeSup)?'quake':(s.magA||s.magSup)?'mag':s.windA?'wind':(s.wx||s.wxSup)?'solar':s.saya?'ice':s.shard?'shard':'split',big:!!(s.quakeSup||s.magSup||s.splitSup||s.supShard||s.wxSup||s.ntShard),wx:s.wxSup?'clear':(s.wxst||'cloudy')};
 if(b.nc6.kind==='quake')quakeCastFx(u,a,s);else if(b.nc6.kind==='mag'&&s.magSup)magCastFx(u,a,s)}
function nc6Tick(b,dt){const q=b.nc6;if(!q)return;const foe=nc6Foe(b.o),C=nc6Pal(b.o.c.id,foe),
 x=b.x,z=b.z,y=.92,L=dt*1.7,sp=Math.hypot(b.vx,b.vz)||1,dx=b.vx/sp,dz=b.vz/sp,a=Math.atan2(dz,dx),nx=-dz,nz=dx;
 if(q.kind==='quake'){const W=(b.wv||1.7)/2,big=q.big?1.35:1;   /* 地震波: 地面が割れながら隆起し、岩片と土煙が噴き上がる */
  /* 波の後ろに残る暗い地割れ(少し長く残る) */
  EP(1,TILE.crack,x,.045,z,0,0,0,L,W*2.1*big,W*2.1*big,C.d,C.d,.55,.55,0,0,a,0,0,2);
  EP(1,TILE.crack,x-dx*.55,.05,z-dz*.55,0,0,0,L,W*2.3,W*2.3,C.a,C.d,.4,.4,0,0,a+1.1,0,0,2);
  EP(1,TILE.blot,x-dx*.3,.04,z-dz*.3,0,0,0,L,W*2.6,W*2.6,0x2e1c0c,0x2e1c0c,.4,.4,0,0,a,0,0,2);
  /* 隆起する岩盤: 中央ほど高く、傾いてせり上がる */
  for(let k=-2;k<=2;k++){const px=x+nx*W*k/2,pz=z+nz*W*k/2,hh=(1-Math.abs(k)/3)*big;
   EP(1,TILE.hex,px,.16+.34*hh,pz,0,0,0,L,1.0*big,1.0*big,k%2?C.a:0x6e4520,C.d,.98,.98,0,0,a+k*.7,0,0,2);
   EP(1,TILE.hex,px,.34+.42*hh,pz,0,0,0,L,.62*big,.62*big,k%2?C.b:C.a,C.d,.97,.97,0,0,a-k*1.3,0,0,2);
   EP(1,TILE.shard,px,.5+.5*hh,pz,0,0,0,L,.5*big,.5*big,0x9a7a52,C.d,.95,.95,0,0,a+k*2.1,0,0,2)}
  /* 地割れの芯: 割れ目から琥珀の光が漏れる(敵側は赤熱) */
  EP(0,TILE.streak,x,.3,z,b.vx,0,b.vz,L,.62*big,.5*big,foe?0xff6a3a:0xff9a3a,foe?0xc01818:0x8a4a10,.8,.8,0,0,0,0,.3,0);
  EP(0,TILE.flare,x+dx*.5,.45,z+dz*.5,0,0,0,L,.9*big,1.7*big,foe?0xff8a5a:0xffb45a,C.a,.5,.5,0,0,lt*3,0,0,0);
  /* ずんどこの拍: 衝撃の輪が拍を刻む。必殺「聞こえませーん」は音波の輪が何重にも広がる */
  const beat=(lt*(q.big?2.6:3.4))%1;
  EP(0,TILE.ring,x,.1,z,0,0,0,L,(.5+beat*2.6*big)*2,(.5+beat*2.6*big)*2,C.b,C.b,.5*(1-beat),.5*(1-beat),0,0,0,0,0,0,0,2);
  if(q.big){const beat2=(lt*2.6+.5)%1;
   EP(0,TILE.ring,x,.12,z,0,0,0,L,(.5+beat2*3.4)*2,(.5+beat2*3.4)*2,C.w,C.w,.42*(1-beat2),.42*(1-beat2),0,0,0,0,0,0,0,2)}
  /* 波頭の土煙(濃い茶と薄い灰の二層) */
  EP(1,TILE.smoke,x,.42,z,0,0,0,L,W*2.2,W*2.2,0xa88868,0xa88868,.34,.34,0,0,lt*2,0,0,2);
  EP(1,TILE.smoke,x-dx*.5,.6,z-dz*.5,0,0,0,L,W*2.8,W*2.8,0xc8b096,0xc8b096,.22,.22,0,0,-lt*1.6,0,0,2);
  if(b.ta>.025){b.ta=0;
   /* 跳ねる岩片(重力で落ちる) */
   for(let i=0;i<N(3);i++)E(1,TILE.hex,x-dx*R(.1,.7)+nx*R(-W,W),R(.25,.7)*big,z-dz*R(.1,.7)+nz*R(-W,W),-b.vx*.05+nx*R(-1,1),R(2.2,4.6),-b.vz*.05+nz*R(-1,1),R(.5,.85),R(.3,.58)*big,.1,rnd()<.5?0x7a5230:C.a,C.d,.98,0,13,1.1,rnd()*TAU,R(-9,9),0,0);
   /* 小石と砂 */
   for(let i=0;i<N(4);i++)E(1,TILE.shard,x-dx*R(.2,.9)+nx*R(-W,W),R(.2,.8),z-dz*R(.2,.9)+nz*R(-W,W),-b.vx*.06+nx*R(-1.6,1.6),R(1.6,3.8),-b.vz*.06+nz*R(-1.6,1.6),R(.4,.7),R(.14,.3),.05,rnd()<.5?0xb89878:0x8a6a48,C.d,.95,0,14,1,rnd()*TAU,R(-11,11),0,0);
   /* 巻き上がる土煙 */
   E(1,TILE.smoke,x-dx*R(.3,1)+nx*R(-W,W),R(.3,.8),z-dz*R(.3,1)+nz*R(-W,W),-b.vx*.04,R(.5,1.3),-b.vz*.04,R(.7,1.1)*big,R(.6,1),R(1.6,2.4),0xbfa07c,0x9a8468,.4,0,-.5,1.25,rnd()*TAU,R(-1.6,1.6),0,0);
   E(1,TILE.smoke,x-dx*R(.5,1.3)+nx*R(-W,W),R(.5,1),z-dz*R(.5,1.3)+nz*R(-W,W),-b.vx*.03,R(.3,.9),-b.vz*.03,R(.9,1.4),R(.8,1.2),R(2,3),0xd8c8ae,0xb8a888,.26,0,-.4,1.3,rnd()*TAU,R(-1.2,1.2),0,0)}}
 else if(q.kind==='mag'){const rot=lt*9,big=q.big?1.3:1;   /* 蹄鉄磁石: 青い弧と銀の極が回り、火花を散らす */
  EP(0,TILE.glow,x,.06,z,0,0,0,L,1.5,1.5,C.a,C.a,.16,.16,0,0,0,0,0,0,0,2);
  EP(0,TILE.glow,x,y,z,0,0,0,L,1.9*big,1.9*big,C.a,C.b,.23,.23);
  EP(0,TILE.cres,x,y,z,0,0,0,L,1.45*big,1.45*big,C.a,C.d,.95,.95,0,0,a+2.35,0,0,0);
  EP(0,TILE.cres,x,y+.04,z,0,0,0,L,1.15*big,1.15*big,C.b,C.d,.9,.9,0,0,a+2.35,0,0,0);
  for(const sd of[-1,1]){const px=x+dx*.34*big+nx*.42*sd*big,pz=z+dz*.34*big+nz*.42*sd*big;
   EP(1,TILE.hex,px,y,pz,0,0,0,L,.52*big,.52*big,foe?C.w:0xd8dee8,C.d,.97,.97,0,0,a,0,0,2);
   EP(0,TILE.flare,px+dx*.22,y+.03,pz+dz*.22,0,0,0,L,.5*big,.5*big,C.w,C.b,.85,.85,0,0,rot*sd,0,0,0)}
  EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.5,.34,C.a,C.b,.85,.85,0,0,0,0,.22,0);
  /* マグネットボムのコア: 暗い鉄の芯が脈打ち、金属片が引き寄せられて周回する */
  const pulse=.9+.18*Math.sin(lt*14);
  EP(1,TILE.hex,x,y,z,0,0,0,L,.78*big*pulse,.78*big*pulse,foe?0x4a0d0d:0x1a2440,C.d,.97,.97,0,0,rot*.4,0,0,2);
  EP(0,TILE.flare,x,y+.05,z,0,0,0,L,.55*big*pulse,.55*big*pulse,C.w,C.b,.9,.9,0,0,-rot,0,0,0);
  for(let k=0;k<3;k++){const aa=rot*1.25+k*TAU/3,rr=.95*big;
   EP(1,TILE.shard,x+Math.cos(aa)*rr,y+Math.sin(aa*2)*.3,z+Math.sin(aa)*rr,0,0,0,L,.5,.5,k%2?(foe?C.w:0xd8dee8):C.b,C.d,.95,.95,0,0,aa+1.2,0,0,2);
   /* 極と金属片の間を走る電弧 */
   EP(0,TILE.streak,x+Math.cos(aa)*rr*.55,y+Math.sin(aa*2)*.15,z+Math.sin(aa)*rr*.55,Math.cos(aa)*6,0,Math.sin(aa)*6,L,.3,.16,C.w,C.b,.75,.75,0,0,0,0,.1,0)}
  if(q.big)EP(0,TILE.ring,x,.09,z,0,0,0,L,3.4,3.4,C.b,C.b,.4,.4,0,0,rot*.5,0,0,0,0,2);   /* ジオ・バスター: 大地を這う磁気の輪 */
  if(b.ta>.03){b.ta=0;
   E(0,TILE.shard,x-dx*R(.35,.95)+nx*R(-.4,.4),y+R(-.3,.35),z-dz*R(.35,.95)+nz*R(-.4,.4),-b.vx*.05,R(.2,.9),-b.vz*.05,R(.3,.5),.5,.07,rnd()<.5?C.b:C.a,C.d,.92,0,2.5,1.2,rnd()*TAU,R(-7,7),0,0);
   spk(x-dx*R(.3,1),y+R(-.4,.45),z-dz*R(.3,1),R(.16,.3),rnd()<.5?C.w:C.b,R(.28,.48),-b.vx*.04,R(.2,.9),-b.vz*.04)}}
 else if(q.kind==='wind'){const flap=Math.sin(lt*16)*.16;   /* 風の矢羽根: 翠の三日月が羽ばたき、帯のリボンがなびく */
  EP(0,TILE.glow,x,.06,z,0,0,0,L,1.45,1.45,C.a,C.a,.15,.15,0,0,0,0,0,0,0,2);
  EP(0,TILE.glow,x,y,z,0,0,0,L,1.75,1.75,C.a,C.b,.22,.22);
  for(const sd of[-1,1]){
   EP(0,TILE.cres,x-dx*.14+nx*.4*sd,y+.12+flap*sd,z-dz*.14+nz*.4*sd,0,0,0,L,1.15,1.15,C.b,C.d,.92,.92,0,0,a+sd*(1.75+flap),0,0,0);
   EP(0,TILE.cres,x-dx*.34+nx*.58*sd,y-.02+flap*1.4*sd,z-dz*.34+nz*.58*sd,0,0,0,L,.85,.85,C.a,C.d,.8,.8,0,0,a+sd*(2.05+flap),0,0,0)}
  EP(1,TILE.hex,x,y+.03,z,0,0,0,L,.72,.72,C.d,C.d,.92,.92,0,0,a,0,0,2);
  EP(0,TILE.flare,x+dx*.2,y+.05,z+dz*.2,0,0,0,L,.66,.66,C.b,C.a,.88,.88,0,0,lt*6,0,0,0);
  EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.52,.36,C.a,C.b,.85,.85,0,0,0,0,.24,0);
  EP(0,TILE.streak,x+nx*.3,y-.14,z+nz*.3,b.vx,0,b.vz,L,.3,.2,C.b,C.w,.6,.6,0,0,0,0,.3,0);
  EP(0,TILE.streak,x-nx*.3,y+.14,z-nz*.3,b.vx,0,b.vz,L,.3,.2,C.b,C.w,.6,.6,0,0,0,0,.3,0);
  /* ウィンディア: 風が渦を巻くリボンと、舞い上がる葉 */
  for(let k=0;k<3;k++){const aa=lt*11+k*TAU/3;
   EP(0,TILE.streak,x+Math.cos(aa)*.72,y+Math.sin(aa)*.42,z+Math.sin(aa)*.72,-Math.sin(aa)*7,Math.cos(aa)*2.4,Math.cos(aa)*7,L,.42,.24,k%2?C.b:C.w,C.a,.8,.8,0,0,0,0,.12,0);
   EP(1,TILE.shard,x+Math.cos(aa+1.4)*.95,y+Math.sin(aa+1.4)*.5,z+Math.sin(aa+1.4)*.95,0,0,0,L,.4,.4,foe?C.b:0x7ae85a,C.d,.92,.92,0,0,aa*1.6,0,0,2)}
  if(b.ta>.03){b.ta=0;
   E(1,TILE.shard,x-dx*R(.35,.95)+nx*R(-.55,.55),y+R(-.35,.4),z-dz*R(.35,.95)+nz*R(-.55,.55),-b.vx*.06+nx*R(-1,1),R(.6,1.8),-b.vz*.06+nz*R(-1,1),R(.4,.7),.36,.07,rnd()<.5?(foe?C.b:0x7ae85a):C.a,C.d,.92,0,1.2,1.15,rnd()*TAU,R(-9,9),0,0);
   E(0,TILE.shard,x-dx*R(.35,.95)+nx*R(-.4,.4),y+R(-.3,.35),z-dz*R(.35,.95)+nz*R(-.4,.4),-b.vx*.06,R(.2,.9),-b.vz*.06,R(.32,.55),.42,.07,rnd()<.5?C.b:C.a,C.d,.9,0,2,1.2,rnd()*TAU,R(-7,7),0,0);
   spk(x-dx*R(.3,1),y+R(-.4,.45),z-dz*R(.3,1),R(.18,.34),rnd()<.5?C.w:C.b,R(.3,.52),-b.vx*.04,R(.2,.9),-b.vz*.04)}}
 else if(q.kind==='split'){const rot=lt*6,big=q.big?1.4:1;   /* プリズム: 金色の三角結晶が回りながら進む */
  EP(0,TILE.glow,x,.06,z,0,0,0,L,1.6,1.6,C.a,C.a,.17,.17,0,0,0,0,0,0,0,2);
  EP(0,TILE.glow,x,y,z,0,0,0,L,2.1*big,2.1*big,C.a,C.b,.24,.24);
  EP(0,TILE.shard,x,y,z,0,0,0,L,1.5*big,1.5*big,C.a,C.d,.96,.96,0,0,rot,0,0,0);
  EP(0,TILE.shard,x,y+.05,z,0,0,0,L,1.05*big,1.05*big,C.b,C.d,.93,.93,0,0,-rot*1.3+1,0,0,0);
  EP(0,TILE.flare,x+dx*.24,y+.04,z+dz*.24,0,0,0,L,.8*big,.8*big,C.w,C.a,.9,.9,0,0,rot*1.6,0,0,0);
  for(let k=0;k<3;k++){const aa=rot*1.4+k*TAU/3;
   EP(0,TILE.shard,x+Math.cos(aa)*.62*big,y+Math.sin(aa*2)*.22,z+Math.sin(aa)*.62*big,0,0,0,L,.55,.55,k%2?C.b:C.w,C.d,.9,.9,0,0,aa,0,0,0)}
  EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.52,.36,C.a,C.b,.86,.86,0,0,0,0,.24,0);
  /* エヴォルヴショット: 全属性の色の破片がプリズムの周りを巡る(敵側は赤の濃淡) */
  const ELE=foe?[0xff3a30,0xff7a4a,0xffb08a,0xc01838]:[0x38d4ff,0xff5ad8,0x52e65a,0xff8a2b];
  for(let k=0;k<4;k++){const aa=-rot*1.7+k*TAU/4;
   EP(0,TILE.shard,x+Math.cos(aa)*1.02*big,y+Math.sin(aa*1.5)*.4,z+Math.sin(aa)*1.02*big,0,0,0,L,.52*big,.52*big,ELE[k],C.d,.94,.94,0,0,aa+1.1,0,0,0);
   EP(0,TILE.streak,x+Math.cos(aa)*.6*big,y+Math.sin(aa*1.5)*.22,z+Math.sin(aa)*.6*big,Math.cos(aa)*5,0,Math.sin(aa)*5,L,.3,.15,ELE[k],C.b,.7,.7,0,0,0,0,.1,0)}
  if(b.ta>.03){b.ta=0;
   E(0,TILE.shard,x-dx*R(.35,1)+nx*R(-.4,.4),y+R(-.32,.38),z-dz*R(.35,1)+nz*R(-.4,.4),-b.vx*.05,R(.15,.8),-b.vz*.05,R(.34,.58),.52,.07,foe?C.b:[C.b,C.a,0x38d4ff,0xff5ad8][Math.floor(rnd()*4)],C.d,.92,0,2,1.15,rnd()*TAU,R(-7,7),0,0);
   spk(x-dx*R(.3,1),y+R(-.4,.45),z-dz*R(.3,1),R(.17,.32),rnd()<.5?C.w:C.b,R(.3,.5),-b.vx*.04,R(.2,.9),-b.vz*.04)}}
 else if(q.kind==='note'){const gold=!!b.ntGold,shard=!!b.ntShard,k=(b.ntScale||1)*(shard?.62:1),bob=Math.sin(lt*9+x*2+z*2)*.07;
  const C=foe?NC6RED:gold?NTRING:(shard||b.ntN>0)?NTGOLD:NTBLUE;   /* 跳ね返る前=青 / 跳ね返った後と破片=金 / リング通過=白く光る金。敵側は赤 */
  /* 音符: 玉+符幹と旗。色は上のCで決まり、跳ね返りでkが大きくなる */
  EP(0,TILE.glow,x,.06,z,0,0,0,L,1.5*k,1.5*k,gold?C.a:C.d,gold?C.a:C.d,gold?.3:.14,gold?.3:.14,0,0,0,0,0,0,0,2);
  EP(0,TILE.glow,x,y+bob,z,0,0,0,L,(gold?2.3:1.7)*k,(gold?2.3:1.7)*k,gold?C.a:C.b,gold?C.w:C.a,gold?.34:.16,gold?.34:.16);
  EP(1,TILE.dot,x-nx*.1*k,y-.16*k+bob,z-nz*.1*k,0,0,0,L,.78*k,.78*k,C.d,C.d,.97,.97);
  EP(0,TILE.dot,x+nx*.08*k,y-.08*k+bob,z+nz*.08*k,0,0,0,L,.58*k,.58*k,C.a,C.w,.96,.96);
  EP(0,TILE.dot,x+dx*.16*k,y-.02*k+bob,z+dz*.16*k,0,0,0,L,.3*k,.3*k,gold?C.w:0xffffff,gold?C.a:C.b,.95,.95);
  EP(0,TILE.streak,x+nx*.3*k,y+.18*k+bob,z+nz*.3*k,0,.85*k,0,L,.17*k,.17*k,C.a,C.w,.95,.95,0,0,0,0,0,1);
  EP(0,TILE.cres,x+nx*.44*k,y+.52*k+bob,z+nz*.44*k,0,0,0,L,.72*k,.72*k,C.b,C.a,.94,.94,0,0,a+2.2+Math.sin(lt*7)*.24,0,0,0);
  EP(0,TILE.ring,x,y+bob,z,0,0,0,L,1.35*k,1.35*k,C.b,C.a,gold?.8:.4,gold?.8:.4,0,0,lt*3.4,0,0,0);
  if(gold){EP(0,TILE.ring,x,y+bob,z,0,0,0,L,1.75*k,1.75*k,0xffffff,0xffe88a,.65,.65,0,0,-lt*4.6,0,0,0);EP(0,TILE.flare,x+dx*.1*k,y+.05*k+bob,z+dz*.1*k,0,0,0,L,.85*k,.85*k,0xffffff,0xffc83a,.9,.9,0,0,lt*5,0,0,0)}   /* リング通過は白芯+二重輪で、跳ね返りの金と見分けられる */
  EP(0,TILE.streak,x,y+bob,z,b.vx,0,b.vz,L,.5*k,.34*k,gold?C.a:C.b,gold?C.w:C.a,.86,.86,0,0,0,0,.26,0);
  if(b.ta>.03){b.ta=0;
   E(1,TILE.dot,x-dx*R(.35,.95)+nx*R(-.35,.35),y+R(-.3,.35),z-dz*R(.35,.95)+nz*R(-.35,.35),-b.vx*.05,R(.15,.8),-b.vz*.05,R(.32,.55),.44*k,.07,C.a,C.d,.92,0,2.4,1.15,rnd()*TAU,R(-6,6),0,0);
   E(0,TILE.cres,x-dx*R(.3,.9)+nx*R(-.4,.4),y+R(-.25,.4),z-dz*R(.3,.9)+nz*R(-.4,.4),-b.vx*.05,R(.2,.9),-b.vz*.05,R(.34,.58),.5*k,.07,rnd()<.5?C.b:C.a,C.d,.9,0,2,1.15,rnd()*TAU,R(-7,7),0,0);
   spk(x-dx*R(.3,1),y+R(-.35,.45),z-dz*R(.3,1),R(.17,.32)*k,rnd()<.5?C.w:C.b,R(.3,.5),-b.vx*.04,R(.2,.9),-b.vz*.04)}}
 else if(q.kind==='ice'){const rot=lt*10;   /* さやかの氷の刃: 青白い結晶の刃が回転しながら飛び、氷の欠片の尾を引く */
  EP(0,TILE.glow,x,.06,z,0,0,0,L,1.45,1.45,C.a,C.a,.12,.12,0,0,0,0,0,0,0,2);
  EP(0,TILE.glow,x,y,z,0,0,0,L,1.65,1.65,C.a,C.b,.16,.16);
  EP(1,TILE.shard,x-dx*.1,y,z-dz*.1,0,0,0,L,1.9,1.9,C.d,C.d,.9,.9,0,0,a+rot*.5,0,0,2);   /* 暗い背面層 */
  EP(0,TILE.shard,x,y,z,0,0,0,L,1.6,1.6,C.a,C.d,.98,.98,0,0,a+rot*.5,0,0,0);
  EP(0,TILE.shard,x+dx*.12,y+.04,z+dz*.12,0,0,0,L,1.1,1.1,C.b,C.d,.96,.96,0,0,a-rot*.6,0,0,0);
  EP(0,TILE.snow,x,y+.06,z,0,0,0,L,.7,.7,C.w,C.a,.9,.9,0,0,rot,0,0,0);
  for(let k=0;k<3;k++){const aa=-rot*1.5+k*TAU/3;
   EP(0,TILE.shard,x+Math.cos(aa)*.66,y+Math.sin(aa)*.4,z+Math.sin(aa)*.66,0,0,0,L,.5,.5,k%2?C.b:C.a,C.d,.93,.93,0,0,aa+1.1,0,0,0)}
  EP(0,TILE.cres,x,y+.02,z,0,0,0,L,1.85,1.85,C.b,C.d,.95,.95,0,0,a+rot*.5+2.2,0,0,0);   /* 三日月の刃の輪郭 */
  EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.62,.36,C.a,C.b,.8,.8,0,0,0,0,.34,0);
  if(b.ta>.028){b.ta=0;
   E(0,TILE.shard,x-dx*R(.35,1)+nx*R(-.42,.42),y+R(-.35,.45),z-dz*R(.35,1)+nz*R(-.42,.42),-b.vx*.05,R(.2,1),-b.vz*.05,R(.36,.6),.46,.06,rnd()<.5?C.b:C.w,C.d,.94,0,3,1.1,rnd()*TAU,R(-9,9),0,0);
   spk(x-dx*R(.3,1),y+R(-.4,.5),z-dz*R(.3,1),R(.16,.3),rnd()<.5?C.w:C.b,R(.28,.5),-b.vx*.04,R(.2,.9),-b.vz*.04)}}
 else if(q.kind==='solar'){const rot=lt*7,wx=q.wx||'cloudy',big=q.big?2.15:wx==='clear'?1.3:wx==='sunny'?1.15:wx==='rain'?.72:.92;
  /* ハレ女ソーラーショット: 日差しの柱＋回るひまわりの花びら＋光条。天気で太さ・明るさが変わる(雨=細く青灰に沈む) */
  const dim=wx==='rain'&&!foe,CA=dim?0xc8a868:C.a,CB=dim?0xd8c8a0:C.b;
  EP(0,TILE.glow,x,.06,z,0,0,0,L,1.7*big,1.7*big,CA,CA,.16,.16,0,0,0,0,0,0,0,2);
  EP(0,TILE.glow,x,y,z,0,0,0,L,2.3*big,2.3*big,CA,CB,.26,.26);
  /* 日差しの芯: 進行方向へ伸びる太い光の柱(白芯に頼らず金〜橙のグラデーション) */
  EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.72*big,.5*big,CA,CB,.92,.92,0,0,0,0,.3,0);
  EP(0,TILE.streak,x+nx*.22*big,y+.16,z+nz*.22*big,b.vx,0,b.vz,L,.4*big,.26*big,CA,CB,.7,.7,0,0,0,0,.38,0);
  EP(0,TILE.streak,x-nx*.22*big,y-.16,z-nz*.22*big,b.vx,0,b.vz,L,.4*big,.26*big,CA,CB,.7,.7,0,0,0,0,.38,0);
  /* 太陽の円盤と回転する花びら(ひまわり) */
  EP(0,TILE.flare,x+dx*.18,y+.03,z+dz*.18,0,0,0,L,.5*big,.5*big,CB,CA,.55,.55,0,0,rot,0,0,0);
  EP(1,TILE.hex,x+dx*.1,y,z+dz*.1,0,0,0,L,.62*big,.62*big,foe?C.d:0x8a5a18,C.d,.96,.96,0,0,-rot*.6,0,0,2);
  const np=q.big?18:wx==='rain'?6:9;
  for(let k=0;k<np;k++){const aa=rot+k*TAU/np,rr=.88*big;
   EP(0,TILE.shard,x+Math.cos(aa)*rr,y+Math.sin(aa)*rr*.72,z+Math.sin(aa)*rr*.55,0,0,0,L,.74*big,.74*big,k%2?CB:CA,C.d,.95,0,0,0,aa+1.2,0,0,0)}
  /* 光条: 太陽から放射する細い筋 */
  for(let k=0;k<4;k++){const aa=-rot*1.4+k*TAU/4;
   EP(0,TILE.streak,x+Math.cos(aa)*.5*big,y+Math.sin(aa)*.36*big,z+Math.sin(aa)*.5*big,Math.cos(aa)*6,Math.sin(aa)*2.4,Math.sin(aa)*6,L,.34*big,.15*big,CB,CA,.8,.8,0,0,0,0,.1,0)}
  if(q.big||wx==='clear'){EP(0,TILE.ring,x,.09,z,0,0,0,L,3.6*big,3.6*big,CB,CB,.5,.5,0,0,rot*.5,0,0,0,0,2);if(q.big)EP(0,TILE.ring,x,.11,z,0,0,0,L,2.4*big,2.4*big,C.w,C.w,.45,.45,0,0,-rot*.8,0,0,0,0,2)}
  if(b.ta>(q.big?.016:.028)){b.ta=0;
   E(0,TILE.shard,x-dx*R(.35,1)+nx*R(-.45,.45),y+R(-.35,.45),z-dz*R(.35,1)+nz*R(-.45,.45),-b.vx*.05,R(.3,1.2),-b.vz*.05,R(.36,.6),.5*big,.07,rnd()<.5?CB:CA,C.d,.93,0,2.2,1.15,rnd()*TAU,R(-8,8),0,0);
   spk(x-dx*R(.3,1.1),y+R(-.45,.5),z-dz*R(.3,1.1),R(.18,.34)*big,rnd()<.5?C.w:CB,R(.3,.52),-b.vx*.04,R(.3,1),-b.vz*.04);
   if(wx==='rain'&&!foe)E(0,TILE.streak,x+R(-.7,.7),y+R(.2,.9),z+R(-.7,.7),-.6,-7,.2,R(.22,.34),.16,.05,0xa8c8e8,0x6a8ab8,.7,0,0,0,0,0,0,.05,0)}}
 else{const rot=lt*10;   /* 分裂した破片: 全属性の色を帯びた小さな三角の破片 */
  const ELE2=foe?[0xff3a30,0xff7a4a,0xffb08a]:[0x38d4ff,0xff5ad8,0x52e65a,0xff8a2b,0xf0c83a];
  EP(0,TILE.shard,x-dx*.42,y+.1,z-dz*.42,0,0,0,L,.6,.6,ELE2[Math.floor(lt*7+x*3+z*5)%ELE2.length],C.d,.85,.85,0,0,-rot*.7,0,0,0);
  EP(0,TILE.glow,x,y,z,0,0,0,L,1.25,1.25,C.a,C.b,.2,.2);
  EP(0,TILE.shard,x,y,z,0,0,0,L,.95,.95,C.a,C.d,.96,.96,0,0,a+rot*.4,0,0,0);
  EP(0,TILE.shard,x+dx*.1,y+.04,z+dz*.1,0,0,0,L,.62,.62,C.b,C.d,.92,.92,0,0,a-rot*.5,0,0,0);
  EP(0,TILE.streak,x,y,z,b.vx,0,b.vz,L,.44,.3,C.a,C.b,.86,.86,0,0,0,0,.2,0);
  if(b.ta>.03){b.ta=0;
   spk(x-dx*R(.25,.8),y+R(-.3,.35),z-dz*R(.25,.8),R(.15,.28),rnd()<.5?C.w:C.b,R(.26,.44),-b.vx*.04,R(.15,.7),-b.vz*.04)}}}
function nc6Pop(b,wall){const foe=nc6Foe(b.o),C=nc6Pal(b.o?b.o.c.id:42,foe),x=b.x,z=b.z,kind=b.nc6?b.nc6.kind:'';
 if(kind!=='quake'){E(0,TILE.flare,x,.94,z,0,0,0,.18,1.35,2.9,C.b,C.a,.9,0,0,0,rnd()*TAU,0,0,0);
 ring(x,z,.16,1.9,.4,C.a,.92);ring(x,z,.11,1.3,.55,C.b,.68,.11)}
 if(kind==='quake'){const big=b.nc6&&b.nc6.big?1.4:1;
  /* 着弾/終端: 地割れが放射状に走り、岩片と土煙が噴き上がる */
  E(1,TILE.crack,x,.045,z,0,0,0,1.1,1.9*big,2.6*big,C.d,C.d,.6,0,0,0,rnd()*TAU,0,0,2);
  E(1,TILE.crack,x,.05,z,0,0,0,.9,1.9*big,2.8*big,C.a,C.d,.6,0,0,0,rnd()*TAU,0,0,2);
  E(1,TILE.blot,x,.04,z,0,0,0,1.2,2.4*big,2.6*big,0x2e1c0c,0x2e1c0c,.45,0,0,0,rnd()*TAU,0,0,2);
  for(let i=0,n=N(12);i<n;i++){const a=i/n*TAU+R(-.25,.25);
   E(1,TILE.hex,x,.35,z,Math.cos(a)*R(1.4,3.4)*big,R(2,4.6),Math.sin(a)*R(1.4,3.4)*big,R(.5,.9),R(.32,.6)*big,.1,i%2?0x7a5230:C.a,C.d,.98,0,13,1.1,a,R(-9,9),0,0)}
  for(let i=0,n=N(10);i<n;i++){const a=rnd()*TAU;
   E(1,TILE.shard,x,.3,z,Math.cos(a)*R(2,5),R(2.4,5.4),Math.sin(a)*R(2,5),R(.45,.8),R(.15,.32),.05,rnd()<.5?0xb89878:0x8a6a48,C.d,.95,0,14,1,rnd()*TAU,R(-11,11),0,0)}
  smoke(x,.5,z,0xbfa07c,10,1.5*big,1.1,2.8,.42);smoke(x,.8,z,0xd8c8ae,7,1.9*big,1.4,2,.26);debris(x,z,10,C.d)}
 else if(kind==='mag'){for(let i=0,n=N(9);i<n;i++){const a=i/9*TAU+R(-.2,.2);
   E(0,TILE.cres,x,.95,z,Math.cos(a)*R(1.7,3.3),R(.9,2.6),Math.sin(a)*R(1.7,3.3),R(.42,.68),.68,.08,i%2?C.b:C.a,C.d,.94,0,2.5,1.2,a+1.2,R(-6,6),0,0)}
  /* マグネットボム着弾: 金属片が中心へ吸い寄せられ、電弧が弾ける */
  for(let i=0,n=N(8);i<n;i++){const a=i/n*TAU+R(-.3,.3),rr=R(1.1,1.7);
   E(1,TILE.shard,x+Math.cos(a)*rr,R(.5,1.4),z+Math.sin(a)*rr,-Math.cos(a)*R(3,5),R(.4,1.2),-Math.sin(a)*R(3,5),R(.3,.5),.44,.08,i%2?(foe?C.w:0xd8dee8):C.b,C.d,.96,0,1,1.1,a,R(-8,8),0,0);
   E(0,TILE.streak,x+Math.cos(a)*rr*.6,.95,z+Math.sin(a)*rr*.6,-Math.cos(a)*7,R(-1,1),-Math.sin(a)*7,R(.2,.36),.3,.14,C.w,C.b,.9,0,0,0,0,0,.09,0)}}
 else if(kind==='wind'){for(let i=0,n=N(9);i<n;i++){const a=i/9*TAU+R(-.2,.2);
   E(0,TILE.cres,x,.92,z,Math.cos(a)*R(1.9,3.6),R(1,2.8),Math.sin(a)*R(1.9,3.6),R(.4,.65),.66,.08,i%2?C.b:C.a,C.d,.94,0,4,1.2,a,R(-7,7),0,0)}
  /* ウィンディア着弾: 葉と風のリボンが渦を巻いて舞い上がる */
  for(let i=0,n=N(8);i<n;i++){const a=i/n*TAU;
   E(1,TILE.shard,x+Math.cos(a)*.7,R(.4,1),z+Math.sin(a)*.7,-Math.sin(a)*R(2.4,4),R(1.6,3.2),Math.cos(a)*R(2.4,4),R(.45,.75),.38,.07,i%2?(foe?C.b:0x7ae85a):C.a,C.d,.93,0,1.4,1.1,a,R(-9,9),0,0);
   E(0,TILE.streak,x+Math.cos(a)*.5,.9,z+Math.sin(a)*.5,-Math.sin(a)*6,R(.8,2),Math.cos(a)*6,R(.26,.44),.36,.16,C.b,C.w,.85,0,1,1.1,0,0,.1,0)}}
 else if(kind==='ice'){for(let i=0,n=N(14);i<n;i++){const a=i/n*TAU+R(-.2,.2);
   E(0,TILE.shard,x,.95,z,Math.cos(a)*R(2,4),R(.9,3),Math.sin(a)*R(2,4),R(.4,.66),.62,.07,i%2?C.b:C.w,C.d,.97,0,3.2,1.1,a,R(-9,9),0,0)}
  E(0,TILE.snow,x,.96,z,0,0,0,.36,.95,.3,C.w,C.a,.95,0,0,1,rnd()*TAU,3,0,0);
  for(let i=0,n=N(7);i<n;i++){const a=rnd()*TAU;spk(x+Math.cos(a)*R(.2,.9),R(.5,1.5),z+Math.sin(a)*R(.2,.9),R(.2,.38),rnd()<.5?C.w:C.b,R(.34,.58),Math.cos(a)*1.1,R(.7,1.9),Math.sin(a)*1.1)}}
 else if(kind==='solar'){const big=b.nc6&&b.nc6.big?2.2:b.nc6&&b.nc6.wx==='clear'?1.3:b.nc6&&b.nc6.wx==='sunny'?1.15:b.nc6&&b.nc6.wx==='rain'?.75:.95;
  /* 日差し着弾: ひまわりの花びらが放射状に散り、光の輪が広がる */
  for(let i=0,n=N(big>1.8?28:big>1.2?16:12);i<n;i++){const a=i/n*TAU+R(-.2,.2);
   E(0,TILE.shard,x,.95,z,Math.cos(a)*R(1.9,3.9)*big,R(1,3)*(big>1.8?1.6:1),Math.sin(a)*R(1.9,3.9)*big,R(.42,.68),.66*big,.08,i%2?C.b:C.a,C.d,.97,0,2.4,1.15,a,R(-7,7),0,0)}
  for(let i=0,n=N(8);i<n;i++){const a=rnd()*TAU;
   spk(x+Math.cos(a)*R(.2,1)*big,R(.5,1.5),z+Math.sin(a)*R(.2,1)*big,R(.24,.42)*big,rnd()<.5?C.w:C.b,R(.36,.6),Math.cos(a)*1.2,R(.8,2),Math.sin(a)*1.2)}
  E(0,TILE.flare,x,.96,z,0,0,0,.22,2.2*big,2.2*big,C.w,C.a,.9,0,0,0,rnd()*TAU,0,0,0);
  ring(x,z,.2,2.6*big,.55,C.a,.95);ring(x,z,.12,1.7*big,.7,C.b,.8,.1);if(big>1.8){ring(x,z,.3,3.8*big,.6,C.w,.65,.14);flash(x,z,C.a,2.8);burst(x,.95,z,C.b,30);sparks(x,.95,z,C.w,26,11,8,.07)}}
 else if(kind==='note'){const gold=!!b.ntGold,k=(b.ntScale||1)*(b.ntShard?.62:1);const C=foe?NC6RED:gold?NTRING:(b.ntShard||b.ntN>0)?NTGOLD:NTBLUE;
  for(let i=0,n=N(gold?16:11);i<n;i++){const a=i/n*TAU+R(-.2,.2);
   E(1,TILE.dot,x,.92,z,Math.cos(a)*R(1.7,3.6)*k,R(.9,3),Math.sin(a)*R(1.7,3.6)*k,R(.4,.66),.5*k,.07,C.a,C.d,.95,0,3,1.12,a,R(-7,7),0,0);
   E(0,TILE.cres,x,.95,z,Math.cos(a)*R(1.4,3.2)*k,R(1,3.2),Math.sin(a)*R(1.4,3.2)*k,R(.42,.68),.6*k,.07,gold?C.a:(i%2?C.b:C.a),C.d,.95,0,2.6,1.15,a+1.3,R(-8,8),0,0)}
  for(let i=0,n=N(7);i<n;i++){const a=rnd()*TAU;spk(x+Math.cos(a)*R(.2,.9),R(.5,1.5),z+Math.sin(a)*R(.2,.9),R(.2,.38)*k,rnd()<.5?C.w:C.b,R(.34,.58),Math.cos(a)*1.1,R(.7,1.9),Math.sin(a)*1.1)}}
 else{const ELE3=foe?[0xff3a30,0xff7a4a,0xffb08a,0xc01838]:[0x38d4ff,0xff5ad8,0x52e65a,0xff8a2b,0xf0c83a];
  for(let i=0,n=N(12);i<n;i++){const a=i/n*TAU+R(-.2,.2);
   E(0,TILE.shard,x,.95,z,Math.cos(a)*R(1.8,3.8),R(1,3),Math.sin(a)*R(1.8,3.8),R(.4,.66),.64,.08,ELE3[i%ELE3.length],C.d,.95,0,2.5,1.15,a,R(-7,7),0,0)}}
 burst(x,.92,z,C.a,12);sparks(x,.95,z,C.b,10,7.5,5,.06);flash(x,z,C.a,.95)}
/* ドドン: 地面を叩く瞬間 */
function quakeCastFx(u,a,s){const C=nc6Pal(38,nc6Foe(u)),big=s.quakeSup?1.5:1,x=u.x+Math.cos(a)*.7,z=u.z+Math.sin(a)*.7;
 /* 地面を叩く瞬間: 放射状の地割れ、隆起する岩盤、岩片と土煙 */
 E(1,TILE.crack,x,.045,z,0,0,0,1.1,2.3*big,3.2*big,C.d,C.d,.62,0,0,0,a,0,0,2);
 E(1,TILE.crack,x,.05,z,0,0,0,.9,2.3*big,3.4*big,C.a,C.d,.6,0,0,0,a+1.05,0,0,2);
 E(1,TILE.blot,x,.04,z,0,0,0,1.2,2.6*big,2.8*big,0x2e1c0c,0x2e1c0c,.45,0,0,0,a,0,0,2);
 for(let k=-2;k<=2;k++){const px=x-Math.sin(a)*.55*k*big,pz=z+Math.cos(a)*.55*k*big,hh=(1-Math.abs(k)/3)*big;
  E(1,TILE.hex,px,.2+.4*hh,pz,Math.cos(a)*R(.4,1.2),R(1,2.2),Math.sin(a)*R(.4,1.2),R(.45,.7),R(.55,.85)*big,.12,k%2?C.a:0x6e4520,C.d,.98,0,12,1.1,a+k*.8,R(-6,6),0,0)}
 for(let i=0,n=N(14);i<n;i++){const aa=a+(i/(n-1)-.5)*1.9;
  E(1,TILE.hex,x,.4,z,Math.cos(aa)*R(1.6,3.8)*big,R(2.2,4.8),Math.sin(aa)*R(1.6,3.8)*big,R(.5,.9),R(.3,.58)*big,.1,i%2?0x7a5230:C.a,C.d,.98,0,13,1.1,aa,R(-9,9),0,0)}
 for(let i=0,n=N(10);i<n;i++){const aa=a+R(-.9,.9);
  E(1,TILE.shard,x,.3,z,Math.cos(aa)*R(2.2,5),R(2.4,5.6),Math.sin(aa)*R(2.2,5),R(.45,.8),R(.14,.3),.05,rnd()<.5?0xb89878:0x8a6a48,C.d,.95,0,14,1,rnd()*TAU,R(-11,11),0,0)}
 smoke(x,.5,z,0xbfa07c,11,1.6*big,1.1,3,.44);smoke(x,.85,z,0xd8c8ae,7,2.1*big,1.5,2.2,.26);debris(x,z,11,C.d);
 /* ずんどこの衝撃輪。必殺「聞こえませーん」は音波の輪が何重にも広がる */
 ring(x,z,.3,2.8*big,.5,C.b,.85);ring(x,z,.2,1.9*big,.65,C.a,.7,.11);
 if(s.quakeSup){ring(x,z,.4,4.2,.62,C.w,.6,.12);ring(x,z,.25,3.2,.8,C.b,.55,.13);
  E(0,TILE.rays,x,.14,z,0,0,0,.45,2.2,5.2,C.b,C.a,.7,0,0,0,a,0,0,2)}
 flash(x,z,0xc89858,.7*big);
 if(u.isP)shake=Math.max(shake,s.quakeSup?.34:.2)}
/* 近接の振り(スペクタの爪の三日月) */
function meleeCastFx(u,ang,s){hueU(u,()=>meleeCastFx0(u,ang,s))}   /* 通常攻撃なのでスキンの色をかける */
function meleeCastFx0(u,ang,s){const C=nc6Pal(u.c.id,nc6Foe(u)),foe=nc6Foe(u),ca=Math.cos(ang),sa=Math.sin(ang),nx=-sa,nz=ca;
 /* シャドークロー: 紫黒の影の爪が4本、空間を切り裂く。明るい刃先と暗い影の二層 */
 ring(u.x,u.z,.15,2.2,.42,C.a,.85);
 for(let k=0;k<4;k++){const off=(k-1.5)*.52,px=u.x+ca*1.55+nx*off,pz=u.z+sa*1.55+nz*off;
  /* 影の爪本体(暗い紫黒) */
  E(1,TILE.cres,px,.95,pz,ca*4.6,R(-.2,.5),sa*4.6,R(.34,.5),2.3,.5,C.d,foe?0x30060a:0x0a0418,.96,0,1.5,1.05,ang+2.35,R(-3,3),0,0);
  /* 刃先の光(紫の閃光) */
  E(0,TILE.cres,px+ca*.35,1.02,pz+sa*.35,ca*5.2,R(-.1,.6),sa*5.2,R(.3,.44),1.85,.34,C.b,C.a,.97,0,2,1.1,ang+2.35,R(-3,3),0,0);
  /* 切り裂く筋 */
  E(0,TILE.streak,px,1.0,pz,ca*9,0,sa*9,R(.2,.34),.5,.2,C.w,C.b,.9,0,0,0,0,0,.16,0);
  /* 地面に残る爪痕 */
  E(1,TILE.crack,u.x+ca*1.9+nx*off,.05,u.z+sa*1.9+nz*off,0,0,0,R(.8,1.2),.85,2.1,C.d,C.d,.75,0,0,0,ang,0,0,2)}
 /* 影の霧が遅れて漂う */
 for(let i=0,n=N(7);i<n;i++){const aa=ang+R(-.8,.8),d=R(.8,2.4);
  E(1,TILE.smoke,u.x+Math.cos(aa)*d,R(.4,1.2),u.z+Math.sin(aa)*d,Math.cos(aa)*1.4,R(.3,.9),Math.sin(aa)*1.4,R(.6,1),.7,1.5,foe?0x3a0d14:0x1c1038,C.d,.5,0,-.4,1.3,rnd()*TAU,R(-1.5,1.5),0,0)}
 for(let i=0,n=N(8);i<n;i++){const aa=ang+(i/(n-1)-.5)*s.spr,d=s.rng*(.55+.4*Math.cos((i/(n-1)-.5)*PI));
  E(0,TILE.cres,u.x+Math.cos(aa)*d,.88,u.z+Math.sin(aa)*d,Math.cos(aa)*3.2,R(.2,1),Math.sin(aa)*3.2,R(.3,.48),.85,.08,i%2?C.b:C.a,C.d,.95,0,2.5,1.2,aa+1.2,R(-6,6),0,0)}
 flash(u.x,u.z,C.a,.98)}
/* スペクタ: すり抜けの霧と残像 */
function ghSupFx(u){const C=nc6Pal(39,u.team!==P0.team),foe=u.team!==P0.team;
 /* フェイズナイト: 夜の帳が降り、影に溶けて壁を抜ける */
 ring(u.x,u.z,.18,2.9,.5,C.a,.94);ring(u.x,u.z,.12,2.05,.68,C.b,.7,.11);
 E(1,TILE.blot,u.x,.04,u.z,0,0,0,1.1,3.4,3.8,foe?0x2a060c:0x0d0620,foe?0x2a060c:0x0d0620,.62,0,0,0,rnd()*TAU,0,0,2);
 E(0,TILE.cres,u.x,1.7,u.z,0,.8,0,.85,1.5,.4,C.w,C.b,.95,0,-.5,1.1,u.dir+2.2,1.2,0,0);
 for(let i=0,n=N(10);i<n;i++){const a=rnd()*TAU;
  E(0,TILE.star,u.x+Math.cos(a)*R(.6,1.6),R(.8,2.1),u.z+Math.sin(a)*R(.6,1.6),R(-.4,.4),R(.5,1.4),R(-.4,.4),R(.5,.9),.34,.06,C.w,C.b,.92,0,0,.7,rnd()*TAU,R(-4,4),0,0)}
 for(let i=0,n=N(14);i<n;i++){const a=i/n*TAU;
  E(0,TILE.cres,u.x,.9,u.z,Math.cos(a)*R(1.6,3.2),R(.8,2.4),Math.sin(a)*R(1.6,3.2),R(.5,.8),.85,.08,i%2?C.b:C.a,C.d,.92,0,2.5,1.2,a+1.2,R(-5,5),0,0)}
 smoke(u.x,.7,u.z,C.d,9,1.3,1,2,.45);burst(u.x,.95,u.z,C.b,15);flash(u.x,u.z,C.a,1.15)}
function ghTickFx(u,dt){const C=nc6Pal(39,u.team!==P0.team),L=dt*1.7;
 EP(0,TILE.glow,u.x,.06,u.z,0,0,0,L,1.9,1.9,C.a,C.a,.2,.2,0,0,0,0,0,0,0,2);
 EP(0,TILE.ring,u.x,.09,u.z,0,0,0,L,1.65,1.65,C.b,C.a,.42,.42,0,0,lt*3.4,0,0,0,2);
 EP(1,TILE.blot,u.x,.04,u.z,0,0,0,L,2.3,2.3,u.team!==P0.team?0x2a060c:0x0d0620,u.team!==P0.team?0x2a060c:0x0d0620,.5,.5,0,0,lt*1.4,0,0,2);   /* 足元の影だまり */
 for(const sd of[-1,1])EP(0,TILE.cres,u.x+Math.cos(u.dir+sd*2.2)*.62,.95+Math.sin(lt*7+sd)*.14,u.z+Math.sin(u.dir+sd*2.2)*.62,0,0,0,L,1.05,1.05,sd<0?C.a:C.b,C.d,.88,.88,0,0,u.dir+sd*1.9,0,0,0);
 if(rnd()<dt*30){
  E(1,TILE.smoke,u.x+R(-.4,.4),R(.35,1.15),u.z+R(-.4,.4),R(-.5,.5),R(.3,1),R(-.5,.5),R(.55,.9),.55,1.25,C.d,C.a,.42,0,-.4,1.3,rnd()*TAU,R(-1.5,1.5),0,0);
  spk(u.x+R(-.5,.5),R(.5,1.4),u.z+R(-.5,.5),R(.16,.32),rnd()<.5?C.w:C.b,R(.3,.55),0,R(.4,1),0)}}
function ghEndFx(u){const C=nc6Pal(39,u.team!==P0.team);
 /* 実体に戻る: 影の爪が交差してほどける */
 ring(u.x,u.z,.16,2.1,.44,C.b,.93);ring(u.x,u.z,.11,1.45,.6,C.a,.7,.11);
 for(const sd of[-1,1])E(1,TILE.cres,u.x,.95,u.z,Math.cos(u.dir+sd*1.1)*2.6,R(.2,.8),Math.sin(u.dir+sd*1.1)*2.6,R(.4,.6),1.7,.36,C.d,C.a,.94,0,1.5,1.05,u.dir+sd*2.4,R(-3,3),0,0);
 E(0,TILE.flare,u.x,.95,u.z,0,0,0,.19,1.3,2.8,C.w,C.a,.92,0,0,0,rnd()*TAU,0,0,0);
 smoke(u.x,.6,u.z,C.d,6,1.1,.8,1.8,.4);burst(u.x,.9,u.z,C.b,12);flash(u.x,u.z,C.a,.95)}
/* マグナ: 磁石が付く・引き合う・ぶつかる */
function magCastFx(u,a,s){const C=nc6Pal(40,nc6Foe(u));
 ring(u.x,u.z,.18,3.1,.5,C.a,.94);ring(u.x,u.z,.12,2.2,.68,C.b,.7,.11);
 E(0,TILE.flare,u.x,1.02,u.z,0,0,0,.26,1.85,4.1,C.w,C.a,.94,0,0,0,rnd()*TAU,0,0,0);
 for(let i=0,n=N(16);i<n;i++){const aa=a+(i/(n-1)-.5)*s.spr,d=1.2+(i%5)*1.3;
  E(0,TILE.cres,u.x+Math.cos(aa)*d,.92,u.z+Math.sin(aa)*d,Math.cos(aa)*1.8,R(.6,1.7),Math.sin(aa)*1.8,R(.45,.72),.8,.08,i%2?C.b:C.a,C.d,.94,0,2.5,1.15,aa+1.2,R(-5,5),0,0)}
 /* ジオ・バスター: 大地の磁気が集まり、金属片が渦を巻いて集束する */
 for(let i=0,n=N(12);i<n;i++){const aa=i/n*TAU,rr=R(1.6,2.6);
  E(1,TILE.shard,u.x+Math.cos(aa)*rr,R(.4,1.5),u.z+Math.sin(aa)*rr,-Math.sin(aa)*R(3,5)-Math.cos(aa)*2,R(.8,2),Math.cos(aa)*R(3,5)-Math.sin(aa)*2,R(.45,.75),.5,.08,i%2?(nc6Foe(u)?C.w:0xd8dee8):C.b,C.d,.96,0,1.2,1.1,aa,R(-8,8),0,0)}
 E(1,TILE.crack,u.x,.05,u.z,0,0,0,1,3.2,3.6,C.d,C.d,.55,0,0,0,a,0,0,2);
 burst(u.x,.95,u.z,C.b,18);sparks(u.x,1,u.z,C.w,12,7,6,.06);flash(u.x,u.z,C.a,1.3)}
function magHitFx(e,o,sup){if(sup)magHitFx0(e,o);else hueU(o,()=>magHitFx0(e,o))}   /* 通常攻撃の磁石だけスキンの色 */
function magHitFx0(e,o){const C=nc6Pal(40,nc6Foe(o));
 ring(e.x,e.z,.16,2.2,.46,C.a,.94);ring(e.x,e.z,.11,1.5,.62,C.b,.7,.11);
 for(let i=0;i<6;i++){const a=i/6*TAU;
  E(0,TILE.cres,e.x+Math.cos(a)*.72,.9,e.z+Math.sin(a)*.72,Math.cos(a)*.8,R(1.2,2.4),Math.sin(a)*.8,R(.5,.78),.76,.09,i%2?C.b:C.a,C.d,.94,0,2.5,1.15,a+1.2,R(-4,4),0,0)}
 /* 吸着の瞬間: 金属片と電弧が中心へ吸い込まれる */
 for(let i=0,n=N(7);i<n;i++){const a=i/n*TAU+R(-.3,.3),rr=R(.9,1.4);
  E(1,TILE.shard,e.x+Math.cos(a)*rr,R(.5,1.4),e.z+Math.sin(a)*rr,-Math.cos(a)*R(2.6,4.4),R(.3,1),-Math.sin(a)*R(2.6,4.4),R(.28,.46),.42,.08,i%2?(nc6Foe(o)?C.w:0xd8dee8):C.b,C.d,.96,0,1,1.1,a,R(-8,8),0,0)}
 burst(e.x,.92,e.z,C.b,14);sparks(e.x,1,e.z,C.w,10,6.5,5,.055);flash(e.x,e.z,C.a,1.05)}
function magTickFx(u,dt){if(u.magSup)magTickFx0(u,dt);else hueU(u.magO,()=>magTickFx0(u,dt))}
function magTickFx0(u,dt){const foe=u.magTeam!=null&&typeof P0!=='undefined'&&P0&&u.magTeam!==P0.team,C=nc6Pal(40,foe),L=dt*1.7,rot=lt*5.5;
 EP(0,TILE.glow,u.x,.06,u.z,0,0,0,L,2.0,2.0,C.a,C.a,.2,.2,0,0,0,0,0,0,0,2);
 EP(0,TILE.ring,u.x,.09,u.z,0,0,0,L,1.75,1.75,C.a,C.b,.5,.5,0,0,rot,0,0,0,2);
 for(let k=0;k<2;k++){const aa=rot*.8+k*PI;
  EP(0,TILE.cres,u.x+Math.cos(aa)*.78,.95+Math.sin(lt*7+k*2)*.16,u.z+Math.sin(aa)*.78,0,0,0,L,.95,.95,k?C.b:C.a,C.d,.93,.93,0,0,aa+1.2,0,0,0);
  EP(1,TILE.hex,u.x+Math.cos(aa+.9)*.78,.8,u.z+Math.sin(aa+.9)*.78,0,0,0,L,.44,.44,foe?C.w:0xd8dee8,C.d,.95,.95,0,0,aa,0,0,2)}
 if(rnd()<dt*16)spk(u.x+R(-.7,.7),R(.4,1.5),u.z+R(-.7,.7),R(.15,.3),rnd()<.5?C.w:C.b,R(.28,.5),0,R(.4,1),0)}
function magClangFx(x,z,foe,o,sup){if(sup||!o)magClangFx0(x,z,foe);else hueU(o,()=>magClangFx0(x,z,foe))}
function magClangFx0(x,z,foe){const C=nc6Pal(40,foe);
 ring(x,z,.18,3,.5,C.a,.95);ring(x,z,.12,2.1,.66,C.b,.72,.1);
 E(0,TILE.flare,x,1,z,0,0,0,.24,1.9,4.2,C.w,C.a,.97,0,0,0,rnd()*TAU,0,0,0);
 for(let i=0,n=N(14);i<n;i++){const a=i/n*TAU+R(-.2,.2);
  E(0,TILE.cres,x,.92,z,Math.cos(a)*R(2,4.2),R(1,2.8),Math.sin(a)*R(2,4.2),R(.45,.75),.66,.08,i%2?C.b:C.a,C.d,.95,0,2.5,1.15,a+1.2,R(-6,6),0,0)}
 for(let i=0,n=N(9);i<n;i++){const a=rnd()*TAU;
  E(1,TILE.shard,x,.9,z,Math.cos(a)*R(2.4,5),R(1.6,3.6),Math.sin(a)*R(2.4,5),R(.45,.8),.46,.08,i%2?(foe?C.w:0xd8dee8):C.b,C.d,.96,0,7,1,a,R(-9,9),0,0)}
 burst(x,.92,z,C.b,18);sparks(x,1,z,C.w,15,8.5,6,.06);flash(x,z,C.a,1.4)}
/* フラクタ: 分裂する瞬間 */
function splitFx(b){if(b.nc6&&b.nc6.big)splitFx0(b);else hueU(b.o,()=>splitFx0(b))}   /* 必殺技の分裂は元の色 */
function splitFx0(b){const C=nc6Pal(42,nc6Foe(b.o)),x=b.x,z=b.z,a=Math.atan2(b.vz,b.vx),big=b.nc6&&b.nc6.big?1.35:1;
 ring(x,z,.17,2.6*big,.48,C.a,.94);ring(x,z,.11,1.8*big,.64,C.b,.7,.1);
 E(0,TILE.flare,x,1,z,0,0,0,.24,1.9*big,4.2,C.w,C.a,.96,0,0,0,rnd()*TAU,0,0,0);
 E(0,TILE.rays,x,1.02,z,0,0,0,.3,1.8*big,4.4,C.a,C.b,.88,0,0,0,a,3,0,0);
 /* はじけるせんこう: 全属性の色の破片が扇状にはじける */
 const ELE4=nc6Foe(b.o)?[0xff3a30,0xff7a4a,0xffb08a,0xc01838,0xffd0a8]:[0x38d4ff,0xff5ad8,0x52e65a,0xff8a2b,0xf0c83a,0xb49aff];
 for(let i=0,n=N(18);i<n;i++){const aa=a+(i/(n-1)-.5)*1.9;
  E(0,TILE.shard,x,.95,z,Math.cos(aa)*R(2.2,4.8)*big,R(.8,2.8),Math.sin(aa)*R(2.2,4.8)*big,R(.42,.72)*big,.68,.08,ELE4[i%ELE4.length],C.d,.95,0,2.5,1.12,aa,R(-6,6),0,0);
  E(0,TILE.streak,x,.98,z,Math.cos(aa)*8,R(.4,1.6),Math.sin(aa)*8,R(.22,.4),.42,.16,ELE4[i%ELE4.length],C.b,.88,0,1,1.1,0,0,.12,0)}
 burst(x,.95,z,C.b,18);sparks(x,1,z,C.w,14,8,6,.06);flash(x,z,C.a,1.35*big)}
/* ツムジ: 風の矢羽根 */
function wndApplyFx(e,o,sup){if(sup)wndApplyFx0(e,o);else hueU(o,()=>wndApplyFx0(e,o))}
function wndApplyFx0(e,o){const C=nc6Pal(41,o&&o.team!==P0.team);
 ring(e.x,e.z,.15,1.9,.42,C.a,.92);
 for(let i=0,n=N(8);i<n;i++){const a=i/n*TAU;
  E(0,TILE.cres,e.x+Math.cos(a)*.6,.75,e.z+Math.sin(a)*.6,Math.cos(a)*1.8,R(1.2,2.6),Math.sin(a)*1.8,R(.45,.7),.72,.08,i%2?C.b:C.a,C.d,.94,0,2.5,1.15,a+1.6,R(-5,5),0,0)}
 for(let i=0,n=N(7);i<n;i++){const a=i/n*TAU;
  E(0,TILE.streak,e.x+Math.cos(a)*.65,R(.4,1),e.z+Math.sin(a)*.65,-Math.sin(a)*4.6,R(1.2,2.6),Math.cos(a)*4.6,R(.3,.5),.4,.15,C.b,C.w,.86,0,1.2,1.1,0,0,.11,0);
  E(1,TILE.shard,e.x+Math.cos(a)*.55,R(.3,.9),e.z+Math.sin(a)*.55,-Math.sin(a)*3,R(1.6,3),Math.cos(a)*3,R(.42,.7),.36,.07,i%2?(o&&o.team!==P0.team?C.b:0x7ae85a):C.a,C.d,.92,0,1.5,1.05,a,R(-9,9),0,0)}
 burst(e.x,.85,e.z,C.b,11);flash(e.x,e.z,C.a,.9)}
function wndSupFx(u){const C=nc6Pal(41,u.team!==P0.team);
 ring(u.x,u.z,.2,3.4,.55,C.a,.95);ring(u.x,u.z,.13,2.4,.75,C.b,.72,.11);ring(u.x,u.z,.28,4.4,.45,C.w,.45,.12);
 E(0,TILE.flare,u.x,1.05,u.z,0,0,0,.26,1.9,4.2,C.w,C.a,.94,0,0,0,rnd()*TAU,0,0,0);
 for(let i=0,n=N(16);i<n;i++){const a=i/n*TAU;
  E(0,TILE.cres,u.x,.9,u.z,Math.cos(a)*R(2.4,4.4),R(.8,2.4),Math.sin(a)*R(2.4,4.4),R(.5,.8),.9,.08,i%2?C.b:C.a,C.d,.94,0,3,1.15,a+1.6,R(-5,5),0,0)}
 /* テイルウィンド: 大きな渦が味方全体を押し出す。葉とリボンが螺旋に舞う */
 for(let i=0,n=N(16);i<n;i++){const a=i/n*TAU,rr=R(1,2.2);
  E(0,TILE.streak,u.x+Math.cos(a)*rr,R(.4,1.6),u.z+Math.sin(a)*rr,-Math.sin(a)*R(4.5,7),R(1,2.6),Math.cos(a)*R(4.5,7),R(.4,.7),.5,.18,i%2?C.b:C.w,C.a,.88,0,1.2,1.1,0,0,.13,0);
  E(1,TILE.shard,u.x+Math.cos(a)*rr*.8,R(.3,1.2),u.z+Math.sin(a)*rr*.8,-Math.sin(a)*R(3,5),R(1.8,3.4),Math.cos(a)*R(3,5),R(.5,.85),.4,.07,i%2?(u.team!==P0.team?C.b:0x7ae85a):C.a,C.d,.93,0,1.5,1.05,a,R(-9,9),0,0)}
 burst(u.x,1,u.z,C.b,18);sparks(u.x,1.05,u.z,C.w,12,7,6,.06);flash(u.x,u.z,C.a,1.25)}
function wndTickFx(u,dt){if(u.windSup)wndTickFx0(u,dt);else hueU(u.windO,()=>wndTickFx0(u,dt))}
function wndTickFx0(u,dt){const C=nc6Pal(41,u.team!==P0.team),dx=Math.cos(u.dir),dz=Math.sin(u.dir),nx=-dz,nz=dx;
 if(rnd()<dt*36){
  const sd=rnd()<.5?-1:1;
  E(0,TILE.streak,u.x-dx*R(.2,.7)+nx*.42*sd,R(.45,1.2),u.z-dz*R(.2,.7)+nz*.42*sd,-dx*3.2,R(.1,.6),-dz*3.2,R(.26,.42),.34,.1,rnd()<.5?C.b:C.a,C.d,.88,0,1,1.3,0,0,.12,0);
  if(rnd()<.5)E(0,TILE.shard,u.x-dx*R(.3,.9),R(.4,1.25),u.z-dz*R(.3,.9),-dx*R(1,2.2),R(.3,1),-dz*R(1,2.2),R(.32,.55),.4,.07,rnd()<.5?C.b:C.w,C.d,.88,0,2,1.2,rnd()*TAU,R(-7,7),0,0)}}
/* シオンレムゥ: 音符のリング(設置物・粒子のみ)。地面の平らな〇ではなく、設置方向を向いて縦に立った門型の輪。
   判定は従来どおり中心から半径q.rの円で、輪の横幅2q.rが判定直径と合い、高さは縦に1.42倍の楕円で門のように立つ。
   奥=黒 / 中央=金 / 手前=白の3層を奥行き方向にずらして厚みを出し、縁を黒白の音符が回る。敵側は赤系。 */
function noteRingFrame(q){const a=q.a!=null?q.a:((q.o&&q.o.dir)||0);
 return{a,nx:Math.cos(a),nz:Math.sin(a),tx:-Math.sin(a),tz:Math.cos(a),cy:q.r*1.42}}   /* cy=中心の高さ。縦に1.42倍の楕円にして、俯瞰カメラでも「立っている」ことが読めるようにする(横幅=判定直径2q.rはそのまま) */
function noteRingSeg(q,F,th,rad,dep,col,alpha,width,layer,L){
 const co=Math.cos(th),si=Math.sin(th),len=rad*.24;
 const px=q.x+F.tx*co*rad+F.nx*dep,py=F.cy+si*rad*1.42,pz=q.z+F.tz*co*rad+F.nz*dep;
 const dx=-F.tx*si*len,dy=co*len*1.42,dz=-F.tz*si*len;
 EP(layer||0,TILE.streak,px-dx/2,py-dy/2,pz-dz/2,dx,dy,dz,L,width,width,col,col,alpha,alpha,0,0,0,0,0,1)}
function noteRingOpenFx(q){const C=nc6Pal(45,nc6Foe(q.o)),F=noteRingFrame(q);
 ring(q.x,q.z,.3,q.r*1.45,.5,C.a,.7);flash(q.x,q.z,C.a,1.9);
 for(let i=0,n=N(24);i<n;i++){const th=i/n*TAU,co=Math.cos(th),si=Math.sin(th),dep=(i%3-1)*.2;
  const px=q.x+F.tx*co*q.r*.82+F.nx*dep,py=F.cy+si*q.r*1.05,pz=q.z+F.tz*co*q.r*.82+F.nz*dep;
  E(i%3==0?1:0,i%2?TILE.cres:TILE.dot,px,py,pz,F.tx*co*1.7,si*1.7,F.tz*co*1.7,R(.4,.7),.5,.07,i%3==0?C.d:(i%2?C.b:C.a),C.d,.95,0,1.6,1.12,th,R(-7,7),0,0)}
 burst(q.x,F.cy,q.z,C.b,16);sparks(q.x,F.cy,q.z,C.w,16,8,6,.06)}
function noteRingTickFx(q,dt){const C=nc6Pal(45,nc6Foe(q.o)),F=noteRingFrame(q),L=dt*1.7,
 warn=q.t<1.5?(Math.sin(lt*16)>0?1:.35):1,fr=Math.max(0,Math.min(1,q.t/(q.t0||15)));
 /* 足元の影と判定の footprint は薄く残すだけ(主役は縦の輪) */
 EP(1,TILE.blot,q.x,.045,q.z,0,0,0,L,q.r*1.85,q.r*1.85,C.d,C.d,.24*warn,.24*warn,0,0,0,0,0,2);
 EP(0,TILE.ring,q.x,.07,q.z,0,0,0,L,q.r*2,q.r*2,C.a,C.a,.16*warn,.16*warn,0,0,lt*.6,0,0,2);
 EP(0,TILE.glow,q.x,F.cy,q.z,0,0,0,L,q.r*2.25,q.r*2.25,C.a,C.a,.07*warn,.07*warn);
 /* 縦リング3層: 奥の黒い輪 / 中央の金の輪 / 手前の白い輪。回転する破線の副輪で動きを出す */
 const seg=30;
 for(let i=0;i<seg;i++){const th=i/seg*TAU;
  noteRingSeg(q,F,th,q.r*.96,-.32,C.d,.96*warn,.19,1,L);
  noteRingSeg(q,F,th,q.r,0,C.a,.95*warn,.16,0,L);
  noteRingSeg(q,F,th,q.r*.96,.32,C.b,.9*warn,.105,0,L);
  if(i%2==0)noteRingSeg(q,F,th+lt*.9,q.r*.8,.12,C.w,.55*warn,.07,0,L)}
 /* 残り時間の内輪(白): 時間が減るほど小さくなる。縦リングの中に収まる */
 const ir=q.r*(.2+.6*fr);
 for(let i=0;i<24;i++)noteRingSeg(q,F,i/24*TAU-lt*.7,ir,.1,C.b,.8*warn,.075,0,L);
 /* 門の柱: 輪の左右端から地面へ伸びる黒金の縦柱で、立っていることをはっきりさせる */
 for(const sd of[-1,1]){const px=q.x+F.tx*q.r*sd,pz=q.z+F.tz*q.r*sd;
  EP(1,TILE.streak,px-F.nx*.14,0,pz-F.nz*.14,0,F.cy,0,L,.17,.17,C.d,C.d,.95*warn,.95*warn,0,0,0,0,0,1);
  EP(0,TILE.streak,px+F.nx*.14,0,pz+F.nz*.14,0,F.cy,0,L,.09,.09,C.a,C.a,.9*warn,.9*warn,0,0,0,0,0,1);
  EP(0,TILE.glow,px,.12,pz,0,0,0,L,.55,.55,C.a,C.a,.5*warn,.5*warn)}
 /* 縁を回る黒白の音符(玉+符幹+旗)。手前側に浮かせて立体感を出す */
 for(let i=0;i<8;i++){const th=lt*1.25+i/8*TAU,co=Math.cos(th),si=Math.sin(th);
  const px=q.x+F.tx*co*q.r+F.nx*.45,py=F.cy+si*q.r*1.42,pz=q.z+F.tz*co*q.r+F.nz*.45;
  EP(1,TILE.dot,px,py,pz,0,0,0,L,.44,.44,C.d,C.d,.97*warn,.97*warn);
  EP(0,TILE.dot,px+F.tx*.04,py+.045,pz+F.tz*.04,0,0,0,L,.31,.31,C.b,C.b,.97*warn,.97*warn);
  EP(0,TILE.streak,px+F.tx*.15,py+.08,pz+F.tz*.15,0,.42,0,L,.075,.075,C.a,C.a,.94*warn,.94*warn,0,0,0,0,0,1);
  EP(0,TILE.cres,px+F.tx*.24,py+.46,pz+F.tz*.24,0,0,0,L,.48,.48,i%2?C.b:C.a,C.d,.94*warn,.94*warn,0,0,th+2.2,0,0)}
 if(rnd()<dt*13){const th=rnd()*TAU,co=Math.cos(th),si=Math.sin(th);
  spk(q.x+F.tx*co*q.r+F.nx*R(-.35,.35),F.cy+si*q.r*1.42,q.z+F.tz*co*q.r+F.nz*R(-.35,.35),R(.18,.34),rnd()<.5?C.w:C.b,R(.35,.6),0,R(.4,1),0)}}
function noteRingEndFx(q){const C=nc6Pal(45,nc6Foe(q.o)),F=noteRingFrame(q);
 ring(q.x,q.z,q.r*.6,q.r*1.4,.45,C.a,.65);
 for(let i=0,n=N(18);i<n;i++){const th=i/n*TAU,co=Math.cos(th),si=Math.sin(th),dep=(i%3-1)*.2;
  E(i%3==0?1:0,TILE.cres,q.x+F.tx*co*q.r+F.nx*dep,F.cy+si*q.r*1.42,q.z+F.tz*co*q.r+F.nz*dep,
   F.tx*co*1.2,R(-.4,1.2),F.tz*co*1.2,R(.4,.65),.52,.07,i%3==0?C.d:(i%2?C.b:C.a),C.d,.92,0,2.2,1.12,th+1.4,R(-7,7),0,0)}}
function noteGoldFx(b){const C=nc6Foe(b.o)?NC6RED:NTRING,x=b.x,z=b.z;
 ring(x,z,.16,2.1,.45,C.a,.95);ring(x,z,.1,1.4,.6,C.w,.85,.1);flash(x,z,C.a,1.5);
 for(let i=0,n=N(14);i<n;i++){const a=i/n*TAU;
  E(0,TILE.cres,x,.95,z,Math.cos(a)*R(1.6,3.4),R(1,3),Math.sin(a)*R(1.6,3.4),R(.4,.66),.62,.07,i%2?C.a:C.w,C.d,.96,0,2.6,1.15,a+1.3,R(-8,8),0,0)}
 burst(x,.95,z,C.b,16);sparks(x,.95,z,C.w,18,9,7,.06)}
function noteBurstFx(b){const C=nc6Foe(b.o)?NC6RED:NTRING,x=b.x,z=b.z,a0=Math.atan2(b.vz,b.vx);
 ring(x,z,.2,3.1,.55,C.a,.95);ring(x,z,.12,2.1,.7,C.w,.85,.1);flash(x,z,C.a,2.2);
 for(let i=0;i<6;i++){const a=a0+i/6*TAU;
  E(0,TILE.streak,x+Math.cos(a)*.8,.95,z+Math.sin(a)*.8,Math.cos(a)*6,0,Math.sin(a)*6,.3,.5,.3,C.a,C.w,.92,0,0,0,0,0,.16,0);
  E(1,TILE.dot,x+Math.cos(a)*.5,.9,z+Math.sin(a)*.5,Math.cos(a)*3.4,R(1,2.4),Math.sin(a)*3.4,R(.4,.65),.52,.08,0x8a5f08,0x8a5f08,.95,0,3,1.12,a,R(-7,7),0,0)}
 for(let i=0,n=N(16);i<n;i++){const a=rnd()*TAU;
  E(0,TILE.cres,x,.95,z,Math.cos(a)*R(2,4.4),R(1.2,3.6),Math.sin(a)*R(2,4.4),R(.42,.7),.64,.07,i%2?C.a:C.b,C.d,.96,0,2.8,1.15,a+1.3,R(-9,9),0,0)}
 burst(x,.95,z,C.b,22);sparks(x,.95,z,C.w,22,10,8,.06)}
function noteBounceFx(b){const pv=CURH;CURH=skinHue(b.o);
 try{const C=nc6Foe(b.o)?NC6RED:NTGOLD,x=b.x,z=b.z,k=b.ntScale||1;   /* 跳ね返った瞬間から金 */
  ring(x,z,.14,1.5*k,.4,C.a,.9);
  for(let i=0,n=N(10);i<n;i++){const a=i/n*TAU;
   E(1,TILE.dot,x,.92,z,Math.cos(a)*R(1.4,3)*k,R(.8,2.6),Math.sin(a)*R(1.4,3)*k,R(.36,.6),.46*k,.07,C.d,C.d,.94,0,3,1.12,a,R(-7,7),0,0);
   E(0,TILE.cres,x,.95,z,Math.cos(a)*R(1.2,2.7)*k,R(.9,2.8),Math.sin(a)*R(1.2,2.7)*k,R(.38,.62),.54*k,.07,i%2?C.b:C.a,C.d,.94,0,2.4,1.15,a+1.3,R(-8,8),0,0)}
  spk(x,1.15,z,.42*k,C.w,.5,0,1.2,0)}finally{CURH=pv}}
const fw=fn=>function(){if(!FEH)return fn.apply(null,arguments);const pv=CURH;CURH=FEH;try{return fn.apply(null,arguments)}finally{CURH=pv}};   /* サンダーフロッグの電気の粒に、スキンの色相(FEH)をかける */
const hwrap=(fn,pick)=>function(){const pv=CURH;CURH=pick.apply(null,arguments)||0;try{return fn.apply(null,arguments)}finally{CURH=pv}};
/* ハレ女: 戦場の天気の環境演出(自分の周りだけ。軽量・ブッシュの敵は漏らさない) */
function wxAmb(cur,x,z,dt){
 if(cur==='rain'){for(let i=0,n=N(dt*150);i<n;i++)E(0,TILE.streak,x+R(-9,9),R(2.5,4.5),z+R(-7,7),-1.2,-11,.4,R(.34,.5),.2,.05,0xb8d4f2,0x7a9ac4,.72,0,0,0,0,0,0,.04,0);
  if(rnd()<dt*7)ring(x+R(-7,7),z+R(-5,5),.08,.55,.5,0x9ab8d8,.4)}
 else if(cur==='sunny'||cur==='clear'){const k=cur==='clear'?1.5:1;
  for(let i=0,n=N(dt*40*k);i<n;i++)spk(x+R(-9,9),R(.4,2.6),z+R(-7,7),R(.22,.44)*k,rnd()<.5?0xfff3c8:0xffd23f,R(.5,.9),R(-.2,.2),R(.15,.5),R(-.2,.2));
  if(rnd()<dt*2.2*k)E(0,TILE.streak,x+R(-8,8),R(2.2,3.6),z+R(-6,6),-2.6,-3.4,1.1,R(.5,.8),.5*k,.16,0xffe9a8,0xffb02e,.34,0,0,0,0,0,0,.16,0)}
 else{if(rnd()<dt*5)E(1,TILE.smoke,x+R(-9,9),R(2.6,3.8),z+R(-7,7),R(.5,1.1),0,R(-.1,.1),R(1.6,2.6),R(2.2,3.4),R(1.6,2.4),0x9aa2b8,0x7a8298,.3,0,0,1.15,rnd()*TAU,R(-.3,.3),0,0)}}

const hB=b=>b&&b.o&&!b.isS&&!(b.nc6&&b.nc6.big)?skinHue(b.o):0,   /* 弾(b.o＝撃った人)。必殺技(isS)は変えない。エルドメキア必殺のプリズム/破片は複製した弾で isS にならないので nc6.big でも判定する */
      hU=(u,a,s)=>(u&&s&&((isU(u,s)&&!s.tb)||s.splitSup||s.supShard))?0:skinHue(u),   /* muzzle / bInit */
      muzzleH=hwrap(muzzle,(u,a,s)=>hU(u,a,s)),bInitH=hwrap(bInit,(b,u,s)=>hU(u,0,s)),
      bTickH=hwrap(bTick,hB),bHitH=hwrap(bHit,hB),bEndH=hwrap(bEnd,hB),explodeH=hwrap(explode,hB);

/* ===== リアルな水と雲(シェーダー) ===== */
const U1={value:0},FV=`varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const smat=(vs,fs,u)=>{const m=new T.ShaderMaterial({uniforms:Object.assign({uT:U1},u),vertexShader:vs,fragmentShader:fs,transparent:true,depthWrite:false,side:T.DoubleSide});if(u.uA)Object.defineProperty(m,'opacity',{get:()=>u.uA.value,set:x=>{u.uA.value=x}});return m};
const col=c=>({value:new T.Color(c)}),WMC={},WG=new T.SphereGeometry(1,24,16),PG=new T.PlaneGeometry(2,2),WD=[];
function waterMat(en){return WMC[+en]||(WMC[+en]=smat(`uniform float uT;varying vec3 vN,vV;void main(){vec3 p=position;p.xy*=1.+min(0.,p.z)*.8;p+=normal*.07*sin(p.z*7.-uT*22.+p.x*5.)*sin(p.y*6.+uT*17.);vec4 mv=modelViewMatrix*vec4(p,1.);vN=normalize(normalMatrix*normal);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
`uniform vec3 uD,uS;varying vec3 vN,vV;void main(){vec3 N=normalize(vN),V=normalize(vV),R=reflect(-V,N);float F=pow(1.-min(abs(dot(N,V)),1.),2.5);vec3 c=mix(uD,uS,smoothstep(-.6,.8,-N.y));c=mix(c,vec3(.85,.95,1.),F*.85);c+=smoothstep(.2,.9,R.y)*.25;float s=pow(max(dot(R,normalize(vec3(-.4,.7,.6))),0.),60.)*1.6+pow(max(dot(R,normalize(vec3(.6,.1,.8))),0.),120.);gl_FragColor=vec4(c+s,clamp(.55+F*.4+s,0.,1.));}`,{uD:col(en?0x7a0f18:0x06306e),uS:col(en?0xff7a6a:0x4fc4f0)}))}
function drop(x,y,z,vx,vy,vz,r,t,en){const m=new T.Mesh(WG,waterMat(en));m.position.set(x,y,z);m.scale.setScalar(r);gs.add(m);WD.push({m,vx,vy,vz,r,t})}
function ripple(x,z,r,t,en){const m=new T.Mesh(PG,smat(FV,`uniform float uK;uniform vec3 uC;varying vec2 v;void main(){float d=length(v),w=0.;for(int i=0;i<3;i++){float e=d-(uK*1.1-float(i)*.22);w+=sin(e*45.)*exp(-e*e*220.)*step(d,1.);}gl_FragColor=vec4(mix(uC,vec3(1.),smoothstep(0.,.7,w)),abs(w)*(1.-uK));}`,{uK:{value:0},uC:col(en?0x9a2a30:0x1a5ca8)}));m.rotation.x=-PI/2;m.position.set(x,.08,z);m.scale.setScalar(r);gs.add(m);WD.push({m,t,T:t})}
function splash(x,y,z,k,en){for(let i=0,n=N(18*k);i<n;i++){const a=rnd()*TAU,s=R(.8,3.2)*k;drop(x,y,z,Math.cos(a)*s,R(1.5,5)*k,Math.sin(a)*s,R(.035,.09)*k,1,en)}ripple(x,z,1.4*k,.7,en);smoke(x,y,z,en?0xffc0b8:0xcfeaff,4*k,.25*k,.45,1.4,.35)}
function wUpd(dt){U1.value+=dt;for(let i=WD.length-1;i>=0;i--){const d=WD[i],m=d.m;d.t-=dt;
 if(d.T){const U=m.material.uniforms,k=Math.min(1,1-d.t/d.T);if(U.uK&&typeof U.uK.value==='number')U.uK.value=k;if(d.ice)U.uA.value=Math.max(0,Math.min(.9,d.t*1.5));if(d.fade)U.uA.value=d.fade*Math.max(0,Math.min(1,d.t*2));if(d.vy){m.position.y+=d.vy*dt;m.scale.x=m.scale.y=d.r*(.6+k*.8)}}
 else{d.vy-=14*dt;const p=m.position;p.x+=d.vx*dt;p.y+=d.vy*dt;p.z+=d.vz*dt;if(d.sp){m.rotation.x+=d.sp*dt;m.rotation.y+=d.sp*dt*.7}else{m.lookAt(p.x+d.vx,p.y+d.vy,p.z+d.vz);m.scale.z=d.r*(1+Math.hypot(d.vx,d.vy,d.vz)*.25)}if(p.y<.05)d.t=0}
 if(d.t<=0){gs.remove(m);if(d.geo)m.geometry.dispose();WD.splice(i,1)}}}
function cloudMat(lit,dark,al){return smat(`varying vec2 v;varying float sd;void main(){v=position.xy;sd=length(modelMatrix[2].xyz)*37.;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy*length(modelMatrix[0].xyz);gl_Position=projectionMatrix*c;}`,
`uniform float uT,uA;uniform vec3 uL,uK;varying vec2 v;varying float sd;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int k=0;k<4;k++){s+=a*n(p);p=p*2.03+1.7;a*=.5;}return s;}
float D(vec2 q){vec2 w=q*2.3+sd+vec2(uT*.07,uT*.03);w+=fb(w+uT*.05)*.9;return smoothstep(0.,.6,.8-length(q*vec2(1.,1.15))+(fb(w*1.4)-.5)*1.6);}
void main(){float d=D(v);if(d<.01)discard;float l=clamp(.45+(d-D(v+vec2(-.12,.18)))*1.8+v.y*.5,0.,1.);gl_FragColor=vec4(mix(uK,uL,l),d*uA);}`,{uL:col(lit),uK:col(dark),uA:{value:al}})}
function cloudPuff(mat,x,y,z,r){const m=new T.Mesh(PG,mat);m.position.set(x,y,z);m.scale.set(r,r,.5+rnd());m.frustumCulled=false;return m}

/* ===== リアルな炎・氷・雷 ===== */
const NZ=`float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int k=0;k<4;k++){s+=a*n(p);p=p*2.03+1.7;a*=.5;}return s;}
`;
const BV=`varying vec2 v;varying float sd;void main(){v=position.xy;sd=length(modelMatrix[2].xyz)*37.;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy*length(modelMatrix[0].xyz);gl_Position=projectionMatrix*c;}`;
function fire(x,y,z,r,t,vy,teal){if(WD.length>160)return;const m=new T.Mesh(PG,smat(BV,`uniform float uT,uK;uniform vec3 uR,uO;varying vec2 v;varying float sd;`+NZ+`void main(){vec2 q=v;q.x*=1.+max(v.y,0.)*.6;float w=fb(q*2.5+sd-vec2(0.,uT*3.));float d=smoothstep(0.,.5,.85-length(q)+(fb(q*4.+w*2.+sd-vec2(0.,uT*4.))-.5)*1.4);float t=d*(1.3-uK);vec3 c=mix(uR,uO,smoothstep(.2,.6,t));c=mix(c,vec3(1.,.95,.7),smoothstep(.65,1.,t));c=mix(vec3(.09,.07,.06),c,smoothstep(.02,.25,t));gl_FragColor=vec4(c,d*(1.-uK*uK));}`,{uK:{value:0},uR:col(teal?0x066060:0xc01800),uO:col(teal?0x30e8c0:0xff8a00)}));m.position.set(x,y,z);m.scale.set(r,r,.5+rnd());m.frustumCulled=false;gs.add(m);WD.push({m,t,T:t,vy,r})}
function boom(x,z,r,teal){for(let i=0,n=N(10);i<n;i++){const a=rnd()*TAU,d=rnd()*r*.6;fire(x+Math.cos(a)*d,R(.3,1),z+Math.sin(a)*d,r*R(.3,.55),R(.35,.75),R(.6,2),teal)}sparks(x,.5,z,teal?0x40ffd0:0xffa030,18,7,5,.05);smoke(x,.9,z,0x2a2422,7,.5,1.4,2,.5);scorch(x,z,r*.6,0x140c08,4,.5)}
const IG=new T.OctahedronGeometry(1,0),IM={};
function iceMat(en){if(IM[+en])return IM[+en];const m=smat(`varying vec3 vP;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vP=mv.xyz;gl_Position=projectionMatrix*mv;}`,
`uniform vec3 uD,uS;varying vec3 vP;void main(){vec3 N=normalize(cross(dFdx(vP),dFdy(vP))),V=normalize(-vP),R=reflect(-V,N);float F=pow(1.-min(abs(dot(N,V)),1.),2.);vec3 c=mix(uD,uS,clamp(dot(N,normalize(vec3(-.4,.8,.45)))*.7+.4,0.,1.));c=mix(c,vec3(1.),F*.7);float s=pow(max(dot(R,normalize(vec3(.3,.8,.5))),0.),30.)*1.4;gl_FragColor=vec4(c+s,clamp(.75+F*.2+s,0.,1.));}`,{uD:col(en?0x8a3040:0x1466b0),uS:col(en?0xffd0c8:0xd0f6ff)});m.extensions.derivatives=true;return IM[+en]=m}
function shatter(x,y,z,en){for(let i=0,n=N(12);i<n;i++){const a=rnd()*TAU,s=R(1,4),r=R(.05,.13),m=new T.Mesh(IG,iceMat(en));m.position.set(x,y,z);m.scale.set(r*.6,r*.6,r*1.8);gs.add(m);WD.push({m,vx:Math.cos(a)*s,vy:R(1,5),vz:Math.sin(a)*s,r,t:.8,sp:R(-14,14)})}smoke(x,y,z,0xd8f4ff,5,.35,.7,1,.4);scorch(x,z,.7,0xbfe8ff,1.8,.35)}
function iceField(o){const m=new T.Mesh(PG,smat(FV,`uniform float uA;varying vec2 v;`+NZ+`void main(){float d=length(v);if(d>1.)discard;vec2 p=v*4.5+(fb(v*6.)-.5);vec2 i=floor(p),f=fract(p);float a=8.,b=8.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),q=g+vec2(h(i+g),h(i+g+7.3))-f;float k=dot(q,q);if(k<a){b=a;a=k;}else if(k<b)b=k;}float c=1.-smoothstep(0.,.1,sqrt(b)-sqrt(a));float s=pow(n(v*14.),8.)*1.5;gl_FragColor=vec4(mix(vec3(.4,.72,.95),vec3(1.),clamp(c*.8+s+fb(v*3.)*.35,0.,1.)),uA*(.55+c*.35+s)*smoothstep(1.,.85,d));}`,{uA:{value:.9}}));m.rotation.x=-PI/2;m.position.set(o.x,.06,o.z);m.scale.setScalar(o.r);gs.add(m);WD.push({m,t:o.t,T:o.t,ice:1})}
function ribbon(P,w,c,t){const pos=[],side=[],ix=[];P.forEach((p,i)=>{const a=P[Math.max(0,i-1)],b=P[Math.min(P.length-1,i+1)],l=Math.hypot(b.x-a.x,b.z-a.z)||1,nx=-(b.z-a.z)/l*w,nz=(b.x-a.x)/l*w;pos.push(p.x+nx,p.y,p.z+nz,p.x-nx,p.y,p.z-nz);side.push(1,-1);if(i<P.length-1){const k=i*2;ix.push(k,k+1,k+2,k+1,k+3,k+2)}});
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('s',new T.Float32BufferAttribute(side,1));g.setIndex(ix);
 const mt=smat(`attribute float s;varying float e;void main(){e=s;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,`uniform float uK,uT;uniform vec3 uC;varying float e;void main(){gl_FragColor=vec4(uC,exp(-e*e*3.5)*(1.-uK)*(.75+.25*sin(uT*90.)));}`,{uK:{value:0},uC:col(c)});mt.blending=T.AdditiveBlending;const m=new T.Mesh(g,mt);m.frustumCulled=false;gs.add(m);WD.push({m,t,T:t,geo:1})}
function zap(p,q,o){const w=o.w||1,y=o.y==null?1.05:o.y,c=o.c||fc(0x3aa0ff),life=o.life||.16,V=(a)=>new T.Vector3(a.x,a.y==null?y:a.y,a.z),A=V(p),B=V(q),d=A.distanceTo(B);
 const path=(a,b,j,n)=>{if(!n)return[a,b];const h=a.clone().lerp(b,.5);h.x+=R(-j,j);h.y+=R(-j,j)*.4;h.z+=R(-j,j);return path(a,h,j*.55,n-1).concat(path(h,b,j*.55,n-1).slice(1))};
 const bolt2=(P,k,t)=>{ribbon(P,.24*k,c,t);ribbon(P,.06*k,0xffffff,t)},main=path(A,B,d*.16,4);bolt2(main,w,life);
 for(let i=0;i<2;i++){const s=main[(R(.2,.8)*main.length)|0],e=s.clone();e.x+=R(-.2,.2)*d;e.z+=R(-.2,.2)*d;bolt2(path(s,e,d*.06,3),w*.45,life*.7)}}

/* ===== リアルな毒・風・光 ===== */
function liq(d,l){const m=waterMat(0).clone();m.uniforms.uT=U1;m.uniforms.uD.value=new T.Color(d);m.uniforms.uS.value=new T.Color(l);return m}
const PLM={},poisonMat=en=>PLM[+en]||(PLM[+en]=en?liq(0x5a0030,0xff5aa0):liq(0x1e5200,0xb6ff2a));
function gas(x,y,z,r,t,lit,dark,al){const mt=cloudMat(lit,dark,al);for(let i=0;i<6;i++){const a=rnd()*TAU,d=rnd()*r*.6,q=r*R(.45,.75),m=cloudPuff(mt,x+Math.cos(a)*d,y+R(-.2,.4),z+Math.sin(a)*d,q);gs.add(m);WD.push({m,t,T:t,fade:al,vy:R(.1,.5),r:q})}}
function poisonBurst(x,z,k,en){const mt=poisonMat(en);for(let i=0,n=N(12*k);i<n;i++){const a=rnd()*TAU,q=R(.8,3)*k,r=R(.04,.1)*k,m=new T.Mesh(WG,mt);m.position.set(x,1,z);m.scale.setScalar(r);gs.add(m);WD.push({m,vx:Math.cos(a)*q,vy:R(1,4.5),vz:Math.sin(a)*q,r,t:1})}gas(x,.9,z,k,1.1,en?0xff9ac0:0xc8ff5a,en?0x50102a:0x3a1060,.75)}
const TG=new T.CylinderGeometry(1,.3,1,32,6,true);
function swirl(x,y,z,r,h,t,c,add){const mt=smat(`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,`uniform float uT,uK;uniform vec3 uC;varying vec2 v;`+NZ+`void main(){float a=v.x*6.2832+v.y*4.-uT*11.;float s=fb(vec2(cos(a),sin(a))*1.8+vec2(v.y*7.-uT*3.,v.y*9.));float al=smoothstep(.4,.72,s)*smoothstep(0.,.2,v.y)*(1.-smoothstep(.65,1.,v.y));gl_FragColor=vec4(mix(uC,vec3(1.),smoothstep(.55,.8,s)),al*(1.-uK)*.85);}`,{uK:{value:0},uC:col(c)});if(add)mt.blending=T.AdditiveBlending;const m=new T.Mesh(TG,mt);m.position.set(x,y,z);m.scale.set(r,h,r);gs.add(m);WD.push({m,t,T:t});return m}
function flare(x,y,z,r,t,c){const mt=smat(BV,`uniform float uK;uniform vec3 uC;varying vec2 v;void main(){float d=length(v),s=max(0.,1.-d);float g=exp(-d*d*14.)+(exp(-abs(v.x)*40.)+exp(-abs(v.y)*40.))*s*.8+s*s*.35;gl_FragColor=vec4(mix(uC,vec3(1.),exp(-d*d*20.)),g*(1.-uK));}`,{uK:{value:0},uC:col(c)});mt.blending=T.AdditiveBlending;const m=new T.Mesh(PG,mt);m.position.set(x,y,z);m.scale.set(r,r,1);m.frustumCulled=false;gs.add(m);WD.push({m,t,T:t})}
const LT=[8,15,28,30,32,43],idOf=b=>b.o&&b.o.c?b.o.c.id:-1,lc=o=>nc6Foe(o)?0xff5a4a:o.c.col,wc=o=>nc6Foe(o)?0xff8a7a:0x9affe0;
function tick3(b,dt){const i=idOf(b),x=b.x,z=b.z;if(i===41&&rnd()<dt*22){const m=swirl(x,b.m.position.y,z,.42,1.3,.1,wc(b.o));m.rotation.set(0,-Math.atan2(b.vz,b.vx),PI/2)}
 if(LT.includes(i)&&rnd()<dt*30){const y=b.m.position.y,k=b.isS?2.5:1,q=1.6*k/(Math.hypot(b.vx,b.vz)||1),P=[{x:x-b.vx*q,y,z:z-b.vz*q},{x,y,z}];ribbon(P,.2*k,lc(b.o),.07);ribbon(P,.05*k,0xffffff,.07)}}
function hit3(b,x,z){const i=idOf(b);if(i===31)poisonBurst(x,z,.7,nc6Foe(b.o));else if(i===41)swirl(x,.9,z,.8,1.7,.45,wc(b.o));else if(LT.includes(i)){flare(x,1,z,1.4,.25,lc(b.o));if(i===8||i===43)swirl(x,1.2,z,.55,2.4,.35,lc(b.o),1)}}
function ultFx(u){if(!g1Seen(u))return;const i=u.c.id,x=u.x,z=u.z;
 if(i===6)gas(x,.8,z,1.9,1.8,0xf4f4f4,0x4a505c,.92);
 if(i===41){swirl(x,1.4,z,2,2.8,1.1,wc(u));swirl(x,1,z,1.2,2,.9,0xffffff)}
 if(LT.includes(i))for(const e of i===8&&typeof U!=='undefined'?U.filter(e=>e.alive&&!e.isBox&&e.team===u.team&&Math.hypot(e.x-x,e.z-z)<8):[u]){swirl(e.x,2,e.z,.9,4,.9,lc(u),1);flare(e.x,1.2,e.z,2.4,.5,lc(u))}}
return{ultFx,ripple,cloudMat,cloudPuff,fe(u,n){FRE=u&&u.team?1:0;FEH=n?skinHue(u):0},skH:skinHue,stormC,init,update,reset,burst,sparks,flash,ring,wallBreak,muzzle:muzzleH,bInit:bInitH,bTick:bTickH,bHit:bHitH,bEnd:bEndH,explode:explodeH,nova,charge,bolt,zapHit,fbolt:fw(fbolt),fspark:fw(fspark),fnode:fw(fnode),ftriMk,ftri:fw(ftri),ftriPulse:fw(ftriPulse),fland:fw(fland),fhit:fw(fhit),fzap:fw(fzap),fstake:fw(fstake),fcap:fw(fcap),fidle:fw(fidle),fhead:fw(fhead),fboom:fw(fboom),ryMk,ryHit,ryAura,ryShield,ryAbs,ryFire,ryLaunch,ryMsl,ryBoom,fnxLandFx,fnxTick,fnxFEnd,fnxWarp,leapStart,leapTick,buff,auraTick,shieldMat,zInit,zTick,magTick,magEnd,gmTick,gmEnd,yoyoTick,yoyoTurn,oilSpray,dashStart,slash,slashHit,tfStart,tfTick,tfEnd,bhBoom,stormEnd,stunTick,stunHit,chrCast,chrCrossFx,chrMarkFx,chrPlaceFx,chrExpireFx,chrRewFx,chrArrFx,detCast,psnHit,psnTick,psnEnd,psnBoom,hookLatchFx,pullTick,slamFx,swpMarkFx,swpTickFx,swpFx,prtOpenFx,prtTickFx,prtWarpFx,prtEndFx,evoTickFx,evoUpFx,evoBoomFx,blmFx,cresTickFx,cresGainFx,cresEndFx,cresHitFx,cresCastFx,cnLaunchFx,cnFlyFx,cnLandFx,quakeCastFx,meleeCastFx,ghSupFx,ghTickFx,ghEndFx,magCastFx,magHitFx,magTickFx,magClangFx,wndApplyFx,wndSupFx,wndTickFx,splitFx,trajFx,wxAmb,sayaTrailFx,sayaJumpFx,sayaSpinFx,sayaLandFx,noteRingOpenFx,noteRingTickFx,noteRingEndFx,noteGoldFx,noteBurstFx,noteBounceFx,TILE}})();
