# Plumage redesign: left-pane shell, one screen per task, FintechX look

Date: 2026-12-17
Status: awaiting approval

## Intent

Users (SurveySparrow SEs and the wider GTM team) report that they get lost in
Plumage, find the UI hard to read, and that jumping to sections does not work.
The generation engine is sound. The problem is the shell around it: where
things sit, what happens after a click, and how a person knows where they are.

This redesign replaces the shell and the visual system. It does not change
what Plumage generates or how it talks to SurveySparrow or the LLM providers.

## Decisions made by the owner

- **Look:** the full FintechX look (Framer template the owner supplied)
  replaces the Twigs teal look in Plumage.
- **Configure:** one section per screen, not one long page.
- **Themes:** keep light and dark.
- **Most care goes to:** the Configure flow, Custom variables, and
  Generate & push.
- **Build approach:** A, re-shell in place (see Approaches).

## Goals

1. A person always knows where they are, what is done, and what is next,
   from one persistent left pane.
2. Every screen has one primary action, in the same place every time.
3. No task depends on auto-scrolling to a section.
4. The browser Back button and a page refresh return the person to the same
   screen.
5. The app looks like the FintechX reference in light mode and has a matching
   dark mode.

## Non-goals

- No change to prompts, generation, validation, cost maths, push logic, API
  routes, or the stored profile format.
- No new features (no new section types, no new exports).
- No test framework is added. The repo has none today; verification is
  typecheck, lint and browser checks per phase.

## Anti-goals

- A running persona synthesis, generation or push must never be cancelled by
  moving around inside the app.
- Saved profiles and an in-progress draft must survive the upgrade.
- API key handling does not change (memory by default, opt-in remember).

## Approaches considered

- **A. Re-shell in place (chosen).** Keep stores, hooks and section
  components. Replace layout, tokens and fonts; extend the wizard store with
  named screens; mirror the screen into the URL query. Lowest risk to the
  working engine and it ships in testable phases.
- **B. Real routes per screen.** Cleaner URLs, but every screen change is a
  route change, so run ownership would have to move to the app layout and all
  step components would be re-cut around routes. More churn for the same
  result.
- **C. Rewrite.** Rejected: the engine works and a rewrite risks it.

## Design system (from the FintechX reference)

Tokens stay as shadcn CSS variables in `app/globals.css`, so most existing
components re-skin without edits. Values below are light mode.

| Role | Value | Notes |
|---|---|---|
| `--background` | `#FFFFFF` | page |
| `--card` | `#EDF1F4` | Light Gray Blue; cards are filled, no border by default |
| `--popover` | `#FFFFFF` | menus, dialogs, sheets (with border + shadow) |
| `--muted` | `#E4EAF0` | wells and tracks inside cards |
| `--border` | `#DDE5ED` | Mist Blue hairline |
| `--input` | a slate that reaches 3:1 on white and on card | builder picks and measures |
| `--foreground` | `#1D1D1D` | Jet Black |
| `--muted-foreground` | `#4D585F` | Slate Gray |
| `--primary` | `#406AE4` | Vivid Indigo. White label 4.8:1. Used for fills and link text |
| brand accent | `#3B82F6` | Primary Blue. Decorative only: icon circles, step numbers, focus ring, gradients. Not for text or under white labels (3.7:1) |
| `--accent` | `#E2F5FF` | Frost; hover and selected tint |
| success | `#10B981` fill, darker shade for text | plus 10/20/30% tints for surfaces |
| destructive | red with 5% fill / 30% border tints | text shade must reach 4.5:1 |
| sidebar | `#1D1D1D` to `#000000` gradient | dark in both themes; white pill for the active item |

- **Type:** Bricolage Grotesque 600 for headings, Inter for body and UI,
  Roboto Mono kept for data and identifiers. Fonts are self-hosted in
  `app/fonts` with `next/font/local` (the Google loader has failed Vercel
  builds before). App scale, not marketing scale: page title 28px, section
  title 20px, body 15px, helper 13px.
- **Shape:** buttons are pills. Cards 16px radius. Inputs 10px radius, white
  fill so they read on the grey-blue card.
- **Buttons:** primary = blue pill, and the "Next" button carries the
  reference's arrow-in-circle. Secondary = white pill with hairline. Dark pill
  for the rare strong secondary. Ghost for tertiary.
- **Dark mode:** derived, not inverted. Charcoal page, raised card, the same
  sidebar, a lighter blue primary with a dark label. Every text and control
  edge pair is measured to WCAG AA, as the current tokens file does.
- The `card-organic*` asymmetric corners and the teal tokens are removed.
  The classes are used in `PreGenerationCard`, `BasicPreviewCard`,
  `PushToSurveySparrowCard` and `SynthesizeStep`; those get the standard
  card.
- Font files: Bricolage Grotesque and Inter are both SIL OFL. Take the
  latin variable woff2 files from the `@fontsource-variable` packages, copy
  them into `app/fonts`, and load them with `next/font/local` as DM Sans is
  loaded today. DM Sans is removed.

## The shell

```
┌──────────────┬───────────────────────────────────────────────┐
│ Plumage      │ Configure › Themes     [AI Setup][Load][Save] │
│              ├───────────────────────────────────────────────┤
│ Setup      ✓ │                                               │
│ Generate     │   Themes                                      │
│  1 Survey  ✓ │   What should the responses talk about?       │
│  2 Configure │   ┌───────────────────────────────────────┐   │
│    Context ✓ │   │  (the section's card)                 │   │
│   ▸Themes    │   └───────────────────────────────────────┘   │
│    Personas  │                                               │
│    Responses │                                               │
│    Optional ▾│                                               │
│  3 Personas  │                                               │
│  4 Generate  ├───────────────────────────────────────────────┤
│ Profiles     │ ← Back      Est. $0.42 · 250 responses        │
│ Logs         │                             Next: Personas →  │
│ ─────────    │                                               │
│ ● SS  ● AI   │                                               │
│ ⚙  ☾         │                                               │
└──────────────┴───────────────────────────────────────────────┘
```

- **Left pane** (fixed, about 264px, floating with a margin and rounded
  corners like the reference). Holds: wordmark; Setup; Generate with its
  steps and sub-screens; Profiles; Logs; and at the foot, connection status
  for SurveySparrow and the AI provider, preferences and the theme toggle.
  - Each step shows a number, a tick when its work is done, or a lock with a
    tooltip saying what unlocks it. Lock and done rules are the ones in
    today's `StepNav`.
  - Sub-screens of the current step are expanded; other steps are collapsed.
  - When a run is in progress the pane shows a compact progress row on the
    step that owns it (replaces the full-width running banner).
  - Below 1024px the pane becomes a drawer opened from a menu button in the
    top bar. The current screen name stays visible in the top bar.
- **Top bar** (in the content column): breadcrumb and, on Configure screens
  only, the profile actions in a fixed order: AI Setup, Load, Save, and a
  more menu. The loaded profile name and its Saved / Unsaved state sit beside
  the breadcrumb.
- **Content column:** one scroll container, max width about 880px for forms,
  wider for tables (persona table, response preview, logs).
- **Bottom action bar** (sticky at the foot of the content column): Back on
  the left, the one primary action on the right, and a middle slot for
  status (cost estimate on Configure, progress during runs). The many
  in-page "Continue" and "Back to…" buttons are removed in its favour.

## Screens

Screen ids, in order. `generate` screens need both connections; today's
"connect first" and "checking connections" states stay, restyled.

| Id | Pane label | Content | Primary action |
|---|---|---|---|
| route `/` | Setup | How it works (collapsed once connected), the two connection cards | Continue to Generate (when both pass) |
| `survey` | 1 Survey | Survey selector, question preview | Continue to Configure |
| `configure.context` | Context | Start choice when the draft is fresh (see below), then the context card | Next: Themes |
| `configure.themes` | Themes | Themes card | Next: Personas mix |
| `configure.personas` | Personas mix | Persona distribution card | Next: Responses |
| `configure.timing` | Responses | Count and timing card, full cost estimator beside it | Continue to personas; secondary: Optional settings |
| `configure.language` | Languages (optional) | Languages card | Next |
| `configure.countries` | Countries (optional) | Countries card | Next |
| `configure.variables` | Custom variables (optional) | See below | Next |
| `configure.metadata` | System metadata (optional) | Metadata card | Continue to personas |
| `personas` | 3 Personas | Today's pre / running / completed cards | Create personas, then Continue to Generate |
| `generate.run` | Generate | Pre-generation summary, running view, recovery card | Generate responses |
| `generate.preview` | Preview | Response preview, timeline, export | Push to SurveySparrow |
| `generate.push` | Push | Confirm, progress, result | Push / Done |
| route `/profiles` | Profiles | Restyled | |
| route `/logs` | Logs | Restyled | |

Rules:

- Essentials show a tick in the pane from `useConfigureProgress`. Nothing in
  Configure is blocked; Next always works, as today.
- Optional screens each have "Skip to personas" as the secondary action.
- The pane label for the persona distribution screen is "Personas mix" so it
  is not confused with step 3.
- `generate.preview` unlocks when a complete or accepted-partial response set
  exists. `generate.push` unlocks from preview, or directly when "skip
  preview" is on. When generation completes the app moves to preview (or
  push, with skip preview) by itself and announces it with a toast.
- Changing screen always resets the content scroll to the top and moves
  focus to the screen's heading.

### Configure start

On a fresh draft, the Context screen opens with two equal choices: "Draft it
with AI Setup" (opens the existing assistant) and "Fill it in myself" (shows
the form). After AI Setup applies, the person lands on Context with the pane
ticks updated and a toast naming what was filled. The separate "New here?"
banner is removed.

### Cost estimate

A one-line estimate (cost, responses, time) sits in the bottom bar on every
Configure screen and opens the full `CostEstimatorPanel` in a popover. The
full panel is shown inline on the Responses screen, where the number that
drives it is set.

### Custom variables

- The screen is a list first: a short explanation, suggestion chips, then the
  variables as rows (label, identifier, type, value summary, edit, delete).
- Add and edit open in a right-side sheet, not an inline form under the
  list. The sheet has its own Save and Cancel, so the form is always fully
  in view and nothing needs scrolling into place. `components/ui` has no
  sheet today; add the shadcn `sheet.tsx` (built on the Radix dialog already
  installed). The form is cut out of the 1,670-line
  `CustomVariablesSection.tsx` into its own component as part of this.
- The long "before pushing" notice becomes a one-line note with a "How this
  works" disclosure.
- The form's fields, validation and stored shape do not change.

### Generate, preview, push

The five hidden states of today's step 4 become three visible sub-screens.
Recovery (an interrupted run with partial results) appears on `generate.run`
with its existing choices. `inPushView`, local state today, is replaced by
`screen === "generate.push"`. With "skip preview" on, the app moves to
`generate.push` when generation completes and the push starts by itself, as
it does today; otherwise the Push screen's primary action opens the existing
confirm dialog. During a run the bottom bar shows progress and
Cancel. The debug panel stays, collapsed, at the foot of these screens.

## Behaviour changes under the shell

- **Screen state.** `wizard-store` gains `screen` (the ids above).
  `currentStep` is derived from it so existing readers keep working.
  `furthestStep` stays a stored value: the highest step number of any screen
  opened, raised whenever `screen` is set, including from the URL.
  `screen` is mirrored to `/generate?s=<id>` with `history.pushState`;
  `popstate` and first load read it back.
- **Refresh.** `survey-store` has no persistence today, so a reload loses the
  selected survey and every later screen locks. To meet goal 4,
  `selectedSurveyId`, `screen` and `furthestStep` are persisted to
  sessionStorage (like the draft, personas and responses already are), and
  questions are refetched on load. While stores rehydrate, connections
  re-validate, or questions refetch, the app shows the existing "checking"
  state and leaves the URL alone. Only after that settles does a locked id
  fall back to the furthest unlocked screen. If keys were not remembered,
  the existing "connect first" screen shows and the URL is kept, so
  reconnecting returns the person to where they were.
- **Lock tooltips.** Locks keep today's rules from `StepNav`, but each
  tooltip names the unlock: "Pick a survey first", "Open Configure first",
  "Create personas first", "Generate responses first".
- **Run ownership.** `useSynthesize`, `useGenerateResponses` and
  `usePushResponses` are called once in a provider mounted by the
  `(app)` layout, and screens read them from context. Today the first two
  abort when their step unmounts. With the provider in the layout, no in-app
  navigation (between Generate screens, or to Setup, Profiles, Logs and
  back) cancels a run, so no leave confirmation is needed. Only Cancel
  buttons and closing the tab stop a run. `useSleepResilience` is called in
  the same provider with `active` true while synthesis, generation or push
  is running (it skips synthesis today). Push now counts as a run for the
  pane progress row and the `beforeunload` guard, which today cover only
  synthesis and generation.
- **Scrolling.** The content column is the scroll container, and changing
  screen resets it to the top. The section-jump call sites
  (`SectionAnchorRail`, `ConfigureStep`, `CustomVariablesSection`, the
  step-change `window.scrollTo` in the Generate page) are deleted, because
  their targets are now their own screens or a sheet. Two stay as they are:
  the Setup "How it works" jump (`HowItWorks.tsx`) and the live log
  auto-scroll in `GenerationTheater.tsx`. No new scroll-to-field behaviour
  is added; form errors show at the top of the sheet or card as today.
- **Dialogs.** The native `confirm()` in `ProfileBar` (reset draft) becomes
  an in-app `AlertDialog`.

## Phases

Each phase ends with typecheck, lint, a browser pass in light and dark at
desktop and narrow widths, and a stop for the owner to test.

1. **Look and shell.** Tokens, fonts, button and card restyle, left pane,
   top bar, bottom bar, screen ids with URL sync and refresh persistence,
   run provider. In this phase the ids are `survey`, `configure`, `personas`
   and `generate`; Configure and Generate are each still one screen inside
   the new shell. Phases 2 and 3 split them, and the bare `configure` and
   `generate` ids then resolve to their first sub-screen.
2. **Configure.** Split into screens, start choice, profile actions in the
   top bar, cost estimate in the bar, Custom variables sheet.
3. **Generate.** Run / Preview / Push sub-screens, pane progress row.
4. **The rest.** Setup, Profiles, Logs restyle, dark palette pass, removal of
   dead components (`StepNav`, `SectionAnchorRail`, `NavLinks`, `AppHeader`,
   running banner), README screenshots if any.

## Left to the builder

- Exact dark palette values and the `--input` slate, measured for contrast.
- Motion: short, reduced-motion aware transitions between screens.
- How the existing section components shed their own `<section id>` wrappers
  and card headers so the screen heading is not duplicated.
- Whether Inter ships as one variable file or static weights.

## Phase 2 additions (owner request, 2026-12-17)

Asked for when phase 2 started:

- **Survey variables without AI Setup.** When a survey is picked, Plumage
  reads its variables from SurveySparrow (`/api/surveysparrow/variables`,
  the route AI Setup already used) into `survey-store.variables`. The Survey
  screen lists them. Configure > Custom variables lists them first, each
  with "Add and set values", which opens the form pre-filled with the
  survey's label, identifier (fixed, so it matches) and type. Variables
  SurveySparrow fills from the contact are shown as such and cannot be
  added. The pane shows how many are still waiting.
- **Every Configure screen explains itself.** Same four parts on each: a
  heading with one plain sentence on what the section is for, the section,
  a guide beside it (what Plumage read from the survey, tips, "Draft with
  AI Setup" where AI Setup covers it), and Back / Next in the bottom bar.
- **Pulled from the API where it helps:** question count and types, whether
  there is an NPS question, open-text count, variable count. "Start from
  the survey" on Context inserts an outline built from the question texts.
- **Builder calls:** new options in the variable form share 100% evenly
  until a weight is edited by hand; no new AI endpoints (per-screen AI
  goes through the existing AI Setup dialog).
