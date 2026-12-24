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
    drawInbox(); drawSenders(sender); tryIt(); drawTables(); drawSteps();
  }

  const isDraft = (x) => x.result.draft && !sent.has(x.id);
  const isStaff = (x) => !x.result.draft && x.result.category !== 'automated';
  const stateText = (x) => t(sent.has(x.id) ? 'sent' : x.result.draft ? 'draftWaiting' : isStaff(x) ? 'byStaff' : 'skipped');
  const FILTERS = [['all', 'all', () => true], ['draft', 'draftWaiting', isDraft], ['staff', 'byStaff', isStaff]];

  /** 清单左侧的小方块：医生的姓，或前台。 */
  function badgeText(r) {
    if (r.category === 'automated') return '–';
    if (!r.doctor) return t('deskBadge');
    return locale === 'en' ? r.doctor.name.replace('Dr. ', '') : r.doctor.name.charAt(0);
  }

  function drawInbox() {
    $('summary').textContent = t('summary').replace('{all}', items.length)
      .replace('{draft}', items.filter(isDraft).length).replace('{staff}', items.filter(isStaff).length);
    $('filters').replaceChildren(...FILTERS.map(([key, label, test]) => {
      const b = el('button', { className: 'btn', textContent: `${t(label)} ${items.filter(test).length}` });
      b.setAttribute('aria-pressed', key === filter);
      b.onclick = () => { filter = key; drawInbox(); $('filters').children[FILTERS.findIndex((f) => f[0] === key)].focus(); };
      return b;
    }));
    const shown = items.filter(FILTERS.find((f) => f[0] === filter)[2]);
    $('list').replaceChildren(...shown.map((x) => {
      const urgent = x.result.category === 'urgent';
      const badge = x.result.category === 'automated' ? ' off' : urgent ? ' urgent' : '';
      const b = el('button', {}, el('i', { className: 'badge' + badge + (x.result.doctor ? '' : ' wide'), textContent: badgeText(x.result) }), el('b', { textContent: x.email.subject }), el('span', { className: 'state' + (urgent ? ' hot' : ''), textContent: stateText(x) }),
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

  $('langs').replaceChildren(...LANGS.map(([code, name]) => el('button', { type: 'button', lang: code, textContent: name, onclick: () => setLocale(code) })));
  $('back').onclick = () => { $('mail').classList.remove('open'); $('list').querySelector('[aria-current=true]')?.focus(); };
  $('form').onsubmit = (e) => { e.preventDefault(); tryIt(); };

  const tabs = [...document.querySelectorAll('[role=tab]')];
  function openTab(tab) {
    tabs.forEach((b) => { const on = b === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $(b.getAttribute('aria-controls')).hidden = !on; });
    $('hero').hidden = tab.id !== 't-inbox';
    $('goTry').hidden = tab.id === 't-try';
  }
  tabs.forEach((b, i) => {
    b.onclick = () => openTab(b);
    b.onkeydown = (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (step) { const next = tabs[(i + step + tabs.length) % tabs.length]; openTab(next); next.focus(); }
    };
  });

  $('goTry').onclick = () => { openTab($('t-try')); $('t-try').focus({ preventScroll: true }); scrollTo(0, 0); };

  openTab(tabs[0]);
  setLocale(locale);
})();
