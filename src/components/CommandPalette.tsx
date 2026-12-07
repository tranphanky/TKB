import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarRange,
  Download,
  GraduationCap,
  Search,
  Sparkles,
  User,
  Wand2,
  Zap,
} from 'lucide-react';
import type { ProjectData } from '../types/schedule';
import type { AppSection } from './TopBar';

interface CommandItem {
  id: string;
  group: string;
  label: string;
  sub?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  project: ProjectData;
  onNavigateSection: (s: AppSection) => void;
  onJumpEntity: (type: 'class' | 'teacher' | 'room', id: string) => void;
  onRunAutoSchedule: () => void;
  onRunQuickOptimize: () => void;
  onExportExcel: () => void;
  onExportWebsite: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  project,
  onNavigateSection,
  onJumpEntity,
  onRunAutoSchedule,
  onRunQuickOptimize,
  onExportExcel,
  onExportWebsite,
}) => {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const actions: CommandItem[] = [
      {
        id: 'act-auto',
        group: 'Lệnh nhanh',
        label: 'Soạn thảo TKB tự động (Auto-Schedule)',
        sub: 'Tự động xếp 100% thời khóa biểu theo ràng buộc',
        icon: <Zap size={15} />,
        run: onRunAutoSchedule,
      },
      {
        id: 'act-opt',
        group: 'Lệnh nhanh',
        label: 'Tối ưu TKB tự động 5 bước',
        sub: 'Xóa tiết trống giáo viên, hạn chế buổi 1 tiết, cân bằng tiết 1/5',
        icon: <Sparkles size={15} />,
        run: onRunQuickOptimize,
      },
      {
        id: 'act-excel',
        group: 'Xuất bản',
        label: 'Xuất Thời khóa biểu ra Excel (.xlsx)',
        sub: 'Gồm TKB toàn trường, từng tổ chuyên môn, PCGD & thống kê',
        icon: <Download size={15} />,
        run: onExportExcel,
      },
      {
        id: 'act-web',
        group: 'Xuất bản',
        label: 'Xuất Website TKB HTML độc lập',
        sub: 'Chạy offline trên điện thoại hoặc đăng lên Netlify / web trường',
        icon: <Wand2 size={15} />,
        run: onExportWebsite,
      },
      {
        id: 'nav-data',
        group: 'Chuyển khu vực',
        label: 'Bước 1: Quản lý Dữ liệu & Bảng PCGD',
        icon: <CalendarRange size={15} />,
        run: () => onNavigateSection('data'),
      },
      {
        id: 'nav-cons',
        group: 'Chuyển khu vực',
        label: 'Bước 2: Thiết lập Ràng buộc & Tiết nghỉ',
        icon: <CalendarRange size={15} />,
        run: () => onNavigateSection('constraints'),
      },
      {
        id: 'nav-wb',
        group: 'Chuyển khu vực',
        label: 'Bước 3: Bàn soạn thảo TKB (4 khung & Toàn trường)',
        icon: <CalendarRange size={15} />,
        run: () => onNavigateSection('workbench'),
      },
      {
        id: 'nav-an',
        group: 'Chuyển khu vực',
        label: 'Bước 4: Thống kê, Tìm GV Dạy thay & Dự giờ',
        icon: <CalendarRange size={15} />,
        run: () => onNavigateSection('analytics'),
      },
      {
        id: 'nav-ex',
        group: 'Chuyển khu vực',
        label: 'Bước 5: In ấn, Xuất Excel/Word/Web & Gửi Zalo/Email',
        icon: <CalendarRange size={15} />,
        run: () => onNavigateSection('export'),
      },
    ];

    const classes: CommandItem[] = project.classes.map((c) => ({
      id: `cls-${c.id}`,
      group: 'Lớp học',
      label: `Xem TKB lớp ${c.name}`,
      sub: c.session === 'both' ? 'Học 2 buổi' : c.session === 'morning' ? 'Buổi sáng' : 'Buổi chiều',
      icon: <GraduationCap size={15} />,
      run: () => onJumpEntity('class', c.id),
    }));

    const teachers: CommandItem[] = project.teachers.map((t) => ({
      id: `tch-${t.id}`,
      group: 'Giáo viên',
      label: `Xem TKB ${t.code} — ${t.name}`,
      sub: t.department,
      icon: <User size={15} />,
      run: () => onJumpEntity('teacher', t.id),
    }));

    const rooms: CommandItem[] = project.rooms.map((r) => ({
      id: `rm-${r.id}`,
      group: 'Phòng học',
      label: `Xem lịch phòng ${r.code} (${r.name})`,
      sub: `Sức chứa ${r.capacityClasses} lớp/tiết`,
      icon: <Building2 size={15} />,
      run: () => onJumpEntity('room', r.id),
    }));

    const all = [...actions, ...classes, ...teachers, ...rooms];
    if (!query.trim()) return all.slice(0, 14);
    const q = query.toLowerCase();
    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.sub && item.sub.toLowerCase().includes(q)) ||
        item.group.toLowerCase().includes(q),
    );
  }, [
    project,
    query,
    onRunAutoSchedule,
    onRunQuickOptimize,
    onExportExcel,
    onExportWebsite,
    onNavigateSection,
    onJumpEntity,
  ]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && items[activeIdx]) {
      e.preventDefault();
      items[activeIdx].run();
      onClose();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Bảng lối tắt nhanh"
        className="modal-card cmd-card"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="cmd-input-row">
          <Search size={17} style={{ color: 'var(--text-muted)' }} />
          <input
            autoFocus
            className="cmd-input"
            placeholder="Tìm lớp, GV, phòng hoặc lệnh (VD: Tối ưu, 10A1)..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
          />
          <span className="kbd-hint">ESC</span>
        </div>
        <div className="cmd-list">
          {items.length === 0 ? (
            <div className="empty-state" style={{ padding: 24 }}>
              Không tìm thấy mục phù hợp với “{query}”.
            </div>
          ) : (
            items.map((item, i) => (
              <button
                key={item.id}
                type="button"
                className={`cmd-item ${i === activeIdx ? 'active' : ''}`}
                onMouseEnter={() => setActiveIdx(i)}
                onClick={() => {
                  item.run();
                  onClose();
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span style={{ color: 'var(--accent)', display: 'inline-flex' }}>{item.icon}</span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{item.label}</div>
                    {item.sub && (
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.sub}
                      </div>
                    )}
                  </div>
                </div>
                <span className="badge">{item.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
