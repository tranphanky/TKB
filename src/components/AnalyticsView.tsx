import React, { useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, ClipboardList, Eye, UserCheck } from 'lucide-react';
import { DAYS, type DayIndex, PERIODS, type ProjectData, type QualityMetrics } from '../types/schedule';
import { buildIndex } from '../engine/validator';

type AnalyticsTab = 'overview' | 'substitute' | 'observation' | 'ppct';

interface AnalyticsViewProps {
  project: ProjectData;
  metrics: QualityMetrics;
  onJumpTeacher: (teacherId: string) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ project, metrics, onJumpTeacher }) => {
  const [tab, setTab] = useState<AnalyticsTab>('overview');
  const [absentTeacherId, setAbsentTeacherId] = useState<string>(project.teachers[0]?.id ?? '');
  const [absentDay, setAbsentDay] = useState<DayIndex>(0);
  const [obsDept, setObsDept] = useState<string>('all');

  const idx = useMemo(() => buildIndex(project), [project]);
  const departments = useMemo(
    () => Array.from(new Set(project.teachers.map((t) => t.department))),
    [project.teachers],
  );

  // Substitute Teacher Finder computation
  const substitutePlan = useMemo(() => {
    const absentTeacher = idx.teacherMap.get(absentTeacherId);
    if (!absentTeacher) return [];

    const dayLessons = project.placements
      .filter((pl) => {
        const a = idx.assignmentMap.get(pl.assignmentId);
        return pl.day === absentDay && a?.teacherIds.includes(absentTeacherId);
      })
      .sort((a, b) => a.period - b.period);

    return dayLessons.map((pl) => {
      const a = idx.assignmentMap.get(pl.assignmentId)!;
      const subj = idx.subjectMap.get(a.subjectId);
      const clsNames = a.classIds.map((c) => idx.classMap.get(c)?.name).join('+');

      // Find free teachers at (absentDay, pl.period)
      const candidates = project.teachers
        .filter((t) => t.id !== absentTeacherId)
        .map((t) => {
          const busy = project.placements.some((other) => {
            const oa = idx.assignmentMap.get(other.assignmentId);
            return other.day === absentDay && other.period === pl.period && oa?.teacherIds.includes(t.id);
          });
          if (busy) return null;

          const teachesSameSubject = project.assignments.some(
            (asg) => asg.teacherIds.includes(t.id) && asg.subjectId === a.subjectId,
          );
          const sameDept = t.department === absentTeacher.department;
          const dayLoad = project.placements.filter((other) => {
            const oa = idx.assignmentMap.get(other.assignmentId);
            return other.day === absentDay && oa?.teacherIds.includes(t.id);
          }).length;
          const atSchoolSameSession = project.placements.some((other) => {
            const oa = idx.assignmentMap.get(other.assignmentId);
            return (
              other.day === absentDay &&
              (other.period < 5) === (pl.period < 5) &&
              oa?.teacherIds.includes(t.id)
            );
          });

          const rankScore =
            (teachesSameSubject ? 50 : 0) +
            (sameDept ? 25 : 0) +
            (atSchoolSameSession ? 15 : 0) -
            dayLoad * 4;

          return {
            teacher: t,
            teachesSameSubject,
            sameDept,
            dayLoad,
            atSchoolSameSession,
            rankScore,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .sort((x, y) => y.rankScore - x.rankScore)
        .slice(0, 5);

      return { placement: pl, subject: subj, clsNames, candidates };
    });
  }, [project, idx, absentTeacherId, absentDay]);

  // Classroom Observation Finder computation
  const observationSlots = useMemo(() => {
    const deptTeachers = project.teachers.filter((t) => obsDept === 'all' || t.department === obsDept);
    const deptTeacherIds = new Set(deptTeachers.map((t) => t.id));

    return project.placements
      .filter((pl) => {
        const a = idx.assignmentMap.get(pl.assignmentId);
        return a && a.teacherIds.some((tid) => deptTeacherIds.has(tid));
      })
      .map((pl) => {
        const a = idx.assignmentMap.get(pl.assignmentId)!;
        const teachingTeacher = idx.teacherMap.get(a.teacherIds[0]);
        const subj = idx.subjectMap.get(a.subjectId);
        const clsNames = a.classIds.map((c) => idx.classMap.get(c)?.name).join('+');

        const freeColleagues = deptTeachers.filter((col) => {
          if (a.teacherIds.includes(col.id)) return false;
          if (obsDept === 'all' && col.department !== teachingTeacher?.department) return false;
          return !project.placements.some((other) => {
            const oa = idx.assignmentMap.get(other.assignmentId);
            return other.day === pl.day && other.period === pl.period && oa?.teacherIds.includes(col.id);
          });
        });

        return {
          pl,
          teachingTeacher,
          subj,
          clsNames,
          freeColleagues,
        };
      })
      .filter((x) => x.freeColleagues.length > 0)
      .sort((a, b) => b.freeColleagues.length - a.freeColleagues.length || a.pl.day - b.pl.day || a.pl.period - b.pl.period)
      .slice(0, 30);
  }, [project, idx, obsDept]);

  return (
    <div className="page-scroll">
      <div className="page-header">
        <div>
          <h1 className="page-title">Bước 4: Thống kê TKB, Tìm GV Dạy thay & Bố trí Dự giờ</h1>
          <p className="page-subtitle">
            Phân tích chất lượng toàn trường, tìm giáo viên dạy thay tối ưu theo chuyên môn và tổng hợp tiết dạy PPCT.
          </p>
        </div>
      </div>

      <div className="sub-tabs">
        <button type="button" className={`sub-tab ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>
          <BarChart3 size={14} />
          <span>Tổng quan & Đánh giá GV</span>
        </button>
        <button type="button" className={`sub-tab ${tab === 'substitute' ? 'active' : ''}`} onClick={() => setTab('substitute')}>
          <UserCheck size={14} />
          <span>Tìm GV Dạy thay thông minh</span>
        </button>
        <button type="button" className={`sub-tab ${tab === 'observation' ? 'active' : ''}`} onClick={() => setTab('observation')}>
          <Eye size={14} />
          <span>Tìm Tiết Dự giờ Tổ CM</span>
        </button>
        <button type="button" className={`sub-tab ${tab === 'ppct' ? 'active' : ''}`} onClick={() => setTab('ppct')}>
          <ClipboardList size={14} />
          <span>Thống kê PCGD & Tiết dạy</span>
        </button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">Điểm chất lượng tổng</div>
              <div className="kpi-value" style={{ color: 'var(--accent)' }}>
                {metrics.qualityScore}/100
              </div>
              <div className="kpi-note">Tỷ lệ xếp: {metrics.placedPercent}% ({metrics.placedLessons}/{metrics.totalRequiredLessons})</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Tổng tiết trống Giáo viên</div>
              <div className="kpi-value" style={{ color: metrics.teacherTotalGaps > 0 ? 'var(--warning)' : 'var(--success)' }}>
                {metrics.teacherTotalGaps}
              </div>
              <div className="kpi-note">{metrics.teacherTwoGapSessions} buổi có ≥ 2 tiết trống</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Buổi GV dạy 1 tiết</div>
              <div className="kpi-value">{metrics.teacherSinglePeriodSessions}</div>
              <div className="kpi-note">{metrics.teacherTwoPeriodSessions} buổi dạy 2 tiết</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Lớp học bị lủng tiết</div>
              <div className="kpi-value" style={{ color: metrics.classGapsCount > 0 ? 'var(--danger)' : 'var(--success)' }}>
                {metrics.classGapsCount}
              </div>
              <div className="kpi-note">0 là lý tưởng cho học sinh</div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">Bảng Đánh giá Chất lượng TKB từng Giáo viên</span>
            </div>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Giáo viên</th>
                    <th>Tổ chuyên môn</th>
                    <th>Ngày dạy</th>
                    <th>Buổi dạy</th>
                    <th>Tiết trống</th>
                    <th>Buổi 1 tiết</th>
                    <th>Tiết 1 / Tiết 5</th>
                    <th>Điểm chất lượng</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {project.teachers.map((t) => {
                    const st = metrics.teacherScores[t.id];
                    if (!st) return null;
                    return (
                      <tr key={t.id}>
                        <td style={{ fontWeight: 700 }}>
                          {t.code} <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>({t.name})</span>
                        </td>
                        <td>{t.department}</td>
                        <td>{st.daysCount} ngày</td>
                        <td>{st.sessionsCount} buổi</td>
                        <td>
                          <span className={`badge ${st.gaps === 0 ? 'badge-success' : st.twoGapSessions > 0 ? 'badge-danger' : 'badge-warning'}`}>
                            {st.gaps} trống
                          </span>
                        </td>
                        <td>{st.singlePeriodSessions}</td>
                        <td style={{ fontFamily: 'var(--font-mono)' }}>
                          {st.period1Count} / {st.period5Count}
                        </td>
                        <td style={{ width: 150 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div className="bar-track" style={{ flex: 1 }}>
                              <div className="bar-fill" style={{ width: `${st.score}%` }} />
                            </div>
                            <strong style={{ fontFamily: 'var(--font-mono)', width: 32 }}>{st.score}</strong>
                          </div>
                        </td>
                        <td>
                          <button type="button" className="btn btn-sm btn-soft" onClick={() => onJumpTeacher(t.id)}>
                            Mở TKB
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* TAB 2: SMART SUBSTITUTE TEACHER FINDER */}
      {tab === 'substitute' && (
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">
              <UserCheck size={16} />
              Trợ lý Tìm Giáo viên Dạy thay Thông minh
            </span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <select
                className="select select-sm"
                value={absentTeacherId}
                onChange={(e) => setAbsentTeacherId(e.target.value)}
              >
                {project.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    GV vắng: {t.code} — {t.name} ({t.department})
                  </option>
                ))}
              </select>
              <select
                className="select select-sm"
                value={absentDay}
                onChange={(e) => setAbsentDay(Number(e.target.value) as DayIndex)}
              >
                {DAYS.map((d) => (
                  <option key={d.index} value={d.index}>
                    Ngày vắng: {d.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="panel-body">
            {substitutePlan.length === 0 ? (
              <div className="empty-state">
                <CheckCircle2 size={28} style={{ color: 'var(--success)', marginBottom: 8 }} />
                <div>Giáo viên này không có tiết dạy nào trong ngày {DAYS[absentDay].label} (hoặc chưa xếp TKB).</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {substitutePlan.map(({ placement, subject, clsNames, candidates }) => {
                  const pInfo = PERIODS[placement.period];
                  return (
                    <div
                      key={placement.id}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 10,
                        padding: 12,
                        background: 'var(--bg-subtle)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                        <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                          {pInfo.session === 'morning' ? 'Sáng' : 'Chiều'} Tiết {pInfo.display} — Lớp {clsNames} ({subject?.name})
                        </div>
                        <span className="badge badge-accent">Tìm thấy {candidates.length} GV trống tiết</span>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {candidates.map((c) => (
                          <div
                            key={c.teacher.id}
                            style={{
                              background: 'var(--bg-surface)',
                              border: `1px solid ${c.teachesSameSubject ? 'var(--accent-border)' : 'var(--border)'}`,
                              borderRadius: 8,
                              padding: '8px 10px',
                              minWidth: 195,
                            }}
                          >
                            <div style={{ fontWeight: 700, fontSize: 12.5 }}>
                              {c.teacher.code} — {c.teacher.name}
                            </div>
                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 5 }}>
                              {c.teachesSameSubject && <span className="badge badge-success">Đúng môn</span>}
                              {!c.teachesSameSubject && c.sameDept && <span className="badge badge-accent">Cùng tổ</span>}
                              {c.atSchoolSameSession && <span className="badge badge-locked">Đang ở trường</span>}
                              <span className="badge">Ngày đó dạy {c.dayLoad}t</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CLASSROOM OBSERVATION FINDER */}
      {tab === 'observation' && (
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">
              <Eye size={16} />
              Gợi ý Tiết Dự giờ theo Tổ Chuyên môn (nhiều đồng nghiệp cùng trống tiết nhất)
            </span>
            <select className="select select-sm" value={obsDept} onChange={(e) => setObsDept(e.target.value)}>
              <option value="all">Tất cả tổ chuyên môn</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  Tổ {d}
                </option>
              ))}
            </select>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Thời điểm</th>
                  <th>Lớp</th>
                  <th>Môn học</th>
                  <th>GV giảng dạy</th>
                  <th>Đồng nghiệp cùng tổ đang trống tiết (có thể dự giờ)</th>
                </tr>
              </thead>
              <tbody>
                {observationSlots.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="empty-state">
                      Hãy xếp thời khóa biểu trước để phân tích lịch dự giờ.
                    </td>
                  </tr>
                ) : (
                  observationSlots.map(({ pl, teachingTeacher, subj, clsNames, freeColleagues }) => {
                    const pInfo = PERIODS[pl.period];
                    return (
                      <tr key={pl.id}>
                        <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                          {DAYS[pl.day].label} • {pInfo.session === 'morning' ? 'Sáng' : 'Chiều'} T{pInfo.display}
                        </td>
                        <td style={{ fontWeight: 700 }}>{clsNames}</td>
                        <td>{subj?.code}</td>
                        <td>
                          {teachingTeacher?.code} ({teachingTeacher?.department})
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            {freeColleagues.map((col) => (
                              <span key={col.id} className="badge badge-success">
                                {col.code}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: PPCT & TEACHING LOAD STATS */}
      {tab === 'ppct' && (
        <div className="two-col-grid">
          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">Thống kê Số tiết dạy & Kiêm nhiệm theo Giáo viên</span>
            </div>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Giáo viên</th>
                    <th>Tổ</th>
                    <th>Tiết dạy</th>
                    <th>Kiêm nhiệm</th>
                    <th>Tổng QĐ</th>
                  </tr>
                </thead>
                <tbody>
                  {project.teachers.map((t) => {
                    const teaching = project.assignments
                      .filter((a) => a.teacherIds.includes(t.id))
                      .reduce((s, a) => s + a.periodsPerWeek, 0);
                    const conc = t.concurrentPeriods ?? 0;
                    return (
                      <tr key={t.id}>
                        <td style={{ fontWeight: 700 }}>
                          {t.code} ({t.name})
                        </td>
                        <td>{t.department}</td>
                        <td style={{ fontFamily: 'var(--font-mono)' }}>{teaching}</td>
                        <td>{t.concurrentRole ? `${t.concurrentRole} (+${conc})` : '—'}</td>
                        <td>
                          <span className="badge badge-accent">{teaching + conc} tiết</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">Tổng hợp Số tiết theo Môn học toàn trường</span>
            </div>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Môn học</th>
                    <th>Số dòng PCGD</th>
                    <th>Tổng tiết/tuần</th>
                    <th>Đã xếp</th>
                  </tr>
                </thead>
                <tbody>
                  {project.subjects.map((s) => {
                    const list = project.assignments.filter((a) => a.subjectId === s.id);
                    const total = list.reduce((sum, a) => sum + a.periodsPerWeek, 0);
                    const placed = project.placements.filter((pl) => idx.assignmentMap.get(pl.assignmentId)?.subjectId === s.id).length;
                    if (total === 0) return null;
                    return (
                      <tr key={s.id}>
                        <td style={{ fontWeight: 700 }}>
                          {s.code} ({s.name})
                        </td>
                        <td>{list.length}</td>
                        <td style={{ fontFamily: 'var(--font-mono)' }}>{total}</td>
                        <td>
                          <span className={`badge ${placed >= total ? 'badge-success' : 'badge-warning'}`}>
                            {placed}/{total}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
