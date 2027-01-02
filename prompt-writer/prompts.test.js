const test = require('node:test'), assert = require('node:assert');
const { JOBS, EXTRAS, HEALTH, parse, build } = require('./prompts.js');

test('every sheet builds empty and full, with no code left in the text', () => {
    for (const job in JOBS) {
        const keys = JOBS[job].lines.flatMap(l => parse(l).parts).filter(p => p.hint).map(p => p.key);
        const full = build(job, Object.fromEntries(keys.map(k => [k, 'x ' + k])), EXTRAS[JOBS[job].kind].map(e => e[0]));
        assert.equal(full.empty, 0, job);
        assert.doesNotMatch(full.text, /[{}~|]|undefined|\[/, job);
        const none = build(job, {}, []);
        assert.ok(none.empty > 0, job);
        assert.match(none.text, /only a hint/);
        assert.doesNotMatch(none.text, /[{}~|]|undefined/, job);
    }
});
test('an optional line stays out until it is filled', () => {
    assert.doesNotMatch(build('reel', {}, []).text, /tone/);
    assert.match(build('reel', { tone: 'funny' }, []).text, /Keep the tone funny\./);
});
test('no double full stops, and pasted reviews keep their lines', () => {
    assert.match(build('reel', { facts: 'Trial Rs 1,500. Open 10 to 8.' }, []).text, /Open 10 to 8\. Do not guess/);
    assert.match(build('review', { review: 'Bad service\nNever again' }, []).text, /review: \n?Bad service\nNever again/);
});
test('health businesses get the safety line', () => {
    assert.ok(build('caption', { type: 'dental clinic' }, []).text.includes(HEALTH));
    assert.ok(!build('caption', { type: 'saree shop' }, []).text.includes(HEALTH));
});
test('a choice that is not in the list falls back to the first one', () => {
    assert.match(build('video', { secs: '99-second' }, []).text, /is 8 seconds long/);
});
