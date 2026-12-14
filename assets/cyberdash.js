/* CyberDash 15M — configuración pública y lógica compartida */
const SUPABASE_URL = 'https://vcebgixksktaucwfxovg.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_ptMjHmn998NiN8gGEb7W6A_KZwktW3R';

const sb = (window.supabase && SUPABASE_URL && SUPABASE_ANON_KEY)
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    })
  : null;

/* Catálogo canónico de scripts/main.gd */
const SHIPS = [
  {type:'ship', id:'viper_cyan',      name:'Viper MK-I',      price:0,    accent:'#3ce8ff', tag:'Inicial',  desc:'Interceptor equilibrado estándar.'},
  {type:'ship', id:'crimson_fury',    name:'Crimson Fury',    price:300,  accent:'#ff2f87', tag:'Velocidad',desc:'Caza veloz con plasma carmesí.'},
  {type:'ship', id:'toxic_phantom',   name:'Toxic Phantom',   price:750,  accent:'#00ff88', tag:'Agilidad', desc:'Prototipo sigiloso de alta energía.'},
  {type:'ship', id:'solar_gold',      name:'Solar Sovereign', price:1600, accent:'#ffe600', tag:'Potencia', desc:'Nave de élite en oro cuántico.'},
  {type:'ship', id:'omega_void',      name:'Omega Void',      price:3000, accent:'#b829ea', tag:'Élite',    desc:'Nave experimental con cañón cuántico.'}
];

const UPGRADES = [
  {type:'upgrade', id:'shieldDuration',  name:'Generador de Escudo', price:120, accent:'#3ce8ff', tag:'Defensa', desc:'+1.5 s de duración del escudo.'},
  {type:'upgrade', id:'crystalMagnet',   name:'Imán Cuántico',       price:140, accent:'#00ff88', tag:'Cosecha', desc:'Atrae cristales a mayor distancia.'},
  {type:'upgrade', id:'weaponPower',     name:'Cañón Doble Plasma',  price:170, accent:'#ff2f87', tag:'Motor',   desc:'Cadencia superior y disparo doble.'}
];

const ITEMS = [...SHIPS, ...UPGRADES];
const SHIP_MAP = Object.fromEntries(SHIPS.map(s => [s.id, s]));
const UPGRADE_MAP = Object.fromEntries(UPGRADES.map(u => [u.id, u]));
const $ = id => document.getElementById(id);
const fmt = n => Number(n || 0).toLocaleString('es-ES');

/* ---------- Acceso piloto ---------- */
const modal = $('authModal');
const authBtn = $('authBtn');
const authStatus = $('authStatus');

function setAuthStatus(text, kind = '') {
  if (!authStatus) return;
  authStatus.textContent = text;
  authStatus.className = 'status ' + kind;
}
function showAuth() {
  if (!modal) return;
  const pass = $('password');
  if (pass) pass.autocomplete = 'current-password';
  modal.classList.add('on');
}
function applySession(session) {
  if (authBtn) {
    authBtn.textContent = session ? 'Piloto activo' : 'Acceder';
    authBtn.title = session && session.user.email ? session.user.email : '';
  }
  document.body.classList.toggle('is-logged', Boolean(session));
  const name = $('authName');
  if (name && session) name.textContent = session.user.email || 'Piloto 15M';
  loadBalance();
  if ($('profileRoot')) loadProfile();
}
if (authBtn) authBtn.onclick = showAuth;
if (modal) {
  $('authClose').onclick = () => modal.classList.remove('on');
  modal.addEventListener('click', e => { if (e.target === modal) modal.classList.remove('on'); });
}
if (sb) {
  sb.auth.getSession().then(({ data }) => applySession(data.session));
  sb.auth.onAuthStateChange((_event, session) => applySession(session));
}
function credentials() {
  return {
    email: $('email').value.trim(),
    password: $('password').value
  };
}
if ($('loginBtn')) $('loginBtn').onclick = async () => {
  const { email, password } = credentials();
  if (!email || !password) { setAuthStatus('Escribe correo y contraseña.', 'err'); return; }
  if (!sb) { setAuthStatus('Falta la configuración de Supabase.', 'err'); return; }
  setAuthStatus('Entrando…');
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) { setAuthStatus('Error: ' + error.message, 'err'); return; }
  setAuthStatus('Sesión iniciada.','ok');
  setTimeout(() => modal.classList.remove('on'), 600);
};
if ($('signupBtn')) $('signupBtn').onclick = async () => {
  const { email, password } = credentials();
  if (!email || !password) { setAuthStatus('Escribe correo y contraseña.', 'err'); return; }
  if (!sb) { setAuthStatus('Falta la configuración de Supabase.', 'err'); return; }
  setAuthStatus('Creando cuenta…');
  $('password').autocomplete = 'new-password';
  const { data, error } = await sb.auth.signUp({
    email, password,
    options: { data: { username: email.split('@')[0] } }
  });
  if (error) { setAuthStatus('Error: ' + error.message, 'err'); return; }
  setAuthStatus(data.session
    ? 'Cuenta creada. Ya puedes entrar.'
    : 'Cuenta creada. Revisa tu correo si Supabase pide confirmación.', 'ok');
};

/* ---------- Saldo visible ---------- */
async function loadBalance() {
  const value = $('balanceValue');
  if (!value || !sb) return;
  const { data: { user } } = await sb.auth.getUser();
  if (!user) { value.textContent = '—'; return; }
  const { data } = await sb.from('player_profiles')
    .select('crystals').eq('id', user.id).maybeSingle();
  value.textContent = data ? fmt(data.crystals) : '0';
}

/* ---------- Tienda ---------- */
function renderStore(filter = 'all') {
  const store = $('store');
  if (!store) return;
  const list = ITEMS.filter(i => filter === 'all' || i.type === filter);
  store.innerHTML = list.map(i => {
    const price = i.price === 0 ? 'GRATIS' : fmt(i.price);
    const unit = i.price === 0 ? '' : (i.type === 'upgrade' ? '/ NIVEL' : 'CRISTALES');
    return `
      <article class="item" style="--accent:${i.accent}">
        <div class="item-art ${i.type === 'upgrade' ? 'up' : ''}"><span class="item-tag">${i.tag}</span></div>
        <h3>${i.name}</h3>
        <p>${i.desc}</p>
        <div class="item-foot">
          <div class="price">${price}<small>${unit}</small></div>
          <span style="font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)">${i.type === 'ship' ? 'Nave' : 'Mejora'}</span>
        </div>
      </article>`;
  }).join('');
}
if ($('store')) {
  renderStore();
  $('filters').addEventListener('click', e => {
    const b = e.target.closest('.filter');
    if (!b) return;
    document.querySelectorAll('.filter').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    renderStore(b.dataset.f);
  });
}

/* ---------- Canjeo dentro de la tienda ---------- */
function setRedeemStatus(text, kind = '') {
  const el = $('redeemStatus');
  if (!el) return;
  el.textContent = text;
  el.className = 'status ' + kind;
}
if ($('codeInputs')) {
  const inputs = [...document.querySelectorAll('#codeInputs input')];
  inputs.forEach((inp, idx) => {
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/\D/g, '').slice(0, 4);
      if (inp.value.length === 4 && idx < 3) inputs[idx + 1].focus();
      setRedeemStatus('Listo para canjear.');
    });
    inp.addEventListener('keydown', e => {
      if (e.key === 'Backspace' && !inp.value && idx > 0) inputs[idx - 1].focus();
    });
  });
  $('codeInputs').addEventListener('paste', e => {
    const text = (e.clipboardData || window.clipboardData).getData('text');
    const digits = text.replace(/\D/g, '').slice(0, 16);
    if (!digits) return;
    e.preventDefault();
    for (let i = 0; i < 4; i++) inputs[i].value = digits.slice(i * 4, i * 4 + 4);
    inputs[3].focus();
  });
  $('clearBtn').onclick = () => {
    inputs.forEach(i => i.value = '');
    inputs[0].focus();
    setRedeemStatus('Listo para canjear.');
  };
  $('redeemBtn').onclick = async () => {
    const code = inputs.map(i => i.value).join('');
    if (code.length !== 16) { setRedeemStatus('Escribe los 16 dígitos (4 grupos de 4).', 'err'); return; }
    if (!sb) { setRedeemStatus('Falta la configuración pública de Supabase.', 'err'); return; }
    setRedeemStatus('Comprobando código…');
    const { data: { user }, error: userErr } = await sb.auth.getUser();
    if (userErr || !user) {
      setRedeemStatus('Inicia sesión como piloto antes de canjear.', 'err');
      showAuth();
      return;
    }
    const { data, error } = await sb.rpc('redeem_code', { p_code: code });
    if (error) { setRedeemStatus('No se pudo canjear: ' + error.message, 'err'); return; }
    if (!data || !data.ok) { setRedeemStatus((data && data.error) || 'Código no válido.', 'err'); return; }
    const item = ITEMS.find(i => i.id === data.reward_id && i.type === data.reward_type);
    const name = data.reward_type === 'crystals'
      ? fmt(data.amount) + ' cristales'
      : (item ? item.name : data.reward_id);
    setRedeemStatus('¡Canjeado! ' + name + '. Míralo en tu hangar.', 'ok');
    inputs.forEach(i => i.value = '');
    loadBalance();
  };
}

/* ---------- Hangar / perfil completo ---------- */
async function loadProfile() {
  const root = $('profileRoot');
  if (!root || !sb) return;
  root.innerHTML = '<div class="empty">Cargando datos del piloto…</div>';
  const { data: { user } } = await sb.auth.getUser();
  if (!user) {
    root.innerHTML = '<div class="empty">Inicia sesión para ver tus naves, cristales y mejoras.<br><br><button class="btn cyan" onclick="document.getElementById(\'authModal\').classList.add(\'on\')">ACCEDER</button></div>';
    return;
  }
  const { data, error } = await sb.from('player_profiles').select('*').eq('id', user.id).maybeSingle();
  if (error) {
    root.innerHTML = '<div class="empty">No se pudo cargar el perfil: ' + error.message + '</div>';
    return;
  }
  if (!data) {
    root.innerHTML = '<div class="empty">Todavía no hay perfil en la nube. Entra al juego una vez para crearlo.</div>';
    return;
  }

  const unlocked = Array.isArray(data.unlocked_ships) ? data.unlocked_ships : [];
  const upgrades = data.upgrades && typeof data.upgrades === 'object' ? data.upgrades : {};
  const equipped = data.equipped_ship || 'viper_cyan';
  const username = data.username || (user.email ? user.email.split('@')[0] : 'Piloto');

  const shipCards = SHIPS.map(s => {
    const owned = unlocked.includes(s.id);
    const isEquipped = equipped === s.id;
    return `
      <div class="ship-chip ${owned ? 'on' : 'locked'}" style="--accent:${s.accent}">
        <i></i>
        <div><b>${s.name}</b><span>${isEquipped ? 'Equipada' : (owned ? 'Desbloqueada' : 'Bloqueada')}</span></div>
      </div>`;
  }).join('');

  const upgradeRows = UPGRADES.map(u => {
    const level = Math.max(1, Math.min(5, parseInt(upgrades[u.id] || 1, 10) || 1));
    return `
      <div class="upgrade-row">
        <div class="upgrade-top"><b>${u.name}</b><span>NIVEL ${level}/5</span></div>
        <div class="bar"><span style="width:${level * 20}%"></span></div>
      </div>`;
  }).join('');

  root.innerHTML = `
    <div class="profile-grid">
      <section class="panel">
        <div class="panel-head"><h3>Resumen del piloto</h3><span>15M Cloud</span></div>
        <div class="stats-grid">
          <div class="stat"><strong>${fmt(data.crystals)}</strong><span>Cristales</span></div>
          <div class="stat"><strong>${fmt(data.level)}</strong><span>Nivel</span></div>
          <div class="stat"><strong>${fmt(data.xp)}</strong><span>XP</span></div>
          <div class="stat"><strong>${fmt(data.high_score)}</strong><span>Récord</span></div>
        </div>
        <div class="panel-head" style="margin-top:26px"><h3>Naves</h3><span>${unlocked.length}/${SHIPS.length} desbloqueadas</span></div>
        <div class="ship-list">${shipCards}</div>
      </section>
      <section class="panel">
        <div class="panel-head"><h3>Identidad</h3><span>Perfil completo</span></div>
        <div class="pilot-line">
          <div class="pilot-avatar">${username.slice(0, 2).toUpperCase()}</div>
          <div><b>${username}</b><span>${user.email || 'Piloto 15M'}</span></div>
        </div>
        <div class="panel-head"><h3>Mejoras</h3><span>Hasta nivel 5</span></div>
        ${upgradeRows}
        <div style="margin-top:26px;display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap">
          <a class="link-btn" href="tienda.html">Ir a la tienda →</a>
          <a class="link-btn" href="index.html">Volver al inicio →</a>
        </div>
      </section>
    </div>`;
}
/* Animación de entrada al hacer scroll */
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('in');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll('.item, .dl-card, .panel, .step').forEach((el, i) => {
    el.classList.add('reveal');
    el.style.transitionDelay = (i % 3) * 70 + 'ms';
    observer.observe(el);
  });
}

loadProfile();
loadBalance();
