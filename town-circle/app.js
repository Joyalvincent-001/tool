(function () {
    const { RULES, SHOPS, visit, canUseVoucher, checkVoucher } = window.TownCircle;
    const $ = id => document.getElementById(id);
    const rs = n => 'Rs ' + Number(n).toLocaleString('en-IN');
    const track = (name, details) => { if (window.track) window.track(name, details); };

    /* ---------- Try it as a customer ---------- */
    const spots = SHOPS.map((s, i) => {
        const a = (i / SHOPS.length) * 2 * Math.PI - Math.PI / 2;
        return { x: 170 + 132 * Math.cos(a), y: 200 + 172 * Math.sin(a) };
    });
    let state, tried = false;
    const buttons = SHOPS.map((s, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = s.name;
        b.style.left = spots[i].x / 3.4 + '%'; b.style.top = spots[i].y / 4 + '%';
        b.addEventListener('click', () => buy(i));
        $('ring').append(b);
        return b;
    });

    function draw() {
        const ready = state.coins >= RULES.voucherCoins, need = RULES.voucherCoins - state.coins;
        $('coins').textContent = state.coins;
        $('meter').style.width = Math.min(100, state.coins / RULES.voucherCoins * 100) + '%';
        $('left').textContent = ready ? 'Voucher ready' : `${need} more for a voucher`;
        buttons.forEach((b, i) => {
            const can = canUseVoucher(state.coins, state.last, i);
            b.classList.toggle('here', i === state.last);
            b.classList.toggle('ready', can);
            b.setAttribute('aria-label', SHOPS[i].name + (i === state.last ? ', last shop' : can ? `, use a voucher for ${rs(SHOPS[i].off)} off` : ''));
        });
    }
    function buy(i) {
        const before = state, s = SHOPS[i];
        state = visit(state, i);
        const next = state.coins >= RULES.voucherCoins ? ' Now pick a different shop and use your voucher.' : '';
        $('say').textContent = state.used
            ? `${s.name} took your voucher: ${rs(state.off)} off. You paid ${rs(state.paid)} and earned ${state.earned} coins.${next}`
            : `You paid ${rs(state.paid)} at ${s.name} and earned ${state.earned} coins.${next}`;
        const line = $('trip');
        if (before.last !== null && before.last !== i) {
            const a = spots[before.last], b = spots[i];
            line.setAttribute('d', `M${a.x} ${a.y} L${b.x} ${b.y}`);
            line.classList.remove('go-now'); void line.getBoundingClientRect(); line.classList.add('go-now');
        } else line.setAttribute('d', '');
        if (!tried) { tried = true; track('town_circle_tried'); }
        if (state.used) track('town_circle_voucher');
        draw();
    }
    function start() {
        state = { coins: RULES.welcome, last: null };
        $('trip').setAttribute('d', '');
        $('say').textContent = `You joined and got ${RULES.welcome} coins. Tap any shop to buy something there.`;
        draw();
    }
    $('again').addEventListener('click', start);
    start();

    /* ---------- Enrolment. Saved in the "Town Circle" tab of the Calculator leads sheet. ---------- */
    const API = location.hostname === 'localhost' ? '/api' : 'https://script.google.com/macros/s/AKfycbz-0T4x5jMPrrDQ_7CzxX2n8yAqHNwXoc1JVSwPBNyBFs9nUiFY860gfXYO4726nqEd/exec';
    const WHATSAPP = '918921537818', SAVED = 'jv-town-circle';
    const KINDS = ['Bakery', 'Grocery or supermarket', 'Juice or tea shop', 'Restaurant', 'Salon or beauty parlour', 'Clothing', 'Footwear', 'Opticals', 'Mobile shop', 'Books or stationery', 'Flowers or gifts', 'Furniture or home', 'Gym or fitness', 'Car or bike service'];
    const form = $('form'), note = $('note'), btn = $('send');
    const val = id => $(id).value.trim();
    const num = id => val(id) === '' ? NaN : Number(val(id));
    const picked = name => (form.querySelector(`[name=${name}]:checked`) || {}).value || '';
    let taken = [], full = false, sending = false, checked = false;

    const kindLabels = KINDS.map(k => {
        const label = document.createElement('label'), input = document.createElement('input'), span = document.createElement('span');
        input.type = 'radio'; input.name = 'kind'; input.value = k; span.textContent = k;
        label.append(input, span); $('kinds').append(label);
        return { k, label, span };
    });
    const willWait = () => full || taken.includes(picked('kind'));
    function showButton() { if (!sending) btn.textContent = willWait() ? 'Join the waiting list' : 'Enrol my shop'; }
    async function loadPlaces() {
        try {
            const s = await (await fetch(API)).json();
            if (!s.ok || !Array.isArray(s.taken)) return;
            taken = s.taken; full = s.used >= s.places;
            const left = Math.max(0, s.places - s.used);
            $('places').textContent = full ? 'All ten places are taken. You can join the waiting list.' : `${left} of ${s.places} places open.`;
            kindLabels.forEach(({ k, label, span }) => {
                const t = taken.includes(k);
                label.classList.toggle('taken', t);
                span.textContent = k;
                if (t) span.append(Object.assign(document.createElement('small'), { textContent: 'taken, join waiting list' }));
            });
            showButton();
        } catch {}                                  // the form still works; the sheet checks the place again
    }
    loadPlaces();

    function check() {
        const bill = num('bill'), off = num('off'), r = checkVoucher(bill, num('profit'), off), box = $('answer');
        const strong = document.createElement('strong'), p = document.createElement('p');
        $('vShop').textContent = val('shop') || 'Your shop';
        $('vOff').textContent = `${rs(off > 0 ? off : 100)} off`;
        $('vBill').textContent = `on a bill of ${rs(bill > 0 ? bill : 600)} or more`;
        $('useSafe').hidden = true;
        box.className = 'answer';
        if (!r) { p.textContent = 'Fill in the voucher and your profit to check it is safe.'; box.replaceChildren(p); return null; }
        box.classList.add(r.safe ? 'safe' : 'risky');
        strong.textContent = r.safe ? `Safe. You keep ${rs(r.left)}` : r.left > 0 ? `Too high. You keep only ${rs(r.left)}` : r.left === 0 ? 'Too high. You keep nothing' : `Too high. You lose ${rs(-r.left)}`;
        p.textContent = `Your profit on a ${rs(bill)} bill is ${rs(r.profit)}, and the voucher takes ${rs(off)}. ` + (r.safe ? '' : 'It should take half or less.');
        box.replaceChildren(strong, p);
        if (!r.safe && r.max >= 1) { $('useSafe').hidden = false; $('useSafe').textContent = `Change the discount to ${rs(r.max)}`; $('useSafe').dataset.max = r.max; }
        if (!checked) { checked = true; track('town_circle_checked'); }
        return r;
    }
    $('useSafe').addEventListener('click', () => { $('off').value = $('useSafe').dataset.max; check(); $('off').focus(); });
    form.addEventListener('input', () => { check(); showButton(); });
    form.addEventListener('focusin', () => track('callback_started', { business: 'town-circle' }), { once: true });
    check();

    function cleanMobile(v) {
        const n = String(v).replace(/\D/g, '').replace(/^(0091|91|0)(?=\d{10}$)/, '');
        return /^[6-9]\d{9}$/.test(n) && !/^(\d)\1{9}$/.test(n) ? n : '';
    }
    const whole = (id, max) => { const n = num(id); return Number.isInteger(n) && n >= 1 && n <= max; };

    function showDone(d) {
        $('enrolBox').hidden = true; $('done').hidden = false;
        $('doneHead').textContent = d.waiting ? 'You are on the waiting list' : 'Your shop is enrolled';
        $('doneText').textContent = d.waiting ? 'That place is taken for now. Your details are saved.' : `The ${d.kind.toLowerCase()} place is held for you.`;
        $('dShop').textContent = d.shop; $('dNo').textContent = d.number;
        $('dVoucher').textContent = `${rs(d.off)} off a bill of ${rs(d.bill)} or more`;
        const steps = d.waiting
            ? ['Joyal calls you if the place opens, or when a second circle starts.', 'You pay nothing while you wait.']
            : ['Joyal calls you to check the shop and answer your questions.', 'When enough shops have enrolled, you get a start date, your counter QR and a short demo for staff.', 'Your 30 free days begin on the start date, not today.', 'If too few shops enrol, Joyal tells you and it does not run.'];
        $('nextSteps').replaceChildren(...steps.map(t => Object.assign(document.createElement('li'), { textContent: t })));
    }
    try { const d = JSON.parse(localStorage.getItem(SAVED)); if (d && d.number && d.kind) showDone(d); } catch {}
    $('another').addEventListener('click', () => {
        try { localStorage.removeItem(SAVED); } catch {}
        form.reset(); check(); loadPlaces(); showButton();
        $('done').hidden = true; $('enrolBox').hidden = false; $('enrol').scrollIntoView();
    });

    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (sending) return;
        const mobile = cleanMobile(val('mobile')), safe = check(), kind = picked('kind'), pay = picked('pay');
        const firstOf = name => form.querySelector(`[name=${name}]`);
        const tests = [
            [firstOf('kind'), !kind, 'Choose what kind of shop it is.'],
            [$('bill'), !whole('bill', 1000000), 'Enter the smallest bill as a whole number.'],
            [$('off'), !whole('off', 100000), 'Enter the discount as a whole number.'],
            [$('profit'), !safe, 'Enter your profit from every Rs 100, between 1 and 100.'],
            [$('off'), !!safe && !safe.safe, 'This voucher is too high for your profit. Lower the discount or ask for a bigger bill.'],
            [$('count'), !whole('count', 500), 'Enter how many vouchers a month, from 1 to 500.'],
            [$('shop'), !val('shop'), 'Enter your shop name.'],
            [$('area'), !val('area'), 'Enter the road or area.'],
            [$('name'), !val('name'), 'Enter your name.'],
            [$('mobile'), !mobile, 'Enter a 10 digit Indian mobile number.'],
            [firstOf('pay'), !pay, 'Choose Yes, Maybe or No for the monthly price.'],
            [$('ok'), !$('ok').checked, 'Tick the box to agree.']
        ];
        form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
        const bad = tests.find(t => t[1]);
        if (bad) { bad[0].setAttribute('aria-invalid', 'true'); bad[0].focus(); note.textContent = bad[2]; return; }

        const data = { form: 'town', name: val('name'), shop: val('shop'), kind, area: val('area'), mobile, off: num('off'), bill: num('bill'), count: num('count'), pay, consent: true, website: $('site').value };
        sending = true; btn.disabled = true; btn.textContent = 'Enrolling...'; note.textContent = '';
        const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 25000);
        try {
            const res = await fetch(API, { method: 'POST', signal: stop.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data) });
            const out = await res.json();
            if (out.ok && out.repeat) { note.textContent = 'This mobile number is already enrolled. To change something, message Joyal on WhatsApp: 89215 37818.'; return; }
            if (!out.ok || !out.number) throw new Error(out.error);
            const d = { number: out.number, waiting: out.waiting, shop: data.shop, kind, off: data.off, bill: data.bill };
            try { localStorage.setItem(SAVED, JSON.stringify(d)); } catch {}
            showDone(d);
            $('done').focus({ preventScroll: true }); $('enrol').scrollIntoView();
            track('callback_sent', { business: 'town-circle', pay, waiting: out.waiting });
        } catch {
            track('callback_failed', { business: 'town-circle' });
            note.textContent = 'Your enrolment did not go through. ';
            const b = Object.assign(document.createElement('button'), { type: 'button', className: 'link', textContent: 'Send it on WhatsApp' });
            const msg = `Hi Joyal, please enrol my shop in Town Circle.\nShop: ${data.shop}\nKind: ${kind}\nArea: ${data.area}\nName: ${data.name}\nMobile: ${mobile}\nVoucher: ${rs(data.off)} off ${rs(data.bill)} or more, ${data.count} a month\nWould continue at Rs 499: ${pay}`;
            b.addEventListener('click', () => window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener'));
            note.append(b);
        } finally {
            clearTimeout(timer);
            sending = false; btn.disabled = false; showButton();
        }
    });
})();
