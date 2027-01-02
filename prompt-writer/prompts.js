/*
 * The sheets. Each line is a sentence of the prompt.
 *   {key|hint}      a blank to fill        {key|hint|+}  a blank that can hold many lines
 *   {key:a~b~c}     a choice               '?Name>sentence' is an extra line people can add; it stays out while empty
 */
(function (root) {
    const SHOP = '{shop|your shop name} ({type|what you sell}) in {place|your town}';
    const FACTS = 'Use only these facts: {facts|offer, price, dates, phone|+}. Do not guess prices, results or reviews.';
    const LANG = 'Write in {lang:simple English~Malayalam~Manglish~Hindi~Tamil}, the way a real person talks.';
    const TONE = '?Set the tone>Keep the tone {tone|warm, funny, serious}.';
    const AVOID = '?Leave something out>Leave out {avoid|words or ideas you do not like}.';
    const LIKE = '?Copy a style I like>Match the style of this example, but not its content: {example|paste something you like|+}';

    const JOBS = {
        reel: { name: 'Reel script', kind: 'text', lines: [
            'Write a script for a {length:30-second~15-second~45-second~60-second} Instagram reel for ' + SHOP + '.',
            'The people watching are {who|who they are, like brides}. After watching, I want them to {action|do what, like call us}.',
            FACTS,
            'Open with a hook in the first 2 seconds. Give a second reason to stay before the middle. Keep the best part for the end.',
            TONE, AVOID, LIKE, LANG,
            'Give me a table with the time, what we see, what is said and the words on screen. Then give me 3 other opening lines and a caption.'] },
        poster: { name: 'Poster', kind: 'text', lines: [
            'Write the words for a {size:Instagram post (4:5)~WhatsApp status (9:16)~A4 print~flex banner} poster for ' + SHOP + '.',
            'The poster is about {topic|what, like an Onam offer}. It is for {who|who, like families}.',
            FACTS,
            'People must understand it in one look. Use a headline of up to 7 words, one support line, the offer, and one clear next step.',
            TONE, AVOID, LIKE, LANG,
            'Give me 3 versions. For each one, tell me where the words go, which colours to use and what the picture should show.'] },
        caption: { name: 'Caption', kind: 'text', lines: [
            'Write a caption for {where:an Instagram post~an Instagram reel~a Facebook post~a Google Business Profile post~a LinkedIn post} by ' + SHOP + '.',
            'The post shows {topic|what it shows}. It is for {who|who, like brides nearby}.',
            FACTS,
            'The first line must make sense on its own, because people see only that before they tap "more".',
            TONE, AVOID, LIKE, LANG,
            'Give me 5 opening lines, then 3 full captions. End each caption with one clear next step.'] },
        review: { name: 'Review reply', kind: 'text', lines: [
            'You are the owner of ' + SHOP + '. Reply to this Google review: {review|paste the review here|+}',
            'It has {stars:5 stars~4 stars~3 stars~2 stars~1 star}.',
            '?Tell my side>What really happened: {story|your side, in a few words|+}',
            'Mention something the customer said. If it is a complaint, say sorry once, give the next step and ask them to call {phone|your phone number}.',
            'Keep it to 2 to 4 short sentences. Do not share private details, argue, or offer anything in return for changing the review.',
            LANG,
            'Give me 3 replies to choose from.'] },
        message: { name: 'WhatsApp message', kind: 'text', lines: [
            'Write a WhatsApp message from ' + SHOP + ' to {to|who, like a late payer}.',
            'I want to say this: {topic|what you need to tell them|+}',
            '?Say what happened before>Before this, {before|what happened so far}.',
            'Say the main point first. End with one easy question or next step.',
            TONE, LANG,
            'Give me a short version, a normal version and a more detailed one, ready to send.'] },
        photo: { name: 'New photo', kind: 'image', lines: [
            'Create a photo of {subject|what, like a lit brass lamp|+}.',
            '?Add an action>{doing|Thin smoke rises from one wick}.',
            'The place is {scene|where, like an old veranda}.',
            'Camera: {camera:close-up~medium shot~wide shot~from above~low angle}. Light: {light|like warm evening light}.',
            'Style: {style:real photo~product photo on a plain background~film look~watercolour~flat illustration}.',
            '?Put words in the picture>Show this exact text, spelled the same way: "{words|20% off}". Add no other text.',
            '?Use my own photo>Use my attached photo for {ref|the product shape and label}.',
            'Shape: {ratio:9:16 (story)~4:5 (post)~1:1 (square)~16:9 (wide)}.'] },
        edit: { name: 'Fix a photo', kind: 'image', lines: [
            'Edit the photo I attached. {change|Say one change, like make the background plain|+}.',
            'Keep everything else the same, especially {keep|like the product and its label}.',
            '?Add or change words>Use this exact text: "{words|New stock}".'] },
        video: { name: 'AI video clip', kind: 'video', lines: [
            'Make a video that is {secs:8 seconds~5 seconds~10 seconds~15 seconds} long, in {ratio:9:16 (reel)~16:9 (YouTube)} shape.',
            'We see {subject|who or what, like a cook}.',
            'In the clip, {doing|one action, like she lifts an appam}.',
            'The place is {scene|where, like a Kerala kitchen}. Light: {light|like soft morning light}.',
            'The camera {camera:moves in slowly~stays still~moves around the subject~follows the action~looks down from above}.',
            '?Describe the sound>The sound is {sound|sizzling and quiet kitchen noise}.',
            '?Make someone speak>{speaker|The cook} says, "{say|Ready!}"',
            '?Keep details the same>These must look the same all through: {keep|her red scarf and the black pan}.',
            '?Use my own photo>Use my attached photo for {ref|the face and clothes}.'] },
        other: { name: 'Something else', kind: 'text', lines: [
            '{task|Write, plan or compare something|+}.',
            '?Give the AI a role>You are {role|an accountant who explains things simply}.',
            'This is for {who|who will read or use it}.',
            '?Add background>Background: {facts|what the AI should know first|+}',
            TONE, AVOID, LIKE, LANG,
            'Give me the answer as {format:a short answer~a table~a checklist~an email~a step-by-step plan}.'] },
    };

    const EXTRAS = {
        text: [
            ['ask', 'Ask me questions first', 'Before you start, ask me up to 5 short questions that would change your answer. Wait for my reply.'],
            ['honest', 'Be honest with me', 'If my idea is weak, say so and tell me why.'],
            ['angles', 'Make the options different', 'Each option must use a clearly different idea, not the same idea in new words. Tell me which one you would pick and why.'],
            ['web', 'Check the latest facts', 'Search the web for anything that may have changed. Give a link and a date for each fact.'],
            ['sums', 'Show the sums', 'For any number you work out, show the calculation first.'],
            ['short', 'Keep it short', 'Keep the whole answer short. Leave out introductions and summaries.'],
        ],
        image: [
            ['space', 'Leave space for text', 'Keep one side plain and empty so I can add text later.'],
            ['clean', 'No words in the picture', 'The picture has no text, letters or logos.'],
            ['clear', 'Transparent background', 'Show only the subject, isolated on a transparent background.'],
        ],
        video: [
            ['one', 'One shot, no cuts', 'Single continuous shot, no scene cuts.'],
            ['quiet', 'Nobody talks', 'No dialogue.'],
            ['nomusic', 'No music', 'No music, only natural sound.'],
            ['more', 'Continue my last clip', 'Extend this video. The scene continues with the same people, clothes, place and light.'],
        ],
    };
    const HEALTH = 'This is a health business in India. Share correct information only. No patient stories, no promise of a cure, and no "best" or "No. 1".';
    const isHealth = v => /clinic|doctor|hospital|dent(al|ist)|ayurved|hom(o)?eo|physio|\bdr\b/i.test((v.shop || '') + ' ' + (v.type || ''));

    /* 'text {a|b} text' -> ['text ', {key, hint, many} or {key, options}, ' text'] */
    function parse(line) {
        const extra = line.match(/^\?([^>]+)>([^]*)$/), parts = [];
        const optional = extra ? extra[1] : '';
        (extra ? extra[2] : line).split(/(\{[^}]+\})/).forEach(p => {
            if (!p) return;
            if (p[0] !== '{') return parts.push(p);
            const body = p.slice(1, -1), pick = body.match(/^(\w+):(.+)$/);
            if (pick) return parts.push({ key: pick[1], options: pick[2].split('~') });
            const [key, hint, many] = body.split('|');
            parts.push({ key, hint, many: !!many });
        });
        return { optional, parts };
    }

    const clean = s => String(s || '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();

    /* Returns the finished prompt and how many needed blanks are still empty. */
    function build(job, values, extras) {
        const sheet = JOBS[job], v = values || {}, out = [];
        let empty = 0;
        sheet.lines.map(parse).forEach(({ optional, parts }) => {
            const blanks = parts.filter(p => p.hint);
            if (optional && blanks.every(b => !clean(v[b.key]))) return;
            let text = '';
            parts.forEach((p, i) => {
                if (typeof p === 'string') { text += p; return; }
                if (p.options) { text += p.options.includes(v[p.key]) ? v[p.key] : p.options[0]; return; }
                let val = clean(v[p.key]);
                if (!val) { empty++; text += '[to fill: ' + p.hint + ']'; return; }
                const next = parts[i + 1];
                if (typeof next === 'string' && /^["”]?[.,]/.test(next)) val = val.replace(/[.,\s]+$/, '');
                if (p.many && val.includes('\n')) val = '\n' + val + '\n';
                text += val;
            });
            out.push(text.replace(/\n\s*\./g, '\n').trim());
        });
        if (sheet.kind === 'text' && isHealth(v)) out.push(HEALTH);
        EXTRAS[sheet.kind].forEach(([id, , line]) => { if ((extras || []).includes(id)) out.push(line); });
        if (empty) out.push('Where you see [to fill], the words inside are only a hint. Ask me for the real detail before you start.');
        return { text: out.join('\n\n'), empty };
    }

    const api = { JOBS, EXTRAS, HEALTH, isHealth, parse, build };
    if (typeof module === 'object') module.exports = api; else root.Prompts = api;
})(this);
