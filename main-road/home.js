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
        if (!tried) { tried = true; track('main_road_coin_demo'); }
        if (state.used) track('main_road_coin_voucher');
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

    /* ---------- The phone shows today's real posts for the visitor's town, or examples ---------- */
    const { get, el } = window.Circle, { saved, label } = window.Places;
    const EXAMPLES = [['4:00 PM', 'Evening chai and snack combo', 'A tea shop'], ['5:30 PM', 'Christmas cakes are in', 'A bakery'], ['6:00 PM', 'New school shoes, 10% off', 'A footwear shop'], ['Sun', 'Free eye check camp', 'An optician']];
    function fill(rows) { $('phoneList').replaceChildren(...rows.slice(0, 4).map(([t, a, b]) => { const li = el('li'), sp = el('span', a); sp.append(el('small', b)); li.append(el('b', t), sp); return li; })); }
    fill(EXAMPLES);
    const place = saved.get(), today = new Date(Date.now() + 198e5).toISOString().slice(0, 10);
    const short = p => p.day === today ? (p.time || 'Today') : new Date(p.day + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });
    if (place) get(place).then(r => {
        if (!r.ok || !r.posts.length) return;
        $('phoneWhere').textContent = label(place); fill(r.posts.map(p => [short(p), p.title, p.shop]));
    });
    get().then(r => {
        if (!r.ok || !r.towns || !r.towns.length) return;
        $('townList').replaceChildren(...r.towns.map(t => {
            const a = el('a', t.town + ' '); a.href = 'town/?' + new URLSearchParams({ state: t.state, district: t.district, town: t.town });
            a.append(el('small', `${t.shops} shop${t.shops === 1 ? '' : 's'}${t.open ? ', coins on' : ''}`)); return a;
        }));
        $('liveTowns').hidden = false;
    });
})();
