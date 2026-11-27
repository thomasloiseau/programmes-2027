'use strict';
const tabs = new Set(['explore', 'compare', 'faq', 'candidats', 'sources', 'saved']);
let data, view=tabFromUrl(), selected=new Set(), theme='all', query='', sourceType='all', saved=new Set();
const $=s=>document.querySelector(s), esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), fmt=d=>d?new Date(d+'T12:00:00').toLocaleDateString('fr-FR'):'Non précisée';
try{saved=new Set(JSON.parse(localStorage.getItem('comparateur-favoris')||'[]'));}catch{}
const candidate=id=>data.candidates.find(c=>c.id===id), topic=id=>data.themes.find(t=>t[0]===id)?.[1]||id;
function matches(p){return (!selected.size||selected.has(p.candidate))&&(theme==='all'||p.theme===theme)&&(sourceType==='all'||data.sources[p.source].type===sourceType)&&(!query||normalize([p.title,p.detail,candidate(p.candidate).name,topic(p.theme)].join(' ')).includes(normalize(query)))&&(view!=='saved'||saved.has(p.id));}
function normalize(s){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
function avatar(c){return '<span class="avatar" style="--candidate:'+c.color+'">'+c.initials+'</span>';}
function sourceLink(p){const s=data.sources[p.source];return '<a href="'+esc(s.url+(p.page?'#page='+p.page:''))+'" target="_blank" rel="noopener noreferrer" title="'+esc(s.label)+'">Consulter la source</a>';}
function card(p){const c=candidate(p.candidate),s=data.sources[p.source],isSaved=saved.has(p.id);return '<article class="card"><div class="card-top"><span class="pill">'+topic(p.theme)+'</span><button class="bookmark" data-save="'+p.id+'" aria-pressed="'+isSaved+'" aria-label="'+(isSaved?'Retirer des':'Ajouter aux')+' favoris : '+esc(p.title)+'">'+(isSaved?'★':'☆')+'</button></div><h3>'+esc(p.title)+'</h3>'+(p.detail?'<p class="detail">'+esc(p.detail)+'</p>':'')+'<div class="candidate-line">'+avatar(c)+'<strong>'+c.name+'</strong></div><div class="kind">'+s.type+'</div><div class="card-source">'+sourceLink(p)+'<span>Vérifié le '+fmt(p.checked)+'</span></div><details class="source-details"><summary>Contexte de la source</summary><p>'+esc(s.label)+'<br>Publication : '+esc(s.dateLabel||fmt(s.date))+'<br>'+esc(s.context||'Campagne 2027')+(p.page?'<br>Page '+p.page:'')+'<br>Résumé reformulé</p></details></article>';}
function renderNavigation() {
  $('.hero').hidden = view === 'candidats';
  $('#workspace').hidden = !['explore', 'compare', 'saved'].includes(view);
  $('#faq').hidden = view !== 'faq';
  $('#candidats').hidden = view !== 'candidats';
  $('#method').hidden = view !== 'sources';
  for (const button of document.querySelectorAll('[data-view]')) {
    button.classList.toggle('active', button.dataset.view === view);
  }
}

function render(){const results=data.proposals.filter(matches);$('#savedCount').textContent=saved.size;$('#candidateFilters').innerHTML=data.candidates.map(c=>'<button class="candidate-button" data-candidate="'+c.id+'" aria-pressed="'+selected.has(c.id)+'">'+avatar(c)+'<span><b>'+c.name+'</b><small>'+c.party+'</small></span></button>').join('');$('#themeFilters').innerHTML=data.themes.map(t=>'<button class="theme-button" data-theme="'+t[0]+'" aria-pressed="'+(theme===t[0])+'"><span class="theme-icon" aria-hidden="true">'+t[2]+'</span>'+t[1]+'<span class="num">'+data.proposals.filter(p=>t[0]==='all'||p.theme===t[0]).length+'</span></button>').join('');renderNavigation();if(view==='candidats'){if(!$('#profileChooser').hasChildNodes()) setupProfiles();return;}$('#sectionTitle').textContent=view==='compare'?'Comparer les propositions':view==='saved'?'Vos propositions favorites':'Les propositions, par thématique';$('#sectionKicker').textContent=view==='compare'?'METTRE LES IDÉES EN REGARD':view==='saved'?'VOTRE SÉLECTION PERSONNELLE':'EXPLORER LES PROGRAMMES';$('#resultCount').textContent=results.length+' proposition'+(results.length!==1?'s':'')+' dans cette sélection';if(view==='compare'){renderCompare(results);return;}$('#content').innerHTML=results.length?'<div class="cards">'+results.map(card).join('')+'</div>':'<div class="empty"><h3>'+ (view==='saved'?'Votre sélection commence ici.':'Aucune proposition dans cette sélection.')+'</h3><p>'+(view==='saved'?'Utilisez l’étoile sur une proposition pour la retrouver ici.':'Essayez un autre thème ou réinitialisez les filtres.<br>Ce corpus est partiel : une donnée absente ne vaut pas absence de position.')+'</p></div>';}
function renderCompare(results){const cs=data.candidates.filter(c=>selected.has(c.id));let intro='<p class="compare-prompt">Sélectionnez au moins 2 personnalités ci-dessus, puis un thème. Les éléments rapprochés concernent une même thématique ; ils ne sont pas nécessairement équivalents. Les données absentes sont signalées.</p>';if(cs.length<2){$('#content').innerHTML=intro+'<div class="empty"><h3>Quelles idées souhaitez-vous comparer ?</h3><p>Sélectionnez au moins deux personnalités.</p></div>';return;}const ts=data.themes.filter(t=>t[0]!=='all'&&(theme==='all'||t[0]===theme));$('#content').innerHTML=intro+'<div class="table-wrap" tabindex="0" aria-label="Tableau de comparaison défilant"><table><caption class="sr-only">Comparaison thématique des propositions sourcées</caption><thead><tr><th scope="col">Thématique</th>'+cs.map(c=>'<th scope="col">'+c.name+'</th>').join('')+'</tr></thead><tbody>'+ts.map(t=>'<tr><th scope="row">'+t[1]+'</th>'+cs.map(c=>{const ps=results.filter(p=>p.candidate===c.id&&p.theme===t[0]);return '<td>'+(ps.length?ps.map(p=>'<div class="table-item"><strong>'+esc(p.title)+'</strong>'+(p.detail?'<p>'+esc(p.detail)+'</p>':'')+'<small>'+data.sources[p.source].type+'</small>'+sourceLink(p)+'</div>').join(''):'<span class="missing">Aucune mesure recensée dans les filtres actuels.<br>Position non documentée dans ce corpus.</span>')+'</td>';}).join('')+'</tr>').join('')+'</tbody></table></div>';}

function setupFaq() {
  const questions = $('#faqQuestions');
  questions.innerHTML = data.faq.map(question => `
    <button type="button" data-faq-question="${esc(question.id)}" aria-pressed="false" aria-controls="faqResult">
      ${esc(question.label)}
    </button>`).join('');

  questions.addEventListener('click', event => {
    const button = event.target.closest('[data-faq-question]');
    if (button) showFaqQuestion(button.dataset.faqQuestion);
  });
  if (data.faq.length) showFaqQuestion(data.faq[0].id);
}

function showFaqQuestion(id) {
  const question = data.faq.find(entry => entry.id === id);
  if (!question) return;

  for (const button of $('#faqQuestions').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.faqQuestion === id));
  }
  $('#faqQuestion').textContent = question.title;
  const candidatesWithAnswers = data.candidates.filter(person => question.answers[person.id]);
  const candidatesWithoutAnswers = data.candidates.filter(person => !question.answers[person.id]);
  const orderedCandidates = [...candidatesWithAnswers, ...candidatesWithoutAnswers];
  $('#faqAnswers').innerHTML = orderedCandidates.map(person => {
    const answer = question.answers[person.id];
    return `
      <article class="faq-card${answer ? '' : ' faq-card-missing'}">
        <div class="faq-person">${avatar(person)}<div>
          <h4>${esc(person.name)}</h4><p>${esc(person.party)}</p>
        </div></div>
        <p class="faq-answer">${esc(answer?.text ?? 'Aucune réponse vérifiée sur cette question dans le corpus.')}</p>
        ${answer ? `<ul class="faq-sources" aria-label="Sources">${answer.references.map(renderFaqSource).join('')}</ul>` : ''}
      </article>`;
  }).join('');
}

function renderFaqSource(reference) {
  const source = data.sources[reference.source];
  const url = source.url + (reference.page ? '#page=' + reference.page : '');
  const page = reference.page ? ' · p. ' + reference.page : '';
  const date = source.dateLabel || (source.date ? fmt(source.date) : '');
  return `<li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(source.label + page)}</a>
    <span>${esc(source.type)}${date ? ' · ' + esc(date) : ''}</span></li>`;
}

function ageInYears(birthDate, now = new Date()) {
  const [year, month, day] = birthDate.split('-').map(Number);
  const currentMonth = now.getMonth() + 1;
  const birthdayPending = currentMonth < month || (currentMonth === month && now.getDate() < day);
  return now.getFullYear() - year - Number(birthdayPending);
}

function profilePortrait(person, lazy = false) {
  return `<span class="profile-photo" style="--candidate:${esc(person.color)}" aria-hidden="true">
    <span>${esc(person.initials)}</span>
    <img src="${esc(person.profile.photo.url)}" alt="" decoding="async" referrerpolicy="no-referrer"${lazy ? ' loading="lazy"' : ''}>
  </span>`;
}

function profileLink(url, label) {
  return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
}

function setupProfiles() {
  const chooser = $('#profileChooser');
  const section = $('#candidats');
  // The initials already sit behind each portrait as a compact fallback.
  section.addEventListener('error', event => {
    if (event.target instanceof HTMLImageElement) event.target.hidden = true;
  }, true);

  chooser.innerHTML = data.candidates.map(person => `
    <button type="button" data-profile="${esc(person.id)}" aria-pressed="false" aria-controls="candidateProfile">
      ${profilePortrait(person, true)}
      <span><strong>${esc(person.name)}</strong><small>${esc(person.profile.affiliationLabel ?? person.party)}</small></span>
    </button>`).join('');
  chooser.addEventListener('click', event => {
    const button = event.target.closest('[data-profile]');
    if (button && button.getAttribute('aria-pressed') !== 'true') showProfile(button.dataset.profile);
  });
  showProfile(data.candidates[0].id);
}

const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 });
const careerMonth = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function renderMandates(mandates = []) {
  return `<section class="profile-module" aria-label="Mandats en cours">
    <h4>Mandats en cours</h4>
    ${mandates.length ? `<ul class="mandate-list">
      ${mandates.map(({title, details, source, allowance}) => `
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
    const flag = period.type === 'mandate' ? 2 : 1;
    const end = period.end ? Math.min(monthNumber(period.end), lastMonth) : lastMonth;
    for (let month = monthNumber(period.start); month < end; month++) {
      activeMonths.set(month, (activeMonths.get(month) ?? 0) | flag);
    }
  }
  const monthsByActivity = [0, 0, 0, 0];
  for (const activity of activeMonths.values()) monthsByActivity[activity]++;
  return { monthsByActivity, total: activeMonths.size };
}

function periodDate(date) {
  return date.length === 4 ? date : careerMonth.format(new Date(date + '-01T00:00:00Z'));
}

function renderCareerChart(periods = [], checked) {
  if (!periods.length) return '';
  const { monthsByActivity, total } = careerBreakdown(periods, checked);
  if (!total) return '';
  const segments = [
    { key: 'work', label: 'Travail', months: monthsByActivity[1] },
    { key: 'mandate', label: 'Mandats électifs', months: monthsByActivity[2] },
    { key: 'overlap', label: 'Travail et mandat en parallèle', months: monthsByActivity[3] }
  ];
  return `<section class="profile-module" aria-label="Répartition du parcours">
    <h4>Répartition du parcours</h4>
    <div class="career-bar" aria-hidden="true">
      ${segments.map(segment => `<span class="career-${segment.key}" style="flex-grow:${segment.months}"></span>`).join('')}
    </div>
    <ul class="career-legend">
      ${segments.map(segment => `<li><span class="career-swatch career-${segment.key}" aria-hidden="true"></span>
        <span>${segment.label}</span> <strong>${percent.format(segment.months / total)}</strong></li>`).join('')}
    </ul>
    <p class="profile-note">Part des ${total} mois documentés au ${esc(fmt(checked))}. Le calcul porte sur la durée calendaire des périodes.</p>
    <details class="career-method">
      <summary>Voir les périodes et le calcul</summary>
      <p>Chaque mois est compté une seule fois. Le travail couvre les activités professionnelles et sportives documentées. Les mandats électifs incluent les fonctions locales et parlementaires. Les fonctions ministérielles, les fonctions de parti sans emploi documenté et les périodes sans dates exploitables sont exclues du calcul. La durée est estimée quand seule l’année est connue.</p>
      <ul>
        ${[...periods].sort((a, b) => b.start.localeCompare(a.start)).map(period => `
          <li><strong>${esc(period.title)}</strong>
            <span>${esc(periodDate(period.start))} – ${esc(period.end ? periodDate(period.end) : 'en cours à la date du relevé')} · ${profileLink(period.source.url, period.source.label)}</span></li>`).join('')}
      </ul>
    </details>
  </section>`;
}

function showProfile(id) {
  const person = candidate(id);
  const { birthDate, birthPlace, birthSource, affiliationLabel, affiliationUrl, affiliationLinkLabel, photo, timeline, currentMandates, careerPeriods } = person.profile;
  for (const button of $('#profileChooser').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.profile === id));
  }

  const birth = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date(birthDate + 'T12:00:00'));
  $('#candidateProfile').innerHTML = `
    <div class="profile-identity">
      <div class="profile-portrait">
        ${profilePortrait(person)}
        <p class="profile-credit">Photo ${profileLink(photo.source, photo.author)} · ${profileLink(photo.licenseUrl, photo.license)}${photo.cropped ? ' · Recadrage Commons' : ''}</p>
      </div>
      <div class="profile-info">
        <h3>${esc(person.name)}</h3>
        <p class="profile-party">${esc(affiliationLabel ?? person.party)}</p>
        <p class="profile-affiliation">${profileLink(affiliationUrl, affiliationLinkLabel ?? 'Site officiel du parti')}</p>
        <div class="profile-birth">
          <strong>${ageInYears(birthDate)} ans</strong>
          <span><time datetime="${esc(birthDate)}">${esc(birth)}</time> · ${esc(birthPlace)}</span>
          ${profileLink(birthSource.url, 'Source biographique · ' + birthSource.label)}
        </div>
      </div>
    </div>
    <div class="profile-career">
      ${renderMandates(currentMandates)}
      ${renderCareerChart(careerPeriods, data.profilesChecked)}
      <h4>Parcours professionnel et politique</h4>
      <ol class="profile-timeline">
        ${timeline.map(step => `
          <li>
            <div class="profile-period"><strong>${esc(step.period)}</strong><span>${esc(step.category)}</span></div>
            <h5>${esc(step.title)}</h5>
            <p>${esc(step.detail)}</p>
            ${profileLink(step.source.url, step.source.label)}
          </li>`).join('')}
      </ol>
    </div>`;
}

function tabFromUrl() {
  const url = new URL(window.location.href);
  const fragmentTab = url.hash.startsWith('#tab=') ? url.hash.slice(5) : null;
  const tab = fragmentTab ?? url.searchParams.get('tab');
  return tabs.has(tab) ? tab : 'explore';
}

function changeView(tab) {
  if (!tabs.has(tab) || tab === view) return;

  const url = new URL(window.location.href);
  if (tab === 'explore') url.searchParams.delete('tab');
  else url.searchParams.set('tab', tab);
  if (url.hash.startsWith('#tab=')) url.hash = '';

  try {
    window.history.pushState(null, '', url);
  } catch (error) {
    if (error.name !== 'SecurityError') throw error;
    // Keep the current document open when a browser restricts URL changes.
    window.location.hash = 'tab=' + tab;
  }

  view = tab;
  if (data) render();
  else renderNavigation();
}

function restoreViewFromUrl() {
  const tab = tabFromUrl();
  if (tab === view) return;
  view = tab;
  if (data) render();
  else renderNavigation();
}

window.addEventListener('popstate', restoreViewFromUrl);
window.addEventListener('hashchange', restoreViewFromUrl);
document.addEventListener('click',e=>{const v=e.target.closest('[data-view]');if(v)changeView(v.dataset.view);const c=e.target.closest('[data-candidate]');if(c){selected.has(c.dataset.candidate)?selected.delete(c.dataset.candidate):selected.add(c.dataset.candidate);render();}const t=e.target.closest('[data-theme]');if(t){theme=t.dataset.theme;render();}const b=e.target.closest('[data-save]');if(b){saved.has(b.dataset.save)?saved.delete(b.dataset.save):saved.add(b.dataset.save);try{localStorage.setItem('comparateur-favoris',JSON.stringify([...saved]));}catch{}render();}});
$('#search').addEventListener('input',e=>{query=e.target.value;render();});$('#sourceType').addEventListener('change',e=>{sourceType=e.target.value;render();});$('#reset').addEventListener('click',()=>{selected.clear();theme='all';query='';sourceType='all';$('#search').value='';$('#sourceType').value='all';render();});$('#export').addEventListener('click',()=>{const ps=data.proposals.filter(matches), csv=[['Candidat','Thématique','Proposition','Précisions','Type de source','Source','URL','Date de publication','Vérification'],...ps.map(p=>[candidate(p.candidate).name,topic(p.theme),p.title,p.detail,data.sources[p.source].type,data.sources[p.source].label,data.sources[p.source].url,data.sources[p.source].dateLabel||data.sources[p.source].date||'Non précisée',p.checked])].map(row=>row.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(';')).join('\r\n');const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='propositions-2027.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('#toast').textContent=ps.length+' propositions exportées';$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',2500);});
renderNavigation();

fetch('data.json?v=mandats').then(r=>{if(!r.ok)throw Error();return r.json();}).then(d=>{data=d;$('#candidateTotal').textContent=data.candidates.length;$('#proposalTotal').textContent=data.proposals.length;$('#methodProposalTotal').textContent=data.proposals.length;$('#methodCandidateTotal').textContent=data.candidates.length;saved=new Set([...saved].filter(id=>data.proposals.some(p=>p.id===id)));$('#coverage').innerHTML=data.candidates.map(c=>'<article><h3>'+c.name+'</h3><p>'+c.note+'</p><span class="pill">'+data.proposals.filter(p=>p.candidate===c.id).length+' mesures recensées</span></article>').join('');$('#sourceList').innerHTML=Object.values(data.sources).map(s=>'<article class="source-row"><a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.label)+'</a><p>'+s.type+' · Publication : '+esc(s.dateLabel||fmt(s.date))+' · Consulté le 27/11/2026</p></article>').join('');setupFaq();render();}).catch(()=>{const message = '<div class="empty">Les données n’ont pas pu être chargées. Rechargez la page.</div>';$('#content').innerHTML=message;$('#candidateProfile').innerHTML=message;});