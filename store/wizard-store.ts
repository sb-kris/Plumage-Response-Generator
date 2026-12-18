"use client";

import { useEffect, useState } from "react";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  parseScreen,
  screenDef,
  screenForStep,
  type ScreenId,
  type WizardStep,
} from "@/lib/wizard/screens";

// Which Generate screen is open.
//
// `screen` is the source of truth (see lib/wizard/screens.ts). `currentStep`
// is kept in step with it so older readers keep working. The screen is
// mirrored into the URL by components/shell/useScreenUrlSync and saved to
// sessionStorage, so the browser Back button and a refresh both return the
// person to where they were.
export type { WizardStep } from "@/lib/wizard/screens";

interface WizardStore {
  screen: ScreenId;
  currentStep: WizardStep;
  /** Highest step number of any screen opened this session. Drives the
   *  pane's unlock + "done" ticks so Configure can't be skipped and a tick
   *  means "done", not merely "positioned before the current step". */
  furthestStep: WizardStep;
  setScreen: (screen: ScreenId) => void;
  setStep: (step: WizardStep) => void;
  reset: () => void;
}

const undefinedStorage: Storage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
  clear: () => undefined,
  key: () => null,
  length: 0,
};

export const useWizardStore = create<WizardStore>()(
  persist(
    (set, get) => ({
      screen: "survey",
      currentStep: 1,
      furthestStep: 1,
      setScreen: (screen) =>
        set((s) => {
          const step = screenDef(screen).step;
          return {
            screen,
            currentStep: step,
            furthestStep: Math.max(s.furthestStep, step) as WizardStep,
          };
        }),
      setStep: (step) => get().setScreen(screenForStep(step)),
      reset: () => set({ screen: "survey", currentStep: 1, furthestStep: 1 }),
    }),
    {
      name: "plumage:wizard:v1",
      // sessionStorage: survives a refresh, starts clean in a new tab.
      storage: createJSONStorage(() =>
        typeof window === "undefined" ? undefinedStorage : window.sessionStorage,
      ),
      partialize: (s) => ({
        screen: s.screen,
        currentStep: s.currentStep,
        furthestStep: s.furthestStep,
      }),
      version: 1,
      // A saved screen id may predate the current list (Configure used to
      // be one screen), so pass it through parseScreen.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<WizardStore>;
        const screen = parseScreen(p.screen as string | undefined) ?? current.screen;
        return {
          ...current,
          ...p,
          screen,
          currentStep: screenDef(screen).step,
        };
      },
    },
  ),
);

/** True once the saved screen has been read back from sessionStorage. */
export function useWizardHydrated() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(useWizardStore.persist.hasHydrated());
    return useWizardStore.persist.onFinishHydration(() => setHydrated(true));
  }, []);
  return hydrated;
}
