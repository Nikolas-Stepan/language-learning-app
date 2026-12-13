// node test.cjs — guards the "only her words" rule and the answer checker.
const assert = require('assert');
const DATA = require('./data.js');
const { toks, plain, check } = require('./check.js');

// Allowed = every word of every headword + listed forms + names + digits.
const allowed = new Set();
const add = (s) => toks(s).forEach((t) => allowed.add(plain(t)));
for (const l of DATA.lessons) {
  l.words.forEach(([es]) => es.split(' / ').forEach(add));
  l.forms.forEach(add);
}
DATA.names.forEach(add);

const used = [];
for (const l of DATA.lessons) for (const [es, , ...alts] of l.sentences) used.push([l.id, es], ...alts.map((a) => [l.id, a]));
for (const d of DATA.dialogues) for (const s of d.steps) {
  if (s.es) used.push([d.id, s.es]);
  for (const x of [...(s.alt || []), ...(s.wrong || [])]) used.push([d.id, x]);
}
const unknown = [];
for (const [where, s] of used) for (const t of toks(s)) if (!/^\d+$/.test(t) && !allowed.has(plain(t))) unknown.push(`${where}: "${t}" in "${s}"`);
assert.deepStrictEqual(unknown, [], 'Words not in her notes:\n' + unknown.join('\n'));

// Every lesson needs material for a session; quiz answers must point at an option.
for (const l of DATA.lessons) assert(l.words.length >= 4 && l.sentences.length >= 4, l.id + ' too small');
for (const d of DATA.dialogues) for (const s of d.steps) if (s.t === 'quiz') assert(s.options[s.a], d.id + ' bad quiz');

// Checker
assert(check('quiero probar el vino', ['Quiero probar el vino.']).ok, 'case/punctuation ignored');
const acc = check('Donde esta el hotel', ['¿Dónde está el hotel?']);
assert(acc.ok && acc.accent, 'missing accents accepted with a note');
assert(check('Tiene vino?', ['¿Tienes vino?', '¿Tiene vino?']).ok, 'alternatives accepted');
const bad = check('Quiero pagar para el vino', ['Quiero pagar el vino.']);
assert(!bad.ok && bad.wrongIn.join() === '2' && bad.missing.length === 0, 'extra word flagged');
const miss = check('Quiero el vino', ['Quiero probar el vino.']);
assert(!miss.ok && miss.missing.join() === '1', 'missing word flagged');
assert(!check('', ['Es la una.']).ok, 'empty answer is wrong');

const nWords = DATA.lessons.reduce((n, l) => n + l.words.length, 0);
const nSent = DATA.lessons.reduce((n, l) => n + l.sentences.length, 0);
console.log(`OK — ${DATA.lessons.length} lessons, ${nWords} words, ${nSent} sentences, ${DATA.dialogues.length} conversations, ${allowed.size} allowed word forms`);
