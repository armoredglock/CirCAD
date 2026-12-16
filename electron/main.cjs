const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

function getRecentFilePath() {
  return path.join(app.getPath('userData'), 'recent-projects.json');
}

function readRecentProjects() {
  try {
    const file = getRecentFilePath();
    if (!fs.existsSync(file)) return [];
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function writeRecentProjects(list) {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(getRecentFilePath(), JSON.stringify(list.slice(0, 20), null, 2), 'utf8');
  } catch {
    // ignore
  }
}

function upsertRecent(entry) {
  const existing = readRecentProjects().filter((r) => r.folderPath !== entry.folderPath);
  const next = [entry, ...existing];
  writeRecentProjects(next);
  return next;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeProjectFiles(folderPath, project, boardLabel) {
  ensureDir(folderPath);
  ensureDir(path.join(folderPath, 'schematic'));
  ensureDir(path.join(folderPath, 'pcb'));
  ensureDir(path.join(folderPath, 'firmware'));
  ensureDir(path.join(folderPath, 'gerbers'));

  const cfproj = {
    format: 'circuitforge-project',
    version: '0.1.0',
    name: project.name,
    boardLabel: boardLabel || 'Custom',
    updatedAt: new Date().toISOString(),
    project,
  };

  fs.writeFileSync(
    path.join(folderPath, 'project.cfproj'),
    JSON.stringify(cfproj, null, 2),
    'utf8'
  );
  fs.writeFileSync(
    path.join(folderPath, 'schematic', 'main.sch.json'),
    JSON.stringify({ components: project.components, wires: project.wires }, null, 2),
    'utf8'
  );
  fs.writeFileSync(
    path.join(folderPath, 'pcb', 'board.pcb.json'),
    JSON.stringify(project.pcb, null, 2),
    'utf8'
  );

  // Write real .sch, .pcb, and .ino/.py/.c files for every Design Sheet & Firmware file
  const sheets =
    Array.isArray(project.sheets) && project.sheets.length > 0
      ? project.sheets
      : [
          {
            id: 'sheet_main',
            name: 'main',
            components: project.components || [],
            wires: project.wires || [],
            pcb: project.pcb,
            code: project.code,
            firmwareFiles: project.firmwareFiles,
          },
        ];

  for (const sh of sheets) {
    const safeSh = String(sh.name || 'main').replace(/[<>:"/\\|?*]+/g, '_');
    fs.writeFileSync(
      path.join(folderPath, 'schematic', `${safeSh}.sch`),
      JSON.stringify({ name: sh.name, components: sh.components, wires: sh.wires }, null, 2),
      'utf8'
    );
    fs.writeFileSync(
      path.join(folderPath, 'pcb', `${safeSh}.pcb`),
      JSON.stringify(sh.pcb, null, 2),
      'utf8'
    );
    if (Array.isArray(sh.firmwareFiles)) {
      for (const fw of sh.firmwareFiles) {
        const safeFw = String(fw.name || `${safeSh}.ino`).replace(/[<>:"/\\|?*]+/g, '_');
        fs.writeFileSync(path.join(folderPath, 'firmware', safeFw), String(fw.code || ''), 'utf8');
      }
    }
  }

  if (Array.isArray(project.firmwareFiles) && project.firmwareFiles.length > 0) {
    for (const fw of project.firmwareFiles) {
      const safeFw = String(fw.name || 'sketch.ino').replace(/[<>:"/\\|?*]+/g, '_');
      fs.writeFileSync(path.join(folderPath, 'firmware', safeFw), String(fw.code || ''), 'utf8');
    }
  } else if (project.code) {
    fs.writeFileSync(path.join(folderPath, 'firmware', 'sketch.ino'), String(project.code), 'utf8');
  }

  const readmePath = path.join(folderPath, 'firmware', 'README.txt');
  if (!fs.existsSync(readmePath)) {
    fs.writeFileSync(
      readmePath,
      'Place compiled .hex firmware files here to load them into MCU components.\n',
      'utf8'
    );
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    opacity: 0,
    title: 'CirCAD',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    backgroundColor: '#f3f4f6',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  win.removeMenu();
  win.setMenuBarVisibility(false);

  win.once('ready-to-show', () => {
    win.show();
    let op = 0;
    const fade = setInterval(() => {
      op = Math.min(1, op + 0.12);
      if (!win.isDestroyed()) win.setOpacity(op);
      if (op >= 1) clearInterval(fade);
    }, 16);
  });

  win.on('close', (e) => {
    if (!win._forceClose) {
      e.preventDefault();
      win.webContents.send('cad:request-close');
    }
  });

  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  ipcMain.on('cad:confirm-close', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win && !win.isDestroyed()) {
      win._forceClose = true;
      win.close();
    }
  });
  ipcMain.handle('cad:getDefaultProjectsDir', () => {
    const preferred = fs.existsSync('D:\\circuitCAD')
      ? 'D:\\circuitCAD\\Projects'
      : path.join(app.getPath('documents'), 'CircuitForgeProjects');
    ensureDir(preferred);
    return preferred;
  });

  ipcMain.handle('cad:pickDirectory', async () => {
    const res = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('cad:createProjectFolder', (_event, { baseDir, name, project, boardLabel }) => {
    const safeName = name.replace(/[<>:"/\\|?*]+/g, '_').trim() || 'UntitledProject';
    const folderPath = path.join(baseDir, safeName);
    writeProjectFiles(folderPath, project, boardLabel);
    const entry = {
      name: project.name,
      folderPath,
      boardLabel: boardLabel || 'Custom',
      updatedAt: new Date().toISOString(),
    };
    upsertRecent(entry);
    return { folderPath, entry };
  });

  ipcMain.handle('cad:openProjectFolder', async (_event, folderPathArg) => {
    let folderPath = folderPathArg;
    if (!folderPath) {
      const res = await dialog.showOpenDialog({
        title: 'Open CircuitForge Project Folder',
        properties: ['openDirectory'],
      });
      if (res.canceled || res.filePaths.length === 0) return null;
      folderPath = res.filePaths[0];
    }

    const cfprojPath = path.join(folderPath, 'project.cfproj');
    if (!fs.existsSync(cfprojPath)) {
      throw new Error(`No project.cfproj found in ${folderPath}`);
    }
    const parsed = JSON.parse(fs.readFileSync(cfprojPath, 'utf8'));
    const entry = {
      name: parsed.name || path.basename(folderPath),
      folderPath,
      boardLabel: parsed.boardLabel || 'Custom',
      updatedAt: new Date().toISOString(),
    };
    upsertRecent(entry);
    return {
      folderPath,
      boardLabel: entry.boardLabel,
      project: parsed.project,
    };
  });

  ipcMain.handle('cad:saveProjectToFolder', (_event, { folderPath, project, boardLabel }) => {
    writeProjectFiles(folderPath, project, boardLabel);
    upsertRecent({
      name: project.name,
      folderPath,
      boardLabel: boardLabel || 'Custom',
      updatedAt: new Date().toISOString(),
    });
    return { ok: true, savedAt: new Date().toISOString() };
  });

  ipcMain.handle('cad:exportGerbersToFolder', (_event, { folderPath, bundle }) => {
    const gerberDir = path.join(folderPath, 'gerbers');
    ensureDir(gerberDir);
    for (const [filename, content] of Object.entries(bundle)) {
      fs.writeFileSync(path.join(gerberDir, filename), content, 'utf8');
    }
    return { gerberDir };
  });

  ipcMain.handle('cad:exportProjectPdf', async (event, { html, defaultFileName }) => {
    const parentWin = BrowserWindow.fromWebContents(event.sender) || undefined;
    const { canceled, filePath } = await dialog.showSaveDialog(parentWin, {
      title: 'Export Project as PDF',
      defaultPath: defaultFileName || 'CirCAD_Project.pdf',
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
    });
    if (canceled || !filePath) {
      return { saved: false };
    }
    const tmpHtml = path.join(app.getPath('temp'), `circad-export-${Date.now()}.html`);
    fs.writeFileSync(tmpHtml, html, 'utf8');
    const pdfWin = new BrowserWindow({
      show: false,
      webPreferences: { offscreen: true },
    });
    try {
      await pdfWin.loadFile(tmpHtml);
      const pdfBuffer = await pdfWin.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 },
      });
      fs.writeFileSync(filePath, pdfBuffer);
      return { saved: true, filePath };
    } finally {
      if (!pdfWin.isDestroyed()) pdfWin.destroy();
      try {
        fs.unlinkSync(tmpHtml);
      } catch {
        // ignore cleanup errors
      }
    }
  });

  ipcMain.handle('cad:getRecentProjects', () => {
    return readRecentProjects().filter((r) => fs.existsSync(r.folderPath));
  });

  ipcMain.handle('cad:removeRecentProject', (_event, folderPath) => {
    const next = readRecentProjects().filter((r) => r.folderPath !== folderPath);
    writeRecentProjects(next);
    return next;
  });

  ipcMain.handle('cad:showItemInFolder', (_event, targetPath) => {
    if (fs.existsSync(targetPath)) {
      shell.openPath(targetPath);
    }
  });

  ipcMain.handle('cad:openExternal', (_event, url) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      return shell.openExternal(url);
    }
  });

  ipcMain.handle('cad:checkForUpdates', async (_event, repoSlug) => {
    const currentVersion = app.getVersion();
    const rawInput = String(repoSlug || '').trim();
    const urlMatch = rawInput.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s#?]+)/i);
    const cleanRepo = urlMatch
      ? `${urlMatch[1]}/${urlMatch[2].replace(/\.git$/i, '')}`
      : rawInput.replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '').split('/').slice(0, 2).join('/');
    if (!cleanRepo || !cleanRepo.includes('/')) {
      return { hasUpdate: false, currentVersion, error: 'Enter a valid GitHub repo (owner/repo or URL)' };
    }
    const https = require('https');
    const isNewer = (latest, current) => {
      const a = String(latest).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
      const b = String(current).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
      for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const av = a[i] || 0;
        const bv = b[i] || 0;
        if (av > bv) return true;
        if (av < bv) return false;
      }
      return false;
    };
    const fetchJson = (apiUrl) =>
      new Promise((resolve, reject) => {
        const req = https.get(
          apiUrl,
          {
            headers: {
              'User-Agent': 'CirCAD-Updater',
              Accept: 'application/vnd.github+json',
            },
            timeout: 8000,
          },
          (res) => {
            let body = '';
            res.on('data', (chunk) => (body += chunk));
            res.on('end', () => {
              if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                try {
                  resolve(JSON.parse(body));
                } catch (err) {
                  reject(err);
                }
              } else {
                reject(new Error(`GitHub API ${res.statusCode}`));
              }
            });
          }
        );
        req.on('error', reject);
        req.on('timeout', () => {
          req.destroy();
          reject(new Error('Timeout'));
        });
      });
    const fetchText = (url) =>
      new Promise((resolve, reject) => {
        const https = require('https');
        const req = https.get(
          url,
          {
            headers: {
              'User-Agent': 'CirCAD-App',
              Accept: 'application/atom+xml, application/xml, text/html',
            },
            timeout: 8000,
          },
          (res) => {
            if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
              fetchText(res.headers.location).then(resolve, reject);
              return;
            }
            let body = '';
            res.on('data', (chunk) => (body += chunk));
            res.on('end', () => {
              if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                resolve(body);
              } else {
                reject(new Error(`GitHub ${res.statusCode}`));
              }
            });
          }
        );
        req.on('error', reject);
        req.on('timeout', () => {
          req.destroy();
          reject(new Error('Timeout'));
        });
      });

    try {
      let release = null;
      try {
        release = await fetchJson(`https://api.github.com/repos/${cleanRepo}/releases/latest`);
      } catch {
        // Fallback to public GitHub releases Atom feed (no 60/hr API rate limit)
        const atom = await fetchText(`https://github.com/${cleanRepo}/releases.atom`);
        const entryMatch = /<entry>([\s\S]*?)<\/entry>/i.exec(atom);
        if (entryMatch) {
          const entry = entryMatch[1];
          const tagMatch = /releases\/tag\/([^"<\s]+)/i.exec(entry);
          const titleMatch = /<title>([^<]+)<\/title>/i.exec(entry);
          if (tagMatch) {
            const tag = tagMatch[1];
            const ver = tag.replace(/^v/i, '');
            const fileName =
              process.platform === 'win32'
                ? `CirCAD-${ver}-win-x64-Setup.exe`
                : process.platform === 'darwin'
                ? `CirCAD-${ver}-mac-x64.dmg`
                : `CirCAD-${ver}-linux-x64.AppImage`;
            release = {
              tag_name: tag,
              name: titleMatch ? titleMatch[1] : tag,
              html_url: `https://github.com/${cleanRepo}/releases/tag/${tag}`,
              body: '',
              assets: [
                {
                  name: fileName,
                  browser_download_url: `https://github.com/${cleanRepo}/releases/download/${tag}/${fileName}`,
                },
              ],
            };
          }
        }
      }
      if (!release) {
        return { hasUpdate: false, currentVersion, error: 'No published releases found' };
      }

      const latestVersion = String(release.tag_name || '').replace(/^v/i, '');
      const hasUpdate = Boolean(latestVersion && isNewer(latestVersion, currentVersion));
      const assets = Array.isArray(release.assets) ? release.assets : [];
      const extPref =
        process.platform === 'win32'
          ? ['.exe', '.zip']
          : process.platform === 'darwin'
          ? ['.dmg', '.zip']
          : ['.AppImage', '.deb', '.tar.gz'];
      let matchedAsset = null;
      if (process.platform === 'darwin') {
        matchedAsset =
          assets.find((a) => {
            const n = String(a.name || '').toLowerCase();
            return n.endsWith('.dmg') && n.includes('x64');
          }) ||
          assets.find((a) => {
            const n = String(a.name || '').toLowerCase();
            return n.endsWith('.dmg') && !n.includes('arm64');
          }) ||
          assets.find((a) => {
            const n = String(a.name || '').toLowerCase();
            return n.endsWith('.zip') && !n.includes('arm64');
          }) ||
          null;
      } else {
        for (const ext of extPref) {
          matchedAsset = assets.find((a) => String(a.name || '').toLowerCase().endsWith(ext.toLowerCase()));
          if (matchedAsset) break;
        }
      }
      return {
        hasUpdate,
        currentVersion,
        latestVersion,
        releaseName: release.name || `v${latestVersion}`,
        releaseUrl: release.html_url,
        downloadUrl: matchedAsset?.browser_download_url || release.html_url,
        notes: String(release.body || '').slice(0, 400),
      };
    } catch (err) {
      return {
        hasUpdate: false,
        currentVersion,
        error: err instanceof Error ? err.message : 'Update check failed',
      };
    }
  });

  ipcMain.handle('cad:downloadAndInstallUpdate', async (event, downloadUrl) => {
    const urlStr = String(downloadUrl || '').trim();
    if (!/^https?:\/\//i.test(urlStr)) {
      return { ok: false, error: 'Invalid download URL' };
    }
    const isDirectInstaller = /\.(exe|dmg|AppImage|deb|zip)(\?|$)/i.test(urlStr);
    if (!isDirectInstaller) {
      await shell.openExternal(urlStr);
      return { ok: false, openedBrowser: true };
    }

    const https = require('https');
    const http = require('http');
    const { spawn } = require('child_process');
    const sendProgress = (percent, status) => {
      try {
        event.sender.send('cad:update-progress', { percent, status });
      } catch {
        // ignore
      }
    };

    const extMatch = urlStr.match(/\.(exe|dmg|AppImage|deb|zip)(?=\?|$)/i);
    const ext = extMatch ? `.${extMatch[1]}` : '.bin';
    const destPath = path.join(app.getPath('temp'), `CirCAD-update-${Date.now()}${ext}`);

    const downloadWithRedirects = (targetUrl, depth = 0) =>
      new Promise((resolve, reject) => {
        if (depth > 6) return reject(new Error('Too many redirects'));
        const client = targetUrl.startsWith('https:') ? https : http;
        const req = client.get(
          targetUrl,
          { headers: { 'User-Agent': 'CirCAD-Updater' }, timeout: 30000 },
          (res) => {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
              res.resume();
              return resolve(downloadWithRedirects(res.headers.location, depth + 1));
            }
            if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
              return reject(new Error(`Download failed (${res.statusCode})`));
            }
            const total = Number(res.headers['content-length'] || 0);
            let received = 0;
            const out = fs.createWriteStream(destPath);
            res.on('data', (chunk) => {
              received += chunk.length;
              if (total > 0) {
                sendProgress(Math.min(99, Math.round((received / total) * 100)), 'Downloading update...');
              }
            });
            res.pipe(out);
            out.on('finish', () => out.close(() => resolve(destPath)));
            out.on('error', reject);
          }
        );
        req.on('error', reject);
        req.on('timeout', () => {
          req.destroy();
          reject(new Error('Download timed out'));
        });
      });

    try {
      sendProgress(1, 'Connecting to GitHub...');
      await downloadWithRedirects(urlStr);
      sendProgress(100, 'Installing update & restarting...');

      if (process.platform === 'win32' && ext.toLowerCase() === '.exe') {
        const installedExe = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'CirCAD', 'CirCAD.exe');
        const safeDest = destPath.replace(/'/g, "''");
        const safeInstalled = installedExe.replace(/'/g, "''");
        const safeExec = process.execPath.replace(/'/g, "''");
        const psFile = path.join(os.tmpdir(), `circad-update-${Date.now()}.ps1`);
        const safePsFile = psFile.replace(/'/g, "''");
        const psContent = [
          `$ErrorActionPreference = 'SilentlyContinue'`,
          `for ($i = 0; $i -lt 20; $i++) {`,
          `  if (-not (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue)) { break }`,
          `  Start-Sleep -Milliseconds 300`,
          `}`,
          `Get-Process -Name 'CirCAD' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue`,
          `Start-Sleep -Milliseconds 400`,
          `$proc = Start-Process -FilePath '${safeDest}' -ArgumentList '/S' -PassThru -Wait`,
          `Start-Sleep -Milliseconds 600`,
          `Remove-Item -LiteralPath '${safeDest}' -Force -ErrorAction SilentlyContinue`,
          `$targetExe = if (Test-Path -LiteralPath '${safeInstalled}') { '${safeInstalled}' } elseif (Test-Path -LiteralPath '${safeExec}') { '${safeExec}' } else { $null }`,
          `if ($targetExe) { Start-Process -FilePath $targetExe }`,
          `Remove-Item -LiteralPath '${safePsFile}' -Force -ErrorAction SilentlyContinue`,
        ].join('\r\n');
        fs.writeFileSync(psFile, psContent, 'utf8');
        const child = spawn(
          'powershell.exe',
          ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', psFile],
          {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
          }
        );
        child.unref();
        setTimeout(() => app.exit(0), 250);
        return { ok: true };
      }

      if (process.platform === 'darwin' && ext.toLowerCase() === '.dmg') {
        const shScript = `for i in $(seq 1 20); do pgrep -x CirCAD >/dev/null || break; sleep 0.3; done; killall CirCAD 2>/dev/null || true; sleep 0.4; MNT=$(hdiutil attach "${destPath}" -nobrowse -quiet | awk 'END{print $NF}'); cp -Rf "$MNT/CirCAD.app" /Applications/; hdiutil detach "$MNT" -quiet; rm -f "${destPath}"; open -a /Applications/CirCAD.app`;
        const child = spawn('sh', ['-c', shScript], { detached: true, stdio: 'ignore' });
        child.unref();
        setTimeout(() => app.exit(0), 250);
        return { ok: true };
      }

      await shell.openPath(destPath);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Update failed' };
    }
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
