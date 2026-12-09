'use strict';

const DATA_VERSION = 'lot19-cand-content-2027';
const CAN_USE_CLEAN_PATHS = /^https?:$/i.test(location.protocol);
const tabs = new Set(['home', 'explore', 'faq', 'candidats', 'partis', 'duel', 'quiz', 'actualites', 'sondages', 'election', 'bilan', 'sources', 'saved']);
const newsTabOrder = ['channels', 'press', 'feed', 'owners'];
const bilanTabOrder = ['governments', 'reforms', 'crises', 'finance'];

const cache = {};
let core, profilesData, faqData, quizData, mediaData, newsData, pollsData, bilanData, partiesData;
let mediaById = new Map(), showById = new Map(), ownerById = new Map();
let faqReady = false, quizReady = false, profilesReady = false, newsReady = false, pollsReady = false, bilanReady = false, partiesReady = false;

let proposalMode = 'cards', proposalModeManual = false;
let view = tabFromUrl();
let selected = new Set(), theme = 'all', query = '', sourceType = 'all', saved = new Set(), hiddenCandidates = new Set();

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('fr-FR') : 'Non précisée';
const normalize = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const isYouTubeUrl = url => typeof url === 'string' && /(?:youtube\.com\/|youtu\.be\/)/i.test(url);

try { saved = new Set(JSON.parse(localStorage.getItem('comparateur-favoris') || '[]')); } catch {}
try { hiddenCandidates = new Set(JSON.parse(localStorage.getItem('comparateur-candidats-masques') || '[]')); } catch {}

function saveHiddenCandidates() {
  try { localStorage.setItem('comparateur-candidats-masques', JSON.stringify([...hiddenCandidates])); } catch {}
}

function formatCandidateName(name) {
  const s = String(name ?? '').trim();
  if (!s) return s;
  if (/\ble pen$/i.test(s)) return s.replace(/\ble pen$/i, 'LE PEN');
  if (/\bde villepin$/i.test(s)) return s.replace(/\bde villepin$/i, 'de VILLEPIN');
  const idx = s.lastIndexOf(' ');
  if (idx === -1) return s.toLocaleUpperCase('fr-FR');
  return `${s.slice(0, idx)} ${s.slice(idx + 1).toLocaleUpperCase('fr-FR')}`;
}

function candidateLastName(person) {
  const s = String(person?.name ?? '').trim();
  if (/\ble pen$/i.test(s)) return 'LE PEN';
  if (/\bde villepin$/i.test(s)) return 'de VILLEPIN';
  const parts = s.split(/\s+/);
  return parts[parts.length - 1] || s;
}

function candidateSortKey(person) {
  const n = normalize(person.name).trim();
  const special = n.match(/\b(le pen|de villepin)\b$/);
  if (special) {
    const surname = special[1] === 'de villepin' ? 'villepin' : special[1];
    return `${surname} ${n}`;
  }
  const parts = n.split(/\s+/);
  const last = parts[parts.length - 1] || n;
  return `${last} ${n}`;
}

function visibleCandidates() {
  return (core?.candidates ?? []).filter(c => !hiddenCandidates.has(c.id));
}

function jsonFrom(url) {
  return fetch(url).then(response => {
    if (!response.ok) throw new Error('Chargement impossible');
    return response.json();
  });
}

function loadDataset(name) {
  if (!cache[name]) {
    const embedded = document.getElementById('data-' + name);
    const dataPrefix = CAN_USE_CLEAN_PATHS ? '/data/' : 'data/';
    cache[name] = embedded
      ? Promise.resolve().then(() => JSON.parse(embedded.textContent))
      : jsonFrom(`${dataPrefix}${name}.json?v=${DATA_VERSION}`);
    cache[name].catch(() => { delete cache[name]; });
  }
  return cache[name];
}

const candidate = id => core.candidates.find(c => c.id === id);
const topic = id => core.themes.find(t => t[0] === id)?.[1] || id;

const THEME_ICONS = {
  all: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  economie: '<path d="M17.5 6.5A6.5 6.5 0 1 0 17.5 17.5"/><line x1="4" y1="10" x2="14" y2="10"/><line x1="4" y1="14" x2="13" y2="14"/>',
  education: '<path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H12v17H4.5A2.5 2.5 0 0 0 2 22V5.5z"/><path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H12v17h7.5a2.5 2.5 0 0 1 2.5 2V5.5z"/>',
  sante: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z"/>',
  ecologie: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  retraites: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 12h18"/>',
  securite: '<line x1="12" y1="3" x2="12" y2="20"/><line x1="5" y1="7" x2="19" y2="7"/><path d="M5 7 2.5 13a3 3 0 0 0 5 0L5 7z"/><path d="M19 7l-2.5 6a3 3 0 0 0 5 0L19 7z"/><line x1="8" y1="20" x2="16" y2="20"/>',
  institutions: '<polygon points="12 3 3 8 21 8 12 3"/><line x1="5" y1="10" x2="5" y2="18"/><line x1="9.5" y1="10" x2="9.5" y2="18"/><line x1="14.5" y1="10" x2="14.5" y2="18"/><line x1="19" y1="10" x2="19" y2="18"/><line x1="3" y1="20" x2="21" y2="20"/>',
  immigration: '<rect x="5" y="2.5" width="14" height="19" rx="2"/><circle cx="12" cy="10.5" r="3.5"/><path d="M8.5 10.5h7"/><path d="M12 7a5 5 0 0 1 0 7"/><line x1="9" y1="17.5" x2="15" y2="17.5"/>',
  logement: '<circle cx="6.5" cy="7" r="2.2"/><path d="M3 19v-3.2a3.3 3.3 0 0 1 6.5-.8"/><circle cx="17.5" cy="7" r="2.2"/><path d="M21 19v-3.2a3.3 3.3 0 0 0-6.5-.8"/><circle cx="12" cy="11.2" r="1.7"/><path d="M9.3 19v-2a2.7 2.7 0 0 1 5.4 0v2"/>',
  europe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a13.5 13.5 0 0 1 0 18"/><path d="M12 3a13.5 13.5 0 0 0 0 18"/>',
  defense: '<path d="M12 2.5 4.5 6v5.5c0 5 3.2 8.7 7.5 10 4.3-1.3 7.5-5 7.5-10V6L12 2.5z"/>',
  agriculture: '<path d="M12 21V5"/><path d="M12 17c-3 0-5-2-5-4.5 2.5 0 5 1.5 5 4.5z"/><path d="M12 17c3 0 5-2 5-4.5-2.5 0-5 1.5-5 4.5z"/><path d="M12 11.5c-2.7 0-4.5-1.8-4.5-4.2 2.2 0 4.5 1.4 4.5 4.2z"/><path d="M12 11.5c2.7 0 4.5-1.8 4.5-4.2-2.2 0-4.5 1.4-4.5 4.2z"/><path d="M12 5.5c-1.5-1-1.5-2.5 0-3.5 1.5 1 1.5 2.5 0 3.5z"/>',
  numerique: '<rect x="7" y="7" width="10" height="10" rx="1.8"/><rect x="10" y="10" width="4" height="4" rx=".6"/><line x1="9" y1="3" x2="9" y2="7"/><line x1="15" y1="3" x2="15" y2="7"/><line x1="9" y1="17" x2="9" y2="21"/><line x1="15" y1="17" x2="15" y2="21"/><line x1="3" y1="9" x2="7" y2="9"/><line x1="3" y1="15" x2="7" y2="15"/><line x1="17" y1="9" x2="21" y2="9"/><line x1="17" y1="15" x2="21" y2="15"/>'
};

function themeIconSvg(id) {
  const inner = THEME_ICONS[id] || THEME_ICONS.all;
  return `<svg class="theme-svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

function avatar(c) {
  return '<span class="avatar" style="--candidate:' + esc(c.color) + '">' + esc(c.initials) + '</span>';
}

function profilePortrait(person, lazy = false, variant = 'avatar') {
  const photo = person.photo ?? profilesData?.profiles?.[person.id]?.photo;
  const imgSrc = photo
    ? (CAN_USE_CLEAN_PATHS
        ? ((variant === 'hero' && photo.hero) ? `${photo.hero}?v=${DATA_VERSION}` : (photo.avatar ? `${photo.avatar}?v=${DATA_VERSION}` : photo.url))
        : photo.url)
    : '';
  return `<span class="profile-photo" style="--candidate:${esc(person.color)}" aria-hidden="true">
    <span>${esc(person.initials)}</span>${imgSrc ? `<img src="${esc(imgSrc)}" alt="" decoding="async" referrerpolicy="no-referrer"${lazy ? ' loading="lazy"' : ''}>` : ''}
  </span>`;
}

function hideFailedPortrait(event) {
  if (event.target instanceof HTMLImageElement) event.target.hidden = true;
}

function profileLink(url, label) {
  return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
}

function sourceLink(p) {
  const s = core.sources[p.source];
  return '<a href="' + esc(s.url + (p.page ? '#page=' + p.page : '')) + '" target="_blank" rel="noopener noreferrer" title="' + esc(s.label) + '">Consulter la source</a>';
}

function matchesSelection(p) {
  return !hiddenCandidates.has(p.candidate) &&
    (!selected.size || selected.has(p.candidate)) &&
    (sourceType === 'all' || core.sources[p.source].type === sourceType) &&
    (!query || normalize([p.title, p.detail, candidate(p.candidate).name, topic(p.theme)].join(' ')).includes(normalize(query))) &&
    (view !== 'saved' || saved.has(p.id));
}

function matches(p) {
  return (theme === 'all' || p.theme === theme) && matchesSelection(p);
}

function card(p) {
  const c = candidate(p.candidate), s = core.sources[p.source], isSaved = saved.has(p.id);
  return '<article class="card"><div class="card-top"><span class="pill">' + esc(topic(p.theme)) + '</span><button class="bookmark" data-save="' + esc(p.id) + '" aria-pressed="' + isSaved + '" aria-label="' + (isSaved ? 'Retirer des' : 'Ajouter aux') + ' favoris : ' + esc(p.title) + '">' + (isSaved ? '★' : '☆') + '</button></div><h3>' + esc(p.title) + '</h3>' + (p.detail ? '<p class="detail">' + esc(p.detail) + '</p>' : '') + '<div class="candidate-line">' + profilePortrait(c, true) + '<strong>' + esc(c.name) + '</strong></div><div class="kind">' + esc(s.type) + '</div><div class="card-source">' + sourceLink(p) + '<span>Vérifié le ' + fmt(p.checked) + '</span></div><details class="source-details"><summary>Contexte de la source</summary><p>' + esc(s.label) + '<br>Publication : ' + esc(s.dateLabel || fmt(s.date)) + '<br>' + esc(s.context || 'Campagne 2027') + (p.page ? '<br>Page ' + p.page : '') + '<br>Résumé reformulé</p></details></article>';
}

let toastTimer = null;
function showToast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.display = 'none'; toastTimer = null; }, 2600);
}

function copyText(text, okMsg = 'Copié dans le presse-papiers') {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(okMsg)).catch(() => fallbackCopyText(text, okMsg));
  } else {
    fallbackCopyText(text, okMsg);
  }
}
function fallbackCopyText(text, okMsg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); showToast(okMsg); } catch { showToast('Impossible de copier automatiquement.'); }
  ta.remove();
}

function closeNavDropdowns() {
  for (const dd of document.querySelectorAll('.nav-dropdown.is-open')) {
    dd.classList.remove('is-open');
    dd.querySelector('.nav-drop-btn')?.setAttribute('aria-expanded', 'false');
  }
}

function renderNavigation() {
  closeNavDropdowns();
  const homeEl = $('#home');
  if (homeEl) homeEl.hidden = view !== 'home';
  $('#quiz').hidden = view !== 'quiz';
  $('#duel').hidden = view !== 'duel';
  $('#actualites').hidden = view !== 'actualites';
  $('#sondages').hidden = view !== 'sondages';
  $('#election').hidden = view !== 'election';
  $('#bilan').hidden = view !== 'bilan';
  $('#workspace').hidden = !['explore', 'saved'].includes(view);
  $('#faq').hidden = view !== 'faq';
  $('#candidats').hidden = view !== 'candidats';
  const partisEl = $('#partis');
  if (partisEl) partisEl.hidden = view !== 'partis';
  $('#method').hidden = view !== 'sources';
  for (const button of document.querySelectorAll('[data-view]')) {
    button.classList.toggle('active', button.dataset.view === view);
  }
  for (const dd of document.querySelectorAll('.nav-dropdown[data-nav-group]')) {
    const group = (dd.dataset.navGroup || '').split(',');
    dd.querySelector('.nav-drop-btn')?.classList.toggle('active', group.includes(view));
  }
}

let landingWired = false;

function daysUntilFirstRound() {
  const targetTs = new Date('2027-04-18T08:00:00+02:00').getTime();
  return Math.max(0, Math.ceil((targetTs - Date.now()) / 86400000));
}

function renderLandingSearchResults() {
  const input = $('#landingCandSearch');
  const box = $('#landingCandResults');
  if (!input || !box || !core) return;
  const raw = input.value.trim();
  const words = normalize(raw).split(/\s+/).filter(Boolean);
  if (!words.length) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  const hits = visibleCandidates()
    .filter(c => {
      const hay = normalize(`${c.name} ${c.party} ${c.affiliationLabel || ''}`);
      return words.every(w => hay.includes(w));
    })
    .slice(0, 7);
  if (!hits.length) {
    box.innerHTML = '<div class="landing-cand-empty">Aucun candidat trouvé.</div>';
    box.hidden = false;
    return;
  }
  box.innerHTML = hits.map(c => `<button type="button" class="landing-cand-hit${candStatusClass(c)}" data-open-candidate-profile="${esc(c.id)}">
    ${profilePortrait(c, true)}
    <span><strong>${esc(c.name)}${statusChipHtml(c)}</strong><small>${esc(c.party)}</small></span>
    <span class="landing-cand-go">→</span>
  </button>`).join('');
  box.hidden = false;
}

function renderHomeBento() {
  const daysEl = $('#landingDaysLeft');
  if (daysEl) daysEl.textContent = `J–${daysUntilFirstRound()}`;
  document.title = 'Nous Votons — Présidentielle 2027';

  if (!landingWired) {
    landingWired = true;
    const inp = $('#landingCandSearch');
    const box = $('#landingCandResults');
    if (inp && box) {
      inp.addEventListener('input', renderLandingSearchResults);
      inp.addEventListener('focus', () => { if (inp.value.trim()) renderLandingSearchResults(); });
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          const first = box.querySelector('[data-open-candidate-profile]');
          if (first) {
            e.preventDefault();
            inp.value = '';
            box.hidden = true;
            openCandidate(first.dataset.openCandidateProfile);
          }
        } else if (e.key === 'Escape') {
          box.hidden = true;
        }
      });
      document.addEventListener('click', e => {
        if (!e.target.closest('.landing-quick-find')) box.hidden = true;
      });
    }
  }
}

function renderSavedSummary(savedProps) {
  if (!savedProps.length) return '';
  const counts = new Map();
  for (const p of savedProps) counts.set(p.candidate, (counts.get(p.candidate) || 0) + 1);
  const ranked = [...counts.entries()]
    .map(([cid, count]) => ({ person: candidate(cid), count }))
    .filter(x => x.person)
    .sort((a, b) => b.count - a.count || a.person.name.localeCompare(b.person.name, 'fr'));
  const total = savedProps.length;
  const duelBtn = ranked.length >= 2
    ? `<button type="button" class="aux-primary" data-open-duel="${esc(ranked[0].person.id)},${esc(ranked[1].person.id)}">Duel ${esc(candidateLastName(ranked[0].person))} vs ${esc(candidateLastName(ranked[1].person))} →</button>`
    : '';
  return `<section class="polls-panel-card saved-summary-card" aria-label="Synthèse de vos propositions favorites">
    <div class="saved-summary-head">
      <div>
        <h4>Votre synthèse personnelle (${total} proposition${total > 1 ? 's' : ''} · ${ranked.length} candidat${ranked.length > 1 ? 's' : ''})</h4>
        <p class="aux-note">Répartition de vos favoris par personnalité. Cliquez sur un nom pour filtrer ou lancez un duel direct.</p>
      </div>
      <div class="saved-summary-actions">
        ${duelBtn}
        <button type="button" class="secondary" data-print-saved>Imprimer / PDF</button>
      </div>
    </div>
    <div class="saved-summary-bars">
      ${ranked.map(({ person, count }) => {
        const pct = Math.round((count / total) * 100);
        return `<button type="button" class="saved-cand-chip" data-candidate="${esc(person.id)}" aria-pressed="${selected.has(person.id)}">
          <span class="saved-cand-dot" style="background:${esc(person.color)}"></span>
          <strong>${esc(person.name)}</strong>
          <span class="saved-cand-count">${count} (${pct} %)</span>
        </button>`;
      }).join('')}
    </div>
  </section>`;
}

function render() {
  renderNavigation();
  const savedBadge = $('#savedCount');
  if (savedBadge) {
    savedBadge.textContent = String(saved.size);
    savedBadge.hidden = saved.size === 0;
  }
  const savedNavBtn = $('#savedNav');
  if (savedNavBtn) {
    const label = saved.size ? `Mes favoris (${saved.size})` : 'Mes favoris';
    savedNavBtn.title = label;
    savedNavBtn.setAttribute('aria-label', label);
  }
  if (view === 'home') { renderHomeBento(); return; }
  if (view === 'faq') { ensureFaqLoaded(); return; }
  if (view === 'quiz') { ensureQuizLoaded(); return; }
  if (view === 'candidats') { ensureProfilesLoaded(); return; }
  if (view === 'partis') { ensurePartiesLoaded(); return; }
  if (view === 'duel') { ensureDuelLoaded(); return; }
  if (view === 'actualites') { ensureNewsLoaded(); return; }
  if (view === 'sondages') { ensurePollsLoaded(); return; }
  if (view === 'election') { renderElectionGuide(); return; }
  if (view === 'bilan') { ensureBilanLoaded(); return; }
  if (!['explore', 'saved'].includes(view)) return;

  const isCompare = view === 'explore' && proposalMode === 'table';
  const toggleEl = $('#proposalViewToggle');
  if (toggleEl) {
    toggleEl.hidden = view === 'saved';
    for (const btn of toggleEl.querySelectorAll('[data-proposal-mode]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.proposalMode === proposalMode));
    }
  }

  const inScope = core.proposals.filter(matchesSelection);
  const results = inScope.filter(p => theme === 'all' || p.theme === theme);
  for (const button of $('#candidateFilters').querySelectorAll('[data-candidate]')) {
    button.setAttribute('aria-pressed', String(selected.has(button.dataset.candidate)));
  }
  $('#themeFilters').innerHTML = core.themes.map(t => '<button class="theme-button" data-theme="' + esc(t[0]) + '" aria-pressed="' + (theme === t[0]) + '"><span class="theme-icon" aria-hidden="true">' + themeIconSvg(t[0]) + '</span>' + esc(t[1]) + '<span class="num">' + inScope.filter(p => t[0] === 'all' || p.theme === t[0]).length + '</span></button>').join('');
  $('#sectionTitle').textContent = isCompare ? 'Comparer les propositions' : view === 'saved' ? 'Vos propositions favorites' : 'Les propositions, par thématique';
  $('#sectionKicker').textContent = isCompare ? 'METTRE LES IDÉES EN REGARD' : view === 'saved' ? 'VOTRE SÉLECTION PERSONNELLE' : 'EXPLORER LES PROGRAMMES';
  $('#resultCount').textContent = results.length + ' proposition' + (results.length !== 1 ? 's' : '') + ' dans cette sélection' + (isCompare && selected.size >= 2 ? ` · ${selected.size} candidats comparés` : '');

  if (isCompare) {
    renderCompare(results);
    return;
  }
  const savedHeader = view === 'saved' ? renderSavedSummary(core.proposals.filter(p => saved.has(p.id) && !hiddenCandidates.has(p.candidate))) : '';
  $('#content').innerHTML = results.length
    ? savedHeader + '<div class="cards">' + results.map(card).join('') + '</div>'
    : savedHeader + '<div class="empty"><h3>' + (view === 'saved' ? 'Votre sélection commence ici.' : 'Aucune proposition dans cette sélection.') + '</h3><p>' + (view === 'saved' ? 'Utilisez l’étoile sur une proposition pour la retrouver ici.' : 'Essayez un autre thème ou réinitialisez les filtres.<br>Ce corpus est partiel : une donnée absente ne vaut pas absence de position.') + '</p></div>';
}

function renderCompare(results) {
  const cs = core.candidates.filter(c => selected.has(c.id));
  const intro = '<p class="compare-prompt">Sélectionnez au moins 2 personnalités ci-dessus, puis un thème. Les éléments rapprochés concernent une même thématique ; ils ne sont pas nécessairement équivalents. Les données absentes sont signalées.</p>';
  if (cs.length < 2) {
    $('#content').innerHTML = intro + '<div class="empty"><h3>Quelles idées souhaitez-vous comparer ?</h3><p>Sélectionnez au moins deux personnalités.</p></div>';
    return;
  }
  const ts = core.themes.filter(t => t[0] !== 'all' && (theme === 'all' || t[0] === theme));
  $('#content').innerHTML = intro + '<div class="table-wrap" tabindex="0" aria-label="Tableau de comparaison défilant"><table><caption class="sr-only">Comparaison thématique des propositions sourcées</caption><thead><tr><th scope="col">Thématique</th>' + cs.map(c => '<th scope="col">' + esc(c.name) + '</th>').join('') + '</tr></thead><tbody>' + ts.map(t => '<tr><th scope="row">' + esc(t[1]) + '</th>' + cs.map(c => {
    const ps = results.filter(p => p.candidate === c.id && p.theme === t[0]);
    return '<td>' + (ps.length ? ps.map(p => '<div class="table-item"><strong>' + esc(p.title) + '</strong>' + (p.detail ? '<p>' + esc(p.detail) + '</p>' : '') + '<small>' + esc(core.sources[p.source].type) + '</small>' + sourceLink(p) + '</div>').join('') : '<span class="missing">Aucune mesure recensée dans les filtres actuels.<br>Position non documentée dans ce corpus.</span>') + '</td>';
  }).join('') + '</tr>').join('') + '</tbody></table></div>';
}

/* ===========================
   LAZY LOAD: FAQ
   =========================== */
function ensureFaqLoaded() {
  if (faqReady) return Promise.resolve();
  $('#faqAnswers').innerHTML = '<div class="empty">Chargement des questions fréquentes…</div>';
  return loadDataset('faq').then(d => {
    faqData = d;
    if (!faqReady) {
      faqReady = true;
      setupFaq();
    }
  }).catch(() => {
    $('#faqAnswers').innerHTML = '<div class="empty">Les questions fréquentes n’ont pas pu être chargées. Rechargez la page.</div>';
  });
}

let activeFaqId;

function setupFaq() {
  const questions = $('#faqQuestions');
  questions.innerHTML = faqData.faq.map(question => {
    const count = Object.keys(question.answers || {}).length;
    return `
    <button type="button" data-faq-question="${esc(question.id)}" aria-pressed="false" aria-controls="faqResult">
      ${esc(question.label)} <span class="faq-q-count">${count}</span>
    </button>`;
  }).join('');

  questions.addEventListener('click', event => {
    const button = event.target.closest('[data-faq-question]');
    if (button) showFaqQuestion(button.dataset.faqQuestion);
  });
  $('#faqHideMissing')?.addEventListener('change', () => {
    if (activeFaqId) showFaqQuestion(activeFaqId);
  });
  const requested = new URLSearchParams(location.search).get('question');
  const entry = faqData.faq.find(question => question.id === requested) ?? faqData.faq[0];
  if (entry) showFaqQuestion(entry.id);
}

function showFaqQuestion(id) {
  const question = faqData.faq.find(entry => entry.id === id);
  if (!question) return;
  activeFaqId = id;

  for (const button of $('#faqQuestions').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.faqQuestion === id));
  }
  $('#faqQuestion').textContent = question.title;
  const visible = visibleCandidates();
  const candidatesWithAnswers = visible.filter(person => question.answers[person.id]);
  const candidatesWithoutAnswers = visible.filter(person => !question.answers[person.id]);
  const hideMissing = Boolean($('#faqHideMissing')?.checked);
  const orderedCandidates = hideMissing ? candidatesWithAnswers : [...candidatesWithAnswers, ...candidatesWithoutAnswers];
  const cov = $('#faqCoverage');
  if (cov) {
    cov.textContent = `${candidatesWithAnswers.length} personnalité${candidatesWithAnswers.length > 1 ? 's' : ''} documentée${candidatesWithAnswers.length > 1 ? 's' : ''} sur ${visible.length}${hiddenCandidates.size ? ` (${hiddenCandidates.size} masquée${hiddenCandidates.size > 1 ? 's' : ''})` : ''}`;
  }
  $('#faqAnswers').innerHTML = orderedCandidates.map(person => {
    const answer = question.answers[person.id];
    return `
      <article class="faq-card${answer ? '' : ' faq-card-missing'}">
        <div class="faq-person">${profilePortrait(person, true)}<div>
          <h4>${esc(person.name)}</h4><p>${esc(person.party)}</p>
        </div></div>
        <p class="faq-answer">${esc(answer?.text ?? 'Aucune réponse vérifiée sur cette question dans le corpus.')}</p>
        ${answer ? `<ul class="faq-sources" aria-label="Sources">${answer.references.map(renderFaqSource).join('')}</ul>` : ''}
      </article>`;
  }).join('');
}

function renderFaqSource(reference) {
  const source = core.sources[reference.source];
  const url = source.url + (reference.page ? '#page=' + reference.page : '');
  const page = reference.page ? ' · p. ' + reference.page : '';
  const date = source.dateLabel || (source.date ? fmt(source.date) : '');
  return `<li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(source.label + page)}</a>
    <span>${esc(source.type)}${date ? ' · ' + esc(date) : ''}</span></li>`;
}

/* ===========================
   CANDIDATES & PROFILES (LAZY)
   =========================== */
const candidacyLabels = {
  declared: 'Candidature déclarée',
  nominated: 'Désignation par un parti',
  intention: 'Intention annoncée',
  official: 'Candidature validée',
  pending_vote: 'Candidature soumise à vote',
  withdrawn: 'Candidature retirée'
};
const isWithdrawn = person => person?.candidacy?.status === 'withdrawn';
const isPendingVote = person => person?.candidacy?.status === 'pending_vote';
function candStatusClass(person) {
  if (isWithdrawn(person)) return ' is-withdrawn';
  if (isPendingVote(person)) return ' is-pending-vote';
  return '';
}
function statusChipHtml(person, longLabel = false) {
  if (isWithdrawn(person)) {
    return `<span class="status-chip status-chip-withdrawn" title="Candidature retirée">${longLabel ? 'Candidature retirée' : 'Retiré'}</span>`;
  }
  if (isPendingVote(person)) {
    return `<span class="status-chip status-chip-pending" title="Candidature soumise à un vote interne">${longLabel ? 'Soumise à vote' : 'Soumis à vote'}</span>`;
  }
  return '';
}

function renderRosterNote() {
  const roster = core.roster;
  if (!roster) return;
  const official = roster.kind === 'official';
  const label = official ? 'candidatures validées' : 'candidatures et intentions annoncées';
  const note = official ? 'Le Conseil constitutionnel a publié la liste.'
    : 'Le Conseil constitutionnel publiera la liste officielle après examen des parrainages.';
  const vis = visibleCandidates();
  const withdrawnCount = vis.filter(isWithdrawn).length;
  const activeCount = vis.length - withdrawnCount;
  const withdrawnSuffix = withdrawnCount ? ` · ${withdrawnCount} retirée${withdrawnCount > 1 ? 's' : ''}` : '';
  const hiddenSuffix = hiddenCandidates.size ? ` · ${hiddenCandidates.size} masqué${hiddenCandidates.size > 1 ? 's' : ''}` : '';
  const sortNote = withdrawnCount ? 'Classés par ordre alphabétique (candidats retirés en fin de liste)' : 'Classés par ordre alphabétique (nom de famille)';
  $('#rosterStatus').innerHTML = `<strong>${activeCount} ${label}${withdrawnSuffix}</strong><span>${sortNote} · Situation au <time datetime="${esc(roster.checked)}">${fmt(roster.checked)}</time>. ${note} ${profileLink(roster.authority.url, roster.authority.label)}${hiddenSuffix}</span>`;
  $('#proposalRosterStatus').textContent = (official ? 'Liste officielle · Tri alphabétique' : 'Liste provisoire · Candidats retirés en fin de liste') + withdrawnSuffix + hiddenSuffix;
  $('#rosterReference').innerHTML = profileLink(roster.authority.url, roster.authority.label);
}

function candidateChoices(input) {
  const words = normalize(input?.value ?? '').match(/[a-z0-9]+/g) ?? [];
  return visibleCandidates().filter(person => {
    const nameAndParty = normalize(person.name + ' ' + person.party);
    return words.every(word => nameAndParty.includes(word));
  });
}

let proposalCandidatesExpanded = false;

function renderProposalCandidates() {
  const q = ($('#proposalCandidateSearch')?.value ?? '').trim();
  const choices = candidateChoices($('#proposalCandidateSearch'));
  const container = $('#candidateFilters');
  container.innerHTML = choices.length ? choices.map(person => `
    <button type="button" class="candidate-button${candStatusClass(person)}" data-candidate="${esc(person.id)}" aria-pressed="${selected.has(person.id)}">
      ${profilePortrait(person, true)}
      <span><b>${esc(person.name)}${statusChipHtml(person)}</b><small>${esc(person.party)}</small></span>
    </button>`).join('') : '<p class="candidate-empty">Aucun candidat trouvé.</p>';

  const collapsible = !q && choices.length > 10;
  container.classList.toggle('is-collapsed', collapsible && !proposalCandidatesExpanded);
  const toggleBtn = $('#toggleCandidatesMore');
  if (toggleBtn) {
    toggleBtn.hidden = !collapsible;
    if (collapsible) {
      const selNote = selected.size ? ` · ${selected.size} sélectionné${selected.size > 1 ? 's' : ''}` : '';
      toggleBtn.setAttribute('aria-expanded', String(proposalCandidatesExpanded));
      toggleBtn.textContent = proposalCandidatesExpanded
        ? 'Réduire la liste des candidats ▴'
        : `Afficher les ${choices.length} candidats ▾${selNote}`;
    }
  }
}

let activeProfile;
const profileTabs = [
  ['parcours', 'Parcours'],
  ['propositions', 'Propositions'],
  ['mandats', 'Mandats'],
  ['elections', 'Élections'],
  ['justice', 'Justice'],
  ['budget', 'Budget'],
  ['soutiens', 'Soutiens'],
  ['votes', 'Votes'],
  ['actualites', 'Actualités']
];
let activeProfileTab = profileTabs[0][0];

function candidateFromUrl() {
  const m = location.pathname.match(/^\/candidats\/([^/?#]+)\/?$/i);
  if (m) return decodeURIComponent(m[1]);
  const url = new URL(window.location.href);
  return url.searchParams.get('candidat') || '';
}

function partyFromUrl() {
  const m = location.pathname.match(/^\/partis\/([^/?#]+)\/?$/i);
  if (m) return decodeURIComponent(m[1]);
  const url = new URL(window.location.href);
  return url.searchParams.get('party') || '';
}

function syncCandidateUrl(push = true) {
  if (view !== 'candidats') return;
  let nextHref;
  if (CAN_USE_CLEAN_PATHS) {
    nextHref = activeProfile ? `/candidats/${encodeURIComponent(activeProfile)}` : '/candidats';
  } else {
    const url = new URL(window.location.href);
    url.searchParams.set('tab', 'candidats');
    if (activeProfile) url.searchParams.set('candidat', activeProfile);
    else url.searchParams.delete('candidat');
    nextHref = url.pathname + url.search;
  }
  const currentHref = location.pathname + location.search;
  if (nextHref === currentHref) return;
  try {
    if (push) window.history.pushState(null, '', nextHref);
    else window.history.replaceState(null, '', nextHref);
  } catch (error) {
    if (error.name !== 'SecurityError') throw error;
  }
}

function syncCandidatesMode() {
  const dirEl = $('#candidatesDirectory');
  const detEl = $('#candidateDetailWrap');
  if (!dirEl || !detEl) return;
  const hasDetail = Boolean(activeProfile && core && candidate(activeProfile));
  dirEl.hidden = hasDetail;
  detEl.hidden = !hasDetail;
}

function openCandidatesList(push = true) {
  activeProfile = '';
  if (view !== 'candidats') {
    view = 'candidats';
    renderNavigation();
  }
  syncCandidateUrl(push);
  syncCandidatesMode();
  document.title = 'Les candidats — Nous Votons · Présidentielle 2027';
  ensureProfilesLoaded().then(() => {
    renderProfileChoices();
    syncCandidatesMode();
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openCandidate(id, opts = {}) {
  const { push = true, tab = null, scroll = true } = opts;
  if (!id || (core && !candidate(id))) {
    openCandidatesList(push);
    return;
  }
  if (hiddenCandidates.has(id)) {
    hiddenCandidates.delete(id);
    saveHiddenCandidates();
    applyHiddenCandidatesEverywhere();
  }
  activeProfile = id;
  if (tab && profileTabs.some(([k]) => k === tab)) activeProfileTab = tab;
  if (view !== 'candidats') {
    view = 'candidats';
    renderNavigation();
  }
  syncCandidateUrl(push);
  syncCandidatesMode();
  ensureProfilesLoaded().then(() => {
    showProfile(id);
    if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

function ensureProfilesLoaded() {
  if (!partiesData) {
    loadDataset('parties').then(d => {
      partiesData = d;
      if (view === 'candidats' && activeProfile && profilesReady) showProfile(activeProfile);
    }).catch(() => {});
  }
  if (!pollsData) {
    loadDataset('polls').then(d => {
      pollsData = d;
      if (view === 'candidats' && activeProfile && profilesReady) showProfile(activeProfile);
    }).catch(() => {});
  }
  if (profilesReady) {
    const urlCand = candidateFromUrl();
    if (urlCand && candidate(urlCand) && activeProfile !== urlCand) activeProfile = urlCand;
    syncCandidatesMode();
    if (activeProfile && candidate(activeProfile)) showProfile(activeProfile);
    else renderProfileChoices();
    return Promise.resolve();
  }
  const urlCand = candidateFromUrl();
  if (urlCand && (!core || candidate(urlCand))) activeProfile = urlCand;
  syncCandidatesMode();
  if (activeProfile) {
    $('#candidateProfile').innerHTML = '<div class="empty" style="margin:24px">Chargement de la fiche candidat…</div>';
  }
  return loadDataset('profiles').then(d => {
    profilesData = d;
    if (!profilesReady) {
      profilesReady = true;
      setupProfiles();
    }
  }).catch(() => {
    $('#candidateProfile').innerHTML = '<div class="empty" style="margin:24px">Les fiches candidats n’ont pas pu être chargées. Rechargez la page.</div>';
  });
}

let profileSortMode = 'random';
let profileRandomOrder = null;

function orderedProfileCandidates(applySearch = true) {
  const base = applySearch ? candidateChoices($('#profileSearch')) : visibleCandidates();
  const active = base.filter(p => !isWithdrawn(p));
  const withdrawn = base.filter(isWithdrawn);

  if (profileSortMode === 'random') {
    if (!profileRandomOrder) {
      profileRandomOrder = shuffleInPlace(core.candidates.map(c => c.id));
    }
    const idxMap = new Map(profileRandomOrder.map((id, i) => [id, i]));
    active.sort((a, b) => (idxMap.get(a.id) ?? 999) - (idxMap.get(b.id) ?? 999));
  } else if (profileSortMode === 'za') {
    active.sort((a, b) => candidateSortKey(b).localeCompare(candidateSortKey(a), 'fr'));
  } else {
    active.sort((a, b) => candidateSortKey(a).localeCompare(candidateSortKey(b), 'fr'));
  }
  withdrawn.sort((a, b) => candidateSortKey(a).localeCompare(candidateSortKey(b), 'fr'));
  return [...active, ...withdrawn];
}

function renderProfileChoices() {
  const choices = orderedProfileCandidates(true);
  for (const btn of document.querySelectorAll('[data-profile-sort]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.profileSort === profileSortMode));
  }
  const reshuffleBtn = $('#profileReshuffleBtn');
  if (reshuffleBtn) reshuffleBtn.hidden = profileSortMode !== 'random';
  $('#profileChooser').innerHTML = choices.length ? choices.map(person => {
    const propCount = core.proposals.filter(p => p.candidate === person.id).length;
    const linkedParty = findPartyForCandidate(person.id);
    return `<button type="button" class="cand-dir-card${candStatusClass(person)}" style="--candidate:${esc(person.color || '#1d5d4a')}" data-profile="${esc(person.id)}" role="listitem">
      <div class="cand-dir-card-top">
        ${profilePortrait(person, true)}
        <div class="cand-dir-card-info">
          <strong>${esc(person.name)}${statusChipHtml(person)}</strong>
          <small>${esc(person.affiliationLabel ?? person.party)}</small>
        </div>
      </div>
      <div class="cand-dir-card-foot">
        <span class="cand-dir-pill">${propCount ? `${propCount} proposition${propCount > 1 ? 's' : ''}` : 'Fiche bio & parcours'}${linkedParty ? ` · ${esc(linkedParty.acronym)}` : ''}</span>
        <span class="cand-dir-arrow">Ouvrir →</span>
      </div>
    </button>`;
  }).join('') : '<p class="candidate-empty">Aucun candidat trouvé.</p>';
}

function setupProfiles() {
  const chooser = $('#profileChooser');
  $('#candidats').addEventListener('error', hideFailedPortrait, true);
  $('#profileSearch').addEventListener('input', renderProfileChoices);
  $('#candidats').addEventListener('click', event => {
    if (event.target.closest('[data-candidates-back]')) {
      openCandidatesList(true);
      return;
    }
    const sortBtn = event.target.closest('[data-profile-sort]');
    if (sortBtn) {
      profileSortMode = sortBtn.dataset.profileSort;
      renderProfileChoices();
      return;
    }
    if (event.target.closest('#profileReshuffleBtn')) {
      profileRandomOrder = shuffleInPlace(core.candidates.map(c => c.id));
      renderProfileChoices();
    }
  });
  chooser.addEventListener('click', event => {
    const button = event.target.closest('[data-profile]');
    if (button) openCandidate(button.dataset.profile);
  });
  const profile = $('#candidateProfile');
  profile.addEventListener('click', event => {
    const copyBtn = event.target.closest('[data-copy-cand-link]');
    if (copyBtn && activeProfile) {
      const shareUrl = location.protocol.startsWith('http')
        ? `${location.origin}/candidats/${encodeURIComponent(activeProfile)}`
        : `https://nousvotons.fr/candidats/${encodeURIComponent(activeProfile)}`;
      copyText(shareUrl, 'Lien de la fiche copié !');
      return;
    }
    const jumpTab = event.target.closest('[data-jump-profile-tab]');
    if (jumpTab) {
      showProfileTab(jumpTab.dataset.jumpProfileTab);
      $('#profilePanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const jumpBtn = event.target.closest('[data-jump-profile]');
    if (jumpBtn) {
      openCandidate(jumpBtn.dataset.jumpProfile);
      return;
    }
    const button = event.target.closest('[data-profile-tab]');
    if (button && button.dataset.profileTab !== activeProfileTab) {
      showProfileTab(button.dataset.profileTab);
      return;
    }
    const supBtn = event.target.closest('[data-support-cat]');
    if (supBtn) {
      const cat = supBtn.dataset.supportCat;
      const panel = $('#profilePanel');
      for (const b of panel.querySelectorAll('[data-support-cat]')) {
        b.setAttribute('aria-pressed', String(b.dataset.supportCat === cat));
      }
      let shown = 0;
      for (const li of panel.querySelectorAll('[data-support-item-cat]')) {
        const match = cat === 'all' || li.dataset.supportItemCat === cat;
        li.hidden = !match;
        if (match) shown++;
      }
      const counter = panel.querySelector('[data-support-count]');
      if (counter) counter.textContent = `${shown} soutien${shown > 1 ? 's' : ''} affiché${shown > 1 ? 's' : ''}`;
      return;
    }
    const propThemeBtn = event.target.closest('[data-cand-prop-theme]');
    if (propThemeBtn) {
      const targetTheme = propThemeBtn.dataset.candPropTheme;
      const panel = $('#profilePanel');
      for (const b of panel.querySelectorAll('[data-cand-prop-theme]')) {
        b.setAttribute('aria-pressed', String(b.dataset.candPropTheme === targetTheme));
      }
      for (const sec of panel.querySelectorAll('.profile-topic[data-prop-theme]')) {
        sec.hidden = targetTheme !== 'all' && sec.dataset.propTheme !== targetTheme;
      }
      return;
    }
    const newsTypeBtn = event.target.closest('[data-cand-news-type]');
    if (newsTypeBtn) {
      const panel = $('#profilePanel');
      for (const b of panel.querySelectorAll('[data-cand-news-type]')) {
        b.setAttribute('aria-pressed', String(b === newsTypeBtn));
      }
      applyCandidateNewsFilters(panel);
      return;
    }
    if (event.target.closest('[data-cand-news-reset]')) {
      const panel = $('#profilePanel');
      for (const b of panel.querySelectorAll('[data-cand-news-type]')) {
        b.setAttribute('aria-pressed', String(b.dataset.candNewsType === 'all'));
      }
      const searchEl = panel.querySelector('[data-cand-news-search]');
      const mediaEl = panel.querySelector('[data-cand-news-media]');
      const sortEl = panel.querySelector('[data-cand-news-sort]');
      if (searchEl) searchEl.value = '';
      if (mediaEl) mediaEl.value = 'all';
      if (sortEl) sortEl.value = 'desc';
      applyCandidateNewsFilters(panel);
    }
  });
  profile.addEventListener('input', event => {
    if (event.target.matches('[data-cand-news-search]')) {
      applyCandidateNewsFilters($('#profilePanel'));
    }
  });
  profile.addEventListener('change', event => {
    if (event.target.matches('[data-cand-news-media], [data-cand-news-sort]')) {
      applyCandidateNewsFilters($('#profilePanel'));
    }
  });
  profile.addEventListener('keydown', handleProfileTabKey);
  renderProfileChoices();
  if (activeProfile && candidate(activeProfile)) {
    syncCandidatesMode();
    showProfile(activeProfile);
  } else {
    activeProfile = '';
    syncCandidatesMode();
  }
}

function ageInYears(birthDate, now = new Date()) {
  const [year, month, day] = birthDate.split('-').map(Number);
  const currentMonth = now.getMonth() + 1;
  const birthdayPending = currentMonth < month || (currentMonth === month && now.getDate() < day);
  return now.getFullYear() - year - Number(birthdayPending);
}

function renderCandidacy(candidacy) {
  if (!candidacy) return '';
  const { status, date, declaredDate, votePeriod, source, reason, note, endorsed, endorsedNote, pendingTarget, pendingTargetLabel } = candidacy;
  const isW = status === 'withdrawn';
  const isP = status === 'pending_vote';
  const endorsedCand = endorsed ? candidate(endorsed) : null;
  const pendingCand = pendingTarget ? candidate(pendingTarget) : null;
  const motifText = reason || note || '';
  const allianceBlock = isW ? (endorsedCand ? `
    <div class="withdrawn-alliance">
      <span class="withdrawn-alliance-label">Ralliement annoncé</span>
      <button type="button" class="withdrawn-alliance-btn" data-jump-profile="${esc(endorsedCand.id)}">
        ${profilePortrait(endorsedCand, true)}
        <span><strong>${esc(endorsedCand.name)}</strong><small>${esc(endorsedCand.party)} · Voir sa fiche →</small></span>
      </button>
    </div>` : `<p class="withdrawn-no-alliance">${esc(endorsedNote || 'Aucun ralliement annoncé : n’a appelé à voter pour aucun candidat.')}</p>`)
    : (isP && pendingCand ? `
    <div class="withdrawn-alliance">
      <span class="withdrawn-alliance-label">${esc(pendingTargetLabel || 'Accord de coalition soumis au vote')}</span>
      <button type="button" class="withdrawn-alliance-btn" data-jump-profile="${esc(pendingCand.id)}">
        ${profilePortrait(pendingCand, true)}
        <span><strong>${esc(pendingCand.name)}</strong><small>${esc(pendingCand.party)} · Voir sa fiche →</small></span>
      </button>
    </div>` : '');
  const boxClass = isW ? ' profile-candidacy-withdrawn' : (isP ? ' profile-candidacy-pending' : '');
  const headChip = isW
    ? '<span class="status-chip status-chip-withdrawn">Candidature retirée</span>'
    : (isP ? '<span class="status-chip status-chip-pending">Candidature soumise à vote</span>'
      : `<strong>${esc(candidacyLabels[status] || status)}</strong>`);
  const dateText = isP && votePeriod
    ? ` · Vote du ${esc(votePeriod)}`
    : (date ? ` · <time datetime="${esc(date)}">${fmt(date)}</time>` : '');
  const origSub = (isW || isP) && declaredDate
    ? `<span class="candidacy-declared-sub"> (${isP ? 'désignée le' : 'déclarée le'} ${fmt(declaredDate)})</span>`
    : '';
  const motifPrefix = isW ? '<strong>Motif du retrait :</strong> ' : (isP ? '<strong>Enjeu du vote :</strong> ' : '');
  return `<div class="profile-candidacy${boxClass}">
    <p>${headChip}${dateText}${origSub}</p>
    ${motifText ? `<p class="profile-candidacy-note">${motifPrefix}${esc(motifText)}</p>` : ''}
    ${allianceBlock}
    ${source ? profileLink(source.url, source.label) : ''}
  </div>`;
}

const SOCIAL_PLATFORMS = [
  ['x', 'X (Twitter)', '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>'],
  ['youtube', 'YouTube', '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1c.4-1.9.5-3.8.5-5.8s-.1-3.9-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>'],
  ['instagram', 'Instagram', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>'],
  ['facebook', 'Facebook', '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99A10 10 0 0 0 22 12z"/></svg>'],
  ['threads', 'Threads', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12a7 7 0 1 0-7 7c2.4 0 4.5-1.2 5.6-3"/><path d="M15 12a3 3 0 1 0-3 3c1.7 0 3-1.1 3-3v-1.5a2.5 2.5 0 0 1 5 0V12a7 7 0 0 1-7 7"/></svg>'],
  ['linkedin', 'LinkedIn', '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>'],
  ['bluesky', 'Bluesky', '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 10.8c-1.09-2.11-4.05-6.05-6.81-8C2.56.93 1.55 1.35.91 1.66.16 2.02 0 3.27 0 4.01c0 .74.4 6.08.67 6.97.86 2.9 3.92 3.88 6.75 3.57-4.08.6-7.65 2.08-2.94 7.36 5.21 5.39 7.13-1.16 7.52-2.46.39 1.3 1.53 7.57 7.42 2.46 4.41-4.56 1.21-6.76-2.85-7.36 2.83.31 5.89-.67 6.75-3.57.27-.89.67-6.23.67-6.97 0-.74-.16-1.99-.91-2.35-.64-.31-1.65-.73-4.28 1.14-2.76 1.95-5.72 5.89-6.8 8z"/></svg>'],
  ['tiktok', 'TikTok', '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.87a8.16 8.16 0 0 0 4.76 1.52v-3.4a4.85 4.85 0 0 1-1-.3z"/></svg>']
];

function renderProfileSocials(socials) {
  if (!socials || typeof socials !== 'object') return '';
  const items = SOCIAL_PLATFORMS
    .filter(([key]) => typeof socials[key] === 'string' && socials[key].trim())
    .map(([key, label, icon]) => `<a class="social-pill" href="${esc(socials[key])}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)}">${icon}<span>${esc(label)}</span></a>`);
  if (!items.length) return '';
  return `<div class="profile-socials"><span class="profile-socials-label">Réseaux sociaux officiels</span><div class="profile-socials-list">${items.join('')}</div></div>`;
}

const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 });
const careerMonth = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function renderMandates(mandates = []) {
  return `<section class="profile-module" aria-label="Mandats en cours">
    <h4>Mandats en cours</h4>
    ${mandates.length ? `<ul class="mandate-list">
      ${mandates.map(({ title, details, source, allowance }) => `
        <li>
          <div class="mandate-office">
            <h5>${esc(title)}</h5>
            <p>${esc(details)}</p>
            ${profileLink(source.url, source.label)}
          </div>
          <div class="mandate-allowance">
            ${allowance ? `<strong>${euros.format(allowance.amount)} ${esc(allowance.unit)}</strong>
              <p>${esc(allowance.context)}</p>
              ${profileLink(allowance.source.url, allowance.source.label)}` : '<p>Montant mensuel actuel non documenté.</p>'}
          </div>
        </li>`).join('')}
    </ul><p class="profile-note">Indemnités de fonction hors frais de mandat. Les montants sont affichés par mandat et peuvent être soumis à un plafond de cumul.</p>` : '<p class="profile-note">Aucun mandat électif en cours recensé.</p>'}
  </section>`;
}

function monthNumber(date) {
  const [year, month = 1] = date.split('-').map(Number);
  return year * 12 + month - 1;
}

function careerBreakdown(periods, checked) {
  const activeMonths = new Map();
  const lastMonth = monthNumber(checked);
  for (const period of periods) {
    let flag = 1;
    if (period.type === 'government') flag = 8;
    else if (period.type === 'mandate') flag = 4;
    else if (period.type === 'work' && period.sector === 'public') flag = 2;
    else flag = 1; // work private (default)

    const end = period.end ? Math.min(monthNumber(period.end), lastMonth) : lastMonth;
    for (let month = monthNumber(period.start); month < end; month++) {
      activeMonths.set(month, (activeMonths.get(month) ?? 0) | flag);
    }
  }
  const buckets = {
    workPrivate: 0,
    workPublic: 0,
    government: 0,
    mandate: 0,
    overlap: 0
  };
  for (const flags of activeMonths.values()) {
    if (flags & 8) buckets.government++;
    else if ((flags & 4) && (flags & 3)) buckets.overlap++;
    else if (flags & 4) buckets.mandate++;
    else if (flags & 1) buckets.workPrivate++;
    else if (flags & 2) buckets.workPublic++;
  }
  return { buckets, total: activeMonths.size };
}

function periodDate(date) {
  return date.length === 4 ? date : careerMonth.format(new Date(date + '-01T00:00:00Z'));
}

function periodKindBadge(period) {
  if (period.type === 'government') return '<span class="career-pill career-pill-gov">Gouvernement</span>';
  if (period.type === 'mandate') return '<span class="career-pill career-pill-mandate">Mandat électif</span>';
  if (period.sector === 'public') return '<span class="career-pill career-pill-public">Travail · secteur public</span>';
  if (period.sector === 'private') return '<span class="career-pill career-pill-private">Travail · secteur privé</span>';
  return '<span class="career-pill career-pill-private">Travail</span>';
}

function renderCareerChart(periods = [], checked) {
  if (!periods.length) return '';
  const { buckets, total } = careerBreakdown(periods, checked);
  if (!total) return '';
  const segments = [
    { key: 'work-private', label: 'Travail · secteur privé', months: buckets.workPrivate },
    { key: 'work-public', label: 'Travail · secteur public', months: buckets.workPublic },
    { key: 'government', label: 'Gouvernement', months: buckets.government },
    { key: 'mandate', label: 'Mandats électifs', months: buckets.mandate },
    { key: 'overlap', label: 'Travail et mandat en parallèle', months: buckets.overlap }
  ].filter(seg => seg.months > 0);
  return `<section class="profile-module" aria-label="Répartition du parcours">
    <h4>Répartition du parcours</h4>
    <div class="career-bar" aria-hidden="true">
      ${segments.map(segment => `<span class="career-${segment.key}" style="flex-grow:${segment.months}" title="${esc(segment.label)} : ${percent.format(segment.months / total)}"></span>`).join('')}
    </div>
    <ul class="career-legend">
      ${segments.map(segment => `<li><span class="career-swatch career-${segment.key}" aria-hidden="true"></span>
        <span>${segment.label}</span> <strong>${percent.format(segment.months / total)}</strong></li>`).join('')}
    </ul>
    <p class="profile-note">Part des ${total} mois documentés au ${esc(fmt(checked))}. Le calcul distingue le travail en secteur privé, en secteur public, les fonctions gouvernementales et les mandats électifs.</p>
    <details class="career-method">
      <summary>Voir les périodes et le calcul</summary>
      <p>Chaque mois est compté une seule fois. Les fonctions gouvernementales (Premier ministre, ministre, secrétaire d’État) apparaissent dans une catégorie dédiée et priment lorsqu’un mandat local était conservé en parallèle. Le travail distingue le secteur privé (entreprises, professions libérales, presse, sport, culture) du secteur public (fonction publique, enseignement public, cabinets, entreprises publiques). Les fonctions de parti sans emploi documenté sont exclues.</p>
      <ul>
        ${[...periods].sort((a, b) => b.start.localeCompare(a.start)).map(period => `
          <li>${periodKindBadge(period)} <strong>${esc(period.title)}</strong>
            <span>${esc(periodDate(period.start))} – ${esc(period.end ? periodDate(period.end) : 'en cours à la date du relevé')} · ${profileLink(period.source.url, period.source.label)}</span></li>`).join('')}
      </ul>
    </details>
  </section>`;
}

function splitCandidateDisplayName(name) {
  const s = String(name ?? '').trim();
  const special = s.match(/^(.*?)\s+(LE PEN|de VILLEPIN)$/i);
  if (special) return { first: special[1].trim(), last: special[2].trim() };
  const idx = s.lastIndexOf(' ');
  if (idx === -1) return { first: '', last: s };
  return { first: s.slice(0, idx).trim(), last: s.slice(idx + 1).trim() };
}

function candidatePollRank(cid) {
  if (!pollsData?.polls?.length) return null;
  const recent = [...pollsData.polls].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 5);
  const scores = new Map();
  for (const p of recent) {
    for (const [id, v] of Object.entries(p.scores || {})) {
      if (!scores.has(id)) scores.set(id, []);
      scores.get(id).push(v);
    }
  }
  const ranked = [...scores.entries()]
    .map(([id, vals]) => ({ id, avg: vals.reduce((a, b) => a + b, 0) / vals.length }))
    .sort((a, b) => b.avg - a.avg);
  const pos = ranked.findIndex(r => r.id === cid);
  if (pos === -1) return null;
  return { rank: pos + 1, total: ranked.length, avg: ranked[pos].avg };
}

function showProfile(id) {
  activeProfile = id;
  syncCandidatesMode();
  const person = candidate(id);
  if (!person) return;
  const profile = profilesData.profiles[id] ?? {};
  const { birthDate, birthYear, birthNote, birthPlace, birthSource, affiliationLabel, affiliationUrl, affiliationLinkLabel, photo, mandates, socials } = profile;
  document.title = `${person.name} — Nous Votons · Présidentielle 2027`;

  const linkedParty = findPartyForCandidate(id);
  const propCount = core.proposals.filter(p => p.candidate === id).length;
  const pollRank = candidatePollRank(id);
  const daysLeft = daysUntilFirstRound();
  const { first, last } = splitCandidateDisplayName(person.name);

  // Build crisp 1-line subtitle (role · age · birth year & place)
  const currentMandateTitle = mandates?.[0]?.title || '';
  const birthYearNum = birthDate ? birthDate.slice(0, 4) : (birthYear ? String(birthYear) : '');
  const ageTxt = birthDate ? `${ageInYears(birthDate)} ans` : (birthYear ? `~${new Date().getFullYear() - birthYear} ans` : '');
  const bornTxt = birthYearNum ? `né(e) en ${birthYearNum}${birthPlace ? ' à ' + birthPlace : ''}` : (birthPlace || birthNote || '');
  const subtitleParts = [currentMandateTitle, ageTxt, bornTxt].filter(Boolean);

  // Candidacy status kicker label
  const candStatus = person.candidacy?.status || 'declared';
  const statusKickerMap = {
    declared: 'CANDIDAT DÉCLARÉ',
    nominated: 'CANDIDAT INVESTI',
    intention: 'INTENTION ANNONCÉE',
    official: 'CANDIDAT OFFICIEL',
    pending_vote: 'CANDIDATURE SOUMISE À VOTE',
    withdrawn: 'CANDIDATURE RETIRÉE'
  };
  const kickerStatus = statusKickerMap[candStatus] || 'CANDIDAT 2027';

  // Prev/next & duel partner
  const ordered = orderedProfileCandidates(false);
  const pos = ordered.findIndex(c => c.id === id);
  const prevCand = pos >= 0 && ordered.length > 1 ? ordered[(pos - 1 + ordered.length) % ordered.length] : null;
  const nextCand = pos >= 0 && ordered.length > 1 ? ordered[(pos + 1) % ordered.length] : null;
  const duelPartner = (id !== 'lepen' && candidate('lepen') && !hiddenCandidates.has('lepen'))
    ? candidate('lepen')
    : (ordered.find(c => c.id !== id && !isWithdrawn(c)) || ordered.find(c => c.id !== id));

  const topBarHtml = `<div class="cand-top-bar">
    <nav class="cand-breadcrumb" aria-label="Fil d’Ariane">
      <button type="button" class="cand-bc-link" data-view="home">Accueil</button>
      <span class="cand-bc-sep" aria-hidden="true">›</span>
      <button type="button" class="cand-bc-link" data-candidates-back>Candidats</button>
      <span class="cand-bc-sep" aria-hidden="true">›</span>
      <span class="cand-bc-current" aria-current="page">${esc(person.name)}</span>
    </nav>
    <div class="cand-top-actions">
      <button type="button" class="cand-share-btn" data-copy-cand-link title="Copier le lien direct de la fiche">🔗 Copier le lien</button>
      ${pollRank ? `<span class="cand-rank-meta"><strong>${String(pollRank.rank).padStart(2, '0')}</strong> / ${pollRank.total} aux sondages</span>` : `<span class="cand-rank-meta"><strong>${String(pos + 1).padStart(2, '0')}</strong> / ${ordered.length}</span>`}
      ${ordered.length > 1 ? `<div class="cand-avatar-nav">
        ${prevCand ? `<button type="button" class="cand-avatar-step" data-jump-profile="${esc(prevCand.id)}" title="Précédent : ${esc(prevCand.name)}"><span aria-hidden="true">←</span>${profilePortrait(prevCand, true)}</button>` : ''}
        ${nextCand ? `<button type="button" class="cand-avatar-step" data-jump-profile="${esc(nextCand.id)}" title="Suivant : ${esc(nextCand.name)}">${profilePortrait(nextCand, true)}<span aria-hidden="true">→</span></button>` : ''}
      </div>` : ''}
    </div>
  </div>`;

  // Compact translucent social icons in hero
  const socialIconsHtml = socials && typeof socials === 'object'
    ? SOCIAL_PLATFORMS
        .filter(([key]) => typeof socials[key] === 'string' && socials[key].trim())
        .map(([key, label, icon]) => `<a class="cand-hero-social" href="${esc(socials[key])}" target="_blank" rel="noopener noreferrer" title="${esc(label)}" aria-label="${esc(label)}">${icon}</a>`)
        .join('')
    : '';

  const showSpecialAlert = isWithdrawn(person) || isPendingVote(person);
  const photoCreditBadge = photo
    ? `<a class="cand-hero-photo-credit" href="${esc(photo.source)}" target="_blank" rel="noopener noreferrer" title="Photo : ${esc(photo.author)} · ${esc(photo.license)}">PHOTO · ${esc(photo.author)} (${esc(photo.license)})</a>`
    : '';

  const ralliedCount = (core?.candidates ?? []).filter(c => c.candidacy?.status === 'withdrawn' && c.candidacy?.endorsed === id).length;
  const pastMandatesCount = getPastMandates(profile).length;
  const tabCounts = {
    parcours: profile.timeline?.length || 0,
    propositions: propCount,
    mandats: (profile.currentMandates?.length || 0) + pastMandatesCount,
    elections: profile.presidentialHistory?.runs?.length || 0,
    justice: profile.justice?.items?.length || 0,
    budget: profile.budget?.length || 0,
    soutiens: (profile.supports?.length || 0) + ralliedCount,
    votes: profile.hasAssemblyVotes ? 0 : (profilesData.otherVotes?.[id]?.length || 0),
    actualites: newsData ? newsData.articles.filter(a => a.people.includes(id)).length : 0
  };

  const profileEl = $('#candidateProfile');
  profileEl.style.setProperty('--candidate', person.color || '#1c6449');
  profileEl.innerHTML = `
    ${topBarHtml}
    <section class="cand-hero-banner${candStatusClass(person)}" aria-label="Présentation de ${esc(person.name)}">
      <div class="cand-hero-left">
        <p class="cand-hero-kicker"><span class="cand-hero-dot" aria-hidden="true"></span>${esc(kickerStatus)} · PRÉSIDENTIELLE 2027 · J–${daysLeft}</p>
        <h2 class="cand-hero-name">
          ${first ? `<span class="cand-hero-first">${esc(first)}</span>` : ''}
          <span class="cand-hero-last">${esc(last)}</span>
        </h2>
        ${subtitleParts.length ? `<p class="cand-hero-sub">${esc(subtitleParts.join(' · '))}${birthSource ? ` · <a class="cand-hero-bio-src" href="${esc(birthSource.url)}" target="_blank" rel="noopener noreferrer">Source bio ↗</a>` : ''}</p>` : ''}
        <div class="cand-hero-pills">
          ${linkedParty
            ? `<button type="button" class="cand-party-cartouche" data-open-party="${esc(linkedParty.id)}" title="Voir la fiche du parti ${esc(linkedParty.name)}"><span class="cand-party-badge" style="color:${esc(linkedParty.color)}">${esc(linkedParty.acronym)}</span><span class="cand-party-name">${esc(linkedParty.name)}</span></button>`
            : `<span class="cand-hero-glass-pill">${esc(affiliationLabel ?? person.party)}</span>`}
          ${linkedParty ? `<span class="cand-hero-glass-pill cand-hero-orient-pill">${partyOrientationArcSvg(linkedParty.spectrum, '#ffffff')}<span>${esc(linkedParty.nuance)}</span></span>` : ''}
          <button type="button" class="cand-hero-glass-pill cand-hero-prog-pill" data-jump-profile-tab="propositions">
            ${propCount ? `✓ ${propCount} proposition${propCount > 1 ? 's' : ''} sourcée${propCount > 1 ? 's' : ''}` : 'Parcours & repères'}
          </button>
          ${duelPartner ? `<button type="button" class="cand-hero-glass-pill cand-hero-duel-pill" data-open-duel="${esc(id)},${esc(duelPartner.id)}">⚔️ Comparer avec ${esc(candidateLastName(duelPartner))} →</button>` : ''}
        </div>
        <div class="cand-hero-meta-row">
          ${person.candidacy?.source ? `<a class="cand-hero-ext-link" href="${esc(person.candidacy.source.url)}" target="_blank" rel="noopener noreferrer">${esc(person.candidacy.source.label)} ↗</a>` : ''}
          ${affiliationUrl ? `<a class="cand-hero-ext-link" href="${esc(affiliationUrl)}" target="_blank" rel="noopener noreferrer">${esc(affiliationLinkLabel ?? 'Site officiel')} ↗</a>` : ''}
          ${socialIconsHtml ? `<div class="cand-hero-socials" aria-label="Réseaux sociaux officiels">${socialIconsHtml}</div>` : ''}
        </div>
      </div>
      <div class="cand-hero-right">
        <div class="cand-hero-photo-frame">
          ${profilePortrait(person, false, 'hero')}
          ${photoCreditBadge}
        </div>
      </div>
    </section>
    ${showSpecialAlert ? `<div class="cand-status-alert-wrap">${renderCandidacy(person.candidacy)}</div>` : ''}
    <div class="profile-workspace profile-workspace-full">
      <div class="profile-tabs" role="tablist" aria-label="Rubriques de la fiche candidat">
        ${profileTabs.map(([tab, label]) => `<button type="button" role="tab" id="profile-tab-${tab}" aria-controls="profilePanel" aria-selected="false" tabindex="-1" data-profile-tab="${tab}"><span>${label}</span>${tabCounts[tab] ? `<em class="profile-tab-count">${tabCounts[tab]}</em>` : ''}</button>`).join('')}
      </div>
      <section id="profilePanel" class="profile-career profile-panel" role="tabpanel" tabindex="0"></section>
    </div>`;
  showProfileTab(activeProfileTab);
}

function showProfileTab(tab, focus = false) {
  activeProfileTab = tab;
  const person = candidate(activeProfile);
  const profile = profilesData.profiles[activeProfile] ?? {};
  for (const button of $('#candidateProfile').querySelectorAll('[data-profile-tab]')) {
    const isSelected = button.dataset.profileTab === tab;
    button.setAttribute('aria-selected', String(isSelected));
    button.tabIndex = isSelected ? 0 : -1;
    if (isSelected && focus) button.focus();
  }
  const panel = $('#profilePanel');
  panel.setAttribute('aria-labelledby', 'profile-tab-' + tab);
  panel.innerHTML = profilePanels[tab](person, profile);
  if (tab === 'votes') wireVotes(person, profile);
}

function handleProfileTabKey(event) {
  const button = event.target.closest('[data-profile-tab]');
  if (!button || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const index = profileTabs.findIndex(([tab]) => tab === button.dataset.profileTab);
  let next = 0;
  if (event.key === 'End') next = profileTabs.length - 1;
  if (event.key === 'ArrowLeft') next = (index - 1 + profileTabs.length) % profileTabs.length;
  if (event.key === 'ArrowRight') next = (index + 1) % profileTabs.length;
  showProfileTab(profileTabs[next][0], true);
}

function renderProfileCareer(person, profile) {
  const { bio, timeline = [], careerPeriods } = profile;
  const hasBothOverview = Boolean(bio && careerPeriods);
  const overviewHtml = (bio || careerPeriods) ? `
    <div class="cand-career-overview${hasBothOverview ? ' has-two-cols' : ''}">
      ${bio ? `<div class="profile-biography"><p class="cand-bio-kicker">Repères biographiques</p><p>${esc(bio.text)}</p>${profileLink(bio.source.url, bio.source.label)}</div>` : ''}
      ${careerPeriods ? `<div class="cand-career-chart-card">${renderCareerChart(careerPeriods, profilesData.profilesChecked ?? core.profilesChecked)}</div>` : ''}
    </div>` : '';
  return `${overviewHtml}
    ${timeline.length ? `<h4>Étapes clés du parcours <span class="cand-section-count">${timeline.length}</span></h4>
    <ol class="profile-timeline">
      ${timeline.map(step => `<li>
        <div class="profile-period"><strong>${esc(step.period)}</strong><span>${esc(step.category)}</span></div>
        <h5>${esc(step.title)}</h5>
        ${step.detail ? `<p>${esc(step.detail)}</p>` : ''}
        ${profileLink(step.source.url, step.source.label)}
      </li>`).join('')}
    </ol>` : (!overviewHtml ? '<h4>Parcours professionnel et politique</h4><p>Aucun repère de parcours documenté dans cette fiche.</p>' : '')}`;
}

function renderProfileProposals(person, profile) {
  const proposals = core.proposals.filter(proposal => proposal.candidate === person.id);
  const { programmeNote, positions = [] } = profile;
  const coveredThemes = core.themes
    .map(([id, title]) => ({ id, title, items: proposals.filter(proposal => proposal.theme === id) }))
    .filter(t => t.items.length > 0);

  const themeFilterHtml = coveredThemes.length > 1 ? `
    <div class="cand-prop-filters" role="group" aria-label="Filtrer les propositions par thème">
      <button type="button" class="cand-theme-chip" data-cand-prop-theme="all" aria-pressed="true">Tous les thèmes <span>${proposals.length}</span></button>
      ${coveredThemes.map(t => `<button type="button" class="cand-theme-chip" data-cand-prop-theme="${esc(t.id)}" aria-pressed="false">${esc(t.title)} <span>${t.items.length}</span></button>`).join('')}
    </div>` : '';

  const sections = coveredThemes.map(({ id, title, items }) => `<section class="profile-topic" data-prop-theme="${esc(id)}">
      <h5>${esc(title)} <span>${items.length}</span></h5>
      <ul class="record-list cand-prop-grid">${items.map(proposal => {
        const source = core.sources[proposal.source];
        return `<li class="cand-prop-card">
          <h6>${esc(proposal.title)}</h6>
          ${proposal.detail ? `<p>${esc(proposal.detail)}</p>` : ''}
          <p class="profile-record-source">${esc(source.type)} · ${profileLink(source.url + (proposal.page ? '#page=' + proposal.page : ''), source.label)}</p>
        </li>`;
      }).join('')}</ul>
    </section>`).join('');

  return `<h4>Programme et propositions${proposals.length ? ` <span class="cand-section-count">${proposals.length}</span>` : ''}</h4>
    ${programmeNote ? `<p class="profile-programme-note">${esc(programmeNote)}</p>` : ''}
    ${themeFilterHtml}
    ${sections || '<p>Aucune mesure de campagne détaillée recensée dans le comparateur.</p>'}
    ${positions.length ? `<section class="profile-earlier">
      <h5>Orientations et repères de programme <span>${positions.length}</span></h5>
      <ul class="record-list cand-prop-grid">${positions.map(position => `<li class="cand-prop-card">
        <p class="aux-meta">${esc(position.context)}</p><h6>${esc(position.title)}</h6><p>${esc(position.detail)}</p>
        <p class="profile-record-source">${profileLink(position.source.url, position.source.label)}</p>
      </li>`).join('')}</ul>
    </section>` : ''}`;
}

function formatMandateDuration(start, end) {
  if (!start || !end) return '';
  const months = monthNumber(end) - monthNumber(start);
  if (!Number.isFinite(months) || months <= 0) return '';
  const years = Math.floor(months / 12);
  const rem = months % 12;
  if (years > 0 && rem >= 2) return `${years} an${years > 1 ? 's' : ''} ${rem} mois`;
  if (years > 0) return `${years} an${years > 1 ? 's' : ''}`;
  return `${months} mois`;
}

function getPastMandates(profile) {
  const fromPeriods = (profile?.careerPeriods ?? [])
    .filter(p => (p.type === 'mandate' || p.type === 'government') && p.end)
    .sort((a, b) => monthNumber(b.end) - monthNumber(a.end) || monthNumber(b.start) - monthNumber(a.start))
    .map(p => ({
      kind: p.type === 'government' ? 'Gouvernement' : 'Mandat électif',
      isGov: p.type === 'government',
      periodLabel: `${periodDate(p.start)} – ${periodDate(p.end)}`,
      duration: formatMandateDuration(p.start, p.end),
      title: p.title,
      detail: '',
      source: p.source
    }));
  if (fromPeriods.length) return fromPeriods;

  return (profile?.timeline ?? [])
    .filter(t => (t.category === 'Mandat' || t.category === 'Gouvernement') && /\d{4}\s*[–-]\s*(19\d\d|20[01]\d|202[0-5])\b/.test(t.period || ''))
    .map(t => ({
      kind: t.category === 'Gouvernement' ? 'Gouvernement' : 'Mandat électif',
      isGov: t.category === 'Gouvernement',
      periodLabel: t.period,
      duration: '',
      title: t.title,
      detail: t.detail || '',
      source: t.source
    }));
}

function indicativeMandateBenchmark(title) {
  const t = normalize(title || '');
  const govSource = {
    label: 'Décret n° 2012-983 (Légifrance)',
    url: 'https://www.legifrance.gouv.fr/loda/id/JORFTEXT000026311964'
  };
  if (t.includes('premier ministre')) {
    const amount = t.includes('secretaire')
      ? '~10 157 à 16 038 € bruts / mois'
      : (t.includes('ministre') && t.replace(/premier ministre/g, '').includes('ministre'))
        ? '~10 692 à 16 038 € bruts / mois'
        : '~16 038 € bruts / mois';
    return { amount, source: govSource };
  }
  if (t.includes('ministre')) {
    const amount = t.includes('secretaire')
      ? '~10 157 à 10 692 € bruts / mois'
      : '~10 692 € bruts / mois';
    return { amount, source: govSource };
  }
  if (t.includes('secretaire d')) {
    return { amount: '~10 157 € bruts / mois', source: govSource };
  }
  if (t.includes('depute europeen') || t.includes('deputee europeenne')) {
    return {
      amount: '11 255 € bruts / mois',
      source: {
        label: 'Parlement européen · Rémunération',
        url: 'https://www.europarl.europa.eu/meps/fr/about/meps'
      }
    };
  }
  if (/\bdeputee?\b/.test(t)) {
    return {
      amount: '7 637 € bruts / mois',
      source: {
        label: 'Assemblée nationale · Barème des députés',
        url: 'https://www.assemblee-nationale.fr/dyn/synthese/deputes-groupes-parlementaires/la-situation-materielle-du-depute'
      }
    };
  }
  if (/\bsenateu?r|\bsenatrice/.test(t)) {
    return {
      amount: '7 637 € bruts / mois',
      source: {
        label: 'Sénat · Indemnité parlementaire',
        url: 'https://www.senat.fr/connaitre-le-senat/role-et-fonctionnement/lindemnite-parlementaire.html'
      }
    };
  }
  return null;
}

function formatMonthsFr(totalMonths) {
  if (!Number.isFinite(totalMonths) || totalMonths <= 0) return '0 mois';
  const years = Math.floor(totalMonths / 12);
  const rem = totalMonths % 12;
  if (years > 0 && rem > 0) return `${years} an${years > 1 ? 's' : ''} ${rem} mois`;
  if (years > 0) return `${years} an${years > 1 ? 's' : ''}`;
  return `${totalMonths} mois`;
}

function mandateCareerTotals(profile) {
  const checked = profilesData?.profilesChecked ?? core?.profilesChecked ?? '2026-12-07';
  const lastMonth = monthNumber(checked);
  const allMonths = new Set();
  const govMonths = new Set();
  for (const p of (profile?.careerPeriods ?? [])) {
    if (p.type !== 'mandate' && p.type !== 'government') continue;
    const startM = monthNumber(p.start);
    const endM = p.end ? Math.min(monthNumber(p.end), lastMonth) : lastMonth;
    for (let m = startM; m < endM; m++) {
      allMonths.add(m);
      if (p.type === 'government') govMonths.add(m);
    }
  }
  return { totalMonths: allMonths.size, govMonths: govMonths.size, checked };
}

function renderMandatesSummaryBanner(current, past, profile) {
  const { totalMonths, govMonths, checked } = mandateCareerTotals(profile);
  const monthlyItems = current.filter(m => m.allowance && /mois/i.test(m.allowance.unit || ''));
  const hasMeetingOnly = !monthlyItems.length && current.some(m => m.allowance);

  let allowanceMain = '0 €';
  let allowanceSub = 'Aucun mandat électif en cours';
  if (current.length > 0) {
    if (monthlyItems.length > 0) {
      const sum = monthlyItems.reduce((acc, m) => acc + (Number(m.allowance.amount) || 0), 0);
      const allNet = monthlyItems.every(m => /net/i.test(m.allowance.unit || ''));
      const allBrut = monthlyItems.every(m => /brut/i.test(m.allowance.unit || ''));
      const unitLbl = allNet ? 'nets / mois' : allBrut ? 'bruts / mois' : '/ mois';
      allowanceMain = `${euros.format(sum)} ${unitLbl}`;
      allowanceSub = current.length > 1
        ? (monthlyItems.length < current.length
            ? `${monthlyItems.length}/${current.length} mandat${current.length > 1 ? 's' : ''} documenté${monthlyItems.length > 1 ? 's' : ''} · hors cumul`
            : 'Avant plafond légal de cumul · hors frais')
        : 'Barème officiel · hors frais de mandat';
    } else if (hasMeetingOnly) {
      allowanceMain = 'Par réunion';
      allowanceSub = 'Indemnité non mensuelle (voir détail ci-dessous)';
    } else {
      allowanceMain = 'Non documentée';
      allowanceSub = 'Indemnité locale selon strate / HATVP';
    }
  }

  const durationMain = totalMonths > 0 ? formatMonthsFr(totalMonths) : 'Aucun';
  const durationSub = totalMonths > 0
    ? (govMonths > 0
        ? `Dont ${formatMonthsFr(govMonths)} au gouvernement · sans double-comptage`
        : `Calculé mois par mois sans double-comptage (au ${fmt(checked)})`)
    : 'Aucune durée de mandat documentée';

  return `<div class="mandates-kpis" aria-label="Synthèse des mandats">
    <div class="vote-kpi">
      <span>Durée cumulée (mandats &amp; gouv.)</span>
      <strong>${esc(durationMain)}</strong>
      <small>${esc(durationSub)}</small>
    </div>
    <div class="vote-kpi">
      <span>Mandats &amp; fonctions recensés</span>
      <strong>${current.length + past.length}</strong>
      <small>${current.length} en cours · ${past.length} passé${past.length > 1 ? 's' : ''}</small>
    </div>
    <div class="vote-kpi">
      <span>Indemnité mensuelle en cours</span>
      <strong>${esc(allowanceMain)}</strong>
      <small>${esc(allowanceSub)}</small>
    </div>
  </div>`;
}

function renderProfileMandates(person, profile) {
  const current = profile.currentMandates ?? [];
  const past = getPastMandates(profile);
  const summaryBanner = renderMandatesSummaryBanner(current, past, profile);
  const currentBlock = `<section class="profile-module" aria-label="Mandats en cours">
    <h4>Mandats en cours${current.length ? ` <span class="cand-section-count">${current.length}</span>` : ''}</h4>
    ${current.length ? `<ul class="mandate-list">
      ${current.map(({ title, details, source, allowance }) => `
        <li>
          <div class="mandate-office">
            <h5>${esc(title)}</h5>
            <p>${esc(details)}</p>
            ${source ? profileLink(source.url, source.label) : ''}
          </div>
          <div class="mandate-allowance">
            ${allowance ? `<strong>${euros.format(allowance.amount)} ${esc(allowance.unit)}</strong>
              <p>${esc(allowance.context)}</p>
              ${allowance.source ? profileLink(allowance.source.url, allowance.source.label) : ''}` : '<p>Montant mensuel actuel non documenté.</p>'}
          </div>
        </li>`).join('')}
    </ul><p class="profile-note">Indemnités de fonction hors frais de mandat. Les montants sont affichés par mandat et peuvent être soumis à un plafond de cumul.</p>`
      : `<div class="mandate-empty-box"><p>${esc(person.name)} n’exerce aucun mandat électif en cours recensé à ce jour.</p></div>`}
  </section>`;

  const hasAnyBenchmark = past.some(item => Boolean(indicativeMandateBenchmark(item.title)));
  const pastBlock = past.length ? `<section class="past-mandates-section" aria-label="Anciens mandats et fonctions exercées">
    <h4>Anciens mandats et fonctions exercées <span class="cand-section-count">${past.length}</span></h4>
    <p class="aux-note">Frise chronologique des mandats électifs et fonctions gouvernementales terminés, du plus récent au plus ancien.</p>
    <ol class="past-mandates-timeline">
      ${past.map(item => {
        const bench = indicativeMandateBenchmark(item.title);
        return `<li class="past-mandate-card${item.isGov ? ' is-gov' : ''}">
          <div class="past-mandate-top">
            <span class="past-mandate-period">${esc(item.periodLabel)}</span>
            <span class="past-mandate-kind${item.isGov ? ' is-gov' : ''}">${esc(item.kind)}</span>
            ${item.duration ? `<span class="past-mandate-dur">${esc(item.duration)}</span>` : ''}
          </div>
          <h5>${esc(item.title)}</h5>
          ${item.detail ? `<p>${esc(item.detail)}</p>` : ''}
          ${bench ? `<div class="past-mandate-benchmark">
            <span class="past-mandate-bench-label">Repère barème actuel :</span>
            <strong>${esc(bench.amount)}</strong>
            <span class="past-mandate-bench-src">· ${profileLink(bench.source.url, bench.source.label)}</span>
          </div>` : ''}
          ${item.source ? `<p class="profile-record-source">${profileLink(item.source.url, item.source.label)}</p>` : ''}
        </li>`;
      }).join('')}
    </ol>
    ${hasAnyBenchmark ? '<p class="profile-note">Les montants « Repère barème actuel » sont fournis à titre indicatif sur la base des barèmes légaux en vigueur (hors frais de mandat) pour les fonctions nationales et européennes. Ils ne constituent pas la rémunération exacte perçue à l’époque (évolution des grilles, passage au franc/euro, plafonnement en cas de cumul de mandats).</p>' : ''}
  </section>` : (!current.length ? '<p class="profile-note">Aucun mandat électif ni fonction gouvernementale antérieure recensée pour cette candidature.</p>' : '');

  return `${summaryBanner}${currentBlock}${pastBlock}`;
}

function renderParrainagesCard(person, history) {
  const parr = history?.parrainages2027 ?? { officialCount: 0, target: 500, declaredPromises: null };
  const hasDeclared = Number.isFinite(parr.declaredPromises) && parr.declaredPromises > 0;
  const pct = hasDeclared ? Math.min(100, Math.round((parr.declaredPromises / (parr.target || 500)) * 100)) : 0;

  return `<section class="parrainages-box" aria-label="Parrainages présidentielle 2027">
    <div class="parrainages-head">
      <div>
        <h5>Parrainages 2027 (seuil : 500 signatures d’élus)</h5>
        <p class="aux-note">Collecte officielle ouverte début février 2027 (clôture le 12 mars 2027 à 18 h) · <strong>0 parrainage officiel validé</strong> par le Conseil constitutionnel à ce jour.</p>
      </div>
      <span class="support-badge support-badge-prev">${hasDeclared ? 'Promesses déclaratives' : 'Collecte non ouverte'}</span>
    </div>
    ${hasDeclared ? `
      <div class="parrainages-meter">
        <div class="parrainages-meter-top">
          <strong>${esc(parr.declaredLabel)}</strong>
          <span>${pct} % du seuil théorique de 500</span>
        </div>
        <div class="parrainages-track" aria-hidden="true">
          <span class="parrainages-fill" style="width:${pct}%"></span>
        </div>
        <p class="parrainages-note">${esc(parr.note)}</p>
        ${parr.source ? `<p class="profile-record-source">${profileLink(parr.source.url, parr.source.label)}</p>` : ''}
      </div>
    ` : `<p class="parrainages-note">Aucun compteur déclaratif chiffré publié par l’équipe de ${esc(person.name)} à ce stade. Le décompte officiel et nominatif du Conseil constitutionnel débutera en février 2027.</p>`}
    <p class="parrainages-cta"><button type="button" class="owner-jump-btn" data-view="election">Consulter le calendrier complet et les règles des parrainages →</button></p>
  </section>`;
}

function renderProfileElections(person, profile) {
  const history = profile.presidentialHistory ?? { runs: [] };
  const runs = [...(history.runs ?? [])].sort((a, b) => b.year - a.year);
  const attempts = [...(history.attempts ?? [])].sort((a, b) => b.year - a.year);
  const fmtInt = new Intl.NumberFormat('fr-FR');
  const fmtPct = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const parrBlock = renderParrainagesCard(person, history);

  if (!runs.length) {
    return `${parrBlock}
      <h4>Participations aux élections présidentielles précédentes</h4>
      <div class="election-first-box">
        <strong>Première candidature présidentielle officielle envisagée</strong>
        <p>${esc(person.name)} n’a encore jamais figuré parmi les candidats officiels au premier tour d’une élection présidentielle française (avant 2027).</p>
      </div>
      ${attempts.length ? `<section class="election-attempts">
        <h5>Tentatives précédentes (hors qualification au 1er tour)</h5>
        <ul class="record-list">${attempts.map(a => `<li>
          <p class="aux-meta">Présidentielle ${esc(a.year)} · Non qualifié(e) au 1er tour</p>
          <p>${esc(a.detail)}</p>
          ${profileLink(a.source.url, a.source.label)}
        </li>`).join('')}</ul>
      </section>` : ''}`;
  }

  const bestR1 = runs.reduce((best, r) => r.round1.percent > best.round1.percent ? r : best, runs[0]);
  const r2Runs = runs.filter(r => r.round2);
  const bestR2 = r2Runs.length ? r2Runs.reduce((best, r) => r.round2.percent > best.round2.percent ? r : best, r2Runs[0]) : null;
  const oldest = runs[runs.length - 1];
  const latest = runs[0];
  const delta = runs.length > 1 ? latest.round1.percent - oldest.round1.percent : null;

  return `${parrBlock}
    <h4>Participations aux élections présidentielles précédentes</h4>
    <div class="election-kpis">
      <div class="vote-kpi">
        <span>Candidatures officielles</span>
        <strong>${runs.length} fois</strong>
        <small>${runs.map(r => r.year).reverse().join(', ')}</small>
      </div>
      <div class="vote-kpi">
        <span>Meilleur score (1er tour)</span>
        <strong>${fmtPct.format(bestR1.round1.percent)} %</strong>
        <small>En ${bestR1.year} (${bestR1.round1.rank}${bestR1.round1.rank === 1 ? 'er' : 'e'} / ${bestR1.round1.candidates})</small>
      </div>
      <div class="vote-kpi">
        <span>Qualification au 2nd tour</span>
        <strong>${r2Runs.length ? `${r2Runs.length} fois` : 'Aucune'}</strong>
        <small>${bestR2 ? `Record : ${fmtPct.format(bestR2.round2.percent)} % (${bestR2.year})` : 'Éliminé(e) au 1er tour'}</small>
      </div>
      ${delta !== null ? `<div class="vote-kpi">
        <span>Évolution 1er tour</span>
        <strong class="${delta >= 0 ? 'pos-pour-text' : 'pos-contre-text'}">${delta >= 0 ? '+' : ''}${fmtPct.format(delta)} pt${Math.abs(delta) >= 2 ? 's' : ''}</strong>
        <small>De ${oldest.year} à ${latest.year}</small>
      </div>` : ''}
    </div>

    <ul class="election-list">
      ${runs.map(run => {
        const isFinalist = Boolean(run.round2);
        const r1Width = Math.max(2, Math.min(100, run.round1.percent));
        const r2Width = run.round2 ? Math.max(2, Math.min(100, run.round2.percent)) : 0;
        return `<li class="election-card${isFinalist ? ' election-card-finalist' : ''}">
          <div class="election-card-head">
            <div class="election-year-wrap">
              <span class="election-year">${esc(run.year)}</span>
              <div>
                <h5>Présidentielle ${esc(run.year)}</h5>
                <p class="election-party">${esc(run.label)}</p>
              </div>
            </div>
            <span class="support-badge ${isFinalist ? 'support-badge-current' : 'support-badge-cat'}">${esc(run.outcome)}</span>
          </div>

          <div class="election-round">
            <div class="election-round-top">
              <span class="election-round-label">1er tour</span>
              <strong class="election-score">${fmtPct.format(run.round1.percent)} %</strong>
              <span class="election-votes">${fmtInt.format(run.round1.votes)} voix · ${run.round1.rank}${run.round1.rank === 1 ? 'er' : 'e'} sur ${run.round1.candidates}</span>
            </div>
            <div class="election-bar-track" aria-hidden="true">
              <span class="election-bar-fill" style="width:${r1Width}%;background:${esc(person.color)}"></span>
            </div>
          </div>

          ${run.round2 ? `<div class="election-round election-round-two">
            <div class="election-round-top">
              <span class="election-round-label">2nd tour</span>
              <strong class="election-score">${fmtPct.format(run.round2.percent)} %</strong>
              <span class="election-votes">${fmtInt.format(run.round2.votes)} voix · ${esc(run.round2.result)}</span>
            </div>
            <div class="election-bar-track" aria-hidden="true">
              <span class="election-bar-fill" style="width:${r2Width}%;background:${esc(person.color)}"></span>
            </div>
          </div>` : ''}

          <p class="profile-record-source">
            ${profileLink(run.source.url, run.source.label)}
            ${run.sourceRound2 ? ` · ${profileLink(run.sourceRound2.url, run.sourceRound2.label)}` : ''}
          </p>
        </li>`;
      }).join('')}
    </ul>

    ${attempts.length ? `<section class="election-attempts">
      <h5>Autre tentative (hors qualification au 1er tour)</h5>
      <ul class="record-list">${attempts.map(a => `<li>
        <p class="aux-meta">Présidentielle ${esc(a.year)} · Non qualifié(e) au 1er tour</p>
        <p>${esc(a.detail)}</p>
        ${profileLink(a.source.url, a.source.label)}
      </li>`).join('')}</ul>
    </section>` : ''}
    <p class="profile-note">Scores exprimés en pourcentage des suffrages exprimés, issus des résultats officiels proclamés par le Conseil constitutionnel et le ministère de l’Intérieur.</p>`;
}

function renderProfileBudget(person, profile) {
  const budget = profile.budget ?? [];
  return `<h4>Budget et mesures chiffrées${budget.length ? ` <span class="cand-section-count">${budget.length}</span>` : ''}</h4>
    ${budget.length ? `<p class="aux-note">Les montants correspondent aux périodes et périmètres indiqués par les sources.</p>
    <ul class="record-list cand-budget-grid">${budget.map(b => `<li class="cand-budget-card"><p class="aux-meta">${esc(b.kind)} · ${esc(b.period)}</p><h5>${esc(b.amount)}</h5><p>${esc(b.detail)}</p><p class="profile-record-source">${profileLink(b.source.url, b.source.label)}</p></li>`).join('')}</ul>` : '<p>Aucun chiffrage budgétaire documenté dans cette fiche.</p>'}`;
}

function renderProfileJustice(person, profile) {
  const justice = profile.justice ?? { checked: '2026-11-27', items: [] };
  const items = justice.items ?? [];
  const checkedStr = justice.checked ? fmt(justice.checked) : '27/11/2026';

  const statusTone = {
    condamnation_definitive: 'definitive',
    condamnation_recours: 'appeal',
    enquete: 'inquiry',
    classe: 'cleared'
  };

  const counts = {
    definitive: items.filter(i => i.status === 'condamnation_definitive').length,
    appeal: items.filter(i => i.status === 'condamnation_recours').length,
    inquiry: items.filter(i => i.status === 'enquete').length,
    cleared: items.filter(i => i.status === 'classe').length
  };

  const disclaimer = `<p class="justice-disclaimer"><strong>Présomption d’innocence :</strong> toute personne visée par une enquête, placée sous statut de témoin assisté, mise en examen ou ayant formé un appel ou un pourvoi en cassation demeure présumée innocente jusqu’à décision définitive. Relevé documentaire au ${esc(checkedStr)}.</p>`;

  if (!items.length) {
    return `<h4>Justice : condamnations et procédures</h4>
      ${disclaimer}
      <div class="justice-clean-box">
        <strong>Aucune condamnation ni enquête pénale personnelle recensée</strong>
        <p>À la date du ${esc(checkedStr)}, aucune condamnation pénale définitive ni enquête judiciaire personnelle notable n’est recensée dans les sources publiques pour ${esc(person.name)}.</p>
      </div>`;
  }

  return `<h4>Justice : condamnations et procédures</h4>
    ${disclaimer}
    <div class="justice-summary-chips">
      ${counts.definitive ? `<span class="justice-badge justice-badge-definitive">${counts.definitive} condamnation${counts.definitive > 1 ? 's' : ''} définitive${counts.definitive > 1 ? 's' : ''}</span>` : ''}
      ${counts.appeal ? `<span class="justice-badge justice-badge-appeal">${counts.appeal} décision${counts.appeal > 1 ? 's' : ''} non définitive${counts.appeal > 1 ? 's' : ''} / recours</span>` : ''}
      ${counts.inquiry ? `<span class="justice-badge justice-badge-inquiry">${counts.inquiry} enquête${counts.inquiry > 1 ? 's' : ''} / procédure${counts.inquiry > 1 ? 's' : ''} en cours</span>` : ''}
      ${counts.cleared ? `<span class="justice-badge justice-badge-cleared">${counts.cleared} relaxe / non-lieu / clôture</span>` : ''}
    </div>
    <ul class="justice-list">
      ${items.map(item => {
        const tone = statusTone[item.status] ?? 'inquiry';
        return `<li class="justice-card justice-card-${tone}">
          <div class="justice-card-head">
            <span class="justice-badge justice-badge-${tone}">${esc(item.statusLabel)}</span>
            <span class="justice-date">${esc(item.date)}${item.court ? ' · ' + esc(item.court) : ''}</span>
          </div>
          <h5>${esc(item.title)}</h5>
          <p>${esc(item.summary)}</p>
          <p class="profile-record-source">${profileLink(item.source.url, item.source.label)}</p>
        </li>`;
      }).join('')}
    </ul>`;
}

function supportStatusTone(status = '') {
  const s = normalize(status);
  if (s.includes('2022') || s.includes('precedente') || s.includes('historique') || s.includes('proximite') || s.includes('relais')) {
    return 'prev';
  }
  return 'current';
}

function renderProfileSupports(person, profile) {
  const supports = profile.supports ?? [];
  const rallied = (core?.candidates ?? []).filter(c => c.candidacy?.status === 'withdrawn' && c.candidacy?.endorsed === person.id);
  const totalCount = supports.length + rallied.length;

  const ralliedBlock = rallied.length ? `<section class="rallied-candidates-box" aria-label="Anciens candidats ralliés">
    <div class="rallied-candidates-head">
      <h5>Anciens candidats ayant appelé à voter pour ${esc(person.name)}</h5>
      <span class="supports-total-badge">${rallied.length}</span>
    </div>
    <ul class="record-list rallied-candidates-list">${rallied.map(rc => {
      const cInfo = rc.candidacy || {};
      const motif = cInfo.reason || cInfo.note || 'Candidature retirée avec appel au ralliement.';
      return `<li class="rallied-candidate-card">
        <div class="rallied-candidate-top">
          <div class="rallied-candidate-id">
            ${profilePortrait(rc, true)}
            <div>
              <strong>${esc(rc.name)}</strong>
              <small>${esc(rc.party)}</small>
            </div>
          </div>
          <span class="support-badge support-badge-rallied">Ancien candidat · Rallié${cInfo.date ? ` le ${fmt(cInfo.date)}` : ''}</span>
        </div>
        <p>${esc(motif)}</p>
        <div class="rallied-candidate-foot">
          ${cInfo.source ? profileLink(cInfo.source.url, cInfo.source.label) : '<span></span>'}
          <button type="button" class="owner-jump-btn" data-jump-profile="${esc(rc.id)}">Voir sa fiche →</button>
        </div>
      </li>`;
    }).join('')}</ul>
  </section>` : '';

  if (!totalCount) {
    return '<h4>Soutiens et entourage</h4><p>Aucun soutien documenté dans cette fiche pour le moment.</p>';
  }
  const catCounts = new Map();
  for (const s of supports) {
    const c = s.category || 'Autre';
    catCounts.set(c, (catCounts.get(c) || 0) + 1);
  }
  const categories = [...catCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'));
  const hasPrevious = supports.some(s => supportStatusTone(s.status) === 'prev');

  return `<h4>Soutiens et entourage <span class="supports-total-badge">${totalCount}</span></h4>
    ${ralliedBlock}
    ${supports.length ? `
    ${hasPrevious ? '<p class="aux-note">Les soutiens déclarés pour 2027 sont distingués des signataires de campagnes précédentes (2022) ou des proximités publiques ponctuelles. Chaque entrée renvoie à sa source.</p>' : '<p class="aux-note">Soutiens publics, alliances et équipes de campagne sourcés.</p>'}
    ${categories.length > 1 ? `<div class="supports-toolbar">
      <div class="support-chips" role="group" aria-label="Filtrer les soutiens par catégorie">
        <button type="button" class="news-chip" data-support-cat="all" aria-pressed="true">Tous (${supports.length})</button>
        ${categories.map(([cat, count]) => `<button type="button" class="news-chip" data-support-cat="${esc(cat)}" aria-pressed="false">${esc(cat)} (${count})</button>`).join('')}
      </div>
      <p class="supports-count" data-support-count aria-live="polite">${supports.length} soutien${supports.length > 1 ? 's' : ''} affiché${supports.length > 1 ? 's' : ''}</p>
    </div>` : ''}
    <ul class="record-list supports-list">${supports.map(s => {
      const cat = s.category || 'Autre';
      const tone = supportStatusTone(s.status);
      return `<li data-support-item-cat="${esc(cat)}">
        <div class="support-head">
          <h5>${esc(s.name)}</h5>
          <div class="support-badges">
            <span class="support-badge support-badge-cat">${esc(cat)}</span>
            <span class="support-badge support-badge-${tone}">${esc(s.status)}</span>
          </div>
        </div>
        <p>${esc(s.summary)}</p>
        ${profileLink(s.source.url, s.source.label)}
      </li>`;
    }).join('')}</ul>` : ''}`;
}

function renderProfileVotes(person, profile) {
  const { voteLinks = [], coherence = [], hasAssemblyVotes, voteNote } = profile;
  const auxiliaryVotes = profilesData.otherVotes[person.id] ?? [];
  const hasScrutins = Boolean(hasAssemblyVotes || auxiliaryVotes.length);
  return `<h4>Votes parlementaires et programme</h4>
    ${voteNote ? `<p class="votes-note">${esc(voteNote)}</p>` : ''}
    ${hasScrutins ? `
      <div id="votesDashboard" class="votes-dashboard">
        <p class="aux-note">Chargement des statistiques et graphiques de scrutins…</p>
      </div>
      <details id="candidateVotes" class="votes-detail-box">
        <summary>Consulter le détail des scrutins nominatifs <span data-vote-summary-count></span></summary>
        <p class="aux-note">Cliquez sur un graphique ci-dessus ou utilisez les filtres ci-dessous pour explorer chaque scrutin.</p>
        <div class="aux-filters votes-filters">
          <label>Rechercher un scrutin<input type="search" data-vote-query placeholder="Ex. retraites, budget, Ukraine"></label>
          <label>Position<select data-vote-position><option value="">Toutes</option><option>Pour</option><option>Contre</option><option>Abstention</option><option>Non-votant</option></select></label>
          <label>Année<select data-vote-year><option value="">Toutes</option></select></label>
          <label>Thème<select data-vote-theme><option value="">Tous les thèmes</option></select></label>
          <button type="button" class="news-reset votes-reset" data-vote-reset hidden>Réinitialiser</button>
        </div>
        <p data-vote-status class="votes-status" role="status"></p>
        <ul class="record-list votes-record-list" data-vote-records></ul>
        <button class="secondary" type="button" data-vote-more hidden>Voir plus de scrutins</button>
      </details>` : '<p class="aux-note">Aucun scrutin nominatif intégré pour cette fiche.</p>'}
    ${hasScrutins || coherence.length ? `<details class="coherence"><summary>Concordance avec le programme${coherence.length ? ` (${Math.round(100 * coherence.filter(c => c.aligned).length / coherence.length)} %)` : ''}</summary>
    <p class="aux-note">Le taux correspond à la part des votes concordants parmi les rapprochements documentés. Les votes comparables sont affichés ci-dessous.</p>${renderCoherence(coherence)}</details>` : ''}
    ${voteLinks.length ? `<div class="votes-archive-links"><h5>Archives parlementaires officielles</h5><ul class="source-links">${voteLinks.map(s => `<li>${profileLink(s.url, s.label)}</li>`).join('')}</ul></div>` : ''}`;
}

function applyCandidateNewsFilters(panel) {
  if (!panel) return;
  const activeType = panel.querySelector('[data-cand-news-type][aria-pressed="true"]')?.dataset.candNewsType || 'all';
  const q = normalize(panel.querySelector('[data-cand-news-search]')?.value.trim() || '');
  const mediaFilter = panel.querySelector('[data-cand-news-media]')?.value || 'all';
  const sortOrder = panel.querySelector('[data-cand-news-sort]')?.value || 'desc';

  const articlesGrid = panel.querySelector('[data-cand-news-articles]');
  const checksBlock = panel.querySelector('[data-cand-news-checks]');
  const items = articlesGrid ? [...articlesGrid.querySelectorAll('[data-cand-news-item]')] : [];

  if (articlesGrid && items.length > 1) {
    items.sort((a, b) => {
      const da = a.dataset.newsDate || '';
      const db = b.dataset.newsDate || '';
      return sortOrder === 'asc' ? da.localeCompare(db) : db.localeCompare(da);
    });
    for (const el of items) articlesGrid.appendChild(el);
  }

  let shownArticles = 0;
  for (const el of items) {
    const matchType =
      activeType === 'all' ||
      (activeType === 'broadcast' && el.dataset.isBroadcast === '1') ||
      (activeType === 'press' && el.dataset.isPress === '1') ||
      (activeType === 'video' && el.dataset.isYt === '1');
    const matchMedia = mediaFilter === 'all' || el.dataset.newsMedia === mediaFilter;
    const matchQ = !q || (el.dataset.newsSearch || '').includes(q);
    const visible = activeType !== 'checks' && matchType && matchMedia && matchQ;
    el.hidden = !visible;
    if (visible) shownArticles++;
  }

  let shownChecks = 0;
  if (checksBlock) {
    const checkItems = [...checksBlock.querySelectorAll('[data-cand-check-item]')];
    const allowChecks = (activeType === 'all' || activeType === 'checks') && mediaFilter === 'all';
    for (const el of checkItems) {
      const matchQ = !q || (el.dataset.newsSearch || '').includes(q);
      const visible = allowChecks && matchQ;
      el.hidden = !visible;
      if (visible) shownChecks++;
    }
    checksBlock.hidden = shownChecks === 0;
  }

  const totalShown = shownArticles + shownChecks;
  const emptyEl = panel.querySelector('[data-cand-news-empty]');
  if (emptyEl) emptyEl.hidden = totalShown > 0;

  const countEl = panel.querySelector('[data-cand-news-count]');
  if (countEl) {
    if (activeType === 'checks') {
      countEl.textContent = `${shownChecks} vérification${shownChecks > 1 ? 's' : ''} affichée${shownChecks > 1 ? 's' : ''}`;
    } else {
      const parts = [`${shownArticles} publication${shownArticles > 1 ? 's' : ''}`];
      if (shownChecks) parts.push(`${shownChecks} vérification${shownChecks > 1 ? 's' : ''}`);
      countEl.textContent = parts.join(' · ');
    }
  }

  const resetBtn = panel.querySelector('[data-cand-news-reset]');
  if (resetBtn) {
    resetBtn.hidden = activeType === 'all' && !q && mediaFilter === 'all' && sortOrder === 'desc';
  }
}

function renderProfileNews(person) {
  if (!newsData || !mediaData) {
    ensureNewsLoaded().then(() => {
      if (activeProfile === person.id && activeProfileTab === 'actualites') {
        showProfileTab('actualites');
      }
    });
    return '<h4>Articles, interviews et vérifications</h4><p class="aux-note">Chargement du suivi médias…</p>';
  }
  const articles = [...newsData.articles.filter(article => article.people.includes(person.id))]
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const checks = newsData.factChecks.filter(check => check.people.includes(person.id));
  const channelIds = new Set(mediaData.channels.map(c => c.id));
  const paperIds = new Set(mediaData.newspapers.map(p => p.id));
  const broadcastCount = articles.filter(a => channelIds.has(a.media)).length;
  const pressCount = articles.filter(a => paperIds.has(a.media)).length;
  const ytCount = articles.filter(a => articleYouTubeUrl(a)).length;
  const totalCount = articles.length + checks.length;

  const mediaOptions = [...new Map(
    articles.map(a => [a.media, mediaInfo(a.media).name])
  ).entries()].sort((a, b) => a[1].localeCompare(b[1], 'fr'));

  const toolbarHtml = totalCount > 0 ? `
    <div class="cand-news-toolbar">
      <div class="cand-news-chips" role="group" aria-label="Filtrer par format">
        <button type="button" class="cand-theme-chip" data-cand-news-type="all" aria-pressed="true">Tout <span>${totalCount}</span></button>
        ${broadcastCount ? `<button type="button" class="cand-theme-chip" data-cand-news-type="broadcast" aria-pressed="false">TV / Radio / Web <span>${broadcastCount}</span></button>` : ''}
        ${pressCount ? `<button type="button" class="cand-theme-chip" data-cand-news-type="press" aria-pressed="false">Presse <span>${pressCount}</span></button>` : ''}
        ${ytCount ? `<button type="button" class="cand-theme-chip" data-cand-news-type="video" aria-pressed="false">Vidéos YouTube <span>${ytCount}</span></button>` : ''}
        ${checks.length ? `<button type="button" class="cand-theme-chip" data-cand-news-type="checks" aria-pressed="false">Vérifications <span>${checks.length}</span></button>` : ''}
      </div>
      <div class="cand-news-controls">
        <input type="search" class="cand-news-input" data-cand-news-search placeholder="Rechercher un titre, un média, un sujet…" aria-label="Filtrer les actualités du candidat">
        ${mediaOptions.length > 1 ? `<select class="cand-news-select" data-cand-news-media aria-label="Filtrer par média">
          <option value="all">Tous les médias (${mediaOptions.length})</option>
          ${mediaOptions.map(([mId, mName]) => `<option value="${esc(mId)}">${esc(mName)}</option>`).join('')}
        </select>` : ''}
        ${articles.length > 1 ? `<select class="cand-news-select" data-cand-news-sort aria-label="Trier par date">
          <option value="desc">Plus récents d’abord</option>
          <option value="asc">Plus anciens d’abord</option>
        </select>` : ''}
      </div>
      <div class="cand-news-status-row">
        <p class="cand-news-count" data-cand-news-count aria-live="polite">${articles.length} publication${articles.length > 1 ? 's' : ''}${checks.length ? ` · ${checks.length} vérification${checks.length > 1 ? 's' : ''}` : ''}</p>
        <button type="button" class="cand-news-reset" data-cand-news-reset hidden>Réinitialiser les filtres</button>
      </div>
    </div>` : '';

  const articlesHtml = articles.length ? `<div class="profile-news-grid" data-cand-news-articles>${articles.map(article => {
    const media = mediaInfo(article.media);
    const show = article.show ? showById.get(article.show) : null;
    const isB = channelIds.has(article.media) ? '1' : '0';
    const isP = paperIds.has(article.media) ? '1' : '0';
    const isY = articleYouTubeUrl(article) ? '1' : '0';
    const haystack = normalize([article.title, article.summary, media.name, show?.name, article.format].filter(Boolean).join(' '));
    return `<div class="cand-news-item" data-cand-news-item data-is-broadcast="${isB}" data-is-press="${isP}" data-is-yt="${isY}" data-news-media="${esc(article.media)}" data-news-date="${esc(article.date || '')}" data-news-search="${esc(haystack)}">${renderNewsArticle(article)}</div>`;
  }).join('')}</div>` : '<p class="aux-note">Aucune interview ou publication recensée pour cette candidature.</p>';

  const checksHtml = checks.length ? `<section class="news-block cand-news-checks" data-cand-news-checks>
    <h5>Déclarations vérifiées <span class="cand-section-count">${checks.length}</span></h5>
    <div class="profile-news-grid">${checks.map(check => {
      const haystack = normalize([check.title, check.statement, check.check, check.verdict, check.speaker].filter(Boolean).join(' '));
      return `<div class="cand-news-item" data-cand-check-item data-news-search="${esc(haystack)}">${renderNewsCheck(check)}</div>`;
    }).join('')}</div>
  </section>` : '';

  return `<h4>Interviews, passages médias et presse${totalCount ? ` <span class="cand-section-count">${totalCount}</span>` : ''}</h4>
    ${toolbarHtml}
    ${articlesHtml}
    ${checksHtml}
    <p class="cand-news-empty aux-note" data-cand-news-empty hidden>Aucun résultat ne correspond à ces filtres.</p>
    <div class="profile-news-actions">
      <button type="button" class="secondary profile-news-link" data-news-person="${esc(person.id)}" data-news-open-tab="channels">Voir ses passages TV / Radio / YouTube →</button>
      <button type="button" class="secondary profile-news-link" data-news-person="${esc(person.id)}" data-news-open-tab="press">Voir sa couverture presse (Top 20) →</button>
    </div>`;
}

const profilePanels = {
  parcours: renderProfileCareer,
  propositions: renderProfileProposals,
  mandats: renderProfileMandates,
  elections: renderProfileElections,
  justice: renderProfileJustice,
  budget: renderProfileBudget,
  soutiens: renderProfileSupports,
  votes: renderProfileVotes,
  actualites: renderProfileNews
};

/* ===========================
   LAZY LOAD: QUIZ (QUESTIONNAIRES)
   =========================== */
const quizScale = ['Tout à fait en désaccord', 'Plutôt en désaccord', 'Neutre ou sans opinion', 'Plutôt d’accord', 'Tout à fait d’accord'];
const quizChoiceMeta = [
  { val: 2, key: '1', label: 'Tout à fait d’accord', tone: 'strong-yes' },
  { val: 1, key: '2', label: 'Plutôt d’accord', tone: 'yes' },
  { val: 0, key: '3', label: 'Neutre ou sans opinion', tone: 'neutral' },
  { val: -1, key: '4', label: 'Plutôt en désaccord', tone: 'no' },
  { val: -2, key: '5', label: 'Tout à fait en désaccord', tone: 'strong-no' }
];
let quizRun;
let quizKeyTimer = null;
let quizIncludeWithdrawn = false;
const QUIZ_STORAGE_KEY = 'nousvotons-quiz-v2';

function quizPoolForMode(mode) {
  const limit = Number(mode) || 20;
  return (quizData?.quiz?.questions || []).filter(q => (q.tier ?? 100) <= limit);
}

function loadSavedQuizState() {
  try {
    const raw = JSON.parse(localStorage.getItem(QUIZ_STORAGE_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function saveCurrentQuizRun() {
  if (!quizRun) return;
  const store = loadSavedQuizState();
  const isDone = quizRun.index >= quizRun.questions.length;
  store[quizRun.mode] = {
    mode: quizRun.mode,
    order: quizRun.questions.map(q => q.id),
    index: quizRun.index,
    answers: Object.fromEntries(quizRun.answers.entries()),
    updatedAt: new Date().toISOString(),
    completed: isDone
  };
  try { localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(store)); } catch {}
}

function restoreQuizRun(mode) {
  const savedMode = loadSavedQuizState()[mode];
  if (!savedMode || !Array.isArray(savedMode.order) || !savedMode.order.length) return null;
  const pool = quizPoolForMode(mode);
  const byId = new Map(pool.map(q => [q.id, q]));
  const questions = savedMode.order.map(id => byId.get(id)).filter(Boolean);
  if (questions.length !== pool.length) return null;
  const answers = new Map();
  for (const [k, v] of Object.entries(savedMode.answers || {})) {
    answers.set(k, v === null ? null : Number(v));
  }
  const index = Math.max(0, Math.min(Number(savedMode.index) || 0, questions.length));
  return { mode, questions, index, answers };
}

function clearQuizKeyTimer() {
  if (quizKeyTimer) {
    clearTimeout(quizKeyTimer);
    quizKeyTimer = null;
  }
}

function startFreshQuiz(mode) {
  clearQuizKeyTimer();
  const questions = quizPoolForMode(mode);
  const shuffled = [...questions];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  quizRun = { mode, questions: shuffled, index: 0, answers: new Map() };
  saveCurrentQuizRun();
}

function ensureQuizLoaded() {
  if (quizReady) return Promise.resolve();
  $('#quizContent').innerHTML = '<div class="empty">Chargement des questionnaires…</div>';
  return loadDataset('quiz').then(d => {
    quizData = d;
    if (!quizReady) {
      quizReady = true;
      setupQuiz();
    }
  }).catch(() => {
    $('#quizContent').innerHTML = '<div class="empty">Les questionnaires n’ont pas pu être chargés. Rechargez la page.</div>';
  });
}

function setupQuiz() {
  renderQuiz();
  $('#quizContent').addEventListener('error', hideFailedPortrait, true);
  $('#quizContent').addEventListener('change', event => {
    const toggleW = event.target.closest('[data-quiz-toggle-withdrawn]');
    if (toggleW) {
      quizIncludeWithdrawn = Boolean(toggleW.checked);
      renderQuiz(false);
    }
  });
  $('#quizContent').addEventListener('click', event => {
    const profileJump = event.target.closest('[data-quiz-open-profile]');
    if (profileJump) {
      clearQuizKeyTimer();
      openCandidate(profileJump.dataset.quizOpenProfile);
      return;
    }
    const propJump = event.target.closest('[data-quiz-open-proposals]');
    if (propJump) {
      clearQuizKeyTimer();
      const cid = propJump.dataset.quizOpenProposals;
      selected.clear();
      selected.add(cid);
      proposalMode = 'cards';
      proposalModeManual = false;
      changeView('explore');
      $('#workspace').scrollIntoView({ block: 'start' });
      return;
    }

    if (event.target.closest('[data-quiz-copy-podium]')) {
      const top = lastQuizTop3 || [];
      if (!top.length) return;
      const lines = [
        `Mon podium — Nous Votons · Présidentielle 2027 (parcours ${quizRun?.mode || '20'} questions) :`,
        ...top.map((item, i) => `${i + 1}. ${item.person.name} (${item.person.party}) — ${Math.round(item.score)} %`),
        '',
        'Faites le test (100 % anonyme) : https://nousvotons.fr/?tab=quiz'
      ];
      copyText(lines.join('\n'), 'Podium copié dans le presse-papiers !');
      return;
    }

    if (event.target.closest('[data-quiz-download-podium]')) {
      downloadQuizPodiumPng(lastQuizTop3 || [], quizRun?.mode || '20');
      return;
    }

    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.resume) {
      clearQuizKeyTimer();
      quizRun = restoreQuizRun(button.dataset.resume);
      if (!quizRun) startFreshQuiz(button.dataset.resume);
    } else if (button.dataset.start) {
      startFreshQuiz(button.dataset.start);
    } else if (button.dataset.answer !== undefined) {
      clearQuizKeyTimer();
      quizRun.answers.set(quizRun.questions[quizRun.index].id, button.dataset.answer === 'skip' ? null : Number(button.dataset.answer));
      quizRun.index++;
      saveCurrentQuizRun();
    } else if ('back' in button.dataset) {
      clearQuizKeyTimer();
      quizRun.index = Math.max(0, quizRun.index - 1);
      saveCurrentQuizRun();
    } else if ('restart' in button.dataset) {
      clearQuizKeyTimer();
      quizRun = undefined;
    } else return;
    renderQuiz(true);
  });

  document.addEventListener('keydown', event => {
    if (view !== 'quiz' || !quizRun) return;
    if (!$('#welcomeModal')?.hidden || !$('#candidateSettingsModal')?.hidden || !$('#globalSearchModal')?.hidden) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
    const question = quizRun.questions[quizRun.index];
    if (!question) return;
    const hit = quizChoiceMeta.find(c => c.key === event.key);
    if (hit) {
      event.preventDefault();
      clearQuizKeyTimer();
      quizRun.answers.set(question.id, hit.val);
      saveCurrentQuizRun();

      const buttons = $('#quizContent').querySelectorAll('.quiz-choice-btn');
      for (const b of buttons) {
        const isHit = Number(b.dataset.answer) === hit.val;
        b.setAttribute('aria-pressed', String(isHit));
        b.classList.remove('is-key-confirm');
        if (isHit) {
          void b.offsetWidth;
          b.classList.add('is-key-confirm');
        }
      }

      const targetIndex = quizRun.index;
      const targetMode = quizRun.mode;
      quizKeyTimer = setTimeout(() => {
        quizKeyTimer = null;
        if (!quizRun || quizRun.mode !== targetMode || quizRun.index !== targetIndex) return;
        quizRun.index++;
        saveCurrentQuizRun();
        renderQuiz(true);
      }, 900);
    }
  });
}

function scoreQuiz(person, answers) {
  const positions = quizData.quiz.positions?.[person.id] ?? {};
  const comparable = [...answers].filter(([id, answer]) => Number.isInteger(answer) && Number.isInteger(positions[id]));
  const score = comparable.length
    ? comparable.reduce((sum, [id, answer]) => sum + 1 - Math.abs(answer - positions[id]) / 4, 0) * 100 / comparable.length
    : null;
  return { person, comparable, score, positions };
}

function quizMatchBadge(diff) {
  if (diff === 0) return '<span class="quiz-diff quiz-diff-same">Accord</span>';
  if (diff === 1) return '<span class="quiz-diff quiz-diff-close">Proche</span>';
  if (diff === 2) return '<span class="quiz-diff quiz-diff-mid">Nuancé</span>';
  return '<span class="quiz-diff quiz-diff-far">Écart</span>';
}

function quizResultRow({ person, comparable, score, positions }, idx) {
  const ev = quizData.quiz.evidence?.[person.id];
  const rounded = score === null ? null : Math.round(score);
  const pctWidth = rounded === null ? 0 : Math.max(3, rounded);
  const isNeutralCol = person.color === '#46675e';
  return `<li class="quiz-rank-card${idx === 0 ? ' is-top' : ''}${candStatusClass(person)}">
    <div class="quiz-rank-main">
      <span class="quiz-rank-num">#${idx + 1}</span>
      ${profilePortrait(person, true)}
      <div class="quiz-rank-info">
        <h4>${esc(person.name)}${statusChipHtml(person)}</h4>
        <p class="quiz-rank-party">${esc(person.party)} · <span>${comparable.length} réponse${comparable.length === 1 ? '' : 's'} comparable${comparable.length === 1 ? '' : 's'}</span></p>
        <div class="quiz-rank-track" aria-hidden="true">
          <span class="quiz-rank-fill${isNeutralCol ? ' is-mustard-fill' : ''}" style="width:${pctWidth}%;background:${esc(isNeutralCol ? '#d4a017' : person.color)}"></span>
        </div>
      </div>
      <div class="quiz-rank-right">
        <strong class="quiz-rank-score">${rounded === null ? '—' : rounded + ' %'}</strong>
        <div class="quiz-rank-links">
          <button type="button" class="poll-profile-link" data-quiz-open-profile="${esc(person.id)}">Fiche →</button>
          <button type="button" class="owner-jump-btn" data-quiz-open-proposals="${esc(person.id)}">Propositions</button>
        </div>
      </div>
    </div>
    <div class="quiz-rank-foot">
      ${comparable.length ? `<details class="quiz-detail-box">
        <summary>Comparer le détail des ${comparable.length} réponses</summary>
        <ul class="quiz-compare-list">${comparable.map(([id, answer]) => {
          const question = quizData.quiz.questions.find(q => q.id === id);
          const diff = Math.abs(answer - positions[id]);
          return `<li>
            <div class="quiz-compare-q"><strong>${esc(question?.text || id)}</strong>${quizMatchBadge(diff)}</div>
            <p class="quiz-compare-ans"><span>Vous : <em>${quizScale[answer + 2]}</em></span> · <span>Candidat : <em>${quizScale[positions[id] + 2]}</em></span></p>
          </li>`;
        }).join('')}</ul>
      </details>` : ''}
      ${ev?.url ? `<span class="quiz-rank-src">${profileLink(ev.url, ev.label || 'Programme officiel')}</span>` : ''}
    </div>
  </li>`;
}

function renderQuizFormatCard(mode, meta) {
  const restored = restoreQuizRun(mode);
  const total = quizPoolForMode(mode).length;
  let savedBanner = '';
  let actionsHtml = `<button type="button" class="aux-primary quiz-start-btn" data-start="${mode}">${esc(meta.startLabel)}</button>`;

  if (restored) {
    const answeredCount = [...restored.answers.values()].filter(Number.isInteger).length;
    const isCompleted = restored.index >= restored.questions.length;
    if (isCompleted && answeredCount > 0) {
      const top = visibleCandidates()
        .filter(p => !isWithdrawn(p))
        .map(person => scoreQuiz(person, restored.answers, mode))
        .filter(item => item.score !== null)
        .sort((a, b) => b.score - a.score || b.comparable.length - a.comparable.length)[0];
      savedBanner = `<div class="quiz-saved-banner quiz-saved-done">
        <strong>✓ Terminé (${answeredCount}/${total} réponses)</strong>
        ${top ? `<span>En tête : ${esc(top.person.name)} (${Math.round(top.score)} %)</span>` : ''}
      </div>`;
      actionsHtml = `<div class="quiz-format-actions">
        <button type="button" class="aux-primary quiz-start-btn" data-resume="${mode}">Voir mes résultats →</button>
        <button type="button" class="secondary quiz-restart-btn" data-start="${mode}">Recommencer</button>
      </div>`;
    } else if (restored.index > 0 || answeredCount > 0) {
      savedBanner = `<div class="quiz-saved-banner quiz-saved-progress">
        <strong>⏸ En cours · Question ${Math.min(restored.index + 1, total)}/${total}</strong>
        <span>${answeredCount} réponse${answeredCount > 1 ? 's' : ''} enregistrée${answeredCount > 1 ? 's' : ''}</span>
      </div>`;
      actionsHtml = `<div class="quiz-format-actions">
        <button type="button" class="aux-primary quiz-start-btn" data-resume="${mode}">Reprendre le questionnaire →</button>
        <button type="button" class="secondary quiz-restart-btn" data-start="${mode}">Recommencer</button>
      </div>`;
    }
  }

  return `<article class="quiz-format-card${meta.featured ? ' quiz-format-featured' : ''}">
    <div class="quiz-format-head">
      <span class="quiz-format-badge${meta.featured ? ' quiz-format-badge-rec' : ''}">${esc(meta.badge)}</span>
      <span class="quiz-format-num">${total}</span>
    </div>
    <h3>${esc(meta.title)}</h3>
    <p>${esc(meta.desc)}</p>
    <ul class="quiz-format-points">${meta.points.map(pt => `<li>${esc(pt)}</li>`).join('')}</ul>
    ${savedBanner}
    ${actionsHtml}
  </article>`;
}

let lastQuizTop3 = [];

function downloadQuizPodiumPng(top3, mode) {
  if (!top3.length) return;
  const W = 1200, H = 630;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Soft background gradient
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#f5faf7');
  grad.addColorStop(1, '#e2f0e8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Top accent bar
  ctx.fillStyle = '#1d5d4a';
  ctx.fillRect(0, 0, W, 10);

  // Brand badge
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1d5d4a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(56, 42, 54, 54, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f251e';
  ctx.font = '800 26px Manrope, "Segoe UI", Arial, sans-serif';
  ctx.fillText('nv', 64, 78);
  ctx.fillStyle = '#2a7b5f';
  ctx.beginPath();
  ctx.arc(101, 75, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0f251e';
  ctx.font = '800 24px Manrope, "Segoe UI", Arial, sans-serif';
  ctx.fillText('nous votons · PRÉSIDENTIELLE 2027', 126, 77);

  // Title
  ctx.fillStyle = '#0f251e';
  ctx.font = '800 42px Manrope, "Segoe UI", Arial, sans-serif';
  ctx.fillText('Mon podium d’affinités politiques', 56, 152);
  ctx.fillStyle = '#476359';
  ctx.font = '600 20px "DM Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText(`Parcours ${mode} questions · 100 % anonyme · nousvotons.fr`, 56, 186);

  // Top 3 cards
  const cardW = 340, cardH = 325, gap = 34, startX = 56, startY = 224;
  top3.slice(0, 3).forEach((item, idx) => {
    const x = startX + idx * (cardW + gap);
    const y = startY + (idx === 0 ? 0 : 14);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = idx === 0 ? '#1d5d4a' : '#cde0d4';
    ctx.lineWidth = idx === 0 ? 3 : 2;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH - (idx === 0 ? 0 : 14), 18);
    ctx.fill();
    ctx.stroke();

    // Rank pill
    ctx.fillStyle = idx === 0 ? '#1d5d4a' : '#e7f2ec';
    ctx.beginPath();
    ctx.roundRect(x + 22, y + 22, 58, 32, 16);
    ctx.fill();
    ctx.fillStyle = idx === 0 ? '#ffffff' : '#1d5d4a';
    ctx.font = '800 18px Manrope, "Segoe UI", Arial, sans-serif';
    ctx.fillText(`#${idx + 1}`, x + 39, y + 44);

    // Initials circle
    ctx.fillStyle = item.person.color || '#2a7b5f';
    ctx.beginPath();
    ctx.arc(x + cardW - 50, y + 44, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px Manrope, "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.person.initials || '', x + cardW - 50, y + 51);
    ctx.textAlign = 'left';

    // Candidate name & party
    ctx.fillStyle = '#0f251e';
    ctx.font = '800 24px Manrope, "Segoe UI", Arial, sans-serif';
    const nameStr = item.person.name.length > 22 ? item.person.name.slice(0, 21) + '…' : item.person.name;
    ctx.fillText(nameStr, x + 22, y + 124);
    ctx.fillStyle = '#536d64';
    ctx.font = '600 16px "DM Sans", "Segoe UI", Arial, sans-serif';
    const partyStr = item.person.party.length > 34 ? item.person.party.slice(0, 33) + '…' : item.person.party;
    ctx.fillText(partyStr, x + 22, y + 152);

    // Score big
    const pct = Math.round(item.score);
    ctx.fillStyle = item.person.color || '#1d5d4a';
    ctx.font = '800 58px Manrope, "Segoe UI", Arial, sans-serif';
    ctx.fillText(`${pct} %`, x + 22, y + 234);

    // Progress bar
    ctx.fillStyle = '#e7efe9';
    ctx.beginPath();
    ctx.roundRect(x + 22, y + 258, cardW - 44, 14, 7);
    ctx.fill();
    ctx.fillStyle = item.person.color || '#1d5d4a';
    ctx.beginPath();
    ctx.roundRect(x + 22, y + 258, Math.max(18, ((cardW - 44) * pct) / 100), 14, 7);
    ctx.fill();
  });

  // Footer
  ctx.fillStyle = '#4f6a60';
  ctx.font = '600 15px "DM Sans", "Segoe UI", Arial, sans-serif';
  ctx.fillText('Synthèse originale Nous Votons (nousvotons.fr) · Généré localement sur votre appareil (aucune donnée transmise)', 56, 596);

  const link = document.createElement('a');
  link.download = 'mon-podium-nousvotons-2027.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
  showToast('Carte podium téléchargée (PNG) !');
}

function renderQuiz(focus = false) {
  const root = $('#quizContent');
  const quizSection = $('#quiz');
  if (quizSection) quizSection.classList.toggle('quiz-landing-active', !quizRun);
  const credit = `<p class="aux-note quiz-credit">Questionnaires originaux élaborés par <strong>Nous Votons</strong> à partir des programmes officiels, déclarations publiques et scrutins recensés dans le comparateur (mise à jour : ${esc(fmt(quizData?.quiz?.checked || '2026-12-08'))}). Vos réponses restent strictement locales et anonymes dans votre navigateur.</p>`;
  if (!quizRun) {
    const documentedCount = Object.keys(quizData?.quiz?.positions || {}).length || 25;
    const restored50 = restoreQuizRun('50');
    let heroCtaHtml = '<button type="button" class="bento-cta-primary quiz-hero-cta" data-start="50">Démarrer le parcours recommandé (50 questions) →</button>';
    if (restored50) {
      const ans50 = [...restored50.answers.values()].filter(Number.isInteger).length;
      if (restored50.index >= restored50.questions.length && ans50 > 0) {
        heroCtaHtml = '<button type="button" class="bento-cta-primary quiz-hero-cta" data-resume="50">Voir mes résultats (50 questions) →</button>';
      } else if (restored50.index > 0 || ans50 > 0) {
        heroCtaHtml = `<button type="button" class="bento-cta-primary quiz-hero-cta" data-resume="50">Reprendre mon parcours (${ans50}/50) →</button>`;
      }
    }
    root.innerHTML = `
      <div class="quiz-hero-bento">
        <div class="quiz-hero-copy">
          <p class="bento-kicker"><span class="bento-live-dot" aria-hidden="true"></span>TEST D’AFFINITÉ · 100 % ORIGINAL NOUS VOTONS</p>
          <h2>Pour qui voter en <em>2027 ?</em></h2>
          <p class="quiz-hero-lead">Situez vos convictions sur les 13 grands thèmes de la campagne face aux positions sourcées de ${documentedCount} personnalités documentées — sans compte, sans traceur et sans publicité.</p>
          <ol class="quiz-hero-steps">
            <li><span>1</span><div><strong>13 grands thèmes</strong><small>Chaque affirmation inclut un repère <em>Enjeu</em> factuel et neutre</small></div></li>
            <li><span>2</span><div><strong>Échelle nuancée de −2 à +2</strong><small>Répondez au clic ou au clavier (touches 1–5) et passez librement</small></div></li>
            <li><span>3</span><div><strong>Podium &amp; détail instantanés</strong><small>Comparez chaque réponse, téléchargez votre carte ou lancez un Duel</small></div></li>
          </ol>
          <div class="quiz-hero-actions">
            ${heroCtaHtml}
            <button type="button" class="bento-cta-secondary quiz-hero-fast" data-start="20">Version express (20 questions)</button>
          </div>
          <div class="quiz-hero-trust">
            <span>🔒 100 % anonyme</span>
            <span>💾 Sauvegardé en local</span>
            <span>📚 ${documentedCount} candidats documentés</span>
          </div>
        </div>
        <div class="quiz-hero-visual" aria-hidden="true">
          <div class="quiz-preview-card quiz-preview-back">
            <span class="quiz-preview-tag">Écologie &amp; énergie</span>
            <p>Relancer un grand programme de nouveaux réacteurs nucléaires EPR2 en France.</p>
          </div>
          <div class="quiz-preview-card quiz-preview-front">
            <div class="quiz-preview-top">
              <span class="quiz-preview-tag">Économie &amp; fiscalité</span>
              <span class="quiz-preview-step">Exemple · 12 / 50</span>
            </div>
            <p class="quiz-preview-q">Instaurer un impôt plancher minimal sur les très grands patrimoines (type taxe Zucman).</p>
            <div class="quiz-preview-scale">
              <span>−−</span><span>−</span><span>~</span><span class="is-active">+</span><span>++</span>
            </div>
            <div class="quiz-preview-foot">
              <span>Clavier 1–5 · Enjeu neutre</span>
              <strong>Calcul local</strong>
            </div>
          </div>
        </div>
      </div>
      <div class="quiz-formats-grid">
        ${renderQuizFormatCard('20', {
          featured: false,
          badge: 'Express · ~3 min',
          title: 'Parcours Express',
          desc: 'Les 20 grandes questions de clivage pour obtenir rapidement un premier repère sur vos affinités politiques.',
          points: ['Un tour d’horizon de tous les grands thèmes', 'Idéal pour un premier aperçu rapide'],
          startLabel: 'Démarrer (20 questions) →'
        })}
        ${renderQuizFormatCard('50', {
          featured: true,
          badge: 'Recommandé · ~7 min',
          title: 'Parcours Équilibré',
          desc: 'Le juste milieu : 50 affirmations ciblées pour nuancer vos choix sans y passer un quart d’heure.',
          points: ['Équilibre idéal entre rapidité et précision', 'Couvre l’ensemble des thématiques clés 2027'],
          startLabel: 'Démarrer (50 questions) →'
        })}
        ${renderQuizFormatCard('100', {
          featured: false,
          badge: 'Approfondi · ~14 min',
          title: 'Parcours Complet',
          desc: 'Une exploration détaillée sur 100 propositions précises avec contexte explicatif pour un classement très fin.',
          points: ['Analyse approfondie sur les 13 thématiques', 'Sauvegarde automatique à chaque étape'],
          startLabel: 'Démarrer (100 questions) →'
        })}
      </div>
      ${credit}`;
  } else {
    const { questions, index, answers } = quizRun;
    const question = questions[index];
    if (question) {
      const pct = Math.round(((index + 1) / questions.length) * 100);
      const currentAnswer = answers.get(question.id);
      root.innerHTML = `<div class="quiz-stage">
        <div class="quiz-stage-top">
          <span class="quiz-step-pill">Question <strong>${index + 1}</strong> / ${questions.length} · ${pct} %</span>
          <span class="quiz-theme-pill">${esc(question.theme)}</span>
        </div>
        <div class="quiz-progress-track" role="progressbar" aria-valuenow="${index + 1}" aria-valuemin="1" aria-valuemax="${questions.length}" aria-label="Avancement du questionnaire">
          <span class="quiz-progress-fill" style="width:${pct}%"></span>
        </div>
        <h3 class="quiz-question-text" data-quiz-focus tabindex="-1">${esc(question.text)}</h3>
        ${question.context ? `<p class="quiz-question-context">${esc(question.context)}</p>` : ''}
        <div class="quiz-choices" role="group" aria-label="Votre réponse">
          ${quizChoiceMeta.map(c => `<button type="button" class="quiz-choice-btn quiz-choice-${c.tone}" aria-pressed="${currentAnswer === c.val}" data-answer="${c.val}">
            <span class="quiz-choice-dot" aria-hidden="true"></span>
            <span class="quiz-choice-label">${esc(c.label)}</span>
            <span class="quiz-choice-check" aria-hidden="true">✓</span>
            <kbd class="quiz-choice-key" aria-hidden="true">${c.key}</kbd>
          </button>`).join('')}
        </div>
        <div class="quiz-stage-foot">
          <div class="quiz-stage-nav">
            <button type="button" class="secondary" data-back ${index === 0 ? 'disabled' : ''}>← Précédente</button>
            <button type="button" class="secondary" data-answer="skip">Passer cette question →</button>
          </div>
          <button type="button" class="news-reset" data-restart>Tous les questionnaires</button>
        </div>
      </div>${credit}`;
    } else {
      const answered = [...answers.values()].filter(Number.isInteger).length;
      const hasWithdrawn = visibleCandidates().some(isWithdrawn);
      const poolCands = visibleCandidates().filter(p => quizIncludeWithdrawn || !isWithdrawn(p));
      const ranking = poolCands.map(person => scoreQuiz(person, answers, quizRun.mode))
        .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.comparable.length - a.comparable.length);
      const scored = ranking.filter(item => item.score !== null);
      const unscored = ranking.filter(item => item.score === null);
      const top3 = scored.slice(0, 3);
      lastQuizTop3 = top3;

      root.innerHTML = `
        <div class="quiz-results-hero">
          <div>
            <p class="eyebrow">RÉSULTATS SAUVEGARDÉS · PARCOURS ${esc(quizRun.mode)} QUESTIONS</p>
            <h3 data-quiz-focus tabindex="-1">Vos affinités avec les candidats</h3>
            <p class="aux-note">Calculé à partir de <strong>${answered} réponse${answered === 1 ? '' : 's'}</strong> sur ${questions.length} (${scored.length} candidat${scored.length > 1 ? 's' : ''} comparé${scored.length > 1 ? 's' : ''}). Vos réponses sont conservées sur cet appareil.</p>
            ${hasWithdrawn ? `<label class="news-toggle quiz-withdrawn-toggle"><input type="checkbox" data-quiz-toggle-withdrawn ${quizIncludeWithdrawn ? 'checked' : ''}><span>Inclure les candidatures retirées dans le classement</span></label>` : ''}
          </div>
          <div class="quiz-results-actions">
            <button type="button" class="secondary" data-back>← Modifier mes réponses</button>
            <button type="button" class="secondary" data-start="${esc(quizRun.mode)}">Refaire ce parcours</button>
            <button type="button" class="aux-primary" data-restart>Tous les questionnaires</button>
          </div>
        </div>
        ${answered && scored.length ? `
          <div class="quiz-share-bar" aria-label="Partager ou approfondir vos résultats">
            <button type="button" class="secondary" data-quiz-copy-podium>📋 Copier mon podium</button>
            <button type="button" class="secondary" data-quiz-download-podium>🖼 Télécharger ma carte (PNG)</button>
            ${top3.length >= 2 ? `<button type="button" class="aux-primary" data-open-duel="${esc(top3[0].person.id)},${esc(top3[1].person.id)}">⚔️ Duel #1 vs #2 (${esc(candidateLastName(top3[0].person))} vs ${esc(candidateLastName(top3[1].person))})</button>` : ''}
          </div>
          ${top3.length >= 2 ? `<div class="quiz-podium" aria-label="Podium des 3 plus fortes proximités">
            ${top3.map((item, i) => `<article class="quiz-podium-card quiz-podium-${i + 1}">
              <span class="quiz-podium-rank">#${i + 1}</span>
              ${profilePortrait(item.person, true)}
              <h4>${esc(item.person.name)}${statusChipHtml(item.person)}</h4>
              <small>${esc(item.person.party)}</small>
              <strong class="quiz-podium-score${item.person.color === '#46675e' ? ' is-mustard-text' : ''}" style="color:${esc(item.person.color === '#46675e' ? '#c99214' : item.person.color)}">${Math.round(item.score)} %</strong>
              <button type="button" class="poll-profile-link" data-quiz-open-profile="${esc(item.person.id)}">Voir la fiche →</button>
            </article>`).join('')}
          </div>` : ''}
          <ol class="quiz-results-list">${scored.map(quizResultRow).join('')}</ol>
          ${unscored.length ? `<details class="quiz-unscored"><summary>${unscored.length} candidature${unscored.length > 1 ? 's' : ''} sans corpus suffisant pour le questionnaire</summary><ul>${unscored.map(item => `<li>${esc(item.person.name)}</li>`).join('')}</ul></details>` : ''}
        ` : '<div class="empty"><h3>Aucune réponse exploitable.</h3><p>Répondez à au moins une question pour afficher votre classement de proximité.</p></div>'}
        ${credit}`;
    }
  }
  if (focus) (root.querySelector('[data-quiz-focus]') ?? root.querySelector('button'))?.focus();
}

/* ===========================
   LAZY LOAD: ACTUALITÉS, CHAÎNES, ÉMISSIONS & TOP 20 PRESSE
   =========================== */
const newsFormatStyles = { Article: 'article', Interview: 'interview', Vidéo: 'video', Vérification: 'check' };
let newsCandidate = '';
let activeNewsTab = 'channels';
let channelCategory = 'all';
let pressCategory = 'all';
let ownerFilter = 'all';
let highlightedOwnerId = '';
const selectedNewsFormats = new Set();

function articleYouTubeUrl(article) {
  if (article.youtubeUrl) return article.youtubeUrl;
  if (isYouTubeUrl(article.url)) return article.url;
  return null;
}

function indexMediaCatalog() {
  mediaById = new Map();
  showById = new Map();
  ownerById = new Map((mediaData.owners || []).map(o => [o.id, o]));
  for (const ch of mediaData.channels) {
    mediaById.set(ch.id, { ...ch, group: 'channel' });
    for (const show of ch.shows) {
      showById.set(show.id, { ...show, channelId: ch.id, channelName: ch.name });
    }
  }
  for (const paper of mediaData.newspapers) {
    mediaById.set(paper.id, { ...paper, group: 'newspaper' });
  }
  for (const fc of mediaData.factCheckers) {
    mediaById.set(fc.id, { ...fc, group: 'factcheck' });
  }
}

function mediaInfo(id) {
  return mediaById.get(id) ?? { id, name: id, kind: 'Média', url: '#' };
}

function ensureNewsLoaded() {
  if (newsReady) {
    renderActiveNewsView();
    return Promise.resolve();
  }
  $('#channelsList').innerHTML = '<div class="empty">Chargement du répertoire des chaînes, émissions et journaux…</div>';
  return Promise.all([loadDataset('media'), loadDataset('news')]).then(([m, n]) => {
    mediaData = m;
    newsData = n;
    indexMediaCatalog();
    if (!newsReady) {
      newsReady = true;
      setupNews();
    } else {
      renderActiveNewsView();
    }
  }).catch(() => {
    const msg = '<div class="empty">Les actualités et le répertoire médias n’ont pas pu être chargés. Rechargez la page.</div>';
    $('#channelsList').innerHTML = msg;
    $('#pressList').innerHTML = msg;
    $('#articles').innerHTML = msg;
  });
}

function renderNewsCandidateStrip() {
  const container = $('#newsCandidates');
  const choices = candidateChoices($('#newsCandidateSearch'));
  container.classList.toggle('candidate-strip', core.candidates.length > 9);
  const allBtn = !$('#newsCandidateSearch').value.trim() ? `<button type="button" class="news-person" data-news-candidate="" aria-pressed="${newsCandidate === ''}">
      <span class="news-all-portrait" aria-hidden="true"><i></i><i></i><i></i></span><span>Tous les candidats</span>
    </button>` : '';
  container.innerHTML = allBtn + (choices.length ? choices.map(person => `<button type="button" class="news-person${candStatusClass(person)}" data-news-candidate="${esc(person.id)}" aria-pressed="${newsCandidate === person.id}">
      ${profilePortrait(person, true)}<span>${esc(person.name)}</span>${statusChipHtml(person)}
    </button>`).join('') : '<p class="candidate-empty">Aucun candidat trouvé.</p>');
}

function setNewsTab(tab, focus = false) {
  if (!newsTabOrder.includes(tab)) return;
  activeNewsTab = tab;
  for (const button of $('#newsSubtabs').querySelectorAll('[data-news-tab]')) {
    const isSelected = button.dataset.newsTab === tab;
    button.setAttribute('aria-selected', String(isSelected));
    button.tabIndex = isSelected ? 0 : -1;
    if (isSelected && focus) button.focus();
  }
  $('#newsPanelChannels').hidden = tab !== 'channels';
  $('#newsPanelPress').hidden = tab !== 'press';
  $('#newsPanelFeed').hidden = tab !== 'feed';
  $('#newsPanelOwners').hidden = tab !== 'owners';
  const candBox = $('.news-candidate-box');
  if (candBox) candBox.hidden = tab === 'owners';
  renderActiveNewsView();
}

function setupNews() {
  const candidateChoicesEl = $('#newsCandidates');
  candidateChoicesEl.addEventListener('error', hideFailedPortrait, true);
  renderNewsCandidateStrip();

  $('#newsCandidateSearch').addEventListener('input', renderNewsCandidateStrip);

  candidateChoicesEl.addEventListener('click', event => {
    const button = event.target.closest('[data-news-candidate]');
    if (!button) return;
    newsCandidate = button.dataset.newsCandidate;
    for (const b of candidateChoicesEl.querySelectorAll('[data-news-candidate]')) {
      b.setAttribute('aria-pressed', String(b.dataset.newsCandidate === newsCandidate));
    }
    renderActiveNewsView();
  });

  // Sub-tabs switching + keyboard nav
  const subtabs = $('#newsSubtabs');
  subtabs.addEventListener('click', event => {
    const button = event.target.closest('[data-news-tab]');
    if (button) setNewsTab(button.dataset.newsTab);
  });
  subtabs.addEventListener('keydown', event => {
    const button = event.target.closest('[data-news-tab]');
    if (!button || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const index = newsTabOrder.indexOf(button.dataset.newsTab);
    let next = 0;
    if (event.key === 'End') next = newsTabOrder.length - 1;
    else if (event.key === 'ArrowLeft') next = (index - 1 + newsTabOrder.length) % newsTabOrder.length;
    else if (event.key === 'ArrowRight') next = (index + 1) % newsTabOrder.length;
    setNewsTab(newsTabOrder[next], true);
  });

  // Channels filters
  $('#channelCategories').addEventListener('click', event => {
    const btn = event.target.closest('[data-channel-cat]');
    if (!btn) return;
    channelCategory = btn.dataset.channelCat;
    for (const b of $('#channelCategories').querySelectorAll('[data-channel-cat]')) {
      b.setAttribute('aria-pressed', String(b.dataset.channelCat === channelCategory));
    }
    renderChannelsView();
  });
  $('#channelSearch').addEventListener('input', renderChannelsView);
  $('#channelOnlyActive').addEventListener('change', renderChannelsView);
  $('#resetChannels').addEventListener('click', () => {
    channelCategory = 'all';
    $('#channelSearch').value = '';
    $('#channelOnlyActive').checked = false;
    for (const b of $('#channelCategories').querySelectorAll('[data-channel-cat]')) {
      b.setAttribute('aria-pressed', String(b.dataset.channelCat === 'all'));
    }
    renderChannelsView();
  });

  // Press (Top 20) filters
  $('#pressCategories').addEventListener('click', event => {
    const btn = event.target.closest('[data-press-cat]');
    if (!btn) return;
    pressCategory = btn.dataset.pressCat;
    for (const b of $('#pressCategories').querySelectorAll('[data-press-cat]')) {
      b.setAttribute('aria-pressed', String(b.dataset.pressCat === pressCategory));
    }
    renderPressView();
  });
  $('#pressSearch').addEventListener('input', renderPressView);
  $('#pressOnlyActive').addEventListener('change', renderPressView);
  $('#resetPress').addEventListener('click', () => {
    pressCategory = 'all';
    $('#pressSearch').value = '';
    $('#pressOnlyActive').checked = false;
    for (const b of $('#pressCategories').querySelectorAll('[data-press-cat]')) {
      b.setAttribute('aria-pressed', String(b.dataset.pressCat === 'all'));
    }
    renderPressView();
  });

  // Feed filters
  const formats = [...new Set([...newsData.articles.map(article => article.format), 'Vérification'])].sort((a, b) => a.localeCompare(b, 'fr'));
  $('#newsFormats').innerHTML = '<button type="button" class="news-chip" data-news-format="" aria-pressed="true">Tous</button>' + formats.map(format =>
    `<button type="button" class="news-chip" data-tone="${newsFormatStyles[format] ?? 'article'}" data-news-format="${esc(format)}" aria-pressed="false">${esc(format)}</button>`
  ).join('');

  $('#newsFormats').addEventListener('click', event => {
    const button = event.target.closest('[data-news-format]');
    if (!button) return;
    const format = button.dataset.newsFormat;
    if (!format) selectedNewsFormats.clear();
    else if (selectedNewsFormats.has(format)) selectedNewsFormats.delete(format);
    else selectedNewsFormats.add(format);
    renderFeedView();
  });

  $('#newsSearch').addEventListener('input', renderFeedView);
  $('#newsDateFrom').addEventListener('input', renderFeedView);
  $('#newsDateTo').addEventListener('input', renderFeedView);
  $('#resetNews').addEventListener('click', () => {
    resetNewsFilters();
    renderActiveNewsView();
  });

  $('#mediaList').innerHTML = mediaData.factCheckers.map(m => `<li>${profileLink(m.url, m.name)} <span class="aux-note">· ${esc(m.kind)}</span></li>`).join('');

  // Owners tab filters
  $('#ownerCategories').addEventListener('click', event => {
    const btn = event.target.closest('[data-owner-filter]');
    if (!btn) return;
    ownerFilter = btn.dataset.ownerFilter;
    highlightedOwnerId = '';
    for (const b of $('#ownerCategories').querySelectorAll('[data-owner-filter]')) {
      b.setAttribute('aria-pressed', String(b.dataset.ownerFilter === ownerFilter));
    }
    renderOwnersView();
  });
  $('#ownerSearch').addEventListener('input', () => {
    highlightedOwnerId = '';
    renderOwnersView();
  });
  $('#resetOwners').addEventListener('click', () => {
    ownerFilter = 'all';
    highlightedOwnerId = '';
    $('#ownerSearch').value = '';
    for (const b of $('#ownerCategories').querySelectorAll('[data-owner-filter]')) {
      b.setAttribute('aria-pressed', String(b.dataset.ownerFilter === 'all'));
    }
    renderOwnersView();
  });

  // Cross-links between media cards and owners view
  $('#actualites').addEventListener('click', event => {
    const openOwner = event.target.closest('[data-open-owner]');
    if (openOwner) {
      const id = openOwner.dataset.openOwner;
      ownerFilter = 'all';
      highlightedOwnerId = id;
      $('#ownerSearch').value = '';
      for (const b of $('#ownerCategories').querySelectorAll('[data-owner-filter]')) {
        b.setAttribute('aria-pressed', String(b.dataset.ownerFilter === 'all'));
      }
      setNewsTab('owners');
      const cardEl = document.getElementById('owner-card-' + id);
      if (cardEl) cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const openMedia = event.target.closest('[data-open-media-name]');
    if (openMedia) {
      const { openMediaKind, openMediaName } = openMedia.dataset;
      if (openMediaKind === 'channel') {
        channelCategory = 'all';
        $('#channelOnlyActive').checked = false;
        $('#channelSearch').value = openMediaName;
        for (const b of $('#channelCategories').querySelectorAll('[data-channel-cat]')) {
          b.setAttribute('aria-pressed', String(b.dataset.channelCat === 'all'));
        }
        setNewsTab('channels');
      } else if (openMediaKind === 'newspaper') {
        pressCategory = 'all';
        $('#pressOnlyActive').checked = false;
        $('#pressSearch').value = openMediaName;
        for (const b of $('#pressCategories').querySelectorAll('[data-press-cat]')) {
          b.setAttribute('aria-pressed', String(b.dataset.pressCat === 'all'));
        }
        setNewsTab('press');
      }
    }
  });

  // Update tab badges
  const totalShows = mediaData.channels.reduce((sum, ch) => sum + ch.shows.length, 0);
  $('#channelsTabCount').textContent = `${mediaData.channels.length} · ${totalShows} ém.`;
  $('#pressTabCount').textContent = String(mediaData.newspapers.length);
  $('#feedTabCount').textContent = String(newsData.articles.length + newsData.factChecks.length);
  $('#ownersTabCount').textContent = `${(mediaData.owners || []).length} groupes`;

  setNewsTab(activeNewsTab);
}

function resetNewsFilters() {
  newsCandidate = '';
  selectedNewsFormats.clear();
  $('#newsCandidateSearch').value = '';
  $('#newsSearch').value = '';
  $('#newsDateFrom').value = '';
  $('#newsDateTo').value = '';
  renderNewsCandidateStrip();
}

function renderActiveNewsView() {
  if (!newsReady) return;
  if (activeNewsTab === 'channels') renderChannelsView();
  else if (activeNewsTab === 'press') renderPressView();
  else if (activeNewsTab === 'owners') renderOwnersView();
  else renderFeedView();
}

function renderOwnershipMiniBar(ownerId, director) {
  const owner = ownerId ? ownerById.get(ownerId) : null;
  if (!owner && !director) return '';
  return `<div class="media-ownership-bar">
    ${owner ? `<span><strong>Propriétaire :</strong> <button type="button" class="owner-jump-btn" data-open-owner="${esc(owner.id)}" title="Voir la fiche actionnariat et liens politiques">${esc(owner.name)}</button></span>` : ''}
    ${director ? `<span><strong>Direction :</strong> ${esc(director)}</span>` : ''}
    ${owner?.hasPoliticalLink ? `<span class="owner-flag-mini">${esc(owner.politicalBadge)}</span>` : ''}
  </div>`;
}

function renderYouTubeAction(article, compact = false) {
  const yt = articleYouTubeUrl(article);
  if (yt) {
    return `<a class="yt-btn${compact ? ' yt-btn-sm' : ''}" href="${esc(yt)}" target="_blank" rel="noopener noreferrer" title="Regarder sur YouTube"><span class="yt-play" aria-hidden="true">▶</span> YouTube</a>`;
  }
  return `<a class="source-btn${compact ? ' yt-btn-sm' : ''}" href="${esc(article.url)}" target="_blank" rel="noopener noreferrer">Voir l’entretien</a>`;
}

function renderChannelsView() {
  const search = $('#channelSearch').value.trim();
  const words = search ? normalize(search).split(/\s+/) : [];
  const onlyActive = $('#channelOnlyActive').checked;
  const selectedPerson = newsCandidate ? candidate(newsCandidate) : null;

  const matchingArticles = newsData.articles.filter(a => !newsCandidate || a.people.includes(newsCandidate));

  let visibleChannels = 0;
  let visibleShows = 0;
  let coveredShows = 0;
  let totalMatches = 0;
  let youtubeMatches = 0;

  const html = mediaData.channels.map(channel => {
    if (channelCategory !== 'all' && channel.category !== channelCategory) return '';

    const channelArticles = matchingArticles.filter(a => a.media === channel.id);
    const assignedIds = new Set();

    const showBlocks = channel.shows.map(show => {
      const items = channelArticles.filter(a => a.show === show.id);
      items.forEach(a => assignedIds.add(a.id));

      if (words.length) {
        const owner = channel.ownerId ? ownerById.get(channel.ownerId) : null;
        const hay = normalize([
          channel.name, channel.kind, channel.director, owner?.name, owner?.group,
          show.name, show.schedule, show.description, show.host,
          ...items.flatMap(a => [a.title, a.summary, ...a.people.map(id => candidate(id)?.name ?? id)])
        ].join(' '));
        if (!words.every(w => hay.includes(w))) return null;
      }

      if (onlyActive && !items.length) return null;

      visibleShows++;
      if (items.length) coveredShows++;
      totalMatches += items.length;
      youtubeMatches += items.filter(a => articleYouTubeUrl(a)).length;

      return { show, items };
    }).filter(Boolean);

    // Other channel articles not linked to a specific show
    const unassigned = channelArticles.filter(a => !assignedIds.has(a.id));
    let includeUnassigned = unassigned.length > 0;
    if (includeUnassigned && words.length) {
      const hay = normalize([
        channel.name, channel.kind,
        ...unassigned.flatMap(a => [a.title, a.summary, ...a.people.map(id => candidate(id)?.name ?? id)])
      ].join(' '));
      if (!words.every(w => hay.includes(w))) includeUnassigned = false;
    }

    if (!showBlocks.length && !includeUnassigned) return '';
    visibleChannels++;
    if (includeUnassigned) {
      totalMatches += unassigned.length;
      youtubeMatches += unassigned.filter(a => articleYouTubeUrl(a)).length;
    }

    const tone = channel.category === 'tv' ? 'interview' : channel.category === 'radio' ? 'article' : 'video';

    return `<article class="channel-card" data-tone="${tone}">
      <header class="channel-card-head">
        <div class="channel-title-line">
          <h3>${profileLink(channel.url, channel.name)}</h3>
          <span class="news-tag">${esc(channel.kind)}</span>
        </div>
        <div class="channel-links">
          ${channel.youtubeUrl ? `<a class="yt-channel-link" href="${esc(channel.youtubeUrl)}" target="_blank" rel="noopener noreferrer"><span class="yt-play" aria-hidden="true">▶</span> Chaîne YouTube</a>` : ''}
        </div>
      </header>
      ${renderOwnershipMiniBar(channel.ownerId, channel.director)}
      <ul class="show-list">
        ${showBlocks.map(({ show, items }) => renderShowRow(show, items, selectedPerson)).join('')}
        ${includeUnassigned ? `<li class="show-item show-item-active">
          <div class="show-head">
            <div>
              <h4>Autres vidéos et articles · ${esc(channel.name)}</h4>
              <p class="show-meta">Publications de la chaîne hors émission nommée</p>
            </div>
            <span class="status-pill status-yes">${unassigned.length} recensé${unassigned.length > 1 ? 's' : ''}</span>
          </div>
          ${renderAppearanceItems(unassigned, selectedPerson)}
        </li>` : ''}
      </ul>
    </article>`;
  }).filter(Boolean).join('');

  const hasFilter = channelCategory !== 'all' || Boolean(search) || onlyActive;
  $('#resetChannels').hidden = !hasFilter;
  if (selectedPerson) {
    $('#channelsSummary').innerHTML = `<strong>${esc(selectedPerson.name)}</strong> · ${coveredShows} émission${coveredShows > 1 ? 's' : ''} avec passage recensé sur ${visibleShows} affichée${visibleShows > 1 ? 's' : ''} (${visibleChannels} chaînes) · ${youtubeMatches} lien${youtubeMatches > 1 ? 's' : ''} YouTube`;
  } else {
    $('#channelsSummary').textContent = `${visibleChannels} chaîne${visibleChannels > 1 ? 's' : ''} · ${visibleShows} émission${visibleShows > 1 ? 's' : ''} suivie${visibleShows > 1 ? 's' : ''} · ${totalMatches} passage${totalMatches > 1 ? 's' : ''} recensé${totalMatches > 1 ? 's' : ''} (${youtubeMatches} sur YouTube)`;
  }

  $('#channelsList').innerHTML = html || '<div class="empty"><h3>Aucune chaîne ou émission ne correspond à ces filtres.</h3><p>Essayez d’élargir la recherche ou de décocher « Uniquement avec interview recensée ».</p></div>';
}

function renderShowRow(show, items, selectedPerson) {
  const hasItems = items.length > 0;
  let statusBadge;
  if (selectedPerson) {
    statusBadge = hasItems
      ? `<span class="status-pill status-yes">✓ Interviewé (${items.length})</span>`
      : '<span class="status-pill status-no">Non recensé</span>';
  } else {
    statusBadge = hasItems
      ? `<span class="status-pill status-yes">${items.length} passage${items.length > 1 ? 's' : ''}</span>`
      : '<span class="status-pill status-no">0 recensé</span>';
  }

  return `<li class="show-item${hasItems ? ' show-item-active' : ''}">
    <div class="show-head">
      <div>
        <h4>${esc(show.name)}</h4>
        <p class="show-meta">${esc(show.schedule)}${show.host ? ' · Présentation : ' + esc(show.host) : ''}${show.description ? ' · ' + esc(show.description) : ''}</p>
      </div>
      ${statusBadge}
    </div>
    ${hasItems ? renderAppearanceItems(items, selectedPerson) : ''}
  </li>`;
}

function renderAppearanceItems(items, selectedPerson) {
  return `<ul class="appearance-list">${items.map(item => {
    const yt = articleYouTubeUrl(item);
    const primaryUrl = yt ?? item.url;
    const secondaryLink = yt && item.url && item.url !== yt
      ? `<a class="appearance-alt" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">Article / Replay</a>`
      : '';
    const peopleChips = selectedPerson ? '' : `<span class="appearance-people">${item.people.map(id => {
      const p = candidate(id);
      return p ? `<span class="mini-person" style="--candidate:${esc(p.color)}">${esc(p.name)}</span>` : '';
    }).join('')}</span>`;

    return `<li class="appearance-row">
      <div class="appearance-main">
        <div class="appearance-top">
          <span class="appearance-format" data-tone="${newsFormatStyles[item.format] ?? 'article'}">${esc(item.format)}</span>
          <time>${item.date ? fmt(item.date) : 'Date non précisée'}</time>
        </div>
        <a class="appearance-title" href="${esc(primaryUrl)}" target="_blank" rel="noopener noreferrer">${esc(item.title)}</a>
        ${peopleChips}
      </div>
      <div class="appearance-actions">
        ${renderYouTubeAction(item, true)}
        ${secondaryLink}
      </div>
    </li>`;
  }).join('')}</ul>`;
}

function renderPressView() {
  const search = $('#pressSearch').value.trim();
  const words = search ? normalize(search).split(/\s+/) : [];
  const onlyActive = $('#pressOnlyActive').checked;
  const selectedPerson = newsCandidate ? candidate(newsCandidate) : null;

  const matchingArticles = newsData.articles.filter(a => !newsCandidate || a.people.includes(newsCandidate));

  let visiblePapers = 0;
  let coveredPapers = 0;
  let totalItems = 0;

  const html = mediaData.newspapers.map((paper, idx) => {
    if (pressCategory !== 'all' && paper.category !== pressCategory) return '';

    const items = matchingArticles.filter(a => a.media === paper.id);
    if (onlyActive && !items.length) return '';

    if (words.length) {
      const owner = paper.ownerId ? ownerById.get(paper.ownerId) : null;
      const hay = normalize([
        paper.name, paper.kind, paper.director, owner?.name, owner?.group,
        ...items.flatMap(a => [a.title, a.summary, ...a.people.map(id => candidate(id)?.name ?? id)])
      ].join(' '));
      if (!words.every(w => hay.includes(w))) return '';
    }

    visiblePapers++;
    if (items.length) coveredPapers++;
    totalItems += items.length;

    const tone = paper.category === 'nationale' ? 'article' : paper.category === 'magazine' ? 'interview' : 'check';
    const statusBadge = selectedPerson
      ? (items.length ? `<span class="status-pill status-yes">✓ ${items.length} publication${items.length > 1 ? 's' : ''}</span>` : '<span class="status-pill status-no">Non recensé</span>')
      : (items.length ? `<span class="status-pill status-yes">${items.length} recensée${items.length > 1 ? 's' : ''}</span>` : '<span class="status-pill status-no">0 recensée</span>');

    return `<article class="press-card${items.length ? ' press-card-active' : ''}" data-tone="${tone}">
      <header class="press-card-head">
        <div class="press-title-wrap">
          <span class="press-rank">#${idx + 1}</span>
          <div class="press-title-line">
            <h3>${profileLink(paper.url, paper.name)}</h3>
            <span class="news-tag">${esc(paper.kind)}</span>
          </div>
        </div>
        ${statusBadge}
      </header>
      ${renderOwnershipMiniBar(paper.ownerId, paper.director)}
      <div class="press-links-row">
        <a href="${esc(paper.url)}" target="_blank" rel="noopener noreferrer">Rubrique politique ↗</a>
        ${paper.youtubeUrl ? `<a class="yt-channel-link" href="${esc(paper.youtubeUrl)}" target="_blank" rel="noopener noreferrer"><span class="yt-play" aria-hidden="true">▶</span> YouTube</a>` : ''}
      </div>
      ${items.length
        ? renderAppearanceItems(items, selectedPerson)
        : '<p class="press-empty">Aucune interview ou publication recensée pour le moment.</p>'}
    </article>`;
  }).filter(Boolean).join('');

  const hasFilter = pressCategory !== 'all' || Boolean(search) || onlyActive;
  $('#resetPress').hidden = !hasFilter;
  if (selectedPerson) {
    $('#pressSummary').innerHTML = `<strong>${esc(selectedPerson.name)}</strong> · présent dans ${coveredPapers} des ${visiblePapers} journaux affichés (${totalItems} publication${totalItems > 1 ? 's' : ''})`;
  } else {
    $('#pressSummary').textContent = `${visiblePapers} journaux affichés (sur ${mediaData.newspapers.length} principaux) · ${coveredPapers} avec publications recensées (${totalItems} au total)`;
  }

  $('#pressList').innerHTML = html || '<div class="empty"><h3>Aucun journal ne correspond à ces filtres.</h3><p>Essayez d’élargir la recherche ou de décocher « Uniquement avec publication recensée ».</p></div>';
}

function renderOwnersView() {
  const owners = mediaData.owners || [];
  const search = $('#ownerSearch').value.trim();
  const words = search ? normalize(search).split(/\s+/) : [];

  const rows = owners.map(owner => {
    const controlledChannels = mediaData.channels.filter(ch => ch.ownerId === owner.id);
    const controlledPapers = mediaData.newspapers.filter(np => np.ownerId === owner.id);
    return { owner, controlledChannels, controlledPapers };
  }).filter(({ owner, controlledChannels, controlledPapers }) => {
    if (ownerFilter === 'political' && !owner.hasPoliticalLink) return false;
    if (['private', 'public', 'independent'].includes(ownerFilter) && owner.governance !== ownerFilter) return false;
    if (!words.length) return true;
    const hay = normalize([
      owner.name, owner.group, owner.governanceLabel, owner.sector, owner.leadership,
      owner.politicalBadge, owner.politicalNote,
      ...controlledChannels.flatMap(c => [c.name, c.director, ...c.shows.flatMap(s => [s.name, s.host])]),
      ...controlledPapers.flatMap(p => [p.name, p.director])
    ].join(' '));
    return words.every(w => hay.includes(w));
  });

  const toneByGov = { private: 'interview', public: 'article', independent: 'check' };
  const totalControlled = rows.reduce((sum, r) => sum + r.controlledChannels.length + r.controlledPapers.length, 0);
  const politicalCount = rows.filter(r => r.owner.hasPoliticalLink).length;
  const hasFilter = ownerFilter !== 'all' || Boolean(search);

  $('#resetOwners').hidden = !hasFilter;
  $('#ownersSummary').textContent = `${rows.length} groupe${rows.length > 1 ? 's' : ''} / propriétaire${rows.length > 1 ? 's' : ''} affiché${rows.length > 1 ? 's' : ''} · ${totalControlled} média${totalControlled > 1 ? 's' : ''} suivi${totalControlled > 1 ? 's' : ''} · ${politicalCount} avec lien ou positionnement politique documenté`;

  $('#ownersList').innerHTML = rows.length ? rows.map(({ owner, controlledChannels, controlledPapers }) => {
    const tone = owner.hasPoliticalLink ? 'video' : (toneByGov[owner.governance] ?? 'article');
    const isHighlighted = highlightedOwnerId === owner.id;
    return `<article id="owner-card-${esc(owner.id)}" class="owner-card${isHighlighted ? ' owner-card-highlight' : ''}" data-tone="${tone}">
      <header class="owner-card-head">
        <div class="owner-badges-row">
          <span class="news-tag">${esc(owner.governanceLabel)}</span>
          <span class="owner-pol-badge${owner.hasPoliticalLink ? ' owner-pol-badge-flagged' : ''}">${esc(owner.politicalBadge)}</span>
        </div>
        <h3>${esc(owner.name)}</h3>
        <p class="owner-group-sub">${esc(owner.group)}</p>
      </header>

      <dl class="owner-meta-dl">
        <div><dt>Secteur / financement</dt><dd>${esc(owner.sector)}</dd></div>
        <div><dt>Directions &amp; dirigeants clés</dt><dd>${esc(owner.leadership)}</dd></div>
      </dl>

      <div class="owner-controlled">
        <p class="owner-sub-label">Médias contrôlés dans le comparateur (${controlledChannels.length + controlledPapers.length})</p>
        <div class="owner-media-chips">
          ${controlledChannels.map(ch => `<button type="button" class="owner-media-chip" data-open-media-kind="channel" data-open-media-name="${esc(ch.name)}" title="Voir les émissions de ${esc(ch.name)}">${esc(ch.name)} <small>${esc(ch.kind)}</small></button>`).join('')}
          ${controlledPapers.map(np => `<button type="button" class="owner-media-chip owner-media-chip-press" data-open-media-kind="newspaper" data-open-media-name="${esc(np.name)}" title="Voir la fiche presse de ${esc(np.name)}">${esc(np.name)} <small>${esc(np.kind)}</small></button>`).join('')}
        </div>
      </div>

      <div class="owner-pol-box${owner.hasPoliticalLink ? ' owner-pol-box-flagged' : ''}">
        <p class="owner-sub-label">Positionnement &amp; liens politiques documentés</p>
        <p>${esc(owner.politicalNote)}</p>
      </div>

      ${owner.sources?.length ? `<footer class="owner-sources">
        ${owner.sources.map(s => profileLink(s.url, s.label)).join(' · ')}
      </footer>` : ''}
    </article>`;
  }).join('') : '<div class="empty"><h3>Aucun propriétaire ou média ne correspond à ces filtres.</h3><p>Essayez d’élargir la recherche ou de sélectionner « Tous ».</p></div>';
}

function renderFeedView() {
  const text = $('#newsSearch').value.trim();
  const dateTo = $('#newsDateTo');
  const from = $('#newsDateFrom').valueAsNumber;
  const to = dateTo.valueAsNumber;
  const hasPeriod = !Number.isNaN(from) || !Number.isNaN(to);
  const invalidPeriod = from > to;
  const words = text ? normalize(text).split(/\s+/) : [];

  function matchesNews(item, format, ...fields) {
    if (newsCandidate && !item.people.includes(newsCandidate)) return false;
    if (selectedNewsFormats.size && !selectedNewsFormats.has(format)) return false;
    if (invalidPeriod) return false;
    if (hasPeriod) {
      const date = Date.parse(item.date);
      if (Number.isNaN(date) || date < from || date > to) return false;
    }
    if (!words.length) return true;

    const names = item.people.map(id => candidate(id)?.name ?? id);
    const content = normalize([item.title, format, ...names, ...fields].join(' '));
    return words.every(word => content.includes(word));
  }

  const articles = newsData.articles.filter(a => {
    const m = mediaInfo(a.media);
    const show = a.show ? showById.get(a.show) : null;
    return matchesNews(a, a.format, a.summary, m.name, show?.name ?? '');
  });
  const checks = newsData.factChecks.filter(f => matchesNews(f, 'Vérification', f.speaker, f.statement, f.verdict, f.check, f.context, ...f.sources.map(s => s.label)));

  for (const button of $('#newsFormats').querySelectorAll('[data-news-format]')) {
    const { newsFormat } = button.dataset;
    const pressed = newsFormat ? selectedNewsFormats.has(newsFormat) : !selectedNewsFormats.size;
    button.setAttribute('aria-pressed', String(pressed));
  }

  dateTo.setAttribute('aria-invalid', String(invalidPeriod));
  $('#newsDateError').hidden = !invalidPeriod;
  $('#resetNews').hidden = !(newsCandidate || selectedNewsFormats.size || text || hasPeriod);
  $('#articleCount').textContent = invalidPeriod ? '' : `${articles.length} publication${articles.length === 1 ? '' : 's'} · ${checks.length} déclaration${checks.length === 1 ? ' vérifiée' : 's vérifiées'}`;
  $('#newsEmpty').hidden = invalidPeriod || Boolean(articles.length || checks.length);
  $('#articles').hidden = !articles.length;
  $('#articles').innerHTML = articles.map(renderNewsArticle).join('');
  $('#newsChecks').hidden = !checks.length;
  $('#factChecks').innerHTML = checks.map(renderNewsCheck).join('');
}

function renderNewsArticle(article) {
  const media = mediaInfo(article.media);
  const show = article.show ? showById.get(article.show) : null;
  const tone = newsFormatStyles[article.format] ?? 'article';
  const yt = articleYouTubeUrl(article);
  const primaryUrl = yt ?? article.url;

  return `<article class="news-card" data-tone="${tone}">
    <div class="news-card-top">
      <span class="news-tag">${esc(article.format)}</span>
      ${article.date ? `<time datetime="${esc(article.date)}">${fmt(article.date)}</time>` : '<span>Date non précisée</span>'}
    </div>
    <p class="news-byline">${esc(media.name)}${show ? ' · ' + esc(show.name) : ''}</p>
    <h3>${profileLink(primaryUrl, article.title)}</h3>
    <p class="news-card-copy">${esc(article.summary)}</p>
    ${yt ? `<div class="news-card-media-cta">${renderYouTubeAction(article, true)}${article.url && article.url !== yt ? ` ${profileLink(article.url, 'Lire l’article')}` : ''}</div>` : ''}
    <ul class="news-card-people" aria-label="Candidats cités">${article.people.map(id => {
      const person = candidate(id);
      return person ? `<li style="--candidate:${esc(person.color)}">${esc(person.name)}</li>` : '';
    }).join('')}</ul>
  </article>`;
}

function renderNewsCheck(check) {
  return `<article class="news-card news-check-card" data-tone="check">
    <div class="news-card-top">
      <span class="news-tag">${esc(check.verdict)}</span>
      ${check.date ? `<time datetime="${esc(check.date)}">${fmt(check.date)}</time>` : ''}
    </div>
    <p class="news-byline">${esc(check.speaker)}</p>
    <h4>${esc(check.title)}</h4>
    <p class="news-statement">${esc(check.statement)}</p>
    <p class="news-card-copy">${esc(check.check)}</p>
    <details><summary>Comprendre le sujet</summary><p>${esc(check.context)}</p></details>
    <ul class="source-links">${check.sources.map(source => `<li>${profileLink(source.url, source.label)}</li>`).join('')}</ul>
  </article>`;
}

/* ===========================
   VOTES (LAZY)
   =========================== */
const votePositionsMeta = [
  { key: 'Pour', label: 'Pour', color: '#1f7a53', cls: 'pos-pour' },
  { key: 'Contre', label: 'Contre', color: '#c4453d', cls: 'pos-contre' },
  { key: 'Abstention', label: 'Abstention', color: '#cf8a29', cls: 'pos-abstention' },
  { key: 'Non-votant', label: 'Non-votant', color: '#7c8b85', cls: 'pos-nonvotant' }
];

const voteThemeRules = [
  ['Finances & budget', /\b(finances|budget|fiscal|impot|taxe|tva|pouvoir d'achat|plf|plfss|dette|recettes|depenses|tresor|financement de la securite)\b/],
  ['Travail & retraites', /\b(retraite|travail|emploi|salaire|smic|chomage|syndicat|entreprise|apprentissage|cotisation|pensions)\b/],
  ['Santé & solidarité', /\b(sante|hopital|medical|soins|securite sociale|handicap|solidarite|vieillissement|fin de vie|bioethique|famille|precarite)\b/],
  ['Sécurité & justice', /\b(securite|police|justice|penal|prison|delinquance|terrorisme|narcotrafic|gendarmerie|judiciaire|peine|crime)\b/],
  ['Immigration', /\b(immigration|asile|etranger|frontiere|nationalite|sejour|visa|expulsion|integration)\b/],
  ['Écologie & énergie', /\b(energie|climat|nucleaire|electricite|ecologie|environnement|eau|agriculture|agricole|transport|ferroviaire|renouvelable|carbone)\b/],
  ['Europe & international', /\b(europe|europeen|ukraine|defense|armee|militaire|international|traite|otan|outre-mer|diplomati)\b/],
  ['Institutions & éducation', /\b(constitution|election|electoral|parlement|motion de censure|education|ecole|universite|logement|collectivite|commune|territoir)\b/]
];

function classifyVoteTheme(title) {
  const n = normalize(title);
  for (const [label, re] of voteThemeRules) {
    if (re.test(n)) return label;
  }
  return 'Autres textes';
}

function renderCoherence(pairs) {
  if (!pairs.length) return '<p>Taux indisponible. Aucun rapprochement documenté dans ce corpus.</p>';
  const yes = pairs.filter(pair => pair.aligned).length;
  const pct = Math.round(100 * yes / pairs.length);
  return `<div class="coherence-meter">
      <p><strong>${pct} % de concordance</strong> · ${yes} sur ${pairs.length} rapprochement${pairs.length === 1 ? '' : 's'}. ${pairs.length === 1 ? 'Un seul rapprochement documenté.' : ''}</p>
      <meter max="100" value="${pct}" aria-label="Taux de concordance ${pct} %"></meter>
    </div>
    <ul class="record-list">${pairs.map(pair => `<li><h5>${esc(pair.title)} · <span class="vote-badge ${pair.aligned ? 'pos-pour' : 'pos-contre'}">${pair.aligned ? 'Concordant' : 'Écart'}</span></h5><p>${esc(pair.detail)}</p>
      ${profileLink(pair.program.url, pair.program.label)} · ${profileLink(pair.vote.url, pair.vote.label)}</li>`).join('')}</ul>`;
}

function renderVotesDashboard(rows, profile) {
  const total = rows.length;
  if (!total) return '<p class="aux-note">Aucun scrutin disponible.</p>';

  const counts = { Pour: 0, Contre: 0, Abstention: 0, 'Non-votant': 0 };
  const byYear = new Map();
  const byTheme = new Map();
  const legs = new Set();
  let minDate = rows[0].date, maxDate = rows[0].date;

  for (const r of rows) {
    counts[r.position] = (counts[r.position] || 0) + 1;
    if (r.date < minDate) minDate = r.date;
    if (r.date > maxDate) maxDate = r.date;
    if (r.legislature) legs.add(r.legislature);
    const yr = r.date.slice(0, 4);
    if (!byYear.has(yr)) byYear.set(yr, { total: 0, Pour: 0, Contre: 0, Abstention: 0, 'Non-votant': 0 });
    const yObj = byYear.get(yr);
    yObj.total++;
    yObj[r.position] = (yObj[r.position] || 0) + 1;

    if (!byTheme.has(r.theme)) byTheme.set(r.theme, { total: 0, Pour: 0, Contre: 0, Abstention: 0, 'Non-votant': 0 });
    const tObj = byTheme.get(r.theme);
    tObj.total++;
    tObj[r.position] = (tObj[r.position] || 0) + 1;
  }

  const fmtInt = new Intl.NumberFormat('fr-FR');
  const sortedYears = [...byYear.keys()].sort();
  const maxYearVal = Math.max(...sortedYears.map(y => byYear.get(y).total), 1);
  const sortedThemes = [...byTheme.entries()]
    .filter(([k]) => k !== 'Autres textes')
    .sort((a, b) => b[1].total - a[1].total);
  const otherTheme = byTheme.get('Autres textes');
  if (otherTheme && sortedThemes.length < 4) sortedThemes.push(['Autres textes', otherTheme]);

  const topPos = [...votePositionsMeta].sort((a, b) => (counts[b.key] || 0) - (counts[a.key] || 0))[0];
  const legLabel = legs.size ? [...legs].sort((a, b) => a - b).map(l => l + 'e').join(', ') + ' lég.' : 'Hors AN';
  const periodLabel = minDate.slice(0, 4) === maxDate.slice(0, 4) ? minDate.slice(0, 4) : `${minDate.slice(0, 4)} – ${maxDate.slice(0, 4)}`;

  // SVG Donut calculation (r=52, circumference = 2*pi*52 = 326.7256)
  const r = 52;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  const donutSegments = votePositionsMeta.map(m => {
    const val = counts[m.key] || 0;
    if (!val) return '';
    const len = (val / total) * circ;
    const seg = `<circle class="donut-seg" cx="70" cy="70" r="${r}" fill="none" stroke="${m.color}" stroke-width="18" stroke-dasharray="${len.toFixed(2)} ${(circ - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" data-chart-pos="${esc(m.key)}"><title>${m.label} : ${fmtInt.format(val)} (${percent.format(val / total)})</title></circle>`;
    offset += len;
    return seg;
  }).join('');

  const coh = profile.coherence || [];
  const cohValue = coh.length ? `${Math.round(100 * coh.filter(c => c.aligned).length / coh.length)} %` : '—';
  const cohSub = coh.length ? `${coh.filter(c => c.aligned).length}/${coh.length} rapprochement${coh.length > 1 ? 's' : ''}` : 'Non documentée';

  return `
    <div class="votes-kpis">
      <div class="vote-kpi"><span>Scrutins recensés</span><strong>${fmtInt.format(total)}</strong><small>${esc(legLabel)}</small></div>
      <div class="vote-kpi"><span>Période couverte</span><strong>${esc(periodLabel)}</strong><small>Du ${fmt(minDate)} au ${fmt(maxDate)}</small></div>
      <div class="vote-kpi"><span>Position majoritaire</span><strong class="${topPos.cls}-text">${percent.format((counts[topPos.key] || 0) / total)}</strong><small>${esc(topPos.label)} (${fmtInt.format(counts[topPos.key] || 0)})</small></div>
      <div class="vote-kpi"><span>Concordance</span><strong>${esc(cohValue)}</strong><small>${esc(cohSub)}</small></div>
    </div>

    <div class="votes-charts-grid">
      <section class="vote-chart-card" aria-label="Répartition des positions de vote">
        <h5>Répartition des votes</h5>
        <div class="donut-wrap">
          <svg class="vote-donut" viewBox="0 0 140 140" role="img" aria-label="Répartition : ${counts.Pour} Pour, ${counts.Contre} Contre, ${counts.Abstention} Abstentions">
            <circle cx="70" cy="70" r="${r}" fill="none" stroke="#e9efea" stroke-width="18"></circle>
            <g transform="rotate(-90 70 70)">${donutSegments}</g>
            <text x="70" y="67" text-anchor="middle" class="donut-total">${fmtInt.format(total)}</text>
            <text x="70" y="83" text-anchor="middle" class="donut-sub">scrutin${total > 1 ? 's' : ''}</text>
          </svg>
          <ul class="donut-legend">
            ${votePositionsMeta.filter(m => (counts[m.key] || 0) > 0).map(m => {
              const val = counts[m.key] || 0;
              return `<li><button type="button" class="donut-legend-btn" data-chart-pos="${esc(m.key)}" title="Filtrer les scrutins : ${esc(m.label)}">
                <span class="vote-swatch" style="background:${m.color}"></span>
                <span class="donut-legend-label">${esc(m.label)}</span>
                <strong>${fmtInt.format(val)}</strong>
                <small>${percent.format(val / total)}</small>
              </button></li>`;
            }).join('')}
          </ul>
        </div>
      </section>

      <section class="vote-chart-card" aria-label="Activité de vote par année">
        <h5>Scrutins par année <small class="chart-hint">Cliquer pour filtrer</small></h5>
        <div class="year-chart">
          ${sortedYears.map(yr => {
            const yObj = byYear.get(yr);
            const hPct = Math.max(8, Math.round((yObj.total / maxYearVal) * 100));
            return `<button type="button" class="year-col" data-chart-year="${esc(yr)}" title="${yr} : ${yObj.total} scrutins (${yObj.Pour} Pour, ${yObj.Contre} Contre, ${yObj.Abstention} Abst.)">
              <span class="year-count">${yObj.total}</span>
              <span class="year-bar-track">
                <span class="year-bar" style="height:${hPct}%">
                  ${votePositionsMeta.map(m => {
                    const v = yObj[m.key] || 0;
                    return v ? `<i style="flex-grow:${v};background:${m.color}"></i>` : '';
                  }).join('')}
                </span>
              </span>
              <span class="year-label">${esc(yr)}</span>
            </button>`;
          }).join('')}
        </div>
      </section>
    </div>

    ${sortedThemes.length ? `<section class="vote-chart-card vote-themes-card" aria-label="Répartition par thème législatif">
      <h5>Grands thèmes législatifs <small class="chart-hint">Cliquer sur un thème pour afficher les scrutins correspondants</small></h5>
      <ul class="theme-bars-list">
        ${sortedThemes.map(([label, tObj]) => `<li>
          <button type="button" class="theme-bar-btn" data-chart-theme="${esc(label)}">
            <span class="theme-bar-head"><strong>${esc(label)}</strong><span>${fmtInt.format(tObj.total)} scrutin${tObj.total > 1 ? 's' : ''}</span></span>
            <span class="theme-stack-bar" aria-hidden="true">
              ${votePositionsMeta.map(m => {
                const v = tObj[m.key] || 0;
                return v ? `<i style="flex-grow:${v};background:${m.color}" title="${m.label} : ${v}"></i>` : '';
              }).join('')}
            </span>
            <span class="theme-bar-nums">
              ${tObj.Pour ? `<em class="pos-pour-text">${tObj.Pour} Pour</em>` : ''}
              ${tObj.Contre ? `<em class="pos-contre-text">${tObj.Contre} Contre</em>` : ''}
              ${tObj.Abstention ? `<em class="pos-abstention-text">${tObj.Abstention} Abst.</em>` : ''}
            </span>
          </button>
        </li>`).join('')}
      </ul>
    </section>` : ''}`;
}

function wireVotes(person, profile) {
  const root = $('#candidateVotes');
  const dashboard = $('#votesDashboard');
  if (!root || !dashboard) return;

  const queryInput = root.querySelector('[data-vote-query]');
  const position = root.querySelector('[data-vote-position]');
  const yearSelect = root.querySelector('[data-vote-year]');
  const themeSelect = root.querySelector('[data-vote-theme]');
  const resetBtn = root.querySelector('[data-vote-reset]');
  const status = root.querySelector('[data-vote-status]');
  const summaryCount = root.querySelector('[data-vote-summary-count]');
  const results = root.querySelector('[data-vote-records]');
  const more = root.querySelector('[data-vote-more]');
  let rows = null, limit = 15;

  function display() {
    if (!rows) return;
    const q = normalize(queryInput.value.trim());
    const posVal = position.value;
    const yrVal = yearSelect.value;
    const thVal = themeSelect.value;
    const found = rows.filter(row =>
      (!posVal || row.position === posVal) &&
      (!yrVal || row.date.startsWith(yrVal)) &&
      (!thVal || row.theme === thVal) &&
      (!q || normalize([row.title, row.label, row.date, row.theme].join(' ')).includes(q))
    );
    const hasFilter = Boolean(q || posVal || yrVal || thVal);
    resetBtn.hidden = !hasFilter;
    status.textContent = `${found.length.toLocaleString('fr-FR')} scrutin${found.length === 1 ? '' : 's'}${hasFilter ? ` sur ${rows.length.toLocaleString('fr-FR')}` : ''}`;
    const posCls = p => votePositionsMeta.find(m => m.key === p)?.cls ?? 'pos-nonvotant';
    results.innerHTML = found.length
      ? found.slice(0, limit).map(row => `<li>
          <p class="aux-meta"><span>${fmt(row.date)}</span> · <span class="vote-badge ${posCls(row.position)}">${esc(row.position)}</span> · <span class="vote-theme-tag">${esc(row.theme)}</span></p>
          <h5>${esc(row.title)}</h5>
          ${profileLink(row.url, row.label)}
        </li>`).join('')
      : '<li class="aux-note">Aucun scrutin ne correspond aux filtres actifs.</li>';
    more.hidden = found.length <= limit;
  }

  const filter = () => { limit = 15; display(); };
  queryInput.addEventListener('input', filter);
  position.addEventListener('change', filter);
  yearSelect.addEventListener('change', filter);
  themeSelect.addEventListener('change', filter);
  resetBtn.addEventListener('click', () => {
    queryInput.value = '';
    position.value = '';
    yearSelect.value = '';
    themeSelect.value = '';
    filter();
  });
  more.addEventListener('click', () => { limit += 20; display(); });

  // Interactive chart clicks filter and expand details smoothly
  dashboard.addEventListener('click', event => {
    const posBtn = event.target.closest('[data-chart-pos]');
    const yearBtn = event.target.closest('[data-chart-year]');
    const themeBtn = event.target.closest('[data-chart-theme]');
    if (!posBtn && !yearBtn && !themeBtn) return;

    if (posBtn) position.value = posBtn.dataset.chartPos;
    if (yearBtn) yearSelect.value = yearBtn.dataset.chartYear;
    if (themeBtn) themeSelect.value = themeBtn.dataset.chartTheme;

    root.open = true;
    filter();
    root.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  // Load votes immediately for the dashboard charts
  (async () => {
    try {
      const records = profile.hasAssemblyVotes ? await loadDataset('votes') : [];
      if (activeProfile !== person.id || activeProfileTab !== 'votes') return;
      rows = records.filter(row => row[4][person.id]).map(([legislature, number, date, title, positions]) => ({
        legislature,
        date,
        title,
        position: positions[person.id],
        theme: classifyVoteTheme(title),
        label: `Assemblée nationale · ${legislature}e législature · Scrutin n°${number}`,
        url: `https://www.assemblee-nationale.fr/dyn/${legislature}/scrutins/${number}`
      })).concat((profilesData.otherVotes[person.id] ?? []).map(v => ({
        ...v,
        theme: classifyVoteTheme(v.title)
      }))).sort((a, b) => b.date.localeCompare(a.date));

      const years = [...new Set(rows.map(r => r.date.slice(0, 4)))].sort((a, b) => b.localeCompare(a));
      yearSelect.innerHTML = '<option value="">Toutes</option>' + years.map(y => `<option value="${esc(y)}">${esc(y)}</option>`).join('');
      const themes = [...new Set(rows.map(r => r.theme))].sort((a, b) => a.localeCompare(b, 'fr'));
      themeSelect.innerHTML = '<option value="">Tous les thèmes</option>' + themes.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');

      if (summaryCount) summaryCount.textContent = `(${rows.length.toLocaleString('fr-FR')})`;
      dashboard.innerHTML = renderVotesDashboard(rows, profile);
      display();
    } catch {
      if (activeProfile !== person.id || activeProfileTab !== 'votes') return;
      dashboard.innerHTML = '<p class="aux-note">Les scrutins sont indisponibles pour le moment. Rechargez la page pour réessayer.</p>';
    }
  })();
}

/* ===========================
   LAZY LOAD: SONDAGES 2027
   =========================== */
let pollsPeriod = 'all';
let pollsInstitute = 'all';
let pollsScenario = 'all';
let pollsHighlightCandidate = '';
const pollsVisibleInChart = new Set(['lepen', 'melenchon', 'glucksmann', 'philippe', 'lisnard', 'attal']);

function ensurePollsLoaded() {
  if (pollsReady) {
    renderPolls();
    return Promise.resolve();
  }
  $('#pollsRanking').innerHTML = '<div class="empty">Chargement des sondages présidentielle 2027…</div>';
  return loadDataset('polls').then(d => {
    pollsData = d;
    if (!pollsReady) {
      pollsReady = true;
      setupPolls();
    } else {
      renderPolls();
    }
  }).catch(() => {
    $('#pollsRanking').innerHTML = '<div class="empty">Les sondages n’ont pas pu être chargés. Rechargez la page.</div>';
  });
}

function setupPolls() {
  $('#pollsMethodText').textContent = pollsData.methodNote || '';
  const institutes = [...new Set(pollsData.polls.map(p => p.institute))].sort((a, b) => a.localeCompare(b, 'fr'));
  $('#pollsInstituteFilters').innerHTML = '<button type="button" class="news-chip" data-polls-inst="all" aria-pressed="true">Tous (' + institutes.length + ')</button>' +
    institutes.map(inst => `<button type="button" class="news-chip" data-polls-inst="${esc(inst)}" aria-pressed="false">${esc(inst)}</button>`).join('');

  $('#pollsPeriodFilters').addEventListener('click', e => {
    const btn = e.target.closest('[data-polls-period]');
    if (!btn) return;
    pollsPeriod = btn.dataset.pollsPeriod;
    for (const b of $('#pollsPeriodFilters').querySelectorAll('[data-polls-period]')) {
      b.setAttribute('aria-pressed', String(b.dataset.pollsPeriod === pollsPeriod));
    }
    renderPolls();
  });

  $('#pollsInstituteFilters').addEventListener('click', e => {
    const btn = e.target.closest('[data-polls-inst]');
    if (!btn) return;
    pollsInstitute = btn.dataset.pollsInst;
    for (const b of $('#pollsInstituteFilters').querySelectorAll('[data-polls-inst]')) {
      b.setAttribute('aria-pressed', String(b.dataset.pollsInst === pollsInstitute));
    }
    renderPolls();
  });

  $('#pollsScenarioFilters').addEventListener('click', e => {
    const btn = e.target.closest('[data-polls-scenario]');
    if (!btn) return;
    pollsScenario = btn.dataset.pollsScenario;
    for (const b of $('#pollsScenarioFilters').querySelectorAll('[data-polls-scenario]')) {
      b.setAttribute('aria-pressed', String(b.dataset.pollsScenario === pollsScenario));
    }
    renderPolls();
  });

  $('#resetPolls').addEventListener('click', () => {
    pollsPeriod = 'all';
    pollsInstitute = 'all';
    pollsScenario = 'all';
    pollsHighlightCandidate = '';
    for (const b of $('#pollsPeriodFilters').querySelectorAll('[data-polls-period]')) b.setAttribute('aria-pressed', String(b.dataset.pollsPeriod === 'all'));
    for (const b of $('#pollsInstituteFilters').querySelectorAll('[data-polls-inst]')) b.setAttribute('aria-pressed', String(b.dataset.pollsInst === 'all'));
    for (const b of $('#pollsScenarioFilters').querySelectorAll('[data-polls-scenario]')) b.setAttribute('aria-pressed', String(b.dataset.pollsScenario === 'all'));
    renderPolls();
  });

  $('#sondages').addEventListener('click', e => {
    const openProfile = e.target.closest('[data-open-candidate-profile]');
    if (openProfile) {
      openCandidate(openProfile.dataset.openCandidateProfile);
      return;
    }
    const presetBtn = e.target.closest('[data-poll-chart-preset]');
    if (presetBtn) {
      const ids = (presetBtn.dataset.pollChartIds || '').split(',').filter(Boolean);
      if (ids.length) {
        pollsVisibleInChart.clear();
        for (const id of ids) pollsVisibleInChart.add(id);
        pollsHighlightCandidate = '';
        renderPolls();
      }
      return;
    }
    const toggleChart = e.target.closest('[data-poll-chart-toggle]');
    if (toggleChart) {
      const cid = toggleChart.dataset.pollChartToggle;
      if (pollsVisibleInChart.has(cid)) {
        if (pollsVisibleInChart.size > 1) pollsVisibleInChart.delete(cid);
      } else {
        pollsVisibleInChart.add(cid);
      }
      renderPolls();
      return;
    }
    const hlBtn = e.target.closest('[data-poll-highlight]');
    if (hlBtn) {
      const cid = hlBtn.dataset.pollHighlight;
      pollsHighlightCandidate = pollsHighlightCandidate === cid ? '' : cid;
      if (pollsHighlightCandidate) pollsVisibleInChart.add(cid);
      renderPolls();
    }
  });

  renderPolls();
}

function formatPollRange(oldestDate, newestDate) {
  if (!oldestDate || !newestDate) return 'Toute la période';
  const d1 = new Date(oldestDate + 'T12:00:00');
  const d2 = new Date(newestDate + 'T12:00:00');
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  const m1 = cap(d1.toLocaleDateString('fr-FR', { month: 'short' }));
  const m2 = d2.toLocaleDateString('fr-FR', { month: 'short' });
  const y1 = d1.getFullYear(), y2 = d2.getFullYear();
  if (y1 === y2 && m1.toLowerCase() === m2.toLowerCase()) return `${m1} ${y2}`;
  if (y1 === y2) return `${m1}–${m2} ${y2}`;
  return `${m1} ${y1} – ${m2} ${y2}`;
}

function renderPolls() {
  const allPolls = [...pollsData.polls].sort((a, b) => b.date.localeCompare(a.date));
  const latestMs = allPolls.length ? Date.parse(allPolls[0].date) : Date.now();
  const cutoff30d = latestMs - 30 * 86400000;
  const fmt1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  // Editorial Polls Hero Banner + Latest Poll Glass Card
  const heroEl = $('#pollsHero');
  if (heroEl && allPolls.length) {
    const latest = allPolls[0];
    const allInstCount = new Set(allPolls.map(p => p.institute)).size;
    const latestTop3 = Object.entries(latest.scores || {})
      .filter(([cid]) => !hiddenCandidates.has(cid))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
    heroEl.innerHTML = `<div class="polls-hero-bento">
      <div class="polls-hero-copy">
        <p class="bento-kicker"><span class="bento-live-dot" aria-hidden="true"></span>BAROMÈTRE D’INTENTIONS DE VOTE · 1ER TOUR 2027</p>
        <h2 id="pollsTitle">Qui monte, <em>qui descend ?</em></h2>
        <p class="polls-hero-lead">Agrégation transparente des enquêtes publiées auprès de la Commission des sondages : moyennes glissantes, tendances récentes et courbes comparatives multi-instituts.</p>
        <div class="polls-hero-stats">
          <span><strong>${allPolls.length}</strong> sondages recensés</span>
          <span><strong>${allInstCount}</strong> instituts</span>
          <span>Mis à jour le <strong>${esc(fmt(pollsData.updated || latest.date))}</strong></span>
        </div>
      </div>
      <aside class="polls-latest-glass" aria-label="Dernier sondage publié">
        <div class="polls-latest-top">
          <span class="polls-latest-badge">Dernier sondage</span>
          <time>${esc(latest.fieldwork)}</time>
        </div>
        <h3>${esc(latest.institute)} <span>pour ${esc(latest.sponsor)}</span></h3>
        <p class="polls-latest-meta">${latest.sample.toLocaleString('fr-FR')} inscrits · Marge ${esc(latest.margin)}</p>
        <ol class="polls-latest-top3">
          ${latestTop3.map(([cid, score], i) => {
            const p = candidate(cid);
            if (!p) return '';
            return `<li>
              <span class="polls-latest-rank">#${i + 1}</span>
              <span class="polls-latest-dot" style="background:${esc(p.color)}"></span>
              <span class="polls-latest-name">${esc(p.name)}</span>
              <strong>${fmt1.format(score)} %</strong>
            </li>`;
          }).join('')}
        </ol>
        <div class="polls-latest-links">
          ${latest.source?.url ? `<a href="${esc(latest.source.url)}" target="_blank" rel="noopener noreferrer">Rapport / Source ↗</a>` : ''}
          ${latest.notice?.url ? `<a href="${esc(latest.notice.url)}" target="_blank" rel="noopener noreferrer">Notice officielle ↗</a>` : ''}
        </div>
      </aside>
    </div>`;
  }

  const filtered = allPolls.filter(p => {
    if (pollsPeriod === '30d' && Date.parse(p.date) < cutoff30d) return false;
    if (pollsInstitute !== 'all' && p.institute !== pollsInstitute) return false;
    if (pollsScenario !== 'all' && p.scenario !== pollsScenario) return false;
    return true;
  });

  const hasFilter = pollsPeriod !== 'all' || pollsInstitute !== 'all' || pollsScenario !== 'all' || Boolean(pollsHighlightCandidate);
  $('#resetPolls').hidden = !hasFilter;
  const instSet = new Set(filtered.map(p => p.institute));
  $('#pollsSummary').textContent = filtered.length
    ? `${filtered.length} sondage${filtered.length > 1 ? 's' : ''} sélectionné${filtered.length > 1 ? 's' : ''} (${instSet.size} institut${instSet.size > 1 ? 's' : ''}) · du ${fmt(filtered[filtered.length - 1].date)} au ${fmt(filtered[0].date)}`
    : 'Aucun sondage ne correspond à ces filtres.';

  if (!filtered.length) {
    $('#pollsRanking').innerHTML = '<div class="empty"><h3>Aucun sondage dans cette sélection.</h3><p>Essayez d’élargir la période, l’institut ou le scénario.</p></div>';
    $('#pollsChart').innerHTML = '';
    $('#pollsList').innerHTML = '';
    return;
  }

  // Compute averages & trend deltas per candidate across filtered polls (filtered is newest-first)
  const stats = new Map();
  let hiddenInPolls = 0;
  const hiddenPollIds = new Set();
  for (const poll of filtered) {
    for (const [cid, val] of Object.entries(poll.scores)) {
      if (hiddenCandidates.has(cid)) {
        hiddenPollIds.add(cid);
        continue;
      }
      if (!stats.has(cid)) stats.set(cid, { cid, values: [], latest: null, latestDate: '' });
      const s = stats.get(cid);
      s.values.push(val);
      if (poll.date >= s.latestDate) {
        s.latestDate = poll.date;
        s.latest = val;
      }
    }
  }
  hiddenInPolls = hiddenPollIds.size;
  const ranked = [...stats.values()].map(s => {
    const sum = s.values.reduce((a, b) => a + b, 0);
    let delta = null;
    if (s.values.length >= 4) {
      const recentAvg = s.values.slice(0, 3).reduce((a, b) => a + b, 0) / 3;
      const olderVals = s.values.slice(3);
      const olderAvg = olderVals.reduce((a, b) => a + b, 0) / olderVals.length;
      delta = recentAvg - olderAvg;
    } else if (s.values.length >= 2) {
      delta = s.values[0] - s.values[s.values.length - 1];
    }
    return {
      ...s,
      avg: sum / s.values.length,
      min: Math.min(...s.values),
      max: Math.max(...s.values),
      count: s.values.length,
      delta
    };
  }).sort((a, b) => b.avg - a.avg || b.count - a.count);

  const maxAvg = Math.max(...ranked.map(r => r.avg), 35);
  const periodPillLabel = pollsPeriod === '30d'
    ? '30 derniers jours'
    : formatPollRange(filtered[filtered.length - 1].date, filtered[0].date);

  // 1. Ranking block
  $('#pollsRanking').innerHTML = `<section class="polls-panel-card" aria-label="Classement moyen des intentions de vote">
    <div class="polls-panel-head">
      <div>
        <h3>Classement moyen · 1er tour</h3>
        <p class="aux-note">Moyenne sur ${filtered.length} sondage${filtered.length > 1 ? 's' : ''} + tendance récente. Cliquez sur un candidat pour mettre sa courbe en avant.${hiddenInPolls ? ` <strong>(${hiddenInPolls} personnalité${hiddenInPolls > 1 ? 's' : ''} masquée${hiddenInPolls > 1 ? 's' : ''} via vos préférences ⚙)</strong>` : ''}</p>
      </div>
      <span class="polls-period-pill">${esc(periodPillLabel)}</span>
    </div>
    <ol class="polls-rank-list">
      ${ranked.map((row, idx) => {
        const person = candidate(row.cid);
        if (!person) return '';
        const pctWidth = Math.max(2, (row.avg / maxAvg) * 100);
        const isHl = pollsHighlightCandidate === row.cid;
        const rangeTxt = row.min === row.max ? `${fmt1.format(row.min)} %` : `${fmt1.format(row.min)}–${fmt1.format(row.max)} %`;
        let deltaHtml = '';
        if (row.delta !== null) {
          if (row.delta >= 0.3) {
            deltaHtml = `<span class="poll-rank-delta is-up" title="Tendance récente par rapport au début de la période">▲ +${fmt1.format(row.delta)}</span>`;
          } else if (row.delta <= -0.3) {
            deltaHtml = `<span class="poll-rank-delta is-down" title="Tendance récente par rapport au début de la période">▼ ${fmt1.format(row.delta)}</span>`;
          } else {
            deltaHtml = `<span class="poll-rank-delta is-flat" title="Stable sur la période">• 0,0</span>`;
          }
        }
        const cutoff = idx === 1 ? '<li class="polls-cutoff" aria-hidden="true"><span>Seuil indicatif de qualification au 2nd tour (2 premiers)</span></li>' : '';
        return `<li class="poll-rank-item${isHl ? ' is-highlighted' : ''}${candStatusClass(person)}">
          <button type="button" class="poll-rank-main" data-poll-highlight="${esc(row.cid)}" aria-pressed="${isHl}">
            <span class="poll-rank-num">#${idx + 1}</span>
            ${profilePortrait(person, true)}
            <span class="poll-rank-info">
              <strong>${esc(person.name)}${statusChipHtml(person)}</strong>
              <small>${esc(person.party)}</small>
            </span>
            <span class="poll-rank-bar-wrap">
              <span class="poll-rank-track" aria-hidden="true">
                <span class="poll-rank-fill" style="width:${pctWidth.toFixed(1)}%;background:${esc(person.color)}"></span>
              </span>
              <span class="poll-rank-meta">${rangeTxt} · ${row.count}/${filtered.length}</span>
            </span>
            <span class="poll-rank-metrics">
              <span class="poll-rank-score">${fmt1.format(row.avg)} %</span>
              ${deltaHtml}
            </span>
          </button>
          <button type="button" class="poll-profile-link" data-open-candidate-profile="${esc(row.cid)}" title="Voir la fiche de ${esc(person.name)}">Fiche →</button>
        </li>${cutoff}`;
      }).join('')}
    </ol>
  </section>`;

function buildMonotoneSvgPath(pts) {
  if (!pts.length) return '';
  if (pts.length === 1) return `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  if (pts.length === 2) return `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)} L${pts[1].x.toFixed(1)},${pts[1].y.toFixed(1)}`;
  const n = pts.length;
  const dx = [], dy = [], m = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1].x - pts[i].x;
    dy[i] = pts[i + 1].y - pts[i].y;
    m[i] = dx[i] !== 0 ? dy[i] / dx[i] : 0;
  }
  const t = new Array(n).fill(0);
  t[0] = m[0];
  t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) {
      t[i] = 0;
    } else {
      t[i] = (m[i - 1] + m[i]) / 2;
    }
  }
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
    } else {
      const a = t[i] / m[i];
      const b = t[i + 1] / m[i];
      const s = a * a + b * b;
      if (s > 9) {
        const k = 3 / Math.sqrt(s);
        t[i] = k * a * m[i];
        t[i + 1] = k * b * m[i];
      }
    }
  }
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    const c1x = pts[i].x + h;
    const c1y = pts[i].y + t[i] * h;
    const c2x = pts[i + 1].x - h;
    const c2y = pts[i + 1].y - t[i + 1] * h;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${pts[i + 1].x.toFixed(1)},${pts[i + 1].y.toFixed(1)}`;
  }
  return d;
}

  // 2. SVG Evolution Chart (daily-averaged monotone spline + anti-collision end labels + interactive hover tooltip)
  const chrono = [...filtered].sort((a, b) => a.date.localeCompare(b.date));
  const chartCandidates = ranked.slice(0, 10).map(r => r.cid);
  const top4Ids = chartCandidates.slice(0, 4);
  const activeSeries = chartCandidates.filter(cid => pollsVisibleInChart.has(cid));
  const uniqueDates = [...new Set(chrono.map(p => p.date))];

  if (uniqueDates.length >= 2) {
    const W = 980, H = 360, padL = 52, padR = 178, padT = 22, padB = 40;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const times = uniqueDates.map(d => Date.parse(d));
    const minT = Math.min(...times), maxT = Math.max(...times);
    const spanT = Math.max(maxT - minT, 86400000);

    // Group polls by date to avoid vertical zigzags when 2+ institutes publish on the same date
    const pollsByDate = new Map();
    for (const d of uniqueDates) pollsByDate.set(d, []);
    for (const p of chrono) pollsByDate.get(p.date).push(p);

    const activeMaxVal = Math.max(
      30,
      ...activeSeries.flatMap(cid => chrono.map(p => p.scores[cid] || 0))
    );
    const maxY = Math.min(50, Math.max(35, Math.ceil((activeMaxVal + 2) / 5) * 5));
    const xOf = dateStr => padL + ((Date.parse(dateStr) - minT) / spanT) * plotW;
    const yOf = val => padT + plotH - (Math.min(Math.max(val, 0), maxY) / maxY) * plotH;

    const ySteps = [];
    for (let v = 0; v <= maxY; v += 5) ySteps.push(v);
    const gridLines = ySteps.map(v => {
      const y = yOf(v);
      const isMajor = v % 10 === 0;
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" class="polls-grid-line${isMajor ? ' is-major' : ''}" stroke-dasharray="${v === 0 ? '' : isMajor ? '4 4' : '2 5'}"/>
        ${isMajor ? `<text x="${padL - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="polls-axis-text">${v} %</text>` : ''}`;
    }).join('');

    // Evenly spaced readable date ticks (max 6)
    const tickIndexes = uniqueDates.length <= 6
      ? uniqueDates.map((_, i) => i)
      : [0, 1, 2, 3, 4, 5].map(k => Math.round((k * (uniqueDates.length - 1)) / 5));
    const chosenTickIdx = [...new Set(tickIndexes)];
    const xTicks = chosenTickIdx.map(i => {
      const d = uniqueDates[i];
      const x = xOf(d);
      const lbl = new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
      return `<line x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${padT + plotH}" class="polls-vgrid-line"/>
        <text x="${x.toFixed(1)}" y="${H - 12}" text-anchor="middle" class="polls-axis-text">${esc(lbl)}</text>`;
    }).join('');

    // Build daily-averaged series & collect end labels for anti-collision layout
    const seriesModels = [];
    const endLabels = [];
    for (const cid of activeSeries) {
      const person = candidate(cid);
      if (!person) continue;
      const dailyPts = [];
      const rawDots = [];
      for (const d of uniqueDates) {
        const dayPolls = pollsByDate.get(d).filter(p => p.scores[cid] !== undefined);
        if (!dayPolls.length) continue;
        const avgDay = dayPolls.reduce((sum, p) => sum + p.scores[cid], 0) / dayPolls.length;
        const x = xOf(d);
        dailyPts.push({ x, y: yOf(avgDay), val: avgDay, date: d, polls: dayPolls });
        if (dayPolls.length > 1) {
          for (const p of dayPolls) {
            rawDots.push({ x, y: yOf(p.scores[cid]), val: p.scores[cid], poll: p });
          }
        }
      }
      if (!dailyPts.length) continue;
      const lastPt = dailyPts[dailyPts.length - 1];
      seriesModels.push({ cid, person, dailyPts, rawDots, lastPt });
      endLabels.push({
        cid,
        person,
        anchorX: lastPt.x,
        anchorY: lastPt.y,
        y: lastPt.y,
        val: lastPt.val,
        shortName: candidateLastName(person)
      });
    }

    // Iterative anti-collision relaxation for right-hand labels
    endLabels.sort((a, b) => a.y - b.y);
    const minGap = 21;
    const minYBound = padT + 8;
    const maxYBound = padT + plotH - 6;
    for (let iter = 0; iter < 14; iter++) {
      for (let i = 1; i < endLabels.length; i++) {
        const diff = endLabels[i].y - endLabels[i - 1].y;
        if (diff < minGap) {
          const push = (minGap - diff) / 2;
          endLabels[i - 1].y -= push;
          endLabels[i].y += push;
        }
      }
      for (const lbl of endLabels) {
        lbl.y = Math.max(minYBound, Math.min(maxYBound, lbl.y));
      }
    }
    const labelByCid = new Map(endLabels.map(l => [l.cid, l]));

    const seriesSvg = seriesModels.map(({ cid, person, dailyPts, rawDots }) => {
      const dimmed = pollsHighlightCandidate && pollsHighlightCandidate !== cid;
      const isHl = pollsHighlightCandidate === cid;
      const strokeW = isHl ? 3.8 : 2.8;
      const opacity = dimmed ? 0.16 : 1;
      const dAttr = buildMonotoneSvgPath(dailyPts);
      const lbl = labelByCid.get(cid);
      const labelX = W - padR + 18;
      return `<g class="polls-series-group" data-series-cid="${esc(cid)}" opacity="${opacity}">
        ${dailyPts.length > 1 ? `<path d="${dAttr}" fill="none" class="polls-line-halo" stroke-width="${strokeW + 3.4}" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${dAttr}" fill="none" stroke="${esc(person.color)}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
        ${rawDots.map(pt => `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="2.8" fill="${esc(person.color)}" opacity="0.32"/>`).join('')}
        ${dailyPts.map(pt => `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${isHl ? 5.2 : 4.1}" fill="${esc(person.color)}" class="polls-point-dot" stroke-width="1.8"/>`).join('')}
        ${lbl ? `<path d="M${(lbl.anchorX + 6).toFixed(1)},${lbl.anchorY.toFixed(1)} L${(W - padR + 6).toFixed(1)},${lbl.anchorY.toFixed(1)} L${(labelX - 5).toFixed(1)},${lbl.y.toFixed(1)}" fill="none" stroke="${esc(person.color)}" stroke-width="1.15" stroke-dasharray="2 2" opacity="0.55"/>
        <circle cx="${(labelX - 2).toFixed(1)}" cy="${lbl.y.toFixed(1)}" r="3.4" fill="${esc(person.color)}"/>
        <text x="${(labelX + 7).toFixed(1)}" y="${(lbl.y + 4).toFixed(1)}" class="polls-end-label" fill="${esc(person.color)}">${esc(lbl.shortName)} <tspan class="polls-end-val">${fmt1.format(lbl.val)} %</tspan></text>` : ''}
      </g>`;
    }).join('');

    const isTop4Active = activeSeries.length === top4Ids.length && top4Ids.every(id => pollsVisibleInChart.has(id));
    const isAllActive = activeSeries.length === chartCandidates.length;

    $('#pollsChart').innerHTML = `<section class="polls-panel-card polls-chart-card" aria-label="Évolution des intentions de vote dans le temps">
      <div class="polls-panel-head">
        <div>
          <h3>Évolution dans le temps</h3>
          <p class="aux-note">Courbes lissées par date (moyenne journalière si plusieurs instituts publient le même jour). Survolez le graphique pour consulter le détail par institut.</p>
        </div>
        <div class="polls-chart-presets" role="group" aria-label="Sélection rapide des courbes">
          <button type="button" class="sort-pill" data-poll-chart-preset="top4" data-poll-chart-ids="${esc(top4Ids.join(','))}" aria-pressed="${isTop4Active}">Top 4</button>
          <button type="button" class="sort-pill" data-poll-chart-preset="all" data-poll-chart-ids="${esc(chartCandidates.join(','))}" aria-pressed="${isAllActive}">Tous (${chartCandidates.length})</button>
        </div>
      </div>
      <div class="polls-chart-legend" role="group" aria-label="Afficher ou masquer un candidat sur la courbe">
        ${chartCandidates.map(cid => {
          const person = candidate(cid);
          if (!person) return '';
          const on = pollsVisibleInChart.has(cid);
          return `<button type="button" class="poll-legend-chip" data-poll-chart-toggle="${esc(cid)}" aria-pressed="${on}" style="--candidate:${esc(person.color)}">
            <i></i><span>${esc(person.name)}</span>
          </button>`;
        }).join('')}
      </div>
      <div class="polls-svg-wrap" id="pollsSvgWrap">
        <svg class="polls-svg" id="pollsEvolutionSvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbe d’évolution des intentions de vote 2026">
          ${gridLines}
          ${xTicks}
          <line id="pollsCrosshair" class="polls-crosshair" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" hidden/>
          ${seriesSvg}
          <rect id="pollsHoverHit" x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair"/>
        </svg>
        <div id="pollsTooltip" class="polls-tooltip" hidden></div>
      </div>
    </section>`;

    // Interactive hover/tap crosshair & rich tooltip
    const svgEl = $('#pollsEvolutionSvg');
    const hitEl = $('#pollsHoverHit');
    const crossEl = $('#pollsCrosshair');
    const tipEl = $('#pollsTooltip');
    const wrapEl = $('#pollsSvgWrap');
    if (svgEl && hitEl && crossEl && tipEl && wrapEl) {
      const datePoints = uniqueDates.map(d => ({ date: d, x: xOf(d), polls: pollsByDate.get(d) }));
      const showDateTooltip = clientX => {
        const rect = svgEl.getBoundingClientRect();
        if (!rect.width) return;
        const svgX = ((clientX - rect.left) / rect.width) * W;
        let nearest = datePoints[0];
        let bestDist = Infinity;
        for (const dp of datePoints) {
          const dist = Math.abs(dp.x - svgX);
          if (dist < bestDist) {
            bestDist = dist;
            nearest = dp;
          }
        }
        crossEl.setAttribute('x1', nearest.x.toFixed(1));
        crossEl.setAttribute('x2', nearest.x.toFixed(1));
        crossEl.hidden = false;

        const dateLabel = new Date(nearest.date + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
        const instNames = [...new Set(nearest.polls.map(p => p.institute))].join(' · ');
        const rows = activeSeries.map(cid => {
          const dayScores = nearest.polls.filter(p => p.scores[cid] !== undefined).map(p => ({ inst: p.institute, val: p.scores[cid] }));
          if (!dayScores.length) return null;
          const avg = dayScores.reduce((s, r) => s + r.val, 0) / dayScores.length;
          return { person: candidate(cid), avg, dayScores };
        }).filter(Boolean).sort((a, b) => b.avg - a.avg);

        tipEl.innerHTML = `<div class="polls-tip-head">
          <strong>${esc(dateLabel)}</strong>
          <span>${esc(instNames)}</span>
        </div>
        <ul class="polls-tip-list">
          ${rows.map(r => `<li>
            <span class="polls-tip-dot" style="background:${esc(r.person.color)}"></span>
            <span class="polls-tip-name">${esc(candidateLastName(r.person))}</span>
            <strong>${fmt1.format(r.avg)} %</strong>
            ${r.dayScores.length > 1 ? `<small>(${r.dayScores.map(ds => `${esc(ds.inst)} ${fmt1.format(ds.val)}%`).join(' / ')})</small>` : ''}
          </li>`).join('')}
        </ul>`;
        tipEl.hidden = false;

        const wrapRect = wrapEl.getBoundingClientRect();
        const xPx = ((nearest.x / W) * rect.width) + (rect.left - wrapRect.left);
        const tipW = tipEl.offsetWidth || 230;
        const leftPx = xPx + 16 + tipW > wrapRect.width - 6
          ? Math.max(8, xPx - tipW - 16)
          : Math.max(8, xPx + 16);
        tipEl.style.left = leftPx.toFixed(0) + 'px';
        tipEl.style.top = '12px';
      };

      hitEl.addEventListener('pointermove', e => showDateTooltip(e.clientX));
      hitEl.addEventListener('click', e => showDateTooltip(e.clientX));
      svgEl.addEventListener('pointerleave', () => {
        crossEl.hidden = true;
        tipEl.hidden = true;
      });
    }
  } else {
    $('#pollsChart').innerHTML = '<section class="polls-panel-card"><p class="aux-note">Sélectionnez au moins deux sondages à des dates différentes pour afficher la courbe d’évolution.</p></section>';
  }

  // 3. Chronological poll cards
  $('#pollsList').innerHTML = filtered.map(poll => {
    const entries = Object.entries(poll.scores).sort((a, b) => b[1] - a[1]);
    const maxScore = Math.max(...entries.map(e => e[1]), 35);
    return `<article class="poll-card">
      <header class="poll-card-head">
        <div>
          <div class="poll-card-badges">
            <span class="news-tag">${esc(poll.institute)}</span>
            <span class="poll-scenario-badge">${poll.scenario === 'large' ? 'Offre large' : 'Offre resserrée'}</span>
          </div>
          <h4>${esc(poll.institute)} pour ${esc(poll.sponsor)}</h4>
          <p class="poll-card-meta">Terrain : <strong>${esc(poll.fieldwork)}</strong> · Échantillon : <strong>${poll.sample.toLocaleString('fr-FR')} inscrits</strong> · Marge : ${esc(poll.margin)}</p>
          <p class="poll-card-hyp">${esc(poll.hypothesis)}</p>
        </div>
        <time class="poll-card-date" datetime="${esc(poll.date)}">${fmt(poll.date)}</time>
      </header>
      <ul class="poll-scores-grid">
        ${entries.map(([cid, val]) => {
          const person = candidate(cid);
          if (!person) return '';
          const w = Math.max(3, (val / maxScore) * 100);
          return `<li class="poll-score-row">
            <span class="poll-score-name"><i style="background:${esc(person.color)}"></i>${esc(person.name)}</span>
            <span class="poll-score-bar"><i style="width:${w.toFixed(1)}%;background:${esc(person.color)}"></i></span>
            <strong>${fmt1.format(val)} %</strong>
          </li>`;
        }).join('')}
      </ul>
      <div class="poll-card-sources">
        ${profileLink(poll.source.url, poll.source.label)}
        ${poll.notice && poll.notice.url !== poll.source.url ? ` · ${profileLink(poll.notice.url, poll.notice.label)}` : ''}
      </div>
    </article>`;
  }).join('');
}

/* ===========================
   GUIDE ÉLECTION 2027
   =========================== */
let electionGuideRendered = false;

const electionMilestones = [
  {
    start: '2026-01-01',
    end: '2027-02-06',
    dateLabel: 'Jusqu’à début février 2027',
    phase: 'Pré-campagne',
    title: 'Déclarations de candidatures et recueil de promesses de parrainages',
    detail: 'Les candidats structurant leur programme sollicitent des promesses d’engagement auprès des 42 000 élus habilités. Aucun parrainage n’est encore validé officiellement par le Conseil constitutionnel.'
  },
  {
    start: '2027-02-07',
    end: '2027-03-11',
    dateLabel: 'Début février 2027 (au plus tard ~7 fév.)',
    phase: 'Parrainages',
    title: 'Décret de convocation des électeurs et ouverture des parrainages',
    detail: 'Dès le lendemain de la publication du décret, les formulaires officiels sont envoyés aux élus. Le Conseil constitutionnel publie deux fois par semaine le compteur officiel et nominatif des signatures validées.'
  },
  {
    start: '2027-03-12',
    end: '2027-03-12',
    dateLabel: 'Vendredi 12 mars 2027',
    phase: 'Échéance clé',
    title: 'Clôture des parrainages (18 h) et date limite d’inscription sur les listes électorales',
    detail: 'Les 500 parrainages (issus d’au moins 30 départements/collectivités, 50 max par département) doivent parvenir au Conseil constitutionnel avant 18 h. C’est également la date limite générale pour s’inscrire sur les listes électorales.'
  },
  {
    start: '2027-03-16',
    end: '2027-04-04',
    dateLabel: '16 mars – 4 avril 2027',
    phase: 'Médias · Arcom',
    title: 'Période d’équité des temps de parole',
    detail: 'Les chaînes de télévision, radios et grands créateurs de contenu politique visés par l’Arcom doivent assurer un accès équitable à l’antenne en fonction de la représentativité et de la dynamique des candidats.'
  },
  {
    start: '2027-03-13',
    end: '2027-03-26',
    dateLabel: 'Au plus tard le 26 mars 2027',
    phase: 'Validation',
    title: 'Publication de la liste officielle des candidats',
    detail: 'Après contrôle des parrainages et des déclarations de patrimoine (transmises à la HATVP), le Conseil constitutionnel arrête et publie au Journal officiel la liste définitive des candidats admis au premier tour.'
  },
  {
    start: '2027-04-05',
    end: '2027-04-16',
    dateLabel: '5 avril – 16 avril 2027',
    phase: 'Campagne officielle',
    title: 'Campagne électorale officielle et égalité stricte des temps de parole',
    detail: 'Diffusion des clips de campagne officiels, affichage sur panneaux réservés et application stricte de l’égalité des temps de parole et d’antenne contrôlée par l’Arcom. Fin de la campagne officielle le vendredi 16 avril à minuit.'
  },
  {
    start: '2027-04-18',
    end: '2027-04-18',
    dateLabel: 'Dimanche 18 avril 2027',
    phase: 'Scrutin · 1er tour',
    title: 'Premier tour de l’élection présidentielle',
    detail: 'Vote en métropole de 8 h à 19 h (jusqu’à 20 h dans les grandes villes) ; vote anticipé le samedi 17 avril dans certains territoires ultramarins et aux Amériques. Les deux candidats arrivés en tête se qualifient pour le second tour.'
  },
  {
    start: '2027-05-02',
    end: '2027-05-02',
    dateLabel: 'Dimanche 2 mai 2027',
    phase: 'Scrutin · 2nd tour',
    title: 'Second tour de l’élection présidentielle',
    detail: 'Précédé du traditionnel débat télévisé d’entre-deux-tours et de la campagne officielle du second tour. Vote anticipé le samedi 1er mai dans les territoires concernés par le décalage horaire.'
  },
  {
    start: '2027-05-03',
    end: '2027-05-13',
    dateLabel: 'Au plus tard le 13 mai 2027',
    phase: 'Investiture',
    title: 'Proclamation officielle et passation de pouvoir',
    detail: 'Le Conseil constitutionnel proclame les résultats définitifs. Le mandat du président sortant s’achevant le 13 mai 2027 à minuit, l’investiture du nouveau président (ou de la nouvelle présidente) intervient au plus tard à cette date.'
  }
];

function renderElectionGuide() {
  if (electionGuideRendered) return;
  electionGuideRendered = true;

  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  const daysUntil = dateStr => Math.ceil((Date.parse(dateStr + 'T08:00:00') - today.getTime()) / 86400000);
  const fmtDays = d => d > 0 ? `Dans ${d} jour${d > 1 ? 's' : ''}` : d === 0 ? 'Aujourd’hui' : `Passé (${Math.abs(d)} j)`;

  $('#electionCountdown').innerHTML = `
    <div class="vote-kpi">
      <span>1er tour</span>
      <strong>18 avril 2027</strong>
      <small>${esc(fmtDays(daysUntil('2027-04-18')))} · 17 avril outre-mer</small>
    </div>
    <div class="vote-kpi">
      <span>2nd tour</span>
      <strong>2 mai 2027</strong>
      <small>${esc(fmtDays(daysUntil('2027-05-02')))} · 1er mai outre-mer</small>
    </div>
    <div class="vote-kpi">
      <span>Parrainages &amp; listes</span>
      <strong>12 mars 2027</strong>
      <small>${esc(fmtDays(daysUntil('2027-03-12')))} · Date limite (18 h)</small>
    </div>
    <div class="vote-kpi">
      <span>Passation de pouvoir</span>
      <strong>≤ 13 mai 2027</strong>
      <small>Fin du mandat en cours à minuit</small>
    </div>`;

  $('#electionStepsList').innerHTML = electionMilestones.map((step, i) => {
    let state = 'upcoming';
    let stateLabel = 'À venir';
    if (todayStr > step.end) { state = 'done'; stateLabel = 'Passée'; }
    else if (todayStr >= step.start && todayStr <= step.end) { state = 'current'; stateLabel = 'Étape en cours'; }
    return `<li class="election-step election-step-${state}">
      <div class="election-step-num">${i + 1}</div>
      <div class="election-step-body">
        <div class="election-step-top">
          <span class="election-step-date">${esc(step.dateLabel)}</span>
          <span class="election-step-phase">${esc(step.phase)}</span>
          <span class="election-step-state election-state-${state}">${esc(stateLabel)}</span>
        </div>
        <h4>${esc(step.title)}</h4>
        <p>${esc(step.detail)}</p>
      </div>
    </li>`;
  }).join('');
}

/* ===========================
   LAZY LOAD: BILAN QUINQUENNAT (2017–2026)
   =========================== */
let activeBilanTab = 'governments';
let bilanTerm = 'all';
let bilanTheme = 'all';
let financeBudgetYear = null;
let financeSelectedMission = 'education';
let financePowerMetric = 'total';
let financeEuroMode = 'current';
let financeMacroMetric = 'debtGdp';

function ensureBilanLoaded() {
  if (bilanReady) {
    renderActiveBilanView();
    return Promise.resolve();
  }
  $('#bilanGovTimeline').innerHTML = '<li class="empty">Chargement du bilan des quinquennats…</li>';
  return loadDataset('bilan').then(d => {
    bilanData = d;
    if (!bilanReady) {
      bilanReady = true;
      setupBilan();
    } else {
      renderActiveBilanView();
    }
  }).catch(() => {
    $('#bilanGovTimeline').innerHTML = '<li class="empty">Le bilan n’a pas pu être chargé. Rechargez la page.</li>';
  });
}

function setBilanTab(tab, focus = false) {
  if (!bilanTabOrder.includes(tab)) return;
  activeBilanTab = tab;
  for (const btn of $('#bilanSubtabs').querySelectorAll('[data-bilan-tab]')) {
    const isSel = btn.dataset.bilanTab === tab;
    btn.setAttribute('aria-selected', String(isSel));
    btn.tabIndex = isSel ? 0 : -1;
    if (isSel && focus) btn.focus();
  }
  $('#bilanPanelGovernments').hidden = tab !== 'governments';
  $('#bilanPanelReforms').hidden = tab !== 'reforms';
  $('#bilanPanelCrises').hidden = tab !== 'crises';
  $('#bilanPanelFinance').hidden = tab !== 'finance';
  $('#bilanThemeWrap').hidden = tab !== 'reforms';
  renderActiveBilanView();
}

function setupBilan() {
  $('#bilanIntro').textContent = bilanData.intro || '';
  $('#bilanGovCount').textContent = String(bilanData.governments.length);
  $('#bilanReformCount').textContent = String(bilanData.reforms.length);
  $('#bilanCrisisCount').textContent = String(bilanData.crises.length);
  const finCountEl = $('#bilanFinanceCount');
  if (finCountEl) finCountEl.textContent = String(bilanData.finance?.cards?.length || 0);

  const themes = [...new Set(bilanData.reforms.map(r => r.theme))].sort((a, b) => a.localeCompare(b, 'fr'));
  $('#bilanThemeFilters').innerHTML = '<button type="button" class="news-chip" data-bilan-theme="all" aria-pressed="true">Toutes</button>' +
    themes.map(t => `<button type="button" class="news-chip" data-bilan-theme="${esc(t)}" aria-pressed="false">${esc(t)}</button>`).join('');

  const subtabs = $('#bilanSubtabs');
  subtabs.addEventListener('click', e => {
    const btn = e.target.closest('[data-bilan-tab]');
    if (btn) setBilanTab(btn.dataset.bilanTab);
  });
  subtabs.addEventListener('keydown', e => {
    const btn = e.target.closest('[data-bilan-tab]');
    if (!btn || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const idx = bilanTabOrder.indexOf(btn.dataset.bilanTab);
    let next = 0;
    if (e.key === 'End') next = bilanTabOrder.length - 1;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + bilanTabOrder.length) % bilanTabOrder.length;
    else if (e.key === 'ArrowRight') next = (idx + 1) % bilanTabOrder.length;
    setBilanTab(bilanTabOrder[next], true);
  });

  $('#bilanTermFilters').addEventListener('click', e => {
    const btn = e.target.closest('[data-bilan-term]');
    if (!btn) return;
    bilanTerm = btn.dataset.bilanTerm;
    for (const b of $('#bilanTermFilters').querySelectorAll('[data-bilan-term]')) {
      b.setAttribute('aria-pressed', String(b.dataset.bilanTerm === bilanTerm));
    }
    renderActiveBilanView();
  });

  $('#bilanThemeFilters').addEventListener('click', e => {
    const btn = e.target.closest('[data-bilan-theme]');
    if (!btn) return;
    bilanTheme = btn.dataset.bilanTheme;
    for (const b of $('#bilanThemeFilters').querySelectorAll('[data-bilan-theme]')) {
      b.setAttribute('aria-pressed', String(b.dataset.bilanTheme === bilanTheme));
    }
    renderActiveBilanView();
  });

  $('#bilanSearch').addEventListener('input', renderActiveBilanView);
  $('#resetBilan').addEventListener('click', () => {
    bilanTerm = 'all';
    bilanTheme = 'all';
    $('#bilanSearch').value = '';
    for (const b of $('#bilanTermFilters').querySelectorAll('[data-bilan-term]')) b.setAttribute('aria-pressed', String(b.dataset.bilanTerm === 'all'));
    for (const b of $('#bilanThemeFilters').querySelectorAll('[data-bilan-theme]')) b.setAttribute('aria-pressed', String(b.dataset.bilanTheme === 'all'));
    renderActiveBilanView();
  });

  $('#bilan').addEventListener('error', hideFailedPortrait, true);
  $('#bilan').addEventListener('click', e => {
    const yearBtn = e.target.closest('[data-finance-year]');
    if (yearBtn) {
      financeBudgetYear = Number(yearBtn.dataset.financeYear);
      renderActiveBilanView();
      return;
    }
    const missionBtn = e.target.closest('[data-finance-mission]');
    if (missionBtn) {
      financeSelectedMission = missionBtn.dataset.financeMission;
      renderActiveBilanView();
      return;
    }
    const powerBtn = e.target.closest('[data-finance-power]');
    if (powerBtn) {
      financePowerMetric = powerBtn.dataset.financePower;
      renderActiveBilanView();
      return;
    }
    const macroBtn = e.target.closest('[data-finance-macro]');
    if (macroBtn) {
      financeMacroMetric = macroBtn.dataset.financeMacro;
      renderActiveBilanView();
      return;
    }
    const euroBtn = e.target.closest('[data-finance-euros]');
    if (euroBtn) {
      financeEuroMode = euroBtn.dataset.financeEuros;
      renderActiveBilanView();
      return;
    }
    const jumpFin = e.target.closest('[data-finance-jump]');
    if (jumpFin) {
      const target = document.getElementById(jumpFin.dataset.financeJump);
      if (target) {
        const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
      }
      return;
    }
    const jump = e.target.closest('[data-open-candidate-profile]');
    if (!jump) return;
    openCandidate(jump.dataset.openCandidateProfile);
  });

  setBilanTab(activeBilanTab);
}

function bilanMinisterPortrait(rawName, candidateId = null, extraCls = '') {
  const primary = String(rawName ?? '').split(/\s+puis\s+|\s*,\s*|\s*\/\s*|\s*\(/i)[0].trim();
  const cand = candidateId ? candidate(candidateId) : null;
  const photoUrl = cand?.photo?.url || bilanData?.ministerPhotos?.[primary] || null;
  const color = cand?.color || '#3c6858';
  const words = primary.split(/\s+/).filter(Boolean);
  const initials = words.length >= 2
    ? (words[0][0] + words[words.length - 1][0]).toLocaleUpperCase('fr-FR')
    : primary.slice(0, 2).toLocaleUpperCase('fr-FR');
  return `<span class="profile-photo bilan-minister-photo${extraCls ? ' ' + extraCls : ''}" style="--candidate:${esc(color)}" aria-hidden="true">
    <span>${esc(initials)}</span>${photoUrl ? `<img src="${esc(photoUrl)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}
  </span>`;
}

function renderActiveBilanView() {
  if (!bilanReady) return;
  const q = $('#bilanSearch').value.trim();
  const words = q ? normalize(q).split(/\s+/) : [];
  const hasFilter = bilanTerm !== 'all' || (activeBilanTab === 'reforms' && bilanTheme !== 'all') || Boolean(q);
  $('#resetBilan').hidden = !hasFilter;

  if (activeBilanTab === 'governments') {
    const rankOrder = [
      ['pm', 'Chef du Gouvernement'],
      ['etat', 'Ministres d’État'],
      ['ministre', 'Ministres de plein exercice'],
      ['delegue', 'Ministres délégués et ministres auprès'],
      ['secretaire', 'Secrétaires d’État']
    ];
    const list = bilanData.governments.filter(g => {
      if (bilanTerm !== 'all' && g.term !== bilanTerm) return false;
      if (!words.length) return true;
      const hay = normalize([g.name, g.pm, g.periodLabel, g.context, ...g.ministers.map(m => m.role + ' ' + m.name)].join(' '));
      return words.every(w => hay.includes(w));
    });
    $('#bilanSummary').textContent = `${list.length} gouvernement${list.length > 1 ? 's' : ''} affiché${list.length > 1 ? 's' : ''} (du plus récent au plus ancien)`;
    $('#bilanGovTimeline').innerHTML = list.length ? list.map((g, idx) => {
      const counts = { etat: 0, ministre: 0, delegue: 0, secretaire: 0 };
      for (const m of g.ministers) {
        if (counts[m.rank] !== undefined) counts[m.rank]++;
      }
      const breakdownParts = [];
      if (counts.etat) breakdownParts.push(`${counts.etat} min. d’État`);
      if (counts.ministre) breakdownParts.push(`${counts.ministre} ministres`);
      if (counts.delegue) breakdownParts.push(`${counts.delegue} délégués`);
      if (counts.secretaire) breakdownParts.push(`${counts.secretaire} secrétaires d’État`);
      const groupsHtml = rankOrder.map(([rankKey, rankLabel]) => {
        const members = g.ministers.filter(m => (m.rank || 'ministre') === rankKey);
        if (!members.length) return '';
        return `<div class="bilan-rank-group">
          <h4 class="bilan-rank-heading">${esc(rankLabel)} <span>(${members.length})</span></h4>
          <ul class="bilan-ministers-grid">
            ${members.map(m => {
              const displayName = m.candidateId ? (candidate(m.candidateId)?.name || m.name) : m.name;
              const isHit = words.length > 0 && words.every(w => normalize(m.role + ' ' + m.name + ' ' + displayName).includes(w));
              return `<li${isHit ? ' class="bilan-minister-hit"' : ''}>
                ${bilanMinisterPortrait(m.name, m.candidateId)}
                <div class="bilan-minister-body">
                  <span class="bilan-minister-role">${esc(m.role)}</span>
                  <strong>${m.candidateId ? `<button type="button" class="owner-jump-btn" data-open-candidate-profile="${esc(m.candidateId)}">${esc(displayName)}</button>` : esc(displayName)}</strong>
                </div>
              </li>`;
            }).join('')}
          </ul>
        </div>`;
      }).join('');

      return `
      <li class="bilan-timeline-item${!g.end ? ' bilan-item-current' : ''}">
        <div class="bilan-tl-marker" aria-hidden="true">${list.length - idx}</div>
        <article class="bilan-card">
          <div class="bilan-card-head">
            <div class="bilan-card-head-main">
              ${bilanMinisterPortrait(g.pm, g.pmCandidateId, 'bilan-pm-photo')}
              <div>
                <div class="bilan-badges">
                  <span class="news-tag">${g.term === '2017-2022' ? '1er quinquennat' : '2nd quinquennat'}</span>
                  <span class="bilan-duration-pill${!g.end ? ' bilan-duration-live' : ''}">${esc(g.durationLabel)}</span>
                </div>
                <h3>${esc(g.name)}</h3>
                <p class="bilan-period">${esc(g.periodLabel)}</p>
              </div>
            </div>
            ${g.pmCandidateId ? `<button type="button" class="poll-profile-link" data-open-candidate-profile="${esc(g.pmCandidateId)}">Fiche ${esc(candidate(g.pmCandidateId)?.name || g.pm)} →</button>` : ''}
          </div>
          <p class="bilan-context">${esc(g.context)}</p>
          <details class="bilan-ministers-box" ${idx === 0 || words.length > 0 ? 'open' : ''}>
            <summary>Composition complète (${g.ministers.length} membres${breakdownParts.length ? ' · ' + breakdownParts.join(', ') : ''})</summary>
            ${groupsHtml}
          </details>
          <p class="profile-record-source">${profileLink(g.source.url, g.source.label)}</p>
        </article>
      </li>`;
    }).join('') : '<li class="empty">Aucun gouvernement ne correspond à ces filtres.</li>';
  } else if (activeBilanTab === 'reforms') {
    const list = bilanData.reforms.filter(r => {
      if (bilanTerm !== 'all' && r.term !== bilanTerm) return false;
      if (bilanTheme !== 'all' && r.theme !== bilanTheme) return false;
      if (!words.length) return true;
      const hay = normalize([r.year, r.theme, r.title, r.summary, r.argumentsFor, r.argumentsAgainst].join(' '));
      return words.every(w => hay.includes(w));
    });
    $('#bilanSummary').textContent = `${list.length} réforme${list.length > 1 ? 's' : ''} majeure${list.length > 1 ? 's' : ''} affichée${list.length > 1 ? 's' : ''}`;
    $('#bilanReformsGrid').innerHTML = list.length ? list.map(r => `
      <article class="bilan-reform-card">
        <div class="bilan-badges">
          <span class="bilan-year-badge">${esc(r.year)}</span>
          <span class="news-tag">${esc(r.theme)}</span>
          <span class="bilan-duration-pill">${r.term === '2017-2022' ? '1er quinquennat' : '2nd quinquennat'}</span>
        </div>
        <h3>${esc(r.title)}</h3>
        <p class="bilan-context">${esc(r.summary)}</p>
        <div class="bilan-balance">
          <div class="bilan-bal-col bilan-bal-for">
            <span>Objectifs &amp; points mis en avant</span>
            <p>${esc(r.argumentsFor)}</p>
          </div>
          <div class="bilan-bal-col bilan-bal-against">
            <span>Critiques &amp; limites relevées</span>
            <p>${esc(r.argumentsAgainst)}</p>
          </div>
        </div>
        <p class="profile-record-source">${profileLink(r.source.url, r.source.label)}</p>
      </article>`).join('') : '<div class="empty">Aucune réforme ne correspond à ces filtres.</div>';
  } else if (activeBilanTab === 'crises') {
    const list = bilanData.crises.filter(c => {
      if (bilanTerm !== 'all' && c.term !== bilanTerm) return false;
      if (!words.length) return true;
      const hay = normalize([c.period, c.category, c.title, c.summary, c.response, c.impact].join(' '));
      return words.every(w => hay.includes(w));
    });
    $('#bilanSummary').textContent = `${list.length} crise${list.length > 1 ? 's' : ''} majeure${list.length > 1 ? 's' : ''} affichée${list.length > 1 ? 's' : ''} (chronologie 2018–2026)`;
    $('#bilanCrisesTimeline').innerHTML = list.length ? list.map((c, idx) => `
      <li class="bilan-timeline-item">
        <div class="bilan-tl-marker bilan-tl-crisis" aria-hidden="true">${idx + 1}</div>
        <article class="bilan-card bilan-crisis-card">
          <div class="bilan-badges">
            <span class="bilan-year-badge">${esc(c.period)}</span>
            <span class="bilan-crisis-cat">${esc(c.category)}</span>
            <span class="bilan-duration-pill">${c.term === '2017-2022' ? '1er quinquennat' : '2nd quinquennat'}</span>
          </div>
          <h3>${esc(c.title)}</h3>
          <p class="bilan-context">${esc(c.summary)}</p>
          <div class="bilan-balance">
            <div class="bilan-bal-col">
              <span>Réponses publiques engagées</span>
              <p>${esc(c.response)}</p>
            </div>
            <div class="bilan-bal-col">
              <span>Conséquences durables</span>
              <p>${esc(c.impact)}</p>
            </div>
          </div>
          <p class="profile-record-source">${profileLink(c.source.url, c.source.label)}</p>
        </article>
      </li>`).join('') : '<li class="empty">Aucune crise ne correspond à ces filtres.</li>';
  } else {
    renderBilanFinance(words);
  }
}

function financeConvert(val, year, cpi) {
  if (val == null || financeEuroMode !== 'constant' || !cpi?.values) return val;
  const baseKey = String(cpi.baseYear || 2026);
  const yIdx = cpi.values[String(year)];
  const bIdx = cpi.values[baseKey];
  if (!yIdx || !bIdx) return val;
  return val * (bIdx / yIdx);
}

function renderBilanFinance(words) {
  const fin = bilanData.finance;
  if (!fin) return;
  const cpi = fin.cpiIndex;
  const isConst = financeEuroMode === 'constant';
  const allRows = fin.annual || [];
  // For 2nd quinquennat, include 2022 as the starting baseline so deltas are exact (2022 -> 2026)
  const rows = bilanTerm === 'all'
    ? allRows
    : bilanTerm === '2017-2022'
      ? allRows.filter(r => r.year >= 2017 && r.year <= 2022)
      : allRows.filter(r => r.year >= 2022);

  const cards = (fin.cards || []).filter(c => {
    if (bilanTerm !== 'all' && c.term !== 'all' && c.term !== bilanTerm) return false;
    if (!words.length) return true;
    const hay = normalize([c.period, c.category, c.headline, c.title, c.summary, c.argumentsFor, c.argumentsAgainst].join(' '));
    return words.every(w => hay.includes(w));
  });

  const periodTitle = bilanTerm === 'all' ? '2017–2026 (deux quinquennats)' : bilanTerm === '2017-2022' ? '1er quinquennat (2017–2022)' : '2nd quinquennat (2022–2026)';
  $('#bilanSummary').textContent = `Bilan financier · ${periodTitle} · ${cards.length} fiche${cards.length > 1 ? 's' : ''} thématique${cards.length > 1 ? 's' : ''}`;

  const fmt1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const first = rows[0];
  const last = rows[rows.length - 1];
  const debtDeltaBn = last.debtBn - first.debtBn;
  const debtDeltaPts = last.debtGdp - first.debtGdp;
  const defRows = bilanTerm === '2022-2027' ? rows.filter(r => r.year >= 2023) : rows;
  const avgDef = defRows.reduce((s, r) => s + r.deficitGdp, 0) / Math.max(defRows.length, 1);
  const peakDef = defRows.reduce((best, r) => r.deficitGdp > best.deficitGdp ? r : best, defRows[0]);
  const intDelta = last.interestBn - first.interestBn;

  // Debt SVG chart (% GDP + €B)
  const maxDebtGdp = 125;
  const minDebtGdp = 85;
  const maxDef = 10;
  const maastrichtBottomPct = (3 / maxDef) * 100;

  const debtChartHtml = `<section class="vote-chart-card finance-chart-card" aria-label="Évolution de la dette publique">
    <div class="finance-chart-head">
      <h5>Dette publique (% du PIB &amp; Md€)</h5>
      <span class="bilan-duration-pill">${first.year} – ${last.year}${last.provisional ? '*' : ''}</span>
    </div>
    <div class="finance-bars">
      ${rows.map(r => {
        const hPct = Math.max(14, Math.min(100, ((r.debtGdp - minDebtGdp) / (maxDebtGdp - minDebtGdp)) * 100));
        const isHigh = r.debtGdp >= 110;
        return `<div class="finance-col" title="${r.year} : ${fmt1.format(r.debtBn)} Md€ (${fmt1.format(r.debtGdp)} % du PIB) — ${esc(r.note)}">
          <span class="finance-val">${fmt1.format(r.debtGdp)}%</span>
          <span class="finance-bar-track">
            <span class="finance-bar ${isHigh ? 'finance-bar-warn' : 'finance-bar-ok'}" style="height:${hPct.toFixed(1)}%"></span>
          </span>
          <span class="finance-year">${r.year}${r.provisional ? '*' : ''}</span>
          <span class="finance-sub">${Math.round(r.debtBn).toLocaleString('fr-FR')} Md€</span>
        </div>`;
      }).join('')}
    </div>
  </section>`;

  const deficitChartHtml = `<section class="vote-chart-card finance-chart-card" aria-label="Évolution du déficit public annuel">
    <div class="finance-chart-head">
      <h5>Déficit public annuel (% du PIB)</h5>
      <span class="bilan-duration-pill">Seuil UE : 3 %</span>
    </div>
    <div class="finance-bars finance-bars-deficit">
      <div class="finance-maastricht-line" style="bottom:calc(36px + ${(maastrichtBottomPct * 0.72).toFixed(1)}%)" aria-hidden="true"><span>3 % Maastricht</span></div>
      ${rows.map(r => {
        const hPct = Math.max(10, Math.min(100, (r.deficitGdp / maxDef) * 100));
        const under = r.deficitGdp <= 3.0;
        const severe = r.deficitGdp >= 5.5;
        return `<div class="finance-col" title="${r.year} : −${fmt1.format(r.deficitGdp)} % du PIB — ${esc(r.note)}">
          <span class="finance-val">−${fmt1.format(r.deficitGdp)}%</span>
          <span class="finance-bar-track">
            <span class="finance-bar ${under ? 'finance-bar-ok' : severe ? 'finance-bar-danger' : 'finance-bar-warn'}" style="height:${hPct.toFixed(1)}%"></span>
          </span>
          <span class="finance-year">${r.year}${r.provisional ? '*' : ''}</span>
          <span class="finance-sub">${r.interestBn ? Math.round(r.interestBn) + ' Md€ int.' : ''}</span>
        </div>`;
      }).join('')}
    </div>
  </section>`;

  $('#bilanFinanceContent').innerHTML = `
    <p class="finance-intro">${esc(fin.intro)} ${last.provisional ? '<em>*2026 : dette au T2 2026 (INSEE), chômage au T3 2026, déficit prévisionnel PLF.</em>' : ''}</p>
    <div class="finance-subnav-bar" aria-label="Navigation et mode d’affichage du bilan financier">
      <div class="finance-jumps" role="group" aria-label="Accès rapide aux sections financières">
        <button type="button" class="news-chip" data-finance-jump="finSectionMacro">Dette &amp; Déficit</button>
        <button type="button" class="news-chip" data-finance-jump="finSectionMacro4">4 quinquennats (2007–2026)</button>
        <button type="button" class="news-chip" data-finance-jump="finSectionBudget">Budget par mission</button>
        <button type="button" class="news-chip" data-finance-jump="finSectionPowers">Institutions (2007–2026)</button>
        <button type="button" class="news-chip" data-finance-jump="finSectionCards">Fiches clés</button>
      </div>
      <div class="finance-euro-toggle" role="group" aria-label="Unité monétaire des budgets">
        <button type="button" class="news-chip" data-finance-euros="current" aria-pressed="${!isConst}">Euros courants</button>
        <button type="button" class="news-chip" data-finance-euros="constant" aria-pressed="${isConst}">Euros constants 2026 (hors inflation)</button>
      </div>
    </div>
    ${isConst && cpi ? `<p class="aux-note finance-const-banner"><strong>Mode euros constants 2026 actif :</strong> les montants des budgets par mission et des institutions sont corrigés de l’inflation INSEE (base 2026) pour comparer le pouvoir d’achat budgétaire réel. ${profileLink(cpi.source.url, cpi.source.label)}</p>` : ''}
    <div id="finSectionMacro" class="votes-kpis finance-kpis">
      <div class="vote-kpi">
        <span>Variation de la dette (${first.year}–${last.year})</span>
        <strong class="pos-contre-text">+${fmt1.format(debtDeltaBn)} Md€</strong>
        <small>${fmt1.format(first.debtBn)} → ${fmt1.format(last.debtBn)} Md€</small>
      </div>
      <div class="vote-kpi">
        <span>Dette / PIB (${last.year}${last.provisional ? '*' : ''})</span>
        <strong>${fmt1.format(last.debtGdp)} %</strong>
        <small>${debtDeltaPts >= 0 ? '+' : ''}${fmt1.format(debtDeltaPts)} pts depuis ${first.year} (${fmt1.format(first.debtGdp)} %)</small>
      </div>
      <div class="vote-kpi">
        <span>Déficit annuel moyen</span>
        <strong class="pos-contre-text">−${fmt1.format(avgDef)} %</strong>
        <small>Pic : −${fmt1.format(peakDef.deficitGdp)} % du PIB (${peakDef.year})</small>
      </div>
      <div class="vote-kpi">
        <span>Charge d’intérêts (${last.year}${last.provisional ? '*' : ''})</span>
        <strong>~${fmt1.format(last.interestBn)} Md€</strong>
        <small>${intDelta >= 0 ? '+' : ''}${fmt1.format(intDelta)} Md€/an vs ${first.year} (${fmt1.format(first.interestBn)} Md€)</small>
      </div>
    </div>

    <div class="finance-charts-grid">
      ${debtChartHtml}
      ${deficitChartHtml}
    </div>

    ${renderMacroHistorySection(fin)}

    ${renderStateBudgetSection(fin.stateBudget, rows, words, cpi)}

    ${renderPublicPowersSection(fin.publicPowers, cpi)}

    <div id="finSectionCards" class="bilan-reforms-grid finance-cards-grid">
      ${cards.length ? cards.map(c => `
        <article class="bilan-reform-card finance-card">
          <div class="bilan-badges">
            <span class="bilan-year-badge">${esc(c.period)}</span>
            <span class="news-tag">${esc(c.category)}</span>
            <span class="bilan-duration-pill">${c.term === 'all' ? '2017–2026' : c.term === '2017-2022' ? '1er quinquennat' : '2nd quinquennat'}</span>
          </div>
          <div class="finance-card-head">
            <h3>${esc(c.title)}</h3>
            <strong class="finance-headline">${esc(c.headline)}</strong>
          </div>
          <p class="bilan-context">${esc(c.summary)}</p>
          <div class="bilan-balance">
            <div class="bilan-bal-col bilan-bal-for">
              <span>Éléments de contexte &amp; points mis en avant</span>
              <p>${esc(c.argumentsFor)}</p>
            </div>
            <div class="bilan-bal-col bilan-bal-against">
              <span>Alertes &amp; critiques relevées</span>
              <p>${esc(c.argumentsAgainst)}</p>
            </div>
          </div>
          <p class="profile-record-source">${profileLink(c.source.url, c.source.label)}</p>
        </article>`).join('') : '<div class="empty">Aucune fiche financière ne correspond à cette recherche.</div>'}
    </div>`;
}

function renderMacroHistorySection(fin) {
  const hist = fin?.macroHistory;
  const terms = fin?.publicPowers?.terms || [];
  if (!hist?.length || !terms.length) return '';
  const fmt1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const metrics = [
    { id: 'debtGdp', label: 'Dette publique (% PIB & Md€)', desc: 'Ratio dette publique au sens de Maastricht (% du PIB, INSEE base 2020) et encours en milliards d’euros (2007–T2 2026).' },
    { id: 'deficitGdp', label: 'Déficit annuel (% PIB)', desc: 'Besoin de financement des administrations publiques en % du PIB (seuil européen de Maastricht : 3 %).' },
    { id: 'unemployment', label: 'Taux de chômage BIT (%)', desc: 'Taux de chômage annuel moyen au sens du BIT en France métropolitaine (INSEE · 2026 : T3 provisoire).' }
  ];
  if (!metrics.some(m => m.id === financeMacroMetric)) financeMacroMetric = 'debtGdp';
  const active = metrics.find(m => m.id === financeMacroMetric) || metrics[0];
  const termColor = Object.fromEntries(terms.map(t => [t.id, t.color]));

  const vals = hist.map(r => r[active.id]);
  const maxVal = active.id === 'debtGdp' ? 125 : active.id === 'deficitGdp' ? 9.5 : 11;
  const minVal = active.id === 'debtGdp' ? 50 : active.id === 'deficitGdp' ? 0 : 5;
  const maastrichtBottomPct = (3 / maxVal) * 100;

  const termCards = terms.map((t, idx) => {
    const tRows = hist.filter(r => r.term === t.id);
    if (!tRows.length) return '';
    const prevEnd = idx > 0 ? hist.filter(r => r.term === terms[idx - 1].id).slice(-1)[0] : tRows[0];
    const last = tRows[tRows.length - 1];
    let headline = '', sub = '', delta = '', isGood = true;
    if (active.id === 'debtGdp') {
      const dPts = last.debtGdp - prevEnd.debtGdp;
      const dBn = last.debtBn - prevEnd.debtBn;
      headline = `${fmt1.format(last.debtGdp)} % PIB`;
      sub = `${Math.round(last.debtBn).toLocaleString('fr-FR')} Md€ fin ${last.year}${last.provisional ? '*' : ''}`;
      delta = idx === 0
        ? `+${fmt1.format(last.debtGdp - tRows[0].debtGdp)} pts (+${Math.round(last.debtBn - tRows[0].debtBn)} Md€) sur 2007–2011`
        : `${dPts >= 0 ? '+' : ''}${fmt1.format(dPts)} pts (${dBn >= 0 ? '+' : ''}${Math.round(dBn).toLocaleString('fr-FR')} Md€)`;
      isGood = dPts <= 0;
    } else if (active.id === 'deficitGdp') {
      const avg = tRows.reduce((s, r) => s + r.deficitGdp, 0) / tRows.length;
      const peak = tRows.reduce((b, r) => r.deficitGdp > b.deficitGdp ? r : b, tRows[0]);
      headline = `−${fmt1.format(avg)} % / an`;
      sub = `moyenne (${t.yearsLabel})`;
      delta = `Pic à −${fmt1.format(peak.deficitGdp)} % (${peak.year})`;
      isGood = avg <= 3.5;
    } else {
      const dPts = last.unemployment - prevEnd.unemployment;
      const avg = tRows.reduce((s, r) => s + r.unemployment, 0) / tRows.length;
      headline = `${fmt1.format(last.unemployment)} %`;
      sub = `fin ${last.year}${last.provisional ? '*' : ''} (moy. ${fmt1.format(avg)} %)`;
      delta = idx === 0
        ? `${last.unemployment - tRows[0].unemployment >= 0 ? '+' : ''}${fmt1.format(last.unemployment - tRows[0].unemployment)} pt sur 2007–2011`
        : `${dPts >= 0 ? '+' : ''}${fmt1.format(dPts)} pt vs fin mandat préc.`;
      isGood = dPts <= 0;
    }
    return `<article class="powers-term-card" style="--term-color:${esc(t.color)}">
      <div class="powers-term-top">
        <span class="powers-term-dot" aria-hidden="true"></span>
        <strong>${esc(t.label)}</strong>
        <span class="bilan-duration-pill">${esc(t.period)}</span>
      </div>
      <div class="powers-term-stat">
        <strong>${headline}</strong>
        <small>${sub}</small>
      </div>
      <span class="powers-term-delta ${isGood ? 'pos-pour-text' : 'pos-contre-text'}">${delta}</span>
    </article>`;
  }).join('');

  return `<section id="finSectionMacro4" class="polls-panel-card powers-card" aria-label="Comparatif macroéconomique sur 4 quinquennats (2007–2026)">
    <div class="budget-missions-head">
      <div>
        <h3>Dette, Déficit et Chômage sur 4 quinquennats (2007–2026)</h3>
        <p class="aux-note">Mise en perspective longue sur vingt ans selon les séries officielles de l’INSEE (comptes nationaux et enquête Emploi BIT).</p>
      </div>
    </div>
    <div class="powers-metric-pills" role="group" aria-label="Choisir l’indicateur macroéconomique">
      ${metrics.map(m => `<button type="button" class="news-chip" data-finance-macro="${esc(m.id)}" aria-pressed="${m.id === active.id}">${esc(m.label)}</button>`).join('')}
    </div>
    <div class="powers-terms-grid">${termCards}</div>
    <div class="powers-chart-box">
      <div class="budget-subhead">
        <h4>Trajectoire annuelle 2007–2026 · ${esc(active.label)}</h4>
        <div class="powers-legend">
          ${terms.map(t => `<span><i style="background:${esc(t.color)}"></i>${esc(t.period)}</span>`).join('')}
        </div>
      </div>
      <p class="aux-note">${esc(active.desc)}</p>
      <div class="powers-bars-scroll">
        <div class="finance-bars powers-bars${active.id === 'deficitGdp' ? ' finance-bars-deficit' : ''}">
          ${active.id === 'deficitGdp' ? `<div class="finance-maastricht-line" style="bottom:calc(32px + ${(maastrichtBottomPct * 0.72).toFixed(1)}%)" aria-hidden="true"><span>3 % Maastricht</span></div>` : ''}
          ${hist.map(r => {
            const v = r[active.id];
            const col = termColor[r.term] || '#2a7b5f';
            const hPct = Math.max(12, Math.min(100, ((v - minVal) / (maxVal - minVal)) * 100));
            const labelVal = active.id === 'deficitGdp' ? `−${fmt1.format(v)}` : fmt1.format(v);
            const subTxt = active.id === 'debtGdp' ? `${Math.round(r.debtBn)} Md` : '';
            const tip = active.id === 'debtGdp'
              ? `${r.year} : ${fmt1.format(r.debtGdp)} % PIB (${fmt1.format(r.debtBn)} Md€) — ${r.note}`
              : active.id === 'deficitGdp'
                ? `${r.year} : −${fmt1.format(r.deficitGdp)} % PIB — ${r.note}`
                : `${r.year} : ${fmt1.format(r.unemployment)} % de chômage BIT — ${r.note}`;
            return `<div class="finance-col" title="${esc(tip)}">
              <span class="finance-val">${labelVal}%</span>
              <span class="finance-bar-track">
                <span class="finance-bar" style="height:${hPct.toFixed(1)}%;background:${esc(col)}"></span>
              </span>
              <span class="finance-year">${r.year}${r.provisional ? '*' : ''}</span>
              ${subTxt ? `<span class="finance-sub">${subTxt}</span>` : ''}
            </div>`;
          }).join('')}
        </div>
      </div>
    </div>
    <p class="aux-note budget-method-note">Sources : ${profileLink('https://www.insee.fr/fr/statistiques/2830192', 'INSEE · Dette publique Maastricht')} · ${profileLink('https://www.insee.fr/fr/statistiques/2830166', 'INSEE · Déficit public')} · ${profileLink('https://www.insee.fr/fr/statistiques/4805248', 'INSEE · Taux de chômage BIT')}</p>
  </section>`;
}

function renderStateBudgetSection(sb, periodRows, words, cpi) {
  if (!sb || !sb.missions?.length) return '';
  const years = periodRows.map(r => r.year);
  if (!years.length) return '';
  if (!financeBudgetYear || !years.includes(financeBudgetYear)) {
    financeBudgetYear = years[years.length - 1];
  }
  const startYr = years[0];
  const endYr = years[years.length - 1];
  const fmt1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const isConst = financeEuroMode === 'constant';
  const unitNote = isConst ? ' (euros constants 2026)' : '';
  const conv = (v, yr) => financeConvert(v, yr, cpi);

  // Build full mission list including "Autres missions" so every year totals 100%
  const totalsByYr = {};
  const otherValues = {};
  for (const yr of years) {
    const k = String(yr);
    const rawTot = sb.totals[k] || 0;
    const rawSum = sb.missions.reduce((s, m) => s + (m.values[k] || 0), 0);
    const rawOther = Math.max(0, Number((rawTot - rawSum).toFixed(1)));
    totalsByYr[k] = conv(rawTot, yr);
    otherValues[k] = conv(rawOther, yr);
  }
  const allMissions = [
    ...sb.missions.map(m => {
      const vals = {};
      for (const yr of years) vals[String(yr)] = conv(m.values[String(yr)] || 0, yr);
      return { ...m, values: vals };
    }),
    { id: 'autres', label: 'Autres missions (collectivités, agriculture, diplomatie, santé hors Sécu…)', color: '#7d8f88', values: otherValues }
  ];

  const visibleMissions = words.length
    ? allMissions.filter(m => words.every(w => normalize(m.label).includes(w)))
    : allMissions;

  if (!allMissions.some(m => m.id === financeSelectedMission)) {
    financeSelectedMission = allMissions[0].id;
  }
  const activeMission = allMissions.find(m => m.id === financeSelectedMission) || allMissions[0];

  const activeYrKey = String(financeBudgetYear);
  const activeTotal = totalsByYr[activeYrKey] || 1;
  const rankedForYear = [...(visibleMissions.length ? visibleMissions : allMissions)]
    .sort((a, b) => (b.values[activeYrKey] || 0) - (a.values[activeYrKey] || 0));
  const maxYearAmt = Math.max(...rankedForYear.map(m => m.values[activeYrKey] || 0), 1);

  // Selected mission evolution mini-chart
  const mMax = Math.max(...years.map(y => activeMission.values[String(y)] || 0), 1);
  const mStartVal = activeMission.values[String(startYr)] || 0;
  const mEndVal = activeMission.values[String(endYr)] || 0;
  const mDeltaAmt = mEndVal - mStartVal;
  const mDeltaPct = mStartVal ? ((mEndVal - mStartVal) / mStartVal) * 100 : 0;

  return `<section id="finSectionBudget" class="polls-panel-card budget-missions-card" aria-label="Répartition et évolution du budget de l’État par mission">
    <div class="budget-missions-head">
      <div>
        <h3>Budget de l’État par grande mission (montants et % du budget)${unitNote}</h3>
        <p class="aux-note">Sélectionnez une année pour voir la répartition complète, ou cliquez sur un poste (ex. <strong>Éducation nationale</strong>, <strong>Défense</strong>, <strong>Justice</strong>) pour suivre son évolution de ${startYr} à ${endYr}.</p>
      </div>
      <div class="budget-year-pills" role="group" aria-label="Choisir une année budgétaire">
        ${years.map(yr => `<button type="button" class="news-chip" data-finance-year="${yr}" aria-pressed="${yr === financeBudgetYear}">${yr}</button>`).join('')}
      </div>
    </div>

    <div class="budget-split-grid">
      <div class="budget-year-panel">
        <div class="budget-subhead">
          <h4>Répartition LFI ${financeBudgetYear}</h4>
          <span class="bilan-duration-pill">Total budget général : <strong>${fmt1.format(activeTotal)} Md€</strong></span>
        </div>
        <ul class="budget-mission-list">
          ${rankedForYear.map(m => {
            const amt = m.values[activeYrKey] || 0;
            const share = (amt / activeTotal) * 100;
            const barW = Math.max(3, (amt / maxYearAmt) * 100);
            const baseAmt = m.values[String(startYr)] || 0;
            const deltaP = baseAmt ? ((amt - baseAmt) / baseAmt) * 100 : 0;
            const isSel = m.id === activeMission.id;
            return `<li>
              <button type="button" class="budget-mission-row${isSel ? ' is-selected' : ''}" data-finance-mission="${esc(m.id)}" aria-pressed="${isSel}">
                <span class="budget-mission-top">
                  <span class="budget-mission-name"><i style="background:${esc(m.color)}"></i>${esc(m.label)}</span>
                  <span class="budget-mission-nums">
                    <strong>${fmt1.format(amt)} Md€</strong>
                    <span class="budget-share-pill">${fmt1.format(share)} %</span>
                    ${financeBudgetYear !== startYr ? `<small class="${deltaP >= 0 ? 'pos-pour-text' : 'pos-contre-text'}">${deltaP >= 0 ? '+' : ''}${fmt1.format(deltaP)} % vs ${startYr}</small>` : ''}
                  </span>
                </span>
                <span class="budget-mission-track" aria-hidden="true">
                  <span class="budget-mission-fill" style="width:${barW.toFixed(1)}%;background:${esc(m.color)}"></span>
                </span>
              </button>
            </li>`;
          }).join('')}
        </ul>
      </div>

      <div class="budget-evo-panel">
        <div class="budget-subhead">
          <h4><span class="budget-evo-dot" style="background:${esc(activeMission.color)}"></span>${esc(activeMission.label)}</h4>
          <span class="bilan-duration-pill">${mDeltaAmt >= 0 ? '+' : ''}${fmt1.format(mDeltaAmt)} Md€ (${mDeltaPct >= 0 ? '+' : ''}${fmt1.format(mDeltaPct)} %)</span>
        </div>
        <p class="aux-note">Évolution de ${startYr} (${fmt1.format(mStartVal)} Md€ · ${fmt1.format((mStartVal / (totalsByYr[String(startYr)] || 1)) * 100)} %) à ${endYr} (${fmt1.format(mEndVal)} Md€ · ${fmt1.format((mEndVal / (totalsByYr[String(endYr)] || 1)) * 100)} % du budget général)${isConst ? ' en euros constants 2026' : ''}.</p>
        <div class="finance-bars budget-evo-bars">
          ${years.map(yr => {
            const val = activeMission.values[String(yr)] || 0;
            const tot = totalsByYr[String(yr)] || 1;
            const share = (val / tot) * 100;
            const hPct = Math.max(12, (val / (mMax * 1.08)) * 100);
            const isCur = yr === financeBudgetYear;
            return `<div class="finance-col${isCur ? ' is-active-year' : ''}" title="${yr} : ${fmt1.format(val)} Md€${unitNote} (${fmt1.format(share)} % du budget)">
              <span class="finance-val">${fmt1.format(val)}</span>
              <span class="finance-bar-track">
                <span class="finance-bar" style="height:${hPct.toFixed(1)}%;background:${esc(activeMission.color)};opacity:${isCur ? '1' : '.78'}"></span>
              </span>
              <span class="finance-year">${yr}</span>
              <span class="finance-sub">${fmt1.format(share)}%</span>
            </div>`;
          }).join('')}
        </div>
      </div>
    </div>

    <details class="bilan-ministers-box budget-table-details">
      <summary>Tableau complet par année (${startYr}–${endYr} · montants en Md€${unitNote} et part en %)</summary>
      <div class="table-wrap budget-table-wrap">
        <table class="budget-table">
          <thead>
            <tr>
              <th>Mission du budget de l’État</th>
              ${years.map(yr => `<th>${yr}</th>`).join('')}
              <th>Évolution ${startYr}→${endYr}</th>
            </tr>
          </thead>
          <tbody>
            ${allMissions.map(m => {
              const sVal = m.values[String(startYr)] || 0;
              const eVal = m.values[String(endYr)] || 0;
              const dPct = sVal ? ((eVal - sVal) / sVal) * 100 : 0;
              return `<tr>
                <td><span class="budget-mission-name"><i style="background:${esc(m.color)}"></i>${esc(m.label)}</span></td>
                ${years.map(yr => {
                  const v = m.values[String(yr)] || 0;
                  const pct = (v / (totalsByYr[String(yr)] || 1)) * 100;
                  return `<td><strong>${fmt1.format(v)} Md€</strong><small>${fmt1.format(pct)} %</small></td>`;
                }).join('')}
                <td class="${dPct >= 0 ? 'pos-pour-text' : 'pos-contre-text'}"><strong>${dPct >= 0 ? '+' : ''}${fmt1.format(dPct)} %</strong><small>${eVal - sVal >= 0 ? '+' : ''}${fmt1.format(eVal - sVal)} Md€</small></td>
              </tr>`;
            }).join('')}
            <tr class="budget-table-total">
              <td><strong>Total budget général (hors R&amp;D)</strong></td>
              ${years.map(yr => `<td><strong>${fmt1.format(totalsByYr[String(yr)] || 0)} Md€</strong><small>100 %</small></td>`).join('')}
              <td><strong>${(((totalsByYr[String(endYr)] || 0) - (totalsByYr[String(startYr)] || 0)) / (totalsByYr[String(startYr)] || 1)) * 100 >= 0 ? '+' : ''}${fmt1.format((((totalsByYr[String(endYr)] || 0) - (totalsByYr[String(startYr)] || 0)) / (totalsByYr[String(startYr)] || 1)) * 100)} %</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>
    <p class="aux-note budget-method-note">${esc(sb.note)} · ${profileLink(sb.source.url, sb.source.label)}</p>
  </section>`;
}

function renderPublicPowersSection(pp, cpi) {
  if (!pp || !pp.annual?.length) return '';
  const fmt1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const fmt0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
  const isConst = financeEuroMode === 'constant';
  const conv = (v, yr) => financeConvert(v, yr, cpi);
  const euroSuffix = isConst ? ' · € 2026' : '';
  const metrics = [
    { id: 'total', label: 'Total 3 institutions (M€)', unit: 'M€', desc: 'Élysée + Assemblée nationale + Sénat (périmètre comparable dès 2008)' },
    { id: 'elysee', label: 'Présidence · Élysée (M€)', unit: 'M€', desc: 'Dépenses exécutées certifiées par la Cour des comptes (budget unifié dès 2008 ; dotation LFI gelée en 2026)' },
    { id: 'assemblee', label: 'Assemblée · 577 députés (M€)', unit: 'M€', desc: 'Dotation annuelle LFI (mission Pouvoirs publics · indemnités, collaborateurs, 1 300 agents, Palais-Bourbon)' },
    { id: 'senat', label: 'Sénat · 348 sénateurs (M€)', unit: 'M€', desc: 'Dotation annuelle LFI (mission Pouvoirs publics · indemnités, collaborateurs, personnels, Palais & Jardin du Luxembourg)' },
    { id: 'cabinets', label: 'Cabinets ministériels (effectifs)', unit: 'conseillers', desc: 'Conseillers nommés au Journal officiel (Jaunes budgétaires · coût global récent estimé ~160–165 M€/an avec fonctions support)' }
  ];
  if (!metrics.some(m => m.id === financePowerMetric)) financePowerMetric = 'total';
  const activeMetric = metrics.find(m => m.id === financePowerMetric) || metrics[0];
  const isCount = activeMetric.id === 'cabinets';

  const getVal = row => {
    if (activeMetric.id === 'total') {
      if (row.elysee == null) return null;
      return Number(conv(row.elysee + row.assemblee + row.senat, row.year).toFixed(1));
    }
    const raw = row[activeMetric.id] ?? null;
    if (raw == null || isCount) return raw;
    return Number(conv(raw, row.year).toFixed(1));
  };
  const fmtVal = v => isCount ? fmt0.format(v) : fmt1.format(v);

  const termColor = Object.fromEntries((pp.terms || []).map(t => [t.id, t.color]));
  const rows = pp.annual;
  const numericVals = rows.map(getVal).filter(v => v != null);
  const maxVal = Math.max(...numericVals, 1);
  const minVal = isCount ? 0 : Math.max(0, Math.min(...numericVals) * 0.78);

  // Per-quinquennat averages and sequential evolution
  let prevAvg = null;
  const termCards = (pp.terms || []).map(t => {
    const tRows = rows.filter(r => r.term === t.id);
    const vals = tRows.map(getVal).filter(v => v != null);
    const avg = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
    const deltaPct = avg != null && prevAvg != null && prevAvg > 0 ? ((avg - prevAvg) / prevAvg) * 100 : null;
    if (avg != null) prevAvg = avg;
    return `<article class="powers-term-card" style="--term-color:${esc(t.color)}">
      <div class="powers-term-top">
        <span class="powers-term-dot" aria-hidden="true"></span>
        <strong>${esc(t.label)}</strong>
        <span class="bilan-duration-pill">${esc(t.period)}</span>
      </div>
      <div class="powers-term-stat">
        <strong>${avg != null ? `${fmtVal(avg)} ${activeMetric.unit}` : '—'}</strong>
        <small>moyenne annuelle (${esc(t.yearsLabel)}${!isCount && isConst ? ' · € 2026' : ''})</small>
      </div>
      ${deltaPct != null ? `<span class="powers-term-delta ${deltaPct <= 0.5 ? 'pos-pour-text' : 'pos-contre-text'}">${deltaPct >= 0 ? '+' : ''}${fmt1.format(deltaPct)} % vs quinquennat précédent</span>` : '<span class="powers-term-delta powers-term-base">Quinquennat de référence (2007–2012)</span>'}
      <p class="powers-term-note">${esc(t.highlight)}</p>
    </article>`;
  }).join('');

  return `<section id="finSectionPowers" class="polls-panel-card powers-card" aria-label="Coût des institutions et des élus sur 4 quinquennats (2007–2026)">
    <div class="budget-missions-head">
      <div>
        <h3>Coût des institutions &amp; des élus sur 4 quinquennats (2007–2026)${!isCount && isConst ? ' (euros constants 2026)' : ''}</h3>
        <p class="aux-note">${esc(pp.intro)}</p>
      </div>
    </div>

    <div class="powers-metric-pills" role="group" aria-label="Choisir l’institution à comparer">
      ${metrics.map(m => `<button type="button" class="news-chip" data-finance-power="${esc(m.id)}" aria-pressed="${m.id === activeMetric.id}">${esc(m.label)}</button>`).join('')}
    </div>

    <div class="powers-terms-grid">${termCards}</div>

    <div class="powers-chart-box">
      <div class="budget-subhead">
        <h4>Évolution annuelle 2007–2026 · ${esc(activeMetric.label)}${!isCount ? euroSuffix : ''}</h4>
        <div class="powers-legend">
          ${(pp.terms || []).map(t => `<span><i style="background:${esc(t.color)}"></i>${esc(t.period)}</span>`).join('')}
        </div>
      </div>
      <p class="aux-note">${esc(activeMetric.desc)}</p>
      <div class="powers-bars-scroll">
        <div class="finance-bars powers-bars">
          ${rows.map(r => {
            const v = getVal(r);
            const col = termColor[r.term] || '#2a7b5f';
            if (v == null) {
              return `<div class="finance-col powers-col-empty" title="${r.year} : donnée non consolidée — ${esc(r.note)}">
                <span class="finance-val">—</span>
                <span class="finance-bar-track"><span class="finance-bar powers-bar-na"></span></span>
                <span class="finance-year">${String(r.year).slice(2)}</span>
              </div>`;
            }
            const denom = Math.max(maxVal - minVal, 1);
            const hPct = Math.max(14, Math.min(100, ((v - minVal) / denom) * 100));
            return `<div class="finance-col" title="${r.year} : ${fmtVal(v)} ${activeMetric.unit}${!isCount ? euroSuffix : ''} — ${esc(r.note)}">
              <span class="finance-val">${isCount ? fmt0.format(v) : Math.round(v)}</span>
              <span class="finance-bar-track">
                <span class="finance-bar" style="height:${hPct.toFixed(1)}%;background:${esc(col)}"></span>
              </span>
              <span class="finance-year">${r.year}${r.provisional ? '*' : ''}</span>
            </div>`;
          }).join('')}
        </div>
      </div>
    </div>

    <div class="powers-salaries-box">
      <div class="budget-subhead">
        <h4>Rémunérations mensuelles officielles &amp; enveloppes par mandat (2007 → 2026)</h4>
        <span class="bilan-duration-pill">Barèmes réglementaires bruts</span>
      </div>
      <div class="table-wrap">
        <table class="budget-table powers-salary-table">
          <thead>
            <tr>
              <th>Fonction / Mandat</th>
              <th>2007–2012</th>
              <th>2012–2017</th>
              <th>2017–2022</th>
              <th>2024–2026</th>
              <th>Enveloppes fonctionnelles &amp; frais (hors salaire personnel)</th>
            </tr>
          </thead>
          <tbody>
            ${(pp.remunerations || []).map(item => `<tr>
              <td><strong>${esc(item.role)}</strong></td>
              <td>${esc(item.y2007)}</td>
              <td>${esc(item.y2012)}</td>
              <td>${esc(item.y2017)}</td>
              <td><strong>${esc(item.y2026)}</strong></td>
              <td class="powers-allowance-cell">${esc(item.allowances)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <details class="bilan-ministers-box budget-table-details">
      <summary>Tableau annuel détaillé 2007–2026 (Élysée, Assemblée nationale, Sénat, Cabinets${euroSuffix})</summary>
      <div class="table-wrap budget-table-wrap">
        <table class="budget-table powers-annual-table">
          <thead>
            <tr>
              <th>Année &amp; quinquennat</th>
              <th>Élysée (M€)</th>
              <th>Assemblée nat. (M€)</th>
              <th>Sénat (M€)</th>
              <th>Total 3 inst. (M€)</th>
              <th>Cabinets (conseillers JO)</th>
              <th>Fait marquant</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => {
              const elV = r.elysee != null ? conv(r.elysee, r.year) : null;
              const anV = conv(r.assemblee, r.year);
              const snV = conv(r.senat, r.year);
              const tot = elV != null ? elV + anV + snV : null;
              const tObj = (pp.terms || []).find(t => t.id === r.term);
              return `<tr>
                <td><span class="budget-mission-name"><i style="background:${esc(tObj?.color || '#2a7b5f')}"></i><strong>${r.year}${r.provisional ? '*' : ''}</strong> <small style="display:inline;margin-left:4px">${esc(tObj?.label || '')}</small></span></td>
                <td>${elV != null ? `<strong>${fmt1.format(elV)} M€</strong>` : '<small>Non unifié</small>'}</td>
                <td><strong>${fmt1.format(anV)} M€</strong></td>
                <td><strong>${fmt1.format(snV)} M€</strong></td>
                <td>${tot != null ? `<strong>${fmt1.format(tot)} M€</strong>` : '<small>—</small>'}</td>
                <td>${r.cabinets != null ? `<strong>${fmt0.format(r.cabinets)}</strong>` : '<small>—</small>'}</td>
                <td class="powers-note-cell">${esc(r.note)}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </details>
    <p class="aux-note budget-method-note">${esc(pp.note)} · ${(pp.sources || []).map(s => profileLink(s.url, s.label)).join(' · ')}</p>
  </section>`;
}

/* ===========================
   MODE DUEL (1 CONTRE 1) & RECHERCHE GLOBALE (CTRL+K)
   =========================== */
let duelA = '', duelB = '', duelReady = false, duelWired = false, duelVotesData = null;

function syncDuelUrl() {
  if (view !== 'duel' || !duelA || !duelB) return;
  const url = new URL(window.location.href);
  url.searchParams.set('tab', 'duel');
  url.searchParams.set('a', duelA);
  url.searchParams.set('b', duelB);
  const keepHash = url.hash && url.hash !== '#' && !url.hash.startsWith('#tab=') ? url.hash : '';
  try { window.history.replaceState(null, '', url.pathname + url.search + keepHash); } catch {}
}

let duelPropFilter = 'all';

function openDuel(idA, idB) {
  for (const cid of [idA, idB]) {
    if (cid && hiddenCandidates.has(cid)) {
      hiddenCandidates.delete(cid);
      saveHiddenCandidates();
      applyHiddenCandidatesEverywhere();
    }
  }
  duelA = idA;
  duelB = idB;
  duelPropFilter = 'all';
  if (view === 'duel') {
    syncDuelUrl();
    ensureDuelLoaded();
  } else {
    changeView('duel');
    syncDuelUrl();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function ensureDuelLoaded() {
  if (!core) return Promise.resolve();
  if (!duelWired) {
    duelWired = true;
    $('#duelContent')?.addEventListener('click', e => {
      const fBtn = e.target.closest('[data-duel-filter]');
      if (fBtn) {
        duelPropFilter = fBtn.dataset.duelFilter;
        renderDuel();
        return;
      }
      const jBtn = e.target.closest('[data-duel-jump-theme]');
      if (jBtn) {
        const tid = jBtn.dataset.duelJumpTheme;
        if (duelPropFilter !== 'all') {
          duelPropFilter = 'all';
          renderDuel();
        }
        const target = document.getElementById('duel-theme-' + tid);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
    $('#duelSelectA')?.addEventListener('change', e => {
      duelA = e.target.value;
      duelPropFilter = 'all';
      if (duelA === duelB) {
        const alt = visibleCandidates().find(c => c.id !== duelA);
        if (alt) duelB = alt.id;
      }
      syncDuelUrl();
      renderDuel();
    });
    $('#duelSelectB')?.addEventListener('change', e => {
      duelB = e.target.value;
      if (duelB === duelA) {
        const alt = visibleCandidates().find(c => c.id !== duelB);
        if (alt) duelA = alt.id;
      }
      syncDuelUrl();
      renderDuel();
    });
    $('#duelSwapBtn')?.addEventListener('click', () => {
      [duelA, duelB] = [duelB, duelA];
      syncDuelUrl();
      renderDuel();
    });
    $('#duelRandomBtn')?.addEventListener('click', () => {
      const pool = visibleCandidates().filter(c => core.proposals.some(p => p.candidate === c.id));
      const list = pool.length >= 2 ? pool : visibleCandidates();
      if (list.length < 2) return;
      const i = Math.floor(Math.random() * list.length);
      let j = Math.floor(Math.random() * (list.length - 1));
      if (j >= i) j++;
      duelA = list[i].id;
      duelB = list[j].id;
      syncDuelUrl();
      renderDuel();
    });
    $('#duelCopyLinkBtn')?.addEventListener('click', () => {
      syncDuelUrl();
      const base = location.protocol.startsWith('http')
        ? `${location.origin}${location.pathname}?tab=duel&a=${encodeURIComponent(duelA)}&b=${encodeURIComponent(duelB)}`
        : `https://nousvotons.fr/?tab=duel&a=${encodeURIComponent(duelA)}&b=${encodeURIComponent(duelB)}`;
      copyText(base, 'Lien du duel copié !');
    });
    $('#duel')?.addEventListener('error', hideFailedPortrait, true);
  }

  if (duelReady) {
    renderDuel();
    return Promise.resolve();
  }
  $('#duelContent').innerHTML = '<div class="empty">Chargement des données comparatives…</div>';
  return Promise.all([
    profilesData ? Promise.resolve(profilesData) : loadDataset('profiles'),
    faqData ? Promise.resolve(faqData) : loadDataset('faq'),
    pollsData ? Promise.resolve(pollsData) : loadDataset('polls'),
    duelVotesData ? Promise.resolve(duelVotesData) : loadDataset('votes').catch(() => [])
  ]).then(([pr, fq, pl, vt]) => {
    profilesData = pr;
    faqData = fq;
    pollsData = pl;
    duelVotesData = Array.isArray(vt) ? vt : [];
    duelReady = true;
    renderDuel();
  }).catch(() => {
    $('#duelContent').innerHTML = '<div class="empty">Impossible de charger le mode duel. Rechargez la page.</div>';
  });
}

function latestPollAvg(cid) {
  if (!pollsData?.polls?.length) return null;
  const vals = [];
  for (const poll of pollsData.polls) {
    const sc = poll.scores?.[cid];
    if (typeof sc === 'number') vals.push(sc);
  }
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function renderDuel() {
  if (!core || !duelReady) return;
  const vis = visibleCandidates();
  if (vis.length < 2) {
    $('#duelContent').innerHTML = '<div class="empty">Affichez au moins 2 candidats dans les préférences (⚙) pour utiliser le mode Duel.</div>';
    return;
  }

  const sp = new URLSearchParams(window.location.search);
  if (!duelA || !vis.some(c => c.id === duelA)) {
    const reqA = sp.get('a');
    duelA = vis.some(c => c.id === reqA) ? reqA : (vis.find(c => c.id === 'bardella')?.id || vis[0].id);
  }
  if (!duelB || !vis.some(c => c.id === duelB) || duelB === duelA) {
    const reqB = sp.get('b');
    duelB = (vis.some(c => c.id === reqB) && reqB !== duelA)
      ? reqB
      : (vis.find(c => c.id === 'melenchon' && c.id !== duelA)?.id || vis.find(c => c.id !== duelA).id);
  }

  const optsHtml = sel => vis.map(c => `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>${esc(c.name)} (${esc(c.party)})${isWithdrawn(c) ? ' — Retiré' : (isPendingVote(c) ? ' — Soumis à vote' : '')}</option>`).join('');
  $('#duelSelectA').innerHTML = optsHtml(duelA);
  $('#duelSelectB').innerHTML = optsHtml(duelB);
  syncDuelUrl();

  const cA = candidate(duelA), cB = candidate(duelB);
  const pA = profilesData?.profiles?.[duelA] || {};
  const pB = profilesData?.profiles?.[duelB] || {};
  const pollA = latestPollAvg(duelA), pollB = latestPollAvg(duelB);
  const propsA = core.proposals.filter(p => p.candidate === duelA);
  const propsB = core.proposals.filter(p => p.candidate === duelB);

  const heroCard = (c, prof, pollVal, propCount) => `<article class="duel-hero-card" style="--candidate:${esc(c.color)}">
    <div class="duel-hero-top">
      ${profilePortrait(c, false)}
      <div>
        <h3>${esc(c.name)}</h3>
        <p class="duel-party">${esc(c.party)}</p>
        <span class="bilan-duration-pill${isWithdrawn(c) ? ' bilan-duration-withdrawn' : (isPendingVote(c) ? ' bilan-duration-pending' : '')}">${esc(candidacyLabels[c.candidacy?.status] || 'Candidature suivie')}</span>
      </div>
    </div>
    <div class="duel-mini-kpis">
      <div><span>Propositions</span><strong>${propCount}</strong></div>
      <div><span>Sondages récents</span><strong>${pollVal != null ? '~' + pollVal.toFixed(1).replace('.', ',') + ' %' : 'Non testé'}</strong></div>
      <div><span>Étapes parcours</span><strong>${(prof.timeline || []).length}</strong></div>
      <div><span>Dossiers justice</span><strong>${(prof.justice?.items || []).length}</strong></div>
    </div>
    <div class="duel-hero-links">
      <button type="button" class="poll-profile-link" data-open-candidate-profile="${esc(c.id)}">Voir la fiche complète →</button>
    </div>
  </article>`;

  // 1. FAQ side-by-side
  const faqList = (faqData?.faq || []).filter(q => q.answers?.[duelA] || q.answers?.[duelB]);
  const faqHtml = `<section class="polls-panel-card duel-section">
    <div class="budget-subhead">
      <h3>Positions sur les questions fréquentes (FAQ)</h3>
      <span class="bilan-duration-pill">${faqList.length} thème${faqList.length > 1 ? 's' : ''} documenté${faqList.length > 1 ? 's' : ''}</span>
    </div>
    ${faqList.length ? `<div class="duel-rows">${faqList.map(q => {
      const a1 = q.answers?.[duelA], a2 = q.answers?.[duelB];
      const cell = (c, ans) => `<div class="duel-cell${ans ? '' : ' is-missing'}">
        <span class="duel-cell-who" style="color:${esc(c.color)}">${esc(c.name)}</span>
        <p>${esc(ans?.text || 'Position non documentée dans le corpus FAQ.')}</p>
        ${ans?.references?.length ? `<div class="duel-cell-src">${ans.references.map(r => {
          const s = core.sources[r.source];
          return s ? profileLink(s.url + (r.page ? '#page=' + r.page : ''), s.label) : '';
        }).join(' · ')}</div>` : ''}
      </div>`;
      return `<article class="duel-row-card">
        <h4>${esc(q.title)}</h4>
        <div class="duel-two-col">${cell(cA, a1)}${cell(cB, a2)}</div>
      </article>`;
    }).join('')}</div>` : '<p class="aux-note">Aucune question FAQ documentée pour ce duo pour le moment.</p>'}
  </section>`;

  // 2. Proposals by theme side-by-side + Butterfly bar chart + Coverage filters
  const activeThemes = core.themes.filter(t => t[0] !== 'all' && (propsA.some(p => p.theme === t[0]) || propsB.some(p => p.theme === t[0])));
  const themeBuckets = activeThemes.map(t => ({
    id: t[0],
    label: t[1],
    listA: propsA.filter(p => p.theme === t[0]),
    listB: propsB.filter(p => p.theme === t[0])
  }));
  const bothCount = themeBuckets.filter(b => b.listA.length && b.listB.length).length;
  const onlyACount = themeBuckets.filter(b => b.listA.length && !b.listB.length).length;
  const onlyBCount = themeBuckets.filter(b => !b.listA.length && b.listB.length).length;
  const maxThemeVal = Math.max(1, ...themeBuckets.flatMap(b => [b.listA.length, b.listB.length]));

  const butterflyHtml = themeBuckets.length ? `<div class="duel-butterfly" aria-label="Comparaison visuelle du volume de propositions par thème">
    <div class="duel-bf-legend">
      <span class="duel-bf-who duel-bf-who-a"><i style="background:${esc(cA.color)}"></i>${esc(cA.name)} (${propsA.length})</span>
      <span class="duel-bf-title">Volume de mesures par thème</span>
      <span class="duel-bf-who duel-bf-who-b">${esc(cB.name)} (${propsB.length})<i style="background:${esc(cB.color)}"></i></span>
    </div>
    <ul class="duel-bf-rows">${themeBuckets.map(b => {
      const wA = b.listA.length ? Math.max(8, Math.round((b.listA.length / maxThemeVal) * 100)) : 0;
      const wB = b.listB.length ? Math.max(8, Math.round((b.listB.length / maxThemeVal) * 100)) : 0;
      return `<li>
        <div class="duel-bf-side duel-bf-left">
          <span class="duel-bf-num">${b.listA.length}</span>
          <span class="duel-bf-track"><span class="duel-bf-bar" style="width:${wA}%;background:${esc(cA.color)}"></span></span>
        </div>
        <button type="button" class="duel-bf-mid" data-duel-jump-theme="${esc(b.id)}">
          <span class="theme-icon" aria-hidden="true">${themeIconSvg(b.id)}</span>
          <span>${esc(b.label)}</span>
        </button>
        <div class="duel-bf-side duel-bf-right">
          <span class="duel-bf-track"><span class="duel-bf-bar" style="width:${wB}%;background:${esc(cB.color)}"></span></span>
          <span class="duel-bf-num">${b.listB.length}</span>
        </div>
      </li>`;
    }).join('')}</ul>
  </div>` : '';

  const filteredBuckets = themeBuckets.filter(b => {
    if (duelPropFilter === 'both') return b.listA.length && b.listB.length;
    if (duelPropFilter === 'onlyA') return b.listA.length && !b.listB.length;
    if (duelPropFilter === 'onlyB') return !b.listA.length && b.listB.length;
    return true;
  });

  const propHtml = `<section class="polls-panel-card duel-section">
    <div class="budget-subhead">
      <h3>Propositions sourcées, thème par thème</h3>
      <span class="bilan-duration-pill">${propsA.length} vs ${propsB.length} mesures recensées</span>
    </div>
    ${butterflyHtml}
    ${themeBuckets.length ? `<div class="duel-coverage-bar" role="group" aria-label="Filtrer par couverture thématique">
      <button type="button" class="news-chip" data-duel-filter="all" aria-pressed="${duelPropFilter === 'all'}">Tous les thèmes (${themeBuckets.length})</button>
      <button type="button" class="news-chip" data-duel-filter="both" aria-pressed="${duelPropFilter === 'both'}">Les deux en parlent (${bothCount})</button>
      <button type="button" class="news-chip" data-duel-filter="onlyA" aria-pressed="${duelPropFilter === 'onlyA'}">Uniquement ${esc(candidateLastName(cA))} (${onlyACount})</button>
      <button type="button" class="news-chip" data-duel-filter="onlyB" aria-pressed="${duelPropFilter === 'onlyB'}">Uniquement ${esc(candidateLastName(cB))} (${onlyBCount})</button>
    </div>` : ''}
    ${filteredBuckets.length ? `<div class="duel-rows">${filteredBuckets.map(b => {
      const col = (c, list) => `<div class="duel-cell${list.length ? ' has-accent' : ' is-missing'}" style="--candidate:${esc(c.color)}">
        <span class="duel-cell-who" style="color:${esc(c.color)}">${esc(c.name)} (${list.length})</span>
        ${list.length ? `<ul class="duel-prop-list">${list.map(p => {
          const isSaved = saved.has(p.id);
          return `<li>
            <div class="duel-prop-head">
              <strong>${esc(p.title)}</strong>
              <button type="button" class="bookmark" data-save="${esc(p.id)}" aria-pressed="${isSaved}" aria-label="Favori">${isSaved ? '★' : '☆'}</button>
            </div>
            ${p.detail ? `<p>${esc(p.detail)}</p>` : ''}
            <div class="duel-cell-src">${sourceLink(p)}</div>
          </li>`;
        }).join('')}</ul>` : '<p>Aucune mesure recensée sur ce thème dans le corpus actuel.</p>'}
      </div>`;
      return `<article class="duel-row-card" id="duel-theme-${esc(b.id)}">
        <h4 class="duel-theme-heading"><span class="theme-icon" aria-hidden="true">${themeIconSvg(b.id)}</span> ${esc(b.label)}</h4>
        <div class="duel-two-col">${col(cA, b.listA)}${col(cB, b.listB)}</div>
      </article>`;
    }).join('')}</div>` : '<p class="aux-note">Aucun thème ne correspond à ce filtre de couverture.</p>'}
  </section>`;

  // 3. Common Assembly votes from votes.json (tuples: [leg, num, date, title, { cid: position }])
  const allBallots = duelVotesData || [];
  let countA = 0, countB = 0;
  const common = [];
  for (const row of allBallots) {
    const map = row[4];
    if (!map) continue;
    const posA = map[duelA];
    const posB = map[duelB];
    if (posA) countA++;
    if (posB) countB++;
    if (['Pour', 'Contre', 'Abstention'].includes(posA) && ['Pour', 'Contre', 'Abstention'].includes(posB)) {
      common.push({ leg: row[0], num: row[1], date: row[2], title: row[3], posA, posB });
    }
  }
  let votesHtml = '';
  if (countA || countB) {
    const sameCount = common.filter(x => x.posA === x.posB).length;
    const agreePct = common.length ? Math.round((sameCount / common.length) * 100) : null;
    votesHtml = `<section class="polls-panel-card duel-section">
      <div class="budget-subhead">
        <h3>Votes à l’Assemblée nationale</h3>
        <span class="bilan-duration-pill">${countA} vs ${countB} scrutins recensés</span>
      </div>
      ${common.length ? `
        <div class="duel-votes-banner">
          <strong>${agreePct} % de votes identiques</strong>
          <span>sur ${common.length} scrutin${common.length > 1 ? 's' : ''} exprimé${common.length > 1 ? 's' : ''} en commun (${sameCount} accords · ${common.length - sameCount} divergences)</span>
        </div>
        <details class="bilan-ministers-box">
          <summary>Voir les ${Math.min(common.length, 40)} scrutins communs les plus récents</summary>
          <ul class="duel-votes-list">
            ${common.slice(0, 40).map(x => `<li class="${x.posA === x.posB ? 'is-agree' : 'is-diff'}">
              <div class="duel-vote-meta">
                <small>${esc(fmt(x.date))} · ${x.leg}e lég. n°${x.num}</small>
                <span class="quiz-diff ${x.posA === x.posB ? 'quiz-diff-same' : 'quiz-diff-far'}">${x.posA === x.posB ? 'Même vote' : 'Opposés'}</span>
              </div>
              <strong>${esc(x.title)}</strong>
              <p>${esc(candidateLastName(cA))} : <em>${esc(x.posA)}</em> · ${esc(candidateLastName(cB))} : <em>${esc(x.posB)}</em></p>
            </li>`).join('')}
          </ul>
        </details>` : `<p class="aux-note">${countA && countB ? 'Aucun scrutin exprimé en commun sur la même législature.' : 'Un seul des deux candidats dispose d’un historique de scrutins à l’Assemblée nationale dans ce corpus.'}</p>`}
    </section>`;
  }

  $('#duelContent').innerHTML = `
    <div class="duel-hero-grid">
      ${heroCard(cA, pA, pollA, propsA.length)}
      ${heroCard(cB, pB, pollB, propsB.length)}
    </div>
    ${faqHtml}
    ${propHtml}
    ${votesHtml}`;
}

/* ===========================
   PARTIS POLITIQUES (ANNUAIRE + FICHES DÉTAILLÉES)
   =========================== */
let activePartyId = '';
let activePartyTab = 'essentiel';
let partyFamilyFilter = 'all';
let partyOnlyWithCand = false;
let partySort = 'seats';
let partySearchQuery = '';
let partiesWired = false;

function findPartyForCandidate(cid) {
  if (!partiesData?.parties?.length || !cid) return null;
  const person = candidate(cid);
  // Prefer direct party name match when a candidate is linked to 2 formations (e.g., Glucksmann -> Place publique)
  if (person) {
    const pNorm = normalize(person.party);
    const exact = partiesData.parties.find(pt => normalize(pt.name) === pNorm);
    if (exact) return exact;
  }
  return partiesData.parties.find(pt => (pt.candidates || []).includes(cid)) || null;
}

function syncPartyUrl(push = false) {
  if (view !== 'partis') return;
  let nextHref;
  if (CAN_USE_CLEAN_PATHS) {
    nextHref = activePartyId ? `/partis/${encodeURIComponent(activePartyId)}` : '/partis';
  } else {
    const url = new URL(window.location.href);
    url.searchParams.set('tab', 'partis');
    if (activePartyId) url.searchParams.set('party', activePartyId);
    else url.searchParams.delete('party');
    nextHref = url.pathname + url.search;
  }
  if (nextHref === location.pathname + location.search) return;
  try {
    if (push) window.history.pushState(null, '', nextHref);
    else window.history.replaceState(null, '', nextHref);
  } catch {}
}

function openParty(partyId) {
  activePartyId = partyId || '';
  activePartyTab = 'essentiel';
  if (view !== 'partis') {
    view = 'partis';
    renderNavigation();
  }
  syncPartyUrl(true);
  ensurePartiesLoaded().then(() => {
    renderParties();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

function partyHemicycleSvg(filled, total, color) {
  const dots = [];
  const rows = [
    { r: 22, count: 7 },
    { r: 32, count: 11 },
    { r: 42, count: 15 }
  ];
  const totalDots = rows.reduce((s, r) => s + r.count, 0); // 33 dots
  const filledDots = filled <= 0 ? 0 : Math.max(1, Math.min(totalDots, Math.round((filled / Math.max(total, 1)) * totalDots)));
  const allPts = [];
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      const angle = Math.PI - (i / (row.count - 1)) * Math.PI;
      allPts.push({
        angle,
        x: 56 + row.r * Math.cos(angle),
        y: 52 - row.r * Math.sin(angle)
      });
    }
  }
  // Sort left-to-right by angle so filled seats cluster cleanly
  allPts.sort((a, b) => b.angle - a.angle);
  allPts.forEach((pt, idx) => {
    const isOn = idx < filledDots;
    dots.push(`<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="2.9" fill="${isOn ? esc(color) : 'currentColor'}" opacity="${isOn ? '0.96' : '0.16'}"/>`);
  });
  return `<svg class="party-hemi-svg" viewBox="0 0 112 58" aria-hidden="true">${dots.join('')}</svg>`;
}

function partyOrientationArcSvg(spectrum, color) {
  const clamped = Math.max(4, Math.min(96, Number(spectrum) || 50));
  const angle = Math.PI - (clamped / 100) * Math.PI;
  const cx = 28 + 20 * Math.cos(angle);
  const cy = 27 - 20 * Math.sin(angle);
  return `<svg class="party-orient-arc" viewBox="0 0 56 32" aria-hidden="true">
    <path d="M8,27 A20,20 0 0,1 48,27" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" opacity="0.16"/>
    <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.5" fill="${esc(color)}" stroke="#fff" stroke-width="1.6"/>
  </svg>`;
}

function partySpectrumSvg(allParties, currentParty) {
  const W = 920, H = 170, padL = 44, padR = 44, barY = 92;
  const plotW = W - padL - padR;
  const xOf = sp => padL + (Math.max(2, Math.min(98, sp)) / 100) * plotW;

  const sorted = [...allParties].sort((a, b) => a.spectrum - b.spectrum);
  // Stagger vertical offsets so close parties never collide
  const placed = sorted.map((p, idx) => {
    const x = xOf(p.spectrum);
    const isCur = p.id === currentParty.id;
    const lane = isCur ? 0 : (idx % 2 === 0 ? -1 : 1) * (idx % 4 < 2 ? 24 : 46);
    return { p, x, y: barY + lane, isCur };
  });

  const zones = [
    { x: padL, lbl: 'Extrême gauche' },
    { x: padL + plotW * 0.25, lbl: 'Gauche' },
    { x: padL + plotW * 0.50, lbl: 'Centre' },
    { x: padL + plotW * 0.75, lbl: 'Droite' },
    { x: padL + plotW, lbl: 'Extrême droite' }
  ];

  return `<svg class="party-spectrum-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Positionnement politique gauche-droite des 26 partis">
    <defs>
      <linearGradient id="nvSpectrumGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#9e1c20"/>
        <stop offset="26%" stop-color="#d4526e"/>
        <stop offset="52%" stop-color="#c99a44"/>
        <stop offset="76%" stop-color="#2f5796"/>
        <stop offset="100%" stop-color="#1f3154"/>
      </linearGradient>
    </defs>
    <rect x="${padL}" y="${barY - 4}" width="${plotW}" height="8" rx="4" fill="url(#nvSpectrumGrad)" opacity="0.28"/>
    ${zones.map((z, i) => `<text x="${z.x.toFixed(1)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === zones.length - 1 ? 'end' : 'middle'}" class="party-spec-axis">${esc(z.lbl)}</text>`).join('')}
    ${placed.filter(item => !item.isCur).map(({ p, x, y }) => `
      <g class="party-spec-node" data-open-party="${esc(p.id)}" tabindex="0" role="button" aria-label="Voir la fiche ${esc(p.name)}">
        <line x1="${x.toFixed(1)}" y1="${barY}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${esc(p.color)}" stroke-width="1.2" opacity="0.45"/>
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" fill="${esc(p.color)}" stroke="#fff" stroke-width="1.6"/>
        <text x="${x.toFixed(1)}" y="${(y < barY ? y - 9 : y + 16).toFixed(1)}" text-anchor="middle" class="party-spec-lbl">${esc(p.acronym)}</text>
        <title>${esc(p.name)} (${esc(p.nuance)}) — Cliquer pour ouvrir</title>
      </g>`).join('')}
    ${placed.filter(item => item.isCur).map(({ p, x }) => `
      <g class="party-spec-active">
        <circle cx="${x.toFixed(1)}" cy="${barY}" r="15" fill="${esc(p.color)}" opacity="0.22"/>
        <circle cx="${x.toFixed(1)}" cy="${barY}" r="9.5" fill="${esc(p.color)}" stroke="#fff" stroke-width="2.5"/>
        <text x="${x.toFixed(1)}" y="${barY - 21}" text-anchor="middle" class="party-spec-active-lbl" fill="${esc(p.color)}">${esc(p.name)} (${esc(p.acronym)})</text>
      </g>`).join('')}
  </svg>`;
}

function ensurePartiesLoaded() {
  if (!partiesWired) {
    partiesWired = true;
    const sec = $('#partis');
    if (sec) {
      sec.addEventListener('error', hideFailedPortrait, true);
      sec.addEventListener('click', e => {
        const backBtn = e.target.closest('[data-party-back]');
        if (backBtn) {
          activePartyId = '';
          syncPartyUrl();
          renderParties();
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        const famBtn = e.target.closest('[data-party-family]');
        if (famBtn) {
          partyFamilyFilter = famBtn.dataset.partyFamily;
          renderParties();
          return;
        }
        const sortBtn = e.target.closest('[data-party-sort]');
        if (sortBtn) {
          partySort = sortBtn.dataset.partySort;
          renderParties();
          return;
        }
        const resetBtn = e.target.closest('#resetPartiesFilter');
        if (resetBtn) {
          partyFamilyFilter = 'all';
          partyOnlyWithCand = false;
          partySort = 'seats';
          partySearchQuery = '';
          renderParties();
          return;
        }
        const tabBtn = e.target.closest('[data-party-tab]');
        if (tabBtn) {
          activePartyTab = tabBtn.dataset.partyTab;
          if (activePartyTab === 'actu' && !newsData) {
            loadDataset('news').then(d => { newsData = d; if (view === 'partis') renderParties(); }).catch(() => {});
          }
          renderParties();
          return;
        }
        const candJump = e.target.closest('[data-party-open-cand]');
        if (candJump) {
          openCandidate(candJump.dataset.partyOpenCand);
          return;
        }
        const propJump = e.target.closest('[data-party-open-props]');
        if (propJump) {
          const cid = propJump.dataset.partyOpenProps;
          selected.clear();
          selected.add(cid);
          theme = 'all';
          proposalMode = 'cards';
          proposalModeManual = false;
          changeView('explore');
          render();
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        const openP = e.target.closest('[data-open-party]');
        if (openP) {
          openParty(openP.dataset.openParty);
        }
      });
      sec.addEventListener('keydown', e => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-open-party]')) {
          e.preventDefault();
          openParty(e.target.closest('[data-open-party]').dataset.openParty);
        }
      });
      sec.addEventListener('input', e => {
        if (e.target.id === 'partySearchInput') {
          partySearchQuery = e.target.value;
          renderPartiesGridOnly();
        }
      });
      sec.addEventListener('change', e => {
        if (e.target.id === 'partyOnlyCandToggle') {
          partyOnlyWithCand = e.target.checked;
          renderParties();
        }
      });
    }
  }

  const reqParty = partyFromUrl();
  if (reqParty && !activePartyId) activePartyId = reqParty;

  if (partiesReady) {
    renderParties();
    return Promise.resolve();
  }
  const host = $('#partisContent');
  if (host) host.innerHTML = '<div class="empty">Chargement des partis politiques…</div>';
  return loadDataset('parties').then(d => {
    partiesData = d;
    partiesReady = true;
    renderParties();
  }).catch(() => {
    if (host) host.innerHTML = '<div class="empty">Les partis politiques n’ont pas pu être chargés. Rechargez la page.</div>';
  });
}

function getFilteredParties() {
  if (!partiesData?.parties) return [];
  const qNorm = normalize(partySearchQuery).trim();
  const words = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
  let list = partiesData.parties.filter(pt => {
    if (partyFamilyFilter !== 'all' && pt.family !== partyFamilyFilter) return false;
    if (partyOnlyWithCand && !(pt.candidates || []).some(cid => !hiddenCandidates.has(cid))) return false;
    if (words.length) {
      const hay = normalize([
        pt.name, pt.acronym, pt.nuance, pt.summary,
        ...(pt.ideologies || []),
        ...(pt.leaders || []).map(l => l.name),
        ...(pt.candidates || []).map(cid => candidate(cid)?.name || '')
      ].join(' '));
      if (!words.every(w => hay.includes(w))) return false;
    }
    return true;
  });
  if (partySort === 'az') {
    list.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  } else if (partySort === 'spectrum') {
    list.sort((a, b) => a.spectrum - b.spectrum || a.name.localeCompare(b.name, 'fr'));
  } else {
    list.sort((a, b) => (b.seats.an - a.seats.an) || (b.seats.senat - a.seats.senat) || (b.seats.pe - a.seats.pe) || ((b.funding?.amountM || 0) - (a.funding?.amountM || 0)) || a.name.localeCompare(b.name, 'fr'));
  }
  return list;
}

function renderPartyCardHtml(pt) {
  const linkedCands = (pt.candidates || []).map(cid => candidate(cid)).filter(c => c && !hiddenCandidates.has(c.id));
  const totalParl = (pt.seats?.an || 0) + (pt.seats?.senat || 0) + (pt.seats?.pe || 0);
  const fmtMoney = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `<article class="party-card" style="--party:${esc(pt.color)}" data-open-party="${esc(pt.id)}" tabindex="0" role="button" aria-label="Ouvrir la fiche de ${esc(pt.name)}">
    <div class="party-card-top">
      <div class="party-card-id">
        <span class="party-monogram">${esc(pt.acronym)}</span>
        <div class="party-card-titles">
          <h3>${esc(pt.name)}</h3>
          <small>Depuis ${esc(pt.founded)}</small>
        </div>
      </div>
      <div class="party-card-orient">
        ${partyOrientationArcSvg(pt.spectrum, pt.color)}
        <span>${esc(pt.nuance)}</span>
      </div>
    </div>
    <div class="party-card-chips">
      ${totalParl > 0 ? `
        ${pt.seats.an > 0 ? `<span class="party-seat-chip"><strong>${pt.seats.an}</strong> dép.</span>` : ''}
        ${pt.seats.senat > 0 ? `<span class="party-seat-chip"><strong>${pt.seats.senat}</strong> sén.</span>` : ''}
        ${pt.seats.pe > 0 ? `<span class="party-seat-chip"><strong>${pt.seats.pe}</strong> eurodép.</span>` : ''}
      ` : '<span class="party-seat-chip is-muted">Hors Parlement</span>'}
      ${pt.funding?.amountM > 0 ? `<span class="party-fund-chip" title="Aide publique annuelle 2026 (CNCCFP)">${fmtMoney.format(pt.funding.amountM)} M€/an</span>` : ''}
    </div>
    <p class="party-card-summary">${esc(pt.summary)}</p>
    <div class="party-card-foot">
      ${linkedCands.length ? `<div class="party-card-cands">${linkedCands.map(c => `<span class="party-cand-pill${candStatusClass(c)}">${profilePortrait(c, true)}<span>${esc(c.name)}</span></span>`).join('')}</div>` : '<span class="party-no-cand">Sans candidat déclaré 2027</span>'}
      <span class="party-card-arrow">Fiche →</span>
    </div>
  </article>`;
}

function renderPartiesGridOnly() {
  const list = getFilteredParties();
  const countEl = $('#partiesResultSummary');
  const resetEl = $('#resetPartiesFilter');
  const gridEl = $('#partiesGrid');
  if (countEl) {
    countEl.textContent = `${list.length} parti${list.length > 1 ? 's' : ''} affiché${list.length > 1 ? 's' : ''} sur ${partiesData.parties.length}`;
  }
  if (resetEl) {
    resetEl.hidden = partyFamilyFilter === 'all' && !partyOnlyWithCand && !partySearchQuery.trim() && partySort === 'seats';
  }
  if (gridEl) {
    gridEl.innerHTML = list.length
      ? list.map(renderPartyCardHtml).join('')
      : '<div class="empty" style="grid-column:1/-1"><h3>Aucun parti ne correspond à ces critères.</h3><p>Essayez d’élargir votre recherche ou de réinitialiser les filtres.</p></div>';
  }
}

function renderParties() {
  const host = $('#partisContent');
  if (!host || !partiesData) return;

  if (activePartyId) {
    const pt = partiesData.parties.find(p => p.id === activePartyId);
    if (pt) {
      renderPartyDetail(pt);
      return;
    }
    activePartyId = '';
  }

  const totalParties = partiesData.parties.length;
  const withCandCount = partiesData.parties.filter(p => (p.candidates || []).length > 0).length;
  const decree = partiesData.fundingDecree || {};
  const fmt1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  host.innerHTML = `
    <div class="parties-hero-bento">
      <div class="parties-hero-copy">
        <p class="bento-kicker"><span class="bento-live-dot" aria-hidden="true"></span>PAYSAGE POLITIQUE · 2026–2027</p>
        <h2 id="partisTitle">Les partis politiques <em>en France</em></h2>
        <p class="parties-hero-lead">Poids parlementaire à l’Assemblée nationale, au Sénat et au Parlement européen, positionnement politique, résultats électoraux et financement public annuel (CNCCFP).</p>
        <div class="polls-hero-stats">
          <span><strong>${totalParties}</strong> formations référencées</span>
          <span><strong>${withCandCount}</strong> avec candidat 2027</span>
          <span>Aide publique 2026 : <strong>${fmt1.format(decree.totalNationalM || 64.26)} M€</strong></span>
        </div>
      </div>
    </div>

    <div class="news-filters parties-toolbar">
      <div class="polls-filter-group" role="group" aria-label="Filtrer par sensibilité politique">
        <span class="news-filter-label">Sensibilité</span>
        <div class="news-formats">
          ${(partiesData.families || []).map(f => `<button type="button" class="news-chip" data-party-family="${esc(f.id)}" aria-pressed="${partyFamilyFilter === f.id}">${esc(f.label)}</button>`).join('')}
        </div>
      </div>
      <div class="parties-toolbar-bottom">
        <label class="news-search parties-search-box">
          <span class="news-filter-label">Recherche</span>
          <input id="partySearchInput" type="search" value="${esc(partySearchQuery)}" placeholder="Parti, sigle, dirigeant, candidat…" aria-label="Rechercher un parti politique">
        </label>
        <label class="news-toggle">
          <input id="partyOnlyCandToggle" type="checkbox" ${partyOnlyWithCand ? 'checked' : ''}>
          <span>Avec candidat 2027 uniquement</span>
        </label>
        <div class="profile-sort-group" role="group" aria-label="Trier les partis">
          <button type="button" class="sort-pill" data-party-sort="seats" aria-pressed="${partySort === 'seats'}">Par députés</button>
          <button type="button" class="sort-pill" data-party-sort="spectrum" aria-pressed="${partySort === 'spectrum'}">Gauche → Droite</button>
          <button type="button" class="sort-pill" data-party-sort="az" aria-pressed="${partySort === 'az'}">A → Z</button>
        </div>
      </div>
    </div>

    <div class="news-results-bar">
      <p id="partiesResultSummary" aria-live="polite"></p>
      <button id="resetPartiesFilter" type="button" class="news-reset" hidden>Réinitialiser</button>
    </div>

    <div id="partiesGrid" class="parties-grid"></div>
    <p class="aux-note parties-method-foot">${esc(partiesData.methodNote || '')} · <a href="${esc(decree.cnccfpUrl || 'https://www.cnccfp.fr/')}" target="_blank" rel="noopener noreferrer">Comptes des partis (CNCCFP) ↗</a></p>`;

  renderPartiesGridOnly();
}

function renderPartyDetail(pt) {
  const host = $('#partisContent');
  const all = partiesData.parties;
  const idx = all.findIndex(p => p.id === pt.id);
  const prevP = all[(idx - 1 + all.length) % all.length];
  const nextP = all[(idx + 1) % all.length];
  const linkedCands = (pt.candidates || []).map(cid => candidate(cid)).filter(Boolean);
  const fmt2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmt1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const decree = partiesData.fundingDecree || {};
  const anPct = ((pt.seats.an / 577) * 100);
  const fundSharePct = pt.funding?.amountM > 0 && decree.totalNationalM ? ((pt.funding.amountM / decree.totalNationalM) * 100) : 0;

  const primaryCand = linkedCands[0] || null;
  const otherDuelCand = primaryCand ? (visibleCandidates().find(c => c.id !== primaryCand.id && !isWithdrawn(c)) || null) : null;

  // Sub-tab body
  let tabBody = '';
  if (activePartyTab === 'essentiel') {
    tabBody = `
      <div class="party-kpi-grid">
        <article class="party-kpi-card">
          <span class="party-kpi-label">Assemblée nationale</span>
          <div class="party-kpi-row">
            <div><strong class="party-kpi-num">${pt.seats.an}</strong><span class="party-kpi-den">/ 577</span></div>
            ${partyHemicycleSvg(pt.seats.an, 577, pt.color)}
          </div>
          <p class="party-kpi-sub">${esc(pt.seats.anGroup)}</p>
        </article>
        <article class="party-kpi-card">
          <span class="party-kpi-label">Sénat</span>
          <div class="party-kpi-row">
            <div><strong class="party-kpi-num">${pt.seats.senat}</strong><span class="party-kpi-den">/ 348</span></div>
            ${partyHemicycleSvg(pt.seats.senat, 348, pt.color)}
          </div>
          <p class="party-kpi-sub">${esc(pt.seats.senatGroup)}</p>
        </article>
        <article class="party-kpi-card">
          <span class="party-kpi-label">Parlement européen</span>
          <div class="party-kpi-row">
            <div><strong class="party-kpi-num">${pt.seats.pe}</strong><span class="party-kpi-den">/ 81 FR</span></div>
            ${partyHemicycleSvg(pt.seats.pe, 81, pt.color)}
          </div>
          <p class="party-kpi-sub">${esc(pt.seats.peGroup)}</p>
        </article>
        <article class="party-kpi-card">
          <span class="party-kpi-label">Aide publique ${pt.funding?.year || 2026}</span>
          <div class="party-kpi-row">
            <div><strong class="party-kpi-num">${pt.funding?.amountM > 0 ? `${fmt2.format(pt.funding.amountM)} M€` : '0 €'}</strong></div>
          </div>
          <p class="party-kpi-sub">${pt.members?.count ? `Adhérents : ${esc(pt.members.count)}` : 'Cotisations & dons privés'}</p>
        </article>
      </div>

      <div class="party-two-col">
        <section class="polls-panel-card">
          <h3>Présentation &amp; identité</h3>
          <p class="party-detail-summary">${esc(pt.summary)}</p>
          <dl class="party-id-dl">
            <div><dt>Fondation</dt><dd>${esc(pt.founded)}</dd></div>
            <div><dt>Nuance officielle</dt><dd>${esc(pt.nuance)}</dd></div>
            <div><dt>Siège national</dt><dd>${esc(pt.headquarters)}</dd></div>
            <div><dt>Adhérents</dt><dd>${esc(pt.members?.count || 'Non publié')} <small>(${esc(pt.members?.note || '')})</small></dd></div>
            <div><dt>Site officiel</dt><dd><a href="${esc(pt.website)}" target="_blank" rel="noopener noreferrer">${esc(pt.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))} ↗</a></dd></div>
          </dl>
        </section>

        <section class="polls-panel-card">
          <h3>Dirigeants &amp; figures clés</h3>
          <ul class="party-leaders-list">
            ${(pt.leaders || []).map(l => {
              const initials = l.name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
              return `<li>
                <span class="party-leader-badge" style="background:${esc(pt.color)}">${esc(initials)}</span>
                <div>
                  <strong>${esc(l.name)}</strong>
                  <small>${esc(l.role)}</small>
                </div>
              </li>`;
            }).join('')}
          </ul>
          <div class="party-cross-actions">
            ${primaryCand ? `<button type="button" class="aux-primary" data-party-open-props="${esc(primaryCand.id)}">Propositions de ${esc(candidateLastName(primaryCand))} →</button>` : ''}
            ${primaryCand && otherDuelCand ? `<button type="button" class="secondary" data-open-duel="${esc(primaryCand.id)},${esc(otherDuelCand.id)}">⚔️ Lancer un Duel</button>` : ''}
            <button type="button" class="secondary" data-view="quiz">Tester ma proximité (Quiz)</button>
          </div>
        </section>
      </div>`;
  } else if (activePartyTab === 'idees') {
    tabBody = `
      <section class="polls-panel-card">
        <div class="polls-panel-head">
          <div>
            <h3>Positionnement sur l’axe gauche–droite</h3>
            <p class="aux-note">Repère indicatif basé sur la nuance officielle du ministère de l’Intérieur. Cliquez sur n’importe quel autre parti pour consulter sa fiche.</p>
          </div>
          <span class="polls-period-pill">${esc(pt.nuance)}</span>
        </div>
        <div class="party-spectrum-wrap">${partySpectrumSvg(all, pt)}</div>
        <div class="party-ideologies">
          ${(pt.ideologies || []).map(tag => `<span class="party-ideo-pill">${esc(tag)}</span>`).join('')}
        </div>
      </section>

      <section class="polls-panel-card" style="margin-top:18px">
        <h3>Grands axes défendus par ${esc(pt.name)}</h3>
        <div class="party-planks-grid">
          ${(pt.planks || []).map(pl => `<article class="party-plank-card">
            <span class="party-plank-theme">${esc(pl.theme)}</span>
            <p>${esc(pl.text)}</p>
          </article>`).join('')}
        </div>
      </section>`;
  } else if (activePartyTab === 'elus') {
    const maxElec = Math.max(25, ...(pt.elections || []).map(e => e.pct || 0));
    const anMajorityPct = Math.min(100, (pt.seats.an / 577) * 100);
    tabBody = `
      <div class="party-two-col">
        <section class="polls-panel-card">
          <h3>Poids à l’Assemblée nationale</h3>
          <p class="aux-note">${pt.seats.an} siège${pt.seats.an > 1 ? 's' : ''} sur 577 (${fmt1.format(anPct)} %) · Majorité absolue : 289 sièges.</p>
          <div class="party-maj-track" aria-label="${pt.seats.an} députés sur 577">
            <span class="party-maj-fill" style="width:${anMajorityPct.toFixed(1)}%;background:${esc(pt.color)}"></span>
            <span class="party-maj-line" title="Majorité absolue : 289 sièges"></span>
          </div>
          <div class="party-maj-legend">
            <span><strong>${pt.seats.an}</strong> députés (${esc(pt.seats.anGroup)})</span>
            <span>Seuil majorité : <strong>289</strong></span>
          </div>

          <h4 class="party-subhead">Résultats électoraux récents</h4>
          <ul class="party-elec-list">
            ${(pt.elections || []).map(el => `<li>
              <div class="party-elec-top">
                <strong>${esc(el.label)}</strong>
                <span>${el.pct > 0 ? `${fmt2.format(el.pct)} %` : '—'}</span>
              </div>
              ${el.pct > 0 ? `<div class="party-elec-track"><span style="width:${Math.max(2, (el.pct / maxElec) * 100).toFixed(1)}%;background:${esc(pt.color)}"></span></div>` : ''}
              <small>${esc(el.detail)}</small>
            </li>`).join('')}
          </ul>
        </section>

        <section class="polls-panel-card party-funding-card">
          <div class="polls-panel-head">
            <div>
              <h3>Financement public (CNCCFP)</h3>
              <p class="aux-note">Répartition fixée par le décret n° 2026-149 du 3 mars 2026 (loi du 11 mars 1988).</p>
            </div>
            <span class="polls-period-pill">${pt.funding?.year || 2026}</span>
          </div>
          <div class="party-fund-hero">
            <strong>${pt.funding?.amountM > 0 ? `${fmt2.format(pt.funding.amountM)} M€` : '0 € d’aide directe'}</strong>
            ${fundSharePct > 0 ? `<span>soit <strong>${fmt1.format(fundSharePct)} %</strong> de l’enveloppe nationale (${fmt2.format(decree.totalNationalM || 64.26)} M€)</span>` : '<span>Financement par cotisations et dons privés</span>'}
          </div>
          ${fundSharePct > 0 ? `<div class="party-elec-track" style="margin:10px 0 12px"><span style="width:${Math.max(2, fundSharePct * 3.5).toFixed(1)}%;background:${esc(pt.color)}"></span></div>` : ''}
          <p class="party-fund-note">${esc(pt.funding?.note || '')}</p>
          <div class="party-fund-rules">
            <p><strong>Comment est calculée l’aide de l’État ?</strong></p>
            <ul>
              <li><strong>1re fraction (30,08 M€)</strong> : proportionnelle aux voix du 1er tour des législatives 2024 (≥ 1 % dans ≥ 50 circonscriptions), modulée selon la parité.</li>
              <li><strong>2e fraction (34,19 M€)</strong> : proportionnelle au nombre de députés et sénateurs rattachés au parti.</li>
            </ul>
          </div>
          <p class="aux-note" style="margin-top:12px">Sources : <a href="${esc(decree.cnccfpUrl || 'https://www.cnccfp.fr/')}" target="_blank" rel="noopener noreferrer">Comptes publiés par la CNCCFP ↗</a> · <a href="${esc(decree.url || 'https://www.legifrance.gouv.fr/')}" target="_blank" rel="noopener noreferrer">${esc(decree.label || 'Légifrance')} ↗</a></p>
        </section>
      </div>`;
  } else {
    // Actualités & Propositions
    const candIdsSet = new Set(pt.candidates || []);
    const linkedProps = core.proposals.filter(p => candIdsSet.has(p.candidate));
    const linkedNews = newsData ? (newsData.articles || []).filter(a => (a.people || []).some(pid => candIdsSet.has(pid))).slice(0, 8) : null;
    tabBody = `
      <div class="party-two-col">
        <section class="polls-panel-card">
          <div class="polls-panel-head">
            <div>
              <h3>Propositions sourcées (${linkedProps.length})</h3>
              <p class="aux-note">Mesures recensées dans Nous Votons pour les personnalités issues de ${esc(pt.name)}.</p>
            </div>
            ${primaryCand && linkedProps.length ? `<button type="button" class="poll-profile-link" data-party-open-props="${esc(primaryCand.id)}">Tout voir →</button>` : ''}
          </div>
          ${linkedProps.length ? `<ul class="party-props-list">
            ${linkedProps.slice(0, 8).map(pr => `<li>
              <span class="party-plank-theme">${esc(topic(pr.theme))}</span>
              <strong>${esc(pr.title)}</strong>
              ${pr.detail ? `<p>${esc(pr.detail)}</p>` : ''}
            </li>`).join('')}
          </ul>` : '<p class="aux-note">Aucune proposition présidentielle 2027 indexée pour cette formation pour le moment.</p>'}
        </section>

        <section class="polls-panel-card">
          <h3>Dernières actualités &amp; médias</h3>
          ${linkedNews === null ? '<p class="aux-note">Chargement des actualités récentes…</p>' : (linkedNews.length ? `<ul class="party-news-list">
            ${linkedNews.map(a => `<li>
              <div class="party-news-meta"><span>${esc(a.format || 'Article')}</span><time>${esc(a.date ? fmt(a.date) : '')}</time></div>
              <a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${esc(a.title)} ↗</a>
            </li>`).join('')}
          </ul>` : '<p class="aux-note">Aucune actualité récente rattachée à cette formation dans la veille.</p>')}
        </section>
      </div>`;
  }

  host.innerHTML = `
    <div class="party-breadcrumb-bar">
      <button type="button" class="profile-nav-btn" data-party-back>← Tous les partis (${all.length})</button>
      <div class="party-prevnext">
        <button type="button" class="profile-nav-btn" data-open-party="${esc(prevP.id)}">← ${esc(prevP.acronym)}</button>
        <span class="profile-nav-pos">${idx + 1} / ${all.length}</span>
        <button type="button" class="profile-nav-btn" data-open-party="${esc(nextP.id)}">${esc(nextP.acronym)} →</button>
      </div>
    </div>

    <div class="party-detail-hero" style="--party:${esc(pt.color)}">
      <div class="party-detail-hero-left">
        <div class="party-detail-brand">
          <span class="party-detail-logo">${esc(pt.acronym)}</span>
          <span class="party-detail-kicker">PARTI POLITIQUE · DEPUIS ${esc(pt.founded)}</span>
        </div>
        <h2 id="partisTitle">${esc(pt.name)}</h2>
        <p class="party-detail-tagline">${pt.seats.an} député${pt.seats.an > 1 ? 's' : ''} à l’Assemblée · ${pt.seats.senat} sénateur${pt.seats.senat > 1 ? 's' : ''} · ${pt.seats.pe} eurodéputé${pt.seats.pe > 1 ? 's' : ''}${pt.funding?.amountM > 0 ? ` · ${fmt2.format(pt.funding.amountM)} M€ d’aide publique` : ''}</p>
        <div class="party-detail-pills">
          <span>${esc(pt.nuance)}</span>
          <span>Siège · ${esc(pt.headquarters)}</span>
          <a href="${esc(pt.website)}" target="_blank" rel="noopener noreferrer">Site officiel ↗</a>
        </div>
      </div>
      <div class="party-detail-hero-right">
        ${linkedCands.length ? linkedCands.map(c => `<button type="button" class="party-hero-cand-card" data-party-open-cand="${esc(c.id)}">
          ${profilePortrait(c)}
          <div class="party-hero-cand-meta">
            <strong>${esc(c.name)}${statusChipHtml(c)}</strong>
            <span>${isWithdrawn(c) ? 'CANDIDATURE RETIRÉE' : 'VOIR LA FICHE 2027 →'}</span>
          </div>
        </button>`).join('') : `<div class="party-hero-parl-box">
          <span class="polls-latest-badge">Représentation parlementaire</span>
          <p><strong>${pt.seats.an}</strong> députés · <strong>${pt.seats.senat}</strong> sénateurs · <strong>${pt.seats.pe}</strong> eurodéputés</p>
          <small>Aucun candidat déclaré à la présidentielle 2027 à ce stade.</small>
        </div>`}
      </div>
    </div>

    <div class="party-subtabs" role="tablist" aria-label="Rubriques de la fiche parti">
      <button type="button" role="tab" data-party-tab="essentiel" aria-selected="${activePartyTab === 'essentiel'}">Essentiel</button>
      <button type="button" role="tab" data-party-tab="idees" aria-selected="${activePartyTab === 'idees'}">Idées &amp; Axe politique</button>
      <button type="button" role="tab" data-party-tab="elus" aria-selected="${activePartyTab === 'elus'}">Élus &amp; Financement</button>
      <button type="button" role="tab" data-party-tab="actu" aria-selected="${activePartyTab === 'actu'}">Propositions &amp; Actu</button>
    </div>

    <div class="party-tab-panel">${tabBody}</div>

    <p class="aux-note parties-method-foot">Sources de la fiche : ${(pt.sources || []).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a>`).join(' · ')}</p>`;
}

/* ===========================
   RECHERCHE GLOBALE (CTRL+K)
   =========================== */
let globalSearchPreloading = false;

function openGlobalSearch() {
  const modal = $('#globalSearchModal');
  if (!modal) return;
  setMobileMenuOpen(false);
  modal.hidden = false;
  document.body.classList.add('modal-open');
  const inp = $('#globalSearchInput');
  inp?.focus();
  inp?.select();
  if (!globalSearchPreloading) {
    globalSearchPreloading = true;
    Promise.allSettled([
      faqData ? Promise.resolve(faqData) : loadDataset('faq').then(d => { faqData = d; }),
      bilanData ? Promise.resolve(bilanData) : loadDataset('bilan').then(d => { bilanData = d; }),
      newsData ? Promise.resolve(newsData) : loadDataset('news').then(d => { newsData = d; }),
      partiesData ? Promise.resolve(partiesData) : loadDataset('parties').then(d => { partiesData = d; })
    ]).then(() => {
      if (!$('#globalSearchModal')?.hidden) renderGlobalSearch();
    });
  }
  renderGlobalSearch();
}

function closeGlobalSearch() {
  const modal = $('#globalSearchModal');
  if (!modal) return;
  modal.hidden = true;
  if ($('#welcomeModal')?.hidden !== false && $('#candidateSettingsModal')?.hidden !== false) {
    document.body.classList.remove('modal-open');
  }
}

function renderGlobalSearch() {
  const resEl = $('#globalSearchResults');
  const metaEl = $('#globalSearchMeta');
  if (!resEl || !core) return;
  const raw = ($('#globalSearchInput')?.value ?? '').trim();
  const qNorm = normalize(raw);
  const words = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
  if (qNorm.length < 2) {
    metaEl.textContent = 'Tapez au moins 2 caractères · Exemples : retraite, nucléaire, Bardella, budget, Élysée, IA…';
    resEl.innerHTML = `<div class="gs-quick-suggestions">
      <span>Suggestions rapides :</span>
      ${['retraite', 'pouvoir d’achat', 'IA', 'défense', 'dette', 'nucléaire'].map(s => `<button type="button" class="news-chip" data-gs-suggest="${esc(s)}">${esc(s)}</button>`).join('')}
    </div>`;
    return;
  }

  const matchAll = hay => {
    const n = normalize(hay);
    return words.every(w => n.includes(w));
  };

  const candHits = visibleCandidates().filter(c => matchAll(c.name + ' ' + c.party)).slice(0, 6);
  const partyHits = (partiesData?.parties || []).filter(pt => matchAll(pt.name + ' ' + pt.acronym + ' ' + pt.nuance + ' ' + (pt.leaders || []).map(l => l.name).join(' '))).slice(0, 5);
  const propHits = core.proposals.filter(p => !hiddenCandidates.has(p.candidate) && matchAll(p.title + ' ' + (p.detail || '') + ' ' + (candidate(p.candidate)?.name || '') + ' ' + topic(p.theme))).slice(0, 6);
  const faqHits = (faqData?.faq || []).filter(q => matchAll(q.title + ' ' + q.label + ' ' + Object.values(q.answers || {}).map(a => a.text).join(' '))).slice(0, 5);
  const bilanHits = [];
  if (bilanData) {
    for (const g of (bilanData.governments || [])) {
      if (matchAll(g.name + ' ' + g.pm + ' ' + (g.ministers || []).map(m => m.name + ' ' + m.role).join(' '))) {
        bilanHits.push({ tab: 'governments', title: g.name, sub: g.periodLabel + ' · Gouvernement', q: raw });
      }
    }
    for (const r of (bilanData.reforms || [])) {
      if (matchAll(r.title + ' ' + r.theme + ' ' + r.summary)) {
        bilanHits.push({ tab: 'reforms', title: r.title, sub: r.year + ' · Réforme · ' + r.theme, q: raw });
      }
    }
    for (const c of (bilanData.crises || [])) {
      if (matchAll(c.title + ' ' + c.category + ' ' + c.summary)) {
        bilanHits.push({ tab: 'crises', title: c.title, sub: c.period + ' · Crise majeure', q: raw });
      }
    }
    for (const f of (bilanData.finance?.cards || [])) {
      if (matchAll(f.title + ' ' + f.category + ' ' + f.summary)) {
        bilanHits.push({ tab: 'finance', title: f.title, sub: f.period + ' · Bilan financier', q: raw });
      }
    }
    for (const m of (bilanData.finance?.stateBudget?.missions || [])) {
      if (matchAll(m.label + ' budget mission')) {
        bilanHits.push({ tab: 'finance', title: 'Budget : ' + m.label, sub: '2017–2026 · Budget de l’État par mission', q: m.label.split(' ')[0] });
      }
    }
  }
  const newsHits = (newsData?.articles || []).filter(a => matchAll(a.title + ' ' + (a.summary || '') + ' ' + (a.candidates || []).map(id => candidate(id)?.name || '').join(' '))).slice(0, 5);

  const totalHits = candHits.length + partyHits.length + propHits.length + faqHits.length + Math.min(bilanHits.length, 6) + newsHits.length;
  metaEl.textContent = totalHits
    ? `${totalHits} résultat${totalHits > 1 ? 's' : ''} affiché${totalHits > 1 ? 's' : ''} pour « ${raw} »`
    : `Aucun résultat pour « ${raw} »`;

  if (!totalHits) {
    resEl.innerHTML = '<div class="empty" style="margin:12px">Aucun résultat trouvé. Essayez un autre mot-clé ou un nom de candidat.</div>';
    return;
  }

  const sections = [];
  if (candHits.length) {
    sections.push(`<div class="gs-group"><h4>Candidats (${candHits.length})</h4><ul>${candHits.map(c => `<li>
      <button type="button" class="gs-item${candStatusClass(c)}" data-gs-cand="${esc(c.id)}">
        ${profilePortrait(c, true)}
        <span class="gs-item-body"><strong>${esc(c.name)}${statusChipHtml(c)}</strong><small>${esc(c.party)} · Fiche complète</small></span>
        <span class="gs-item-arrow">→</span>
      </button>
    </li>`).join('')}</ul></div>`);
  }
  if (partyHits.length) {
    sections.push(`<div class="gs-group"><h4>Partis politiques (${partyHits.length})</h4><ul>${partyHits.map(pt => `<li>
      <button type="button" class="gs-item" data-gs-party="${esc(pt.id)}">
        <span class="gs-badge" style="background:${esc(pt.color)};color:#fff">${esc(pt.acronym)}</span>
        <span class="gs-item-body"><strong>${esc(pt.name)}</strong><small>${esc(pt.nuance)} · ${pt.seats.an} dép. · ${pt.seats.senat} sén.</small></span>
        <span class="gs-item-arrow">→</span>
      </button>
    </li>`).join('')}</ul></div>`);
  }
  if (propHits.length) {
    sections.push(`<div class="gs-group"><h4>Propositions (${propHits.length})</h4><ul>${propHits.map(p => {
      const c = candidate(p.candidate);
      return `<li>
        <button type="button" class="gs-item" data-gs-prop-cand="${esc(p.candidate)}" data-gs-prop-q="${esc(raw)}">
          <span class="gs-badge">${esc(topic(p.theme))}</span>
          <span class="gs-item-body"><strong>${esc(p.title)}</strong><small>${esc(c?.name || '')}</small></span>
          <span class="gs-item-arrow">→</span>
        </button>
      </li>`;
    }).join('')}</ul></div>`);
  }
  if (faqHits.length) {
    sections.push(`<div class="gs-group"><h4>Questions fréquentes (${faqHits.length})</h4><ul>${faqHits.map(q => `<li>
      <button type="button" class="gs-item" data-gs-faq="${esc(q.id)}">
        <span class="gs-badge">FAQ</span>
        <span class="gs-item-body"><strong>${esc(q.title)}</strong><small>${Object.keys(q.answers || {}).length} réponses documentées</small></span>
        <span class="gs-item-arrow">→</span>
      </button>
    </li>`).join('')}</ul></div>`);
  }
  if (bilanHits.length) {
    sections.push(`<div class="gs-group"><h4>Bilan des quinquennats (${Math.min(bilanHits.length, 6)})</h4><ul>${bilanHits.slice(0, 6).map(h => `<li>
      <button type="button" class="gs-item" data-gs-bilan-tab="${esc(h.tab)}" data-gs-bilan-q="${esc(h.q)}">
        <span class="gs-badge">Bilan</span>
        <span class="gs-item-body"><strong>${esc(h.title)}</strong><small>${esc(h.sub)}</small></span>
        <span class="gs-item-arrow">→</span>
      </button>
    </li>`).join('')}</ul></div>`);
  }
  if (newsHits.length) {
    sections.push(`<div class="gs-group"><h4>Actualités &amp; Interviews (${newsHits.length})</h4><ul>${newsHits.map(a => `<li>
      <button type="button" class="gs-item" data-gs-news-q="${esc(raw)}">
        <span class="gs-badge">${esc(a.format || 'Presse')}</span>
        <span class="gs-item-body"><strong>${esc(a.title)}</strong><small>${esc(a.date ? fmt(a.date) : (a.dateLabel || ''))}</small></span>
        <span class="gs-item-arrow">→</span>
      </button>
    </li>`).join('')}</ul></div>`);
  }
  resEl.innerHTML = sections.join('');
}

$('#globalSearchBtn')?.addEventListener('click', openGlobalSearch);
$('#closeGlobalSearchBtn')?.addEventListener('click', closeGlobalSearch);
$('#globalSearchModal')?.addEventListener('click', e => {
  if (e.target.id === 'globalSearchModal') { closeGlobalSearch(); return; }
  const sug = e.target.closest('[data-gs-suggest]');
  if (sug) {
    $('#globalSearchInput').value = sug.dataset.gsSuggest;
    $('#globalSearchInput').focus();
    renderGlobalSearch();
    return;
  }
  const candBtn = e.target.closest('[data-gs-cand]');
  if (candBtn) {
    closeGlobalSearch();
    openCandidate(candBtn.dataset.gsCand);
    return;
  }
  const partyBtn = e.target.closest('[data-gs-party]');
  if (partyBtn) {
    closeGlobalSearch();
    openParty(partyBtn.dataset.gsParty);
    return;
  }
  const propBtn = e.target.closest('[data-gs-prop-cand]');
  if (propBtn) {
    closeGlobalSearch();
    selected.clear();
    selected.add(propBtn.dataset.gsPropCand);
    theme = 'all';
    query = propBtn.dataset.gsPropQ;
    if ($('#search')) $('#search').value = query;
    proposalMode = 'cards';
    proposalModeManual = false;
    changeView('explore');
    render();
    $('#workspace').scrollIntoView({ block: 'start' });
    return;
  }
  const faqBtn = e.target.closest('[data-gs-faq]');
  if (faqBtn) {
    closeGlobalSearch();
    changeView('faq');
    ensureFaqLoaded().then(() => { showFaqQuestion(faqBtn.dataset.gsFaq); $('#faq').scrollIntoView({ block: 'start' }); });
    return;
  }
  const bilanBtn = e.target.closest('[data-gs-bilan-tab]');
  if (bilanBtn) {
    closeGlobalSearch();
    activeBilanTab = bilanBtn.dataset.gsBilanTab;
    changeView('bilan');
    ensureBilanLoaded().then(() => {
      if ($('#bilanSearch')) $('#bilanSearch').value = bilanBtn.dataset.gsBilanQ || '';
      setBilanTab(activeBilanTab);
      $('#bilan').scrollIntoView({ block: 'start' });
    });
    return;
  }
  const newsBtn = e.target.closest('[data-gs-news-q]');
  if (newsBtn) {
    closeGlobalSearch();
    activeNewsTab = 'feed';
    changeView('actualites');
    ensureNewsLoaded().then(() => {
      if ($('#newsSearch')) $('#newsSearch').value = newsBtn.dataset.gsNewsQ || '';
      setNewsTab('feed');
      $('#actualites').scrollIntoView({ block: 'start' });
    });
  }
});
$('#globalSearchInput')?.addEventListener('input', renderGlobalSearch);

/* ===========================
   PREFERENCES : MASQUER DES CANDIDATS (⚙) & MENU BURGER MOBILE
   =========================== */
function syncHiddenBadge() {
  const badge = $('#hiddenCountBadge');
  if (!badge) return;
  badge.hidden = hiddenCandidates.size === 0;
  badge.textContent = String(hiddenCandidates.size);
  const btn = $('#settingsBtn');
  if (btn) {
    btn.title = hiddenCandidates.size
      ? `${hiddenCandidates.size} candidat${hiddenCandidates.size > 1 ? 's' : ''} masqué${hiddenCandidates.size > 1 ? 's' : ''} · Gérer les candidats affichés`
      : 'Gérer les candidats affichés';
  }
}

function renderSettingsList() {
  if (!core) return;
  const q = normalize($('#settingsSearch')?.value ?? '').trim();
  const words = q ? q.split(/\s+/) : [];
  const total = core.candidates.length;
  const visibleCount = total - hiddenCandidates.size;
  const counter = $('#settingsCounter');
  if (counter) counter.textContent = `${visibleCount} / ${total} candidats affichés`;
  const showAllBtn = $('#settingsShowAll');
  if (showAllBtn) showAllBtn.hidden = hiddenCandidates.size === 0;

  const list = core.candidates.filter(c => {
    if (!words.length) return true;
    const hay = normalize(c.name + ' ' + c.party);
    return words.every(w => hay.includes(w));
  });

  $('#settingsCandidateList').innerHTML = list.length ? list.map(person => {
    const isVisible = !hiddenCandidates.has(person.id);
    return `<li class="settings-item${isVisible ? '' : ' is-hidden-cand'}${candStatusClass(person)}">
      <label>
        <input type="checkbox" data-toggle-hidden="${esc(person.id)}" ${isVisible ? 'checked' : ''}>
        ${profilePortrait(person, true)}
        <span class="settings-item-info">
          <strong>${esc(person.name)}${statusChipHtml(person)}</strong>
          <small>${esc(person.party)}</small>
        </span>
        <span class="settings-item-state">${isVisible ? 'Affiché' : 'Masqué'}</span>
      </label>
    </li>`;
  }).join('') : '<li class="candidate-empty">Aucun candidat trouvé.</li>';
}

function applyHiddenCandidatesEverywhere() {
  if (!core) return;
  // Clean up selected/active state for newly hidden candidates
  for (const id of [...selected]) {
    if (hiddenCandidates.has(id)) selected.delete(id);
  }
  if (!proposalModeManual) {
    proposalMode = selected.size >= 2 ? 'table' : 'cards';
  }
  if (newsCandidate && hiddenCandidates.has(newsCandidate)) newsCandidate = '';

  syncHiddenBadge();
  $('#candidateTotal').textContent = visibleCandidates().length;
  renderRosterNote();
  renderProposalCandidates();
  if (profilesReady) {
    renderProfileChoices();
    if (activeProfile && hiddenCandidates.has(activeProfile)) {
      openCandidatesList(false);
    }
  }
  if (newsReady) {
    renderNewsCandidateStrip();
    renderActiveNewsView();
  }
  if (faqReady && activeFaqId) showFaqQuestion(activeFaqId);
  if (pollsReady) renderPolls();
  if (duelReady && view === 'duel') renderDuel();
  if (quizReady && quizRun && !quizRun.questions[quizRun.index]) renderQuiz();
  render();
}

function openSettingsModal() {
  if (!core) return;
  renderSettingsList();
  $('#candidateSettingsModal').hidden = false;
  document.body.classList.add('modal-open');
  $('#settingsSearch')?.focus();
}

function closeSettingsModal() {
  $('#candidateSettingsModal').hidden = true;
  if ($('#welcomeModal')?.hidden !== false) document.body.classList.remove('modal-open');
}

function openWelcomeModal() {
  const modal = $('#welcomeModal');
  if (!modal) return;
  modal.hidden = false;
  document.body.classList.add('modal-open');
  $('#startExploringBtn')?.focus();
}

function closeWelcomeModal() {
  const modal = $('#welcomeModal');
  if (!modal) return;
  modal.hidden = true;
  try { localStorage.setItem('comparateur-welcome-seen', '1'); } catch {}
  if ($('#candidateSettingsModal')?.hidden !== false) document.body.classList.remove('modal-open');
}

$('#openWelcomeFooter')?.addEventListener('click', openWelcomeModal);
$('#closeWelcomeBtn')?.addEventListener('click', closeWelcomeModal);
$('#startExploringBtn')?.addEventListener('click', closeWelcomeModal);
$('#welcomeModal')?.addEventListener('click', e => {
  if (e.target.id === 'welcomeModal') {
    closeWelcomeModal();
    return;
  }
  const jump = e.target.closest('[data-welcome-go]');
  if (jump) {
    const targetView = jump.dataset.welcomeGo;
    closeWelcomeModal();
    changeView(targetView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
});

function openLegalModal() {
  const modal = $('#legalModal');
  if (!modal) return;
  modal.hidden = false;
  document.body.classList.add('modal-open');
  $('#closeLegalBtn')?.focus();
}

function closeLegalModal() {
  const modal = $('#legalModal');
  if (!modal) return;
  modal.hidden = true;
  if ($('#candidateSettingsModal')?.hidden !== false && $('#welcomeModal')?.hidden !== false && $('#globalSearchModal')?.hidden !== false) {
    document.body.classList.remove('modal-open');
  }
}

$('#openLegalFooter')?.addEventListener('click', openLegalModal);
$('#closeLegalBtn')?.addEventListener('click', closeLegalModal);
$('#doneLegalBtn')?.addEventListener('click', closeLegalModal);
$('#legalModal')?.addEventListener('click', e => {
  if (e.target.id === 'legalModal') closeLegalModal();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#legalModal') && !$('#legalModal').hidden) closeLegalModal();
});

function setMobileMenuOpen(open) {
  const nav = $('#mainNav');
  const btn = $('#mobileMenuBtn');
  const backdrop = $('#mobileMenuBackdrop');
  if (!nav || !btn) return;
  nav.classList.toggle('is-open', open);
  if (!open) closeNavDropdowns();
  btn.setAttribute('aria-expanded', String(open));
  btn.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
  if (backdrop) backdrop.hidden = !open;
  document.body.classList.toggle('nav-open', open);
}

$('#mobileMenuBtn')?.addEventListener('click', () => {
  const isOpen = $('#mainNav')?.classList.contains('is-open');
  setMobileMenuOpen(!isOpen);
});
$('#mobileMenuBackdrop')?.addEventListener('click', () => setMobileMenuOpen(false));
window.addEventListener('resize', () => {
  if (window.innerWidth > 1120) setMobileMenuOpen(false);
});

$('#settingsBtn')?.addEventListener('click', () => {
  setMobileMenuOpen(false);
  openSettingsModal();
});
$('#closeSettingsBtn')?.addEventListener('click', closeSettingsModal);
$('#doneSettingsBtn')?.addEventListener('click', closeSettingsModal);
$('#candidateSettingsModal')?.addEventListener('click', e => {
  if (e.target.id === 'candidateSettingsModal') closeSettingsModal();
});
$('#settingsSearch')?.addEventListener('input', renderSettingsList);
$('#settingsShowAll')?.addEventListener('click', () => {
  hiddenCandidates.clear();
  saveHiddenCandidates();
  renderSettingsList();
  applyHiddenCandidatesEverywhere();
});
$('#settingsCandidateList')?.addEventListener('change', e => {
  const input = e.target.closest('[data-toggle-hidden]');
  if (!input) return;
  const cid = input.dataset.toggleHidden;
  if (input.checked) hiddenCandidates.delete(cid);
  else hiddenCandidates.add(cid);
  saveHiddenCandidates();
  renderSettingsList();
  applyHiddenCandidatesEverywhere();
});
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if ($('#globalSearchModal')?.hidden) openGlobalSearch();
    else closeGlobalSearch();
    return;
  }
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
    if ($('#welcomeModal')?.hidden !== false && $('#candidateSettingsModal')?.hidden !== false && $('#globalSearchModal')?.hidden !== false) {
      e.preventDefault();
      openGlobalSearch();
      return;
    }
  }
  if (e.key === 'Escape') {
    if (!$('#globalSearchModal')?.hidden) closeGlobalSearch();
    if (!$('#welcomeModal')?.hidden) closeWelcomeModal();
    if (!$('#candidateSettingsModal')?.hidden) closeSettingsModal();
    setMobileMenuOpen(false);
  }
});

/* ===========================
   ROUTING & BOOTSTRAP
   =========================== */
function tabFromUrl() {
  const pathClean = location.pathname.replace(/\/+$/, '') || '/';
  if (pathClean === '/candidats' || /^\/candidats\/[^/]+$/i.test(pathClean)) return 'candidats';
  if (pathClean === '/partis' || /^\/partis\/[^/]+$/i.test(pathClean)) return 'partis';
  const url = new URL(window.location.href);
  const fragmentTab = url.hash.startsWith('#tab=') ? url.hash.slice(5) : null;
  const tab = fragmentTab ?? url.searchParams.get('tab');
  if (tab === 'compare') {
    proposalMode = 'table';
    proposalModeManual = true;
    return 'explore';
  }
  return tabs.has(tab) ? tab : 'home';
}

function changeView(tab) {
  if (!tabs.has(tab)) return;
  if (tab === view) {
    if (tab === 'candidats' && activeProfile) openCandidatesList(true);
    return;
  }

  let cleanHref;
  if (CAN_USE_CLEAN_PATHS) {
    if (tab === 'home') {
      cleanHref = '/';
    } else if (tab === 'candidats') {
      cleanHref = activeProfile ? `/candidats/${encodeURIComponent(activeProfile)}` : '/candidats';
    } else if (tab === 'partis') {
      cleanHref = activePartyId ? `/partis/${encodeURIComponent(activePartyId)}` : '/partis';
    } else {
      const sp = new URLSearchParams();
      sp.set('tab', tab);
      if (tab === 'duel' && duelA && duelB) {
        sp.set('a', duelA);
        sp.set('b', duelB);
      }
      cleanHref = '/?' + sp.toString();
    }
  } else {
    const url = new URL(window.location.href);
    if (tab === 'home') url.searchParams.delete('tab');
    else url.searchParams.set('tab', tab);
    if (tab !== 'duel') {
      url.searchParams.delete('a');
      url.searchParams.delete('b');
    }
    if (tab !== 'partis') url.searchParams.delete('party');
    if (tab !== 'candidats') url.searchParams.delete('candidat');
    url.searchParams.delete('welcome');
    cleanHref = url.pathname + url.search;
  }

  try {
    window.history.pushState(null, '', cleanHref);
  } catch (error) {
    if (error.name !== 'SecurityError') throw error;
    window.location.hash = 'tab=' + tab;
  }

  view = tab;
  if (core) render();
  else renderNavigation();
}

function restoreViewFromUrl() {
  const tab = tabFromUrl();
  const nextCand = tab === 'candidats' ? candidateFromUrl() : '';
  const nextParty = tab === 'partis' ? partyFromUrl() : '';
  const changed = tab !== view || (tab === 'candidats' && nextCand !== (activeProfile || '')) || (tab === 'partis' && nextParty !== (activePartyId || ''));
  if (!changed) return;
  view = tab;
  if (tab === 'candidats') activeProfile = nextCand;
  if (tab === 'partis') activePartyId = nextParty;
  if (core) render();
  else renderNavigation();
}

window.addEventListener('popstate', restoreViewFromUrl);
window.addEventListener('hashchange', restoreViewFromUrl);

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeNavDropdowns();
});

document.addEventListener('click', e => {
  const dropBtn = e.target.closest('.nav-drop-btn');
  if (dropBtn) {
    const dd = dropBtn.closest('.nav-dropdown');
    const wasOpen = dd.classList.contains('is-open');
    closeNavDropdowns();
    if (!wasOpen) {
      dd.classList.add('is-open');
      dropBtn.setAttribute('aria-expanded', 'true');
    }
    return;
  }
  if (!e.target.closest('.nav-dropdown')) closeNavDropdowns();

  if (e.target.closest('#openLegalHome')) {
    openLegalModal();
    return;
  }

  const landingQuizBtn = e.target.closest('[data-landing-quiz]');
  if (landingQuizBtn) {
    const mode = landingQuizBtn.dataset.landingQuiz;
    changeView('quiz');
    ensureQuizLoaded().then(() => {
      const restored = restoreQuizRun(mode);
      quizRun = restored || null;
      if (!quizRun) startFreshQuiz(mode);
      renderQuiz(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    return;
  }

  const homeProf = e.target.closest('[data-home-profile]');
  if (homeProf) {
    openCandidate(homeProf.dataset.homeProfile);
    return;
  }

  const brandLink = e.target.closest('a.brand');
  if (brandLink) {
    e.preventDefault();
    setMobileMenuOpen(false);
    changeView('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  const duelTrigger = e.target.closest('[data-open-duel]');
  if (duelTrigger) {
    const [a, b] = duelTrigger.dataset.openDuel.split(',');
    if (a && b) openDuel(a, b);
    return;
  }

  const partyTrigger = e.target.closest('[data-open-party]');
  if (partyTrigger && !partyTrigger.closest('#partis')) {
    openParty(partyTrigger.dataset.openParty);
    return;
  }

  const anyProfJump = e.target.closest('[data-open-candidate-profile]');
  if (anyProfJump && !anyProfJump.closest('#sondages') && !anyProfJump.closest('#bilan')) {
    const inp = $('#landingCandSearch');
    const box = $('#landingCandResults');
    if (inp) inp.value = '';
    if (box) box.hidden = true;
    openCandidate(anyProfJump.dataset.openCandidateProfile);
    return;
  }

  if (e.target.closest('[data-print-saved]')) {
    window.print();
    return;
  }

  const newsJump = e.target.closest('[data-news-person]');
  if (newsJump) {
    const targetPerson = newsJump.dataset.newsPerson;
    const targetSubtab = newsJump.dataset.newsOpenTab || 'channels';
    activeNewsTab = targetSubtab;
    newsCandidate = targetPerson;
    changeView('actualites');
    ensureNewsLoaded().then(() => {
      $('#newsCandidateSearch').value = '';
      renderNewsCandidateStrip();
      setNewsTab(targetSubtab);
      $('#actualites').scrollIntoView({ block: 'start' });
      const strip = $('#newsCandidates');
      const current = strip.querySelector('[aria-pressed="true"]');
      if (current) {
        current.focus({ preventScroll: true });
        strip.scrollLeft = current.offsetLeft - strip.offsetLeft;
      }
    });
    return;
  }

  const v = e.target.closest('[data-view]');
  if (v) {
    setMobileMenuOpen(false);
    if (v.dataset.view === 'candidats') {
      openCandidatesList(true);
      return;
    }
    if (v.dataset.view === 'partis' && activePartyId) {
      activePartyId = '';
      syncPartyUrl(true);
      if (view === 'partis') {
        renderParties();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    changeView(v.dataset.view);
    if (v.closest('footer, #candidateProfile')) window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const pm = e.target.closest('[data-proposal-mode]');
  if (pm) {
    proposalMode = pm.dataset.proposalMode;
    proposalModeManual = true;
    render();
    return;
  }
  const c = e.target.closest('[data-candidate]');
  if (c) {
    selected.has(c.dataset.candidate) ? selected.delete(c.dataset.candidate) : selected.add(c.dataset.candidate);
    if (!proposalModeManual) {
      proposalMode = selected.size >= 2 ? 'table' : 'cards';
    }
    renderProposalCandidates();
    render();
  }
  const t = e.target.closest('#themeFilters [data-theme]');
  if (t) {
    theme = t.dataset.theme;
    render();
  }
  const b = e.target.closest('[data-save]');
  if (b) {
    saved.has(b.dataset.save) ? saved.delete(b.dataset.save) : saved.add(b.dataset.save);
    try { localStorage.setItem('comparateur-favoris', JSON.stringify([...saved])); } catch {}
    render();
  }
});

$('#search').addEventListener('input', e => { query = e.target.value; render(); });
$('#sourceType').addEventListener('change', e => { sourceType = e.target.value; render(); });
$('#reset').addEventListener('click', () => {
  selected.clear(); theme = 'all'; query = ''; sourceType = 'all';
  proposalMode = 'cards'; proposalModeManual = false;
  $('#search').value = ''; $('#sourceType').value = 'all'; $('#proposalCandidateSearch').value = '';
  renderProposalCandidates(); render();
});
$('#export').addEventListener('click', () => {
  const ps = core.proposals.filter(matches);
  const csv = [
    ['Candidat', 'Thématique', 'Proposition', 'Précisions', 'Type de source', 'Source', 'URL', 'Date de publication', 'Vérification'],
    ...ps.map(p => [candidate(p.candidate).name, topic(p.theme), p.title, p.detail, core.sources[p.source].type, core.sources[p.source].label, core.sources[p.source].url, core.sources[p.source].dateLabel || core.sources[p.source].date || 'Non précisée', p.checked])
  ].map(row => row.map(x => '"' + String(x ?? '').replace(/"/g, '""') + '"').join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = 'propositions-2027.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $('#toast').textContent = ps.length + ' propositions exportées';
  $('#toast').style.display = 'block';
  setTimeout(() => $('#toast').style.display = 'none', 2500);
});

function syncThemeButton() {
  const isDark = document.documentElement.dataset.theme === 'dark';
  const btn = $('#themeToggleBtn');
  if (btn) {
    btn.setAttribute('aria-pressed', String(isDark));
    const lbl = isDark ? 'Passer en mode clair' : 'Activer le mode sombre';
    btn.setAttribute('aria-label', lbl);
    btn.title = lbl;
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDark ? '#14201c' : '#1d5d4a');
}
$('#themeToggleBtn')?.addEventListener('click', () => {
  const nextDark = document.documentElement.dataset.theme !== 'dark';
  if (nextDark) document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  try { localStorage.setItem('comparateur-theme', nextDark ? 'dark' : 'light'); } catch {}
  syncThemeButton();
});
syncThemeButton();

renderNavigation();

const scrollTopBtn = $('#scrollTopBtn');
if (scrollTopBtn) {
  let scrollTicking = false;
  const syncScrollTop = () => {
    const show = window.scrollY > 320;
    scrollTopBtn.classList.toggle('is-visible', show);
    scrollTopBtn.setAttribute('aria-hidden', String(!show));
    scrollTopBtn.tabIndex = show ? 0 : -1;
    scrollTicking = false;
  };
  window.addEventListener('scroll', () => {
    if (!scrollTicking) {
      scrollTicking = true;
      window.requestAnimationFrame(syncScrollTop);
    }
  }, { passive: true });
  scrollTopBtn.addEventListener('click', () => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  });
  syncScrollTop();
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

loadDataset('core').then(d => {
  core = d;
  // Format candidate surnames in UPPERCASE and sort alphabetically by last name (withdrawn candidates always last)
  for (const c of core.candidates) c.name = formatCandidateName(c.name);
  core.candidates.sort((a, b) => {
    const wa = isWithdrawn(a) ? 1 : 0;
    const wb = isWithdrawn(b) ? 1 : 0;
    if (wa !== wb) return wa - wb;
    return candidateSortKey(a).localeCompare(candidateSortKey(b), 'fr');
  });
  // Shuffle proposals once per page load for impartiality (respecting active & hidden candidate filters)
  shuffleInPlace(core.proposals);
  // Drop stale hidden candidate IDs if any
  const validIds = new Set(core.candidates.map(c => c.id));
  hiddenCandidates = new Set([...hiddenCandidates].filter(id => validIds.has(id)));
  syncHiddenBadge();

  $('#candidateTotal').textContent = visibleCandidates().length;
  $('#proposalTotal').textContent = core.proposals.length;
  const heroUpd = $('#heroUpdated');
  if (heroUpd && core.updated) heroUpd.textContent = 'Mis à jour · ' + fmt(core.updated);
  $('#methodProposalTotal').textContent = core.proposals.length;
  $('#methodCandidateTotal').textContent = core.candidates.length;
  saved = new Set([...saved].filter(id => core.proposals.some(p => p.id === id)));

  $('#coverage').innerHTML = core.candidates.map(c => '<article><h3>' + esc(c.name) + statusChipHtml(c, true) + '</h3><p>' + esc(c.note ?? 'Candidature à la présidentielle 2027 recensée dans le répertoire.') + '</p><span class="pill">' + core.proposals.filter(p => p.candidate === c.id).length + ' mesures recensées</span></article>').join('');
  $('#sourceList').innerHTML = Object.values(core.sources).map(s => '<article class="source-row"><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.label) + '</a><p>' + esc(s.type) + ' · Publication : ' + esc(s.dateLabel || fmt(s.date)) + ' · Consulté le 27/11/2026</p></article>').join('');

  renderRosterNote();
  $('#home')?.addEventListener('error', hideFailedPortrait, true);
  $('#workspace').addEventListener('error', hideFailedPortrait, true);
  $('#candidateSettingsModal')?.addEventListener('error', hideFailedPortrait, true);
  $('#proposalCandidateSearch').addEventListener('input', renderProposalCandidates);
  $('#toggleCandidatesMore')?.addEventListener('click', () => {
    proposalCandidatesExpanded = !proposalCandidatesExpanded;
    renderProposalCandidates();
  });
  renderProposalCandidates();
  render();

  // First-visit welcome presentation (or ?welcome=1 preview)
  let welcomeSeen = false;
  try { welcomeSeen = Boolean(localStorage.getItem('comparateur-welcome-seen')); } catch {}
  const forceWelcome = new URLSearchParams(window.location.search).get('welcome') === '1';
  if (!welcomeSeen || forceWelcome) openWelcomeModal();
}).catch(() => {
  const message = '<div class="empty">Les données n’ont pas pu être chargées. Rechargez la page.</div>';
  $('#content').innerHTML = message;
  $('#candidateProfile').innerHTML = message;
  $('#quizContent').innerHTML = message;
  $('#channelsList').innerHTML = message;
  $('#faqAnswers').innerHTML = message;
});
