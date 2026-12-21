(function () {
    const { $, el, rs, call, show, busy, time } = window.Circle, KEY = 'jv-main-road-shop-staff';
    let key = window.Circle.key(KEY), shop = null, pending = null;
    const SAY = {
        network: 'No answer. Look under Today before you try again. If the visit is there, it is saved.',
        code: 'This code is wrong, used or ended. Ask the customer for a new code.',
        today: 'This customer already earned coins here today.',
        'other shop': 'This voucher is for a different shop.',
        'same shop': 'This customer earned their last coins here, so they must visit another shop first.',
        coins: 'This customer does not have enough coins for a voucher.',
        finished: 'You have given all your vouchers for this month.',
        'own shop': 'The shop owner\'s own card can\'t be used here.',
        closed: 'Coins are not on in your town yet. You can still post offers below.',
        'other town': 'This card is from a different town. It works only in its own town.',
        week: 'You have sent 5 posts this week. Please wait a few days.',
        'no shop': 'This staff link has stopped working. Call Joyal: 89215 37818.',
        details: 'Check the code and the bill amount.',
        visit: 'This visit can\'t be undone. It may be undone already.',
        spent: 'The customer has already spent these coins. Call Joyal: 89215 37818.'
    };
    const say = r => r.error === 'small bill' ? `The bill must be ${rs(r.bill)} or more for this voucher.` : SAY[r.error] || 'Something went wrong. Please try again.';

    async function load() {
        if (!key) { $('troubleHead').textContent = 'Open your staff link'; $('troubleText').textContent = 'This page opens only from the link Joyal sent to your shop.'; $('retry').hidden = true; return show('trouble'); }
        const r = await call('staff', { key });
        if (!r.ok) {
            if (shop && r.error === 'network') return;
            $('troubleHead').textContent = 'Your shop didn\'t open'; $('troubleText').textContent = r.error === 'network' ? 'Check your internet and try again.' : say(r); $('retry').hidden = false;
            return show('trouble');
        }
        shop = r;
        $('shopName').textContent = r.name;
        $('noPosts').textContent = r.posts.length ? '' : 'No posts yet.';
        $('posts').replaceChildren(...r.posts.map(p => { const li = el('li'), box = el('div'); box.append(el('b', p.title), el('small', p.day + (p.time ? ', ' + p.time : ''))); li.append(box, el('b', p.status)); return li; }));
        $('coinPart').hidden = !r.circle;
        if (!r.circle) { $('shopVoucher').textContent = `Free listing in ${r.town}.`; $('shut').textContent = ''; return show('shop'); }
        $('shopVoucher').textContent = `Coin circle, ${r.town}. Your voucher: ${rs(r.off)} off a bill of ${rs(r.bill)} or more.`;
        $('shut').textContent = r.open ? '' : SAY.closed; $('confirm').disabled = !r.open;
        $('noToday').textContent = r.today.length ? '' : 'No visits yet today.';
        $('today').replaceChildren(...r.today.map(v => {
            const li = el('li'), box = el('div'), b = el('button', 'Undo', 'quiet'); b.type = 'button';
            b.setAttribute('aria-label', `Undo ${v.name}, ${rs(v.paid)}`);
            box.append(el('b', `${v.name}, ${rs(v.paid)}`), el('small', `${time(v.at)}. ${v.held ? 'Coins being checked' : v.earned + ' coins'}${v.off ? `, ${rs(v.off)} voucher` : ''}`));
            b.addEventListener('click', async () => {
                if (!confirm(`Undo ${v.name}'s bill of ${rs(v.paid)}? The customer loses these coins.`)) return;
                const u = await busy(b, 'Wait...', () => call('undo', { key, visit: v.no }));
                message(u.ok ? 'good' : 'fail', u.ok ? 'Undone' : 'Not undone', u.ok ? `${v.name}'s visit no longer counts.` : say(u)); load();
            });
            li.append(box, b); return li;
        }));
        const m = r.month, rows = [['New customers', m.fresh], ['Bills', m.bills], ['Customers paid', rs(m.paid)], ['Discount given', rs(m.off)], ['Vouchers left', `${r.left} of ${r.count}`]];
        $('figures').replaceChildren(...rows.map(([a, b]) => { const d = el('div'); d.append(el('dt', a), el('dd', b)); return d; }));
        show('shop');
    }
    function message(kind, head, text) {
        const box = $('result'); box.className = 'result ' + kind;
        const strong = el('strong', head); if (kind === 'fail') strong.className = 'bad';
        box.replaceChildren(strong, el('p', text)); box.scrollIntoView({ block: 'nearest' });
        return box;
    }
    const clear = () => { pending = null; $('result').replaceChildren(); $('result').className = ''; };
    async function send(btn, data, sure) {
        const r = await busy(btn, 'Checking...', () => call('confirm', { key, ...data, sure }));
        if (!r.ok) { pending = null; message('fail', 'Not saved', say(r)); if (r.error === 'network') load(); return; }
        if (r.ask) {
            const box = message('ask', `Take ${rs(r.pay)}`, `${r.name} has a ${rs(r.off)} voucher. Press the button after they pay.`), b = el('button', `${rs(r.pay)} received`, 'go');
            b.type = 'button'; pending = data; b.addEventListener('click', () => { if (pending === data) send(b, data, true); });
            box.append(b); box.focus({ preventScroll: true }); return;
        }
        pending = null; $('staffForm').reset();
        message('good', 'Saved', `${r.name} paid ${rs(r.paid)}${r.held ? '. The coins will be checked first, because many bills came in at once.' : ` and earned ${r.earned} coins.`}`);
        load();
    }
    $('staffForm').addEventListener('input', clear);
    $('staffForm').addEventListener('submit', e => {
        e.preventDefault();
        if ($('confirm').disabled) return;
        const code = $('code').value.replace(/\D/g, ''), typed = $('bill').value.replace(/[,\s]/g, ''), bill = /^\d+$/.test(typed) ? Number(typed) : 0;
        if (code.length !== 6) { $('code').focus(); return message('fail', 'Check the code', 'It has 6 digits.'); }
        if (!bill) { $('bill').focus(); return message('fail', 'Check the bill', 'Type whole rupees, like 450.'); }
        clear(); send($('confirm'), { code, bill }, false);
    });
    $('retry').addEventListener('click', () => { show('loading'); load(); });
    $('qrBtn').addEventListener('click', () => {
        const q = qrcode(0, 'M'); q.addData(`https://tools.joyalvincent.com/main-road/card/?${shop.no}`); q.make();
        $('qr').innerHTML = q.createSvgTag({ scalable: true, margin: 2 }); $('qrBox').showModal();
    });
    $('qrClose').addEventListener('click', () => $('qrBox').close());
    document.addEventListener('visibilitychange', () => { if (!document.hidden && shop && !pending) load(); });
    addEventListener('hashchange', () => { key = window.Circle.key(KEY); shop = null; show('loading'); load(); });
    const today = new Date(Date.now() + 198e5).toISOString().slice(0, 10);
    $('day').min = today; $('day').max = new Date(Date.now() + 198e5 + 30 * 864e5).toISOString().slice(0, 10); $('day').value = today;
    $('postForm').addEventListener('submit', async e => {
        e.preventDefault();
        if ($('postBtn').disabled) return;
        const title = $('title').value.trim(), day = $('day').value;
        if (title.length < 4) { $('title').focus(); $('postNote').textContent = 'Write what it is, in at least 4 letters.'; return; }
        if (!day || day < $('day').min || day > $('day').max) { $('day').focus(); $('postNote').textContent = 'Choose a day in the next 30 days.'; return; }
        const r = await busy($('postBtn'), 'Sending...', () => call('post', { key, title, day, details: $('details').value.trim(), time: $('time').value.trim() }));
        if (!r.ok) { $('postNote').textContent = say(r); return; }
        $('postForm').reset(); $('day').value = today; $('postNote').textContent = 'Sent. It goes live after a quick check.'; load();
    });
    load();
})();
