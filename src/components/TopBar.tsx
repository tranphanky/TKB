import React from 'react';
import {
  BarChart3,
  CalendarRange,
  Cloud,
  CloudOff,
  Database,
  Download,
  Loader2,
  Moon,
  PanelRight,
  Redo2,
  Search,
  ShieldAlert,
  Sliders,
  Sun,
  Undo2,
} from 'lucide-react';
import type { ProjectData, QualityMetrics } from '../types/schedule';
import { SAMPLE_PRESETS } from '../data/sampleSchools';
import type { SyncStatus } from './CloudProjectsModal';

export type AppSection = 'data' | 'constraints' | 'workbench' | 'analytics' | 'export';

interface TopBarProps {
  project: ProjectData;
  activeSection: AppSection;
  onChangeSection: (s: AppSection) => void;
  metrics: QualityMetrics;
  issueCount: number;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onLoadPreset: (presetId: string) => void;
  onOpenCommandPalette: () => void;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  onOpenDiagnostics: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  userEmail: string;
  syncStatus: SyncStatus;
  onOpenCloudModal: () => void;
}

const STEPS: { id: AppSection; num: number; label: string; icon: React.ReactNode }[] = [
  { id: 'data', num: 1, label: 'Dữ liệu', icon: <Database size={14} /> },
  { id: 'constraints', num: 2, label: 'Ràng buộc', icon: <Sliders size={14} /> },
  { id: 'workbench', num: 3, label: 'Soạn thảo', icon: <CalendarRange size={14} /> },
  { id: 'analytics', num: 4, label: 'Thống kê', icon: <BarChart3 size={14} /> },
  { id: 'export', num: 5, label: 'Xuất bản', icon: <Download size={14} /> },
];

export const TopBar: React.FC<TopBarProps> = ({
  project,
  activeSection,
  onChangeSection,
  metrics,
  issueCount,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onLoadPreset,
  onOpenCommandPalette,
  drawerOpen,
  onToggleDrawer,
  onOpenDiagnostics,
  theme,
  onToggleTheme,
  userEmail,
  syncStatus,
  onOpenCloudModal,
}) => {
  const scoreTier = metrics.qualityScore >= 80 ? 'high' : metrics.qualityScore >= 60 ? 'mid' : 'low';
  const shortUser = userEmail.split('@')[0] || 'Tài khoản';

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand-mark">
          <span className="brand-icon" aria-hidden="true">
            <CalendarRange size={16} />
          </span>
          <span>SmartTKB</span>
        </div>

        <select
          aria-label="Chọn bộ dữ liệu mẫu hoặc trường đang làm việc"
          className="select select-sm school-select"
          value=""
          onChange={(e) => {
            if (e.target.value) onLoadPreset(e.target.value);
          }}
        >
          <option value="">{project.schoolInfo.schoolName}</option>
          <optgroup label="Nạp nhanh bộ dữ liệu mẫu">
            {SAMPLE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </optgroup>
        </select>

        <nav className="step-nav" aria-label="Quy trình xếp thời khóa biểu">
          {STEPS.map((st) => (
            <button
              key={st.id}
              id={`nav-step-${st.id}`}
              type="button"
              className={`step-btn ${activeSection === st.id ? 'active' : ''}`}
              onClick={() => onChangeSection(st.id)}
            >
              <span className="step-num">{st.num}</span>
              <span className="step-label-text">{st.label}</span>
            </button>
          ))}
        </nav>
      </div>

      <div className="topbar-right">
        <button
          id="btn-undo"
          type="button"
          className="btn btn-icon btn-ghost"
          onClick={onUndo}
          disabled={!canUndo}
          title="Hoàn tác (Ctrl+Z)"
        >
          <Undo2 size={15} />
        </button>
        <button
          id="btn-redo"
          type="button"
          className="btn btn-icon btn-ghost"
          onClick={onRedo}
          disabled={!canRedo}
          title="Làm lại (Ctrl+Y)"
        >
          <Redo2 size={15} />
        </button>

        <button
          id="btn-command-palette"
          type="button"
          className="btn btn-sm"
          onClick={onOpenCommandPalette}
          title="Mở bảng lối tắt nhanh (Ctrl+K)"
        >
          <Search size={13} />
          <span className="hide-compact">Lối tắt</span>
          <span className="kbd-hint">Ctrl+K</span>
        </button>

        <button
          id="btn-quality-score"
          type="button"
          className={`score-pill ${scoreTier}`}
          onClick={onOpenDiagnostics}
          title="Xem điểm chất lượng TKB & chẩn đoán xung đột"
        >
          <span>{metrics.placedPercent}%</span>
          <span>•</span>
          <span>{metrics.qualityScore}đ</span>
          {issueCount > 0 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
              <ShieldAlert size={13} />
              {issueCount}
            </span>
          )}
        </button>

        <button
          id="btn-cloud-account"
          type="button"
          className={`btn btn-sm cloud-btn ${syncStatus === 'error' ? 'btn-danger' : 'btn-soft'}`}
          onClick={onOpenCloudModal}
          title={`Tài khoản: ${userEmail} — Nhấn để quản lý dữ liệu Firebase & đăng xuất`}
        >
          {syncStatus === 'saving' || syncStatus === 'loading' ? (
            <Loader2 size={13} className="spin" />
          ) : syncStatus === 'error' ? (
            <CloudOff size={13} />
          ) : (
            <Cloud size={13} />
          )}
          <span className="cloud-user-name">{shortUser}</span>
        </button>

        <button
          id="btn-toggle-theme"
          type="button"
          className="btn btn-icon btn-ghost"
          onClick={onToggleTheme}
          title={theme === 'light' ? 'Chuyển giao diện tối' : 'Chuyển giao diện sáng'}
        >
          {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
        </button>

        <button
          id="btn-toggle-drawer"
          type="button"
          className={`btn btn-icon ${drawerOpen ? 'btn-soft' : 'btn-ghost'}`}
          onClick={onToggleDrawer}
          title="Bật/tắt bảng Xem nhanh (Sổ tay, Chỉ số, Tiết trống, Chẩn đoán)"
        >
          <PanelRight size={15} />
        </button>
      </div>
    </header>
  );
};
