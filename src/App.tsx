import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { CalendarRange, CheckCircle2, Loader2 } from 'lucide-react';
import type { DiagnosticIssue, ProjectData } from './types/schedule';
import { SAMPLE_PRESETS, createTHPTChuVanAn } from './data/sampleSchools';
import { diagnoseProject, evaluateQuality } from './engine/validator';
import { applyDiagnosticFix, autoOptimize, autoSchedule, prePlaceSubject } from './engine/solver';
import { loadProjectLocal, loadThemeLocal, saveProjectLocal, saveThemeLocal } from './utils/storage';
import { exportTimetableToExcel } from './utils/excel';
import { exportStandaloneWebsite } from './utils/exporters';
import { auth } from './firebase/config';
import {
  type CloudProjectMeta,
  deleteUserProject,
  getUserProfile,
  listUserProjects,
  loadUserProject,
  mapFirebaseError,
  saveUserProject,
} from './firebase/cloudService';
import { LoginScreen } from './components/LoginScreen';
import { CloudProjectsModal, type SyncStatus } from './components/CloudProjectsModal';
import { TopBar, type AppSection } from './components/TopBar';
import { CommandPalette } from './components/CommandPalette';
import { QuickDrawer, type DrawerTab } from './components/QuickDrawer';
import { DataManager } from './components/DataManager';
import { ConstraintsManager } from './components/ConstraintsManager';
import { TimetableWorkbench, type EntityTab } from './components/TimetableWorkbench';
import { AnalyticsView } from './components/AnalyticsView';
import { ExportCenter } from './components/ExportCenter';

function buildInitialProject(factory: () => ProjectData, customId?: string, customSchoolName?: string): ProjectData {
  let proj = factory();
  if (customId) proj.id = customId;
  if (customSchoolName) proj.schoolInfo = { ...proj.schoolInfo, schoolName: customSchoolName };

  const shl = proj.subjects.find((s) => s.id === 'shl' || s.code.toLowerCase() === 'shl');
  if (shl) {
    const pre = prePlaceSubject(proj, shl.id, 5, 4, true);
    proj = { ...proj, placements: pre.placements };
  }
  const scheduled = autoSchedule(proj, { maxAttempts: 4 });
  proj = { ...proj, placements: scheduled.placements };
  const optimized = autoOptimize(
    proj,
    {
      step1SpreadSingle: true,
      step2CompactTwo: true,
      step3CompactThree: false,
      step4RemoveTwoGaps: true,
      step5RemoveOneGapAndP15: true,
    },
    2400,
  );
  proj = { ...proj, placements: optimized.placements };
  const m = evaluateQuality(proj);
  proj.snapshots = [
    {
      id: 'snap_init',
      name: 'Phương án khởi tạo (Tối ưu chuẩn)',
      createdAt: new Date().toLocaleString('vi-VN'),
      placements: structuredClone(proj.placements),
      constraints: structuredClone(proj.constraints),
      metrics: {
        placedPercent: m.placedPercent,
        qualityScore: m.qualityScore,
        teacherGaps: m.teacherTotalGaps,
        singlePeriodSessions: m.teacherSinglePeriodSessions,
      },
    },
  ];
  return proj;
}

export function App() {
  // Firebase Authentication State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);

  // Project & Cloud Sync State
  const [project, setProject] = useState<ProjectData | null>(null);
  const [cloudProjects, setCloudProjects] = useState<CloudProjectMeta[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('loading');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [loadingCloudList, setLoadingCloudList] = useState<boolean>(false);
  const [cloudModalOpen, setCloudModalOpen] = useState<boolean>(false);

  // Undo/Redo & UI State
  const [past, setPast] = useState<ProjectData[]>([]);
  const [future, setFuture] = useState<ProjectData[]>([]);
  const [activeSection, setActiveSection] = useState<AppSection>('workbench');
  const [activeEntityType, setActiveEntityType] = useState<EntityTab>('class');
  const [activeEntityId, setActiveEntityId] = useState<string>('');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('stats');
  const [cmdOpen, setCmdOpen] = useState<boolean>(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadThemeLocal());
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);

  // Track whether current project has been hydrated from cloud to avoid echoing initial load back
  const hydratedRef = useRef<boolean>(false);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveThemeLocal(theme);
  }, [theme]);

  const showToast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  // Listen to Firebase Auth state changes
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        hydratedRef.current = false;
        setProject(null);
        setCloudProjects([]);
        setPast([]);
        setFuture([]);
        setCloudModalOpen(false);
        setSyncError(null);
      }
    });
    return () => unsub();
  }, []);

  // Push project to Firestore
  const pushToCloud = useCallback(
    async (uid: string, email: string | null, proj: ProjectData, silent = true) => {
      setSyncStatus('saving');
      setSyncError(null);
      try {
        const meta = await saveUserProject(uid, email, proj);
        setCloudProjects((prev) => {
          const rest = prev.filter((x) => x.id !== meta.id);
          return [meta, ...rest];
        });
        setSyncStatus('synced');
        if (!silent) showToast('Đã lưu và đồng bộ dữ liệu lên Firebase!');
      } catch (err) {
        const msg = mapFirebaseError(err);
        setSyncStatus('error');
        setSyncError(msg);
        if (!silent) showToast(`Lỗi đồng bộ Firebase: ${msg}`);
      }
    },
    [showToast],
  );

  // Hydrate user's data from Firestore upon sign-in
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    hydratedRef.current = false;
    setSyncStatus('loading');
    setSyncError(null);
    setLoadingCloudList(true);

    (async () => {
      try {
        const [profile, list] = await Promise.all([getUserProfile(user.uid), listUserProjects(user.uid)]);
        if (cancelled) return;
        setCloudProjects(list);

        const preferredId =
          (profile?.activeProjectId && list.some((m) => m.id === profile.activeProjectId)
            ? profile.activeProjectId
            : list[0]?.id) ?? null;

        if (preferredId) {
          const loaded = await loadUserProject(user.uid, preferredId);
          if (cancelled) return;
          if (loaded) {
            setProject(loaded);
            setActiveEntityType('class');
            setActiveEntityId(loaded.classes[0]?.id ?? '');
            saveProjectLocal(loaded, user.uid);
            setSyncStatus('synced');
            hydratedRef.current = true;
            return;
          }
        }

        // First login for this Firebase user: load UID local cache or create starter project & sync to Firestore
        const cached = loadProjectLocal(user.uid);
        const starter = cached ?? buildInitialProject(createTHPTChuVanAn, `proj_${Date.now()}`);
        if (cancelled) return;
        setProject(starter);
        setActiveEntityType('class');
        setActiveEntityId(starter.classes[0]?.id ?? '');
        saveProjectLocal(starter, user.uid);
        hydratedRef.current = true;
        await pushToCloud(user.uid, user.email, starter, true);
      } catch (err) {
        if (cancelled) return;
        // Fallback to per-UID local cache so app stays usable even if Firestore rules/network fail
        const msg = mapFirebaseError(err);
        setSyncStatus('error');
        setSyncError(msg);
        const fallback = loadProjectLocal(user.uid) ?? buildInitialProject(createTHPTChuVanAn, `proj_${Date.now()}`);
        setProject(fallback);
        setActiveEntityType('class');
        setActiveEntityId(fallback.classes[0]?.id ?? '');
        hydratedRef.current = true;
      } finally {
        if (!cancelled) setLoadingCloudList(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, pushToCloud]);

  // Debounced auto-save to UID LocalStorage + Firestore on every project edit
  useEffect(() => {
    if (!user || !project || !hydratedRef.current) return;
    saveProjectLocal(project, user.uid);

    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    setSyncStatus('saving');
    saveTimerRef.current = window.setTimeout(() => {
      pushToCloud(user.uid, user.email, project, true);
    }, 1400);

    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [project, user, pushToCloud]);

  const updateProject = useCallback(
    (updater: (prev: ProjectData) => ProjectData, toastMsg?: string) => {
      setProject((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (next === prev) return prev;
        setPast((h) => [...h.slice(-39), prev]);
        setFuture([]);
        return next;
      });
      if (toastMsg) showToast(toastMsg);
    },
    [showToast],
  );

  const handleUndo = useCallback(() => {
    setPast((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setProject((curr) => {
        if (curr) setFuture((f) => [curr, ...f.slice(0, 39)]);
        return previous;
      });
      showToast('Đã hoàn tác thao tác trước.');
      return h.slice(0, -1);
    });
  }, [showToast]);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setProject((curr) => {
        if (curr) setPast((h) => [...h.slice(-39), curr]);
        return next;
      });
      showToast('Đã làm lại thao tác.');
      return f.slice(1);
    });
  }, [showToast]);

  // Global Keyboard Shortcuts: Ctrl+K, Ctrl+Z, Ctrl+Y
  useEffect(() => {
    if (!user || !project) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
        return;
      }
      if (isEditingInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, project, handleUndo, handleRedo]);

  const metrics = useMemo(() => (project ? evaluateQuality(project) : null), [project]);
  const issues = useMemo(() => (project ? diagnoseProject(project) : []), [project]);

  const handleRunAutoSchedule = useCallback(() => {
    if (!project) return;
    const res = autoSchedule(project, { keepExistingUnlocked: false, maxAttempts: 5 });
    updateProject(
      (prev) => ({ ...prev, placements: res.placements }),
      `Xếp TKB tự động hoàn tất: Đạt ${res.placedPercent}% • Điểm chất lượng ${res.qualityScore}/100!`,
    );
  }, [project, updateProject]);

  const handleRunQuickOptimize = useCallback(() => {
    if (!project) return;
    const res = autoOptimize(
      project,
      {
        step1SpreadSingle: true,
        step2CompactTwo: true,
        step3CompactThree: false,
        step4RemoveTwoGaps: true,
        step5RemoveOneGapAndP15: true,
      },
      2400,
    );
    updateProject(
      (prev) => ({ ...prev, placements: res.placements }),
      `Tối ưu 5 bước xong (${res.improvedMoves} hoán đổi): ${res.beforeScore} → ${res.afterScore}/100 điểm!`,
    );
  }, [project, updateProject]);

  const handleLoadPreset = useCallback(
    (presetId: string) => {
      const preset = SAMPLE_PRESETS.find((p) => p.id === presetId);
      if (!preset || !project) return;
      // Keep current cloud project ID so user replaces data inside active project cleanly
      const fresh = buildInitialProject(preset.create, project.id);
      updateProject(() => fresh, `Đã nạp dữ liệu mẫu "${fresh.schoolInfo.schoolName}" và đồng bộ lên Firebase!`);
      setActiveEntityType('class');
      setActiveEntityId(fresh.classes[0]?.id ?? '');
      setActiveSection('workbench');
    },
    [project, updateProject],
  );

  const handleJumpEntity = useCallback((type: EntityTab, id: string) => {
    setActiveEntityType(type);
    setActiveEntityId(id);
    setActiveSection('workbench');
  }, []);

  const handleApplyFix = useCallback(
    (fix: NonNullable<DiagnosticIssue['fixAction']>) => {
      updateProject((prev) => applyDiagnosticFix(prev, fix), `Đã áp dụng khắc phục: ${fix.label}.`);
    },
    [updateProject],
  );

  // Cloud Project Manager Actions
  const handleRefreshCloudList = async () => {
    if (!user) return;
    setLoadingCloudList(true);
    try {
      const list = await listUserProjects(user.uid);
      setCloudProjects(list);
      setSyncError(null);
    } catch (err) {
      setSyncError(mapFirebaseError(err));
    } finally {
      setLoadingCloudList(false);
    }
  };

  const handleOpenCloudProject = async (projectId: string) => {
    if (!user) return;
    setSyncStatus('loading');
    try {
      const loaded = await loadUserProject(user.uid, projectId);
      if (!loaded) {
        showToast('Không tìm thấy dữ liệu dự án này trên Firebase.');
        setSyncStatus('synced');
        return;
      }
      setProject(loaded);
      setPast([]);
      setFuture([]);
      setActiveEntityType('class');
      setActiveEntityId(loaded.classes[0]?.id ?? '');
      setCloudModalOpen(false);
      setSyncStatus('synced');
      showToast(`Đã mở dự án "${loaded.schoolInfo.schoolName}" từ Firebase.`);
    } catch (err) {
      setSyncStatus('error');
      setSyncError(mapFirebaseError(err));
    }
  };

  const handleCreateCloudProject = async (presetId: string, customName: string) => {
    if (!user) return;
    const preset = SAMPLE_PRESETS.find((p) => p.id === presetId) ?? SAMPLE_PRESETS[0];
    const newProj = buildInitialProject(preset.create, `proj_${Date.now()}`, customName || undefined);
    setProject(newProj);
    setPast([]);
    setFuture([]);
    setActiveEntityType('class');
    setActiveEntityId(newProj.classes[0]?.id ?? '');
    await pushToCloud(user.uid, user.email, newProj, false);
    setCloudModalOpen(false);
  };

  const handleDuplicateCloudProject = async (newName: string) => {
    if (!user || !project) return;
    const copy: ProjectData = {
      ...structuredClone(project),
      id: `proj_${Date.now()}`,
      schoolInfo: { ...project.schoolInfo, schoolName: newName },
      updatedAt: new Date().toISOString(),
    };
    setProject(copy);
    setPast([]);
    setFuture([]);
    await pushToCloud(user.uid, user.email, copy, false);
    setCloudModalOpen(false);
  };

  const handleDeleteCloudProject = async (projectId: string) => {
    if (!user) return;
    try {
      await deleteUserProject(user.uid, projectId);
      const remaining = cloudProjects.filter((p) => p.id !== projectId);
      setCloudProjects(remaining);
      showToast('Đã xóa dự án khỏi Firebase.');
      if (project?.id === projectId && remaining[0]) {
        await handleOpenCloudProject(remaining[0].id);
      }
    } catch (err) {
      setSyncError(mapFirebaseError(err));
    }
  };

  const handleSignOut = async () => {
    if (user && project) {
      await pushToCloud(user.uid, user.email, project, true);
    }
    await signOut(auth);
  };

  // 1. Auth Boot Loading
  if (!authReady) {
    return (
      <div className="auth-loading">
        <div className="brand-icon" style={{ width: 42, height: 42 }}>
          <CalendarRange size={22} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
          <Loader2 size={16} className="spin" />
          <span>Đang kết nối Firebase & kiểm tra phiên đăng nhập...</span>
        </div>
      </div>
    );
  }

  // 2. Not Signed In -> Firebase Login Screen
  if (!user) {
    return <LoginScreen theme={theme} onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))} />;
  }

  // 3. Signed In, Hydrating User's Cloud Project
  if (!project || !metrics) {
    return (
      <div className="auth-loading">
        <div className="brand-icon" style={{ width: 42, height: 42 }}>
          <CalendarRange size={22} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
          <Loader2 size={16} className="spin" />
          <span>Đang tải dữ liệu thời khóa biểu của {user.email}...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <TopBar
        project={project}
        activeSection={activeSection}
        onChangeSection={setActiveSection}
        metrics={metrics}
        issueCount={issues.filter((i) => i.severity === 'error').length}
        canUndo={past.length > 0}
        canRedo={future.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onLoadPreset={handleLoadPreset}
        onOpenCommandPalette={() => setCmdOpen(true)}
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
        onOpenDiagnostics={() => {
          setDrawerOpen(true);
          setDrawerTab('diagnostics');
        }}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        userEmail={user.email ?? 'Tài khoản'}
        syncStatus={syncStatus}
        onOpenCloudModal={() => setCloudModalOpen(true)}
      />

      <div className="app-body">
        <main className="app-main">
          {activeSection === 'data' && (
            <DataManager
              project={project}
              issues={issues}
              onChangeProject={updateProject}
              onGoNext={() => setActiveSection('constraints')}
              onToast={showToast}
            />
          )}

          {activeSection === 'constraints' && (
            <ConstraintsManager
              project={project}
              onChangeProject={updateProject}
              onGoNext={() => setActiveSection('workbench')}
            />
          )}

          {activeSection === 'workbench' && (
            <TimetableWorkbench
              project={project}
              metrics={metrics}
              activeEntityType={activeEntityType}
              activeEntityId={activeEntityId}
              onSelectEntity={(t, id) => {
                setActiveEntityType(t);
                setActiveEntityId(id);
              }}
              onChangeProject={updateProject}
              onRunAutoSchedule={handleRunAutoSchedule}
              onToast={showToast}
            />
          )}

          {activeSection === 'analytics' && (
            <AnalyticsView
              project={project}
              metrics={metrics}
              onJumpTeacher={(tid) => handleJumpEntity('teacher', tid)}
            />
          )}

          {activeSection === 'export' && <ExportCenter project={project} onToast={showToast} />}
        </main>

        <QuickDrawer
          open={drawerOpen}
          activeTab={drawerTab}
          onChangeTab={setDrawerTab}
          project={project}
          metrics={metrics}
          issues={issues}
          onUpdateNotebook={(text) => setProject((p) => (p ? { ...p, notebook: text } : p))}
          onJumpTeacher={(tid) => handleJumpEntity('teacher', tid)}
          onApplyFix={handleApplyFix}
        />
      </div>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        project={project}
        onNavigateSection={setActiveSection}
        onJumpEntity={handleJumpEntity}
        onRunAutoSchedule={handleRunAutoSchedule}
        onRunQuickOptimize={handleRunQuickOptimize}
        onExportExcel={() => {
          exportTimetableToExcel(project, { includeDepartmentSheets: true });
          showToast('Đã xuất file Excel (.xlsx)!');
        }}
        onExportWebsite={() => {
          exportStandaloneWebsite(project);
          showToast('Đã xuất file Website TKB độc lập (.html)!');
        }}
      />

      <CloudProjectsModal
        open={cloudModalOpen}
        onClose={() => setCloudModalOpen(false)}
        userEmail={user.email ?? 'Tài khoản'}
        currentProjectId={project.id}
        currentSchoolName={project.schoolInfo.schoolName}
        syncStatus={syncStatus}
        syncError={syncError}
        cloudProjects={cloudProjects}
        loadingList={loadingCloudList}
        onRefreshList={handleRefreshCloudList}
        onSyncNow={() => pushToCloud(user.uid, user.email, project, false)}
        onOpenProject={handleOpenCloudProject}
        onCreateFromPreset={handleCreateCloudProject}
        onDuplicateCurrent={handleDuplicateCloudProject}
        onDeleteProject={handleDeleteCloudProject}
        onSignOut={handleSignOut}
      />

      {toasts.length > 0 && (
        <div className="toast-container" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className="toast">
              <CheckCircle2 size={15} style={{ color: '#4ade80', flexShrink: 0 }} />
              <span>{t.text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;
