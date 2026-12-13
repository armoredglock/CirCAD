import type { GerberBundle } from '../engine/pcbEngine';
import type { CircuitProject } from '../types/eda';

export interface RecentProjectEntry {
  name: string;
  folderPath: string;
  boardLabel: string;
  updatedAt: string;
}

interface DesktopBridge {
  isDesktop: boolean;
  getDefaultProjectsDir: () => Promise<string>;
  pickDirectory: () => Promise<string | null>;
  createProjectFolder: (args: {
    baseDir: string;
    name: string;
    project: CircuitProject;
    boardLabel: string;
  }) => Promise<{ folderPath: string; entry: RecentProjectEntry }>;
  openProjectFolder: (folderPath?: string) => Promise<{
    folderPath: string;
    boardLabel: string;
    project: CircuitProject;
  } | null>;
  saveProjectToFolder: (args: {
    folderPath: string;
    project: CircuitProject;
    boardLabel: string;
  }) => Promise<{ ok: boolean; savedAt: string }>;
  exportGerbersToFolder: (args: {
    folderPath: string;
    bundle: GerberBundle;
  }) => Promise<{ gerberDir: string }>;
  exportProjectPdf?: (args: {
    html: string;
    defaultFileName: string;
  }) => Promise<{ saved: boolean; filePath?: string }>;
  getRecentProjects: () => Promise<RecentProjectEntry[]>;
  removeRecentProject: (folderPath: string) => Promise<RecentProjectEntry[]>;
  showItemInFolder: (targetPath: string) => Promise<void>;
  checkForUpdates?: (repoSlug: string) => Promise<{
    hasUpdate: boolean;
    currentVersion: string;
    latestVersion?: string;
    releaseName?: string;
    releaseUrl?: string;
    downloadUrl?: string;
    notes?: string;
    error?: string;
  }>;
  downloadAndInstallUpdate?: (downloadUrl: string) => Promise<{
    ok: boolean;
    openedBrowser?: boolean;
    error?: string;
  }>;
  onUpdateProgress?: (cb: (data: { percent: number; status: string }) => void) => () => void;
  openExternal?: (url: string) => Promise<void>;
  onRequestClose?: (cb: () => void) => () => void;
  confirmClose?: () => void;
}

declare global {
  interface Window {
    circuitCAD?: DesktopBridge;
  }
}

const LS_RECENT_KEY = 'circuitforge_recent_projects_v1';
const LS_PROJECTS_PREFIX = 'circuitforge_proj_';

export const isDesktopApp = (): boolean => Boolean(window.circuitCAD?.isDesktop);

export async function getDefaultProjectsDir(): Promise<string> {
  if (window.circuitCAD) return window.circuitCAD.getDefaultProjectsDir();
  return 'D:\\circuitCAD\\Projects';
}

export async function pickDirectory(): Promise<string | null> {
  if (window.circuitCAD) return window.circuitCAD.pickDirectory();
  return null;
}

export async function getRecentProjects(): Promise<RecentProjectEntry[]> {
  if (window.circuitCAD) return window.circuitCAD.getRecentProjects();
  try {
    return JSON.parse(localStorage.getItem(LS_RECENT_KEY) || '[]');
  } catch {
    return [];
  }
}

export async function removeRecentProject(folderPath: string): Promise<RecentProjectEntry[]> {
  if (window.circuitCAD) return window.circuitCAD.removeRecentProject(folderPath);
  const next = (await getRecentProjects()).filter((r) => r.folderPath !== folderPath);
  localStorage.setItem(LS_RECENT_KEY, JSON.stringify(next));
  return next;
}

export async function createProjectFolder(
  baseDir: string,
  name: string,
  project: CircuitProject,
  boardLabel: string
): Promise<{ folderPath: string; entry: RecentProjectEntry }> {
  if (window.circuitCAD) {
    return window.circuitCAD.createProjectFolder({ baseDir, name, project, boardLabel });
  }
  const safeName = name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'Untitled';
  const folderPath = `${baseDir}\\${safeName}`;
  const entry: RecentProjectEntry = {
    name: project.name,
    folderPath,
    boardLabel,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(`${LS_PROJECTS_PREFIX}${folderPath}`, JSON.stringify(project));
  const recent = [entry, ...(await getRecentProjects()).filter((r) => r.folderPath !== folderPath)];
  localStorage.setItem(LS_RECENT_KEY, JSON.stringify(recent));
  return { folderPath, entry };
}

export async function openProjectFolder(folderPath?: string): Promise<{
  folderPath: string;
  boardLabel: string;
  project: CircuitProject;
} | null> {
  if (window.circuitCAD) {
    return window.circuitCAD.openProjectFolder(folderPath);
  }
  if (!folderPath) return null;
  const raw = localStorage.getItem(`${LS_PROJECTS_PREFIX}${folderPath}`);
  if (!raw) return null;
  const recent = await getRecentProjects();
  const entry = recent.find((r) => r.folderPath === folderPath);
  return {
    folderPath,
    boardLabel: entry?.boardLabel ?? 'Custom',
    project: JSON.parse(raw) as CircuitProject,
  };
}

export async function saveProjectToFolder(
  folderPath: string,
  project: CircuitProject,
  boardLabel: string
): Promise<void> {
  if (window.circuitCAD) {
    await window.circuitCAD.saveProjectToFolder({ folderPath, project, boardLabel });
    return;
  }
  localStorage.setItem(`${LS_PROJECTS_PREFIX}${folderPath}`, JSON.stringify(project));
}

export async function exportGerbersToFolder(
  folderPath: string,
  bundle: GerberBundle
): Promise<string | null> {
  if (window.circuitCAD) {
    const res = await window.circuitCAD.exportGerbersToFolder({ folderPath, bundle });
    return res.gerberDir;
  }
  return null;
}

export async function openFolderInOS(targetPath: string): Promise<void> {
  if (window.circuitCAD) {
    await window.circuitCAD.showItemInFolder(targetPath);
  }
}
