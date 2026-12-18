"use client";

import { create } from "zustand";

// Open/closed state for the Configure dialogs, so any screen can open them
// (the "Draft with AI" buttons, the top bar's profile actions) while one
// host renders each dialog once. Not persisted.

interface ConfigureUiStore {
  assistantOpen: boolean;
  setAssistantOpen: (open: boolean) => void;
  /** The person chose "Fill it in myself" on a fresh draft. */
  manualStart: boolean;
  setManualStart: (v: boolean) => void;
}

export const useConfigureUi = create<ConfigureUiStore>((set) => ({
  assistantOpen: false,
  setAssistantOpen: (assistantOpen) => set({ assistantOpen }),
  manualStart: false,
  setManualStart: (manualStart) => set({ manualStart }),
}));
