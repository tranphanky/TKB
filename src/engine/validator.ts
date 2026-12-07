import {
  type DayIndex,
  type DiagnosticIssue,
  type LessonPlacement,
  type PeriodIndex,
  type ProjectData,
  type QualityMetrics,
  type SlotKey,
  type TeachingAssignment,
  makeSlotKey,
} from '../types/schedule';

export interface IndexedProject {
  assignmentMap: Map<string, TeachingAssignment>;
  classMap: Map<string, ProjectData['classes'][number]>;
  teacherMap: Map<string, ProjectData['teachers'][number]>;
  subjectMap: Map<string, ProjectData['subjects'][number]>;
  roomMap: Map<string, ProjectData['rooms'][number]>;
  classBreakSets: Map<string, Set<SlotKey>>;
  teacherBreakSets: Map<string, Set<SlotKey>>;
  subjectBreakSets: Map<string, Set<SlotKey>>;
  roomBreakSets: Map<string, Set<SlotKey>>;
  // Occupied by "countsAsPeriod" exceptions
  classExceptionSlots: Map<string, Map<SlotKey, ProjectData['exceptions'][number]>>;
  teacherExceptionSlots: Map<string, Map<SlotKey, ProjectData['exceptions'][number]>>;
  roomExceptionSlots: Map<string, Map<SlotKey, ProjectData['exceptions'][number]>>;
}

export function buildIndex(project: ProjectData): IndexedProject {
  const assignmentMap = new Map(project.assignments.map((a) => [a.id, a]));
  const classMap = new Map(project.classes.map((c) => [c.id, c]));
  const teacherMap = new Map(project.teachers.map((t) => [t.id, t]));
  const subjectMap = new Map(project.subjects.map((s) => [s.id, s]));
  const roomMap = new Map(project.rooms.map((r) => [r.id, r]));

  const classBreakSets = new Map<string, Set<SlotKey>>();
  Object.entries(project.constraints.classBreaks).forEach(([id, list]) => {
    classBreakSets.set(id, new Set(list));
  });
  const teacherBreakSets = new Map<string, Set<SlotKey>>();
  Object.entries(project.constraints.teacherBreaks).forEach(([id, list]) => {
    teacherBreakSets.set(id, new Set(list));
  });
  const subjectBreakSets = new Map<string, Set<SlotKey>>();
  Object.entries(project.constraints.subjectBreaks).forEach(([id, list]) => {
    subjectBreakSets.set(id, new Set(list));
  });
  const roomBreakSets = new Map<string, Set<SlotKey>>();
  Object.entries(project.constraints.roomBreaks).forEach(([id, list]) => {
    roomBreakSets.set(id, new Set(list));
  });

  const classExceptionSlots = new Map<string, Map<SlotKey, ProjectData['exceptions'][number]>>();
  const teacherExceptionSlots = new Map<string, Map<SlotKey, ProjectData['exceptions'][number]>>();
  const roomExceptionSlots = new Map<string, Map<SlotKey, ProjectData['exceptions'][number]>>();

  for (const exc of project.exceptions) {
    const targetMap =
      exc.targetType === 'class'
        ? classExceptionSlots
        : exc.targetType === 'teacher'
          ? teacherExceptionSlots
          : roomExceptionSlots;
    for (const tid of exc.targetIds) {
      if (!targetMap.has(tid)) targetMap.set(tid, new Map());
      const slotMap = targetMap.get(tid)!;
      for (const s of exc.slots) {
        slotMap.set(s, exc);
      }
    }
  }

  return {
    assignmentMap,
    classMap,
    teacherMap,
    subjectMap,
    roomMap,
    classBreakSets,
    teacherBreakSets,
    subjectBreakSets,
    roomBreakSets,
    classExceptionSlots,
    teacherExceptionSlots,
    roomExceptionSlots,
  };
}

export function isSlotMorning(period: number): boolean {
  return period < 5;
}

export function getSessionIndex(day: number, period: number): number {
  return day * 2 + (period < 5 ? 0 : 1);
}

/**
 * Checks whether placing `assignment` at (day, period) violates any HARD constraint
 * against the given placements list (excluding `ignorePlacementIds`).
 */
export function checkHardPlacement(
  project: ProjectData,
  idx: IndexedProject,
  placements: LessonPlacement[],
  assignment: TeachingAssignment,
  day: DayIndex,
  period: PeriodIndex,
  ignorePlacementIds: Set<string> = new Set(),
  roomOverride?: string,
  relaxed: {
    ignoreTeacherDays?: boolean;
    ignoreSubjectSpacing?: boolean;
    ignoreSubjectGroup?: boolean;
    ignoreTeacherSessionLimits?: boolean;
  } = {},
): string | null {
  const slot = makeSlotKey(day, period);
  const isMorning = period < 5;
  const effectiveRoomId = roomOverride ?? assignment.roomId;

  // 1. Class session, breaks, and exceptions
  for (const cid of assignment.classIds) {
    const cls = idx.classMap.get(cid);
    if (!cls) return 'Lớp học không tồn tại';
    if (cls.session === 'morning' && !isMorning) return `Lớp ${cls.name} chỉ học buổi sáng`;
    if (cls.session === 'afternoon' && isMorning) return `Lớp ${cls.name} chỉ học buổi chiều`;
    if (idx.classBreakSets.get(cid)?.has(slot)) return `Lớp ${cls.name} cố định nghỉ tiết này`;
    const exc = idx.classExceptionSlots.get(cid)?.get(slot);
    if (exc) return `Lớp ${cls.name} có ngoại lệ "${exc.code}"`;
  }

  // 2. Teacher breaks & exceptions
  for (const tid of assignment.teacherIds) {
    const teacher = idx.teacherMap.get(tid);
    if (!teacher) return 'Giáo viên không tồn tại';
    if (idx.teacherBreakSets.get(tid)?.has(slot)) return `${teacher.code} cố định nghỉ tiết này`;
    const exc = idx.teacherExceptionSlots.get(tid)?.get(slot);
    if (exc) return `${teacher.code} có ngoại lệ "${exc.code}"`;
  }

  // 3. Subject breaks & session restrictions
  const subj = idx.subjectMap.get(assignment.subjectId);
  const sc = project.constraints.subjectConstraints[assignment.subjectId];
  if (idx.subjectBreakSets.get(assignment.subjectId)?.has(slot)) {
    return `Môn ${subj?.code ?? assignment.subjectId} cấm xếp tiết này`;
  }
  if (sc) {
    if (sc.allowedSession === 'morning' && !isMorning) return `Môn ${subj?.code} chỉ học buổi sáng`;
    if (sc.allowedSession === 'afternoon' && isMorning) return `Môn ${subj?.code} chỉ học buổi chiều`;
  }

  // 4. Room breaks & exceptions
  if (effectiveRoomId) {
    const room = idx.roomMap.get(effectiveRoomId);
    if (idx.roomBreakSets.get(effectiveRoomId)?.has(slot)) {
      return `Phòng ${room?.code ?? effectiveRoomId} cố định nghỉ tiết này`;
    }
    const exc = idx.roomExceptionSlots.get(effectiveRoomId)?.get(slot);
    if (exc) return `Phòng ${room?.code} có ngoại lệ "${exc.code}"`;
  }

  // 5. Inspect existing placements for conflicts & aggregated limits
  let sameSlotSameSubjectCount = 0;
  let sameSlotRoomUsage = 0;

  const teacherDays = new Map<string, Set<number>>();
  const teacherSessions = new Map<string, Set<number>>();
  const teacherMorningSessions = new Map<string, Set<number>>();
  const teacherAfternoonSessions = new Map<string, Set<number>>();
  const teacherSessionPeriods = new Map<string, number>();
  const teacherDayPeriods = new Map<string, number>();
  const teacherHasOtherSessionSameDay = new Map<string, boolean>();
  const teacherHasAdjacentCrossSession = new Map<string, boolean>();
  const teacherLocationsInSession = new Map<string, Set<string>>();

  const classSubjectSessionCount = new Map<string, number>();
  const classSubjectDayCount = new Map<string, number>();
  const classSubjectOtherSessionSameDay = new Map<string, boolean>();
  const classSubjectDays = new Map<string, Set<number>>();
  const classSubjectSessions = new Map<string, Set<number>>();
  const classGroupSessionCount = new Map<string, number>();
  const classGroupSessionSubjects = new Map<string, Set<string>>();

  const curSession = getSessionIndex(day, period);

  for (const pl of placements) {
    if (ignorePlacementIds.has(pl.id)) continue;
    const otherA = idx.assignmentMap.get(pl.assignmentId);
    if (!otherA) continue;

    const sameSlot = pl.day === day && pl.period === period;
    const sameDay = pl.day === day;
    const sameSession = sameDay && isSlotMorning(pl.period) === isMorning;

    if (sameSlot) {
      // Class collision
      for (const cid of assignment.classIds) {
        if (otherA.classIds.includes(cid)) {
          return `Trùng lịch lớp ${idx.classMap.get(cid)?.name}`;
        }
      }
      // Teacher collision
      for (const tid of assignment.teacherIds) {
        if (otherA.teacherIds.includes(tid)) {
          return `Trùng lịch ${idx.teacherMap.get(tid)?.code}`;
        }
      }
      // Subject concurrent limit
      if (otherA.subjectId === assignment.subjectId) {
        sameSlotSameSubjectCount += otherA.classIds.length;
      }
      // Room capacity
      const otherRoom = pl.roomId ?? otherA.roomId;
      if (effectiveRoomId && otherRoom === effectiveRoomId) {
        sameSlotRoomUsage += otherA.classIds.length;
      }
    }

    // Teacher aggregates
    for (const tid of assignment.teacherIds) {
      if (!otherA.teacherIds.includes(tid)) continue;
      if (!teacherDays.has(tid)) teacherDays.set(tid, new Set());
      teacherDays.get(tid)!.add(pl.day);

      const sIdx = getSessionIndex(pl.day, pl.period);
      if (!teacherSessions.has(tid)) teacherSessions.set(tid, new Set());
      teacherSessions.get(tid)!.add(sIdx);

      if (isSlotMorning(pl.period)) {
        if (!teacherMorningSessions.has(tid)) teacherMorningSessions.set(tid, new Set());
        teacherMorningSessions.get(tid)!.add(pl.day);
      } else {
        if (!teacherAfternoonSessions.has(tid)) teacherAfternoonSessions.set(tid, new Set());
        teacherAfternoonSessions.get(tid)!.add(pl.day);
      }

      if (sameDay) {
        teacherDayPeriods.set(tid, (teacherDayPeriods.get(tid) ?? 0) + 1);
        if (isSlotMorning(pl.period) !== isMorning) {
          teacherHasOtherSessionSameDay.set(tid, true);
        }
        if ((period === 4 && pl.period === 5) || (period === 5 && pl.period === 4)) {
          teacherHasAdjacentCrossSession.set(tid, true);
        }
      }
      if (sameSession) {
        teacherSessionPeriods.set(tid, (teacherSessionPeriods.get(tid) ?? 0) + 1);
        const loc = idx.classMap.get(otherA.classIds[0])?.location;
        if (loc) {
          if (!teacherLocationsInSession.has(tid)) teacherLocationsInSession.set(tid, new Set());
          teacherLocationsInSession.get(tid)!.add(loc);
        }
      }
    }

    // Class + Subject aggregates
    for (const cid of assignment.classIds) {
      if (!otherA.classIds.includes(cid)) continue;
      if (otherA.subjectId === assignment.subjectId) {
        if (!classSubjectDays.has(cid)) classSubjectDays.set(cid, new Set());
        classSubjectDays.get(cid)!.add(pl.day);

        if (!classSubjectSessions.has(cid)) classSubjectSessions.set(cid, new Set());
        classSubjectSessions.get(cid)!.add(getSessionIndex(pl.day, pl.period));

        if (sameDay) {
          classSubjectDayCount.set(cid, (classSubjectDayCount.get(cid) ?? 0) + 1);
          if (isSlotMorning(pl.period) !== isMorning) {
            classSubjectOtherSessionSameDay.set(cid, true);
          }
        }
        if (sameSession) {
          classSubjectSessionCount.set(cid, (classSubjectSessionCount.get(cid) ?? 0) + 1);
        }
      }

      // Subject Group aggregates
      if (subj?.groupId && sameSession) {
        const otherSubj = idx.subjectMap.get(otherA.subjectId);
        if (otherSubj?.groupId === subj.groupId) {
          classGroupSessionCount.set(cid, (classGroupSessionCount.get(cid) ?? 0) + 1);
          if (!classGroupSessionSubjects.has(cid)) classGroupSessionSubjects.set(cid, new Set());
          classGroupSessionSubjects.get(cid)!.add(otherA.subjectId);
        }
      }
    }
  }

  // Validate room capacity
  if (effectiveRoomId) {
    const room = idx.roomMap.get(effectiveRoomId);
    const cap = room?.capacityClasses ?? 1;
    if (sameSlotRoomUsage + assignment.classIds.length > cap) {
      return `Quá sức chứa phòng ${room?.code} (tối đa ${cap} lớp/tiết)`;
    }
  }

  // Validate subject concurrent classes
  if (sc?.maxConcurrentClasses && sameSlotSameSubjectCount + assignment.classIds.length > sc.maxConcurrentClasses) {
    return `Vượt giới hạn ${sc.maxConcurrentClasses} lớp học đồng thời môn ${subj?.code}`;
  }

  // Validate Teacher constraints
  for (const tid of assignment.teacherIds) {
    const tc = project.constraints.teacherConstraints[tid];
    if (!tc) continue;
    const tCode = idx.teacherMap.get(tid)?.code ?? tid;

    if (!relaxed.ignoreTeacherDays && tc.maxDaysPerWeek) {
      const days = new Set(teacherDays.get(tid) ?? []);
      days.add(day);
      if (days.size > tc.maxDaysPerWeek) {
        return `${tCode} vượt giới hạn ${tc.maxDaysPerWeek} ngày dạy/tuần`;
      }
    }
    if (!relaxed.ignoreTeacherSessionLimits) {
      if (tc.maxSessionsPerWeek) {
        const sessions = new Set(teacherSessions.get(tid) ?? []);
        sessions.add(curSession);
        if (sessions.size > tc.maxSessionsPerWeek) {
          return `${tCode} vượt giới hạn ${tc.maxSessionsPerWeek} buổi/tuần`;
        }
      }
      if (tc.maxMorningSessions && isMorning) {
        const m = new Set(teacherMorningSessions.get(tid) ?? []);
        m.add(day);
        if (m.size > tc.maxMorningSessions) return `${tCode} vượt giới hạn ${tc.maxMorningSessions} buổi sáng`;
      }
      if (tc.maxAfternoonSessions && !isMorning) {
        const a = new Set(teacherAfternoonSessions.get(tid) ?? []);
        a.add(day);
        if (a.size > tc.maxAfternoonSessions) return `${tCode} vượt giới hạn ${tc.maxAfternoonSessions} buổi chiều`;
      }
      if (tc.maxPeriodsPerSession && (teacherSessionPeriods.get(tid) ?? 0) + 1 > tc.maxPeriodsPerSession) {
        return `${tCode} vượt ${tc.maxPeriodsPerSession} tiết/buổi`;
      }
      if (tc.maxPeriodsPerDay && (teacherDayPeriods.get(tid) ?? 0) + 1 > tc.maxPeriodsPerDay) {
        return `${tCode} vượt ${tc.maxPeriodsPerDay} tiết/ngày`;
      }
      if (tc.singleSessionPerDay && teacherHasOtherSessionSameDay.get(tid)) {
        return `${tCode} chỉ dạy 1 buổi/ngày`;
      }
      if (tc.noMorning5Afternoon1 && teacherHasAdjacentCrossSession.get(tid)) {
        return `${tCode} không dạy Tiết 5 sáng & Tiết 1 chiều cùng ngày`;
      }
      if (tc.singleLocationPerSession) {
        const curLoc = idx.classMap.get(assignment.classIds[0])?.location;
        const locs = new Set(teacherLocationsInSession.get(tid) ?? []);
        if (curLoc) locs.add(curLoc);
        if (locs.size > 1) return `${tCode} chỉ dạy 1 địa điểm/buổi`;
      }
    }
  }

  // Validate Subject constraints per class
  if (sc) {
    for (const cid of assignment.classIds) {
      if (sc.maxPeriodsPerSession && (classSubjectSessionCount.get(cid) ?? 0) + 1 > sc.maxPeriodsPerSession) {
        return `Môn ${subj?.code} vượt ${sc.maxPeriodsPerSession} tiết/buổi`;
      }
      if (sc.maxPeriodsPerDay && (classSubjectDayCount.get(cid) ?? 0) + 1 > sc.maxPeriodsPerDay) {
        return `Môn ${subj?.code} vượt ${sc.maxPeriodsPerDay} tiết/ngày`;
      }
      if (sc.singleSessionPerDay && classSubjectOtherSessionSameDay.get(cid)) {
        return `Môn ${subj?.code} chỉ học 1 buổi/ngày`;
      }
      if (sc.maxSessionsPerWeek) {
        const sessions = new Set(classSubjectSessions.get(cid) ?? []);
        sessions.add(curSession);
        if (sessions.size > sc.maxSessionsPerWeek) {
          return `Môn ${subj?.code} vượt ${sc.maxSessionsPerWeek} buổi/tuần`;
        }
      }
      if (!relaxed.ignoreSubjectSpacing && sc.minDaysBetween && sc.minDaysBetween > 0) {
        const usedDays = classSubjectDays.get(cid);
        if (usedDays) {
          for (const ud of usedDays) {
            if (ud !== day && Math.abs(ud - day) <= sc.minDaysBetween) {
              return `Môn ${subj?.code} yêu cầu học cách ${sc.minDaysBetween} ngày`;
            }
          }
        }
      }
    }
  }

  // Validate Subject Group constraints
  if (!relaxed.ignoreSubjectGroup && subj?.groupId) {
    const gc = project.constraints.subjectGroupConstraints[subj.groupId];
    if (gc) {
      if (gc.allowedSession === 'morning' && !isMorning) return 'Nhóm môn chỉ học buổi sáng';
      if (gc.allowedSession === 'afternoon' && isMorning) return 'Nhóm môn chỉ học buổi chiều';
      for (const cid of assignment.classIds) {
        if (gc.maxPeriodsPerSession && (classGroupSessionCount.get(cid) ?? 0) + 1 > gc.maxPeriodsPerSession) {
          return `Vượt giới hạn ${gc.maxPeriodsPerSession} tiết/buổi của nhóm môn`;
        }
        if (gc.maxSubjectsPerSession) {
          const set = new Set(classGroupSessionSubjects.get(cid) ?? []);
          set.add(assignment.subjectId);
          if (set.size > gc.maxSubjectsPerSession) {
            return `Vượt giới hạn ${gc.maxSubjectsPerSession} môn/buổi của nhóm môn`;
          }
        }
      }
    }
  }

  return null;
}

/**
 * Evaluates schedule completeness, teacher gaps, single-period sessions,
 * class gaps (lủng tiết), consecutive subjects, and computes 0..100 Quality Score.
 */
export function evaluateQuality(project: ProjectData, placementsOverride?: LessonPlacement[]): QualityMetrics {
  const placements = placementsOverride ?? project.placements;
  const idx = buildIndex(project);

  const totalRequiredLessons = project.assignments.reduce((sum, a) => sum + Math.max(0, a.periodsPerWeek), 0);
  const placedLessons = placements.length;
  const unplacedLessons = Math.max(0, totalRequiredLessons - placedLessons);
  const placedPercent = totalRequiredLessons === 0 ? 100 : Math.round((placedLessons / totalRequiredLessons) * 1000) / 10;

  // Build per-teacher and per-class occupancy matrices: id -> day -> session(0|1) -> sorted periods[]
  const teacherGrid = new Map<string, Map<number, number[]>>();
  const classGrid = new Map<string, Map<number, number[]>>();
  const classSubjectPeriods = new Map<string, Map<string, Map<number, number[]>>>();

  project.teachers.forEach((t) => teacherGrid.set(t.id, new Map()));
  project.classes.forEach((c) => {
    classGrid.set(c.id, new Map());
    classSubjectPeriods.set(c.id, new Map());
  });

  // Include "countsAsPeriod" exceptions for gap computation
  for (const exc of project.exceptions) {
    if (!exc.countsAsPeriod) continue;
    for (const s of exc.slots) {
      const [d, p] = s.split('-').map(Number);
      const sessKey = d * 2 + (p < 5 ? 0 : 1);
      const localP = p < 5 ? p : p - 5;
      if (exc.targetType === 'class') {
        for (const cid of exc.targetIds) {
          const m = classGrid.get(cid);
          if (!m) continue;
          if (!m.has(sessKey)) m.set(sessKey, []);
          m.get(sessKey)!.push(localP);
        }
      } else if (exc.targetType === 'teacher') {
        for (const tid of exc.targetIds) {
          const m = teacherGrid.get(tid);
          if (!m) continue;
          if (!m.has(sessKey)) m.set(sessKey, []);
          m.get(sessKey)!.push(localP);
        }
      }
    }
  }

  const placedByAssignment = new Map<string, number>();
  let hardViolationsCount = 0;

  // Collision check
  const seenClassSlot = new Set<string>();
  const seenTeacherSlot = new Set<string>();

  for (const pl of placements) {
    const a = idx.assignmentMap.get(pl.assignmentId);
    if (!a) continue;
    placedByAssignment.set(a.id, (placedByAssignment.get(a.id) ?? 0) + 1);
    const sessKey = pl.day * 2 + (pl.period < 5 ? 0 : 1);
    const localP = pl.period < 5 ? pl.period : pl.period - 5;

    for (const tid of a.teacherIds) {
      const ck = `${tid}:${pl.day}-${pl.period}`;
      if (seenTeacherSlot.has(ck)) hardViolationsCount++;
      seenTeacherSlot.add(ck);

      const m = teacherGrid.get(tid);
      if (m) {
        if (!m.has(sessKey)) m.set(sessKey, []);
        m.get(sessKey)!.push(localP);
      }
    }

    for (const cid of a.classIds) {
      const ck = `${cid}:${pl.day}-${pl.period}`;
      if (seenClassSlot.has(ck)) hardViolationsCount++;
      seenClassSlot.add(ck);

      const m = classGrid.get(cid);
      if (m) {
        if (!m.has(sessKey)) m.set(sessKey, []);
        m.get(sessKey)!.push(localP);
      }
      const sm = classSubjectPeriods.get(cid);
      if (sm) {
        if (!sm.has(a.subjectId)) sm.set(a.subjectId, new Map());
        const dm = sm.get(a.subjectId)!;
        if (!dm.has(sessKey)) dm.set(sessKey, []);
        dm.get(sessKey)!.push(localP);
      }
    }
  }

  // Teacher quality stats
  let teacherTotalGaps = 0;
  let teacherTwoGapSessions = 0;
  let teacherSinglePeriodSessions = 0;
  let teacherTwoPeriodSessions = 0;
  let teacherPeriod1And5Count = 0;
  const teacherScores: QualityMetrics['teacherScores'] = {};

  for (const teacher of project.teachers) {
    const sessMap = teacherGrid.get(teacher.id)!;
    let gaps = 0;
    let twoGapSessions = 0;
    let singlePeriodSessions = 0;
    let period1Count = 0;
    let period5Count = 0;
    const daysSet = new Set<number>();

    for (const [sessKey, rawPeriods] of sessMap.entries()) {
      const periods = Array.from(new Set(rawPeriods)).sort((a, b) => a - b);
      if (periods.length === 0) continue;
      daysSet.add(Math.floor(sessKey / 2));

      if (periods.length === 1) {
        singlePeriodSessions++;
        teacherSinglePeriodSessions++;
      } else if (periods.length === 2) {
        teacherTwoPeriodSessions++;
      }

      const span = periods[periods.length - 1] - periods[0] + 1;
      const sessGaps = span - periods.length;
      if (sessGaps > 0) {
        gaps += sessGaps;
        teacherTotalGaps += sessGaps;
      }
      if (sessGaps >= 2) {
        twoGapSessions++;
        teacherTwoGapSessions++;
      }

      if (periods.includes(0)) period1Count++;
      if (periods.includes(4)) period5Count++;
    }

    const req = project.assignments
      .filter((a) => a.teacherIds.includes(teacher.id))
      .reduce((s, a) => s + a.periodsPerWeek, 0);
    const placed = project.assignments
      .filter((a) => a.teacherIds.includes(teacher.id))
      .reduce((s, a) => s + (placedByAssignment.get(a.id) ?? 0), 0);
    const unplaced = Math.max(0, req - placed);

    const p15 = Math.max(0, period1Count - 3) + Math.max(0, period5Count - 3);
    teacherPeriod1And5Count += p15;

    const penalty = gaps * 8 + twoGapSessions * 10 + singlePeriodSessions * 12 + p15 * 4 + unplaced * 15;
    const score = Math.max(0, Math.min(100, 100 - penalty));
    const isBad = twoGapSessions > 0 || gaps >= 3 || singlePeriodSessions >= 2 || unplaced > 0;

    teacherScores[teacher.id] = {
      score,
      gaps,
      twoGapSessions,
      singlePeriodSessions,
      daysCount: daysSet.size,
      sessionsCount: sessMap.size,
      period1Count,
      period5Count,
      unplaced,
      isBad,
    };
  }

  // Class quality stats
  let classGapsCount = 0;
  let softViolationsCount = 0;
  const classScores: QualityMetrics['classScores'] = {};

  for (const cls of project.classes) {
    const sessMap = classGrid.get(cls.id)!;
    let gaps = 0;
    for (const rawPeriods of sessMap.values()) {
      const periods = Array.from(new Set(rawPeriods)).sort((a, b) => a - b);
      if (periods.length <= 1) continue;
      // Class gap: empty slot between 0 and last period of session (lủng tiết)
      const expected = periods[periods.length - 1] - periods[0] + 1;
      const g = expected - periods.length + (periods[0] > 0 ? periods[0] : 0);
      gaps += g;
    }
    classGapsCount += gaps;

    // Check missing consecutive subject constraints
    const missingConsecutiveSubjects: string[] = [];
    const sm = classSubjectPeriods.get(cls.id)!;
    for (const [subjId, sc] of Object.entries(project.constraints.subjectConstraints)) {
      if (!sc.consecutiveSize || !sc.minConsecutiveSessions) continue;
      // Does this class take this subject?
      const takes = project.assignments.some((a) => a.classIds.includes(cls.id) && a.subjectId === subjId && a.periodsPerWeek >= sc.consecutiveSize!);
      if (!takes) continue;
      const dm = sm.get(subjId);
      let consecutiveCount = 0;
      if (dm) {
        for (const [sessKey, ps] of dm.entries()) {
          const sorted = Array.from(new Set(ps)).sort((a, b) => a - b);
          let maxRun = 1;
          let run = 1;
          let validRun = false;
          for (let i = 1; i < sorted.length; i++) {
            const prev = sorted[i - 1];
            const cur = sorted[i];
            const isMorning = sessKey % 2 === 0;
            const crossesBreak =
              (isMorning && sc.avoidBreakMorning23 && prev === 1 && cur === 2) ||
              (!isMorning && sc.avoidBreakAfternoon34 && prev === 2 && cur === 3);
            if (cur === prev + 1 && !crossesBreak) {
              run++;
              if (run >= sc.consecutiveSize!) validRun = true;
            } else {
              run = 1;
            }
            maxRun = Math.max(maxRun, run);
          }
          if (validRun && maxRun >= sc.consecutiveSize!) {
            const day = Math.floor(sessKey / 2) as DayIndex;
            if (!sc.avoidConsecutiveDays?.includes(day)) {
              consecutiveCount++;
            }
          }
        }
      }
      if (consecutiveCount < sc.minConsecutiveSessions) {
        missingConsecutiveSubjects.push(idx.subjectMap.get(subjId)?.code ?? subjId);
        softViolationsCount++;
      }
    }

    const req = project.assignments
      .filter((a) => a.classIds.includes(cls.id))
      .reduce((s, a) => s + a.periodsPerWeek, 0);
    const placed = project.assignments
      .filter((a) => a.classIds.includes(cls.id))
      .reduce((s, a) => s + (placedByAssignment.get(a.id) ?? 0), 0);

    classScores[cls.id] = {
      placed,
      required: req,
      gaps,
      missingConsecutiveSubjects,
    };
  }

  // Overall 0..100 score
  const completionBase = totalRequiredLessons === 0 ? 100 : (placedLessons / totalRequiredLessons) * 100;
  const teacherCount = Math.max(1, project.teachers.length);
  const gapPenalty = (teacherTotalGaps / teacherCount) * 6.5;
  const twoGapPenalty = teacherTwoGapSessions * 3.5;
  const singleSessionPenalty = (teacherSinglePeriodSessions / teacherCount) * 7;
  const classGapPenalty = classGapsCount * 4;
  const softPenalty = softViolationsCount * 2.5 + teacherPeriod1And5Count * 0.8;
  const hardPenalty = hardViolationsCount * 15;

  const qualityScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(completionBase - gapPenalty - twoGapPenalty - singleSessionPenalty - classGapPenalty - softPenalty - hardPenalty),
    ),
  );

  return {
    totalRequiredLessons,
    placedLessons,
    unplacedLessons,
    placedPercent,
    qualityScore,
    teacherTotalGaps,
    teacherTwoGapSessions,
    teacherSinglePeriodSessions,
    teacherTwoPeriodSessions,
    teacherPeriod1And5Count,
    classGapsCount,
    hardViolationsCount,
    softViolationsCount,
    teacherScores,
    classScores,
  };
}

/**
 * Diagnoses PCGD errors, infeasible/contradictory constraints, bottlenecks,
 * and unplaced/poor-quality issues — with 1-click auto-fix actions!
 */
export function diagnoseProject(project: ProjectData): DiagnosticIssue[] {
  const issues: DiagnosticIssue[] = [];
  const idx = buildIndex(project);
  const metrics = evaluateQuality(project);

  // 1. Check class total periods + breaks + exceptions == 30 (1 session) or 60 (2 sessions)
  for (const cls of project.classes) {
    const reqPeriods = project.assignments
      .filter((a) => a.classIds.includes(cls.id))
      .reduce((s, a) => s + a.periodsPerWeek, 0);
    const excCount = idx.classExceptionSlots.get(cls.id)?.size ?? 0;
    const totalSlots = cls.session === 'both' ? 60 : 30;
    const activeBreaks = (project.constraints.classBreaks[cls.id] ?? []).filter((slot) => {
      const p = Number(slot.split('-')[1]);
      if (cls.session === 'morning') return p < 5;
      if (cls.session === 'afternoon') return p >= 5;
      return true;
    }).length;
    const availableSlots = totalSlots - activeBreaks - excCount;

    if (reqPeriods > availableSlots) {
      issues.push({
        id: `cls_overload_${cls.id}`,
        severity: 'error',
        category: 'pcgd',
        title: `Lớp ${cls.name} thiếu ô trống để xếp TKB`,
        detail: `Cần xếp ${reqPeriods} tiết nhưng chỉ còn ${availableSlots} ô khả dụng (Tổng ${totalSlots} - ${activeBreaks} tiết nghỉ - ${excCount} ngoại lệ).`,
        entityType: 'class',
        entityId: cls.id,
      });
    } else if (reqPeriods < availableSlots && cls.session !== 'both') {
      issues.push({
        id: `cls_underfill_${cls.id}`,
        severity: 'warning',
        category: 'constraint',
        title: `Lớp ${cls.name} còn dư ${availableSlots - reqPeriods} ô chưa cố định tiết nghỉ`,
        detail: `Theo nguyên tắc xếp TKB chuẩn, tổng số tiết học (${reqPeriods}) + ngoại lệ (${excCount}) + tiết nghỉ (${activeBreaks}) nên bằng đúng ${totalSlots} để tránh học sinh bị lủng tiết.`,
        entityType: 'class',
        entityId: cls.id,
        fixAction: {
          label: 'Tự động cố định tiết cuối làm tiết nghỉ',
          type: 'auto_fill_class_breaks',
          targetId: cls.id,
        },
      });
    }
  }

  // 2. Check duplicate PCGD (same class + same subject assigned twice without composite)
  const seenClassSubj = new Map<string, TeachingAssignment[]>();
  for (const a of project.assignments) {
    if (a.periodsPerWeek <= 0) continue;
    for (const cid of a.classIds) {
      const k = `${cid}__${a.subjectId}`;
      if (!seenClassSubj.has(k)) seenClassSubj.set(k, []);
      seenClassSubj.get(k)!.push(a);
    }
  }
  for (const [k, list] of seenClassSubj.entries()) {
    if (list.length > 1) {
      const [cid, sid] = k.split('__');
      const cName = idx.classMap.get(cid)?.name ?? cid;
      const sName = idx.subjectMap.get(sid)?.code ?? sid;
      issues.push({
        id: `dup_pcgd_${k}`,
        severity: 'warning',
        category: 'pcgd',
        title: `Lớp ${cName} có ${list.length} dòng phân công môn ${sName}`,
        detail: `Kiểm tra lại xem có bị trùng phân công giảng dạy hay cố ý chia 2 giáo viên dạy cùng môn.`,
        entityType: 'class',
        entityId: cid,
      });
    }
  }

  // 3. Check teacher overload vs constraints & breaks
  for (const teacher of project.teachers) {
    const req = project.assignments
      .filter((a) => a.teacherIds.includes(teacher.id))
      .reduce((s, a) => s + a.periodsPerWeek, 0);
    const tc = project.constraints.teacherConstraints[teacher.id];
    const breakCount = project.constraints.teacherBreaks[teacher.id]?.length ?? 0;

    // Determine sessions this teacher actually teaches (morning/afternoon)
    const teachesMorning = project.assignments.some(
      (a) => a.teacherIds.includes(teacher.id) && a.classIds.some((cid) => idx.classMap.get(cid)?.session !== 'afternoon'),
    );
    const teachesAfternoon = project.assignments.some(
      (a) => a.teacherIds.includes(teacher.id) && a.classIds.some((cid) => idx.classMap.get(cid)?.session !== 'morning'),
    );
    const maxRawSlots = (teachesMorning ? 30 : 0) + (teachesAfternoon ? 30 : 0);
    const availSlots = Math.max(0, maxRawSlots - breakCount);

    if (req > availSlots) {
      issues.push({
        id: `t_breaks_overload_${teacher.id}`,
        severity: 'error',
        category: 'constraint',
        title: `${teacher.code} bị quá tải so với số tiết nghỉ cố định`,
        detail: `Được phân công ${req} tiết nhưng chỉ còn ${availSlots} ô trống sau khi trừ ${breakCount} tiết nghỉ cố định.`,
        entityType: 'teacher',
        entityId: teacher.id,
        fixAction: {
          label: 'Xóa tiết nghỉ cố định của GV này',
          type: 'clear_teacher_breaks',
          targetId: teacher.id,
        },
      });
    }

    if (tc?.maxDaysPerWeek && tc?.maxPeriodsPerSession) {
      const cap = tc.maxDaysPerWeek * tc.maxPeriodsPerSession * (tc.singleSessionPerDay || !teachesAfternoon ? 1 : 2);
      if (req > cap) {
        issues.push({
          id: `t_days_conflict_${teacher.id}`,
          severity: 'error',
          category: 'constraint',
          title: `Ràng buộc số ngày dạy của ${teacher.code} mâu thuẫn với tổng tiết`,
          detail: `${teacher.code} dạy ${req} tiết/tuần nhưng giới hạn tối đa ${tc.maxDaysPerWeek} ngày × ${tc.maxPeriodsPerSession} tiết = ${cap} tiết.`,
          entityType: 'teacher',
          entityId: teacher.id,
          fixAction: {
            label: 'Gỡ giới hạn số ngày dạy',
            type: 'relax_teacher_days',
            targetId: teacher.id,
          },
        });
      }
    }

    if (tc?.singleSessionPerDay && teachesMorning && teachesAfternoon && req > 24) {
      issues.push({
        id: `t_single_sess_${teacher.id}`,
        severity: 'warning',
        category: 'constraint',
        title: `${teacher.code} dạy 2 ca với ${req} tiết có thể khó đạt "Chỉ dạy 1 buổi/ngày"`,
        detail: `Giáo viên dạy cả sáng & chiều với số tiết cao thường cần bỏ ràng buộc chỉ dạy 1 buổi/ngày để xếp đạt 100%.`,
        entityType: 'teacher',
        entityId: teacher.id,
        fixAction: {
          label: 'Bỏ ràng buộc Chỉ dạy 1 buổi/ngày',
          type: 'relax_teacher_single_session',
          targetId: teacher.id,
        },
      });
    }
  }

  // 4. Room bottleneck check
  for (const room of project.rooms) {
    const demand = project.assignments
      .filter((a) => a.roomId === room.id)
      .reduce((s, a) => s + a.periodsPerWeek * a.classIds.length, 0);
    const maxCap = 30 * room.capacityClasses;
    if (demand > maxCap) {
      issues.push({
        id: `room_bottle_${room.id}`,
        severity: 'error',
        category: 'constraint',
        title: `Phòng ${room.code} bị quá tải công suất`,
        detail: `Tổng nhu cầu sử dụng là ${demand} lượt tiết/tuần, vượt quá sức chứa buổi sáng (${maxCap} lượt tiết).`,
        entityType: 'room',
        entityId: room.id,
      });
    }
  }

  // 5. Subject spacing feasibility check
  for (const [subjId, sc] of Object.entries(project.constraints.subjectConstraints)) {
    if (sc.minDaysBetween && sc.minDaysBetween >= 1) {
      const maxPeriodsInWeek = sc.minDaysBetween === 1 ? 3 : 2;
      const overloaded = project.assignments.find(
        (a) => a.subjectId === subjId && a.periodsPerWeek > maxPeriodsInWeek * (sc.maxPeriodsPerSession ?? 1),
      );
      if (overloaded) {
        const sName = idx.subjectMap.get(subjId)?.code ?? subjId;
        issues.push({
          id: `subj_space_${subjId}`,
          severity: 'warning',
          category: 'constraint',
          title: `Môn ${sName} đặt "Học cách ${sc.minDaysBetween} ngày" quá chặt`,
          detail: `Một số lớp học ${overloaded.periodsPerWeek} tiết/tuần không đủ ngày để giãn cách ${sc.minDaysBetween} ngày.`,
          entityType: 'subject',
          entityId: subjId,
          fixAction: {
            label: 'Tắt học cách ngày môn này',
            type: 'relax_subject_spacing',
            targetId: subjId,
          },
        });
      }
    }
  }

  // 6. Post-schedule diagnostics (if schedule has placements)
  if (project.placements.length > 0) {
    if (metrics.unplacedLessons > 0) {
      issues.push({
        id: 'unplaced_summary',
        severity: 'error',
        category: 'unplaced',
        title: `Còn ${metrics.unplacedLessons} tiết chưa xếp được (${metrics.placedPercent}%)`,
        detail: `Hãy dùng chức năng "Tinh chỉnh tự động" hoặc nới lỏng các ràng buộc cảnh báo ở trên rồi xếp bổ sung.`,
      });
    }
    if (metrics.teacherTwoGapSessions > 0) {
      issues.push({
        id: 'two_gap_summary',
        severity: 'warning',
        category: 'quality',
        title: `Có ${metrics.teacherTwoGapSessions} buổi dạy giáo viên bị 2 tiết trống`,
        detail: `Chạy "Tối ưu TKB tự động" (Bước 4 & 5) để dồn tiết và xóa các buổi trống nhiều tiết.`,
      });
    }
    if (metrics.teacherSinglePeriodSessions > 0) {
      issues.push({
        id: 'single_period_summary',
        severity: 'info',
        category: 'quality',
        title: `Có ${metrics.teacherSinglePeriodSessions} buổi giáo viên chỉ dạy 1 tiết`,
        detail: `Chạy "Tối ưu TKB tự động" (Bước 1) để rải đều tiết dạy, hạn chế giáo viên phải đi dạy chỉ 1 tiết/buổi.`,
      });
    }
  }

  return issues;
}
