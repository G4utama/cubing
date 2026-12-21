const main = document.querySelector('main'), nav = document.querySelector('nav');
const json = f => fetch(f).then(r => { if (!r.ok) throw Error(f); return r.json(); });
let PUZZLES = [];
let stopTrain = null;
const list = v => [].concat(v);
const link = (href, text, on) => `<a href="${href}" ${on ? 'aria-current="page"' : ''}>${text}</a>`;

// one list item, with its optional sub-list
const item = i => typeof i === 'string'
    ? `<li>${i}</li>`
    : `<li>${i.text}<ul>${i.options.map(item).join('')}</ul></li>`;

// each section can have: title, text, list, step (name of a JSON file)
const build = (heading, sections, kind) => `<h2>${heading}</h2>` + sections.map(s => [
    s.title ? `<h2>${s.title}</h2>` : '',
    (s.text || []).map(t => `<p>${t}</p>`).join(''),
    s.list ? `<ol>${s.list.map(item).join('')}</ol>` : '',
    s.step ? `<div class="${kind}" id="${s.step}"></div>` : ''
].join('')).join('');

async function render() {
    if (stopTrain) { stopTrain(); stopTrain = null; }
    const route = location.hash.slice(1);
    const p = PUZZLES.find(x => route === x.id || route.startsWith(x.id + '/'));
    const set = p && route.split('/')[1];
    nav.innerHTML = link('#', 'Home', !p) + PUZZLES.map(x => link('#' + x.id, x.name, x === p)).join('');
    document.title = p ? `${p.name} ${set || ''} · Cubing` : 'Cubing';
    scrollTo(0, 0);
    if (!p) {
        main.innerHTML = '<h1>Cubing</h1><div class="grid home">' + PUZZLES.map(x =>
            `<div class="card"><a href="#${x.id}"><img src="assets/${x.id}/cube.png" alt=""><br>${x.name}</a>` +
            `<div class="tabs sets">${x.sets.map(s => link(`#${x.id}/${s}`, `<img src="assets/${x.id}/${s}/cube.png" alt="">${s.replace('-', ' ')}`)).join('')}</div></div>`
        ).join('') + '</div>';
        return;
    }
    main.innerHTML = `<h1>${p.name}</h1><div class="tabs">
        ${link('#' + p.id, 'Method', !set)}
        ${p.notation ? link(`#${p.id}/Notation`, 'Notation', set === 'Notation') : ''}
        ${link(`#${p.id}/Train`, 'Train', set === 'Train')}
    </div><div class="tabs sets">${p.sets.map(s => link(`#${p.id}/${s}`, `<img src="assets/${p.id}/${s}/cube.png" alt="">${s.replace('-', ' ')}`, s === set)).join('')}</div><div id="body"></div>`;
    const body = document.getElementById('body');
    try {
        if (set === 'Train') {
            stopTrain = startTrain(p, body);
            return;
        }
        if (!set || set === 'Notation') {
            body.innerHTML = set ? build('', p.notation, 'notation') : build('', p.method, 'step');
            for (const el of body.querySelectorAll('.step, .notation')) {
                const folder = el.classList.contains('step') ? 'step' : 'notation';
                const data = await json(`${folder}/${el.id}.json`);
                if (folder === 'step') {
                    el.innerHTML = data.steps.map(step =>
                        `<figure><img src="${step.image}" alt=""><figcaption>${step.name}</figcaption></figure>`).join('');
                } else {
                    el.innerHTML = data.map(d => `<div class="cube"><img src="${d.image}" alt=""><br>${d.move || ''}</div>`).join('');
                }
            }
            return;
        }
        const data = await json(`table/${p.id}-${set}.json`);
        body.innerHTML = '<input type="search" placeholder="Search by name or moves" aria-label="Search algorithms"><p>' + data.length + ' algorithms</p>' + (p.notes?.[set] || []).map(n => `<p>${n.name}<button class="alg">${n.algorithm}</button></p>`).join('') + '<div class="grid">' + data.map(d =>
            `<div class="card"><h3>${list(d.name).join(' / ')}</h3>${list(d.image).map(i => `<img src="${i}" alt="" loading="lazy">`).join('')}${list(d.algorithm).map(a => `<button class="alg">${a}</button>`).join('')}</div>`).join('') + '</div>';
        body.querySelector('input').oninput = e => {
            const q = e.target.value.toLowerCase();
            body.querySelectorAll('.card').forEach(c => c.hidden = !c.textContent.toLowerCase().includes(q));
        };
    } catch {
        body.textContent = 'Could not load this section. Check your connection and reload.';
    }
}
main.addEventListener('click', async e => {
    const b = e.target.closest('button.alg');
    if (!b) return;
    const text = b.textContent;
    try { await navigator.clipboard.writeText(text); } catch { return; }
    b.textContent = 'Copied!';
    setTimeout(() => b.textContent = text, 800);
});
addEventListener('hashchange', render);
json('data.json')
    .then(data => { PUZZLES = data; render(); })
    .catch(() => { main.textContent = 'Could not load the site. Reload to try again.'; });
