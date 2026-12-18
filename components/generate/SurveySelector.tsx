"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSetupStore } from "@/store/setup-store";
import { useSurveyStore } from "@/store/survey-store";
import { loadSurveys } from "@/components/generate/shared/useSurveyLoaders";
import type { Survey } from "@/lib/surveysparrow/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { formatRelativeDate } from "@/lib/utils/format-date";
import { cn } from "@/lib/utils";
import {
  Check,
  ChevronsUpDown,
  RefreshCw,
  AlertCircle,
  FileQuestion,
} from "lucide-react";
import { toast } from "sonner";
import { useGenerationStore } from "@/store/generation-store";
import {
  SurveySwitchDialog,
  applyCarryOver,
  draftHasContent,
  type CarryOver,
} from "./SurveySwitchDialog";

interface FetchSurveysResponse {
  ok: boolean;
  surveys?: Survey[];
  count?: number;
  hiddenCount?: number;
  truncated?: boolean;
  error?: string;
  status?: number;
}

export function SurveySelector() {
  const surveys = useSurveyStore((s) => s.surveys);
  const selectedSurveyId = useSurveyStore((s) => s.selectedSurveyId);
  const selectSurvey = useSurveyStore((s) => s.selectSurvey);

  const [open, setOpen] = useState(false);
  // The survey picked while a filled-in setup for another one is in place.
  const [pendingId, setPendingId] = useState<number | null>(null);
  // Names as they were when the dialog opened, so the text holds still
  // while it closes (the selection changes underneath it).
  const [switchNames, setSwitchNames] = useState<{ from: string | null; to: string }>({
    from: null,
    to: "",
  });

  function pick(id: number) {
    setOpen(false);
    if (id === selectedSurveyId) return;
    const { draft, loadedProfile } = useGenerationStore.getState();
    if (selectedSurveyId !== null && draftHasContent(draft, loadedProfile !== null)) {
      setSwitchNames({
        from: selectedSurvey?.name ?? null,
        to: surveys.data?.find((s) => s.id === id)?.name ?? "this survey",
      });
      setPendingId(id);
      return;
    }
    selectSurvey(id);
  }

  function choose(mode: CarryOver) {
    if (pendingId === null) return;
    applyCarryOver(mode);
    selectSurvey(pendingId);
    setPendingId(null);
    if (mode === "fresh") toast.success("Started fresh for the new survey");
    else if (mode === "audience") toast.success("Kept the audience; themes and variables cleared");
  }

  const hiddenUnsupported = useSurveyStore((s) => s.surveysHiddenCount);
  const load = loadSurveys;

  const selectedSurvey = useMemo(
    () => surveys.data?.find((s) => s.id === selectedSurveyId) ?? null,
    [surveys.data, selectedSurveyId],
  );

  if (surveys.status === "loading") return <SurveySelectorSkeleton />;

  if (surveys.status === "error") {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Couldn&apos;t load surveys</AlertTitle>
        <AlertDescription className="space-y-3">
          <p>{surveys.error ?? "Unknown error"}</p>
          <Button size="sm" variant="outline" onClick={load} className="bg-background">
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const list = surveys.data ?? [];

  if (list.length === 0) {
    return (
      <Alert>
        <FileQuestion className="h-4 w-4" />
        <AlertTitle>No surveys in this workspace</AlertTitle>
        <AlertDescription>
          Create a survey in SurveySparrow first, then come back here.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-medium">Survey</div>
          <div className="text-xs text-muted-foreground">
            {list.length} {list.length === 1 ? "survey" : "surveys"} available
            {hiddenUnsupported > 0
              ? ` · ${hiddenUnsupported} unsupported ${hiddenUnsupported === 1 ? "survey" : "surveys"} hidden`
              : ""}
            {surveys.truncated ? " · not all surveys loaded" : ""}
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={load}
          aria-label="Refresh survey list"
          title="Refresh survey list"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </Button>
      </div>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="h-auto w-full justify-between rounded-md px-4 py-3 text-left font-medium"
          >
            {selectedSurvey ? (
              <SelectedSurveyDisplay survey={selectedSurvey} />
            ) : (
              <span className="text-muted-foreground">Pick a survey...</span>
            )}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="w-[var(--radix-popover-trigger-width)] p-0"
          align="start"
        >
          <Command
            filter={(value, search) => {
              // `value` is the survey ID we set; search across name + type instead.
              const survey = list.find((x) => String(x.id) === value);
              if (!survey) return 0;
              const haystack = `${survey.name} ${survey.survey_type}`.toLowerCase();
              return haystack.includes(search.toLowerCase()) ? 1 : 0;
            }}
          >
            <CommandInput placeholder="Search surveys by name or type..." />
            <CommandList>
              <CommandEmpty>No surveys match your search.</CommandEmpty>
              <CommandGroup>
                {list.map((survey) => (
                  <CommandItem
                    key={survey.id}
                    value={String(survey.id)}
                    onSelect={(value) => pick(parseInt(value, 10))}
                    className="items-start"
                  >
                    <Check
                      className={cn(
                        "mt-1 h-4 w-4 shrink-0",
                        selectedSurveyId === survey.id ? "opacity-100" : "opacity-0",
                      )}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="truncate font-medium">{survey.name}</div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant="outline" className="text-xs">
                          {survey.survey_type}
                        </Badge>
                        <span>·</span>
                        <span>modified {formatRelativeDate(survey.updated_at)}</span>
                        {survey.archived && (
                          <>
                            <span>·</span>
                            <span className="text-warning">archived</span>
                          </>
                        )}
                      </div>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      <SurveySwitchDialog
        open={pendingId !== null}
        fromName={switchNames.from}
        toName={switchNames.to}
        onChoose={choose}
        onCancel={() => setPendingId(null)}
      />
    </div>
  );
}

function SelectedSurveyDisplay({ survey }: { survey: Survey }) {
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <div className="truncate font-medium">{survey.name}</div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="outline" className="text-xs">
          {survey.survey_type}
        </Badge>
        <span>·</span>
        <span>modified {formatRelativeDate(survey.updated_at)}</span>
        {survey.survey_folder_name ? (
          <>
            <span>·</span>
            <span className="truncate">in {survey.survey_folder_name}</span>
          </>
        ) : null}
      </div>
    </div>
  );
}

function SurveySelectorSkeleton() {
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-3 w-40" />
      </div>
      <Skeleton className="h-16 w-full" />
    </div>
  );
}
