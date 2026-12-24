/**
 * 诊所邮件助理的核心规则。
 *
 * 纯规则，不调用 AI，也不连网。网页示范、Google Apps Script 和测试共用这一份。
 * 修改后请执行 `npm run sync`，把它复制到 apps-script/Core.gs。
 */
var ClinicCore = (function () {
  'use strict';

  // 关键词同时列出简体、繁体和英文。英文按整个单词比对。
  var KEYWORDS = {
    urgent: ['胸痛', '胸闷', '胸悶', '呼吸困难', '呼吸困難', '喘不过气', '喘不過氣', '昏倒', '晕倒', '暈倒',
      '大出血', '自杀', '自殺', '不想活', '中风', '中風', '抽搐', '急救', '紧急', '緊急',
      'chest pain', "can't breathe", 'cannot breathe', 'trouble breathing', 'shortness of breath',
      'suicide', 'suicidal', 'stroke', 'seizure', 'passed out', 'emergency', 'urgent'],
    // 只要出现就交给医生
    clinical: ['药', '藥', '处方', '處方', '副作用', '过敏', '過敏', '剂量', '劑量', '化验', '化驗',
      '检查结果', '檢查結果', '检查报告', '檢查報告', '病历', '病歷', '诊断', '診斷',
      'medication', 'medicine', 'prescription', 'refill', 'side effect', 'side effects', 'allergic', 'dosage',
      'lab result', 'lab results', 'test result', 'test results', 'medical record', 'medical records', 'diagnosis'],
    // 常和预约一起出现；没有预约意图时才当成病情问题
    symptom: ['痛', '疼', '症状', '症狀', '不舒服', '发烧', '發燒', '头晕', '頭暈',
      'pain', 'symptom', 'symptoms', 'fever', 'dizzy', 'hurts'],
    change: ['改期', '改时间', '改時間', '改约', '改約', '取消', '延后', '延後',
      'reschedule', 'cancel', 'change my appointment', 'move my appointment'],
    queue: ['排队', '排隊', '排期', '候补', '候補', '轮到', '輪到', '排到', '进度', '進度', '等候名单', '等候名單',
      'waitlist', 'wait list', 'waiting list', 'in line', 'queue'],
    existing: ['我的预约是', '我的預約是', '预约时间是', '預約時間是', '约在几点', '約在幾點', '约的是几', '約的是幾',
      '确认预约', '確認預約', '确认我的预约', '確認我的預約', '确认一下预约', '確認一下預約',
      'confirm my appointment', 'when is my appointment', 'what time is my appointment'],
    booking: ['预约', '預約', '挂号', '掛號', '看诊', '看診', '初诊', '初診', '复诊', '複診', '约时间', '約時間',
      'appointment', 'book', 'booking', 'schedule', 'consultation', 'visit'],
    remote: ['远程', '遠程', '远端', '遠端', '视频', '視頻', '视讯', '視訊', '线上', '線上', '网上看', '網上看',
      'telehealth', 'telemedicine', 'remote', 'video', 'online', 'virtual', 'zoom'],
    onsite: ['现场', '現場', '当面', '當面', '到诊所', '到診所', '去诊所', '去診所', '亲自', '親自',
      'in person', 'in-person', 'on site', 'on-site', 'at the clinic'],
    overseas: ['境外', '海外', '国外', '國外', '不在美国', '不在美國', '中国', '中國', '台湾', '台灣', '香港', '澳门', '澳門',
      '加拿大', '新加坡', '马来西亚', '馬來西亞', '日本', '英国', '英國', '澳洲', '澳大利亚',
      'overseas', 'abroad', 'outside the us', 'outside the u.s.', 'outside the united states',
      'china', 'taiwan', 'hong kong', 'canada', 'singapore', 'malaysia', 'japan', 'australia'],
    domestic: ['我在美国', '我在美國', '人在美国', '人在美國', '住在美国', '住在美國', '美国境内', '美國境內',
      '加州', '纽约', '紐約', '德州', '新泽西', '新澤西', '华盛顿州', '華盛頓州',
      'california', 'new york', 'texas', 'new jersey', 'washington state', 'in the us', 'in the u.s.', 'in the united states']
  };

  var CATEGORY_LABELS = {
    urgent: '紧急', clinical: '病情问题', change: '改期或取消', queue: '排期进度', existing: '查询已有预约',
    booking_onsite: '预约：境内现场', booking_us_remote: '预约：境内远程', booking_overseas_remote: '预约：境外远程',
    booking_unclear: '预约：类型不明', other: '其他', automated: '系统或广告邮件'
  };

  // 默认范本。正式使用前，请诊所逐条核准；{{ }} 会换成设定或该病人自己的资料。
  var DEFAULT_TEMPLATES = {
    booking_onsite: {
      zh: '您好，\n\n感谢您来信询问现场看诊。\n\n请从这里选择时间：{{bookingLink}}\n看诊地址：{{clinicAddress}}\n\n如需协助，请致电 {{clinicPhone}}。\n\n{{clinicName}}',
      en: 'Hello,\n\nThank you for asking about an in-person visit.\n\nPlease choose a time here: {{bookingLink}}\nClinic address: {{clinicAddress}}\n\nIf you need help, please call {{clinicPhone}}.\n\n{{clinicName}}'
    },
    booking_us_remote: {
      zh: '您好，\n\n感谢您来信询问美国境内的远程看诊。\n\n请先回复您看诊当天所在的州，我们确认医生可以为您服务后，再为您安排时间。\n\n如需协助，请致电 {{clinicPhone}}。\n\n{{clinicName}}',
      en: 'Hello,\n\nThank you for asking about a remote visit within the United States.\n\nPlease reply with the state you will be in on the day of the visit. Once we confirm that a doctor can see you there, we will arrange a time.\n\nIf you need help, please call {{clinicPhone}}.\n\n{{clinicName}}'
    },
    booking_overseas_remote: {
      zh: '您好，\n\n感谢您来信询问美国境外的远程看诊。\n\n境外远程看诊目前需要排期。请回复您所在的国家或地区，以及想看的医生，我们确认后会与您联系。\n\n{{clinicName}}',
      en: 'Hello,\n\nThank you for asking about a remote visit from outside the United States.\n\nThese visits currently have a waiting list. Please reply with the country or region you are in and the doctor you would like to see, and we will contact you after we review it.\n\n{{clinicName}}'
    },
    booking_unclear: {
      zh: '您好，\n\n感谢您来信询问预约。请告诉我们您需要哪一种看诊：\n\n1. 到诊所现场看诊\n2. 美国境内远程看诊（请注明所在的州）\n3. 美国境外远程看诊（请注明所在的国家或地区）\n\n收到后，我们会告诉您下一步。\n\n{{clinicName}}',
      en: 'Hello,\n\nThank you for asking about an appointment. Please tell us which type of visit you need:\n\n1. In person at the clinic\n2. Remote, within the United States (please include your state)\n3. Remote, outside the United States (please include your country or region)\n\nWe will then let you know the next step.\n\n{{clinicName}}'
    },
    queue: {
      zh: '您好，\n\n我们查到您的排期登记日期是 {{joinedDate}}，目前排在第 {{position}} 位。\n\n实际时间会因医生的安排而变动，轮到您时我们会主动联系您。\n\n{{clinicName}}',
      en: 'Hello,\n\nYou joined our waiting list on {{joinedDate}} and are currently number {{position}}.\n\nTiming depends on the doctor\'s schedule. We will contact you when it is your turn.\n\n{{clinicName}}'
    },
    existing: {
      zh: '您好，\n\n您的下一次预约是 {{appointmentTime}}（{{timezoneLabel}}）。\n\n如需更改，请致电 {{clinicPhone}}。\n\n{{clinicName}}',
      en: 'Hello,\n\nYour next appointment is {{appointmentTime}} ({{timezoneLabel}}).\n\nTo change it, please call {{clinicPhone}}.\n\n{{clinicName}}'
    }
  };

  function text(value) { return value === null || value === undefined ? '' : String(value); }

  /** 从 "名字 <a@b.com>" 取出小写的 email；不是单一地址就返回空字串。 */
  function address(value) {
    var raw = text(value).trim();
    var bracket = raw.match(/<([^<>]+)>\s*$/);
    var email = (bracket ? bracket[1] : raw).trim().toLowerCase();
    return /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email) ? email : '';
  }

  /** 去掉引用的旧邮件，避免旧内容影响分类。 */
  function stripQuoted(body) {
    var lines = text(body).replace(/\r\n?/g, '\n').split('\n');
    var kept = [];
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      // Gmail 的引用开头可能折成两行
      var pair = line + ' ' + text(lines[i + 1]).trim();
      if (/^On\b.{5,200}\bwrote:$/i.test(line) || /^On\b.{5,250}\bwrote:$/i.test(pair)) break;
      if (/^(于|在)?.{5,200}(写道|寫道)[:：]$/.test(line)) break;
      if (/^-{2,}\s*(Original Message|Forwarded message|原始邮件|原始郵件)/i.test(line)) break;
      if (line.charAt(0) !== '>') kept.push(lines[i]);
    }
    return kept.join('\n').trim();
  }

  function matches(haystack, group) {
    return KEYWORDS[group].filter(function (word) {
      if (/[^\x00-\x7f]/.test(word)) return haystack.indexOf(word) !== -1;
      var escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp('(^|[^a-z0-9])' + escaped + '(?![a-z0-9])').test(haystack);
    });
  }

  function language(body) { return /[\u4e00-\u9fff]/.test(body) ? 'zh' : 'en'; }

  function isAutomated(email) {
    if (email.automated) return true;
    return /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster|notifications?|newsletter)([+@\-.]|$)/.test(address(email.from));
  }

  function detectIntent(content) {
    var hits = {};
    Object.keys(KEYWORDS).forEach(function (group) { hits[group] = matches(content, group); });
    var admin = ['change', 'queue', 'existing', 'booking'].some(function (g) { return hits[g].length > 0; });

    var category = 'other';
    var used = [];
    if (hits.urgent.length) { category = 'urgent'; used = hits.urgent; }
    else if (hits.clinical.length) { category = 'clinical'; used = hits.clinical; }
    else if (hits.symptom.length && !admin) { category = 'clinical'; used = hits.symptom; }
    else if (hits.change.length) { category = 'change'; used = hits.change; }
    else if (hits.queue.length) { category = 'queue'; used = hits.queue; }
    else if (hits.existing.length) { category = 'existing'; used = hits.existing; }
    else if (hits.booking.length || hits.remote.length || hits.onsite.length) {
      used = hits.booking.concat(hits.remote, hits.onsite, hits.overseas, hits.domestic);
      if (hits.onsite.length && !hits.remote.length) category = 'booking_onsite';
      else if (hits.remote.length && !hits.onsite.length && hits.overseas.length && !hits.domestic.length) category = 'booking_overseas_remote';
      else if (hits.remote.length && !hits.onsite.length && hits.domestic.length && !hits.overseas.length) category = 'booking_us_remote';
      else category = 'booking_unclear';
    }
    return { category: category, keywords: used };
  }

  function sameEmail(rows, email) {
    return (rows || []).filter(function (row) { return address(row.email) === email; });
  }

  /** 名单中的 email 可能由家人共用：医生一致才转寄，多于一人就不透露个人资料。 */
  function identify(from, data) {
    var rows = sameEmail(data.patients, from);
    var ids = [];
    // 境外排期病人可能还没建病人资料，改用排期表上登记的医生
    var source = rows.length ? rows : sameEmail(data.queue, from);
    source.forEach(function (r) { if (r.doctorId && ids.indexOf(r.doctorId) === -1) ids.push(r.doctorId); });
    var doctor = null;
    if (ids.length === 1) {
      doctor = (data.doctors || []).filter(function (d) { return d.id === ids[0]; })[0] || null;
    }
    return { count: rows.length, doctor: doctor, doctorCount: ids.length };
  }

  /** 依登记日期排名，只计算仍在等候的人；同一天按表格原来的顺序。 */
  function queuePosition(row, data) {
    var perDoctor = (data.settings || {}).queueScope !== 'all';
    var waiting = (data.queue || []).map(function (r, i) { return { row: r, index: i }; }).filter(function (x) {
      return x.row.status === '等候中' && (!perDoctor || x.row.doctorId === row.doctorId);
    });
    waiting.sort(function (a, b) {
      return a.row.joinedDate < b.row.joinedDate ? -1 : a.row.joinedDate > b.row.joinedDate ? 1 : a.index - b.index;
    });
    for (var i = 0; i < waiting.length; i++) if (waiting[i].row === row) return i + 1;
    return 0;
  }

  function render(category, lang, values, templates) {
    var set = (templates && templates[category]) || DEFAULT_TEMPLATES[category];
    var source = set && (set[lang] || set.zh);
    if (!source) return { text: '', missing: ['范本'] };
    var missing = [];
    var output = source.replace(/\{\{\s*(\w+)\s*\}\}/g, function (_, key) {
      var value = text(values[key]).trim();
      if (!value && missing.indexOf(key) === -1) missing.push(key);
      return value;
    });
    return { text: missing.length ? '' : output, missing: missing };
  }

  /**
   * 决定一封邮件怎么处理。只返回建议，不寄信。
   * now 与预约时间都用诊所当地时间的 "YYYY-MM-DD HH:mm"。
   */
  function process(email, data, now) {
    var settings = data.settings || {};
    var from = address(email.from);
    var fresh = stripQuoted(email.body);
    var content = (text(email.subject) + '\n' + fresh).toLowerCase().replace(/[\u2018\u2019]/g, "'");
    var reasons = [];
    var result = {
      category: 'automated', categoryLabel: '', doctor: null, forwardTo: '', frontDesk: false,
      draft: '', language: language(fresh || text(email.subject)), reasons: reasons
    };
    function finish() { result.categoryLabel = CATEGORY_LABELS[result.category]; return result; }
    function toStaff(reason) { result.frontDesk = true; result.draft = ''; reasons.push(reason); return finish(); }

    if (isAutomated(email)) {
      reasons.push('这是系统或自动发出的邮件，不转寄也不回复。');
      return finish();
    }

    var intent = detectIntent(content);
    result.category = intent.category;
    if (intent.keywords.length) reasons.push('看到的关键词：' + intent.keywords.slice(0, 5).join('、') + '。');

    var person = identify(from, data);
    if (person.doctor) {
      var target = address(person.doctor.email);
      var domain = text(settings.allowedDomain).trim().toLowerCase();
      if (target && domain && target.split('@')[1] === domain) {
        result.doctor = person.doctor;
        result.forwardTo = target;
        reasons.push('寄件人在' + (person.count ? '病人名单' : '排期表') + '中，由' + person.doctor.name + '负责。');
      } else {
        result.frontDesk = true;
        reasons.push('医生的 email 不在诊所网域内，已停止转寄。');
      }
    } else {
      result.frontDesk = true;
      reasons.push(person.doctorCount > 1 ? '这个 email 对应多位医生，请前台确认。' :
        person.count ? '名单中没有填写有效的负责医生，请前台确认。' : '寄件人不在病人名单中，请前台确认。');
    }

    // 回信地址和寄件人不同时，草稿可能寄给别人
    var replyTo = text(email.replyTo).trim();
    if (!from || (replyTo && address(replyTo) !== from)) return toStaff('回信地址与寄件人不同，为保护隐私，不写草稿。');
    if (email.hasAttachments && intent.category !== 'urgent') reasons.push('邮件有附件，程序没有读取附件内容。');

    if (intent.category === 'urgent') return toStaff('可能是紧急状况，请立刻由人处理。');
    if (intent.category === 'clinical') return toStaff('涉及病情，由医生或护理人员回复。');
    if (intent.category === 'change') return toStaff('改期和取消要在 Jane 里由人操作。');
    if (intent.category === 'other') return toStaff('无法判断内容，请前台查看。');

    var values = {};
    ['clinicName', 'clinicPhone', 'clinicAddress', 'bookingLink', 'timezoneLabel'].forEach(function (k) { values[k] = settings[k]; });

    if (intent.category === 'queue' || intent.category === 'existing') {
      if (person.count > 1) return toStaff('多位病人共用这个 email，不能自动透露个人资料。');
    }
    if (intent.category === 'queue') {
      var rows = sameEmail(data.queue, from);
      if (!rows.length) return toStaff('排期表中找不到这个 email。');
      if (rows.length > 1) return toStaff('排期表中有多笔相同 email 的登记。');
      if (rows[0].status !== '等候中') return toStaff('排期状态是“' + (text(rows[0].status) || '空白') + '”，请前台回复。');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(text(rows[0].joinedDate))) return toStaff('排期表的登记日期格式不正确。');
      if (rows[0].joinedDate > now.slice(0, 10)) return toStaff('排期表的登记日期在未来，请前台检查。');
      var invalid = (data.queue || []).some(function (r) {
        return r.status === '等候中' && !/^\d{4}-\d{2}-\d{2}$/.test(text(r.joinedDate));
      });
      if (invalid) return toStaff('排期表中有等候者的登记日期不正确，无法可靠计算顺序。');
      values.joinedDate = rows[0].joinedDate;
      values.position = queuePosition(rows[0], data);
      reasons.push('email 与排期表相符，只回复本人的顺序。');
    }
    if (intent.category === 'existing') {
      if (!person.count) return toStaff('寄件人不在病人名单中，不能透露预约资料。');
      var exported = text(settings.janeExportedAt);
      var age = hoursBetween(exported, now);
      var limit = Number(settings.janeMaxAgeHours) || 24;
      if (age === null || age < 0 || age > limit) return toStaff('Jane 导出资料已超过 ' + limit + ' 小时或时间不明，请到 Jane 查询。');
      var upcoming = sameEmail(data.appointments, from).filter(function (a) {
        return a.status === '已确认' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(text(a.time)) && a.time >= now;
      }).sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; });
      if (!upcoming.length) return toStaff('Jane 导出资料中找不到之后的预约。');
      values.appointmentTime = upcoming[0].time;
      reasons.push('email 与 Jane 导出资料相符，只回复本人的预约。');
    }

    var draft = render(intent.category, result.language, values, data.templates);
    if (draft.missing.length) return toStaff('范本或设定还没填好：' + draft.missing.join('、') + '。');
    result.draft = draft.text;
    reasons.push('已写好草稿，要由人看过再寄。');
    return finish();
  }

  function hoursBetween(start, end) {
    function parse(v) {
      var m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(v);
      return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) : null;
    }
    var a = parse(start), b = parse(end);
    return a === null || b === null ? null : (b - a) / 3600000;
  }

  return {
    process: process, address: address, stripQuoted: stripQuoted, queuePosition: queuePosition,
    CATEGORY_LABELS: CATEGORY_LABELS, DEFAULT_TEMPLATES: DEFAULT_TEMPLATES, KEYWORDS: KEYWORDS
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = ClinicCore;
