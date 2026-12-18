# Plumage Redesign, Phase 1 (Look and Shell) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put Plumage in the FintechX look with a persistent left pane, top bar and bottom action bar, with screen state in the URL that survives refresh and runs that survive in-app navigation.

**Architecture:** Re-shell in place. Stores, run hooks and section components stay; `app/globals.css` tokens are swapped; the `(app)` layout becomes pane + content column; `wizard-store` gains a `screen` id mirrored to `?s=`; run hooks move into a context provider in the `(app)` layout. Configure and Generate each remain one screen in this phase.

**Tech Stack:** Next.js 15 App Router, React 19, Tailwind 3, shadcn/Radix, zustand, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-17-plumage-redesign-design.md`. Later phases (Configure split, Generate sub-screens, remaining pages) get their own plans.

## Global Constraints

- No change to prompts, generation, validation, cost maths, push logic, API routes, stored profile format, or API key handling.
- No test framework is added. Every task verifies with `pnpm typecheck`, `pnpm lint`, and the browser checks listed in the task.
- Semantic tokens only in components; no hardcoded colours outside `app/globals.css`.
- Exactly one light and one dark palette. Every text/surface and control-edge pair measured: text 4.5:1, control edges and focus ring 3:1. Record ratios in comments as the file does today.
- `#3B82F6` is decorative only (never text, never under a white label). Fills and link text use `--primary` `#406AE4`.
- Fonts are self-hosted via `next/font/local`. No `next/font/google`.
- Sidebar is dark in both themes.
- Do not commit unless the owner asks. (Skip the usual per-task commit step.)
- Phase gate: stop after Task 6 and hand to the owner for testing.

## Review Focus

1. Reload on `/generate?s=personas` with remembered keys: lands on Personas after the "checking" state, not on Survey.
2. Reload with keys not remembered: "connect first" shows, URL keeps `?s=`, and reconnecting returns to that screen.
3. Start persona synthesis, open Logs, come back: the run is still going and the pane shows its progress.
4. `?s=` with an unknown or locked id: falls back to the furthest unlocked screen, no crash, URL corrected.
5. Width under 1024px: pane is a drawer, closes after choosing an item, focus returns to the menu button.

Each is a browser check in the owning task below.

## File Structure

| File | Responsibility |
|---|---|
| `app/globals.css` (modify) | FintechX tokens, light and dark; sidebar tokens; remove `card-organic*` |
| `tailwind.config.ts` (modify) | `font-display`, `sidebar` colours, radii |
| `app/layout.tsx` (modify) | load Inter, Bricolage Grotesque, Roboto Mono |
| `app/fonts/*` (add/remove) | font files |
| `components/ui/button.tsx`, `card.tsx`, `input.tsx`, `textarea.tsx`, `select.tsx`, `badge.tsx` (modify) | pill buttons, filled cards, white inputs |
| `lib/wizard/screens.ts` (create) | screen ids, labels, step mapping, lock/done rules |
| `store/wizard-store.ts` (modify) | `screen`, persisted; derived `currentStep` |
| `store/survey-store.ts` (modify) | persist `selectedSurveyId` |
| `components/generate/shared/useSurveyLoaders.ts` (create) | surveys + questions fetch, lifted out of the two components |
| `components/shell/useScreenUrlSync.ts` (create) | `?s=` ⇄ store |
| `components/shell/RunProvider.tsx` (create) | owns the three run hooks + sleep resilience + `beforeunload` |
| `components/shell/AppShell.tsx`, `SidePane.tsx`, `TopBar.tsx`, `ActionBar.tsx` (create) | layout chrome |
| `app/(app)/layout.tsx`, `app/(app)/generate/page.tsx` (modify) | mount shell; render by `screen` |

---

### Task 1: Tokens, fonts and primitives

**Files:** `app/globals.css`, `tailwind.config.ts`, `app/layout.tsx`, `app/fonts/`, `components/ui/{button,card,input,textarea,select,badge}.tsx`, and the four `card-organic*` users (`PreGenerationCard`, `BasicPreviewCard`, `PushToSurveySparrowCard`, `SynthesizeStep`).

**Produces:** CSS vars `--sidebar`, `--sidebar-foreground`, `--sidebar-muted`, `--sidebar-active`, `--sidebar-active-foreground`, `--brand`; Tailwind `font-display`, `bg-sidebar`, `text-sidebar-foreground`, `text-sidebar-muted`, `bg-sidebar-active`, `text-sidebar-active-foreground`, `text-brand`/`bg-brand`; Button variants `default | dark | outline | secondary | ghost | destructive | link`, sizes `sm (32px) | default (40px) | lg (48px) | icon (40px)`.

- [ ] **Step 1: Fonts.** `pnpm add -D @fontsource-variable/inter @fontsource-variable/bricolage-grotesque`, copy each package's latin `wght` normal woff2 to `app/fonts/Inter-latin-variable.woff2` and `app/fonts/BricolageGrotesque-latin-variable.woff2`, then `pnpm remove` both packages. Delete `app/fonts/DMSans-latin-variable.woff2`. In `app/layout.tsx` load Inter as `--font-sans`, Bricolage as `--font-display`, keep Roboto Mono; update `themeColor` to `#ffffff` / dark background.
- [ ] **Step 2: Light tokens** in `:root`, values from the spec table: background `#FFFFFF`, card `#EDF1F4`, popover `#FFFFFF`, muted `#E4EAF0`, border `#DDE5ED`, foreground `#1D1D1D`, muted-foreground `#4D585F`, primary `#406AE4` (hover one step darker), accent `#E2F5FF` with an accent-foreground that reaches 4.5:1 on it, ring `#3B82F6`, `--brand` `#3B82F6`, `--radius: 1rem`, sidebar `#1D1D1D`, sidebar-foreground `#FFFFFF`, sidebar-muted white at 70%, sidebar-active `#FFFFFF`, sidebar-active-foreground `#1D1D1D`. Pick `--input`, success, warning and destructive text shades by measurement on white and on card.
- [ ] **Step 3: Dark tokens** in `.dark`: charcoal page, raised card lighter than page, popover = card, muted darker than card, lighter blue primary with a dark label, same sidebar vars with a slightly lighter sidebar than the page plus a hairline. Measure every pair.
- [ ] **Step 4: Tailwind.** Add `fontFamily.display`, `colors.sidebar.{DEFAULT,foreground,muted,active,'active-foreground'}`, `colors.brand`; set `borderRadius` so `lg` = 16px, `md` = 10px, `sm` = 6px.
- [ ] **Step 5: Primitives.** Button: `rounded-full`, variants and sizes as in Produces (`dark` = foreground fill, background label). Card: `rounded-lg bg-card`, no border, no shadow. Input/Textarea/Select trigger: `rounded-md bg-background border-input`, 40px high. Badge: pill. Headings: add a base rule so `h1,h2,h3` use `font-display` 600 with `-0.01em` tracking.
- [ ] **Step 6: Remove `card-organic*`** rules from `globals.css` and the class from the four components.
- [ ] **Step 7: Verify.** `pnpm typecheck && pnpm lint` pass. Start `plumage-dev`, open `/`: body text renders in Inter, the page title in Bricolage Grotesque, buttons are pills, cards are grey-blue with no border; no console errors; repeat in dark.

### Task 2: Screen ids and wizard store

**Files:** create `lib/wizard/screens.ts`; modify `store/wizard-store.ts`.

**Produces:**
```ts
// lib/wizard/screens.ts
export type ScreenId = "survey" | "configure" | "personas" | "generate";
export interface ScreenDef { id: ScreenId; step: WizardStep; label: string; lockedHint: string }
export const SCREENS: ScreenDef[]; // order above; labels "Survey","Configure","Personas","Generate"
export interface UnlockState { surveyOk: boolean; questionsOk: boolean; personasOk: boolean; furthestStep: WizardStep }
export function isUnlocked(id: ScreenId, s: UnlockState): boolean;
export function isDone(id: ScreenId, s: UnlockState): boolean;
export function furthestUnlocked(s: UnlockState): ScreenId;
export function parseScreen(raw: string | null): ScreenId | null;
// store/wizard-store.ts
screen: ScreenId; currentStep: WizardStep; furthestStep: WizardStep;
setScreen(id: ScreenId): void; setStep(step: WizardStep): void; reset(): void;
export function useWizardHydrated(): boolean;
```

- [ ] **Step 1:** Write `screens.ts`. `isUnlocked`/`isDone` are today's `StepNav` rules verbatim. `lockedHint`: survey "", configure "Pick a survey first", personas "Open Configure first", generate "Create personas first".
- [ ] **Step 2:** Rewrite the store: `screen` is the source; `currentStep` is kept in state and set alongside `screen` (existing `useWizardStore((s) => s.currentStep)` readers keep working); `setStep(n)` maps to the screen with that step; `furthestStep` rises on every `setScreen`. Persist `screen` and `furthestStep` to sessionStorage under `plumage:wizard:v1`, following the storage pattern in `store/generation-store.ts`. `useWizardHydrated` mirrors `useSetupHydrated`.
- [ ] **Step 3: Verify.** `pnpm typecheck && pnpm lint`. In the browser the wizard still steps 1→2 as before; after reload sessionStorage holds `plumage:wizard:v1`.

### Task 3: Survey persistence and loaders

**Files:** modify `store/survey-store.ts`, `components/generate/SurveySelector.tsx`, `components/generate/QuestionPreview.tsx`; create `components/generate/shared/useSurveyLoaders.ts`.

**Produces:** `useSurveysLoader(): { reload(): void }`, `useQuestionsLoader(): { refresh(): void }`, `useSurveyHydrated(): boolean`.

- [ ] **Step 1:** Persist only `selectedSurveyId` to sessionStorage (`plumage:survey:v1`). `selectSurvey` behaviour unchanged.
- [ ] **Step 2:** Move the `load` functions and their triggering effects out of `SurveySelector` (lines ~63–111) and `QuestionPreview` (lines ~83–160) into the two hooks, unchanged in behaviour (including the IndexedDB questions cache and force refresh). The components call the hooks' `reload`/`refresh` for their buttons and keep rendering from the store.
- [ ] **Step 3:** Call both loader hooks from `app/(app)/generate/page.tsx` once connections are ok, so data loads on any screen.
- [ ] **Step 4: Verify.** Typecheck and lint. Pick a survey, go to Configure, reload: the survey name still shows in Configure after loading, with one questions request in the network panel (or none when cached).

### Task 4: URL sync and Generate page by screen

**Files:** create `components/shell/useScreenUrlSync.ts`; modify `app/(app)/generate/page.tsx`.

**Consumes:** Task 2 and 3 exports. **Produces:** `useScreenUrlSync(ready: boolean): void`.

- [ ] **Step 1:** `useScreenUrlSync`: when `ready` first becomes true, read `?s=` (`parseScreen`), else use the stored `screen`; if that id is locked use `furthestUnlocked`; `setScreen` and `history.replaceState` to `/generate?s=<id>`. After that, on store `screen` change `history.pushState` (skip when the URL already matches); on `popstate` apply the URL's id through the same lock fallback. While `ready` is false it does nothing.
- [ ] **Step 2:** In the page, `ready` = setup hydrated, wizard hydrated, survey hydrated, neither connection `validating`, both ok, and questions status not `idle`/`loading` when a survey is selected. Remove the "reset to step 1" effect and the `window.scrollTo` effect. Render by `screen`. The "checking" and "connect first" states stay and must not touch the URL.
- [ ] **Step 3: Verify (Review Focus 1, 2, 4).** Reload on `?s=personas` with remembered keys and existing personas → Personas. Same without remembered keys → "connect first", URL unchanged; reconnect on Setup and return → Personas. `?s=nope` and `?s=generate` with no personas → furthest unlocked, URL corrected. Browser Back from Configure → Survey.

### Task 5: Run provider

**Files:** create `components/shell/RunProvider.tsx`; modify `app/(app)/layout.tsx`, `components/generate/synthesize/SynthesizeStep.tsx`, `components/generate/generate/GenerateAndPushStep.tsx`, `components/shared/GenerationRunningBanner.tsx`.

**Produces:**
```ts
export function RunProvider({ children }: { children: React.ReactNode }): JSX.Element;
export function useRuns(): { synth: SynthesizeHookState; gen: GenerateResponsesHookState; push: PushResponsesHookState };
export interface ActiveRun { kind: "personas" | "responses" | "push"; label: string; completed: number; total: number }
export function useActiveRun(): ActiveRun | null;
```

- [ ] **Step 1:** `RunProvider` (client) calls `useSynthesize`, `useGenerateResponses`, `usePushResponses` once and `useSleepResilience(active)` where active = personas, responses or push status `running`. It owns the `beforeunload` guard for the same condition. `useActiveRun` reads progress from `personas-store` and `responses-store` (push progress from the fields `PushToSurveySparrowCard` reads today).
- [ ] **Step 2:** Mount it in `app/(app)/layout.tsx` around the children. Replace the direct hook calls in `SynthesizeStep` and `GenerateAndPushStep` with `useRuns()`; delete their `useSleepResilience` call. Remove the `beforeunload` effect from `GenerationRunningBanner` and correct its copy: "Closing the tab will stop it."
- [ ] **Step 3: Verify (Review Focus 3).** Start persona synthesis, open Logs, wait, return: count has advanced and the run completes. Same for response generation with a small run (5 responses). Cancel still works on both. Closing the tab mid-run shows the browser prompt.

### Task 6: Shell chrome

**Files:** create `components/shell/{AppShell,SidePane,TopBar,ActionBar}.tsx`; modify `app/(app)/layout.tsx`, `app/(app)/generate/page.tsx`, `app/(app)/page.tsx`, `components/generate/configure/ConfigureStep.tsx`, `SynthesizeStep.tsx`, `GenerateAndPushStep.tsx`, `ConnectionStatusBar.tsx`. Leave `AppHeader`, `NavLinks`, `StepNav`, `AppFooter` on disk but unused (deleted in phase 4).

**Consumes:** `SCREENS`, `isUnlocked`, `isDone`, `useWizardStore`, `useActiveRun`.

**Produces:**
```ts
export function AppShell({ children }: { children: React.ReactNode }): JSX.Element;
// ActionBar renders into a slot at the foot of the content column
export function ActionBar(props: { back?: { label: string; onClick: () => void }; status?: React.ReactNode; children: React.ReactNode /* primary (and optional secondary) buttons */ }): JSX.Element;
export function ScreenHeading({ title, description }: { title: string; description?: string }): JSX.Element; // h1, tabIndex -1, focused on mount
```

- [ ] **Step 1: `AppShell`.** Full-height grid: fixed pane 264px with 12px margin and 16px radius on `lg+`; content column with `TopBar`, a single scrolling `<main id="content">` (max-w 880px content, `wide` screens up to 1200px), and an action-bar slot. Body does not scroll. Scroll `#content` to top whenever `screen` or pathname changes.
- [ ] **Step 2: `SidePane`.** `bg-sidebar`; wordmark; items Setup (`/`), Generate (`/generate`) with the four `SCREENS` nested, Profiles, Logs. Active item is the white pill. Nested rows show number, tick (`isDone`), or lock with `lockedHint` tooltip; clicking an unlocked row routes to `/generate` if needed and calls `setScreen`. Generate rows are disabled with the existing "Connect … first" tooltip when connections are not ok. A run row (label, `completed / total`, thin bar) appears under the owning screen from `useActiveRun`. Foot: `ConnectionStatusBar` in a stacked, on-dark variant, `PreferencesMenu`, `ThemeToggle`. `nav` landmark with `aria-current`.
- [ ] **Step 3: Drawer.** Under `lg` the pane renders in a Radix Dialog drawer opened by a menu button in `TopBar`; choosing an item closes it and focus returns to the button.
- [ ] **Step 4: `TopBar`.** Breadcrumb: page name, and on Generate "Generate › <screen label>" plus the selected survey name, truncated.
- [ ] **Step 5: Move actions into `ActionBar`.** Survey: primary "Continue to Configure" (enabled when step 1 is complete). Configure: back "Survey", status = the existing essentials ring and "Next:" line as plain text (no scroll link), primary "Continue to personas". Personas and Generate: back button only in the bar this phase; their in-card primary buttons stay until phase 3. Setup: when both connected, primary "Continue to Generate" replaces the floating ready bar. Delete the in-page back/continue buttons these replace, the page-level `<h1>Generate</h1>` header, and the `StepNav` mount; give each screen a `ScreenHeading`.
- [ ] **Step 6: Configure inside the shell.** Remove `SectionAnchorRail` from `ConfigureStep` and its hash-reading effect; layout becomes sections column + cost panel (`lg:grid-cols-[minmax(0,1fr)_300px]`), cost panel sticky inside `#content`.
- [ ] **Step 7: Verify (Review Focus 5 and overall).** Typecheck and lint. Walk Setup → Survey → Configure → Personas → Generate in light and dark at 1440px and 390px: pane state, ticks and locks are right; one primary button sits in the bar on each screen; screen changes start at the top with focus on the heading; under 1024px the drawer opens, closes on choice and returns focus; Profiles and Logs render inside the shell; no console errors. Screenshot each screen for the owner.
- [ ] **Step 8: Stop.** Report what changed and what was verified, and hand to the owner for testing. Do not start phase 2.
