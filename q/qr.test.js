const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { parse, target, offerLive, liveOffers, openNow, arrange, cleanName, cleanTown, cleanPhone } = require('./q.js'), { build, phone } = require('../smart-qr/content.js');
test('reads the code even when an app adds text', () => {
    assert.deepEqual(parse('?k7m2.counter'), { client: 'k7m2', place: 'counter' });
    assert.deepEqual(parse('?K7M2.Counter=&fbclid=x'), { client: 'k7m2', place: 'counter' });
    assert.deepEqual(parse('?h4t8'), { client: 'h4t8', place: 'direct' });
    for (const s of ['', '?', '?../x', '?a/b.c', '?%E0%A4%A']) assert.equal(parse(s), null);
});
test('unsafe links are dropped', () => {
    for (const url of ['javascript:alert(1)', '//evil.com', 'http://x.com', undefined]) assert.equal(target({ type: 'link', url }, {}), '');
});
test('offers end on time', () => {
    const o = { text: 'x', until: '2026-12-31' };
    assert.ok(offerLive(o, new Date('2026-12-31T18:00:00Z'))); assert.ok(!offerLive(o, new Date('2026-12-31T18:31:00Z'))); assert.ok(!offerLive({ text: 'x' }, new Date()));
});
test('every client file works', () => {
    const dir = path.join(__dirname, 'clients');
    for (const f of fs.readdirSync(dir)) {
        const c = JSON.parse(fs.readFileSync(path.join(dir, f)));
        assert.match(f, /^[a-z]\d[a-z]\d\.json$/); assert.match(c.key, /^[a-z0-9-]{2,30}$/); assert.ok(!f.includes(c.key));
        assert.match(c.placeId, /^ChIJ[\w-]{23}$/, f); assert.match(c.color, /^#[0-9a-f]{6}$/);
        if (c.logo) assert.ok(fs.existsSync(path.join(__dirname, 'logos', c.logo)), f);
        for (const b of c.buttons) if (!['heading', 'offers', 'menu'].includes(b.type)) {
            assert.ok(target(b, c, 'counter'), f + b.label);
            if (b.number) assert.match(b.number.replace('+', ''), /^91[6-9]\d{9}$/);
            if (b.url && b.url.startsWith('/')) assert.ok(fs.existsSync(path.join(__dirname, '..', b.url, 'index.html')), b.url);
        }
        if (c.buttons.some(b => b.type === 'menu')) for (const g of JSON.parse(fs.readFileSync(path.join(__dirname, 'menus', f))).groups) for (const s of g.sections) { assert.ok(s.items.length, s.title); for (const [n, p] of s.items) assert.ok(n && /^(₹[\d,]+\+?( per streak)?|Ask for price)$/.test(p), n + p); }
        for (const o of c.offers || []) { assert.ok(o.text, f); assert.match(o.until, /^\d{4}-\d\d-\d\d$/, f); }
        for (const [k, p] of Object.entries(c.places)) { assert.ok(parse(`?${f.slice(0, -5)}.${k}`)); for (const x of [p.first, p.again].filter(Boolean)) assert.ok(c.buttons.some(b => b.type === x), k + x); if (p.open) assert.ok(c.buttons.some(b => b.type === p.open)); }
    }
});
test('QR contents', () => {
    const { KINDS } = require('../smart-qr/content.js');
    const text = (k, f) => build(k, f).text, fails = (k, f) => assert.ok(build(k, f).error, k);
    assert.equal(phone('098765 43210'), '919876543210'); assert.equal(phone('+44 20 7946 0958'), '442079460958'); assert.equal(phone('12345'), '');
    assert.equal(text('wifi', { ssid: 'My;Shop', pass: 'ab:cd"1234' }), String.raw`WIFI:T:WPA;S:My\;Shop;P:ab\:cd\"1234;;`);
    assert.equal(text('review', { gurl: 'https://g.page/r/abc/review' }), 'https://g.page/r/abc/review'); fails('review', { gurl: 'https://google.evil.com/x' });
    assert.ok(text('map', { gurl: 'https://maps.app.goo.gl/abc' }));
    assert.equal(text('menu', { url: 'myshop.com/menu' }), 'https://myshop.com/menu'); fails('website', { url: 'javascript:alert(1)' });
    assert.equal(text('upi', { vpa: 'shop@okaxis', payee: 'My Shop', amount: '' }), 'upi://pay?pa=shop@okaxis&pn=My%20Shop&cu=INR');
    assert.equal(text('upi', { vpa: 'shop@okaxis', payee: 'A', amount: '250' }), 'upi://pay?pa=shop@okaxis&pn=A&am=250.00&cu=INR');
    fails('upi', { vpa: 'me@gmail.com', payee: 'A' }); fails('upi', { vpa: 'a1@ybl', payee: 'A', amount: '-5' });
    assert.equal(text('instagram', { insta: '@my.shop' }), 'https://www.instagram.com/my.shop/'); assert.equal(text('instagram', { insta: 'https://www.instagram.com/my.shop/?igsh=x' }), 'https://www.instagram.com/my.shop/'); fails('instagram', { insta: 'bad name' });
    assert.ok(text('youtube', { yt: 'youtube.com/@me' })); fails('youtube', { yt: 'https://notyoutube.com/x' }); assert.ok(text('facebook', { fb: 'facebook.com/me' }));
    assert.equal(text('call', { number: '98765 43210' }), 'tel:+919876543210');
    assert.equal(text('sms', { number: '9876543210', text: 'Hi' }), 'SMSTO:+919876543210:Hi');
    assert.equal(text('email', { email: 'a@b.com', subject: 'Hi there' }), 'mailto:a@b.com?subject=Hi%20there'); fails('email', { email: 'a@b' });
    const v = text('contact', { person: 'Anu K', number: '9876543210', org: 'A; B' });
    assert.ok(v.includes('FN:Anu K\r\n') && v.includes('ORG:A' + String.fromCharCode(92) + '; B\r\n') && v.includes('TEL;TYPE=CELL:+919876543210'));
    assert.match(text('event', { title: 'Opening', start: '2026-12-25T18:00', end: '2026-12-25T20:00' }), /DTSTART:20261225T180000\r\nDTEND:20261225T200000/);
    fails('event', { title: 'x', start: '2026-12-25T18:00', end: '2026-12-25T17:00' });
    for (const k of Object.keys(KINDS)) fails(k, {});
});
test('smart order', () => {
    const c = { buttons: [{ type: 'whatsapp', main: true }, { type: 'review' }, { type: 'call' }, { type: 'map' }], hours: { open: '10:00', close: '20:30', off: [0] },
        places: { counter: { again: 'review' }, poster: { first: 'map' }, site: { first: 'call' } } };
    const day = new Date('2026-12-16T06:30:00Z'), night = new Date('2026-12-16T17:30:00Z'), sunday = new Date('2026-12-20T06:30:00Z');   // 12 noon, 11 pm, Sunday noon in India
    const lead = (...a) => arrange(c, ...a)[0].type;
    assert.equal(openNow(c.hours, day), true); assert.equal(openNow(c.hours, night), false); assert.equal(openNow(c.hours, sunday), false); assert.equal(openNow(undefined, day), null);
    assert.equal(lead('counter', 'first', day), 'whatsapp'); assert.equal(lead('counter', 'again', day), 'review');
    assert.equal(lead('poster', 'again', day), 'map'); assert.equal(lead('site', 'first', day), 'call'); assert.equal(lead('site', 'first', night), 'whatsapp');
    assert.equal(arrange(c, 'counter', 'first', night).find(b => b.type === 'call').note, 'Closed now');
    const all = arrange(c, 'poster', 'first', day); assert.equal(all.length, 4); assert.equal(all.filter(b => b.main).length, 1); assert.ok(c.buttons[0].main);
});
test('name and number form', () => {
    for (const n of ['Anu', "Mary D'Souza", 'അനു ജോസഫ്', 'K. R. Nair']) assert.equal(cleanName(n), n);
    assert.equal(cleanName('  Anu   K '), 'Anu K');
    for (const n of ['Pala', 'Kuravilangad, Kottayam', 'കുറവിലങ്ങാട്', 'Ward 5 (Uzhavoor)'.replace('Ward 5 ', 'Ward ')]) assert.equal(cleanTown(n), n);
    for (const n of ['', '=x', '686633', 'P', 'A'.repeat(61)]) assert.equal(cleanTown(n), '', n);
    for (const n of ['', 'A', '=1+1', '+Anu', '@x', '12345', 'Anu<b>', 'A'.repeat(51)]) assert.equal(cleanName(n), '', n);
    for (const p of ['98765 43210', '09876543210', '+91 98765-43210', '919876543210', '00919876543210']) assert.equal(cleanPhone(p), '919876543210', p);
    assert.equal(cleanPhone('+971 50 123 4567'), '971501234567');
    for (const p of ['', '12345', '1234567890', '+91 12345 67890', 'abc', '98765432101']) assert.equal(cleanPhone(p), '', p);
});
test('offers QR opens WhatsApp with its own message', () => {
    const c = JSON.parse(fs.readFileSync(path.join(__dirname, 'clients/p3x9.json'))), b = c.buttons.find(x => x.type === c.places.offers.open);
    const text = place => new URL(target(b, c, place)).searchParams.get('text');
    assert.ok(target(b, c, 'offers').startsWith('https://wa.me/919544948894?'));
    assert.equal(text('offers'), "Hi Manju's Dora Unisex Salon, I scanned the offers QR. Please send me your offers on WhatsApp.");
    assert.equal(text('card'), "Hi Manju's Dora Unisex Salon, I scanned the QR from the visiting card. I would like to book an appointment.");
    assert.equal(text('direct'), "Hi Manju's Dora Unisex Salon, I would like to book an appointment.");
});
test('only running offers show', () => {
    const c = { offers: [{ text: 'A', until: '2026-12-31' }, { text: 'B', until: '2027-01-31' }, { text: 'no date' }] };
    assert.deepEqual(liveOffers(c, new Date('2027-01-02T06:00:00Z')).map(o => o.text), ['B']);
    assert.deepEqual(liveOffers({}, new Date()), []);
});
