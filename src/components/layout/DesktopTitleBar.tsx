import * as React from "react";
import { Copy, Minus, Square, Wifi, WifiOff, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

export function DesktopTitleBar({ subtitle }: { subtitle?: string }) {
  const { isOnline, dbHealthy, latencyMs } = useAuth();
  const [isMaximized, setIsMaximized] = React.useState(true);
  const isElectron = Boolean(window.smileCareAPI);

  React.useEffect(() => {
    window.smileCareAPI?.isWindowMaximized().then(setIsMaximized).catch(() => {});
  }, []);

  const handleToggleMax = async () => {
    if (!window.smileCareAPI) return;
    const next = await window.smileCareAPI.toggleMaximizeWindow();
    setIsMaximized(next);
  };

  return (
    <div
      className="flex h-9 shrink-0 select-none items-center justify-between border-b border-medical-800/40 bg-gradient-to-r from-medical-900 via-medical-800 to-clinicTeal-700 pl-3 text-white"
      style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
    >
      {/* Left: App Icon + Window Title */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-white/15">
          <svg className="h-3.5 w-3.5 text-white" viewBox="0 0 24 24" fill="currentColor">
            <path d="M7 3C4.5 3 3 5 3 7.5c0 2.1.7 3.7 1.3 5.5.6 1.8 1.2 4.3 1.7 6.3.3 1.1 1.4 1.7 2.4 1.4.8-.2 1.3-.9 1.5-1.8l.7-3.4c.2-.9.9-1.5 1.4-1.5s1.2.6 1.4 1.5l.7 3.4c.2.9.7 1.6 1.5 1.8 1 .3 2.1-.3 2.4-1.4.5-2 1.1-4.5 1.7-6.3.6-1.8 1.3-3.4 1.3-5.5C21 5 19.5 3 17 3c-1.8 0-3.2.8-5 .8S8.8 3 7 3z" />
          </svg>
        </div>
        <span className="truncate text-xs font-semibold tracking-wide">
          Smile Care Desktop{subtitle ? ` — ${subtitle}` : ""}
        </span>
      </div>

      {/* Right: Cloud Indicator + Native Window Controls */}
      <div
        className="flex h-full items-center"
        style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
      >
        <div
          className={cn(
            "mr-3 flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium",
            isOnline && dbHealthy
              ? "bg-emerald-500/20 text-emerald-100"
              : "bg-rose-500/30 text-rose-100",
          )}
        >
          {isOnline && dbHealthy ? (
            <>
              <Wifi className="h-3 w-3" />
              <span>Cloud Connected{latencyMs !== null ? ` (${latencyMs}ms)` : ""}</span>
            </>
          ) : (
            <>
              <WifiOff className="h-3 w-3" />
              <span>Offline</span>
            </>
          )}
        </div>

        {isElectron && (
          <div className="flex h-full items-stretch">
            <button
              type="button"
              onClick={() => window.smileCareAPI?.minimizeWindow()}
              className="flex w-11 items-center justify-center text-white/80 transition-colors hover:bg-white/15 hover:text-white"
              title="Minimize"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleToggleMax}
              className="flex w-11 items-center justify-center text-white/80 transition-colors hover:bg-white/15 hover:text-white"
              title={isMaximized ? "Restore Down" : "Maximize"}
            >
              {isMaximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
            </button>
            <button
              type="button"
              onClick={() => window.smileCareAPI?.closeWindow()}
              className="flex w-11 items-center justify-center text-white/80 transition-colors hover:bg-rose-600 hover:text-white"
              title="Close Smile Care"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
