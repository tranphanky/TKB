import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { db } from './config';
import type { ProjectData } from '../types/schedule';
import { evaluateQuality } from '../engine/validator';

export interface CloudProjectMeta {
  id: string;
  schoolName: string;
  academicYear: string;
  semester: string;
  updatedAt: string;
  classCount: number;
  teacherCount: number;
  placedPercent: number;
  qualityScore: number;
}

interface StoredCloudProjectDoc {
  meta: CloudProjectMeta;
  payloadJson: string;
  updatedAt: string;
}

/**
 * Strips undefined fields safely before writing to Firestore.
 * Storing project payload as compact JSON string also guarantees nested maps
 * (like classBreaks/teacherConstraints with arbitrary keys) never fail Firestore
 * field-path character restrictions and stay compact under the 1 MiB limit.
 */
function buildCloudDoc(project: ProjectData): StoredCloudProjectDoc {
  const cleanProject: ProjectData = JSON.parse(JSON.stringify(project));
  // Cap snapshots at 10 in cloud doc if very large to keep document well under 1 MiB
  if (cleanProject.snapshots && cleanProject.snapshots.length > 10) {
    cleanProject.snapshots = cleanProject.snapshots.slice(0, 10);
  }
  const metrics = evaluateQuality(cleanProject);
  const now = new Date().toISOString();
  cleanProject.updatedAt = now;

  return {
    meta: {
      id: cleanProject.id,
      schoolName: cleanProject.schoolInfo.schoolName || 'Chưa đặt tên trường',
      academicYear: cleanProject.schoolInfo.academicYear || '',
      semester: cleanProject.schoolInfo.semester || '',
      updatedAt: now,
      classCount: cleanProject.classes.length,
      teacherCount: cleanProject.teachers.length,
      placedPercent: metrics.placedPercent,
      qualityScore: metrics.qualityScore,
    },
    payloadJson: JSON.stringify(cleanProject),
    updatedAt: now,
  };
}

export async function getUserProfile(uid: string): Promise<{ activeProjectId?: string; email?: string } | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return snap.data() as { activeProjectId?: string; email?: string };
}

export async function saveUserProfile(
  uid: string,
  data: { email?: string | null; activeProjectId?: string },
): Promise<void> {
  await setDoc(
    doc(db, 'users', uid),
    {
      ...(data.email ? { email: data.email } : {}),
      ...(data.activeProjectId ? { activeProjectId: data.activeProjectId } : {}),
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );
}

export async function listUserProjects(uid: string): Promise<CloudProjectMeta[]> {
  const q = query(collection(db, 'users', uid, 'projects'), orderBy('updatedAt', 'desc'));
  const snap = await getDocs(q);
  const list: CloudProjectMeta[] = [];
  snap.forEach((d) => {
    const data = d.data() as StoredCloudProjectDoc;
    if (data?.meta) list.push(data.meta);
  });
  return list;
}

export async function loadUserProject(uid: string, projectId: string): Promise<ProjectData | null> {
  const snap = await getDoc(doc(db, 'users', uid, 'projects', projectId));
  if (!snap.exists()) return null;
  const data = snap.data() as StoredCloudProjectDoc;
  if (!data?.payloadJson) return null;
  return JSON.parse(data.payloadJson) as ProjectData;
}

export async function saveUserProject(
  uid: string,
  email: string | null | undefined,
  project: ProjectData,
): Promise<CloudProjectMeta> {
  const cloudDoc = buildCloudDoc(project);
  await setDoc(doc(db, 'users', uid, 'projects', project.id), cloudDoc);
  await saveUserProfile(uid, { email, activeProjectId: project.id });
  return cloudDoc.meta;
}

export async function deleteUserProject(uid: string, projectId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'projects', projectId));
}

export function mapFirebaseError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email hoặc mật khẩu không đúng. Vui lòng kiểm tra lại hoặc liên hệ quản trị viên.';
    case 'auth/invalid-email':
      return 'Địa chỉ Email không đúng định dạng.';
    case 'auth/user-disabled':
      return 'Tài khoản này đã bị tạm khóa bởi quản trị viên trên Firebase.';
    case 'auth/too-many-requests':
      return 'Đăng nhập sai quá nhiều lần. Vui lòng chờ vài phút rồi thử lại.';
    case 'auth/network-request-failed':
      return 'Không thể kết nối tới máy chủ Firebase. Vui lòng kiểm tra đường truyền mạng.';
    case 'auth/operation-not-allowed':
      return 'Phương thức đăng nhập Email/Mật khẩu chưa được bật trong Firebase Console (Authentication → Sign-in method).';
    case 'auth/unauthorized-domain':
      return 'Tên miền hiện tại chưa được cấp phép trong Firebase Console (Authentication → Settings → Authorized domains).';
    case 'permission-denied':
      return 'Thiếu quyền truy cập Firestore. Hãy cập nhật Firestore Rules theo file firestore.rules trong dự án.';
    default:
      return (err as { message?: string })?.message || 'Đã xảy ra lỗi khi kết nối Firebase.';
  }
}
