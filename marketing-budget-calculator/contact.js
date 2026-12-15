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
    const WANTS = { call: 'a call', reminder: 'a reminder in 30 days', both: 'a call and a reminder in 30 days', plan: 'my first-month plan' };
    const WITH_CALL = ['call', 'both'], WITH_REMINDER = ['reminder', 'both'];
    const showTime = () => { $('timeBox').hidden = !WITH_CALL.includes($('callWants').value); };
    $('callWants').addEventListener('change', showTime);
    window.Contact = {
        cleanMobile,
        setPlan(next) {
            plan = next;
            $('contact').hidden = !plan;
            if (plan) chatText = 'Hi Joyal, I used your budget calculator. Can you check this?\n\n' + plan.text;
        }
    };
    if (!LEAD_URL) btn.textContent = 'Ask for a call on WhatsApp';

    const unlock = () => document.dispatchEvent(new Event('plan-unlocked'));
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
        const adsNow = $('callAds').value;
        $('callAds').setAttribute('aria-invalid', !adsNow);
        if (!adsNow) { $('callAds').focus(); return say('Tell us if you are running ads now.', true); }
        if (!$('callOk').checked) { $('callOk').focus(); return say('Tick the box so Joyal can contact you.', true); }

        const wants = Object.hasOwn(WANTS, $('callWants').value) ? $('callWants').value : 'call';
        const time = WITH_CALL.includes(wants) ? $('callTime').value : '';
        const ask = $('callAsk').value.trim(), planText = (ask ? `Question: ${ask}\n\n` : '') + plan.text;
        const lead = window.BudgetCalc.score({ sales: plan.sales, total: plan.total, status: plan.status, adsNow, wants });
        const remindOn = new Date(Date.now() + 30 * 864e5).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
        const message = `Hi Joyal, I would like ${WANTS[wants]} about my marketing plan.\nName: ${name}\nMobile: ${mobile}\nRunning ads now: ${adsNow}${time ? `\nBest time: ${time}` : ''}\n\n${planText}`;
        if (!LEAD_URL) {
            window.track('whatsapp_click', { business: plan.type, from: 'callback' });
            openChat(message);
            unlock();
            return say('WhatsApp is open. Press send there to finish.');
        }

        sending = true; btn.disabled = true; btn.textContent = 'Sending...'; say('');
        const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
        try {
            const res = await fetch(LEAD_URL, {
                method: 'POST', signal: stop.signal,
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // plain text, as Apps Script needs
                body: JSON.stringify({ name, mobile, time, wants, adsNow, score: lead.text, business: plan.business, result: plan.result, plan: planText, problem: plan.problem, consent: true, website: $('callSite').value })
            });
            const out = await res.json();
            if (!out.ok) throw new Error(out.error);
            form.hidden = true;
            $('callDone').hidden = false;
            $('callDone').textContent = `Thank you, ${name}. Your plan is open on this page. ` + [
                WITH_CALL.includes(wants) ? `Joyal will call ${mobile}. Best time: ${time.toLowerCase()}.` : '',
                WITH_REMINDER.includes(wants) ? `You will get a WhatsApp reminder around ${remindOn} to check your results here.` : ''
            ].join(' ').trim();
            unlock();
            window.track('callback_sent', { business: plan.type, wants, problem: plan.problemKey, score: lead.label });
        } catch {
            window.track('callback_failed');
            note.className = 'call-note bad';
            note.textContent = 'Your request did not go through. ';
            const b = Object.assign(document.createElement('button'), { type: 'button', className: 'link-btn', textContent: 'Send it on WhatsApp' });
            b.addEventListener('click', () => openChat(message));
            note.append(b);
            unlock();                              // our problem, so the visitor still gets the plan
        } finally {
            clearTimeout(timer);
            sending = false; btn.disabled = false; if (btn.textContent === 'Sending...') btn.textContent = 'Show my plan';
        }
    });
})();
