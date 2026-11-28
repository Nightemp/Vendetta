'use strict';
const tg=window.Telegram&&Telegram.WebApp;
if(tg){tg.ready();tg.expand();try{tg.disableVerticalSwipes()}catch(e){}try{tg.lockOrientation()}catch(e){}}
const WS_URL='wss://YOUR-APP.onrender.com'; // <-- адрес сервера на Render (wss://)
const $=id=>document.getElementById(id), V=THREE.Vector3;
const save=Object.assign({coins:0,dmg:0,mag:0,hp:0},JSON.parse(localStorage.getItem('jw')||'{}'));
const store=()=>localStorage.setItem('jw',JSON.stringify(save));
const W={pistol:{n:'Пистолет',d:30,mag:12,rate:.28,sp:.012,pel:1},smg:{n:'ПП',d:16,mag:30,rate:.1,sp:.035,pel:1},shot:{n:'Дробовик',d:14,mag:6,rate:.85,sp:.09,pel:6}};
const DIF={easy:{react:1.3,acc:.2,rate:1.3,dmg:4,n:.7,sight:14},mid:{react:.8,acc:.4,rate:.9,dmg:6,n:1,sight:18},hard:{react:.4,acc:.65,rate:.6,dmg:8,n:1.3,sight:24}};

// ---------- сцена ----------
const R=new THREE.WebGLRenderer({antialias:true});R.setPixelRatio(Math.min(devicePixelRatio,2));document.body.prepend(R.domElement);
const S=new THREE.Scene();S.background=new THREE.Color(0x07080f);S.fog=new THREE.Fog(0x07080f,8,48);
const C=new THREE.PerspectiveCamera(75,1,.1,100);C.rotation.order='YXZ';S.add(C);
S.add(new THREE.HemisphereLight(0x8899cc,0x221111,.6));
[[-15,5,-10,0xff2266],[15,5,10,0x22ccff]].forEach(([x,y,z,c])=>{const l=new THREE.PointLight(c,.9,40);l.position.set(x,y,z);S.add(l)});
C.add(new THREE.PointLight(0xffffff,.5,22));
const floor=new THREE.Mesh(new THREE.PlaneGeometry(50,50),new THREE.MeshLambertMaterial({color:0x1b1b22}));floor.rotation.x=-Math.PI/2;S.add(floor);
S.add(new THREE.GridHelper(50,25,0x333355,0x22222c));
const gun=new THREE.Mesh(new THREE.BoxGeometry(.08,.1,.45),new THREE.MeshLambertMaterial({color:0x444444}));gun.position.set(.22,-.2,-.5);C.add(gun);
const flashM=new THREE.Mesh(new THREE.BoxGeometry(.1,.1,.1),new THREE.MeshBasicMaterial({color:0xffdd66}));flashM.position.set(0,0,-.3);flashM.visible=false;gun.add(flashM);
function resize(){R.setSize(innerWidth,innerHeight);C.aspect=innerWidth/innerHeight;C.updateProjectionMatrix()}
addEventListener('resize',resize);resize();

// ---------- состояние ----------
let walls=[],boxes=[],enemies=[],splats=[],opp=null,ws=null,pl={};
let dif=DIF.mid,level=1,stats={kills:0,arrests:0},lv={hurt:0},active=false,online=false,done=false;
let ts=1,slowT=0,combo=0,comboT=0,recoil=0,punchA=0,sendT=0;
const maxB=()=>100+save.hp*15, magSize=()=>Math.round(W[pl.w].mag*(1+save.mag*.25));
const ray=new THREE.Raycaster();
let mt;function say(t,ms=1800){const m=$('msg');m.textContent=t;m.style.opacity=1;clearTimeout(mt);mt=setTimeout(()=>m.style.opacity=0,ms)}
function ov(h){const o=$('ov');o.innerHTML=h;o.style.display=h?'flex':'none'}
function rng(s){return()=>(s=(s*1664525+1013904223)>>>0)/4294967296}

// ---------- модели и уровень ----------
function human(col){const g=new THREE.Group();
  const add=(w,h,d,x,y,z,c,n)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color:c}));m.position.set(x,y,z);m.name=n||'torso';g.add(m);return m};
  add(.5,.7,.3,0,1.15,0,col);add(.28,.3,.28,0,1.65,0,0xe0b894,'head');
  add(.18,.8,.2,-.14,.4,0,0x1a1a22,'legs');add(.18,.8,.2,.14,.4,0,0x1a1a22,'legs');
  add(.14,.55,.14,-.34,1.15,0,col);add(.14,.14,.5,.3,1.2,-.3,0x111111);return g}
function box(x,z,w,d,h,col){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color:col}));m.position.set(x,h/2,z);S.add(m);walls.push(m);boxes.push({x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2})}
function clearLevel(){[...walls,...splats,...enemies.map(e=>e.g)].forEach(o=>S.remove(o));if(opp)S.remove(opp);opp=null;walls=[];boxes=[];enemies=[];splats=[]}
function build(seed,n){const r=rng(seed);clearLevel();
  box(0,-25,50,1,4,0x222233);box(0,25,50,1,4,0x222233);box(-25,0,1,50,4,0x222233);box(25,0,1,50,4,0x222233);
  for(let i=0;i<16;i++){const x=(r()-.5)*40,z=(r()-.5)*34-3;if(Math.abs(x)<5&&Math.abs(z)>14)continue;box(x,z,1.5+r()*5,1.5+r()*5,i%3?1.2:3.5,i%3?0x553322:0x334455)}
  for(let i=0;i<n;i++){let x,z,t=0;do{x=(Math.random()-.5)*40;z=-22+Math.random()*30;t++}while(t<30&&boxes.some(b=>x>b.x0-1&&x<b.x1+1&&z>b.z0-1&&z<b.z1+1));spawn(x,z)}}
function spawn(x,z){const g=human(0x663333+((Math.random()*3)|0)*0x110000);g.position.set(x,0,z);
  const ind=new THREE.Mesh(new THREE.SphereGeometry(.12),new THREE.MeshBasicMaterial({color:0xffcc00}));ind.position.y=2.1;ind.scale.setScalar(.01);ind.raycast=()=>{};g.add(ind);
  const e={g,ind,blood:100,stun:0,bleed:0,st:'patrol',sus:0,fire:0,wp:{x,z},weapon:['pistol','pistol','smg','shot'][(Math.random()*4)|0],yaw:Math.random()*6,legs:false,sp:0};
  g.userData.e=e;S.add(g);enemies.push(e)}
function push(p,rad){for(const b of boxes){const cx=Math.max(b.x0,Math.min(p.x,b.x1)),cz=Math.max(b.z0,Math.min(p.z,b.z1)),dx=p.x-cx,dz=p.z-cz,d=Math.hypot(dx,dz);if(d<rad){if(d>1e-4){p.x+=dx/d*(rad-d);p.z+=dz/d*(rad-d)}else p.x+=rad}}}
function los(a,b){const v=b.clone().sub(a),d=v.length();ray.set(a,v.normalize());ray.far=d;return ray.intersectObjects(walls).length===0}
function tracer(a,b,col){const g=new THREE.BufferGeometry().setFromPoints([a,b]),l=new THREE.Line(g,new THREE.LineBasicMaterial({color:col}));S.add(l);setTimeout(()=>{S.remove(l);g.dispose()},60)}
function splat(p){const m=new THREE.Mesh(new THREE.CircleGeometry(.15+Math.random()*.25,8),new THREE.MeshBasicMaterial({color:0x8a0303}));m.rotation.x=-Math.PI/2;m.position.set(p.x+(Math.random()-.5),.02,p.z+(Math.random()-.5));S.add(m);splats.push(m);if(splats.length>100)S.remove(splats.shift())}

// ---------- враги ----------
function noise(x,z,r){enemies.forEach(e=>{if(e.st==='patrol'&&Math.hypot(e.g.position.x-x,e.g.position.z-z)<r)alert1(e)})}
function alert1(e){if(e.st!=='patrol')return;e.st='alert';e.fire=-dif.react;e.ind.material.color.set(0xff2222);e.ind.scale.setScalar(1)}
function over(e){return e.st==='dead'||e.st==='cuff'}
function hit(e,part,d){if(over(e))return;if(part==='head')d*=3;if(part==='legs'){e.legs=true;d*=.7}
  e.blood-=d;e.bleed+=d*(part==='torso'?.2:.1);splat(e.g.position);alert1(e);
  if(e.blood<=0)return kill(e);
  if((e.legs||e.blood<35)&&e.st!=='down')down(e)}
function down(e){e.st='down';e.g.rotation.x=-Math.PI/2;e.g.position.y=.2;e.bleed=Math.max(e.bleed,5);e.ind.visible=false;say('Враг ранен и стреляет с земли!',1200)}
function kill(e){if(over(e))return;e.st='dead';e.g.rotation.x=-Math.PI/2;e.g.position.y=.2;e.ind.visible=false;stats.kills++;
  comboT=4;combo++;let c=10;if(combo>1){c+=combo*5;say('КОМБО x'+combo,1200)}save.coins+=c;store();check('kill')}
function cuff(e){if(over(e))return;e.st='cuff';e.g.rotation.x=0;e.g.position.y=0;e.g.scale.y=.55;e.ind.visible=false;stats.arrests++;save.coins+=15;store();say('Сдан полиции',1200);check('cuff')}
function check(how){if(online||done||enemies.some(e=>!over(e)))return;done=true;const flaw=lv.hurt===0&&how==='kill';
  if(flaw){ts=.2;slowT=2.2;say('ПРЕВОСХОДНО',2200)}setTimeout(levelDone,flaw?2400:1000)}
function eshoot(e,dist){const w=W[e.weapon],p=e.g.position,a=new V(p.x,1.4,p.z),b=new V(pl.x,pl.crouch?1:1.4,pl.z);tracer(a,b,0xffaa33);
  const ch=dif.acc*(e.st==='down'?.5:1)*Math.max(.25,1-dist/45)*(pl.crouch?.8:1);
  for(let i=0;i<(w.pel>1?3:1);i++)if(Math.random()<ch)hurt(dif.dmg*(w.pel>1?1.5:1))}
function updEnemy(e,dt){if(over(e))return;const g=e.g,p=g.position;
  e.blood-=e.bleed*dt;if(e.blood<=0)return kill(e);
  if(e.stun>=100)return cuff(e);e.stun=Math.max(0,e.stun-8*dt);
  if(e.bleed>0&&(e.sp+=dt)>.6){e.sp=0;splat(p)}
  const dx=pl.x-p.x,dz=pl.z-p.z,dist=Math.hypot(dx,dz)||.01,eye=new V(p.x,1.6,p.z),me=new V(pl.x,pl.crouch?1:1.6,pl.z);
  if(e.st==='patrol'){
    const wx=e.wp.x-p.x,wz=e.wp.z-p.z,wd=Math.hypot(wx,wz);
    if(wd<1)e.wp={x:(Math.random()-.5)*40,z:(Math.random()-.5)*36-3};else{e.yaw=Math.atan2(-wx,-wz);p.x+=wx/wd*1.4*dt;p.z+=wz/wd*1.4*dt;push(p,.4)}
    const range=dif.sight*(pl.crouch?.5:1)*(pl.moving?1:.7),fx=-Math.sin(e.yaw),fz=-Math.cos(e.yaw);
    if(dist<range&&((dx*fx+dz*fz)/dist>.5||dist<3)&&los(eye,me))e.sus+=dt*(1.5+(range-dist)/range*2);else e.sus=Math.max(0,e.sus-dt*.5);
    e.ind.scale.setScalar(Math.max(.01,e.sus));if(e.sus>=1)alert1(e);
  }else{
    e.yaw=Math.atan2(-dx,-dz);const see=los(eye,me);
    if(e.st==='alert'){
      if(!see||dist>14){p.x+=dx/dist*2.8*dt;p.z+=dz/dist*2.8*dt}else{const s=Math.sin(performance.now()/700+p.x)*1.6*dt;p.x+=dz/dist*s;p.z-=dx/dist*s}
      push(p,.4)}
    else if(e.legs){p.x+=dx/dist*.6*dt;p.z+=dz/dist*.6*dt}
    e.fire-=dt;
    if(e.fire<=0&&see&&dist<35){eshoot(e,dist);e.fire=dif.rate*W[e.weapon].rate*2*(e.st==='down'?1.8:1)}
  }
  g.rotation.y=e.yaw}

// ---------- игрок ----------
function hurt(d){pl.blood-=d;pl.bleed=Math.min(pl.bleed+d*.12,3);lv.hurt++;combo=0;$('vig').style.background='rgba(255,0,0,.45)';setTimeout(()=>$('vig').style.background='',110)}
function fire(){if(pl.cd>0||pl.rel>0)return;if(pl.ammo<=0)return reload();const w=W[pl.w];pl.cd=w.rate;pl.ammo--;recoil=1;flashM.visible=true;setTimeout(()=>flashM.visible=false,50);noise(pl.x,pl.z,28);
  const targets=[...walls,...enemies.map(e=>e.g)];if(opp)targets.push(opp);
  for(let i=0;i<w.pel;i++){ray.setFromCamera({x:(Math.random()-.5)*w.sp*2,y:(Math.random()-.5)*w.sp*2},C);ray.far=60;
    const hs=ray.intersectObjects(targets,true),a=gun.localToWorld(new V(0,0,-.3));
    if(!hs.length){tracer(a,ray.ray.at(40,new V()),0xffffaa);continue}
    const h=hs[0];tracer(a,h.point,0xffffaa);let o=h.object;while(o&&!(o.userData&&(o.userData.e||o.userData.opp)))o=o.parent;
    if(!o)continue;const part=h.object.name,d=w.d*(1+save.dmg*.2);
    if(o.userData.e)hit(o.userData.e,part,d);else if(online&&ws)ws.send(JSON.stringify({t:'h',d:Math.round(d*(part==='head'?3:1)*(part==='legs'?.7:1))}))}}
function reload(){if(pl.rel>0||pl.ammo>=magSize())return;pl.rel=1.2;say('Перезарядка',900)}
function punch(){if(!active||pl.pc>0)return;pl.pc=.45;punchA=1;
  enemies.forEach(e=>{if(over(e))return;const dx=e.g.position.x-pl.x,dz=e.g.position.z-pl.z,d=Math.hypot(dx,dz);
    if(d<2&&(dx*-Math.sin(pl.yaw)+dz*-Math.cos(pl.yaw))/d>.3){e.stun+=50;e.blood-=5;e.g.position.x+=dx/d*.4;e.g.position.z+=dz/d*.4;alert1(e);if(e.stun>=100)cuff(e)}});
  if(opp&&online&&Math.hypot(opp.position.x-pl.x,opp.position.z-pl.z)<2&&ws)ws.send('{"t":"h","d":10}')}
function take(){if(!active)return;let b=null,bd=2.3;enemies.forEach(e=>{const d=Math.hypot(e.g.position.x-pl.x,e.g.position.z-pl.z);if(d<bd){bd=d;b=e}});
  if(!b)return say('Рядом никого');
  if(b.st==='patrol'){const f=new V(-Math.sin(b.yaw),0,-Math.cos(b.yaw));if(f.x*(pl.x-b.g.position.x)+f.z*(pl.z-b.g.position.z)<0){cuff(b);say('Тихий захват',1200)}else say('Заходи сзади!');return}
  if(b.st==='alert')return say('Он тебя видит!');
  if(b.st==='down')cuff(b);
  if(!b.taken){b.taken=true;pl.w=b.weapon;pl.ammo=magSize();say('Взял: '+W[pl.w].n)}}
function levelDone(){if(online)return;active=false;ts=1;save.coins+=30*level;store();if(level>=3)return ending();level++;shop(true)}
function die(){active=false;ts=1;ov('<h2>Ты истёк кровью</h2><button onclick="startLevel()">Ещё раз</button><button onclick="menu()">В меню</button>')}
function ending(){const good=stats.arrests>=stats.kills;ov(`<h2>${good?'ХОРОШАЯ КОНЦОВКА':'ПЛОХАЯ КОНЦОВКА'}</h2><p>${good?'Ты сдал злодеев полиции. Джон закончил это без лишней крови.':'Ты перебил всех. Месть завершена, но пути назад нет.'}</p><p>Убито: ${stats.kills} · Сдано: ${stats.arrests}</p><button onclick="menu()">В меню</button>`)}

// ---------- меню, магазин ----------
function menu(){active=false;online=false;if(ws){ws.close();ws=null}clearLevel();ov(`<h1>JOHN WICK<br><small>Vendetta</small></h1><p>💰 ${save.coins}</p><button onclick="play('easy')">Боты: лёгкий</button><button onclick="play('mid')">Боты: средний</button><button onclick="play('hard')">Боты: сложный</button><button onclick="duel()">Онлайн-дуэль</button><button onclick="shop(false)">Улучшения</button>`)}
function shop(inGame){const up=[['dmg','Урон +20%'],['mag','Магазин +25%'],['hp','Броня +15 крови']];
  ov(`<h2>${inGame?'Уровень пройден!':'Улучшения'}</h2><p>💰 ${save.coins}</p>`+up.map(([k,n])=>`<button onclick="buy('${k}',${inGame})">${n} · ур.${save[k]} · ${40*(save[k]+1)}💰</button>`).join('')+`<button onclick="${inGame?'startLevel()':'menu()'}">${inGame?'Дальше ▶':'Назад'}</button>`)}
function buy(k,g){const c=40*(save[k]+1);if(save.coins>=c){save.coins-=c;save[k]++;store()}shop(g)}
function play(d){dif=DIF[d];online=false;level=1;stats={kills:0,arrests:0};startLevel()}
function reset(){pl={x:0,z:20,yaw:0,pitch:0,w:'pistol',blood:maxB(),bleed:0,crouch:false,cd:0,rel:0,pc:0,moving:false};pl.ammo=magSize();lv={hurt:0};combo=0;ts=1;slowT=0;done=false}
function startLevel(){build(level*13+5,Math.round((2+level*2)*dif.n));reset();ov('');active=true;say('Уровень '+level+': стелс или стрельба',3000)}

// ---------- онлайн-дуэль ----------
function duel(){online=true;ov('<h2>Поиск соперника…</h2><button onclick="menu()">Отмена</button>');ws=new WebSocket(WS_URL);
  ws.onopen=()=>ws.send('{"t":"find"}');
  ws.onerror=()=>ov('<h2>Нет связи с сервером</h2><button onclick="menu()">Назад</button>');
  ws.onmessage=ev=>{const d=JSON.parse(ev.data);
    if(d.t==='start')beginDuel(d.side);
    else if(d.t==='p'&&opp){opp.tx=d.x;opp.tz=d.z;opp.ty=d.y}
    else if(d.t==='h'&&active)hurt(d.d);
    else if(d.t==='d'||d.t==='left')endDuel(true)}}
function beginDuel(side){build(7,0);reset();pl.w='pistol';pl.ammo=magSize();pl.z=side?-20:20;pl.yaw=side?Math.PI:0;
  opp=human(0x224488);opp.userData.opp=1;opp.tx=0;opp.tz=side?20:-20;opp.ty=side?0:Math.PI;opp.position.set(opp.tx,0,opp.tz);S.add(opp);
  [3,2,1,'ПЛИ!'].forEach((n,i)=>setTimeout(()=>{ov(`<h1>${n}</h1>`);if(n==='ПЛИ!'){ov('');active=true}},i*900))}
function endDuel(win){if(!active)return;active=false;online=false;ov(`<h2>${win?'ПОБЕДА':'ПОРАЖЕНИЕ'}</h2><button onclick="menu()">В меню</button>`);if(ws){ws.close();ws=null}}

// ---------- управление ----------
const st={id:null,x:0,y:0,dx:0,dy:0},lk={id:null,x:0,y:0},hold={};
function bind(id,k,fn){const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();hold[k]=1;fn&&fn()});['pointerup','pointercancel','pointerleave'].forEach(t=>b.addEventListener(t,()=>hold[k]=0))}
bind('bf','f');bind('bp','p',punch);bind('bt','t',take);bind('bc','c',()=>{pl.crouch=!pl.crouch});bind('br','r',reload);
addEventListener('touchstart',e=>{if(!active)return;for(const t of e.changedTouches){if(t.target.closest('.b'))continue;
  if(t.clientX<innerWidth/2&&st.id==null){st.id=t.identifier;st.x=t.clientX;st.y=t.clientY;st.dx=st.dy=0}else if(lk.id==null){lk.id=t.identifier;lk.x=t.clientX;lk.y=t.clientY}}});
addEventListener('touchmove',e=>{for(const t of e.changedTouches){
  if(t.identifier===st.id){st.dx=Math.max(-1,Math.min(1,(t.clientX-st.x)/45));st.dy=Math.max(-1,Math.min(1,(t.clientY-st.y)/45))}
  else if(t.identifier===lk.id){pl.yaw-=(t.clientX-lk.x)*.006;pl.pitch=Math.max(-1.2,Math.min(1.2,pl.pitch-(t.clientY-lk.y)*.005));lk.x=t.clientX;lk.y=t.clientY}}});
const tend=e=>{for(const t of e.changedTouches){if(t.identifier===st.id){st.id=null;st.dx=st.dy=0}if(t.identifier===lk.id)lk.id=null}};
addEventListener('touchend',tend);addEventListener('touchcancel',tend);addEventListener('contextmenu',e=>e.preventDefault());

// ---------- главный цикл ----------
function update(dt,rd){
  pl.cd-=dt;pl.pc-=dt;if(pl.rel>0){pl.rel-=dt;if(pl.rel<=0)pl.ammo=magSize()}
  const sp=(pl.crouch?2:4.5)*dt,fx=-Math.sin(pl.yaw),fz=-Math.cos(pl.yaw),rx=Math.cos(pl.yaw),rz=-Math.sin(pl.yaw);
  pl.x+=(fx*-st.dy+rx*st.dx)*sp;pl.z+=(fz*-st.dy+rz*st.dx)*sp;push(pl,.4);pl.moving=Math.hypot(st.dx,st.dy)>.2;
  C.position.set(pl.x,pl.crouch?1.1:1.7,pl.z);C.rotation.set(pl.pitch,pl.yaw,0);C.updateMatrixWorld();
  if(hold.f)fire();
  recoil=Math.max(0,recoil-dt*8);punchA=Math.max(0,punchA-dt*4);gun.position.set(.22-punchA*.2,-.2,-.5+recoil*.1-punchA*.35);
  pl.blood-=pl.bleed*dt;pl.bleed=Math.max(0,pl.bleed-.03*dt);
  enemies.forEach(e=>updEnemy(e,dt));
  if(comboT>0){comboT-=dt;if(comboT<=0)combo=0}
  if(online&&opp){opp.position.x+=(opp.tx-opp.position.x)*.3;opp.position.z+=(opp.tz-opp.position.z)*.3;opp.rotation.y=opp.ty;
    if(ws&&ws.readyState===1&&(sendT+=rd)>.066){sendT=0;ws.send(JSON.stringify({t:'p',x:+pl.x.toFixed(2),z:+pl.z.toFixed(2),y:+pl.yaw.toFixed(2)}))}}
  if(slowT>0){slowT-=rd;if(slowT<=0)ts=1}
  const k=Math.max(0,1-pl.blood/maxB());$('vig').style.boxShadow=`inset 0 0 ${60+k*120}px rgba(170,0,0,${k})`;
  $('top').textContent=`Ур.${level} · 💰${save.coins} · врагов ${enemies.filter(e=>!over(e)).length} · ${W[pl.w].n} ${pl.ammo}${pl.rel>0?' ⟳':''}${pl.crouch?' · 🥷':''}${pl.bleed>.3?' · 🩸':''}`;
  if(pl.blood<=0&&!done){if(online){if(ws)ws.send('{"t":"d"}');endDuel(false)}else die()}}
let last=performance.now();
function loop(now){requestAnimationFrame(loop);const rd=Math.min((now-last)/1000,.05);last=now;if(active)update(rd*ts,rd);R.render(S,C)}
requestAnimationFrame(loop);menu();
