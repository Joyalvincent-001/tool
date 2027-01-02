/*
 * Smart QR landing page. A printed QR holds only:  /q/?code.place   e.g. /q/?k7m2.counter
 * The code has no shop name in it. Everything else lives in clients/<code>.json, so it can change after printing.
 * The sheet gets the readable "key" from that file, e.g. glammore.
 * Scans are counted without names, phone numbers, location or cookies.
 * A client file with "askContact": true first shows a name and number form. Customers can skip it.
 * Only what they choose to send is saved, in the Customers tab of the same sheet.
 * A button of type "offers" is locked until the customer fills in that form. It lists "offers" from the client file
 * ({"text", "detail", "until"}) and stays hidden when no offer is running.
 * A button of type "menu" shows the price list in menus/<code>.json inside this page, so there is no file to download.
 * With "locked": true it needs the same form first. One form opens everything on that phone.
 */
(function (root) {
    // Google Apps Script web app link for the "QR scans" sheet (see qr-scans/SETUP.md). Empty = no counting.
    const SCAN_URL = 'https://script.google.com/macros/s/AKfycbxFYUVYzEaC0ag77aJrnbpsmQ0mfGEbNvB4aLq7QaRk3Xu_dAWLVnfIM74Mpy5X8pIv/exec';

    const ICONS = {
        whatsapp: '<path d="M4 20l1.3-4A8 8 0 1 1 8.300 18.800z"/><path d="M9 9.500c.3 2.600 2.800 5 5.500 5.300l1-1.600-2-1-1 .9c-.9-.5-1.500-1.100-1.900-1.900l.9-1-1-2z"/>',
        review: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900 6.800 19.700l1-5.900L3.500 9.700l5.900-.8z"/>',
        call: '<path d="M6 3.500h3l1.500 4.500-2 1.500a12 12 0 0 0 6 6l1.500-2 4.500 1.500v3a2 2 0 0 1-2.200 2A17 17 0 0 1 4 5.700 2 2 0 0 1 6 3.500z"/>',
        map: '<path d="M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>',
        instagram: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.700"/><path d="M16.600 7.400h.01"/>',
        menu: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
        lock: '<rect x="5" y="10.500" width="14" height="10" rx="2"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/>',
        offers: '<path d="M12.500 3.500H20V11l-9 9-7.500-7.500z"/><path d="M16 8h.01"/>',
        link: '<path d="M7 17L17 7M9 7h8v8"/>'
    };

    function parse(search) {
        // Apps may add things after the code, so only the first part counts
        const raw = decodeURIComponentSafe(String(search).replace(/^\?/, '').split(/[&=]/)[0]).toLowerCase();
        const m = /^([a-z0-9-]{2,30})(?:\.([a-z0-9-]{1,40}))?$/.exec(raw);
        return m ? { client: m[1], place: m[2] || 'direct' } : null;
    }
    function decodeURIComponentSafe(s) { try { return decodeURIComponent(s); } catch { return ''; } }

    function target(b, c, place) {
        const digits = String(b.number || '').replace(/\D/g, '');
        const spot = c.places && c.places[place];
        switch (b.type) {
            case 'whatsapp': return `https://wa.me/${digits}?text=${encodeURIComponent(`Hi ${c.name}, ${spot && spot.message ? spot.message : `${spot ? `I scanned the QR from ${spot.label}. ` : ''}${b.message || ''}`}`.trim())}`;   // a place can have its own message, e.g. the offers QR
            case 'call': return 'tel:+' + digits;
            case 'review': return 'https://search.google.com/local/writereview?placeid=' + encodeURIComponent(c.placeId);
            case 'map': return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.name)}&query_place_id=${encodeURIComponent(c.placeId)}`;
            case 'instagram': return 'https://www.instagram.com/' + encodeURIComponent(b.user) + '/';
            case 'link': return /^(https:\/\/|\/(?!\/))/.test(b.url || '') ? b.url : '';
            default: return '';
        }
    }
    // An offer shows until the end of its last day in India
    function offerLive(o, now) { return !!(o && o.text && /^\d{4}-\d\d-\d\d$/.test(o.until || '') && now <= new Date(o.until + 'T23:59:59+05:30')); }

    function liveOffers(c, now) { return (c.offers || []).filter(o => offerLive(o, now)); }

    // Open or closed now, in India time. hours: {"open": "10:00", "close": "20:30", "off": [0]}  (0 = Sunday)
    function openNow(h, now) {
        if (!h) return null;
        const t = new Date(now.getTime() + 330 * 60000), time = t.toISOString().slice(11, 16);
        return !(h.off || []).includes(t.getUTCDay()) && time >= h.open && time < h.close;
    }
    // The smart part: which button leads. Nothing is ever hidden, so every customer can still do everything.
    //   1. The place decides first, e.g. a poster leads with directions.
    //   2. A phone that has scanned before gets the review button first, if the place allows it.
    //   3. When the shop is closed, calling never leads.
    function arrange(c, place, visit, now) {
        const p = (c.places && c.places[place]) || {}, open = openNow(c.hours, now);
        let lead = visit === 'again' && p.again ? p.again : p.first;
        if (open === false && (lead === 'call' || !lead)) lead = 'whatsapp';
        const i = lead ? c.buttons.findIndex(b => b.type === lead) : -1;
        const list = c.buttons.map(b => ({ ...b }));
        if (i > -1) { const [b] = list.splice(i, 1); list.forEach(x => { delete x.main; }); b.main = true; list.unshift(b); }
        if (open === false) list.filter(b => b.type === 'call').forEach(b => { b.note = 'Closed now'; });
        return list;
    }

    // Same rules as the sheet script: a name starts with a letter in any language
    function cleanName(s) { const n = String(s || '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim(); return /^\p{L}[\p{L}\p{M}\u200c\u200d .'-]{1,49}$/u.test(n) ? n : ''; }
    function cleanTown(s) { const n = String(s || '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim(); return /^\p{L}[\p{L}\p{M}\p{N}\u200c\u200d .,'()-]{1,59}$/u.test(n) ? n : ''; }
    // Indian mobiles with or without 0 / +91; other countries need the + and country code
    function cleanPhone(s) {
        const t = String(s || '').trim(), d = t.replace(/\D/g, '');
        if (/^\+(?!91)/.test(t.replace(/[\s()-]/g, ''))) return /^[1-9]\d{7,14}$/.test(d) ? d : '';
        const m = /^(?:0|91|0091)?([6-9]\d{9})$/.exec(d);
        return m ? '91' + m[1] : '';
    }

    if (typeof module !== 'undefined') { module.exports = { parse, target, offerLive, liveOffers, openNow, arrange, cleanName, cleanTown, cleanPhone }; return; }

    const page = document.getElementById('page'), code = parse(location.search);
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
    const log = root.scanLog = [];

    let visit = 'unknown';
    function remember() {   // a yes/no mark on the customer's own phone: has it scanned this shop's QR before?
        const key = 'jv-qr-' + code.client;
        try { visit = sessionStorage.getItem(key) || (localStorage.getItem(key) ? 'again' : 'first'); sessionStorage.setItem(key, visit); localStorage.setItem(key, '1'); } catch {}
    }
    const device = /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Computer';
    const counting = () => SCAN_URL && (!/^(localhost|127\.)/.test(location.hostname) || /&test$/.test(location.search));
    const savedKey = code && 'jv-qr-saved-' + code.client;
    let unlocked = false;   // opens for this visit even if saving fails
    function alreadySaved() { if (unlocked) return true; try { return !!localStorage.getItem(savedKey); } catch { return false; } }
    // Sends the form in the background. Only a real "ok" from the sheet stops the page asking next time.
    async function saveContact(c, name, phone, town, offers) {
        const row = { kind: 'contact', client: c.key, place: code.place, name, phone, town, offers, device };
        log.push(row);
        if (!counting()) return;
        try {
            const r = await fetch(SCAN_URL, { method: 'POST', body: JSON.stringify(row), headers: { 'Content-Type': 'text/plain' }, keepalive: true });
            if ((await r.text()) === 'ok') localStorage.setItem(savedKey, '1');
        } catch {}
    }
    function count(c, action) {
        const row = { client: c.key, place: code.place, action, visit, device };
        log.push(row);
        // On your own computer nothing is counted, unless the address ends with &test
        if (!counting()) return;
        try { navigator.sendBeacon(SCAN_URL, new Blob([JSON.stringify(row)], { type: 'text/plain' })); } catch {}   // counting must never block the customer
    }

    function message(title, text, retry) {
        document.title = title;
        const box = el('p', 'wait');
        box.append(el('strong', '', title), text, el('br'));
        if (retry) { const b = el('button', '', 'Try again'); b.onclick = () => location.reload(); box.append(b); }
        else { const a = el('a', '', 'Go to joyalvincent.com'); a.href = 'https://www.joyalvincent.com/'; box.append(a); }
        page.replaceChildren(box);
    }

    function dress(c) {   // title, colours and the top of the page
        document.title = c.name;
        document.documentElement.style.setProperty('--brand', /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#333333');
        const dora = c.theme === 'dora';
        if (dora) {
            document.documentElement.classList.add('dora');
            document.querySelector('meta[name="theme-color"]').content = c.color;
        }
        const top = el('header', 'top');
        if (c.logo) { const i = el('img', c.logoOnWhite ? 'on-white' : ''); i.src = 'logos/' + c.logo; i.alt = ''; top.append(i); }
        top.append(el('h1', '', c.name), el('p', 'town', c.town));
        return top;
    }

    function askContact(c, next, lock) {   // lock: {title, go} when the form opens a locked button
        const form = el('form', 'ask'), error = el('p', 'error');
        form.noValidate = true; error.setAttribute('role', 'alert');
        const field = (label, attrs) => { const l = el('label', '', label), i = el('input'); Object.assign(i, attrs); l.append(i); form.append(l); return i; };
        const name = field('Your name', { name: 'name', autocomplete: 'name', maxLength: 50 });
        const phone = field('Mobile number', { name: 'tel', type: 'tel', inputMode: 'tel', autocomplete: 'tel', maxLength: 20 });
        const town = field('Your place (town or area)', { name: 'town', autocomplete: 'address-level2', maxLength: 60 });
        const tick = el('label', 'tick'), offers = el('input'); offers.type = 'checkbox';
        tick.append(offers, el('span', '', 'Send me salon offers on WhatsApp'));
        const go = el('button', 'btn main', lock ? lock.go : 'Continue'), skip = el('button', 'skip', lock ? 'Back' : 'Continue without sharing');
        go.type = 'submit'; skip.type = 'button';
        form.append(tick, error, go, skip, el('p', 'why', `${c.name} saves your name, number and place to contact you about your visit and to plan its services. Joyal Vincent runs this page for the salon and can see them. To have them deleted, message the salon on WhatsApp.`));
        const fail = (input, text) => { error.textContent = text; input.setAttribute('aria-invalid', 'true'); input.focus(); };
        form.addEventListener('submit', e => {
            e.preventDefault();
            name.removeAttribute('aria-invalid'); phone.removeAttribute('aria-invalid'); town.removeAttribute('aria-invalid');
            const n = cleanName(name.value), p = cleanPhone(phone.value), w = cleanTown(town.value);
            if (!n) return fail(name, 'Please type your name, using letters only.');
            if (!p) return fail(phone, 'Please check the number. It should have 10 digits.');
            if (!w) return fail(town, 'Please type your town or area.');
            unlocked = true;
            saveContact(c, n, p, w, offers.checked);
            next();
        });
        skip.addEventListener('click', () => { count(c, 'Skipped form'); if (lock) history.back(); else next(); });
        const foot = el('footer'); foot.append(el('p', '', 'We also count scans and taps.'));
        page.replaceChildren(dress(c), el('p', 'welcome', lock ? lock.title : 'Welcome'), form, foot);
        scrollTo(0, 0);
    }

    // The offers screen. The phone's own Back button returns to the salon page.
    function openOffers(c) {
        count(c, 'Offers');
        history.pushState({ offers: true }, '');
        if (alreadySaved()) showOffers(c); else askContact(c, () => { count(c, 'Unlocked offers'); showOffers(c); }, { title: 'Unlock our offers', go: 'Unlock offers' });
    }
    // The price list. It is never a file, and saving, copying and printing are off. Nothing on the web can stop screenshots.
    function openMenu(c, b) {
        count(c, b.label);
        history.pushState({ menu: true }, '');
        if (!b.locked || alreadySaved()) showMenu(c, b); else askContact(c, () => { count(c, 'Unlocked prices'); showMenu(c, b); }, { title: b.label, go: 'See prices' });
    }
    async function showMenu(c, b) {
        const box = el('div', 'list menu'), wait = el('p', '', 'Opening...');
        box.append(wait);
        ['contextmenu', 'copy', 'dragstart'].forEach(x => box.addEventListener(x, e => e.preventDefault()));
        page.replaceChildren(dress(c), el('p', 'welcome', b.label), box);
        scrollTo(0, 0);
        const back = el('button', 'skip', 'Back'); back.type = 'button'; back.onclick = () => history.back();
        try {
            const r = await fetch('menus/' + code.client + '.json', { cache: 'no-cache' });
            if (!r.ok) throw new Error(r.status);
            const m = await r.json();
            box.replaceChildren(...m.groups.map((g, i) => {
                const d = el('details'); d.open = i === 0; d.append(el('summary', '', g.title));
                for (const s of g.sections) {
                    const t = el('dl'); d.append(el('h3', '', s.title), t);
                    for (const [name, price] of s.items) { const row = el('div'); row.append(el('dt', '', name), el('dd', '', price)); t.append(row); }
                }
                return d;
            }), el('p', 'menu-note', m.note), back);
        } catch {
            const again = el('button', 'skip', 'Try again'); again.type = 'button'; again.onclick = () => showMenu(c, b);
            box.replaceChildren(el('p', '', 'The price list did not open. Check your internet.'), again, back);
        }
    }
    function showOffers(c) {
        const list = el('div', 'list'), wa = c.buttons.find(b => b.type === 'whatsapp');
        for (const o of liveOffers(c, new Date())) {
            const box = el('div', 'deal');
            box.append(el('strong', '', o.text));
            if (o.detail) box.append(el('span', '', o.detail));
            box.append(el('small', '', 'Until ' + new Date(o.until + 'T12:00:00+05:30').toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })));
            if (wa) {
                const a = el('a', '', 'Book this offer');
                a.href = `https://wa.me/${wa.number.replace(/\D/g, '')}?text=${encodeURIComponent(`Hi ${c.name}, I would like to book this offer: ${o.text}`)}`;
                a.addEventListener('click', () => count(c, 'Booked an offer'));
                box.append(a);
            }
            list.append(box);
        }
        const back = el('button', 'skip', 'Back'); back.type = 'button'; back.onclick = () => history.back();
        list.append(back);
        page.replaceChildren(dress(c), el('p', 'welcome', 'Our offers'), list);
        scrollTo(0, 0);
    }

    function draw(c) {
        const top = dress(c), dora = c.theme === 'dora';
        const list = el('div', 'list');
        for (const b of arrange(c, code.place, visit, new Date())) {
            if (b.type === 'heading') { list.append(el('h2', '', b.label)); continue; }
            if (b.type === 'offers') {
                if (!liveOffers(c, new Date()).length) continue;
                const open = alreadySaved(), x = el('button', 'btn'), t = el('span', '', b.label);
                x.type = 'button';
                x.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[open ? 'offers' : 'lock']}</svg>`;
                if (!open) t.append(el('small', '', 'Tap to unlock'));
                x.append(t); x.addEventListener('click', () => openOffers(c)); list.append(x);
                continue;
            }
            if (b.type === 'menu') {
                const locked = b.locked && !alreadySaved(), x = el('button', 'btn'), t = el('span', '', b.label);
                x.type = 'button';
                x.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[locked ? 'lock' : 'menu']}</svg>`;
                if (locked) t.append(el('small', '', 'Tap to unlock'));
                x.append(t); x.addEventListener('click', () => openMenu(c, b)); list.append(x);
                continue;
            }
            const href = target(b, c, code.place);
            if (!href) continue;
            const a = el('a', b.main ? 'btn main' : 'btn');
            a.href = href;
            a.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[dora && b.type === 'link' ? 'menu' : b.type]}</svg>`;
            const t = el('span', '', b.label);
            if (b.note) t.append(el('small', '', b.note));
            a.append(t);
            a.addEventListener('click', () => count(c, b.label));
            list.append(a);
        }
        page.replaceChildren(top, el('p', 'welcome', visit === 'again' && !c.maker && !dora ? 'Welcome back. ' + c.welcome : c.welcome));
        if (offerLive(c.offer, new Date())) {
            const o = el('div', 'offer', c.offer.text);
            o.append(el('small', '', 'Show this screen. Valid until ' + new Date(c.offer.until + 'T12:00:00+05:30').toLocaleDateString('en-IN', { day: 'numeric', month: 'long' }) + '.'));
            page.append(o);
        }
        page.append(list);
        const foot = el('footer');
        foot.append(el('p', '', c.askContact || c.buttons.some(b => b.locked) || liveOffers(c, new Date()).length ? 'We count scans and taps. Your details are saved only if you sent them.' : 'We count scans and taps. Your name and number are not collected.'));
        if (!c.maker) {
            const p = el('p', '', 'Smart QR by '), a = el('a', '', 'Joyal Vincent');
            a.href = '?h4t8.from-' + c.key;
            a.addEventListener('click', () => count(c, 'Smart QR by Joyal'));
            p.append(a); foot.append(p);
        }
        page.append(foot);
    }

    async function start() {
        if (!code) return message('This QR is not complete', 'Please scan it again.');
        let c;
        try {
            const r = await fetch('clients/' + code.client + '.json', { cache: 'no-cache' });
            if (r.status === 404) return message('This QR is not active', 'Please ask the shop for help.');
            if (!r.ok) throw new Error(r.status);
            c = await r.json();
        } catch { return message('Could not open the page', 'Check your internet and try again.', true); }
        remember();
        count(c, 'Scan');
        // Some places skip the page, e.g. a QR on the bill goes straight to the review box
        const open = c.places[code.place] && c.places[code.place].open, b = open && c.buttons.find(x => x.type === open);
        const next = () => { if (b) location.replace(target(b, c, code.place)); else { draw(c); scrollTo(0, 0); } };
        addEventListener('popstate', () => draw(c));
        if (c.askContact && !alreadySaved()) askContact(c, next); else next();
    }
    start();
})(this);
