'use strict';
const $ = s => document.querySelector(s);
const main = $('#main');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const TARGET = 80;
const LET = 'ABCD';

/* ---------- saved progress (this browser only) ---------- */
const KEY = 'tech-a-tech-b:v1';
const blank = () => ({ stats: {}, exams: [], active: {}, known: {}, read: {} });
let S = blank();
try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
// stats[questionId] = [times seen, times right, last result 0/1, area]
const record = (q, ok) => { const s = S.stats[q.id] || [0, 0, 0, q.area]; S.stats[q.id] = [s[0] + 1, s[1] + ok, ok, q.area]; };
const areaStats = (tid, aid) => Object.entries(S.stats).reduce((r, [k, v]) => k.startsWith(tid + '-') && (!aid || v[3] === aid) ? [r[0] + v[1], r[1] + v[0]] : r, [0, 0]);
const missedIds = tid => Object.keys(S.stats).filter(k => k.startsWith(tid + '-') && !S.stats[k][2]);

/* ---------- data ---------- */
let catalog = [];
const cache = {};
async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); }
async function load(id) {
  if (!cache[id]) { const d = await getJSON(`data/${id}.json`); d.byId = Object.fromEntries(d.questions.map(q => [q.id, q])); cache[id] = d; }
  return cache[id];
}
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const isTech = q => q.choices[0] === 'Technician A only';
const toItem = q => ({ id: q.id, order: isTech(q) ? [0, 1, 2, 3] : shuffle([0, 1, 2, 3]), ans: null, flag: false });
// Draw each content area's share, as the real test does.
const drawExam = (t, d) => shuffle(t.areas.flatMap(a => shuffle(d.questions.filter(q => q.area === a.id)).slice(0, a.exam))).map(toItem);
const areaName = (t, id) => t.areas.find(a => a.id === id).name;

/* ---------- shared pieces ---------- */
function stemHTML(text) {
  return text.split(/(?=Technician [AB] says)|(?=Who is (?:right|correct)\?)/).map(p => {
    const m = p.match(/^(Technician ([AB]))( says[\s\S]*)$/);
    return m ? `<p class="says ${m[2]}"><strong>${m[1]}</strong>${esc(m[3])}</p>` : p.trim() ? `<p>${esc(p)}</p>` : '';
  }).join('');
}
// reveal: show right/wrong. Otherwise just the current selection.
function choicesHTML(q, it, reveal, live) {
  return `<div class="choices">${it.order.map((c, i) => {
    const right = reveal && c === q.answer, wrong = reveal && c === it.ans && !right, sel = !reveal && c === it.ans;
    const tag = right ? (c === it.ans ? 'Your answer, correct' : 'Correct answer') : wrong ? 'Your answer' : '';
    const inner = `<span class="k">${LET[i]}</span><span>${esc(q.choices[c])}</span><span class="tag">${tag}</span>`;
    const cls = `ch${right ? ' ok' : ''}${wrong ? ' no' : ''}${sel ? ' sel' : ''}`;
    return live ? `<button class="${cls}" data-act="pick" data-c="${c}" ${reveal ? 'disabled' : `aria-pressed="${sel}"`}>${inner}</button>` : `<div class="${cls}">${inner}</div>`;
  }).join('')}</div>`;
}
const crumb = t => `<p class="crumb"><a href="#/${t.id}">${t.code} ${esc(t.title)}</a></p>`;
const mmss = s => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
const when = d => new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
function show(html, title) {
  main.innerHTML = html;
  document.title = (title ? title + ' | ' : '') + 'Tech A / Tech B';
}

/* ---------- home ---------- */
function home() {
  const chest = (s, name) => `<div class="chest ${s}"><h2>${name}</h2><ul>${catalog.filter(t => t.series === s).map(t => {
    const best = Math.max(-1, ...S.exams.filter(e => e.t === t.id).map(e => pct(e.ok, e.n)));
    const st = S.active[t.id] ? '<strong>Paused</strong>mock exam' : best >= 0 ? `<strong>${best}%</strong>best mock` : '';
    return `<li><a class="drawer" href="#/${t.id}"><b>${t.code}</b><span class="t">${esc(t.title)}<span class="m">${t.examQuestions} questions, ${t.minutes} minutes</span></span><span class="score">${st}</span></a></li>`;
  }).join('')}</ul></div>`;
  show(`<h1 tabindex="-1">Practice for your ASE tests</h1>
  <p>Timed mock exams with the same question counts, time limits and content mix as the real tests, plus a study guide and flashcards for each one. Pick a test to start.</p>
  <div class="chests">${chest('auto', 'Automobile')}${chest('truck', 'Medium/heavy truck')}</div>`);
}

/* ---------- one test ---------- */
function testPage(t, d) {
  const act = S.active[t.id], missed = missedIds(t.id).filter(i => d.byId[i]), hist = S.exams.filter(e => e.t === t.id);
  const left = act && act.items.filter(i => i.ans === null).length;
  show(`<p class="crumb"><a href="#/">All tests</a></p><h1 tabindex="-1">${t.code} ${esc(t.title)}</h1>
  <p class="muted">${t.examQuestions} questions in ${t.minutes} minutes. ${t.remote ? 'ASE offers this recertification test remotely.' : 'ASE gives this test at test centers only.'}</p>
  ${act ? `<div class="notice"><h3>You have a mock exam in progress</h3><p>${left} unanswered, ${mmss(act.left)} on the clock.</p><div class="row"><a class="btn pri" href="#/${t.id}/exam">Resume exam</a><button class="btn" data-act="discard">Discard it</button></div></div>` : ''}
  <div class="row gap">${act ? '' : '<button class="btn pri" data-act="start">Start mock exam</button>'}<a class="btn" href="#/${t.id}/guide">Study guide</a><a class="btn" href="#/${t.id}/cards">Flashcards</a></div>
  <section><h2>Quick practice</h2><p class="muted">Untimed. You see the answer and the reason after each question.</p>
  <form class="form" data-form="practice"><label>Questions from<select name="area"><option value="">All areas</option>${missed.length ? `<option value="missed">Ones I got wrong (${missed.length})</option>` : ''}${t.areas.map(a => `<option value="${a.id}">${a.id}. ${esc(a.name)}</option>`).join('')}</select></label>
  <label>How many<select name="n"><option>10</option><option>20</option><option value="999">All of them</option></select></label><div><button class="btn">Start practice</button></div></form></section>
  <section><h2>What's on the test</h2><div class="tw"><table><thead><tr><th>Content area</th><th class="n">Share of test</th><th class="n">Mock questions</th><th>Your accuracy</th></tr></thead><tbody>${t.areas.map(a => {
    const [ok, n] = areaStats(t.id, a.id);
    return `<tr><td>${a.id}. ${esc(a.name)}</td><td class="n">${Math.round(a.weight * 100)}%</td><td class="n">${a.exam}</td><td>${n ? `${pct(ok, n)}% of ${n} answered<div class="bar"><i style="width:${pct(ok, n)}%"></i></div>` : '<span class="muted">Not tried yet</span>'}</td></tr>`;
  }).join('')}</tbody></table></div></section>
  ${hist.length ? `<section><h2>Past mock exams</h2><div class="tw"><table><thead><tr><th>Date</th><th class="n">Score</th><th class="n">Correct</th><th class="n">Time used</th></tr></thead><tbody>${hist.slice(-10).reverse().map(e => `<tr><td>${when(e.d)}</td><td class="n">${pct(e.ok, e.n)}%</td><td class="n">${e.ok} of ${e.n}</td><td class="n">${mmss(e.s)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}`, `${t.code} ${t.title}`);
}

/* ---------- mock exam and practice runner ---------- */
let run = null;      // { mode: 'exam'|'practice', t, d, x: { items, i, left } }
let pending = null;  // practice run waiting for its route
let result = null;
let timer = null;
function stopClock() { if (timer) { clearInterval(timer); timer = null; save(); } }
function startClock() {
  let last = Date.now(), ticks = 0;
  timer = setInterval(() => {
    const now = Date.now(); run.x.left -= (now - last) / 1000; last = now;
    if (run.x.left <= 0) { run.x.left = 0; return finish(true); }
    if (++ticks % 5 === 0) save();
    const c = $('.clock'); if (c) { c.textContent = mmss(run.x.left) + ' left'; c.classList.toggle('low', run.x.left < 300); }
  }, 1000);
}
function examPage(t, d) {
  const x = S.active[t.id];
  if (!x) { location.replace('#/' + t.id); return; }
  x.items = x.items.filter(i => d.byId[i.id]);
  x.i = Math.min(x.i, x.items.length - 1);
  run = { mode: 'exam', t, d, x }; startClock(); drawQ();
}
function drawQ(focus) {
  const { mode, t, d, x } = run, it = x.items[x.i], q = d.byId[it.id], last = x.i === x.items.length - 1;
  const exam = mode === 'exam', reveal = !exam && it.ans !== null, ok = it.ans === q.answer;
  show(`${exam ? `<p class="crumb">${t.code} ${esc(t.title)} mock exam</p>` : crumb(t)}<div class="run ${exam ? '' : 'solo'}"><div>
  <div class="status"><span>Question ${x.i + 1} of ${x.items.length}${exam ? '' : `, ${esc(areaName(t, q.area))}`}</span>${exam ? `<span class="clock ${x.left < 300 ? 'low' : ''}">${mmss(x.left)} left</span>` : ''}</div>
  <div class="stem" tabindex="-1">${stemHTML(q.q)}</div>${choicesHTML(q, it, reveal, true)}
  ${reveal ? `<div class="why" role="status"><p><strong class="${ok ? 'good' : 'bad'}">${ok ? 'Correct.' : 'Not quite.'}</strong> ${esc(q.why)}</p></div>` : ''}
  <div class="row between"><button class="btn" data-act="prev" ${x.i ? '' : 'disabled'}>Previous</button>
  ${exam ? `<button class="btn" data-act="flag" aria-pressed="${it.flag}">${it.flag ? 'Unflag' : 'Flag'}</button>${last ? '<button class="btn pri" data-act="submit">Finish exam</button>' : '<button class="btn pri" data-act="next">Next</button>'}`
    : `<button class="btn ${reveal ? 'pri' : ''}" data-act="${last ? 'done' : 'next'}">${last ? 'See results' : reveal ? 'Next' : 'Skip'}</button>`}</div></div>
  ${exam ? `<aside aria-label="All questions"><h3>${x.items.filter(i => i.ans !== null).length} of ${x.items.length} answered</h3><div class="grid">${x.items.map((i, n) => `<button data-act="go" data-i="${n}" class="${i.ans !== null ? 'done ' : ''}${i.flag ? 'flag ' : ''}${n === x.i ? 'cur' : ''}" ${n === x.i ? 'aria-current="true"' : ''} aria-label="Question ${n + 1}${i.ans !== null ? ', answered' : ''}${i.flag ? ', flagged' : ''}">${n + 1}</button>`).join('')}</div>
  ${last ? '' : '<button class="btn" data-act="submit">Finish exam</button>'}<p class="small muted">Keys: A–D to answer, arrows to move, F to flag. The clock stops if you leave this page.</p></aside>` : ''}</div>`, exam ? `${t.code} mock exam` : `${t.code} practice`);
  if (focus) $(focus)?.focus({ preventScroll: focus === '.stem' });
}
function pick(c) {
  const { mode, d, x } = run, it = x.items[x.i];
  if (mode === 'practice') {
    if (it.ans !== null) return;
    it.ans = c; const q = d.byId[it.id]; record(q, +(c === q.answer)); save(); drawQ('[data-act=next],[data-act=done]');
  } else { it.ans = c; save(); drawQ(`[data-c="${c}"]`); }
}
function move(i) { const { x } = run; if (i < 0 || i >= x.items.length) return; x.i = i; save(); drawQ('.stem'); scrollTo(0, 0); }
function askSubmit() {
  const open = run.x.items.filter(i => i.ans === null).length, fl = run.x.items.filter(i => i.flag).length;
  const dlg = $('#dlg');
  dlg.innerHTML = `<h2 id="dlg-t">Finish this exam?</h2><p>${open ? `${open} ${open === 1 ? 'question is' : 'questions are'} unanswered and will be marked wrong.` : 'You answered every question.'}${fl ? ` You still have ${fl} flagged.` : ''}</p><div class="row"><button class="btn pri" data-act="finish">Finish and score</button><button class="btn" data-act="close">Keep working</button></div>`;
  dlg.showModal();
}
function finish(timeUp) {
  clearInterval(timer); timer = null; if ($('#dlg').open) $('#dlg').close();
  const { mode, t, d, x } = run;
  let items = x.items;
  if (mode === 'exam') {
    items.forEach(i => { const q = d.byId[i.id]; record(q, +(i.ans === q.answer)); });
    const ok = items.filter(i => i.ans === d.byId[i.id].answer).length;
    S.exams.push({ t: t.id, d: Date.now(), ok, n: items.length, s: t.minutes * 60 - x.left });
    delete S.active[t.id];
  } else items = items.filter(i => i.ans !== null);
  save(); run = null;
  if (!items.length) { location.hash = '#/' + t.id; return; }
  result = { mode, t, d, items, timeUp, filter: 'missed' };
  location.replace(`#/${t.id}/results`);
}
function resultsPage(t) {
  if (!result || result.t.id !== t.id) { location.replace('#/' + t.id); return; }
  const { mode, d, items, timeUp, filter } = result;
  const right = i => i.ans === d.byId[i.id].answer, ok = items.filter(right).length, p = pct(ok, items.length);
  const rows = t.areas.map(a => { const l = items.filter(i => d.byId[i.id].area === a.id); return [a, l.filter(right).length, l.length]; }).filter(r => r[2]);
  const weak = [...rows].sort((a, b) => a[1] / a[2] - b[1] / b[2])[0], hasWeak = weak[1] < weak[2];
  const list = items.filter(i => filter === 'all' || (filter === 'flagged' ? i.flag : !right(i)));
  const tabs = [['missed', `Missed (${items.length - ok})`], ['flagged', `Flagged (${items.filter(i => i.flag).length})`], ['all', `All (${items.length})`]].filter(f => f[0] !== 'flagged' || mode === 'exam');
  show(`${crumb(t)}<h1 tabindex="-1">${mode === 'exam' ? 'Mock exam' : 'Practice'} results</h1>${timeUp ? '<p class="bad">Time ran out, so the exam was scored as it stood.</p>' : ''}
  <p class="big ${p >= TARGET ? 'good' : ''}">${p}%</p><p>${ok} of ${items.length} correct. ${p >= TARGET ? `That clears the ${TARGET}% target.` : `Aim for ${TARGET}% or better before you take the real test.`}${hasWeak && rows.length > 1 ? ` Your weakest area was ${esc(weak[0].name)}.` : ''}</p>
  ${mode === 'exam' ? `<p class="small muted">${TARGET}% is this site's target, not ASE's passing score. ASE sets that separately for each test.</p>` : ''}
  <div class="row gap">${hasWeak ? `<a class="btn pri" href="#/${t.id}/guide/${weak[0].id}">Study ${esc(weak[0].name)}</a>` : ''}<a class="btn" href="#/${t.id}">Back to ${t.code}</a></div>
  <section><h2>Score by area</h2><div class="tw"><table><tbody>${rows.map(([a, o, n]) => `<tr><td>${a.id}. ${esc(a.name)}</td><td class="n">${o} of ${n}</td><td style="width:35%"><div class="bar"><i style="width:${pct(o, n)}%"></i></div></td></tr>`).join('')}</tbody></table></div></section>
  <section><h2>Review</h2><div class="row">${tabs.map(f => `<button class="btn" data-act="filter" data-f="${f[0]}" aria-pressed="${filter === f[0]}">${f[1]}</button>`).join('')}</div>
  ${list.map(i => { const q = d.byId[i.id]; return `<article class="rev"><p class="muted small">Question ${items.indexOf(i) + 1}, ${esc(areaName(t, q.area))}${i.ans === null ? ', <span class="bad">not answered</span>' : ''}</p><div class="stem">${stemHTML(q.q)}</div>${choicesHTML(q, i, true, false)}<div class="why"><p>${esc(q.why)}</p></div></article>`; }).join('') || '<p class="muted">Nothing here.</p>'}</section>`, `${t.code} results`);
}
function startPractice(t, d, area, n) {
  const pool = area === 'missed' ? missedIds(t.id).map(i => d.byId[i]).filter(Boolean) : d.questions.filter(q => !area || q.area === area);
  // Least-seen first, so short sets work through the whole bank.
  const items = shuffle(pool).sort((a, b) => (S.stats[a.id]?.[0] || 0) - (S.stats[b.id]?.[0] || 0)).slice(0, n).map(toItem);
  if (!items.length) return;
  pending = { mode: 'practice', t, d, x: { items, i: 0 } };
  location.hash = `#/${t.id}/practice`;
}

/* ---------- study guide ---------- */
function guidePage(t, d, area) {
  const ul = l => `<ul>${l.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`;
  show(`${crumb(t)}<h1 tabindex="-1">${t.code} study guide</h1><div class="guide"><nav class="toc" aria-label="Guide sections"><ul>${t.areas.map(a => `<li><button data-act="jump" data-to="g-${a.id}">${a.id}. ${esc(a.name)}${S.read[t.id + a.id] ? ' <span class="good">(done)</span>' : ''}</button></li>`).join('')}<li><button data-act="jump" data-to="g-num">Numbers to know</button></li></ul></nav><div>
  ${t.areas.map(a => {
    const g = d.guide.find(g => g.area === a.id), rd = S.read[t.id + a.id];
    return `<section id="g-${a.id}" tabindex="-1"><h2>${a.id}. ${esc(a.name)}</h2><p class="muted small">${Math.round(a.weight * 100)}% of the test</p><p>${esc(g.summary)}</p>
  ${g.topics.map(x => `<h3>${esc(x.title)}</h3>${ul(x.points)}`).join('')}
  <h3>Symptoms and causes</h3><div class="tw"><table><thead><tr><th>Symptom</th><th>Likely cause and check</th></tr></thead><tbody>${g.symptoms.map(s => `<tr><td style="width:38%">${esc(s.symptom)}</td><td>${esc(s.cause)}</td></tr>`).join('')}</tbody></table></div>
  <div class="trap"><h3>Test traps</h3>${ul(g.traps)}</div>
  <div class="row gap"><button class="btn" data-act="practice-area" data-a="${a.id}">Practice this area</button><button class="btn" data-act="read" data-a="${a.id}">${rd ? 'Mark as not done' : 'Mark as done'}</button></div></section>`;
  }).join('')}
  <section id="g-num" tabindex="-1"><h2>Numbers to know</h2><p class="muted">General values for the test. On a real vehicle, use the manufacturer's spec.</p><div class="tw"><table><tbody>${d.numbers.map(n => `<tr><td style="width:45%">${esc(n.item)}</td><td><strong>${esc(n.value)}</strong></td></tr>`).join('')}</tbody></table></div></section></div></div>`, `${t.code} study guide`);
  if (area) document.getElementById('g-' + area)?.scrollIntoView();
}

/* ---------- flashcards ---------- */
let deck = null;
const cardKey = (t, c) => `${t.id}|${c.front}`;
function cardsPage(t, d) {
  if (!deck || deck.t !== t) deck = { t, d, q: shuffle(d.cards.filter(c => !S.known[cardKey(t, c)])), flip: false };
  const known = d.cards.filter(c => S.known[cardKey(t, c)]).length, c = deck.q[0];
  show(`${crumb(t)}<h1 tabindex="-1">${t.code} flashcards</h1><p class="muted">${known} of ${d.cards.length} learned</p><div class="bar deck"><i style="width:${pct(known, d.cards.length)}%"></i></div>
  ${c ? `<button class="card ${deck.flip ? 'back' : ''}" data-act="flip"><small>${esc(deck.flip ? c.front : areaName(t, c.area))}</small><span>${esc(deck.flip ? c.back : c.front)}</span></button>
  <div class="row">${deck.flip ? '<button class="btn" data-act="again">Show me again later</button><button class="btn pri" data-act="known">Got it</button>' : '<button class="btn pri" data-act="flip">Show answer</button>'}</div>`
    : '<p>You\'ve learned every card in this deck.</p>'}${known ? '<p class="gap"><button class="btn" data-act="reset-cards">Start the deck over</button></p>' : ''}`, `${t.code} flashcards`);
}

/* ---------- progress, about ---------- */
function progressPage() {
  const rows = catalog.flatMap(t => t.areas.map(a => ({ t, a, s: areaStats(t.id, a.id) }))).filter(r => r.s[1] >= 5).sort((x, y) => x.s[0] / x.s[1] - y.s[0] / y.s[1]);
  const tried = catalog.filter(t => areaStats(t.id)[1]);
  show(`<h1 tabindex="-1">Your progress</h1><p class="muted">Saved in this browser only. Clearing site data erases it.</p>
  ${tried.length ? `<section><h2>Weakest areas first</h2>${rows.length ? `<div class="tw"><table><thead><tr><th>Area</th><th class="n">Accuracy</th><th class="n">Answered</th><th></th></tr></thead><tbody>${rows.slice(0, 12).map(({ t, a, s }) => `<tr><td>${t.code} ${esc(a.name)}</td><td class="n">${pct(...s)}%</td><td class="n">${s[1]}</td><td><a href="#/${t.id}/guide/${a.id}">Study it</a></td></tr>`).join('')}</tbody></table></div>` : '<p>Answer at least 5 questions in an area to see it ranked here.</p>'}</section>
  <section><h2>By test</h2><div class="tw"><table><thead><tr><th>Test</th><th class="n">Accuracy</th><th class="n">Answered</th><th class="n">Mock exams</th></tr></thead><tbody>${tried.map(t => { const s = areaStats(t.id); return `<tr><td><a href="#/${t.id}">${t.code} ${esc(t.title)}</a></td><td class="n">${pct(...s)}%</td><td class="n">${s[1]}</td><td class="n">${S.exams.filter(e => e.t === t.id).length}</td></tr>`; }).join('')}</tbody></table></div></section>
  <section><button class="btn" data-act="ask-reset">Erase all progress</button></section>` : '<p>No answers yet. <a href="#/">Pick a test</a> and try a few practice questions.</p>'}`, 'Progress');
}
function aboutPage() {
  show(`<h1 tabindex="-1">About the exams</h1>
  <section><h2>How the real tests work</h2><p>The question counts and time limits here come from the ASE test catalog. Those counts include unscored research questions, which aren't marked, so treat every question as if it counts. For example, A1 has 60 questions and 45 of them are scored.</p>
  <p>ASE lists each test at $62.00 in its catalog (December 2026). Check <a href="https://www.ase.com/dates-fees-test-times">ASE's fees and test times</a> for the current price and any registration fee.</p></section>
  <section><h2>How to read the questions</h2><ul><li>On "Technician A says, Technician B says" questions, judge each statement on its own as true or false. Then pick the answer that matches.</li><li>"MOST likely" means more than one answer could happen. Pick the one that fits every symptom given.</li><li>"EXCEPT" and "LEAST likely" flip the question: three choices fit, and you want the odd one out.</li><li>Use only what the question tells you. Don't add faults it doesn't mention.</li><li>Answer everything. Here, a blank is scored as wrong.</li></ul></section>
  <section><h2>How this site is built</h2><p>Each mock exam splits its questions across content areas in the proportions ASE publishes in its 2026 study guides. The questions themselves are original and are not taken from any ASE test. T8R follows the content mix of the full T8 test, because the guide doesn't list a separate mix for the recertification version.</p>
  <p>The questions and explanations were written and cross-checked with AI, not reviewed by ASE. Found a wrong answer? <a href="https://github.com/Coop25/tech-a-tech-b/issues">Report it on GitHub</a> with the question text.</p></section>
  <section><h2>Official sources</h2><ul><li><a href="https://ase.com/wp-content/uploads/ASE_Automobile_Study_Guide.pdf">ASE Automobile study guide (PDF)</a></li><li><a href="https://ase.com/uploads/ASE_MedHeavyTruck_Study_Guide_2026.pdf">ASE Medium/Heavy Truck study guide (PDF)</a></li><li><a href="https://ase.com/official-ase-practice-test-program/">Official ASE practice tests</a></li><li><a href="https://www.ecfr.gov/current/title-49/subtitle-B/chapter-III/subchapter-B/part-393">49 CFR 393: parts and accessories for safe operation</a></li><li><a href="https://www.ecfr.gov/current/title-49/subtitle-B/chapter-III/subchapter-B/part-396">49 CFR 396: inspection, repair and maintenance</a></li></ul></section>`, 'About the exams');
}

/* ---------- routing and events ---------- */
let seq = 0;
async function route() {
  const me = ++seq; stopClock(); run = null; if ($('#dlg').open) $('#dlg').close();
  const [id = '', view = '', arg] = location.hash.replace(/^#\/?/, '').split('/');
  if (view !== 'cards') deck = null;
  if (view !== 'results') result = null;
  document.querySelectorAll('.top nav a').forEach(a => a.getAttribute('href').slice(2) === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  try {
    const t = catalog.find(t => t.id === id);
    if (id === 'progress') progressPage(); else if (id === 'about') aboutPage(); else if (!t) home();
    else {
      const d = await load(id); if (me !== seq) return;
      if (view === 'exam') examPage(t, d);
      else if (view === 'practice' && pending?.t === t) { run = pending; pending = null; drawQ(); }
      else if (view === 'practice') return location.replace('#/' + id);
      else if (view === 'results') resultsPage(t);
      else if (view === 'guide') guidePage(t, d, arg);
      else if (view === 'cards') cardsPage(t, d);
      else testPage(t, d);
    }
    if (!(view === 'guide' && arg)) scrollTo(0, 0);
    if (me > 1) main.querySelector('h1,.stem')?.focus({ preventScroll: true });
  } catch (e) { console.error(e); failed(); }
}
function failed() {
  show(`<h1 tabindex="-1">This page didn't load</h1><p>Check your connection and try again.${location.protocol === 'file:' ? ' The site needs a web server, so opening the file directly won\'t work.' : ''}</p><button class="btn" data-act="retry">Try again</button>`);
}
const cur = () => { const id = location.hash.replace(/^#\/?/, '').split('/')[0]; return [catalog.find(t => t.id === id), cache[id]]; };
const acts = {
  skip: () => main.focus(),
  retry: () => boot(),
  start() { const [t, d] = cur(); S.active[t.id] = { items: drawExam(t, d), i: 0, left: t.minutes * 60 }; save(); location.hash = `#/${t.id}/exam`; },
  discard() { const [t, d] = cur(); delete S.active[t.id]; save(); testPage(t, d); $('h1').focus(); },
  pick: b => pick(+b.dataset.c),
  next: () => move(run.x.i + 1), prev: () => move(run.x.i - 1), go: b => move(+b.dataset.i),
  flag() { const it = run.x.items[run.x.i]; it.flag = !it.flag; save(); drawQ('[data-act=flag]'); },
  submit: askSubmit, finish: () => finish(false), done: () => finish(false), close: () => $('#dlg').close(),
  filter(b) { const f = b.dataset.f, y = scrollY; result.filter = f; resultsPage(result.t); scrollTo(0, y); $(`[data-f=${f}]`).focus({ preventScroll: true }); },
  jump(b) { const el = document.getElementById(b.dataset.to); el.scrollIntoView(); el.focus({ preventScroll: true }); },
  'practice-area'(b) { const [t, d] = cur(); startPractice(t, d, b.dataset.a, 999); },
  read(b) { const [t, d] = cur(), a = b.dataset.a, k = t.id + a, y = scrollY; if (S.read[k]) delete S.read[k]; else S.read[k] = 1; save(); guidePage(t, d); scrollTo(0, y); $(`[data-act=read][data-a=${a}]`).focus({ preventScroll: true }); },
  flip() { deck.flip = !deck.flip; cardsPage(deck.t, deck.d); $(deck.flip ? '[data-act=known]' : '.card').focus(); },
  again() { deck.q.push(deck.q.shift()); deck.flip = false; cardsPage(deck.t, deck.d); $('.card').focus(); },
  known() { S.known[cardKey(deck.t, deck.q.shift())] = 1; save(); deck.flip = false; cardsPage(deck.t, deck.d); ($('.card') || $('h1')).focus(); },
  'reset-cards'() { const { t, d } = deck; d.cards.forEach(c => delete S.known[cardKey(t, c)]); save(); deck = null; cardsPage(t, d); },
  'ask-reset'() { $('#dlg').innerHTML = `<h2 id="dlg-t">Erase all progress?</h2><p>This removes every score, paused exam and learned card from this browser. You can't undo it.</p><div class="row"><button class="btn" data-act="close" autofocus>Keep my progress</button><button class="btn" data-act="reset">Erase it</button></div>`; $('#dlg').showModal(); },
  reset() { S = blank(); save(); $('#dlg').close(); progressPage(); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) { if (b.tagName === 'A') e.preventDefault(); acts[b.dataset.act](b); } });
document.addEventListener('submit', e => { if (e.target.dataset.form !== 'practice') return; e.preventDefault(); const f = new FormData(e.target), [t, d] = cur(); startPractice(t, d, f.get('area'), +f.get('n')); });
document.addEventListener('keydown', e => {
  if (!run || $('#dlg').open || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase(), n = k.length === 1 ? Math.max('abcd'.indexOf(k), '1234'.indexOf(k)) : -1;
  if (n >= 0) pick(run.x.items[run.x.i].order[n]);
  else if (k === 'arrowright') move(run.x.i + 1); else if (k === 'arrowleft') move(run.x.i - 1);
  else if (k === 'f' && run.mode === 'exam') acts.flag();
});
addEventListener('hashchange', route);
addEventListener('pagehide', save);
async function boot() {
  try { if (!catalog.length) catalog = await getJSON('data/catalog.json'); } catch (e) { console.error(e); return failed(); }
  route();
}
boot();
