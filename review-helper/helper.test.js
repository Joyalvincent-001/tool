const test = require('node:test');
const assert = require('node:assert');
const H = require('./helper.js');

test('50 reviews at 3.9 need 19 five-star reviews for 4.2', () => {
    assert.equal(H.needed(3.9, 50, 4.2), 19);
    assert.equal(H.needed(3.9, 50, 4.2, 4.6), 38);
    assert.equal(H.needed(4.5, 50, 4.2), 0);
    assert.equal(H.needed(4.0, 50, 4.7, 4.6), null);
});
test('the answer is enough and one less is not, for every rating pair', () => {
    for (let r = 10; r < 49; r++) for (let t = r + 1; t <= 49; t++) for (const n of [1, 7, 50, 333]) {
        const k = H.needed(r / 10, n, t / 10);
        assert.ok(r * n + 50 * k >= t * (n + k), `${r} ${t} ${n}`);
        assert.ok(r * n + 50 * (k - 1) < t * (n + k - 1), `${r} ${t} ${n} minus one`);
    }
});
test('still enough when Google has rounded the rating down or up', () => {
    // shown 3.9 can really be 3.85; 4.2 shows from 4.15
    for (let r = 10; r < 49; r++) for (let t = r + 1; t <= 49; t++) {
        const n = 200, k = H.needed(r / 10, n, t / 10);
        assert.ok((r / 10 - 0.05) * n + 5 * k >= (t / 10 - 0.05) * (n + k) - 1e-9);
    }
});
test('one 1-star review', () => assert.equal(H.show(H.after(4, 20, [1])), '3.86'));
test('no reply leaves a bracket, a gap or a double space', () => {
    const full = { name: 'Anu', shop: 'Asha Textiles', item: 'the blue saree', phone: '98765 43210', from: 'Ravi' };
    for (const r of H.REPLIES) for (let v = 0; v < r.texts.length; v++) for (const a of [{}, full, { shop: 'X' }, { item: 'facial' }]) {
        const t = H.reply(r.id, v, a);
        assert.doesNotMatch(t, /[{}[\]]|undefined| {2}|the the|\s[.,?]/, t);
    }
});
test('replies and requests never offer a reward or ask for good reviews only', () => {
    const all = [...H.REPLIES.flatMap(r => r.texts), ...H.ASKS].join(' ');
    assert.doesNotMatch(all, /discount|free|gift|offer|5[- ]star|five[- ]star|good review|positive/i);
});
test('only Google links are accepted', () => {
    for (const ok of ['', 'https://g.page/r/CabcD/review', 'g.page/r/x/review', 'https://search.google.com/local/writereview?placeid=ChIJ', 'https://maps.app.goo.gl/abc', 'https://www.google.co.in/maps/x']) assert.equal(H.linkProblem(ok), '', ok);
    for (const bad of ['https://google.com.evil.com/x', 'https://bit.ly/x', 'hello there', 'https://notgoogle.com']) assert.notEqual(H.linkProblem(bad), '', bad);
});
