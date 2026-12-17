import { app, BrowserWindow, dialog, ipcMain, Menu } from "electron";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let mainWindow: BrowserWindow | null = null;
let splashWindow: BrowserWindow | null = null;

const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);

function getAssetPath(...segments: string[]): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "app.asar", "dist", ...segments);
  }
  return path.join(__dirname, "..", "public", ...segments);
}

function createSplashWindow(): BrowserWindow {
  const splash = new BrowserWindow({
    width: 440,
    height: 300,
    frame: false,
    resizable: false,
    movable: true,
    center: true,
    alwaysOnTop: true,
    backgroundColor: "#0d5c87",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const splashHtml = `<!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />
      <style>
        body {
          margin: 0;
          height: 100vh;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          font-family: "Segoe UI", system-ui, sans-serif;
          background: linear-gradient(145deg, #09476a 0%, #1273a6 55%, #3d7b74 100%);
          color: #ffffff;
          user-select: none;
        }
        .logo {
          width: 64px;
          height: 64px;
          border-radius: 16px;
          background: rgba(255,255,255,0.14);
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 16px;
          border: 1px solid rgba(255,255,255,0.25);
        }
        h1 { margin: 0; font-size: 24px; font-weight: 700; letter-spacing: 0.4px; }
        p { margin: 6px 0 0; font-size: 13px; color: rgba(255,255,255,0.85); }
        .loader {
          margin-top: 24px;
          width: 160px;
          height: 4px;
          background: rgba(255,255,255,0.2);
          border-radius: 999px;
          overflow: hidden;
        }
        .bar {
          width: 45%;
          height: 100%;
          background: #ffffff;
          border-radius: 999px;
          animation: slide 1.1s infinite ease-in-out;
        }
        @keyframes slide {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(320%); }
        }
      </style>
    </head>
    <body>
      <div class="logo">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="white">
          <path d="M7 3C4.5 3 3 5 3 7.5c0 2.1.7 3.7 1.3 5.5.6 1.8 1.2 4.3 1.7 6.3.3 1.1 1.4 1.7 2.4 1.4.8-.2 1.3-.9 1.5-1.8l.7-3.4c.2-.9.9-1.5 1.4-1.5s1.2.6 1.4 1.5l.7 3.4c.2.9.7 1.6 1.5 1.8 1 .3 2.1-.3 2.4-1.4.5-2 1.1-4.5 1.7-6.3.6-1.8 1.3-3.4 1.3-5.5C21 5 19.5 3 17 3c-1.8 0-3.2.8-5 .8S8.8 3 7 3z"/>
        </svg>
      </div>
      <h1>Smile Care</h1>
      <p>Hospital Prescription &amp; Patient Management</p>
      <div class="loader"><div class="bar"></div></div>
    </body>
  </html>`;

  splash.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(splashHtml)}`);
  return splash;
}

function createMainWindow(): void {
  const iconCandidate = path.join(__dirname, "..", "build", "icon.ico");
  const win = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 1280,
    minHeight: 720,
    frame: false,
    show: false,
    title: "Smile Care — Hospital Prescription & Patient Management",
    backgroundColor: "#f8fafc",
    icon: fs.existsSync(iconCandidate) ? iconCandidate : undefined,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: isDev,
    },
  });

  // Restrict external navigation & popups
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => {
    const allowedOrigin = isDev ? process.env.VITE_DEV_SERVER_URL! : "file://";
    if (!url.startsWith(allowedOrigin)) {
      event.preventDefault();
    }
  });

  win.webContents.on("render-process-gone", (_event, details) => {
    dialog.showErrorBox(
      "Smile Care Renderer Notice",
      `The display process stopped unexpectedly (${details.reason}). The window will reload safely.`,
    );
    if (!win.isDestroyed()) {
      win.reload();
    }
  });

  win.once("ready-to-show", () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    win.maximize();
    win.show();
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }

  mainWindow = win;
}

async function renderHtmlInHiddenWindow<T>(
  html: string,
  action: (win: BrowserWindow) => Promise<T>,
): Promise<T> {
  const tempFile = path.join(os.tmpdir(), `smilecare-print-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
  fs.writeFileSync(tempFile, html, "utf-8");

  const printWin = new BrowserWindow({
    show: false,
    width: 794,
    height: 1123,
    backgroundColor: "#ffffff",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  try {
    await printWin.loadFile(tempFile);
    await printWin.webContents.executeJavaScript("document.fonts ? document.fonts.ready.then(() => true) : true");
    await new Promise((resolve) => setTimeout(resolve, 180));
    return await action(printWin);
  } finally {
    if (!printWin.isDestroyed()) {
      printWin.destroy();
    }
    try {
      if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
    } catch {
      // Ignore cleanup errors
    }
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle("app:get-info", () => ({
    version: app.getVersion(),
    platform: process.platform,
    isPackaged: app.isPackaged,
    assetsHint: getAssetPath("assets"),
  }));

  ipcMain.handle("window:minimize", () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  });

  ipcMain.handle("window:toggle-maximize", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });

  ipcMain.handle("window:close", () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
  });

  ipcMain.handle("window:is-maximized", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    return mainWindow.isMaximized();
  });

  ipcMain.handle("app:read-asset-data-url", (_event, assetUrl: string) => {
    try {
      if (!assetUrl || typeof assetUrl !== "string") return "";
      const distRoot = path.resolve(
        app.isPackaged ? path.join(process.resourcesPath, "app.asar", "dist") : path.join(__dirname, "..", "dist"),
      );
      let rel = assetUrl;
      if (rel.startsWith("file://")) {
        const parsed = new URL(rel);
        rel = decodeURIComponent(parsed.pathname);
        if (process.platform === "win32" && rel.startsWith("/")) rel = rel.slice(1);
      } else {
        rel = rel.replace(/^\.?\//, "");
        rel = path.join(distRoot, rel);
      }
      const resolved = path.resolve(rel);
      if (!resolved.startsWith(distRoot) || !fs.existsSync(resolved)) {
        return "";
      }
      const ext = path.extname(resolved).toLowerCase();
      const mime =
        ext === ".woff2"
          ? "font/woff2"
          : ext === ".woff"
            ? "font/woff"
            : ext === ".jpg" || ext === ".jpeg"
              ? "image/jpeg"
              : ext === ".png"
                ? "image/png"
                : "application/octet-stream";
      const b64 = fs.readFileSync(resolved).toString("base64");
      return `data:${mime};base64,${b64}`;
    } catch {
      return "";
    }
  });

  ipcMain.handle("printers:list", async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return [];
    const printers = await mainWindow.webContents.getPrintersAsync();
    return printers.map((p) => ({
      name: p.name,
      displayName: p.displayName || p.name,
      description: p.description || "",
      status: p.status,
      isDefault: Boolean(p.isDefault),
    }));
  });

  ipcMain.handle("printers:print-html", async (_event, req: { html: string; printerName?: string; silent?: boolean }) => {
    try {
      if (!req?.html) {
        return { success: false, error: "Empty print document" };
      }

      return await renderHtmlInHiddenWindow(req.html, (printWin) => {
        return new Promise<{ success: boolean; error?: string }>((resolve) => {
          printWin.webContents.print(
            {
              silent: Boolean(req.silent),
              deviceName: req.printerName || undefined,
              printBackground: true,
              pageSize: "A4",
              margins: { marginType: "none" },
            },
            (success, failureReason) => {
              if (success) {
                resolve({ success: true });
              } else {
                resolve({ success: false, error: failureReason || "Print cancelled or failed" });
              }
            },
          );
        });
      });
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Printer communication error",
      };
    }
  });

  ipcMain.handle(
    "printers:export-pdf",
    async (_event, req: { html: string; defaultFileName: string; saveDialog?: boolean }) => {
      try {
        if (!req?.html) {
          return { success: false, error: "Empty PDF document" };
        }

        const pdfBuffer = await renderHtmlInHiddenWindow(req.html, async (printWin) => {
          return await printWin.webContents.printToPDF({
            pageSize: "A4",
            printBackground: true,
            preferCSSPageSize: true,
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
          });
        });

        const pdfBase64 = pdfBuffer.toString("base64");

        if (req.saveDialog !== false && mainWindow && !mainWindow.isDestroyed()) {
          const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
            title: "Save Prescription PDF",
            defaultPath: req.defaultFileName || "SmileCare-Prescription.pdf",
            filters: [{ name: "PDF Document", extensions: ["pdf"] }],
          });

          if (canceled || !filePath) {
            return { success: true, canceled: true, pdfBase64 };
          }

          fs.writeFileSync(filePath, pdfBuffer);
          return { success: true, canceled: false, filePath, pdfBase64 };
        }

        return { success: true, canceled: false, pdfBase64 };
      } catch (err) {
        return {
          success: false,
          error: err instanceof Error ? err.message : "Failed to generate PDF",
        };
      }
    },
  );
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  process.on("uncaughtException", (error) => {
    console.error("Uncaught Electron main exception:", error.message);
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    registerIpcHandlers();
    splashWindow = createSplashWindow();
    createMainWindow();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
}
