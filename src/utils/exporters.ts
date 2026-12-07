import { DAYS, PERIODS, type ProjectData, makeSlotKey } from '../types/schedule';
import { buildIndex } from '../engine/validator';
import { downloadTextFile } from './storage';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface WordExportOptions {
  paperSize: 'A4' | 'A5' | 'A3';
  useAlias2?: boolean;
  showTeacherOnClass?: boolean;
  showRoom?: boolean;
}

/**
 * Generates an official Vietnamese printable HTML / Word (.doc) document
 * for Individual Classes, Teachers, Rooms, or Whole School.
 */
export function buildPrintableHtml(
  project: ProjectData,
  mode: 'classes' | 'teachers' | 'rooms' | 'whole_classes' | 'whole_teachers',
  opts: WordExportOptions,
): string {
  const idx = buildIndex(project);
  const use2 = Boolean(opts.useAlias2);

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

  const landscape = mode.startsWith('whole_') || opts.paperSize === 'A3';
  const pageRule = `@page { size: ${opts.paperSize} ${landscape ? 'landscape' : 'portrait'}; margin: 12mm; }`;

  const headerBlock = (subtitle: string) => `
    <div class="doc-header">
      <div class="doc-header-left">
        <div>${escapeHtml(project.schoolInfo.departmentName.toUpperCase())}</div>
        <strong>${escapeHtml(project.schoolInfo.schoolName.toUpperCase())}</strong>
      </div>
      <div class="doc-header-right">
        <div>Năm học: <strong>${escapeHtml(project.schoolInfo.academicYear)}</strong> — ${escapeHtml(project.schoolInfo.semester)}</div>
        <div>Áp dụng từ ngày: <strong>${escapeHtml(project.schoolInfo.effectiveDate)}</strong></div>
      </div>
    </div>
    <h2 class="doc-title">${escapeHtml(subtitle)}</h2>
  `;

  const footerBlock = `
    <div class="doc-footer">
      <div></div>
      <div class="sign-box">
        <div><strong>HIỆU TRƯỞNG</strong></div>
        <div class="sign-space"></div>
        <div><strong>${escapeHtml(project.schoolInfo.principalName)}</strong></div>
      </div>
    </div>
  `;

  const pages: string[] = [];

  if (mode === 'classes') {
    for (const cls of project.classes) {
      const hasAfternoon = cls.session !== 'morning';
      const rows = PERIODS.filter((p) => (hasAfternoon ? true : p.session === 'morning'))
        .map((p) => {
          const cells = DAYS.map((d) => {
            const slot = makeSlotKey(d.index, p.index);
            const exc = idx.classExceptionSlots.get(cls.id)?.get(slot);
            if (exc && exc.showOnTimetable) {
              return `<td class="cell-exc">${escapeHtml(exc.code)}</td>`;
            }
            const pl = project.placements.find((x) => {
              const a = idx.assignmentMap.get(x.assignmentId);
              return x.day === d.index && x.period === p.index && a?.classIds.includes(cls.id);
            });
            if (!pl) return '<td></td>';
            const a = idx.assignmentMap.get(pl.assignmentId)!;
            const teacherLine = opts.showTeacherOnClass
              ? `<div class="sub">${escapeHtml(a.teacherIds.map(tLabel).join(', '))}</div>`
              : '';
            const roomLine =
              opts.showRoom && (pl.roomId ?? a.roomId)
                ? `<div class="sub">${escapeHtml(rLabel(pl.roomId ?? a.roomId))}</div>`
                : '';
            return `<td><strong>${escapeHtml(sLabel(a.subjectId))}</strong>${teacherLine}${roomLine}</td>`;
          }).join('');
          const divider = p.index === 5 ? `<tr class="sess-row"><td colspan="7">BUỔI CHIỀU</td></tr>` : '';
          return `${divider}<tr><td class="period-col">${p.session === 'morning' ? 'S' : 'C'}${p.display}</td>${cells}</tr>`;
        })
        .join('');

      const cn = cls.homeroomTeacherId ? idx.teacherMap.get(cls.homeroomTeacherId)?.name : 'Chưa phân công';
      pages.push(`
        <section class="page">
          ${headerBlock(`THỜI KHÓA BIỂU LỚP ${cLabel(cls.id)}`)}
          <div class="meta-line">GVCN: <strong>${escapeHtml(cn ?? '')}</strong> &nbsp;|&nbsp; Cơ sở: ${escapeHtml(cls.location)}</div>
          <table>
            <thead><tr><th style="width:48px">Tiết</th>${DAYS.map((d) => `<th>${d.label}</th>`).join('')}</tr></thead>
            <tbody>${rows}</tbody>
          </table>
          ${footerBlock}
        </section>
      `);
    }
  } else if (mode === 'teachers') {
    for (const t of project.teachers) {
      const teachesAfternoon = project.placements.some((x) => {
        const a = idx.assignmentMap.get(x.assignmentId);
        return x.period >= 5 && a?.teacherIds.includes(t.id);
      });
      const rows = PERIODS.filter((p) => (teachesAfternoon ? true : p.session === 'morning'))
        .map((p) => {
          const cells = DAYS.map((d) => {
            const pl = project.placements.find((x) => {
              const a = idx.assignmentMap.get(x.assignmentId);
              return x.day === d.index && x.period === p.index && a?.teacherIds.includes(t.id);
            });
            if (!pl) return '<td></td>';
            const a = idx.assignmentMap.get(pl.assignmentId)!;
            const roomLine =
              opts.showRoom && (pl.roomId ?? a.roomId)
                ? `<div class="sub">${escapeHtml(rLabel(pl.roomId ?? a.roomId))}</div>`
                : '';
            return `<td><strong>${escapeHtml(a.classIds.map(cLabel).join('+'))}</strong><div class="sub">${escapeHtml(sLabel(a.subjectId))}</div>${roomLine}</td>`;
          }).join('');
          const divider = p.index === 5 ? `<tr class="sess-row"><td colspan="7">BUỔI CHIỀU</td></tr>` : '';
          return `${divider}<tr><td class="period-col">${p.session === 'morning' ? 'S' : 'C'}${p.display}</td>${cells}</tr>`;
        })
        .join('');

      const totalPeriods = project.assignments
        .filter((a) => a.teacherIds.includes(t.id))
        .reduce((s, a) => s + a.periodsPerWeek, 0);
      pages.push(`
        <section class="page">
          ${headerBlock(`THỜI KHÓA BIỂU GIÁO VIÊN: ${t.name.toUpperCase()}`)}
          <div class="meta-line">Mã GV: <strong>${escapeHtml(tLabel(t.id))}</strong> &nbsp;|&nbsp; Tổ chuyên môn: <strong>${escapeHtml(t.department)}</strong> &nbsp;|&nbsp; Tổng tiết: <strong>${totalPeriods}</strong></div>
          <table>
            <thead><tr><th style="width:48px">Tiết</th>${DAYS.map((d) => `<th>${d.label}</th>`).join('')}</tr></thead>
            <tbody>${rows}</tbody>
          </table>
          ${footerBlock}
        </section>
      `);
    }
  } else if (mode === 'rooms') {
    for (const r of project.rooms) {
      const rows = PERIODS.map((p) => {
        const cells = DAYS.map((d) => {
          const pls = project.placements.filter((x) => {
            const a = idx.assignmentMap.get(x.assignmentId);
            return x.day === d.index && x.period === p.index && (x.roomId ?? a?.roomId) === r.id;
          });
          if (pls.length === 0) return '<td></td>';
          const content = pls
            .map((pl) => {
              const a = idx.assignmentMap.get(pl.assignmentId)!;
              return `<div><strong>${escapeHtml(a.classIds.map(cLabel).join('+'))}</strong> (${escapeHtml(sLabel(a.subjectId))} - ${escapeHtml(a.teacherIds.map(tLabel).join(','))})</div>`;
            })
            .join('');
          return `<td>${content}</td>`;
        }).join('');
        const divider = p.index === 5 ? `<tr class="sess-row"><td colspan="7">BUỔI CHIỀU</td></tr>` : '';
        return `${divider}<tr><td class="period-col">${p.session === 'morning' ? 'S' : 'C'}${p.display}</td>${cells}</tr>`;
      }).join('');
      pages.push(`
        <section class="page">
          ${headerBlock(`LỊCH SỬ DỤNG PHÒNG: ${r.name.toUpperCase()} (${rLabel(r.id)})`)}
          <table>
            <thead><tr><th style="width:48px">Tiết</th>${DAYS.map((d) => `<th>${d.label}</th>`).join('')}</tr></thead>
            <tbody>${rows}</tbody>
          </table>
          ${footerBlock}
        </section>
      `);
    }
  } else if (mode === 'whole_classes') {
    const hasAfternoon = project.classes.some((c) => c.session !== 'morning');
    const activePeriods = PERIODS.filter((p) => (hasAfternoon ? true : p.session === 'morning'));
    const rows = DAYS.flatMap((d) =>
      activePeriods.map((p, pIdx) => {
        const dayCell = pIdx === 0 ? `<td rowspan="${activePeriods.length}" class="day-col">${d.short}</td>` : '';
        const cols = project.classes
          .map((cls) => {
            const slot = makeSlotKey(d.index, p.index);
            const exc = idx.classExceptionSlots.get(cls.id)?.get(slot);
            if (exc && exc.showOnTimetable) return `<td class="cell-exc">${escapeHtml(exc.code)}</td>`;
            const pl = project.placements.find((x) => {
              const a = idx.assignmentMap.get(x.assignmentId);
              return x.day === d.index && x.period === p.index && a?.classIds.includes(cls.id);
            });
            if (!pl) return '<td></td>';
            const a = idx.assignmentMap.get(pl.assignmentId)!;
            return `<td><strong>${escapeHtml(sLabel(a.subjectId))}</strong><div class="sub">${escapeHtml(a.teacherIds.map(tLabel).join(','))}</div></td>`;
          })
          .join('');
        return `<tr>${dayCell}<td class="period-col">${p.session === 'morning' ? 'S' : 'C'}${p.display}</td>${cols}</tr>`;
      }),
    ).join('');

    pages.push(`
      <section class="page">
        ${headerBlock('THỜI KHÓA BIỂU TOÀN TRƯỜNG (THEO LỚP HỌC)')}
        <table class="compact">
          <thead><tr><th>Thứ</th><th>Tiết</th>${project.classes.map((c) => `<th>${escapeHtml(cLabel(c.id))}</th>`).join('')}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
        ${footerBlock}
      </section>
    `);
  } else {
    const hasAfternoon = project.placements.some((p) => p.period >= 5);
    const activePeriods = PERIODS.filter((p) => (hasAfternoon ? true : p.session === 'morning'));
    const rows = DAYS.flatMap((d) =>
      activePeriods.map((p, pIdx) => {
        const dayCell = pIdx === 0 ? `<td rowspan="${activePeriods.length}" class="day-col">${d.short}</td>` : '';
        const cols = project.teachers
          .map((t) => {
            const pl = project.placements.find((x) => {
              const a = idx.assignmentMap.get(x.assignmentId);
              return x.day === d.index && x.period === p.index && a?.teacherIds.includes(t.id);
            });
            if (!pl) return '<td></td>';
            const a = idx.assignmentMap.get(pl.assignmentId)!;
            return `<td><strong>${escapeHtml(a.classIds.map(cLabel).join('+'))}</strong><div class="sub">${escapeHtml(sLabel(a.subjectId))}</div></td>`;
          })
          .join('');
        return `<tr>${dayCell}<td class="period-col">${p.session === 'morning' ? 'S' : 'C'}${p.display}</td>${cols}</tr>`;
      }),
    ).join('');

    pages.push(`
      <section class="page">
        ${headerBlock('THỜI KHÓA BIỂU TOÀN TRƯỜNG (THEO GIÁO VIÊN)')}
        <table class="compact">
          <thead><tr><th>Thứ</th><th>Tiết</th>${project.teachers.map((t) => `<th>${escapeHtml(tLabel(t.id))}</th>`).join('')}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
        ${footerBlock}
      </section>
    `);
  }

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>TKB - ${escapeHtml(project.schoolInfo.schoolName)}</title>
<style>
  ${pageRule}
  body { font-family: "Times New Roman", "Be Vietnam Pro", serif; color: #111827; margin: 0; padding: 12px; font-size: 13px; }
  .page { page-break-after: always; margin-bottom: 24px; }
  .page:last-child { page-break-after: auto; }
  .doc-header { display: flex; justify-content: space-between; margin-bottom: 10px; font-size: 12px; }
  .doc-header-left { text-align: center; }
  .doc-header-right { text-align: right; }
  .doc-title { text-align: center; margin: 8px 0 6px; font-size: 17px; letter-spacing: 0.4px; }
  .meta-line { text-align: center; margin-bottom: 10px; font-size: 12px; color: #374151; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th, td { border: 1px solid #334155; padding: 6px 4px; text-align: center; vertical-align: middle; word-wrap: break-word; }
  th { background: #e2f1f0; font-weight: bold; }
  table.compact th, table.compact td { padding: 3px 2px; font-size: 10.5px; }
  .period-col, .day-col { font-weight: bold; background: #f8fafc; width: 34px; }
  .sess-row td { background: #f1f5f9; font-weight: bold; font-size: 11px; letter-spacing: 0.5px; color: #0f6e6e; }
  .cell-exc { color: #9d174d; font-weight: bold; background: #fdf2f8; }
  .sub { font-size: 10.5px; color: #475569; margin-top: 2px; }
  .doc-footer { display: flex; justify-content: space-between; margin-top: 16px; font-size: 12px; }
  .sign-box { text-align: center; min-width: 180px; }
  .sign-space { height: 52px; }
</style>
</head>
<body>${pages.join('\n')}</body>
</html>`;
}

export function exportWordDoc(
  project: ProjectData,
  mode: 'classes' | 'teachers' | 'rooms' | 'whole_classes' | 'whole_teachers',
  opts: WordExportOptions,
): void {
  const html = buildPrintableHtml(project, mode, opts);
  const safeName = project.schoolInfo.schoolName.replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF_-]/g, '_');
  downloadTextFile(`${safeName}_TKB_${mode}.doc`, html, 'application/msword;charset=utf-8');
}

export function openPrintWindow(
  project: ProjectData,
  mode: 'classes' | 'teachers' | 'rooms' | 'whole_classes' | 'whole_teachers',
  opts: WordExportOptions,
): void {
  const html = buildPrintableHtml(project, mode, opts);
  const w = window.open('', '_blank', 'width=1024,height=760');
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
  setTimeout(() => w.print(), 300);
}

/**
 * Generates a completely self-contained, responsive HTML5 Website for school publishing
 * (works offline on mobile/LAN or 1-click upload to Netlify / school portal).
 */
export function buildStandaloneWebsiteHtml(
  project: ProjectData,
  options: { hideHeaderFooter?: boolean; hideTeachers?: boolean; useAlias2?: boolean } = {},
): string {
  const idx = buildIndex(project);
  const use2 = Boolean(options.useAlias2);

  const payload = {
    schoolInfo: project.schoolInfo,
    hideHeaderFooter: Boolean(options.hideHeaderFooter),
    hideTeachers: Boolean(options.hideTeachers),
    classes: project.classes.map((c) => ({
      id: c.id,
      name: (use2 && c.alias2) || c.name,
      session: c.session,
      homeroom: c.homeroomTeacherId ? idx.teacherMap.get(c.homeroomTeacherId)?.name ?? '' : '',
      grid: Object.fromEntries(
        DAYS.flatMap((d) =>
          PERIODS.map((p) => {
            const slot = makeSlotKey(d.index, p.index);
            const exc = idx.classExceptionSlots.get(c.id)?.get(slot);
            if (exc && exc.showOnTimetable) return [slot, { title: exc.code, sub: 'Ngoại lệ', kind: 'exc' }];
            const pl = project.placements.find((x) => {
              const a = idx.assignmentMap.get(x.assignmentId);
              return x.day === d.index && x.period === p.index && a?.classIds.includes(c.id);
            });
            if (!pl) return [slot, null];
            const a = idx.assignmentMap.get(pl.assignmentId)!;
            const subj = idx.subjectMap.get(a.subjectId);
            const tStr = a.teacherIds.map((tid) => idx.teacherMap.get(tid)?.code ?? tid).join(', ');
            const rStr = pl.roomId ?? a.roomId ? idx.roomMap.get(pl.roomId ?? a.roomId ?? '')?.code : '';
            return [
              slot,
              {
                title: (use2 && subj?.alias2) || subj?.code || a.subjectId,
                sub: rStr ? `${tStr} • ${rStr}` : tStr,
                color: subj?.color || '#0f6e6e',
                kind: 'lesson',
              },
            ];
          }),
        ),
      ),
    })),
    teachers: options.hideTeachers
      ? []
      : project.teachers.map((t) => ({
          id: t.id,
          name: `${t.name} (${t.code})`,
          department: t.department,
          grid: Object.fromEntries(
            DAYS.flatMap((d) =>
              PERIODS.map((p) => {
                const slot = makeSlotKey(d.index, p.index);
                const pl = project.placements.find((x) => {
                  const a = idx.assignmentMap.get(x.assignmentId);
                  return x.day === d.index && x.period === p.index && a?.teacherIds.includes(t.id);
                });
                if (!pl) return [slot, null];
                const a = idx.assignmentMap.get(pl.assignmentId)!;
                const subj = idx.subjectMap.get(a.subjectId);
                const cStr = a.classIds.map((cid) => idx.classMap.get(cid)?.name ?? cid).join('+');
                return [
                  slot,
                  {
                    title: cStr,
                    sub: (use2 && subj?.alias2) || subj?.code || a.subjectId,
                    color: subj?.color || '#0f6e6e',
                    kind: 'lesson',
                  },
                ];
              }),
            ),
          ),
        })),
  };

  const jsonSafe = JSON.stringify(payload).replace(/<\/script>/g, '<\\/script>');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Thời Khóa Biểu — ${escapeHtml(project.schoolInfo.schoolName)}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #f6f7f9; color: #0f172a; }
  header { background: #0f6e6e; color: #fff; padding: 20px 16px; text-align: center; }
  header h1 { margin: 0 0 6px; font-size: 20px; }
  header p { margin: 0; opacity: 0.9; font-size: 13px; }
  main { max-width: 1080px; margin: 18px auto; padding: 0 14px 40px; }
  .toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 16px; background: #fff; padding: 12px; border-radius: 12px; border: 1px solid #e2e8f0; }
  .tabs { display: flex; gap: 6px; }
  .tab { border: 1px solid #cbd5e1; background: #fff; padding: 8px 14px; border-radius: 8px; cursor: pointer; font-weight: 600; font-size: 13px; }
  .tab.active { background: #0f6e6e; color: #fff; border-color: #0f6e6e; }
  select, input { padding: 8px 12px; border-radius: 8px; border: 1px solid #cbd5e1; font-size: 14px; flex: 1; min-width: 180px; }
  .card { background: #fff; border-radius: 12px; border: 1px solid #e2e8f0; overflow-x: auto; box-shadow: 0 2px 8px rgba(15,23,42,0.04); }
  .card-head { padding: 14px 16px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
  table { width: 100%; border-collapse: collapse; min-width: 640px; }
  th, td { border: 1px solid #e2e8f0; padding: 8px 6px; text-align: center; }
  th { background: #f8fafc; font-size: 13px; color: #334155; }
  .p-col { width: 62px; font-weight: 700; background: #f8fafc; color: #475569; font-size: 12px; }
  .sess { background: #eaf6f6; color: #0f6e6e; font-weight: 700; font-size: 12px; letter-spacing: 0.4px; }
  .lesson { border-left: 3px solid #0f6e6e; background: #f8fafc; border-radius: 6px; padding: 5px 6px; text-align: left; }
  .lesson-t { font-weight: 700; font-size: 13px; }
  .lesson-s { font-size: 11px; color: #475569; margin-top: 2px; }
  .exc { background: #fdf2f8; color: #9d174d; font-weight: 700; border-radius: 6px; padding: 6px; font-size: 12px; }
  footer { text-align: center; color: #64748b; font-size: 12px; padding: 18px; }
</style>
</head>
<body>
<div id="app"></div>
<script>
const DATA = ${jsonSafe};
let mode = 'class';
let selectedId = DATA.classes[0]?.id || '';
let query = '';
const DAYS = ['Thứ 2','Thứ 3','Thứ 4','Thứ 5','Thứ 6','Thứ 7'];

function render() {
  const list = (mode === 'class' ? DATA.classes : DATA.teachers).filter(x => x.name.toLowerCase().includes(query.toLowerCase()));
  if (!list.some(x => x.id === selectedId) && list[0]) selectedId = list[0].id;
  const active = list.find(x => x.id === selectedId) || list[0];
  const showAfternoon = active ? Object.entries(active.grid).some(([k, v]) => Number(k.split('-')[1]) >= 5 && v) : false;

  let rows = '';
  for (let p = 0; p < (showAfternoon ? 10 : 5); p++) {
    if (p === 5) rows += '<tr><td colspan="7" class="sess">BUỔI CHIỀU</td></tr>';
    rows += '<tr><td class="p-col">' + (p < 5 ? 'Sáng ' + (p + 1) : 'Chiều ' + (p - 4)) + '</td>';
    for (let d = 0; d < 6; d++) {
      const cell = active?.grid[d + '-' + p];
      if (!cell) rows += '<td></td>';
      else if (cell.kind === 'exc') rows += '<td><div class="exc">' + cell.title + '</div></td>';
      else rows += '<td><div class="lesson" style="border-left-color:' + cell.color + '"><div class="lesson-t">' + cell.title + '</div><div class="lesson-s">' + cell.sub + '</div></div></td>';
    }
    rows += '</tr>';
  }

  document.getElementById('app').innerHTML =
    (DATA.hideHeaderFooter ? '' : '<header><h1>' + DATA.schoolInfo.schoolName + '</h1><p>Thời khóa biểu ' + DATA.schoolInfo.semester + ' (' + DATA.schoolInfo.academicYear + ') — Áp dụng từ ' + DATA.schoolInfo.effectiveDate + '</p></header>') +
    '<main>' +
      '<div class="toolbar">' +
        '<div class="tabs">' +
          '<button class="tab ' + (mode === 'class' ? 'active' : '') + '" onclick="setMode(\\'class\\')">Lớp học</button>' +
          (DATA.hideTeachers ? '' : '<button class="tab ' + (mode === 'teacher' ? 'active' : '') + '" onclick="setMode(\\'teacher\\')">Giáo viên</button>') +
        '</div>' +
        '<input type="search" placeholder="Tìm nhanh lớp hoặc giáo viên..." value="' + query + '" oninput="setQuery(this.value)" />' +
        '<select onchange="setSelected(this.value)">' + list.map(x => '<option value="' + x.id + '" ' + (x.id === selectedId ? 'selected' : '') + '>' + x.name + '</option>').join('') + '</select>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-head"><strong>' + (active ? active.name : 'Không tìm thấy') + '</strong><span>' + (active?.homeroom ? 'GVCN: ' + active.homeroom : active?.department || '') + '</span></div>' +
        '<table><thead><tr><th>Tiết</th>' + DAYS.map(d => '<th>' + d + '</th>').join('') + '</tr></thead><tbody>' + rows + '</tbody></table>' +
      '</div>' +
    '</main>' +
    (DATA.hideHeaderFooter ? '' : '<footer>Xuất bản bởi SmartTKB Studio • Chạy trực tiếp trên mọi thiết bị</footer>');
}
window.setMode = (m) => { mode = m; query = ''; selectedId = (m === 'class' ? DATA.classes[0]?.id : DATA.teachers[0]?.id) || ''; render(); };
window.setQuery = (q) => { query = q; render(); };
window.setSelected = (id) => { selectedId = id; render(); };
render();
</script>
</body>
</html>`;
}

export function exportStandaloneWebsite(
  project: ProjectData,
  options: { hideHeaderFooter?: boolean; hideTeachers?: boolean; useAlias2?: boolean } = {},
): void {
  const html = buildStandaloneWebsiteHtml(project, options);
  const safeName = project.schoolInfo.schoolName.replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF_-]/g, '_');
  downloadTextFile(`${safeName}_Website_TKB.html`, html, 'text/html;charset=utf-8');
}

/**
 * Generates ready-to-send Vietnamese Zalo / Email notification messages.
 */
export function generateNotificationMessage(
  project: ProjectData,
  targetType: 'class' | 'teacher',
  targetId: string,
): { subject: string; text: string; email?: string } {
  const idx = buildIndex(project);
  const info = project.schoolInfo;

  if (targetType === 'class') {
    const cls = idx.classMap.get(targetId);
    if (!cls) return { subject: '', text: '' };
    const lines: string[] = [
      `📅 THỜI KHÓA BIỂU LỚP ${cls.name} — ${info.schoolName}`,
      `Học kỳ: ${info.semester} (${info.academicYear}) | Áp dụng từ: ${info.effectiveDate}`,
      '────────────────────────',
    ];
    for (const d of DAYS) {
      const items: string[] = [];
      for (const p of PERIODS) {
        const slot = makeSlotKey(d.index, p.index);
        const exc = idx.classExceptionSlots.get(cls.id)?.get(slot);
        if (exc && exc.showOnTimetable) {
          items.push(`T${p.display}${p.session === 'afternoon' ? 'C' : ''}: ${exc.code}`);
          continue;
        }
        const pl = project.placements.find((x) => {
          const a = idx.assignmentMap.get(x.assignmentId);
          return x.day === d.index && x.period === p.index && a?.classIds.includes(cls.id);
        });
        if (pl) {
          const a = idx.assignmentMap.get(pl.assignmentId)!;
          const s = idx.subjectMap.get(a.subjectId)?.code ?? a.subjectId;
          items.push(`T${p.display}${p.session === 'afternoon' ? 'C' : ''}: ${s}`);
        }
      }
      if (items.length > 0) lines.push(`• ${d.label}: ${items.join(' | ')}`);
    }
    const cn = cls.homeroomTeacherId ? idx.teacherMap.get(cls.homeroomTeacherId) : undefined;
    return {
      subject: `[${info.schoolName}] Thời khóa biểu lớp ${cls.name} (áp dụng từ ${info.effectiveDate})`,
      text: lines.join('\n'),
      email: cn?.email,
    };
  }

  const t = idx.teacherMap.get(targetId);
  if (!t) return { subject: '', text: '' };
  const lines: string[] = [
    `📅 THỜI KHÓA BIỂU CÁ NHÂN — Thầy/Cô ${t.name} (${t.code})`,
    `${info.schoolName} | ${info.semester} (${info.academicYear}) | Áp dụng từ: ${info.effectiveDate}`,
    '────────────────────────',
  ];
  for (const d of DAYS) {
    const items: string[] = [];
    for (const p of PERIODS) {
      const pl = project.placements.find((x) => {
        const a = idx.assignmentMap.get(x.assignmentId);
        return x.day === d.index && x.period === p.index && a?.teacherIds.includes(t.id);
      });
      if (pl) {
        const a = idx.assignmentMap.get(pl.assignmentId)!;
        const clsStr = a.classIds.map((cid) => idx.classMap.get(cid)?.name ?? cid).join('+');
        const subjStr = idx.subjectMap.get(a.subjectId)?.code ?? a.subjectId;
        items.push(`${p.session === 'morning' ? 'S' : 'C'}T${p.display}: ${clsStr} (${subjStr})`);
      }
    }
    if (items.length > 0) lines.push(`• ${d.label}: ${items.join(' | ')}`);
    else lines.push(`• ${d.label}: Nghỉ`);
  }
  return {
    subject: `[${info.schoolName}] Thời khóa biểu cá nhân — ${t.name} (${info.effectiveDate})`,
    text: lines.join('\n'),
    email: t.email,
  };
}
