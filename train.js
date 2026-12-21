// Train tab: random case -> scramble (inverse of its algorithm) -> timer -> reveal the answer.
// Needs json() and list() from script.js.

// Inverse of one move. On a megaminx 2 is not a half turn, so U2 and U2' are inverses.
function flipMove(move, megaminx) {
    if (move.endsWith("2'")) return megaminx ? move.slice(0, -1) : move.slice(0, -2) + '2';
    if (move.endsWith('2')) return megaminx ? move + "'" : move;
    if (move.endsWith("'")) return move.slice(0, -1);
    return move + "'";
}

// Inverse of a whole algorithm: reverse the order and flip every move.
// Groups stay as groups: (R U R' U')2 becomes (U R U' R')2, and 2(R U) becomes 2(U' R').
// "[P]" (parity) stays "[P]" in the scramble.
function invertAlg(alg, puzzle) {
    if (puzzle === 'SQ1') {
        // Square-1: (top,bottom) pairs and slashes, e.g. (1,0)/(0,3)/
        return (alg.match(/\/|\(\s*-?\d+\s*,\s*-?\d+\s*\)/g) || [])
            .reverse()
            .map(t => t === '/' ? t : t.replace(/-?\d+/g, n => String(-n)))
            .join('');
    }

    // 1. read the text into a tree: a list of moves, where a group is { items, before, after }
    const text = alg.replace(/\[P\]/g, ' P ').replace(/[\[\]]/g, ' ');
    const stack = [{ items: [] }];
    for (const m of text.matchAll(/(\d*)\(|\)(\d*)|[^\s()]+/g)) {
        if (m[0].endsWith('(')) {
            stack.push({ items: [], before: m[1] });
        } else if (m[0].startsWith(')') && stack.length > 1) {
            const group = stack.pop();
            group.after = m[2];
            stack[stack.length - 1].items.push(group);
        } else if (!m[0].startsWith(')')) {
            stack[stack.length - 1].items.push(m[0]);
        }
    }

    // 2. reverse every list and flip every move
    const megaminx = puzzle === 'megaminx';
    const invert = items => items.slice().reverse().map(item => {
        if (typeof item !== 'string') return { ...item, items: invert(item.items) };
        return item === 'P' ? item : flipMove(item, megaminx);
    });

    // 3. write it back, with the parentheses and repeat numbers where they were
    const write = items => items.map(item => typeof item === 'string'
        ? (item === 'P' ? '[P]' : item)
        : `${item.before || ''}(${write(item.items)})${item.after || ''}`).join(' ');
    return write(invert(stack[0].items));
}

const shuffle = a => {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
};
const fmt = ms => (ms / 1000).toFixed(2);

// Builds the tab inside `body`. Returns a function that cleans everything up.
function startTrain(p, body) {
    const times = [];
    let alive = true, running = false, armed = false, t0 = 0, frame = 0;
    let cases = [], deck = [], current = null;

    body.innerHTML = `
        <div class="train-controls">
            <select aria-label="Set to train">
                ${p.sets.map(s => `<option value="${s}">${s.replace('-', ' ')}</option>`).join('')}
                <option value="all">All sets</option>
            </select>
            <button class="skip">Skip</button>
            <button class="reset">Reset</button>
        </div>
        <p class="train-scramble">Loading...</p>
        <div class="train-timer">0.00</div>
        <p class="train-note stats"></p>
        <div class="train-result"></div>`;
    const $ = selector => body.querySelector(selector);
    const timer = $('.train-timer');

    function next() {
        if (!cases.length) return;
        if (!deck.length) {
            deck = shuffle([...cases]);
            // when the deck restarts, don't repeat the case we just had
            if (deck.length > 1 && deck[deck.length - 1] === current) deck.unshift(deck.pop());
        }
        current = deck.pop();
        $('.train-scramble').textContent = invertAlg(list(current.algorithm)[0], p.id);
    }

    function halt() {
        running = false;
        armed = false;
        timer.classList.remove('holding');
        cancelAnimationFrame(frame);
        timer.classList.remove('running');
    }

    function tick() {
        timer.textContent = fmt(performance.now() - t0);
        frame = requestAnimationFrame(tick);
    }

    function showResult(c, ms) {
        $('.train-result').innerHTML =
            `<h3>Alg: ${list(c.name).join(' / ')}</h3>` +
            list(c.image).map(i => `<img src="${i}" alt="">`).join('') +
            list(c.algorithm).map(a => `<button class="alg">${a}</button>`).join('');
    }

    function showStats() {
        if (!times.length) { $('.stats').textContent = ''; return; }
        const best = Math.min(...times);
        const mean = times.reduce((a, b) => a + b) / times.length;
        let text = `Solves: ${times.length} \- Best: ${fmt(best)} \- Mean: ${fmt(mean)}`;
        if (times.length >= 5) {
            // average of 5: drop the best and the worst of the last five
            const last = times.slice(-5).sort((a, b) => a - b);
            text += ` \- Ao5: ${fmt((last[1] + last[2] + last[3]) / 3)}`;
        }
        $('.stats').textContent = text;
    }

    // pressing arms the timer, letting go starts it, pressing while it runs stops it
    function press() {
        if (!current) return;
        if (running) {
            stop();
        } else {
            armed = true;
            timer.classList.add('holding');
        }
    }

    function release() {
        if (!armed) return;
        armed = false;
        timer.classList.remove('holding');
        running = true;
        t0 = performance.now();
        timer.classList.add('running');
        tick();
    }

    function stop() {
        const ms = performance.now() - t0;
        halt();
        timer.textContent = fmt(ms);
        times.push(ms);
        showResult(current, ms);
        showStats();
        next();
    }

    async function load(which) {
        halt();
        try {
            const tables = await Promise.all((which === 'all' ? p.sets : [which]).map(s => json(`table/${p.id}-${s}.json`)));
            if (!alive) return;
            cases = tables.flat();
            deck = [];
            current = null;
            next();
        } catch {
            $('.train-scramble').textContent = 'Could not load the algorithms.';
        }
    }

    const onKey = e => {
        if (e.code !== 'Space' || e.repeat || e.target.tagName === 'INPUT') return;
        e.preventDefault();
        e.target.blur();
        press();
    };
    const onKeyUp = e => {
        if (e.code !== 'Space' || e.target.tagName === 'INPUT') return;
        e.preventDefault();
        release();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', onKeyUp);
    timer.addEventListener('pointerdown', e => {
        e.preventDefault();
        timer.setPointerCapture(e.pointerId);
        press();
    });
    timer.addEventListener('pointerup', release);
    timer.addEventListener('pointercancel', halt);
    timer.addEventListener('contextmenu', e => e.preventDefault());

    const select = $('select');
    select.onchange = () => { select.blur(); load(select.value); };
    $('.skip').onclick = e => { e.target.blur(); halt(); next(); };
    $('.reset').onclick = e => {
        e.target.blur();
        times.length = 0;
        showStats();
        $('.train-result').innerHTML = '';
        timer.textContent = '0.00';
    };

    load(p.sets[0]);
    return () => {
        alive = false;
        halt();
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('keyup', onKeyUp);
    };
}
