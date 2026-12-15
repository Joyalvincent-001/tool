/*
 * Marketing budget maths. No page code here, so it can be tested with Node:
 *   node marketing-budget-calculator/calc.test.js
 *
 * Idea: a budget is right only if the profit from the customers it brings is
 * more than what it costs to win them. Percent of sales is shown, never used
 * to pick the budget.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.BudgetCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    const GST = 0.18;

    // Example numbers for each business, checked against Indian sources in December 2026.
    // They are starting guesses, not promises. visits is the average for ALL new customers,
    // and many never come back. noItc: these usually cannot claim the GST on ad bills.
    const KNOWN = ['Ads to people who already know you', 'Show an offer to people who messaged you, visited your page or watched your videos.'];
    const META = 'Instagram and Facebook ads to WhatsApp';
    const PRESETS = {
        salon: {
            name: 'Salon or beauty parlour', one: 'in one visit', noItc: true,
            sales: 300000, bill: 1000, margin: 55, visits: 2.2, goal: 25, max: 25000, fee: 5000, cpl: 100, close: 20,
            channels: [[META, 'Show real results and one clear offer, only to people near you.'], ['Google Search ads', 'For people already searching "near me".'], KNOWN],
            free: ['Complete your Google Business Profile and add new photos every week. It is free.', 'Ask every customer for a Google review the same day.', 'Message customers who have not visited in 60 days.']
        },
        clinic: {
            name: 'Dental or skin clinic', one: 'in one visit', noItc: true,
            rule: 'Doctors have advertising rules. Do not promise a cure or use patient photos to sell. Check with your medical or dental council first.',
            sales: 500000, bill: 2500, margin: 60, visits: 2, goal: 12, max: 40000, fee: 5000, cpl: 250, close: 12,
            channels: [['Google Search ads', 'For people already looking for a clinic near them.'], [META, 'Explain one common problem in simple words. Let people ask for an appointment.'], KNOWN],
            free: ['Complete your Google Business Profile with correct timings and phone number. It is free.', 'Call every new enquiry the same day and fix a time.', 'Remind patients one day before their visit.']
        },
        gym: {
            name: 'Gym or fitness studio', one: 'when they join (example: 3 months)', noItc: true,
            sales: 300000, bill: 3500, margin: 75, visits: 1.6, goal: 15, max: 35000, fee: 5000, cpl: 150, close: 10,
            channels: [[META, 'Offer one free trial day, only to people within a few kilometres.'], ['Google Search ads', 'For people searching "gym near me".'], KNOWN],
            free: ['Complete your Google Business Profile with photos, timings and fees. It is free.', 'Call every trial member the next day.', 'Message members 10 days before their plan ends.']
        },
        food: {
            name: 'Restaurant, cafe or bakery', one: 'on one bill', noItc: true,
            sales: 600000, bill: 700, margin: 55, visits: 3, goal: 50, max: 20000, fee: 5000, cpl: 60, close: 30,
            channels: [[META, 'Show one famous dish with the price, only to people who can reach you.'], ['Google Maps and Search ads', 'For people searching for food near them.'], KNOWN],
            free: ['Complete your Google Business Profile with your menu, prices and food photos. It is free.', 'Put a review QR code on every table and bill.', 'Send one weekend offer to customers who agreed to get messages.']
        },
        shop: {
            name: 'Clothing or local shop', one: 'in one visit',
            sales: 800000, bill: 1500, margin: 33, visits: 1.8, goal: 40, max: 30000, fee: 5000, cpl: 70, close: 20,
            channels: [[META, 'Show the product and the price, only to people who can reach your shop.'], ['Google Search ads', 'For people searching for the product in your town.'], KNOWN],
            free: ['Complete your Google Business Profile and add your products. It is free.', 'Put your items in the WhatsApp Business catalogue.', 'Save every buyer\'s number, with their permission, and tell them about new stock.']
        },
        stay: {
            name: 'Homestay or resort', one: 'for one stay',
            sales: 250000, bill: 8000, margin: 60, visits: 1, goal: 12, max: 30000, fee: 5000, cpl: 100, close: 8,
            channels: [[META, 'Show the room, the view and the price. Target the cities your guests come from.'], ['Google Search ads', 'For people searching for a stay in your area.'], KNOWN],
            free: ['Complete your Google Business Profile with room photos and a direct phone number. It is free.', 'Ask every guest for a Google review at checkout.', 'Offer past guests a direct booking price on WhatsApp.']
        },
        project: {
            name: 'Home interiors', one: 'for one project', big: true,
            sales: 1500000, bill: 600000, margin: 20, visits: 1, goal: 2, max: 60000, fee: 10000, cpl: 300, close: 2,
            channels: [['Instagram and Facebook lead ads', 'Show finished work. Ask for budget and place in the form, so you call the right people.'], ['Google Search ads', 'For people searching for your service in your district.'], KNOWN],
            free: ['Call every enquiry the same day. Slow calls waste the ad money.', 'Add finished projects to your Google Business Profile. It is free.', 'Ask past clients for one referral each.']
        },
        estate: {
            name: 'Builder or real estate', one: 'for one flat or villa', big: true,
            rule: 'Most projects need a RERA number before you advertise. Show the number in every ad.',
            sales: 10000000, bill: 5000000, margin: 12, visits: 1, goal: 1, max: 100000, fee: 15000, cpl: 500, close: 1,
            channels: [['Instagram and Facebook lead ads', 'Show the place, the price and the size. Ask for budget in the form.'], ['Google Search ads', 'For people searching for flats, villas or plots in your area.'], KNOWN],
            free: ['Call every enquiry within a few minutes. Fix a site visit on that call.', 'Ask every past buyer for one referral.', 'Post one video of the site every week.']
        },
        online: {
            name: 'Online store', one: 'for one order',
            sales: 500000, bill: 1300, margin: 40, visits: 1.3, goal: 60, max: 60000, fee: 10000, cpl: 450, close: 75,
            channels: [['Instagram and Facebook sales ads', 'Test three videos of one best-selling product first.'], ['Google Shopping ads', 'For people searching for the product by name.'], KNOWN],
            free: ['Confirm every cash on delivery order on WhatsApp before you ship.', 'Give a small benefit for paying online.', 'Message people who left items in the cart, if they agreed to get messages.']
        },
        coach: {
            name: 'Tuition or coaching centre', one: 'for one admission',
            sales: 300000, bill: 12000, margin: 60, visits: 1, goal: 6, max: 45000, fee: 5000, cpl: 200, close: 4,
            channels: [[META, 'Invite parents to one free demo class, only in your area.'], ['Google Search ads', 'For parents searching for classes near them.'], KNOWN],
            free: ['Hold one free demo class every month.', 'Ask each parent to tell one friend.', 'Call every enquiry the same day.']
        },
        service: {
            name: 'Consultant or B2B service', one: 'for one job',
            sales: 400000, bill: 25000, margin: 60, visits: 1, goal: 4, max: 45000, fee: 10000, cpl: 300, close: 5,
            channels: [['Google Search ads', 'For people already looking for your service.'], ['Instagram, Facebook or LinkedIn ads', 'Pick the one place where your buyers spend time.'], KNOWN],
            free: ['Ask your last five clients for a referral.', 'Post one real client result every week, with permission.', 'Follow up every old enquiry once.']
        }
    };

    const LIMITS = {
        sales: [1, 1e10], bill: [1, 1e9], margin: [1, 95], visits: [1, 365], goal: [1, 100000],
        max: [1, 1e9], fee: [0, 1e9], cpl: [0.1, 1e7], close: [0.1, 100],
        pastSpend: [1, 1e9], pastLeads: [1, 1e7], pastCustomers: [0, 1e7]
    };

    function check(input) {
        const errors = {};
        const need = ['sales', 'bill', 'margin', 'visits', 'goal', 'max', 'fee']
            .concat(input.own ? ['pastSpend', 'pastLeads', 'pastCustomers'] : ['cpl', 'close']);
        need.forEach(k => {
            const v = input[k], [lo, hi] = LIMITS[k];
            if (!Number.isFinite(v)) errors[k] = 'Enter a number.';
            else if (v < lo) errors[k] = lo < 1 && lo > 0 ? 'Must be more than 0.' : `Must be ${lo} or more.`;
            else if (v > hi) errors[k] = `Must be ${hi.toLocaleString('en-IN')} or less.`;
        });
        if (input.own && !errors.pastLeads && !errors.pastCustomers && input.pastCustomers > input.pastLeads) {
            errors.pastCustomers = 'Cannot be more than the number above.';
        }
        return errors;
    }

    // Split only when there are enough enquiries to tell which channel works.
    function shares(leads) {
        if (leads < 30) return [1];
        if (leads < 100) return [0.7, 0.3];
        return [0.55, 0.3, 0.15];
    }

    function calculate(input) {
        const errors = check(input);
        if (Object.keys(errors).length) return { ok: false, errors };
        if (input.own && input.pastCustomers === 0) return { ok: true, status: 'nosales', input };

        const cpl = input.own ? input.pastSpend / input.pastLeads : input.cpl;
        const close = input.own ? input.pastCustomers / input.pastLeads : input.close / 100;
        const tax = input.claimGst ? 1 : 1 + GST;
        const adPerCustomer = cpl * tax / close;

        const firstProfit = input.bill * input.margin / 100;
        const yearProfit = firstProfit * input.visits;

        const needed = input.goal * adPerCustomer + input.fee;
        const capped = needed > input.max;
        const total = capped ? input.max : needed;
        const adMoney = total - input.fee;               // includes GST when it cannot be claimed
        const base = { ok: true, input, cpl, close, tax, adPerCustomer, firstProfit, yearProfit, needed, capped };
        if (adMoney <= 0) return Object.assign(base, { status: 'nofunds' });

        const customers = adMoney / adPerCustomer;
        const leads = customers / close;
        const costPerCustomer = total / customers;
        const visitsToPayBack = costPerCustomer / firstProfit;

        let status = 'repeat';
        if (costPerCustomer <= firstProfit) status = 'profit';
        else if (costPerCustomer > yearProfit) status = 'loss';

        // What one number would have to be, with all others the same, to break even in 12 months
        const fixes = {};
        if (status === 'loss') {
            // Ads alone pay back, but the fixed agency cost is shared by too few customers
            if (adPerCustomer < yearProfit) {
                fixes.fee = customers * (yearProfit - adPerCustomer);
                fixes.customers = input.fee / (yearProfit - adPerCustomer);
                fixes.total = fixes.customers * adPerCustomer + input.fee;
            }
            const adAllowed = yearProfit - input.fee / customers;
            if (adAllowed > 0) fixes.cpl = adAllowed * close / tax;
            // Ad money stays the same, so a better close rate brings more customers
            const closeNeeded = total * close / (customers * yearProfit);
            if (closeNeeded <= 1) fixes.close = closeNeeded;
            fixes.bill = costPerCustomer / (input.margin / 100 * input.visits);
            fixes.visits = costPerCustomer / firstProfit;
        }

        const scene = (label, factor) => {
            const n = customers * factor;
            return { label, customers: n, sales: n * input.bill, first: n * firstProfit - total, year: n * yearProfit - total };
        };

        return Object.assign(base, {
            status, total, adMoney, customers, leads, costPerCustomer, visitsToPayBack, fixes,
            perDay: adMoney / tax / 30,
            shares: shares(leads),
            pctOfSales: total / input.sales * 100,
            pctOfProfit: total / (input.sales * input.margin / 100) * 100,
            // If 3 customers were expected and none came, that is about a 5% chance of bad luck
            stopAt: 3 * adPerCustomer / tax,
            scenes: [scene('Slow (half)', 0.5), scene('As planned', 1), scene('Good (25% more)', 1.25)]
        });
    }

    // Monthly check-in: last month's real ad numbers against the saved plan.
    // plan: { cpl, close, tax } from the plan made earlier. actual: { spend, leads, customers }.
    const WORSE = 1.15;   // more than 15% off the plan counts as a real gap
    function compare(plan, actual) {
        const ok = v => Number.isFinite(v) && v > 0;
        if (!plan || !ok(plan.cpl) || !ok(plan.close) || !ok(plan.tax) || !actual || !ok(actual.spend) || !ok(actual.leads)
            || !Number.isFinite(actual.customers) || actual.customers < 0 || actual.customers > actual.leads) return null;
        const cpl = actual.spend / actual.leads, close = actual.customers / actual.leads;
        const planPerCustomer = plan.cpl * plan.tax / plan.close;
        const perCustomer = actual.customers ? actual.spend * plan.tax / actual.customers : Infinity;
        const cplWorse = cpl > plan.cpl * WORSE, closeWorse = close * WORSE < plan.close;
        let key = 'onplan';
        if (!actual.customers) key = 'nosales';
        else if (cplWorse && closeWorse) key = 'both';
        else if (cplWorse) key = 'cpl';
        else if (closeWorse) key = 'close';
        else if (perCustomer * WORSE < planPerCustomer) key = 'better';
        return { key, cpl, close, perCustomer, planPerCustomer, cplWorse, closeWorse };
    }

    // Lead score for the follow-up sheet: who to call first.
    // lead: { sales, total, status, adsNow: 'Yes' | 'No' | 'Stopped', wants: 'call' | 'reminder' | 'both' }
    function score(lead) {
        let points = 0;
        const why = [];
        const sales = Number(lead.sales) || 0, total = Number(lead.total) || 0;
        if (sales >= 1e6) { points += 3; why.push('sales ₹10 lakh+'); }
        else if (sales >= 3e5) { points += 2; why.push('sales ₹3 lakh+'); }
        else if (sales >= 1e5) points += 1;
        if (total >= 15000) { points += 2; why.push('budget ₹15k+'); }
        else if (total >= 5000) points += 1;
        if (lead.adsNow === 'Yes') { points += 2; why.push('running ads'); }
        else if (lead.adsNow === 'Stopped') { points += 2; why.push('stopped ads'); }
        if (lead.status === 'loss' || lead.status === 'nosales') { points += 1; why.push('plan loses money'); }
        else if (lead.status === 'repeat') points += 1;
        if (lead.wants === 'call' || lead.wants === 'both') { points += 1; why.push('wants a call'); }
        const label = points >= 7 ? 'Hot' : points >= 4 ? 'Warm' : 'Cold';
        return { label, points, text: why.length ? `${label}: ${why.join(', ')}` : label };
    }

    return { PRESETS, GST, check, calculate, shares, compare, score };
});
