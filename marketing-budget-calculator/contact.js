/* Call-back form. Nothing is sent until the visitor presses the button. */
(function () {
    // Paste the Google Apps Script web app link here. While it is empty, the form opens WhatsApp.
    const LEAD_URL = 'https://script.google.com/macros/s/AKfycbz-0T4x5jMPrrDQ_7CzxX2n8yAqHNwXoc1JVSwPBNyBFs9nUiFY860gfXYO4726nqEd/exec';
    const WHATSAPP = '918921537818';
    const $ = id => document.getElementById(id);
    const form = $('callForm'), note = $('callNote'), btn = $('callBtn');
    let plan = null, sending = false, chatText = '';

    // Analytics can record the address of a clicked link. So links on the page hold only the
    // WhatsApp number, and the plan or phone number is added here when the chat opens.
    const openChat = text => window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    function cleanMobile(v) {
        const n = String(v).replace(/\D/g, '').replace(/^(0091|91|0)(?=\d{10}$)/, '');
        return /^[6-9]\d{9}$/.test(n) && !/^(\d)\1{9}$/.test(n) ? n : '';
    }
    window.Contact = {
        cleanMobile,
        setPlan(next) {
            plan = next;
            $('contact').hidden = !plan;
            if (plan) chatText = 'Hi Joyal, I used your budget calculator. Can you check this?\n\n' + plan.text;
        }
    };
    if (!LEAD_URL) btn.textContent = 'Ask for a call on WhatsApp';

    function say(text, bad) { note.textContent = text; note.className = bad ? 'call-note bad' : 'call-note'; }

    form.addEventListener('focusin', () => window.track('callback_started'), { once: true });
    $('waBtn').addEventListener('click', e => { e.preventDefault(); openChat(chatText); window.track('whatsapp_click', { business: plan && plan.type }); });

    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (sending || !plan) return;
        const name = $('callName').value.trim(), mobile = cleanMobile($('callMobile').value);
        $('callName').setAttribute('aria-invalid', !name);
        $('callMobile').setAttribute('aria-invalid', !mobile);
        if (!name) { $('callName').focus(); return say('Enter your name.', true); }
        if (!mobile) { $('callMobile').focus(); return say('Enter a 10 digit Indian mobile number.', true); }
        if (!$('callOk').checked) { $('callOk').focus(); return say('Tick the box so Joyal can call you.', true); }

        const time = $('callTime').value;
        const message = `Hi Joyal, please call me about my marketing plan.\nName: ${name}\nMobile: ${mobile}\nBest time: ${time}\n\n${plan.text}`;
        if (!LEAD_URL) {
            window.track('whatsapp_click', { business: plan.type, from: 'callback' });
            openChat(message);
            return say('WhatsApp is open. Press send there to finish.');
        }

        sending = true; btn.disabled = true; btn.textContent = 'Sending...'; say('');
        const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
        try {
            const res = await fetch(LEAD_URL, {
                method: 'POST', signal: stop.signal,
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // plain text, as Apps Script needs
                body: JSON.stringify({ name, mobile, time, business: plan.business, result: plan.result, plan: plan.text, consent: true, website: $('callSite').value })
            });
            const out = await res.json();
            if (!out.ok) throw new Error(out.error);
            form.hidden = true;
            $('callDone').hidden = false;
            $('callDone').textContent = `Thank you, ${name}. Joyal will call ${mobile}. Best time: ${time.toLowerCase()}.`;
            $('callDone').focus();
            window.track('callback_sent', { business: plan.type });
        } catch {
            window.track('callback_failed');
            note.className = 'call-note bad';
            note.textContent = 'Your request did not go through. ';
            const b = Object.assign(document.createElement('button'), { type: 'button', className: 'link-btn', textContent: 'Send it on WhatsApp' });
            b.addEventListener('click', () => openChat(message));
            note.append(b);
        } finally {
            clearTimeout(timer);
            sending = false; btn.disabled = false; btn.textContent = 'Ask for a free call';
        }
    });
})();
