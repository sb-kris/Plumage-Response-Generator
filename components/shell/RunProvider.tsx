"use client";

import { createContext, useContext, useEffect, useMemo } from "react";
import { usePersonasStore } from "@/store/personas-store";
import { useResponsesStore } from "@/store/responses-store";
import {
  useSynthesize,
  type SynthesizeHookState,
} from "@/components/generate/synthesize/useSynthesize";
import {
  useGenerateResponses,
  type GenerateResponsesHookState,
} from "@/components/generate/generate/useGenerateResponses";
import {
  usePushResponses,
  type PushResponsesHookState,
} from "@/components/generate/generate/usePushResponses";
import { useSleepResilience } from "@/components/generate/generate/useSleepResilience";
import type { ScreenId } from "@/lib/wizard/screens";

// Owns the three long-running jobs: persona synthesis, response generation
// and the push to SurveySparrow.
//
// Each hook keeps its AbortController in a ref and aborts when it unmounts.
// They used to be called by the step components, so leaving a step cancelled
// its run. Mounted here, in the (app) layout, they live for as long as the
// app is open: moving between screens, or to Setup / Profiles / Logs and
// back, no longer cancels anything. Only a Cancel button or closing the tab
// stops a run.

interface Runs {
  synth: SynthesizeHookState;
  gen: GenerateResponsesHookState;
  push: PushResponsesHookState;
}

const RunContext = createContext<Runs | null>(null);

export function RunProvider({ children }: { children: React.ReactNode }) {
  const synth = useSynthesize();
  const gen = useGenerateResponses();
  const push = usePushResponses();

  const running = useActiveRun() !== null;

  // Screen wake lock + tab-hidden warning while anything is in flight.
  useSleepResilience(running);

  // Native "Leave site?" prompt for tab close / reload / external navigation.
  useEffect(() => {
    if (!running) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [running]);

  const value = useMemo(() => ({ synth, gen, push }), [synth, gen, push]);
  return <RunContext.Provider value={value}>{children}</RunContext.Provider>;
}

export function useRuns(): Runs {
  const ctx = useContext(RunContext);
  if (!ctx) throw new Error("useRuns must be used inside <RunProvider>");
  return ctx;
}

export interface ActiveRun {
  kind: "personas" | "responses" | "push";
  /** Screen that owns the run: where the pane shows its progress. */
  screen: ScreenId;
  label: string;
  completed: number;
  total: number;
}

/** The job in flight right now, if any. Reads the stores, so it works
 *  anywhere (it does not need the provider). */
export function useActiveRun(): ActiveRun | null {
  const synthRunning = usePersonasStore((s) => s.status === "running");
  const synthDone = usePersonasStore((s) => s.progress.completed);
  const synthTotal = usePersonasStore((s) => s.progress.total);
  const genRunning = useResponsesStore((s) => s.status === "running");
  const genDone = useResponsesStore((s) => s.progress.completed);
  const genTotal = useResponsesStore((s) => s.progress.total);
  const pushRunning = useResponsesStore((s) => s.pushStatus === "running");
  const pushDone = useResponsesStore((s) => s.pushProgress.pushed + s.pushProgress.failed);
  const pushTotal = useResponsesStore((s) => s.pushProgress.total);

  return useMemo(() => {
    if (pushRunning) {
      return { kind: "push", screen: "generate.push", label: "Pushing", completed: pushDone, total: pushTotal };
    }
    if (genRunning) {
      return { kind: "responses", screen: "generate.run", label: "Generating", completed: genDone, total: genTotal };
    }
    if (synthRunning) {
      return { kind: "personas", screen: "personas", label: "Creating", completed: synthDone, total: synthTotal };
    }
    return null;
  }, [pushRunning, pushDone, pushTotal, genRunning, genDone, genTotal, synthRunning, synthDone, synthTotal]);
}
