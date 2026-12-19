"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileCheck2,
  FileDiff,
  FolderKanban,
  HelpCircle,
  LayoutTemplate,
  ScanText,
  Settings,
  Target,
  Upload,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { STAGE_THEMES } from "@/lib/stageThemes";
import { cn } from "@/lib/utils";
import type { WorkbenchStage } from "@/stores/workbenchStore";

interface AppShellProps {
  activeStage?: WorkbenchStage | null;
  availableStages?: WorkbenchStage[];
  onSelectStage?: (stage: WorkbenchStage) => void;
  sessionLabel?: string;
  quotaLabel?: string;
  isPreview?: boolean;
  children: React.ReactNode;
}

const RAIL_ITEMS: Array<{ stage: WorkbenchStage; label: string; icon: typeof Upload }> = [
  { stage: 1, label: "Upload", icon: Upload },
  { stage: 2, label: "Parser", icon: ScanText },
  { stage: 3, label: "Profile", icon: FileCheck2 },
  { stage: 4, label: "Gap", icon: Target },
  { stage: 5, label: "Clarify", icon: HelpCircle },
  { stage: 6, label: "Diff", icon: FileDiff },
  { stage: 7, label: "Studio", icon: LayoutTemplate },
  { stage: 8, label: "Hub", icon: FolderKanban },
];

const MOBILE_STEPS: Array<{ stage: WorkbenchStage; label: string; match: WorkbenchStage[] }> = [
  { stage: 1, label: "Upload", match: [1, 2] },
  { stage: 3, label: "Profile", match: [3, 4] },
  { stage: 5, label: "Clarify", match: [5] },
  { stage: 6, label: "Diff", match: [6, 7, 8] },
];

export function AppShell({
  activeStage = null,
  availableStages,
  onSelectStage,
  sessionLabel,
  quotaLabel,
  isPreview = false,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const currentTheme = activeStage ? STAGE_THEMES[activeStage] : null;

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      {/* Bold Top Bar with BrandLogo + subtle stage accent rule */}
      <header className="no-print sticky top-0 z-30 bg-surface/95 backdrop-blur-md border-b border-hairline">
        <div className="h-14 flex items-center justify-between px-4 lg:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="flex items-center gap-2.5 text-sm font-display font-bold tracking-tight text-ink hover:opacity-80 transition-opacity whitespace-nowrap shrink-0"
            >
              <BrandLogo size={28} />
              <span>Candidate Copilot</span>
            </Link>
            {sessionLabel && (
              <>
                <span className="text-strong-border hidden sm:inline">/</span>
                <span className="text-xs font-medium text-ink-secondary truncate hidden sm:inline max-w-[280px]">
                  {sessionLabel}
                </span>
              </>
            )}
            {isPreview && (
              <span className="px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-mono font-semibold bg-subtle text-ink-secondary border border-strong-border whitespace-nowrap shrink-0">
                UI Preview
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {quotaLabel && (
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold text-ink-secondary bg-subtle border border-hairline font-mono whitespace-nowrap">
                {quotaLabel}
              </span>
            )}
            <Link
              href="/settings"
              className={cn(
                "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0",
                pathname === "/settings"
                  ? "bg-[#0F172A] text-white border-[#0F172A]"
                  : "bg-surface text-ink-secondary border-hairline hover:bg-subtle hover:text-ink"
              )}
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Settings</span>
            </Link>
          </div>
        </div>
        {/* Crisp stage-coded progress line */}
        <div
          className="h-[2.5px] w-full transition-colors duration-300"
          style={{ backgroundColor: currentTheme ? currentTheme.accentHex : "#1E3A5F" }}
          aria-hidden="true"
        />
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Desktop slim left icon rail with bold stage-coded active states */}
        <aside
          aria-label="Workflow stages"
          className="no-print hidden md:flex flex-col items-center w-[70px] shrink-0 bg-surface border-e border-hairline py-3 gap-1.5"
        >
          {RAIL_ITEMS.map(({ stage, label, icon: Icon }) => {
            const active = activeStage === stage;
            const theme = STAGE_THEMES[stage];
            const unlocked = !availableStages || availableStages.includes(stage);
            const clickable = Boolean(onSelectStage) && unlocked;
            return (
              <button
                key={stage}
                type="button"
                disabled={!clickable}
                onClick={() => onSelectStage?.(stage)}
                title={unlocked ? `${theme.code} / ${label}` : `${theme.code} / ${label} — complete previous steps first`}
                aria-label={`${label} stage`}
                aria-current={active ? "step" : undefined}
                className={cn(
                  "w-12 py-2 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-all border",
                  active
                    ? theme.railActiveClass
                    : clickable
                      ? "text-ink-muted hover:text-ink hover:bg-subtle border-transparent"
                      : "text-ink-muted/45 border-transparent cursor-not-allowed",
                  !clickable && !active && "opacity-55"
                )}
              >
                <Icon className="w-4 h-4" />
                <span className="leading-none">{label}</span>
              </button>
            );
          })}

          <div className="mt-auto pt-3 border-t border-hairline w-full flex justify-center">
            <Link
              href="/settings"
              title="Settings & Privacy"
              aria-label="Settings"
              aria-current={pathname === "/settings" ? "page" : undefined}
              className={cn(
                "w-12 py-2 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors border",
                pathname === "/settings"
                  ? "bg-[#0F172A] text-white border-[#0F172A]"
                  : "text-ink-muted hover:text-ink hover:bg-subtle border-transparent"
              )}
            >
              <Settings className="w-4 h-4" />
              <span className="leading-none">Settings</span>
            </Link>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <main className="flex-1 min-w-0 pb-20 md:pb-0">{children}</main>
      </div>

      {/* Mobile 4-Step Bottom Progress Bar */}
      <nav
        aria-label="Mobile workflow steps"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-surface/95 backdrop-blur-md border-t border-hairline grid grid-cols-4"
      >
        {MOBILE_STEPS.map((step) => {
          const isActive = activeStage !== null && step.match.includes(activeStage);
          const theme = STAGE_THEMES[step.stage];
          const unlocked = !availableStages || step.match.some((m) => availableStages.includes(m));
          const targetStage =
            availableStages
              ? (step.match.find((m) => availableStages.includes(m)) ?? step.stage)
              : step.stage;
          const clickable = Boolean(onSelectStage) && unlocked;
          return (
            <button
              key={step.label}
              type="button"
              disabled={!clickable}
              onClick={() => onSelectStage?.(targetStage)}
              aria-current={isActive ? "step" : undefined}
              className={cn(
                "flex flex-col items-center justify-center text-[11px] font-semibold border-t-[3px] transition-colors",
                isActive ? "text-ink" : "border-transparent text-ink-muted",
                !clickable && !isActive && "opacity-40 cursor-not-allowed"
              )}
              style={isActive ? { borderTopColor: theme.accentHex, color: theme.accentHex } : undefined}
            >
              <span>{step.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
