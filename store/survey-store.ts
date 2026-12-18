"use client";

import { useEffect, useState } from "react";
import { useSetupStore } from "./setup-store";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { Survey, Question } from "@/lib/surveysparrow/types";
import type { SurveySparrowVariableSummary } from "@/lib/generation/setup-assistant-types";

// Loading state for async data. We deliberately separate `loading` and `error`
// so the UI can render an inline retry without flickering through a loading
// state during error → retry transitions.
export type AsyncStatus = "idle" | "loading" | "ok" | "error";

interface AsyncResource<T> {
  status: AsyncStatus;
  data: T | null;
  error: string | null;
  fetchedAt: number | null;
  // Whether the data we have was returned partially (e.g. paged result truncated)
  truncated?: boolean;
}

const idleResource = <T>(): AsyncResource<T> => ({
  status: "idle",
  data: null,
  error: null,
  fetchedAt: null,
});

interface SurveyStore {
  // List of all surveys for the connected workspace
  surveys: AsyncResource<Survey[]>;
  // Selected survey ID
  selectedSurveyId: number | null;
  // Questions for the selected survey
  questions: AsyncResource<Question[]>;
  // True if the current `questions` payload was served from IndexedDB cache
  questionsFromCache: boolean;
  // Variables defined on the selected survey in SurveySparrow. Loaded when
  // a survey is picked so Custom variables can offer them without AI Setup.
  variables: AsyncResource<SurveySparrowVariableSummary[]>;
  setVariables: (next: Partial<AsyncResource<SurveySparrowVariableSummary[]>>) => void;
  // Surveys the server left out because Plumage can't generate for their type
  surveysHiddenCount: number;
  setSurveysHiddenCount: (n: number) => void;

  setSurveys: (next: Partial<AsyncResource<Survey[]>>) => void;
  resetSurveys: () => void;

  selectSurvey: (id: number | null) => void;
  setQuestions: (next: Partial<AsyncResource<Question[]>>, fromCache?: boolean) => void;
  resetQuestions: () => void;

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

export const useSurveyStore = create<SurveyStore>()(
  persist(
    (set) => ({
  surveys: idleResource<Survey[]>(),
  selectedSurveyId: null,
  questions: idleResource<Question[]>(),
  questionsFromCache: false,
  surveysHiddenCount: 0,
  variables: idleResource<SurveySparrowVariableSummary[]>(),
  setVariables: (next) => set((s) => ({ variables: { ...s.variables, ...next } })),
  setSurveysHiddenCount: (n) => set({ surveysHiddenCount: n }),

  setSurveys: (next) =>
    set((s) => ({ surveys: { ...s.surveys, ...next } })),
  resetSurveys: () =>
    set({
      surveys: idleResource<Survey[]>(),
      selectedSurveyId: null,
      variables: idleResource<SurveySparrowVariableSummary[]>(),
      questions: idleResource<Question[]>(),
      questionsFromCache: false,
    }),

  selectSurvey: (id) =>
    set((s) =>
      // Only reset questions if the selection actually changes. Re-selecting the
      // same survey is a no-op.
      s.selectedSurveyId === id
        ? {}
        : {
            selectedSurveyId: id,
            variables: idleResource<SurveySparrowVariableSummary[]>(),
            questions: idleResource<Question[]>(),
            questionsFromCache: false,
          },
    ),
  setQuestions: (next, fromCache = false) =>
    set((s) => ({
      questions: { ...s.questions, ...next },
      questionsFromCache: fromCache,
    })),
  resetQuestions: () =>
    set({
      questions: idleResource<Question[]>(),
      questionsFromCache: false,
    }),

  reset: () =>
    set({
      surveys: idleResource<Survey[]>(),
      selectedSurveyId: null,
      variables: idleResource<SurveySparrowVariableSummary[]>(),
      questions: idleResource<Question[]>(),
      questionsFromCache: false,
    }),
}),
    {
      name: "plumage:survey:v1",
      // Only the selection is saved (sessionStorage, like the draft). The
      // survey list and questions are refetched after a refresh by
      // useSurveyLoaders, so a reload keeps the person on their screen.
      storage: createJSONStorage(() =>
        typeof window === "undefined" ? undefinedStorage : window.sessionStorage,
      ),
      partialize: (s) => ({ selectedSurveyId: s.selectedSurveyId }),
      version: 1,
    },
  ),
);

/** True once the saved survey selection has been read back. */
export function useSurveyHydrated() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(useSurveyStore.persist.hasHydrated());
    return useSurveyStore.persist.onFinishHydration(() => setHydrated(true));
  }, []);
  return hydrated;
}

// A different SurveySparrow key or region means a different account: the
// survey list, questions and variables on screen no longer belong to it.
// Drop them so they are fetched again. The selected survey id is kept (the
// same key pasted back after a reload must not lose the person's place);
// the loaders clear it if the new account's list doesn't contain it.
useSetupStore.subscribe((state, prev) => {
  if (
    state.surveySparrow.apiKey === prev.surveySparrow.apiKey &&
    state.surveySparrow.region === prev.surveySparrow.region
  ) {
    return;
  }
  useSurveyStore.setState({
    surveys: idleResource<Survey[]>(),
    questions: idleResource<Question[]>(),
    questionsFromCache: false,
    variables: idleResource<SurveySparrowVariableSummary[]>(),
  });
});
