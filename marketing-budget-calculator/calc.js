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

    // Example numbers for each business. They are starting guesses, not promises.
    const PRESETS = {
        salon: {
            name: 'Salon, clinic or gym',
            sales: 300000, bill: 1200, margin: 60, visits: 4, goal: 25, max: 25000, fee: 5000,
            cpl: 120, close: 25,
            channels: [
                ['Instagram and Facebook ads to WhatsApp', 'Show real results and one clear offer, only to people near you.'],
                ['Google Search ads', 'For people already searching "near me".'],
                ['Ads to people who already know you', 'Show an offer to people who messaged you, visited your page or watched your videos.']
            ],
            free: ['Complete your Google Business Profile and add new photos every week. It is free.', 'Ask every happy customer for a Google review the same day.', 'Message customers who have not visited in 60 days.']
        },
        shop: {
            name: 'Local shop or showroom',
            sales: 800000, bill: 1800, margin: 30, visits: 2, goal: 30, max: 30000, fee: 5000,
            cpl: 80, close: 20,
            channels: [
                ['Instagram and Facebook ads to WhatsApp', 'Show the product and the price, only to people who can reach your shop.'],
                ['Google Search ads', 'For people searching for the product in your town.'],
                ['Ads to people who already know you', 'Show an offer to people who messaged you, visited your page or watched your videos.']
            ],
            free: ['Complete your Google Business Profile and add your products. It is free.', 'Put your items in the WhatsApp Business catalogue.', 'Save every buyer\'s number, with their permission, and tell them about new stock.']
        },
        stay: {
            name: 'Homestay or resort',
            sales: 250000, bill: 6000, margin: 50, visits: 1, goal: 12, max: 25000, fee: 5000,
            cpl: 100, close: 10,
            channels: [
                ['Instagram and Facebook ads to WhatsApp', 'Show the room, the view and the price. Target the cities your guests come from.'],
                ['Google Search ads', 'For people searching for a stay in your area.'],
                ['Ads to people who already know you', 'Show an offer to people who messaged you, visited your page or watched your videos.']
            ],
            free: ['Complete your Google Business Profile with room photos and a direct phone number. It is free.', 'Ask every guest for a Google review at checkout.', 'Offer past guests a direct booking price on WhatsApp.']
        },
        project: {
            name: 'Interiors, builder or big project',
            sales: 1500000, bill: 400000, margin: 22, visits: 1, goal: 2, max: 50000, fee: 10000,
            cpl: 350, close: 3,
            channels: [
                ['Instagram and Facebook lead ads', 'Show finished work. Ask for budget and place in the form to filter enquiries.'],
                ['Google Search ads', 'For people searching for your service in your district.'],
                ['Ads to people who already know you', 'Show an offer to people who messaged you, visited your page or watched your videos.']
            ],
            free: ['Call every enquiry the same day. Slow calls waste the ad money.', 'Add finished projects to your Google Business Profile. It is free.', 'Ask past clients for one referral each.']
        },
        online: {
            name: 'Online store',
            sales: 500000, bill: 1200, margin: 45, visits: 1.5, goal: 60, max: 60000, fee: 10000,
            cpl: 500, close: 75,
            channels: [
                ['Instagram and Facebook sales ads', 'Test three videos of one best-selling product first.'],
                ['Google Shopping ads', 'For people searching for the product by name.'],
                ['Ads to people who already know you', 'Show an offer to people who messaged you, visited your page or watched your videos.']
            ],
            free: ['Confirm every cash on delivery order on WhatsApp before you ship.', 'Give a small benefit for paying online.', 'Message people who left items in the cart.']
        },
        service: {
            name: 'Services, coaching or B2B',
            sales: 400000, bill: 25000, margin: 60, visits: 1, goal: 4, max: 40000, fee: 10000,
            cpl: 300, close: 8,
            channels: [
                ['Google Search ads', 'For people already looking for your service.'],
                ['Instagram, Facebook or LinkedIn ads', 'Pick the one place where your buyers spend time.'],
                ['Ads to people who already know you', 'Show an offer to people who messaged you, visited your page or watched your videos.']
            ],
            free: ['Ask your last five clients for a referral.', 'Post one real client result every week.', 'Follow up every old enquiry once.']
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

    return { PRESETS, GST, check, calculate, shares };
});
