// Screen ids for the Generate flow. One id per screen the left pane lists.
// Configure is one screen per section; the bare id "configure" resolves to
// its first screen. Generate is split the same way (run, preview, push).

export type WizardStep = 1 | 2 | 3 | 4;

export type ConfigureScreenId =
  | "configure.context"
  | "configure.themes"
  | "configure.personas"
  | "configure.timing"
  | "configure.language"
  | "configure.countries"
  | "configure.variables"
  | "configure.metadata";

export type GenerateScreenId = "generate.run" | "generate.preview" | "generate.push";

export type ScreenId = "survey" | ConfigureScreenId | "personas" | GenerateScreenId;

export interface ScreenDef {
  id: ScreenId;
  step: WizardStep;
  /** Label in the left pane and the breadcrumb. */
  label: string;
  /** One-line purpose, shown as a tooltip in the pane. */
  hint: string;
  /** Tooltip while locked: names what unlocks it. */
  lockedHint: string;
  /** Screens that share one numbered step in the pane. */
  group?: "configure" | "generate";
  /** Optional Configure screens: sensible defaults, safe to skip. */
  optional?: boolean;
  /** Key into useConfigureProgress().essentials, for the pane tick. */
  essential?: "context" | "themes" | "personas" | "variables" | "timing";
}

const CONFIGURE_LOCK = "Pick a survey first";

/** Every screen, in the order Next walks them. */
export const SCREENS: ScreenDef[] = [
  {
    id: "survey",
    step: 1,
    label: "Survey",
    hint: "Pick the SurveySparrow survey to generate responses for.",
    lockedHint: "",
  },
  {
    id: "configure.context",
    step: 2,
    group: "configure",
    essential: "context",
    label: "Context",
    hint: "Who the demo is for and what it should show.",
    lockedHint: CONFIGURE_LOCK,
  },
  {
    id: "configure.themes",
    step: 2,
    group: "configure",
    essential: "themes",
    label: "Themes",
    hint: "The topics respondents talk about.",
    lockedHint: CONFIGURE_LOCK,
  },
  {
    id: "configure.personas",
    step: 2,
    group: "configure",
    essential: "personas",
    label: "Sentiment mix",
    hint: "How many promoters, passives and detractors.",
    lockedHint: CONFIGURE_LOCK,
  },
  // A main step, not an optional one: variables are what SurveySparrow
  // reports and dashboards filter and segment by.
  {
    id: "configure.variables",
    step: 2,
    group: "configure",
    essential: "variables",
    label: "Custom variables",
    hint: "The fields your reports and dashboards segment by, such as plan or region.",
    lockedHint: CONFIGURE_LOCK,
  },
  {
    id: "configure.timing",
    step: 2,
    group: "configure",
    essential: "timing",
    label: "Volume & dates",
    hint: "How many responses, over what dates, and what it costs.",
    lockedHint: CONFIGURE_LOCK,
  },
  {
    id: "configure.language",
    step: 2,
    group: "configure",
    optional: true,
    label: "Languages",
    hint: "Which languages respondents answer in.",
    lockedHint: CONFIGURE_LOCK,
  },
  {
    id: "configure.countries",
    step: 2,
    group: "configure",
    optional: true,
    label: "Countries",
    hint: "Where respondents come from.",
    lockedHint: CONFIGURE_LOCK,
  },
  {
    id: "configure.metadata",
    step: 2,
    group: "configure",
    optional: true,
    label: "System metadata",
    hint: "Device, browser and tags recorded with each response.",
    lockedHint: CONFIGURE_LOCK,
  },
  {
    id: "personas",
    step: 3,
    label: "Personas",
    hint: "Create the personas who will answer the survey.",
    lockedHint: "Open Configure first",
  },
  {
    id: "generate.run",
    step: 4,
    group: "generate",
    label: "Generate",
    hint: "Write every persona's answers to the survey.",
    lockedHint: "Create personas first",
  },
  {
    id: "generate.preview",
    step: 4,
    group: "generate",
    label: "Preview",
    hint: "Check the generated responses before anything is sent.",
    lockedHint: "Generate responses first",
  },
  {
    id: "generate.push",
    step: 4,
    group: "generate",
    label: "Push",
    hint: "Send the responses to SurveySparrow.",
    lockedHint: "Generate responses first",
  },
];

export const CONFIGURE_SCREENS = SCREENS.filter((s) => s.group === "configure");
export const FIRST_CONFIGURE: ConfigureScreenId = "configure.context";
/** The last essential Configure screen: where Back from Personas lands. */
export const LAST_ESSENTIAL: ConfigureScreenId = "configure.timing";

export const FIRST_GENERATE: GenerateScreenId = "generate.run";

export function isGenerateScreen(id: ScreenId): id is GenerateScreenId {
  return id.startsWith("generate.");
}

export function isConfigureScreen(id: ScreenId): id is ConfigureScreenId {
  return id.startsWith("configure.");
}

/** Next and previous screen in SCREENS order (null at either end). */
export function neighbours(id: ScreenId): { prev: ScreenDef | null; next: ScreenDef | null } {
  const i = SCREENS.findIndex((s) => s.id === id);
  return { prev: SCREENS[i - 1] ?? null, next: SCREENS[i + 1] ?? null };
}

export interface UnlockState {
  surveyOk: boolean;
  questionsOk: boolean;
  personasOk: boolean;
  /** Furthest step opened this session (wizard store). */
  furthestStep: WizardStep;
  /** A complete or accepted-partial response set exists. */
  responsesReady?: boolean;
  /** A push is running or finished. */
  pushStarted?: boolean;
  pushComplete?: boolean;
  /** Which Configure essentials are filled in (useConfigureProgress). */
  essentials?: Partial<Record<"context" | "themes" | "personas" | "variables" | "timing", boolean>>;
}

export function screenDef(id: ScreenId): ScreenDef {
  return SCREENS.find((s) => s.id === id) ?? SCREENS[0]!;
}

export function screenForStep(step: WizardStep): ScreenId {
  return (SCREENS.find((s) => s.step === step) ?? SCREENS[0]!).id;
}

/** True if the screen can be opened given the current data. */
export function isUnlocked(id: ScreenId, s: UnlockState): boolean {
  switch (id) {
    case "survey":
      return true;
    case "personas":
      // Requires opening Configure first, so the paid step can't be reached
      // with an untouched draft. Existing personas (restored after a
      // refresh) keep it open.
      return s.surveyOk && s.questionsOk && (s.furthestStep >= 2 || s.personasOk);
    case "generate.run":
      return s.personasOk;
    case "generate.preview":
    case "generate.push":
      // Needs a complete (or accepted-partial) set of responses.
      return Boolean(s.responsesReady);
    default:
      // Every Configure screen opens together; none blocks the next.
      return s.surveyOk && s.questionsOk;
  }
}

/** True once the screen's work is actually done: drives the tick. */
export function isDone(id: ScreenId, s: UnlockState): boolean {
  switch (id) {
    case "survey":
      return s.surveyOk && s.questionsOk;
    case "personas":
      return s.personasOk;
    case "generate.run":
      return Boolean(s.responsesReady);
    case "generate.preview":
      // Looked at and moved on: a push has started or finished.
      return Boolean(s.pushStarted);
    case "generate.push":
      return Boolean(s.pushComplete);
    default: {
      const def = screenDef(id);
      // Essentials tick when filled in; optional screens never tick.
      return def.essential ? Boolean(s.essentials?.[def.essential]) : false;
    }
  }
}

/** The last screen, in order, that is unlocked. */
export function furthestUnlocked(s: UnlockState): ScreenId {
  let last: ScreenId = "survey";
  for (const def of SCREENS) {
    if (isUnlocked(def.id, s)) last = def.id;
    else break;
  }
  // Configure's screens all unlock together, so the walk ends on its last
  // optional one. Land on its first screen instead.
  return isConfigureScreen(last) ? FIRST_CONFIGURE : last;
}

export function parseScreen(raw: string | null | undefined): ScreenId | null {
  if (!raw) return null;
  // Links and saved state from before Configure was split into screens.
  if (raw === "configure") return FIRST_CONFIGURE;
  if (raw === "generate") return FIRST_GENERATE;
  return SCREENS.some((s) => s.id === raw) ? (raw as ScreenId) : null;
}
