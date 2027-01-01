/* Maths and texts for the Google Review Helper. No page code here, so it can be tested with node --test. */
(function (root) {
    // Work in tenths (3.9 -> 39) so 4.2 - 3.9 is never 0.30000000000000027
    const tenths = n => Math.round(n * 10);

    // How many new reviews lift `count` reviews at `rating` up to `target`, if the new ones average `each` stars.
    // null = cannot be reached that way.
    function needed(rating, count, target, each = 5) {
        const r = tenths(rating), t = tenths(target), e = tenths(each);
        if (t <= r) return 0;
        if (e <= t) return null;
        return Math.ceil(count * (t - r) / (e - t));
    }
    // A profile with any lower review never reaches a true 5.0, but Google shows one decimal, so 4.95 should show as 5.0.
    // Google shows 4.9 for anything from 4.85 up to 4.95, so the answer is a range around `about`.
    function neededForFive(rating, count) {
        const r = tenths(rating);
        if (r >= 50) return { about: 0, least: 0, most: 0 };
        return { about: count * (99 - 2 * r), least: Math.max(1, count * (98 - 2 * r)), most: count * (100 - 2 * r) };
    }
    // Exact answer from the number of 4, 3, 2 and 1 star reviews. Goal 5 means "shows as 5.0".
    const lostStars = low => low[0] + 2 * low[1] + 3 * low[2] + 4 * low[3];
    function neededExact(count, low, goal) {
        const t = tenths(goal), lost = lostStars(low);
        const total = t === 50 ? lost * 20 : Math.ceil(lost * 10 / (50 - t));
        return Math.max(0, total - count);
    }
    const exactRating = (count, low) => 5 - lostStars(low) / count;
    // Average after adding reviews
    const after = (rating, count, stars) => (rating * count + stars.reduce((a, b) => a + b, 0)) / (count + stars.length);
    const show = n => (Math.round(n * 100) / 100).toFixed(2);

    // ---------- replies ----------
    // {hi} greeting, {shop} "at X" or "with us", {item} what they bought, {call} phone line, {sign} sign-off
    const REPLIES = [
        { id: 'happy', label: 'Happy review', tip: 'Mention one thing they wrote about. Don\'t add an offer or a discount here. They are already your customer.', texts: [
            '{hi} thank you for taking the time to write this. We are glad you liked {item}. I will share your words with the team. See you again soon.{sign}',
            '{hi} thank you. It makes our day to hear that {item} worked out well for you. We look forward to seeing you again{shop}.{sign}',
            '{hi} thank you for visiting{shop} and for your kind words about {item}. We will work to keep it that way.{sign}'] },
        { id: 'nowords', label: 'Low stars, no words', tip: 'You don\'t know the reason yet, so ask. Don\'t guess and don\'t argue.', texts: [
            '{hi} thank you for the rating. We would like to know what went wrong so we can fix it. {call}{sign}',
            '{hi} I am sorry your visit was not better. Please tell us what happened. {call}{sign}',
            '{hi} we want to do better than this. Could you tell us what we missed? {call}{sign}'] },
        { id: 'staff', label: 'Rude or careless staff', tip: 'Don\'t name the staff member in public, and don\'t defend them here. Talk to them first.', texts: [
            '{hi} thank you for telling us. I am sorry about how you were treated{shop}. That is not how we want to serve anyone. I will speak to the team about it. {call}{sign}',
            '{hi} I am sorry. You should have been treated with respect, and we did not do that. I am looking into it myself. {call}{sign}',
            '{hi} I am sorry about your experience with our staff. I would like to hear exactly what happened and put it right. {call}{sign}'] },
        { id: 'quality', label: 'Poor quality', tip: 'Offer to look at it. Promise a refund or a new piece only if you will really give it.', texts: [
            '{hi} I am sorry that {item} was not good enough. Please bring it to us or send a photo, and we will check it and tell you clearly what we can do. {call}{sign}',
            '{hi} thank you for letting us know. {Item} should have been better than this. We would like to check what went wrong. {call}{sign}',
            '{hi} I am sorry about the problem with {item}. We want to look at it and sort it out with you. {call}{sign}'] },
        { id: 'wait', label: 'Long wait or late', tip: 'Say what you will change only if you will really change it.', texts: [
            '{hi} I am sorry we kept you waiting. Your time matters, and we should have told you about the delay. {call}{sign}',
            '{hi} you are right, that was too long. I am sorry. We are checking what caused the delay so it does not happen to others. {call}{sign}',
            '{hi} I am sorry about the delay with {item}. We should have handled it better and kept you informed. {call}{sign}'] },
        { id: 'price', label: 'Price too high', tip: 'Explain the price in one line. Don\'t say "then go somewhere else", and don\'t offer a discount in public.', texts: [
            '{hi} thank you for the honest feedback. I understand that price matters. We are happy to explain what is included in {item} and show you other options. {call}{sign}',
            '{hi} thank you for telling us. We try to keep our prices clear and fair. If anything on your bill was not explained well, I would like to go through it with you. {call}{sign}',
            '{hi} I am sorry the price of {item} did not feel right. Next time, please tell us your budget first and we will show you what fits. {call}{sign}'] },
        { id: 'unknown', label: 'I can\'t find this customer', tip: 'It may be fake, but never call it fake in public. Stay polite, then report it to Google if it breaks the rules.', report: true, texts: [
            '{hi} we checked our records and could not find your visit. We may have missed it. Please share the date or bill number with us in private, and we will look into it. {call}{sign}',
            '{hi} we take every review seriously, but we could not match this one to a visit{shop}. Please contact us with the date, so we can check what happened. {call}{sign}',
            '{hi} we would like to help, but we cannot find this visit in our records. Is it possible you meant another business? If not, please get in touch with the date. {call}{sign}'] },
    ];

    const clean = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);
    // Fill a text. Empty answers never leave a gap or a bracket behind.
    function reply(id, version, a = {}) {
        const kind = REPLIES.find(r => r.id === id);
        const name = clean(a.name, 40), shop = clean(a.shop, 60), item = clean(a.item, 60), phone = clean(a.phone, 20), from = clean(a.from, 40);
        const thing = item ? 'the ' + item.replace(/^(the|our|your|my)\s+/i, '') : id === 'happy' ? 'your visit' : 'what you got from us';
        const fill = {
            hi: name ? `Hi ${name},` : 'Hello,',
            shop: shop ? ` at ${shop}` : ' with us',
            item: thing,
            Item: thing[0].toUpperCase() + thing.slice(1),
            call: phone ? `Please call me on ${phone}.` : 'Please call us or visit us and ask for the manager.',
            sign: from || shop ? `\n\n${[from, shop].filter(Boolean).join(', ')}` : '',
        };
        return kind.texts[version % kind.texts.length].replace(/\{(\w+)\}/g, (_, k) => fill[k]);
    }

    // ---------- asking for a review ----------
    const ASKS = [
        '{hi} thank you for visiting {shop}. Could you share your honest review on Google? Good or bad, it helps us improve. It takes about a minute: {link}',
        '{hi} this is {shop}. We would like to know how your visit went. Please write an honest review on Google when you have a minute: {link}\n\nThank you.',
        '{hi} thank you for choosing {shop}. Other customers read Google reviews before they visit. Would you tell them about your experience, in your own words? {link}',
    ];
    function ask(version, a = {}) {
        const name = clean(a.name, 40), shop = clean(a.shop, 60), link = clean(a.link, 300);
        const fill = { hi: name ? `Hi ${name},` : 'Hello,', shop: shop || '[your shop name]', link: link || '[your Google review link]' };
        return ASKS[version % ASKS.length].replace(/\{(\w+)\}/g, (_, k) => fill[k]);
    }
    // Is this a Google address? Returns '' when fine, or what to fix.
    function linkProblem(text) {
        const s = clean(text, 300);
        if (!s) return '';
        let u;
        try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch { return 'This does not look like a link.'; }
        const h = u.hostname.toLowerCase();
        const google = h === 'g.page' || h === 'maps.app.goo.gl' || h === 'share.google' || (h === 'goo.gl' && /^\/maps/.test(u.pathname)) || /^(www\.|search\.|maps\.)?google\.(com|co\.in|[a-z]{2})$/.test(h);
        return google ? '' : 'This is not a Google link. Copy the review link from your Google profile.';
    }

    const api = { needed, neededForFive, neededExact, exactRating, after, show, REPLIES, reply, ASKS, ask, linkProblem };
    if (typeof module !== 'undefined') module.exports = api; else root.ReviewHelper = api;
})(this);
