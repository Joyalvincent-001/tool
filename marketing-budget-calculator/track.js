/*
 * Visit counting for the calculator. Sends which buttons people use.
 * Never sends sales, profit, names or phone numbers to Google or Meta.
 *   Google Analytics: runs unless the visitor taps "No thanks".
 *   Meta Pixel: loads only after the visitor taps "OK".
 */
(function () {
    const GA = 'G-SEYXMTF669', PIXEL = '2120930252076963', KEY = 'jv-tracking';
    const LIVE = ['tool-rho-six.vercel.app', 'tools.joyalvincent.com'].includes(location.hostname);
    const PIXEL_EVENTS = { used_calculator: 'UsedCalculator', callback_sent: 'Lead', whatsapp_click: 'Contact' };
    const STANDARD = ['Lead', 'Contact'];
    const log = window.trackLog = [];     // lets you see events while testing on your own computer
    const notice = document.getElementById('trackNotice');
    let choice = null, pixelOn = false;
    try { choice = localStorage.getItem(KEY); } catch {}

    function add(src) {
        if (!LIVE) return;
        const s = document.createElement('script');
        s.async = true; s.src = src;
        document.head.appendChild(s);
    }
    function startAnalytics() {
        window.dataLayer = window.dataLayer || [];
        window.gtag = function () { window.dataLayer.push(arguments); };
        // Visit counting only. Google's ad features stay off until the visitor taps OK.
        gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
        if (choice === 'yes') allowAds();
        gtag('js', new Date());
        gtag('config', GA, { allow_google_signals: false, allow_ad_personalization_signals: false });
        add('https://www.googletagmanager.com/gtag/js?id=' + GA);
    }
    function allowAds() { gtag('consent', 'update', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' }); }
    function startPixel() {
        if (pixelOn) return;
        pixelOn = true;
        const f = window.fbq = function () { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); };
        window._fbq = f; f.push = f; f.loaded = true; f.version = '2.0'; f.queue = [];
        fbq('set', 'autoConfig', false, PIXEL);    // stop it reading buttons and forms by itself
        fbq('init', PIXEL);
        fbq('track', 'PageView');
        add('https://connect.facebook.net/en_US/fbevents.js');
    }

    window.track = function (name, details) {
        if (choice === 'no') return;
        log.push([name, details || {}]);
        try {
            if (window.gtag) gtag('event', name, details || {});
            if (pixelOn && PIXEL_EVENTS[name]) fbq(STANDARD.includes(PIXEL_EVENTS[name]) ? 'track' : 'trackCustom', PIXEL_EVENTS[name]);
        } catch {}                                 // an ad blocker must never break the tool
    };

    function decide(value) {
        choice = value;
        try { localStorage.setItem(KEY, value); } catch {}
        notice.hidden = true;
        document.body.classList.remove('has-notice');
        window['ga-disable-' + GA] = value === 'no';
        if (value === 'yes') {
            if (!window.gtag) startAnalytics(); else allowAds();
            startPixel();
        } else if (pixelOn) location.reload();       // the only sure way to unload it
    }
    notice.addEventListener('click', e => { if (e.target.dataset.choice) decide(e.target.dataset.choice); });
    document.getElementById('trackChange').addEventListener('click', () => { notice.hidden = false; document.body.classList.add('has-notice'); notice.querySelector('button').focus(); });

    if (choice !== 'no') startAnalytics();
    if (choice === 'yes') startPixel();
    if (!choice) { notice.hidden = false; document.body.classList.add('has-notice'); }
})();
