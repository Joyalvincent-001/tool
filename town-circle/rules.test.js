const test = require('node:test'), assert = require('node:assert');
const { RULES, SHOPS, coinsFor, visit, checkVoucher, canUseVoucher } = require('./rules.js');

test('coins: 1 for every Rs 10, at most 60', () => {
    assert.deepEqual([0, 9, 10, 305, 600, 5000].map(coinsFor), [0, 0, 1, 30, 60, 60]);
});
test('every example voucher passes the safety check', () => {
    for (const s of SHOPS) assert.ok(checkVoucher(s.bill, s.profit, s.off).safe, s.name);
});
test('safety check matches the examples in logic.md', () => {
    assert.deepEqual(checkVoucher(600, 50, 100), { profit: 300, left: 200, max: 150, safe: true });
    assert.deepEqual(checkVoucher(300, 30, 50), { profit: 90, left: 40, max: 45, safe: false });
    assert.deepEqual(checkVoucher(800, 10, 100), { profit: 80, left: -20, max: 40, safe: false });
    assert.equal(checkVoucher(0, 50, 100), null);
    assert.equal(checkVoucher(600, 120, 100), null);
    assert.equal(checkVoucher(600, 50, NaN), null);
});
test('a voucher never works at the shop that gave the last coins', () => {
    assert.equal(canUseVoucher(200, 2, 2), false);
    assert.equal(canUseVoucher(200, 2, 3), true);
    assert.equal(canUseVoucher(149, 2, 3), false);
});
test('a customer path: salon, meals, then a voucher at the bakery', () => {
    let s = { coins: RULES.welcome, last: null };
    s = visit(s, 2); assert.equal(s.coins, 110);
    s = visit(s, 7); assert.equal(s.coins, 170);
    const same = visit(s, 7); assert.equal(same.used, false);
    s = visit(s, 1);
    assert.deepEqual([s.used, s.off, s.paid, s.earned, s.coins], [true, 40, 260, 26, 46]);
});
