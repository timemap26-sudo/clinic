/**
 * 诊所邮件助理：在诊所自己的 Google Workspace 内运行，不连接其他服务。
 * 这个版本只转寄和写草稿，没有自动寄出回复的功能。
 *
 * @OnlyCurrentDoc
 */

var TABS = {
  settings: { name: '设定', columns: { '项目': 'key', '内容': 'value' } },
  doctors: { name: '医生', columns: { '代号': 'id', '姓名': 'name', 'email': 'email' } },
  patients: { name: '病人', columns: { '姓名': 'name', 'email': 'email', '医生代号': 'doctorId' } },
  queue: { name: '排期', columns: { '登记日期': 'joinedDate', '姓名': 'name', 'email': 'email', '医生代号': 'doctorId', '状态': 'status' } },
  appointments: { name: 'Jane预约', columns: { 'email': 'email', '医生代号': 'doctorId', '预约时间': 'time', '类型': 'type', '状态': 'status' } },
  templates: { name: '范本', columns: { '类型': 'category', '语言': 'lang', '内容': 'text' } },
  log: { name: '记录', columns: { '时间': 'at', '邮件ID': 'id', '模式': 'mode', '分类': 'category', '医生': 'doctor', '动作': 'action', '说明': 'reasons', '状态': 'status', '链接': 'link' } }
};

var SETTING_KEYS = {
  '诊所名称': 'clinicName', '诊所电话': 'clinicPhone', '诊所地址': 'clinicAddress', '预约网址': 'bookingLink',
  '时区说明': 'timezoneLabel', '诊所网域': 'allowedDomain', '排期计算方式': 'queueScope',
  'Jane导出时间': 'janeExportedAt', 'Jane资料有效小时': 'janeMaxAgeHours'
};

var TRIAL = '试跑';
var DRAFT = '草稿';
var LABEL_STAFF = '诊所助理/待前台处理';
var LABEL_URGENT = '诊所助理/紧急';
var LABEL_DRAFT = '诊所助理/草稿待确认';
var STATUS_COLUMN = 8;

function onOpen() {
  SpreadsheetApp.getUi().createMenu('诊所助理')
    .addItem('1. 建立表格', 'setup')
    .addItem('2. 开始试跑（只记录）', 'startTrial')
    .addItem('3. 正式开始（转寄并写草稿）', 'startDrafting')
    .addSeparator()
    .addItem('立刻执行一次', 'runOnce')
    .addItem('停止', 'stop')
    .addToUi();
}

/** 只建立缺少的分页，不覆盖已有的资料。 */
function setup() {
  var book = SpreadsheetApp.getActive();
  Object.keys(TABS).forEach(function (key) {
    var tab = TABS[key];
    if (book.getSheetByName(tab.name)) return;
    var headers = Object.keys(tab.columns);
    var rows = [headers];
    if (key === 'settings') {
      var defaults = { '时区说明': '诊所当地时间', '排期计算方式': '每位医生分开', 'Jane资料有效小时': 24 };
      Object.keys(SETTING_KEYS).forEach(function (label) { rows.push([label, defaults[label] || '']); });
    }
    if (key === 'templates') {
      Object.keys(ClinicCore.DEFAULT_TEMPLATES).forEach(function (category) {
        ['zh', 'zh-Hant', 'en'].forEach(function (lang) { rows.push([category, lang, ClinicCore.DEFAULT_TEMPLATES[category][lang]]); });
      });
    }
    var sheet = book.insertSheet(tab.name);
    sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
    sheet.setFrozenRows(1);
  });
  notify_('表格已建立。请先填好“设定”“医生”“病人”和“排期”。');
}

function startTrial() { start_(TRIAL); }

function startDrafting() {
  var problems = findProblems_(loadData_(SpreadsheetApp.getActive()));
  if (problems.length) { notify_('还不能正式开始：\n' + problems.join('\n')); return; }
  var ui = SpreadsheetApp.getUi();
  var answer = ui.alert('正式开始', '之后收到的邮件会转寄给负责的医生，并写好回复草稿。草稿不会自动寄出。要开始吗？', ui.ButtonSet.YES_NO);
  if (answer === ui.Button.YES) start_(DRAFT);
}

function start_(mode) {
  removeTriggers_();
  PropertiesService.getScriptProperties().setProperties({ MODE: mode, STARTED_AT: String(Date.now()) });
  ScriptApp.newTrigger('processInbox').timeBased().everyMinutes(5).create();
  notify_(mode === TRIAL ? '已开始试跑。每 5 分钟检查一次，只写记录。' : '已正式开始。每 5 分钟检查一次。');
}

function stop() {
  removeTriggers_();
  PropertiesService.getScriptProperties().deleteProperty('MODE');
  notify_('已停止。');
}

function removeTriggers_() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'processInbox') ScriptApp.deleteTrigger(trigger);
  });
}

function runOnce() {
  if (!PropertiesService.getScriptProperties().getProperty('MODE')) { notify_('请先选择“开始试跑”或“正式开始”。'); return; }
  processInbox();
  notify_('执行完毕，请看“记录”分页。');
}

/** 定时执行的入口。 */
function processInbox() {
  var props = PropertiesService.getScriptProperties();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    var mode = props.getProperty('MODE');
    if (mode !== TRIAL && mode !== DRAFT) return;
    var deadline = Date.now() + 4 * 60 * 1000;
    var book = SpreadsheetApp.getActive();
    var data = loadData_(book);
    if (mode === DRAFT) {
      var problems = findProblems_(data);
      if (problems.length) throw new Error('设定有误，已暂停处理：' + problems.join('；'));
    }
    var log = book.getSheetByName(TABS.log.name);
    var done = readProcessed_(log, mode);
    var own = [Session.getEffectiveUser().getEmail()].concat(GmailApp.getAliases()).map(ClinicCore.address);
    // 试跑会看最近 3 天的邮件；正式模式只处理开始之后收到的邮件
    var since = mode === DRAFT ? Number(props.getProperty('STARTED_AT')) : 0;

    findMessages_(since, done, own).forEach(function (item) {
      if (Date.now() < deadline) handle_(item, mode, data, log, book.getSpreadsheetTimeZone());
    });
  } finally {
    lock.releaseLock();
  }
}

function findMessages_(since, done, own) {
  var found = [];
  var pageSize = 50;
  for (var offset = 0; ; offset += pageSize) {
    var threads = GmailApp.search('in:inbox newer_than:3d', offset, pageSize);
    threads.forEach(function (thread) {
      var messages = thread.getMessages();
      messages.forEach(function (message, index) {
        if (message.isDraft() || message.isInTrash() || done[message.getId()]) return;
        if (message.getDate().getTime() < since) return;
        if (own.indexOf(ClinicCore.address(message.getFrom())) !== -1) return;
        var answered = messages.slice(index + 1).some(function (later) {
          return !later.isDraft() && own.indexOf(ClinicCore.address(later.getFrom())) !== -1;
        });
        found.push({ thread: thread, message: message, answered: answered });
      });
    });
    if (threads.length < pageSize) break;
  }
  return found.sort(function (a, b) { return a.message.getDate() - b.message.getDate(); });
}

function handle_(item, mode, data, log, zone) {
  var message = item.message;
  var now = Utilities.formatDate(new Date(), zone, 'yyyy-MM-dd HH:mm');
  // 先登记再动作：中途失败也不会重复转寄
  log.appendRow([now, message.getId(), mode, '', '', '', '', '处理中', item.thread.getPermalink()]);
  var row = log.getLastRow();
  try {
    var result = ClinicCore.process({
      from: message.getFrom(), replyTo: message.getReplyTo(), subject: message.getSubject(), body: message.getPlainBody(),
      automated: isAutomated_(message), hasAttachments: message.getAttachments({ includeInlineImages: false }).length > 0
    }, data, now);
    if (item.answered && result.draft) {
      result.draft = '';
      result.reasons = result.reasons.filter(function (r) { return r.code !== 'drafted'; }).concat({ code: 'answered' });
    }
    var actions = [];
    if (result.forwardTo) actions.push('转寄');
    if (result.draft) actions.push('写草稿');
    if (result.frontDesk) actions.push('交前台');

    if (mode === DRAFT) {
      if (result.category === 'urgent') addLabel_(item.thread, LABEL_URGENT);
      if (result.frontDesk) addLabel_(item.thread, LABEL_STAFF);
      if (result.forwardTo) message.forward(result.forwardTo);
      if (result.draft) {
        message.createDraftReply(result.draft);
        addLabel_(item.thread, LABEL_DRAFT);
      }
    }
    // 记录中不保留邮件内容和关键词
    var notes = result.reasons.filter(function (r) { return r.code !== 'keywords'; })
      .map(function (r) { return ClinicCore.describe(r); }).join('');
    log.getRange(row, 4, 1, 5).setValues([[ClinicCore.categoryLabel(result.category), result.doctor ? result.doctor.name : '',
      actions.join('、') || '略过', notes, '完成']]);
  } catch (error) {
    log.getRange(row, STATUS_COLUMN).setValue('失败，请人工处理');
    if (mode === DRAFT) addLabel_(item.thread, LABEL_STAFF);
  }
}

function isAutomated_(message) {
  var auto = message.getHeader('Auto-Submitted');
  return Boolean((auto && auto.toLowerCase() !== 'no') || message.getHeader('List-Unsubscribe'));
}

function addLabel_(thread, name) {
  thread.addLabel(GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name));
}

/** 已处理的邮件。上次中断的也不重做，只标示出来让人检查。 */
function readProcessed_(log, mode) {
  var done = {};
  var last = log.getLastRow();
  if (last < 2) return done;
  log.getRange(2, 1, last - 1, STATUS_COLUMN).getValues().forEach(function (row, i) {
    if (row[STATUS_COLUMN - 1] === '处理中') log.getRange(i + 2, STATUS_COLUMN).setValue('中断，请人工检查');
    if (mode === TRIAL || row[2] === DRAFT) done[row[1]] = true;
  });
  return done;
}

function loadData_(book) {
  var zone = book.getSpreadsheetTimeZone();
  var data = {};
  Object.keys(TABS).forEach(function (key) {
    if (key !== 'log') data[key] = readTab_(book, TABS[key], zone);
  });
  if (!book.getSheetByName(TABS.log.name)) throw new Error('缺少“记录”分页，请先执行“建立表格”。');
  var settings = {};
  data.settings.forEach(function (row) { if (SETTING_KEYS[row.key]) settings[SETTING_KEYS[row.key]] = row.value; });
  settings.queueScope = settings.queueScope === '全部一起' ? 'all' : 'doctor';
  data.settings = settings;
  var templates = {};
  data.templates.forEach(function (row) {
    templates[row.category] = templates[row.category] || {};
    templates[row.category][row.lang] = row.text;
  });
  data.templates = templates;
  return data;
}

function readTab_(book, tab, zone) {
  var sheet = book.getSheetByName(tab.name);
  if (!sheet) throw new Error('缺少“' + tab.name + '”分页，请先执行“建立表格”。');
  var values = sheet.getDataRange().getValues();
  var headers = values[0].map(function (h) { return String(h).trim(); });
  var labels = Object.keys(tab.columns);
  labels.forEach(function (label) {
    if (headers.indexOf(label) === -1) throw new Error('“' + tab.name + '”分页缺少“' + label + '”栏。');
  });
  return values.slice(1).filter(function (row) {
    return row.some(function (cell) { return cell !== ''; });
  }).map(function (row) {
    var item = {};
    labels.forEach(function (label) {
      var cell = row[headers.indexOf(label)];
      if (cell instanceof Date) {
        cell = Utilities.formatDate(cell, zone, tab.columns[label] === 'joinedDate' ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm');
      }
      item[tab.columns[label]] = String(cell).trim();
    });
    return item;
  });
}

function findProblems_(data) {
  var problems = [];
  var domain = (data.settings.allowedDomain || '').toLowerCase();
  if (!domain) problems.push('“设定”中没有填诊所网域');
  if (domain === 'gmail.com') problems.push('诊所网域不能是 gmail.com');
  if (!data.doctors.length) problems.push('“医生”分页没有资料');
  var ids = {};
  data.doctors.forEach(function (doctor) {
    if (!doctor.id || ids[doctor.id]) problems.push('医生代号空白或重复：' + doctor.name);
    ids[doctor.id] = true;
    if (ClinicCore.address(doctor.email).split('@')[1] !== domain) problems.push(doctor.name + '的 email 不在诊所网域内');
  });
  return problems;
}

function notify_(message) { SpreadsheetApp.getUi().alert(message); }
