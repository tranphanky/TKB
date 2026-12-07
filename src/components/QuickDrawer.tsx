import React from 'react';
import { AlertTriangle, BarChart2, BookOpen, CheckCircle2, Clock, Wrench } from 'lucide-react';
import type { DiagnosticIssue, ProjectData, QualityMetrics } from '../types/schedule';

export type DrawerTab = 'notebook' | 'stats' | 'gaps' | 'diagnostics';

interface QuickDrawerProps {
  open: boolean;
  activeTab: DrawerTab;
  onChangeTab: (tab: DrawerTab) => void;
  project: ProjectData;
  metrics: QualityMetrics;
  issues: DiagnosticIssue[];
  onUpdateNotebook: (text: string) => void;
  onJumpTeacher: (teacherId: string) => void;
  onApplyFix: (fix: NonNullable<DiagnosticIssue['fixAction']>) => void;
}

export const QuickDrawer: React.FC<QuickDrawerProps> = ({
  open,
  activeTab,
  onChangeTab,
  project,
  metrics,
  issues,
  onUpdateNotebook,
  onJumpTeacher,
  onApplyFix,
}) => {
  if (!open) return null;

  const teachersWithGaps = project.teachers
    .map((t) => ({ teacher: t, stat: metrics.teacherScores[t.id] }))
    .filter((x) => x.stat && (x.stat.gaps > 0 || x.stat.singlePeriodSessions > 0))
    .sort((a, b) => (b.stat?.gaps ?? 0) - (a.stat?.gaps ?? 0));

  return (
    <aside className="quick-drawer" aria-label="Bảng xem nhanh">
      <div className="drawer-tabs">
        <button
          type="button"
          className={`drawer-tab ${activeTab === 'diagnostics' ? 'active' : ''}`}
          onClick={() => onChangeTab('diagnostics')}
        >
          <AlertTriangle size={12} />
          <span>Lỗi ({issues.length})</span>
        </button>
        <button
          type="button"
          className={`drawer-tab ${activeTab === 'stats' ? 'active' : ''}`}
          onClick={() => onChangeTab('stats')}
        >
          <BarChart2 size={12} />
          <span>Chỉ số</span>
        </button>
        <button
          type="button"
          className={`drawer-tab ${activeTab === 'gaps' ? 'active' : ''}`}
          onClick={() => onChangeTab('gaps')}
        >
          <Clock size={12} />
          <span>Trống ({metrics.teacherTotalGaps})</span>
        </button>
        <button
          type="button"
          className={`drawer-tab ${activeTab === 'notebook' ? 'active' : ''}`}
          onClick={() => onChangeTab('notebook')}
        >
          <BookOpen size={12} />
          <span>Sổ tay</span>
        </button>
      </div>

      <div className="drawer-content">
        {activeTab === 'notebook' && (
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 8 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Ghi chú xếp TKB được tự động lưu cùng dữ liệu trường học.
            </div>
            <textarea
              className="textarea"
              style={{ flex: 1, minHeight: 280, resize: 'none', lineHeight: 1.55 }}
              value={project.notebook}
              onChange={(e) => onUpdateNotebook(e.target.value)}
              placeholder="Ghi chú yêu cầu riêng của giáo viên, lịch họp tổ, lưu ý ca sáng/chiều..."
            />
          </div>
        )}

        {activeTab === 'stats' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="panel" style={{ padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontWeight: 700, fontSize: 12.5 }}>Điểm chất lượng TKB</span>
                <span style={{ fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--accent)' }}>
                  {metrics.qualityScore}/100
                </span>
              </div>
              <div className="bar-track" style={{ marginTop: 8 }}>
                <div className="bar-fill" style={{ width: `${metrics.qualityScore}%` }} />
              </div>
            </div>

            <div className="panel" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 7, fontSize: 12.5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Tiến độ xếp lịch</span>
                <strong>
                  {metrics.placedLessons}/{metrics.totalRequiredLessons} ({metrics.placedPercent}%)
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Tổng tiết trống GV</span>
                <strong style={{ color: metrics.teacherTotalGaps > 0 ? 'var(--warning)' : 'var(--success)' }}>
                  {metrics.teacherTotalGaps} tiết
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Buổi có ≥ 2 tiết trống</span>
                <strong style={{ color: metrics.teacherTwoGapSessions > 0 ? 'var(--danger)' : 'var(--success)' }}>
                  {metrics.teacherTwoGapSessions} buổi
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Buổi chỉ dạy 1 tiết</span>
                <strong>{metrics.teacherSinglePeriodSessions} buổi</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Lớp bị lủng tiết</span>
                <strong style={{ color: metrics.classGapsCount > 0 ? 'var(--danger)' : 'var(--success)' }}>
                  {metrics.classGapsCount} tiết
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Lệch tiết liền / mềm</span>
                <strong>{metrics.softViolationsCount}</strong>
              </div>
            </div>

            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Mẹo: Sau khi xếp đạt 100%, chạy <strong>Tối ưu 5 bước</strong> để xóa các buổi trống tiết và nâng điểm chất lượng lên trên 90đ.
            </div>
          </div>
        )}

        {activeTab === 'gaps' && (
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>
              Danh sách giáo viên còn tiết trống hoặc buổi dạy 1 tiết (nhấn để mở TKB giáo viên):
            </div>
            {teachersWithGaps.length === 0 ? (
              <div className="empty-state" style={{ padding: 24 }}>
                <CheckCircle2 size={28} style={{ color: 'var(--success)', marginBottom: 8 }} />
                <div>Tuyệt vời! Không có giáo viên nào bị tiết trống hay buổi 1 tiết.</div>
              </div>
            ) : (
              teachersWithGaps.map(({ teacher, stat }) => (
                <button
                  key={teacher.id}
                  type="button"
                  className="entity-item"
                  style={{ border: '1px solid var(--border)', marginBottom: 6, background: 'var(--bg-subtle)' }}
                  onClick={() => onJumpTeacher(teacher.id)}
                >
                  <div>
                    <div className="entity-item-name">
                      {teacher.code} — {teacher.name}
                    </div>
                    <div className="entity-item-sub">
                      {stat.daysCount} ngày • {stat.sessionsCount} buổi • Điểm {stat.score}đ
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3 }}>
                    {stat.gaps > 0 && <span className="badge badge-warning">{stat.gaps} trống</span>}
                    {stat.singlePeriodSessions > 0 && (
                      <span className="badge">{stat.singlePeriodSessions} buổi 1t</span>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>
        )}

        {activeTab === 'diagnostics' && (
          <div>
            {issues.length === 0 ? (
              <div className="empty-state" style={{ padding: 24 }}>
                <CheckCircle2 size={28} style={{ color: 'var(--success)', marginBottom: 8 }} />
                <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Dữ liệu & Ràng buộc hợp lệ!</div>
                <div style={{ fontSize: 12, marginTop: 4 }}>
                  Không phát hiện mâu thuẫn hay quá tải giáo viên, lớp học, phòng bộ môn.
                </div>
              </div>
            ) : (
              issues.map((issue) => (
                <div key={issue.id} className={`diag-item ${issue.severity}`}>
                  <div style={{ fontWeight: 700, fontSize: 12.5, marginBottom: 3 }}>{issue.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>{issue.detail}</div>
                  {issue.fixAction && (
                    <button
                      type="button"
                      className="btn btn-sm btn-soft"
                      style={{ marginTop: 8 }}
                      onClick={() => onApplyFix(issue.fixAction!)}
                    >
                      <Wrench size={12} />
                      <span>{issue.fixAction.label}</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
