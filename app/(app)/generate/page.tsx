"use client";

import Link from "next/link";
import { useSetupStore, useSetupHydrated } from "@/store/setup-store";
import { useSurveyStore, useSurveyHydrated } from "@/store/survey-store";
import { useWizardStore, useWizardHydrated } from "@/store/wizard-store";
import { usePersonasStore } from "@/store/personas-store";
import { useResponsesStore } from "@/store/responses-store";
import { SurveySelector } from "@/components/generate/SurveySelector";
import { QuestionPreview } from "@/components/generate/QuestionPreview";
import { ConfigureStep } from "@/components/generate/configure/ConfigureStep";
import { SurveyVariablesSummary } from "@/components/generate/SurveyVariablesSummary";
import { useUnlockState } from "@/components/shell/useUnlockState";
import { FIRST_CONFIGURE, isConfigureScreen, isGenerateScreen } from "@/lib/wizard/screens";
import { SynthesizeStep } from "@/components/generate/synthesize/SynthesizeStep";
import { GenerateAndPushStep } from "@/components/generate/generate/GenerateAndPushStep";
import { useSurveyLoaders } from "@/components/generate/shared/useSurveyLoaders";
import { useScreenUrlSync } from "@/components/shell/useScreenUrlSync";
import { ActionBar, ScreenHeading } from "@/components/shell/ActionBar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ShieldAlert, ArrowRight, Loader2 } from "lucide-react";

export default function GeneratePage() {
  const ssStatus = useSetupStore((s) => s.ssConnection.status);
  const llmStatus = useSetupStore((s) => s.llmConnection.status);
  const ssOk = ssStatus === "ok";
  const llmOk = llmStatus === "ok";
  const connected = ssOk && llmOk;
  const setupHydrated = useSetupHydrated();
  const wizardHydrated = useWizardHydrated();
  const surveyHydrated = useSurveyHydrated();

  const screen = useWizardStore((s) => s.screen);
  const setScreen = useWizardStore((s) => s.setScreen);

  const selectedSurveyId = useSurveyStore((s) => s.selectedSurveyId);
  const questionsStatus = useSurveyStore((s) => s.questions.status);
  const surveysStatus = useSurveyStore((s) => s.surveys.status);
  const surveyOk = selectedSurveyId !== null;
  const questionsOk = questionsStatus === "ok";
  const step1Complete = surveyOk && questionsOk;
  // Saved work survives a reload (sessionStorage). Keys only do if the user
  // ticked "Remember on this device". Used to reassure people on the
  // "connect first" screen after a reload.
  const savedPersonas = usePersonasStore((s) => s.personas.length);
  const savedResponses = useResponsesStore((s) => s.responses.length);

  // The survey list and the selected survey's questions load here, whatever
  // screen is showing, so a refresh on Configure / Personas / Generate works.
  useSurveyLoaders(connected && surveyHydrated);

  // Wait for everything a lock rule reads before deciding which screen to
  // open: saved state read back, connections settled, questions loaded.
  const questionsSettled =
    selectedSurveyId === null || questionsStatus === "ok" || questionsStatus === "error";
  // The list matters too: the run hooks look the selected survey up in it,
  // and a saved selection is checked against it (see loadSurveys).
  const surveysSettled = surveysStatus === "ok" || surveysStatus === "error";
  const ready =
    setupHydrated &&
    wizardHydrated &&
    surveyHydrated &&
    connected &&
    surveysSettled &&
    questionsSettled;
  const unlock = useUnlockState();
  const initialised = useScreenUrlSync(ready, unlock);

  // Remembered keys load and re-test right after mount. Show that instead of
  // flashing the "connect first" warning.
  const restoring =
    !setupHydrated || ssStatus === "validating" || llmStatus === "validating";

  if (!connected && !restoring) {
    return (
      <div className="space-y-6">
        <ScreenHeading
          title="Generate"
          description="Pick a survey, configure the demo context, and generate persona-driven responses."
        />

        <Alert variant="warning">
          <ShieldAlert className="h-4 w-4" />
          <AlertTitle>Connect your accounts first.</AlertTitle>
          <AlertDescription className="space-y-3">
            {(savedPersonas > 0 || savedResponses > 0) && (
              <p>
                Your work is saved: {savedResponses > 0
                  ? `${savedResponses.toLocaleString()} generated responses`
                  : `${savedPersonas.toLocaleString()} personas`}{" "}
                and your settings will be here once you reconnect. To skip
                this next time, turn on &ldquo;Remember on this device&rdquo;
                under each key on Setup.
              </p>
            )}
            <p>
              {!ssOk && !llmOk
                ? "Go to Setup and click Test connection for both SurveySparrow and your AI provider. Both need to pass before you can generate responses."
                : !ssOk
                  ? "SurveySparrow isn't connected yet. Go to Setup and click Test connection on the SurveySparrow card."
                  : "Your AI provider isn't connected yet. Go to Setup and click Test connection on the AI provider card."}
            </p>
            <Button asChild size="sm" variant="outline">
              <Link href="/">Go to Setup</Link>
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  // Connections restoring, or the saved survey's questions still loading.
  if (!initialised) {
    return (
      <div className="space-y-6">
        <ScreenHeading title="Generate" />
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg bg-card px-4 py-3 text-sm text-muted-foreground"
        >
          <Loader2 className="h-4 w-4 animate-spin" />
          {connected ? "Loading your survey…" : "Checking your connections…"}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {screen === "survey" && (
        <>
          <ScreenHeading
            title="Select a survey"
            description="Pick the SurveySparrow survey to fill with responses. Your settings survive a page refresh in this tab."
          />
          <SurveySelector />
          <QuestionPreview />
          <SurveyVariablesSummary />
          <ActionBar
            status={
              step1Complete
                ? "Survey loaded."
                : selectedSurveyId === null
                  ? "Pick a survey to continue."
                  : questionsStatus === "error"
                    ? "The questions didn't load. Retry above, or pick another survey."
                    : "Loading the survey's questions…"
            }
          >
            <Button disabled={!step1Complete} onClick={() => setScreen(FIRST_CONFIGURE)}>
              Continue to Configure
              <ArrowRight />
            </Button>
          </ActionBar>
        </>
      )}

      {isConfigureScreen(screen) && <ConfigureStep screen={screen} />}
      {screen === "personas" && <SynthesizeStep />}
      {isGenerateScreen(screen) && <GenerateAndPushStep screen={screen} />}
    </div>
  );
}
