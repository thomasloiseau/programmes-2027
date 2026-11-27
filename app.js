'use strict';
const tabs = new Set(['explore', 'compare', 'faq', 'candidats', 'quiz', 'actualites', 'sources', 'saved']);
let data, view=tabFromUrl(), selected=new Set(), theme='all', query='', sourceType='all', saved=new Set();
const $=s=>document.querySelector(s), esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), fmt=d=>d?new Date(d+'T12:00:00').toLocaleDateString('fr-FR'):'Non précisée';
try{saved=new Set(JSON.parse(localStorage.getItem('comparateur-favoris')||'[]'));}catch{}
const candidate=id=>data.candidates.find(c=>c.id===id), topic=id=>data.themes.find(t=>t[0]===id)?.[1]||id;
function matches(p){return (theme==='all'||p.theme===theme)&&matchesSelection(p);}
function matchesSelection(p){return (!selected.size||selected.has(p.candidate))&&(sourceType==='all'||data.sources[p.source].type===sourceType)&&(!query||normalize([p.title,p.detail,candidate(p.candidate).name,topic(p.theme)].join(' ')).includes(normalize(query)))&&(view!=='saved'||saved.has(p.id));}
function normalize(s){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
function avatar(c){return '<span class="avatar" style="--candidate:'+c.color+'">'+c.initials+'</span>';}
function sourceLink(p){const s=data.sources[p.source];return '<a href="'+esc(s.url+(p.page?'#page='+p.page:''))+'" target="_blank" rel="noopener noreferrer" title="'+esc(s.label)+'">Consulter la source</a>';}
function card(p){const c=candidate(p.candidate),s=data.sources[p.source],isSaved=saved.has(p.id);return '<article class="card"><div class="card-top"><span class="pill">'+topic(p.theme)+'</span><button class="bookmark" data-save="'+p.id+'" aria-pressed="'+isSaved+'" aria-label="'+(isSaved?'Retirer des':'Ajouter aux')+' favoris : '+esc(p.title)+'">'+(isSaved?'★':'☆')+'</button></div><h3>'+esc(p.title)+'</h3>'+(p.detail?'<p class="detail">'+esc(p.detail)+'</p>':'')+'<div class="candidate-line">'+profilePortrait(c, true)+'<strong>'+esc(c.name)+'</strong></div><div class="kind">'+s.type+'</div><div class="card-source">'+sourceLink(p)+'<span>Vérifié le '+fmt(p.checked)+'</span></div><details class="source-details"><summary>Contexte de la source</summary><p>'+esc(s.label)+'<br>Publication : '+esc(s.dateLabel||fmt(s.date))+'<br>'+esc(s.context||'Campagne 2027')+(p.page?'<br>Page '+p.page:'')+'<br>Résumé reformulé</p></details></article>';}
function renderNavigation() {
  $('.hero').hidden = ['candidats','quiz','actualites'].includes(view);
  $('#quiz').hidden = view !== 'quiz';
  $('#actualites').hidden = view !== 'actualites';
  $('#workspace').hidden = !['explore', 'compare', 'saved'].includes(view);
  $('#faq').hidden = view !== 'faq';
  $('#candidats').hidden = view !== 'candidats';
  $('#method').hidden = view !== 'sources';
  for (const button of document.querySelectorAll('[data-view]')) {
    button.classList.toggle('active', button.dataset.view === view);
  }
}

function render(){renderNavigation();$('#savedCount').textContent=saved.size;if(view==='candidats'){if(!$('#profileChooser').hasChildNodes()) setupProfiles();return;}if(!['explore','compare','saved'].includes(view))return;const inScope=data.proposals.filter(matchesSelection);const results=inScope.filter(p=>theme==='all'||p.theme===theme);for(const button of $('#candidateFilters').querySelectorAll('[data-candidate]'))button.setAttribute('aria-pressed',String(selected.has(button.dataset.candidate)));$('#themeFilters').innerHTML=data.themes.map(t=>'<button class="theme-button" data-theme="'+t[0]+'" aria-pressed="'+(theme===t[0])+'"><span class="theme-icon" aria-hidden="true">'+t[2]+'</span>'+t[1]+'<span class="num">'+inScope.filter(p=>t[0]==='all'||p.theme===t[0]).length+'</span></button>').join('');$('#sectionTitle').textContent=view==='compare'?'Comparer les propositions':view==='saved'?'Vos propositions favorites':'Les propositions, par thématique';$('#sectionKicker').textContent=view==='compare'?'METTRE LES IDÉES EN REGARD':view==='saved'?'VOTRE SÉLECTION PERSONNELLE':'EXPLORER LES PROGRAMMES';$('#resultCount').textContent=results.length+' proposition'+(results.length!==1?'s':'')+' dans cette sélection';if(view==='compare'){renderCompare(results);return;}$('#content').innerHTML=results.length?'<div class="cards">'+results.map(card).join('')+'</div>':'<div class="empty"><h3>'+ (view==='saved'?'Votre sélection commence ici.':'Aucune proposition dans cette sélection.')+'</h3><p>'+(view==='saved'?'Utilisez l’étoile sur une proposition pour la retrouver ici.':'Essayez un autre thème ou réinitialisez les filtres.<br>Ce corpus est partiel : une donnée absente ne vaut pas absence de position.')+'</p></div>';}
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
  const requested = new URLSearchParams(location.search).get('question');
  const entry = data.faq.find(question => question.id === requested) ?? data.faq[0];
  if (entry) showFaqQuestion(entry.id);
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
  const photo = person.profile.photo;
  return `<span class="profile-photo" style="--candidate:${esc(person.color)}" aria-hidden="true">
    <span>${esc(person.initials)}</span>${photo ? `<img src="${esc(photo.url)}" alt="" decoding="async" referrerpolicy="no-referrer"${lazy ? ' loading="lazy"' : ''}>` : ''}
  </span>`;
}

function hideFailedPortrait(event) {
  if (event.target instanceof HTMLImageElement) event.target.hidden = true;
}

function profileLink(url, label) {
  return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
}


const candidacyLabels = {
  declared: 'Candidature déclarée',
  nominated: 'Désignation par un parti',
  intention: 'Intention annoncée',
  official: 'Candidature validée'
};

function renderRosterNote() {
  const roster = data.roster;
  if (!roster) return;
  const official = roster.kind === 'official';
  const label = official ? 'candidatures validées' : 'candidatures et intentions annoncées';
  const note = official ? 'Le Conseil constitutionnel a publié la liste.'
    : 'Le Conseil constitutionnel publiera la liste officielle après examen des parrainages.';
  $('#rosterStatus').innerHTML = `<strong>${data.candidates.length} ${label}</strong><span>Situation au <time datetime="${esc(roster.checked)}">${fmt(roster.checked)}</time>. ${note} ${profileLink(roster.authority.url, roster.authority.label)}</span>`;
  $('#proposalRosterStatus').textContent = official ? 'Liste officielle du Conseil constitutionnel' : 'Liste provisoire · Candidatures et intentions annoncées';
  $('#rosterReference').innerHTML = profileLink(roster.authority.url, roster.authority.label);
}

function candidateChoices(input) {
  const words = normalize(input.value).match(/[a-z0-9]+/g) ?? [];
  return data.candidates.filter(person => {
    const nameAndParty = normalize(person.name + ' ' + person.party);
    return words.every(word => nameAndParty.includes(word));
  });
}

function renderProposalCandidates() {
  const choices = candidateChoices($('#proposalCandidateSearch'));
  $('#candidateFilters').innerHTML = choices.length ? choices.map(person => `
    <button type="button" class="candidate-button" data-candidate="${esc(person.id)}" aria-pressed="${selected.has(person.id)}">
      ${profilePortrait(person, true)}
      <span><b>${esc(person.name)}</b><small>${esc(person.party)}</small></span>
    </button>`).join('') : '<p class="candidate-empty">Aucun candidat trouvé.</p>';
}

let activeProfile;
function renderProfileChoices() {
  const choices = candidateChoices($('#profileSearch'));
  $('#profileChooser').innerHTML = choices.length ? choices.map(person => `
    <button type="button" data-profile="${esc(person.id)}" aria-pressed="${person.id === activeProfile}" aria-controls="candidateProfile">
      ${profilePortrait(person, true)}
      <span><strong>${esc(person.name)}</strong><small>${esc(person.profile.affiliationLabel ?? person.party)}</small></span>
    </button>`).join('') : '<p class="candidate-empty">Aucun candidat trouvé.</p>';
}

function setupProfiles() {
  const chooser = $('#profileChooser');
  $('#candidats').addEventListener('error', hideFailedPortrait, true);
  $('#profileSearch').addEventListener('input', renderProfileChoices);
  chooser.addEventListener('click', event => {
    const button = event.target.closest('[data-profile]');
    if (button && button.dataset.profile !== activeProfile) showProfile(button.dataset.profile);
  });
  const profile = $('#candidateProfile');
  profile.addEventListener('click', event => {
    const button = event.target.closest('[data-profile-tab]');
    if (button && button.dataset.profileTab !== activeProfileTab) showProfileTab(button.dataset.profileTab);
  });
  profile.addEventListener('keydown', handleProfileTabKey);
  renderProfileChoices();
  if (data.candidates.length) showProfile(data.candidates[0].id);
}

function renderCandidacy(candidacy) {
  if (!candidacy) return '';
  const { status, date, source } = candidacy;
  return `<div class="profile-candidacy">
    <p><strong>${esc(candidacyLabels[status])}</strong>${date ? ` · <time datetime="${esc(date)}">${fmt(date)}</time>` : ''}</p>
    ${source ? profileLink(source.url, source.label) : ''}
  </div>`;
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


const profileTabs = [
  ['parcours', 'Parcours'],
  ['propositions', 'Propositions'],
  ['mandats', 'Mandats'],
  ['budget', 'Budget'],
  ['soutiens', 'Soutiens'],
  ['votes', 'Votes'],
  ['actualites', 'Actualités']
];
let activeProfileTab = profileTabs[0][0];

function showProfile(id) {
  activeProfile = id;
  const person = candidate(id);
  const { birthDate, birthPlace, birthSource, affiliationLabel, affiliationUrl, affiliationLinkLabel, photo } = person.profile;
  for (const button of $('#profileChooser').querySelectorAll('[data-profile]')) {
    button.setAttribute('aria-pressed', String(button.dataset.profile === id));
  }

  const birth = birthDate ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date(birthDate + 'T12:00:00')) : '';
  $('#candidateProfile').innerHTML = `
    <div class="profile-identity">
      <div class="profile-portrait">
        ${profilePortrait(person)}
        ${photo ? `<p class="profile-credit">Photo ${profileLink(photo.source, photo.author)} · ${profileLink(photo.licenseUrl, photo.license)}${photo.cropped ? ' · Recadrage Commons' : ''}</p>` : ''}
      </div>
      <div class="profile-info">
        <h3>${esc(person.name)}</h3>
        <p class="profile-party">${esc(affiliationLabel ?? person.party)}</p>
        ${affiliationUrl ? `<p class="profile-affiliation">${profileLink(affiliationUrl, affiliationLinkLabel ?? 'Site officiel du parti')}</p>` : ''}
        ${renderCandidacy(person.candidacy)}
        ${birth ? `<div class="profile-birth">
          <strong>${ageInYears(birthDate)} ans</strong>
          <span><time datetime="${esc(birthDate)}">${esc(birth)}</time>${birthPlace ? ' · ' + esc(birthPlace) : ''}</span>
          ${birthSource ? profileLink(birthSource.url, 'Source biographique · ' + birthSource.label) : ''}
        </div>` : ''}
      </div>
    </div>
    <div class="profile-workspace">
      <div class="profile-tabs" role="tablist" aria-label="Rubriques de la fiche candidat">
        ${profileTabs.map(([tab, label]) => `<button type="button" role="tab" id="profile-tab-${tab}" aria-controls="profilePanel" aria-selected="false" tabindex="-1" data-profile-tab="${tab}">${label}</button>`).join('')}
      </div>
      <section id="profilePanel" class="profile-career profile-panel" role="tabpanel" tabindex="0"></section>
    </div>`;
  showProfileTab(activeProfileTab);
}

function showProfileTab(tab, focus = false) {
  activeProfileTab = tab;
  const person = candidate(activeProfile);
  for (const button of $('#candidateProfile').querySelectorAll('[data-profile-tab]')) {
    const selected = button.dataset.profileTab === tab;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
    if (selected && focus) button.focus();
  }
  const panel = $('#profilePanel');
  panel.setAttribute('aria-labelledby', 'profile-tab-' + tab);
  panel.innerHTML = profilePanels[tab](person);
  if (tab === 'votes') wireVotes(person);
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

function renderProfileCareer(person) {
  const { bio, timeline = [], careerPeriods } = person.profile;
  return `<h4>Parcours professionnel et politique</h4>
    ${bio ? `<div class="profile-biography"><p>${esc(bio.text)}</p>${profileLink(bio.source.url, bio.source.label)}</div>` : ''}
    ${timeline.length ? `<ol class="profile-timeline">
      ${timeline.map(step => `<li>
        <div class="profile-period"><strong>${esc(step.period)}</strong><span>${esc(step.category)}</span></div>
        <h5>${esc(step.title)}</h5>
        ${step.detail ? `<p>${esc(step.detail)}</p>` : ''}
        ${profileLink(step.source.url, step.source.label)}
      </li>`).join('')}
    </ol>` : ''}
    ${careerPeriods ? renderCareerChart(careerPeriods, data.profilesChecked) : ''}`;
}

function renderProfileProposals(person) {
  const proposals = data.proposals.filter(proposal => proposal.candidate === person.id);
  const { programmeNote, positions = [] } = person.profile;
  const sections = data.themes.map(([id, title]) => {
    const items = proposals.filter(proposal => proposal.theme === id);
    if (!items.length) return '';
    return `<section class="profile-topic">
      <h5>${esc(title)} <span>${items.length}</span></h5>
      <ul class="record-list">${items.map(proposal => {
        const source = data.sources[proposal.source];
        return `<li><h6>${esc(proposal.title)}</h6>
          ${proposal.detail ? `<p>${esc(proposal.detail)}</p>` : ''}
          <p class="profile-record-source">${esc(source.type)} · ${profileLink(source.url + (proposal.page ? '#page=' + proposal.page : ''), source.label)}</p>
        </li>`;
      }).join('')}</ul>
    </section>`;
  }).join('');

  return `<h4>Programme et propositions</h4>
    ${programmeNote ? `<p class="profile-programme-note">${esc(programmeNote)}</p>` : ''}
    ${sections || '<p>Aucune mesure de campagne détaillée recensée dans le comparateur.</p>'}
    ${positions.length ? `<section class="profile-earlier">
      <h5>Orientations et repères de programme</h5>
      <ul class="record-list">${positions.map(position => `<li>
        <p class="aux-meta">${esc(position.context)}</p><h6>${esc(position.title)}</h6><p>${esc(position.detail)}</p>
        <p class="profile-record-source">${profileLink(position.source.url, position.source.label)}</p>
      </li>`).join('')}</ul>
    </section>` : ''}`;
}

function renderProfileMandates(person) {
  const { currentMandates } = person.profile;
  return currentMandates ? renderMandates(currentMandates)
    : '<h4>Mandats et indemnités</h4><p>Aucun mandat détaillé dans cette fiche.</p>';
}
function renderProfileBudget(person) {
  const budget = person.profile.budget ?? [];
  return `<h4>Budget et mesures chiffrées</h4>
    ${budget.length ? `<p class="aux-note">Les montants correspondent aux périodes et périmètres indiqués par les sources.</p>
    <ul class="record-list">${budget.map(b => `<li><p class="aux-meta">${esc(b.kind)} · ${esc(b.period)}</p><h5>${esc(b.amount)}</h5><p>${esc(b.detail)}</p>${profileLink(b.source.url, b.source.label)}</li>`).join('')}</ul>` : '<p>Aucun chiffrage budgétaire documenté dans cette fiche.</p>'}`;
}

function renderProfileSupports(person) {
  const supports = person.profile.supports ?? [];
  return `<h4>Soutiens et entourage</h4>
    ${supports.length ? `<ul class="record-list">${supports.map(s => `<li><h5>${esc(s.name)}</h5><p class="aux-meta">${esc(s.category)} · ${esc(s.status)}</p><p>${esc(s.summary)}</p>${profileLink(s.source.url, s.source.label)}</li>`).join('')}</ul>` : '<p>Aucun soutien documenté dans cette fiche.</p>'}`;
}

function renderProfileVotes(person) {
  const { voteLinks = [], coherence = [], hasAssemblyVotes, voteNote } = person.profile;
  const auxiliaryVotes = data.otherVotes[person.id] ?? [];
  const hasScrutins = Boolean(hasAssemblyVotes || auxiliaryVotes.length);
  return `<h4>Votes parlementaires et programme</h4>
    ${voteNote ? `<p>${esc(voteNote)}</p>` : ''}
    ${voteLinks.length ? `<ul class="source-links">${voteLinks.map(s => `<li>${profileLink(s.url, s.label)}</li>`).join('')}</ul>` : ''}
    ${hasScrutins ? `<details id="candidateVotes"><summary>Consulter les scrutins nominatifs</summary><p class="aux-note">Le registre reprend les mentions nominatives des archives parlementaires.</p>
      <div class="aux-filters"><label>Rechercher un scrutin<input type="search" data-vote-query placeholder="Ex. retraites, Ukraine"></label>
        <label>Position<select data-vote-position><option value="">Toutes les positions</option><option>Pour</option><option>Contre</option><option>Abstention</option><option>Non-votant</option></select></label></div>
      <p data-vote-status role="status"></p><ul class="record-list" data-vote-records></ul><button class="secondary" type="button" data-vote-more hidden>Voir plus de scrutins</button>
    </details>` : '<p>Aucun scrutin nominatif intégré pour cette fiche.</p>'}
    ${hasScrutins || coherence.length ? `<details class="coherence"><summary>Concordance avec le programme</summary>
    <p class="aux-note">Le taux correspond à la part des votes concordants parmi les rapprochements documentés. Les votes comparables sont affichés ci-dessous.</p>${renderCoherence(coherence)}</details>` : ''}`;
}

function renderProfileNews(person) {
  const articles = data.articles.filter(article => article.people.includes(person.id));
  const checks = data.factChecks.filter(check => check.people.includes(person.id));
  return `<h4>Articles, interviews et vérifications</h4>
    ${articles.length ? `<div class="profile-news-grid">${articles.map(renderNewsArticle).join('')}</div>` : '<p>Aucune publication intégrée pour cette candidature.</p>'}
    ${checks.length ? `<section class="news-block"><h5>Déclarations vérifiées</h5><div class="profile-news-grid">${checks.map(renderNewsCheck).join('')}</div></section>` : ''}
    <button type="button" class="secondary profile-news-link" data-news-person="${esc(person.id)}">Ouvrir le filtre dans Actualités</button>`;
}

const profilePanels = {
  parcours: renderProfileCareer,
  propositions: renderProfileProposals,
  mandats: renderProfileMandates,
  budget: renderProfileBudget,
  soutiens: renderProfileSupports,
  votes: renderProfileVotes,
  actualites: renderProfileNews
};

const quizScale = ['Tout à fait en désaccord', 'Plutôt en désaccord', 'Neutre ou sans opinion', 'Plutôt d’accord', 'Tout à fait d’accord'];
let quizRun;
function setupQuiz() {
  renderQuiz();
  $('#quizContent').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.start) {
      const questions = button.dataset.start === '20' ? data.quiz.quick : data.quiz.questions;
      const shuffled = [...questions];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      quizRun = { questions: shuffled, index: 0, answers: new Map() };
    } else if (button.dataset.answer !== undefined) {
      quizRun.answers.set(quizRun.questions[quizRun.index].id, button.dataset.answer === 'skip' ? null : Number(button.dataset.answer));
      quizRun.index++;
    } else if ('back' in button.dataset) {
      quizRun.index--;
    } else if ('restart' in button.dataset) {
      quizRun = undefined;
    } else return;
    renderQuiz(true);
  });
}
function scoreQuiz(person, answers) {
  const positions = (quizRun.questions.length === 20 ? data.quiz.quickPositions : data.quiz.positions)[person.id] ?? {};
  const comparable = [...answers].filter(([id, answer]) => Number.isInteger(answer) && Number.isInteger(positions[id]));
  const score = comparable.length
    ? comparable.reduce((sum, [id, answer]) => sum + 1 - Math.abs(answer - positions[id]) / 4, 0) * 100 / comparable.length
    : null;
  return { person, comparable, score, positions };
}
function quizResult({ person, comparable, score, positions }) {
  const source = data.quiz.evidence[person.id];
  return `<article class="aux-card quiz-result">
    <h4>${avatar(person)} ${esc(person.name)}</h4>
    <strong class="quiz-score">${score === null ? 'Score indisponible' : Math.round(score) + ' %'}</strong>
    <p class="aux-note">${comparable.length} réponse${comparable.length === 1 ? '' : 's'} comparable${comparable.length === 1 ? '' : 's'}</p>
    ${score === null ? '' : `<meter max="100" value="${score}" aria-label="Proximité avec ${esc(person.name)}"></meter>`}
    ${source ? profileLink(source, 'Positions documentées · MonVote2027') : ''}
    ${comparable.length ? `<details><summary>Détail des réponses</summary><ul>${comparable.map(([id, answer]) => {
      const question = data.quiz.questions.find(q => q.id === id) ?? data.quiz.quick.find(q => q.id === id);
      return `<li><strong>${esc(question.text)}</strong><p>Vous · ${quizScale[answer + 2]}<br>Candidat · ${quizScale[positions[id] + 2]}</p></li>`;
    }).join('')}</ul></details>` : ''}
  </article>`;
}
function renderQuiz(focus = false) {
  const root = $('#quizContent');
  const credit = `<p class="aux-note quiz-credit">Questionnaires et positions de MonVote2027. Vos réponses restent dans cette page. ${profileLink('https://monvote2027.fr/donnees', 'Données ouvertes')} · ${profileLink('https://monvote2027.fr/methodologie', 'Méthode d’origine')}</p>`;
  if (!quizRun) {
    root.innerHTML = `<div class="aux-grid quiz-formats">
      <article class="aux-card"><h3>20 questions</h3><p>Un premier aperçu sur les thèmes du parcours rapide.</p><button type="button" class="aux-primary" data-start="20">Commencer le parcours rapide</button></article>
      <article class="aux-card"><h3>100 questions</h3><p>Un aperçu plus détaillé de vos points d’accord et de désaccord.</p><button type="button" class="aux-primary" data-start="100">Commencer le parcours complet</button></article>
      </div>${credit}`;
  } else {
    const { questions, index, answers } = quizRun;
    const question = questions[index];
    if (question) {
      root.innerHTML = `<div class="aux-card quiz-panel">
        <p class="quiz-progress-label"><span>Question ${index + 1} sur ${questions.length}</span><span>${esc(question.theme)}</span></p>
        <progress max="${questions.length}" value="${index + 1}" aria-label="Avancement"></progress>
        <h3 data-quiz-focus tabindex="-1">${esc(question.text)}</h3>
        <div class="quiz-choices" role="group" aria-label="Votre réponse">${quizScale.map((label, i) => `<button type="button" aria-pressed="${answers.get(question.id) === i - 2}" data-answer="${i - 2}">${label}</button>`).reverse().join('')}</div>
        <div class="aux-actions"><button type="button" class="secondary" data-back ${index === 0 ? 'disabled' : ''}>Question précédente</button><button type="button" class="secondary" data-answer="skip">Passer</button></div>
        </div>${credit}`;
    } else {
      const answered = [...answers.values()].filter(Number.isInteger).length;
      const ranking = data.candidates.map(person => scoreQuiz(person, answers))
        .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.comparable.length - a.comparable.length);
      const scored = ranking.filter(item => item.score !== null);
      const unscored = ranking.filter(item => item.score === null);
      root.innerHTML = `<h3 data-quiz-focus tabindex="-1">Vos résultats</h3>
        <p class="aux-note">${answered} réponse${answered === 1 ? '' : 's'} sur ${questions.length}. Le score porte sur vos réponses auxquelles correspond une position documentée par MonVote2027.</p>
        ${answered ? `<div class="aux-grid">${scored.map(quizResult).join('')}</div>
          ${unscored.length ? `<details class="quiz-unscored"><summary>${unscored.length} candidatures sans score comparable</summary><ul>${unscored.map(item => `<li>${esc(item.person.name)}</li>`).join('')}</ul></details>` : ''}` : '<p>Répondez à au moins une question pour comparer vos positions.</p>'}
        <div class="aux-actions"><button type="button" class="secondary" data-back>Revenir aux réponses</button><button type="button" class="aux-primary" data-restart>Choisir un questionnaire</button></div>${credit}`;
    }
  }
  if (focus) (root.querySelector('[data-quiz-focus]') ?? root.querySelector('button'))?.focus();
}

const newsFormatStyles = { Article: 'article', Interview: 'interview', Vidéo: 'video', Vérification: 'check' };
let newsCandidate = '';
const selectedNewsFormats = new Set();

function setupNews() {
  const candidateChoices = $('#newsCandidates');
  const formatChoices = $('#newsFormats');
  candidateChoices.classList.toggle('candidate-strip', data.candidates.length > 9);
  candidateChoices.addEventListener('error', hideFailedPortrait, true);
  candidateChoices.innerHTML = `<button type="button" class="news-person" data-news-candidate="" aria-pressed="true">
      <span class="news-all-portrait" aria-hidden="true"><i></i><i></i><i></i></span><span>Tous les candidats</span>
    </button>` + data.candidates.map(person => `<button type="button" class="news-person" data-news-candidate="${esc(person.id)}" aria-pressed="false">
      ${profilePortrait(person, true)}<span>${esc(person.name)}</span>
    </button>`).join('');

  const formats = [...new Set([...data.articles.map(article => article.format), 'Vérification'])].sort((a, b) => a.localeCompare(b, 'fr'));
  formatChoices.innerHTML = '<button type="button" class="news-chip" data-news-format="" aria-pressed="true">Tous</button>' + formats.map(format =>
    `<button type="button" class="news-chip" data-tone="${newsFormatStyles[format] ?? 'article'}" data-news-format="${esc(format)}" aria-pressed="false">${esc(format)}</button>`
  ).join('');

  candidateChoices.addEventListener('click', event => {
    const button = event.target.closest('[data-news-candidate]');
    if (!button) return;
    newsCandidate = button.dataset.newsCandidate;
    renderNews();
  });

  formatChoices.addEventListener('click', event => {
    const button = event.target.closest('[data-news-format]');
    if (!button) return;
    const format = button.dataset.newsFormat;
    if (!format) selectedNewsFormats.clear();
    else if (selectedNewsFormats.has(format)) selectedNewsFormats.delete(format);
    else selectedNewsFormats.add(format);
    renderNews();
  });

  $('#newsSearch').addEventListener('input', renderNews);
  $('#newsDateFrom').addEventListener('input', renderNews);
  $('#newsDateTo').addEventListener('input', renderNews);
  $('#resetNews').addEventListener('click', () => {
    resetNewsFilters();
    $('#newsCandidates button').focus();
    renderNews();
  });

  $('#mediaList').innerHTML = Object.values(data.media).map(m => `<li>${profileLink(m.url, m.name)} <span class="aux-note">· ${esc(m.kind)}</span></li>`).join('');
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-news-person]');
    if (!button) return;
    resetNewsFilters();
    newsCandidate = button.dataset.newsPerson;
    renderNews();
    changeView('actualites');
    $('#actualites').scrollIntoView({ block: 'start' });
    const current = candidateChoices.querySelector('[aria-pressed="true"]');
    current?.focus({ preventScroll: true });
    candidateChoices.scrollLeft = current ? current.offsetLeft - candidateChoices.offsetLeft : 0;
  });
  renderNews();
}

function resetNewsFilters() {
  newsCandidate = '';
  selectedNewsFormats.clear();
  $('#newsSearch').value = '';
  $('#newsDateFrom').value = '';
  $('#newsDateTo').value = '';
}

function renderNews() {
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

    const names = item.people.map(id => candidate(id).name);
    const content = normalize([item.title, format, ...names, ...fields].join(' '));
    return words.every(word => content.includes(word));
  }

  const articles = data.articles.filter(a => matchesNews(a, a.format, a.summary, data.media[a.media].name));
  const checks = data.factChecks.filter(f => matchesNews(f, 'Vérification', f.speaker, f.statement, f.verdict, f.check, f.context, ...f.sources.map(s => s.label)));

  for (const button of $('#newsCandidates').querySelectorAll('[data-news-candidate]')) {
    button.setAttribute('aria-pressed', String(button.dataset.newsCandidate === newsCandidate));
  }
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
  const media = data.media[article.media];
  const tone = newsFormatStyles[article.format] ?? 'article';
  return `<article class="news-card" data-tone="${tone}">
    <div class="news-card-top">
      <span class="news-tag">${esc(article.format)}</span>
      ${article.date ? `<time datetime="${esc(article.date)}">${fmt(article.date)}</time>` : '<span>Date non précisée</span>'}
    </div>
    <p class="news-byline">${esc(media.name)}</p>
    <h3>${profileLink(article.url, article.title)}</h3>
    <p class="news-card-copy">${esc(article.summary)}</p>
    <ul class="news-card-people" aria-label="Candidats cités">${article.people.map(id => {
      const person = candidate(id);
      return `<li style="--candidate:${esc(person.color)}">${esc(person.name)}</li>`;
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
function renderCoherence(pairs) {
  if (!pairs.length) return '<p>Taux indisponible. Aucun rapprochement documenté dans ce corpus.</p>';
  const yes = pairs.filter(pair => pair.aligned).length;
  return `<p><strong>${Math.round(100 * yes / pairs.length)} % de concordance</strong> · ${yes} sur ${pairs.length} rapprochement${pairs.length === 1 ? '' : 's'}. ${pairs.length === 1 ? 'Un seul rapprochement documenté.' : ''}</p>
    <ul class="record-list">${pairs.map(pair => `<li><h5>${esc(pair.title)} · ${pair.aligned ? 'Concordant' : 'Écart'}</h5><p>${esc(pair.detail)}</p>
      ${profileLink(pair.program.url, pair.program.label)} · ${profileLink(pair.vote.url, pair.vote.label)}</li>`).join('')}</ul>`;
}
let assemblyVotes;
function loadAssemblyVotes() {
  const embedded = $('#voteData');
  if (!assemblyVotes) {
    assemblyVotes = embedded ? Promise.resolve().then(() => JSON.parse(embedded.textContent)) : jsonFrom('votes.json?v=dossiers');
    assemblyVotes.catch(() => { assemblyVotes = undefined; });
  }
  return assemblyVotes;
}
function wireVotes(person) {
  const root = $('#candidateVotes');
  if (!root) return;
  const query = root.querySelector('[data-vote-query]');
  const position = root.querySelector('[data-vote-position]');
  const status = root.querySelector('[data-vote-status]');
  const results = root.querySelector('[data-vote-records]');
  const more = root.querySelector('[data-vote-more]');
  let rows, limit = 12;
  function display() {
    if (!rows) return;
    const found = rows.filter(row => (!position.value || row.position === position.value) &&
      normalize([row.title, row.label, row.date].join(' ')).includes(normalize(query.value.trim())));
    status.textContent = found.length + (found.length === 1 ? ' scrutin' : ' scrutins');
    results.innerHTML = found.slice(0, limit).map(row => `<li><p class="aux-meta">${fmt(row.date)} · ${esc(row.position)}</p><h5>${esc(row.title)}</h5>${profileLink(row.url, row.label)}</li>`).join('');
    more.hidden = found.length <= limit;
  }
  const filter = () => { limit = 12; display(); };
  query.addEventListener('input', filter);
  position.addEventListener('change', filter);
  more.addEventListener('click', () => { limit += 12; display(); });
  root.addEventListener('toggle', async () => {
    if (!root.open || rows) return;
    status.textContent = 'Chargement des scrutins…';
    try {
      const records = person.profile.hasAssemblyVotes ? await loadAssemblyVotes() : [];
      rows = records.filter(row => row[4][person.id]).map(([legislature, number, date, title, positions]) => ({
        date, title, position: positions[person.id],
        label: `Assemblée nationale · ${legislature}e législature · Scrutin n°${number}`,
        url: `https://www.assemblee-nationale.fr/dyn/${legislature}/scrutins/${number}`
      })).concat(data.otherVotes[person.id] ?? []).sort((a, b) => b.date.localeCompare(a.date));
      display();
    } catch {
      status.textContent = 'Les scrutins sont indisponibles. Fermez puis rouvrez la rubrique pour réessayer.';
    }
  });
}
function jsonFrom(url) {
  return fetch(url).then(response => {
    if (!response.ok) throw new Error('Chargement impossible');
    return response.json();
  });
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
$('#search').addEventListener('input',e=>{query=e.target.value;render();});$('#sourceType').addEventListener('change',e=>{sourceType=e.target.value;render();});$('#reset').addEventListener('click',()=>{selected.clear();theme='all';query='';sourceType='all';$('#search').value='';$('#sourceType').value='all';$('#proposalCandidateSearch').value='';renderProposalCandidates();render();});$('#export').addEventListener('click',()=>{const ps=data.proposals.filter(matches), csv=[['Candidat','Thématique','Proposition','Précisions','Type de source','Source','URL','Date de publication','Vérification'],...ps.map(p=>[candidate(p.candidate).name,topic(p.theme),p.title,p.detail,data.sources[p.source].type,data.sources[p.source].label,data.sources[p.source].url,data.sources[p.source].dateLabel||data.sources[p.source].date||'Non précisée',p.checked])].map(row=>row.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(';')).join('\r\n');const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='propositions-2027.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('#toast').textContent=ps.length+' propositions exportées';$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',2500);});
renderNavigation();

($('#programmeData') ? Promise.resolve(JSON.parse($('#programmeData').textContent)) : jsonFrom('data.json?v=fiches-detaillees')).then(d=>{data=d;$('#candidateTotal').textContent=data.candidates.length;$('#proposalTotal').textContent=data.proposals.length;$('#methodProposalTotal').textContent=data.proposals.length;$('#methodCandidateTotal').textContent=data.candidates.length;saved=new Set([...saved].filter(id=>data.proposals.some(p=>p.id===id)));$('#coverage').innerHTML=data.candidates.map(c=>'<article><h3>'+c.name+'</h3><p>'+esc(c.note ?? 'Candidature à la présidentielle 2027 recensée dans le répertoire.')+'</p><span class="pill">'+data.proposals.filter(p=>p.candidate===c.id).length+' mesures recensées</span></article>').join('');$('#sourceList').innerHTML=Object.values(data.sources).map(s=>'<article class="source-row"><a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.label)+'</a><p>'+s.type+' · Publication : '+esc(s.dateLabel||fmt(s.date))+' · Consulté le 27/11/2026</p></article>').join('');renderRosterNote();$('#workspace').addEventListener('error', hideFailedPortrait, true);$('#proposalCandidateSearch').addEventListener('input', renderProposalCandidates);renderProposalCandidates();setupFaq();setupQuiz();setupNews();render();}).catch(()=>{const message = '<div class="empty">Les données n’ont pas pu être chargées. Rechargez la page.</div>';$('#content').innerHTML=message;$('#candidateProfile').innerHTML=message;$('#quizContent').innerHTML=message;$('#articles').innerHTML=message;$('#faqAnswers').innerHTML=message;});