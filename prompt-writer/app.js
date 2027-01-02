(function () {
    const { JOBS, EXTRAS, HEALTH, isHealth, parse, build } = window.Prompts;
    const $ = id => document.getElementById(id), KEY = 'jv-prompt-writer-v1';
    const SHARED = ['shop', 'type', 'place', 'who', 'lang', 'phone', 'tone', 'avoid'];   // typed once, used on every sheet
    const state = { job: 'reel', shared: {}, own: {}, extras: {} };
    let more = false;
    try { Object.assign(state, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {}
    const fromLink = location.hash.slice(1);
    if (JOBS[fromLink]) state.job = fromLink;
    if (!JOBS[state.job]) state.job = 'reel';

    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
    const values = () => ({ ...state.own[state.job], ...state.shared });
    const extras = () => state.extras[state.job] || (state.extras[state.job] = []);
    function set(key, value) {
        if (SHARED.includes(key)) state.shared[key] = value;
        else (state.own[state.job] || (state.own[state.job] = {}))[key] = value;
        save();
    }
    const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

    function blank(p, value) {
        const b = el('span', { className: 'blank', textContent: value || '' });
        b.dataset.key = p.key; b.dataset.hint = p.hint;
        if (p.many) b.dataset.many = '1';
        b.contentEditable = 'plaintext-only';
        if (b.contentEditable !== 'plaintext-only') b.contentEditable = 'true';
        b.setAttribute('role', 'textbox');
        b.setAttribute('aria-label', p.hint);
        if (p.many) b.setAttribute('aria-multiline', 'true');
        b.spellcheck = false;
        return b;
    }
    function choice(p, value) {
        const s = el('select', {}, ...p.options.map(o => el('option', { textContent: o, selected: o === value })));
        s.dataset.key = p.key;
        s.setAttribute('aria-label', 'Choose: ' + p.options[0]);
        return s;
    }

    function drawJobs() {
        $('jobs').querySelectorAll('button').forEach(b => b.remove());
        Object.entries(JOBS).forEach(([id, j]) => {
            const b = el('button', { type: 'button', textContent: j.name });
            b.dataset.job = id; b.setAttribute('aria-pressed', id === state.job);
            $('jobs').append(b);
        });
    }
    function removeButton(id, name) {
        const b = el('button', { type: 'button', textContent: 'Remove' });
        b.dataset.remove = id; b.setAttribute('aria-label', 'Remove: ' + name);
        return b;
    }
    const optionalLines = () => JOBS[state.job].lines.map(parse).filter(l => l.optional);
    const showing = l => extras().includes(l.optional) || l.parts.some(x => x.hint && (values()[x.key] || '').trim());
    function drawSheet() {
        const v = values();
        $('lines').replaceChildren(...JOBS[state.job].lines.map(parse).map(({ optional, parts }) => {
            const kids = parts.map(x => typeof x === 'string' ? x : x.options ? choice(x, v[x.key]) : blank(x, v[x.key]));
            if (!optional) return el('p', {}, ...kids);
            const filled = parts.some(x => x.hint && (v[x.key] || '').trim());
            if (!filled && !extras().includes(optional)) return '';
            return el('p', { className: 'extra' }, el('span', {}, ...kids), removeButton(optional, optional));
        }), el('p', { id: 'health', textContent: HEALTH, hidden: true }), el('div', { id: 'extraLines' }));
        drawExtras();
    }
    function drawExtras() {
        const all = EXTRAS[JOBS[state.job].kind].filter(e => !(state.job === 'edit' && e[0] === 'space')), on = extras();
        $('extraLines').replaceChildren(...all.filter(e => on.includes(e[0])).map(([id, name, line]) => {
            return el('p', { className: 'extra' }, el('span', { textContent: line }), removeButton(id, name));
        }));
        const left = [...optionalLines().filter(l => !showing(l)).map(l => [l.optional, l.optional]), ...all.filter(e => !on.includes(e[0]))];
        const hidden = more ? 0 : Math.max(0, left.length - 4);
        $('add').replaceChildren(...(left.length ? [el('span', { textContent: 'Add a line:' })] : []), ...left.slice(0, left.length - hidden).map(([id, name]) => {
            const b = el('button', { type: 'button', textContent: '+ ' + name });
            b.dataset.add = id; return b;
        }), ...(hidden ? [el('button', { type: 'button', id: 'more', textContent: hidden + ' more' })] : []));
        refresh();
    }
    /* Runs while typing, so it must not redraw the blanks. */
    function refresh() {
        const r = build(state.job, values(), extras());
        $('health').hidden = !(JOBS[state.job].kind === 'text' && isHealth(values()));
        $('left').textContent = r.empty ? r.empty + (r.empty === 1 ? ' blank' : ' blanks') + ' left. ' + (JOBS[state.job].kind === 'text' ? 'You can still copy it, and the AI will ask you for the rest.' : 'Fill them all for a good result.') : 'Ready to copy.';
        return r;
    }

    $('jobs').addEventListener('click', e => {
        const job = e.target.dataset.job;
        if (!job) return;
        state.job = job; more = false; save(); drawJobs(); drawSheet();
        $('jobs').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
        track('prompt_job', { job });
    });
    $('lines').addEventListener('input', e => {
        const t = e.target;
        if (!t.dataset.key) return;
        if (t.tagName !== 'SELECT' && !t.textContent.trim()) t.replaceChildren();      // lets the hint come back
        set(t.dataset.key, t.tagName === 'SELECT' ? t.value : t.innerText);
        refresh();
    });
    $('lines').addEventListener('keydown', e => {
        if (e.key !== 'Enter' || !e.target.classList.contains('blank') || e.target.dataset.many || e.isComposing) return;
        e.preventDefault();
        const all = [...$('lines').querySelectorAll('.blank')], next = all[all.indexOf(e.target) + 1];
        if (next) next.focus(); else $('copy').focus();
    });
    $('lines').addEventListener('paste', e => {
        const b = e.target.closest && e.target.closest('.blank');
        if (!b) return;
        e.preventDefault();
        let text = e.clipboardData.getData('text/plain').slice(0, 6000);
        if (!b.dataset.many) text = text.replace(/\s+/g, ' ');
        document.execCommand('insertText', false, text);
    });
    $('lines').addEventListener('click', e => {
        const id = e.target.dataset.remove;
        if (!id) return;
        state.extras[state.job] = extras().filter(x => x !== id);
        const line = optionalLines().find(l => l.optional === id);
        if (line) line.parts.forEach(p => p.hint && set(p.key, ''));
        save(); if (line) drawSheet(); else drawExtras();
    });
    $('add').addEventListener('click', e => {
        if (e.target.id === 'more') { more = true; drawExtras(); return; }
        const id = e.target.dataset.add;
        if (!id) return;
        extras().push(id); save();
        const line = optionalLines().find(l => l.optional === id);
        if (!line) { drawExtras(); return; }
        drawSheet();
        $('lines').querySelector(`.blank[data-key="${line.parts.find(p => p.hint).key}"]`).focus();
    });
    $('copy').addEventListener('click', async () => {
        const r = refresh();
        try { await navigator.clipboard.writeText(r.text); }
        catch {
            const t = el('textarea', { value: r.text }); document.body.append(t); t.select();
            const ok = document.execCommand('copy'); t.remove();
            if (!ok) { $('left').textContent = 'Your browser blocked copying. Please try another browser.'; return; }
        }
        const link = (name, href) => el('a', { textContent: name, href, target: '_blank', rel: 'noopener' });
        $('left').replaceChildren('Copied. Now paste it in ', link('ChatGPT', 'https://chatgpt.com/'), ', ', link('Gemini', 'https://gemini.google.com/'),
            ...(JOBS[state.job].kind === 'text' ? [' or ', link('Claude', 'https://claude.ai/new'), '.'] : ['.']),
            !r.empty ? '' : JOBS[state.job].kind === 'text' ? ' It will ask for the missing details.' : ' Some blanks are still empty.');
        track('prompt_copied', { job: state.job, blanks_left: r.empty });
    });
    $('clear').addEventListener('click', () => {
        state.shared = {}; state.own = {}; state.extras = {}; save(); drawSheet();
        $('left').textContent = 'Everything you typed is cleared.';
    });
    document.addEventListener('click', e => { if (e.target.closest('[data-wa]')) track('whatsapp_click', { place: 'prompt_writer' }); });

    drawJobs(); drawSheet();
})();
