// Usage: node tools/validate.js [testId ...]   Checks data files against data/catalog.json.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'data');
const catalog = JSON.parse(fs.readFileSync(path.join(dir, 'catalog.json'), 'utf8'));
const want = process.argv.slice(2);
const TECH = ['Technician A only', 'Technician B only', 'Both A and B', 'Neither A nor B'];
let bad = 0;
for (const t of catalog.filter(t => !want.length || want.includes(t.id))) {
  const errs = [];
  const err = m => errs.push(m);
  const str = (v, w) => { if (typeof v !== 'string' || !v.trim()) err(`${w}: empty or not a string`); else if (/<[a-z/]/i.test(v)) err(`${w}: contains HTML`); };
  let d;
  try { d = JSON.parse(fs.readFileSync(path.join(dir, t.id + '.json'), 'utf8')); }
  catch (e) { console.log(`${t.id}: FAIL ${e.message}`); bad++; continue; }
  if (d.id !== t.id) err('wrong id');
  const areaIds = t.areas.map(a => a.id);
  for (const a of areaIds) {
    const g = (d.guide || []).find(g => g.area === a);
    if (!g) { err(`guide missing area ${a}`); continue; }
    str(g.summary, `guide ${a} summary`);
    if (!(g.topics?.length >= 2)) err(`guide ${a}: needs 2+ topics`);
    (g.topics || []).forEach(x => { str(x.title, 'topic title'); if (!(x.points?.length >= 3)) err(`guide ${a} "${x.title}": needs 3+ points`); (x.points || []).forEach(p => str(p, 'point')); });
    if (!(g.symptoms?.length >= 3)) err(`guide ${a}: needs 3+ symptoms`);
    (g.symptoms || []).forEach(s => { str(s.symptom, 'symptom'); str(s.cause, 'cause'); });
    if (!(g.traps?.length >= 2)) err(`guide ${a}: needs 2+ traps`);
  }
  if (!(d.numbers?.length >= 8)) err('needs 8+ numbers');
  (d.numbers || []).forEach(n => { str(n.item, 'number item'); str(n.value, 'number value'); });
  if (!(d.cards?.length >= 20)) err('needs 20+ cards');
  (d.cards || []).forEach(c => { str(c.front, 'card front'); str(c.back, 'card back'); if (!areaIds.includes(c.area)) err('card has bad area'); });
  const ids = new Set(), stems = new Set(), tech = [0, 0, 0, 0], other = [0, 0, 0, 0];
  let longest = 0;
  for (const q of d.questions || []) {
    if (ids.has(q.id)) err(`duplicate id ${q.id}`); ids.add(q.id);
    const key = String(q.q).toLowerCase().replace(/\W+/g, ' ');
    if (stems.has(key)) err(`duplicate stem ${q.id}`); stems.add(key);
    if (!new RegExp(`^${t.id}-\\d{3}$`).test(q.id)) err(`bad id ${q.id}`);
    if (!areaIds.includes(q.area)) err(`${q.id}: bad area`);
    str(q.q, q.id); str(q.why, q.id + ' why');
    if (!Array.isArray(q.choices) || q.choices.length !== 4 || new Set(q.choices).size !== 4) { err(`${q.id}: needs 4 distinct choices`); continue; }
    q.choices.forEach(c => { str(c, q.id + ' choice'); if (/of the above/i.test(c)) err(`${q.id}: "of the above" choice`); });
    if (![0, 1, 2, 3].includes(q.answer)) { err(`${q.id}: bad answer`); continue; }
    if (/\b(choice|option|answer) [A-D]\b/.test(q.why)) err(`${q.id}: why refers to a choice letter`);
    const isTech = /Technician A says/.test(q.q);
    if (isTech) { if (q.choices.join() !== TECH.join()) err(`${q.id}: wrong Tech A/B choices`); tech[q.answer]++; }
    else {
      if (q.choices.some(c => TECH.includes(c))) err(`${q.id}: Tech choices without "Technician A says"`);
      other[q.answer]++;
      const l = q.choices.map(c => c.length); if (l[q.answer] === Math.max(...l) && l.filter(x => x === l[q.answer]).length === 1) longest++;
    }
  }
  for (const a of t.areas) { const n = (d.questions || []).filter(q => q.area === a.id).length; if (n !== a.bank) err(`area ${a.id}: ${n} questions, expected ${a.bank}`); }
  const nt = tech.reduce((a, b) => a + b, 0), no = other.reduce((a, b) => a + b, 0);
  if (nt + no && (nt / (nt + no) < 0.25 || nt / (nt + no) > 0.55)) err(`Tech A/B share ${nt}/${nt + no}, expected 25-55%`);
  if (nt && Math.max(...tech) / nt > 0.4) err(`Tech A/B answers unbalanced ${tech}`);
  if (nt && Math.min(...tech) / nt < 0.1) err(`Tech A/B answers unbalanced ${tech}`);
  if (no && longest / no > 0.45) err(`correct choice is the longest in ${longest}/${no}; trim or lengthen distractors`);
  console.log(`${t.id}: ${errs.length ? 'FAIL' : 'ok'} questions=${nt + no} tech=${tech} other=${other} longest=${longest}/${no} cards=${d.cards?.length}`);
  errs.slice(0, 40).forEach(e => console.log('   ' + e));
  if (errs.length) bad++;
}
process.exit(bad ? 1 : 0);
