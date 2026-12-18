"use client";

import { useMemo } from "react";
import { useSurveyStore } from "@/store/survey-store";
import {
  extractQuestionDisplay,
  partitionQuestionsForGeneration,
} from "@/lib/surveysparrow/types";

/** Plain names for the SurveySparrow question types people recognise. */
const TYPE_NAMES: Record<string, string> = {
  NPS: "NPS",
  NPSScore: "NPS",
  NPSFeedback: "NPS follow-up",
  CSAT: "CSAT",
  CES: "CES",
  TextInput: "open text",
  MultiChoice: "multiple choice",
  Dropdown: "dropdown",
  OpinionScale: "opinion scale",
  Rating: "rating",
  YesNo: "yes / no",
  Matrix: "matrix",
  RankOrder: "ranking",
};

/**
 * Facts about the selected survey, read from what was already loaded from
 * SurveySparrow. The Configure screens show these so the person can see
 * what Plumage is working with, and use them to seed their answers.
 */
export function useSurveyFacts() {
  const selectedSurveyId = useSurveyStore((s) => s.selectedSurveyId);
  const surveys = useSurveyStore((s) => s.surveys.data);
  const questions = useSurveyStore((s) => s.questions.data);
  const variables = useSurveyStore((s) => s.variables);

  return useMemo(() => {
    const survey = surveys?.find((s) => s.id === selectedSurveyId) ?? null;
    const kept = questions ? partitionQuestionsForGeneration(questions).kept : [];
    const counts = new Map<string, number>();
    for (const q of kept) {
      const name = TYPE_NAMES[q.type] ?? q.type.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const typeSummary = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name, n]) => `${n} ${name}`);
    const questionTexts = kept
      .map((q) => extractQuestionDisplay(q).text.trim())
      .filter((t) => t.length > 0);
    return {
      surveyName: survey?.name ?? null,
      questionCount: kept.length,
      typeSummary,
      questionTexts,
      hasNps: kept.some((q) => q.type.toUpperCase().includes("NPS")),
      openTextCount: kept.filter((q) => q.type === "TextInput").length,
      variablesStatus: variables.status,
      variableCount: variables.data?.length ?? 0,
    };
  }, [selectedSurveyId, surveys, questions, variables]);
}
