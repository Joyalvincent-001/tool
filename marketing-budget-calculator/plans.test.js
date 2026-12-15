const test = require('node:test'), assert = require('node:assert/strict');
const { keysFor, problem, month, diagnose, fromNumbers, leaks, week } = require('./plans.js'), { PRESETS } = require('./calc.js');
const start = { mode: 'start', channel: 'Google Search ads', daily: 'Set your ads to about ₹400 a day.', stopAt: '₹1,440' };
test('every business and problem has a full plan', () => {
    for (const type of Object.keys(PRESETS)) for (const key of keysFor(type)) for (const mode of ['start', 'running', 'leak', 'small', 'loss', 'nofunds', 'nosales']) {
        const p = problem(key, type), m = month(key, type, { ...start, mode });
        assert.ok(p.label && p.first && p.weeks.length === 3, type + key);
        assert.equal(m.length, 4);
        const items = m.flatMap(w => w.items), all = items.map(i => i.text).join(' ');
        assert.equal(new Set(items.map(i => i.id)).size, items.length);
        assert.doesNotMatch(all, /undefined|null|NaN/);
        assert.equal(/Start ads/.test(all), mode === 'start', `${type} ${key} ${mode}`);
    }
});
test('an online store is never told to make a Google Business Profile', () => {
    for (const key of keysFor('online')) assert.doesNotMatch(JSON.stringify(problem(key, 'online')), /Business Profile/);
});
test('unknown problem gives nothing', () => { for (const k of ['', 'x', '__proto__', 'constructor', null]) { assert.equal(problem(k, 'salon'), null); assert.equal(month(k, 'salon', start), null); } });
test('not sure: every set of yes/no answers ends at a real problem in 4 questions or fewer', () => {
    for (const type of Object.keys(PRESETS)) {
        const ends = new Set();
        (function walk(answers) {
            const d = diagnose(type, answers, PRESETS[type]);
            if (d.key) { assert.ok(problem(d.key, type), type + d.key); ends.add(d.key); return; }
            assert.ok(answers.length < 4); assert.match(d.ask, /\?$/);
            walk([...answers, true]); walk([...answers, false]);
        })([]);
        assert.deepEqual([...ends].sort(), ['back', 'buy', 'found', 'known'].concat(type === 'online' ? 'returns' : []), type);
    }
});
test('no new ads when money comes only from repeat customers and they do not return', () => {
    assert.equal(leaks('back', 'repeat'), true);
    assert.equal(leaks('back', 'profit'), false);
    assert.equal(leaks('known', 'repeat'), false);
});
test('real numbers point to the right problem', () => {
    const g = PRESETS.salon;                         // guess: Rs 100 a message, 20 out of 100 buy
    assert.equal(fromNumbers('salon', { spend: 5000, leads: 50, customers: 3 }, g), 'buy');
    assert.equal(fromNumbers('salon', { spend: 10000, leads: 50, customers: 12 }, g), 'ads');
    assert.equal(fromNumbers('salon', { spend: 5000, leads: 50, customers: 10 }, g), null);
    assert.equal(fromNumbers('salon', { spend: 900, leads: 9, customers: 0 }, g), null);
    assert.equal(fromNumbers('online', { spend: 20000, leads: 50, customers: 20 }, PRESETS.online), 'returns');
});
test('weeks count from the start day', () => {
    const d = 864e5;
    assert.deepEqual([0, 6, 7, 20, 21, 27, 28, 90, -1].map(n => week(0, n * d)), [1, 1, 2, 3, 4, 4, 5, 5, 1]);
});
