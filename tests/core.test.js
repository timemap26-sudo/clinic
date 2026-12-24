const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Core = require('../docs/core.js');
const demoData = require('../docs/demo-data.js');
const Demo = demoData('zh-Hans');

const clone = (v) => JSON.parse(JSON.stringify(v));
const run = (email, change) => {
  const data = clone(Demo);
  if (change) change(data);
  return Core.process({ from: 'patient.a@example.com', subject: '', ...email }, data, data.now);
};

test('示范邮件的分类、转寄和草稿都符合预期', () => {
  const expected = [
    ['queue', 'li', true], ['booking_us_remote', 'li', true], ['booking_overseas_remote', null, true],
    ['existing', 'zhang', true], ['clinical', 'wang', false], ['urgent', 'chen', false],
    ['booking_onsite', null, true], ['change', 'zhang', false], ['queue', 'wang', false],
    ['booking_unclear', 'li', false], ['booking_unclear', null, true], ['automated', null, false]
  ];
  for (const locale of Core.LOCALES) {
    const data = demoData(locale);
    const actual = data.emails.map((e) => {
      const r = Core.process(e, data, data.now);
      return [r.category, r.doctor && r.doctor.id, Boolean(r.draft)];
    });
    assert.deepEqual(actual, expected, locale);
  }
});

test('草稿跟随病人写信用的语言', () => {
  const expected = { 'zh-Hans': 'zh', 'zh-Hant': 'zh-Hant', en: 'en' };
  for (const locale of Core.LOCALES) {
    const data = demoData(locale);
    for (const e of data.emails) {
      const r = Core.process(e, data, data.now);
      if (r.draft) assert.equal(r.language, expected[locale], e.subject);
    }
  }
  assert.match(run({ body: '請問排隊進度', from: 'patient.e@example.com' }).draft, /目前排在第 2 位。\n\n實際時間/);
});

test('每个判断原因在三种语言都有文字', () => {
  const asks = ['胸痛', '药', '改期', '你好', '排期进度', '我的预约是哪天', '想预约现场看诊'];
  for (const from of ['patient.e@example.com', 'patient.b@example.com', 'family.g@example.com', 'x@example.com']) {
    for (const body of asks) {
      for (const reason of run({ from, body }).reasons) {
        for (const locale of Core.LOCALES) assert.doesNotMatch(Core.describe(reason, locale), /undefined|[{}]/);
        if (reason.code !== 'keywords' && !reason.name) assert.doesNotMatch(Core.describe(reason, 'en'), /[\u4e00-\u9fff]/);
      }
    }
  }
});

test('状态接受简体、繁体和英文', () => {
  const ask = { from: 'patient.b@example.com', body: 'when is my appointment' };
  assert.notEqual(run(ask, (d) => { d.appointments[0].status = '已確認'; }).draft, '');
  assert.notEqual(run(ask, (d) => { d.appointments[0].status = 'Confirmed'; }).draft, '');
  assert.equal(run(ask, (d) => { d.appointments[0].status = '已取消'; }).draft, '');
});

test('排期只计算同一位医生仍在等候的人', () => {
  assert.match(run({ from: 'patient.e@example.com', body: '请问排期进度' }).draft, /2024-09-02.*第 2 位/s);
  assert.match(run({ from: 'patient.k@example.com', body: '请问排期进度' }).draft, /第 3 位/);
  assert.match(run({ from: 'patient.k@example.com', body: '请问排期进度' }, (d) => { d.settings.queueScope = 'all'; }).draft, /第 4 位/);
});

test('不在病人名单、但在排期表的人，会转给登记的医生', () => {
  const r = run({ from: 'patient.k@example.com', body: '请问排期进度' });
  assert.equal(r.doctor.id, 'li');
  assert.equal(r.frontDesk, false);
});

test('草稿不会出现其他病人的资料', () => {
  const draft = run({ from: 'patient.e@example.com', body: 'patient.h@example.com 排到第几位？排期' }).draft;
  assert.doesNotMatch(draft, /patient\.h|2024-03-11|测试病人/);
});

test('排期对不上、重复、日期有误或已安排时转人工', () => {
  const ask = { from: 'patient.e@example.com', body: '请问排期进度' };
  for (const change of [
    (d) => { d.queue = d.queue.filter((q) => q.email !== ask.from); },
    (d) => { d.queue.push(clone(d.queue[2])); },
    (d) => { d.queue[2].status = '已安排'; },
    (d) => { d.queue[2].joinedDate = '2024/9/2'; },
    (d) => { d.queue[0].joinedDate = ''; }
  ]) {
    const r = run(ask, change);
    assert.equal(r.draft, '');
    assert.equal(r.frontDesk, true);
  }
});

test('回信地址不同，或寄件地址无效时不写草稿', () => {
  assert.equal(run({ replyTo: 'x@evil.example', body: '想预约现场看诊' }).draft, '');
  assert.equal(run({ replyTo: 'patient.a@example.com, x@evil.example', body: '想预约现场看诊' }).draft, '');
  assert.equal(run({ from: 'not-an-email', body: '想预约现场看诊' }).draft, '');
  assert.notEqual(run({ replyTo: 'A <PATIENT.A@example.com>', body: '想预约现场看诊' }).draft, '');
});

test('显示名称里的 email 不会被当成寄件人', () => {
  assert.equal(Core.address('"patient.a@example.com" <x@evil.example>'), 'x@evil.example');
});

test('紧急和病情优先于预约，而且不写草稿', () => {
  assert.equal(run({ body: '想预约，但我现在胸痛' }).category, 'urgent');
  assert.equal(run({ body: '想预约，顺便问药的副作用' }).category, 'clinical');
  assert.equal(run({ body: 'I can’t breathe, need appointment' }).category, 'urgent');
  assert.equal(run({ body: '最近腰痛，想预约现场看诊' }).category, 'booking_onsite');
  assert.equal(run({ body: '最近腰痛' }).category, 'clinical');
});

test('引用的旧邮件不影响分类', () => {
  const body = '想预约现场看诊\n\nOn Mon, Dec 21, 2026 at 9:00 AM Clinic\n<front@clinic.example> wrote:\n> 胸痛请拨打急救电话';
  assert.equal(run({ body }).category, 'booking_onsite');
});

test('英文按整个单词比对', () => {
  assert.equal(run({ body: 'I left my notebook there' }).category, 'other');
  assert.equal(run({ body: 'Here is my Facebook page' }).category, 'other');
});

test('繁体中文可以分类', () => {
  assert.equal(run({ body: '我人在美國，想預約視訊看診' }).category, 'booking_us_remote');
  assert.equal(run({ body: '請問目前排隊進度' }).category, 'queue');
});

test('只转寄到诊所网域', () => {
  const outside = run({ body: '想预约现场看诊' }, (d) => { d.doctors[0].email = 'doctor@gmail.com'; });
  assert.equal(outside.forwardTo, '');
  assert.equal(outside.frontDesk, true);
  assert.equal(run({ body: '想预约' }, (d) => { d.settings.allowedDomain = ''; }).forwardTo, '');
});

test('同一 email 对应不同医生时不猜', () => {
  const r = run({ from: 'family.g@example.com', body: '想预约现场看诊' }, (d) => { d.patients[7].doctorId = 'li'; });
  assert.equal(r.forwardTo, '');
  assert.equal(r.frontDesk, true);
});

test('Jane 资料过期或预约已过时，不回复预约时间', () => {
  const ask = { from: 'patient.b@example.com', body: 'when is my appointment' };
  assert.match(run(ask).draft, /2026-12-30 10:30/);
  assert.equal(run(ask, (d) => { d.settings.janeExportedAt = '2026-12-22 08:00'; }).draft, '');
  assert.equal(run(ask, (d) => { d.settings.janeExportedAt = ''; }).draft, '');
  assert.equal(run(ask, (d) => { d.appointments[0].time = '2026-12-01 10:30'; }).draft, '');
});

test('设定没填好时不写草稿', () => {
  const r = run({ body: '想预约现场看诊' }, (d) => { d.settings.bookingLink = ''; });
  assert.equal(r.draft, '');
  assert.match(Core.describe(r.reasons.at(-1), 'zh-Hant'), /預約網址/);
});

test('Apps Script 的核心规则与网页版一致', () => {
  const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  assert.equal(read('apps-script/Core.gs'), read('docs/core.js'));
});

test('界面文字三种语言都齐全，页面用到的都存在', () => {
  const { UI_TEXT, HERBS } = require('../docs/i18n.js');
  for (const [key, values] of [...Object.entries(UI_TEXT), ...HERBS.entries()]) {
    assert.equal(values.length, 3, key);
    assert.ok(values.every(Boolean), key);
    assert.doesNotMatch(values[2], /[\u4e00-\u9fff]/, key);
  }
  const html = fs.readFileSync(path.join(__dirname, '../docs/index.html'), 'utf8');
  for (const [, key] of html.matchAll(/data-t="(\w+)"/g)) assert.ok(UI_TEXT[key], key);
});
