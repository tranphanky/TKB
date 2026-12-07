import {
  type ConstraintsConfig,
  type Grade,
  type ProjectData,
  type Room,
  type SchoolClass,
  type SlotKey,
  type SpecialException,
  type Subject,
  type SubjectGroup,
  type Teacher,
  type TeachingAssignment,
  makeSlotKey,
} from '../types/schedule';

function buildAfternoonBreaks(activeAfternoonSlots: SlotKey[]): SlotKey[] {
  const active = new Set(activeAfternoonSlots);
  const breaks: SlotKey[] = [];
  for (let d = 0; d < 6; d++) {
    for (let p = 5; p < 10; p++) {
      const key = makeSlotKey(d, p);
      if (!active.has(key)) breaks.push(key);
    }
  }
  return breaks;
}

function buildAllAfternoonBreaks(): SlotKey[] {
  const breaks: SlotKey[] = [];
  for (let d = 0; d < 6; d++) {
    for (let p = 5; p < 10; p++) {
      breaks.push(makeSlotKey(d, p));
    }
  }
  return breaks;
}

export function createTHPTChuVanAn(): ProjectData {
  const grades: Grade[] = [
    { id: 'g10', name: 'Khối 10' },
    { id: 'g11', name: 'Khối 11' },
    { id: 'g12', name: 'Khối 12' },
  ];

  const subjectGroups: SubjectGroup[] = [
    { id: 'sg_tn', name: 'Khoa học Tự nhiên', color: '#0F766E' },
    { id: 'sg_xh', name: 'Khoa học Xã hội', color: '#B45309' },
    { id: 'sg_tc', name: 'Thể chất & Quốc phòng', color: '#0369A1' },
    { id: 'sg_hd', name: 'Hoạt động & Sinh hoạt', color: '#475569' },
  ];

  const subjects: Subject[] = [
    { id: 'toan', code: 'Toán', alias2: 'TOAN', name: 'Toán học', groupId: 'sg_tn', hasLessonPlan: true, color: '#0D9488' },
    { id: 'van', code: 'Văn', alias2: 'NGUVAN', name: 'Ngữ văn', groupId: 'sg_xh', hasLessonPlan: true, color: '#C2410C' },
    { id: 'anh', code: 'Anh', alias2: 'TIENGANH', name: 'Tiếng Anh', groupId: 'sg_xh', hasLessonPlan: true, color: '#2563EB' },
    { id: 'ly', code: 'Lí', alias2: 'VATLI', name: 'Vật lí', groupId: 'sg_tn', hasLessonPlan: true, color: '#0284C7' },
    { id: 'hoa', code: 'Hóa', alias2: 'HOAHOC', name: 'Hóa học', groupId: 'sg_tn', hasLessonPlan: true, color: '#059669' },
    { id: 'sinh', code: 'Sinh', alias2: 'SINHHOC', name: 'Sinh học', groupId: 'sg_tn', hasLessonPlan: true, color: '#16A34A' },
    { id: 'tin', code: 'Tin', alias2: 'TINHOC', name: 'Tin học', groupId: 'sg_tn', hasLessonPlan: true, color: '#0891B2' },
    { id: 'su', code: 'Sử', alias2: 'LICHSU', name: 'Lịch sử', groupId: 'sg_xh', hasLessonPlan: true, color: '#B45309' },
    { id: 'dia', code: 'Địa', alias2: 'DIALI', name: 'Địa lí', groupId: 'sg_xh', hasLessonPlan: true, color: '#CA8A04' },
    { id: 'gdkt', code: 'GDKT', alias2: 'GDKTPL', name: 'GD Kinh tế & Pháp luật', groupId: 'sg_xh', hasLessonPlan: true, color: '#9333EA' },
    { id: 'gdtc', code: 'GDTC', alias2: 'THEDUC', name: 'Giáo dục thể chất', groupId: 'sg_tc', hasLessonPlan: true, color: '#DC2626' },
    { id: 'gdqp', code: 'GDQP', alias2: 'GDQPAN', name: 'GD Quốc phòng & An ninh', groupId: 'sg_tc', hasLessonPlan: true, color: '#4D7C0F' },
    { id: 'shl', code: 'SHL', alias2: 'SHL', name: 'Sinh hoạt lớp', groupId: 'sg_hd', hasLessonPlan: false, color: '#475569' },
    { id: 'toan_tc', code: 'Toán TC', alias2: 'TOAN', name: 'Toán tăng cường (Chiều)', groupId: 'sg_tn', hasLessonPlan: true, color: '#115E59' },
    { id: 'van_tc', code: 'Văn TC', alias2: 'NGUVAN', name: 'Văn tăng cường (Chiều)', groupId: 'sg_xh', hasLessonPlan: true, color: '#9A3412' },
    { id: 'anh_tc', code: 'Anh TC', alias2: 'TIENGANH', name: 'Anh tăng cường (Chiều)', groupId: 'sg_xh', hasLessonPlan: true, color: '#1D4ED8' },
  ];

  const teachers: Teacher[] = [
    { id: 'gv_hung', code: 'T.Hùng', alias2: 'GV001', name: 'Nguyễn Mạnh Hùng', department: 'Toán - Tin', isDepartmentHead: true, email: 'hung.nm@chuvanan.edu.vn', phone: '0912345001' },
    { id: 'gv_lan', code: 'C.Lan', alias2: 'GV002', name: 'Trần Thị Ngọc Lan', department: 'Toán - Tin', email: 'lan.ttn@chuvanan.edu.vn', phone: '0912345002' },
    { id: 'gv_kien', code: 'T.Kiên', alias2: 'GV003', name: 'Phạm Trung Kiên', department: 'Toán - Tin', concurrentRole: 'Phụ trách CNTT', concurrentPeriods: 2, email: 'kien.pt@chuvanan.edu.vn', phone: '0912345003' },
    { id: 'gv_huong', code: 'C.Hương', alias2: 'GV004', name: 'Lê Thu Hương', department: 'Ngữ văn', isDepartmentHead: true, email: 'huong.lt@chuvanan.edu.vn', phone: '0912345004' },
    { id: 'gv_thao', code: 'C.Thảo', alias2: 'GV005', name: 'Hoàng Phương Thảo', department: 'Ngữ văn', email: 'thao.hp@chuvanan.edu.vn', phone: '0912345005' },
    { id: 'gv_minh', code: 'C.Minh', alias2: 'GV006', name: 'Vũ Nhật Minh', department: 'Ngoại ngữ', isDepartmentHead: true, email: 'minh.vn@chuvanan.edu.vn', phone: '0912345006' },
    { id: 'gv_duc', code: 'T.Đức', alias2: 'GV007', name: 'Đặng Hoàng Đức', department: 'Ngoại ngữ', email: 'duc.dh@chuvanan.edu.vn', phone: '0912345007' },
    { id: 'gv_tuan', code: 'T.Tuấn', alias2: 'GV008', name: 'Bùi Anh Tuấn', department: 'Khoa học Tự nhiên', isDepartmentHead: true, email: 'tuan.ba@chuvanan.edu.vn', phone: '0912345008' },
    { id: 'gv_nga', code: 'C.Nga', alias2: 'GV009', name: 'Đỗ Thanh Nga', department: 'Khoa học Tự nhiên', email: 'nga.dt@chuvanan.edu.vn', phone: '0912345009' },
    { id: 'gv_nam', code: 'T.Nam', alias2: 'GV010', name: 'Phan Hải Nam', department: 'Khoa học Tự nhiên', email: 'nam.ph@chuvanan.edu.vn', phone: '0912345010' },
    { id: 'gv_mai', code: 'C.Mai', alias2: 'GV011', name: 'Ngô Xuân Mai', department: 'Khoa học Tự nhiên', email: 'mai.nx@chuvanan.edu.vn', phone: '0912345011' },
    { id: 'gv_ha', code: 'C.Hà', alias2: 'GV012', name: 'Trịnh Thu Hà', department: 'Khoa học Xã hội', isDepartmentHead: true, email: 'ha.tt@chuvanan.edu.vn', phone: '0912345012' },
    { id: 'gv_viet', code: 'T.Việt', alias2: 'GV013', name: 'Lý Quốc Việt', department: 'Khoa học Xã hội', email: 'viet.lq@chuvanan.edu.vn', phone: '0912345013' },
    { id: 'gv_trang', code: 'C.Trang', alias2: 'GV014', name: 'Nguyễn Quỳnh Trang', department: 'Khoa học Xã hội', concurrentRole: 'Bí thư Đoàn', concurrentPeriods: 4, email: 'trang.nq@chuvanan.edu.vn', phone: '0912345014' },
    { id: 'gv_long', code: 'T.Long', alias2: 'GV015', name: 'Trần Hoàng Long', department: 'Thể chất - QP', isDepartmentHead: true, email: 'long.th@chuvanan.edu.vn', phone: '0912345015' },
    { id: 'gv_cuong', code: 'T.Cường', alias2: 'GV016', name: 'Võ Quốc Cường', department: 'Thể chất - QP', email: 'cuong.vq@chuvanan.edu.vn', phone: '0912345016' },
  ];

  const classes: SchoolClass[] = [
    { id: 'c10a1', name: '10A1', alias2: '10A1', gradeId: 'g10', session: 'morning', homeroomTeacherId: 'gv_hung', location: 'Cơ sở chính', group: 'Khối 10' },
    { id: 'c10a2', name: '10A2', alias2: '10A2', gradeId: 'g10', session: 'morning', homeroomTeacherId: 'gv_huong', location: 'Cơ sở chính', group: 'Khối 10' },
    { id: 'c10a3', name: '10A3', alias2: '10A3', gradeId: 'g10', session: 'morning', homeroomTeacherId: 'gv_minh', location: 'Cơ sở chính', group: 'Khối 10' },
    { id: 'c11a1', name: '11A1', alias2: '11A1', gradeId: 'g11', session: 'morning', homeroomTeacherId: 'gv_lan', location: 'Cơ sở chính', group: 'Khối 11' },
    { id: 'c11a2', name: '11A2', alias2: '11A2', gradeId: 'g11', session: 'morning', homeroomTeacherId: 'gv_tuan', location: 'Cơ sở chính', group: 'Khối 11' },
    { id: 'c11a3', name: '11A3', alias2: '11A3', gradeId: 'g11', session: 'morning', homeroomTeacherId: 'gv_ha', location: 'Cơ sở chính', group: 'Khối 11' },
    { id: 'c12a1', name: '12A1', alias2: '12A1', gradeId: 'g12', session: 'both', homeroomTeacherId: 'gv_thao', location: 'Cơ sở chính', group: 'Khối 12 - Ôn thi' },
    { id: 'c12a2', name: '12A2', alias2: '12A2', gradeId: 'g12', session: 'both', homeroomTeacherId: 'gv_duc', location: 'Cơ sở chính', group: 'Khối 12 - Ôn thi' },
    { id: 'c12a3', name: '12A3', alias2: '12A3', gradeId: 'g12', session: 'both', homeroomTeacherId: 'gv_nam', location: 'Cơ sở chính', group: 'Khối 12 - Ôn thi' },
  ];

  const rooms: Room[] = [
    { id: 'r_tin1', code: 'P.Tin 1', alias2: 'PTIN01', name: 'Phòng Máy tính 01', group: 'Phòng CNTT', capacityClasses: 1, location: 'Cơ sở chính' },
    { id: 'r_lab', code: 'P.TH Lí-Hóa', alias2: 'PLAB01', name: 'Phòng Thực hành Lí - Hóa', group: 'Phòng thí nghiệm', capacityClasses: 2, location: 'Cơ sở chính' },
    { id: 'r_td', code: 'Sân TD', alias2: 'SANTD', name: 'Sân Giáo dục Thể chất', group: 'Sân bãi', capacityClasses: 2, location: 'Cơ sở chính' },
  ];

  const exceptions: SpecialException[] = [
    {
      id: 'exc_cc',
      code: 'Chào cờ',
      name: 'Chào cờ đầu tuần',
      showOnTimetable: true,
      countsAsPeriod: true,
      targetType: 'class',
      targetIds: classes.map((c) => c.id),
      slots: [makeSlotKey(0, 0)], // Thứ 2, Tiết 1
    },
  ];

  const assignments: TeachingAssignment[] = [];
  let aid = 1;
  const add = (
    classIds: string[],
    teacherIds: string[],
    subjectId: string,
    periodsPerWeek: number,
    roomId?: string,
    isComposite?: boolean,
    shortLabel?: string,
  ) => {
    assignments.push({
      id: `a_${aid++}`,
      classIds,
      teacherIds,
      subjectId,
      periodsPerWeek,
      roomId,
      isComposite,
      shortLabel,
    });
  };

  // Toán (4 tiết/tuần sáng)
  ['c10a1', 'c10a2', 'c10a3', 'c12a1', 'c12a2'].forEach((c) => add([c], ['gv_hung'], 'toan', 4));
  ['c11a1', 'c11a2', 'c11a3', 'c12a3'].forEach((c) => add([c], ['gv_lan'], 'toan', 4));

  // Văn (4 tiết/tuần sáng)
  ['c10a1', 'c10a2', 'c10a3', 'c11a1'].forEach((c) => add([c], ['gv_huong'], 'van', 4));
  ['c11a2', 'c11a3', 'c12a1', 'c12a2', 'c12a3'].forEach((c) => add([c], ['gv_thao'], 'van', 4));

  // Tiếng Anh (3 tiết/tuần sáng)
  ['c10a1', 'c10a2', 'c10a3', 'c11a1', 'c11a2'].forEach((c) => add([c], ['gv_minh'], 'anh', 3));
  ['c11a3', 'c12a1', 'c12a2', 'c12a3'].forEach((c) => add([c], ['gv_duc'], 'anh', 3));

  // Vật lí (3 tiết/tuần sáng)
  ['c10a1', 'c10a2', 'c10a3', 'c11a1', 'c11a2'].forEach((c) => add([c], ['gv_tuan'], 'ly', 3));
  ['c11a3', 'c12a1', 'c12a2', 'c12a3'].forEach((c) => add([c], ['gv_nga'], 'ly', 3));

  // Hóa học (2 tiết/tuần sáng)
  classes.forEach((c) => add([c.id], ['gv_nam'], 'hoa', 2));

  // Sinh học (2 tiết/tuần sáng)
  classes.forEach((c) => add([c.id], ['gv_mai'], 'sinh', 2));

  // Tin học (2 tiết/tuần sáng — dùng phòng máy tính)
  classes.forEach((c) => add([c.id], ['gv_kien'], 'tin', 2, 'r_tin1'));

  // Lịch sử (2 tiết/tuần sáng)
  classes.forEach((c) => add([c.id], ['gv_ha'], 'su', 2));

  // Địa lí (2 tiết/tuần sáng)
  classes.forEach((c) => add([c.id], ['gv_viet'], 'dia', 2));

  // GDKT&PL (1 tiết/tuần sáng)
  classes.forEach((c) => add([c.id], ['gv_trang'], 'gdkt', 1));

  // GDTC (2 tiết/tuần sáng — Sân TD)
  classes.forEach((c) => add([c.id], ['gv_long'], 'gdtc', 2, 'r_td'));

  // GDQP (1 tiết/tuần sáng — 12A2 & 12A3 học ghép!)
  ['c10a1', 'c10a2', 'c10a3', 'c11a1', 'c11a2', 'c11a3', 'c12a1'].forEach((c) =>
    add([c], ['gv_cuong'], 'gdqp', 1, 'r_td'),
  );
  add(['c12a2', 'c12a3'], ['gv_cuong'], 'gdqp', 1, 'r_td', true, 'GDQP (Ghép)');

  // SHL (1 tiết/tuần — GVCN)
  classes.forEach((c) => {
    if (c.homeroomTeacherId) {
      add([c.id], [c.homeroomTeacherId], 'shl', 1);
    }
  });

  // Khối 12 — Tăng cường buổi chiều (9 tiết chiều: T2, T4, T6 mỗi buổi 3 tiết 6,7,8)
  add(['c12a1'], ['gv_hung'], 'toan_tc', 3);
  add(['c12a2'], ['gv_lan'], 'toan_tc', 3);
  add(['c12a3'], ['gv_lan'], 'toan_tc', 3);

  add(['c12a1'], ['gv_huong'], 'van_tc', 3);
  add(['c12a2'], ['gv_huong'], 'van_tc', 3);
  add(['c12a3'], ['gv_thao'], 'van_tc', 3);

  add(['c12a1'], ['gv_minh'], 'anh_tc', 3);
  add(['c12a2'], ['gv_duc'], 'anh_tc', 3);
  add(['c12a3'], ['gv_duc'], 'anh_tc', 3);

  const g12ActiveAfternoon: SlotKey[] = [
    makeSlotKey(0, 5), makeSlotKey(0, 6), makeSlotKey(0, 7), // Chiều T2: Tiết 1,2,3
    makeSlotKey(2, 5), makeSlotKey(2, 6), makeSlotKey(2, 7), // Chiều T4: Tiết 1,2,3
    makeSlotKey(4, 5), makeSlotKey(4, 6), makeSlotKey(4, 7), // Chiều T6: Tiết 1,2,3
  ];

  const classBreaks: Record<string, SlotKey[]> = {};
  classes.forEach((c) => {
    if (c.session === 'morning') {
      classBreaks[c.id] = buildAllAfternoonBreaks();
    } else {
      classBreaks[c.id] = buildAfternoonBreaks(g12ActiveAfternoon);
    }
  });

  const constraints: ConstraintsConfig = {
    classBreaks,
    teacherBreaks: {
      // GV xin nghỉ chuyên môn hoặc họp
      gv_hung: [makeSlotKey(2, 0), makeSlotKey(2, 1), makeSlotKey(2, 2), makeSlotKey(2, 3), makeSlotKey(2, 4)], // Nghỉ sáng T4
      gv_trang: [makeSlotKey(3, 0), makeSlotKey(3, 1), makeSlotKey(3, 2), makeSlotKey(3, 3), makeSlotKey(3, 4)], // Họp Đoàn sáng T5
    },
    subjectBreaks: {
      // GDTC tránh tiết 5 sáng (nắng nóng)
      gdtc: [0, 1, 2, 3, 4, 5].map((d) => makeSlotKey(d, 4)),
    },
    roomBreaks: {},
    teacherConstraints: {
      gv_hung: { teacherId: 'gv_hung', maxPeriodsPerSession: 5, noMorning5Afternoon1: true },
      gv_huong: { teacherId: 'gv_huong', maxPeriodsPerSession: 4, noMorning5Afternoon1: true },
      gv_lan: { teacherId: 'gv_lan', maxPeriodsPerSession: 4, noMorning5Afternoon1: true },
      gv_thao: { teacherId: 'gv_thao', maxPeriodsPerSession: 4, noMorning5Afternoon1: true },
      gv_kien: { teacherId: 'gv_kien', maxDaysPerWeek: 5, maxPeriodsPerSession: 4 },
    },
    subjectConstraints: {
      van: {
        subjectId: 'van',
        consecutiveSize: 2,
        minConsecutiveSessions: 1,
        maxConsecutiveSessions: 1,
        avoidBreakMorning23: true,
        allowedSession: 'morning',
        maxPeriodsPerSession: 2,
      },
      toan: {
        subjectId: 'toan',
        allowedSession: 'morning',
        maxPeriodsPerSession: 2,
      },
      anh: { subjectId: 'anh', allowedSession: 'morning', minDaysBetween: 1, maxPeriodsPerSession: 1 },
      ly: { subjectId: 'ly', allowedSession: 'morning', maxPeriodsPerSession: 1 },
      hoa: { subjectId: 'hoa', allowedSession: 'morning', maxPeriodsPerSession: 1 },
      sinh: { subjectId: 'sinh', allowedSession: 'morning', maxPeriodsPerSession: 1 },
      tin: { subjectId: 'tin', allowedSession: 'morning', maxPeriodsPerSession: 1, maxConcurrentClasses: 1 },
      su: { subjectId: 'su', allowedSession: 'morning', maxPeriodsPerSession: 1 },
      dia: { subjectId: 'dia', allowedSession: 'morning', maxPeriodsPerSession: 1 },
      gdkt: { subjectId: 'gdkt', allowedSession: 'morning', maxPeriodsPerSession: 1 },
      gdtc: { subjectId: 'gdtc', allowedSession: 'morning', minDaysBetween: 1, maxPeriodsPerSession: 1, maxConcurrentClasses: 2 },
      gdqp: { subjectId: 'gdqp', allowedSession: 'morning', maxPeriodsPerSession: 1 },
      shl: { subjectId: 'shl', allowedSession: 'morning', maxPeriodsPerSession: 1 },
      toan_tc: { subjectId: 'toan_tc', allowedSession: 'afternoon', consecutiveSize: 3, minConsecutiveSessions: 1, maxConsecutiveSessions: 1, maxPeriodsPerSession: 3, maxSessionsPerWeek: 1 },
      van_tc: { subjectId: 'van_tc', allowedSession: 'afternoon', consecutiveSize: 3, minConsecutiveSessions: 1, maxConsecutiveSessions: 1, maxPeriodsPerSession: 3, maxSessionsPerWeek: 1 },
      anh_tc: { subjectId: 'anh_tc', allowedSession: 'afternoon', consecutiveSize: 3, minConsecutiveSessions: 1, maxConsecutiveSessions: 1, maxPeriodsPerSession: 3, maxSessionsPerWeek: 1 },
    },
    subjectGroupConstraints: {
      sg_tn: { groupId: 'sg_tn', maxPeriodsPerSession: 4 },
      sg_xh: { groupId: 'sg_xh', maxPeriodsPerSession: 4 },
    },
  };

  return {
    id: 'preset_thpt_cva',
    version: '2.0.0',
    updatedAt: new Date().toISOString(),
    schoolInfo: {
      schoolName: 'Trường THPT Chu Văn An',
      departmentName: 'Sở Giáo dục và Đào tạo',
      academicYear: '2026 – 2027',
      semester: 'Học kỳ I',
      effectiveDate: '2026-09-07',
      schoolLevel: 'THPT',
      principalName: 'TS. Nguyễn Văn An',
      locations: ['Cơ sở chính'],
    },
    grades,
    classes,
    teachers,
    subjects,
    subjectGroups,
    rooms,
    exceptions,
    assignments,
    constraints,
    placements: [],
    snapshots: [],
    notebook:
      'Ghi chú xếp TKB Học kỳ I:\n- Chào cờ cố định Tiết 1 Thứ 2 (tính 1 tiết ngoại lệ).\n- Sinh hoạt lớp (SHL) xếp cố định Tiết 5 Thứ 7.\n- Khối 12 học tăng cường Toán/Văn/Anh các chiều Thứ 2, 4, 6.\n- Môn Văn cần 1 buổi tiết đôi (tránh vắt qua giờ ra chơi Tiết 2-3).\n- Lớp 12A2 & 12A3 học ghép GDQP tại Sân TD.',
  };
}

export function createTHCSNguyenDu(): ProjectData {
  const grades: Grade[] = [
    { id: 'g6', name: 'Khối 6' },
    { id: 'g7', name: 'Khối 7' },
    { id: 'g8', name: 'Khối 8' },
    { id: 'g9', name: 'Khối 9' },
  ];

  const subjectGroups: SubjectGroup[] = [
    { id: 'sg_tn', name: 'Toán - KHTN - Tin', color: '#0F766E' },
    { id: 'sg_xh', name: 'Văn - Anh - KHXH', color: '#B45309' },
    { id: 'sg_nt', name: 'Nghệ thuật - Thể chất', color: '#0369A1' },
  ];

  const subjects: Subject[] = [
    { id: 'toan', code: 'Toán', alias2: 'TOAN', name: 'Toán', groupId: 'sg_tn', hasLessonPlan: true, color: '#0D9488' },
    { id: 'van', code: 'Văn', alias2: 'NGUVAN', name: 'Ngữ văn', groupId: 'sg_xh', hasLessonPlan: true, color: '#C2410C' },
    { id: 'anh', code: 'Anh', alias2: 'TIENGANH', name: 'Tiếng Anh', groupId: 'sg_xh', hasLessonPlan: true, color: '#2563EB' },
    { id: 'khtn', code: 'KHTN', alias2: 'KHTN', name: 'Khoa học tự nhiên', groupId: 'sg_tn', hasLessonPlan: true, color: '#059669' },
    { id: 'lsdl', code: 'LS&ĐL', alias2: 'LSDL', name: 'Lịch sử & Địa lí', groupId: 'sg_xh', hasLessonPlan: true, color: '#B45309' },
    { id: 'gdcd', code: 'GDCD', alias2: 'GDCD', name: 'Giáo dục công dân', groupId: 'sg_xh', hasLessonPlan: true, color: '#9333EA' },
    { id: 'tin', code: 'Tin', alias2: 'TINHOC', name: 'Tin học', groupId: 'sg_tn', hasLessonPlan: true, color: '#0891B2' },
    { id: 'cn', code: 'CN', alias2: 'CONGNGHE', name: 'Công nghệ', groupId: 'sg_tn', hasLessonPlan: true, color: '#0284C7' },
    { id: 'gdtc', code: 'GDTC', alias2: 'GDTC', name: 'Giáo dục thể chất', groupId: 'sg_nt', hasLessonPlan: true, color: '#DC2626' },
    { id: 'nt', code: 'Nghệ thuật', alias2: 'NGHETHUAT', name: 'Âm nhạc & Mỹ thuật', groupId: 'sg_nt', hasLessonPlan: true, color: '#DB2777' },
    { id: 'hdtn', code: 'HĐTN', alias2: 'HDTN', name: 'Hoạt động trải nghiệm', groupId: 'sg_nt', hasLessonPlan: false, color: '#64748B' },
    { id: 'shl', code: 'SHL', alias2: 'SHL', name: 'Sinh hoạt lớp', groupId: 'sg_nt', hasLessonPlan: false, color: '#475569' },
  ];

  const teachers: Teacher[] = [
    { id: 't1', code: 'T.Bình', alias2: 'ND01', name: 'Nguyễn Văn Bình', department: 'Toán - Tin', isDepartmentHead: true },
    { id: 't2', code: 'C.Chi', alias2: 'ND02', name: 'Lê Kim Chi', department: 'Toán - Tin' },
    { id: 't3', code: 'C.Diệp', alias2: 'ND03', name: 'Trần Ngọc Diệp', department: 'Ngữ văn', isDepartmentHead: true },
    { id: 't4', code: 'C.Hạnh', alias2: 'ND04', name: 'Phạm Hồng Hạnh', department: 'Ngữ văn' },
    { id: 't5', code: 'C.Loan', alias2: 'ND05', name: 'Vũ Thị Loan', department: 'Ngoại ngữ', isDepartmentHead: true },
    { id: 't6', code: 'T.Quang', alias2: 'ND06', name: 'Đặng Minh Quang', department: 'KHTN', isDepartmentHead: true },
    { id: 't7', code: 'C.Yến', alias2: 'ND07', name: 'Hoàng Hải Yến', department: 'KHTN' },
    { id: 't8', code: 'C.Oanh', alias2: 'ND08', name: 'Bùi Kiều Oanh', department: 'KHXH', isDepartmentHead: true },
    { id: 't9', code: 'T.Sơn', alias2: 'ND09', name: 'Ngô Thanh Sơn', department: 'KHXH' },
    { id: 't10', code: 'T.Hải', alias2: 'ND10', name: 'Trịnh Văn Hải', department: 'Thể chất - NT', isDepartmentHead: true },
    { id: 't11', code: 'C.Thủy', alias2: 'ND11', name: 'Phan Thanh Thủy', department: 'Thể chất - NT' },
  ];

  const classes: SchoolClass[] = [
    { id: 'c6a', name: '6A', gradeId: 'g6', session: 'morning', homeroomTeacherId: 't1', location: 'Cơ sở chính' },
    { id: 'c6b', name: '6B', gradeId: 'g6', session: 'morning', homeroomTeacherId: 't3', location: 'Cơ sở chính' },
    { id: 'c7a', name: '7A', gradeId: 'g7', session: 'morning', homeroomTeacherId: 't5', location: 'Cơ sở chính' },
    { id: 'c7b', name: '7B', gradeId: 'g7', session: 'morning', homeroomTeacherId: 't6', location: 'Cơ sở chính' },
    { id: 'c8a', name: '8A', gradeId: 'g8', session: 'morning', homeroomTeacherId: 't8', location: 'Cơ sở chính' },
    { id: 'c9a', name: '9A', gradeId: 'g9', session: 'morning', homeroomTeacherId: 't2', location: 'Cơ sở chính' },
  ];

  const rooms: Room[] = [
    { id: 'r_tin', code: 'P.Tin', name: 'Phòng Tin học', capacityClasses: 1, location: 'Cơ sở chính' },
    { id: 'r_td', code: 'Sân trường', name: 'Sân tập TDTT', capacityClasses: 2, location: 'Cơ sở chính' },
  ];

  const exceptions: SpecialException[] = [
    {
      id: 'exc_cc',
      code: 'Chào cờ',
      name: 'Chào cờ đầu tuần',
      showOnTimetable: true,
      countsAsPeriod: true,
      targetType: 'class',
      targetIds: classes.map((c) => c.id),
      slots: [makeSlotKey(0, 0)],
    },
  ];

  // 29 morning periods per class + 1 Chào cờ = 30
  // Toán 4, Văn 4, Anh 3, KHTN 4, LS&ĐL 3, GDCD 1, Tin 2, CN 2, GDTC 2, NT 2, HĐTN 1, SHL 1 = 29
  const assignments: TeachingAssignment[] = [];
  let aid = 1;
  const add = (c: string, t: string, s: string, p: number, r?: string) => {
    assignments.push({ id: `nd_${aid++}`, classIds: [c], teacherIds: [t], subjectId: s, periodsPerWeek: p, roomId: r });
  };

  ['c6a', 'c6b', 'c7a'].forEach((c) => add(c, 't1', 'toan', 4));
  ['c7b', 'c8a', 'c9a'].forEach((c) => add(c, 't2', 'toan', 4));
  ['c6a', 'c6b', 'c7a'].forEach((c) => add(c, 't3', 'van', 4));
  ['c7b', 'c8a', 'c9a'].forEach((c) => add(c, 't4', 'van', 4));
  classes.forEach((c) => add(c.id, 't5', 'anh', 3));
  ['c6a', 'c6b', 'c7a'].forEach((c) => add(c, 't6', 'khtn', 4));
  ['c7b', 'c8a', 'c9a'].forEach((c) => add(c, 't7', 'khtn', 4));
  ['c6a', 'c6b', 'c7a'].forEach((c) => add(c, 't8', 'lsdl', 3));
  ['c7b', 'c8a', 'c9a'].forEach((c) => add(c, 't9', 'lsdl', 3));
  classes.forEach((c) => add(c.id, 't9', 'gdcd', 1));
  classes.forEach((c) => add(c.id, 't2', 'tin', 2, 'r_tin'));
  classes.forEach((c) => add(c.id, 't7', 'cn', 2));
  classes.forEach((c) => add(c.id, 't10', 'gdtc', 2, 'r_td'));
  classes.forEach((c) => add(c.id, 't11', 'nt', 2));
  classes.forEach((c) => add(c.id, c.homeroomTeacherId || 't10', 'hdtn', 1));
  classes.forEach((c) => add(c.id, c.homeroomTeacherId || 't1', 'shl', 1));

  const classBreaks: Record<string, SlotKey[]> = {};
  classes.forEach((c) => {
    classBreaks[c.id] = buildAllAfternoonBreaks();
  });

  return {
    id: 'preset_thcs_nd',
    version: '2.0.0',
    updatedAt: new Date().toISOString(),
    schoolInfo: {
      schoolName: 'Trường THCS Nguyễn Du',
      departmentName: 'Phòng Giáo dục và Đào tạo',
      academicYear: '2026 – 2027',
      semester: 'Học kỳ I',
      effectiveDate: '2026-09-07',
      schoolLevel: 'THCS',
      principalName: 'ThS. Phạm Minh Trí',
      locations: ['Cơ sở chính'],
    },
    grades,
    classes,
    teachers,
    subjects,
    subjectGroups,
    rooms,
    exceptions,
    assignments,
    constraints: {
      classBreaks,
      teacherBreaks: {},
      subjectBreaks: { gdtc: [0, 1, 2, 3, 4, 5].map((d) => makeSlotKey(d, 4)) },
      roomBreaks: {},
      teacherConstraints: {
        t1: { teacherId: 't1', maxDaysPerWeek: 5, maxPeriodsPerSession: 4 },
        t3: { teacherId: 't3', maxDaysPerWeek: 5, maxPeriodsPerSession: 4 },
      },
      subjectConstraints: {
        van: { subjectId: 'van', consecutiveSize: 2, minConsecutiveSessions: 1, maxConsecutiveSessions: 1, avoidBreakMorning23: true, maxPeriodsPerSession: 2 },
        toan: { subjectId: 'toan', maxPeriodsPerSession: 2 },
        khtn: { subjectId: 'khtn', maxPeriodsPerSession: 2 },
        anh: { subjectId: 'anh', minDaysBetween: 1, maxPeriodsPerSession: 1 },
        tin: { subjectId: 'tin', maxConcurrentClasses: 1, maxPeriodsPerSession: 1 },
        gdtc: { subjectId: 'gdtc', minDaysBetween: 1, maxConcurrentClasses: 2, maxPeriodsPerSession: 1 },
      },
      subjectGroupConstraints: {},
    },
    placements: [],
    snapshots: [],
    notebook: 'TKB Trường THCS Nguyễn Du — Chương trình GDPT 2018 (1 buổi sáng).',
  };
}

export function createTieuHocKimDong(): ProjectData {
  const grades: Grade[] = [
    { id: 'g1', name: 'Khối 1' },
    { id: 'g2', name: 'Khối 2' },
    { id: 'g3', name: 'Khối 3' },
    { id: 'g4', name: 'Khối 4' },
  ];

  const subjectGroups: SubjectGroup[] = [
    { id: 'sg_chinh', name: 'Môn văn hóa chính', color: '#0F766E' },
    { id: 'sg_chuyen', name: 'Môn chuyên biệt', color: '#2563EB' },
  ];

  const subjects: Subject[] = [
    { id: 'tv', code: 'Tiếng Việt', alias2: 'TIENGVIET', name: 'Tiếng Việt', groupId: 'sg_chinh', hasLessonPlan: true, color: '#C2410C' },
    { id: 'toan', code: 'Toán', alias2: 'TOAN', name: 'Toán', groupId: 'sg_chinh', hasLessonPlan: true, color: '#0D9488' },
    { id: 'anh', code: 'T.Anh', alias2: 'TIENGANH', name: 'Tiếng Anh', groupId: 'sg_chuyen', hasLessonPlan: true, color: '#2563EB' },
    { id: 'tnxh', code: 'TN&XH', alias2: 'TNXH', name: 'Tự nhiên & Xã hội', groupId: 'sg_chinh', hasLessonPlan: true, color: '#059669' },
    { id: 'dd', code: 'Đạo đức', alias2: 'DAODUC', name: 'Đạo đức', groupId: 'sg_chinh', hasLessonPlan: true, color: '#9333EA' },
    { id: 'tin', code: 'Tin học', alias2: 'TINHOC', name: 'Tin học & Công nghệ', groupId: 'sg_chuyen', hasLessonPlan: true, color: '#0891B2' },
    { id: 'gdtc', code: 'GDTC', alias2: 'GDTC', name: 'Giáo dục thể chất', groupId: 'sg_chuyen', hasLessonPlan: true, color: '#DC2626' },
    { id: 'amnhac', code: 'Âm nhạc', alias2: 'AMNHAC', name: 'Âm nhạc', groupId: 'sg_chuyen', hasLessonPlan: true, color: '#DB2777' },
    { id: 'mythuat', code: 'Mỹ thuật', alias2: 'MYTHUAT', name: 'Mỹ thuật', groupId: 'sg_chuyen', hasLessonPlan: true, color: '#D97706' },
    { id: 'hdtn', code: 'HĐTN', alias2: 'HDTN', name: 'Hoạt động trải nghiệm', groupId: 'sg_chinh', hasLessonPlan: false, color: '#475569' },
  ];

  const teachers: Teacher[] = [
    { id: 'th1', code: 'C.Hòa', name: 'Nguyễn Thị Hòa (CN 1A)', department: 'Khối 1-2', isDepartmentHead: true },
    { id: 'th2', code: 'C.Ngọc', name: 'Trần Bích Ngọc (CN 2A)', department: 'Khối 1-2' },
    { id: 'th3', code: 'C.Phương', name: 'Lê Mai Phương (CN 3A)', department: 'Khối 3-4', isDepartmentHead: true },
    { id: 'th4', code: 'T.Dũng', name: 'Phạm Tiến Dũng (CN 4A)', department: 'Khối 3-4' },
    { id: 'th5', code: 'C.Linh', name: 'Vũ Khánh Linh (Anh)', department: 'Chuyên biệt', isDepartmentHead: true },
    { id: 'th6', code: 'T.Minh', name: 'Đặng Quang Minh (Tin/TD)', department: 'Chuyên biệt' },
    { id: 'th7', code: 'C.Vân', name: 'Hoàng Thanh Vân (Nhạc/Họa)', department: 'Chuyên biệt' },
  ];

  const classes: SchoolClass[] = [
    { id: 'c1a', name: '1A', gradeId: 'g1', session: 'both', homeroomTeacherId: 'th1', location: 'Cơ sở chính' },
    { id: 'c2a', name: '2A', gradeId: 'g2', session: 'both', homeroomTeacherId: 'th2', location: 'Cơ sở chính' },
    { id: 'c3a', name: '3A', gradeId: 'g3', session: 'both', homeroomTeacherId: 'th3', location: 'Cơ sở chính' },
    { id: 'c4a', name: '4A', gradeId: 'g4', session: 'both', homeroomTeacherId: 'th4', location: 'Cơ sở chính' },
  ];

  const rooms: Room[] = [
    { id: 'r_tin', code: 'P.Tin', name: 'Phòng Tin học', capacityClasses: 1, location: 'Cơ sở chính' },
    { id: 'r_nhac', code: 'P.Âm nhạc', name: 'Phòng Nghệ thuật', capacityClasses: 1, location: 'Cơ sở chính' },
  ];

  // Primary school: Mon-Fri, Morning periods 0..3 (4 periods), Afternoon periods 5..7 (3 periods) => 35 slots total.
  // Chào cờ = T2-T1 (0-0), remaining 34 slots = lessons.
  const activeSlots = new Set<SlotKey>();
  for (let d = 0; d < 5; d++) {
    for (let p = 0; p < 4; p++) activeSlots.add(makeSlotKey(d, p));
    for (let p = 5; p < 8; p++) activeSlots.add(makeSlotKey(d, p));
  }
  const allBreaks: SlotKey[] = [];
  for (let d = 0; d < 6; d++) {
    for (let p = 0; p < 10; p++) {
      const k = makeSlotKey(d, p);
      if (!activeSlots.has(k)) allBreaks.push(k);
    }
  }

  const classBreaks: Record<string, SlotKey[]> = {};
  classes.forEach((c) => (classBreaks[c.id] = [...allBreaks]));

  const exceptions: SpecialException[] = [
    {
      id: 'exc_cc',
      code: 'Chào cờ',
      name: 'Sinh hoạt dưới cờ',
      showOnTimetable: true,
      countsAsPeriod: true,
      targetType: 'class',
      targetIds: classes.map((c) => c.id),
      slots: [makeSlotKey(0, 0)],
    },
  ];

  // 34 teaching periods/class: TV 10, Toán 6, Anh 4, TNXH 3, Đạo đức 2, Tin 2, GDTC 2, Nhạc 2, Mỹ thuật 1, HĐTN 2 = 34
  const assignments: TeachingAssignment[] = [];
  let aid = 1;
  const add = (c: string, t: string, s: string, p: number, r?: string) => {
    assignments.push({ id: `kd_${aid++}`, classIds: [c], teacherIds: [t], subjectId: s, periodsPerWeek: p, roomId: r });
  };

  classes.forEach((c) => {
    const cn = c.homeroomTeacherId!;
    add(c.id, cn, 'tv', 10);
    add(c.id, cn, 'toan', 6);
    add(c.id, cn, 'tnxh', 3);
    add(c.id, cn, 'dd', 2);
    add(c.id, cn, 'hdtn', 2);
    add(c.id, 'th5', 'anh', 4);
    add(c.id, 'th6', 'tin', 2, 'r_tin');
    add(c.id, 'th6', 'gdtc', 2);
    add(c.id, 'th7', 'amnhac', 2, 'r_nhac');
    add(c.id, 'th7', 'mythuat', 1);
  });

  return {
    id: 'preset_th_kd',
    version: '2.0.0',
    updatedAt: new Date().toISOString(),
    schoolInfo: {
      schoolName: 'Trường Tiểu học Kim Đồng',
      departmentName: 'Phòng Giáo dục và Đào tạo',
      academicYear: '2026 – 2027',
      semester: 'Học kỳ I',
      effectiveDate: '2026-09-07',
      schoolLevel: 'TIEU_HOC',
      principalName: 'Cô Trần Thị Lan Anh',
      locations: ['Cơ sở chính'],
    },
    grades,
    classes,
    teachers,
    subjects,
    subjectGroups,
    rooms,
    exceptions,
    assignments,
    constraints: {
      classBreaks,
      teacherBreaks: {},
      subjectBreaks: {},
      roomBreaks: {},
      teacherConstraints: {},
      subjectConstraints: {
        tv: { subjectId: 'tv', maxPeriodsPerSession: 2, maxPeriodsPerDay: 3 },
        toan: { subjectId: 'toan', maxPeriodsPerSession: 2, maxPeriodsPerDay: 2 },
        anh: { subjectId: 'anh', maxPeriodsPerDay: 1 },
        tin: { subjectId: 'tin', maxConcurrentClasses: 1, maxPeriodsPerDay: 1 },
        amnhac: { subjectId: 'amnhac', maxConcurrentClasses: 1, maxPeriodsPerDay: 1 },
      },
      subjectGroupConstraints: {},
    },
    placements: [],
    snapshots: [],
    notebook:
      'TKB Tiểu học Kim Đồng (2 buổi/ngày, Thứ 2 – Thứ 6, nghỉ Thứ 7).\nƯu tiên xếp theo định hướng "vị học sinh": rải đều Tiếng Việt và Toán giữa buổi sáng và buổi chiều.',
  };
}

export const SAMPLE_PRESETS = [
  { id: 'preset_thpt_cva', label: 'THPT Chu Văn An (9 lớp, 2 buổi + Ghép)', create: createTHPTChuVanAn },
  { id: 'preset_thcs_nd', label: 'THCS Nguyễn Du (6 lớp, 1 buổi sáng)', create: createTHCSNguyenDu },
  { id: 'preset_th_kd', label: 'Tiểu học Kim Đồng (4 lớp, 2 buổi/ngày)', create: createTieuHocKimDong },
];
