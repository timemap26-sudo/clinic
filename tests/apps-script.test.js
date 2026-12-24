// 用模拟的 Gmail 和 Google 表格执行 Apps Script，检查动作本身。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Demo = require('../docs/demo-data.js')('zh-Hans');

const read = (f) => fs.readFileSync(path.join(__dirname, '../apps-script', f), 'utf8');

function sheet(rows = []) {
  return {
    rows, setFrozenRows() {}, getLastRow: () => rows.length, appendRow: (r) => rows.push([...r]),
    getDataRange: () => ({ getValues: () => rows.map((r) => [...r]) }),
    getRange: (r, c, h = 1, w = 1) => ({
      getValues: () => rows.slice(r - 1, r - 1 + h).map((x) => x.slice(c - 1, c - 1 + w)),
      setValue: (v) => { rows[r - 1][c - 1] = v; },
      setValues: (v) => v.forEach((line, i) => { rows[r - 1 + i] = rows[r - 1 + i] || []; line.forEach((x, j) => { rows[r - 1 + i][c - 1 + j] = x; }); })
    })
  };
}

function world(emails, options = {}) {
  const sheets = {}, props = {}, alerts = [], labels = {}, events = [];
  let triggers = [];
  const threads = emails.map((e, i) => {
    const thread = { labels: [], addLabel: (l) => thread.labels.push(l.name), getPermalink: () => 'https://mail.example/' + i };
    const make = (m, id) => ({
      getId: () => id, isDraft: () => false, isInTrash: () => false, getDate: () => new Date(m.date || Date.now() + 1000),
      getFrom: () => m.from, getReplyTo: () => m.replyTo || '', getSubject: () => m.subject || '', getPlainBody: () => m.body || '',
      getHeader: (h) => (m.headers || {})[h] || '', getAttachments: () => [],
      forward: (to) => { if (options.failForward) throw new Error('quota'); events.push(['forward', id, to]); },
      createDraftReply: (body) => events.push(['draft', id, body])
    });
    const all = [make(e, 'm' + i), ...(e.later || []).map((l, j) => make(l, `m${i}-${j}`))];
    thread.getMessages = () => all;
    return thread;
  });
  const book = {
    getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => (sheets[n] = sheet()),
    getSpreadsheetTimeZone: () => 'America/Los_Angeles'
  };
  const context = vm.createContext({
    Date,
    SpreadsheetApp: { getActive: () => book, getUi: () => ({ alert: (...a) => { alerts.push(a.join(' ')); return 'YES'; }, Button: { YES: 'YES' }, ButtonSet: { YES_NO: 1 } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperties: (p) => Object.assign(props, p), deleteProperty: (k) => delete props[k] }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ScriptApp: {
      getProjectTriggers: () => triggers, deleteTrigger: (t) => { triggers = triggers.filter((x) => x !== t); },
      newTrigger: (f) => ({ timeBased: () => ({ everyMinutes: () => ({ create: () => triggers.push({ getHandlerFunction: () => f }) }) }) })
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'front@clinic.example' }) },
    GmailApp: { getAliases: () => [], search: (q, o, n) => threads.slice(o, o + n), getUserLabelByName: (n) => labels[n], createLabel: (n) => (labels[n] = { name: n }) },
    Utilities: {
      formatDate: (d, zone, f) => {
        const s = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' }).format(d);
        return f === 'yyyy-MM-dd' ? s.slice(0, 10) : s;
      }
    }
  });
  vm.runInContext(read('Core.gs') + '\n' + read('Code.gs'), context);
  context.setup();
  const set = (k, v) => { sheets['设定'].rows.find((r) => r[0] === k)[1] = v; };
  set('诊所名称', '示范诊所'); set('诊所电话', '555-0100'); set('诊所地址', '100 Example Street');
  set('预约网址', 'https://booking.example.com'); set('诊所网域', 'clinic.example');
  Demo.doctors.forEach((d) => sheets['医生'].rows.push([d.id, d.name, d.email]));
  Demo.patients.forEach((p) => sheets['病人'].rows.push([p.name, p.email, p.doctorId]));
  Demo.queue.forEach((q) => sheets['排期'].rows.push([new Date(q.joinedDate + 'T12:00:00-08:00'), q.name, q.email, q.doctorId, q.status]));
  return { context, sheets, props, alerts, events, threads, log: () => sheets['记录'].rows.slice(1), triggers: () => triggers };
}

const queueMail = { from: 'patient.e@example.com', subject: '排期进度' };

test('试跑只写记录，不转寄、不写草稿、不加标签', () => {
  const w = world([queueMail]);
  w.context.startTrial();
  w.context.processInbox();
  assert.deepEqual(w.events, []);
  assert.deepEqual(w.threads[0].labels, []);
  assert.equal(w.log().length, 1);
  assert.equal(w.log()[0][7], '完成');
});

test('正式模式转寄并写草稿，重复执行不会重做', () => {
  const w = world([queueMail]);
  w.context.startDrafting();
  w.context.processInbox();
  w.context.processInbox();
  assert.equal(w.events.length, 2);
  assert.deepEqual(w.events[0], ['forward', 'm0', 'li@clinic.example']);
  assert.match(w.events[1][2], /2024-09-02.*第 2 位/s);
});

test('试跑过的邮件，正式开始后只处理开始之后收到的', () => {
  const w = world([{ ...queueMail, date: Date.now() - 3600e3 }]);
  w.context.startTrial(); w.context.processInbox();
  w.context.startDrafting(); w.context.processInbox();
  assert.deepEqual(w.events, []);
});

test('转寄失败会标示给前台，而且不会重试造成重复', () => {
  const w = world([queueMail], { failForward: true });
  w.context.startDrafting(); w.context.processInbox(); w.context.processInbox();
  assert.equal(w.log().length, 1);
  assert.equal(w.log()[0][7], '失败，请人工处理');
  assert.ok(w.threads[0].labels.includes('诊所助理/待前台处理'));
});

test('已人工回复、自己寄出的和自动邮件，不写草稿', () => {
  const w = world([
    { ...queueMail, later: [{ from: 'front@clinic.example' }] },
    { from: 'front@clinic.example', subject: '预约' },
    { from: 'patient.a@example.com', subject: '预约', headers: { 'Auto-Submitted': 'auto-replied' } }
  ]);
  w.context.startDrafting(); w.context.processInbox();
  assert.deepEqual(w.events.map((e) => e[0]), ['forward']);
});

test('医生 email 不在诊所网域时，不能正式开始', () => {
  const w = world([queueMail]);
  w.sheets['医生'].rows[1][2] = 'doctor@gmail.com';
  w.context.startDrafting();
  assert.equal(w.triggers().length, 0);
  assert.match(w.alerts.at(-1), /不在诊所网域内/);
});

test('记录不含邮件内容，重新建立表格不会清掉资料', () => {
  const w = world([{ from: 'patient.c@example.com', subject: '副作用', body: '秘密内容 药' }]);
  w.context.startDrafting(); w.context.processInbox(); w.context.setup();
  assert.doesNotMatch(JSON.stringify(w.log()), /秘密内容|副作用|patient\.c/);
  assert.equal(w.sheets['医生'].rows.length, 5);
});

test('停止后不再处理', () => {
  const w = world([queueMail]);
  w.context.startDrafting(); w.context.stop(); w.context.processInbox();
  assert.equal(w.triggers().length, 0);
  assert.deepEqual(w.events, []);
});
