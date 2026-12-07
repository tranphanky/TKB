import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Download,
  FileSpreadsheet,
  FolderGit2,
  GraduationCap,
  Layers,
  Plus,
  Save,
  School,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  DAYS,
  type DiagnosticIssue,
  PERIODS,
  type ProjectData,
  type SlotKey,
  type TeachingAssignment,
  makeSlotKey,
} from '../types/schedule';
import { downloadExcelTemplate, importFromExcel } from '../utils/excel';
import { exportProjectJson, mergeBranchProject } from '../utils/storage';

type DataTab = 'info' | 'classes' | 'teachers' | 'subjects' | 'rooms' | 'exceptions' | 'pcgd';

interface DataManagerProps {
  project: ProjectData;
  issues: DiagnosticIssue[];
  onChangeProject: (updater: (prev: ProjectData) => ProjectData, toastMsg?: string) => void;
  onGoNext: () => void;
  onToast: (msg: string) => void;
}

export const DataManager: React.FC<DataManagerProps> = ({
  project,
  issues,
  onChangeProject,
  onGoNext,
  onToast,
}) => {
  const [tab, setTab] = useState<DataTab>('pcgd');
  const [pcgdFilterClass, setPcgdFilterClass] = useState<string>('all');
  const [pcgdFilterTeacher, setPcgdFilterTeacher] = useState<string>('all');
  const [newPcgdClassIds, setNewPcgdClassIds] = useState<string[]>([project.classes[0]?.id ?? '']);
  const [newPcgdTeacherId, setNewPcgdTeacherId] = useState<string>(project.teachers[0]?.id ?? '');
  const [newPcgdSubjectId, setNewPcgdSubjectId] = useState<string>(project.subjects[0]?.id ?? '');
  const [newPcgdPeriods, setNewPcgdPeriods] = useState<number>(2);
  const [newPcgdRoomId, setNewPcgdRoomId] = useState<string>('');
  const [newPcgdComposite, setNewPcgdComposite] = useState<boolean>(false);

  const excelInputRef = useRef<HTMLInputElement>(null);
  const jsonOpenRef = useRef<HTMLInputElement>(null);
  const jsonMergeRef = useRef<HTMLInputElement>(null);

  const pcgdIssues = issues.filter((i) => i.category === 'pcgd');

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { project: updated, summary } = await importFromExcel(file, project);
      onChangeProject(() => updated, summary);
    } catch {
      onToast('Không thể đọc file Excel. Vui lòng dùng đúng file mẫu SmartTKB.');
    }
    e.target.value = '';
  };

  const handleOpenJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as ProjectData;
      if (!parsed.classes || !parsed.teachers) throw new Error('Invalid');
      onChangeProject(() => parsed, `Đã mở dự án "${parsed.schoolInfo.schoolName}".`);
    } catch {
      onToast('File dự án .json không hợp lệ.');
    }
    e.target.value = '';
  };

  const handleMergeJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const incoming = JSON.parse(await file.text()) as ProjectData;
      if (!incoming.classes || !incoming.teachers) throw new Error('Invalid');
      onChangeProject(
        (prev) => mergeBranchProject(prev, incoming),
        `Đã ghép nối dữ liệu từ "${incoming.schoolInfo.schoolName}" (+${incoming.classes.length} lớp).`,
      );
    } catch {
      onToast('Không thể ghép nối file phân hiệu.');
    }
    e.target.value = '';
  };

  const handleAddPcgd = () => {
    const validClasses = newPcgdClassIds.filter(Boolean);
    if (validClasses.length === 0 || !newPcgdTeacherId || !newPcgdSubjectId) {
      onToast('Vui lòng chọn đầy đủ Lớp, Giáo viên và Môn học.');
      return;
    }
    onChangeProject((prev) => {
      const added: TeachingAssignment[] = newPcgdComposite && validClasses.length > 1
        ? [
            {
              id: `a_${Date.now()}`,
              classIds: validClasses,
              teacherIds: [newPcgdTeacherId],
              subjectId: newPcgdSubjectId,
              periodsPerWeek: newPcgdPeriods,
              roomId: newPcgdRoomId || undefined,
              isComposite: true,
            },
          ]
        : validClasses.map((cid, i) => ({
            id: `a_${Date.now()}_${i}`,
            classIds: [cid],
            teacherIds: [newPcgdTeacherId],
            subjectId: newPcgdSubjectId,
            periodsPerWeek: newPcgdPeriods,
            roomId: newPcgdRoomId || undefined,
          }));
      return { ...prev, assignments: [...prev.assignments, ...added] };
    }, `Đã thêm ${newPcgdComposite && validClasses.length > 1 ? '1 dòng PCGD ghép' : `${validClasses.length} dòng PCGD`}.`);
  };

  const filteredAssignments = project.assignments.filter((a) => {
    if (pcgdFilterClass !== 'all' && !a.classIds.includes(pcgdFilterClass)) return false;
    if (pcgdFilterTeacher !== 'all' && !a.teacherIds.includes(pcgdFilterTeacher)) return false;
    return true;
  });

  return (
    <div className="page-scroll">
      <div className="page-header">
        <div>
          <h1 className="page-title">Bước 1: Quản lý Dữ liệu & Phân công Giảng dạy</h1>
          <p className="page-subtitle">
            Nhập trực tiếp, nhập từ Excel (.xlsx) hoặc ghép nối nhiều phân hiệu. Hỗ trợ mã ánh xạ phụ cho SMAS & vnEdu.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <input ref={excelInputRef} type="file" accept=".xlsx,.xls" hidden onChange={handleExcelUpload} />
          <input ref={jsonOpenRef} type="file" accept=".json" hidden onChange={handleOpenJson} />
          <input ref={jsonMergeRef} type="file" accept=".json" hidden onChange={handleMergeJson} />

          <button type="button" className="btn btn-sm" onClick={() => downloadExcelTemplate(project)}>
            <FileSpreadsheet size={14} />
            <span>Tải mẫu Excel</span>
          </button>
          <button type="button" className="btn btn-sm" onClick={() => excelInputRef.current?.click()}>
            <Upload size={14} />
            <span>Nhập Excel</span>
          </button>
          <button type="button" className="btn btn-sm" onClick={() => exportProjectJson(project)}>
            <Save size={14} />
            <span>Lưu .json</span>
          </button>
          <button type="button" className="btn btn-sm" onClick={() => jsonOpenRef.current?.click()}>
            <Download size={14} />
            <span>Mở .json</span>
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => jsonMergeRef.current?.click()}
            title="Ghép nối file dự án của phân hiệu khác vào dự án hiện tại"
          >
            <FolderGit2 size={14} />
            <span>Ghép phân hiệu</span>
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onGoNext}>
            <span>Tiếp: Ràng buộc →</span>
          </button>
        </div>
      </div>

      {pcgdIssues.length > 0 && (
        <div
          className="panel"
          style={{
            marginBottom: 14,
            borderColor: 'var(--warning-border)',
            background: 'var(--warning-bg)',
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--warning)', fontWeight: 600 }}>
            <AlertCircle size={16} />
            <span>Phát hiện {pcgdIssues.length} lưu ý trong bảng phân công giảng dạy (xem chi tiết ở bảng Chẩn đoán bên phải).</span>
          </div>
        </div>
      )}

      <div className="sub-tabs">
        <button type="button" className={`sub-tab ${tab === 'pcgd' ? 'active' : ''}`} onClick={() => setTab('pcgd')}>
          <Layers size={14} />
          <span>Bảng PCGD & Ghép ({project.assignments.length})</span>
        </button>
        <button type="button" className={`sub-tab ${tab === 'classes' ? 'active' : ''}`} onClick={() => setTab('classes')}>
          <GraduationCap size={14} />
          <span>Lớp học ({project.classes.length})</span>
        </button>
        <button type="button" className={`sub-tab ${tab === 'teachers' ? 'active' : ''}`} onClick={() => setTab('teachers')}>
          <Users size={14} />
          <span>Giáo viên ({project.teachers.length})</span>
        </button>
        <button type="button" className={`sub-tab ${tab === 'subjects' ? 'active' : ''}`} onClick={() => setTab('subjects')}>
          <Sparkles size={14} />
          <span>Môn học ({project.subjects.length})</span>
        </button>
        <button type="button" className={`sub-tab ${tab === 'rooms' ? 'active' : ''}`} onClick={() => setTab('rooms')}>
          <Building2 size={14} />
          <span>Phòng học ({project.rooms.length})</span>
        </button>
        <button type="button" className={`sub-tab ${tab === 'exceptions' ? 'active' : ''}`} onClick={() => setTab('exceptions')}>
          <AlertCircle size={14} />
          <span>Ngoại lệ ({project.exceptions.length})</span>
        </button>
        <button type="button" className={`sub-tab ${tab === 'info' ? 'active' : ''}`} onClick={() => setTab('info')}>
          <School size={14} />
          <span>Thông tin trường</span>
        </button>
      </div>

      {/* TAB: THÔNG TIN CHUNG */}
      {tab === 'info' && (
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">Thông tin chung nhà trường & Học kỳ</span>
          </div>
          <div className="panel-body">
            <div className="form-grid">
              <div className="field">
                <label>Tên trường học</label>
                <input
                  className="input"
                  value={project.schoolInfo.schoolName}
                  onChange={(e) =>
                    onChangeProject((p) => ({ ...p, schoolInfo: { ...p.schoolInfo, schoolName: e.target.value } }))
                  }
                />
              </div>
              <div className="field">
                <label>Cơ quan chủ quản (Sở / Phòng GD&ĐT)</label>
                <input
                  className="input"
                  value={project.schoolInfo.departmentName}
                  onChange={(e) =>
                    onChangeProject((p) => ({ ...p, schoolInfo: { ...p.schoolInfo, departmentName: e.target.value } }))
                  }
                />
              </div>
              <div className="field">
                <label>Cấp học</label>
                <select
                  className="select"
                  value={project.schoolInfo.schoolLevel}
                  onChange={(e) =>
                    onChangeProject((p) => ({
                      ...p,
                      schoolInfo: { ...p.schoolInfo, schoolLevel: e.target.value as ProjectData['schoolInfo']['schoolLevel'] },
                    }))
                  }
                >
                  <option value="TIEU_HOC">Tiểu học (Ưu tiên vị học sinh)</option>
                  <option value="THCS">Trung học cơ sở (THCS)</option>
                  <option value="THPT">Trung học phổ thông (THPT)</option>
                  <option value="GDTX">Giáo dục thường xuyên (GDTX)</option>
                </select>
              </div>
              <div className="field">
                <label>Năm học</label>
                <input
                  className="input"
                  value={project.schoolInfo.academicYear}
                  onChange={(e) =>
                    onChangeProject((p) => ({ ...p, schoolInfo: { ...p.schoolInfo, academicYear: e.target.value } }))
                  }
                />
              </div>
              <div className="field">
                <label>Học kỳ</label>
                <input
                  className="input"
                  value={project.schoolInfo.semester}
                  onChange={(e) =>
                    onChangeProject((p) => ({ ...p, schoolInfo: { ...p.schoolInfo, semester: e.target.value } }))
                  }
                />
              </div>
              <div className="field">
                <label>Ngày áp dụng TKB</label>
                <input
                  type="date"
                  className="input"
                  value={project.schoolInfo.effectiveDate}
                  onChange={(e) =>
                    onChangeProject((p) => ({ ...p, schoolInfo: { ...p.schoolInfo, effectiveDate: e.target.value } }))
                  }
                />
              </div>
              <div className="field">
                <label>Hiệu trưởng (Ký tên khi in)</label>
                <input
                  className="input"
                  value={project.schoolInfo.principalName}
                  onChange={(e) =>
                    onChangeProject((p) => ({ ...p, schoolInfo: { ...p.schoolInfo, principalName: e.target.value } }))
                  }
                />
              </div>
              <div className="field">
                <label>Danh sách cơ sở / địa điểm (cách nhau dấu phẩy)</label>
                <input
                  className="input"
                  value={project.schoolInfo.locations.join(', ')}
                  onChange={(e) =>
                    onChangeProject((p) => ({
                      ...p,
                      schoolInfo: {
                        ...p.schoolInfo,
                        locations: e.target.value
                          .split(',')
                          .map((x) => x.trim())
                          .filter(Boolean),
                      },
                    }))
                  }
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: LỚP HỌC */}
      {tab === 'classes' && (
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">Danh sách Lớp học ({project.classes.length})</span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                onChangeProject(
                  (p) => ({
                    ...p,
                    classes: [
                      ...p.classes,
                      {
                        id: `cls_${Date.now()}`,
                        name: `Lớp ${p.classes.length + 1}`,
                        gradeId: p.grades[0]?.id ?? '',
                        session: 'morning',
                        location: p.schoolInfo.locations[0] ?? 'Cơ sở chính',
                      },
                    ],
                  }),
                  'Đã thêm lớp học mới.',
                )
              }
            >
              <Plus size={14} />
              <span>Thêm lớp học</span>
            </button>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tên lớp</th>
                  <th>Tên lớp 2 (SMAS/vnEdu)</th>
                  <th>Khối</th>
                  <th>Ca học</th>
                  <th>Giáo viên chủ nhiệm</th>
                  <th>Địa điểm</th>
                  <th>Tổng tiết PCGD</th>
                  <th style={{ width: 52 }}></th>
                </tr>
              </thead>
              <tbody>
                {project.classes.map((cls) => {
                  const totalPeriods = project.assignments
                    .filter((a) => a.classIds.includes(cls.id))
                    .reduce((s, a) => s + a.periodsPerWeek, 0);
                  return (
                    <tr key={cls.id}>
                      <td>
                        <input
                          className="input input-sm"
                          style={{ width: 90, fontWeight: 700 }}
                          value={cls.name}
                          onChange={(e) =>
                            onChangeProject((p) => ({
                              ...p,
                              classes: p.classes.map((c) => (c.id === cls.id ? { ...c, name: e.target.value } : c)),
                            }))
                          }
                        />
                      </td>
                      <td>
                        <input
                          className="input input-sm"
                          style={{ width: 96 }}
                          placeholder="Mã xuất..."
                          value={cls.alias2 ?? ''}
                          onChange={(e) =>
                            onChangeProject((p) => ({
                              ...p,
                              classes: p.classes.map((c) => (c.id === cls.id ? { ...c, alias2: e.target.value } : c)),
                            }))
                          }
                        />
                      </td>
                      <td>
                        <select
                          className="select select-sm"
                          value={cls.gradeId}
                          onChange={(e) =>
                            onChangeProject((p) => ({
                              ...p,
                              classes: p.classes.map((c) => (c.id === cls.id ? { ...c, gradeId: e.target.value } : c)),
                            }))
                          }
                        >
                          {project.grades.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className="select select-sm"
                          value={cls.session}
                          onChange={(e) =>
                            onChangeProject((p) => ({
                              ...p,
                              classes: p.classes.map((c) =>
                                c.id === cls.id ? { ...c, session: e.target.value as typeof cls.session } : c,
                              ),
                            }))
                          }
                        >
                          <option value="morning">1 buổi (Sáng)</option>
                          <option value="afternoon">1 buổi (Chiều)</option>
                          <option value="both">2 buổi (Sáng & Chiều)</option>
                        </select>
                      </td>
                      <td>
                        <select
                          className="select select-sm"
                          value={cls.homeroomTeacherId ?? ''}
                          onChange={(e) =>
                            onChangeProject((p) => ({
                              ...p,
                              classes: p.classes.map((c) =>
                                c.id === cls.id ? { ...c, homeroomTeacherId: e.target.value || undefined } : c,
                              ),
                            }))
                          }
                        >
                          <option value="">— Chưa chọn —</option>
                          {project.teachers.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.code} ({t.name})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          className="input input-sm"
                          style={{ width: 120 }}
                          value={cls.location}
                          onChange={(e) =>
                            onChangeProject((p) => ({
                              ...p,
                              classes: p.classes.map((c) => (c.id === cls.id ? { ...c, location: e.target.value } : c)),
                            }))
                          }
                        />
                      </td>
                      <td>
                        <span className="badge badge-accent">{totalPeriods} tiết</span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-icon btn-ghost"
                          onClick={() =>
                            onChangeProject(
                              (p) => ({
                                ...p,
                                classes: p.classes.filter((c) => c.id !== cls.id),
                                assignments: p.assignments.filter((a) => !a.classIds.includes(cls.id)),
                              }),
                              `Đã xóa lớp ${cls.name}.`,
                            )
                          }
                        >
                          <Trash2 size={14} style={{ color: 'var(--danger)' }} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: GIÁO VIÊN */}
      {tab === 'teachers' && (
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">Danh sách Giáo viên & Tổ chuyên môn ({project.teachers.length})</span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                onChangeProject(
                  (p) => ({
                    ...p,
                    teachers: [
                      ...p.teachers,
                      {
                        id: `gv_${Date.now()}`,
                        code: `GV.${p.teachers.length + 1}`,
                        name: `Giáo viên mới ${p.teachers.length + 1}`,
                        department: 'Toán - Tin',
                      },
                    ],
                  }),
                  'Đã thêm giáo viên mới.',
                )
              }
            >
              <Plus size={14} />
              <span>Thêm giáo viên</span>
            </button>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã hiển thị</th>
                  <th>Mã GV 2</th>
                  <th>Họ và tên</th>
                  <th>Tổ chuyên môn</th>
                  <th>Kiêm nhiệm / Tiết QĐ</th>
                  <th>Email</th>
                  <th>Tổng tiết</th>
                  <th style={{ width: 52 }}></th>
                </tr>
              </thead>
              <tbody>
                {project.teachers.map((t) => {
                  const total = project.assignments
                    .filter((a) => a.teacherIds.includes(t.id))
                    .reduce((s, a) => s + a.periodsPerWeek, 0);
                  return (
                    <tr key={t.id}>
                      <td>
                        <input
                          className="input input-sm"
                          style={{ width: 90, fontWeight: 700 }}
                          value={t.code}
                          onChange={(e) =>
                            onChangeProject((p) => ({
                              ...p,
                              teachers: p.teachers.map((x) => (x.id === t.id ? { ...x, code: e.target.value } : x)),
                            }))
                          }
                        />
                      </td>
                      <td>
                        <input
                          className="input input-sm"
                          style={{ width: 80 }}
                          placeholder="SMAS..."
                          value={t.alias2 ?? ''}
                          onChange={(e) =>
                            onChangeProject((p) => ({
                              ...p,
                              teachers: p.teachers.map((x) => (x.id === t.id ? { ...x, alias2: e.target.value } : x)),
                            }))
                          }
                        />
                      </td>
                      <td>
                        <input
                          className="input input-sm"
                          style={{ width: 170 }}
                          value={t.name}
                          onChange={(e) =>
                            onChangeProject((p) => ({
                              ...p,
                              teachers: p.teachers.map((x) => (x.id === t.id ? { ...x, name: e.target.value } : x)),
                            }))
                          }
                        />
                      </td>
                      <td>
                        <input
                          className="input input-sm"
                          style={{ width: 130 }}
                          value={t.department}
                          onChange={(e) =>
                            onChangeProject((p) => ({
                              ...p,
                              teachers: p.teachers.map((x) => (x.id === t.id ? { ...x, department: e.target.value } : x)),
                            }))
                          }
                        />
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <input
                            className="input input-sm"
                            style={{ width: 110 }}
                            placeholder="Chức vụ..."
                            value={t.concurrentRole ?? ''}
                            onChange={(e) =>
                              onChangeProject((p) => ({
                                ...p,
                                teachers: p.teachers.map((x) =>
                                  x.id === t.id ? { ...x, concurrentRole: e.target.value } : x,
                                ),
                              }))
                            }
                          />
                          <input
                            type="number"
                            min={0}
                            max={15}
                            className="input input-sm"
                            style={{ width: 52 }}
                            value={t.concurrentPeriods ?? 0}
                            onChange={(e) =>
                              onChangeProject((p) => ({
                                ...p,
                                teachers: p.teachers.map((x) =>
                                  x.id === t.id ? { ...x, concurrentPeriods: Number(e.target.value) || 0 } : x,
                                ),
                              }))
                            }
                          />
                        </div>
                      </td>
                      <td>
                        <input
                          className="input input-sm"
                          style={{ width: 170 }}
                          placeholder="email@truong.edu.vn"
                          value={t.email ?? ''}
                          onChange={(e) =>
                            onChangeProject((p) => ({
                              ...p,
                              teachers: p.teachers.map((x) => (x.id === t.id ? { ...x, email: e.target.value } : x)),
                            }))
                          }
                        />
                      </td>
                      <td>
                        <span className="badge badge-accent">{total}t</span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-icon btn-ghost"
                          onClick={() =>
                            onChangeProject(
                              (p) => ({
                                ...p,
                                teachers: p.teachers.filter((x) => x.id !== t.id),
                                assignments: p.assignments.filter((a) => !a.teacherIds.includes(t.id)),
                              }),
                              `Đã xóa giáo viên ${t.code}.`,
                            )
                          }
                        >
                          <Trash2 size={14} style={{ color: 'var(--danger)' }} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: MÔN HỌC & NHÓM MÔN */}
      {tab === 'subjects' && (
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">Danh mục Môn học, Màu sắc & Nhóm môn ({project.subjects.length})</span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                onChangeProject(
                  (p) => ({
                    ...p,
                    subjects: [
                      ...p.subjects,
                      {
                        id: `m_${Date.now()}`,
                        code: `Môn ${p.subjects.length + 1}`,
                        name: `Môn học mới`,
                        hasLessonPlan: true,
                        color: '#0D9488',
                      },
                    ],
                  }),
                  'Đã thêm môn học mới.',
                )
              }
            >
              <Plus size={14} />
              <span>Thêm môn học</span>
            </button>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Màu</th>
                  <th>Mã môn</th>
                  <th>Mã môn 2 (SMAS)</th>
                  <th>Tên đầy đủ</th>
                  <th>Nhóm môn học</th>
                  <th>Có giáo án</th>
                  <th style={{ width: 52 }}></th>
                </tr>
              </thead>
              <tbody>
                {project.subjects.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <input
                        type="color"
                        value={s.color ?? '#0D9488'}
                        style={{ width: 28, height: 24, border: 'none', background: 'transparent', cursor: 'pointer' }}
                        onChange={(e) =>
                          onChangeProject((p) => ({
                            ...p,
                            subjects: p.subjects.map((x) => (x.id === s.id ? { ...x, color: e.target.value } : x)),
                          }))
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="input input-sm"
                        style={{ width: 96, fontWeight: 700 }}
                        value={s.code}
                        onChange={(e) =>
                          onChangeProject((p) => ({
                            ...p,
                            subjects: p.subjects.map((x) => (x.id === s.id ? { ...x, code: e.target.value } : x)),
                          }))
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="input input-sm"
                        style={{ width: 96 }}
                        value={s.alias2 ?? ''}
                        onChange={(e) =>
                          onChangeProject((p) => ({
                            ...p,
                            subjects: p.subjects.map((x) => (x.id === s.id ? { ...x, alias2: e.target.value } : x)),
                          }))
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="input input-sm"
                        style={{ width: 190 }}
                        value={s.name}
                        onChange={(e) =>
                          onChangeProject((p) => ({
                            ...p,
                            subjects: p.subjects.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)),
                          }))
                        }
                      />
                    </td>
                    <td>
                      <select
                        className="select select-sm"
                        value={s.groupId ?? ''}
                        onChange={(e) =>
                          onChangeProject((p) => ({
                            ...p,
                            subjects: p.subjects.map((x) =>
                              x.id === s.id ? { ...x, groupId: e.target.value || undefined } : x,
                            ),
                          }))
                        }
                      >
                        <option value="">— Không nhóm —</option>
                        {project.subjectGroups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        checked={s.hasLessonPlan}
                        onChange={(e) =>
                          onChangeProject((p) => ({
                            ...p,
                            subjects: p.subjects.map((x) =>
                              x.id === s.id ? { ...x, hasLessonPlan: e.target.checked } : x,
                            ),
                          }))
                        }
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-icon btn-ghost"
                        onClick={() =>
                          onChangeProject(
                            (p) => ({
                              ...p,
                              subjects: p.subjects.filter((x) => x.id !== s.id),
                            }),
                            `Đã xóa môn ${s.code}.`,
                          )
                        }
                      >
                        <Trash2 size={14} style={{ color: 'var(--danger)' }} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: PHÒNG HỌC */}
      {tab === 'rooms' && (
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">Phòng học bộ môn & Sân bãi ({project.rooms.length})</span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                onChangeProject(
                  (p) => ({
                    ...p,
                    rooms: [
                      ...p.rooms,
                      {
                        id: `r_${Date.now()}`,
                        code: `P.${p.rooms.length + 1}`,
                        name: `Phòng bộ môn ${p.rooms.length + 1}`,
                        capacityClasses: 1,
                        location: p.schoolInfo.locations[0] ?? 'Cơ sở chính',
                      },
                    ],
                  }),
                  'Đã thêm phòng học mới.',
                )
              }
            >
              <Plus size={14} />
              <span>Thêm phòng học</span>
            </button>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã phòng</th>
                  <th>Mã phòng 2</th>
                  <th>Tên phòng</th>
                  <th>Sức chứa (lớp/tiết)</th>
                  <th>Địa điểm</th>
                  <th style={{ width: 52 }}></th>
                </tr>
              </thead>
              <tbody>
                {project.rooms.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <input
                        className="input input-sm"
                        style={{ width: 100, fontWeight: 700 }}
                        value={r.code}
                        onChange={(e) =>
                          onChangeProject((p) => ({
                            ...p,
                            rooms: p.rooms.map((x) => (x.id === r.id ? { ...x, code: e.target.value } : x)),
                          }))
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="input input-sm"
                        style={{ width: 90 }}
                        value={r.alias2 ?? ''}
                        onChange={(e) =>
                          onChangeProject((p) => ({
                            ...p,
                            rooms: p.rooms.map((x) => (x.id === r.id ? { ...x, alias2: e.target.value } : x)),
                          }))
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="input input-sm"
                        style={{ width: 210 }}
                        value={r.name}
                        onChange={(e) =>
                          onChangeProject((p) => ({
                            ...p,
                            rooms: p.rooms.map((x) => (x.id === r.id ? { ...x, name: e.target.value } : x)),
                          }))
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        className="input input-sm"
                        style={{ width: 70 }}
                        value={r.capacityClasses}
                        onChange={(e) =>
                          onChangeProject((p) => ({
                            ...p,
                            rooms: p.rooms.map((x) =>
                              x.id === r.id ? { ...x, capacityClasses: Math.max(1, Number(e.target.value) || 1) } : x,
                            ),
                          }))
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="input input-sm"
                        value={r.location}
                        onChange={(e) =>
                          onChangeProject((p) => ({
                            ...p,
                            rooms: p.rooms.map((x) => (x.id === r.id ? { ...x, location: e.target.value } : x)),
                          }))
                        }
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-icon btn-ghost"
                        onClick={() =>
                          onChangeProject((p) => ({
                            ...p,
                            rooms: p.rooms.filter((x) => x.id !== r.id),
                          }))
                        }
                      >
                        <Trash2 size={14} style={{ color: 'var(--danger)' }} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: NGOẠI LỆ */}
      {tab === 'exceptions' && (
        <div className="panel">
          <div className="panel-head">
            <span className="panel-title">Tiết Ngoại lệ (Chào cờ, Họp tổ, Sinh hoạt Đội/Đoàn...)</span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                onChangeProject(
                  (p) => ({
                    ...p,
                    exceptions: [
                      ...p.exceptions,
                      {
                        id: `exc_${Date.now()}`,
                        code: 'Họp tổ',
                        name: 'Sinh hoạt chuyên môn',
                        showOnTimetable: true,
                        countsAsPeriod: true,
                        targetType: 'teacher',
                        targetIds: p.teachers.slice(0, 2).map((t) => t.id),
                        slots: [makeSlotKey(3, 4)],
                      },
                    ],
                  }),
                  'Đã thêm ngoại lệ mới.',
                )
              }
            >
              <Plus size={14} />
              <span>Thêm ngoại lệ</span>
            </button>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {project.exceptions.map((exc) => (
              <div
                key={exc.id}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 9,
                  padding: 12,
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 12,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    className="input input-sm"
                    style={{ width: 120, fontWeight: 700, color: 'var(--exc-fg)' }}
                    value={exc.code}
                    onChange={(e) =>
                      onChangeProject((p) => ({
                        ...p,
                        exceptions: p.exceptions.map((x) => (x.id === exc.id ? { ...x, code: e.target.value } : x)),
                      }))
                    }
                  />
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5 }}>
                    <input
                      type="checkbox"
                      checked={exc.showOnTimetable}
                      onChange={(e) =>
                        onChangeProject((p) => ({
                          ...p,
                          exceptions: p.exceptions.map((x) =>
                            x.id === exc.id ? { ...x, showOnTimetable: e.target.checked } : x,
                          ),
                        }))
                      }
                    />
                    Hiển thị trên TKB
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5 }}>
                    <input
                      type="checkbox"
                      checked={exc.countsAsPeriod}
                      onChange={(e) =>
                        onChangeProject((p) => ({
                          ...p,
                          exceptions: p.exceptions.map((x) =>
                            x.id === exc.id ? { ...x, countsAsPeriod: e.target.checked } : x,
                          ),
                        }))
                      }
                    />
                    Có tiết (tô tím đậm, tính như 1 tiết)
                  </label>
                  <select
                    className="select select-sm"
                    value={exc.slots[0] ?? '0-0'}
                    onChange={(e) =>
                      onChangeProject((p) => ({
                        ...p,
                        exceptions: p.exceptions.map((x) =>
                          x.id === exc.id ? { ...x, slots: [e.target.value as SlotKey] } : x,
                        ),
                      }))
                    }
                  >
                    {DAYS.flatMap((d) =>
                      PERIODS.map((pr) => (
                        <option key={`${d.index}-${pr.index}`} value={`${d.index}-${pr.index}`}>
                          {d.label} — {pr.session === 'morning' ? 'Sáng' : 'Chiều'} Tiết {pr.display}
                        </option>
                      )),
                    )}
                  </select>
                  <span className="badge">
                    Áp dụng: {exc.targetType === 'class' ? 'Lớp' : 'GV'} ({exc.targetIds.length})
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-icon btn-ghost"
                  onClick={() =>
                    onChangeProject((p) => ({
                      ...p,
                      exceptions: p.exceptions.filter((x) => x.id !== exc.id),
                    }))
                  }
                >
                  <Trash2 size={14} style={{ color: 'var(--danger)' }} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: BẢNG PCGD & PCGD GHÉP */}
      {tab === 'pcgd' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Quick add bar */}
          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">Thêm nhanh Phân công giảng dạy (hỗ trợ chọn nhiều lớp hoặc dạy ghép)</span>
            </div>
            <div className="panel-body">
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <div className="field" style={{ minWidth: 160 }}>
                  <label>Chọn lớp (giữ Ctrl chọn nhiều)</label>
                  <select
                    multiple
                    size={2}
                    className="select select-sm"
                    value={newPcgdClassIds}
                    onChange={(e) => setNewPcgdClassIds(Array.from(e.target.selectedOptions, (o) => o.value))}
                  >
                    {project.classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Giáo viên</label>
                  <select
                    className="select select-sm"
                    value={newPcgdTeacherId}
                    onChange={(e) => setNewPcgdTeacherId(e.target.value)}
                  >
                    {project.teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} — {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Môn học</label>
                  <select
                    className="select select-sm"
                    value={newPcgdSubjectId}
                    onChange={(e) => setNewPcgdSubjectId(e.target.value)}
                  >
                    {project.subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} ({s.name})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ width: 92 }}>
                  <label>Số tiết/tuần</label>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    className="input input-sm"
                    value={newPcgdPeriods}
                    onChange={(e) => setNewPcgdPeriods(Math.max(0, Number(e.target.value) || 0))}
                  />
                </div>
                <div className="field">
                  <label>Phòng bộ môn</label>
                  <select
                    className="select select-sm"
                    value={newPcgdRoomId}
                    onChange={(e) => setNewPcgdRoomId(e.target.value)}
                  >
                    <option value="">— Phòng lớp —</option>
                    {project.rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code}
                      </option>
                    ))}
                  </select>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, paddingBottom: 7, fontSize: 12.5 }}>
                  <input
                    type="checkbox"
                    checked={newPcgdComposite}
                    onChange={(e) => setNewPcgdComposite(e.target.checked)}
                  />
                  Dạy ghép (chung tiết)
                </label>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleAddPcgd}>
                  <Plus size={14} />
                  <span>Thêm PCGD</span>
                </button>
              </div>
            </div>
          </div>

          {/* PCGD Table */}
          <div className="panel">
            <div className="panel-head">
              <span className="panel-title">Bảng Phân công Giảng dạy ({filteredAssignments.length} dòng)</span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <select
                  className="select select-sm"
                  value={pcgdFilterClass}
                  onChange={(e) => setPcgdFilterClass(e.target.value)}
                >
                  <option value="all">Tất cả lớp học</option>
                  {project.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Lớp {c.name}
                    </option>
                  ))}
                </select>
                <select
                  className="select select-sm"
                  value={pcgdFilterTeacher}
                  onChange={(e) => setPcgdFilterTeacher(e.target.value)}
                >
                  <option value="all">Tất cả giáo viên</option>
                  {project.teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} — {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="data-table-wrap" style={{ maxHeight: 460 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Lớp học</th>
                    <th>Môn học</th>
                    <th>Giáo viên</th>
                    <th>Số tiết/tuần</th>
                    <th>Phòng học</th>
                    <th>Loại</th>
                    <th style={{ width: 52 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAssignments.map((a) => {
                    const subj = project.subjects.find((s) => s.id === a.subjectId);
                    return (
                      <tr key={a.id}>
                        <td style={{ fontWeight: 700 }}>
                          {a.classIds.map((cid) => project.classes.find((c) => c.id === cid)?.name ?? cid).join(' + ')}
                        </td>
                        <td>
                          <span
                            style={{
                              display: 'inline-block',
                              width: 8,
                              height: 8,
                              borderRadius: 99,
                              background: subj?.color ?? 'var(--accent)',
                              marginRight: 6,
                            }}
                          />
                          {subj?.code ?? a.subjectId}
                        </td>
                        <td>
                          <select
                            className="select select-sm"
                            value={a.teacherIds[0] ?? ''}
                            onChange={(e) =>
                              onChangeProject((p) => ({
                                ...p,
                                assignments: p.assignments.map((x) =>
                                  x.id === a.id ? { ...x, teacherIds: [e.target.value] } : x,
                                ),
                              }))
                            }
                          >
                            {project.teachers.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.code} ({t.name})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            type="number"
                            min={0}
                            max={15}
                            className="input input-sm"
                            style={{ width: 64, fontFamily: 'var(--font-mono)', fontWeight: 700 }}
                            value={a.periodsPerWeek}
                            onChange={(e) =>
                              onChangeProject((p) => ({
                                ...p,
                                assignments: p.assignments.map((x) =>
                                  x.id === a.id ? { ...x, periodsPerWeek: Math.max(0, Number(e.target.value) || 0) } : x,
                                ),
                              }))
                            }
                          />
                        </td>
                        <td>
                          <select
                            className="select select-sm"
                            value={a.roomId ?? ''}
                            onChange={(e) =>
                              onChangeProject((p) => ({
                                ...p,
                                assignments: p.assignments.map((x) =>
                                  x.id === a.id ? { ...x, roomId: e.target.value || undefined } : x,
                                ),
                              }))
                            }
                          >
                            <option value="">—</option>
                            {project.rooms.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.code}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          {a.isComposite ? (
                            <span className="badge badge-locked">Dạy ghép</span>
                          ) : a.periodsPerWeek === 0 ? (
                            <span className="badge">0 tiết (Xen kẽ)</span>
                          ) : (
                            <span className="badge">Chuẩn</span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-icon btn-ghost"
                            onClick={() =>
                              onChangeProject((p) => ({
                                ...p,
                                assignments: p.assignments.filter((x) => x.id !== a.id),
                                placements: p.placements.filter((pl) => pl.assignmentId !== a.id),
                              }))
                            }
                          >
                            <Trash2 size={14} style={{ color: 'var(--danger)' }} />
                          </button>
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
