"use client";

// Asked when the survey changes while a configuration is filled in. The
// setup was written for the old survey; Plumage can't tell whether the new
// one is the same customer (keep the audience) or a different job (start
// fresh), so the person says which.

import { useRef } from "react";
import { useGenerationStore } from "@/store/generation-store";
import { usePersonasStore } from "@/store/personas-store";
import { useResponsesStore } from "@/store/responses-store";
import { useUsageStore } from "@/store/usage-store";
import { useWizardStore } from "@/store/wizard-store";
import { useActiveRun } from "@/components/shell/RunProvider";
import type { ProfileDraft } from "@/lib/profiles/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Eraser, Users, Copy } from "lucide-react";

export type CarryOver = "fresh" | "audience" | "all";

/** True when there is something in the configuration worth asking about. */
export function draftHasContent(draft: ProfileDraft, fromProfile: boolean): boolean {
  return (
    fromProfile ||
    draft.useCase.trim().length > 0 ||
    draft.themes.length > 0 ||
    draft.customVariables.length > 0 ||
    Object.keys(draft.questionConfigs).length > 0
  );
}

/** Apply the choice to the stores. The caller switches the survey after. */
export function applyCarryOver(mode: CarryOver): void {
  if (mode === "fresh") {
    useGenerationStore.getState().resetDraft();
    usePersonasStore.getState().reset();
    useResponsesStore.getState().reset();
    useResponsesStore.getState().setSkipPreview(false);
    useUsageStore.getState().setUsage("personas", null);
    useUsageStore.getState().setUsage("responses", null);
    useWizardStore.getState().reset();
    return;
  }
  if (mode === "audience") {
    // Themes, variables and per-question settings describe the old survey.
    useGenerationStore.getState().setDraft((draft) => {
      draft.themes = [];
      draft.customVariables = [];
      draft.questionConfigs = {};
    });
  }
}

interface Props {
  open: boolean;
  fromName: string | null;
  toName: string;
  onChoose: (mode: CarryOver) => void;
  onCancel: () => void;
}

export function SurveySwitchDialog({ open, fromName, toName, onChoose, onCancel }: Props) {
  const themeCount = useGenerationStore((s) => s.draft.themes.length);
  const variableCount = useGenerationStore((s) => s.draft.customVariables.length);
  const profileName = useGenerationStore((s) => s.loadedProfile?.name ?? null);
  const hasPersonas = usePersonasStore((s) => s.personas.length > 0);
  const running = useActiveRun() !== null;
  const cancelRef = useRef<HTMLButtonElement>(null);

  const cleared = [
    themeCount > 0 ? `${themeCount} ${themeCount === 1 ? "theme" : "themes"}` : null,
    variableCount > 0 ? `${variableCount} ${variableCount === 1 ? "variable" : "variables"}` : null,
  ].filter(Boolean);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent
        className="sm:max-w-lg"
        // Not on "Start fresh": a held Enter from the picker must not wipe the setup.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          cancelRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Switch to “{toName}”?</DialogTitle>
          <DialogDescription>
            {fromName
              ? `Your setup was made for “${fromName}”. `
              : "Your setup was made for another survey. "}
            What should carry over?
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Option
            icon={<Eraser className="h-4 w-4" />}
            title="Start fresh"
            recommended
            disabled={running}
            onClick={() => onChoose("fresh")}
          >
            Clears the context, themes, variables and every other setting
            {hasPersonas ? ", plus the personas and responses already made" : ""}.
            {profileName ? ` “${profileName}” stays saved in Profiles.` : ""}
            {running ? " Not available while a run is in progress." : ""}
          </Option>
          <Option
            icon={<Users className="h-4 w-4" />}
            title="Keep the audience"
            onClick={() => onChoose("audience")}
          >
            Same customer, different survey. Keeps the context, persona mix, languages,
            countries, dates and response count.{" "}
            {cleared.length > 0
              ? `Clears ${cleared.join(" and ")}.`
              : "Clears themes and variables."}
            {profileName ? ` “${profileName}” will show unsaved changes; saving would overwrite it.` : ""}
          </Option>
          <Option
            icon={<Copy className="h-4 w-4" />}
            title="Keep everything"
            onClick={() => onChoose("all")}
          >
            Nothing changes. Variables that aren’t on the new survey are marked so you can
            remove them in one go.
          </Option>
        </div>

        <DialogFooter>
          <Button ref={cancelRef} type="button" variant="ghost" onClick={onCancel}>
            Cancel, stay on {fromName ? `“${fromName}”` : "the current survey"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Option({
  icon,
  title,
  recommended,
  disabled,
  onClick,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  recommended?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex w-full items-start gap-3 rounded-md border bg-background p-3 text-left transition-colors",
        "hover:border-primary/60 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-border disabled:hover:bg-background",
        recommended && "border-primary/50",
      )}
    >
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <span className="min-w-0 space-y-0.5">
        <span className="flex items-center gap-2 text-sm font-medium">
          {title}
          {recommended && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
              Usual choice
            </span>
          )}
        </span>
        <span className="block text-sm text-muted-foreground">{children}</span>
      </span>
    </button>
  );
}
