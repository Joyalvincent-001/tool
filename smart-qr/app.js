(function () {
    // The address printed inside smart QRs. It must never change once stands are printed.
    const HOME = 'https://tools.joyalvincent.com';
    const $ = id => document.getElementById(id), form = $('form'), canvas = $('stand'), ctx = canvas.getContext('2d');
    const { KINDS, FIELDS } = QRContent;
    const touched = new Set();
    let kind = 'review', smart = null, code = '', ready = true;
    qrcode.stringToBytes = s => Array.from(new TextEncoder().encode(s));   // so every language works

    // Draws the list of uses, then only the details the chosen one needs. Typed details are kept when switching.
    const typed = Object.fromEntries(Object.entries(FIELDS).map(([k, f]) => [k, f.value || '']));
    const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
    function drawKinds() {
        const groups = {};
        for (const [key, k] of Object.entries(KINDS)) {
            groups[k[0]] ||= el('div', { className: 'kinds' });
            groups[k[0]].append(el('label', {}, el('input', { type: 'radio', name: 'kind', value: key, checked: key === kind }), el('span', { textContent: k[1] })));
        }
        for (const [name, box] of Object.entries(groups)) $('kinds').append(el('p', { className: 'group', textContent: name }), box);
    }
    function drawFields() {
        const help = KINDS[kind][5];
        $('fields').replaceChildren(...KINDS[kind][2].flatMap(id => {
            const f = FIELDS[id], input = el('input', { id, type: f.type || 'text', placeholder: f.placeholder || '', value: typed[id] });
            if (f.max) input.maxLength = f.max;
            if (f.type === 'number') { input.min = 1; input.step = 'any'; }
            return [el('label', { htmlFor: id, textContent: f.label }), input, ...(f.hint ? [el('small', { textContent: f.hint })] : [])];
        }), ...(help ? [el('small', { className: 'help', textContent: help })] : []));
    }

    function matrix(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q; }
    function drawQr(c, text, x, y, size) {
        const q = matrix(text), n = q.getModuleCount(), cell = Math.floor(size / (n + 8)), off = Math.floor((size - cell * n) / 2);
        c.fillStyle = '#fff'; c.fillRect(x, y, size, size);
        c.fillStyle = '#000';
        for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) c.fillRect(x + off + k * cell, y + off + r * cell, cell, cell);
    }
    // Shrinks and wraps text until it fits. Returns the height used.
    function words(text, y, size, weight, family, width, maxLines, color) {
        let lines;
        for (; size > 24; size -= 4) {
            ctx.font = `${weight} ${size}px ${family}`;
            lines = [''];
            for (const w of text.trim().split(/\s+/)) {
                const next = (lines.at(-1) + ' ' + w).trim();
                if (ctx.measureText(next).width <= width || !lines.at(-1)) lines[lines.length - 1] = next; else lines.push(w);
            }
            if (lines.length <= maxLines && lines.every(l => ctx.measureText(l).width <= width)) break;
        }
        ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        lines.forEach((l, i) => ctx.fillText(l, 620, y + i * size * 1.14));
        return lines.length * size * 1.14;
    }
    function ink(hex) {   // black or white text, whichever is easier to read on the chosen colour
        const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
        return .2126 * r + .7152 * g + .0722 * b > .179 ? '#111111' : '#ffffff';
    }
    function draw() {
        const color = $('color').value, on = ink(color);
        ctx.fillStyle = color; ctx.fillRect(0, 0, 1240, 1748);
        // The brand using the QR comes first, at the top
        let y = 96;
        y += words($('shop').value || 'Your brand name', y, 92, 700, '"Space Grotesk", sans-serif', 1080, 2, on) + 34;
        y += words($('head').value || ' ', y, 72, 700, '"Space Grotesk", sans-serif', 1060, 2, on) + 14;
        words($('sub').value || ' ', y, 44, 600, '"Plus Jakarta Sans", sans-serif', 1040, 1, on);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(140, 610, 960, 960, 48); ctx.fill();
        if (code) drawQr(ctx, code, 170, 640, 900);
        else words('Your QR code will show here', 1040, 46, 600, '"Plus Jakarta Sans", sans-serif', 620, 2, '#67635c');
        ctx.globalAlpha = .8; words('joyalvincent.com', 1650, 28, 600, '"Plus Jakarta Sans", sans-serif', 600, 1, on); ctx.globalAlpha = 1;
    }
    function setWords() {
        let set = smart ? ['Scan here', 'Book, ask a question or review us'] : KINDS[kind].slice(3, 5);
        if (smart) { const p = smart.places[$('place').value]; if (p.open === 'review') set = KINDS.review.slice(3, 5); else if (p.open === 'whatsapp') set = ['Scan for our offers', 'Opens WhatsApp. Just tap Send.']; else if (smart.maker) set = ['Scan here', 'Free tools and help for your business']; }
        if (!touched.has('head')) $('head').value = set[0];
        if (!touched.has('sub')) $('sub').value = set[1];
    }
    function update() {
        $('smartBox').hidden = !smart; $('fields').hidden = !!smart;
        let out;
        if (smart) {
            const tail = `/q/?${smart.id}.${$('place').value}`;
            out = { text: HOME + tail };
            $('smartLink').textContent = out.text;
        } else out = QRContent.build(kind, typed);
        code = out.text || '';
        try { if (code) matrix(code); } catch { code = ''; out.error = 'This text is too long for a QR code.'; }
        const started = !!smart || KINDS[kind][2].some(id => typed[id] !== (FIELDS[id].value || ''));
        $('note').textContent = out.error ? (started ? out.error : '') : ready ? '' : 'Do not print yet. tools.joyalvincent.com is not connected, so this code will not open.';
        ['dlStand', 'dlPng', 'dlSvg'].forEach(id => { $(id).disabled = !code; });
        draw();
    }
    function save(blob, ext) {
        const a = document.createElement('a'), name = (smart ? `${smart.key}-${$('place').value}` : $('shop').value || kind).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'qr';
        a.href = URL.createObjectURL(blob); a.download = `${name}-${ext}`; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        $('next').hidden = !!smart;      // after the download, show what to do next
    }
    $('dlStand').onclick = () => canvas.toBlob(b => save(b, 'stand.png'));
    $('dlPng').onclick = () => { const c = document.createElement('canvas'); c.width = c.height = 1200; drawQr(c.getContext('2d'), code, 0, 0, 1200); c.toBlob(b => save(b, 'qr.png')); };
    $('dlSvg').onclick = () => {
        const q = matrix(code), n = q.getModuleCount();
        let d = '';
        for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) d += `M${k + 4} ${r + 4}h1v1h-1z`;
        save(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"/><path d="${d}"/></svg>`], { type: 'image/svg+xml' }), 'qr.svg');
    };
    form.addEventListener('submit', e => e.preventDefault());
    form.addEventListener('input', e => {
        if (e.target.id === 'head' || e.target.id === 'sub') touched.add(e.target.id);
        if (e.target.id in typed) typed[e.target.id] = e.target.value;
        if (e.target.name === 'kind') { kind = e.target.value; drawFields(); }
        if (e.target.name === 'kind' || e.target.id === 'place') setWords();
        update();
    });

    // Client stands: open this page with ?client=<code>, e.g. k7m2
    async function loadSmart(id) {
        if (!/^[a-z0-9-]{2,30}$/.test(id)) return;
        try {
            const r = await fetch(`../q/clients/${id}.json`, { cache: 'no-cache' });
            if (!r.ok) throw 0;
            smart = { ...(await r.json()), id };
        } catch { $('note').textContent = 'No client page found for "' + id + '".'; return; }
        for (const [key, p] of Object.entries(smart.places)) $('place').add(new Option(p.label.replace(/^(the|a|your) /, '').replace(/^./, c => c.toUpperCase()) + (p.open === 'review' ? ' (straight to Google review)' : p.open === 'whatsapp' ? ' (straight to WhatsApp)' : ''), key));
        $('kinds').hidden = $('offer').hidden = true;
        $('shop').value = smart.name; $('color').value = smart.color;
        document.querySelector('h1').textContent = 'Print your QR stand';
        // Check that the printed address really opens
        ready = await new Promise(done => { const i = new Image(); i.onload = () => done(true); i.onerror = () => done(false); i.src = HOME + '/q/ping.svg?' + Date.now(); setTimeout(() => done(false), 6000); });
    }
    (async () => {
        const id = new URLSearchParams(location.search).get('client');
        drawKinds(); drawFields(); setWords();
        if (!id) update();
        await Promise.all([id && loadSmart(id), document.fonts.load('700 20px "Space Grotesk"'), document.fonts.load('600 20px "Plus Jakarta Sans"'), document.fonts.load('800 20px "Plus Jakarta Sans"')].filter(Boolean)).catch(() => {});
        const missing = id && !smart;
        setWords(); update();
        if (missing) $('note').textContent = `No client page found for "${id}".`;
    })();
})();
