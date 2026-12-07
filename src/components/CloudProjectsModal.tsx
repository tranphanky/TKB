import React, { useState } from 'react';
import {
  Cloud,
  CloudOff,
  Copy,
  FolderOpen,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
  UserCircle2,
  X,
} from 'lucide-react';
import type { CloudProjectMeta } from '../firebase/cloudService';
import { SAMPLE_PRESETS } from '../data/sampleSchools';

export type SyncStatus = 'synced' | 'saving' | 'error' | 'loading';

interface CloudProjectsModalProps {
  open: boolean;
  onClose: () => void;
  userEmail: string;
  currentProjectId: string;
  currentSchoolName: string;
  syncStatus: SyncStatus;
  syncError: string | null;
  cloudProjects: CloudProjectMeta[];
  loadingList: boolean;
  onRefreshList: () => void;
  onSyncNow: () => void;
  onOpenProject: (projectId: string) => void;
  onCreateFromPreset: (presetId: string, customName: string) => void;
  onDuplicateCurrent: (newName: string) => void;
  onDeleteProject: (projectId: string) => void;
  onSignOut: () => void;
}

export const CloudProjectsModal: React.FC<CloudProjectsModalProps> = ({
  open,
  onClose,
  userEmail,
  currentProjectId,
  currentSchoolName,
  syncStatus,
  syncError,
  cloudProjects,
  loadingList,
  onRefreshList,
  onSyncNow,
  onOpenProject,
  onCreateFromPreset,
  onDuplicateCurrent,
  onDeleteProject,
  onSignOut,
}) => {
  const [newName, setNewName] = useState('');
  const [presetId, setPresetId] = useState(SAMPLE_PRESETS[0].id);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quản lý tài khoản và dữ liệu đám mây Firebase"
        className="modal-card wide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h3 className="modal-title">
            <Cloud size={18} style={{ color: 'var(--accent)' }} />
            <span>Tài khoản & Dữ liệu Đám mây (Firebase)</span>
          </h3>
          <button type="button" className="btn btn-icon btn-ghost" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Account Summary Banner */}
          <div
            className="panel"
            style={{
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              background: 'var(--bg-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <UserCircle2 size={28} style={{ color: 'var(--accent)' }} />
              <div>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{userEmail}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  {syncStatus === 'synced' && <span className="badge badge-success">Đã đồng bộ Firebase</span>}
                  {syncStatus === 'saving' && <span className="badge badge-accent">Đang lưu lên Firebase...</span>}
                  {syncStatus === 'loading' && <span className="badge badge-accent">Đang tải dữ liệu...</span>}
                  {syncStatus === 'error' && (
                    <span className="badge badge-danger">
                      <CloudOff size={11} /> Lỗi đồng bộ
                    </span>
                  )}
                  <span>• Dự án đang mở: <strong>{currentSchoolName}</strong></span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn btn-sm btn-soft" onClick={onSyncNow}>
                <RefreshCw size={13} />
                <span>Lưu ngay</span>
              </button>
              <button type="button" className="btn btn-sm btn-danger" onClick={onSignOut}>
                <LogOut size={13} />
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>

          {syncError && (
            <div className="login-alert error" role="alert">
              <span>{syncError}</span>
            </div>
          )}

          {/* Create / Duplicate Project */}
          <div className="panel" style={{ padding: 12 }}>
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>Tạo mới hoặc Nhân bản Dự án TKB trên Cloud</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                className="input input-sm"
                style={{ flex: 1, minWidth: 180 }}
                placeholder="Tên trường / Học kỳ (VD: THPT Chu Văn An - HK2)..."
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <select className="select select-sm" value={presetId} onChange={(e) => setPresetId(e.target.value)}>
                {SAMPLE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    Mẫu: {p.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  onCreateFromPreset(presetId, newName.trim());
                  setNewName('');
                }}
              >
                <Plus size={13} />
                <span>Tạo dự án mới</span>
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  onDuplicateCurrent(newName.trim() || `${currentSchoolName} (Bản sao)`);
                  setNewName('');
                }}
              >
                <Copy size={13} />
                <span>Nhân bản đang mở</span>
              </button>
            </div>
          </div>

          {/* Cloud Projects List */}
          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">Danh sách Dự án TKB của tài khoản ({cloudProjects.length})</span>
              <button type="button" className="btn btn-sm btn-ghost" onClick={onRefreshList} disabled={loadingList}>
                <RefreshCw size={13} />
                <span>Làm mới</span>
              </button>
            </div>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tên trường / Dự án</th>
                    <th>Năm học / HK</th>
                    <th>Quy mô</th>
                    <th>Chất lượng</th>
                    <th>Cập nhật</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {cloudProjects.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="empty-state">
                        {loadingList
                          ? 'Đang tải danh sách dự án từ Firebase...'
                          : 'Chưa có dự án nào trên đám mây. Nhấn "Lưu ngay" để đồng bộ dự án hiện tại.'}
                      </td>
                    </tr>
                  ) : (
                    cloudProjects.map((meta) => {
                      const isCurrent = meta.id === currentProjectId;
                      return (
                        <tr key={meta.id}>
                          <td style={{ fontWeight: 700 }}>
                            {meta.schoolName}{' '}
                            {isCurrent && <span className="badge badge-accent">Đang mở</span>}
                          </td>
                          <td style={{ fontSize: 12 }}>
                            {meta.academicYear} {meta.semester ? `• ${meta.semester}` : ''}
                          </td>
                          <td style={{ fontSize: 12 }}>
                            {meta.classCount} lớp • {meta.teacherCount} GV
                          </td>
                          <td>
                            <span className="badge badge-success">
                              {meta.placedPercent}% • {meta.qualityScore}đ
                            </span>
                          </td>
                          <td style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {new Date(meta.updatedAt).toLocaleString('vi-VN')}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 5 }}>
                              {!isCurrent && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-soft"
                                  onClick={() => onOpenProject(meta.id)}
                                >
                                  <FolderOpen size={12} />
                                  <span>Mở</span>
                                </button>
                              )}
                              {cloudProjects.length > 1 && (
                                <button
                                  type="button"
                                  className="btn btn-icon btn-ghost"
                                  title="Xóa dự án này khỏi Firebase"
                                  onClick={() => onDeleteProject(meta.id)}
                                >
                                  <Trash2 size={14} style={{ color: 'var(--danger)' }} />
                                </button>
                              )}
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
        </div>
      </div>
    </div>
  );
};
