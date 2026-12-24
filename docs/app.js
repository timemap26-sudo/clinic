/** 示范网页的画面。判断规则在 core.js，文字在 i18n.js。 */
(function () {
  'use strict';
  const LANGS = [['zh-Hant', '繁體'], ['zh-Hans', '简体'], ['en', 'English']];
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

  let locale = firstLocale();
  let data, items;
  let current = 0, filter = 'all';
  const sent = new Set();
  const edits = {};
  const t = (key) => UI_TEXT[key][ClinicCore.LOCALES.indexOf(locale)];

  function firstLocale() {
    try {
      const saved = localStorage.getItem('clinic-lang');
      if (ClinicCore.LOCALES.includes(saved)) return saved;
    } catch { /* 浏览器不允许储存时，用浏览器语言 */ }
    const lang = navigator.language || '';
    if (/^zh\b.*(hant|tw|hk|mo)/i.test(lang)) return 'zh-Hant';
    return /^zh/i.test(lang) ? 'zh-Hans' : 'en';
  }

  function setLocale(next) {
    // 使用者没改过的示范文字，跟着换语言
    const untouched = ['subject', 'body'].filter((id) => !$(id).value || $(id).value === t(id === 'body' ? 'tryBody' : 'trySubject'));
    const sender = $('who').value;
    locale = next;
    try { localStorage.setItem('clinic-lang', next); } catch { /* 不影响切换 */ }
    document.documentElement.lang = next;
    document.title = t('title');
    data = demoData(next);
    items = data.emails.map((email, id) => ({ id, email, result: ClinicCore.process(email, data, data.now) }));
    document.querySelectorAll('[data-t]').forEach((n) => { n.textContent = t(n.dataset.t); });
    $('langs').setAttribute('aria-label', t('languages'));
    $('tabs').setAttribute('aria-label', t('pages'));
    [...$('langs').children].forEach((b) => b.setAttribute('aria-pressed', b.lang === next));
    untouched.forEach((id) => { $(id).value = t(id === 'body' ? 'tryBody' : 'trySubject'); });
    drawCabinet(); drawInbox(); drawSenders(sender); tryIt(); drawTables(); drawSteps();
  }

  const isDraft = (x) => x.result.draft && !sent.has(x.id);
  const isStaff = (x) => !x.result.draft && x.result.category !== 'automated';
  const stateText = (x) => t(sent.has(x.id) ? 'sent' : x.result.draft ? 'draftWaiting' : isStaff(x) ? 'byStaff' : 'skipped');
  const FILTERS = [['all', 'all', () => true], ['draft', 'draftWaiting', isDraft], ['staff', 'byStaff', isStaff]];

  function drawInbox() {
    $('filters').replaceChildren(...FILTERS.map(([key, label, test]) => {
      const b = el('button', { className: 'btn', textContent: `${t(label)} ${items.filter(test).length}` });
      b.setAttribute('aria-pressed', key === filter);
      b.onclick = () => { filter = key; drawInbox(); $('filters').children[FILTERS.findIndex((f) => f[0] === key)].focus(); };
      return b;
    }));
    const shown = items.filter(FILTERS.find((f) => f[0] === filter)[2]);
    $('list').replaceChildren(...shown.map((x) => {
      const urgent = x.result.category === 'urgent';
      const b = el('button', {}, el('b', { textContent: x.email.subject }), el('span', { className: 'state' + (urgent ? ' hot' : ''), textContent: stateText(x) }),
        el('span', { className: 'kind' + (urgent ? ' hot' : ''), textContent: `${x.email.from.replace(/\s*<.*/, '')} · ${ClinicCore.categoryLabel(x.result.category, locale)}` }));
      b.dataset.id = x.id;
      b.setAttribute('aria-current', x.id === current);
      b.onclick = () => {
        current = x.id; drawInbox(); $('mail').classList.add('open');
        if (matchMedia('(max-width: 760px)').matches) { $('mail').scrollIntoView(); $('back').focus({ preventScroll: true }); }
        else $('list').querySelector(`[data-id="${x.id}"]`)?.focus({ preventScroll: true });
      };
      return el('li', {}, b);
    }));
    if (!shown.length) $('list').append(el('li', { className: 'meta', textContent: t('empty') }));
    drawDetail();
  }

  function resultView(r) {
    const box = document.createDocumentFragment();
    if (r.category === 'urgent') box.append(el('p', { className: 'alert', textContent: t('urgentAlert') }));
    const comma = locale === 'en' ? ', ' : '、';
    const people = [r.doctor && r.doctor.name, r.frontDesk && t('frontDesk')].filter(Boolean).join(comma);
    const rows = [['category', ClinicCore.categoryLabel(r.category, locale)], ['routedTo', people || t('notForwarded')], ['reply', t(r.draft ? 'hasDraft' : 'noDraft')]];
    box.append(
      el('dl', { className: 'result' }, ...rows.map(([k, v]) => el('div', {}, el('dt', { textContent: t(k) }), el('dd', { textContent: v })))),
      el('h3', { textContent: t('why') }),
      el('ul', { className: 'why' }, ...r.reasons.map((reason) => el('li', { textContent: ClinicCore.describe(reason, locale) }))));
    return box;
  }

  function drawDetail() {
    const { id, email, result } = items[current];
    const nodes = [el('h2', { textContent: email.subject }), el('p', { className: 'meta', textContent: t('from') + email.from })];
    if (email.replyTo) nodes.push(el('p', { className: 'meta', textContent: t('replyTo') + email.replyTo }));
    nodes.push(el('p', { className: 'quote', textContent: email.body }), resultView(result));
    if (result.draft) {
      const key = locale + id;
      const area = el('textarea', { id: 'draft', className: 'letter', value: edits[key] ?? result.draft, readOnly: sent.has(id) });
      area.oninput = () => { edits[key] = area.value; };
      const mark = el('button', { id: 'mark', className: 'btn go', textContent: t(sent.has(id) ? 'undoSent' : 'markSent') });
      mark.onclick = () => { if (!sent.delete(id)) sent.add(id); drawInbox(); $('mark').focus(); };
      const label = el('label', { textContent: t('editDraft') });
      label.htmlFor = 'draft';
      nodes.push(label, area, mark);
    }
    $('detail').replaceChildren(...nodes);
  }

  function drawSenders(selected) {
    const people = new Map([...data.patients, ...data.queue].map((p) => [p.email, p.name]));
    $('who').replaceChildren(el('option', { value: 'new.patient@example.com', textContent: t('unknownPatient') }),
      ...[...people].map(([email, name]) => el('option', { value: email, textContent: `${name} (${email})` })));
    if (selected) $('who').value = selected;
  }

  function tryIt() {
    const r = ClinicCore.process({ from: $('who').value, subject: $('subject').value, body: $('body').value }, data, data.now);
    const nodes = [el('h2', { textContent: t('result') }), resultView(r)];
    if (r.draft) nodes.push(el('h3', { textContent: t('draft') }), el('p', { className: 'letter', textContent: r.draft }));
    $('tryResult').replaceChildren(...nodes);
  }

  function table(id, keys, rows) {
    const heads = keys.map((k) => (k === 'email' ? 'Email' : t(k)));
    $(id).replaceChildren(el('table', { className: 'stack' },
      el('thead', {}, el('tr', {}, ...heads.map((h) => el('th', { textContent: h })))),
      el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map((cell, i) => {
        const td = el('td', { textContent: cell });
        td.dataset.l = heads[i];
        return td;
      }))))));
  }

  function drawTables() {
    const doctor = (id) => (data.doctors.find((d) => d.id === id) || {}).name || '';
    const status = (s) => ClinicCore.statusLabel(s, locale);
    table('queueTable', ['joined', 'patient', 'doctor', 'status', 'position'],
      data.queue.map((q) => [q.joinedDate, q.name, doctor(q.doctorId), status(q.status), ClinicCore.queuePosition(q, data) || t('none')]));
    table('janeTable', ['time', 'email', 'doctor', 'type', 'status'], data.appointments.map((a) => [a.time, a.email, doctor(a.doctorId), a.type, status(a.status)]));
    table('patientTable', ['patient', 'email', 'doctor'], data.patients.map((p) => [p.name, p.email, doctor(p.doctorId)]));
    table('doctorTable', ['doctor', 'email'], data.doctors.map((d) => [d.name, d.email]));
    $('janeNote').textContent = t('janeNote').replace('{time}', data.settings.janeExportedAt);
  }

  function drawSteps() {
    $('steps').replaceChildren(...[1, 2, 3, 4, 5].map((n) => el('li', {},
      el('span', { className: 'n', textContent: locale === 'en' ? n : '一二三四五'[n - 1] }),
      el('div', {}, el('b', { textContent: t('step' + n) }), t(`step${n}b`)))));
  }

  /** 百子柜。内容全部来自 i18n.js 的固定文字。 */
  function drawCabinet() {
    const W = 120, H = 85, OPEN = 9;
    const index = ClinicCore.LOCALES.indexOf(locale);
    const size = locale === 'en' ? 13 : 20;
    const front = (x, y, name) => `<g transform="translate(${x} ${y})">
      <rect width="112" height="77" rx="3" fill="url(#wood)"/><path d="M2 75V2H110" fill="none" stroke="#c98a5c" stroke-opacity=".55" stroke-width="2"/>
      <path d="M110 3V75H3" fill="none" stroke="#2c120a" stroke-opacity=".6" stroke-width="2"/>
      <rect x="10" y="9" width="92" height="32" rx="2" fill="#f3ead2"/><rect x="13" y="12" width="86" height="26" fill="none" stroke="#b63a27" stroke-opacity=".6"/>
      <text x="56" y="${locale === 'en' ? 30 : 32}" text-anchor="middle" font-size="${size}" font-weight="700" fill="#2a1a12" style="font-family:var(--serif)">${name[index]}</text>
      <ellipse cx="56" cy="50" rx="9" ry="4" fill="url(#brass)"/><circle cx="56" cy="60" r="8.5" fill="none" stroke="#2c120a" stroke-opacity=".45" stroke-width="3" transform="translate(1.5 2)"/>
      <circle cx="56" cy="60" r="8.5" fill="none" stroke="url(#brass)" stroke-width="3"/></g>`;
    let shut = '', open = '';
    HERBS.forEach((name, i) => {
      const x = (i % 6) * W + 4, y = Math.floor(i / 6) * H + 4;
      if (i !== OPEN) { shut += front(x, y, name); return; }
      const berries = [[14, 9], [27, 4], [40, 10], [53, 4], [66, 9], [80, 4], [94, 9], [21, 15], [34, 17], [48, 16], [61, 17], [75, 15], [88, 16]]
        .map(([bx, by], k) => `<ellipse cx="${bx}" cy="${by}" rx="8" ry="5.5" fill="${k % 3 ? '#c8371f' : '#e2553a'}" transform="rotate(${k * 37 % 70 - 35} ${bx} ${by})"/>`).join('');
      open = `<g><rect x="${x}" y="${y}" width="112" height="77" fill="#1d0b06"/><path d="M${x - 5} ${y + 24}h122v96h-122z" fill="#1d0b06" opacity=".45" transform="translate(7 9)"/>
        <g transform="translate(${x} ${y + 6})"><path d="M0 0H112L116 26H-4Z" fill="#3a1a10"/>${berries}
        <path d="M58 6C66-14 86-20 98-16 94-4 78 8 58 6Z" fill="#5f8a57"/><path d="M58 6C72-2 84-10 98-16" stroke="#d6e4c4" fill="none"/>
        <path d="M40 8C28-8 14-12 4-8 8 4 24 12 40 8Z" fill="#7da36c"/><path d="M40 8C28 2 16-4 4-8" stroke="#e4eed6" fill="none"/></g>
        <g transform="translate(${x - 4} ${y + 27}) scale(1.07)">${front(0, 0, name)}</g></g>`;
    });
    $('cabinet').innerHTML = `<defs><linearGradient id="wood" x2="0" y2="1"><stop stop-color="#94512f"/><stop offset="1" stop-color="#6f351f"/></linearGradient>
      <linearGradient id="brass" x2="1" y2="1"><stop stop-color="#f3d38a"/><stop offset="1" stop-color="#a87328"/></linearGradient></defs>
      <rect width="720" height="340" fill="#3b1a10"/>${shut}${open}`;
  }

  $('langs').replaceChildren(...LANGS.map(([code, name]) => el('button', { type: 'button', lang: code, textContent: name, onclick: () => setLocale(code) })));
  $('back').onclick = () => { $('mail').classList.remove('open'); $('list').querySelector('[aria-current=true]')?.focus(); };
  $('form').onsubmit = (e) => { e.preventDefault(); tryIt(); };

  const tabs = [...document.querySelectorAll('[role=tab]')];
  function openTab(tab) {
    tabs.forEach((b) => { const on = b === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $(b.getAttribute('aria-controls')).hidden = !on; });
  }
  tabs.forEach((b, i) => {
    b.onclick = () => openTab(b);
    b.onkeydown = (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (step) { const next = tabs[(i + step + tabs.length) % tabs.length]; openTab(next); next.focus(); }
    };
  });

  openTab(tabs[0]);
  setLocale(locale);
})();
