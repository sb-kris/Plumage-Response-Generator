"use client";

import { useMemo } from "react";
import { ChevronUp, Coins } from "lucide-react";
import { useSetupStore } from "@/store/setup-store";
import { useSurveyStore } from "@/store/survey-store";
import { useGenerationStore } from "@/store/generation-store";
import { partitionQuestionsForGeneration } from "@/lib/surveysparrow/types";
import { estimateCost, formatMinutes, formatUsd } from "@/lib/generation/cost-estimator";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CostEstimatorPanel } from "./CostEstimatorPanel";

/**
 * The running estimate, as one line in the bottom bar of every Configure
 * screen. Opens the full breakdown. Same inputs as CostEstimatorPanel.
 */
export function CostSummary() {
  const personaModelId = useSetupStore((s) => s.llm.personaModel);
  const responseModelId = useSetupStore((s) => s.llm.responseModel);
  const questions = useSurveyStore((s) => s.questions.data);
  const languageDistribution = useGenerationStore((s) => s.draft.languageDistribution);
  const responseCount = useGenerationStore((s) => s.draft.timeRange.responseCount);

  const estimate = useMemo(() => {
    const questionCount = questions ? partitionQuestionsForGeneration(questions).kept.length : 0;
    const englishWeight = languageDistribution.find((l) => l.code === "en")?.weight ?? 100;
    const nonEnglishFraction = Math.max(0, Math.min(1, (100 - englishWeight) / 100));
    return estimateCost({
      responseCount,
      questionCount,
      personaModelId,
      responseModelId,
      nonEnglishFraction,
    });
  }, [questions, languageDistribution, responseCount, personaModelId, responseModelId]);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-full bg-card px-3 py-1.5 text-sm text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Estimated cost. Open the full breakdown."
        >
          <Coins className="h-4 w-4 text-muted-foreground" />
          <span className="font-semibold tabular-nums">{formatUsd(estimate.totalCost)}</span>
          <span className="hidden text-muted-foreground sm:inline">
            · {responseCount.toLocaleString()} responses · {formatMinutes(estimate.totalSeconds)}
          </span>
          <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="max-h-[70vh] w-[340px] overflow-y-auto p-0">
        <CostEstimatorPanel variant="full" />
      </PopoverContent>
    </Popover>
  );
}
