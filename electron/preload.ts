import { contextBridge, ipcRenderer } from "electron";

export interface PrinterDevice {
  name: string;
  displayName: string;
  description: string;
  status: number;
  isDefault: boolean;
}

export interface PrintHtmlRequest {
  html: string;
  printerName?: string;
  silent?: boolean;
}

export interface ExportPdfRequest {
  html: string;
  defaultFileName: string;
  saveDialog?: boolean;
}

export interface SmileCareDesktopAPI {
  getAppInfo: () => Promise<{ version: string; platform: string; isPackaged: boolean }>;
  listPrinters: () => Promise<PrinterDevice[]>;
  printHtml: (req: PrintHtmlRequest) => Promise<{ success: boolean; error?: string }>;
  exportPdf: (
    req: ExportPdfRequest,
  ) => Promise<{ success: boolean; canceled?: boolean; filePath?: string; pdfBase64?: string; error?: string }>;
  readAssetDataUrl: (assetUrl: string) => Promise<string>;
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  isWindowMaximized: () => Promise<boolean>;
}

const api: SmileCareDesktopAPI = {
  getAppInfo: () => ipcRenderer.invoke("app:get-info"),
  listPrinters: () => ipcRenderer.invoke("printers:list"),
  printHtml: (req) => ipcRenderer.invoke("printers:print-html", req),
  exportPdf: (req) => ipcRenderer.invoke("printers:export-pdf", req),
  readAssetDataUrl: (assetUrl) => ipcRenderer.invoke("app:read-asset-data-url", assetUrl),
  minimizeWindow: () => ipcRenderer.invoke("window:minimize"),
  toggleMaximizeWindow: () => ipcRenderer.invoke("window:toggle-maximize"),
  closeWindow: () => ipcRenderer.invoke("window:close"),
  isWindowMaximized: () => ipcRenderer.invoke("window:is-maximized"),
};

contextBridge.exposeInMainWorld("smileCareAPI", api);
