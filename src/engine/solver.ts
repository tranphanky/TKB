import {
  type DayIndex,
  type DiagnosticIssue,
  type LessonPlacement,
  type MoveSuggestion,
  type PeriodIndex,
  type ProjectData,
  type Room,
  type SlotKey,
  type TeachingAssignment,
  makeSlotKey,
} from '../types/schedule';
import { type IndexedProject, buildIndex, checkHardPlacement, evaluateQuality, isSlotMorning } from './validator';

export interface OptimizeOptions {
  step1SpreadSingle: boolean; // Rải đều tiết/buổi, hạn chế dạy 1 tiết/buổi
  step2CompactTwo: boolean; // Dồn buổi, hạn chế buổi 2 tiết
  step3CompactThree: boolean; // Dồn buổi, hạn chế buổi 3 tiết
  step4RemoveTwoGaps: boolean; // Xóa buổi có >= 2 tiết trống
  step5RemoveOneGapAndP15: boolean; // Xóa buổi có 1 tiết trống & cân bằng tiết 1/5
}

export type RefineMode = 'unplaced' | 'consecutive' | 'two_gaps' | 'all_gaps' | 'p1_p5';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface LessonTask {
  assignment: TeachingAssignment;
  blockSize: number; // 1 for normal, 2/3 for consecutive block
  instanceIds: string[];
  priority: number;
}

function getValidSlotsForAssignment(
  project: ProjectData,
  idx: IndexedProject,
  placements: LessonPlacement[],
  assignment: TeachingAssignment,
  relaxed = false,
): { day: DayIndex; period: PeriodIndex }[] {
  const valid: { day: DayIndex; period: PeriodIndex }[] = [];
  for (let d = 0; d < 6; d++) {
    for (let p = 0; p < 10; p++) {
      const err = checkHardPlacement(
        project,
        idx,
        placements,
        assignment,
        d as DayIndex,
        p as PeriodIndex,
        new Set(),
        undefined,
        relaxed
          ? { ignoreSubjectSpacing: true, ignoreTeacherDays: true, ignoreSubjectGroup: true }
          : {},
      );
      if (!err) valid.push({ day: d as DayIndex, period: p as PeriodIndex });
    }
  }
  return valid;
}

function scoreCandidateSlot(
  idx: IndexedProject,
  placements: LessonPlacement[],
  assignment: TeachingAssignment,
  day: DayIndex,
  period: PeriodIndex,
): number {
  let score = 0;
  const isMorn = isSlotMorning(period);
  const localP = isMorn ? period : period - 5;

  // Prefer keeping teacher sessions contiguous (no gaps!)
  for (const tid of assignment.teacherIds) {
    const sameSessionPeriods: number[] = [];
    let p1Count = 0;
    let p5Count = 0;
    for (const pl of placements) {
      const oa = idx.assignmentMap.get(pl.assignmentId);
      if (!oa || !oa.teacherIds.includes(tid)) continue;
      const lp = pl.period < 5 ? pl.period : pl.period - 5;
      if (lp === 0) p1Count++;
      if (lp === 4) p5Count++;
      if (pl.day === day && isSlotMorning(pl.period) === isMorn) {
        sameSessionPeriods.push(lp);
      }
    }
    if (sameSessionPeriods.length > 0) {
      const minP = Math.min(...sameSessionPeriods);
      const maxP = Math.max(...sameSessionPeriods);
      if (localP === minP - 1 || localP === maxP + 1) {
        score += 30; // Adjacent to existing teacher lesson!
      } else if (localP > minP && localP < maxP) {
        score += 45; // Fills a gap!
      } else {
        score -= 22 * Math.min(Math.abs(localP - minP), Math.abs(localP - maxP)); // Creates a gap
      }
      if (sameSessionPeriods.length === 1) score += 12; // Eliminates single-period session
    }
    if (localP === 0 && p1Count >= 3) score -= 8;
    if (localP === 4 && p5Count >= 3) score -= 8;
  }

  // Prefer filling earlier periods in class session to avoid class gaps
  score += (4 - localP) * 2;
  // Slight noise for diversification across restarts
  score += Math.random() * 4;
  return score;
}

function tryPlaceConsecutiveBlock(
  project: ProjectData,
  idx: IndexedProject,
  placements: LessonPlacement[],
  task: LessonTask,
  relaxed = false,
): LessonPlacement[] | null {
  const sc = project.constraints.subjectConstraints[task.assignment.subjectId];
  const size = task.blockSize;
  const candidates: { day: DayIndex; startP: PeriodIndex; score: number }[] = [];

  for (let d = 0; d < 6; d++) {
    if (sc?.avoidConsecutiveDays?.includes(d as DayIndex)) continue;
    for (const base of [0, 5]) {
      for (let offset = 0; offset <= 5 - size; offset++) {
        const startP = (base + offset) as PeriodIndex;
        // Check recess avoidance
        if (base === 0 && sc?.avoidBreakMorning23) {
          // Morning periods 1 (Tiết 2) and 2 (Tiết 3)
          if (offset <= 1 && offset + size - 1 >= 2) continue;
        }
        if (base === 5 && sc?.avoidBreakAfternoon34) {
          // Afternoon periods 2 (Tiết 3) and 3 (Tiết 4)
          if (offset <= 2 && offset + size - 1 >= 3) continue;
        }

        const tempAdded: LessonPlacement[] = [];
        let ok = true;
        for (let k = 0; k < size; k++) {
          const curP = (startP + k) as PeriodIndex;
          const err = checkHardPlacement(
            project,
            idx,
            [...placements, ...tempAdded],
            task.assignment,
            d as DayIndex,
            curP,
            new Set(),
            undefined,
            relaxed ? { ignoreSubjectSpacing: true, ignoreTeacherDays: true, ignoreSubjectGroup: true } : {},
          );
          if (err) {
            ok = false;
            break;
          }
          tempAdded.push({
            id: task.instanceIds[k],
            assignmentId: task.assignment.id,
            day: d as DayIndex,
            period: curP,
            locked: false,
            roomId: task.assignment.roomId,
          });
        }
        if (ok) {
          const scVal = scoreCandidateSlot(idx, placements, task.assignment, d as DayIndex, startP);
          candidates.push({ day: d as DayIndex, startP, score: scVal });
        }
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  return task.instanceIds.map((instId, k) => ({
    id: instId,
    assignmentId: task.assignment.id,
    day: best.day,
    period: (best.startP + k) as PeriodIndex,
    locked: false,
    roomId: task.assignment.roomId,
  }));
}

/**
 * Ejection-chain repair: attempts to place a single unplaced lesson by relocating
 * 1 or 2 blocking unlocked lessons to other valid slots.
 */
function tryEjectionInsert(
  project: ProjectData,
  idx: IndexedProject,
  placements: LessonPlacement[],
  assignment: TeachingAssignment,
  instanceId: string,
  relaxed = false,
): LessonPlacement[] | null {
  const relaxFlags = relaxed
    ? { ignoreSubjectSpacing: true, ignoreTeacherDays: true, ignoreSubjectGroup: true }
    : {};

  // Try every slot allowed by class/teacher/subject/room breaks
  const allSlots: { day: DayIndex; period: PeriodIndex }[] = [];
  for (let d = 0; d < 6; d++) {
    for (let p = 0; p < 10; p++) {
      const slot = makeSlotKey(d, p);
      let possible = true;
      const isMorn = p < 5;
      for (const cid of assignment.classIds) {
        const cls = idx.classMap.get(cid);
        if (!cls) possible = false;
        else if (cls.session === 'morning' && !isMorn) possible = false;
        else if (cls.session === 'afternoon' && isMorn) possible = false;
        else if (idx.classBreakSets.get(cid)?.has(slot)) possible = false;
        else if (idx.classExceptionSlots.get(cid)?.has(slot)) possible = false;
      }
      if (!possible) continue;
      for (const tid of assignment.teacherIds) {
        if (idx.teacherBreakSets.get(tid)?.has(slot) || idx.teacherExceptionSlots.get(tid)?.has(slot)) {
          possible = false;
          break;
        }
      }
      if (!possible) continue;
      if (idx.subjectBreakSets.get(assignment.subjectId)?.has(slot)) continue;
      const sc = project.constraints.subjectConstraints[assignment.subjectId];
      if (sc?.allowedSession === 'morning' && !isMorn) continue;
      if (sc?.allowedSession === 'afternoon' && isMorn) continue;

      allSlots.push({ day: d as DayIndex, period: p as PeriodIndex });
    }
  }

  for (const { day, period } of shuffle(allSlots)) {
    // Identify direct blocking placements at (day, period)
    const blockers = placements.filter((pl) => {
      if (pl.day !== day || pl.period !== period) return false;
      const oa = idx.assignmentMap.get(pl.assignmentId);
      if (!oa) return false;
      const classOverlap = assignment.classIds.some((c) => oa.classIds.includes(c));
      const teacherOverlap = assignment.teacherIds.some((t) => oa.teacherIds.includes(t));
      const roomOverlap = Boolean(assignment.roomId && (pl.roomId ?? oa.roomId) === assignment.roomId);
      return classOverlap || teacherOverlap || roomOverlap;
    });

    if (blockers.length === 0 || blockers.length > 2) continue;
    if (blockers.some((b) => b.locked)) continue;

    const ignoreIds = new Set(blockers.map((b) => b.id));
    // Check if placing our assignment here is valid once blockers are removed
    const canPlaceTarget =
      checkHardPlacement(project, idx, placements, assignment, day, period, ignoreIds, undefined, relaxFlags) === null;
    if (!canPlaceTarget) continue;

    const working = placements.filter((p) => !ignoreIds.has(p.id));
    const inserted: LessonPlacement = {
      id: instanceId,
      assignmentId: assignment.id,
      day,
      period,
      locked: false,
      roomId: assignment.roomId,
    };
    working.push(inserted);

    // Relocate each blocker to a valid free slot (or 1-step swap within blocker's class)
    let allRelocated = true;
    for (const blocker of blockers) {
      const ba = idx.assignmentMap.get(blocker.assignmentId)!;
      const validForBlocker = getValidSlotsForAssignment(project, idx, working, ba, relaxed);
      if (validForBlocker.length > 0) {
        validForBlocker.sort(
          (a, b) =>
            scoreCandidateSlot(idx, working, ba, b.day, b.period) -
            scoreCandidateSlot(idx, working, ba, a.day, a.period),
        );
        const dest = validForBlocker[0];
        working.push({ ...blocker, day: dest.day, period: dest.period });
      } else {
        // Try swapping blocker with another unlocked placement in blocker's class
        let swapped = false;
        const sameClassOthers = shuffle(
          working.filter((w) => {
            if (w.locked || w.id === inserted.id) return false;
            const wa = idx.assignmentMap.get(w.assignmentId);
            return wa && wa.classIds.length === 1 && ba.classIds.length === 1 && wa.classIds[0] === ba.classIds[0];
          }),
        );
        for (const other of sameClassOthers) {
          const oa = idx.assignmentMap.get(other.assignmentId)!;
          const withoutOther = working.filter((w) => w.id !== other.id);
          if (
            checkHardPlacement(project, idx, withoutOther, ba, other.day, other.period, new Set(), undefined, relaxFlags) ===
            null
          ) {
            const withBlocker = [...withoutOther, { ...blocker, day: other.day, period: other.period }];
            const slotsForOther = getValidSlotsForAssignment(project, idx, withBlocker, oa, relaxed);
            if (slotsForOther.length > 0) {
              const dest2 = slotsForOther[0];
              working.length = 0;
              working.push(...withBlocker, { ...other, day: dest2.day, period: dest2.period });
              swapped = true;
              break;
            }
          }
        }
        if (!swapped) {
          allRelocated = false;
          break;
        }
      }
    }

    if (allRelocated) {
      return working;
    }
  }

  return null;
}

function buildTasksForProject(project: ProjectData, existingLocked: LessonPlacement[]): LessonTask[] {
  const lockedCountByAssignment = new Map<string, number>();
  const existingIds = new Set(existingLocked.map((p) => p.id));

  for (const pl of existingLocked) {
    lockedCountByAssignment.set(pl.assignmentId, (lockedCountByAssignment.get(pl.assignmentId) ?? 0) + 1);
  }

  // Compute teacher total loads for priority
  const teacherLoad = new Map<string, number>();
  for (const a of project.assignments) {
    for (const tid of a.teacherIds) {
      teacherLoad.set(tid, (teacherLoad.get(tid) ?? 0) + a.periodsPerWeek);
    }
  }

  const tasks: LessonTask[] = [];
  for (const a of project.assignments) {
    if (a.periodsPerWeek <= 0) continue;
    const already = lockedCountByAssignment.get(a.id) ?? 0;
    let remaining = Math.max(0, a.periodsPerWeek - already);
    if (remaining === 0) continue;

    // Allocate unique instance IDs not colliding with existing locked ones
    const ids: string[] = [];
    let seq = 1;
    while (ids.length < remaining) {
      const candidate = `${a.id}#${seq++}`;
      if (!existingIds.has(candidate)) {
        ids.push(candidate);
        existingIds.add(candidate);
      }
    }

    const sc = project.constraints.subjectConstraints[a.subjectId];
    const maxTeacherLoad = Math.max(0, ...a.teacherIds.map((t) => teacherLoad.get(t) ?? 0));
    const basePriority =
      (a.isComposite ? 100 : 0) +
      (a.roomId ? 40 : 0) +
      (sc?.maxConcurrentClasses ? 35 : 0) +
      (sc?.allowedSession && sc.allowedSession !== 'both' ? 20 : 0) +
      (sc?.minDaysBetween ? 18 : 0) +
      maxTeacherLoad;

    // Create consecutive blocks if configured
    let ptr = 0;
    if (sc?.consecutiveSize && sc.consecutiveSize >= 2 && sc.minConsecutiveSessions) {
      for (let b = 0; b < sc.minConsecutiveSessions; b++) {
        if (remaining - ptr >= sc.consecutiveSize) {
          tasks.push({
            assignment: a,
            blockSize: sc.consecutiveSize,
            instanceIds: ids.slice(ptr, ptr + sc.consecutiveSize),
            priority: basePriority + 80,
          });
          ptr += sc.consecutiveSize;
        }
      }
    }

    // Remaining single-period tasks
    for (let i = ptr; i < ids.length; i++) {
      tasks.push({
        assignment: a,
        blockSize: 1,
        instanceIds: [ids[i]],
        priority: basePriority,
      });
    }
  }

  return tasks;
}

/**
 * Automated Timetable Scheduling Engine (Soạn thảo TKB tự động)
 * Runs multi-attempt MRV + Consecutive Block + Ejection Chain solver and picks the best outcome.
 */
export function autoSchedule(
  project: ProjectData,
  options: { keepExistingUnlocked?: boolean; maxAttempts?: number } = {},
): { placements: LessonPlacement[]; placedPercent: number; qualityScore: number } {
  const idx = buildIndex(project);
  const basePlacements = options.keepExistingUnlocked
    ? [...project.placements]
    : project.placements.filter((p) => p.locked);

  const attempts = options.maxAttempts ?? 4;
  let bestPlacements: LessonPlacement[] = basePlacements;
  let bestPlacedCount = -1;
  let bestQuality = -1;

  for (let attempt = 0; attempt < attempts; attempt++) {
    let working = [...basePlacements];
    const tasks = buildTasksForProject(project, working);
    // Sort by priority desc + slight shuffle within same tier
    tasks.sort((a, b) => b.priority - a.priority + (Math.random() - 0.5) * 12);

    const failedSingles: { assignment: TeachingAssignment; instanceId: string }[] = [];

    for (const task of tasks) {
      if (task.blockSize > 1) {
        const blockPlaced = tryPlaceConsecutiveBlock(project, idx, working, task, false);
        if (blockPlaced) {
          working.push(...blockPlaced);
        } else {
          // Fallback: split block into individual lessons to try placing
          task.instanceIds.forEach((id) => failedSingles.push({ assignment: task.assignment, instanceId: id }));
        }
      } else {
        const slots = getValidSlotsForAssignment(project, idx, working, task.assignment, false);
        if (slots.length > 0) {
          slots.sort(
            (a, b) =>
              scoreCandidateSlot(idx, working, task.assignment, b.day, b.period) -
              scoreCandidateSlot(idx, working, task.assignment, a.day, a.period),
          );
          const pick = slots[0];
          working.push({
            id: task.instanceIds[0],
            assignmentId: task.assignment.id,
            day: pick.day,
            period: pick.period,
            locked: false,
            roomId: task.assignment.roomId,
          });
        } else {
          failedSingles.push({ assignment: task.assignment, instanceId: task.instanceIds[0] });
        }
      }
    }

    // Pass 2: Ejection-chain repair (strict constraints)
    const stillFailed: { assignment: TeachingAssignment; instanceId: string }[] = [];
    for (const item of failedSingles) {
      const repaired = tryEjectionInsert(project, idx, working, item.assignment, item.instanceId, false);
      if (repaired) {
        working = repaired;
      } else {
        stillFailed.push(item);
      }
    }

    // Pass 3: Soft-relaxed placement & ejection for any stubborn lessons
    for (const item of stillFailed) {
      const relaxedSlots = getValidSlotsForAssignment(project, idx, working, item.assignment, true);
      if (relaxedSlots.length > 0) {
        const pick = relaxedSlots[0];
        working.push({
          id: item.instanceId,
          assignmentId: item.assignment.id,
          day: pick.day,
          period: pick.period,
          locked: false,
          roomId: item.assignment.roomId,
        });
      } else {
        const repaired = tryEjectionInsert(project, idx, working, item.assignment, item.instanceId, true);
        if (repaired) working = repaired;
      }
    }

    const q = evaluateQuality(project, working);
    if (q.placedLessons > bestPlacedCount || (q.placedLessons === bestPlacedCount && q.qualityScore > bestQuality)) {
      bestPlacements = working;
      bestPlacedCount = q.placedLessons;
      bestQuality = q.qualityScore;
    }

    if (q.unplacedLessons === 0 && q.qualityScore >= 92) break;
  }

  const finalMetrics = evaluateQuality(project, bestPlacements);
  return {
    placements: bestPlacements,
    placedPercent: finalMetrics.placedPercent,
    qualityScore: finalMetrics.qualityScore,
  };
}

/**
 * Fast teacher-local objective cost for a single teacher (for O(1) swap evaluation!).
 */
function computeTeacherPenalty(
  idx: IndexedProject,
  placements: LessonPlacement[],
  teacherId: string,
  opts: OptimizeOptions,
): number {
  const sessMap = new Map<number, number[]>();
  let p1 = 0;
  let p5 = 0;

  for (const pl of placements) {
    const a = idx.assignmentMap.get(pl.assignmentId);
    if (!a || !a.teacherIds.includes(teacherId)) continue;
    const sessKey = pl.day * 2 + (pl.period < 5 ? 0 : 1);
    const localP = pl.period < 5 ? pl.period : pl.period - 5;
    if (!sessMap.has(sessKey)) sessMap.set(sessKey, []);
    sessMap.get(sessKey)!.push(localP);
    if (localP === 0) p1++;
    if (localP === 4) p5++;
  }

  let pen = 0;
  for (const raw of sessMap.values()) {
    const ps = raw.sort((a, b) => a - b);
    const len = ps.length;
    if (len === 1 && opts.step1SpreadSingle) pen += 34;
    if (len === 2 && opts.step2CompactTwo) pen += 7;
    if (opts.step3CompactThree) pen += 3;
    const gaps = ps[len - 1] - ps[0] + 1 - len;
    if (gaps >= 2 && opts.step4RemoveTwoGaps) pen += 55 * gaps;
    if (gaps > 0 && opts.step5RemoveOneGapAndP15) pen += 28 * gaps;
  }
  if (opts.step5RemoveOneGapAndP15) {
    pen += Math.max(0, p1 - 3) * 6 + Math.max(0, p5 - 3) * 6;
  }
  return pen;
}

/**
 * 5-Step Sequential Auto-Optimization Engine (Tối ưu TKB tự động)
 * Fast targeted hill-climbing that evaluates affected teachers in microseconds,
 * running thousands of safe same-class swaps (preserving class compactness & consecutive blocks).
 */
export function autoOptimize(
  project: ProjectData,
  opts: OptimizeOptions,
  iterations = 1800,
): { placements: LessonPlacement[]; beforeScore: number; afterScore: number; improvedMoves: number } {
  const idx = buildIndex(project);
  const beforeScore = evaluateQuality(project, project.placements).qualityScore;
  let working = project.placements.map((p) => ({ ...p }));
  let improvedMoves = 0;

  // Identify placements that belong to consecutive-required subjects so we don't break valid double periods
  const consecutiveSubjects = new Set(
    Object.entries(project.constraints.subjectConstraints)
      .filter(([, sc]) => sc.consecutiveSize && sc.consecutiveSize >= 2 && sc.minConsecutiveSessions)
      .map(([sid]) => sid),
  );

  // Build per-class indices of unlocked single-class placements
  const classBuckets = new Map<string, number[]>();
  working.forEach((pl, index) => {
    if (pl.locked) return;
    const a = idx.assignmentMap.get(pl.assignmentId);
    if (!a || a.classIds.length !== 1) return;
    if (consecutiveSubjects.has(a.subjectId)) return; // Protect consecutive blocks
    const cid = a.classIds[0];
    if (!classBuckets.has(cid)) classBuckets.set(cid, []);
    classBuckets.get(cid)!.push(index);
  });

  const activeClassIds = Array.from(classBuckets.keys()).filter((cid) => (classBuckets.get(cid)?.length ?? 0) >= 2);
  if (activeClassIds.length === 0) {
    return { placements: working, beforeScore, afterScore: beforeScore, improvedMoves: 0 };
  }

  const totalIters = Math.max(iterations, 1600);

  for (let iter = 0; iter < totalIters; iter++) {
    const cid = activeClassIds[Math.floor(Math.random() * activeClassIds.length)];
    const bucket = classBuckets.get(cid)!;
    const idx1 = bucket[Math.floor(Math.random() * bucket.length)];
    let idx2 = bucket[Math.floor(Math.random() * bucket.length)];
    if (idx1 === idx2) continue;

    const p1 = working[idx1];
    const p2 = working[idx2];
    if (p1.assignmentId === p2.assignmentId) continue;

    // Keep morning swaps in morning and afternoon swaps in afternoon for 2-session classes
    if (isSlotMorning(p1.period) !== isSlotMorning(p2.period)) {
      const a1Check = idx.assignmentMap.get(p1.assignmentId)!;
      const a2Check = idx.assignmentMap.get(p2.assignmentId)!;
      const sc1 = project.constraints.subjectConstraints[a1Check.subjectId];
      const sc2 = project.constraints.subjectConstraints[a2Check.subjectId];
      if (sc1?.allowedSession && sc1.allowedSession !== 'both') continue;
      if (sc2?.allowedSession && sc2.allowedSession !== 'both') continue;
    }

    const a1 = idx.assignmentMap.get(p1.assignmentId)!;
    const a2 = idx.assignmentMap.get(p2.assignmentId)!;

    // Evaluate teacher penalty BEFORE swap
    const affectedTeachers = Array.from(new Set([...a1.teacherIds, ...a2.teacherIds]));
    let oldCost = 0;
    for (const tid of affectedTeachers) {
      oldCost += computeTeacherPenalty(idx, working, tid, opts);
    }

    // Check hard validity of swapping p1 and p2
    const ignore = new Set([p1.id, p2.id]);
    if (checkHardPlacement(project, idx, working, a1, p2.day, p2.period, ignore, p1.roomId) !== null) continue;

    // Temporarily swap in-place
    const origD1 = p1.day;
    const origP1 = p1.period;
    const origD2 = p2.day;
    const origP2 = p2.period;

    working[idx1] = { ...p1, day: origD2, period: origP2 };
    if (
      checkHardPlacement(project, idx, working, a2, origD1, origP1, new Set([p2.id]), p2.roomId) !== null
    ) {
      working[idx1] = p1;
      continue;
    }
    working[idx2] = { ...p2, day: origD1, period: origP1 };

    let newCost = 0;
    for (const tid of affectedTeachers) {
      newCost += computeTeacherPenalty(idx, working, tid, opts);
    }

    if (newCost < oldCost) {
      improvedMoves++;
    } else if (newCost === oldCost && Math.random() < 0.08) {
      // Allow occasional neutral plateau move to escape local optima
    } else {
      // Revert
      working[idx1] = p1;
      working[idx2] = p2;
    }
  }

  const afterScore = evaluateQuality(project, working).qualityScore;
  return { placements: working, beforeScore, afterScore, improvedMoves };
}

/**
 * Targeted Auto-Refinement (Tinh chỉnh TKB tự động — SmartScheduler 6.0/7.0+)
 */
export function autoRefine(
  project: ProjectData,
  mode: RefineMode,
): { placements: LessonPlacement[]; summary: string } {
  const before = evaluateQuality(project, project.placements);

  if (mode === 'unplaced') {
    const res = autoSchedule(project, { keepExistingUnlocked: true, maxAttempts: 4 });
    const after = evaluateQuality(project, res.placements);
    return {
      placements: res.placements,
      summary: `Đã xếp bổ sung từ ${before.placedLessons}/${before.totalRequiredLessons} lên ${after.placedLessons}/${after.totalRequiredLessons} tiết (${after.placedPercent}%).`,
    };
  }

  if (mode === 'consecutive') {
    // Re-try pairing consecutive subjects within each class that misses them
    const idx = buildIndex(project);
    let working = project.placements.map((p) => ({ ...p }));
    let fixedCount = 0;

    for (const cls of project.classes) {
      const missing = before.classScores[cls.id]?.missingConsecutiveSubjects ?? [];
      if (missing.length === 0) continue;

      for (const [subjId, sc] of Object.entries(project.constraints.subjectConstraints)) {
        if (!sc.consecutiveSize || sc.consecutiveSize !== 2 || !sc.minConsecutiveSessions) continue;
        const subjPlacements = working.filter((pl) => {
          if (pl.locked) return false;
          const a = idx.assignmentMap.get(pl.assignmentId);
          return a && a.classIds.includes(cls.id) && a.subjectId === subjId;
        });
        if (subjPlacements.length < 2) continue;

        // Try pairing subjPlacements[0] next to subjPlacements[1]
        const anchor = subjPlacements[0];
        const mover = subjPlacements[1];
        const base = anchor.period < 5 ? 0 : 5;
        const localP = anchor.period - base;
        const neighborLocals = [localP - 1, localP + 1].filter((np) => np >= 0 && np < 5);

        for (const np of neighborLocals) {
          if (base === 0 && sc.avoidBreakMorning23 && ((localP === 1 && np === 2) || (localP === 2 && np === 1))) {
            continue;
          }
          if (base === 5 && sc.avoidBreakAfternoon34 && ((localP === 2 && np === 3) || (localP === 3 && np === 2))) {
            continue;
          }
          const targetP = (base + np) as PeriodIndex;
          const occupant = working.find((pl) => {
            const a = idx.assignmentMap.get(pl.assignmentId);
            return a && a.classIds.includes(cls.id) && pl.day === anchor.day && pl.period === targetP;
          });
          if (occupant && occupant.locked) continue;

          const aMover = idx.assignmentMap.get(mover.assignmentId)!;
          if (!occupant) {
            if (checkHardPlacement(project, idx, working, aMover, anchor.day, targetP, new Set([mover.id])) === null) {
              working = working.map((pl) =>
                pl.id === mover.id ? { ...pl, day: anchor.day, period: targetP } : pl,
              );
              fixedCount++;
              break;
            }
          } else {
            const aOcc = idx.assignmentMap.get(occupant.assignmentId)!;
            const ign = new Set([mover.id, occupant.id]);
            if (checkHardPlacement(project, idx, working, aMover, anchor.day, targetP, ign) === null) {
              const temp = working.map((pl) =>
                pl.id === mover.id ? { ...pl, day: anchor.day, period: targetP } : pl,
              );
              if (checkHardPlacement(project, idx, temp, aOcc, mover.day, mover.period, new Set([occupant.id])) === null) {
                working = temp.map((pl) =>
                  pl.id === occupant.id ? { ...pl, day: mover.day, period: mover.period } : pl,
                );
                fixedCount++;
                break;
              }
            }
          }
        }
      }
    }
    return {
      placements: working,
      summary:
        fixedCount > 0
          ? `Đã ghép thành công ${fixedCount} cặp tiết xếp liền cho các lớp còn thiếu.`
          : 'Không tìm thấy cặp hoán đổi trực tiếp mới để ghép thêm tiết liền; thử chạy Xếp tự động lại.',
    };
  }

  const opts: OptimizeOptions = {
    step1SpreadSingle: mode === 'all_gaps',
    step2CompactTwo: false,
    step3CompactThree: false,
    step4RemoveTwoGaps: mode === 'two_gaps' || mode === 'all_gaps',
    step5RemoveOneGapAndP15: mode === 'all_gaps' || mode === 'p1_p5',
  };
  const opt = autoOptimize(project, opts, 500);
  const after = evaluateQuality(project, opt.placements);
  return {
    placements: opt.placements,
    summary: `Tinh chỉnh xong (${opt.improvedMoves} bước hoán đổi): Điểm chất lượng ${before.qualityScore} → ${after.qualityScore}, tiết trống GV ${before.teacherTotalGaps} → ${after.teacherTotalGaps}.`,
  };
}

/**
 * Cascade Drag-and-Drop & Safe Swap finder (SmartScheduler signature feature!)
 * Given dragging `placementId` onto `(targetDay, targetPeriod)`:
 *  - Returns direct move if free & valid
 *  - Returns 2-way swap if occupied in same class & valid
 *  - Returns 2-step cascade chain if a blocking lesson can be cleanly relocated!
 */
export function findCascadeMoves(
  project: ProjectData,
  placementId: string,
  targetDay: DayIndex,
  targetPeriod: PeriodIndex,
): MoveSuggestion | null {
  const idx = buildIndex(project);
  const source = project.placements.find((p) => p.id === placementId);
  if (!source || source.locked) return null;
  if (source.day === targetDay && source.period === targetPeriod) return null;

  const aSource = idx.assignmentMap.get(source.assignmentId);
  if (!aSource) return null;

  const baseScore = evaluateQuality(project).qualityScore;

  // 1. Direct move (empty target)
  const directErr = checkHardPlacement(
    project,
    idx,
    project.placements,
    aSource,
    targetDay,
    targetPeriod,
    new Set([source.id]),
    source.roomId,
  );
  if (!directErr) {
    const next = project.placements.map((p) =>
      p.id === source.id ? { ...p, day: targetDay, period: targetPeriod } : p,
    );
    const delta = evaluateQuality(project, next).qualityScore - baseScore;
    const subj = idx.subjectMap.get(aSource.subjectId)?.code ?? aSource.subjectId;
    return {
      targetDay,
      targetPeriod,
      type: 'direct',
      moves: [
        {
          placementId: source.id,
          assignmentId: source.assignmentId,
          fromDay: source.day,
          fromPeriod: source.period,
          toDay: targetDay,
          toPeriod: targetPeriod,
          description: `Chuyển ${subj} sang T${targetDay + 2} Tiết ${(targetPeriod % 5) + 1} (${targetPeriod < 5 ? 'Sáng' : 'Chiều'})`,
        },
      ],
      scoreDelta: delta,
      quality: delta >= 0 ? 'good' : 'neutral',
      summary: 'Chuyển trực tiếp (0 xung đột)',
    };
  }

  // 2. Identify blockers at target slot
  const blockers = project.placements.filter((pl) => {
    if (pl.id === source.id) return false;
    if (pl.day !== targetDay || pl.period !== targetPeriod) return false;
    const oa = idx.assignmentMap.get(pl.assignmentId);
    if (!oa) return false;
    return (
      aSource.classIds.some((c) => oa.classIds.includes(c)) ||
      aSource.teacherIds.some((t) => oa.teacherIds.includes(t)) ||
      Boolean((source.roomId ?? aSource.roomId) && (pl.roomId ?? oa.roomId) === (source.roomId ?? aSource.roomId))
    );
  });

  if (blockers.length === 1 && !blockers[0].locked) {
    const blocker = blockers[0];
    const aBlocker = idx.assignmentMap.get(blocker.assignmentId)!;
    const ign = new Set([source.id, blocker.id]);

    // 2a. Try 2-way Swap (source -> target, blocker -> source's old slot)
    if (checkHardPlacement(project, idx, project.placements, aSource, targetDay, targetPeriod, ign, source.roomId) === null) {
      const afterSource = project.placements.map((p) =>
        p.id === source.id ? { ...p, day: targetDay, period: targetPeriod } : p,
      );
      if (
        checkHardPlacement(project, idx, afterSource, aBlocker, source.day, source.period, new Set([blocker.id]), blocker.roomId) ===
        null
      ) {
        const finalPlacements = afterSource.map((p) =>
          p.id === blocker.id ? { ...p, day: source.day, period: source.period } : p,
        );
        const delta = evaluateQuality(project, finalPlacements).qualityScore - baseScore;
        const s1 = idx.subjectMap.get(aSource.subjectId)?.code ?? '';
        const s2 = idx.subjectMap.get(aBlocker.subjectId)?.code ?? '';
        const c2 = aBlocker.classIds.map((c) => idx.classMap.get(c)?.name).join('+');
        return {
          targetDay,
          targetPeriod,
          type: 'swap',
          moves: [
            {
              placementId: source.id,
              assignmentId: source.assignmentId,
              fromDay: source.day,
              fromPeriod: source.period,
              toDay: targetDay,
              toPeriod: targetPeriod,
              description: `Chuyển ${s1} → T${targetDay + 2} Tiết ${(targetPeriod % 5) + 1}`,
            },
            {
              placementId: blocker.id,
              assignmentId: blocker.assignmentId,
              fromDay: blocker.day,
              fromPeriod: blocker.period,
              toDay: source.day,
              toPeriod: source.period,
              description: `Hoán đổi ${s2} (${c2}) → T${source.day + 2} Tiết ${(source.period % 5) + 1}`,
            },
          ],
          scoreDelta: delta,
          quality: delta > 0 ? 'good' : delta === 0 ? 'neutral' : 'caution',
          summary: `Hoán đổi trực tiếp với ${s2} (${c2})`,
        };
      }

      // 2b. Try Cascade relocation: move blocker to another free slot!
      const withoutBlocker = afterSource.filter((p) => p.id !== blocker.id);
      const altSlots = getValidSlotsForAssignment(project, idx, withoutBlocker, aBlocker, false);
      if (altSlots.length > 0) {
        const dest = altSlots[0];
        const finalPlacements = [...withoutBlocker, { ...blocker, day: dest.day, period: dest.period }];
        const delta = evaluateQuality(project, finalPlacements).qualityScore - baseScore;
        const s1 = idx.subjectMap.get(aSource.subjectId)?.code ?? '';
        const s2 = idx.subjectMap.get(aBlocker.subjectId)?.code ?? '';
        const c2 = aBlocker.classIds.map((c) => idx.classMap.get(c)?.name).join('+');
        return {
          targetDay,
          targetPeriod,
          type: 'cascade',
          moves: [
            {
              placementId: source.id,
              assignmentId: source.assignmentId,
              fromDay: source.day,
              fromPeriod: source.period,
              toDay: targetDay,
              toPeriod: targetPeriod,
              description: `Chuyển ${s1} → T${targetDay + 2} Tiết ${(targetPeriod % 5) + 1}`,
            },
            {
              placementId: blocker.id,
              assignmentId: blocker.assignmentId,
              fromDay: blocker.day,
              fromPeriod: blocker.period,
              toDay: dest.day,
              toPeriod: dest.period,
              description: `Dịch chuyển dây chuyền ${s2} (${c2}) → T${dest.day + 2} Tiết ${(dest.period % 5) + 1}`,
            },
          ],
          scoreDelta: delta,
          quality: delta >= 0 ? 'good' : 'caution',
          summary: `Dịch chuyển dây chuyền (2 bước)`,
        };
      }
    }
  }

  return null;
}

/**
 * Generates Ctrl+T (Move) & Ctrl+H (Safe Swap) heatmap suggestions across the grid!
 */
export function getMoveSuggestions(
  project: ProjectData,
  placementId: string,
  mode: 'all' | 'swap_only' = 'all',
): Map<SlotKey, MoveSuggestion> {
  const results = new Map<SlotKey, MoveSuggestion>();
  const source = project.placements.find((p) => p.id === placementId);
  if (!source || source.locked) return results;

  for (let d = 0; d < 6; d++) {
    for (let p = 0; p < 10; p++) {
      const sug = findCascadeMoves(project, placementId, d as DayIndex, p as PeriodIndex);
      if (!sug) continue;
      if (mode === 'swap_only' && sug.type === 'direct') continue;
      results.set(makeSlotKey(d, p), sug);
    }
  }
  return results;
}

/**
 * Suggests available rooms at a placement's time slot (Ctrl+P).
 */
export function suggestRoomsForPlacement(
  project: ProjectData,
  placementId: string,
): { room: Room; available: boolean; reason?: string }[] {
  const idx = buildIndex(project);
  const pl = project.placements.find((p) => p.id === placementId);
  if (!pl) return [];
  const a = idx.assignmentMap.get(pl.assignmentId);
  if (!a) return [];

  return project.rooms.map((room) => {
    const err = checkHardPlacement(project, idx, project.placements, a, pl.day, pl.period, new Set([pl.id]), room.id);
    return {
      room,
      available: err === null,
      reason: err ?? undefined,
    };
  });
}

/**
 * Batch Helper: Pre-place & lock a subject at a specific (day, period) for all matching classes (e.g. SHL at T7-T5).
 */
export function prePlaceSubject(
  project: ProjectData,
  subjectId: string,
  day: DayIndex,
  period: PeriodIndex,
  lock = true,
): { placements: LessonPlacement[]; count: number } {
  const idx = buildIndex(project);
  const working = [...project.placements];
  let count = 0;

  for (const a of project.assignments) {
    if (a.subjectId !== subjectId || a.periodsPerWeek <= 0) continue;
    const alreadyCount = working.filter((p) => p.assignmentId === a.id).length;
    if (alreadyCount >= a.periodsPerWeek) continue;

    const err = checkHardPlacement(project, idx, working, a, day, period);
    if (!err) {
      working.push({
        id: `${a.id}#pre_${Date.now()}_${count}`,
        assignmentId: a.id,
        day,
        period,
        locked: lock,
        roomId: a.roomId,
      });
      count++;
    }
  }

  return { placements: working, count };
}

/**
 * Batch Helper: Pre-place 1 homeroom teacher lesson at a specific (day, period) (Xếp tiết dạy của GVCN).
 */
export function prePlaceHomeroomLessons(
  project: ProjectData,
  day: DayIndex,
  period: PeriodIndex,
  lock = true,
): { placements: LessonPlacement[]; count: number } {
  const idx = buildIndex(project);
  const working = [...project.placements];
  let count = 0;

  for (const cls of project.classes) {
    if (!cls.homeroomTeacherId) continue;
    // Find a main subject assignment taught by homeroom teacher to this class (excluding SHL)
    const a = project.assignments.find(
      (x) =>
        x.classIds.includes(cls.id) &&
        x.teacherIds.includes(cls.homeroomTeacherId!) &&
        x.subjectId !== 'shl' &&
        x.periodsPerWeek > 0,
    );
    if (!a) continue;
    const alreadyCount = working.filter((p) => p.assignmentId === a.id).length;
    if (alreadyCount >= a.periodsPerWeek) continue;

    const err = checkHardPlacement(project, idx, working, a, day, period);
    if (!err) {
      working.push({
        id: `${a.id}#gvcn_${Date.now()}_${count}`,
        assignmentId: a.id,
        day,
        period,
        locked: lock,
        roomId: a.roomId,
      });
      count++;
    }
  }

  return { placements: working, count };
}

/**
 * Applies a 1-click Diagnostic fix directly to project data.
 */
export function applyDiagnosticFix(project: ProjectData, fix: NonNullable<DiagnosticIssue['fixAction']>): ProjectData {
  const next: ProjectData = structuredClone(project);
  switch (fix.type) {
    case 'relax_teacher_days': {
      if (next.constraints.teacherConstraints[fix.targetId]) {
        delete next.constraints.teacherConstraints[fix.targetId].maxDaysPerWeek;
      }
      break;
    }
    case 'relax_teacher_single_session': {
      if (next.constraints.teacherConstraints[fix.targetId]) {
        next.constraints.teacherConstraints[fix.targetId].singleSessionPerDay = false;
      }
      break;
    }
    case 'relax_subject_spacing': {
      if (next.constraints.subjectConstraints[fix.targetId]) {
        next.constraints.subjectConstraints[fix.targetId].minDaysBetween = 0;
      }
      break;
    }
    case 'relax_subject_consecutive': {
      if (next.constraints.subjectConstraints[fix.targetId]) {
        delete next.constraints.subjectConstraints[fix.targetId].consecutiveSize;
        delete next.constraints.subjectConstraints[fix.targetId].minConsecutiveSessions;
      }
      break;
    }
    case 'clear_teacher_breaks': {
      next.constraints.teacherBreaks[fix.targetId] = [];
      break;
    }
    case 'auto_fill_class_breaks': {
      const cls = next.classes.find((c) => c.id === fix.targetId);
      if (cls) {
        const idx = buildIndex(next);
        const req = next.assignments
          .filter((a) => a.classIds.includes(cls.id))
          .reduce((s, a) => s + a.periodsPerWeek, 0);
        const excCount = idx.classExceptionSlots.get(cls.id)?.size ?? 0;
        const breaks = new Set(next.constraints.classBreaks[cls.id] ?? []);
        const total = cls.session === 'both' ? 60 : 30;
        const activeBreaksCount = Array.from(breaks).filter((slot) => {
          const p = Number(slot.split('-')[1]);
          if (cls.session === 'morning') return p < 5;
          if (cls.session === 'afternoon') return p >= 5;
          return true;
        }).length;
        let toAdd = total - req - excCount - activeBreaksCount;
        const startP = cls.session === 'afternoon' ? 9 : 4;
        const minP = cls.session === 'afternoon' ? 5 : 0;
        for (let p = startP; p >= minP && toAdd > 0; p--) {
          for (let d = 5; d >= 0 && toAdd > 0; d--) {
            const sk = makeSlotKey(d, p);
            if (!breaks.has(sk) && !idx.classExceptionSlots.get(cls.id)?.has(sk)) {
              breaks.add(sk);
              toAdd--;
            }
          }
        }
        next.constraints.classBreaks[cls.id] = Array.from(breaks);
      }
      break;
    }
  }
  return next;
}
