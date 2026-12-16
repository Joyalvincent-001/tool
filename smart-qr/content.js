/* What each QR can do, the details it needs, and the text stored inside the code. Kept apart so it can be tested. */
(function (root) {
    const bad = error => ({ error }), ok = text => ({ text });

    const FIELDS = {
        gurl: { label: 'Google link', type: 'url', placeholder: 'https://' },
        url: { label: 'Link', type: 'url', placeholder: 'https://' },
        yt: { label: 'YouTube link', type: 'url', placeholder: 'https://youtube.com/@yourchannel' },
        fb: { label: 'Facebook link', type: 'url', placeholder: 'https://facebook.com/yourpage' },
        insta: { label: 'Instagram name', placeholder: '@yourshop' },
        number: { label: 'Mobile number', type: 'tel', placeholder: '98765 43210', hint: 'Outside India, start with + and your country code.' },
        text: { label: 'Message the customer sends', max: 160, value: 'Hi, I scanned your QR code. I have a question.' },
        vpa: { label: 'UPI ID', placeholder: 'yourshop@okaxis' },
        payee: { label: 'Name on the account', max: 50 },
        amount: { label: 'Amount in ₹ (optional)', type: 'number', hint: 'Leave empty so the customer can type the amount.' },
        ssid: { label: 'Wi-Fi name', max: 32 },
        pass: { label: 'Wi-Fi password', max: 63, hint: 'Leave empty if your Wi-Fi has no password. It is never sent anywhere.' },
        email: { label: 'Email address', type: 'email', placeholder: 'hello@yourshop.com' },
        subject: { label: 'Email subject (optional)', max: 80 },
        person: { label: 'Name', max: 50 },
        org: { label: 'Business (optional)', max: 50 },
        mail: { label: 'Email (optional)', type: 'email' },
        site: { label: 'Website (optional)', type: 'url' },
        title: { label: 'Event name', max: 60 },
        start: { label: 'Starts', type: 'datetime-local' },
        end: { label: 'Ends', type: 'datetime-local' },
        where: { label: 'Place (optional)', max: 80 },
        note: { label: 'Text to show', max: 300 }
    };
    // group, button name, details needed, big line, small line, help text
    const KINDS = {
        review: ['Get customers', 'Google review', ['gurl'], 'How was your visit?', 'Scan to review us on Google', 'In your Google Business Profile, tap "Ask for reviews" and copy the link.'],
        whatsapp: ['Get customers', 'WhatsApp chat', ['number', 'text'], 'Ask us on WhatsApp', 'Scan to start a chat'],
        call: ['Get customers', 'Phone call', ['number'], 'Call us', 'Scan to call'],
        booking: ['Get customers', 'Book a visit', ['url'], 'Book your visit', 'Scan to choose a time', 'Paste the link to your booking page or form.'],
        offer: ['Get customers', 'Offer', ['url'], 'Today\'s offer', 'Scan to see it', 'Paste the link to your offer page or post.'],
        feedback: ['Get customers', 'Feedback form', ['url'], 'Tell us how we did', 'Scan to send feedback', 'A free Google Form works well here.'],
        menu: ['Show and sell', 'Menu or price list', ['url'], 'See our menu', 'Scan to open it on your phone', 'Paste a link to your menu page, photo or PDF. Make sure anyone can open it.'],
        catalogue: ['Show and sell', 'Products or photos', ['url'], 'See our work', 'Scan for photos', 'Paste a link to your catalogue, album or shop page.'],
        upi: ['Show and sell', 'UPI payment', ['vpa', 'payee', 'amount'], 'Pay here', 'Scan with any UPI app', 'Pay ₹1 to yourself first and check the name shown before you print.'],
        website: ['Show and sell', 'Website or any link', ['url'], 'Scan here', 'Open it on your phone'],
        instagram: ['Follow and find', 'Instagram', ['insta'], 'Follow us', 'Scan for our Instagram'],
        youtube: ['Follow and find', 'YouTube', ['yt'], 'Watch our videos', 'Scan for our YouTube'],
        facebook: ['Follow and find', 'Facebook', ['fb'], 'Follow us', 'Scan for our Facebook'],
        map: ['Follow and find', 'Directions', ['gurl'], 'Find us', 'Scan for directions', 'In Google Maps, open your shop, tap Share and copy the link.'],
        wifi: ['Help guests', 'Join Wi-Fi', ['ssid', 'pass'], 'Free Wi-Fi', 'Scan to connect'],
        contact: ['Help guests', 'Save contact', ['person', 'number', 'org', 'mail', 'site'], 'Save our number', 'Scan to add us to your contacts'],
        event: ['Help guests', 'Event', ['title', 'start', 'end', 'where'], 'You are invited', 'Scan to save the date'],
        email: ['Help guests', 'Email', ['email', 'subject'], 'Email us', 'Scan to write to us'],
        sms: ['Help guests', 'Text message', ['number', 'text'], 'Text us', 'Scan to send a message'],
        text: ['Help guests', 'Show text', ['note'], 'Scan here', 'Read it on your phone', 'For short notes such as care tips or house rules. Works without internet.']
    };

    function web(v) {
        let s = String(v || '').trim();
        if (!s || s === 'https://') return null;
        if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
        try { const u = new URL(s); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u : null; } catch { return null; }
    }
    function phone(v) {
        const s = String(v || '').trim(), n = s.replace(/\D/g, '');
        if (s.startsWith('+')) return n.length >= 8 && n.length <= 15 ? n : '';
        const local = n.replace(/^(0091|91|0)(?=\d{10}$)/, '');
        return /^[6-9]\d{9}$/.test(local) ? '91' + local : '';
    }
    const mailOk = v => /^[^\s@?&]+@[^\s@?&]+\.[a-z]{2,}$/i.test(v);
    const wifiText = s => String(s).replace(/([\x5c;,:"])/g, '\\$1');
    const card = s => String(s).replace(/([\x5c;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
    const on = (u, re) => u && re.test(u.hostname);

    function build(kind, raw) {
        const f = new Proxy(raw || {}, { get: (o, k) => String(o[k] == null ? '' : o[k]).trim() });
        const n = phone(f.number);
        switch (kind) {
            case 'review': case 'map': {
                const u = web(f.gurl);
                if (!u) return bad(kind === 'map' ? 'Paste your Google Maps link.' : 'Paste your Google review link.');
                return on(u, /(^|\.)(g\.page|goo\.gl|google\.[a-z]{2,3}(\.[a-z]{2})?)$/) ? ok(u.href) : bad('This is not a Google link.');
            }
            case 'youtube': { const u = web(f.yt); return on(u, /(^|\.)(youtube\.com|youtu\.be)$/) ? ok(u.href) : bad('Paste a YouTube link.'); }
            case 'facebook': { const u = web(f.fb); return on(u, /(^|\.)(facebook\.com|fb\.com|fb\.me)$/) ? ok(u.href) : bad('Paste a Facebook link.'); }
            case 'instagram': {
                const name = f.insta.replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
                return /^[a-z0-9._]{1,30}$/i.test(name) ? ok(`https://www.instagram.com/${name}/`) : bad('Enter your Instagram name, like @yourshop.');
            }
            case 'whatsapp': return n ? ok('https://wa.me/' + n + (f.text ? '?text=' + encodeURIComponent(f.text) : '')) : bad('Enter your WhatsApp number.');
            case 'call': return n ? ok('tel:+' + n) : bad('Enter your mobile number.');
            case 'sms': return n ? ok(`SMSTO:+${n}:${f.text}`) : bad('Enter your mobile number.');
            case 'email': return mailOk(f.email) ? ok('mailto:' + f.email + (f.subject ? '?subject=' + encodeURIComponent(f.subject) : '')) : bad('Enter your email address.');
            case 'upi': {
                if (!/^[a-z0-9._-]{2,256}@[a-z][a-z0-9]{1,63}$/i.test(f.vpa)) return bad('Enter your UPI ID, like yourshop@okaxis.');
                if (!f.payee) return bad('Enter the name on the account.');
                const a = Number(f.amount);
                if (f.amount && !(a >= 1 && a <= 100000)) return bad('Enter an amount from ₹1 to ₹1,00,000.');
                return ok(`upi://pay?pa=${f.vpa}&pn=${encodeURIComponent(f.payee)}${f.amount ? '&am=' + a.toFixed(2) : ''}&cu=INR`);
            }
            case 'wifi':
                if (!f.ssid) return bad('Enter your Wi-Fi name.');
                if (f.pass && f.pass.length < 8) return bad('A Wi-Fi password has at least 8 characters.');
                return ok(f.pass ? `WIFI:T:WPA;S:${wifiText(f.ssid)};P:${wifiText(f.pass)};;` : `WIFI:T:nopass;S:${wifiText(f.ssid)};;`);
            case 'contact': {
                if (!f.person) return bad('Enter a name.');
                if (!n) return bad('Enter your mobile number.');
                if (f.mail && !mailOk(f.mail)) return bad('Check the email address.');
                const site = web(f.site);
                if (f.site && !site) return bad('Check the website link.');
                return ok(['BEGIN:VCARD', 'VERSION:3.0', `N:;${card(f.person)};;;`, 'FN:' + card(f.person), f.org && 'ORG:' + card(f.org), 'TEL;TYPE=CELL:+' + n, f.mail && 'EMAIL:' + f.mail, site && 'URL:' + site.href, 'END:VCARD'].filter(Boolean).join('\r\n'));
            }
            case 'event': {
                if (!f.title) return bad('Enter the event name.');
                if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(f.start) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(f.end)) return bad('Choose when it starts and ends.');
                if (f.end <= f.start) return bad('The end must be after the start.');
                const t = v => v.slice(0, 16).replace(/[-:]/g, '') + '00';
                return ok(['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'SUMMARY:' + card(f.title), 'DTSTART:' + t(f.start), 'DTEND:' + t(f.end), f.where && 'LOCATION:' + card(f.where), 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n'));
            }
            case 'text': return f.note ? ok(f.note) : bad('Type the text to show.');
            default: { const u = web(f.url); return u ? ok(u.href) : bad('Enter a full link, like https://myshop.com/menu'); }
        }
    }
    const api = { build, phone, KINDS, FIELDS };
    if (typeof module !== 'undefined') module.exports = api; else root.QRContent = api;
})(this);
