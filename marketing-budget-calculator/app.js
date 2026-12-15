/* Page code for the marketing budget calculator. The maths is in calc.js. */
(function () {
    const { PRESETS, calculate, compare } = window.BudgetCalc;
    const PLAN = 'jv-budget-plan-v1', DAY = 864e5, CHECK_AFTER = 21;   // days before we ask how the ads went
    const SAVE = 'jv-budget-v1', FIELDS = ['sales', 'bill', 'margin', 'visits', 'goal', 'max', 'fee', 'cpl', 'close', 'pastSpend', 'pastLeads', 'pastCustomers'];
    const $ = id => document.getElementById(id);
    const form = $('calculatorForm'), result = $('result'), body = $('resultBody');
    let type = 'salon', planText = '', used = false, plan = null, checkinSeen = false, last = null;
    const when = d => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

    const rs = n => {
        const a = Math.abs(n), sign = n < 0 && Math.round(a) > 0 ? '-₹' : '₹';
        return a >= 1e7 ? `${sign}${(a / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 2 })} crore` : sign + Math.round(a).toLocaleString('en-IN');
    };
    const num = n => n > 0 && n < 0.05 ? 'under 0.1' : (n < 10 && Math.abs(n - Math.round(n)) > 0.05 ? n.toFixed(1) : Math.round(n).toLocaleString('en-IN'));
    const people = n => `${num(n)} ${num(n) === '1' ? 'customer' : 'customers'}`;
    const words = n => n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)} crore` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(2)} lakh` : '';

    // Build the number fields from the data attributes in index.html
    document.querySelectorAll('.field').forEach(el => {
        const { field, unit, suffix, label, hint } = el.dataset;
        el.innerHTML = `
            <label for="f-${field}">${label}</label>
            <div class="input-wrapper">
                ${unit ? `<span class="affix">${unit}</span>` : ''}
                <input type="number" id="f-${field}" inputmode="decimal" min="0" step="any" aria-describedby="h-${field} e-${field}">
                ${suffix ? `<span class="affix">${suffix}</span>` : ''}
            </div>
            <span class="field-words" id="w-${field}"></span>
            <span class="hint" id="h-${field}">${hint || ''}</span>
            <span class="error" id="e-${field}"></span>`;
    });

    $('businessTypePills').innerHTML = Object.entries(PRESETS)
        .map(([k, p]) => `<button type="button" class="pill-btn" data-type="${k}">${p.name}</button>`).join('');

    function labels() {
        const online = type === 'online';
        document.querySelector('label[for="f-cpl"]').textContent = online ? 'Ad cost of one order' : 'Cost of one enquiry';
        document.querySelector('label[for="f-close"]').textContent = online ? 'Out of 100 orders, how many are delivered and paid?' : 'Out of 100 enquiries, how many buy?';
        document.querySelector('label[for="f-pastLeads"]').textContent = online ? 'Orders you got from ads' : 'Enquiries you got';
        document.querySelector('label[for="f-pastCustomers"]').textContent = online ? 'How many were delivered and paid' : 'How many of them bought';
    }

    function load(next) {
        type = next;
        const p = PRESETS[type];
        ['sales', 'bill', 'margin', 'visits', 'goal', 'max', 'fee', 'cpl', 'close'].forEach(k => { $('f-' + k).value = p[k]; });
        document.querySelectorAll('.pill-btn').forEach(b => {
            const on = b.dataset.type === type;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', on);
        });
        labels();
        render();
    }

    function read() {
        const input = { own: form.elements.own.value === 'yes', claimGst: $('claimGst').checked };
        document.querySelectorAll('.field input').forEach(i => { input[i.id.slice(2)] = i.value.trim() === '' ? NaN : Number(i.value); });
        return input;
    }

    const lead = () => type === 'online' ? 'orders' : 'enquiries';

    function verdict(r) {
        if (r.status === 'profit') return ['good', 'Makes money on the first bill',
            `One new customer costs ${rs(r.costPerCustomer)}. The first bill earns ${rs(r.firstProfit)}.`];
        if (r.status === 'repeat') return ['warn', 'Makes money only if customers come back',
            `One new customer costs ${rs(r.costPerCustomer)}, but the first bill earns ${rs(r.firstProfit)}. You need ${(Math.ceil(r.visitsToPayBack * 10 - 1e-9) / 10).toFixed(1)} bills per customer on average to get your money back. You said ${r.input.visits}.`];
        return ['bad', 'This plan loses money',
            `One new customer costs ${rs(r.costPerCustomer)}, but earns you only ${rs(r.yearProfit)} in a full year. ${r.fixes.customers
                ? `The ads cost ${rs(r.adPerCustomer)} of that. The rest is agency and video cost, shared by too few customers.`
                : 'The ads alone cost more than the customer earns you, so spending more will lose more.'}`];
    }

    function fixList(r) {
        const online = type === 'online', out = [];
        if (r.fixes.customers) {
            out.push(`Cut agency and video cost from ${rs(r.input.fee)} to ${rs(Math.floor(r.fixes.fee))} a month.`);
            out.push(`Get ${Math.ceil(r.fixes.customers).toLocaleString('en-IN')} new customers a month. That needs a budget of ${rs(Math.ceil(r.fixes.total))}.`);
        }
        if (r.fixes.cpl) out.push(`Bring the cost of one ${online ? 'order' : 'enquiry'} down from ${rs(r.cpl)} to ${rs(Math.floor(r.fixes.cpl))}.`);
        if (r.fixes.close) out.push(`${online ? 'Get more orders delivered and paid' : 'Turn more enquiries into buyers'}: ${num(Math.ceil(r.fixes.close * 1000) / 10)} out of 100, not ${num(r.close * 100)}.`);
        out.push(`Raise the average bill from ${rs(r.input.bill)} to ${rs(Math.ceil(r.fixes.bill))}.`);
        out.push(`Get each customer to buy ${(Math.ceil(r.fixes.visits * 10) / 10).toFixed(1)} times a year, not ${r.input.visits}.`);
        return out;
    }

    const list = items => `<ul>${items.map(i => `<li>${i}</li>`).join('')}</ul>`;

    function summary(r) {
        const v = verdict(r);
        return [
            `Marketing budget plan: ${PRESETS[type].name}`,
            `Budget: ${rs(r.total)} a month (ads ${rs(r.adMoney)}, agency and videos ${rs(r.input.fee)})`,
            `Expected: ${num(r.leads)} ${lead()} and ${people(r.customers)}`,
            `Cost of one new customer: ${rs(r.costPerCustomer)}`,
            `Profit from one customer: ${rs(r.firstProfit)} on the first bill, ${rs(r.yearProfit)} in a year`,
            `Result: ${v[1]}`
        ].join('\n');
    }

    function draw(r) {
        const p = PRESETS[type];
        if (r.status === 'nosales') {
            const text = `Marketing budget check: ${p.name}\nLast month: ${rs(r.input.pastSpend)} on ads, ${num(r.input.pastLeads)} ${lead()}, 0 customers`;
            return [`<div class="verdict bad"><h2>Do not raise the budget yet</h2><p>You paid for ${num(r.input.pastLeads)} ${lead()} and nobody bought. More money will bring more of the same.</p></div>
                <h3>Check these first</h3>${list(type === 'online'
                    ? ['Were cash on delivery orders confirmed before shipping?', 'Does the product match what the ad shows?', 'Is the delivery time clear before they order?']
                    : ['How fast did you reply? Try to reply within a few minutes.', 'Did the ad show the price or a starting price?', 'Were the enquiries from people who can reach you?', 'Did anyone follow up a second time?'])}`, text];
        }
        if (r.status === 'nofunds') {
            const text = `Marketing budget check: ${p.name}\nMost I can spend: ${rs(r.input.max)} a month\nAgency and video cost: ${rs(r.input.fee)} a month`;
            return [`<div class="verdict bad"><h2>No money is left for ads</h2><p>Agency and video cost ${rs(r.input.fee)} and the most you can spend is ${rs(r.input.max)}. Cut that cost, or raise the limit.</p></div>
                <h3>To reach ${people(r.input.goal)}</h3><p>You would need ${rs(r.needed)} a month in total.</p>
                <h3>Free work to do now</h3>${list(p.free)}`, text];
        }

        const v = verdict(r), bad = r.status === 'loss', once = r.input.visits === 1;
        const tooSmall = r.perDay * 30 < 600;      // under 3 days of ads at ₹200 a day
        const notes = [];
        if (r.capped) notes.push(`Your limit of ${rs(r.input.max)} is enough for ${people(r.customers)}. To get ${num(r.input.goal)}, you need ${rs(r.needed)}.`);
        if (r.perDay < 150) {
            const days = Math.floor(r.perDay * 30 / 200);
            notes.push(!tooSmall ? `${rs(r.perDay)} a day is too little for ads to learn. Run them for ${days} days at about ₹200 a day.`
                : 'This is too little for paid ads. Save it for now and do the free work below.');
        }
        if (r.customers < 1) notes.push('This budget may not bring even one customer in a month.');
        if (r.pctOfProfit > 25) notes.push(`This takes ${r.pctOfProfit > 100 ? 'more than all' : num(r.pctOfProfit) + '%'} of the profit from your bills, before rent and salaries. Check that you can still pay those.`);
        if (r.input.own && r.input.pastCustomers < 5) notes.push('Your numbers come from fewer than 5 buyers, so next month can look very different.');

        const channels = r.shares.map((s, i) => `
            <div class="channel-row"><div><strong>${p.channels[i][0]}</strong><span>${p.channels[i][1]}</span></div><b>${rs(r.adMoney * s)}</b></div>`).join('');

        return [`
            <div class="report-header">
                <h2>${bad ? 'Budget for this goal (not advised yet)' : 'Your monthly budget'}</h2>
                <div class="hero-budget-val">${rs(r.total)}</div>
                <p>${r.pctOfSales > 1000 ? 'More than 10 times' : num(r.pctOfSales) + '% of'} your sales. Ads ${rs(r.adMoney)}, agency and videos ${rs(r.input.fee)}.</p>
            </div>
            <div class="verdict ${v[0]}"><h3>${v[1]}</h3><p>${v[2]}</p></div>
            ${notes.length ? `<div class="notes">${list(notes)}</div>` : ''}
            <dl class="stats">
                <div><dt>${type === 'online' ? 'Orders' : 'Enquiries'}</dt><dd>${num(r.leads)}</dd></div>
                <div><dt>New customers</dt><dd>${num(r.customers)}</dd></div>
                <div><dt>Sales from first bills</dt><dd>${rs(r.customers * r.input.bill)}</dd></div>
            </dl>
            ${bad ? `<h3>Fix any one of these to break even in a year</h3>${list(fixList(r))}` : ''}
            <h3>What one month of spending gives back</h3>
            <div class="table-wrap"><table>
                <thead><tr><th scope="col">Month</th><th scope="col">New customers</th><th scope="col">Profit or loss${once ? '' : ', first bill'}</th>${once ? '' : '<th scope="col">Profit or loss, 12 months</th>'}</tr></thead>
                <tbody>${r.scenes.map(s => `<tr><th scope="row">${s.label}</th><td>${num(s.customers)}</td><td class="${s.first < 0 ? 'neg' : 'pos'}">${rs(s.first)}</td>${once ? '' : `<td class="${s.year < 0 ? 'neg' : 'pos'}">${rs(s.year)}</td>`}</tr>`).join('')}</tbody>
            </table></div>
            <p class="hint">After product cost and marketing. Before rent and salaries.</p>
            ${bad || tooSmall ? '' : `
            <h3>Where to put the ad money</h3>
            <div class="channels">${channels}</div>
            <p>${r.perDay < 150 ? '' : `Set about <strong>${rs(r.perDay)} a day</strong> in total in your ad accounts.`}${r.tax > 1 ? ' GST is added on top.' : ''}${r.shares.length === 1 ? ' Use one channel only. This budget is too small to split and still learn what works.' : ''}</p>
            <h3>When to stop</h3>
            <p>If you spend <strong>${rs(r.stopAt)}</strong> on ads and get no ${type === 'online' ? 'paid order' : 'customer'}, stop and change the ad or the offer. By then you should have had 3.${type === 'project' ? ' Big projects take time, so count serious site visits too.' : ''}</p>`}
            <h3>Free work to do first</h3>${list(p.free)}`, summary(r)];
    }

    // The plan someone makes before running ads is kept, so next month we can compare
    function keepPlan(r) {          // only after the visitor changes something, never on page load
        if (!r || !r.ok || r.input.own || !r.customers) return;
        plan = { date: Date.now(), type, cpl: r.cpl, close: r.close, tax: r.tax };
        try { localStorage.setItem(PLAN, JSON.stringify(plan)); } catch {}
    }
    function loadPlan() {
        try {
            const p = JSON.parse(localStorage.getItem(PLAN));
            if (p && Object.hasOwn(PRESETS, p.type) && Number.isFinite(p.date) && p.date <= Date.now() + DAY) plan = p;
        } catch {}
    }

    const ADVICE = {
        onplan: ['good', 'Your ads did what the plan said', 'Keep the same budget for one more month, then raise it a little.'],
        better: ['good', 'Your ads did better than the plan', 'You can raise the budget slowly, about 20% a week, while each customer still costs less than they earn you.'],
        cpl: ['warn', 'Enquiries cost more than planned', 'Try a new video or a clearer offer, and check that the ads only reach people who can come to you.'],
        close: ['warn', 'Too few enquiries turned into customers', 'Reply within a few minutes, share the price early and follow up once. The ads are not the problem.'],
        both: ['bad', 'Enquiries cost more and fewer people bought', 'Fix the follow-up first, then try a new ad. Do not raise the budget yet.'],
        nosales: ['bad', 'Nobody bought from the ads', 'Check how fast you replied and what the ad promised before you spend more.']
    };
    function checkin(r) {
        if (!r.input.own || !plan || plan.type !== type) return null;
        const c = compare(plan, { spend: r.input.pastSpend, leads: r.input.pastLeads, customers: r.input.pastCustomers });
        if (!c) return null;
        const [tone, title, tip] = ADVICE[c.key], one = type === 'online' ? 'order' : 'enquiry';
        const row = (label, p, now, worse) => `<tr><th scope="row">${label}</th><td>${p}</td><td class="${worse ? 'neg' : 'pos'}">${now}</td></tr>`;
        const html = `
            <div class="checkin">
                <h3>Last month against your plan from ${when(plan.date)}</h3>
                <div class="table-wrap"><table>
                    <thead><tr><th scope="col"></th><th scope="col">Plan</th><th scope="col">Real</th></tr></thead>
                    <tbody>
                        ${row(`Cost of one ${one}`, rs(plan.cpl), rs(c.cpl), c.cplWorse)}
                        ${row(`Out of 100 ${type === 'online' ? 'orders, paid' : 'enquiries, bought'}`, num(plan.close * 100), num(c.close * 100), c.closeWorse)}
                        ${row('Ad cost of one customer', rs(c.planPerCustomer), c.perCustomer === Infinity ? 'No sale' : rs(c.perCustomer), c.perCustomer > c.planPerCustomer * 1.15)}
                    </tbody>
                </table></div>
                <div class="verdict ${tone}"><h3>${title}</h3><p>${tip}</p></div>
                <p class="hint">The plan below now uses your real numbers.</p>
            </div>`;
        const text = `Last month against my plan from ${when(plan.date)}: one ${one} cost ${rs(c.cpl)} (plan ${rs(plan.cpl)}), ${num(c.close * 100)} out of 100 bought (plan ${num(plan.close * 100)}). ${title}.`;
        if (!checkinSeen) { checkinSeen = true; window.track('checkin_done', { business: type, result: c.key }); }
        return { html, text, key: c.key };
    }

    function render() {
        const r = calculate(read());
        document.querySelectorAll('.field').forEach(el => {
            const k = el.dataset.field, msg = (!r.ok && r.errors[k]) || '';
            $('e-' + k).textContent = msg;
            $('f-' + k).setAttribute('aria-invalid', msg ? 'true' : 'false');
            $('w-' + k).textContent = el.dataset.unit ? words(Number($('f-' + k).value)) : '';
        });
        if (!r.ok) {
            $('barText').innerHTML = '<span>Fill in the fields marked in red</span>';
            $('status').textContent = '';
            body.innerHTML = '<div class="verdict"><h2>Your result will show here</h2><p>Fill in the fields marked in red.</p></div>';
            window.Contact.setPlan(null);
            return;
        }
        let [html, text] = draw(r);
        const check = checkin(r);
        if (check) { html = check.html + html; text = text + '\n' + check.text; }
        last = r;
        const heading = r.customers ? [rs(r.total), verdict(r)[1]] : ['', r.status === 'nosales' ? 'Do not raise the budget yet' : 'No money is left for ads'];
        $('barText').innerHTML = `${heading[0] ? `<b>${heading[0]}</b> ` : ''}<span>${heading[1]}</span>`;
        $('status').textContent = heading.join(' ').trim();
        body.innerHTML = html;
        planText = text;
        window.Contact.setPlan({ text, type, business: PRESETS[type].name, result: heading[1], status: r.status, sales: r.input.sales, total: r.total || 0, checkin: check && check.key });
        return r;
    }

    function save() {
        const input = read(), keep = { type, own: input.own, claimGst: input.claimGst, v: {} };
        FIELDS.forEach(k => { keep.v[k] = $('f-' + k).value; });
        try { localStorage.setItem(SAVE, JSON.stringify(keep)); } catch {}
    }
    function restore() {
        try {
            const s = JSON.parse(localStorage.getItem(SAVE));
            if (!s || !Object.hasOwn(PRESETS, s.type) || typeof s.v !== 'object') return false;
            load(s.type);
            FIELDS.forEach(k => { if (typeof s.v[k] === 'string') $('f-' + k).value = s.v[k]; });
            form.elements.own.value = s.own ? 'yes' : 'no';
            $('claimGst').checked = s.claimGst === true;
            return true;
        } catch { return false; }
    }
    function refresh() {
        const own = form.elements.own.value === 'yes';
        $('ownFields').hidden = !own;
        $('guessFields').hidden = own;
        return render();
    }

    $('copyBtn').addEventListener('click', async e => {
        const btn = e.currentTarget;
        window.track('copy_plan', { business: type });
        try { await navigator.clipboard.writeText(planText); btn.textContent = 'Copied'; }
        catch { btn.textContent = 'Could not copy'; }
        setTimeout(() => { btn.textContent = 'Copy this plan'; }, 2500);
    });
    $('pdfBtn').addEventListener('click', () => {
        window.track('save_pdf', { business: type });
        $('printDate').textContent = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
        window.print();
    });
    $('clearBtn').addEventListener('click', () => {
        try { localStorage.removeItem(SAVE); localStorage.removeItem(PLAN); } catch {}
        plan = null;
        form.reset(); load('salon'); refresh();
    });

    $('businessTypePills').addEventListener('click', e => { if (e.target.dataset.type) { load(e.target.dataset.type); save(); keepPlan(last); window.track('pick_business', { business: type }); } });
    form.addEventListener('submit', e => e.preventDefault());
    let timer;
    form.addEventListener('input', () => {
        const r = refresh();
        save();
        keepPlan(r);
        clearTimeout(timer);                       // count one use after typing stops, not every key
        timer = setTimeout(() => {
            if (used || !r) return;
            used = true;
            window.track('used_calculator', { business: type, result: r.status, own_numbers: r.input.own ? 'yes' : 'no' });
        }, 2000);
    });
    // On phones the result is below the form, so a small bar shows it until you reach it
    if ('IntersectionObserver' in window) {
        new IntersectionObserver(([e]) => {
            $('resultBar').classList.toggle('away', e.isIntersecting || e.boundingClientRect.top < 0);
        }).observe(result);
    }
    form.reset();
    loadPlan();
    const restored = restore();
    if (!restored) load('salon');
    const days = plan ? Math.floor((Date.now() - plan.date) / DAY) : 0;
    if (restored && plan && days >= CHECK_AFTER && form.elements.own.value !== 'yes') {
        $('welcomeText').textContent = `You made a plan ${days} days ago, on ${when(plan.date)}. Did you run the ads?`;
        $('welcome').hidden = false;
        window.track('checkin_prompt', { business: type });
    }
    $('welcomeBtn').addEventListener('click', () => {
        form.elements.own.value = 'yes';
        $('welcome').hidden = true;
        refresh(); save();
        $('f-pastSpend').focus();
    });
    refresh();
})();
