import * as XLSX from 'xlsx';
import {
  DAYS,
  PERIODS,
  type ProjectData,
  type SchoolClass,
  type Subject,
  type Teacher,
  type TeachingAssignment,
  makeSlotKey,
} from '../types/schedule';
import { buildIndex } from '../engine/validator';

export interface ExcelExportOptions {
  useAlias2?: boolean;
  includeDepartmentSheets?: boolean;
  sessionFilter?: 'all' | 'morning' | 'afternoon';
}

export function downloadExcelTemplate(project: ProjectData): void {
  const wb = XLSX.utils.book_new();

  const classesRows = project.classes.map((c) => ({
    'Tên lớp': c.name,
    'Tên lớp 2 (SMAS/vnEdu)': c.alias2 ?? '',
    'Khối': project.grades.find((g) => g.id === c.gradeId)?.name ?? '',
    'Buổi học (sang/chieu/2buoi)': c.session === 'morning' ? 'sang' : c.session === 'afternoon' ? 'chieu' : '2buoi',
    'GVCN (Mã GV)': project.teachers.find((t) => t.id === c.homeroomTeacherId)?.code ?? '',
    'Địa điểm': c.location,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(classesRows), 'LopHoc');

  const teachersRows = project.teachers.map((t) => ({
    'Mã GV': t.code,
    'Mã GV 2 (SMAS/vnEdu)': t.alias2 ?? '',
    'Họ và tên': t.name,
    'Tổ chuyên môn': t.department,
    'Tổ trưởng (X)': t.isDepartmentHead ? 'X' : '',
    'Kiêm nhiệm': t.concurrentRole ?? '',
    'Tiết kiêm nhiệm': t.concurrentPeriods ?? 0,
    'Email': t.email ?? '',
    'Điện thoại': t.phone ?? '',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(teachersRows), 'GiaoVien');

  const subjectsRows = project.subjects.map((s) => ({
    'Mã môn': s.code,
    'Mã môn 2 (SMAS/vnEdu)': s.alias2 ?? '',
    'Tên môn học': s.name,
    'Có giáo án (1/0)': s.hasLessonPlan ? 1 : 0,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(subjectsRows), 'MonHoc');

  const pcgdRows = project.assignments.map((a) => ({
    'Lớp (cách nhau dấu phẩy nếu ghép)': a.classIds
      .map((cid) => project.classes.find((c) => c.id === cid)?.name ?? cid)
      .join(', '),
    'Mã GV': a.teacherIds
      .map((tid) => project.teachers.find((t) => t.id === tid)?.code ?? tid)
      .join(', '),
    'Mã môn': project.subjects.find((s) => s.id === a.subjectId)?.code ?? a.subjectId,
    'Số tiết/tuần': a.periodsPerWeek,
    'Phòng bộ môn': a.roomId ? project.rooms.find((r) => r.id === a.roomId)?.code ?? '' : '',
    'Dạy ghép (X)': a.isComposite ? 'X' : '',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pcgdRows), 'PCGD');

  XLSX.writeFile(wb, `Mau_DuLieu_SmartTKB.xlsx`);
}

export async function importFromExcel(
  file: File,
  current: ProjectData,
): Promise<{ project: ProjectData; summary: string }> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const next: ProjectData = structuredClone(current);

  let addedClasses = 0;
  let addedTeachers = 0;
  let addedSubjects = 0;
  let addedAssignments = 0;

  // 1. Teachers sheet
  const tSheet = wb.Sheets['GiaoVien'] ?? wb.Sheets['Giáo viên'];
  if (tSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(tSheet);
    for (const r of rows) {
      const code = String(r['Mã GV'] ?? '').trim();
      const name = String(r['Họ và tên'] ?? code).trim();
      if (!code) continue;
      const existing = next.teachers.find((t) => t.code.toLowerCase() === code.toLowerCase());
      if (!existing) {
        const nt: Teacher = {
          id: `gv_xl_${Date.now()}_${addedTeachers++}`,
          code,
          alias2: String(r['Mã GV 2 (SMAS/vnEdu)'] ?? '').trim() || undefined,
          name,
          department: String(r['Tổ chuyên môn'] ?? 'Chung').trim(),
          isDepartmentHead: String(r['Tổ trưởng (X)'] ?? '').trim().toUpperCase() === 'X',
          concurrentRole: String(r['Kiêm nhiệm'] ?? '').trim() || undefined,
          concurrentPeriods: Number(r['Tiết kiêm nhiệm'] ?? 0) || 0,
          email: String(r['Email'] ?? '').trim() || undefined,
          phone: String(r['Điện thoại'] ?? '').trim() || undefined,
        };
        next.teachers.push(nt);
      }
    }
  }

  // 2. Subjects sheet
  const sSheet = wb.Sheets['MonHoc'] ?? wb.Sheets['Môn học'];
  if (sSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sSheet);
    for (const r of rows) {
      const code = String(r['Mã môn'] ?? '').trim();
      if (!code) continue;
      if (!next.subjects.some((s) => s.code.toLowerCase() === code.toLowerCase())) {
        const ns: Subject = {
          id: `m_xl_${Date.now()}_${addedSubjects++}`,
          code,
          alias2: String(r['Mã môn 2 (SMAS/vnEdu)'] ?? '').trim() || undefined,
          name: String(r['Tên môn học'] ?? code).trim(),
          hasLessonPlan: String(r['Có giáo án (1/0)'] ?? '1') !== '0',
          color: '#0D9488',
        };
        next.subjects.push(ns);
      }
    }
  }

  // 3. Classes sheet
  const cSheet = wb.Sheets['LopHoc'] ?? wb.Sheets['Lớp học'];
  if (cSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(cSheet);
    for (const r of rows) {
      const name = String(r['Tên lớp'] ?? '').trim();
      if (!name) continue;
      if (!next.classes.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
        const gradeName = String(r['Khối'] ?? 'Khối chung').trim();
        let grade = next.grades.find((g) => g.name.toLowerCase() === gradeName.toLowerCase());
        if (!grade) {
          grade = { id: `g_xl_${Date.now()}_${next.grades.length}`, name: gradeName };
          next.grades.push(grade);
        }
        const rawSess = String(r['Buổi học (sang/chieu/2buoi)'] ?? 'sang').toLowerCase();
        const session = rawSess.includes('2') ? 'both' : rawSess.includes('chieu') ? 'afternoon' : 'morning';
        const cnCode = String(r['GVCN (Mã GV)'] ?? '').trim();
        const cn = next.teachers.find((t) => t.code.toLowerCase() === cnCode.toLowerCase());
        const nc: SchoolClass = {
          id: `c_xl_${Date.now()}_${addedClasses++}`,
          name,
          alias2: String(r['Tên lớp 2 (SMAS/vnEdu)'] ?? '').trim() || undefined,
          gradeId: grade.id,
          session,
          homeroomTeacherId: cn?.id,
          location: String(r['Địa điểm'] ?? next.schoolInfo.locations[0] ?? 'Cơ sở chính').trim(),
        };
        next.classes.push(nc);
      }
    }
  }

  // 4. PCGD sheet (supports comma-separated classes & teachers)
  const pSheet = wb.Sheets['PCGD'] ?? wb.Sheets['PhanCong'];
  if (pSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(pSheet);
    const importedAssignments: TeachingAssignment[] = [];
    for (const r of rows) {
      const rawClasses = String(r['Lớp (cách nhau dấu phẩy nếu ghép)'] ?? r['Lớp'] ?? '').trim();
      const rawTeachers = String(r['Mã GV'] ?? r['Giáo viên'] ?? '').trim();
      const rawSubj = String(r['Mã môn'] ?? r['Môn học'] ?? '').trim();
      const periods = Number(r['Số tiết/tuần'] ?? r['Số tiết'] ?? 0);
      const rawRoom = String(r['Phòng bộ môn'] ?? '').trim();
      const isComposite = String(r['Dạy ghép (X)'] ?? '').trim().toUpperCase() === 'X';

      if (!rawClasses || !rawTeachers || !rawSubj) continue;

      const classNames = rawClasses
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      const teacherCodes = rawTeachers
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);

      const subj = next.subjects.find((s) => s.code.toLowerCase() === rawSubj.toLowerCase());
      if (!subj) continue;
      const teacherIds = teacherCodes
        .map((tc) => next.teachers.find((t) => t.code.toLowerCase() === tc.toLowerCase())?.id)
        .filter((x): x is string => Boolean(x));
      if (teacherIds.length === 0) continue;
      const roomId = rawRoom
        ? next.rooms.find((rm) => rm.code.toLowerCase() === rawRoom.toLowerCase())?.id
        : undefined;

      const classIds = classNames
        .map((cn) => next.classes.find((c) => c.name.toLowerCase() === cn.toLowerCase())?.id)
        .filter((x): x is string => Boolean(x));
      if (classIds.length === 0) continue;

      if (isComposite || classIds.length === 1) {
        importedAssignments.push({
          id: `a_xl_${Date.now()}_${addedAssignments++}`,
          classIds,
          teacherIds,
          subjectId: subj.id,
          periodsPerWeek: isNaN(periods) ? 0 : periods,
          roomId,
          isComposite: isComposite && classIds.length > 1,
        });
      } else {
        // SmartScheduler shorthand: comma-separated non-composite classes create 1 assignment per class!
        for (const cid of classIds) {
          importedAssignments.push({
            id: `a_xl_${Date.now()}_${addedAssignments++}`,
            classIds: [cid],
            teacherIds,
            subjectId: subj.id,
            periodsPerWeek: isNaN(periods) ? 0 : periods,
            roomId,
          });
        }
      }
    }

    if (importedAssignments.length > 0) {
      next.assignments = importedAssignments;
      next.placements = [];
    }
  }

  return {
    project: next,
    summary: `Nhập Excel hoàn tất: +${addedClasses} lớp, +${addedTeachers} GV, +${addedSubjects} môn, ${addedAssignments} dòng PCGD.`,
  };
}

export function exportTimetableToExcel(project: ProjectData, opts: ExcelExportOptions = {}): void {
  const wb = XLSX.utils.book_new();
  const idx = buildIndex(project);
  const use2 = Boolean(opts.useAlias2);

  const periodsToExport = PERIODS.filter((p) => {
    if (opts.sessionFilter === 'morning') return p.session === 'morning';
    if (opts.sessionFilter === 'afternoon') return p.session === 'afternoon';
    return true;
  });

  const cLabel = (cid: string) => {
    const c = idx.classMap.get(cid);
    return (use2 && c?.alias2) || c?.name || cid;
  };
  const tLabel = (tid: string) => {
    const t = idx.teacherMap.get(tid);
    return (use2 && t?.alias2) || t?.code || tid;
  };
  const sLabel = (sid: string) => {
    const s = idx.subjectMap.get(sid);
    return (use2 && s?.alias2) || s?.code || sid;
  };
  const rLabel = (rid?: string) => {
    if (!rid) return '';
    const r = idx.roomMap.get(rid);
    return (use2 && r?.alias2) || r?.code || rid;
  };

  // 1. Whole-school Class Matrix
  const classMatrixRows: Record<string, string>[] = [];
  for (const d of DAYS) {
    for (const p of periodsToExport) {
      const row: Record<string, string> = {
        'Thứ': d.label,
        'Buổi': p.session === 'morning' ? 'Sáng' : 'Chiều',
        'Tiết': String(p.display),
      };
      const slot = makeSlotKey(d.index, p.index);
      for (const cls of project.classes) {
        const exc = idx.classExceptionSlots.get(cls.id)?.get(slot);
        if (exc && exc.showOnTimetable) {
          row[cLabel(cls.id)] = exc.code;
          continue;
        }
        const pl = project.placements.find((x) => {
          const a = idx.assignmentMap.get(x.assignmentId);
          return x.day === d.index && x.period === p.index && a?.classIds.includes(cls.id);
        });
        if (pl) {
          const a = idx.assignmentMap.get(pl.assignmentId)!;
          const teachersStr = a.teacherIds.map(tLabel).join('+');
          row[cLabel(cls.id)] = `${sLabel(a.subjectId)} (${teachersStr})`;
        } else {
          row[cLabel(cls.id)] = '';
        }
      }
      classMatrixRows.push(row);
    }
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(classMatrixRows), 'TKB_ToanTruong_Lop');

  // 2. Whole-school Teacher Matrix
  const teacherMatrixRows: Record<string, string>[] = [];
  for (const d of DAYS) {
    for (const p of periodsToExport) {
      const row: Record<string, string> = {
        'Thứ': d.label,
        'Buổi': p.session === 'morning' ? 'Sáng' : 'Chiều',
        'Tiết': String(p.display),
      };
      for (const t of project.teachers) {
        const pl = project.placements.find((x) => {
          const a = idx.assignmentMap.get(x.assignmentId);
          return x.day === d.index && x.period === p.index && a?.teacherIds.includes(t.id);
        });
        if (pl) {
          const a = idx.assignmentMap.get(pl.assignmentId)!;
          const clsStr = a.classIds.map(cLabel).join('+');
          row[tLabel(t.id)] = `${clsStr} - ${sLabel(a.subjectId)}`;
        } else {
          row[tLabel(t.id)] = '';
        }
      }
      teacherMatrixRows.push(row);
    }
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(teacherMatrixRows), 'TKB_ToanTruong_GV');

  // 3. Optional Department Sheets (SmartScheduler multi-sheet by Tổ chuyên môn)
  if (opts.includeDepartmentSheets) {
    const depts = Array.from(new Set(project.teachers.map((t) => t.department)));
    for (const dept of depts) {
      const deptTeachers = project.teachers.filter((t) => t.department === dept);
      const rows: Record<string, string>[] = [];
      for (const d of DAYS) {
        for (const p of periodsToExport) {
          const row: Record<string, string> = {
            'Thứ': d.label,
            'Buổi': p.session === 'morning' ? 'Sáng' : 'Chiều',
            'Tiết': String(p.display),
          };
          for (const t of deptTeachers) {
            const pl = project.placements.find((x) => {
              const a = idx.assignmentMap.get(x.assignmentId);
              return x.day === d.index && x.period === p.index && a?.teacherIds.includes(t.id);
            });
            if (pl) {
              const a = idx.assignmentMap.get(pl.assignmentId)!;
              row[tLabel(t.id)] = `${a.classIds.map(cLabel).join('+')} (${sLabel(a.subjectId)})`;
            } else {
              row[tLabel(t.id)] = '';
            }
          }
          rows.push(row);
        }
      }
      const sheetName = `To_${dept.replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF]/g, '').slice(0, 24)}`;
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), sheetName);
    }
  }

  // 4. PCGD + Teaching Load Summary (PPCT)
  const pcgdRows = project.assignments.map((a) => ({
    'Lớp': a.classIds.map(cLabel).join(', '),
    'Giáo viên': a.teacherIds.map(tLabel).join(', '),
    'Môn học': sLabel(a.subjectId),
    'Số tiết/tuần': a.periodsPerWeek,
    'Đã xếp': project.placements.filter((pl) => pl.assignmentId === a.id).length,
    'Phòng': rLabel(a.roomId),
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pcgdRows), 'Bang_PCGD');

  const statsRows = project.teachers.map((t) => {
    const teaching = project.assignments
      .filter((a) => a.teacherIds.includes(t.id))
      .reduce((s, a) => s + a.periodsPerWeek, 0);
    const concurrent = t.concurrentPeriods ?? 0;
    return {
      'Mã GV': tLabel(t.id),
      'Họ tên': t.name,
      'Tổ chuyên môn': t.department,
      'Tiết giảng dạy': teaching,
      'Kiêm nhiệm': t.concurrentRole ?? '',
      'Tiết kiêm nhiệm': concurrent,
      'Tổng quy đổi': teaching + concurrent,
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(statsRows), 'ThongKe_TietDay');

  const safeName = project.schoolInfo.schoolName.replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF_-]/g, '_');
  XLSX.writeFile(wb, `${safeName}_TKB${use2 ? '_SMAS_vnEdu' : ''}.xlsx`);
}
