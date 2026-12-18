"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { useSetupStore } from "@/store/setup-store";
import { useSurveyStore } from "@/store/survey-store";
import { loggedFetch } from "@/store/api-logs-store";
import type { Survey, Question } from "@/lib/surveysparrow/types";
import type { SurveySparrowVariableSummary } from "@/lib/generation/setup-assistant-types";
import {
  getCachedQuestions,
  setCachedQuestions,
  invalidateQuestionsCache,
} from "@/lib/storage/questions-cache";

// Survey list + question loading, lifted out of SurveySelector and
// QuestionPreview. Those two components only mount on the Survey screen, but
// after a refresh the person may be on Configure, Personas or Generate, and
// the selected survey's questions still have to load. The Generate page
// calls useSurveyLoaders() once, so loading no longer depends on which
// screen is showing.

interface FetchSurveysResponse {
  ok: boolean;
  surveys?: Survey[];
  count?: number;
  hiddenCount?: number;
  truncated?: boolean;
  error?: string;
  status?: number;
}

interface FetchQuestionsResponse {
  ok: boolean;
  questions?: Question[];
  truncated?: boolean;
  error?: string;
}

function credentials() {
  const { region, apiKey } = useSetupStore.getState().surveySparrow;
  return { region, apiKey };
}

/** True while the key and region are the ones a request was sent with. A
 *  reply for an account the person has since switched away from is dropped
 *  instead of being written into the store. */
function sameAccount(sent: { region: string; apiKey: string }): boolean {
  const now = credentials();
  return now.apiKey === sent.apiKey && now.region === sent.region;
}

export async function loadSurveys(): Promise<void> {
  const { setSurveys, setSurveysHiddenCount } = useSurveyStore.getState();
  const { region, apiKey } = credentials();
  setSurveys({ status: "loading", error: null });
  try {
    const res = await loggedFetch(
      "/api/surveysparrow/surveys",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ region, apiKey }),
      },
      { kind: "internal", provider: "plumage", contextLabel: "list-surveys" },
    );
    const json = (await res.json()) as FetchSurveysResponse;
    if (!sameAccount({ region, apiKey })) return;
    if (!json.ok) {
      setSurveys({
        status: "error",
        error: json.error ?? `Failed to load surveys (HTTP ${res.status})`,
        data: null,
        fetchedAt: null,
      });
      toast.error("Failed to load surveys", {
        description: json.error ?? "Unknown error",
      });
      return;
    }
    setSurveys({
      status: "ok",
      data: json.surveys ?? [],
      truncated: json.truncated,
      fetchedAt: Date.now(),
      error: null,
    });
    setSurveysHiddenCount(json.hiddenCount ?? 0);
    // A selection saved before a refresh may not exist in this account
    // (different key, survey deleted). Drop it rather than leave a survey
    // "selected" that the picker can't show. Skipped when the list was cut
    // short, since the survey may simply be on a page we didn't fetch.
    const { selectedSurveyId, selectSurvey } = useSurveyStore.getState();
    if (
      selectedSurveyId !== null &&
      !json.truncated &&
      !(json.surveys ?? []).some((s) => s.id === selectedSurveyId)
    ) {
      selectSurvey(null);
    }
    if (json.truncated) {
      toast.warning("Not all surveys loaded", {
        description: `Plumage hit its page limit and is showing ${json.count} surveys. Archive old surveys in SurveySparrow to see the rest.`,
      });
    }
  } catch (err) {
    if (!sameAccount({ region, apiKey })) return;
    const msg = err instanceof Error ? err.message : "Network error";
    setSurveys({ status: "error", error: msg, data: null, fetchedAt: null });
    toast.error("Network error loading surveys", { description: msg });
  }
}

export async function loadQuestions(surveyId: number, forceRefresh: boolean): Promise<void> {
  const { setQuestions } = useSurveyStore.getState();
  const { region, apiKey } = credentials();
  // The selection can change while a request is in flight; a late answer
  // for the old survey must not overwrite the new one's questions.
  const sentWith = credentials();
  const stillSelected = () =>
    useSurveyStore.getState().selectedSurveyId === surveyId && sameAccount(sentWith);

  setQuestions({ status: "loading", error: null });

  if (!forceRefresh) {
    const cached = await getCachedQuestions(region, apiKey, surveyId);
    if (cached) {
      if (!stillSelected()) return;
      setQuestions(
        { status: "ok", data: cached, error: null, fetchedAt: Date.now() },
        /* fromCache */ true,
      );
      return;
    }
  }

  try {
    const res = await loggedFetch(
      "/api/surveysparrow/questions",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ region, apiKey, surveyId }),
      },
      { kind: "internal", provider: "plumage", contextLabel: `survey-${surveyId}` },
    );
    const json = (await res.json()) as FetchQuestionsResponse;
    if (!stillSelected()) return;
    if (!json.ok) {
      setQuestions({
        status: "error",
        error: json.error ?? `Failed to load questions (HTTP ${res.status})`,
        data: null,
        fetchedAt: null,
      });
      toast.error("Failed to load questions", {
        description: json.error ?? "Unknown error",
      });
      return;
    }
    const list = json.questions ?? [];
    setQuestions(
      {
        status: "ok",
        data: list,
        truncated: json.truncated,
        fetchedAt: Date.now(),
        error: null,
      },
      /* fromCache */ false,
    );
    void setCachedQuestions(region, apiKey, surveyId, list);
  } catch (err) {
    if (!stillSelected()) return;
    const msg = err instanceof Error ? err.message : "Network error";
    setQuestions({ status: "error", error: msg, data: null, fetchedAt: null });
    toast.error("Network error loading questions", { description: msg });
  }
}

interface FetchVariablesResponse {
  ok: boolean;
  variables?: SurveySparrowVariableSummary[];
  truncated?: boolean;
  error?: string;
}

/**
 * The variables defined on the survey in SurveySparrow. Quiet on failure
 * (no toast): variables are optional, and the Custom variables screen shows
 * the specific error with a retry.
 */
export async function loadSurveyVariables(surveyId: number): Promise<void> {
  const { setVariables } = useSurveyStore.getState();
  const { region, apiKey } = credentials();
  const sentWith = credentials();
  const stillSelected = () =>
    useSurveyStore.getState().selectedSurveyId === surveyId && sameAccount(sentWith);
  setVariables({ status: "loading", error: null });
  try {
    const res = await loggedFetch(
      "/api/surveysparrow/variables",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ region, apiKey, surveyId }),
      },
      { kind: "internal", provider: "plumage", contextLabel: `survey-${surveyId}-variables` },
    );
    const json = (await res.json()) as FetchVariablesResponse;
    if (!stillSelected()) return;
    if (!json.ok) {
      setVariables({
        status: "error",
        error: json.error ?? `Failed to load variables (HTTP ${res.status})`,
        data: null,
        fetchedAt: null,
      });
      return;
    }
    setVariables({
      status: "ok",
      data: json.variables ?? [],
      truncated: json.truncated,
      fetchedAt: Date.now(),
      error: null,
    });
  } catch (err) {
    if (!stillSelected()) return;
    setVariables({
      status: "error",
      error: err instanceof Error ? err.message : "Network error",
      data: null,
      fetchedAt: null,
    });
  }
}

/** Drop the cached questions for the selected survey and fetch them again. */
export async function refreshQuestions(): Promise<void> {
  const surveyId = useSurveyStore.getState().selectedSurveyId;
  if (surveyId === null) return;
  const { region, apiKey } = credentials();
  await invalidateQuestionsCache(region, apiKey, surveyId);
  await loadQuestions(surveyId, true);
}

/**
 * Keeps the survey list and the selected survey's questions loaded while
 * `enabled` (both connections healthy). Mount once, on the Generate page.
 */
export function useSurveyLoaders(enabled: boolean) {
  const surveysStatus = useSurveyStore((s) => s.surveys.status);
  const selectedSurveyId = useSurveyStore((s) => s.selectedSurveyId);
  const questionsStatus = useSurveyStore((s) => s.questions.status);
  const variablesStatus = useSurveyStore((s) => s.variables.status);

  useEffect(() => {
    if (!enabled) return;
    if (surveysStatus === "idle") void loadSurveys();
  }, [enabled, surveysStatus]);

  useEffect(() => {
    if (!enabled || selectedSurveyId === null) return;
    // "idle" means nothing has been asked for this selection yet:
    // selectSurvey() resets questions to idle whenever the id changes.
    if (questionsStatus === "idle") void loadQuestions(selectedSurveyId, false);
  }, [enabled, selectedSurveyId, questionsStatus]);

  useEffect(() => {
    if (!enabled || selectedSurveyId === null) return;
    if (variablesStatus === "idle") void loadSurveyVariables(selectedSurveyId);
  }, [enabled, selectedSurveyId, variablesStatus]);
}
