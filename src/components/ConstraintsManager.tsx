import React, { useState } from 'react';
import { BookOpen, CalendarOff, Layers, RotateCcw, Users, Wand2 } from 'lucide-react';
import {
  DAYS,
  PERIODS,
  type ProjectData,
  type SlotKey,
  type SubjectConstraint,
  type TeacherConstraint,
  makeSlotKey,
} from '../types/schedule';
import { buildIndex } from '../engine/validator';

type ConsTab = 'breaks' | 'teachers' | 'subjects' | 'groups';

interface ConstraintsManagerProps {
  project: ProjectData;
  onChangeProject: (updater: (prev: ProjectData) => ProjectData, toastMsg?: string) => void;
  onGoNext: () => void;
}

export const ConstraintsManager: React.FC<ConstraintsManagerProps> = ({
  project,
  onChangeProject,
  onGoNext,
}) => {
  const [tab, setTab] = useState<ConsTab>('breaks');
  const [breakEntityType, setBreakEntityType] = useState<'class' | 'teacher' | 'subject' | 'room'>('teacher');
  const [selectedBreakId, setSelectedBreakId] = useState<string>(project.teachers[0]?.id ?? '');

  const idx = buildIndex(project);

  const entityList =
    breakEntityType === 'class'
      ? project.classes.map((c) => ({ id: c.id, label: `Lớp ${c.name}` }))
      : breakEntityType === 'teacher'
        ? project.teachers.map((t) => ({ id: t.id, label: `${t.code} — ${t.name}` }))
        : breakEntityType === 'subject'
          ? project.subjects.map((s) => ({ id: s.id, label: `${s.code} (${s.name})` }))
          : project.rooms.map((r) => ({ id: r.id, label: `${r.code} (${r.name})` }));

  const activeBreakId = entityList.some((x) => x.id === selectedBreakId)
    ? selectedBreakId
    : entityList[0]?.id ?? '';

  const getBreakMapKey = () =>
    breakEntityType === 'class'
      ? 'classBreaks'
      : breakEntityType === 'teacher'
        ? 'teacherBreaks'
        : breakEntityType === 'subject'
          ? 'subjectBreaks'
          : 'roomBreaks';

  const currentBreaks = new Set<SlotKey>(
    (activeBreakId ? project.constraints[getBreakMapKey()][activeBreakId] : []) ?? [],
  );

  const toggleBreakSlot = (slot: SlotKey) => {
    if (!activeBreakId) return;
    const key = getBreakMapKey();
    onChangeProject((p) => {
      const set = new Set<SlotKey>(p.constraints[key][activeBreakId] ?? []);
      if (set.has(slot)) set.delete(slot);
      else set.add(slot);
      return {
        ...p,
        constraints: {
          ...p.constraints,
          [key]: { ...p.constraints[key], [activeBreakId]: Array.from(set) },
        },
      };
    });
  };

  const toggleDaySessionBreaks = (day: number, session: 'morning' | 'afternoon') => {
    if (!activeBreakId) return;
    const key = getBreakMapKey();
    const slots = [0, 1, 2, 3, 4].map((o) => makeSlotKey(day, session === 'morning' ? o : o + 5));
    onChangeProject((p) => {
      const set = new Set<SlotKey>(p.constraints[key][activeBreakId] ?? []);
      const allMarked = slots.every((s) => set.has(s));
      slots.forEach((s) => (allMarked ? set.delete(s) : set.add(s)));
      return {
        ...p,
        constraints: {
          ...p.constraints,
          [key]: { ...p.constraints[key], [activeBreakId]: Array.from(set) },
        },
      };
    });
  };

  const togglePeriodAcrossWeek = (period: number) => {
    if (!activeBreakId) return;
    const key = getBreakMapKey();
    const slots = DAYS.map((d) => makeSlotKey(d.index, period));
    onChangeProject((p) => {
      const set = new Set<SlotKey>(p.constraints[key][activeBreakId] ?? []);
      const allMarked = slots.every((s) => set.has(s));
      slots.forEach((s) => (allMarked ? set.delete(s) : set.add(s)));
      return {
        ...p,
        constraints: {
          ...p.constraints,
          [key]: { ...p.constraints[key], [activeBreakId]: Array.from(set) },
        },
      };
    });
  };

  const clearCurrentBreaks = () => {
    if (!activeBreakId) return;
    const key = getBreakMapKey();
    onChangeProject(
      (p) => ({
        ...p,
        constraints: { ...p.constraints, [key]: { ...p.constraints[key], [activeBreakId]: [] } },
      }),
      'Đã xóa tiết nghỉ cố định của đối tượng đang chọn.',
    );
  };

  const updateTeacherConstraint = (teacherId: string, patch: Partial<TeacherConstraint>) => {
    onChangeProject((p) => ({
      ...p,
      constraints: {
        ...p.constraints,
        teacherConstraints: {
          ...p.constraints.teacherConstraints,
          [teacherId]: { ...(p.constraints.teacherConstraints[teacherId] ?? {}), ...patch, teacherId },
        },
      },
    }));
  };

  const updateSubjectConstraint = (subjectId: string, patch: Partial<SubjectConstraint>) => {
    onChangeProject((p) => ({
      ...p,
      constraints: {
        ...p.constraints,
        subjectConstraints: {
          ...p.constraints.subjectConstraints,
          [subjectId]: { ...(p.constraints.subjectConstraints[subjectId] ?? {}), ...patch, subjectId },
        },
      },
    }));
  };

  const resetAllSoftConstraints = () => {
    onChangeProject(
      (p) => ({
        ...p,
        constraints: {
          ...p.constraints,
          teacherBreaks: {},
          subjectBreaks: {},
          roomBreaks: {},
          teacherConstraints: {},
          subjectGroupConstraints: {},
        },
      }),
      'Đã đặt lại toàn bộ ràng buộc giáo viên, môn & nhóm môn (giữ nguyên khung tiết nghỉ lớp học).',
    );
  };

  return (
    <div className="page-scroll">
      <div className="page-header">
        <div>
          <h1 className="page-title">Bước 2: Hệ thống Ràng buộc & Tiết nghỉ Cố định</h1>
          <p className="page-subtitle">
            Thiết lập trực quan tiết nghỉ, tiết đôi tránh giờ ra chơi, học cách ngày, yêu cầu giáo viên 2 ca và nhóm môn.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-sm btn-danger" onClick={resetAllSoftConstraints}>
            <RotateCcw size={14} />
            <span>Xóa ràng buộc mềm</span>
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onGoNext}>
            <span>Tiếp: Soạn thảo TKB →</span>
          </button>
        </div>
      </div>

      <div className="sub-tabs">
        <button type="button" className={`sub-tab ${tab === 'breaks' ? 'active' : ''}`} onClick={() => setTab('breaks')}>
          <CalendarOff size={14} />
          <span>Cố định tiết nghỉ (Lớp / GV / Môn / Phòng)</span>
        </button>
        <button type="button" className={`sub-tab ${tab === 'teachers' ? 'active' : ''}`} onClick={() => setTab('teachers')}>
          <Users size={14} />
          <span>Yêu cầu Giáo viên</span>
        </button>
        <button type="button" className={`sub-tab ${tab === 'subjects' ? 'active' : ''}`} onClick={() => setTab('subjects')}>
          <BookOpen size={14} />
          <span>Yêu cầu Môn học</span>
        </button>
        <button type="button" className={`sub-tab ${tab === 'groups' ? 'active' : ''}`} onClick={() => setTab('groups')}>
          <Layers size={14} />
          <span>Yêu cầu Nhóm môn học</span>
        </button>
      </div>

      {/* TAB 1: CỐ ĐỊNH TIẾT NGHỈ TRỰC QUAN */}
      {tab === 'breaks' && (
        <div className="panel">
          <div className="panel-head">
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                className="select select-sm"
                value={breakEntityType}
                onChange={(e) => {
                  const nextType = e.target.value as typeof breakEntityType;
                  setBreakEntityType(nextType);
                }}
              >
                <option value="teacher">Giáo viên</option>
                <option value="class">Lớp học</option>
                <option value="subject">Môn học</option>
                <option value="room">Phòng học</option>
              </select>

              <select
                className="select select-sm"
                style={{ minWidth: 220, fontWeight: 600 }}
                value={activeBreakId}
                onChange={(e) => setSelectedBreakId(e.target.value)}
              >
                {entityList.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.label}
                  </option>
                ))}
              </select>

              <span className="badge badge-danger">{currentBreaks.size} tiết nghỉ</span>
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn btn-sm" onClick={clearCurrentBreaks}>
                Bỏ chọn tất cả
              </button>
            </div>
          </div>

          <div className="panel-body">
            <p style={{ marginTop: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Nhấn vào từng ô để bật/tắt <strong>Tiết nghỉ cố định</strong>. Nhấn vào tiêu đề <strong>Thứ</strong> hoặc{' '}
              <strong>Tiết</strong> để bật/tắt nhanh cả buổi hoặc cả hàng!
            </p>
            <div className="tt-grid-wrap">
              <table className="tt-table">
                <thead>
                  <tr>
                    <th style={{ width: 78 }}>Tiết</th>
                    {DAYS.map((d) => (
                      <th key={d.index}>
                        <div style={{ display: 'flex', justifyContent: 'center', gap: 6, alignItems: 'center' }}>
                          <span>{d.label}</span>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            style={{ padding: '1px 5px', fontSize: 10.5 }}
                            onClick={() => toggleDaySessionBreaks(d.index, 'morning')}
                            title={`Bật/tắt cả buổi sáng ${d.label}`}
                          >
                            Sáng
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            style={{ padding: '1px 5px', fontSize: 10.5 }}
                            onClick={() => toggleDaySessionBreaks(d.index, 'afternoon')}
                            title={`Bật/tắt cả buổi chiều ${d.label}`}
                          >
                            Chiều
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PERIODS.map((p) => (
                    <React.Fragment key={p.index}>
                      {p.index === 5 && (
                        <tr className="tt-session-divider">
                          <td colSpan={7}>BUỔI CHIỀU</td>
                        </tr>
                      )}
                      <tr>
                        <td className="tt-period-cell">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ width: '100%', padding: '2px 4px', fontFamily: 'var(--font-mono)' }}
                            onClick={() => togglePeriodAcrossWeek(p.index)}
                            title="Nhấn để bật/tắt cả tuần ở tiết này"
                          >
                            {p.session === 'morning' ? 'S' : 'C'}
                            {p.display}
                          </button>
                        </td>
                        {DAYS.map((d) => {
                          const slot = makeSlotKey(d.index, p.index);
                          const isBreak = currentBreaks.has(slot);
                          const exc =
                            breakEntityType === 'class'
                              ? idx.classExceptionSlots.get(activeBreakId)?.get(slot)
                              : breakEntityType === 'teacher'
                                ? idx.teacherExceptionSlots.get(activeBreakId)?.get(slot)
                                : undefined;

                          return (
                            <td key={slot} style={{ height: 42 }}>
                              {exc ? (
                                <button type="button" className="break-cell-btn is-exc" disabled>
                                  {exc.code}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className={`break-cell-btn ${isBreak ? 'is-break' : ''}`}
                                  onClick={() => toggleBreakSlot(slot)}
                                >
                                  {isBreak ? 'Nghỉ cố định' : 'Cho phép'}
                                </button>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: YÊU CẦU GIÁO VIÊN */}
      {tab === 'teachers' && (
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">Ràng buộc Giáo viên (Số ngày, số tiết/buổi, 2 ca, nhiều địa điểm)</span>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Giáo viên</th>
                  <th>Tổ</th>
                  <th>Tối đa ngày/tuần</th>
                  <th>Tối đa tiết/buổi</th>
                  <th>Tối đa tiết/ngày</th>
                  <th>Chỉ 1 buổi/ngày</th>
                  <th>Tránh T5 Sáng & T1 Chiều</th>
                  <th>1 địa điểm/buổi</th>
                </tr>
              </thead>
              <tbody>
                {project.teachers.map((t) => {
                  const tc = project.constraints.teacherConstraints[t.id] ?? { teacherId: t.id };
                  return (
                    <tr key={t.id}>
                      <td style={{ fontWeight: 700 }}>
                        {t.code} <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>({t.name})</span>
                      </td>
                      <td>{t.department}</td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          max={6}
                          placeholder="—"
                          className="input input-sm"
                          style={{ width: 62 }}
                          value={tc.maxDaysPerWeek ?? ''}
                          onChange={(e) =>
                            updateTeacherConstraint(t.id, {
                              maxDaysPerWeek: e.target.value ? Number(e.target.value) : undefined,
                            })
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          max={5}
                          placeholder="—"
                          className="input input-sm"
                          style={{ width: 62 }}
                          value={tc.maxPeriodsPerSession ?? ''}
                          onChange={(e) =>
                            updateTeacherConstraint(t.id, {
                              maxPeriodsPerSession: e.target.value ? Number(e.target.value) : undefined,
                            })
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          placeholder="—"
                          className="input input-sm"
                          style={{ width: 62 }}
                          value={tc.maxPeriodsPerDay ?? ''}
                          onChange={(e) =>
                            updateTeacherConstraint(t.id, {
                              maxPeriodsPerDay: e.target.value ? Number(e.target.value) : undefined,
                            })
                          }
                        />
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(tc.singleSessionPerDay)}
                          onChange={(e) => updateTeacherConstraint(t.id, { singleSessionPerDay: e.target.checked })}
                        />
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(tc.noMorning5Afternoon1)}
                          onChange={(e) => updateTeacherConstraint(t.id, { noMorning5Afternoon1: e.target.checked })}
                        />
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(tc.singleLocationPerSession)}
                          onChange={(e) => updateTeacherConstraint(t.id, { singleLocationPerSession: e.target.checked })}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: YÊU CẦU MÔN HỌC */}
      {tab === 'subjects' && (
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">Ràng buộc Môn học (Tiết xếp liền, Tránh ra chơi 2-3/3-4, Cách ngày, Đồng thời)</span>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Môn học</th>
                  <th>Buổi cho phép</th>
                  <th>Tiết xếp liền</th>
                  <th>Tránh ra chơi (2-3S / 3-4C)</th>
                  <th>Học cách ngày</th>
                  <th>Max tiết/buổi</th>
                  <th>Max buổi/tuần</th>
                  <th>Max lớp cùng tiết</th>
                </tr>
              </thead>
              <tbody>
                {project.subjects.map((s) => {
                  const sc = project.constraints.subjectConstraints[s.id] ?? { subjectId: s.id };
                  return (
                    <tr key={s.id}>
                      <td style={{ fontWeight: 700 }}>
                        <span
                          style={{
                            display: 'inline-block',
                            width: 8,
                            height: 8,
                            borderRadius: 99,
                            background: s.color ?? 'var(--accent)',
                            marginRight: 6,
                          }}
                        />
                        {s.code}
                      </td>
                      <td>
                        <select
                          className="select select-sm"
                          value={sc.allowedSession ?? 'both'}
                          onChange={(e) =>
                            updateSubjectConstraint(s.id, {
                              allowedSession: e.target.value as SubjectConstraint['allowedSession'],
                            })
                          }
                        >
                          <option value="both">Cả 2 buổi</option>
                          <option value="morning">Chỉ buổi sáng</option>
                          <option value="afternoon">Chỉ buổi chiều</option>
                        </select>
                      </td>
                      <td>
                        <select
                          className="select select-sm"
                          value={sc.consecutiveSize ?? 0}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateSubjectConstraint(s.id, {
                              consecutiveSize: val >= 2 ? (val as 2 | 3 | 4) : undefined,
                              minConsecutiveSessions: val >= 2 ? 1 : undefined,
                              maxConsecutiveSessions: val >= 2 ? 1 : undefined,
                            });
                          }}
                        >
                          <option value={0}>Không ép liền</option>
                          <option value={2}>1 buổi tiết đôi (2t)</option>
                          <option value={3}>1 buổi tiết ba (3t)</option>
                        </select>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 10 }}>
                          <label style={{ fontSize: 12 }}>
                            <input
                              type="checkbox"
                              checked={Boolean(sc.avoidBreakMorning23)}
                              onChange={(e) =>
                                updateSubjectConstraint(s.id, { avoidBreakMorning23: e.target.checked })
                              }
                            />{' '}
                            2-3 Sáng
                          </label>
                          <label style={{ fontSize: 12 }}>
                            <input
                              type="checkbox"
                              checked={Boolean(sc.avoidBreakAfternoon34)}
                              onChange={(e) =>
                                updateSubjectConstraint(s.id, { avoidBreakAfternoon34: e.target.checked })
                              }
                            />{' '}
                            3-4 Chiều
                          </label>
                        </div>
                      </td>
                      <td>
                        <select
                          className="select select-sm"
                          value={sc.minDaysBetween ?? 0}
                          onChange={(e) =>
                            updateSubjectConstraint(s.id, {
                              minDaysBetween: Number(e.target.value) as 0 | 1 | 2,
                            })
                          }
                        >
                          <option value={0}>Không</option>
                          <option value={1}>Cách 1 ngày</option>
                          <option value={2}>Cách 2 ngày</option>
                        </select>
                      </td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          max={5}
                          placeholder="—"
                          className="input input-sm"
                          style={{ width: 60 }}
                          value={sc.maxPeriodsPerSession ?? ''}
                          onChange={(e) =>
                            updateSubjectConstraint(s.id, {
                              maxPeriodsPerSession: e.target.value ? Number(e.target.value) : undefined,
                            })
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          max={6}
                          placeholder="—"
                          className="input input-sm"
                          style={{ width: 60 }}
                          value={sc.maxSessionsPerWeek ?? ''}
                          onChange={(e) =>
                            updateSubjectConstraint(s.id, {
                              maxSessionsPerWeek: e.target.value ? Number(e.target.value) : undefined,
                            })
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          placeholder="—"
                          className="input input-sm"
                          style={{ width: 60 }}
                          value={sc.maxConcurrentClasses ?? ''}
                          onChange={(e) =>
                            updateSubjectConstraint(s.id, {
                              maxConcurrentClasses: e.target.value ? Number(e.target.value) : undefined,
                            })
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: YÊU CẦU NHÓM MÔN HỌC */}
      {tab === 'groups' && (
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">
              <Wand2 size={15} />
              Ràng buộc Nhóm môn học (Cân bằng Tự nhiên – Xã hội, giảm tải học sinh)
            </span>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nhóm môn học</th>
                  <th>Các môn trong nhóm</th>
                  <th>Tối đa số tiết / 1 buổi</th>
                  <th>Tối đa số môn / 1 buổi</th>
                  <th>Buổi cho phép</th>
                </tr>
              </thead>
              <tbody>
                {project.subjectGroups.map((g) => {
                  const gc = project.constraints.subjectGroupConstraints[g.id] ?? { groupId: g.id };
                  const memberCodes = project.subjects
                    .filter((s) => s.groupId === g.id)
                    .map((s) => s.code)
                    .join(', ');
                  return (
                    <tr key={g.id}>
                      <td style={{ fontWeight: 700 }}>{g.name}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{memberCodes || '—'}</td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          max={5}
                          placeholder="—"
                          className="input input-sm"
                          style={{ width: 70 }}
                          value={gc.maxPeriodsPerSession ?? ''}
                          onChange={(e) =>
                            onChangeProject((p) => ({
                              ...p,
                              constraints: {
                                ...p.constraints,
                                subjectGroupConstraints: {
                                  ...p.constraints.subjectGroupConstraints,
                                  [g.id]: {
                                    ...gc,
                                    maxPeriodsPerSession: e.target.value ? Number(e.target.value) : undefined,
                                  },
                                },
                              },
                            }))
                          }
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          max={5}
                          placeholder="—"
                          className="input input-sm"
                          style={{ width: 70 }}
                          value={gc.maxSubjectsPerSession ?? ''}
                          onChange={(e) =>
                            onChangeProject((p) => ({
                              ...p,
                              constraints: {
                                ...p.constraints,
                                subjectGroupConstraints: {
                                  ...p.constraints.subjectGroupConstraints,
                                  [g.id]: {
                                    ...gc,
                                    maxSubjectsPerSession: e.target.value ? Number(e.target.value) : undefined,
                                  },
                                },
                              },
                            }))
                          }
                        />
                      </td>
                      <td>
                        <select
                          className="select select-sm"
                          value={gc.allowedSession ?? 'both'}
                          onChange={(e) =>
                            onChangeProject((p) => ({
                              ...p,
                              constraints: {
                                ...p.constraints,
                                subjectGroupConstraints: {
                                  ...p.constraints.subjectGroupConstraints,
                                  [g.id]: { ...gc, allowedSession: e.target.value as typeof gc.allowedSession },
                                },
                              },
                            }))
                          }
                        >
                          <option value="both">Cả 2 buổi</option>
                          <option value="morning">Chỉ sáng</option>
                          <option value="afternoon">Chỉ chiều</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
