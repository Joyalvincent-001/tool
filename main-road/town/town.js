(function () {
    const { $, el, get } = window.Circle, { picker, saved, label } = window.Places;
    const FOLLOW = 'jv-main-road-follow';
    const track = (name, details) => { if (window.track) window.track(name, details); };
    let follows = [], data = null, mine = false, asked = 0;
    try { follows = JSON.parse(localStorage.getItem(FOLLOW)) || []; } catch {}
    const isFollowed = no => follows.includes(no);
    function toggle(no) {
        follows = isFollowed(no) ? follows.filter(x => x !== no) : [...follows, no];
        try { localStorage.setItem(FOLLOW, JSON.stringify(follows)); } catch {}
        if (isFollowed(no)) track('main_road_follow');
        draw();
    }
    const today = new Date(Date.now() + 198e5).toISOString().slice(0, 10);
    function when(p) {
        const d = new Date(p.day + 'T00:00:00'), box = el('div', p.day === today ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }), 'when');
        if (p.time) box.append(el('small', p.time));
        return box;
    }
    function followButton(no, name) {
        const b = el('button', isFollowed(no) ? 'Following' : 'Follow', 'follow'); b.type = 'button';
        b.setAttribute('aria-pressed', String(isFollowed(no))); b.setAttribute('aria-label', `Follow ${name}`);
        b.addEventListener('click', () => toggle(no)); return b;
    }

    function draw() {
        if (!data) return;
        const place = data.place, posts = data.posts.filter(p => !mine || isFollowed(p.shopNo));
        $('showAll').setAttribute('aria-pressed', String(!mine)); $('showMine').setAttribute('aria-pressed', String(mine));
        $('posts').replaceChildren(...posts.map(p => {
            const li = el('li'), body = el('span'); body.append(el('b', p.title), el('small', [p.shop, p.details].filter(Boolean).join('. ')));
            li.append(when(p), body, followButton(p.shopNo, p.shop)); return li;
        }));
        $('noPosts').hidden = posts.length > 0;
        $('noPostsText').textContent = mine ? (follows.length ? 'No posts from the shops you follow yet.' : 'You don\'t follow any shops yet. Tap Follow on a shop below.') : 'No offers or events posted for the next 30 days yet.';
        $('shopsHead').textContent = `Shops in ${place.town}`;
        const shops = [...data.shops].sort((a, b) => b.circle - a.circle);          // order never changes when Follow is tapped
        $('shops').replaceChildren(...shops.map(s => {
            const li = el('li'); li.append(el('b', s.name), el('small', `${s.kind}, ${s.area}`));
            if (s.circle) li.append(el('span', 'Coin circle', 'tag coin'));
            if (s.about) li.append(el('p', s.about));
            li.append(followButton(s.no, s.name)); return li;
        }));
        $('noShops').hidden = data.shops.length > 0;
        $('share').href = 'https://wa.me/?text=' + encodeURIComponent(`Shops in ${place.town} can list for free on Main Road and post their offers: https://tools.joyalvincent.com/main-road/shops/`);
        $('coinBox').hidden = !data.open; $('coinTown').textContent = place.town;
    }

    async function load(place) {
        data = null; $('board').hidden = true;
        if (!place) { $('status').textContent = ''; $('head').textContent = 'What\'s on near you'; $('kicker').textContent = 'Pick your town'; return; }
        saved.set(place);
        $('kicker').textContent = label(place); $('head').textContent = `What's on in ${place.town}`;
        if (place.state !== 'Kerala') { $('status').textContent = `Main Road isn't in ${place.state} yet. We're starting in Kerala. Shops can join the waiting list now.`; return; }
        $('status').textContent = 'Loading...';
        const n = ++asked, r = await get(place);
        if (n !== asked) return;                                   // a newer choice is loading
        if (!r.ok) { $('status').textContent = 'The board didn\'t load. Check your internet and pick the town again.'; return; }
        $('status').textContent = '';
        data = { ...r, place }; draw(); $('board').hidden = false;
        track('main_road_town', { district: place.district });
    }

    const p = picker({ state: 'state', district: 'district', town: 'town', other: 'other', otherBox: 'otherBox', districtLabel: 'districtLabel', townLabel: 'townLabel' }, load);
    const q = new URLSearchParams(location.search), asked4 = q.get('town') ? { state: q.get('state') || 'Kerala', district: q.get('district') || '', town: q.get('town') } : null;
    const start = asked4 || saved.get();
    if (start) { p.set(start); load(p.value()); }
    $('showAll').addEventListener('click', () => { mine = false; draw(); });
    $('showMine').addEventListener('click', () => { mine = true; draw(); });
})();
