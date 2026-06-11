/* ─── AE Virtual Class — app.js ─────────────────────────── */

const STORAGE_KEY = 'portal_accesos_data';
const SIZE_KEY    = 'portal_card_size';
let DATA = null;

// ─── INIT ──────────────────────────────────────────────
async function init() {
  DATA = loadFromStorage();

  if (!DATA) {
    try {
      const res = await fetch('links.json');
      if (!res.ok) throw new Error('No se pudo cargar links.json');
      DATA = await res.json();
      saveToStorage();
    } catch (e) {
      DATA = getFallbackData();
      saveToStorage();
      console.warn('Usando datos de respaldo:', e.message);
    }
  }

  applyMeta();
  buildCategoryNav();
  renderAll();
  setupSearch();
  setupAdminModal();
  setupSizeSwitcher();
  setupDragAndDrop();
  updateFooter();
}

// ─── PERSISTENCIA ──────────────────────────────────────
function saveToStorage() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(DATA)); }
  catch (e) { console.warn('No se pudo guardar en localStorage:', e); }
}

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

// ─── META ──────────────────────────────────────────────
function applyMeta() {
  const { title, subtitle } = DATA.site;
  document.title = `AE Virtual Class — ${title}`;
  // Keep "AE Virtual Class" as brand, show subtitle in hero
  document.getElementById('site-subtitle').textContent = subtitle;
}

// ─── FAVICON URL ───────────────────────────────────────
function getFaviconUrl(url) {
  try {
    const u = new URL(url);
    return `https://www.google.com/s2/favicons?domain=${u.hostname}&sz=64`;
  } catch { return null; }
}

// ─── CARD SIZE SWITCHER ─────────────────────────────────
function setupSizeSwitcher() {
  const saved = localStorage.getItem(SIZE_KEY) || 'large';
  applySize(saved);

  document.querySelectorAll('.size-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const size = btn.dataset.size;
      applySize(size);
      localStorage.setItem(SIZE_KEY, size);
    });
  });
}

function applySize(size) {
  document.body.classList.remove('size-large', 'size-medium', 'size-small');
  if (size !== 'large') document.body.classList.add(`size-${size}`);
  document.querySelectorAll('.size-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.size === size);
  });
}

// ─── CATEGORY NAV ──────────────────────────────────────
function buildCategoryNav() {
  const nav = document.getElementById('cat-nav');
  nav.querySelectorAll('.cat-pill:not([data-cat="all"])').forEach(el => el.remove());

  DATA.categories.forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'cat-pill';
    btn.dataset.cat = cat.id;
    btn.innerHTML = `${cat.icon} ${cat.name}`;
    btn.style.setProperty('--cat-color', cat.color);
    nav.appendChild(btn);
  });

  nav.addEventListener('click', e => {
    const pill = e.target.closest('.cat-pill');
    if (!pill) return;
    nav.querySelectorAll('.cat-pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    const activeCat = pill.dataset.cat;
    document.querySelectorAll('.cat-section').forEach(sec => {
      sec.style.display = (activeCat === 'all' || sec.dataset.catId === activeCat) ? '' : 'none';
    });
  });
}

// ─── RENDER ALL ─────────────────────────────────────────
function renderAll(query = '') {
  const main = document.getElementById('main-content');
  main.innerHTML = '';
  let totalVisible = 0;
  const q = query.trim().toLowerCase();

  DATA.categories.forEach(cat => {
    const links = q
      ? cat.links.filter(l =>
          l.name.toLowerCase().includes(q) ||
          (l.description || '').toLowerCase().includes(q) ||
          cat.name.toLowerCase().includes(q))
      : cat.links;

    if (links.length === 0) return;
    totalVisible += links.length;

    const section = document.createElement('div');
    section.className = 'cat-section';
    section.dataset.catId = cat.id;
    section.draggable = true;
    section.innerHTML = `
      <div class="cat-header" title="Arrastrar para reordenar">
        <svg class="cat-drag-handle" width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
          <circle cx="4.5" cy="3.5" r="1.3"/><circle cx="9.5" cy="3.5" r="1.3"/>
          <circle cx="4.5" cy="7"   r="1.3"/><circle cx="9.5" cy="7"   r="1.3"/>
          <circle cx="4.5" cy="10.5" r="1.3"/><circle cx="9.5" cy="10.5" r="1.3"/>
        </svg>
        <div class="cat-color-bar" style="background:${cat.color}"></div>
        <span class="cat-header-icon">${cat.icon}</span>
        <span class="cat-header-name">${cat.name}</span>
        <span class="drag-hint">Mantén para mover</span>
        <span class="cat-header-count">${links.length}</span>
      </div>
      <div class="cards-grid" id="grid-${cat.id}"></div>
    `;
    main.appendChild(section);

    const grid = section.querySelector(`#grid-${cat.id}`);
    links.forEach(link => grid.appendChild(createCard(link, cat.color, q)));
  });

  const noRes = document.getElementById('no-results');
  if (totalVisible === 0 && q) {
    noRes.classList.remove('hidden');
    document.getElementById('no-results-query').textContent = query;
  } else {
    noRes.classList.add('hidden');
  }

  const stats = document.getElementById('search-stats');
  if (q) {
    stats.classList.remove('hidden');
    stats.textContent = totalVisible === 0
      ? 'Sin coincidencias'
      : `${totalVisible} resultado${totalVisible !== 1 ? 's' : ''} encontrado${totalVisible !== 1 ? 's' : ''}`;
  } else {
    stats.classList.add('hidden');
  }

  // Re-bind drag events after render
  setupDragAndDrop();
  updateFooter();
}

// ─── CREATE CARD ────────────────────────────────────────
function createCard(link, color, query = '') {
  const a = document.createElement('a');
  a.href = link.url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.className = 'card';
  a.title = link.name;
  a.style.setProperty('--card-color', color);

  const name = query ? highlight(link.name, query) : escHtml(link.name);
  const desc = query ? highlight(link.description || '', query) : escHtml(link.description || '');

  let iconHtml = '';
  const emoji = link.icon && link.icon.trim();
  if (emoji && emoji !== '🔗') {
    iconHtml = `<span class="card-icon card-icon-emoji">${emoji}</span>`;
  } else {
    const favicon = getFaviconUrl(link.url);
    if (favicon) {
      iconHtml = `<div class="card-icon card-icon-img">
        <img src="${favicon}" alt="${escHtml(link.name)}"
             onerror="this.parentElement.innerHTML='${emoji || '🔗'}'">
      </div>`;
    } else {
      iconHtml = `<span class="card-icon card-icon-emoji">${emoji || '🔗'}</span>`;
    }
  }

  a.innerHTML = `
    <div class="card-accent-line" style="background:linear-gradient(90deg,${color},transparent)"></div>
    ${iconHtml}
    <div class="card-name">${name}</div>
    ${desc ? `<div class="card-desc">${desc}</div>` : ''}
    <div class="card-arrow">Abrir →</div>
  `;
  return a;
}

function highlight(text, query) {
  if (!query || !text) return escHtml(text);
  const re = new RegExp(`(${escRegex(query)})`, 'gi');
  return escHtml(text).replace(re, '<mark>$1</mark>');
}

// ─── DRAG AND DROP (categories) ─────────────────────────
let dragSrc = null;

function setupDragAndDrop() {
  const sections = document.querySelectorAll('.cat-section');

  sections.forEach(section => {
    section.addEventListener('dragstart', e => {
      dragSrc = section;
      section.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });

    section.addEventListener('dragend', () => {
      section.classList.remove('dragging');
      document.querySelectorAll('.cat-section').forEach(s => s.classList.remove('drag-over'));
    });

    section.addEventListener('dragover', e => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (section !== dragSrc) {
        document.querySelectorAll('.cat-section').forEach(s => s.classList.remove('drag-over'));
        section.classList.add('drag-over');
      }
    });

    section.addEventListener('dragleave', () => {
      section.classList.remove('drag-over');
    });

    section.addEventListener('drop', e => {
      e.preventDefault();
      section.classList.remove('drag-over');
      if (dragSrc && dragSrc !== section) {
        const main = document.getElementById('main-content');
        const allSections = [...main.querySelectorAll('.cat-section')];
        const srcIdx = allSections.indexOf(dragSrc);
        const tgtIdx = allSections.indexOf(section);

        // Reorder DATA.categories to match DOM reorder
        const [movedCat] = DATA.categories.splice(srcIdx, 1);
        DATA.categories.splice(tgtIdx, 0, movedCat);
        saveToStorage();

        // Reorder DOM
        if (srcIdx < tgtIdx) {
          section.after(dragSrc);
        } else {
          section.before(dragSrc);
        }

        // Rebuild nav to reflect new order
        buildCategoryNav();
      }
    });
  });
}

// ─── SEARCH ─────────────────────────────────────────────
function setupSearch() {
  const input = document.getElementById('search-input');
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => renderAll(input.value), 160);
  });
  input.addEventListener('keyup', () => {
    const pills = document.querySelectorAll('.cat-pill');
    if (input.value.trim()) {
      pills.forEach(p => p.classList.remove('active'));
      pills[0].classList.add('active');
      document.querySelectorAll('.cat-section').forEach(s => s.style.display = '');
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!document.getElementById('admin-modal').classList.contains('hidden')) return;
      if (input.value) { input.value = ''; renderAll(); input.blur(); }
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); input.focus(); }
  });
}

// ─── FOOTER ─────────────────────────────────────────────
function updateFooter() {
  const total = DATA.categories.reduce((acc, c) => acc + c.links.length, 0);
  const cats  = DATA.categories.length;
  document.getElementById('footer-count').textContent =
    `${total} acceso${total !== 1 ? 's' : ''} · ${cats} categoría${cats !== 1 ? 's' : ''}`;
}

// ─── ADMIN MODAL ────────────────────────────────────────
function setupAdminModal() {
  const modal    = document.getElementById('admin-modal');
  const btnOpen  = document.getElementById('btn-admin');
  const btnClose = document.getElementById('modal-close');

  btnOpen.addEventListener('click', () => { modal.classList.remove('hidden'); refreshAdminUI(); });
  btnClose.addEventListener('click', () => { modal.classList.add('hidden'); cancelEdit(); });
  modal.addEventListener('click', e => { if (e.target === modal) { modal.classList.add('hidden'); cancelEdit(); } });

  document.querySelectorAll('.admin-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.admin-panel').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
      if (tab.dataset.tab === 'json') refreshJsonExport();
      if (tab.dataset.tab === 'manage') refreshManageList();
      if (tab.dataset.tab === 'categories') refreshCategoriesList();
    });
  });

  document.getElementById('btn-add-link').addEventListener('click', handleAddOrEditLink);

  document.getElementById('f-icon').addEventListener('input', updateIconPreview);
  document.getElementById('f-url').addEventListener('input', updateIconPreview);

  document.getElementById('btn-copy-json').addEventListener('click', () => {
    const ta = document.getElementById('json-export');
    navigator.clipboard.writeText(ta.value).then(() => {
      const btn = document.getElementById('btn-copy-json');
      btn.textContent = '✅ Copiado';
      setTimeout(() => btn.textContent = 'Copiar JSON', 2000);
    });
  });

  document.getElementById('btn-reset-storage').addEventListener('click', () => {
    if (!confirm('¿Borrar todos los cambios y volver a los datos originales de links.json?')) return;
    localStorage.removeItem(STORAGE_KEY);
    location.reload();
  });

  document.getElementById('btn-add-cat').addEventListener('click', handleAddCategory);
}

// ─── ICON PREVIEW ───────────────────────────────────────
function updateIconPreview() {
  const emoji = document.getElementById('f-icon').value.trim();
  const url   = document.getElementById('f-url').value.trim();
  const preview = document.getElementById('icon-preview');

  if (emoji) {
    preview.innerHTML = `<span class="preview-emoji">${emoji}</span>`;
  } else if (url) {
    const favicon = getFaviconUrl(url);
    if (favicon) {
      preview.innerHTML = `<img src="${favicon}" alt="favicon" onerror="this.outerHTML='🔗'">`;
    } else {
      preview.innerHTML = '🔗';
    }
  } else {
    preview.innerHTML = '🔗';
  }
}

// ─── REFRESH ADMIN UI ───────────────────────────────────
function refreshAdminUI() {
  const fCat = document.getElementById('f-cat');
  const mCat = document.getElementById('manage-cat-filter');

  fCat.innerHTML = DATA.categories.map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('');
  mCat.innerHTML = `<option value="all">Todas las categorías</option>` +
    DATA.categories.map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('');

  mCat.addEventListener('change', refreshManageList);

  const indicator = document.getElementById('storage-indicator');
  const saved = localStorage.getItem(STORAGE_KEY);
  indicator.textContent = saved ? '💾 Datos guardados en este navegador' : '⚠️ Sin datos guardados aún';
  indicator.className = saved ? 'storage-indicator storage-ok' : 'storage-indicator storage-warn';

  updateIconPreview();
  refreshManageList();
}

// ─── EDIT STATE ─────────────────────────────────────────
let editingLinkId = null;
let editingLinkCatId = null;

function startEdit(linkId, catId) {
  editingLinkId = linkId;
  editingLinkCatId = catId;

  const cat  = DATA.categories.find(c => c.id === catId);
  const link = cat?.links.find(l => l.id === linkId);
  if (!link) return;

  document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.admin-panel').forEach(p => p.classList.remove('active'));
  document.querySelector('.admin-tab[data-tab="add"]').classList.add('active');
  document.getElementById('tab-add').classList.add('active');

  document.getElementById('f-name').value = link.name;
  document.getElementById('f-url').value  = link.url;
  document.getElementById('f-icon').value = link.icon || '';
  document.getElementById('f-desc').value = link.description || '';
  document.getElementById('f-cat').value  = catId;

  document.getElementById('btn-add-link').textContent = '💾 Guardar cambios';
  document.getElementById('btn-cancel-edit').classList.remove('hidden');
  updateIconPreview();
}

function cancelEdit() {
  editingLinkId = null;
  editingLinkCatId = null;
  ['f-name','f-url','f-icon','f-desc'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('btn-add-link').textContent = 'Agregar enlace';
  document.getElementById('btn-cancel-edit').classList.add('hidden');
  document.getElementById('form-msg').textContent = '';
  updateIconPreview();
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('btn-cancel-edit').addEventListener('click', cancelEdit);
});

// ─── ADD OR EDIT LINK ───────────────────────────────────
function handleAddOrEditLink() {
  const name  = document.getElementById('f-name').value.trim();
  const url   = document.getElementById('f-url').value.trim();
  const icon  = document.getElementById('f-icon').value.trim();
  const desc  = document.getElementById('f-desc').value.trim();
  const catId = document.getElementById('f-cat').value;
  const msg   = document.getElementById('form-msg');

  if (!name) return showMsg(msg, 'El nombre es obligatorio.', 'error');
  if (!url)  return showMsg(msg, 'La URL es obligatoria.', 'error');
  if (!isValidUrl(url)) return showMsg(msg, 'URL no válida. Incluye https://', 'error');

  if (editingLinkId !== null) {
    const oldCat = DATA.categories.find(c => c.id === editingLinkCatId);
    const linkIdx = oldCat?.links.findIndex(l => l.id === editingLinkId);
    if (oldCat && linkIdx !== -1) {
      const link = oldCat.links[linkIdx];
      if (catId !== editingLinkCatId) {
        oldCat.links.splice(linkIdx, 1);
        const newCat = DATA.categories.find(c => c.id === catId);
        if (newCat) newCat.links.push({ ...link, name, url, icon, description: desc });
      } else {
        Object.assign(link, { name, url, icon, description: desc });
      }
    }
    saveToStorage();
    showMsg(msg, `✅ "${name}" actualizado correctamente.`, 'ok');
    cancelEdit();
  } else {
    const cat = DATA.categories.find(c => c.id === catId);
    if (!cat) return showMsg(msg, 'Categoría no encontrada.', 'error');
    const maxId = DATA.categories.flatMap(c => c.links).reduce((m, l) => Math.max(m, l.id), 0);
    cat.links.push({ id: maxId + 1, name, url, icon, description: desc });
    saveToStorage();
    ['f-name','f-url','f-icon','f-desc'].forEach(id => document.getElementById(id).value = '');
    showMsg(msg, `✅ "${name}" guardado permanentemente.`, 'ok');
    updateIconPreview();
  }

  renderAll();
  refreshManageList();
  refreshAdminUI();
}

// ─── MANAGE LIST ────────────────────────────────────────
function refreshManageList() {
  const list   = document.getElementById('manage-list');
  const filter = document.getElementById('manage-cat-filter').value;
  list.innerHTML = '';

  const cats  = filter === 'all' ? DATA.categories : DATA.categories.filter(c => c.id === filter);
  const items = cats.flatMap(c => c.links.map(l => ({ ...l, catId: c.id, catName: c.name })));

  if (items.length === 0) {
    list.innerHTML = '<p style="color:var(--text-3);font-size:.83rem;text-align:center;padding:20px">Sin enlaces en esta categoría.</p>';
    return;
  }

  items.forEach(item => {
    const el = document.createElement('div');
    el.className = 'manage-item';

    const favicon = getFaviconUrl(item.url);
    const emoji   = item.icon && item.icon.trim() && item.icon !== '🔗' ? item.icon : null;
    let iconHtml;
    if (emoji) {
      iconHtml = `<span class="manage-item-icon">${emoji}</span>`;
    } else if (favicon) {
      iconHtml = `<span class="manage-item-icon"><img src="${favicon}" alt="" style="width:20px;height:20px;border-radius:4px" onerror="this.outerHTML='🔗'"></span>`;
    } else {
      iconHtml = `<span class="manage-item-icon">🔗</span>`;
    }

    el.innerHTML = `
      ${iconHtml}
      <div class="manage-item-info">
        <div class="manage-item-name">${escHtml(item.name)}</div>
        <div class="manage-item-cat">${escHtml(item.catName)}</div>
      </div>
      <button class="btn-edit" title="Editar" data-id="${item.id}" data-cat="${item.catId}">✏️</button>
      <button class="btn-delete" title="Eliminar" data-id="${item.id}" data-cat="${item.catId}">✕</button>
    `;
    list.appendChild(el);
  });

  list.querySelectorAll('.btn-edit').forEach(btn => {
    btn.addEventListener('click', () => startEdit(parseInt(btn.dataset.id, 10), btn.dataset.cat));
  });

  list.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', () => {
      const id  = parseInt(btn.dataset.id, 10);
      const cat = DATA.categories.find(c => c.id === btn.dataset.cat);
      if (!cat) return;
      const idx = cat.links.findIndex(l => l.id === id);
      if (idx === -1) return;
      const name = cat.links[idx].name;
      if (!confirm(`¿Eliminar "${name}"?`)) return;
      cat.links.splice(idx, 1);
      saveToStorage();
      renderAll();
      refreshManageList();
      refreshJsonExport();
    });
  });
}

// ─── CATEGORIES MANAGEMENT ──────────────────────────────
function refreshCategoriesList() {
  const list = document.getElementById('cat-manage-list');
  list.innerHTML = '';

  DATA.categories.forEach(cat => {
    const el = document.createElement('div');
    el.className = 'manage-item';
    el.innerHTML = `
      <span class="manage-item-icon" style="font-size:1.4rem">${cat.icon}</span>
      <div class="manage-item-info">
        <div class="manage-item-name">${escHtml(cat.name)}</div>
        <div class="manage-item-cat" style="display:flex;align-items:center;gap:6px">
          <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${cat.color}"></span>
          ${cat.links.length} enlace${cat.links.length !== 1 ? 's' : ''}
        </div>
      </div>
      <button class="btn-delete" title="Eliminar categoría" data-catid="${cat.id}">✕</button>
    `;
    list.appendChild(el);
  });

  list.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', () => {
      const catId = btn.dataset.catid;
      const cat   = DATA.categories.find(c => c.id === catId);
      if (!cat) return;
      const msg = cat.links.length > 0
        ? `¿Eliminar la categoría "${cat.name}" y sus ${cat.links.length} enlace${cat.links.length !== 1 ? 's' : ''}?`
        : `¿Eliminar la categoría "${cat.name}"?`;
      if (!confirm(msg)) return;
      DATA.categories = DATA.categories.filter(c => c.id !== catId);
      saveToStorage();
      buildCategoryNav();
      renderAll();
      refreshCategoriesList();
      refreshAdminUI();
      updateFooter();
    });
  });
}

function handleAddCategory() {
  const name  = document.getElementById('cat-name').value.trim();
  const icon  = document.getElementById('cat-icon').value.trim() || '📁';
  const color = document.getElementById('cat-color').value;
  const msg   = document.getElementById('cat-msg');

  if (!name) return showMsg(msg, 'El nombre es obligatorio.', 'error');

  const id = name.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
    || `cat-${Date.now()}`;

  if (DATA.categories.find(c => c.id === id)) {
    return showMsg(msg, 'Ya existe una categoría con ese nombre.', 'error');
  }

  DATA.categories.push({ id, name, icon, color, links: [] });
  saveToStorage();

  document.getElementById('cat-name').value = '';
  document.getElementById('cat-icon').value = '';
  document.getElementById('cat-color').value = '#5b5bd6';

  showMsg(msg, `✅ Categoría "${name}" creada.`, 'ok');
  buildCategoryNav();
  renderAll();
  refreshCategoriesList();
  refreshAdminUI();
}

function refreshJsonExport() {
  document.getElementById('json-export').value = JSON.stringify(DATA, null, 2);
}

// ─── HELPERS ────────────────────────────────────────────
function showMsg(el, text, type) {
  el.textContent = text;
  el.className = `form-msg ${type}`;
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.textContent = ''; el.className = 'form-msg'; }, 4000);
}

function isValidUrl(str) {
  try { new URL(str); return true; } catch { return false; }
}

function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

function escRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ─── FALLBACK DATA ───────────────────────────────────────
function getFallbackData() {
  return {
    "site": { "title": "Portal de Accesos", "subtitle": "Tus herramientas en un solo lugar" },
    "categories": [
      { "id": "herramientas", "name": "Herramientas de Trabajo", "icon": "⚙️", "color": "#5b5bd6",
        "links": [
          { "id":1, "name":"Slack",  "url":"https://slack.com",  "icon":"", "description":"Mensajería del equipo" },
          { "id":2, "name":"Notion", "url":"https://notion.so",  "icon":"", "description":"Notas y documentación" },
          { "id":3, "name":"GitHub", "url":"https://github.com", "icon":"", "description":"Control de versiones" }
        ]
      },
      { "id": "workspace", "name": "Google Workspace", "icon": "🌐", "color": "#4285F4",
        "links": [
          { "id":4, "name":"Gmail",    "url":"https://mail.google.com",     "icon":"", "description":"Correo corporativo" },
          { "id":5, "name":"Drive",    "url":"https://drive.google.com",    "icon":"", "description":"Almacenamiento" },
          { "id":6, "name":"Meet",     "url":"https://meet.google.com",     "icon":"", "description":"Videollamadas" }
        ]
      }
    ]
  };
}

// ─── START ───────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', init);
