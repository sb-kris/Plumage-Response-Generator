"use client";

import { useMemo } from "react";
import { useSurveyStore } from "@/store/survey-store";
import { usePersonasStore } from "@/store/personas-store";
import { useResponsesStore } from "@/store/responses-store";
import { useWizardStore } from "@/store/wizard-store";
import { useConfigureProgress } from "@/components/generate/configure/useConfigureProgress";
import type { UnlockState } from "@/lib/wizard/screens";

/**
 * Everything the lock and tick rules in lib/wizard/screens.ts read, in one
 * place, so the Generate page and the left pane can never disagree about
 * which screens are open.
 */
export function useUnlockState(): UnlockState {
  const furthestStep = useWizardStore((s) => s.furthestStep);
  const surveyOk = useSurveyStore((s) => s.selectedSurveyId !== null);
  const questionsOk = useSurveyStore((s) => s.questions.status === "ok");
  const personasOk = usePersonasStore((s) => s.status === "complete" && s.personas.length > 0);
  const responsesReady = useResponsesStore(
    (s) => s.status === "complete" && s.responses.length > 0,
  );
  const pushStarted = useResponsesStore((s) => s.pushStatus !== "idle");
  // Ticked only when every response reached SurveySparrow: a cancelled push
  // or one with failures is finished, but not done.
  const pushComplete = useResponsesStore(
    (s) =>
      s.pushStatus === "complete" &&
      s.responses.length > 0 &&
      s.responses.every((r) => r.status === "pushed"),
  );
  const { essentials: list } = useConfigureProgress();
  const essentialsKey = list.map((e) => (e.done ? "1" : "0")).join("");

  return useMemo(
    () => ({
      surveyOk,
      questionsOk,
      personasOk,
      furthestStep,
      responsesReady,
      pushStarted,
      pushComplete,
      essentials: Object.fromEntries(list.map((e) => [e.id, e.done])),
    }),
    // `list` is rebuilt every render; essentialsKey carries its content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [surveyOk, questionsOk, personasOk, furthestStep, responsesReady, pushStarted, pushComplete, essentialsKey],
  );
}
