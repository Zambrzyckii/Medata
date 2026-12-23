// Turns the rendered blueprint page into Markdown files and posts each one to /save.
// Run it from the page served by serve.py: await window.exportBlueprint()
(() => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const clean = s => (s || '').replace(/\s+/g, ' ').trim();
  const cell = s => clean(s).replace(/\|/g, '\\|');
  const KIND = {
    req: 'REST or WebSocket', rpc: 'gRPC', ev: 'Kafka event', sql: 'SQL', file: 'files and secrets',
    bus: 'Redis message', nav: 'link a person follows', mem: 'call inside the process',
    kc: 'Keycloak', bao: 'OpenBao', tel: 'telemetry', pipe: 'pipeline'
  };

  function data() {
    const src = [...document.scripts].map(s => s.textContent).find(t => t.includes('const DV='));
    const body = src.trim().replace(/^\{/, '').replace(/\}$/, '');
    return new Function(body + ';return {S,N,E,F,DV,LAY,CAP,GROUP};')();
  }

  function inline(el) {
    let out = '';
    el.childNodes.forEach(n => {
      if (n.nodeType === 3) { out += n.textContent; return; }
      if (n.nodeType !== 1) return;
      const t = n.tagName;
      if (t === 'BR') out += ' ';
      else if (t === 'B' || t === 'STRONG') out += '**' + clean(inline(n)) + '**';
      else if (t === 'CODE') out += '`' + clean(n.textContent) + '`';
      else if (t === 'UL' || t === 'OL') out += ' ' + [...n.children].map(li => clean(inline(li))).join(', ');
      else if (n.classList.contains('chip')) out += ' [' + clean(n.textContent) + ']';
      else out += inline(n);
    });
    return out;
  }

  function table(tb) {
    const rows = [...tb.querySelectorAll('tr')].map(tr => [...tr.children].map(c => cell(inline(c))));
    if (!rows.length) return '';
    const w = Math.max(...rows.map(r => r.length));
    rows.forEach(r => { while (r.length < w) r.push(''); });
    const line = r => '| ' + r.join(' | ') + ' |';
    return [line(rows[0]), '|' + ' --- |'.repeat(w), ...rows.slice(1).map(line)].join('\n');
  }

  function md(el, lvl) {
    const out = [];
    const push = s => { if (s && s.trim()) out.push(s); };
    el.childNodes.forEach(n => {
      if (n.nodeType === 3) { push(clean(n.textContent)); return; }
      if (n.nodeType !== 1) return;
      const t = n.tagName, c = n.classList;
      if (t === 'BUTTON' || t === 'SCRIPT' || t === 'STYLE' || t === 'svg' || t === 'SVG') return;
      if (c.contains('bar')) return;
      if (/^H[1-6]$/.test(t)) {
        const d = Math.min(6, lvl + Math.max(0, +t[1] - 2));
        push('#'.repeat(d) + ' ' + clean(inline(n)));
      } else if (t === 'P') {
        const s = clean(inline(n));
        if (c.contains('lab')) push('**' + s + '**');
        else if (c.contains('note') || c.contains('why')) push('> ' + s);
        else push(s);
      } else if (t === 'UL' || t === 'OL') {
        push([...n.children].map(li => '- ' + clean(inline(li))).join('\n'));
      } else if (t === 'TABLE') {
        push(table(n));
      } else if (t === 'DL') {
        const items = [];
        [...n.children].forEach(k => {
          if (k.tagName === 'DT') items.push('- **' + clean(k.textContent) + '**');
          else if (k.tagName === 'DD') {
            const lis = k.querySelectorAll('li');
            if (lis.length) lis.forEach(li => items.push('  - ' + clean(inline(li))));
            else items.push('  - ' + clean(inline(k)));
          }
        });
        push(items.join('\n'));
      } else if (t === 'PRE') {
        push('```text\n' + n.textContent.replace(/\s+$/, '') + '\n```');
      } else if (c.contains('chips')) {
        const chips = [...n.querySelectorAll('.chip')].map(x => clean(x.textContent)).filter(Boolean);
        if (chips.length) push('_' + chips.join(', ') + '_');
      } else if (c.contains('opt')) {
        const on = n.querySelector('.on'), g = n.querySelector('.g'), k = n.querySelector('.c');
        push('- **' + clean(inline(on)) + '**' + (g ? '\n  - For: ' + clean(g.textContent) : '') + (k ? '\n  - Against: ' + clean(k.textContent) : ''));
      } else if (t === 'ARTICLE' || c.contains('card')) {
        const h = n.querySelector(':scope > h3, :scope > .head h3');
        const chips = n.querySelector(':scope > .chips');
        const inner = md(n, lvl + 1).split('\n\n');
        if (h && chips) {
          const hi = inner.findIndex(x => x.startsWith('#'));
          const ci = inner.findIndex(x => x.startsWith('_'));
          if (ci > -1 && hi > ci) { const [ch] = inner.splice(ci, 1); inner.splice(hi, 0, ch); }
        }
        push(inner.join('\n\n'));
      } else {
        push(md(n, lvl));
      }
    });
    return out.join('\n\n');
  }

  function near(pt, boxes) {
    let best = null, bd = 9;
    boxes.forEach(b => {
      const dx = Math.max(b.x - pt[0], 0, pt[0] - (b.x + b.w));
      const dy = Math.max(b.y - pt[1], 0, pt[1] - (b.y + b.h));
      const d = Math.hypot(dx, dy);
      if (d < bd) { bd = d; best = b; }
    });
    return best;
  }

  function diagram(svg) {
    const boxes = [...svg.querySelectorAll('g[data-b]')].map(g => {
      const r = g.querySelector('rect');
      const title = clean((g.querySelector('text.at') || {}).textContent);
      const lines = [...g.querySelectorAll('text.al')].map(t => clean(t.textContent)).filter(Boolean);
      return { id: g.dataset.b, off: g.classList.contains('off'), title, lines,
        x: +r.getAttribute('x'), y: +r.getAttribute('y'), w: +r.getAttribute('width'), h: +r.getAttribute('height') };
    });
    const heads = [...svg.querySelectorAll('text.ah')].map(t => clean(t.textContent));
    const frames = [...svg.querySelectorAll(':scope > text.at')].map(t => clean(t.textContent));
    const stripTexts = [...svg.querySelectorAll('text.st')];
    const strips = stripTexts.map(t => clean(t.textContent));
    [...svg.querySelectorAll('rect.strip')].forEach((r, i) => {
      const b = { id: 'strip' + (i + 1), off: false, lines: [],
        x: +r.getAttribute('x'), y: +r.getAttribute('y'), w: +r.getAttribute('width'), h: +r.getAttribute('height') };
      const own = stripTexts.find(t => { const tx = +t.getAttribute('x'), ty = +t.getAttribute('y'); return tx >= b.x - 4 && tx <= b.x + b.w + 4 && ty >= b.y - 4 && ty <= b.y + b.h + 4; });
      b.title = clean((own || stripTexts[i] || {}).textContent);
      boxes.push(b);
    });
    const edges = [...svg.querySelectorAll('.e')].map(e => {
      let pts;
      if (e.tagName === 'line') pts = [[+e.getAttribute('x1'), +e.getAttribute('y1')], [+e.getAttribute('x2'), +e.getAttribute('y2')]];
      else pts = (e.getAttribute('points') || '').trim().split(/\s+/).map(p => p.split(',').map(Number));
      const cls = e.getAttribute('class').split(' ');
      const kind = cls.find(k => KIND[k]) || cls[1];
      return { a: near(pts[0], boxes), b: near(pts[pts.length - 1], boxes), kind, dashed: cls.includes('d'), pts };
    });
    // an edge that ends on another edge inherits the box that edge started from
    edges.forEach(e => {
      ['a', 'b'].forEach(side => {
        if (e[side]) return;
        const p = side === 'a' ? e.pts[0] : e.pts[e.pts.length - 1];
        const o = edges.find(x => x !== e && x.pts.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 3) && (x.a || x.b));
        if (o) e[side] = side === 'a' ? (o.a || o.b) : (o.b || o.a);
      });
    });
    const out = [];
    if (frames.length) out.push('Frames: ' + frames.join(', ') + '.');
    if (heads.length) out.push('Columns and groups: ' + heads.join(', ') + '.');
    if (strips.length) out.push('Strips across the service: ' + strips.join(', ') + '.');
    out.push('| Box | Title | Lines |\n| --- | --- | --- |\n' + boxes.map(b =>
      '| ' + b.id + ' | ' + cell(b.title) + (b.off ? ' (empty on purpose)' : '') + ' | ' + cell(b.lines.join(' / ')) + ' |').join('\n'));
    const seen = new Set();
    const rows = [];
    edges.forEach(e => {
      const a = e.a ? e.a.id + ' ' + e.a.title : 'a shared line';
      const b = e.b ? e.b.id + ' ' + e.b.title : 'a shared line';
      const k = (KIND[e.kind] || e.kind) + (e.dashed ? ', optional or indirect' : '');
      const key = a + '|' + b + '|' + k;
      if (seen.has(key)) return;
      seen.add(key);
      rows.push('| ' + cell(a) + ' | ' + cell(b) + ' | ' + k + ' |');
    });
    if (rows.length) out.push('| From | To | Kind |\n| --- | --- | --- |\n' + rows.join('\n'));
    return out.join('\n\n');
  }

  async function save(name, text) {
    const r = await fetch('/save?name=' + encodeURIComponent(name), { method: 'POST', body: text.replace(/\n{3,}/g, '\n\n').trim() + '\n' });
    if (!r.ok) throw new Error('save failed for ' + name);
  }

  async function show(tab) { location.hash = '#' + tab; await wait(120); return document.getElementById('s-' + tab); }

  window.exportBlueprint = async () => {
    const D = data();
    const files = {};
    const header = document.querySelector('header');
    const title = clean(header.querySelector('h1').textContent);
    const lead = [...header.querySelectorAll('p')].map(p => clean(p.textContent)).filter(Boolean);
    const tabIntro = sec => clean((sec.querySelector(':scope > p.intro') || {}).textContent);

    // system map
    let sec = await show('map');
    const label = id => { const n = D.N.find(x => x.id === id); return n ? clean(n.l + (n.s ? ', ' + n.s : '')) : id; };
    let t = '# System map\n\n' + tabIntro(sec) + '\n\n' + clean(sec.querySelector('svg').getAttribute('aria-label')) + '\n\n';
    t += '## Boxes on the map\n\n| Id | Label | Kind |\n| --- | --- | --- |\n' + D.N.map(n => '| ' + n.id + ' | ' + cell(Object.entries(n).filter(([k, v]) => typeof v === 'string' && k !== 'id' && k !== 't' && k !== 'p').map(([k, v]) => v).join(', ')) + ' | ' + n.t + ' |').join('\n') + '\n\n';
    t += '## Connections\n\nEvery row is one line on the map. The kind says what travels on it.\n\n';
    D.LAY.filter(l => l[0] !== 'main').forEach(l => {
      const rows = D.E.filter(e => e[5] === l[2]);
      if (!rows.length) return;
      t += '### ' + l[1] + '\n\n' + clean(D.CAP[l[0]]) + '\n\n| From | To | Label |\n| --- | --- | --- |\n' +
        rows.map(e => '| ' + cell(label(e[0])) + ' | ' + cell(label(e[1])) + ' | ' + cell(e[3] || '') + ' |').join('\n') + '\n\n';
    });
    const other = D.E.filter(e => !D.LAY.some(l => l[2] === e[5]));
    if (other.length) t += '### Other lines\n\n| From | To | Label | Kind |\n| --- | --- | --- | --- |\n' +
      other.map(e => '| ' + cell(label(e[0])) + ' | ' + cell(label(e[1])) + ' | ' + cell(e[3] || '') + ' | ' + e[5] + ' |').join('\n') + '\n\n';
    t += '## Namespaces on the map\n\n' + Object.values(D.GROUP).map(g => '### ' + g[0] + '\n\n' + g[1]).join('\n\n') + '\n\n';
    t += '## How to read the map\n\n' + clean(D.CAP.main) + '\n\n' + md(sec.querySelector('figure'), 3) + '\n\n' + md(document.getElementById('panel'), 3) + '\n\n';
    files['system-map.md'] = t;

    // deep dives
    sec = await show('dives');
    const dives = [...document.querySelectorAll('#dbtn .btn')].map(b => ({ id: b.dataset.dv, label: clean(b.textContent) }));
    const plan = clean(document.getElementById('dplan').textContent);
    const divesIntro = tabIntro(sec);
    for (const d of dives) {
      document.querySelector('[data-dv=' + d.id + ']').click();
      await wait(60);
      const svg = document.getElementById('dsvg');
      const keys = [...sec.querySelectorAll('.key')].map(k => [...k.children].map(x => clean(x.textContent)).filter(Boolean));
      let s = '# ' + clean(document.getElementById('dtitle').textContent) + '\n\n' + clean(document.getElementById('ddesc').textContent) + '\n\n';
      s += '## Diagram\n\n' + clean(svg.getAttribute('aria-label')) + '\n\n' + diagram(svg) + '\n\n';
      if (keys[1] && keys[1].length) s += 'Legend: ' + keys[1].join('. ') + '\n\n';
      s += md(document.getElementById('dsheet'), 2);
      files['deep-dives/' + d.id + '.md'] = s;
    }

    // services
    sec = await show('services');
    const all = [...document.querySelectorAll('#filters .btn')].find(b => clean(b.textContent) === 'All');
    if (all) all.click();
    await wait(80);
    files['services.md'] = '# Services\n\n' + tabIntro(sec) + '\n\n' + md(document.getElementById('svc'), 1);
    const shown = new Set([...document.querySelectorAll('#svc h3')].map(h => clean(h.textContent)));
    const rest = D.S.filter(x => !shown.has(clean(x.name)));
    if (rest.length) {
      const list = (h, a) => (a && a.length ? '- **' + h + '**\n' + a.map(v => '  - ' + clean(v)).join('\n') + '\n' : '');
      files['system-map.md'] += '## Sources and groups on the map\n\n' + rest.map(x =>
        '### ' + clean(x.name) + '\n\n' + (x.tech ? '**' + clean(x.tech) + '**\n\n' : '') + clean(x.does || '') + '\n\n' +
        list('Receives', x.rx) + list('Sends', x.tx) + list('Owns', x.owns) + list('Access', x.acc) +
        (x.on ? '- **Started by**\n  - ' + clean(x.on) + '\n' : '') + (x.then ? '- **Then**\n  - ' + clean(x.then) + '\n' : '') +
        (x.note ? '\n> ' + clean(x.note) + '\n' : '')).join('\n');
    }

    // flows
    sec = await show('flows');
    t = '# Flows\n\n' + tabIntro(sec) + '\n\n';
    const step = { c: 'calls', r: 'answers', a: 'sends, without waiting,' };
    D.F.forEach(f => {
      t += '## ' + f.t + '\n\n' + f.d + '\n\nParticipants: ' + f.p.join(', ') + '.\n\n';
      t += f.m.map((m, i) => (i + 1) + '. ' + (m[0] === 'n'
        ? f.p[m[1]] + ' does this by itself: ' + m[2]
        : f.p[m[1]] + ' ' + (step[m[0]] || m[0]) + ' ' + f.p[m[2]] + ': ' + m[3])).join('\n') + '\n\n';
      if (f.ok && f.ok.length) t += '### What must hold\n\n' + f.ok.map(x => '- ' + x).join('\n') + '\n\n';
    });
    files['flows.md'] = t;

    // tabs that are plain documents
    const plain = [['bounds', 'service-boundaries.md', 'Service boundaries'], ['data', 'data-and-privacy.md', 'Data and privacy'],
      ['platform', 'platform.md', 'Platform'], ['glossary', 'glossary.md', 'Glossary'],
      ['decisions', 'decisions.md', 'Decisions'], ['build', 'build-order.md', 'Build order']];
    for (const [tab, name, head] of plain) {
      sec = await show(tab);
      let s = '# ' + head + '\n\n' + md(sec, 2);
      sec.querySelectorAll('svg[aria-label]').forEach(v => { s += '\n\nDiagram: ' + clean(v.getAttribute('aria-label')) + ' Labels on it: ' + [...v.querySelectorAll('text')].map(x => clean(x.textContent)).filter(Boolean).join(', ') + '.'; });
      files[name] = s;
    }

    // index
    const tabs = [['system-map.md', 'System map'], ['services.md', 'Services'], ['service-boundaries.md', 'Service boundaries'],
      ['flows.md', 'Flows'], ['data-and-privacy.md', 'Data and privacy'], ['platform.md', 'Platform'],
      ['glossary.md', 'Glossary'], ['decisions.md', 'Decisions'], ['build-order.md', 'Build order']];
    const how = '## How to read these files\n\n' +
      'These files are generated from the blueprint page by tools/blueprint/export.js. They hold everything the page holds, one file per tab and one file per deep dive.\n\n' +
      '- **Your call** marks a decision the owner of the project made. It is binding.\n' +
      '- **My proposal** marks a choice the designer made that the owner has not judged yet. Build to it, and report it when it gets in the way.\n' +
      '- **Needs your decision** marks an open point. Ask before building on it.\n' +
      '- A row under a heading such as Not in this design yet names a gap. Nothing may be assumed about it.\n' +
      '- If something is in neither a diagram table nor a sheet, it is not part of the design.\n\n' +
      'Every deep dive starts with its diagram as two tables. The first lists the boxes, the second lists the lines between them and what travels on each.\n\n';
    files['README.md'] = '# ' + title + '\n\n' + lead.join('\n\n') + '\n\n' + how + '## Files\n\n' +
      tabs.map(x => '- [' + x[1] + '](' + x[0] + ')').join('\n') + '\n\n## Deep dives\n\n' + plan + '\n\n' +
      dives.map(d => { const x = D.DV.find(v => v.id === d.id) || {}; return '- [' + d.label + '](deep-dives/' + d.id + '.md), ' + clean(x.name || x.t || ''); }).join('\n') + '\n\n' + divesIntro;

    for (const [name, text] of Object.entries(files)) await save(name, text);
    return Object.entries(files).map(([n, x]) => n + ' ' + x.length);
  };
})();
