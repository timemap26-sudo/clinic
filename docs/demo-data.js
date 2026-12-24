/** 全部是虚构资料，只供示范。请勿在这个公开仓库放入真实病人资料。 */
var DemoData = {
  now: '2026-12-24 12:00',
  settings: {
    clinicName: '示范诊所', clinicPhone: '555-0100', clinicAddress: '100 Example Street',
    bookingLink: 'https://booking.example.com', timezoneLabel: '诊所当地时间', allowedDomain: 'clinic.example',
    queueScope: 'doctor', janeExportedAt: '2026-12-24 08:00', janeMaxAgeHours: 24
  },
  doctors: [
    { id: 'li', name: '李医生', email: 'li@clinic.example' },
    { id: 'zhang', name: '张医生', email: 'zhang@clinic.example' },
    { id: 'wang', name: '王医生', email: 'wang@clinic.example' },
    { id: 'chen', name: '陈医生', email: 'chen@clinic.example' }
  ],
  patients: [
    { name: '测试病人 A', email: 'patient.a@example.com', doctorId: 'li' },
    { name: '测试病人 B', email: 'patient.b@example.com', doctorId: 'zhang' },
    { name: '测试病人 C', email: 'patient.c@example.com', doctorId: 'wang' },
    { name: '测试病人 D', email: 'patient.d@example.com', doctorId: 'chen' },
    { name: '测试病人 E', email: 'patient.e@example.com', doctorId: 'li' },
    { name: '测试病人 F', email: 'patient.f@example.com', doctorId: 'zhang' },
    { name: '测试家人 G1', email: 'family.g@example.com', doctorId: 'wang' },
    { name: '测试家人 G2', email: 'family.g@example.com', doctorId: 'wang' }
  ],
  queue: [
    { name: '测试病人 H', email: 'patient.h@example.com', doctorId: 'li', joinedDate: '2024-03-11', status: '等候中' },
    { name: '测试病人 J', email: 'patient.j@example.com', doctorId: 'li', joinedDate: '2024-05-20', status: '已安排' },
    { name: '测试病人 E', email: 'patient.e@example.com', doctorId: 'li', joinedDate: '2024-09-02', status: '等候中' },
    { name: '测试病人 F', email: 'patient.f@example.com', doctorId: 'zhang', joinedDate: '2025-01-15', status: '等候中' },
    { name: '测试病人 K', email: 'patient.k@example.com', doctorId: 'li', joinedDate: '2025-04-08', status: '等候中' }
  ],
  appointments: [
    { email: 'patient.b@example.com', doctorId: 'zhang', time: '2026-12-30 10:30', type: '境内现场', status: '已确认' },
    { email: 'patient.d@example.com', doctorId: 'chen', time: '2027-01-05 14:00', type: '境内远程', status: '已确认' }
  ],
  emails: [
    { from: '测试病人 E <patient.e@example.com>', subject: '请问排期进度', body: '您好，我 2024 年就登记了境外远程看诊，请问现在排到第几位？' },
    { from: '测试病人 A <patient.a@example.com>', subject: '想预约远程看诊', body: '您好，我现在住在加州，想预约视频看诊，请问怎么安排？' },
    { from: '新病人 <new.one@example.com>', subject: '海外看诊', body: '您好，我人在台湾，想预约线上看诊，请问流程是什么？' },
    { from: 'Test Patient B <patient.b@example.com>', subject: 'Confirm my appointment', body: 'Hi, when is my appointment? Thank you.' },
    { from: '测试病人 C <patient.c@example.com>', subject: '关于用药', body: '王医生您好，我吃了新的药之后有点头晕，需要停药吗？' },
    { from: '测试病人 D <patient.d@example.com>', subject: '身体很不舒服', body: '我从今天早上开始胸痛，呼吸困难，该怎么办？' },
    { from: '新病人 <new.two@example.com>', subject: '想约时间', body: '你好，最近腰痛，想到诊所现场看诊，请问什么时候有空？' },
    { from: '测试病人 F <patient.f@example.com>', subject: '改期', body: '您好，我下周有事，想把预约改期。' },
    { from: '测试家人 G <family.g@example.com>', subject: '排队进度', body: '请问我先生排到了吗？' },
    { from: '测试病人 A <patient.a@example.com>', replyTo: 'someone.else@example.net', subject: '预约', body: '请把我的预约资料寄给我。' },
    { from: 'New Patient <new.three@example.com>', subject: 'Appointment', body: 'Hello, I would like to book an appointment. What are my options?' },
    { from: '供应商 <no-reply@vendor.example>', subject: '年终优惠', body: '诊所用品优惠中，立即订购。' }
  ]
};
if (typeof module !== 'undefined' && module.exports) module.exports = DemoData;
