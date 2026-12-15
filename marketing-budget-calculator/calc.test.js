const assert = require('node:assert/strict');
const test = require('node:test');
const { PRESETS, calculate, compare, score } = require('./calc.js');
const near = (a, b, e = 0.5) => assert.ok(Math.abs(a - b) <= e, `${a} is not near ${b}`);
const salon = over => Object.assign({}, { sales: 300000, bill: 1200, margin: 60, visits: 4, goal: 25, max: 25000, fee: 5000, cpl: 120, close: 25 }, { own: false, claimGst: false }, over);

test('salon example, worked out by hand', () => {
    const r = calculate(salon());
    near(r.adPerCustomer, 566.4);          // 120 x 1.18 / 25%
    near(r.total, 19160);                  // 25 x 566.4 + 5,000
    near(r.costPerCustomer, 766.4);
    near(r.firstProfit, 720);
    assert.equal(r.status, 'repeat');
    near(r.leads, 100);
    near(r.scenes[1].first, -1160);        // 25 x 720 - 19,160
    near(r.scenes[1].year, 52840);         // 25 x 2,880 - 19,160
});
test('claiming GST removes the 18%', () => near(calculate(salon({ claimGst: true })).total, 17000));
test('never goes above the most the owner can spend', () => {
    const r = calculate(salon({ max: 10000 }));
    assert.ok(r.capped); near(r.total, 10000); near(r.customers, 5000 / 566.4, 0.01);
});
test('agency fee eats the whole budget', () => assert.equal(calculate(salon({ max: 5000 })).status, 'nofunds'));
test('thin margin is a loss, and each fix really breaks even', () => {
    const base = salon({ margin: 30, visits: 1, max: 1e6, fee: 1000 });
    const r = calculate(base);
    assert.equal(r.status, 'loss');
    const year = o => { const x = calculate(Object.assign({}, base, o)); return x.scenes[1].year; };
    near(year({ cpl: r.fixes.cpl }), 0, 1);
    near(year({ bill: r.fixes.bill }), 0, 1);
    near(year({ visits: r.fixes.visits }), 0, 1);
    // Same money, better close rate
    const same = calculate(Object.assign({}, base, { max: r.total, goal: 1e5, close: r.fixes.close * 100 }));
    near(same.scenes[1].year, 0, 1);
});
test('small budget with a big agency fee: fee and volume fixes break even', () => {
    const base = salon({ max: 6000 }), r = calculate(base);
    assert.equal(r.status, 'loss');
    near(calculate(salon({ max: r.fixes.total, goal: 1e5 })).scenes[1].year, 0, 1);
    near(calculate(salon({ fee: r.fixes.fee, max: r.adMoney + r.fixes.fee, goal: 1e5 })).scenes[1].year, 0, 1);
});
test('own ad numbers are used', () => {
    const r = calculate(salon({ own: true, pastSpend: 10000, pastLeads: 50, pastCustomers: 10 }));
    near(r.cpl, 200); near(r.close, 0.2, 0.001);
});
test('zero past customers does not divide by zero', () => assert.equal(calculate(salon({ own: true, pastSpend: 1000, pastLeads: 9, pastCustomers: 0 })).status, 'nosales'));
test('bad input is refused', () => {
    for (const bad of [{ sales: -50000 }, { sales: NaN }, { margin: 0 }, { margin: 120 }, { close: 0 }, { visits: 0 }, { own: true, pastSpend: 1, pastLeads: 2, pastCustomers: 3 }])
        assert.equal(calculate(salon(bad)).ok, false, JSON.stringify(bad));
});
test('examples agree with each other: not capped, and the budgets are not all the same', () => {
    const totals = Object.values(PRESETS).map(p => { const r = calculate(Object.assign({}, p, { own: false, claimGst: false })); assert.equal(r.capped, false, p.name); return Math.round(r.total); });
    assert.equal(new Set(totals).size, totals.length, totals.join());
});
test('every example works, with shares adding to 100%', () => {
    for (const [k, p] of Object.entries(PRESETS)) {
        const r = calculate(Object.assign({}, p, { own: false, claimGst: false }));
        assert.ok(r.ok, k); near(r.shares.reduce((a, b) => a + b), 1, 1e-9);
        console.log(k, r.status, Math.round(r.total), 'per customer', Math.round(r.costPerCustomer), 'first', r.firstProfit, 'capped', r.capped);
    }
});
test('200,000 random and extreme inputs never give a broken number', () => {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const span = { sales: [1, 1e10], bill: [1, 1e9], margin: [1, 95], visits: [1, 365], goal: [1, 1e5], max: [1, 1e9], fee: [0, 1e9], cpl: [0.1, 1e7], close: [0.1, 100], pastSpend: [1, 1e9], pastLeads: [1, 1e7], pastCustomers: [0, 1e7] };
    const pick = ([lo, hi]) => { const r = rnd(); return r < 0.15 ? lo : r < 0.3 ? hi : Math.max(lo, Math.exp(Math.log(lo || 0.5) + rnd() * Math.log(hi / (lo || 0.5)))); };
    const walk = (o, path) => { for (const [k, v] of Object.entries(o)) { if (typeof v === 'number') assert.ok(Number.isFinite(v), path + k + '=' + v); else if (v && typeof v === 'object') walk(v, path + k + '.'); } };
    const seen = {};
    for (let i = 0; i < 200000; i++) {
        const x = { own: rnd() < 0.4, claimGst: rnd() < 0.5 };
        for (const k in span) x[k] = pick(span[k]);
        if (x.own) x.pastCustomers = Math.min(x.pastCustomers, x.pastLeads);
        const r = calculate(x);
        assert.ok(r.ok, JSON.stringify(r.errors)); walk(r, ''); seen[r.status] = (seen[r.status] || 0) + 1;
        if (!r.customers) continue;
        assert.ok(r.total <= x.max * 1.000001, 'over limit');
        assert.ok(r.customers > 0 && r.adMoney > 0);
        const plan = r.scenes[1];
        const slack = 1e-6 * (r.total + Math.abs(plan.year) + r.customers * r.yearProfit);
        if (r.status === 'profit') assert.ok(plan.first >= -slack, 'says profit but first bill loses');
        if (r.status === 'loss') assert.ok(plan.year <= slack, 'says loss but year makes money');
        for (const k of ['cpl', 'close', 'bill', 'visits', 'fee', 'customers']) if (k in r.fixes) assert.ok(r.fixes[k] >= 0, k);
    }
    console.log(seen); assert.equal(Object.keys(seen).length, 5);
});
test('wrong types are refused', () => {
    for (const bad of [Infinity, -Infinity, undefined, null, '500', {}]) assert.equal(calculate(salon({ sales: bad })).ok, false);
});

test('check-in: each kind of gap is named', () => {
    const plan = { cpl: 120, close: 0.25, tax: 1.18 };
    const k = a => compare(plan, a).key;
    assert.equal(k({ spend: 12000, leads: 100, customers: 25 }), 'onplan');
    assert.equal(k({ spend: 12000, leads: 100, customers: 40 }), 'better');
    assert.equal(k({ spend: 20000, leads: 100, customers: 25 }), 'cpl');
    assert.equal(k({ spend: 12000, leads: 100, customers: 10 }), 'close');
    assert.equal(k({ spend: 20000, leads: 100, customers: 10 }), 'both');
    assert.equal(k({ spend: 20000, leads: 100, customers: 0 }), 'nosales');
    near(compare(plan, { spend: 12000, leads: 100, customers: 20 }).perCustomer, 708);
    near(compare(plan, { spend: 12000, leads: 100, customers: 20 }).planPerCustomer, 566.4);
});
test('check-in: broken or missing data gives nothing, never a crash', () => {
    const plan = { cpl: 120, close: 0.25, tax: 1.18 };
    for (const [p, a] of [[null, { spend: 1, leads: 1, customers: 0 }], [plan, null], [{}, { spend: 1, leads: 1, customers: 0 }], [plan, { spend: 0, leads: 1, customers: 0 }],
        [plan, { spend: 1, leads: 0, customers: 0 }], [plan, { spend: 1, leads: 2, customers: 3 }], [plan, { spend: NaN, leads: 1, customers: 0 }], [{ cpl: '120', close: 0.25, tax: 1.18 }, { spend: 1, leads: 1, customers: 1 }]])
        assert.equal(compare(p, a), null);
});
test('lead score', () => {
    assert.equal(score({ sales: 1e6, total: 20000, adsNow: 'Yes', status: 'loss', wants: 'call' }).label, 'Hot');
    assert.equal(score({ sales: 3e5, total: 19160, adsNow: 'No', status: 'repeat', wants: 'call' }).label, 'Warm');
    assert.equal(score({ sales: 50000, total: 2000, adsNow: 'No', status: 'profit', wants: 'reminder' }).label, 'Cold');
    assert.equal(score({}).text, 'Cold');
    assert.match(score({ sales: 1e6, total: 2e4, adsNow: 'Stopped', status: 'loss', wants: 'both' }).text, /^Hot: sales ₹10 lakh\+, budget ₹15k\+, stopped ads, plan loses money, wants a call$/);
});
