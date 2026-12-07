import type { ProjectData } from '../types/schedule';

const STORAGE_PREFIX = 'smarttkb_studio_project_v2';
const THEME_KEY = 'smarttkb_studio_theme';

function storageKeyFor(uid?: string): string {
  return uid ? `${STORAGE_PREFIX}_${uid}` : STORAGE_PREFIX;
}

export function saveProjectLocal(project: ProjectData, uid?: string): void {
  try {
    const payload = { ...project, updatedAt: new Date().toISOString() };
    localStorage.setItem(storageKeyFor(uid), JSON.stringify(payload));
  } catch {
    // Ignore quota errors
  }
}

export function loadProjectLocal(uid?: string): ProjectData | null {
  try {
    const raw = localStorage.getItem(storageKeyFor(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ProjectData;
    if (!parsed || !Array.isArray(parsed.classes) || !Array.isArray(parsed.teachers)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function loadThemeLocal(): 'light' | 'dark' {
  const saved = localStorage.getItem(THEME_KEY);
  return saved === 'dark' ? 'dark' : 'light';
}

export function saveThemeLocal(theme: 'light' | 'dark'): void {
  localStorage.setItem(THEME_KEY, theme);
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportProjectJson(project: ProjectData): void {
  const safeName = project.schoolInfo.schoolName.replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF_-]/g, '_');
  downloadTextFile(`${safeName}_TKB.smarttkb.json`, JSON.stringify(project, null, 2), 'application/json;charset=utf-8');
}

/**
 * Ghép nối dữ liệu nhiều phân hiệu (SmartScheduler v7.3 feature!)
 * Merges incoming branch project into current project, deduplicating by ID/code.
 */
export function mergeBranchProject(base: ProjectData, incoming: ProjectData): ProjectData {
  const merged = structuredClone(base);
  const prefix = `br_${Date.now().toString(36)}_`;

  // Merge locations
  for (const loc of incoming.schoolInfo.locations) {
    if (!merged.schoolInfo.locations.includes(loc)) {
      merged.schoolInfo.locations.push(loc);
    }
  }

  // Merge grades by name
  const gradeMap = new Map<string, string>();
  for (const g of incoming.grades) {
    const existing = merged.grades.find((x) => x.name === g.name);
    if (existing) {
      gradeMap.set(g.id, existing.id);
    } else {
      const nid = `${prefix}${g.id}`;
      merged.grades.push({ ...g, id: nid });
      gradeMap.set(g.id, nid);
    }
  }

  // Merge subjects by code
  const subjMap = new Map<string, string>();
  for (const s of incoming.subjects) {
    const existing = merged.subjects.find((x) => x.code.toLowerCase() === s.code.toLowerCase());
    if (existing) {
      subjMap.set(s.id, existing.id);
    } else {
      const nid = `${prefix}${s.id}`;
      merged.subjects.push({ ...s, id: nid });
      subjMap.set(s.id, nid);
    }
  }

  // Merge teachers by code
  const teacherMap = new Map<string, string>();
  for (const t of incoming.teachers) {
    const existing = merged.teachers.find((x) => x.code.toLowerCase() === t.code.toLowerCase());
    if (existing) {
      teacherMap.set(t.id, existing.id);
    } else {
      const nid = `${prefix}${t.id}`;
      merged.teachers.push({ ...t, id: nid });
      teacherMap.set(t.id, nid);
    }
  }

  // Merge rooms by code
  const roomMap = new Map<string, string>();
  for (const r of incoming.rooms) {
    const existing = merged.rooms.find((x) => x.code.toLowerCase() === r.code.toLowerCase());
    if (existing) {
      roomMap.set(r.id, existing.id);
    } else {
      const nid = `${prefix}${r.id}`;
      merged.rooms.push({ ...r, id: nid });
      roomMap.set(r.id, nid);
    }
  }

  // Add incoming classes (with unique names if duplicated)
  const classMap = new Map<string, string>();
  for (const c of incoming.classes) {
    const nid = `${prefix}${c.id}`;
    const dup = merged.classes.some((x) => x.name === c.name);
    merged.classes.push({
      ...c,
      id: nid,
      name: dup ? `${c.name} (PH2)` : c.name,
      gradeId: gradeMap.get(c.gradeId) ?? merged.grades[0]?.id ?? c.gradeId,
      homeroomTeacherId: c.homeroomTeacherId ? teacherMap.get(c.homeroomTeacherId) : undefined,
    });
    classMap.set(c.id, nid);
    if (incoming.constraints.classBreaks[c.id]) {
      merged.constraints.classBreaks[nid] = [...incoming.constraints.classBreaks[c.id]];
    }
  }

  // Add incoming assignments
  for (const a of incoming.assignments) {
    merged.assignments.push({
      ...a,
      id: `${prefix}${a.id}`,
      classIds: a.classIds.map((cid) => classMap.get(cid) ?? cid),
      teacherIds: a.teacherIds.map((tid) => teacherMap.get(tid) ?? tid),
      subjectId: subjMap.get(a.subjectId) ?? a.subjectId,
      roomId: a.roomId ? roomMap.get(a.roomId) : undefined,
    });
  }

  merged.updatedAt = new Date().toISOString();
  return merged;
}
