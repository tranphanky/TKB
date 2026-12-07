import React, { useMemo, useState } from 'react';
import { Copy, ExternalLink, FileSpreadsheet, FileText, Globe, Mail, Printer, Send } from 'lucide-react';
import type { ProjectData } from '../types/schedule';
import { exportTimetableToExcel } from '../utils/excel';
import {
  type WordExportOptions,
  buildStandaloneWebsiteHtml,
  exportStandaloneWebsite,
  exportWordDoc,
  generateNotificationMessage,
  openPrintWindow,
} from '../utils/exporters';

interface ExportCenterProps {
  project: ProjectData;
  onToast: (msg: string) => void;
}

export const ExportCenter: React.FC<ExportCenterProps> = ({ project, onToast }) => {
  // Print / Word options
  const [printScope, setPrintScope] = useState<'classes' | 'teachers' | 'rooms' | 'whole_classes' | 'whole_teachers'>('classes');
  const [paperSize, setPaperSize] = useState<WordExportOptions['paperSize']>('A4');
  const [showTeacherOnClass, setShowTeacherOnClass] = useState(true);
  const [showRoom, setShowRoom] = useState(true);
  const [useAlias2, setUseAlias2] = useState(false);

  // Excel options
  const [excelDeptSheets, setExcelDeptSheets] = useState(true);
  const [excelSession, setExcelSession] = useState<'all' | 'morning' | 'afternoon'>('all');

  // Website options
  const [webHideHeaderFooter, setWebHideHeaderFooter] = useState(false);
  const [webHideTeachers, setWebHideTeachers] = useState(false);

  // Email / Zalo composer
  const [notifType, setNotifType] = useState<'teacher' | 'class'>('teacher');
  const [notifTargetId, setNotifTargetId] = useState<string>(project.teachers[0]?.id ?? '');

  const resolvedNotifTarget = useMemo(() => {
    if (notifType === 'teacher') {
      return project.teachers.some((t) => t.id === notifTargetId) ? notifTargetId : project.teachers[0]?.id ?? '';
    }
    return project.classes.some((c) => c.id === notifTargetId) ? notifTargetId : project.classes[0]?.id ?? '';
  }, [notifType, notifTargetId, project]);

  const notifPreview = useMemo(
    () => generateNotificationMessage(project, notifType, resolvedNotifTarget),
    [project, notifType, resolvedNotifTarget],
  );

  const previewWebsiteInTab = () => {
    const html = buildStandaloneWebsiteHtml(project, {
      hideHeaderFooter: webHideHeaderFooter,
      hideTeachers: webHideTeachers,
      useAlias2,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
  };

  return (
    <div className="page-scroll">
      <div className="page-header">
        <div>
          <h1 className="page-title">Bước 5: In ấn, Xuất bản Đa định dạng & Thông báo</h1>
          <p className="page-subtitle">
            Xuất Word/PDF (A4/A5/A3), Excel nhiều sheet tương thích SMAS/vnEdu, Website HTML chạy offline/di động và thông báo Zalo/Email.
          </p>
        </div>
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '7px 12px',
            borderRadius: 8,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            fontWeight: 600,
            fontSize: 12.5,
            cursor: 'pointer',
          }}
        >
          <input type="checkbox" checked={useAlias2} onChange={(e) => setUseAlias2(e.target.checked)} />
          <span>Ánh xạ Tên 2 / Mã 2 (đồng bộ SMAS / vnEdu / CSDL ngành)</span>
        </label>
      </div>

      <div className="two-col-grid">
        {/* CARD 1: PRINT & WORD */}
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">
              <Printer size={16} />
              In ấn & Xuất File Word (.doc) chuẩn mẫu nhà trường
            </span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="form-grid">
              <div className="field">
                <label>Loại mẫu in</label>
                <select
                  className="select"
                  value={printScope}
                  onChange={(e) => setPrintScope(e.target.value as typeof printScope)}
                >
                  <option value="classes">TKB cá nhân từng Lớp học</option>
                  <option value="teachers">TKB cá nhân từng Giáo viên</option>
                  <option value="rooms">Lịch sử dụng từng Phòng học</option>
                  <option value="whole_classes">TKB Toàn trường (theo Lớp học)</option>
                  <option value="whole_teachers">TKB Toàn trường (theo Giáo viên)</option>
                </select>
              </div>
              <div className="field">
                <label>Khổ giấy</label>
                <select
                  className="select"
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value as WordExportOptions['paperSize'])}
                >
                  <option value="A4">Khổ A4 chuẩn</option>
                  <option value="A5">Khổ A5 (dán bảng lớp / sổ tay GV)</option>
                  <option value="A3">Khổ A3 ngang (TKB toàn trường)</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                <input
                  type="checkbox"
                  checked={showTeacherOnClass}
                  onChange={(e) => setShowTeacherOnClass(e.target.checked)}
                />
                Hiển thị tên giáo viên trên TKB lớp
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                <input type="checkbox" checked={showRoom} onChange={(e) => setShowRoom(e.target.checked)} />
                Hiển thị phòng học bộ môn
              </label>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() =>
                  openPrintWindow(project, printScope, {
                    paperSize,
                    showTeacherOnClass,
                    showRoom,
                    useAlias2,
                  })
                }
              >
                <Printer size={14} />
                <span>Xem trước & In / Lưu PDF</span>
              </button>
              <button
                type="button"
                className="btn btn-soft"
                onClick={() => {
                  exportWordDoc(project, printScope, { paperSize, showTeacherOnClass, showRoom, useAlias2 });
                  onToast('Đã tải file Word (.doc) chuẩn khổ giấy đã chọn.');
                }}
              >
                <FileText size={14} />
                <span>Tải file Word (.doc)</span>
              </button>
            </div>
          </div>
        </div>

        {/* CARD 2: EXCEL MULTI-SHEET */}
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">
              <FileSpreadsheet size={16} />
              Xuất Excel Đa trang (.xlsx) & Đồng bộ SMAS / vnEdu
            </span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Xuất trọn bộ file <code>.xlsx</code> không cần cài Microsoft Office, bao gồm: TKB Toàn trường theo Lớp, theo Giáo viên, Bảng PCGD và Thống kê tiết dạy PPCT.
            </p>
            <div className="field">
              <label>Lọc buổi xuất</label>
              <select
                className="select"
                value={excelSession}
                onChange={(e) => setExcelSession(e.target.value as typeof excelSession)}
              >
                <option value="all">Cả 2 buổi (Sáng & Chiều)</option>
                <option value="morning">Chỉ buổi Sáng</option>
                <option value="afternoon">Chỉ buổi Chiều</option>
              </select>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
              <input
                type="checkbox"
                checked={excelDeptSheets}
                onChange={(e) => setExcelDeptSheets(e.target.checked)}
              />
              Tách thêm mỗi Tổ chuyên môn thành 1 sheet riêng
            </label>
            <div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  exportTimetableToExcel(project, {
                    useAlias2,
                    includeDepartmentSheets: excelDeptSheets,
                    sessionFilter: excelSession,
                  });
                  onToast('Đã xuất file Excel (.xlsx) thành công!');
                }}
              >
                <FileSpreadsheet size={14} />
                <span>Tải trọn bộ Excel (.xlsx)</span>
              </button>
            </div>
          </div>
        </div>

        {/* CARD 3: STANDALONE RESPONSIVE HTML WEBSITE */}
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">
              <Globe size={16} />
              Kết xuất Website TKB Tĩnh (1 file HTML duy nhất)
            </span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Tạo trang web tra cứu thời khóa biểu tương thích điện thoại, máy tính bảng và PC. Chạy được ngay cả khi offline, dễ dàng gửi nhóm Zalo phụ huynh hoặc kéo-thả lên Netlify / cổng thông tin trường!
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                <input
                  type="checkbox"
                  checked={webHideHeaderFooter}
                  onChange={(e) => setWebHideHeaderFooter(e.target.checked)}
                />
                Ẩn Header & Footer (dùng để nhúng iframe vào website nhà trường)
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                <input
                  type="checkbox"
                  checked={webHideTeachers}
                  onChange={(e) => setWebHideTeachers(e.target.checked)}
                />
                Ẩn tab Thời khóa biểu Giáo viên (chỉ công khai TKB Lớp học)
              </label>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  exportStandaloneWebsite(project, {
                    hideHeaderFooter: webHideHeaderFooter,
                    hideTeachers: webHideTeachers,
                    useAlias2,
                  });
                  onToast('Đã xuất file Website TKB độc lập (.html)!');
                }}
              >
                <Globe size={14} />
                <span>Tải Website TKB (.html)</span>
              </button>
              <button type="button" className="btn btn-soft" onClick={previewWebsiteInTab}>
                <ExternalLink size={14} />
                <span>Mở xem thử ngay</span>
              </button>
            </div>
          </div>
        </div>

        {/* CARD 4: EMAIL & ZALO NOTIFICATION COMPOSER */}
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">
              <Send size={16} />
              Gửi Thông báo TKB qua Zalo / Email
            </span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <select
                className="select select-sm"
                value={notifType}
                onChange={(e) => setNotifType(e.target.value as 'teacher' | 'class')}
              >
                <option value="teacher">Gửi tới Giáo viên</option>
                <option value="class">Gửi tới Lớp / GVCN</option>
              </select>
              <select
                className="select select-sm"
                style={{ flex: 1 }}
                value={resolvedNotifTarget}
                onChange={(e) => setNotifTargetId(e.target.value)}
              >
                {notifType === 'teacher'
                  ? project.teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} — {t.name}
                      </option>
                    ))
                  : project.classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        Lớp {c.name}
                      </option>
                    ))}
              </select>
            </div>

            <textarea
              readOnly
              className="textarea"
              style={{ height: 155, fontFamily: 'var(--font-mono)', fontSize: 12, lineHeight: 1.5 }}
              value={notifPreview.text}
            />

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  navigator.clipboard?.writeText(notifPreview.text);
                  onToast('Đã sao chép nội dung TKB sẵn sàng dán vào Zalo!');
                }}
              >
                <Copy size={13} />
                <span>Sao chép gửi Zalo</span>
              </button>
              <a
                className="btn btn-soft btn-sm"
                style={{ textDecoration: 'none' }}
                href={`mailto:${encodeURIComponent(notifPreview.email ?? '')}?subject=${encodeURIComponent(notifPreview.subject)}&body=${encodeURIComponent(notifPreview.text)}`}
              >
                <Mail size={13} />
                <span>Gửi qua Email {notifPreview.email ? `(${notifPreview.email})` : ''}</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
