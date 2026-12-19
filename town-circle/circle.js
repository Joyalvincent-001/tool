/* Shared by the customer card and the staff page. No tracking on these two pages. */
(function () {
    const API = location.hostname === 'localhost' ? '/api' : 'https://script.google.com/macros/s/AKfycbz-0T4x5jMPrrDQ_7CzxX2n8yAqHNwXoc1JVSwPBNyBFs9nUiFY860gfXYO4726nqEd/exec';
    const $ = id => document.getElementById(id);
    const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
    window.Circle = {
        $, el,
        rs: n => 'Rs ' + Number(n).toLocaleString('en-IN'),
        async call(job, data, wait = 30000) {
            const stop = new AbortController(), timer = setTimeout(() => stop.abort(), wait);
            try {
                const res = await fetch(API, { method: 'POST', signal: stop.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ form: 'card', job, ...data }) });
                return await res.json();
            } catch { return { ok: false, error: 'network' }; } finally { clearTimeout(timer); }
        },
        // The secret part of a link is kept on this phone and taken out of the address bar.
        key(name) {
            const given = location.hash.slice(1);
            let key = /^[0-9a-f]{32}$/.test(given) ? given : '';
            try { if (key) localStorage.setItem(name, key); else key = localStorage.getItem(name) || ''; } catch {}
            if (given) history.replaceState(null, '', location.pathname + location.search);
            return key;
        },
        show(id) { document.querySelectorAll('main > section').forEach(s => { s.hidden = s.id !== id; }); },
        async busy(btn, text, job) { const was = btn.textContent; btn.disabled = true; btn.textContent = text; try { return await job(); } finally { btn.disabled = false; btn.textContent = was; } },
        when: at => new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }),
        time: at => new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
    };
})();
