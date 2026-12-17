import type { SmileCareDesktopAPI } from "../../electron/preload";

declare global {
  interface Window {
    smileCareAPI?: SmileCareDesktopAPI;
  }
}

export {};
