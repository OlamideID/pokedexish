/* ─── CONFIG ─── */
const API = 'https://pokeapi.co/api/v2/pokemon';
const LIMIT = 24;
const SCROLL_THRESH = 0.82;
const FAV_KEY = 'pokedex_v2_favorites';

/* ─── STATE ─── */
const S = {
    all: [],
    nextUrl: null,
    total: 0,
    loading: false,
    searchQuery: '',
    cache: {},
    searchTimeout: null,
    favorites: loadFavorites(),   // Set of pokemon names
};

/* ─── DOM REFS ─── */
const $ = id => document.getElementById(id);
const splash = $('splash');
const app = $('app');
const grid = $('pokemon-grid');
const detailPanel = $('detail-panel');
const searchInput = $('search-input');
const clearBtn = $('clear-btn');
const scrollTopBtn = $('scroll-top');
const themeToggle = $('theme-toggle');
const browseCount = $('browse-count');
const countNum = $('count-num');
const loaderMore = $('grid-loader-more');
const favsSection = $('favorites-section');
const favsList = $('favorites-list');

/* ─── SPLASH ─── */
setTimeout(() => {
    splash.classList.add('gone');
    app.classList.add('show');
    init();
}, 1800);

/* ─── INIT ─── */
async function init() {
    await loadBatch();
    renderFavoritesSection();
    setupEvents();
}

/* ─── FETCH LIST ─── */
async function loadBatch(url = `${API}?limit=${LIMIT}&offset=0`) {
    if (S.loading) return;
    S.loading = true;
    loaderMore.classList.add('show');

    try {
        const r = await fetch(url);
        const d = await r.json();
        S.total = d.count;
        S.nextUrl = d.next;
        S.all = [...S.all, ...d.results];

        countNum.textContent = S.total.toLocaleString();
        browseCount.textContent = `${S.all.length.toLocaleString()} of ${S.total.toLocaleString()} loaded`;

        appendCards(d.results);
    } catch (e) { console.error(e); }

    S.loading = false;
    loaderMore.classList.remove('show');
    const gl = $('grid-loader');
    if (gl) gl.style.display = 'none';
}

/* ─── FETCH DETAIL ─── */
async function fetchDetail(nameOrUrl) {
    const key = nameOrUrl;
    if (S.cache[key]) return S.cache[key];
    const url = nameOrUrl.startsWith('http')
        ? nameOrUrl
        : `${API}/${nameOrUrl.toLowerCase().trim()}`;
    try {
        const r = await fetch(url);
        if (!r.ok) return null;
        const d = await r.json();
        S.cache[key] = d;
        S.cache[d.name] = d;
        return d;
    } catch { return null; }
}

/* ─── CARDS ─── */
function appendCards(list) {
    list.forEach((p, i) => grid.appendChild(makeCard(p, i)));
}

function makeCard(p, delay = 0) {
    const id = idFromUrl(p.url);
    const img = artUrl(id);
    const isFav = S.favorites.has(p.name);

    const div = document.createElement('div');
    div.className = `poke-card${isFav ? ' is-fav' : ''}`;
    div.style.animationDelay = `${Math.min(delay * 35, 300)}ms`;
    div.dataset.name = p.name;
    div.dataset.url = p.url;

    div.innerHTML = `
    <div class="card-img-area">
      <span class="card-num">#${String(id).padStart(3, '0')}</span>
      <span class="card-fav-star">★</span>
      <img class="card-img" src="${img}" alt="${p.name}" loading="lazy"
           onerror="this.src='https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png'"/>
    </div>
    <div class="card-body">
      <p class="card-name">${p.name}</p>
      <div class="card-types" id="ct-${id}"></div>
    </div>`;

    div.addEventListener('click', () => openDetail(p.name));

    // lazy-load types
    fetchDetail(p.url).then(d => {
        if (!d) return;
        const el = div.querySelector(`#ct-${id}`);
        if (el) el.innerHTML = typePills(d.types);
    });

    return div;
}

/* ─── SEARCH ─── */
function handleSearch(q) {
    S.searchQuery = q.trim();
    clearBtn.classList.toggle('show', q.length > 0);
    clearTimeout(S.searchTimeout);

    if (!S.searchQuery) {
        detailPanel.classList.remove('show');
        detailPanel.innerHTML = '';
        $('browse-section').style.display = '';
        return;
    }

    $('browse-section').style.display = 'none';
    detailPanel.innerHTML = '';
    detailPanel.classList.add('show');

    S.searchTimeout = setTimeout(() => {
        showDetailLoader();
        fetchDetail(S.searchQuery).then(d => {
            if (d) renderDetail(d);
            else renderDetailError(S.searchQuery);
        });
    }, 400);
}

/* ─── DETAIL RENDER ─── */
function showDetailLoader() {
    detailPanel.innerHTML = `
    <div class="detail-card">
      <div class="detail-header">
        <div class="detail-header-bg" style="background:var(--surface2)"></div>
        <div class="skeleton" style="width:140px;height:140px;border-radius:50%;flex-shrink:0;position:relative;z-index:1"></div>
        <div style="flex:1;position:relative;z-index:1">
          <div class="skeleton" style="width:60px;height:12px;margin-bottom:12px"></div>
          <div class="skeleton" style="width:180px;height:36px;margin-bottom:14px;border-radius:10px"></div>
          <div style="display:flex;gap:6px">
            <div class="skeleton" style="width:64px;height:24px;border-radius:50px"></div>
          </div>
        </div>
      </div>
      <div class="detail-body">
        <div class="skeleton" style="width:100%;height:160px;border-radius:12px;margin-bottom:20px"></div>
        <div class="skeleton" style="width:100%;height:80px;border-radius:12px"></div>
      </div>
    </div>`;
}

function renderDetailError(q) {
    detailPanel.innerHTML = `
    <div class="detail-card">
      <div class="detail-error">
        <div class="detail-error-icon">⚡</div>
        <h3>No Pokémon Found</h3>
        <p>We couldn't find a Pokémon named "<strong>${escHtml(q)}</strong>". Check the spelling and try again.</p>
      </div>
    </div>`;
}

function renderDetail(d) {
    const id = d.id;
    const img = artUrl(id);
    const bg = typeHeaderBg(d.types[0]?.type.name);
    const isFav = S.favorites.has(d.name);

    const statLabels = {
        'hp': 'HP', 'attack': 'Attack', 'defense': 'Defense',
        'special-attack': 'Sp. Atk', 'special-defense': 'Sp. Def', 'speed': 'Speed'
    };

    detailPanel.innerHTML = `
    <div class="detail-card">
      <div class="detail-header">
        <div class="detail-header-bg" style="background:${bg}"></div>
        <div class="detail-header-ring"></div>
        <img class="detail-img" src="${img}" alt="${d.name}"
             onerror="this.src='https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png'"/>
        <div class="detail-meta">
          <div class="detail-num">#${String(id).padStart(3, '0')}</div>
          <h2 class="detail-name">${d.name}</h2>
          <div class="type-row">${typePills(d.types)}</div>
        </div>
      </div>
      <div class="detail-body">
        <div class="info-grid">
          <div class="info-tile">
            <div class="info-tile-label">Height</div>
            <div class="info-tile-val">${(d.height * 0.1).toFixed(1)} m</div>
          </div>
          <div class="info-tile">
            <div class="info-tile-label">Weight</div>
            <div class="info-tile-val">${(d.weight * 0.1).toFixed(1)} kg</div>
          </div>
          <div class="info-tile">
            <div class="info-tile-label">Species</div>
            <div class="info-tile-val">${d.species?.name || '—'}</div>
          </div>
        </div>

        <div class="section-title">Base Stats</div>
        <div class="stats-grid">
          ${d.stats.map(s => {
        const pct = Math.min((s.base_stat / 255) * 100, 100);
        const color = statFill(s.base_stat);
        const label = statLabels[s.stat.name] || s.stat.name;
        return `<div class="stat-row">
              <span class="stat-label">${label}</span>
              <span class="stat-num">${s.base_stat}</span>
              <div class="stat-track">
                <div class="stat-fill" style="width:0%;background:${color}" data-pct="${pct}"></div>
              </div>
            </div>`;
    }).join('')}
        </div>

        <div class="section-title">Abilities</div>
        <div class="abilities-row">
          ${d.abilities.map(a =>
        `<span class="ability-chip${a.is_hidden ? ' hidden-ability' : ''}">${a.ability.name}</span>`
    ).join('')}
        </div>

        <div class="section-title">Moves
          <span style="color:var(--text3);font-size:.7em;letter-spacing:.05em">(${d.moves.length} total)</span>
        </div>
        <div class="moves-wrap">
          ${d.moves.slice(0, 60).map(m => `<span class="move-tag">${m.move.name}</span>`).join('')}
        </div>

        <button class="fav-btn${isFav ? ' is-fav' : ''}" id="detail-fav-btn" data-name="${d.name}">
          <span class="fav-btn-star">★</span>
          <span class="fav-btn-label">${isFav ? 'Remove from Favorites' : 'Add to Favorites'}</span>
        </button>
      </div>
    </div>`;

    // animate stat bars
    requestAnimationFrame(() => {
        document.querySelectorAll('.stat-fill').forEach(b => {
            b.style.width = b.dataset.pct + '%';
        });
    });

    // wire up fav button
    $('detail-fav-btn').addEventListener('click', () => {
        toggleFavorite(d.name);
        const btn = $('detail-fav-btn');
        const isFavNow = S.favorites.has(d.name);
        btn.classList.toggle('is-fav', isFavNow);
        btn.querySelector('.fav-btn-label').textContent =
            isFavNow ? 'Remove from Favorites' : 'Add to Favorites';
    });
}

function openDetail(name) {
    searchInput.value = name;
    handleSearch(name);
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ─── FAVORITES ─── */
function loadFavorites() {
    try { return new Set(JSON.parse(localStorage.getItem(FAV_KEY)) || []); }
    catch { return new Set(); }
}

function saveFavorites() {
    localStorage.setItem(FAV_KEY, JSON.stringify([...S.favorites]));
}

function toggleFavorite(name) {
    if (S.favorites.has(name)) {
        S.favorites.delete(name);
    } else {
        S.favorites.add(name);
    }
    saveFavorites();

    // update card star in grid
    const card = grid.querySelector(`[data-name="${name}"]`);
    if (card) card.classList.toggle('is-fav', S.favorites.has(name));

    renderFavoritesSection();
}

async function renderFavoritesSection() {
    if (S.favorites.size === 0) {
        favsSection.classList.remove('show');
        return;
    }

    favsSection.classList.add('show');
    favsList.innerHTML = '';

    for (const name of S.favorites) {
        const d = await fetchDetail(name);
        if (!d) continue;
        const spriteUrl = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${d.id}.png`;

        const chip = document.createElement('div');
        chip.className = 'fav-chip';
        chip.innerHTML = `
      <img src="${spriteUrl}" alt="${name}"/>
      <span class="fav-chip-name">${name}</span>
      <button class="fav-chip-remove" data-name="${name}" title="Remove">✕</button>`;

        chip.addEventListener('click', e => {
            if (e.target.classList.contains('fav-chip-remove')) return;
            openDetail(name);
        });
        chip.querySelector('.fav-chip-remove').addEventListener('click', e => {
            e.stopPropagation();
            toggleFavorite(name);
            // also update detail panel fav btn if open
            const btn = $('detail-fav-btn');
            if (btn && btn.dataset.name === name) {
                btn.classList.remove('is-fav');
                btn.querySelector('.fav-btn-label').textContent = 'Add to Favorites';
            }
        });

        favsList.appendChild(chip);
    }
}

/* ─── SCROLL ─── */
function onScroll() {
    const pos = window.scrollY + window.innerHeight;
    const total = document.documentElement.scrollHeight;
    scrollTopBtn.classList.toggle('show', window.scrollY > 400);
    if (!S.searchQuery && pos >= total * SCROLL_THRESH && !S.loading && S.nextUrl) {
        loadBatch(S.nextUrl);
    }
}

/* ─── EVENTS ─── */
function setupEvents() {
    searchInput.addEventListener('input', e => handleSearch(e.target.value));

    clearBtn.addEventListener('click', () => {
        searchInput.value = '';
        handleSearch('');
        searchInput.focus();
    });

    window.addEventListener('scroll', onScroll, { passive: true });

    scrollTopBtn.addEventListener('click', () =>
        window.scrollTo({ top: 0, behavior: 'smooth' })
    );

    themeToggle.addEventListener('click', toggleTheme);

    $('fav-clear-all').addEventListener('click', () => {
        S.favorites.clear();
        saveFavorites();
        // clear all card stars
        document.querySelectorAll('.poke-card.is-fav').forEach(c => c.classList.remove('is-fav'));
        renderFavoritesSection();
    });
}

/* ─── THEME ─── */
function toggleTheme() {
    const isDark = document.documentElement.dataset.theme === 'dark';
    document.documentElement.dataset.theme = isDark ? 'light' : 'dark';
    $('icon-sun').style.display = isDark ? 'block' : 'none';
    $('icon-moon').style.display = isDark ? 'none' : 'block';
}

/* ─── HELPERS ─── */
function idFromUrl(url) {
    const p = url.replace(/\/$/, '').split('/');
    return parseInt(p[p.length - 1], 10);
}

function artUrl(id) {
    return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;
}

function typePills(types) {
    return types.map(t => `<span class="type-pill type-${t.type.name}">${t.type.name}</span>`).join('');
}

function escHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function statFill(v) {
    if (v >= 100) return 'linear-gradient(90deg,#22c55e,#16a34a)';
    if (v >= 70) return 'linear-gradient(90deg,#6c63ff,#a78bfa)';
    if (v >= 45) return 'linear-gradient(90deg,#e5534b,#fb7185)';
    return 'linear-gradient(90deg,#f97316,#fb923c)';
}

function typeHeaderBg(type) {
    const map = {
        fire: 'linear-gradient(135deg,#3d1a00,#2d0a0a)',
        water: 'linear-gradient(135deg,#001a3d,#0a1a2d)',
        grass: 'linear-gradient(135deg,#0a2d00,#0a2d1a)',
        electric: 'linear-gradient(135deg,#2d2a00,#1a1a0a)',
        psychic: 'linear-gradient(135deg,#2d0030,#2d0015)',
        ice: 'linear-gradient(135deg,#002030,#001a2d)',
        dragon: 'linear-gradient(135deg,#1a0060,#0a0030)',
        dark: 'linear-gradient(135deg,#1a1408,#0d0d00)',
        fairy: 'linear-gradient(135deg,#3d0030,#2d001a)',
        fighting: 'linear-gradient(135deg,#3d1000,#2d0a00)',
        poison: 'linear-gradient(135deg,#2d0040,#1a0030)',
        ghost: 'linear-gradient(135deg,#1a0040,#0d0020)',
        steel: 'linear-gradient(135deg,#101a20,#0a1218)',
        bug: 'linear-gradient(135deg,#1a2d00,#0d1a00)',
        rock: 'linear-gradient(135deg,#2d2000,#1a1400)',
        ground: 'linear-gradient(135deg,#2d1a00,#1a1000)',
        flying: 'linear-gradient(135deg,#10183d,#0a1028)',
        normal: 'linear-gradient(135deg,#1a1a14,#111108)',
    };
    return map[type] || 'linear-gradient(135deg,#1a0533,#2d0a0a)';
}