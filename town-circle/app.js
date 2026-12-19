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

    /* ---------- Voucher check ---------- */
    let voucher = '', checked = false;
    function check() {
        const v = ['bill', 'profit', 'off'].map(id => $(id).value === '' ? NaN : Number($(id).value));
        const r = checkVoucher(...v), box = $('answer');
        voucher = '';
        box.className = 'answer';
        const strong = document.createElement('strong'), p = document.createElement('p');
        if (!r) {
            const full = v.every(Number.isFinite);
            p.textContent = full ? 'Check the numbers. Profit must be between 1 and 100, and the others more than 0.' : 'Fill in the three boxes to see what you would keep.';
            return box.replaceChildren(p);
        }
        box.classList.add(r.safe ? 'safe' : 'risky');
        strong.textContent = r.left > 0 ? `You keep ${rs(r.left)}` : r.left === 0 ? 'You keep nothing' : `You lose ${rs(-r.left)}`;
        p.textContent = `Your profit on a ${rs(v[0])} bill is ${rs(r.profit)}. The voucher takes ${rs(v[2])} of it. ` + (r.safe
            ? 'This voucher is safe to offer.'
            : r.max >= 1 ? `That is too much. Keep the discount at ${rs(r.max)} or less, or ask for a bigger bill.` : 'Ask for a bigger bill.');
        box.replaceChildren(strong, p);
        voucher = `${rs(v[2])} off a bill of ${rs(v[0])} or more. Profit per Rs 100: ${v[1]}. ${r.safe ? 'Safe' : 'Too high, max ' + rs(r.max)}.`;
        if (!checked) { checked = true; track('town_circle_checked'); }
    }
    $('check').addEventListener('input', check);
    $('check').addEventListener('submit', e => e.preventDefault());
    check();

    /* ---------- Ask to join. Saved in the same Google Sheet as the budget calculator. ---------- */
    const LEAD_URL = 'https://script.google.com/macros/s/AKfycbz-0T4x5jMPrrDQ_7CzxX2n8yAqHNwXoc1JVSwPBNyBFs9nUiFY860gfXYO4726nqEd/exec';
    const WHATSAPP = '918921537818';
    const form = $('joinForm'), note = $('note'), btn = $('send');
    let sending = false;
    function cleanMobile(v) {
        const n = String(v).replace(/\D/g, '').replace(/^(0091|91|0)(?=\d{10}$)/, '');
        return /^[6-9]\d{9}$/.test(n) && !/^(\d)\1{9}$/.test(n) ? n : '';
    }
    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (sending) return;
        const val = id => $(id).value.trim(), mobile = cleanMobile(val('mobile'));
        const pay = form.querySelector('[name=pay]:checked');
        const wrong = [
            ['name', !val('name'), 'Enter your name.'],
            ['shop', !val('shop'), 'Enter your shop name.'],
            ['kind', !val('kind'), 'Choose the kind of shop.'],
            ['area', !val('area'), 'Enter where the shop is.'],
            ['mobile', !mobile, 'Enter a 10 digit Indian mobile number.']
        ];
        wrong.forEach(([id, bad]) => $(id).setAttribute('aria-invalid', bad));
        const first = wrong.find(w => w[1]);
        if (first) { $(first[0]).focus(); note.textContent = first[2]; return; }
        if (!pay) { form.querySelector('[name=pay]').focus(); note.textContent = 'Choose Yes, Maybe or No for the monthly price.'; return; }
        if (!$('ok').checked) { $('ok').focus(); note.textContent = 'Tick the box so Joyal can contact you.'; return; }

        const plan = `TOWN CIRCLE\nShop: ${val('shop')}\nKind: ${val('kind')}\nArea: ${val('area')}\nWould pay Rs 499 a month: ${pay.value}\nVoucher: ${voucher || 'not filled in'}`;
        sending = true; btn.disabled = true; btn.textContent = 'Sending...'; note.textContent = '';
        const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
        try {
            const res = await fetch(LEAD_URL, {
                method: 'POST', signal: stop.signal,
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ name: val('name'), mobile, time: '', wants: 'call', score: 'Town Circle: would pay ' + pay.value, business: val('kind'), result: 'Town Circle, ' + val('shop'), plan, problem: 'Town Circle', consent: true, website: $('site').value })
            });
            const out = await res.json();
            if (!out.ok) throw new Error(out.error);
            form.hidden = true;
            $('done').hidden = false;
            $('done').textContent = `Thank you, ${val('name')}. Joyal will call you on ${mobile} about ${val('shop')}.`;
            $('done').focus();
            track('callback_sent', { business: 'town-circle', pay: pay.value });
        } catch {
            track('callback_failed');
            note.textContent = 'Your request did not go through. ';
            const b = Object.assign(document.createElement('button'), { type: 'button', className: 'link', textContent: 'Send it on WhatsApp' });
            b.addEventListener('click', () => window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Hi Joyal, I would like to join.\nName: ${val('name')}\nMobile: ${mobile}\n${plan}`)}`, '_blank', 'noopener'));
            note.append(b);
        } finally {
            clearTimeout(timer);
            sending = false; btn.disabled = false; btn.textContent = 'Ask to join';
        }
    });
})();
