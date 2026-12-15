/* Page code for the marketing budget calculator. The maths is in calc.js. */
(function () {
    const { PRESETS, calculate, compare } = window.BudgetCalc, { keysFor, problem, month, diagnose, fromNumbers, leaks, week } = window.ActionPlans;
    const OPEN = 'jv-budget-open-v1';               // the visitor has sent the form, so the month plan stays open
    const PLAN = 'jv-budget-plan-v1', DAY = 864e5, CHECK_AFTER = 21;   // days before we ask how the ads went
    const STEPS = 'jv-budget-steps-v1', LOG = 'jv-budget-months-v1';   // ticked steps, and the months the visitor saved
    const SAVE = 'jv-budget-v1', FIELDS = ['sales', 'bill', 'margin', 'visits', 'goal', 'max', 'fee', 'cpl', 'close', 'pastSpend', 'pastLeads', 'pastCustomers'];
    const $ = id => document.getElementById(id);
    const form = $('calculatorForm'), result = $('result'), body = $('resultBody');
    let type = 'salon', picked = false, planText = '', used = false, plan = null, checkinSeen = false, last = null, opened = new Set(), trouble = '', unlocked = false, steps = {}, months = [], answers = [], found = '';
    const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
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

    function problems() {
        $('problemPills').innerHTML = keysFor(type).map(k => `<button type="button" class="pill-btn${k === trouble ? ' active' : ''}" data-problem="${k}" aria-pressed="${k === trouble}">${problem(k, type).label}</button>`).join('');
        drawHelp();
    }
    // Under the problem list: yes/no questions for "not sure", or a push to use real ad numbers
    function drawHelp() {
        const box = $('problemHelp'), own = form.elements.own.value === 'yes';
        let html = '';
        if (trouble === 'unsure') {
            const val = k => Number($('f-' + k).value) || PRESETS[type][k];
            const d = diagnose(type, answers, { close: val('close'), visits: val('visits') });
            html = `<p><strong>${d.ask}</strong></p><div class="yes-no"><button type="button" class="pill-btn" data-answer="yes">Yes</button><button type="button" class="pill-btn" data-answer="no">No</button></div>`;
        } else if (found) html = `<p>${found}</p>`;
        else if (trouble === 'ads' && !own) html = '<p>Do you know last month\'s ad numbers? They show what went wrong. <button type="button" class="link-btn" data-use-own>Put them in</button></p>';
        box.innerHTML = html;
        box.hidden = !html;
    }
    const stepKey = () => `${type}:${trouble}`;
    function startSteps() {                          // a plan older than 5 weeks starts again
        if (!unlocked || !trouble) return;
        const s = steps[stepKey()];
        if (!s || Date.now() - s.start > 35 * DAY) { steps[stepKey()] = { start: Date.now(), done: [] }; store(STEPS, steps); }
    }
    function choose(k, why) {
        trouble = k; found = why || ''; answers = [];
        startSteps(); problems(); render(); save();
    }

    // How each business says "one sale"
    const isOnline = () => type === 'online';
    function labels() {
        const on = isOnline(), set = (k, t) => { document.querySelector(`label[for="f-${k}"]`).textContent = t; };
        set('bill', `2. How much does one customer pay ${PRESETS[type].one}?`);
        $('gstBox').hidden = !!PRESETS[type].noItc;       // no tax credit for these, so the 18% always counts
        set('cpl', on ? 'Ad cost to get one order' : 'Ad cost to get one message');
        set('close', on ? 'Out of 100 orders, how many are delivered and paid?' : 'Out of 100 people who message, how many buy?');
        set('pastLeads', on ? 'How many orders came from ads?' : 'How many people messaged or called?');
        set('pastCustomers', on ? 'How many were delivered and paid?' : 'How many of them bought?');
    }

    function load(next) {
        type = next; answers = []; found = '';
        if (!keysFor(type).includes(trouble)) trouble = '';
        const p = PRESETS[type];
        ['sales', 'bill', 'margin', 'visits', 'goal', 'max', 'fee', 'cpl', 'close'].forEach(k => { $('f-' + k).value = p[k]; });
        document.querySelectorAll('.pill-btn').forEach(b => {
            const on = picked && b.dataset.type === type;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', on);
        });
        labels();
        problems();
        render();
    }

    function read() {
        const input = { own: form.elements.own.value === 'yes', claimGst: $('claimGst').checked && !PRESETS[type].noItc };
        document.querySelectorAll('.field input').forEach(i => { input[i.id.slice(2)] = i.value.trim() === '' ? NaN : Number(i.value); });
        return input;
    }

    // Sales is only a guess until the visitor types it, so never treat the guess as a fact
    const knowsSales = r => r.input.sales !== PRESETS[type].sales;
    const times = n => n === 1 ? 'once' : `${n} times`;
    const did = n => isOnline() ? `${num(n)} ${num(n) === '1' ? 'order' : 'orders'}` : `${num(n)} ${num(n) === '1' ? 'person' : 'people'} messaged`;

    function verdict(r) {
        const spend = `You spend about ${rs(r.costPerCustomer)} to get one customer.`;
        if (r.status === 'profit') return ['good', 'Yes, this can make you money',
            `${spend} You keep ${rs(r.firstProfit)} from their first payment.`];
        if (r.status === 'repeat') return ['warn', 'You make money only if customers come back',
            `${spend} You keep only ${rs(r.firstProfit)} the first time. On average, if they buy ${times(r.input.visits)} a year, you keep ${rs(r.yearProfit)}.`];
        return ['bad', 'No, you will lose money',
            `${spend} But you keep only ${rs(r.yearProfit)} from them in a year.`];
    }

    function fixList(r) {
        const out = [];
        if (r.fixes.customers) {
            out.push(`Pay ${rs(Math.floor(r.fixes.fee))} a month for videos and agency, not ${rs(r.input.fee)}.`);
            out.push(`Get ${Math.ceil(r.fixes.customers).toLocaleString('en-IN')} new customers a month. You need ${rs(Math.ceil(r.fixes.total))} for that.`);
        }
        out.push(`Sell more to each customer: ${rs(Math.ceil(r.fixes.bill))} each time, not ${rs(r.input.bill)}.`);
        out.push(`Make each customer buy ${(Math.ceil(r.fixes.visits * 10) / 10).toFixed(1)} times a year, not ${r.input.visits}.`);
        if (r.fixes.close) out.push(`${isOnline() ? 'Get more orders delivered and paid' : 'Turn more messages into sales'}: ${num(Math.ceil(r.fixes.close * 1000) / 10)} out of 100, not ${num(r.close * 100)}.`);
        if (r.fixes.cpl) out.push(`Make better ads, so one ${isOnline() ? 'order' : 'message'} costs ${rs(Math.floor(r.fixes.cpl))}, not ${rs(r.cpl)}.`);
        return out;
    }

    const tiny = r => r.perDay * 30 < 600;           // under 3 days of ads at ₹200 a day
    function daily(r) {
        const gst = r.tax > 1 ? ' GST is extra.' : '';
        return r.perDay < 150 ? `Run ads for ${Math.floor(r.perDay * 30 / 200)} days at about ₹200 a day.${gst}` : `Set your ads to about ${rs(r.perDay)} a day.${gst}`;
    }
    function adMode(r) {
        if (['nosales', 'nofunds', 'loss'].includes(r.status)) return r.status;
        if (leaks(trouble, r.status)) return 'leak';
        return tiny(r) ? 'small' : r.input.own && trouble !== 'ads' ? 'running' : 'start';
    }
    function progress(weeks, s, now) {
        const all = weeks.flatMap(w => w.items), done = all.filter(x => s.done.includes(x.id)).length;
        return `<p><strong id="doneText">${done} of ${all.length} done.</strong>${now > 4 ? ' Your month is over. Put in your real numbers to get the next plan. <button type="button" class="link-btn" data-use-own>Put them in</button> or <button type="button" class="link-btn" data-no-ads>I did not run ads</button>' : ''}</p>`;
    }
    function calendar(start) {                       // holds only the tool name and link, none of the numbers
        const day = n => new Date(start + n * DAY).toLocaleDateString('en-CA').replace(/-/g, '');
        return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: 'Check my ads: money spent, messages, customers', dates: `${day(28)}/${day(29)}`, details: 'Put your numbers here: https://tool-rho-six.vercel.app/marketing-budget-calculator/', recur: 'RRULE:FREQ=MONTHLY' });
    }
    function drawMonth(r) {
        const box = $('monthPlan'), p = problem(trouble, type);
        $('ctaTitle').textContent = $('callForm').hidden ? 'Your request is sent' : unlocked ? 'Want help? Ask Joyal, free' : p ? `Get your free plan: ${p.label}` : 'Get your first-month plan, free';
        $('ctaText').hidden = unlocked;
        $('callBtn').textContent = unlocked ? 'Send' : 'Show my plan';
        if (!p) {
            box.innerHTML = '<div class="verdict"><h3>Your first-month plan</h3><p>Choose your biggest problem in question 5 to get it. <button type="button" class="link-btn" data-go-problem>Choose now</button></p></div>';
        } else if (!unlocked) {
            box.innerHTML = `<div class="verdict"><h3>One step left to open your plan</h3><p>For: "${p.label}". Fill in the short form. Then your plan for each week opens here.</p></div>`;
        } else {
            const mode = adMode(r), s = steps[stepKey()] || { start: Date.now(), done: [] }, now = week(s.start, Date.now());
            const weeks = month(trouble, type, mode === 'start' || mode === 'running' ? { mode, channel: PRESETS[type].channels[0][0], daily: daily(r), stopAt: rs(r.stopAt) } : { mode });
            box.innerHTML = `<h3>${months.some(m => m.type === type) ? 'Your plan for this month' : 'Your first-month plan'}</h3><p>For: "${p.label}"</p>${progress(weeks, s, now)}${weeks.map((w, i) => `<div class="week${i + 1 === now ? ' now' : ''}"><strong>${w.title}${i + 1 === now ? ' <em>This week</em>' : ''}</strong>${w.items.map(x => `<label class="check"><input type="checkbox" data-step="${x.id}"${s.done.includes(x.id) ? ' checked' : ''}><span>${x.text}</span></label>`).join('')}</div>`).join('')}
                <p class="hint">Your ticks are saved on this device. <a href="${calendar(s.start)}" class="link-btn" target="_blank" rel="noopener" id="calLink">Add a monthly reminder to Google Calendar</a></p>`;
        }
        // Free advice for every problem of this business, not only the one they picked
        $('adviceTitle').textContent = `More advice: ${PRESETS[type].name}`;
        $('adviceBody').innerHTML = keysFor(type).filter(k => k !== 'unsure').map(k => {
            const x = problem(k, type);
            return `<div class="advice-row"><h3>${x.label}</h3><p>${x.first}</p>${k === trouble ? `<strong class="chosen">${unlocked ? 'Your plan now' : 'You chose this'}</strong>` : `<button type="button" class="link-btn" data-switch="${k}">${unlocked ? 'Show the plan for this' : 'Get the plan for this'}</button>`}</div>`;
        }).join('');
        box.classList.toggle('locked', !unlocked || !p);
        box.hidden = false;
    }

    const list = items => `<ul>${items.map(i => `<li>${i}</li>`).join('')}</ul>`;

    function summary(r) {
        const v = verdict(r);
        return [
            `My ads plan: ${PRESETS[type].name}`,
            `Spend: ${rs(r.total)} a month${r.input.fee ? ` (ads ${rs(r.adMoney)}, videos and agency ${rs(r.input.fee)})` : ' on ads'}`,
            `May bring: about ${people(r.customers)}`,
            `One customer pays ${rs(r.input.bill)}. I keep ${rs(r.firstProfit)}${r.input.visits === 1 ? '' : `, or ${rs(r.yearProfit)} in a year`}`,
            `Cost to get one customer: ${rs(r.costPerCustomer)}`,
            ...(knowsSales(r) ? [`My sales: ${rs(r.input.sales)} a month`] : []),
            `Answer: ${v[1]}`
        ].join('\n');
    }

    const fold = (id, title, html) => `<details class="more" id="${id}"${opened.has(id) ? ' open' : ''}><summary>${title}</summary><div class="more-body">${html}</div></details>`;
    function draw(r) {
        const p = PRESETS[type];
        if (r.status === 'nosales') {
            const text = `My ads check: ${p.name}\nLast month: ${rs(r.input.pastSpend)} on ads, ${did(r.input.pastLeads)}, nobody bought`;
            return [`<div class="verdict bad"><h2>Do not spend more yet</h2><p>${did(r.input.pastLeads)}, but nobody bought. Find out why first.</p></div>
                <h3>Check these</h3>${list(isOnline()
                    ? ['Did you confirm cash on delivery orders before sending?', 'Is the product the same as in the ad?', 'Did you tell them when it will arrive?']
                    : ['Did you reply in a few minutes?', 'Did the ad show the price?', 'Do these people live near you?', 'Did you message them a second time?'])}`, text];
        }
        if (r.status === 'nofunds') {
            const text = `My ads check: ${p.name}\nMost I can spend: ${rs(r.input.max)} a month\nVideos and agency: ${rs(r.input.fee)} a month`;
            return [`<div class="verdict bad"><h2>No money is left for ads</h2><p>You can spend ${rs(r.input.max)}, but we took ${rs(r.input.fee)} for videos and agency. <button type="button" class="link-btn" data-open-more="fee">Change this</button></p></div>
                <p>To get ${people(r.input.goal)}, you need ${rs(r.needed)} a month.</p>
                <h3>Do this now. It is free</h3>${list(p.free)}`, text];
        }

        const v = verdict(r), bad = r.status === 'loss', once = r.input.visits === 1;
        const tooSmall = tiny(r), first = problem(trouble, type), leak = adMode(r) === 'leak', running = adMode(r) === 'running';

        const notes = [];
        if (leak) notes.push('You said customers do not come back. Then ads will lose money. <button type="button" class="link-btn" data-open-more="visits">Check how many times they buy</button>');
        if (trouble === 'ads' && r.input.own && r.status === 'profit') notes.push('These numbers say your ads do make money. Do not stop them. Count which customers came from ads.');
        if (r.capped) notes.push(`You wanted ${people(r.input.goal)}. For that you need ${rs(r.needed)} a month.`);
        if (tooSmall) notes.push('This is too little money for ads. Save it and do the free work first.');
        if (knowsSales(r) && r.pctOfProfit > 25) notes.push(`This is ${r.pctOfProfit > 100 ? 'more than all' : num(r.pctOfProfit) + '%'} of your profit before rent and salaries. Check that you can still pay those.`);
        if (r.input.own && r.input.pastCustomers < 5) notes.push('Fewer than 5 people bought last month, so next month can be very different.');

        // Two bars: money out against money back, for one customer
        const back = r.yearProfit, top = Math.max(r.costPerCustomer, back);
        const bar = (label, value, cls) => `<div class="bar-row"><span>${label}</span><b>${rs(value)}</b><i class="${cls}" style="width:${Math.max(2, value / top * 100).toFixed(1)}%"></i></div>`;

        const one = t => `<div class="first-step"><h3>What to do first</h3><p>${t}</p></div>`;
        const todo = one(first ? first.first : bad ? 'Do not start ads yet. Change one number below first.' : p.free[0]);
        const steps = bad || leak ? '' : tooSmall ? fold('steps', 'See more free work', list(p.free.filter(x => !first || x !== first.first))) : fold('steps', 'See all 3 steps', `
            <ol class="steps">
                <li><strong>${first ? first.first : p.free[0]}</strong></li>
                <li><strong>${running ? 'Keep your best ad on.' : `${first ? 'In week 3, start' : 'Start'} ${p.channels[0][0]}.`}</strong> ${r.shares.length === 1 ? daily(r) : p.channels[0][1]}</li>
                <li><strong>Stop if you spend ${rs(r.stopAt)} and nobody buys.</strong> Then change the ad or the offer.${p.big ? ' Big projects take time, so count site visits too.' : ''}</li>
            </ol>`);
        const example = !r.input.own && ['bill', 'goal', 'max'].every(k => r.input[k] === p[k]);

        const channels = r.shares.map((s, i) => `
            <div class="channel-row"><div><strong>${p.channels[i][0]}</strong><span>${p.channels[i][1]}</span></div><b>${rs(r.adMoney * s)}</b></div>`).join('');

        const guess = `${r.input.fee ? `videos and agency cost ${rs(r.input.fee)} a month, ` : ''}one customer buys ${times(r.input.visits)} a year, ` + (r.input.own ? `you keep ₹${num(r.input.margin)} from every ₹100` : `you keep ₹${num(r.input.margin)} from every ₹100, and ${num(r.close * 100)} out of 100 ${isOnline() ? 'orders are delivered and paid' : 'people who message will buy'}`);

        return [`
            ${example ? `<p class="example">Example for: ${p.name}. Put in your own numbers.</p>` : ''}
            <div class="report-header">
                <h2>${leak ? 'Do not spend this yet' : bad ? 'This plan will cost you in a month' : 'Spend this much in a month'}</h2>
                <div class="hero-budget-val">${rs(r.total)}</div>
                <p class="gets">${r.customers < 1 ? 'You may not get even one new customer.' : `You may get about <strong>${num(r.customers)} new ${num(r.customers) === '1' ? 'customer' : 'customers'}</strong>.`}</p>
                <p>${r.input.fee ? `${rs(r.input.fee)} is for videos and agency. The rest is for ads.` : 'All of this is for ads.'} ${tooSmall || bad || leak ? '' : daily(r)}</p>
            </div>
            <div class="verdict ${v[0]}"><p class="ask">Will I make money?</p><h3>${v[1]}</h3><p>${v[2]}</p></div>
            ${p.rule ? `<p class="rule"><strong>Before you advertise:</strong> ${p.rule}</p>` : ''}
            ${notes.length ? `<div class="notes">${list(notes)}</div>` : ''}
            ${todo}
            ${bad ? fold('fixes', 'See how to stop losing money', `<p>Change one of these:</p>${list(fixList(r).slice(0, 4))}`) : ''}
            ${steps}
            ${fold('full', 'See how we got this', `
            <div class="bars">
                <p class="bars-title">For one customer</p>
                ${bar('You spend', r.costPerCustomer, 'out')}
                ${bar(once ? 'You keep' : 'You keep in a year', back, 'in')}
            </div>
                    <p class="hint">We used these numbers: ${guess}. <button type="button" class="link-btn" data-open-more>Change this</button></p>
                    <h3>If the month is slow or good</h3>
                    <div class="table-wrap"><table>
                        <thead><tr><th scope="col">Month</th><th scope="col">New customers</th><th scope="col">Profit or loss${once ? '' : ', first time'}</th>${once ? '' : '<th scope="col">Profit or loss, 1 year</th>'}</tr></thead>
                        <tbody>${r.scenes.map(s => `<tr><th scope="row">${s.label}</th><td>${num(s.customers)}</td><td class="${s.first < 0 ? 'neg' : 'pos'}">${rs(s.first)}</td>${once ? '' : `<td class="${s.year < 0 ? 'neg' : 'pos'}">${rs(s.year)}</td>`}</tr>`).join('')}</tbody>
                    </table></div>
                    <p class="hint">After paying for products and ads. Before rent and salaries.</p>
                    ${bad || tooSmall || leak ? '' : `<h3>Where to spend the ad money</h3><div class="channels">${channels}</div>`}`)}`, summary(r)];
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
        better: ['good', 'Your ads did better than the plan', 'You can raise the budget slowly, about 20% a week, while you still make money.'],
        cpl: ['warn', 'Each message cost more than planned', 'Try a new video or a clearer offer, and check that the ads only reach people who can come to you.'],
        close: ['warn', 'People messaged, but few bought', 'Reply within a few minutes, share the price early and follow up once. The ads are not the problem.'],
        both: ['bad', 'Messages cost more and fewer people bought', 'Fix the follow-up first, then try a new ad. Do not raise the budget yet.'],
        nosales: ['bad', 'Nobody bought from the ads', 'Check how fast you replied and what the ad promised before you spend more.']
    };
    function checkin(r) {
        if (!r.input.own || !plan || plan.type !== type) return null;
        const c = compare(plan, { spend: r.input.pastSpend, leads: r.input.pastLeads, customers: r.input.pastCustomers });
        if (!c) return null;
        const [tone, title, tip] = ADVICE[c.key], one = isOnline() ? 'order' : 'message';
        const row = (label, p, now, worse) => `<tr><th scope="row">${label}</th><td>${p}</td><td class="${worse ? 'neg' : 'pos'}">${now}</td></tr>`;
        const html = `
            <div class="checkin">
                <h3>Your plan and what really happened</h3>
                <div class="table-wrap"><table>
                    <thead><tr><th scope="col"></th><th scope="col">Plan</th><th scope="col">Real</th></tr></thead>
                    <tbody>
                        ${row(`Cost of one ${one}`, rs(plan.cpl), rs(c.cpl), c.cplWorse)}
                        ${row(`Out of 100 ${isOnline() ? 'orders, paid' : 'people, how many bought'}`, num(plan.close * 100), num(c.close * 100), c.closeWorse)}
                        ${row('Cost to get one customer', rs(c.planPerCustomer), c.perCustomer === Infinity ? 'No sale' : rs(c.perCustomer), c.perCustomer > c.planPerCustomer * 1.15)}
                    </tbody>
                </table></div>
                <div class="verdict ${tone}"><h3>${title}</h3><p>${tip}</p></div>
                <p class="hint">The answer above now uses your real numbers.</p>
            </div>`;
        const text = `Last month against my plan from ${when(plan.date)}: one ${one} cost ${rs(c.cpl)} (plan ${rs(plan.cpl)}), ${num(c.close * 100)} out of 100 bought (plan ${num(plan.close * 100)}). ${title}.`;
        if (!checkinSeen) { checkinSeen = true; window.track('checkin_done', { business: type, result: c.key }); }
        return { html, text, key: c.key };
    }

    // Each saved month stays here, so the visitor can see if ads get cheaper
    function history(r) {
        if (!r.input.own) return '';
        const real = { spend: r.input.pastSpend, leads: r.input.pastLeads, customers: r.input.pastCustomers };
        const key = fromNumbers(type, real, PRESETS[type]), mine = months.filter(m => m.type === type);
        const cost = m => m.customers ? m.spend / m.customers : Infinity, show = m => m.customers ? rs(cost(m)) : 'No sale';
        const [was, now] = mine.slice(-2), gap = now ? cost(was) - cost(now) : 0;
        const trend = !Number.isFinite(gap) || Math.round(gap) === 0 ? '' : `<p>One customer now costs ${rs(Math.abs(gap))} ${gap > 0 ? 'less' : 'more'} than the time before.</p>`;
        return `<div class="checkin">
            ${key && key !== trouble ? `<div class="verdict warn"><h3>Your numbers show this problem</h3><p>${problem(key, type).label}. <button type="button" class="link-btn" data-switch="${key}">Use this for my plan</button></p></div>` : ''}
            ${mine.length ? `<h3>My months</h3><div class="table-wrap"><table>
                <thead><tr><th scope="col">Saved on</th><th scope="col">Ad money</th><th scope="col">Customers</th><th scope="col">Ad cost of one</th></tr></thead>
                <tbody>${mine.slice(-6).map(m => `<tr><th scope="row">${when(m.date)}</th><td>${rs(m.spend)}</td><td>${num(m.customers)}</td><td>${show(m)}</td></tr>`).join('')}</tbody></table></div>${trend}` : ''}
            <button type="button" class="plain-btn" data-save-month>Save last month's numbers</button>
            <p class="hint">Save them each month to see if your ads get cheaper. They stay on this device.</p>
        </div>`;
    }
    function saveMonth(r) {
        const d = new Date(), same = m => { const x = new Date(m.date); return m.type === type && x.getMonth() === d.getMonth() && x.getFullYear() === d.getFullYear(); };
        months = months.filter(m => !same(m)).concat({ date: +d, type, spend: r.input.pastSpend, leads: r.input.pastLeads, customers: r.input.pastCustomers }).slice(-36);
        store(LOG, months);
        window.track('save_month', { business: type, months: months.filter(m => m.type === type).length });
        render();
    }
    function loadReturn() {
        try {
            const s = JSON.parse(localStorage.getItem(STEPS));
            if (s && typeof s === 'object') for (const [k, v] of Object.entries(s)) if (v && Number.isFinite(v.start) && v.start <= Date.now() + DAY && Array.isArray(v.done)) steps[k] = { start: v.start, done: v.done.filter(x => typeof x === 'string') };
        } catch {}
        try {
            const m = JSON.parse(localStorage.getItem(LOG));
            if (Array.isArray(m)) months = m.filter(x => x && Object.hasOwn(PRESETS, x.type) && [x.date, x.spend, x.leads, x.customers].every(Number.isFinite));
        } catch {}
    }

    function render() {
        $('rest').hidden = !picked;
        $('restHint').hidden = picked;
        if (!picked) {                               // never show an answer for a business they did not choose
            body.innerHTML = '<div class="verdict empty"><h2>Your answer will show here</h2><p>Choose your business first.</p></div>';
            $('barText').innerHTML = '<span>Choose your business to see your answer</span>';
            $('resultBar').classList.add('empty');
            $('next').hidden = true;
            window.Contact.setPlan(null);
            return;
        }
        $('resultBar').classList.remove('empty');
        const r = calculate(read());
        $('next').hidden = !r.ok;
        document.querySelectorAll('.field').forEach(el => {
            const k = el.dataset.field, msg = (!r.ok && r.errors[k]) || '';
            $('e-' + k).textContent = msg;
            $('f-' + k).setAttribute('aria-invalid', msg ? 'true' : 'false');
            $('w-' + k).textContent = el.dataset.unit ? words(Number($('f-' + k).value)) : '';
        });
        if (!r.ok) {
            if ([...$('more').querySelectorAll('[aria-invalid="true"]')].some(i => !i.closest('[hidden]'))) $('more').open = true;
            $('barText').innerHTML = '<span>Fill in the boxes marked in red</span>';
            $('status').textContent = '';
            body.innerHTML = '<div class="verdict"><h2>Your answer will show here</h2><p>Fill in the boxes marked in red.</p></div>';
            window.Contact.setPlan(null);
            $('monthPlan').hidden = true;
            return;
        }
        let [html, text] = draw(r);
        const check = checkin(r);
        $('months').innerHTML = (check ? check.html : '') + history(r);
        if (check) { text = text + '\n' + check.text; }
        last = r;
        const heading = r.customers ? [rs(r.total), verdict(r)[1]] : ['', r.status === 'nosales' ? 'Do not spend more yet' : 'No money is left for ads'];
        $('barText').innerHTML = `${heading[0] ? `<b>${heading[0]} a month</b> ` : ''}<span>${heading[1]}</span>`;
        $('status').textContent = heading.join(' ').trim();
        body.innerHTML = html;
        const p = problem(trouble, type);
        if (p) text += `\nBiggest problem: ${p.label}`;
        drawMonth(r);
        planText = text;
        window.Contact.setPlan({ text, type, business: PRESETS[type].name, result: heading[1], status: r.status, sales: knowsSales(r) ? r.input.sales : 0, total: r.total || 0, checkin: check && check.key, problem: p ? p.label : '', problemKey: trouble });
        return r;
    }

    function save() {
        const input = read(), keep = { type, trouble, own: input.own, claimGst: input.claimGst, v: {} };
        FIELDS.forEach(k => { keep.v[k] = $('f-' + k).value; });
        try { localStorage.setItem(SAVE, JSON.stringify(keep)); } catch {}
    }
    function restore() {
        try {
            const s = JSON.parse(localStorage.getItem(SAVE));
            if (!s || !Object.hasOwn(PRESETS, s.type) || typeof s.v !== 'object') return false;
            picked = true;
            trouble = keysFor(s.type).includes(s.trouble) ? s.trouble : '';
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
        drawHelp();
        return render();
    }

    $('copyBtn').addEventListener('click', async e => {
        const btn = e.currentTarget;
        window.track('copy_plan', { business: type });
        try { await navigator.clipboard.writeText(planText + (unlocked && problem(trouble, type) ? '\n\n' + $('monthPlan').innerText : '')); btn.textContent = 'Copied'; }
        catch { btn.textContent = 'Could not copy'; }
        setTimeout(() => { btn.textContent = 'Copy this plan'; }, 2500);
    });
    $('pdfBtn').addEventListener('click', () => {
        window.track('save_pdf', { business: type });
        $('printDate').textContent = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
        window.print();
    });
    $('clearBtn').addEventListener('click', () => {
        try { localStorage.removeItem(SAVE); localStorage.removeItem(PLAN); localStorage.removeItem(OPEN); localStorage.removeItem(STEPS); localStorage.removeItem(LOG); } catch {}
        plan = null; steps = {}; months = []; opened.clear(); picked = false; $('welcome').hidden = true; trouble = ''; unlocked = false;
        form.reset(); load('salon'); refresh();
    });

    $('businessTypePills').addEventListener('click', e => { if (e.target.dataset.type) { picked = true; load(e.target.dataset.type); startSteps(); render(); save(); keepPlan(last); window.track('pick_business', { business: type }); } });
    $('problemPills').addEventListener('click', e => {
        const k = e.target.dataset.problem;
        if (!k) return;
        choose(k);
        $('problemPills').querySelector(`[data-problem="${k}"]`).focus({ preventScroll: true });
        window.track('pick_problem', { business: type, problem: k });
    });
    $('problemHelp').addEventListener('click', e => {
        const a = e.target.dataset.answer;
        if (!a) return;
        answers.push(a === 'yes');
        const d = diagnose(type, answers, { close: 1, visits: 1 });
        if (!d.key) { drawHelp(); $('problemHelp').querySelector('button').focus({ preventScroll: true }); return; }
        choose(d.key, d.grow ? 'Nothing big is wrong. To grow, more new people must know you.' : `Your biggest problem: <strong>${problem(d.key, type).label}</strong>.`);
        $('problemPills').querySelector(`[data-problem="${d.key}"]`).focus({ preventScroll: true });
        window.track('found_problem', { business: type, problem: d.key });
    });
    function useOwn() {
        form.elements.own.value = 'yes';
        $('more').open = true;
        $('welcome').hidden = true;
        ['pastSpend', 'pastLeads', 'pastCustomers'].forEach(k => { $('f-' + k).value = ''; });   // a new month needs new numbers
        refresh(); save();
        $('f-pastSpend').focus();
    }
    $('next').addEventListener('click', e => {
        const sw = e.target.closest('[data-switch]');
        if (!sw) return;
        choose(sw.dataset.switch);
        window.track('pick_problem', { business: type, problem: sw.dataset.switch });
        // Plan open: go to it. Not open yet: go to the form, which now names this plan
        const goTo = unlocked ? $('monthPlan') : $('ctaTitle');
        goTo.focus({ preventScroll: true });
        (unlocked ? goTo : goTo.closest('.cta-box')).scrollIntoView();
    });
    function noAds() {                               // no ad numbers to check, so the questions find the next problem
        $('welcome').hidden = true;
        form.elements.own.value = 'no';
        refresh(); choose('unsure');
        $('problemHelp').querySelector('button').focus({ preventScroll: true });
        $('problemHelp').scrollIntoView({ block: 'center' });
    }
    document.addEventListener('click', e => {
        if (e.target.closest('[data-use-own]')) useOwn();
        if (e.target.closest('[data-no-ads]')) noAds();
    });
    $('monthPlan').addEventListener('change', e => {
        const id = e.target.dataset.step;
        if (!id) return;
        const s = steps[stepKey()] || (steps[stepKey()] = { start: Date.now(), done: [] });
        s.done = e.target.checked ? [...new Set([...s.done, id])] : s.done.filter(x => x !== id);
        store(STEPS, steps);
        const box = $('monthPlan');
        $('doneText').textContent = `${box.querySelectorAll('[data-step]:checked').length} of ${box.querySelectorAll('[data-step]').length} done.`;
        window.track('tick_step', { business: type, step: id });
    });
    $('monthPlan').addEventListener('click', e => {
        if (e.target.id === 'calLink') window.track('add_reminder', { business: type });
        if (!e.target.closest('[data-go-problem]')) return;
        $('problemPills').firstElementChild.focus({ preventScroll: true });
        $('problemPills').closest('fieldset').scrollIntoView();
    });
    document.addEventListener('plan-unlocked', () => {
        unlocked = true;
        startSteps();
        try { localStorage.setItem(OPEN, '1'); } catch {}
        if (last) drawMonth(last);
        $('monthPlan').focus({ preventScroll: true });
        $('monthPlan').scrollIntoView();
    });
    form.addEventListener('submit', e => e.preventDefault());
    $('months').addEventListener('click', e => { if (e.target.closest('[data-save-month]')) { saveMonth(last); $('status').textContent = 'Saved'; } });
    body.addEventListener('click', e => {
        const btn = e.target.closest('[data-open-more]');
        if (!btn) return;
        $('more').open = true;
        $('f-' + (btn.dataset.openMore || 'margin')).focus({ preventScroll: true });
        $('more').scrollIntoView();
    });
    $('advice').addEventListener('toggle', e => { if (e.target.open) window.track('open_advice', { business: type }); });
    body.addEventListener('toggle', e => { if (e.target.id && !printing) opened[e.target.open ? 'add' : 'delete'](e.target.id); }, true);
    // The PDF always has the full plan
    let printing = false;
    window.addEventListener('beforeprint', () => { printing = true; body.querySelectorAll('details').forEach(d => { d.open = true; }); });
    window.addEventListener('afterprint', () => { body.querySelectorAll('details').forEach(d => { d.open = opened.has(d.id); }); setTimeout(() => { printing = false; }, 100); });
    let timer;
    form.addEventListener('input', () => {
        if (!picked) return;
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
    try { unlocked = localStorage.getItem(OPEN) === '1'; } catch {}
    loadPlan(); loadReturn();
    const restored = restore();
    if (!restored) load('salon');
    // Coming back: show this week's step, or ask for last month's numbers
    const ago = d => Math.floor((Date.now() - d) / DAY), days = n => n === 1 ? 'yesterday' : `${n} days ago`;
    const saved = months.filter(m => m.type === type).at(-1), mySteps = unlocked && trouble && steps[stepKey()];
    const since = Math.max(saved ? saved.date : 0, mySteps ? mySteps.start : plan ? plan.date : 0);
    let goal = '';
    if (restored && since && ago(since) >= CHECK_AFTER && (saved || mySteps || form.elements.own.value !== 'yes')) {
        goal = 'numbers';
        $('welcomeText').textContent = since === (saved && saved.date) ? `You last saved your numbers ${days(ago(since))}. How was the last month?` : `You made a plan ${days(ago(since))}, on ${when(since)}. How did it go?`;
        $('welcomeBtn').textContent = 'Put in my numbers';
        window.track('checkin_prompt', { business: type });
    } else if (restored && mySteps && ago(mySteps.start) >= 1 && ago(mySteps.start) < CHECK_AFTER) {
        goal = 'week';
        const n = week(mySteps.start, Date.now());
        $('welcomeText').textContent = `You are in week ${n} of your plan: "${problem(trouble, type).label}".`;
        $('welcomeBtn').textContent = 'See what to do this week';
        window.track('plan_return', { business: type, week: n });
    }
    $('welcome').hidden = !goal;
    $('welcomeNo').hidden = goal !== 'numbers';
    $('welcomeBtn').addEventListener('click', () => {
        if (goal === 'numbers') return useOwn();
        const w = $('monthPlan').querySelector('.now') || $('monthPlan');
        $('monthPlan').focus({ preventScroll: true });
        w.scrollIntoView({ block: 'center' });
    });
    refresh();
})();
