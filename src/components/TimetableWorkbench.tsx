import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  Building2,
  Check,
  CheckCircle2,
  Eraser,
  Grid,
  History,
  LayoutPanelTop,
  Lock,
  LockOpen,
  Move,
  Pin,
  Search,
  Sparkles,
  Trash2,
  Wand2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  DAYS,
  type DayIndex,
  type LessonPlacement,
  type MoveSuggestion,
  PERIODS,
  type PeriodIndex,
  type ProjectData,
  type QualityMetrics,
  type SlotKey,
  makeSlotKey,
} from '../types/schedule';
import { buildIndex, checkHardPlacement, evaluateQuality } from '../engine/validator';
import {
  type OptimizeOptions,
  type RefineMode,
  autoOptimize,
  autoRefine,
  findCascadeMoves,
  getMoveSuggestions,
  prePlaceHomeroomLessons,
  prePlaceSubject,
  suggestRoomsForPlacement,
} from '../engine/solver';

export type EntityTab = 'class' | 'teacher' | 'room';

interface TimetableWorkbenchProps {
  project: ProjectData;
  metrics: QualityMetrics;
  activeEntityType: EntityTab;
  activeEntityId: string;
  onSelectEntity: (type: EntityTab, id: string) => void;
  onChangeProject: (updater: (prev: ProjectData) => ProjectData, toastMsg?: string) => void;
  onRunAutoSchedule: () => void;
  onToast: (msg: string) => void;
}

export const TimetableWorkbench: React.FC<TimetableWorkbenchProps> = ({
  project,
  metrics,
  activeEntityType,
  activeEntityId,
  onSelectEntity,
  onChangeProject,
  onRunAutoSchedule,
  onToast,
}) => {
  const [viewMode, setViewMode] = useState<'individual' | 'whole'>('individual');
  const [entitySearch, setEntitySearch] = useState('');
  const [entityFilter, setEntityFilter] = useState<string>('all');
  const [showAfternoon, setShowAfternoon] = useState<'auto' | 'both' | 'morning' | 'afternoon'>('auto');
  const [wholeMode, setWholeMode] = useState<EntityTab>('class');
  const [wholeZoom, setWholeZoom] = useState<number>(100);
  const [wholeHighlight, setWholeHighlight] = useState<string>('');

  // Selection, Drag & Smart Suggestions
  const [selectedPlacementId, setSelectedPlacementId] = useState<string | null>(null);
  const [selectedUnplacedAssignmentId, setSelectedUnplacedAssignmentId] = useState<string>('');
  const [suggestionMode, setSuggestionMode] = useState<'none' | 'move' | 'swap'>('none');
  const [dragPlacementId, setDragPlacementId] = useState<string | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<SlotKey | null>(null);
  const [pendingCascade, setPendingCascade] = useState<MoveSuggestion | null>(null);

  // Synced 3 Sub-panels (Lớp / GV / Phòng)
  const [subClassId, setSubClassId] = useState<string>(project.classes[0]?.id ?? '');
  const [subTeacherId, setSubTeacherId] = useState<string>(project.teachers[0]?.id ?? '');
  const [subRoomId, setSubRoomId] = useState<string>(project.rooms[0]?.id ?? '');

  // Modals
  const [optModalOpen, setOptModalOpen] = useState(false);
  const [optOptions, setOptOptions] = useState<OptimizeOptions>({
    step1SpreadSingle: true,
    step2CompactTwo: true,
    step3CompactThree: false,
    step4RemoveTwoGaps: true,
    step5RemoveOneGapAndP15: true,
  });
  const [refineModalOpen, setRefineModalOpen] = useState(false);
  const [toolsModalOpen, setToolsModalOpen] = useState(false);
  const [snapshotModalOpen, setSnapshotModalOpen] = useState(false);
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [snapshotName, setSnapshotName] = useState('');

  // Quick Pre-place controls
  const [preSubjectId, setPreSubjectId] = useState(
    project.subjects.find((s) => s.code.toLowerCase() === 'shl')?.id ?? project.subjects[0]?.id ?? '',
  );
  const [preDay, setPreDay] = useState<DayIndex>(5);
  const [prePeriod, setPrePeriod] = useState<PeriodIndex>(4);

  const idx = useMemo(() => buildIndex(project), [project]);

  // Ensure active entity ID stays valid when switching presets
  const resolvedEntityId = useMemo(() => {
    if (activeEntityType === 'class') {
      return project.classes.some((c) => c.id === activeEntityId) ? activeEntityId : project.classes[0]?.id ?? '';
    }
    if (activeEntityType === 'teacher') {
      return project.teachers.some((t) => t.id === activeEntityId) ? activeEntityId : project.teachers[0]?.id ?? '';
    }
    return project.rooms.some((r) => r.id === activeEntityId) ? activeEntityId : project.rooms[0]?.id ?? '';
  }, [activeEntityType, activeEntityId, project]);

  // Sync sub-panels when selecting a placement
  const syncSubPanelsFromPlacement = (pl: LessonPlacement | null) => {
    if (!pl) return;
    const a = idx.assignmentMap.get(pl.assignmentId);
    if (!a) return;
    if (a.classIds[0]) setSubClassId(a.classIds[0]);
    if (a.teacherIds[0]) setSubTeacherId(a.teacherIds[0]);
    const r = pl.roomId ?? a.roomId;
    if (r) setSubRoomId(r);
  };

  // Keyboard shortcuts: Ctrl+T (Move), Ctrl+H (Swap), Ctrl+P (Room), Escape (Clear)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedPlacementId(null);
        setSuggestionMode('none');
        setSelectedUnplacedAssignmentId('');
        setPendingCascade(null);
      }
      if (!selectedPlacementId) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 't') {
        e.preventDefault();
        setSuggestionMode((m) => (m === 'move' ? 'none' : 'move'));
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setSuggestionMode((m) => (m === 'swap' ? 'none' : 'swap'));
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setRoomModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedPlacementId]);

  // Compute smart move/swap suggestions for selected placement
  const activeSuggestions = useMemo<Map<SlotKey, MoveSuggestion>>(() => {
    if (!selectedPlacementId || suggestionMode === 'none') return new Map();
    return getMoveSuggestions(project, selectedPlacementId, suggestionMode === 'swap' ? 'swap_only' : 'all');
  }, [project, selectedPlacementId, suggestionMode]);

  // Unplaced assignments for current entity
  const unplacedForEntity = useMemo(() => {
    const placedCounts = new Map<string, number>();
    for (const pl of project.placements) {
      placedCounts.set(pl.assignmentId, (placedCounts.get(pl.assignmentId) ?? 0) + 1);
    }
    return project.assignments
      .filter((a) => {
        if (a.periodsPerWeek <= (placedCounts.get(a.id) ?? 0)) return false;
        if (activeEntityType === 'class') return a.classIds.includes(resolvedEntityId);
        if (activeEntityType === 'teacher') return a.teacherIds.includes(resolvedEntityId);
        return a.roomId === resolvedEntityId;
      })
      .map((a) => ({
        assignment: a,
        remaining: a.periodsPerWeek - (placedCounts.get(a.id) ?? 0),
      }));
  }, [project, activeEntityType, resolvedEntityId]);

  // Filtered entity list on left sidebar
  const sidebarEntities = useMemo(() => {
    const q = entitySearch.toLowerCase().trim();
    if (activeEntityType === 'class') {
      return project.classes
        .filter((c) => {
          if (q && !c.name.toLowerCase().includes(q)) return false;
          const cs = metrics.classScores[c.id];
          if (entityFilter === 'unplaced') return cs && cs.placed < cs.required;
          if (entityFilter === 'gaps') return cs && cs.gaps > 0;
          if (entityFilter === 'missing_consec') return cs && cs.missingConsecutiveSubjects.length > 0;
          if (entityFilter === 'both') return c.session === 'both';
          return true;
        })
        .map((c) => {
          const cs = metrics.classScores[c.id];
          return {
            id: c.id,
            title: `Lớp ${c.name}`,
            sub: c.session === 'both' ? '2 buổi' : c.session === 'morning' ? 'Sáng' : 'Chiều',
            badge: cs ? `${cs.placed}/${cs.required}` : '0/0',
            badgeTone: cs && cs.placed < cs.required ? 'warning' : cs && cs.gaps > 0 ? 'danger' : 'success',
          };
        });
    }
    if (activeEntityType === 'teacher') {
      return project.teachers
        .filter((t) => {
          if (q && !t.code.toLowerCase().includes(q) && !t.name.toLowerCase().includes(q) && !t.department.toLowerCase().includes(q))
            return false;
          const ts = metrics.teacherScores[t.id];
          if (entityFilter === 'bad') return ts?.isBad;
          if (entityFilter === 'unplaced') return (ts?.unplaced ?? 0) > 0;
          if (entityFilter === 'gaps') return (ts?.gaps ?? 0) > 0;
          return true;
        })
        .map((t) => {
          const ts = metrics.teacherScores[t.id];
          return {
            id: t.id,
            title: `${t.code} — ${t.name}`,
            sub: `${t.department}${ts ? ` • ${ts.daysCount} ngày` : ''}`,
            badge: ts ? (ts.gaps > 0 ? `${ts.gaps} trống` : `${ts.score}đ`) : '—',
            badgeTone: ts?.isBad ? 'danger' : ts && ts.gaps > 0 ? 'warning' : 'success',
          };
        });
    }
    return project.rooms
      .filter((r) => !q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q))
      .map((r) => {
        const used = project.placements.filter((pl) => {
          const a = idx.assignmentMap.get(pl.assignmentId);
          return (pl.roomId ?? a?.roomId) === r.id;
        }).length;
        return {
          id: r.id,
          title: r.code,
          sub: `${r.name} (max ${r.capacityClasses})`,
          badge: `${used}t`,
          badgeTone: 'accent',
        };
      });
  }, [activeEntityType, entitySearch, entityFilter, project, metrics, idx]);

  const applyCascadeMove = (sug: MoveSuggestion) => {
    onChangeProject((prev) => {
      const moveMap = new Map(sug.moves.map((m) => [m.placementId, m]));
      return {
        ...prev,
        placements: prev.placements.map((pl) => {
          const mv = moveMap.get(pl.id);
          return mv ? { ...pl, day: mv.toDay, period: mv.toPeriod } : pl;
        }),
      };
    }, `${sug.summary} (${sug.scoreDelta >= 0 ? `+${sug.scoreDelta}` : sug.scoreDelta}đ chất lượng)`);
    setPendingCascade(null);
    setSelectedPlacementId(null);
    setSuggestionMode('none');
  };

  const handleDropOrMoveToSlot = (placementId: string, day: DayIndex, period: PeriodIndex) => {
    const sug = findCascadeMoves(project, placementId, day, period);
    if (!sug) {
      onToast('Không thể chuyển tiết vào ô này do xung đột lịch hoặc vi phạm ràng buộc cứng.');
      return;
    }
    if (sug.type === 'direct') {
      applyCascadeMove(sug);
    } else {
      // Show smart cascade confirmation popover for swaps & 2-step chains!
      setPendingCascade(sug);
    }
  };

  const handlePlaceUnplacedAtSlot = (day: DayIndex, period: PeriodIndex) => {
    if (!selectedUnplacedAssignmentId) return;
    const a = idx.assignmentMap.get(selectedUnplacedAssignmentId);
    if (!a) return;
    const err = checkHardPlacement(project, idx, project.placements, a, day, period);
    if (err) {
      onToast(`Không thể xếp vào ô này: ${err}`);
      return;
    }
    onChangeProject((prev) => {
      const nextPl: LessonPlacement = {
        id: `${a.id}#man_${Date.now()}`,
        assignmentId: a.id,
        day,
        period,
        locked: false,
        roomId: a.roomId,
      };
      return { ...prev, placements: [...prev.placements, nextPl] };
    }, `Đã xếp thủ công môn ${idx.subjectMap.get(a.subjectId)?.code} vào T${day + 2} Tiết ${(period % 5) + 1}.`);
  };

  const toggleLockPlacement = (placementId: string) => {
    onChangeProject((prev) => ({
      ...prev,
      placements: prev.placements.map((p) => (p.id === placementId ? { ...p, locked: !p.locked } : p)),
    }));
  };

  const removePlacementToPool = (placementId: string) => {
    onChangeProject(
      (prev) => ({
        ...prev,
        placements: prev.placements.filter((p) => p.id !== placementId),
      }),
      'Đã đưa tiết học về danh sách chưa xếp.',
    );
    if (selectedPlacementId === placementId) {
      setSelectedPlacementId(null);
      setSuggestionMode('none');
    }
  };

  // Render a single timetable grid (used for BOTH Main Grid and 3 Synchronized Sub-grids!)
  const renderGrid = (
    type: EntityTab,
    entityId: string,
    compact: boolean,
    isMain: boolean,
  ) => {
    const getPlacementsAt = (day: DayIndex, period: PeriodIndex) =>
      project.placements.filter((pl) => {
        if (pl.day !== day || pl.period !== period) return false;
        const a = idx.assignmentMap.get(pl.assignmentId);
        if (!a) return false;
        if (type === 'class') return a.classIds.includes(entityId);
        if (type === 'teacher') return a.teacherIds.includes(entityId);
        return (pl.roomId ?? a.roomId) === entityId;
      });

    const hasAfternoonData =
      showAfternoon === 'both' ||
      showAfternoon === 'afternoon' ||
      (showAfternoon === 'auto' &&
        (type === 'class'
          ? idx.classMap.get(entityId)?.session !== 'morning'
          : project.placements.some((pl) => {
              const a = idx.assignmentMap.get(pl.assignmentId);
              if (pl.period < 5 || !a) return false;
              return type === 'teacher' ? a.teacherIds.includes(entityId) : (pl.roomId ?? a.roomId) === entityId;
            })));

    const activePeriods = PERIODS.filter((p) => {
      if (showAfternoon === 'morning') return p.session === 'morning';
      if (showAfternoon === 'afternoon') return p.session === 'afternoon';
      return hasAfternoonData ? true : p.session === 'morning';
    });

    // Detect teacher/class gap slots visually!
    const gapSlots = new Set<SlotKey>();
    if (type === 'teacher' || type === 'class') {
      for (let d = 0; d < 6; d++) {
        for (const base of [0, 5]) {
          const occupied: number[] = [];
          for (let o = 0; o < 5; o++) {
            const p = (base + o) as PeriodIndex;
            const slot = makeSlotKey(d, p);
            const hasPl = getPlacementsAt(d as DayIndex, p).length > 0;
            const hasExc =
              type === 'class'
                ? idx.classExceptionSlots.get(entityId)?.get(slot)?.countsAsPeriod
                : idx.teacherExceptionSlots.get(entityId)?.get(slot)?.countsAsPeriod;
            if (hasPl || hasExc) occupied.push(o);
          }
          if (occupied.length >= 2) {
            const minO = Math.min(...occupied);
            const maxO = Math.max(...occupied);
            for (let o = minO + 1; o < maxO; o++) {
              if (!occupied.includes(o)) gapSlots.add(makeSlotKey(d, base + o));
            }
          }
        }
      }
    }

    return (
      <div className="tt-grid-wrap">
        <table className={`tt-table ${compact ? 'compact' : ''}`}>
          <thead>
            <tr>
              <th style={{ width: compact ? 38 : 54 }}>Tiết</th>
              {DAYS.map((d) => (
                <th key={d.index}>{compact ? d.short : d.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {activePeriods.map((p) => (
              <React.Fragment key={p.index}>
                {p.index === 5 && (
                  <tr className="tt-session-divider">
                    <td colSpan={7}>BUỔI CHIỀU</td>
                  </tr>
                )}
                <tr>
                  <td className="tt-period-cell">
                    {p.session === 'morning' ? 'S' : 'C'}
                    {p.display}
                  </td>
                  {DAYS.map((d) => {
                    const slot = makeSlotKey(d.index, p.index);
                    const pls = getPlacementsAt(d.index, p.index);
                    const pl = pls[0];
                    const isBreak =
                      type === 'class'
                        ? idx.classBreakSets.get(entityId)?.has(slot)
                        : type === 'teacher'
                          ? idx.teacherBreakSets.get(entityId)?.has(slot)
                          : idx.roomBreakSets.get(entityId)?.has(slot);
                    const exc =
                      type === 'class'
                        ? idx.classExceptionSlots.get(entityId)?.get(slot)
                        : type === 'teacher'
                          ? idx.teacherExceptionSlots.get(entityId)?.get(slot)
                          : idx.roomExceptionSlots.get(entityId)?.get(slot);

                    const sug = isMain ? activeSuggestions.get(slot) : undefined;
                    const isGap = gapSlots.has(slot) && !pl && !exc;
                    const isDragOver = isMain && dragOverSlot === slot;

                    let tdClass = '';
                    if (isDragOver) tdClass = 'slot-drag-over';
                    else if (sug) tdClass = sug.quality === 'good' ? 'slot-suggest-good' : 'slot-suggest-neutral';
                    else if (isGap) tdClass = 'slot-gap-warn';

                    return (
                      <td
                        key={slot}
                        className={tdClass}
                        onDragOver={(e) => {
                          if (!isMain) return;
                          e.preventDefault();
                          setDragOverSlot(slot);
                        }}
                        onDragLeave={() => {
                          if (dragOverSlot === slot) setDragOverSlot(null);
                        }}
                        onDrop={(e) => {
                          if (!isMain) return;
                          e.preventDefault();
                          setDragOverSlot(null);
                          const droppedId = e.dataTransfer.getData('text/plain') || dragPlacementId;
                          if (droppedId) handleDropOrMoveToSlot(droppedId, d.index, p.index);
                          setDragPlacementId(null);
                        }}
                        onClick={() => {
                          if (!isMain) return;
                          if (sug) {
                            if (sug.type === 'direct') applyCascadeMove(sug);
                            else setPendingCascade(sug);
                            return;
                          }
                          if (!pl && selectedUnplacedAssignmentId) {
                            handlePlaceUnplacedAtSlot(d.index, p.index);
                          }
                        }}
                      >
                        {sug && (
                          <span className="delta-tag">
                            {sug.scoreDelta >= 0 ? `+${sug.scoreDelta}` : sug.scoreDelta}
                          </span>
                        )}

                        {exc && exc.showOnTimetable ? (
                          <div className="cell-exc" title={exc.name}>
                            <span>{exc.code}</span>
                          </div>
                        ) : pl ? (
                          (() => {
                            const a = idx.assignmentMap.get(pl.assignmentId);
                            const subj = a ? idx.subjectMap.get(a.subjectId) : undefined;
                            const isSelected = selectedPlacementId === pl.id;
                            const titleText =
                              type === 'class'
                                ? subj?.code ?? a?.subjectId
                                : type === 'teacher'
                                  ? a?.classIds.map((cid) => idx.classMap.get(cid)?.name).join('+')
                                  : a?.classIds.map((cid) => idx.classMap.get(cid)?.name).join('+');
                            const subText =
                              type === 'class'
                                ? `${a?.teacherIds.map((tid) => idx.teacherMap.get(tid)?.code).join(', ')}${pl.roomId ?? a?.roomId ? ` • ${idx.roomMap.get(pl.roomId ?? a?.roomId ?? '')?.code}` : ''}`
                                : type === 'teacher'
                                  ? `${subj?.code ?? ''}${pl.roomId ?? a?.roomId ? ` • ${idx.roomMap.get(pl.roomId ?? a?.roomId ?? '')?.code}` : ''}`
                                  : `${subj?.code ?? ''} • ${a?.teacherIds.map((tid) => idx.teacherMap.get(tid)?.code).join(',')}`;

                            return (
                              <div
                                draggable={isMain && !pl.locked}
                                onDragStart={(e) => {
                                  if (!isMain || pl.locked) return;
                                  setDragPlacementId(pl.id);
                                  setSelectedPlacementId(pl.id);
                                  syncSubPanelsFromPlacement(pl);
                                  e.dataTransfer.setData('text/plain', pl.id);
                                }}
                                onMouseEnter={() => {
                                  if (isMain) syncSubPanelsFromPlacement(pl);
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (e.ctrlKey || e.metaKey) {
                                    toggleLockPlacement(pl.id);
                                    return;
                                  }
                                  if (isMain && sug) {
                                    setPendingCascade(sug);
                                    return;
                                  }
                                  setSelectedPlacementId(pl.id);
                                  syncSubPanelsFromPlacement(pl);
                                  if (isMain && suggestionMode === 'none') {
                                    // Ready for instant inspection or Ctrl+T/H
                                  }
                                }}
                                className={`lesson-chip ${pl.locked ? 'locked' : ''} ${isSelected ? 'selected' : ''}`}
                                style={{
                                  borderLeftColor: pl.locked ? 'var(--locked-fg)' : subj?.color ?? 'var(--accent)',
                                }}
                                title={`${subj?.name ?? ''} | ${a?.classIds.map((c) => idx.classMap.get(c)?.name).join('+')} | ${a?.teacherIds.map((t) => idx.teacherMap.get(t)?.name).join(', ')} (Ctrl+Click để khóa/mở khóa)`}
                              >
                                <div className="lesson-title">
                                  <span>{titleText}</span>
                                  {pl.locked && <Lock size={11} />}
                                </div>
                                <div className="lesson-meta">{subText}</div>
                              </div>
                            );
                          })()
                        ) : isBreak ? (
                          <div className="cell-break">Nghỉ</div>
                        ) : isGap && !compact ? (
                          <div style={{ fontSize: 10, color: 'var(--warning)', textAlign: 'center', paddingTop: 14 }}>
                            Trống
                          </div>
                        ) : null}
                      </td>
                    );
                  })}
                </tr>
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const selectedPlacement = selectedPlacementId
    ? project.placements.find((p) => p.id === selectedPlacementId) ?? null
    : null;

  const handleSaveSnapshot = () => {
    const name = snapshotName.trim() || `Phương án #${project.snapshots.length + 1}`;
    onChangeProject((prev) => {
      const m = evaluateQuality(prev);
      const snap = {
        id: `snap_${Date.now()}`,
        name,
        createdAt: new Date().toLocaleString('vi-VN'),
        placements: structuredClone(prev.placements),
        constraints: structuredClone(prev.constraints),
        metrics: {
          placedPercent: m.placedPercent,
          qualityScore: m.qualityScore,
          teacherGaps: m.teacherTotalGaps,
          singlePeriodSessions: m.teacherSinglePeriodSessions,
        },
      };
      return { ...prev, snapshots: [snap, ...prev.snapshots].slice(0, 20) };
    }, `Đã lưu phương án "${name}".`);
    setSnapshotName('');
  };

  return (
    <div className="workbench">
      {/* WORKBENCH ACTION BAR */}
      <div className="wb-toolbar">
        <div className="wb-toolbar-group">
          <button id="btn-auto-schedule" type="button" className="btn btn-primary btn-sm" onClick={onRunAutoSchedule}>
            <Zap size={14} />
            <span>Xếp tự động</span>
          </button>
          <button
            id="btn-auto-optimize"
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => setOptModalOpen(true)}
            disabled={project.placements.length === 0}
          >
            <Sparkles size={14} />
            <span>Tối ưu 5 bước</span>
          </button>
          <button
            id="btn-auto-refine"
            type="button"
            className="btn btn-sm"
            onClick={() => setRefineModalOpen(true)}
            disabled={project.placements.length === 0}
          >
            <Wrench size={14} />
            <span>Tinh chỉnh</span>
          </button>

          <span className="wb-divider" />

          <button type="button" className="btn btn-sm" onClick={() => setToolsModalOpen(true)}>
            <Wand2 size={14} />
            <span>Công cụ nhanh</span>
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setSnapshotModalOpen(true)}>
            <History size={14} />
            <span>Phương án ({project.snapshots.length}/20)</span>
          </button>
        </div>

        <div className="wb-toolbar-group">
          <select
            className="select select-sm"
            value={showAfternoon}
            onChange={(e) => setShowAfternoon(e.target.value as typeof showAfternoon)}
            title="Chế độ hiển thị buổi học"
          >
            <option value="auto">Buổi: Tự động</option>
            <option value="both">Sáng & Chiều (10 tiết)</option>
            <option value="morning">Chỉ buổi sáng (5 tiết)</option>
            <option value="afternoon">Chỉ buổi chiều (5 tiết)</option>
          </select>

          <div className="step-nav" style={{ padding: 2 }}>
            <button
              id="btn-view-individual"
              type="button"
              className={`step-btn ${viewMode === 'individual' ? 'active' : ''}`}
              style={{ padding: '4px 9px' }}
              onClick={() => setViewMode('individual')}
            >
              <LayoutPanelTop size={13} />
              <span>4 Khung cá nhân</span>
            </button>
            <button
              id="btn-view-whole"
              type="button"
              className={`step-btn ${viewMode === 'whole' ? 'active' : ''}`}
              style={{ padding: '4px 9px' }}
              onClick={() => setViewMode('whole')}
            >
              <Grid size={13} />
              <span>Toàn trường</span>
            </button>
          </div>
        </div>
      </div>

      {/* INDIVIDUAL 4-PANEL VIEW */}
      {viewMode === 'individual' ? (
        <div className="wb-split">
          {/* LEFT ENTITY SIDEBAR */}
          <aside className="entity-sidebar">
            <div className="entity-tabs">
              <button
                type="button"
                className={`entity-tab ${activeEntityType === 'class' ? 'active' : ''}`}
                onClick={() => {
                  onSelectEntity('class', project.classes[0]?.id ?? '');
                  setEntityFilter('all');
                }}
              >
                Lớp ({project.classes.length})
              </button>
              <button
                type="button"
                className={`entity-tab ${activeEntityType === 'teacher' ? 'active' : ''}`}
                onClick={() => {
                  onSelectEntity('teacher', project.teachers[0]?.id ?? '');
                  setEntityFilter('all');
                }}
              >
                GV ({project.teachers.length})
              </button>
              <button
                type="button"
                className={`entity-tab ${activeEntityType === 'room' ? 'active' : ''}`}
                onClick={() => {
                  onSelectEntity('room', project.rooms[0]?.id ?? '');
                  setEntityFilter('all');
                }}
              >
                Phòng ({project.rooms.length})
              </button>
            </div>

            <div className="entity-search-box">
              <div style={{ position: 'relative' }}>
                <Search
                  size={13}
                  style={{ position: 'absolute', left: 8, top: 8, color: 'var(--text-muted)', pointerEvents: 'none' }}
                />
                <input
                  className="input input-sm"
                  style={{ width: '100%', paddingLeft: 26 }}
                  placeholder="Tìm kiếm..."
                  value={entitySearch}
                  onChange={(e) => setEntitySearch(e.target.value)}
                />
              </div>

              {activeEntityType === 'class' && (
                <select
                  className="select select-sm"
                  value={entityFilter}
                  onChange={(e) => setEntityFilter(e.target.value)}
                >
                  <option value="all">Lọc: Tất cả lớp</option>
                  <option value="unplaced">Chưa xếp xong</option>
                  <option value="gaps">Lớp có lủng tiết</option>
                  <option value="missing_consec">Chưa có tiết xếp liền</option>
                  <option value="both">Lớp học 2 buổi</option>
                </select>
              )}
              {activeEntityType === 'teacher' && (
                <select
                  className="select select-sm"
                  value={entityFilter}
                  onChange={(e) => setEntityFilter(e.target.value)}
                >
                  <option value="all">Lọc: Tất cả giáo viên</option>
                  <option value="bad">Giáo viên có TKB xấu</option>
                  <option value="gaps">Có tiết trống ở giữa</option>
                  <option value="unplaced">Chưa xếp xong</option>
                </select>
              )}
            </div>

            <div className="entity-list">
              {sidebarEntities.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`entity-item ${resolvedEntityId === item.id ? 'active' : ''}`}
                  onClick={() => {
                    onSelectEntity(activeEntityType, item.id);
                    setSelectedPlacementId(null);
                    setSuggestionMode('none');
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div className="entity-item-name">{item.title}</div>
                    <div className="entity-item-sub">{item.sub}</div>
                  </div>
                  <span className={`badge badge-${item.badgeTone}`}>{item.badge}</span>
                </button>
              ))}
            </div>
          </aside>

          {/* RIGHT WORKBENCH STAGE: MAIN GRID + 3 SYNCED SUB-GRIDS */}
          <div className="wb-stage">
            {/* MAIN TIMETABLE CARD */}
            <div className="tt-card">
              <div className="tt-card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 14.5 }}>
                    {activeEntityType === 'class'
                      ? `TKB Lớp ${idx.classMap.get(resolvedEntityId)?.name ?? ''}`
                      : activeEntityType === 'teacher'
                        ? `TKB Giáo viên: ${idx.teacherMap.get(resolvedEntityId)?.name ?? ''} (${idx.teacherMap.get(resolvedEntityId)?.code ?? ''})`
                        : `Lịch Phòng: ${idx.roomMap.get(resolvedEntityId)?.name ?? ''}`}
                  </strong>

                  {activeEntityType === 'teacher' && metrics.teacherScores[resolvedEntityId] && (
                    <span className="badge badge-accent">
                      {metrics.teacherScores[resolvedEntityId].daysCount} ngày •{' '}
                      {metrics.teacherScores[resolvedEntityId].gaps} tiết trống •{' '}
                      {metrics.teacherScores[resolvedEntityId].score}đ
                    </span>
                  )}

                  {unplacedForEntity.length > 0 && (
                    <select
                      className="select select-sm"
                      style={{ borderColor: 'var(--warning)', background: 'var(--warning-bg)', fontWeight: 600 }}
                      value={selectedUnplacedAssignmentId}
                      onChange={(e) => setSelectedUnplacedAssignmentId(e.target.value)}
                    >
                      <option value="">
                        Chưa xếp ({unplacedForEntity.reduce((s, x) => s + x.remaining, 0)} tiết) — Chọn để xếp tay...
                      </option>
                      {unplacedForEntity.map(({ assignment, remaining }) => {
                        const subj = idx.subjectMap.get(assignment.subjectId)?.code ?? '';
                        const cls = assignment.classIds.map((c) => idx.classMap.get(c)?.name).join('+');
                        const tch = assignment.teacherIds.map((t) => idx.teacherMap.get(t)?.code).join(',');
                        return (
                          <option key={assignment.id} value={assignment.id}>
                            {subj} ({cls} — {tch}) • còn {remaining}t
                          </option>
                        );
                      })}
                    </select>
                  )}
                </div>

                {/* Selected Lesson Quick Action Bar (Ctrl+T / Ctrl+H / Ctrl+P / Lock / Remove) */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                  {selectedPlacement ? (
                    <>
                      <button
                        type="button"
                        className={`btn btn-sm ${suggestionMode === 'move' ? 'btn-primary' : 'btn-soft'}`}
                        onClick={() => setSuggestionMode((m) => (m === 'move' ? 'none' : 'move'))}
                        title="Gợi ý di chuyển 1 ô (Ctrl+T)"
                      >
                        <Move size={13} />
                        <span>Gợi ý chuyển (Ctrl+T)</span>
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${suggestionMode === 'swap' ? 'btn-primary' : ''}`}
                        onClick={() => setSuggestionMode((m) => (m === 'swap' ? 'none' : 'swap'))}
                        title="Gợi ý hoán đổi an toàn (Ctrl+H)"
                      >
                        <ArrowLeftRight size={13} />
                        <span>Hoán đổi (Ctrl+H)</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setRoomModalOpen(true)}
                        title="Gợi ý xếp phòng trống (Ctrl+P)"
                      >
                        <Building2 size={13} />
                        <span>Phòng (Ctrl+P)</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => toggleLockPlacement(selectedPlacement.id)}
                        title="Cố định / Bỏ cố định ô (Ctrl+Click)"
                      >
                        {selectedPlacement.locked ? <LockOpen size={13} /> : <Lock size={13} />}
                        <span>{selectedPlacement.locked ? 'Mở khóa' : 'Cố định'}</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => removePlacementToPool(selectedPlacement.id)}
                        title="Gỡ tiết khỏi lưới về danh sách chưa xếp"
                      >
                        <Trash2 size={13} />
                      </button>
                    </>
                  ) : (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Kéo-thả ô để dịch chuyển dây chuyền • Chọn ô để xem gợi ý <strong>Ctrl+T / Ctrl+H / Ctrl+P</strong> •{' '}
                      <strong>Ctrl+Click</strong> để cố định ô
                    </span>
                  )}
                </div>
              </div>

              {renderGrid(activeEntityType, resolvedEntityId, false, true)}
            </div>

            {/* 3 SYNCHRONIZED SUB-PANELS (SmartScheduler's signature 4-panel workspace!) */}
            <div className="sub-panels-grid">
              <div className="tt-card">
                <div className="tt-card-header" style={{ padding: '6px 10px' }}>
                  <span style={{ fontWeight: 700, fontSize: 12 }}>TKB Lớp học (Đồng bộ)</span>
                  <select
                    className="select select-sm"
                    value={subClassId}
                    onChange={(e) => setSubClassId(e.target.value)}
                  >
                    {project.classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        Lớp {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                {subClassId && renderGrid('class', subClassId, true, false)}
              </div>

              <div className="tt-card">
                <div className="tt-card-header" style={{ padding: '6px 10px' }}>
                  <span style={{ fontWeight: 700, fontSize: 12 }}>TKB Giáo viên (Đồng bộ)</span>
                  <select
                    className="select select-sm"
                    value={subTeacherId}
                    onChange={(e) => setSubTeacherId(e.target.value)}
                  >
                    {project.teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} — {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                {subTeacherId && renderGrid('teacher', subTeacherId, true, false)}
              </div>

              <div className="tt-card">
                <div className="tt-card-header" style={{ padding: '6px 10px' }}>
                  <span style={{ fontWeight: 700, fontSize: 12 }}>TKB Phòng học (Đồng bộ)</span>
                  <select
                    className="select select-sm"
                    value={subRoomId}
                    onChange={(e) => setSubRoomId(e.target.value)}
                  >
                    {project.rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code}
                      </option>
                    ))}
                  </select>
                </div>
                {subRoomId ? (
                  renderGrid('room', subRoomId, true, false)
                ) : (
                  <div className="empty-state" style={{ padding: 20, fontSize: 12 }}>
                    Chưa có phòng học bộ môn.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* WHOLE-SCHOOL MATRIX VIEW (Giao diện TKB Toàn trường) */
        <div className="wb-stage">
          <div className="tt-card" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div className="tt-card-header">
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <strong>Thời Khóa Biểu Toàn Trường</strong>
                <div className="step-nav" style={{ padding: 2 }}>
                  <button
                    type="button"
                    className={`step-btn ${wholeMode === 'class' ? 'active' : ''}`}
                    style={{ padding: '4px 9px' }}
                    onClick={() => setWholeMode('class')}
                  >
                    Theo Lớp ({project.classes.length})
                  </button>
                  <button
                    type="button"
                    className={`step-btn ${wholeMode === 'teacher' ? 'active' : ''}`}
                    style={{ padding: '4px 9px' }}
                    onClick={() => setWholeMode('teacher')}
                  >
                    Theo Giáo viên ({project.teachers.length})
                  </button>
                  <button
                    type="button"
                    className={`step-btn ${wholeMode === 'room' ? 'active' : ''}`}
                    style={{ padding: '4px 9px' }}
                    onClick={() => setWholeMode('room')}
                  >
                    Theo Phòng ({project.rooms.length})
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  className="input input-sm"
                  style={{ width: 215 }}
                  placeholder="Tô sáng (VD: Toán, T.Hùng)..."
                  value={wholeHighlight}
                  onChange={(e) => setWholeHighlight(e.target.value)}
                />
                <select
                  className="select select-sm"
                  value={wholeZoom}
                  onChange={(e) => setWholeZoom(Number(e.target.value))}
                >
                  <option value={80}>Thu phóng 80%</option>
                  <option value={95}>Thu phóng 95%</option>
                  <option value={100}>Thu phóng 100%</option>
                  <option value={115}>Thu phóng 115%</option>
                </select>
              </div>
            </div>

            <div style={{ overflow: 'auto', flex: 1 }}>
              {(() => {
                const cols =
                  wholeMode === 'class'
                    ? project.classes.map((c) => ({ id: c.id, label: c.name }))
                    : wholeMode === 'teacher'
                      ? project.teachers.map((t) => ({ id: t.id, label: t.code }))
                      : project.rooms.map((r) => ({ id: r.id, label: r.code }));
                const hasAfternoon =
                  showAfternoon === 'both' ||
                  showAfternoon === 'afternoon' ||
                  (showAfternoon === 'auto' && project.placements.some((p) => p.period >= 5));
                const activePeriods = PERIODS.filter((p) => {
                  if (showAfternoon === 'morning') return p.session === 'morning';
                  if (showAfternoon === 'afternoon') return p.session === 'afternoon';
                  return hasAfternoon ? true : p.session === 'morning';
                });
                const hl = wholeHighlight.trim().toLowerCase();

                return (
                  <table className="matrix-table" style={{ fontSize: `${(11.5 * wholeZoom) / 100}px` }}>
                    <thead>
                      <tr>
                        <th className="sticky-col-1">Thứ</th>
                        <th className="sticky-col-2">Tiết</th>
                        {cols.map((col) => (
                          <th key={col.id}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ fontWeight: 700, padding: '2px 4px' }}
                              onClick={() => {
                                onSelectEntity(wholeMode, col.id);
                                setViewMode('individual');
                              }}
                              title="Nhấn để mở TKB 4 khung chi tiết"
                            >
                              {col.label}
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {DAYS.map((d) =>
                        activePeriods.map((p, pIdx) => (
                          <tr key={`${d.index}-${p.index}`}>
                            {pIdx === 0 && (
                              <td rowSpan={activePeriods.length} className="sticky-col-1">
                                {d.short}
                              </td>
                            )}
                            <td className="sticky-col-2">
                              {p.session === 'morning' ? 'S' : 'C'}
                              {p.display}
                            </td>
                            {cols.map((col) => {
                              const slot = makeSlotKey(d.index, p.index);
                              const exc =
                                wholeMode === 'class' ? idx.classExceptionSlots.get(col.id)?.get(slot) : undefined;
                              if (exc && exc.showOnTimetable) {
                                return (
                                  <td key={col.id} style={{ background: 'var(--exc-bg)', color: 'var(--exc-fg)', fontWeight: 700 }}>
                                    {exc.code}
                                  </td>
                                );
                              }
                              const pl = project.placements.find((x) => {
                                const a = idx.assignmentMap.get(x.assignmentId);
                                if (x.day !== d.index || x.period !== p.index || !a) return false;
                                if (wholeMode === 'class') return a.classIds.includes(col.id);
                                if (wholeMode === 'teacher') return a.teacherIds.includes(col.id);
                                return (x.roomId ?? a.roomId) === col.id;
                              });
                              if (!pl) return <td key={col.id} />;
                              const a = idx.assignmentMap.get(pl.assignmentId)!;
                              const subj = idx.subjectMap.get(a.subjectId);
                              const line1 =
                                wholeMode === 'class'
                                  ? subj?.code ?? a.subjectId
                                  : a.classIds.map((c) => idx.classMap.get(c)?.name).join('+');
                              const line2 =
                                wholeMode === 'class'
                                  ? a.teacherIds.map((t) => idx.teacherMap.get(t)?.code).join(',')
                                  : subj?.code ?? '';
                              const isHit =
                                Boolean(hl) &&
                                (`${line1} ${line2}`.toLowerCase().includes(hl) ||
                                  (subj?.name ?? '').toLowerCase().includes(hl));

                              return (
                                <td
                                  key={col.id}
                                  className={isHit ? 'matrix-cell-highlight' : ''}
                                  style={{
                                    cursor: 'pointer',
                                    borderLeft: `3px solid ${pl.locked ? 'var(--locked-fg)' : subj?.color ?? 'var(--accent)'}`,
                                  }}
                                  onClick={() => {
                                    onSelectEntity(wholeMode, col.id);
                                    setSelectedPlacementId(pl.id);
                                    syncSubPanelsFromPlacement(pl);
                                    setViewMode('individual');
                                  }}
                                >
                                  <div style={{ fontWeight: 700, color: pl.locked ? 'var(--locked-fg)' : 'inherit' }}>
                                    {line1}
                                  </div>
                                  <div style={{ fontSize: '0.88em', color: 'var(--text-secondary)' }}>{line2}</div>
                                </td>
                              );
                            })}
                          </tr>
                        )),
                      )}
                    </tbody>
                  </table>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: CASCADE DRAG & SWAP CONFIRMATION */}
      {pendingCascade && (
        <div className="modal-backdrop" onClick={() => setPendingCascade(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 className="modal-title">
                <ArrowLeftRight size={17} style={{ color: 'var(--accent)' }} />
                <span>Xác nhận Dịch chuyển Tự động ({pendingCascade.moves.length} bước)</span>
              </h3>
              <button type="button" className="btn btn-icon btn-ghost" onClick={() => setPendingCascade(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 600 }}>{pendingCascade.summary}</span>
                <span className={`badge ${pendingCascade.scoreDelta >= 0 ? 'badge-success' : 'badge-warning'}`}>
                  Ảnh hưởng chất lượng: {pendingCascade.scoreDelta >= 0 ? `+${pendingCascade.scoreDelta}` : pendingCascade.scoreDelta} điểm
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {pendingCascade.moves.map((mv, i) => (
                  <div
                    key={mv.placementId}
                    style={{
                      padding: '9px 12px',
                      borderRadius: 8,
                      background: 'var(--bg-subtle)',
                      border: '1px solid var(--border)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <span className="step-num">{i + 1}</span>
                    <span style={{ fontSize: 13 }}>{mv.description}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setPendingCascade(null)}>
                Hủy bỏ
              </button>
              <button type="button" className="btn btn-primary" onClick={() => applyCascadeMove(pendingCascade)}>
                <Check size={14} />
                <span>Chấp nhận dịch chuyển</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: 5-STEP AUTO-OPTIMIZE (Tối ưu TKB tự động) */}
      {optModalOpen && (
        <div className="modal-backdrop" onClick={() => setOptModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 className="modal-title">
                <Sparkles size={17} style={{ color: 'var(--accent)' }} />
                <span>Tối ưu TKB Tự động (5 bước chuẩn SmartScheduler)</span>
              </h3>
              <button type="button" className="btn btn-icon btn-ghost" onClick={() => setOptModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Hệ thống sẽ thực hiện hàng trăm phép hoán đổi an toàn trong từng lớp (không làm lủng tiết lớp học, giữ nguyên mọi tiết đã khóa) để làm đẹp TKB giáo viên:
              </p>
              {(
                [
                  ['step1SpreadSingle', 'Bước 1: Rải đều tiết/buổi — Xóa các buổi GV chỉ dạy 1 tiết'],
                  ['step2CompactTwo', 'Bước 2: Dồn buổi trong tuần — Hạn chế buổi dạy 2 tiết'],
                  ['step3CompactThree', 'Bước 3: Dồn buổi nâng cao — Hạn chế buổi dạy 3 tiết (tăng ngày nghỉ)'],
                  ['step4RemoveTwoGaps', 'Bước 4: Dồn tiết trong buổi — Xóa buổi có ≥ 2 tiết trống'],
                  ['step5RemoveOneGapAndP15', 'Bước 5: Xóa buổi có 1 tiết trống & cân bằng Tiết 1 / Tiết 5'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '9px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: 'var(--bg-subtle)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={optOptions[key]}
                    onChange={(e) => setOptOptions((o) => ({ ...o, [key]: e.target.checked }))}
                  />
                  <span style={{ fontWeight: 500 }}>{label}</span>
                </label>
              ))}
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setOptModalOpen(false)}>
                Đóng
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const res = autoOptimize(project, optOptions, 450);
                  onChangeProject(
                    (prev) => ({ ...prev, placements: res.placements }),
                    `Tối ưu hoàn tất (${res.improvedMoves} hoán đổi): Điểm chất lượng ${res.beforeScore} → ${res.afterScore}/100!`,
                  );
                  setOptModalOpen(false);
                }}
              >
                <Sparkles size={14} />
                <span>Chạy Tối ưu ngay</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: AUTO-REFINE (Tinh chỉnh TKB tự động) */}
      {refineModalOpen && (
        <div className="modal-backdrop" onClick={() => setRefineModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 className="modal-title">
                <Wrench size={17} style={{ color: 'var(--accent)' }} />
                <span>Tinh chỉnh TKB Tự động (5 nhóm chuyên sâu)</span>
              </h3>
              <button type="button" className="btn btn-icon btn-ghost" onClick={() => setRefineModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(
                [
                  {
                    mode: 'unplaced' as RefineMode,
                    title: 'Xếp bổ sung các tiết chưa xếp xong',
                    desc: `Hiện còn ${metrics.unplacedLessons} tiết chưa xếp. Chạy dây chuyền dịch chuyển để chèn đạt 100%.`,
                  },
                  {
                    mode: 'consecutive' as RefineMode,
                    title: 'Ghép tiết xếp liền (tiết đôi) cho các lớp còn thiếu',
                    desc: 'Tự động tìm cặp hoán đổi trong lớp để ghép 2 tiết liền (không vắt qua giờ ra chơi).',
                  },
                  {
                    mode: 'two_gaps' as RefineMode,
                    title: 'Xử lý triệt để các buổi GV có ≥ 2 tiết trống',
                    desc: `Hiện có ${metrics.teacherTwoGapSessions} buổi GV trống ≥ 2 tiết.`,
                  },
                  {
                    mode: 'all_gaps' as RefineMode,
                    title: 'San đều & giảm tổng số tiết trống toàn trường',
                    desc: `Tổng hiện tại: ${metrics.teacherTotalGaps} tiết trống giáo viên.`,
                  },
                  {
                    mode: 'p1_p5' as RefineMode,
                    title: 'Cân bằng Tiết 1 & Tiết 5 giữa các giáo viên',
                    desc: 'Hạn chế tình trạng một giáo viên bị dồn quá nhiều tiết đầu hoặc tiết cuối buổi.',
                  },
                ]
              ).map((item) => (
                <button
                  key={item.mode}
                  type="button"
                  className="entity-item"
                  style={{ border: '1px solid var(--border)', padding: '10px 12px', background: 'var(--bg-subtle)' }}
                  onClick={() => {
                    const res = autoRefine(project, item.mode);
                    onChangeProject((prev) => ({ ...prev, placements: res.placements }), res.summary);
                    setRefineModalOpen(false);
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{item.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{item.desc}</div>
                  </div>
                  <span className="btn btn-sm btn-soft">Chạy</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: BATCH TOOLS (Xếp môn học, Xếp GVCN, Cố định, Xóa lọc) */}
      {toolsModalOpen && (
        <div className="modal-backdrop" onClick={() => setToolsModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 className="modal-title">
                <Wand2 size={17} style={{ color: 'var(--accent)' }} />
                <span>Công cụ Hỗ trợ Soạn thảo Hàng loạt</span>
              </h3>
              <button type="button" className="btn btn-icon btn-ghost" onClick={() => setToolsModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="panel" style={{ padding: 12 }}>
                <div style={{ fontWeight: 700, marginBottom: 8 }}>1. Xếp trước & Cố định Môn học (VD: SHL Tiết 5 Thứ 7)</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <select className="select select-sm" value={preSubjectId} onChange={(e) => setPreSubjectId(e.target.value)}>
                    {project.subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} ({s.name})
                      </option>
                    ))}
                  </select>
                  <select className="select select-sm" value={preDay} onChange={(e) => setPreDay(Number(e.target.value) as DayIndex)}>
                    {DAYS.map((d) => (
                      <option key={d.index} value={d.index}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                  <select
                    className="select select-sm"
                    value={prePeriod}
                    onChange={(e) => setPrePeriod(Number(e.target.value) as PeriodIndex)}
                  >
                    {PERIODS.map((p) => (
                      <option key={p.index} value={p.index}>
                        {p.session === 'morning' ? 'Sáng' : 'Chiều'} Tiết {p.display}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      const res = prePlaceSubject(project, preSubjectId, preDay, prePeriod, true);
                      onChangeProject(
                        (prev) => ({ ...prev, placements: res.placements }),
                        `Đã xếp & cố định ${res.count} tiết môn ${idx.subjectMap.get(preSubjectId)?.code}.`,
                      );
                    }}
                  >
                    <Pin size={13} />
                    <span>Xếp & Cố định</span>
                  </button>
                </div>
              </div>

              <div className="panel" style={{ padding: 12 }}>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>2. Xếp tiết dạy của Giáo viên Chủ nhiệm (sát Chào cờ / SHL)</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() => {
                      const res = prePlaceHomeroomLessons(project, 0, 1, true);
                      onChangeProject(
                        (prev) => ({ ...prev, placements: res.placements }),
                        `Đã xếp & cố định ${res.count} tiết GVCN vào Thứ 2 Tiết 2 (sát Chào cờ).`,
                      );
                    }}
                  >
                    Xếp GVCN Thứ 2 Tiết 2 (sát Chào cờ)
                  </button>
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() => {
                      const res = prePlaceHomeroomLessons(project, 5, 3, true);
                      onChangeProject(
                        (prev) => ({ ...prev, placements: res.placements }),
                        `Đã xếp & cố định ${res.count} tiết GVCN vào Thứ 7 Tiết 4 (sát SHL).`,
                      );
                    }}
                  >
                    Xếp GVCN Thứ 7 Tiết 4 (sát SHL)
                  </button>
                </div>
              </div>

              <div className="panel" style={{ padding: 12 }}>
                <div style={{ fontWeight: 700, marginBottom: 8 }}>3. Cố định / Mở khóa / Xóa TKB nhanh</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      onChangeProject(
                        (prev) => ({ ...prev, placements: prev.placements.map((p) => ({ ...p, locked: true })) }),
                        'Đã cố định toàn bộ TKB hiện tại.',
                      )
                    }
                  >
                    <Lock size={13} />
                    <span>Cố định tất cả</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      onChangeProject(
                        (prev) => ({ ...prev, placements: prev.placements.map((p) => ({ ...p, locked: false })) }),
                        'Đã mở khóa toàn bộ TKB.',
                      )
                    }
                  >
                    <LockOpen size={13} />
                    <span>Mở khóa tất cả</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-warning"
                    onClick={() =>
                      onChangeProject(
                        (prev) => ({ ...prev, placements: prev.placements.filter((p) => p.locked) }),
                        'Đã xóa các tiết chưa cố định (giữ nguyên tiết đã khóa).',
                      )
                    }
                  >
                    <Eraser size={13} />
                    <span>Xóa tiết chưa khóa</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() =>
                      onChangeProject((prev) => ({ ...prev, placements: [] }), 'Đã xóa sạch toàn bộ thời khóa biểu.')
                    }
                  >
                    <Trash2 size={13} />
                    <span>Xóa toàn bộ TKB</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: 20 SNAPSHOT VERSIONS (Sao lưu & So sánh phương án TKB) */}
      {snapshotModalOpen && (
        <div className="modal-backdrop" onClick={() => setSnapshotModalOpen(false)}>
          <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 className="modal-title">
                <History size={17} style={{ color: 'var(--accent)' }} />
                <span>Sao lưu & So sánh 20 Phương án TKB</span>
              </h3>
              <button type="button" className="btn btn-icon btn-ghost" onClick={() => setSnapshotModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                <input
                  className="input"
                  style={{ flex: 1 }}
                  placeholder="Tên phương án mới (VD: Phương án 1 — Ưu tiên tổ Toán)..."
                  value={snapshotName}
                  onChange={(e) => setSnapshotName(e.target.value)}
                />
                <button type="button" className="btn btn-primary" onClick={handleSaveSnapshot}>
                  <Bookmark size={14} />
                  <span>Lưu phương án hiện tại</span>
                </button>
              </div>

              {project.snapshots.length === 0 ? (
                <div className="empty-state">
                  Chưa có phương án nào được lưu. Lưu tối đa 20 phương án (kèm cả ràng buộc) để dễ dàng so sánh và phục hồi!
                </div>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Tên phương án</th>
                      <th>Thời gian lưu</th>
                      <th>Tỷ lệ xếp</th>
                      <th>Điểm CL</th>
                      <th>Tiết trống GV</th>
                      <th>Buổi 1 tiết</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {project.snapshots.map((sn) => (
                      <tr key={sn.id}>
                        <td style={{ fontWeight: 700 }}>{sn.name}</td>
                        <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{sn.createdAt}</td>
                        <td>
                          <span className="badge badge-accent">{sn.metrics.placedPercent}%</span>
                        </td>
                        <td>
                          <strong style={{ fontFamily: 'var(--font-mono)' }}>{sn.metrics.qualityScore}đ</strong>
                        </td>
                        <td>{sn.metrics.teacherGaps}</td>
                        <td>{sn.metrics.singlePeriodSessions}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-sm btn-soft"
                              onClick={() => {
                                onChangeProject(
                                  (prev) => ({
                                    ...prev,
                                    placements: structuredClone(sn.placements),
                                    constraints: structuredClone(sn.constraints),
                                  }),
                                  `Đã phục hồi phương án "${sn.name}".`,
                                );
                                setSnapshotModalOpen(false);
                              }}
                            >
                              Phục hồi
                            </button>
                            <button
                              type="button"
                              className="btn btn-icon btn-ghost"
                              onClick={() =>
                                onChangeProject((prev) => ({
                                  ...prev,
                                  snapshots: prev.snapshots.filter((x) => x.id !== sn.id),
                                }))
                              }
                            >
                              <Trash2 size={14} style={{ color: 'var(--danger)' }} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: ROOM SUGGESTIONS (Ctrl+P) */}
      {roomModalOpen && selectedPlacement && (
        <div className="modal-backdrop" onClick={() => setRoomModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3 className="modal-title">
                <Building2 size={17} style={{ color: 'var(--accent)' }} />
                <span>Gợi ý Xếp Phòng học (Ctrl+P)</span>
              </h3>
              <button type="button" className="btn btn-icon btn-ghost" onClick={() => setRoomModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                className="entity-item"
                style={{ border: '1px solid var(--border)' }}
                onClick={() => {
                  onChangeProject(
                    (prev) => ({
                      ...prev,
                      placements: prev.placements.map((p) =>
                        p.id === selectedPlacement.id ? { ...p, roomId: undefined } : p,
                      ),
                    }),
                    'Đã chuyển về phòng học mặc định của lớp.',
                  );
                  setRoomModalOpen(false);
                }}
              >
                <span>Phòng học mặc định của lớp (không gán phòng bộ môn)</span>
                <span className="badge">Mặc định</span>
              </button>
              {suggestRoomsForPlacement(project, selectedPlacement.id).map(({ room, available, reason }) => (
                <button
                  key={room.id}
                  type="button"
                  disabled={!available}
                  className="entity-item"
                  style={{ border: '1px solid var(--border)', opacity: available ? 1 : 0.55 }}
                  onClick={() => {
                    onChangeProject(
                      (prev) => ({
                        ...prev,
                        placements: prev.placements.map((p) =>
                          p.id === selectedPlacement.id ? { ...p, roomId: room.id } : p,
                        ),
                      }),
                      `Đã gán phòng ${room.code} cho tiết học này.`,
                    );
                    setRoomModalOpen(false);
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      {room.code} — {room.name}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {available ? `Còn trống (sức chứa ${room.capacityClasses} lớp/tiết)` : reason}
                    </div>
                  </div>
                  {available ? (
                    <span className="badge badge-success">
                      <CheckCircle2 size={12} /> Trống
                    </span>
                  ) : (
                    <span className="badge badge-danger">Bận</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
