/**
 * 全部是虚构资料，只供示范。请勿在这个公开仓库放入真实病人资料。
 * demoData(locale) 返回指定语言的版本；三个一组的文字依序是简体、繁体、英文。
 */
function demoData(locale) {
  var index = Math.max(0, ['zh-Hans', 'zh-Hant', 'en'].indexOf(locale));
  function t(hans, hant, en) { return [hans, hant, en][index]; }
  function patient(code) { return t('测试病人 ', '測試病人 ', 'Test patient ') + code; }
  function mail(name, email, subject, body, extra) {
    return Object.assign({ from: name + ' <' + email + '>', subject: subject, body: body }, extra);
  }
  var newPatient = t('新病人', '新病人', 'New patient');

  return {
    now: '2026-12-24 12:00',
    settings: {
      clinicName: t('示范诊所', '示範診所', 'Sample Clinic'), clinicPhone: '555-0100', clinicAddress: '100 Example Street',
      bookingLink: 'https://booking.example.com', timezoneLabel: t('诊所当地时间', '診所當地時間', 'clinic local time'),
      allowedDomain: 'clinic.example', queueScope: 'doctor', janeExportedAt: '2026-12-24 08:00', janeMaxAgeHours: 24
    },
    doctors: [
      { id: 'li', name: t('李医生', '李醫生', 'Dr. Li'), email: 'li@clinic.example' },
      { id: 'zhang', name: t('张医生', '張醫生', 'Dr. Zhang'), email: 'zhang@clinic.example' },
      { id: 'wang', name: t('王医生', '王醫生', 'Dr. Wang'), email: 'wang@clinic.example' },
      { id: 'chen', name: t('陈医生', '陳醫生', 'Dr. Chen'), email: 'chen@clinic.example' }
    ],
    patients: [
      { name: patient('A'), email: 'patient.a@example.com', doctorId: 'li' },
      { name: patient('B'), email: 'patient.b@example.com', doctorId: 'zhang' },
      { name: patient('C'), email: 'patient.c@example.com', doctorId: 'wang' },
      { name: patient('D'), email: 'patient.d@example.com', doctorId: 'chen' },
      { name: patient('E'), email: 'patient.e@example.com', doctorId: 'li' },
      { name: patient('F'), email: 'patient.f@example.com', doctorId: 'zhang' },
      { name: patient('G1'), email: 'family.g@example.com', doctorId: 'wang' },
      { name: patient('G2'), email: 'family.g@example.com', doctorId: 'wang' }
    ],
    queue: [
      { name: patient('H'), email: 'patient.h@example.com', doctorId: 'li', joinedDate: '2024-03-11', status: '等候中' },
      { name: patient('J'), email: 'patient.j@example.com', doctorId: 'li', joinedDate: '2024-05-20', status: '已安排' },
      { name: patient('E'), email: 'patient.e@example.com', doctorId: 'li', joinedDate: '2024-09-02', status: '等候中' },
      { name: patient('F'), email: 'patient.f@example.com', doctorId: 'zhang', joinedDate: '2025-01-15', status: '等候中' },
      { name: patient('K'), email: 'patient.k@example.com', doctorId: 'li', joinedDate: '2025-04-08', status: '等候中' }
    ],
    appointments: [
      { email: 'patient.b@example.com', doctorId: 'zhang', time: '2026-12-30 10:30', type: t('境内现场', '境內現場', 'In person, US'), status: '已确认' },
      { email: 'patient.d@example.com', doctorId: 'chen', time: '2027-01-05 14:00', type: t('境内远程', '境內遠端', 'Remote, US'), status: '已确认' }
    ],
    emails: [
      mail(patient('E'), 'patient.e@example.com', t('请问排期进度', '請問排期進度', 'Waiting list question'),
        t('您好，我 2024 年就登记了境外远程看诊，请问现在排到第几位？', '您好，我 2024 年就登記了境外遠端看診，請問現在排到第幾位？',
          'Hello, I joined the waiting list for an overseas remote visit in 2024. What number am I now?')),
      mail(patient('A'), 'patient.a@example.com', t('想预约远程看诊', '想預約遠端看診', 'Booking a remote visit'),
        t('您好，我现在住在加州，想预约视频看诊，请问怎么安排？', '您好，我現在住在加州，想預約視訊看診，請問怎麼安排？',
          'Hello, I live in California and would like to book a video visit. How do I arrange it?')),
      mail(newPatient, 'new.one@example.com', t('海外看诊', '海外看診', 'Visit from overseas'),
        t('您好，我人在台湾，想预约线上看诊，请问流程是什么？', '您好，我人在台灣，想預約線上看診，請問流程是什麼？',
          'Hello, I am in Taiwan and would like to book an online visit. How does it work?')),
      mail(patient('B'), 'patient.b@example.com', t('确认预约', '確認預約', 'Confirm my appointment'),
        t('您好，请问我的预约是哪一天？谢谢。', '您好，請問我的預約是哪一天？謝謝。', 'Hi, when is my appointment? Thank you.')),
      mail(patient('C'), 'patient.c@example.com', t('关于用药', '關於用藥', 'About my medication'),
        t('王医生您好，我吃了新的药之后有点头晕，需要停药吗？', '王醫生您好，我吃了新的藥之後有點頭暈，需要停藥嗎？',
          'Hello Dr. Wang, I feel a little dizzy since starting the new medication. Should I stop taking it?')),
      mail(patient('D'), 'patient.d@example.com', t('身体很不舒服', '身體很不舒服', 'Feeling very unwell'),
        t('我从今天早上开始胸痛，呼吸困难，该怎么办？', '我從今天早上開始胸痛，呼吸困難，該怎麼辦？',
          'I have had chest pain and trouble breathing since this morning. What should I do?')),
      mail(newPatient, 'new.two@example.com', t('想约时间', '想約時間', 'Finding a time'),
        t('你好，最近腰痛，想到诊所现场看诊，请问什么时候有空？', '你好，最近腰痛，想到診所現場看診，請問什麼時候有空？',
          'Hello, I have back pain and would like to be seen in person at the clinic. When are you available?')),
      mail(patient('F'), 'patient.f@example.com', t('改期', '改期', 'Reschedule'),
        t('您好，我下周有事，想把预约改期。', '您好，我下週有事，想把預約改期。', 'Hello, something came up next week and I need to reschedule.')),
      mail(patient('G'), 'family.g@example.com', t('排队进度', '排隊進度', 'Waiting list'),
        t('请问我先生排到了吗？', '請問我先生排到了嗎？', 'Has my husband reached the top of the waiting list?')),
      mail(patient('A'), 'patient.a@example.com', t('预约', '預約', 'Appointment'),
        t('请把我的预约资料寄给我。', '請把我的預約資料寄給我。', 'Please send me my appointment details.'), { replyTo: 'someone.else@example.net' }),
      mail(newPatient, 'new.three@example.com', t('想看诊', '想看診', 'Seeing a doctor'),
        t('你好，我想预约，请问有哪些看诊方式？', '你好，我想預約，請問有哪些看診方式？', 'Hello, I would like to book an appointment. What are my options?')),
      mail(t('供应商', '供應商', 'Supplier'), 'no-reply@vendor.example', t('年终优惠', '年終優惠', 'Year-end offer'),
        t('诊所用品优惠中，立即订购。', '診所用品優惠中，立即訂購。', 'Clinic supplies are on sale. Order now.'))
    ]
  };
}
if (typeof module !== 'undefined' && module.exports) module.exports = demoData;
