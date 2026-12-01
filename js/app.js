import * as THREE from '../vendor/three.module.js';
import {PLANETS, QUIZ} from './data.js';
import {STARS, NOTES} from './stars.js';
const $ = s => document.querySelector(s);
const INL = window.__INLINE, texUrl = f => INL ? INL.TEX[f] : 'assets/textures/' + f;

// ---------- сцена ----------
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({canvas, antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, .1, 1000);
scene.add(new THREE.AmbientLight(0x404868, 1.1));
scene.add(new THREE.PointLight(0xffffff, 3.2, 0, 0.6));

// звёзды
{ const n = 1500, p = new Float32Array(n*3);
  for (let i=0;i<n;i++){ const v = new THREE.Vector3().randomDirection().multiplyScalar(300+Math.random()*100); p.set([v.x,v.y,v.z], i*3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p,3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({color:0xbfd0ff, size:.9, sizeAttenuation:false}))); }

// процедурные текстуры (без внешних файлов)
function makeTex(p){
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = p.color; x.fillRect(0,0,256,128);
  const rnd = (a,b)=>a+Math.random()*(b-a);
  if (p.tex === 'gas') for (let y=0;y<128;y+=rnd(4,10)){ x.fillStyle = `rgba(${Math.random()<.5?'255,255,255':'0,0,0'},${rnd(.05,.2)})`; x.fillRect(0,y,256,rnd(3,9)); }
  if (p.tex === 'rock') for (let i=0;i<120;i++){ x.fillStyle = `rgba(0,0,0,${rnd(.08,.25)})`; x.beginPath(); x.arc(rnd(0,256),rnd(0,128),rnd(2,9),0,7); x.fill(); }
  if (p.tex === 'earth') for (let i=0;i<22;i++){ x.fillStyle = `rgba(${rnd(50,90)},${rnd(130,170)},60,.9)`; x.beginPath(); x.ellipse(rnd(0,256),rnd(15,113),rnd(8,26),rnd(5,14),rnd(0,3),0,7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const solar = new THREE.Group(); scene.add(solar);
const loader = new THREE.TextureLoader();
const bodies = PLANETS.map(p => {
  const mat = p.tex === 'sun' ? new THREE.MeshBasicMaterial({map:makeTex(p)}) : new THREE.MeshStandardMaterial({map:makeTex(p), roughness:.85});
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(p.r, 48, 32), mat);
  mesh.userData.p = p; solar.add(mesh);
  if (p.img) loader.load(texUrl(p.img), t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; mat.map = t; mat.needsUpdate = true; });
  if (p.d){ const pts = []; for (let i=0;i<=160;i++){ const a = i/160*Math.PI*2; pts.push(new THREE.Vector3(Math.cos(a)*p.d,0,Math.sin(a)*p.d)); }
    solar.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color:0x32436f, transparent:true, opacity:.8}))); }
  if (p.id === 'saturn'){ const r = new THREE.Mesh(new THREE.RingGeometry(4,5.8,64).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:0xc8af7d, side:THREE.DoubleSide, transparent:true, opacity:.85})); mesh.add(r); }
  return {p, mesh, angle:p.a};
});

// Луна и пояс астероидов (не выбираются, только для красоты)
const earth = bodies.find(b => b.p.id === 'earth').mesh;
const moon = new THREE.Mesh(new THREE.SphereGeometry(.4, 24, 16), new THREE.MeshStandardMaterial({color:0xaaaaaa, roughness:1}));
loader.load(texUrl('moonmap1k.jpg'), t => { t.colorSpace = THREE.SRGBColorSpace; moon.material.map = t; moon.material.color.set(0xffffff); moon.material.needsUpdate = true; });
solar.add(moon); let moonA = 0;
const N = 700, belt = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.1, 0), new THREE.MeshStandardMaterial({color:0x8a8178, flatShading:true}), N);
{ const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i=0;i<N;i++){ const a = Math.random()*Math.PI*2, d = 22.4+Math.random()*2, k = .5+Math.random()*1.4;
    q.setFromEuler(new THREE.Euler(Math.random()*3, Math.random()*3, 0)); belt.setMatrixAt(i, m.compose(v.set(Math.cos(a)*d,(Math.random()-.5)*.8,Math.sin(a)*d), q, s.set(k,k,k))); } }
solar.add(belt);

// ---------- камера ----------
const cam = {theta:.6, phi:1.05, dist:72, tDist:72, target:new THREE.Vector3(), tTarget:new THREE.Vector3()};
let selected = null;
function resize(){ const w = innerWidth, h = innerHeight; renderer.setSize(w,h,false); camera.aspect = w/h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const ptrs = new Map(); let moved = 0, pinch = 0;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, {x:e.clientX,y:e.clientY}); moved = 0; });
canvas.addEventListener('pointermove', e => {
  const o = ptrs.get(e.pointerId); if (!o) return;
  const dx = e.clientX-o.x, dy = e.clientY-o.y; moved += Math.abs(dx)+Math.abs(dy);
  if (ptrs.size === 1){ cam.theta -= dx*.006; cam.phi = Math.min(Math.max(cam.phi - dy*.006, .15), 1.5); }
  o.x = e.clientX; o.y = e.clientY;
  if (ptrs.size === 2){ const [a,b] = [...ptrs.values()]; const d = Math.hypot(a.x-b.x,a.y-b.y); if (pinch) cam.tDist = clampD(cam.tDist*pinch/d); pinch = d; }
});
const up = e => { const wasTap = ptrs.size === 1 && moved < 6; ptrs.delete(e.pointerId); pinch = 0; if (wasTap) pick(e); };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); pinch = 0; });
canvas.addEventListener('wheel', e => { e.preventDefault(); cam.tDist = clampD(cam.tDist*(1+e.deltaY*.001)); }, {passive:false});
const LIM = {solar:[8,140], stars:[1.5,70], galaxy:[10,260], trappist:[5,120], local:[3,160]}; let level = 'solar', focus = null;
const clampD = d => Math.min(Math.max(d, LIM[level][0]), LIM[level][1]);

const ray = new THREE.Raycaster();
function pick(e){
  ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2-1, -(e.clientY/innerHeight)*2+1), camera);
  const hit = ray.intersectObjects(level === 'solar' ? bodies.map(b => b.mesh) : pickables[level])[0];
  select(!hit ? null : level === 'solar' ? hit.object.userData.p.id : hit.object.userData.id);
}

// ---------- выбор планеты и карточка ----------
const chips = $('#chips'), info = $('#info');
function setChips(list){ chips.innerHTML = ''; list.forEach(p => { const b = document.createElement('button'); b.className = 'chip'; b.dataset.id = p.id; b.setAttribute('aria-pressed','false');
  b.innerHTML = `<i style="background:${p.color}"></i>${p.name}`; b.onclick = () => select(selected === p.id ? null : p.id); chips.append(b); }); }
setChips(PLANETS);
function select(id){
  if (level !== 'solar') return selectItem(id);
  selected = id;
  chips.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c.dataset.id === id));
  if (!id){ info.hidden = true; cam.tDist = 72; cam.tTarget.set(0,0,0); return; }
  const b = bodies.find(x => x.p.id === id), p = b.p;
  info.innerHTML = `<h2>${p.name}</h2><p class="kind">${p.kind}</p><dl>
    <dt>Диаметр</dt><dd>${p.diam}</dd><dt>От Солнца</dt><dd>${p.dist}</dd><dt>Год</dt><dd>${p.year}</dd>
    <dt>Сутки</dt><dd>${p.day}</dd><dt>Спутники</dt><dd>${p.moons}</dd></dl><p>${p.fact}</p>`;
  info.hidden = false; cam.tDist = clampD(p.r*6 + 8);
  centerChip(id);
}

// ---------- управление временем ----------
let playing = true, speed = 1;
$('#play').onclick = e => { playing = !playing; e.target.textContent = playing ? 'Пауза' : 'Старт'; };
$('#speed').oninput = e => speed = +e.target.value;

// ---------- цикл ----------
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .1); tick(dt);
  bodies.forEach(b => {
    if (playing){ if (b.p.per) b.angle += dt*speed*.35/Math.sqrt(b.p.per); b.mesh.rotation.y += dt*speed*b.p.rot; }
    b.mesh.position.set(Math.cos(b.angle)*b.p.d, 0, Math.sin(b.angle)*b.p.d);
  });
  if (playing){ moonA += dt*speed*1.6; belt.rotation.y += dt*speed*.03; }
  moon.position.set(earth.position.x + Math.cos(moonA)*3.2, 0, earth.position.z + Math.sin(moonA)*3.2);
  if (level === 'solar' && selected) cam.tTarget.copy(bodies.find(b => b.p.id === selected).mesh.position);
  else if (level !== 'solar' && focus) focus.getWorldPosition(cam.tTarget); 
  cam.target.lerp(cam.tTarget, .08); cam.dist += (cam.tDist-cam.dist)*.08;
  camera.position.set(cam.target.x + cam.dist*Math.sin(cam.phi)*Math.cos(cam.theta), cam.target.y + cam.dist*Math.cos(cam.phi), cam.target.z + cam.dist*Math.sin(cam.phi)*Math.sin(cam.theta));
  camera.lookAt(cam.target); renderer.render(scene, camera);
});

// ---------- AR ----------
const arDlg = $('#arDlg'), mv = $('#mv'), note = $('#arNote');
mv.src = INL ? INL.GLB : 'assets/models/solar-system.glb';
$('#arBtn').onclick = () => arDlg.showModal();
mv.addEventListener('load', () => { note.textContent = mv.canActivateAR
  ? 'Нажми «Поставить в комнате», наведи камеру на пол или стол и размести модель. Расстояния и размеры планет условные.'
  : 'AR на этом устройстве или в этом браузере недоступен — можно покрутить 3D-модель. Для AR нужен iPhone (Safari) или Android с ARCore (Chrome).'; });
mv.addEventListener('error', () => note.textContent = 'Не удалось загрузить модель.');

// ---------- викторина ----------
const quizDlg = $('#quizDlg'), quiz = $('#quiz');
let qi = 0, score = 0;
function renderQ(){
  if (qi >= QUIZ.length){ quiz.innerHTML = `<h3>Результат: ${score} из ${QUIZ.length}</h3><button class="btn accent" id="again">Пройти ещё раз</button>`; $('#again').onclick = () => { qi = score = 0; renderQ(); }; return; }
  const q = QUIZ[qi]; quiz.innerHTML = `<p class="q">Вопрос ${qi+1} из ${QUIZ.length}</p><h3>${q.q}</h3>` + q.o.map((t,i)=>`<button class="btn opt" data-i="${i}">${t}</button>`).join('') + '<p class="why"></p>';
  quiz.querySelectorAll('.opt').forEach(b => b.onclick = () => {
    const i = +b.dataset.i; if (i === q.a) score++;
    quiz.querySelectorAll('.opt').forEach(o => { o.disabled = true; o.classList.add(+o.dataset.i === q.a ? 'ok' : (o === b ? 'bad' : '')); });
    quiz.querySelector('.why').textContent = q.w;
    const n = document.createElement('button'); n.className = 'btn accent'; n.textContent = qi+1 < QUIZ.length ? 'Дальше' : 'Результат'; n.onclick = () => { qi++; renderQ(); }; quiz.append(n);
  });
}
$('#quizBtn').onclick = () => { qi = score = 0; renderQ(); quizDlg.showModal(); };
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());

// ---------- сравнение планет ----------
const cmpDlg = $('#cmpDlg'), cmp = $('#cmp');
const ROWS = [['dia','Диаметр','км',0],['distM','От Солнца','млн км',1],['yearD','Год','земных суток',0],['g','Сила тяжести','м/с²',1],['mn','Спутники','',0]];
const fmt = (v,d) => v == null ? '—' : v.toLocaleString('ru-RU', {maximumFractionDigits:d});
function renderCmp(a, b){
  const pa = PLANETS.find(p => p.id === a), pb = PLANETS.find(p => p.id === b);
  const opts = id => PLANETS.map(p => `<option value="${p.id}"${p.id === id ? ' selected' : ''}>${p.name}</option>`).join('');
  const ratio = pb.dia / pa.dia;
  let h = `<h3>Сравнение планет</h3><div class="pick"><select id="ca">${opts(a)}</select><select id="cb">${opts(b)}</select></div>
    <p class="why">${pa.id === pb.id ? 'Выбери две разные планеты.' : `По диаметру ${ratio >= 1 ? pb.name : pa.name} больше, чем ${ratio >= 1 ? pa.name : pb.name}, в ${(ratio >= 1 ? ratio : 1/ratio).toLocaleString('ru-RU', {maximumFractionDigits:1})} раза.`}</p><table>`;
  ROWS.forEach(([k,l,u,d]) => { const va = pa[k], vb = pb[k], mx = Math.max(va||0, vb||0) || 1;
    h += `<tr><th colspan="2">${l}${u ? ', ' + u : ''}</th></tr><tr><td><b>${fmt(va,d)}</b><span class="bar" style="width:${(va||0)/mx*100}%;background:${pa.color}"></span></td><td><b>${fmt(vb,d)}</b><span class="bar" style="width:${(vb||0)/mx*100}%;background:${pb.color}"></span></td></tr>`; });
  cmp.innerHTML = h + '</table><p class="why">Для Юпитера, Сатурна, Урана и Нептуна число спутников приблизительное.</p>';
  $('#ca').onchange = $('#cb').onchange = () => renderCmp($('#ca').value, $('#cb').value);
}
$('#cmpBtn').onclick = () => { renderCmp(selected && selected !== 'earth' ? selected : 'mercury', 'earth'); cmpDlg.showModal(); };

// ---------- уровни: соседние звёзды и галактика ----------
const stars = new THREE.Group(), galaxy = new THREE.Group(); scene.add(stars, galaxy); stars.visible = galaxy.visible = false;
const trappist = new THREE.Group(), local = new THREE.Group(); scene.add(trappist, local); trappist.visible = local.visible = false;
const GROUPS = {solar, stars, galaxy, trappist, local};
const pickables = {stars:[], galaxy:[], trappist:[], local:[]}, items = {stars:[], galaxy:[], trappist:[], local:[]};
const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'#fff'); g.addColorStop(.35,'rgba(255,255,255,.55)'); g.addColorStop(1,'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0,0,64,64); return new THREE.CanvasTexture(c); })();
function label(text, w){ const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.font = '600 28px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = '#000'; x.shadowBlur = 6; x.fillStyle = '#e8eefc'; x.fillText(text, 128, 32);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c), transparent:true, depthTest:false})); s.scale.set(w, w/4, 1); return s; }
const ST = [[-.3,155,176,255],[0,170,191,255],[.4,248,247,255],[.7,255,244,234],[1,255,210,161],[1.5,255,170,100],[2,255,130,80]];
function starColor(ci){ ci = Math.min(Math.max(ci == null ? 1.5 : ci, -.3), 2); let i = 1; while (ST[i][0] < ci) i++;
  const a = ST[i-1], b = ST[i], t = (ci-a[0])/(b[0]-a[0]); return new THREE.Color(...[1,2,3].map(k => (a[k]+(b[k]-a[k])*t)/255)); }
function spText(sp){ if (!sp) return 'Звезда'; if (/^D/.test(sp)) return 'Белый карлик — остаток погасшей звезды';
  const t = sp.replace(/^(esd|sd|d)/, '')[0]; return ({O:'Очень горячая голубая звезда',B:'Горячая голубая звезда',A:'Белая звезда',F:'Жёлто-белая звезда',G:'Жёлтая звезда, как Солнце',K:'Оранжевая звезда',M:'Красный карлик — тусклая и холодная звезда'})[t] || 'Звезда'; }
const fmtLy = d => d.toLocaleString('ru-RU', {maximumFractionDigits:2}) + ' св. лет';
function addItem(lv, group, obj, hitR, it){ const hit = new THREE.Mesh(new THREE.SphereGeometry(hitR, 8, 6), new THREE.MeshBasicMaterial({visible:false}));
  hit.userData.id = it.id; obj.add(hit); pickables[lv].push(hit); items[lv].push({...it, obj}); group.add(obj); }

{ // звёзды
  const pos = [], col = [];
  STARS.forEach((s, i) => { pos.push(s.x, s.y, s.z); const c = starColor(s.ci); col.push(c.r, c.g, c.b);
    if (!s.n) return;
    const m = new THREE.Mesh(new THREE.SphereGeometry(.2, 16, 12), new THREE.MeshBasicMaterial({color:c})); m.position.set(s.x, s.y, s.z);
    const lb = label(s.n, 3.6); lb.position.y = .75; m.add(lb);
    addItem('stars', stars, m, .6, {id:'s'+i, name:s.n, color:'#'+c.getHexString(), kind:spText(s.sp), zoom:7,
      rows:[['Расстояние', fmtLy(s.d)], ['Спектральный класс', s.sp || '—'], ['Яркость на небе', s.mag == null ? '—' : s.mag.toLocaleString('ru-RU') + ' зв. вел.']],
      text:NOTES[s.en] || `Звезда на расстоянии ${fmtLy(s.d)} от Солнца. Чем больше звёздная величина, тем она тусклее.`}); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  stars.add(new THREE.Points(g, new THREE.PointsMaterial({size:8, sizeAttenuation:false, vertexColors:true, map:dot, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending})));
  const sun = new THREE.Mesh(new THREE.SphereGeometry(.3, 20, 14), new THREE.MeshBasicMaterial({color:0xffc34d})); const sl = label('Солнце', 3.6); sl.position.y = .85; sun.add(sl);
  addItem('stars', stars, sun, .7, {id:'sun', name:'Солнце', color:'#ffc34d', kind:'Наша звезда, жёлтый карлик', zoom:7, rows:[['Расстояние','0'],['Спектральный класс','G2V'],['Яркость на небе','−26,7 зв. вел.']], text:'Центр нашей системы. Все остальные звёзды здесь показаны относительно Солнца.'});
  items.stars.unshift(items.stars.pop());
  [5,10,15,20].forEach(r => { const p = []; for (let i=0;i<=96;i++) p.push(new THREE.Vector3(Math.cos(i/96*6.2832)*r, 0, Math.sin(i/96*6.2832)*r));
    stars.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({color:0x2a3a66, transparent:true, opacity:.8})));
    const l = label(r + ' св. лет', 3); l.position.set(r, 0, 0); stars.add(l); });
}
{ // галактика
  const N = 45000, pos = new Float32Array(N*3), col = new Float32Array(N*3), gs = () => (Math.random()+Math.random()+Math.random()-1.5)/1.5;
  for (let i=0;i<N;i++){ let x, y, z, c;
    if (i < N*.18){ const r = Math.abs(gs())*7+.3, t = Math.random()*6.283, p = Math.acos(2*Math.random()-1); x = r*Math.sin(p)*Math.cos(t); z = r*Math.sin(p)*Math.sin(t); y = r*Math.cos(p)*.55; c = [1,.82,.58]; }
    else { const r = 3+Math.pow(Math.random(), .75)*48, th = (i%4)*Math.PI/2 + 2.4*Math.log(r/3) + gs()*(.5+.4*r/50), k = r/50;
      x = r*Math.cos(th)+gs()*.8; z = r*Math.sin(th)+gs()*.8; y = gs()*1.1; c = Math.random() < .04 ? [1,.45,.7] : [1-.45*k, .85-.1*k, .65+.35*k]; }
    const b = .5+Math.random()*.5; pos.set([x,y,z], i*3); col.set([c[0]*b, c[1]*b, c[2]*b], i*3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  galaxy.add(new THREE.Points(g, new THREE.PointsMaterial({size:.55, vertexColors:true, map:dot, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending})));
  const mk = (color, r) => new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial({color}));
  const me = mk(0xffc34d, .6); me.position.set(26*Math.cos(.9), 0, 26*Math.sin(.9)); const l1 = label('Мы здесь', 14); l1.position.y = 3; me.add(l1);
  addItem('galaxy', galaxy, me, 2.5, {id:'gsun', name:'Мы здесь', color:'#ffc34d', kind:'Солнечная система в Млечном Пути', zoom:30,
    rows:[['От центра','≈ 26 000 св. лет'],['Оборот вокруг центра','≈ 230 млн лет'],['Скорость','≈ 220 км/с']], text:'Мы живём в одном из рукавов галактики. Положение на схеме приблизительное.'});
  const ce = mk(0xfff0d0, .9); const l2 = label('Центр галактики', 16); l2.position.y = 3.5; ce.add(l2);
  addItem('galaxy', galaxy, ce, 3, {id:'gcenter', name:'Центр галактики', color:'#fff0d0', kind:'Сверхмассивная чёрная дыра Стрелец A*', zoom:30,
    rows:[['Масса','≈ 4 млн масс Солнца'],['От нас','≈ 26 000 св. лет']], text:'Изображение этой чёрной дыры получили в 2022 году с помощью телескопа Event Horizon Telescope.'});
  addItem('galaxy', galaxy, new THREE.Object3D(), .01, {id:'gall', name:'Млечный Путь', color:'#9fb4ff', kind:'Спиральная галактика с перемычкой', zoom:100,
    rows:[['Диаметр','≈ 100 000 св. лет'],['Звёзд','сотни миллиардов'],['Возраст','более 13 млрд лет']], text:'Схема приблизительная: точную форму галактики изнутри определить трудно. Рукава и перемычка показаны упрощённо.'});
  items.galaxy.unshift(items.galaxy.pop()); pickables.galaxy.pop();
}
function selectItem(id){
  const it = id && items[level].find(x => x.id === id); selected = it ? id : null; focus = it ? it.obj : null;
  chips.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c.dataset.id === selected));
  if (!it){ info.hidden = true; cam.tDist = HOME[level]; cam.tTarget.set(0,0,0); return; }
  info.innerHTML = `<h2>${it.name}</h2><p class="kind">${it.kind}</p><dl>${it.rows.map(([a,b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><p>${it.text}</p>`;
  info.hidden = false; cam.tDist = clampD(it.zoom); centerChip(id);
}
const HOME = {solar:72, stars:24, galaxy:100, trappist:48, local:45};
const HINTS = {solar:'Перетащи, чтобы вращать · колесо или щипок — масштаб · нажми на планету',
  stars:'Звёзды в радиусе 20 световых лет от Солнца. Расстояния реальные, размеры звёзд условные.', galaxy:'Схематичная модель Млечного Пути: форма приблизительная.',
  trappist:'Орбиты и периоды обращения в реальных пропорциях. Размеры звезды и планет, а также цвета условные.',
  local:'Местная группа: галактики в радиусе около 3 млн световых лет. Расстояния реальные, размеры галактик условные.'};
function switchLevel(l){
  if (l === level) return; canvas.style.opacity = 0;
  setTimeout(() => { level = l; document.body.dataset.level = l; Object.entries(GROUPS).forEach(([k, g]) => g.visible = k === l);
    selected = null; focus = null; info.hidden = true; cam.target.set(0,0,0); cam.tTarget.set(0,0,0); cam.tDist = cam.dist = HOME[l];
    setChips(l === 'solar' ? PLANETS : items[l]); $('#hint').textContent = HINTS[l];
    document.querySelectorAll('#levels button').forEach(b => b.setAttribute('aria-pressed', b.dataset.level === l)); canvas.style.opacity = 1; }, 260);
}
document.querySelectorAll('#levels button').forEach(b => b.onclick = () => switchLevel(b.dataset.level));
function tick(dt){ if (playing && galaxy.visible) galaxy.rotation.y += dt*speed*.02;
  if (trappist.visible) tpl.forEach(o => { if (playing) o.ang += dt*speed*o.w; o.m.position.set(Math.cos(o.ang)*o.r, 0, Math.sin(o.ang)*o.r); }); }

// ---------- TRAPPIST-1 ----------
const f2 = (v, d = 2) => v.toLocaleString('ru-RU', {maximumFractionDigits:d});
const TP = [['b',1.116,1.37,1.51,.01154,'#c9a27e'],['c',1.097,1.31,2.42,.0158,'#b08968'],['d',.788,.388,4.05,.02227,'#9db4c0'],['e',.92,.692,6.1,.02925,'#6fa8dc'],
  ['f',1.045,1.039,9.21,.03849,'#7bb27e'],['g',1.129,1.321,12.35,.04683,'#8ab6d6'],['h',.755,.326,18.77,.06189,'#c0c8d4']];
const TNOTE = {b:'Ближайшая к звезде и самая горячая из семи.', e:'Находится в зоне, где теоретически возможна жидкая вода.', f:'Находится в зоне, где теоретически возможна жидкая вода.', g:'Находится в зоне, где теоретически возможна жидкая вода.', h:'Самая далёкая и самая холодная из семи.'};
const tpl = [];
{ const star = new THREE.Mesh(new THREE.SphereGeometry(3, 32, 24), new THREE.MeshBasicMaterial({color:0xff7a4a})), sl = label('TRAPPIST-1', 12); sl.position.y = 5.5; star.add(sl);
  addItem('trappist', trappist, star, 4, {id:'tstar', name:'TRAPPIST-1', color:'#ff7a4a', kind:'Ультрахолодный красный карлик', zoom:16,
    rows:[['От Солнца','≈ 40 св. лет'],['Масса','≈ 9% массы Солнца'],['Радиус','≈ 12% радиуса Солнца'],['Температура','≈ 2 500 К']],
    text:'Звезда в созвездии Водолея. В 2016–2017 годах у неё нашли семь планет. Орбиты всех семи уместились бы внутри орбиты Меркурия.'});
  TP.forEach(([n, R, M, P, a, c], i) => { const r = a*485, m = new THREE.Mesh(new THREE.SphereGeometry(.9*R, 24, 16), new THREE.MeshStandardMaterial({color:c, roughness:.9})), lb = label(n, 4); lb.position.y = 2; m.add(lb);
    tpl.push({m, r, w:.6*1.51/P, ang:i*1.3});
    const p = []; for (let k=0;k<=96;k++) p.push(new THREE.Vector3(Math.cos(k/96*6.2832)*r, 0, Math.sin(k/96*6.2832)*r));
    trappist.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({color:0x32436f, transparent:true, opacity:.8})));
    addItem('trappist', trappist, m, 1.6, {id:'t'+n, name:'TRAPPIST-1 '+n, color:c, kind:'Экзопланета', zoom:7,
      rows:[['Радиус', f2(R,3)+' радиуса Земли'],['Масса', '≈ '+f2(M,2)+' массы Земли'],['Год', f2(P)+' суток'],['От звезды', f2(a,4)+' а. е.']],
      text:(TNOTE[n] || (R > 1 ? 'Немного крупнее Земли.' : 'Меньше Земли.')) + ' Цвет на схеме условный: как планета выглядит на самом деле, неизвестно.'}); });
}

// ---------- Местная группа ----------
const gauss = () => (Math.random()+Math.random()+Math.random()-1.5)/1.5;
// l, b — галактические координаты (градусы), d — расстояние (св. лет), vr — условный радиус на схеме, sp — спираль
const LG = [
 {id:'lmw',name:'Млечный Путь',kind:'Спиральная галактика с перемычкой',l:0,b:0,d:0,vr:1,sp:1,rgb:[.7,.8,1],tilt:.3,rows:[['Диаметр','≈ 100 000 св. лет'],['Звёзд','сотни миллиардов']],text:'Наш дом. Вместе с Андромедой — одна из двух крупнейших галактик Местной группы.'},
 {id:'m31',name:'Андромеда',kind:'Спиральная галактика',l:121.2,b:-21.6,d:2.54e6,vr:2,sp:1,rgb:[.9,.85,1],tilt:1.2,rows:[['Расстояние','≈ 2,5 млн св. лет'],['Диаметр','≈ 220 000 св. лет'],['Звёзд','≈ 1 трлн']],text:'Ближайшая к нам крупная галактика, видна невооружённым глазом как слабое пятно. Сближается с Млечным Путём; возможное столкновение — через несколько миллиардов лет, прогнозы уточняются.'},
 {id:'m33',name:'Галактика Треугольника',kind:'Спиральная галактика',l:133.6,b:-31.3,d:2.73e6,vr:.9,sp:1,rgb:[.75,.9,1],tilt:.5,rows:[['Расстояние','≈ 2,7 млн св. лет'],['Диаметр','≈ 60 000 св. лет']],text:'Третья по величине галактика Местной группы после Андромеды и Млечного Пути.'},
 {id:'lmc',name:'Большое Магелланово Облако',kind:'Карликовая галактика, спутник Млечного Пути',l:280.5,b:-32.9,d:1.6e5,vr:.35,rgb:[.9,.9,1],rows:[['Расстояние','≈ 160 000 св. лет'],['Диаметр','≈ 14 000 св. лет']],text:'Видно невооружённым глазом в южном полушарии.'},
 {id:'smc',name:'Малое Магелланово Облако',kind:'Карликовая галактика, спутник Млечного Пути',l:302.8,b:-44.3,d:2e5,vr:.25,rgb:[.9,.9,1],rows:[['Расстояние','≈ 200 000 св. лет'],['Диаметр','≈ 7 000 св. лет']],text:'Видно невооружённым глазом в южном небе.'},
 {id:'sgr',name:'Карликовая галактика в Стрельце',kind:'Карликовая галактика, спутник Млечного Пути',l:5.6,b:-14.2,d:8.5e4,vr:.2,rgb:[1,.9,.75],rows:[['Расстояние','≈ 85 000 св. лет']],text:'Млечный Путь разрывает её приливными силами: звёзды вытягиваются в длинные потоки.'},
 {id:'n6822',name:'NGC 6822 (галактика Барнарда)',kind:'Неправильная карликовая галактика',l:25.3,b:-18.4,d:1.6e6,vr:.3,rgb:[.8,.9,1],rows:[['Расстояние','≈ 1,6 млн св. лет']],text:'Одна из ближайших к нам галактик за пределами спутников Млечного Пути.'},
 {id:'ic1613',name:'IC 1613',kind:'Неправильная карликовая галактика',l:129.7,b:-60.6,d:2.4e6,vr:.3,rgb:[.8,.9,1],rows:[['Расстояние','≈ 2,4 млн св. лет']],text:'Входит в Местную группу.'},
 {id:'leo1',name:'Лев I',kind:'Карликовая сфероидальная галактика',l:226,b:49.1,d:8.2e5,vr:.2,rgb:[1,.9,.75],rows:[['Расстояние','≈ 820 000 св. лет']],text:'Далёкий спутник Млечного Пути.'}];
LG.forEach(g => { const D = g.d/1e5, L = g.l*Math.PI/180, B = g.b*Math.PI/180, o = new THREE.Object3D();
  o.position.set(D*Math.cos(B)*Math.cos(L), D*Math.sin(B), -D*Math.cos(B)*Math.sin(L));
  const n = g.sp ? 3000 : 300, pos = new Float32Array(n*3), col = new Float32Array(n*3);
  for (let i=0;i<n;i++){ let x, y, z; if (g.sp){ const r = Math.pow(Math.random(), .6)*g.vr, th = (i%2)*Math.PI + 3*Math.log(1+r/g.vr*6) + gauss()*.35; x = r*Math.cos(th); z = r*Math.sin(th); y = gauss()*g.vr*.04; }
    else { x = gauss()*g.vr; y = gauss()*g.vr*.6; z = gauss()*g.vr; }
    const k = .5+Math.random()*.5; pos.set([x,y,z], i*3); col.set([g.rgb[0]*k, g.rgb[1]*k, g.rgb[2]*k], i*3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({size:.3, vertexColors:true, map:dot, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending})); pts.rotation.x = g.tilt || 0; o.add(pts);
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({map:dot, color:new THREE.Color(...g.rgb), transparent:true, opacity:.55, blending:THREE.AdditiveBlending, depthWrite:false})); gl.scale.setScalar(g.vr*2.6); o.add(gl);
  const lb = label(g.name.replace(' (галактика Барнарда)', ''), 9); lb.position.y = g.vr + 1.2; o.add(lb);
  addItem('local', local, o, Math.max(g.vr*1.3, .8), {id:g.id, name:g.name, color:'#'+new THREE.Color(...g.rgb).getHexString(), kind:g.kind, zoom:Math.max(g.vr*6, 4), rows:g.rows, text:g.text}); });
[10,20,30].forEach(r => { const p = []; for (let i=0;i<=120;i++) p.push(new THREE.Vector3(Math.cos(i/120*6.2832)*r, 0, Math.sin(i/120*6.2832)*r));
  local.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({color:0x2a3a66, transparent:true, opacity:.8})));
  const l = label(r/10 + ' млн св. лет', 8); l.position.set(r, 0, 0); local.add(l); });

// ---------- «Мой вес» и скрытие интерфейса ----------
const wDlg = $('#wDlg'), kg = $('#kg'), wRows = $('#wRows');
const WB = [...PLANETS.filter(p => p.id !== 'sun'), {name:'Луна', g:1.62, color:'#aaaaaa'}];
function renderW(){ const m = Math.max(parseFloat(kg.value) || 0, 0), mx = Math.max(...WB.map(p => p.g));
  wRows.innerHTML = WB.map(p => `<div class="wr"><span>${p.name}</span><span class="wb"><i style="width:${p.g/mx*100}%;background:${p.color}"></i></span><b>${f2(m*p.g/9.81, 1)} кг</b></div>`).join(''); }
kg.oninput = renderW; $('#wBtn').onclick = () => { renderW(); wDlg.showModal(); };
$('#uiBtn').onclick = e => { const off = document.body.classList.toggle('ui-off'); e.currentTarget.textContent = off ? 'Показать' : 'Скрыть всё'; e.currentTarget.setAttribute('aria-pressed', off); };

// ---------- раскладка нижней панели ----------
function centerChip(id){ const el = chips.querySelector(`[data-id="${id}"]`); if (el) chips.scrollTo({left:el.offsetLeft - (chips.clientWidth - el.offsetWidth)/2, behavior:'smooth'}); }
{ const dock = $('#dock'), setDock = () => document.documentElement.style.setProperty('--dock', dock.offsetHeight + 'px');
  setDock(); if (window.ResizeObserver) new ResizeObserver(setDock).observe(dock); }
