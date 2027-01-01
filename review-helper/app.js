(function () {
    const H = window.ReviewHelper, $ = id => document.getElementById(id);
    const KEY = 'jv-review-helper-v1';
    const track = (name, details) => { try { window.track && window.track(name, details); } catch {} };
    const once = {};
    const trackOnce = name => { if (!once[name]) { once[name] = 1; track(name); } };
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const plural = (n, word) => `${n.toLocaleString('en-IN')} ${word}${n === 1 ? '' : 's'}`;

    // ---------- 1. rating ----------
    const number = id => { const s = $(id).value.trim().replace(/,/g, ''); return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN; };
    const rOut = $('rOut');
    function rating() {
        const now = Math.round(number('rNow') * 10) / 10, count = number('rCount'), goal = Math.round(number('rGoal') * 10) / 10, month = number('rMonth');
        const bad = { rNow: !(now >= 1 && now <= 5), rCount: !(Number.isInteger(count) && count >= 1), rGoal: !(goal >= 1 && goal <= 5), rMonth: $('rMonth').value.trim() !== '' && !(month >= 0) };
        for (const id in bad) $(id).setAttribute('aria-invalid', bad[id]);
        $('rError').textContent = bad.rNow ? 'Type your rating as a number from 1 to 5, like 3.9.' : bad.rCount ? 'Type how many reviews you have, like 50.' : bad.rGoal ? 'Type the rating you want, from 1 to 5.' : bad.rMonth ? 'Type how many new reviews you get in a month, or leave it empty.' : '';
        // Optional star counts give the exact average
        const low = ['s4', 's3', 's2', 's1'].map(id => $(id).value.trim() === '' ? 0 : number(id));
        const exact = ['s4', 's3', 's2', 's1'].some(id => $(id).value.trim() !== '');
        if (!$('rError').textContent && exact) {
            if (low.some(x => !Number.isInteger(x))) $('rError').textContent = 'Type full numbers in the star boxes, like 3.';
            else if (low.reduce((a, b) => a + b, 0) > count) $('rError').textContent = 'The lower reviews add up to more than your number of reviews.';
        }
        rOut.replaceChildren();
        if ($('rError').textContent) return;
        const real = exact ? H.exactRating(count, low) : now, five = goal === 5;
        const box = el('div', 'verdict');
        const n = exact ? H.neededExact(count, low, goal) : five ? H.neededForFive(now, count).about : H.needed(now, count, goal);
        if (n === 0) {
            box.classList.add('good');
            box.append(el('h3', '', `You are already at ${five ? '5.0' : real.toFixed(exact ? 2 : 1)}.`), el('p', '', 'Type a higher rating to see how many reviews it takes.'));
            rOut.append(box);
            return;
        }
        box.append(el('p', '', exact ? 'You need' : five ? 'You need about' : 'You need'), el('p', 'big', n.toLocaleString('en-IN')), el('p', '', `new 5-star review${n === 1 ? '' : 's'} ${five ? 'to show 5.0 on Google' : `to go from ${exact ? real.toFixed(2) : now.toFixed(1)} to ${goal.toFixed(1)}`}.`));
        const list = el('ul', 'facts');
        const row = (bold, rest) => { const li = el('li'); li.append(el('b', '', bold), ' ' + rest); list.append(li); };
        if (exact && Math.abs(real - now) > 0.051) row('Please check the numbers.', `These star counts give ${real.toFixed(2)}, but you typed ${now.toFixed(1)}.`);
        if (five) {
            if (!exact) { const r5 = H.neededForFive(now, count); row(`It can be from ${r5.least.toLocaleString('en-IN')} to ${r5.most.toLocaleString('en-IN')}.`, `Google shows ${now.toFixed(1)} for a range of averages. Add your star counts for the exact number.`); }
            row('Why 5.0 is possible on screen.', 'Google shows one decimal, so an average of 4.95 should show as 5.0. Google does not publish this rule.');
        }
        const mixed = H.needed(exact ? Math.floor(real * 10) / 10 : now, count, goal, 4.6);
        if (n >= 10) row('Not every review will be 5 stars.', mixed === null ? `If 1 in 10 new reviews is a 1-star, you will not reach ${goal.toFixed(1)}. Fix the common complaint first.` : `If 1 in 10 new reviews is a 1-star, you need about ${mixed.toLocaleString('en-IN')}.`);
        if (month > 0) {
            const months = Math.ceil(n / month);
            row(months > 24 ? 'That is more than 2 years.' : `That is about ${plural(months, 'month')}.`, `At ${plural(month, 'new review')} a month, if all are 5 stars.${months > 6 ? ' Asking every customer makes it faster.' : ''}`);
        }
        const step = Math.round(now * 10 + 1) / 10;
        if (month > 0 && n / month > 24 && step < goal) row(`Aim for ${step.toFixed(1)} first.`, `That takes ${plural(H.needed(now, count, step), 'new 5-star review')}.`);
        const drop = H.show(H.after(real, count, [1]));
        if (five) row('One new 1-star review', 'would add about 79 more to this number. Good service and honest reviews matter more than a perfect 5.0.');
        else if (drop === real.toFixed(2)) row('One new 1-star review', 'hardly changes your rating now, because you already have many reviews.');
        else row('One new 1-star review', `would move you from ${real.toFixed(2)} to ${drop}.`);
        rOut.append(box, list, nextStep(now, count, goal));
    }
    // What to do with the number. The rating goes into WhatsApp only when the button is tapped, never into a page link.
    function nextStep(now, count, goal) {
        const d = el('div', 'next'), a = el('a', 'primary-cta-btn', 'See how they did it'), b = el('button', 'plain-btn', 'Ask Joyal about my rating');
        a.href = 'https://www.joyalvincent.com/case-study-varnika-silks';
        a.addEventListener('click', () => track('tool_to_website'));
        b.type = 'button';
        b.addEventListener('click', () => { track('whatsapp_click'); window.open('https://wa.me/918921537818?text=' + encodeURIComponent(`Hi Joyal, my Google rating is ${now.toFixed(1)} with ${count} reviews. I want ${goal.toFixed(1)}. Can you look at my profile?`), '_blank', 'noopener'); });
        d.append(el('h3', '', 'A real shop raised its rating'), el('p', '', 'Varnika Silks in Ettumanoor went from 3.7 to 4.2 stars. They replied to customers and asked for honest reviews.'), a, b);
        return d;
    }
    $('ratingForm').addEventListener('input', () => { rating(); trackOnce('review_rating_used'); });

    // ---------- 2. reply ----------
    let kind = 'staff', replyNo = 0;
    const kinds = $('kinds');
    H.REPLIES.forEach(r => {
        const b = el('button', 'pill-btn', r.label);
        b.type = 'button'; b.dataset.id = r.id;
        kinds.append(b);
    });
    function reply() {
        [...kinds.children].forEach(b => { const on = b.dataset.id === kind; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
        $('replyText').value = H.reply(kind, replyNo, { name: $('pName').value, item: $('pItem').value, shop: $('shop1').value, from: $('pFrom').value, phone: $('pPhone').value });
        const r = H.REPLIES.find(x => x.id === kind), tip = $('replyTip');
        tip.textContent = r.tip;
        if (r.report) { const a = el('a', '', 'How to report a review'); a.href = 'https://support.google.com/business/answer/4596773'; a.target = '_blank'; a.rel = 'noopener'; tip.append(' ', a); }
        $('replyNote').textContent = '';
    }
    kinds.addEventListener('click', e => { const id = e.target.dataset.id; if (id) { kind = id; replyNo = 0; reply(); track('review_reply_kind', { kind: id }); } });
    $('replyForm').addEventListener('input', reply);
    $('replyNext').addEventListener('click', () => { replyNo++; reply(); });

    // ---------- 3. ask ----------
    let askNo = 0;
    function ask() {
        $('askText').value = H.ask(askNo, { name: $('aName').value, shop: $('shop2').value, link: $('aLink').value });
        $('aError').textContent = H.linkProblem($('aLink').value);
        $('aLink').setAttribute('aria-invalid', !!$('aError').textContent);
        $('askNote').textContent = '';
    }
    $('askForm').addEventListener('input', ask);
    $('askNext').addEventListener('click', () => { askNo++; ask(); });
    // Stop a half-filled message from going to a customer
    function askReady() {
        const t = $('askText').value;
        const missing = t.includes('[your shop name]') ? ['shop2', 'Add your shop name first.'] : t.includes('[your Google review link]') ? ['aLink', 'Add your Google review link first.'] : $('aError').textContent ? ['aLink', $('aError').textContent] : null;
        if (!missing) return true;
        $('askNote').textContent = missing[1];
        $(missing[0]).focus();
        return false;
    }
    $('askSend').addEventListener('click', () => {
        if (!askReady()) return;
        track('review_ask_whatsapp');
        // Built on tap, so no name is ever sitting in a link that visit counting could read
        window.open('https://wa.me/?text=' + encodeURIComponent($('askText').value), '_blank', 'noopener');
    });

    // ---------- shared ----------
    async function copy(area, note, event) {
        let ok = true;
        try { await navigator.clipboard.writeText(area.value); } catch { area.focus(); area.select(); try { ok = document.execCommand('copy'); } catch { ok = false; } }
        note.textContent = ok ? 'Copied. Now paste it.' : 'Press and hold the text to copy it.';
        track(event);
    }
    $('replyCopy').addEventListener('click', () => copy($('replyText'), $('replyNote'), 'review_reply_copied'));
    $('askCopy').addEventListener('click', () => { if (askReady()) copy($('askText'), $('askNote'), 'review_ask_copied'); });
    document.querySelectorAll('[data-wa]').forEach(a => a.addEventListener('click', () => track('whatsapp_click')));

    const SAVED = { shop: 'shop1', from: 'pFrom', phone: 'pPhone', link: 'aLink' };
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(SAVED).map(([k, id]) => [k, $(id).value])))); } catch {} };
    // The shop name is asked twice but typed once
    document.querySelectorAll('[data-shop]').forEach(i => i.addEventListener('input', () => { document.querySelectorAll('[data-shop]').forEach(o => { if (o !== i) o.value = i.value; }); reply(); ask(); }));
    for (const id of ['shop1', 'shop2', 'pFrom', 'pPhone', 'aLink']) $(id).addEventListener('input', save);
    try { const s = JSON.parse(localStorage.getItem(KEY)) || {}; for (const k in SAVED) if (typeof s[k] === 'string') $(SAVED[k]).value = s[k]; $('shop2').value = $('shop1').value; } catch {}
    $('clearBtn').addEventListener('click', () => {
        for (const id of ['shop1', 'shop2', 'pFrom', 'pPhone', 'pName', 'pItem', 'aLink', 'aName']) $(id).value = '';
        try { localStorage.removeItem(KEY); } catch {}
        reply(); ask();
    });
    document.querySelectorAll('form').forEach(f => f.addEventListener('submit', e => e.preventDefault()));
    // Numbers sent from the free SEO checker: /review-helper/?now=3.9&count=50&goal=4.2
    const sent = new URLSearchParams(location.search);
    for (const [key, id] of [['now', 'rNow'], ['count', 'rCount'], ['goal', 'rGoal']]) if (/^\d{1,7}(\.\d)?$/.test(sent.get(key) || '')) $(id).value = sent.get(key);
    rating(); reply(); ask();
})();
