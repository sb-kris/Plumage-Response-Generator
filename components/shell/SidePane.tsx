"use client";

import { useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Check, FolderOpen, Lock, Plug, ScrollText, Sparkles } from "lucide-react";
import { useSetupStore } from "@/store/setup-store";
import { useSurveyStore } from "@/store/survey-store";
import { useWizardStore } from "@/store/wizard-store";
import { SCREENS, isDone, isUnlocked, type ScreenDef } from "@/lib/wizard/screens";
import { PERSONA_BINDING_NAME_FALLBACKS } from "@/lib/surveysparrow/response-builder";
import { useGenerationStore } from "@/store/generation-store";
import { useUnlockState } from "./useUnlockState";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PlumageMark } from "@/components/shared/Wordmark";
import { ConnectionStatusBar } from "@/components/shared/ConnectionStatusBar";
import { PreferencesMenu } from "@/components/shared/PreferencesMenu";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { useActiveRun, type ActiveRun } from "./RunProvider";
import { cn } from "@/lib/utils";

const CONNECT_FIRST = "Connect SurveySparrow and your AI provider on Setup first.";

/** The four numbered steps; Configure groups its screens under one row. */
const STEPS = ([1, 2, 3, 4] as const).map((n) => {
  const screens = SCREENS.filter((s) => s.step === n);
  const grouped = screens.length > 1;
  return {
    n,
    screens,
    grouped,
    label: n === 2 ? "Configure" : n === 4 ? "Generate & push" : screens[0]!.label,
    hint:
      n === 2
        ? "Describe the demo and set the persona, language and timing mix."
        : n === 4
          ? "Generate responses, preview them, then push to SurveySparrow."
          : screens[0]!.hint,
  };
});

const rowBase =
  "flex w-full items-center gap-2.5 rounded-full px-3 py-2 text-left text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";
const rowIdle = "text-sidebar-muted hover:bg-white/10 hover:text-sidebar-foreground";
const rowActive = "bg-sidebar-active text-sidebar-active-foreground";

/**
 * The left pane: the one map of the app. Dark in both themes (the `dark`
 * class scopes the dark tokens to it, so the shared status pills and menus
 * inside read correctly on the dark surface).
 */
export function SidePane({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();

  const ssOk = useSetupStore((s) => s.ssConnection.status === "ok");
  const llmOk = useSetupStore((s) => s.llmConnection.status === "ok");
  const connected = ssOk && llmOk;

  const screen = useWizardStore((s) => s.screen);
  const setScreen = useWizardStore((s) => s.setScreen);
  const unlock = useUnlockState();
  const furthestStep = unlock.furthestStep;

  // Variables on the survey that are not in the draft yet: a nudge on the
  // Custom variables row, so survey variables waiting to be added are seen.
  const surveyVariables = useSurveyStore((s) => s.variables.data);
  const draftVariables = useGenerationStore((s) => s.draft.customVariables);
  const surveyVariablesWaiting = useMemo(() => {
    const added = new Set(draftVariables.map((v) => v.apiIdentifier.toLowerCase()));
    return (surveyVariables ?? []).filter((v) => {
      const name = v.name.toLowerCase();
      // Same rule as the Custom variables screen: only count the ones
      // Plumage can actually fill.
      return (
        !v.personaBinding &&
        !PERSONA_BINDING_NAME_FALLBACKS.has(name) &&
        // SurveySparrow's own Hierarchy defaults: not something to nag about.
        name !== "sys_products" &&
        name !== "sys_stores" &&
        /^[a-z0-9_]{1,35}$/.test(name) &&
        !added.has(name)
      );
    }).length;
  }, [surveyVariables, draftVariables]);

  const run = useActiveRun();
  const onGenerate = pathname === "/generate" || pathname.startsWith("/generate/");

  function openScreen(def: ScreenDef) {
    setScreen(def.id);
    // On /generate the URL follows the store (useScreenUrlSync). From any
    // other page, carry the screen in the link.
    if (!onGenerate) router.push(`/generate?s=${def.id}`);
    onNavigate?.();
  }

  return (
    <div className="dark flex h-full flex-col rounded-lg bg-sidebar text-sidebar-foreground [color-scheme:dark]">
      <div className="flex items-center gap-2.5 px-4 pb-4 pt-5">
        <PlumageMark className="h-8 w-8" />
        <div className="leading-tight">
          <div className="font-display text-lg font-semibold tracking-tight">Plumage</div>
          <div className="text-xs font-medium uppercase tracking-[0.14em] text-sidebar-muted">
            Response Generator
          </div>
        </div>
      </div>

      {/* The steps scroll; Profiles and Logs stay in view below them, however
          short the window or long the open step. */}
      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col">
        <div className="scrollbar-thin min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-3">
        <TopLink href="/" active={pathname === "/"} onNavigate={onNavigate} icon={<Plug />}>
          Setup
          {connected ? <Check className="ml-auto h-4 w-4 opacity-70" aria-label="Connected" /> : null}
        </TopLink>

        <TopLink
          // Carries the current screen so the link never drops it from the URL.
          href={connected ? `/generate?s=${screen}` : "/generate"}
          active={false}
          current={onGenerate}
          onNavigate={onNavigate}
          icon={<Sparkles />}
        >
          Generate
        </TopLink>
        <ol className="ml-[18px] space-y-0.5 border-l border-sidebar-border pl-2.5">
          {STEPS.map((step) => {
            const first = step.screens[0]!;
            const unlocked = connected && isUnlocked(first.id, unlock);
            const inStep = onGenerate && connected && step.screens.some((d) => d.id === screen);
            // A step with one screen carries the pill itself; Configure
            // hands it to whichever of its screens is open.
            const isCurrent = inStep && !step.grouped;
            const done =
              connected &&
              unlocked &&
              !isCurrent &&
              (step.n === 2
                ? // Moved past it, and nothing required is left to fill in.
                  furthestStep >= 3 &&
                  step.screens
                    .filter((d) => d.essential && d.essential !== "variables")
                    .every((d) => isDone(d.id, unlock))
                : step.grouped
                  ? step.screens.every((d) => isDone(d.id, unlock))
                  : isDone(first.id, unlock));
            const lockedWhy = !connected ? CONNECT_FIRST : first.lockedHint;
            const runHere = run && step.screens.some((d) => d.id === run.screen) ? run : null;
            // A run on a screen the person isn't looking at: let them jump to it.
            const runTarget = runHere ? step.screens.find((d) => d.id === runHere.screen) : null;

            const row = (
              <button
                type="button"
                // aria-disabled, not disabled: a locked row stays focusable
                // so its tooltip can say what unlocks it.
                aria-disabled={!unlocked}
                aria-current={isCurrent ? "step" : undefined}
                aria-expanded={step.grouped ? inStep : undefined}
                onClick={() => unlocked && !inStep && openScreen(first)}
                className={cn(
                  rowBase,
                  "py-1.5",
                  isCurrent
                    ? rowActive
                    : inStep
                      ? "text-sidebar-foreground"
                      : unlocked
                        ? rowIdle
                        : "cursor-not-allowed text-sidebar-muted/60",
                )}
              >
                <StepMark n={step.n} current={inStep} done={done} locked={!unlocked} />
                <span className="truncate">{step.label}</span>
              </button>
            );

            return (
              <li key={step.n}>
                {inStep ? (
                  row
                ) : (
                  <Tooltip>
                    <TooltipTrigger asChild>{row}</TooltipTrigger>
                    <TooltipContent side="right" className="max-w-xs">
                      {unlocked ? step.hint : lockedWhy}
                    </TooltipContent>
                  </Tooltip>
                )}
                {step.grouped && inStep ? (
                  <ul className="mb-1.5 ml-[13px] mt-0.5 space-y-px border-l border-sidebar-border pl-2">
                    {step.screens.map((def, i) => {
                      const here = screen === def.id;
                      const filled = !here && isDone(def.id, unlock);
                      const open = isUnlocked(def.id, unlock);
                      const firstOptional = def.optional && !step.screens[i - 1]?.optional;
                      return (
                        <li key={def.id}>
                          {firstOptional ? (
                            <div className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-[0.12em] text-sidebar-muted/70">
                              Optional
                            </div>
                          ) : null}
                          <button
                            type="button"
                            aria-current={here ? "step" : undefined}
                            aria-disabled={!open}
                            onClick={() => open && !here && openScreen(def)}
                            title={open ? def.hint : def.lockedHint}
                            className={cn(
                              rowBase,
                              "gap-2 py-1.5 text-sm",
                              here
                                ? rowActive
                                : open
                                  ? rowIdle
                                  : "cursor-not-allowed text-sidebar-muted/60",
                            )}
                          >
                            <span className="truncate">{def.label}</span>
                            {!open ? (
                              <Lock className="ml-auto h-3 w-3 shrink-0" aria-label="Locked" />
                            ) : filled ? (
                              <Check className="ml-auto h-3.5 w-3.5 shrink-0 opacity-70" aria-label="Filled in" />
                            ) : def.id === "configure.variables" && surveyVariablesWaiting > 0 ? (
                              <span
                                className={cn(
                                  "ml-auto shrink-0 rounded-full px-1.5 text-xs font-semibold tabular-nums",
                                  here ? "bg-black/10" : "bg-white/15 text-sidebar-foreground",
                                )}
                                title={`${surveyVariablesWaiting} on the survey not added yet`}
                                aria-label={`${surveyVariablesWaiting} survey variables not added yet`}
                              >
                                +{surveyVariablesWaiting}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
                {runHere ? (
                  <RunRow
                    run={runHere}
                    onOpen={runTarget && screen !== runTarget.id ? () => openScreen(runTarget) : undefined}
                  />
                ) : null}
              </li>
            );
          })}
        </ol>
        </div>
        <div className="space-y-1 border-t border-sidebar-border px-3 py-2">
        <TopLink
          href="/profiles"
          active={pathname.startsWith("/profiles")}
          onNavigate={onNavigate}
          icon={<FolderOpen />}
        >
          Profiles
        </TopLink>
        <TopLink
          href="/logs"
          active={pathname.startsWith("/logs")}
          onNavigate={onNavigate}
          icon={<ScrollText />}
          title="API request logs"
        >
          Logs
        </TopLink>
        </div>
      </nav>

      <div className="space-y-2 border-t border-sidebar-border px-3 py-3">
        <div className="[&>div]:flex-wrap">
          <ConnectionStatusBar />
        </div>
        <div className="flex items-center justify-between">
          <span className="px-1 text-xs text-sidebar-muted">Preferences</span>
          <div className="flex items-center gap-0.5">
            <PreferencesMenu />
            <ThemeToggle />
          </div>
        </div>
      </div>
    </div>
  );
}

function TopLink({
  href,
  active,
  current,
  icon,
  title,
  onNavigate,
  children,
}: {
  href: string;
  active: boolean;
  /** The section is open but one of its sub-rows carries the pill. */
  current?: boolean;
  icon: React.ReactNode;
  title?: string;
  onNavigate?: () => void;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      title={title}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        rowBase,
        "[&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0",
        active ? rowActive : current ? "text-sidebar-foreground hover:bg-white/10" : rowIdle,
      )}
    >
      {icon}
      {children}
    </Link>
  );
}

function StepMark({
  n,
  current,
  done,
  locked,
}: {
  n: number;
  current: boolean;
  done: boolean;
  locked: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
        current && "bg-primary text-primary-foreground",
        !current && done && "bg-white/15 text-sidebar-foreground",
        !current && !done && "border border-sidebar-border",
      )}
    >
      {done ? (
        <Check className="h-3 w-3" aria-label="Done" />
      ) : locked ? (
        <Lock className="h-2.5 w-2.5" aria-label="Locked" />
      ) : (
        n
      )}
    </span>
  );
}

/** Live progress under the screen that owns the running job. */
function RunRow({ run, onOpen }: { run: ActiveRun; onOpen?: () => void }) {
  const pct = run.total > 0 ? Math.min(100, Math.round((run.completed / run.total) * 100)) : 0;
  return (
    <div role="status" aria-live="off" className="mb-1 ml-3 mr-1 mt-1 space-y-1 pl-[26px]">
      <div className="flex items-center justify-between text-xs text-sidebar-muted">
        {onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            className="rounded underline-offset-2 outline-none hover:text-sidebar-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {run.label}…
          </button>
        ) : (
          <span>{run.label}…</span>
        )}
        <span className="tabular-nums">
          {run.total > 0 ? `${run.completed.toLocaleString()} / ${run.total.toLocaleString()}` : ""}
        </span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-white/15">
        <div
          className="h-full rounded-full bg-brand transition-[width] duration-500"
          style={{ width: `${Math.max(4, pct)}%` }}
        />
      </div>
    </div>
  );
}
