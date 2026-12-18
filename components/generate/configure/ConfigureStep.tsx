"use client";

import { useEffect } from "react";
import { ArrowRight, ClipboardList, Lightbulb, PenLine, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useWizardStore } from "@/store/wizard-store";
import { useGenerationStore } from "@/store/generation-store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ActionBar, ScreenHeading } from "@/components/shell/ActionBar";
import {
  CONFIGURE_SCREENS,
  neighbours,
  screenDef,
  type ConfigureScreenId,
} from "@/lib/wizard/screens";
import { RECOMMENDED_RUN_SIZE } from "@/components/generate/shared/RunSizeHint";
import { useConfigureProgress } from "./useConfigureProgress";
import { useSurveyFacts } from "./useSurveyFacts";
import { useConfigureUi } from "./configure-ui-store";
import { ContextSection } from "./ContextSection";
import { ThemesSection } from "./ThemesSection";
import { PersonasSection } from "./PersonasSection";
import { LanguagesSection } from "./LanguagesSection";
import { CountryFilterSection } from "./CountryFilterSection";
import { CustomVariablesSection } from "./CustomVariablesSection";
import { SystemMetadataSection } from "./SystemMetadataSection";
import { TimingSection } from "./TimingSection";
import { ProfileBar } from "./ProfileBar";
import { CostEstimatorPanel } from "./CostEstimatorPanel";
import { CostSummary } from "./CostSummary";

// One Configure section per screen. Each screen has the same four parts, in
// the same places: a heading that says what the section is for, the section
// itself, a guide beside it (tips, what Plumage read from the survey, a way
// to have AI draft it), and Back / Next in the bottom bar.

const SECTIONS: Record<ConfigureScreenId, () => React.ReactNode> = {
  "configure.context": ContextSection,
  "configure.themes": ThemesSection,
  "configure.personas": PersonasSection,
  "configure.timing": TimingSection,
  "configure.language": LanguagesSection,
  "configure.countries": CountryFilterSection,
  "configure.variables": CustomVariablesSection,
  "configure.metadata": SystemMetadataSection,
};

interface Guide {
  /** One or two sentences under the heading: what this is and why it matters. */
  why: string;
  tips: string[];
  /** Whether AI Setup can draft this section. */
  ai?: string;
}

const GUIDES: Record<ConfigureScreenId, Guide> = {
  "configure.context": {
    why: "Say who the demo is for and what it should show. Personas, themes and the tone of every answer follow from this.",
    tips: [
      "Two or three sentences is enough.",
      "Pick a purpose above the box and the checklist under it changes to fit.",
      "Personas, themes and tone all follow from what you write here.",
    ],
    ai: "Give AI Setup a company name and it drafts the context, themes, persona mix and variable values for this survey.",
  },
  "configure.themes": {
    why: "Themes are the topics people bring up in their written answers, such as delivery speed or pricing.",
    tips: [
      "Four to eight themes read as realistic.",
      "Weights are relative: a higher weight comes up more often.",
      "Mix things people praise with things they complain about.",
    ],
    ai: "AI Setup suggests themes that fit the company and this survey's questions.",
  },
  "configure.personas": {
    why: "Sets the overall mood of the data: how many respondents are happy, neutral or unhappy.",
    tips: [
      "Promoters answer warmly, detractors critically, passives in between.",
      "A realistic B2C mix is roughly 55 / 25 / 20.",
      "Drag one slider and the others adjust to keep the total at 100%.",
      "Lock a slider to hold its value while you change the rest.",
    ],
    ai: "AI Setup picks a mix from the sentiment you choose (positive, balanced or critical).",
  },
  "configure.timing": {
    why: "How many responses to create and the dates they are spread over. This is what drives the cost.",
    tips: [
      `${RECOMMENDED_RUN_SIZE} responses is plenty for most demo dashboards.`,
      `Runs over ${RECOMMENDED_RUN_SIZE} can time out. Do them in batches.`,
      "A longer date range gives trend charts something to show.",
    ],
  },
  "configure.language": {
    why: "Which languages respondents write in. Leave it as English unless the demo is about multilingual feedback.",
    tips: [
      "Each persona answers open text in their language, with a matching name, city and time zone.",
      "Each language adds a little cost, because answers are written natively.",
      "Percentages must add up to 100%.",
    ],
  },
  "configure.countries": {
    why: "Where respondents come from. By default countries follow the languages you chose.",
    tips: [
      "Leave it empty and countries follow the languages you chose.",
      "Narrow this only when the demo needs a specific region.",
      "Names, cities and phone numbers follow the country.",
    ],
  },
  "configure.variables": {
    why: "Variables are extra fields attached to every response, such as plan, region or order value. They are what SurveySparrow reports and dashboards filter and segment by.",
    tips: [
      "Add the ones your demo story needs, such as plan, region or store.",
      "Start with the variables already on the survey.",
      "Use weighted options for segments (Free 60%, Pro 30%, Enterprise 10%).",
      "Anything you add that the survey lacks is created in SurveySparrow when you push.",
    ],
    ai: "AI Setup suggests realistic values for the survey's variables, and a few new ones that fit the company.",
  },
  "configure.metadata": {
    why: "Device, browser and tags recorded with each response. The defaults look realistic, so most demos skip this.",
    tips: [
      "Change the device mix to show a mobile-heavy audience.",
      "Tags make it easy to find and delete this batch later.",
    ],
  },
};

export function ConfigureStep({ screen }: { screen: ConfigureScreenId }) {
  const setScreen = useWizardStore((s) => s.setScreen);
  const progress = useConfigureProgress();
  const def = screenDef(screen);
  const guide = GUIDES[screen];
  const Section = SECTIONS[screen];
  const { prev, next } = neighbours(screen);

  const essentials = CONFIGURE_SCREENS.filter((s) => !s.optional);
  const optionals = CONFIGURE_SCREENS.filter((s) => s.optional);
  const position = def.optional
    ? `Configure · Optional ${optionals.findIndex((s) => s.id === screen) + 1} of ${optionals.length}`
    : `Configure · Step ${essentials.findIndex((s) => s.id === screen) + 1} of ${essentials.length}`;

  // Fresh draft on the first screen: offer the two ways to start before
  // showing an empty form.
  const loadedProfile = useGenerationStore((s) => s.loadedProfile);
  const isFresh = useGenerationStore(
    (s) => s.draft.useCase.trim().length === 0 && s.draft.themes.length === 0,
  );
  const manualStart = useConfigureUi((s) => s.manualStart);
  const showStartChoice =
    screen === "configure.context" && isFresh && !loadedProfile && !manualStart;

  // Once the form has been shown (or a profile / AI Setup filled the draft),
  // the choice is made: emptying the context box must not bring the two
  // cards back over the form mid-edit.
  const setManualStart = useConfigureUi((s) => s.setManualStart);
  const draftStarted = !isFresh || Boolean(loadedProfile);
  useEffect(() => {
    if (draftStarted) setManualStart(true);
  }, [draftStarted, setManualStart]);

  const isLastEssential = screen === "configure.timing";
  const isLast = next?.id === "personas";

  return (
    <div className="space-y-6">
      <ProfileBar />

      <ScreenHeading title={def.label} description={guide.why} eyebrow={position}>
        {def.optional ? (
          <Badge variant="outline" className="font-normal">
            Optional
          </Badge>
        ) : null}
      </ScreenHeading>

      {showStartChoice ? (
        <StartChoice />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          {/* The section's own card header (title and intro) repeats the
              screen heading and the Tips beside it, so it is hidden here and
              the card opens straight on its controls. */}
          <div
            key={screen}
            className="min-w-0 animate-in fade-in-0 duration-200 motion-reduce:animate-none [&>section>div>div:first-child:has(.card-title)]:hidden [&>section>div>div:first-child:has(.card-title)+div]:pt-6"
          >
            <Section />
          </div>

          <aside className="space-y-4 lg:sticky lg:top-2 lg:self-start">
            {screen === "configure.timing" ? (
              <div className="rounded-lg bg-card">
                <CostEstimatorPanel variant="full" />
              </div>
            ) : null}
            <GuidePanel screen={screen} guide={guide} />
          </aside>
        </div>
      )}

      <ActionBar
        back={
          prev
            ? { label: prev.label, onClick: () => setScreen(prev.id) }
            : undefined
        }
        status={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <CostSummary />
            <span className="hidden text-xs md:inline">
              {progress.nextTodo
                ? `${progress.doneCount} of ${progress.total} required steps done`
                : "All required steps done"}
            </span>
          </span>
        }
      >
        {isLastEssential ? (
          <Button variant="outline" className="hidden sm:inline-flex" onClick={() => setScreen("configure.language")}>
            Optional settings
          </Button>
        ) : def.optional && !isLast ? (
          <Button variant="outline" className="hidden sm:inline-flex" onClick={() => setScreen("personas")}>
            Skip to personas
          </Button>
        ) : null}
        {isLastEssential || isLast ? (
          <Button onClick={() => setScreen("personas")}>
            Continue to personas
            <ArrowRight />
          </Button>
        ) : next ? (
          <Button onClick={() => setScreen(next.id)}>
            Next: {next.label}
            <ArrowRight />
          </Button>
        ) : null}
      </ActionBar>
    </div>
  );
}

/** The two ways to start a fresh configuration. */
function StartChoice() {
  const setAssistantOpen = useConfigureUi((s) => s.setAssistantOpen);
  const setManualStart = useConfigureUi((s) => s.setManualStart);
  const facts = useSurveyFacts();

  const choice =
    "group flex h-full flex-col items-start gap-3 rounded-lg bg-card p-6 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {facts.surveyName ? (
          <>
            Plumage has read <span className="font-medium text-foreground">{facts.surveyName}</span>
            {facts.questionCount > 0 ? `: ${facts.questionCount} questions` : ""}
            {facts.variableCount > 0 ? ` and ${facts.variableCount} variables` : ""}. How do you want
            to set up the demo?
          </>
        ) : (
          "How do you want to set up the demo?"
        )}
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <button type="button" className={choice} onClick={() => setAssistantOpen(true)}>
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Sparkles className="h-5 w-5" />
          </span>
          <span className="font-display text-xl font-semibold tracking-tight">Draft it with AI Setup</span>
          <span className="text-sm text-muted-foreground">
            Type a company name. AI Setup drafts the context, themes, persona mix and variable
            values for this survey. You review it before anything is applied.
          </span>
          <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-medium text-primary">
            Fastest: about a minute <ArrowRight className="h-4 w-4" />
          </span>
        </button>
        <button type="button" className={choice} onClick={() => setManualStart(true)}>
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-background text-foreground">
            <PenLine className="h-5 w-5" />
          </span>
          <span className="font-display text-xl font-semibold tracking-tight">Fill it in myself</span>
          <span className="text-sm text-muted-foreground">
            Five short screens: context, themes, persona mix, custom variables and response count. Each one has
            suggestions, and you can call AI Setup from any of them.
          </span>
          <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-medium text-primary">
            Start with the context <ArrowRight className="h-4 w-4" />
          </span>
        </button>
      </div>
      <p className="text-sm text-muted-foreground">
        Used Plumage before? Load a saved profile from the menu at the top right.
      </p>
    </div>
  );
}

/** Beside each section: what the survey gives us, tips, and the AI shortcut. */
function GuidePanel({ screen, guide }: { screen: ConfigureScreenId; guide: Guide }) {
  const setAssistantOpen = useConfigureUi((s) => s.setAssistantOpen);
  const setScreen = useWizardStore((s) => s.setScreen);
  const facts = useSurveyFacts();
  const useCase = useGenerationStore((s) => s.draft.useCase);
  const setUseCase = useGenerationStore((s) => s.setUseCase);
  const variablesAdded = useGenerationStore((s) => s.draft.customVariables.length);

  function insertSurveyOutline() {
    const topics = facts.questionTexts.slice(0, 5).map((t) => t.replace(/\s+/g, " ").slice(0, 90));
    const outline = [
      `Survey: ${facts.surveyName ?? "(name)"}.`,
      topics.length > 0 ? `It asks about: ${topics.join("; ")}.` : "",
      "Customer: [company name and what they sell].",
      "The demo should show: [what to highlight].",
    ]
      .filter(Boolean)
      .join("\n");
    setUseCase(useCase.trim().length > 0 ? `${useCase.trim()}\n\n${outline}` : outline);
    toast.success("Survey outline added", {
      description: "Replace the two parts in [brackets] with your own words.",
    });
  }

  // What Plumage already knows from SurveySparrow that bears on this screen.
  const surveyLines: string[] = [];
  if (screen === "configure.context" || screen === "configure.themes") {
    if (facts.questionCount > 0) {
      surveyLines.push(
        `${facts.questionCount} questions${facts.typeSummary.length ? `: ${facts.typeSummary.join(", ")}` : ""}.`,
      );
    }
    if (screen === "configure.themes") {
      surveyLines.push(
        facts.openTextCount > 0
          ? `${facts.openTextCount} open-text question${facts.openTextCount === 1 ? "" : "s"} where themes will show up.`
          : "No open-text questions, so themes only shape how people choose their answers.",
      );
    }
  }
  if (screen === "configure.personas") {
    surveyLines.push(
      facts.hasNps
        ? "This survey has an NPS question. This mix decides its score."
        : "No NPS question on this survey. The mix still sets the tone of the answers.",
    );
  }
  if (screen === "configure.variables" && facts.variablesStatus === "ok") {
    surveyLines.push(
      facts.variableCount > 0
        ? `${facts.variableCount} variable${facts.variableCount === 1 ? "" : "s"} on this survey, ${variablesAdded} in your list.`
        : "No variables on this survey yet.",
    );
  }

  return (
    <div className="space-y-4 rounded-lg border p-4 text-sm">
      {surveyLines.length > 0 && (
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 font-medium">
            <ClipboardList className="h-4 w-4 text-muted-foreground" />
            From your survey
          </p>
          <ul className="space-y-1 text-muted-foreground">
            {surveyLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {screen === "configure.context" && facts.questionTexts.length > 0 && (
            <Button variant="outline" size="sm" className="mt-1" onClick={insertSurveyOutline}>
              Start from the survey
            </Button>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        <p className="flex items-center gap-1.5 font-medium">
          <Lightbulb className="h-4 w-4 text-muted-foreground" />
          Tips
        </p>
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          {guide.tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </div>

      {guide.ai && (
        <div className="space-y-2 rounded-md bg-accent p-3">
          <p className="text-accent-foreground">{guide.ai}</p>
          <Button size="sm" onClick={() => setAssistantOpen(true)}>
            <Sparkles />
            Draft with AI Setup
          </Button>
        </div>
      )}

      {screen === "configure.timing" && (
        <p className="text-muted-foreground">
          The survey&apos;s variables are waiting under{" "}
          <button
            type="button"
            className="font-medium text-primary underline-offset-2 hover:underline"
            onClick={() => setScreen("configure.variables")}
          >
            Custom variables
          </button>
          {facts.variableCount > 0 ? ` (${facts.variableCount} found).` : "."}
        </p>
      )}
    </div>
  );
}
