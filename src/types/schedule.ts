export type SessionType = 'morning' | 'afternoon' | 'both';
export type DayIndex = 0 | 1 | 2 | 3 | 4 | 5; // 0 = Thứ 2 ... 5 = Thứ 7
export type PeriodIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9; // 0..4 = Sáng T1..T5, 5..9 = Chiều T1..T5

export const DAYS: { index: DayIndex; short: string; label: string }[] = [
  { index: 0, short: 'T2', label: 'Thứ 2' },
  { index: 1, short: 'T3', label: 'Thứ 3' },
  { index: 2, short: 'T4', label: 'Thứ 4' },
  { index: 3, short: 'T5', label: 'Thứ 5' },
  { index: 4, short: 'T6', label: 'Thứ 6' },
  { index: 5, short: 'T7', label: 'Thứ 7' },
];

export const PERIODS: { index: PeriodIndex; session: 'morning' | 'afternoon'; display: number; label: string }[] = [
  { index: 0, session: 'morning', display: 1, label: 'Tiết 1' },
  { index: 1, session: 'morning', display: 2, label: 'Tiết 2' },
  { index: 2, session: 'morning', display: 3, label: 'Tiết 3' },
  { index: 3, session: 'morning', display: 4, label: 'Tiết 4' },
  { index: 4, session: 'morning', display: 5, label: 'Tiết 5' },
  { index: 5, session: 'afternoon', display: 1, label: 'Tiết 1' },
  { index: 6, session: 'afternoon', display: 2, label: 'Tiết 2' },
  { index: 7, session: 'afternoon', display: 3, label: 'Tiết 3' },
  { index: 8, session: 'afternoon', display: 4, label: 'Tiết 4' },
  { index: 9, session: 'afternoon', display: 5, label: 'Tiết 5' },
];

export type SlotKey = `${number}-${number}`; // `${day}-${period}`

export function makeSlotKey(day: number, period: number): SlotKey {
  return `${day}-${period}`;
}

export function parseSlotKey(key: SlotKey): { day: DayIndex; period: PeriodIndex } {
  const [d, p] = key.split('-').map(Number);
  return { day: d as DayIndex, period: p as PeriodIndex };
}

export interface SchoolInfo {
  schoolName: string;
  departmentName: string; // Sở GD&ĐT / Phòng GD&ĐT
  academicYear: string;
  semester: string;
  effectiveDate: string;
  schoolLevel: 'THPT' | 'THCS' | 'TIEU_HOC' | 'GDTX';
  principalName: string;
  locations: string[]; // Địa điểm / Cơ sở (VD: ["Cơ sở chính", "Cơ sở 2"])
}

export interface Grade {
  id: string;
  name: string; // VD: "Khối 10", "Khối 11", "Khối 12"
}

export interface SchoolClass {
  id: string;
  name: string; // VD: "10A1"
  alias2?: string; // Tên lớp 2 (cho SMAS / vnEdu / xuất bản)
  gradeId: string;
  session: SessionType; // morning (1 buổi sáng), afternoon (1 buổi chiều), both (2 buổi)
  homeroomTeacherId?: string;
  location: string;
  group?: string; // Nhóm lớp học
  color?: string;
}

export interface Teacher {
  id: string;
  code: string; // Mã hiển thị ngắn trên TKB (VD: "T.Hùng")
  alias2?: string; // Mã GV 2 (cho SMAS / vnEdu)
  name: string; // Họ tên đầy đủ
  department: string; // Tổ chuyên môn
  isDepartmentHead?: boolean;
  concurrentRole?: string; // Kiêm nhiệm (BGH, Bí thư Đoàn, TPT Đội...)
  concurrentPeriods?: number; // Số tiết quy đổi kiêm nhiệm
  email?: string;
  phone?: string;
  zaloUid?: string;
  color?: string;
}

export interface Subject {
  id: string;
  code: string; // VD: "Toán", "Văn", "Anh"
  alias2?: string; // Mã môn 2 (cho SMAS / vnEdu)
  name: string;
  groupId?: string; // Nhóm môn học (Tự nhiên, Xã hội, Năng khiếu...)
  hasLessonPlan: boolean; // Môn có giáo án hay không (Chào cờ/SHL = false)
  standardPeriodsByGrade?: Record<string, number>; // Số tiết chuẩn theo khối
  color?: string; // Màu hiển thị tùy chỉnh
}

export interface SubjectGroup {
  id: string;
  name: string; // VD: "Khoa học Tự nhiên", "Khoa học Xã hội", "Nghệ thuật - Thể chất"
  color?: string;
}

export interface Room {
  id: string;
  code: string; // VD: "P.Tin1", "Sân TD", "P.Lý"
  alias2?: string; // Mã phòng 2
  name: string;
  group?: string; // Nhóm phòng học (Phòng máy, Phòng thí nghiệm, Sân bãi)
  capacityClasses: number; // Số lớp tối đa học cùng thời điểm (VD: Sân TD = 2)
  location: string;
  color?: string;
}

export interface SpecialException {
  id: string;
  code: string; // VD: "CC", "SHL", "Họp tổ", "Nghỉ"
  name: string; // VD: "Chào cờ", "Sinh hoạt lớp", "Họp chuyên môn"
  showOnTimetable: boolean; // Cờ Hiển thị
  countsAsPeriod: boolean; // Cờ Có tiết (SmartScheduler v7.2 — tô tím đậm, tính như 1 tiết)
  targetType: 'class' | 'teacher' | 'room';
  targetIds: string[]; // Danh sách đối tượng áp dụng
  slots: SlotKey[]; // Các ô áp dụng
}

export interface TeachingAssignment {
  id: string;
  classIds: string[]; // 1 lớp bình thường, >1 lớp là PCGD ghép
  teacherIds: string[]; // 1 GV bình thường, >1 GV là đồng giảng / ghép
  subjectId: string;
  roomId?: string; // Phòng bộ môn (nếu cần)
  periodsPerWeek: number; // Hỗ trợ >= 0 (0 tiết cho CT GDPT mới)
  isComposite?: boolean; // PCGD ghép
  shortLabel?: string; // Hiển thị viết tắt cho ghép
}

export interface TeacherConstraint {
  teacherId: string;
  maxDaysPerWeek?: number; // Giới hạn số ngày dạy / tuần (VD: 5 để nghỉ 1 ngày)
  maxSessionsPerWeek?: number; // Giới hạn số buổi / tuần
  maxMorningSessions?: number;
  maxAfternoonSessions?: number;
  maxPeriodsPerSession?: number; // VD: tối đa 4 tiết/buổi
  maxPeriodsPerDay?: number;
  maxPeriodsPerClassPerSession?: number; // Tránh dạy 1 lớp quá nhiều tiết/buổi
  maxLessonPlansPerSession?: number; // Giới hạn số giáo án/buổi
  singleSessionPerDay?: boolean; // Chỉ dạy 1 buổi/ngày (với GV dạy 2 ca)
  noMorning5Afternoon1?: boolean; // Không dạy tiết 5 sáng & tiết 1 chiều cùng ngày
  singleLocationPerSession?: boolean; // Chỉ dạy 1 địa điểm / buổi
  gapBetweenLocations?: boolean; // Có tiết trống giữa 2 địa điểm
}

export interface SubjectConstraint {
  subjectId: string;
  consecutiveSize?: 2 | 3 | 4; // Số tiết xếp liền (tiết đôi / tiết ba)
  minConsecutiveSessions?: number; // Số buổi tối thiểu có tiết xếp liền
  maxConsecutiveSessions?: number; // Số buổi tối đa có tiết xếp liền
  avoidBreakMorning23?: boolean; // Tránh tiết đôi vắt qua giờ ra chơi 2-3 sáng
  avoidBreakAfternoon34?: boolean; // Tránh tiết đôi vắt qua giờ ra chơi 3-4 chiều
  avoidConsecutiveDays?: DayIndex[]; // Tránh xếp tiết liền vào các thứ này
  allowedSession?: SessionType; // Chỉ sáng / Chỉ chiều / Cả 2
  singleSessionPerDay?: boolean; // Chỉ học 1 buổi/ngày
  maxMorningPeriodsPerWeek?: number;
  maxAfternoonPeriodsPerWeek?: number;
  minDaysBetween?: 0 | 1 | 2; // Học cách ngày (0 = không, 1 = cách 1 ngày, 2 = cách 2 ngày)
  maxPeriodsPerSession?: number; // Tối đa số tiết/buổi
  maxPeriodsPerDay?: number; // Tối đa số tiết/ngày
  maxSessionsPerWeek?: number; // Giới hạn số buổi học/tuần (đảm bảo tiết đôi 100%)
  maxConcurrentClasses?: number; // Giới hạn số lớp học đồng thời tại 1 thời điểm
}

export interface SubjectGroupConstraint {
  groupId: string;
  maxPeriodsPerSession?: number;
  maxPeriodsPerDay?: number;
  maxSubjectsPerSession?: number;
  maxSubjectsPerDay?: number;
  allowedSession?: SessionType;
}

export interface ConstraintsConfig {
  // Tiết nghỉ cố định: targetId -> SlotKey[]
  classBreaks: Record<string, SlotKey[]>;
  teacherBreaks: Record<string, SlotKey[]>;
  subjectBreaks: Record<string, SlotKey[]>;
  roomBreaks: Record<string, SlotKey[]>;
  teacherConstraints: Record<string, TeacherConstraint>;
  subjectConstraints: Record<string, SubjectConstraint>;
  subjectGroupConstraints: Record<string, SubjectGroupConstraint>;
}

export interface LessonPlacement {
  id: string; // Unique lesson instance ID (`${assignmentId}#${index}`)
  assignmentId: string;
  day: DayIndex;
  period: PeriodIndex;
  locked: boolean; // Cố định ô (tô xanh đậm)
  roomId?: string; // Phòng thực tế (ghi đè hoặc gán sau qua Ctrl+P)
}

export interface ScheduleSnapshot {
  id: string;
  name: string;
  createdAt: string;
  note?: string;
  placements: LessonPlacement[];
  constraints: ConstraintsConfig;
  metrics: {
    placedPercent: number;
    qualityScore: number;
    teacherGaps: number;
    singlePeriodSessions: number;
  };
}

export interface ProjectData {
  id: string;
  version: string;
  updatedAt: string;
  schoolInfo: SchoolInfo;
  grades: Grade[];
  classes: SchoolClass[];
  teachers: Teacher[];
  subjects: Subject[];
  subjectGroups: SubjectGroup[];
  rooms: Room[];
  exceptions: SpecialException[];
  assignments: TeachingAssignment[];
  constraints: ConstraintsConfig;
  placements: LessonPlacement[];
  snapshots: ScheduleSnapshot[]; // Tối đa 20 phương án TKB
  notebook: string; // Sổ tay ghi chú lưu theo dự án
}

export interface DiagnosticIssue {
  id: string;
  severity: 'error' | 'warning' | 'info';
  category: 'pcgd' | 'constraint' | 'unplaced' | 'quality';
  title: string;
  detail: string;
  entityType?: 'class' | 'teacher' | 'subject' | 'room';
  entityId?: string;
  fixAction?: {
    label: string;
    type:
      | 'relax_teacher_days'
      | 'relax_teacher_single_session'
      | 'relax_subject_spacing'
      | 'relax_subject_consecutive'
      | 'clear_teacher_breaks'
      | 'auto_fill_class_breaks'
      | 'remove_duplicate_assignment';
    targetId: string;
  };
}

export interface QualityMetrics {
  totalRequiredLessons: number;
  placedLessons: number;
  unplacedLessons: number;
  placedPercent: number;
  qualityScore: number; // 0..100
  teacherTotalGaps: number;
  teacherTwoGapSessions: number;
  teacherSinglePeriodSessions: number;
  teacherTwoPeriodSessions: number;
  teacherPeriod1And5Count: number;
  classGapsCount: number;
  hardViolationsCount: number;
  softViolationsCount: number;
  teacherScores: Record<
    string,
    {
      score: number;
      gaps: number;
      twoGapSessions: number;
      singlePeriodSessions: number;
      daysCount: number;
      sessionsCount: number;
      period1Count: number;
      period5Count: number;
      unplaced: number;
      isBad: boolean;
    }
  >;
  classScores: Record<
    string,
    {
      placed: number;
      required: number;
      gaps: number;
      missingConsecutiveSubjects: string[];
    }
  >;
}

export interface CascadeMove {
  placementId: string;
  assignmentId: string;
  fromDay: DayIndex;
  fromPeriod: PeriodIndex;
  toDay: DayIndex;
  toPeriod: PeriodIndex;
  description: string;
}

export interface MoveSuggestion {
  targetDay: DayIndex;
  targetPeriod: PeriodIndex;
  type: 'direct' | 'swap' | 'cascade';
  moves: CascadeMove[];
  scoreDelta: number;
  quality: 'good' | 'neutral' | 'caution';
  summary: string;
}
