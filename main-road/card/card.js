(function () {
    const { $, el, rs, call, show, busy, when } = window.Circle, KEY = 'jv-main-road-card';
    let key = window.Circle.key(KEY), live = null, card = null;
    const from = (location.search.match(/S-\d{4,}/) || [''])[0];       // which shop's counter QR was scanned
    const SAY = {
        network: 'No answer. Check your internet and try again.',
        closed: 'Coins are not on in this town right now. Your coins are safe.',
        'other town': 'This shop is in a different town. Your card works only in its own town.',
        coins: 'You need 150 coins for a voucher.',
        'same shop': 'You earned your last coins at this shop. Visit another shop first.',
        finished: 'This shop has no vouchers left this month.',
        'own shop': 'You can\'t use your card at your own shop.',
        shop: 'This shop has left the circle.',
        exists: 'This number already has a card. Open it on the phone you used first, or message Joyal on WhatsApp.',
        full: 'This month\'s vouchers are almost finished, so new cards are closed. Please try next month.',
        busy: 'Too many new cards today. Please try tomorrow.'
    };
    const say = error => SAY[error] || 'Something went wrong. Please try again.';

    async function load() {
        if (!key) return show('join');
        const r = await call('card', { key });
        if (!r.ok && r.error === 'no card') {
            $('troubleHead').textContent = 'This card was not found';
            $('troubleText').textContent = 'It may have been deleted. Message Joyal on WhatsApp: 89215 37818.';
            return show('trouble');
        }
        if (!r.ok) {
            if (card) { $('cardNote').textContent = say(r.error); return; }
            $('troubleHead').textContent = 'Your card didn\'t open'; $('troubleText').textContent = say(r.error);
            return show('trouble');
        }
        card = r; draw(); show('card');
    }
    function draw() {
        const c = card, ready = c.coins >= c.need;
        $('who').textContent = `${c.name}, ${c.town}`;
        $('boardLink').textContent = `See what's on in ${c.town}`; $('boardLink').href = '../town/?' + new URLSearchParams({ state: c.state, district: c.district, town: c.town }); $('cardNo').textContent = c.no; $('coins').textContent = c.coins;
        $('need').textContent = ready ? 'coins. You can use a voucher now.' : `coins. ${c.need - c.coins} more for a voucher.`;
        $('meter').style.width = Math.min(100, c.coins / c.need * 100) + '%';
        $('earn').disabled = !c.open; $('cardNote').textContent = c.open ? '' : SAY.closed;
        $('expires').textContent = c.coins ? `Visit any shop before ${when(c.expires)} to keep your coins.` : 'Pay at any shop below to earn coins.';
        $('voucherHint').textContent = `One voucher uses ${c.need} coins. You earn 1 coin for every Rs 10 you pay, up to 60 a bill, once a day at each shop.`;
        $('shops').replaceChildren(...c.shops.map(s => {
            const li = el('li'), box = el('div'), why = s.left < 1 ? 'Finished this month' : s.last ? 'You were here last. Visit another shop first.' : '';
            box.append(el('b', s.name), el('small', `${s.kind}, ${s.area}`), el('span', `${rs(s.off)} off a bill of ${rs(s.bill)} or more`, 'deal'));
            if (why) box.append(el('small', why));
            li.append(box);
            if (ready && !why && c.open) { const b = el('button', 'Use'); b.type = 'button'; b.setAttribute('aria-label', `Use voucher at ${s.name}`); b.addEventListener('click', () => getCode(b, s)); li.append(b); }
            return li;
        }));
        $('noVisits').textContent = c.visits.length ? '' : 'No visits yet.';
        $('visits').replaceChildren(...c.visits.map(v => {
            const li = el('li'), box = el('div');
            box.append(el('b', v.shop), el('small', `${when(v.at)}. Paid ${rs(v.paid)}${v.off ? `, saved ${rs(v.off)}` : ''}`));
            li.append(box, el('b', v.held ? 'Checking' : `${v.earned - v.used > 0 ? '+' : ''}${v.earned - v.used}`));
            return li;
        }));
    }

    $('joinForm').addEventListener('submit', async e => {
        e.preventDefault();
        if ($('joinBtn').disabled) return;
        const name = $('name').value.trim(), mobile = $('mobile').value.replace(/\D/g, '').replace(/^(0091|91|0)(?=\d{10}$)/, '');
        const bad = !name ? ['name', 'Enter your name.'] : !/^[6-9]\d{9}$/.test(mobile) ? ['mobile', 'Enter a 10 digit Indian mobile number.'] : !$('ok').checked ? ['ok', 'Tick the box to get your card.'] : null;
        if (bad) { $(bad[0]).focus(); $('joinNote').textContent = bad[1]; return; }
        $('joinNote').textContent = '';
        const p = from ? null : place.value();
        if (!from && !p) { $('district').focus(); $('joinNote').textContent = 'Choose your town.'; return; }
        const r = await busy($('joinBtn'), 'Making your card...', () => call('join', { name, mobile, from, ...(p || {}), consent: true }));
        if (!r.ok) { $('joinNote').textContent = r.error === 'closed' ? 'Coins haven\'t started in this town yet. Please come back when a shop tells you it is open.' : say(r.error); return; }
        if (p) window.Places.saved.set(p);
        key = r.key; try { localStorage.setItem(KEY, key); } catch {}
        show('loading'); await load(); scrollTo(0, 0);
    });

    /* ----- Code on screen ----- */
    async function getCode(btn, shop) {
        $('cardNote').textContent = '';
        const r = await busy(btn, 'Wait...', () => call('code', { key, shop: shop ? shop.no : '' }));
        if (!r.ok) { $('cardNote').textContent = say(r.error); $('cardNote').scrollIntoView({ block: 'center' }); return; }
        $('codeHead').textContent = shop ? `${rs(r.off)} off at ${r.shop}` : 'Tell the staff this code';
        $('digits').textContent = r.code.slice(0, 3) + ' ' + r.code.slice(3); $('digits').hidden = false;
        $('closeCode').textContent = 'Close';
        live = { code: r.code, ends: Date.now() + 595000, shop, asked: Date.now(), asking: false };
        tick(); $('codeBox').showModal();
    }
    function finish(head, text) { live = null; $('codeHead').textContent = head; $('digits').hidden = true; $('codeText').textContent = text; $('closeCode').textContent = 'Back to my card'; load(); }
    async function tick() {
        if (!live) return;
        const left = Math.ceil((live.ends - Date.now()) / 1000);
        if (left <= 0) return finish('This code has ended', 'Close this and get a new code.');
        $('codeText').textContent = `${live.shop ? `Show it before you pay. Your bill must be ${rs(live.shop.bill)} or more.` : 'Show it when you pay.'} Works once, for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} more.`;
        if (live.asking || document.hidden || Date.now() - live.asked < 5000) return;
        const mine = live; mine.asking = true;
        const r = await call('status', { key, code: mine.code }, 15000);
        mine.asking = false; mine.asked = Date.now();
        if (live !== mine || !r.ok) return;                           // a missed answer is asked again
        if (r.state === 'ended') return finish('This code has ended', 'Close this and get a new code.');
        if (r.state === 'done') { const d = r.result; finish(d.held ? 'Your visit is saved' : d.earned ? `${d.earned} coins added` : 'Voucher used', `You paid ${rs(d.paid)} at ${d.shop}${d.off ? ` and saved ${rs(d.off)}` : ''}.${d.held ? ' Your coins will show after a quick check.' : ''}`); }
    }
    setInterval(tick, 1000);
    $('earn').addEventListener('click', () => getCode($('earn')));
    $('closeCode').addEventListener('click', () => $('codeBox').close());
    $('codeBox').addEventListener('close', () => { if (live) { live = null; load(); } });
    $('retry').addEventListener('click', () => { show('loading'); load(); });
    $('copy').addEventListener('click', async () => {
        const link = location.origin + location.pathname + '#' + key;
        try { await navigator.clipboard.writeText(link); $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy my card link'; }, 2500); } catch { prompt('Copy this link and keep it private:', link); }
    });
    addEventListener('hashchange', () => { const k = window.Circle.key(KEY); if (k !== key) { key = k; card = null; show('loading'); load(); } });
    // Join: a QR from a shop counter brings its town; otherwise the customer picks one.
    const place = window.Places.picker({ state: 'state', district: 'district', town: 'town', other: 'other', otherBox: 'otherBox' }, null, { kerala: true });
    if (window.Places.saved.get()) place.set(window.Places.saved.get());
    if (from) {
        $('joinPlace').hidden = true;
        window.Circle.get({ shop: from }).then(r => { if (r.ok) $('joinHead').textContent = `Earn coins at shops in ${r.shop.town}`; });
    }
    load();
})();
