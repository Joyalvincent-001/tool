/* Words for each problem: the free first step and the first-month plan. The maths stays in calc.js. */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.ActionPlans = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    // label, first step (free to see), then weeks 1 to 3. Week 4 is the same for everyone.
    const BASE = {
        known: {
            label: 'People do not know my business',
            first: 'Make 3 short videos: your work, your price and why people choose you.',
            weeks: ['Make the 3 videos on your phone. Ask permission before you show a customer.',
                'Post them on Instagram and WhatsApp status. See which one gets the most messages.',
                'Make 2 more videos like the one that worked best.']
        },
        found: {
            label: 'People cannot find me on Google',
            first: 'Complete your Google Business Profile: correct category, phone, timings and 10 new photos. It is free.',
            weeks: ['Complete your Google Business Profile: correct category, phone, timings and 10 new photos.',
                'Ask your last 10 customers for an honest Google review. Reply to every review.',
                'Add each service or product to your profile, with a price if you can.']
        },
        ads: {
            label: 'I pay for ads but get no customers',
            first: 'Pause the ad. Check last month: did few people message, or did many message and few buy?',
            weeks: ['Pause the ad. Write down last month: money spent, people who messaged and people who bought.',
                'Few messages? Make a new video that shows the price and the place first. Many messages but few buyers? Reply faster and tell the price early.',
                'Run only one new ad, and show it only to people who can reach you.']
        },
        buy: {
            label: 'People message but do not buy',
            first: 'Reply in a few minutes and tell the price early.',
            weeks: ['Save quick replies in WhatsApp Business: price, photos, place and timings.',
                'Message everyone who asked last month and did not buy. Do it once, politely.',
                'Write down why each person said no. Fix the reason you hear most.']
        },
        back: {
            label: 'Customers do not come back',
            first: 'Save every customer\'s number, with their permission.',
            weeks: ['Start a customer list: name, number, date and what they bought. Ask permission first.',
                'Send one good offer on WhatsApp to old customers who said yes to messages.',
                'Before a customer leaves, ask for the next visit or order.']
        },
        returns: {                                  // online stores only
            label: 'Many parcels come back',
            first: 'Confirm every cash on delivery order on WhatsApp before you ship.',
            weeks: ['Confirm every cash on delivery order on WhatsApp before you ship.',
                'Give a small discount to people who pay online.',
                'Stop cash on delivery in places where most parcels come back.']
        },
        unsure: {
            label: 'I am not sure',
            first: 'Ask your next 10 customers: "How did you find us?"',
            weeks: ['Ask your next 10 customers how they found you. Write down every answer.',
                'Count how many people messaged this week, and how many bought.',
                'Few messages? More people must know you. Many messages but few buyers? Fix your replies and price first.']
        }
    };
    // Only what is different for that type of business
    const CHANGES = {
        salon: {
            back: { first: 'Before a customer leaves, fix the date of the next visit.',
                weeks: ['Before a customer leaves, fix the date of the next visit. Save the number, with permission.', 'Message customers who have not come in 60 days, if they agreed to get messages.', 'Give regular customers one small benefit, like every sixth haircut free.'] },
            buy: { label: 'People ask but do not book', first: 'Reply in a few minutes with the price and two free times.',
                weeks: ['Save quick replies in WhatsApp Business: price list, photos, place and free times.', BASE.buy.weeks[1].replace('buy', 'book'), BASE.buy.weeks[2]] }
        },
        shop: {
            known: { first: 'Make 3 short videos: your best products, the price and your shop.',
                weeks: ['Make 3 short videos: your best products, the price and your shop.', BASE.known.weeks[1], BASE.known.weeks[2]] },
            buy: { label: 'People ask or visit but do not buy', first: 'Ask each person who leaves without buying: "What were you looking for?"',
                weeks: ['Ask each person who leaves without buying what they were looking for. Write it down.', 'Reply on WhatsApp in a few minutes with the price, photo and sizes you have.', 'Stock the thing most people asked for, and tell them it is here.'] },
            back: { weeks: [BASE.back.weeks[0], 'Tell them about new stock on WhatsApp, if they said yes to messages.', 'Message them before Onam, Christmas, Eid or the wedding season with one clear offer.'] }
        },
        stay: {
            known: { first: 'Make 3 short videos: the room, the view and the food. Show the price.',
                weeks: ['Make 3 short videos: the room, the view and the food. Show the price.', BASE.known.weeks[1], BASE.known.weeks[2]] },
            ads: { weeks: [BASE.ads.weeks[0].replace('bought', 'booked'), 'Few messages? Make a new video that shows the room, the view and the price first. Many messages but few bookings? Reply faster with free dates.', 'Run only one new ad. Show it in the cities your guests come from.'] },
            buy: { label: 'People ask but do not book', first: 'Reply in a few minutes with free dates, the full price and room photos.',
                weeks: ['Save one quick reply in WhatsApp Business: full price, room photos, food and the map.', 'If their dates are full, offer two other dates in the same chat.', 'Message people who asked and whose dates are still coming. Do it once, politely.'] },
            found: { first: 'Complete your Google Business Profile with 10 room photos, your phone number and your prices. It is free.',
                weeks: ['Complete your Google Business Profile with 10 room photos, your phone number and your prices.', BASE.found.weeks[1].replace('customers', 'guests'), 'Use the same photos, name and phone number on every booking site you are on.'] },
            back: { label: 'Guests do not come back', first: 'Save every guest\'s number, with their permission.',
                weeks: ['Start a guest list: name, number and date of stay. Ask permission first.', 'Send past guests who said yes a direct booking price on WhatsApp.', 'At checkout, ask guests to tell one friend about you.'] }
        },
        project: {
            found: { weeks: [BASE.found.weeks[0], 'Ask your last 5 clients for an honest Google review. Reply to every review.', 'Add photos of each finished work to your profile.'] },
            known: { first: 'Make 3 short videos of finished work. Show before, after and the cost.',
                weeks: ['Make 3 short videos of finished work, with the owner\'s permission. Show before, after and the cost.', BASE.known.weeks[1], BASE.known.weeks[2]] },
            ads: { weeks: [BASE.ads.weeks[0].replace('bought', 'gave you work'), 'Few messages? Show one finished work with its cost. Many messages but no work? Ask for budget and place in the form.', 'Run only one new ad, only in the places where you can work.'] },
            buy: { label: 'People ask but do not give me the work', first: 'Call every person the same day. Ask for their place, budget and start date.',
                weeks: ['Call every person the same day. Ask for their place, budget and start date.', 'Call everyone who got a quote in the last 3 months and did not decide.', 'Send each quote with photos of one finished work like theirs.'] },
            back: { label: 'Old clients do not send new people', first: 'Ask each past client to tell one friend about you.',
                weeks: ['Make a list of your past clients. Call 5 of them and ask how the work is holding up.', 'Ask each happy client for one name who is planning a similar work.', 'Take new photos of 2 finished works, with permission, and send them to past clients.'] }
        },
        online: {
            known: { first: 'Make 3 short videos of your best product in use, with the price.',
                weeks: ['Make 3 short videos of your best product in use, with the price.', 'Post them on Instagram. See which one brings the most orders.', BASE.known.weeks[2]] },
            ads: { first: 'Pause the ad. Check last month: did few people visit, or did many visit and few order?',
                weeks: ['Pause the ad. Write down last month: money spent, orders, and orders delivered and paid.', 'Few visits? Make a new video of the product in use. Many visits but few orders? Show the full price and delivery time on the product page.', 'Run only one new ad, for your best product.'] },
            found: { label: 'People cannot find my store on Google', first: 'Add your products to Google Merchant Center. Free listings do not cost money.',
                weeks: ['Add your products to Google Merchant Center and turn on free listings.', 'Write clear product names: what it is, colour, size and material.', 'Ask buyers for an honest review with a photo.'] },
            buy: { label: 'People visit but do not order', first: 'Show the full price, delivery time and return rule on every product page.',
                weeks: ['Show the full price, delivery time and return rule on every product page.', 'Place a test order on your own phone. Fix every slow or confusing step.', 'Message people who left items in the cart, if they agreed to get messages.'] },
            back: { weeks: [BASE.back.weeks[0], BASE.back.weeks[1], 'Put a small card in each parcel with an offer for the next order.'] }
        },
        clinic: {
            found: { weeks: [BASE.found.weeks[0], 'Reply politely to every Google review. Never write about a patient\'s treatment.', 'Add each treatment to your profile in simple words.'] },
            known: { first: 'Make 3 short videos that explain one common problem in simple words.', weeks: ['Make the 3 videos. Teach, do not promise a cure. Do not show patients.', BASE.known.weeks[1], BASE.known.weeks[2]] },
            ads: { first: 'Pause the ad. Check last month: did few people call, or did many call and few book?',
                weeks: ['Pause the ad. Write down last month: money spent, people who called and people who came.', 'Few calls? Make a new video about one common problem. Many calls but few bookings? Call back the same day and offer two times.', BASE.ads.weeks[2]] },
            buy: { label: 'People ask but do not book', first: 'Call every person the same day and offer two times to choose from.', weeks: ['Call every person the same day and offer two times to choose from.', 'Send a WhatsApp reminder one day before each appointment.', 'Call people who missed their appointment and give a new time.'] },
            back: { label: 'Patients do not come back', first: 'Before a patient leaves, fix the date of the next check-up.', weeks: ['Before a patient leaves, fix the date of the next check-up.', 'Message patients whose check-up is due, if they agreed to get messages.', 'Call patients who stopped a treatment in the middle.'] }
        },
        gym: {
            known: { first: 'Make 3 short videos: the gym, a trainer teaching one exercise, and the fees.',
                weeks: ['Make 3 short videos: the gym, a trainer teaching one exercise, and the fees.', BASE.known.weeks[1], BASE.known.weeks[2]] },
            found: { weeks: [BASE.found.weeks[0], BASE.found.weeks[1].replace('customers', 'members'), 'Add your fees, class timings and trainers to your profile.'] },
            buy: { label: 'People ask but do not join', first: 'Offer one free trial day and fix the time in the same chat.', weeks: ['Offer one free trial day and fix the time in the same chat.', 'Call every trial member the next day. Ask what they want to achieve.', 'Message everyone who tried last month and did not join. Do it once.'] },
            back: { label: 'Members stop after a few months', first: 'Message every member who has not come for 7 days.', weeks: ['Message every member who has not come for 7 days.', 'Check progress with each new member after 2 weeks.', 'Talk about renewal 10 days before the plan ends.'] }
        },
        food: {
            known: { first: 'Make 3 short videos of your best dish, with the price and the place.', weeks: ['Make 3 short videos of your best dish, with the price and the place.', BASE.known.weeks[1], BASE.known.weeks[2]] },
            found: { first: 'Complete your Google Business Profile with menu, prices, timings and 10 food photos. It is free.', weeks: ['Complete your Google Business Profile with menu, prices, timings and 10 food photos.', 'Put a review QR code on every table. Reply to every review.', 'Check your pin on Google Maps. Make sure it opens at your door.'] },
            ads: { first: 'Pause the ad. Check last month: did more people come because of it?',
                weeks: ['Pause the ad. Ask every customer this week how they found you.', 'Make one new video of one dish, with the price, the place and an offer to show at the counter.', 'Run only that ad, only to people near you. Count how many show the offer.'] },
            back: { first: 'Give a small offer for the next visit with each bill.',
                weeks: ['Give a small offer for the next visit with each bill. Put a last date on it.', 'Save the numbers of customers who say yes. Send one weekend offer.', 'Ask 10 regular customers what they would like to see on the menu.'] },
            buy: { label: 'People see us but do not come', first: 'Make one clear offer with a price and a last date.', weeks: ['Make one clear offer with a price and a last date.', 'Post it on Instagram, WhatsApp status and your Google profile.', 'Ask each person who used the offer where they saw it.'] }
        },
        estate: {
            found: { weeks: [BASE.found.weeks[0], 'Ask your last 5 buyers for an honest Google review. Reply to every review.', 'Add each project to your profile with photos and its RERA number.'] },
            known: { first: 'Make 3 short videos: the site, the price and the places near it. Show the RERA number.',
                weeks: ['Make 3 short videos: the site, the price and the places near it. Show the RERA number.', BASE.known.weeks[1], BASE.known.weeks[2]] },
            ads: { weeks: [BASE.ads.weeks[0].replace('bought', 'visited the site'), 'Few messages? Show the price, size and place first. Many messages but few site visits? Ask for budget in the form and call faster.', 'Run only one new ad. Show it where your buyers live, even if that is another city or country.'] },
            buy: { label: 'People ask but do not visit the site', first: 'Call within a few minutes and fix a site visit on that call.', weeks: ['Call within a few minutes. Ask for budget, place and when they want to buy.', 'Call every enquiry from the last 3 months and offer two site visit times.', 'After each site visit, call the next day and ask what is stopping them.'] },
            back: { label: 'Past buyers do not send new people', first: 'Ask every past buyer for one referral.', weeks: ['Call past buyers. Ask how the home is and if anything is pending.', 'Ask each happy buyer for one name who wants to buy.', 'Share one site progress video with past buyers and old enquiries.'] }
        },
        coach: {
            found: { weeks: [BASE.found.weeks[0], 'Ask 10 parents for an honest Google review. Reply to every review.', 'Add each class, its timing and its fee to your profile.'] },
            ads: { weeks: [BASE.ads.weeks[0].replace('bought', 'joined'), 'Few messages? Show a teacher and the free demo class. Many messages but few join? Call each parent the same day.', 'Run only one new ad, only in your area, a few weeks before classes start.'] },
            known: { first: 'Make 3 short videos: one good lesson, one teacher and the place.', weeks: ['Make the 3 videos. Ask parents before you show a student.', BASE.known.weeks[1], BASE.known.weeks[2]] },
            buy: { label: 'Parents ask but do not join', first: 'Invite each parent to one free demo class.', weeks: ['Invite each parent to one free demo class.', 'Call every parent the day after the demo class.', 'Write down why each parent said no. Fix the reason you hear most.'] },
            back: { label: 'Students do not continue', first: 'Call each parent once a month about the student\'s progress.', weeks: ['Call each parent and share one thing the student did well.', 'Ask each parent to tell one friend about your class.', 'Tell present students about the next batch before others.'] }
        },
        service: {
            found: { weeks: [BASE.found.weeks[0], 'Ask your last 5 clients for an honest Google review. Reply to every review.', 'Add each service to your profile in simple words.'] },
            known: { first: 'Make 3 short videos: one problem you solve, how you work and one real result.',
                weeks: ['Make the 3 videos. Ask the client before you show a result.', 'Post them where your buyers spend time, like LinkedIn or Instagram. See which one gets the most messages.', BASE.known.weeks[2]] },
            ads: { weeks: [BASE.ads.weeks[0].replace('bought', 'hired you'), 'Few messages? Say clearly who you help and the price. Many messages but nobody hires you? Call them the same day.', 'Run only one new ad, for one service.'] },
            buy: { label: 'People ask but do not hire me', first: 'Call back the same day. Ask what they need, then tell the price.', weeks: ['Write one clear page or message: what you do, who it is for and the price.', BASE.buy.weeks[1], BASE.buy.weeks[2]] },
            back: { label: 'Clients do not stay or send others', first: 'Ask your last five clients for one name each.',
                weeks: ['Call your last five clients. Ask what helped and what did not.', 'Ask each happy client for one name who needs the same help.', 'Offer clients a simple next step before the current work ends.'] }
        }
    };
    const KEYS = Object.keys(BASE);
    const keysFor = type => KEYS.filter(k => k !== 'returns' || type === 'online');

    // "I am not sure": up to 4 yes/no questions find the problem. Free leaks come before paid ads.
    const ONLINE = {
        many: 'Do enough people visit your store?',
        google: 'Search your product on Google. Can you see your store?',
        buy: 'Do enough of them order?',
        parcels: 'Do many cash on delivery parcels come back?'
    };
    function question(id, type, close, visits) {
        if (type === 'online' && ONLINE[id]) return ONLINE[id];
        if (id === 'many') return 'Do enough new people message, call or visit you?';
        if (id === 'google') return 'Search your type of business and your town on Google. Can you see your business?';
        if (id === 'buy') return type === 'food' ? 'Do enough of them come and eat?' : `If 100 people ask, do at least ${Math.max(1, Math.round(close))} buy?`;
        return visits > 1 ? 'Do enough customers come back?' : 'Do old customers send you new people?';
    }
    function diagnose(type, answers, info) {       // answers: list of true or false
        const path = { many: ['buy', 'google'], google: ['=known', '=found'], buy: [type === 'online' ? 'parcels' : 'back', '=buy'], parcels: ['=returns', 'back'], back: ['=grow', '=back'] };
        let at = 'many';
        for (const yes of answers) {
            at = path[at][yes ? 0 : 1];
            if (at[0] === '=') return { key: at === '=grow' ? 'known' : at.slice(1), grow: at === '=grow' };
        }
        return { ask: question(at, type, info.close, info.visits) };
    }

    // What last month's real ad numbers say. Under 20 messages is too few to judge.
    function fromNumbers(type, real, guess) {
        if (!(real.leads >= 20)) return null;
        if (real.customers / real.leads * 100 < guess.close * 0.7) return type === 'online' ? 'returns' : 'buy';
        if (real.spend / real.leads > guess.cpl * 1.3) return 'ads';
        return null;
    }
    // Ads only bring profit later here, so they are a waste while customers do not return
    const leaks = (key, status) => key === 'back' && status === 'repeat';

    const DAY = 864e5;
    function week(start, now) { return Math.min(5, Math.floor(Math.max(0, now - start) / (7 * DAY)) + 1); }   // 5 = the month is over

    function problem(key, type) {
        if (!Object.hasOwn(BASE, key) || (key === 'returns' && type !== 'online')) return null;
        return Object.assign({ key }, BASE[key], (CHANGES[type] || {})[key]);
    }

    // ads: 'start' | 'running' (already on, so keep it on) | 'leak' (customers do not return) | 'small' (too little money) | 'loss' | 'nofunds' | 'nosales'
    const NO_ADS = {
        leak: 'Do not start paid ads yet. You make money only when customers come back, so fix that first.',
        small: 'Do not start paid ads yet. The money is too little. Save it for next month.',
        loss: 'Do not start paid ads yet. With these numbers, ads will lose money. Fix this first, then check again.',
        nofunds: 'Do not start paid ads yet. No money is left for ads after videos and agency.',
        nosales: 'Stop the ads for now. First find out why nobody bought last month.'
    };
    function month(key, type, ads) {
        const p = problem(key, type);
        if (!p) return null;
        const start = ads.mode === 'start', running = ads.mode === 'running';
        const rule = `${ads.daily} Stop if you spend ${ads.stopAt} and nobody buys.`;
        const first = [{ id: 'p1', text: p.weeks[0] }], third = [{ id: 'p3', text: p.weeks[2] }];
        if (start) third.push({ id: 'ads', text: `Start ads: ${ads.channel}. ${rule}` });
        else first.push(running ? { id: 'ads', text: `Keep your best ad on. ${rule}` } : { id: 'ads', text: NO_ADS[ads.mode] });
        return [
            { title: 'Week 1', items: first },
            { title: 'Week 2', items: [{ id: 'p2', text: p.weeks[1] }] },
            { title: 'Week 3', items: third },
            { title: 'Week 4', items: start || running
                ? [{ id: 'count', text: 'Count three things: money spent, people who messaged, and people who bought.' }, { id: 'back', text: 'Come back to this page and put in your real numbers.' }]
                : [{ id: 'count', text: 'Count three things: people who asked, people who bought, and old customers who came back.' }, { id: 'back', text: 'Come back to this page. See if you are ready for ads now.' }] }
        ];
    }
    return { KEYS, keysFor, problem, month, diagnose, fromNumbers, leaks, week };
});
