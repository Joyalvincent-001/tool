/* Shop sign-up. Saved in the "Local Shops" tab of the Calculator leads sheet. */
(function () {
    const { checkVoucher } = window.TownCircle, { $, el, get, send, rs } = window.Circle, { picker, saved, label } = window.Places;
    const track = (name, details) => { if (window.track) window.track(name, details); };
    const WHATSAPP = '918921537818', SAVED = 'jv-main-road-shop';
    const KINDS = ['Bakery', 'Grocery or supermarket', 'Juice or tea shop', 'Restaurant', 'Salon or beauty parlour', 'Clothing', 'Footwear', 'Opticals', 'Mobile shop', 'Books or stationery', 'Flowers or gifts', 'Furniture or home', 'Gym or fitness', 'Car or bike service',
        'Pharmacy', 'Electronics', 'Jewellery', 'Hardware or paint', 'Tuition or classes', 'Clinic or lab'];
    const form = $('form'), note = $('note'), btn = $('send');
    const val = id => $(id).value.trim();
    const num = id => val(id) === '' ? NaN : Number(val(id));
    const picked = name => (form.querySelector(`[name=${name}]:checked`) || {}).value || '';
    let town = { taken: [], full: false }, sending = false, checked = false, asked = 0;

    const kindLabels = KINDS.map(k => {
        const label = el('label'), input = el('input'), span = el('span', k);
        input.type = 'radio'; input.name = 'kind'; input.value = k;
        label.append(input, span); $('kinds').append(label);
        return { k, label, span };
    });
    const circle = () => picked('plan') === 'circle';
    const where = () => place.value();
    const inKerala = () => (where() || { state: $('state').value }).state === 'Kerala';
    const willWait = () => !inKerala() || (circle() && (town.full || town.taken.includes(picked('kind'))));

    function showPlan() {
        const c = circle(), k = inKerala();
        $('voucherPart').hidden = !c; $('pay').hidden = !c;
        $('detailsHead').textContent = (c ? '5' : '4') + '. Your details';
        kindLabels.forEach(({ k: kind, label, span }) => {
            const t = c && k && town.taken.includes(kind);
            label.classList.toggle('taken', t); span.textContent = kind;
            if (t) span.append(el('small', 'taken, join waiting list'));
        });
        const p = where();
        $('placesNote').textContent = !p || !k ? '' : c ? (town.full ? `All ${town.places} coin circle places in ${p.town} are taken. You can join the waiting list or list free.` : town.places ? `${town.places - town.used} of ${town.places} coin circle places open in ${p.town}.` : '') : '';
        const rules = c
            ? ['You accept your voucher from any customer whose code is valid, up to your monthly number.', 'Your staff type in the code and the bill amount.', 'The first 30 days are free. You pay only if you choose to continue, and you can leave at any time.', 'If you pay and get fewer than 5 new customers in a month, the next month is free.', 'Your place goes to the next shop if your voucher is off for 14 days.', 'Posts are checked before they go live.']
            : ['Your listing is free. There is no hidden charge.', 'Joyal checks the shop is real before it shows.', 'Posts are checked before they go live, up to 5 a week.', 'Only true offers and events. No posts about other shops.'];
        $('rules').replaceChildren(...rules.map(t => el('li', t)));
        if (!sending) btn.textContent = willWait() ? 'Join the waiting list' : c ? 'Hold my place' : 'List my shop';
    }
    async function loadTown(p) {
        town = { taken: [], full: false }; showPlan();
        if (!p || p.state !== 'Kerala') return;
        const n = ++asked, r = await get(p);
        if (n !== asked || !r.ok) return;                       // the sheet checks the place again anyway
        town = { taken: r.taken, full: r.used >= r.places, used: r.used, places: r.places }; showPlan();
    }
    const place = picker({ state: 'state', district: 'district', town: 'town', other: 'other', otherBox: 'otherBox', districtLabel: 'districtLabel', townLabel: 'townLabel', outside: 'outside' }, loadTown);
    if (saved.get()) place.set(saved.get());
    loadTown(where());

    function check() {
        const bill = num('bill'), off = num('off'), r = checkVoucher(bill, num('profit'), off), box = $('answer');
        const strong = el('strong'), p = el('p');
        $('vShop').textContent = val('shop') || 'Your shop';
        $('vOff').textContent = `${rs(off > 0 ? off : 100)} off`;
        $('vBill').textContent = `on a bill of ${rs(bill > 0 ? bill : 600)} or more`;
        $('useSafe').hidden = true; box.className = 'answer';
        if (!r) { p.textContent = 'Fill in the voucher and your profit to check it is safe.'; box.replaceChildren(p); return null; }
        box.classList.add(r.safe ? 'safe' : 'risky');
        strong.textContent = r.safe ? `Safe. You keep ${rs(r.left)}` : r.left > 0 ? `Too high. You keep only ${rs(r.left)}` : r.left === 0 ? 'Too high. You keep nothing' : `Too high. You lose ${rs(-r.left)}`;
        p.textContent = `Your profit on a ${rs(bill)} bill is ${rs(r.profit)}, and the voucher takes ${rs(off)}. ` + (r.safe ? '' : 'It should take half or less.');
        box.replaceChildren(strong, p);
        if (!r.safe && r.max >= 1) { $('useSafe').hidden = false; $('useSafe').textContent = `Change the discount to ${rs(r.max)}`; $('useSafe').dataset.max = r.max; }
        if (!checked) { checked = true; track('main_road_voucher_checked'); }
        return r;
    }
    $('useSafe').addEventListener('click', () => { $('off').value = $('useSafe').dataset.max; check(); $('off').focus(); });
    form.addEventListener('input', () => { check(); showPlan(); });
    form.addEventListener('change', showPlan);
    form.addEventListener('focusin', () => track('callback_started', { business: 'main-road' }), { once: true });
    check();

    function cleanMobile(v) {
        const n = String(v).replace(/\D/g, '').replace(/^(0091|91|0)(?=\d{10}$)/, '');
        return /^[6-9]\d{9}$/.test(n) && !/^(\d)\1{9}$/.test(n) ? n : '';
    }
    const whole = (id, max) => { const n = num(id); return Number.isInteger(n) && n >= 1 && n <= max; };

    function showDone(d) {
        $('enrolBox').hidden = true; $('done').hidden = false;
        const c = d.plan === 'circle';
        $('doneHead').textContent = d.waiting ? 'You are on the waiting list' : c ? 'Your place is held' : 'Your shop is added';
        $('doneText').textContent = d.waiting ? (d.state !== 'Kerala' ? `We're not in ${d.state} yet. Your details are saved.` : 'That place is taken for now. Your details are saved.') : c ? `The ${d.kind.toLowerCase()} place in ${d.town}'s coin circle is held for you.` : `${d.shop} will show in ${d.town} after a quick check.`;
        $('dShop').textContent = d.shop; $('dNo').textContent = d.number; $('dPlan').textContent = (c ? 'Coin circle, ' : 'Free listing, ') + d.town;
        const steps = d.waiting
            ? ['Joyal calls you when your town opens or the place frees up.', 'You pay nothing while you wait.']
            : c ? ['Joyal calls you to check the shop and answer your questions.', 'When enough shops in your town have joined, you get a start date, your staff link, your counter QR and a short demo for staff.', 'Your 30 free days begin on the start date, not today.', 'If too few shops join, Joyal tells you and it does not run.']
                : ['Joyal checks the shop is real, usually within a day or two.', 'You get your private staff link on WhatsApp. Use it to post offers and events.', 'Your shop then shows on your town\'s board.'];
        $('nextSteps').replaceChildren(...steps.map(t => el('li', t)));
        $('tellOwner').href = 'https://wa.me/?text=' + encodeURIComponent(`Shops in ${d.town} can list free on Main Road and post their offers. Ten places for a coin circle too: https://tools.joyalvincent.com/main-road/shops/`);
    }
    try { const d = JSON.parse(localStorage.getItem(SAVED)); if (d && d.number && d.town) showDone(d); } catch {}
    $('another').addEventListener('click', () => {
        try { localStorage.removeItem(SAVED); } catch {}
        form.reset(); check(); loadTown(where());
        $('done').hidden = true; $('enrolBox').hidden = false; $('enrol').scrollIntoView();
    });

    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (sending) return;
        const plan = picked('plan'), c = plan === 'circle', p = where(), mobile = cleanMobile(val('mobile')), safe = c ? check() : null, kind = picked('kind'), pay = picked('pay');
        const firstOf = name => form.querySelector(`[name=${name}]`);
        const tests = [
            [firstOf('plan'), !plan, 'Choose free listing or coin circle.'],
            [$('state').value === 'Kerala' ? ($('district').value ? ($('town').value ? $('other') : $('town')) : $('district')) : $('other'), !p, 'Choose your town.'],
            [$('area'), !val('area'), 'Enter the road or area.'],
            [firstOf('kind'), !kind, 'Choose what kind of shop it is.'],
            ...(c ? [
                [$('bill'), !whole('bill', 1000000), 'Enter the smallest bill as a whole number.'],
                [$('off'), !whole('off', 100000), 'Enter the discount as a whole number.'],
                [$('profit'), !safe, 'Enter your profit from every Rs 100, between 1 and 100.'],
                [$('off'), !!safe && !safe.safe, 'This voucher is too high for your profit. Lower the discount or ask for a bigger bill.'],
                [$('count'), !whole('count', 500), 'Enter how many vouchers a month, from 1 to 500.']] : []),
            [$('shop'), !val('shop'), 'Enter your shop name.'],
            [$('name'), !val('name'), 'Enter your name.'],
            [$('mobile'), !mobile, 'Enter a 10 digit Indian mobile number.'],
            ...(c ? [[firstOf('pay'), !pay, 'Choose Yes, Maybe or No for the monthly price.']] : []),
            [$('ok'), !$('ok').checked, 'Tick the box to agree.']
        ];
        form.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
        const bad = tests.find(t => t[1]);
        if (bad) { bad[0].setAttribute('aria-invalid', 'true'); bad[0].focus(); note.textContent = bad[2]; return; }

        const data = { form: 'town', plan, ...p, area: val('area'), kind, shop: val('shop'), about: val('about'), name: val('name'), mobile, consent: true, website: $('site').value,
            ...(c ? { off: num('off'), bill: num('bill'), count: num('count'), pay } : {}) };
        sending = true; btn.disabled = true; btn.textContent = 'Sending...'; note.textContent = '';
        try {
            const out = await send(data, 25000);
            if (out.ok && out.repeat) { note.textContent = 'This mobile number already has a shop on Main Road. To change something, message Joyal on WhatsApp: 89215 37818.'; return; }
            if (!out.ok || !out.number) throw new Error(out.error);
            const d = { number: out.number, waiting: out.waiting, plan, shop: data.shop, kind, town: p.town, state: p.state };
            try { localStorage.setItem(SAVED, JSON.stringify(d)); } catch {}
            saved.set(p); showDone(d);
            $('done').focus({ preventScroll: true }); $('enrol').scrollIntoView();
            track('callback_sent', { business: 'main-road', plan, pay, waiting: out.waiting });
        } catch {
            track('callback_failed', { business: 'main-road' });
            note.textContent = 'Your shop was not sent. ';
            const b = el('button', 'Send it on WhatsApp', 'link'); b.type = 'button';
            const msg = `Hi Joyal, please add my shop to Main Road (${c ? 'coin circle' : 'free listing'}).\nShop: ${data.shop}\nKind: ${kind}\nPlace: ${data.area}, ${label(p)}\nName: ${data.name}\nMobile: ${mobile}` + (c ? `\nVoucher: ${rs(data.off)} off ${rs(data.bill)} or more, ${data.count} a month\nWould continue at Rs 499: ${pay}` : '');
            b.addEventListener('click', () => window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener'));
            note.append(b);
        } finally {
            sending = false; btn.disabled = false; showPlan();
        }
    });
    showPlan();
})();
