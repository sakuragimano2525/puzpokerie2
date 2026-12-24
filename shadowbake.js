/* 壁・置物の影を1枚の絵に焼き込む(壁が壊れた時だけ描き直す)。キャラの影はそのまま。?nobake=1 で元の方式 */
(function(){
 if(/[?&]nobake=1/.test(location.search)||!R.shadowMap.enabled)return;
 const T3=THREE,list=[],owner=new Map();
 for(const k in DM)if(DM[k].obj)owner.set(DM[k].obj,k);
 gs.updateMatrixWorld(true);
 (function walk(o,key){
  if(!o.visible||(o.body&&o.mdl)||o.isSkinnedMesh)return;   /* キャラは対象外 */
  if(owner.has(o))key=owner.get(o);
  if(o.isMesh&&o.castShadow)list.push({o,key});
  for(const c of o.children)walk(c,key)})(gs);
 if(!list.length)return;
 try{
  const M=4,w=W+M*2,h=H+M*2,px=Math.min(32,2048/Math.max(w,h));
  const rt=new T3.WebGLRenderTarget(Math.round(w*px),Math.round(h*px));
  const white=new T3.MeshBasicMaterial({color:0xffffff,side:T3.DoubleSide}),sc=new T3.Scene();
  /* 光の向き(6,18,8)に沿って地面(y=0)へつぶす */
  const flat=new T3.Matrix4().set(1,-6/18,0,0, 0,0,0,0, 0,-8/18,1,0, 0,0,0,1);
  for(const e of list){const o=e.o;let p;
   if(o.isInstancedMesh){p=new T3.InstancedMesh(o.geometry,white,o.count);p.instanceMatrix=o.instanceMatrix}
   else p=new T3.Mesh(o.geometry,white);
   p.frustumCulled=false;p.matrixAutoUpdate=false;e.p=p;sc.add(p)}
  const cam2=new T3.OrthographicCamera(-w/2,w/2,h/2,-h/2,.1,30);
  cam2.position.set(W/2,10,H/2);cam2.up.set(0,0,-1);cam2.lookAt(W/2,0,H/2);
  const plane=new T3.Mesh(new T3.PlaneGeometry(w,h),new T3.MeshBasicMaterial({color:0,alphaMap:rt.texture,transparent:true,opacity:.28,depthWrite:false,fog:false}));
  plane.rotation.x=-Math.PI/2;plane.position.set(W/2,.025,H/2);plane.renderOrder=-1;
  const old=new T3.Color();
  const bake=()=>{
   for(const e of list){e.p.visible=e.key==null||!!DM[e.key];e.o.updateWorldMatrix(true,false);e.p.matrix.multiplyMatrices(flat,e.o.matrixWorld)}
   R.getClearColor(old);const a=R.getClearAlpha(),prev=R.getRenderTarget();
   R.setClearColor(0x000000,1);R.setRenderTarget(rt);R.clear();R.render(sc,cam2);
   R.setRenderTarget(prev);R.setClearColor(old,a)};
  const sign=()=>{let v=Object.keys(DM).length;for(const e of list)if(e.o.isInstancedMesh)v+=e.o.instanceMatrix.version*1000;return v};
  bake();let last=sign(),n=0;
  gs.add(plane);for(const e of list)e.o.castShadow=false;
  R.domElement.addEventListener('webglcontextrestored',()=>{last=-1});
  (function tick(){requestAnimationFrame(tick);
   if(++n%6)return;
   plane.visible=R.shadowMap.enabled;
   const s=sign();if(s!==last){last=s;try{bake()}catch(e){console.error(e)}}})();
 }catch(e){console.error('影の焼き込みに失敗(元の方式で動きます)',e)}
})();
