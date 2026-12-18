"use client";

// What a run actually used, as reported by the AI provider on each reply.
// Kept per phase so the screen can show "personas + responses" and the
// model each was run on. Survives a refresh of the tab, like the personas
// and responses it belongs to. Holds token counts only: never keys.

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { TokenUsage } from "@/lib/llm/usage";

export interface RunUsage extends TokenUsage {
  /** The model the tokens were billed on. */
  modelId: string;
  /** Earlier parts of the same run that were billed on another model
   *  (a run interrupted, then resumed after switching models). */
  earlier?: Array<TokenUsage & { modelId: string }>;
}

interface UsageStore {
  personas: RunUsage | null;
  responses: RunUsage | null;
  setUsage: (phase: "personas" | "responses", usage: RunUsage | null) => void;
}

export const useUsageStore = create<UsageStore>()(
  persist(
    (set) => ({
      personas: null,
      responses: null,
      setUsage: (phase, usage) => set({ [phase]: usage } as Partial<UsageStore>),
    }),
    {
      name: "plumage-usage",
      storage: createJSONStorage(() => sessionStorage),
      version: 1,
    },
  ),
);
