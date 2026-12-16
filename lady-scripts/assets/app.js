/* ==========================================================================
   Lady Scripts — Lógica interactiva (búsqueda global, filtros, idiomas,
   tema oscuro, fuente, copiado, fijados, checklists, NATO y navegación)
   ========================================================================== */
(function () {
  'use strict';

  const STORAGE_KEYS = {
    theme: 'ls_theme',
    lang: 'ls_lang',
    scale: 'ls_font_scale',
    pins: 'ls_pinned_scripts',
  };

  const NATO_MAP = {
    A: 'Alpha', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo',
    F: 'Foxtrot', G: 'Golf', H: 'Hotel', I: 'India', J: 'Juliet',
    K: 'Kilo', L: 'Lima', M: 'Mike', N: 'November', O: 'Oscar',
    P: 'Papa', Q: 'Quebec', R: 'Romeo', S: 'Sierra', T: 'Tango',
    U: 'Uniform', V: 'Victor', W: 'Whiskey', X: 'X-ray', Y: 'Yankee',
    Z: 'Zulu',
    0: 'Zero', 1: 'One', 2: 'Two', 3: 'Three', 4: 'Four',
    5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine',
    '-': 'Dash', '_': 'Underscore', '.': 'Dot', '@': 'At',
    '/': 'Slash', '#': 'Pound', '+': 'Plus',
  };

  const QUICK_SEARCH_TERMS = [
    'TD Bank', 'SNAP', 'WIC', 'Miranda', '911',
    'AT&T', 'DIAL-OUT', 'TCPA', 'Medicare', 'California', 'New York', 'Recorded Statement'
  ];

  const rootPrefix = document.body.dataset.root || './';

  /* ---------- Utilidades ---------- */

  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function safeStorageGet(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : v;
    } catch (_) {
      return fallback;
    }
  }

  function safeStorageSet(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch (_) {
      /* ignorar en modo privado estricto */
    }
  }

  let toastEl = null;
  let toastTimer = null;

  function showToast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'ls-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, 1800);
  }

  async function copyText(text) {
    const clean = String(text || '').trim();
    if (!clean) return false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(clean);
        return true;
      }
    } catch (_) {
      /* fallback debajo */
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = clean;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }

  /* ---------- Enlace al portal principal ---------- */

  function initPortalBackLink() {
    const controls = document.querySelector('.topbar-controls');
    if (!controls || controls.querySelector('.portal-back-link')) return;
    const portalHref = rootPrefix === '../' ? '../../index.html' : '../index.html';
    const link = document.createElement('a');
    link.className = 'portal-back-link';
    link.href = portalHref;
    link.title = 'Volver al Centro de Interpretación';
    link.textContent = '← Portal';
    controls.appendChild(link);
  }

  /* ---------- Tema claro / oscuro ---------- */

  function applyTheme(theme) {
    const resolved = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', resolved);
    const btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.textContent = resolved === 'dark' ? '☀ Claro' : '☾ Oscuro';
      btn.setAttribute('aria-pressed', resolved === 'dark' ? 'true' : 'false');
    }
  }

  function initTheme() {
    const saved = safeStorageGet(STORAGE_KEYS.theme, null);
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(saved || (prefersDark ? 'dark' : 'light'));

    const btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        safeStorageSet(STORAGE_KEYS.theme, next);
      });
    }
  }

  /* ---------- Tamaño de fuente ---------- */

  function applyFontScale(scale) {
    const clamped = Math.min(1.4, Math.max(0.84, Math.round(scale * 100) / 100));
    document.documentElement.style.setProperty('--script-scale', String(clamped));
    safeStorageSet(STORAGE_KEYS.scale, String(clamped));
    return clamped;
  }

  function initFontControls() {
    let scale = parseFloat(safeStorageGet(STORAGE_KEYS.scale, '1')) || 1;
    scale = applyFontScale(scale);

    const minusBtn = document.getElementById('font-minus');
    const plusBtn = document.getElementById('font-plus');

    if (minusBtn) {
      minusBtn.addEventListener('click', () => {
        scale = applyFontScale(scale - 0.08);
        showToast('Tamaño de texto: ' + Math.round(scale * 100) + '%');
      });
    }
    if (plusBtn) {
      plusBtn.addEventListener('click', () => {
        scale = applyFontScale(scale + 0.08);
        showToast('Tamaño de texto: ' + Math.round(scale * 100) + '%');
      });
    }
  }

  /* ---------- Selector de idioma (ES + EN / ES / EN) ---------- */

  function applyLang(lang) {
    const valid = ['both', 'es', 'en'].includes(lang) ? lang : 'both';
    document.body.setAttribute('data-lang', valid);
    document.querySelectorAll('[data-set-lang]').forEach((btn) => {
      const active = btn.getAttribute('data-set-lang') === valid;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function initLangSwitcher() {
    const saved = safeStorageGet(STORAGE_KEYS.lang, document.body.getAttribute('data-lang') || 'both');
    applyLang(saved);

    document.querySelectorAll('[data-set-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lang = btn.getAttribute('data-set-lang');
        applyLang(lang);
        safeStorageSet(STORAGE_KEYS.lang, lang);
      });
    });
  }

  /* ---------- Botones de copiar y teléfonos ---------- */

  function initCopyButtons() {
    document.addEventListener('click', async (e) => {
      const copyBtn = e.target.closest('[data-copy-target], [data-copy-text]');
      if (copyBtn) {
        let text = copyBtn.getAttribute('data-copy-text');
        if (!text) {
          const selector = copyBtn.getAttribute('data-copy-target');
          const target = selector ? document.querySelector(selector) : null;
          if (target) {
            text = target.innerText || target.textContent || '';
          }
        }
        const ok = await copyText(text);
        if (ok) {
          const original = copyBtn.dataset.origLabel || copyBtn.textContent;
          copyBtn.dataset.origLabel = original;
          copyBtn.textContent = '✓ Copiado';
          copyBtn.classList.add('copied');
          showToast('Copiado al portapapeles');
          clearTimeout(copyBtn._copyTimer);
          copyBtn._copyTimer = setTimeout(() => {
            copyBtn.textContent = original;
            copyBtn.classList.remove('copied');
          }, 1600);
        }
        return;
      }

      const phoneBadge = e.target.closest('.phone-badge');
      if (phoneBadge) {
        const num = (phoneBadge.textContent || '').replace(/[^\d+()\-\s]/g, '').trim();
        if (num) {
          const ok = await copyText(num);
          if (ok) showToast('Teléfono copiado: ' + num);
        }
      }
    });
  }

  /* ---------- Guiones fijados (Pins) ---------- */

  function getPins() {
    try {
      const raw = safeStorageGet(STORAGE_KEYS.pins, '[]');
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function savePins(pins) {
    safeStorageSet(STORAGE_KEYS.pins, JSON.stringify(pins));
  }

  function refreshPinButtons() {
    const pins = new Set(getPins());
    document.querySelectorAll('[data-pin-id]').forEach((btn) => {
      const id = btn.getAttribute('data-pin-id');
      const isPinned = pins.has(id);
      btn.classList.toggle('pinned', isPinned);
      btn.textContent = isPinned ? '★ Fijado' : '☆ Fijar';
      btn.setAttribute('aria-pressed', isPinned ? 'true' : 'false');
      const card = btn.closest('.scenario-card');
      if (card) card.classList.toggle('is-pinned', isPinned);
    });
    renderHubPinned();
  }

  function renderHubPinned() {
    const container = document.getElementById('hub-pinned-container');
    if (!container) return;
    const index = window.LADY_SCRIPTS_INDEX || [];
    const pins = getPins();
    const matched = pins
      .map((pid) => index.find((item) => item.pinId === pid))
      .filter(Boolean);

    if (!matched.length) {
      container.innerHTML =
        '<div class="hub-pinned-empty">Aún no has fijado guiones. Abre cualquier tema y pulsa <strong>☆ Fijar</strong> en los guiones que más uses para tenerlos aquí a un clic.</div>';
      return;
    }

    container.innerHTML =
      '<div class="hub-pinned-grid">' +
      matched
        .map(
          (item) => `
          <a class="hub-pinned-card topic-theme-${item.topicNum}" href="${escapeHtml(rootPrefix + item.url)}">
            <div class="search-result-top">
              <span class="search-result-topic">Tema ${item.topicNum}</span>
              <span class="search-result-section">${escapeHtml(item.moment || item.topicTitle)}</span>
            </div>
            <div class="search-result-title">${escapeHtml(item.title)}</div>
            <div class="search-result-excerpt">${escapeHtml(item.excerpt)}</div>
          </a>`
        )
        .join('') +
      '</div>';
  }

  function initPins() {
    refreshPinButtons();
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pin-id]');
      if (!btn) return;
      const id = btn.getAttribute('data-pin-id');
      const pins = getPins();
      const idx = pins.indexOf(id);
      if (idx >= 0) {
        pins.splice(idx, 1);
        showToast('Guion quitado de fijados');
      } else {
        pins.unshift(id);
        showToast('Guion fijado en Inicio');
      }
      savePins(pins);
      refreshPinButtons();
    });
  }

  /* ---------- Sidebar: filtro en vivo, móvil y scrollspy ---------- */

  function initSidebar() {
    const sidebar = document.getElementById('topic-sidebar');
    const filterInput = document.getElementById('sidebar-filter');
    const mobileBtn = document.getElementById('mobile-menu-btn');

    if (sidebar && mobileBtn) {
      const backdrop = document.createElement('div');
      backdrop.className = 'sidebar-backdrop';
      document.body.appendChild(backdrop);

      const closeDrawer = () => {
        sidebar.classList.remove('open');
        backdrop.classList.remove('open');
      };

      mobileBtn.addEventListener('click', () => {
        const opening = !sidebar.classList.contains('open');
        sidebar.classList.toggle('open', opening);
        backdrop.classList.toggle('open', opening);
      });
      backdrop.addEventListener('click', closeDrawer);
      sidebar.addEventListener('click', (e) => {
        if (e.target.closest('a.sidebar-link')) closeDrawer();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeDrawer();
      });
    }

    if (sidebar && filterInput) {
      const nav = sidebar.querySelector('.sidebar-nav');
      const items = nav ? Array.from(nav.children) : [];
      let emptyNote = null;

      filterInput.addEventListener('input', () => {
        const q = normalizeText(filterInput.value.trim());
        let visibleLinks = 0;

        // Primero filtrar enlaces
        items.forEach((li) => {
          if (li.classList.contains('sidebar-group-title')) return;
          const text = normalizeText(li.textContent);
          const match = !q || text.includes(q);
          li.style.display = match ? '' : 'none';
          if (match) visibleLinks++;
        });

        // Ocultar encabezados de grupo sin hijos visibles
        for (let i = 0; i < items.length; i++) {
          const li = items[i];
          if (!li.classList.contains('sidebar-group-title')) continue;
          let hasVisible = false;
          for (let j = i + 1; j < items.length; j++) {
            if (items[j].classList.contains('sidebar-group-title')) break;
            if (items[j].style.display !== 'none') {
              hasVisible = true;
              break;
            }
          }
          li.style.display = hasVisible ? '' : 'none';
        }

        if (!emptyNote && nav) {
          emptyNote = document.createElement('li');
          emptyNote.className = 'sidebar-empty';
          emptyNote.textContent = 'Sin coincidencias en este tema.';
          emptyNote.style.display = 'none';
          nav.appendChild(emptyNote);
        }
        if (emptyNote) {
          emptyNote.style.display = visibleLinks === 0 ? '' : 'none';
        }
      });
    }

    // Scrollspy para marcar escenario activo
    if (sidebar && 'IntersectionObserver' in window) {
      const links = Array.from(sidebar.querySelectorAll('.sidebar-link[href^="#"]'));
      const linkById = new Map();
      links.forEach((a) => {
        linkById.set(a.getAttribute('href').slice(1), a);
      });
      const cards = Array.from(document.querySelectorAll('article.scenario-card[id]'));
      if (cards.length && links.length) {
        const obs = new IntersectionObserver(
          (entries) => {
            const visible = entries
              .filter((en) => en.isIntersecting)
              .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
            if (!visible.length) return;
            const activeId = visible[0].target.id;
            links.forEach((a) => a.classList.remove('active'));
            const activeLink = linkById.get(activeId);
            if (activeLink) activeLink.classList.add('active');
          },
          { rootMargin: '-115px 0px -65% 0px', threshold: 0.01 }
        );
        cards.forEach((c) => obs.observe(c));
      }
    }
  }

  /* ---------- Deletreador NATO en vivo ---------- */

  function initNatoTool() {
    const input = document.getElementById('nato-input');
    const output = document.getElementById('nato-output');
    if (!input || !output) return;

    const render = () => {
      const raw = input.value.trim();
      if (!raw) {
        output.innerHTML =
          '<span style="font-size:0.84rem;color:var(--text-muted);">Escribe arriba para ver el deletreo fonético al instante.</span>';
        return;
      }

      const spelledWords = [];
      const chips = [];

      for (const ch of raw) {
        if (ch === ' ') {
          chips.push('<span class="nato-chip-space" aria-hidden="true"></span>');
          spelledWords.push('/');
          continue;
        }
        const upper = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
        const word = NATO_MAP[upper];
        if (word) {
          chips.push(
            `<span class="nato-chip"><strong>${escapeHtml(ch.toUpperCase())}</strong> ${escapeHtml(word)}</span>`
          );
          spelledWords.push(word);
        } else {
          chips.push(`<span class="nato-chip"><strong>${escapeHtml(ch)}</strong></span>`);
          spelledWords.push(ch);
        }
      }

      const copyString = spelledWords.join(' · ').replace(/\s*·\s*\/\s*·\s*/g, '  /  ');
      chips.push(
        `<button class="copy-mini" type="button" data-copy-text="${escapeHtml(copyString)}">Copiar deletreo</button>`
      );
      output.innerHTML = chips.join('');
    };

    input.addEventListener('input', render);
    render();
  }

  /* ---------- Checklists interactivos ---------- */

  function initChecklists() {
    document.querySelectorAll('[data-checklist-group]').forEach((group) => {
      const countEl = group.querySelector('[data-check-count]');
      const resetBtn = group.querySelector('[data-check-reset]');
      const boxes = Array.from(group.querySelectorAll('input.check-box[type="checkbox"]'));
      if (!boxes.length) return;

      const suffixMatch = countEl ? countEl.textContent.match(/\d+\s*\/\s*\d+\s*(.*)/) : null;
      const suffix = suffixMatch && suffixMatch[1] ? suffixMatch[1].trim() : 'completadas';

      const update = () => {
        let done = 0;
        boxes.forEach((box) => {
          if (box.checked) done++;
          const row = box.closest('.checklist-item, .check-row');
          if (row) row.classList.toggle('is-checked', box.checked);
        });
        if (countEl) {
          countEl.textContent = `${done} / ${boxes.length} ${suffix}`;
        }
      };

      boxes.forEach((box) => box.addEventListener('change', update));
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          boxes.forEach((box) => {
            box.checked = false;
          });
          update();
          showToast('Casillas reiniciadas');
        });
      }
      update();
    });
  }

  /* ---------- Búsqueda global ---------- */

  function initGlobalSearch() {
    const backdrop = document.getElementById('search-modal-backdrop');
    const input = document.getElementById('search-modal-input');
    const resultsEl = document.getElementById('search-modal-results');
    const closeBtn = document.getElementById('search-modal-close');
    if (!backdrop || !input || !resultsEl) return;

    const index = (window.LADY_SCRIPTS_INDEX || []).map((item) => ({
      ...item,
      _titleNorm: normalizeText(item.title),
      _whenNorm: normalizeText(item.when),
      _sectionNorm: normalizeText(item.section + ' ' + item.topicTitle + ' ' + item.moment),
      _phonesNorm: normalizeText((item.phones || []).join(' ')),
      _textNorm: normalizeText(item.text),
    }));

    let activeIndex = -1;

    function highlight(text, tokens) {
      let safe = escapeHtml(text);
      if (!tokens.length) return safe;
      const pattern = tokens
        .filter((t) => t.length >= 2)
        .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('|');
      if (!pattern) return safe;
      try {
        return safe.replace(new RegExp(`(${pattern})`, 'gi'), '<mark>$1</mark>');
      } catch (_) {
        return safe;
      }
    }

    function scoreItem(item, tokens) {
      let score = 0;
      for (const t of tokens) {
        let hit = false;
        if (item._titleNorm.includes(t)) {
          score += 12;
          hit = true;
        }
        if (item._phonesNorm.includes(t)) {
          score += 10;
          hit = true;
        }
        if (item._sectionNorm.includes(t)) {
          score += 7;
          hit = true;
        }
        if (item._whenNorm.includes(t)) {
          score += 5;
          hit = true;
        }
        if (item._textNorm.includes(t)) {
          score += 2;
          hit = true;
        }
        if (!hit) return 0;
      }
      return score;
    }

    function renderResults(query) {
      activeIndex = -1;
      const rawQ = query.trim();
      if (!rawQ) {
        resultsEl.innerHTML =
          '<div class="search-meta-bar"><span>Búsquedas rápidas</span><span>' +
          index.length +
          ' escenarios indexados</span></div>' +
          '<div class="search-quick-tags">' +
          QUICK_SEARCH_TERMS.map(
            (term) =>
              `<button class="search-quick-tag" type="button" data-quick-term="${escapeHtml(term)}">${escapeHtml(term)}</button>`
          ).join('') +
          '</div>';
        return;
      }

      const tokens = normalizeText(rawQ).split(/\s+/).filter(Boolean);
      const rawTokens = rawQ.split(/\s+/).filter(Boolean);

      const matches = index
        .map((item) => ({ item, score: scoreItem(item, tokens) }))
        .filter((r) => r.score > 0)
        .sort((a, b) => b.score - a.score || a.item.topicNum - b.item.topicNum)
        .slice(0, 30);

      if (!matches.length) {
        resultsEl.innerHTML = `<div class="search-empty">No se encontraron guiones para «<strong>${escapeHtml(rawQ)}</strong>». Prueba con otro término, banco, programa o estado.</div>`;
        return;
      }

      resultsEl.innerHTML =
        `<div class="search-meta-bar"><span>${matches.length} resultado${matches.length === 1 ? '' : 's'}</span><span>↑ ↓ navegar · Enter abrir</span></div>` +
        matches
          .map(
            ({ item }, i) => `
            <a class="search-result-item topic-theme-${item.topicNum}" href="${escapeHtml(rootPrefix + item.url)}" data-result-idx="${i}">
              <div class="search-result-top">
                <span class="search-result-topic">Tema ${item.topicNum}</span>
                <span class="search-result-section">${escapeHtml(item.section)}</span>
              </div>
              <div class="search-result-title">${highlight(item.title, rawTokens)}</div>
              <div class="search-result-excerpt">${highlight(item.excerpt, rawTokens)}</div>
            </a>`
          )
          .join('');
    }

    function openModal() {
      backdrop.classList.add('open');
      backdrop.setAttribute('aria-hidden', 'false');
      renderResults(input.value);
      setTimeout(() => {
        input.focus();
        input.select();
      }, 20);
    }

    function closeModal() {
      backdrop.classList.remove('open');
      backdrop.setAttribute('aria-hidden', 'true');
    }

    document.querySelectorAll('[data-open-search]').forEach((btn) => {
      btn.addEventListener('click', openModal);
    });

    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });

    input.addEventListener('input', () => renderResults(input.value));

    resultsEl.addEventListener('click', (e) => {
      const quick = e.target.closest('[data-quick-term]');
      if (quick) {
        input.value = quick.getAttribute('data-quick-term');
        renderResults(input.value);
        input.focus();
        return;
      }
      if (e.target.closest('.search-result-item')) {
        closeModal();
      }
    });

    document.addEventListener('keydown', (e) => {
      const isOpen = backdrop.classList.contains('open');
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (isOpen) closeModal();
        else openModal();
        return;
      }

      if (e.key === '/' && !inField && !isOpen) {
        e.preventDefault();
        openModal();
        return;
      }

      if (!isOpen) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
        return;
      }

      const items = Array.from(resultsEl.querySelectorAll('.search-result-item'));
      if (!items.length) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIndex = (activeIndex + 1) % items.length;
        items.forEach((el, i) => el.classList.toggle('is-active', i === activeIndex));
        items[activeIndex].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIndex = (activeIndex - 1 + items.length) % items.length;
        items.forEach((el, i) => el.classList.toggle('is-active', i === activeIndex));
        items[activeIndex].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && activeIndex >= 0 && items[activeIndex]) {
        e.preventDefault();
        closeModal();
        window.location.href = items[activeIndex].getAttribute('href');
      }
    });
  }

  /* ---------- Render dinámico de tarjetas en lady-scripts/index.html ---------- */

  function initHubTopics() {
    const grid = document.getElementById('hub-topics-grid');
    if (!grid || !window.LADY_SCRIPTS_TOPICS) return;
    grid.innerHTML = window.LADY_SCRIPTS_TOPICS.map(
      (t) => `
      <a class="topic-card topic-theme-${t.num}" href="${escapeHtml(t.file)}">
        <div class="topic-card-top">
          <span class="topic-card-num">Tema ${t.num} de 8</span>
          <span class="topic-card-count">${t.sectionCount} secciones · ${t.scenarioCount} escenarios</span>
        </div>
        <h3>${escapeHtml(t.title)}</h3>
        <p>${escapeHtml(t.description)}</p>
        <div class="topic-card-foot">
          <span>Abrir tema</span>
          <span aria-hidden="true">→</span>
        </div>
      </a>`
    ).join('');
  }

  /* ---------- Arranque ---------- */

  document.addEventListener('DOMContentLoaded', () => {
    initPortalBackLink();
    initTheme();
    initFontControls();
    initLangSwitcher();
    initCopyButtons();
    initHubTopics();
    initPins();
    initSidebar();
    initNatoTool();
    initChecklists();
    initGlobalSearch();
  });
})();
