"use client";

import { WeightControl, WeightTotal } from "@/components/generate/configure/shared/WeightControl";
import { useEffect, useMemo, useRef, useState } from "react";
import { useGenerationStore } from "@/store/generation-store";
import type {
  CustomVariable,
  CustomVariableValues,
  PersonaFieldKey,
} from "@/lib/profiles/types";
import { PERSONA_FIELD_OPTIONS } from "@/lib/profiles/types";
import {
  getSectionOverride,
  getPurposeVariablePresets,
  type PurposeVariablePreset,
} from "@/lib/profiles/dataset-purposes";
import { PriorityBadge } from "@/components/generate/configure/shared/PriorityBadge";
import { PurposeWarnings } from "@/components/generate/configure/shared/PurposeWarnings";
import {
  rebalanceToTotal,
  removeKeyAndRedistribute,
  distributeEvenly,
  type WeightedItem,
} from "@/lib/utils/sum-to-total";
import { Card, CardContent } from "@/components/ui/card";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useSurveyStore } from "@/store/survey-store";
import { loadSurveyVariables } from "@/components/generate/shared/useSurveyLoaders";
import { useConfigureUi } from "./configure-ui-store";
import { PERSONA_BINDING_NAME_FALLBACKS } from "@/lib/surveysparrow/response-builder";
import type { SurveySparrowVariableSummary } from "@/lib/generation/setup-assistant-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  AlertCircle,
  Check,
  Edit2,
  RefreshCw,
  Sparkles,
  Info,
  Plus,
  Trash2,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------

// Preset chips reuse the shared PurposeVariablePreset shape so purpose-
// specific presets (from DATASET_PURPOSES) and the generic fallback
// presets below are the same type and flow through one openPreset path.
// Generic presets are all STRING (options only) — valid because the
// non-STRING fields on PurposeVariablePreset are optional.
type VariablePreset = PurposeVariablePreset;

const PRESETS: VariablePreset[] = [
  {
    label: "Products",
    apiIdentifier: "sys_products",
    description: "Weighted product list",
    options: [
      { text: "Product A", weight: 34 },
      { text: "Product B", weight: 33 },
      { text: "Product C", weight: 33 },
    ],
  },
  {
    label: "Stores",
    apiIdentifier: "sys_stores",
    description: "Store/location names",
    options: [
      { text: "Store 1", weight: 50 },
      { text: "Store 2", weight: 50 },
    ],
  },
  {
    label: "Customer Tier",
    apiIdentifier: "customer_tier",
    description: "Enterprise / Growth / Starter split",
    options: [
      { text: "Enterprise", weight: 40 },
      { text: "Growth", weight: 35 },
      { text: "Starter", weight: 25 },
    ],
  },
  {
    label: "Lifecycle Stage",
    apiIdentifier: "lifecycle_stage",
    description: "Customer lifecycle segment",
    options: [
      { text: "Active", weight: 50 },
      { text: "Onboarding", weight: 30 },
      { text: "At Risk", weight: 20 },
    ],
  },
  {
    label: "Region",
    apiIdentifier: "region",
    description: "Geographic region",
    options: [
      { text: "North America", weight: 40 },
      { text: "EMEA", weight: 35 },
      { text: "APAC", weight: 25 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Form state
// ---------------------------------------------------------------------------

interface StringOption {
  id: string;
  text: string;
  weight: number;
}

type VariableType = "STRING" | "NUMBER" | "DATE" | "PERSONA";

/** Surface labels + tooltips for each type — the order is also the render
 *  order in the segmented control. */
const TYPE_OPTIONS: Array<{ id: VariableType; tooltip: string }> = [
  { id: "STRING", tooltip: "Text values picked from a weighted list, or based on examples you give." },
  { id: "NUMBER", tooltip: "A number, either fixed or random within a range." },
  { id: "DATE", tooltip: "A date from the last N days, or between two dates you set." },
  {
    id: "PERSONA",
    tooltip:
      "Fills this variable from the persona, so each response gets that persona's own value (for example, first name or email).",
  },
];

interface VariableForm {
  label: string;
  apiIdentifier: string;
  apiIdentifierTouched: boolean;
  type: VariableType;
  // STRING
  stringMode: "options" | "examples";
  stringOptions: StringOption[];
  stringOptionDraft: string;
  stringExamples: string[];
  stringExampleDraft: string;
  stringAllowBlank: boolean;
  stringBlankWeight: string;
  // NUMBER
  numberMode: "range" | "static";
  numberMin: string;
  numberMax: string;
  numberStatic: string;
  numberAllowDecimals: boolean;
  numberDecimalPlaces: string;
  // DATE
  dateMode: "relative" | "range";
  dateRelativeDays: string;
  dateStart: string;
  dateEnd: string;
  // PERSONA — empty string when no field is selected yet.
  personaField: PersonaFieldKey | "";
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}
function daysAgoStr(n: number): string {
  return new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
}

const EMPTY_FORM: VariableForm = {
  label: "",
  apiIdentifier: "",
  apiIdentifierTouched: false,
  type: "STRING",
  stringMode: "options",
  stringOptions: [],
  stringOptionDraft: "",
  stringExamples: [],
  stringExampleDraft: "",
  stringAllowBlank: false,
  stringBlankWeight: "20",
  numberMode: "range",
  numberMin: "1",
  numberMax: "100",
  numberStatic: "0",
  numberAllowDecimals: false,
  numberDecimalPlaces: "2",
  dateMode: "relative",
  dateRelativeDays: "30",
  dateStart: daysAgoStr(30),
  dateEnd: todayStr(),
  personaField: "",
};

function deriveIdentifier(label: string): string {
  return label
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 35);
}

/** SurveySparrow's type names mapped onto the four Plumage supports. */
function surveyVariableType(v: SurveySparrowVariableSummary): VariableType {
  const t = (v.type ?? "").trim().toUpperCase();
  if (t === "NUMBER") return "NUMBER";
  if (t === "DATE") return "DATE";
  return "STRING";
}

function surveyVariableToForm(v: SurveySparrowVariableSummary): VariableForm {
  return {
    ...EMPTY_FORM,
    label: (v.label ?? "").trim() || humanizeIdentifier(v.name),
    // The identifier must match the survey's, so it is taken as it is
    // (lower-cased: SurveySparrow matches names without regard to case).
    apiIdentifier: v.name.toLowerCase(),
    apiIdentifierTouched: true,
    type: surveyVariableType(v),
  };
}

/**
 * Why a survey variable can't be filled by Plumage, or null if it can.
 * The identifier has to be sent exactly as the survey has it; a name the
 * form's rules would have to alter would create a second variable at push.
 */
function surveyVariableBlocked(v: SurveySparrowVariableSummary): string | null {
  if (v.personaBinding || PERSONA_BINDING_NAME_FALLBACKS.has(v.name.toLowerCase())) {
    return "Filled by SurveySparrow from the contact. Nothing to add.";
  }
  if (!/^[a-z0-9_]{1,35}$/.test(v.name.toLowerCase())) {
    return "Plumage can't fill this one: its name has spaces, symbols or is over 35 characters.";
  }
  return null;
}

function humanizeIdentifier(name: string): string {
  const words = name.replace(/[_\-]+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function presetToForm(preset: VariablePreset): VariableForm {
  const base: VariableForm = {
    ...EMPTY_FORM,
    label: preset.label,
    apiIdentifier: preset.apiIdentifier,
    apiIdentifierTouched: true,
    type: preset.type ?? "STRING",
  };

  switch (preset.type ?? "STRING") {
    case "NUMBER":
      return {
        ...base,
        numberMode: "range",
        numberMin: preset.number ? String(preset.number.min) : EMPTY_FORM.numberMin,
        numberMax: preset.number ? String(preset.number.max) : EMPTY_FORM.numberMax,
        numberAllowDecimals: preset.number?.allowDecimals ?? false,
        numberDecimalPlaces:
          preset.number?.decimalPlaces != null
            ? String(preset.number.decimalPlaces)
            : EMPTY_FORM.numberDecimalPlaces,
      };
    case "DATE":
      return {
        ...base,
        dateMode: "relative",
        dateRelativeDays: preset.date
          ? String(preset.date.relativeDays)
          : EMPTY_FORM.dateRelativeDays,
      };
    case "PERSONA": {
      // Narrow the preset's plain-string personaField to a known
      // PersonaFieldKey; fall back to "" if it isn't one (defensive —
      // our presets only use valid keys).
      const match = PERSONA_FIELD_OPTIONS.find((o) => o.key === preset.personaField);
      return { ...base, personaField: match ? match.key : "" };
    }
    case "STRING":
    default:
      return {
        ...base,
        type: "STRING",
        stringMode: "options",
        stringOptions: (preset.options ?? []).map((o) => ({
          id: crypto.randomUUID(),
          text: o.text,
          weight: o.weight,
        })),
        stringAllowBlank: preset.allowBlank ?? false,
        stringBlankWeight:
          preset.blankWeight != null
            ? String(preset.blankWeight)
            : EMPTY_FORM.stringBlankWeight,
      };
  }
}

function variableToForm(v: CustomVariable): VariableForm {
  const base: VariableForm = {
    ...EMPTY_FORM,
    label: v.label,
    apiIdentifier: v.apiIdentifier,
    apiIdentifierTouched: true,
    type: v.type,
  };
  if (v.values.kind === "string") {
    const c = v.values.config;
    return {
      ...base,
      stringMode: c.mode ?? "options",
      stringOptions: c.options.map((o) => ({
        id: crypto.randomUUID(),
        text: o.text,
        weight: o.weight,
      })),
      stringExamples: c.examples ?? [],
      stringAllowBlank: c.allowBlank === true,
      stringBlankWeight: String(c.blankWeight ?? 20),
    };
  }
  if (v.values.kind === "number") {
    const c = v.values.config;
    return {
      ...base,
      numberMode: c.mode,
      numberMin: String(c.min ?? 1),
      numberMax: String(c.max ?? 100),
      numberStatic: String(c.staticValue ?? 0),
      numberAllowDecimals: c.allowDecimals === true,
      numberDecimalPlaces: String(c.decimalPlaces ?? 2),
    };
  }
  if (v.values.kind === "date") {
    const c = v.values.config;
    return {
      ...base,
      dateMode: c.mode,
      dateRelativeDays: String(c.relativeDays ?? 30),
      dateStart: c.start ? new Date(c.start).toISOString().slice(0, 10) : daysAgoStr(30),
      dateEnd: c.end ? new Date(c.end).toISOString().slice(0, 10) : todayStr(),
    };
  }
  if (v.values.kind === "persona_field") {
    return {
      ...base,
      personaField: v.values.config.field,
    };
  }
  return base;
}

function formToValues(form: VariableForm): CustomVariableValues {
  if (form.type === "STRING") {
    return {
      kind: "string",
      config: {
        mode: form.stringMode,
        options: form.stringOptions.map((o) => ({ text: o.text, weight: o.weight })),
        examples: form.stringMode === "examples" ? [...form.stringExamples] : undefined,
        allowBlank: form.stringAllowBlank,
        blankWeight: form.stringAllowBlank
          ? Math.max(0, Math.min(100, parseInt(form.stringBlankWeight, 10) || 0))
          : undefined,
      },
    };
  }
  if (form.type === "NUMBER") {
    return {
      kind: "number",
      config: {
        mode: form.numberMode,
        min: form.numberMode === "range" ? parseFloat(form.numberMin) : undefined,
        max: form.numberMode === "range" ? parseFloat(form.numberMax) : undefined,
        staticValue:
          form.numberMode === "static" ? parseFloat(form.numberStatic) : undefined,
        allowDecimals: form.numberAllowDecimals,
        decimalPlaces: form.numberAllowDecimals
          ? Math.max(1, Math.min(4, parseInt(form.numberDecimalPlaces, 10) || 2))
          : undefined,
      },
    };
  }
  if (form.type === "PERSONA") {
    // Validation guarantees personaField is set; the fallback to "firstName"
    // keeps the type system happy if the form somehow saved without one.
    const field = (form.personaField || "firstName") as PersonaFieldKey;
    return { kind: "persona_field", config: { field } };
  }
  // DATE
  return {
    kind: "date",
    config: {
      mode: form.dateMode,
      relativeDays:
        form.dateMode === "relative" ? parseInt(form.dateRelativeDays, 10) : undefined,
      start:
        form.dateMode === "range" ? new Date(form.dateStart).getTime() : undefined,
      end:
        form.dateMode === "range" ? new Date(form.dateEnd).getTime() : undefined,
    },
  };
}

function validateForm(
  form: VariableForm,
  variables: CustomVariable[],
  editingId?: string | null,
): string[] {
  const errs: string[] = [];
  if (!form.label.trim()) errs.push("Label is required.");
  if (form.label.length > 64) errs.push("Label must be 64 characters or fewer.");
  if (!form.apiIdentifier) errs.push("API Identifier is required.");
  else if (!/^[a-z0-9_]{1,35}$/.test(form.apiIdentifier))
    errs.push("API Identifier must be 1 to 35 characters: lowercase letters, digits, or underscores.");
  else if (variables.some(
      (v) => v.apiIdentifier.toLowerCase() === form.apiIdentifier.toLowerCase() && v.id !== editingId,
    ))
    errs.push("API Identifier is already in use by another variable.");

  if (form.type === "STRING") {
    // Blank weight (if enabled) must be 0–100.
    let blankW = 0;
    if (form.stringAllowBlank) {
      blankW = parseInt(form.stringBlankWeight, 10);
      if (!Number.isFinite(blankW) || blankW < 0 || blankW > 100) {
        errs.push("The blank share must be a number between 0 and 100.");
      }
    }
    // At least one non-blank source is required unless blank is 100%.
    const need100Blank = form.stringAllowBlank && blankW === 100;
    if (form.stringMode === "options" && form.stringOptions.length === 0 && !need100Blank) {
      errs.push("Add at least one option, or leave it blank on 100% of responses.");
    }
    if (form.stringMode === "examples" && form.stringExamples.length === 0 && !need100Blank) {
      errs.push("Add at least one example, or leave it blank on 100% of responses.");
    }
  }
  if (form.type === "PERSONA" && !form.personaField)
    errs.push("Select a persona field.");
  if (form.type === "NUMBER" && form.numberMode === "range") {
    const mn = parseFloat(form.numberMin);
    const mx = parseFloat(form.numberMax);
    if (isNaN(mn) || isNaN(mx)) errs.push("Enter valid min and max values.");
    else if (mn >= mx) errs.push("Min must be less than max.");
  }
  if (form.type === "NUMBER" && form.numberMode === "static") {
    if (isNaN(parseFloat(form.numberStatic))) errs.push("Enter a valid static value.");
  }
  if (form.type === "NUMBER" && form.numberAllowDecimals) {
    const places = parseInt(form.numberDecimalPlaces, 10);
    if (!Number.isFinite(places) || places < 1 || places > 4) {
      errs.push("Decimal places must be between 1 and 4.");
    }
  }
  if (form.type === "DATE" && form.dateMode === "relative") {
    const days = parseInt(form.dateRelativeDays, 10);
    if (isNaN(days) || days < 1 || days > 365) errs.push("Days must be between 1 and 365.");
  }
  if (form.type === "DATE" && form.dateMode === "range") {
    if (!form.dateStart || !form.dateEnd) errs.push("Enter both start and end dates.");
    else if (new Date(form.dateStart) >= new Date(form.dateEnd))
      errs.push("Start date must be before end date.");
  }
  return errs;
}

function valueSummary(v: CustomVariable): string {
  if (v.values.kind === "string") {
    const c = v.values.config;
    const mode = c.mode ?? "options";
    const blankSuffix =
      c.allowBlank && (c.blankWeight ?? 0) > 0 ? ` · ${c.blankWeight}% blank` : "";
    if (mode === "examples") {
      const examples = c.examples ?? [];
      if (examples.length === 0) return `Examples: (none)${blankSuffix}`;
      if (examples.length <= 2) return `Examples: ${examples.join(", ")}${blankSuffix}`;
      return `Examples: ${examples.slice(0, 2).join(", ")}, +${examples.length - 2} more${blankSuffix}`;
    }
    const n = c.options.length;
    if (n === 0) return `No options${blankSuffix}`;
    if (n <= 3) return `${c.options.map((o) => o.text).join(", ")}${blankSuffix}`;
    return `${c.options
      .slice(0, 2)
      .map((o) => o.text)
      .join(", ")}, +${n - 2} more${blankSuffix}`;
  }
  if (v.values.kind === "number") {
    const c = v.values.config;
    const dec = c.allowDecimals ? ` · ${c.decimalPlaces ?? 2}-dp decimals` : "";
    if (c.mode === "static") return `Static: ${c.staticValue ?? 0}`;
    return `Range: ${c.min ?? "?"} to ${c.max ?? "?"}${dec}`;
  }
  if (v.values.kind === "date") {
    const c = v.values.config;
    if (c.mode === "relative") return `Last ${c.relativeDays ?? 30} days`;
    if (c.start && c.end)
      return `${new Date(c.start).toLocaleDateString()} to ${new Date(c.end).toLocaleDateString()}`;
  }
  // persona_field is rendered with monospace markup via PersonaFieldPreview
  // in the row, so the summary string is only a screen-reader fallback.
  if (v.values.kind === "persona_field") {
    return `persona.${v.values.config.field}`;
  }
  return "";
}

/** Inline preview shown for persona_field variables — uses muted monospace
 *  to match an arrow-from-persona-field style and includes a user icon. */
function PersonaFieldPreview({ field }: { field: PersonaFieldKey }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <User className="h-3 w-3" />
      <span>→</span>
      <span className="font-mono">persona.{field}</span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function CustomVariablesSection() {
  const variables = useGenerationStore((s) => s.draft.customVariables);
  const setDraft = useGenerationStore((s) => s.setDraft);
  const datasetPurpose = useGenerationStore((s) => s.draft.datasetPurpose);

  // Dataset Purpose can reframe title/description ("Demographics &
  // segments", "Hierarchy variables", "Ticket & support variables", …)
  // and flag a priority. GUIDANCE ONLY — variable creation, editing,
  // and push behavior are untouched.
  const sectionOverride = getSectionOverride(datasetPurpose, "variables");
  const sectionTitle = sectionOverride?.label ?? "Custom variables";

  // Preset chips are purpose-aware: purpose-specific presets show first,
  // then the generic presets that the purpose set didn't already cover
  // (deduped by apiIdentifier). With no purpose this is just the generic
  // PRESETS list, exactly as before. Clicking a chip still only opens the
  // editor pre-filled — nothing is auto-added.
  const presetChips = useMemo(() => {
    const purposePresets = getPurposeVariablePresets(datasetPurpose);
    if (purposePresets.length === 0) return PRESETS;
    const seen = new Set(purposePresets.map((p) => p.apiIdentifier));
    return [...purposePresets, ...PRESETS.filter((p) => !seen.has(p.apiIdentifier))];
  }, [datasetPurpose]);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<VariableForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<string[]>([]);
  // Where the open form came from, for the sheet's one-line explanation.
  const [formSource, setFormSource] = useState<"new" | "survey">("new");
  const surveyVariableList = useSurveyStore((s) => s.variables.data);
  // Set when the sheet was asked to close with unsaved changes in it.
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  // The form as it was when the sheet opened, to tell whether anything has
  // been typed since; and whether an option weight was set by hand.
  const openedForm = useRef("");
  const weightsTouched = useRef(false);
  useEffect(() => {
    if (!formOpen) return;
    openedForm.current = JSON.stringify(form);
    weightsTouched.current = false;
    setConfirmDiscard(false);
    // Snapshot once per opening, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formOpen]);

  /** Open the form pre-filled from a variable that exists on the survey. */
  function openSurveyVariable(v: SurveySparrowVariableSummary) {
    setForm(surveyVariableToForm(v));
    setFormSource("survey");
    setEditingId(null);
    setErrors([]);
    setFormOpen(true);
  }

  function openAdd() {
    setFormSource("new");
    setForm(EMPTY_FORM);
    setEditingId(null);
    setErrors([]);
    setFormOpen(true);
  }

  function openPreset(preset: VariablePreset) {
    if (
      variables.some((v) => v.apiIdentifier.toLowerCase() === preset.apiIdentifier.toLowerCase())
    ) {
      toast.warning(`"${preset.label}" already added`, {
        description: `Edit the existing "${preset.apiIdentifier}" variable below.`,
      });
      return;
    }
    setFormSource("new");
    setForm(presetToForm(preset));
    setEditingId(null);
    setErrors([]);
    setFormOpen(true);
  }

  function openEdit(variable: CustomVariable) {
    // A variable that exists on the survey keeps its identifier fixed here
    // too: change it and the values would land on a different variable.
    const onSurvey = (surveyVariableList ?? []).some(
      (v) => v.name.toLowerCase() === variable.apiIdentifier.toLowerCase(),
    );
    setFormSource(onSurvey ? "survey" : "new");
    setForm(variableToForm(variable));
    setEditingId(variable.id);
    setErrors([]);
    setFormOpen(true);
  }

  // editingId is left as it is, so the title doesn't change to "New
  // variable" while the sheet slides shut. Every way of opening sets it.
  function closeForm() {
    setFormOpen(false);
    setErrors([]);
    setConfirmDiscard(false);
  }

  /** Escape, the close button or a click outside: don't throw away typing. */
  function requestClose() {
    if (JSON.stringify(form) === openedForm.current) {
      closeForm();
      return;
    }
    // Asked inside the sheet: a toast can't be clicked while a sheet is open.
    setConfirmDiscard(true);
  }

  function handleSave() {
    const errs = validateForm(form, variables, editingId);
    if (errs.length > 0) {
      setErrors(errs);
      return;
    }
    const variable: CustomVariable = {
      id: editingId ?? crypto.randomUUID(),
      label: form.label.trim(),
      apiIdentifier: form.apiIdentifier,
      type: form.type,
      values: formToValues(form),
    };
    setDraft((draft) => {
      if (editingId) {
        draft.customVariables = draft.customVariables.map((v) =>
          v.id === editingId ? variable : v,
        );
      } else {
        draft.customVariables = [...draft.customVariables, variable];
      }
    });
    toast.success(editingId ? "Variable updated" : "Variable added");
    closeForm();
  }

  // Variables the selected survey doesn't have. Only known once the
  // survey's own list has loaded; until then nothing is marked.
  // A cut-short list can't say what is missing, so it marks nothing either.
  const surveyVariablesLoaded = useSurveyStore(
    (s) => s.variables.status === "ok" && !s.variables.truncated,
  );
  const notOnSurvey = useMemo(() => {
    if (!surveyVariablesLoaded) return new Set<string>();
    const names = new Set((surveyVariableList ?? []).map((v) => v.name.toLowerCase()));
    return new Set(
      variables.filter((v) => !names.has(v.apiIdentifier.toLowerCase())).map((v) => v.id),
    );
  }, [surveyVariablesLoaded, surveyVariableList, variables]);

  /** Remove several at once, with an Undo that puts the list back. */
  function removeMany(ids: Set<string>, message: string) {
    // Only what was removed, with where it sat: Undo must not roll back
    // anything added or edited in the meantime.
    const removed = variables
      .map((v, index) => ({ v, index }))
      .filter(({ v }) => ids.has(v.id));
    setDraft((draft) => {
      draft.customVariables = draft.customVariables.filter((v) => !ids.has(v.id));
    });
    toast.success(message, {
      action: {
        label: "Undo",
        onClick: () =>
          setDraft((draft) => {
            for (const { v, index } of removed) {
              const taken = draft.customVariables.some(
                (x) =>
                  x.id === v.id ||
                  x.apiIdentifier.toLowerCase() === v.apiIdentifier.toLowerCase(),
              );
              if (taken) continue;
              draft.customVariables.splice(
                Math.min(index, draft.customVariables.length),
                0,
                structuredClone(v),
              );
            }
          }),
      },
    });
  }

  function handleDelete(id: string) {
    setDraft((draft) => {
      draft.customVariables = draft.customVariables.filter((v) => v.id !== id);
    });
    if (editingId === id) closeForm();
  }

  function setF<K extends keyof VariableForm>(key: K, value: VariableForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors.length > 0) setErrors([]);
  }

  function handleLabelChange(label: string) {
    setForm((prev) => ({
      ...prev,
      label,
      apiIdentifier: prev.apiIdentifierTouched
        ? prev.apiIdentifier
        : deriveIdentifier(label),
    }));
    if (errors.length > 0) setErrors([]);
  }

  function handleTypeChange(type: VariableType) {
    setForm((prev) => ({ ...prev, type }));
    if (errors.length > 0) setErrors([]);
  }

  // STRING option helpers
  function addStringOption() {
    const text = form.stringOptionDraft.trim();
    if (!text) return;
    if (form.stringOptions.some((o) => o.text.toLowerCase() === text.toLowerCase())) {
      toast.warning("Duplicate option", { description: `"${text}" is already in the list.` });
      return;
    }
    const newOption: StringOption = { id: crypto.randomUUID(), text, weight: 0 };
    setForm((prev) => {
      const options = [...prev.stringOptions, newOption];
      // Share 100% evenly while the weights are still an even split (or
      // empty), so a new list is valid without a trip to Auto-balance.
      // Once someone has set a weight by hand, leave their numbers alone.
      const even = distributeEvenly(
        prev.stringOptions.map((o) => ({ key: o.id, value: o.weight })),
        new Set(),
        100,
      );
      const untouched =
        !weightsTouched.current &&
        (prev.stringOptions.every((o) => o.weight === 0) ||
          even.every((e) => prev.stringOptions.find((o) => o.id === e.key)?.weight === e.value));
      if (!untouched) return { ...prev, stringOptions: options, stringOptionDraft: "" };
      const spread = distributeEvenly(
        options.map((o) => ({ key: o.id, value: o.weight })),
        new Set(),
        100,
      );
      const byKey = new Map(spread.map((i) => [i.key, i.value]));
      return {
        ...prev,
        stringOptions: options.map((o) => ({ ...o, weight: byKey.get(o.id) ?? o.weight })),
        stringOptionDraft: "",
      };
    });
  }

  function removeStringOption(id: string) {
    const items: WeightedItem[] = form.stringOptions.map((o) => ({
      key: o.id,
      value: o.weight,
    }));
    const next = removeKeyAndRedistribute(items, id, new Set(), undefined, 100);
    const byKey = new Map(next.map((i) => [i.key, i.value]));
    setForm((prev) => ({
      ...prev,
      stringOptions: prev.stringOptions
        .filter((o) => o.id !== id)
        .map((o) => ({ ...o, weight: byKey.get(o.id) ?? o.weight })),
    }));
  }

  function changeStringOptionWeight(id: string, raw: string) {
    const val = parseInt(raw, 10);
    if (!Number.isFinite(val)) return;
    const clamped = Math.max(0, Math.min(100, val));
    weightsTouched.current = true;
    const items: WeightedItem[] = form.stringOptions.map((o) => ({
      key: o.id,
      value: o.weight,
    }));
    const next = rebalanceToTotal(items, id, clamped, new Set(), 100);
    const byKey = new Map(next.map((i) => [i.key, i.value]));
    setForm((prev) => ({
      ...prev,
      stringOptions: prev.stringOptions.map((o) => ({
        ...o,
        weight: byKey.get(o.id) ?? o.weight,
      })),
    }));
  }

  // STRING example helpers (mode === "examples"). Examples don't carry
  // weights — the generator flat-weights them and applies pattern-based
  // variation per response. Dedupe is case-insensitive to match how the
  // option editor handles dupes.
  function addStringExample() {
    const text = form.stringExampleDraft.trim();
    if (!text) return;
    if (form.stringExamples.some((e) => e.toLowerCase() === text.toLowerCase())) {
      toast.warning("Duplicate example", { description: `"${text}" is already in the list.` });
      return;
    }
    setForm((prev) => ({
      ...prev,
      stringExamples: [...prev.stringExamples, text],
      stringExampleDraft: "",
    }));
  }

  function removeStringExample(index: number) {
    setForm((prev) => ({
      ...prev,
      stringExamples: prev.stringExamples.filter((_, i) => i !== index),
    }));
  }

  function autoBalanceStringOptions() {
    const items: WeightedItem[] = form.stringOptions.map((o) => ({
      key: o.id,
      value: o.weight,
    }));
    const next = distributeEvenly(items, new Set(), 100);
    const byKey = new Map(next.map((i) => [i.key, i.value]));
    setForm((prev) => ({
      ...prev,
      stringOptions: prev.stringOptions.map((o) => ({
        ...o,
        weight: byKey.get(o.id) ?? o.weight,
      })),
    }));
  }

  const optionSum = form.stringOptions.reduce((s, o) => s + o.weight, 0);
  const optionSumOk = optionSum === 100 || form.stringOptions.length === 0;
  const alreadyAddedIds = new Set(variables.map((v) => v.apiIdentifier.toLowerCase()));

  return (
    <section id="variables" className="space-y-5">
      {sectionOverride ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <PriorityBadge priority={sectionOverride.priority} className="font-normal" />
          <span>
            <span className="font-medium text-foreground">{sectionTitle}.</span>{" "}
            {sectionOverride.description}
          </span>
        </div>
      ) : null}
      <PurposeWarnings section="variables" />

      {/* 1. What the survey already has, pulled from SurveySparrow. */}
      <SurveyVariablesCard
        addedIds={alreadyAddedIds}
        onAdd={openSurveyVariable}
      />

      {/* 2. The variables Plumage will fill in. */}
      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-0.5">
              <h2 className="font-sans text-base font-semibold tracking-normal">
                Your variables{" "}
                <span className="font-normal text-muted-foreground">({variables.length})</span>
              </h2>
              <p className="text-sm text-muted-foreground">
                Plumage fills each of these in on every generated response.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {variables.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground"
                  onClick={() =>
                    removeMany(
                      new Set(variables.map((v) => v.id)),
                      `Removed all ${variables.length} variables`,
                    )
                  }
                >
                  <Trash2 />
                  Clear all
                </Button>
              )}
              <Button type="button" variant="outline" onClick={openAdd}>
                <Plus />
                Add variable
              </Button>
            </div>
          </div>

          {notOnSurvey.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-sm">
              <span>
                {notOnSurvey.size === variables.length
                  ? notOnSurvey.size === 1
                    ? "This variable isn’t on the selected survey."
                    : `None of these ${variables.length} variables are on the selected survey.`
                  : `${notOnSurvey.size} of ${variables.length} variables aren’t on the selected survey.`}{" "}
                <span className="text-muted-foreground">
                  Keep the ones you want: Plumage creates them when you push.
                </span>
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  removeMany(
                    notOnSurvey,
                    `Removed ${notOnSurvey.size} ${notOnSurvey.size === 1 ? "variable" : "variables"} not on this survey`,
                  )
                }
              >
                <Trash2 />
                Remove {notOnSurvey.size === 1 ? "it" : `these ${notOnSurvey.size}`}
              </Button>
            </div>
          )}

          {variables.length > 0 && notOnSurvey.size === 0 && (
            <details className="group rounded-md bg-background px-3 py-2 text-sm">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Info className="h-4 w-4 shrink-0" />
                <span>Missing variables are created in SurveySparrow when you push.</span>
                <span className="ml-auto text-xs font-medium text-primary group-open:hidden">
                  How this works
                </span>
              </summary>
              <p className="mt-2 pl-6 text-sm text-muted-foreground">
                Before pushing responses, Plumage checks that each variable
                exists in your SurveySparrow workspace. Existing variables are
                reused. Missing ones are created for you. Only the variable
                itself (name and type) is created in SurveySparrow. The values
                you set here stay in Plumage and are used to fill in each
                response.
              </p>
            </details>
          )}

          {/* Variable list */}
          {variables.length === 0 ? (
            <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              No variables yet. Without them, reports and dashboards have nothing to
              filter or segment by. Add one from the survey above, pick a common one
              below, or create your own.
            </p>
          ) : (
            <ul className="space-y-2">
              {variables.map((v) => (
                <li
                  key={v.id}
                  className={cn(
                    "flex items-start justify-between gap-3 rounded-md border bg-background p-3",
                    formOpen && editingId === v.id && "border-primary/50 bg-primary/5",
                  )}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{v.label}</span>
                      <Badge
                        variant="outline"
                        className="font-mono text-xs"
                      >
                        {v.apiIdentifier}
                      </Badge>
                      <TypeBadge type={v.type} />
                      {notOnSurvey.has(v.id) && (
                        <Badge
                          variant="outline"
                          className="border-warning/50 text-xs text-warning"
                          title="Plumage creates it in SurveySparrow when you push."
                        >
                          Not on this survey
                        </Badge>
                      )}
                    </div>
                    {v.values.kind === "persona_field" ? (
                      <PersonaFieldPreview field={v.values.config.field} />
                    ) : (
                      <p className="text-xs text-muted-foreground">{valueSummary(v)}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground"
                          onClick={() => openEdit(v)}
                          aria-label={`Edit ${v.label}`}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Edit</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => handleDelete(v.id)}
                          aria-label={`Delete ${v.label}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Delete</TooltipContent>
                    </Tooltip>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* Ready-made suggestions: one click opens the form pre-filled. */}
          <div className="space-y-2 border-t pt-4">
            <p className="text-sm font-medium">Common variables</p>
            <p className="text-sm text-muted-foreground">
              Pick one to start from a ready-made setup. You can change everything before adding it.
            </p>
            <div className="flex flex-wrap gap-2">
              {presetChips.map((p) => {
                const added = alreadyAddedIds.has(p.apiIdentifier);
                return (
                  <Tooltip key={p.apiIdentifier}>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => openPreset(p)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1.5 text-sm font-medium transition-colors",
                          added
                            ? "cursor-default border-transparent bg-muted text-muted-foreground"
                            : "hover:border-primary hover:text-primary",
                        )}
                        disabled={added}
                      >
                        {!added && <Plus className="h-3.5 w-3.5" />}
                        {p.label}
                        {added && <span className="font-normal">· added</span>}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      {added
                        ? `${p.apiIdentifier} is already in your list`
                        : `Add ${p.description} (${p.apiIdentifier})`}
                    </TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Add / edit form, in a side sheet: always fully in view, with its
          own Save and Cancel, so nothing has to scroll into place. */}
      <Sheet open={formOpen} onOpenChange={(o) => !o && requestClose()}>
        <SheetContent
          tabIndex={-1}
          onOpenAutoFocus={(e) => {
            // A new variable starts in the Label field. A pre-filled one
            // focuses the sheet itself, so nothing is selected by surprise.
            if (form.label) {
              e.preventDefault();
              (e.currentTarget as HTMLElement).focus();
            }
          }}
        >
          <SheetHeader>
            <SheetTitle>
              {editingId
                ? `Edit ${form.label || "variable"}`
                : formSource === "survey"
                  ? `Add ${form.label}`
                  : "New variable"}
            </SheetTitle>
            <SheetDescription>
              {formSource === "survey"
                ? "This variable already exists on the survey. Say what values Plumage should fill in."
                : "Name it, pick a type, then say what values Plumage should fill in."}
            </SheetDescription>
          </SheetHeader>
          <SheetBody>
            <div>
              {/* Label + API Identifier */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium" htmlFor="var-label">
                    Label <span className="text-destructive">*</span>
                  </label>
                  <Input
                    id="var-label"
                    value={form.label}
                    onChange={(e) => handleLabelChange(e.target.value)}
                    maxLength={64}
                    placeholder="e.g. Products"
                    className="text-sm"
                  />
                  <p className="text-right text-xs text-muted-foreground">
                    {form.label.length}/64
                  </p>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium" htmlFor="var-id">
                    API Identifier <span className="text-destructive">*</span>
                  </label>
                  <Input
                    id="var-id"
                    value={form.apiIdentifier}
                    onChange={(e) => {
                      const val = e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9_]/g, "")
                        .slice(0, 35);
                      setForm((prev) => ({
                        ...prev,
                        apiIdentifier: val,
                        apiIdentifierTouched: true,
                      }));
                      if (errors.length > 0) setErrors([]);
                    }}
                    placeholder="e.g. sys_products"
                    // Taken from the survey: it has to match, so it is fixed.
                    readOnly={formSource === "survey"}
                    aria-describedby="var-id-help"
                    className={cn("font-mono text-sm", formSource === "survey" && "bg-muted")}
                  />
                  <p id="var-id-help" className="text-right text-xs text-muted-foreground">
                    {formSource === "survey"
                      ? "Matches the survey, so it can't be changed"
                      : `${form.apiIdentifier.length}/35`}
                  </p>
                </div>
              </div>

              {/* Type selector */}
              <div className="mt-3 space-y-1">
                <p className="text-xs font-medium">Type</p>
                <div className="flex flex-wrap gap-1.5">
                  {TYPE_OPTIONS.map((opt) => (
                    <Tooltip key={opt.id}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => handleTypeChange(opt.id)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
                            form.type === opt.id
                              ? "border-primary bg-primary text-primary-foreground"
                              : "hover:border-primary/50 hover:bg-primary/10",
                          )}
                        >
                          {opt.id === "PERSONA" && <User className="h-3 w-3" />}
                          {opt.id}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-xs">
                        {opt.tooltip}
                      </TooltipContent>
                    </Tooltip>
                  ))}
                </div>
              </div>

              {/* Type-specific controls */}
              <div className="mt-3">
                {form.type === "STRING" && (
                  <StringConfig
                    mode={form.stringMode}
                    onModeChange={(v) => setF("stringMode", v)}
                    options={form.stringOptions}
                    optionDraft={form.stringOptionDraft}
                    optionSum={optionSum}
                    optionSumOk={optionSumOk}
                    onOptionDraftChange={(v) => setF("stringOptionDraft", v)}
                    onAddOption={addStringOption}
                    onRemoveOption={removeStringOption}
                    onOptionWeightChange={changeStringOptionWeight}
                    onAutoBalance={autoBalanceStringOptions}
                    examples={form.stringExamples}
                    exampleDraft={form.stringExampleDraft}
                    onExampleDraftChange={(v) => setF("stringExampleDraft", v)}
                    onAddExample={addStringExample}
                    onRemoveExample={removeStringExample}
                    allowBlank={form.stringAllowBlank}
                    onAllowBlankChange={(v) => setF("stringAllowBlank", v)}
                    blankWeight={form.stringBlankWeight}
                    onBlankWeightChange={(v) => setF("stringBlankWeight", v)}
                  />
                )}
                {form.type === "NUMBER" && (
                  <NumberConfig
                    mode={form.numberMode}
                    min={form.numberMin}
                    max={form.numberMax}
                    staticVal={form.numberStatic}
                    allowDecimals={form.numberAllowDecimals}
                    decimalPlaces={form.numberDecimalPlaces}
                    onModeChange={(v) => setF("numberMode", v)}
                    onMinChange={(v) => setF("numberMin", v)}
                    onMaxChange={(v) => setF("numberMax", v)}
                    onStaticChange={(v) => setF("numberStatic", v)}
                    onAllowDecimalsChange={(v) => setF("numberAllowDecimals", v)}
                    onDecimalPlacesChange={(v) => setF("numberDecimalPlaces", v)}
                  />
                )}
                {form.type === "DATE" && (
                  <DateConfig
                    mode={form.dateMode}
                    relativeDays={form.dateRelativeDays}
                    start={form.dateStart}
                    end={form.dateEnd}
                    onModeChange={(v) => setF("dateMode", v)}
                    onRelativeDaysChange={(v) => setF("dateRelativeDays", v)}
                    onStartChange={(v) => setF("dateStart", v)}
                    onEndChange={(v) => setF("dateEnd", v)}
                  />
                )}
                {form.type === "PERSONA" && (
                  <PersonaFieldPicker
                    value={form.personaField}
                    onChange={(field) => setF("personaField", field)}
                  />
                )}
              </div>

              {/* Validation errors */}
              {errors.length > 0 && (
                <div className="mt-3 flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <ul className="list-inside list-disc space-y-0.5">
                    {errors.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </SheetBody>
          <SheetFooter>
            {confirmDiscard ? (
              <>
                <p role="alert" className="mr-auto text-sm font-medium text-warning">
                  This variable isn&apos;t saved yet.
                </p>
                <Button type="button" variant="ghost" onClick={closeForm}>
                  Discard
                </Button>
                <Button type="button" variant="outline" onClick={() => setConfirmDiscard(false)}>
                  Keep editing
                </Button>
              </>
            ) : (
              <Button type="button" variant="ghost" onClick={closeForm}>
                Cancel
              </Button>
            )}
            <Button type="button" onClick={handleSave}>
              {editingId ? "Save changes" : "Add variable"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function TypeBadge({ type }: { type: VariableType }) {
  const colors: Record<VariableType, string> = {
    STRING: "bg-muted text-muted-foreground border-border",
    NUMBER: "bg-muted text-muted-foreground border-border",
    DATE: "bg-muted text-muted-foreground border-border",
    PERSONA: "bg-accent text-accent-foreground border-primary/30",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium uppercase tracking-wider",
        colors[type],
      )}
    >
      {type}
    </span>
  );
}

// ---------------------------------------------------------------------------
// STRING config wrapper — mode selector + (options | examples) editor +
// allow-blank toggle. Backward compatible: mode defaults to "options" so
// existing variables open with the same UI they had before.
// ---------------------------------------------------------------------------

interface StringConfigProps {
  mode: "options" | "examples";
  onModeChange: (v: "options" | "examples") => void;
  // Options-mode props (mirror of StringOptionsEditor's contract)
  options: StringOption[];
  optionDraft: string;
  optionSum: number;
  optionSumOk: boolean;
  onOptionDraftChange: (v: string) => void;
  onAddOption: () => void;
  onRemoveOption: (id: string) => void;
  onOptionWeightChange: (id: string, raw: string) => void;
  onAutoBalance: () => void;
  // Examples-mode props
  examples: string[];
  exampleDraft: string;
  onExampleDraftChange: (v: string) => void;
  onAddExample: () => void;
  onRemoveExample: (index: number) => void;
  // Blank toggle
  allowBlank: boolean;
  onAllowBlankChange: (v: boolean) => void;
  blankWeight: string;
  onBlankWeightChange: (v: string) => void;
}

function StringConfig({
  mode,
  onModeChange,
  options,
  optionDraft,
  optionSum,
  optionSumOk,
  onOptionDraftChange,
  onAddOption,
  onRemoveOption,
  onOptionWeightChange,
  onAutoBalance,
  examples,
  exampleDraft,
  onExampleDraftChange,
  onAddExample,
  onRemoveExample,
  allowBlank,
  onAllowBlankChange,
  blankWeight,
  onBlankWeightChange,
}: StringConfigProps) {
  return (
    <div className="space-y-3">
      {/* Mode selector */}
      <div className="space-y-1">
        <p className="text-xs font-medium">Value source</p>
        <div className="flex gap-1.5">
          {(
            [
              { id: "options", label: "Fixed options" },
              { id: "examples", label: "Generate from examples" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onModeChange(m.id)}
              className={cn(
                "rounded-md border px-3 py-1 text-xs font-medium transition-colors",
                mode === m.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "hover:border-primary/50 hover:bg-primary/10",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Use Fixed options when you know the exact values. Use Generate from
          examples for things like ticket IDs, where each response needs a
          slightly different value.
        </p>
      </div>

      {/* Options-mode editor */}
      {mode === "options" && (
        <StringOptionsEditor
          options={options}
          draft={optionDraft}
          optionSum={optionSum}
          optionSumOk={optionSumOk}
          onDraftChange={onOptionDraftChange}
          onAdd={onAddOption}
          onRemove={onRemoveOption}
          onWeightChange={onOptionWeightChange}
          onAutoBalance={onAutoBalance}
        />
      )}

      {/* Examples-mode editor */}
      {mode === "examples" && (
        <StringExamplesEditor
          examples={examples}
          draft={exampleDraft}
          onDraftChange={onExampleDraftChange}
          onAdd={onAddExample}
          onRemove={onRemoveExample}
        />
      )}

      {/* Allow-blank toggle */}
      <div className="space-y-1.5 rounded-md border bg-muted/20 p-2.5">
        <label className="flex items-center gap-2 text-xs font-medium">
          <input
            type="checkbox"
            checked={allowBlank}
            onChange={(e) => onAllowBlankChange(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-input"
          />
          Allow blank value
        </label>
        <p className="text-xs text-muted-foreground">
          Turn this on if some responses shouldn&apos;t have a value for this
          variable. Blank values are sent to SurveySparrow as empty text.
        </p>
        {allowBlank && (
          <div className="flex items-center gap-2 pt-1">
            <span className="text-xs text-muted-foreground">Leave blank on</span>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={blankWeight}
              onChange={(e) => onBlankWeightChange(e.target.value)}
              className="h-7 w-16 px-2 text-right tabular-nums text-xs"
            />
            <span className="text-xs text-muted-foreground">% of responses</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// STRING examples editor — flat list of example strings. Plumage emits
// similar values per response (digit runs in the example get randomized;
// free-form text passes through). No per-entry weights; the generator
// flat-weights examples.
// ---------------------------------------------------------------------------

interface StringExamplesEditorProps {
  examples: string[];
  draft: string;
  onDraftChange: (v: string) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
}

function StringExamplesEditor({
  examples,
  draft,
  onDraftChange,
  onAdd,
  onRemove,
}: StringExamplesEditorProps) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium">Examples</p>
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onAdd();
            }
          }}
          placeholder="e.g. TCK-102938 or Certified Dealer"
          className="h-8 text-sm"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onAdd}
          disabled={!draft.trim()}
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </Button>
      </div>
      {examples.length > 0 && (
        <div className="space-y-1.5 rounded-md border bg-muted/20 p-2.5">
          {examples.map((ex, i) => (
            <div key={`${ex}-${i}`} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-mono text-xs">{ex}</span>
              <button
                type="button"
                onClick={() => onRemove(i)}
                className="rounded p-0.5 text-muted-foreground hover:text-destructive"
                aria-label={`Remove example ${ex}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <p className="pt-1 text-xs text-muted-foreground">
            Digits in an example change on each response (for example, <code className="font-mono">TCK-102938</code> →{" "}
            <code className="font-mono">TCK-184502</code>). Other text is used exactly as written, so add more examples for variety.
          </p>
        </div>
      )}
      {examples.length === 0 && (
        <p className="text-xs text-muted-foreground">
          No examples yet. Add at least one.
        </p>
      )}
    </div>
  );
}

interface StringOptionsEditorProps {
  options: StringOption[];
  draft: string;
  optionSum: number;
  optionSumOk: boolean;
  onDraftChange: (v: string) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onWeightChange: (id: string, raw: string) => void;
  onAutoBalance: () => void;
}

function StringOptionsEditor({
  options,
  draft,
  optionSum,
  optionSumOk,
  onDraftChange,
  onAdd,
  onRemove,
  onWeightChange,
  onAutoBalance,
}: StringOptionsEditorProps) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium">Options</p>

      {/* Add option input */}
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onAdd();
            }
          }}
          placeholder="Option text…"
          className="h-8 text-sm"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onAdd}
          disabled={!draft.trim()}
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </Button>
      </div>

      {/* Option rows */}
      {options.length > 0 && (
        <div className="space-y-1.5 rounded-md border bg-muted/20 p-2.5">
          {options.map((o) => (
            <div key={o.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm">{o.text}</span>
              <div className="flex shrink-0 items-center gap-1">
                <WeightControl
                  className="w-48"
                  value={o.weight}
                  onChange={(v) => onWeightChange(o.id, String(v))}
                  label={o.text}
                  unit="%"
                  compact
                />
                <button
                  type="button"
                  onClick={() => onRemove(o.id)}
                  className="ml-0.5 rounded p-0.5 text-muted-foreground hover:text-destructive"
                  aria-label={`Remove ${o.text}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}

          <WeightTotal
            className="pt-1"
            sum={optionSum}
            onBalance={onAutoBalance}
            balanceDisabled={options.length === 0}
          />
        </div>
      )}

      {options.length === 0 && (
        <p className="text-xs text-muted-foreground">
          No options yet. Add at least one.
        </p>
      )}
    </div>
  );
}

interface NumberConfigProps {
  mode: "range" | "static";
  min: string;
  max: string;
  staticVal: string;
  allowDecimals: boolean;
  decimalPlaces: string;
  onModeChange: (v: "range" | "static") => void;
  onMinChange: (v: string) => void;
  onMaxChange: (v: string) => void;
  onStaticChange: (v: string) => void;
  onAllowDecimalsChange: (v: boolean) => void;
  onDecimalPlacesChange: (v: string) => void;
}

function NumberConfig({
  mode,
  min,
  max,
  staticVal,
  allowDecimals,
  decimalPlaces,
  onModeChange,
  onMinChange,
  onMaxChange,
  onStaticChange,
  onAllowDecimalsChange,
  onDecimalPlacesChange,
}: NumberConfigProps) {
  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">
        {(["range", "static"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onModeChange(m)}
            className={cn(
              "rounded-md border px-3 py-1 text-xs font-medium capitalize transition-colors",
              mode === m
                ? "border-primary bg-primary text-primary-foreground"
                : "hover:border-primary/50 hover:bg-primary/10",
            )}
          >
            {m}
          </button>
        ))}
      </div>
      {mode === "range" && (
        <div className="flex items-center gap-2">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Min</label>
            <Input
              type="number"
              value={min}
              onChange={(e) => onMinChange(e.target.value)}
              className="h-8 w-24 text-sm"
            />
          </div>
          <span className="mt-5 text-xs text-muted-foreground">to</span>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Max</label>
            <Input
              type="number"
              value={max}
              onChange={(e) => onMaxChange(e.target.value)}
              className="h-8 w-24 text-sm"
            />
          </div>
        </div>
      )}
      {mode === "static" && (
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Value</label>
          <Input
            type="number"
            value={staticVal}
            onChange={(e) => onStaticChange(e.target.value)}
            className="h-8 w-32 text-sm"
          />
        </div>
      )}
      {/* Allow decimals — applies to range mode. Static mode honors the
          literal value the user enters regardless of this flag. */}
      <div className="space-y-1.5 rounded-md border bg-muted/20 p-2.5">
        <label className="flex items-center gap-2 text-xs font-medium">
          <input
            type="checkbox"
            checked={allowDecimals}
            onChange={(e) => onAllowDecimalsChange(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-input"
          />
          Allow decimals
        </label>
        <p className="text-xs text-muted-foreground">
          Leave off for counts and IDs. Turn on for money, scores, or measurements.
        </p>
        {allowDecimals && (
          <div className="flex items-center gap-2 pt-1">
            <span className="text-xs text-muted-foreground">Decimal places</span>
            <Input
              type="number"
              min={1}
              max={4}
              value={decimalPlaces}
              onChange={(e) => onDecimalPlacesChange(e.target.value)}
              className="h-7 w-14 px-2 text-right tabular-nums text-xs"
            />
          </div>
        )}
      </div>
    </div>
  );
}

interface DateConfigProps {
  mode: "relative" | "range";
  relativeDays: string;
  start: string;
  end: string;
  onModeChange: (v: "relative" | "range") => void;
  onRelativeDaysChange: (v: string) => void;
  onStartChange: (v: string) => void;
  onEndChange: (v: string) => void;
}

function DateConfig({
  mode,
  relativeDays,
  start,
  end,
  onModeChange,
  onRelativeDaysChange,
  onStartChange,
  onEndChange,
}: DateConfigProps) {
  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">
        {(["relative", "range"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onModeChange(m)}
            className={cn(
              "rounded-md border px-3 py-1 text-xs font-medium capitalize transition-colors",
              mode === m
                ? "border-primary bg-primary text-primary-foreground"
                : "hover:border-primary/50 hover:bg-primary/10",
            )}
          >
            {m}
          </button>
        ))}
      </div>
      {mode === "relative" && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Last</span>
          <Input
            type="number"
            value={relativeDays}
            onChange={(e) => onRelativeDaysChange(e.target.value)}
            min={1}
            max={365}
            className="h-8 w-20 text-sm"
          />
          <span className="text-xs text-muted-foreground">days</span>
        </div>
      )}
      {mode === "range" && (
        <div className="flex items-center gap-2">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Start</label>
            <Input
              type="date"
              value={start}
              onChange={(e) => onStartChange(e.target.value)}
              className="h-8 text-sm"
            />
          </div>
          <span className="mt-5 text-xs text-muted-foreground">to</span>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">End</label>
            <Input
              type="date"
              value={end}
              onChange={(e) => onEndChange(e.target.value)}
              className="h-8 text-sm"
            />
          </div>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Date variables are sent to SurveySparrow as <code className="font-mono">yyyy-mm-dd</code>.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Persona-field picker
// ---------------------------------------------------------------------------

interface PersonaFieldPickerProps {
  value: PersonaFieldKey | "";
  onChange: (field: PersonaFieldKey) => void;
}

function PersonaFieldPicker({ value, onChange }: PersonaFieldPickerProps) {
  const selected = value
    ? PERSONA_FIELD_OPTIONS.find((o) => o.key === value)
    : undefined;
  return (
    <div className="space-y-3">
      <p className="text-xs font-medium">Select a persona field</p>
      {/* Grid of selectable chips — each shows label + an example value in
          muted text so SEs immediately see what shape the variable takes. */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {PERSONA_FIELD_OPTIONS.map((opt) => {
          const active = value === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => onChange(opt.key)}
              aria-pressed={active}
              className={cn(
                "flex flex-col gap-0.5 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors",
                active
                  ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary/20"
                  : "border-border hover:border-primary/40 hover:bg-primary/5",
              )}
            >
              <span className="flex items-center gap-1 font-medium">
                <User className="h-3 w-3 text-muted-foreground" />
                {opt.label}
              </span>
              <span className="truncate font-mono text-xs text-muted-foreground">
                {opt.example}
              </span>
            </button>
          );
        })}
      </div>
      {selected ? (
        <p className="rounded-md border bg-muted/30 px-2.5 py-2 text-xs leading-relaxed text-muted-foreground">
          Each response will use the persona&apos;s{" "}
          <span className="font-medium text-foreground">{selected.label}</span>{" "}
          as this variable&apos;s value.
        </p>
      ) : (
        <p className="text-xs italic text-muted-foreground">
          Pick a field above. The same persona drives both the response content
          and this variable&apos;s value, so they stay consistent in the demo.
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Variables that already exist on the survey in SurveySparrow
// ---------------------------------------------------------------------------

interface SurveyVariablesCardProps {
  /** apiIdentifiers already in the draft (lower-case). */
  addedIds: Set<string>;
  onAdd: (v: SurveySparrowVariableSummary) => void;
}

/**
 * Lists the variables SurveySparrow has for the selected survey, loaded when
 * the survey was picked. Each one opens the form pre-filled with its name
 * and type, so the person only has to say what values to use.
 */
function SurveyVariablesCard({ addedIds, onAdd }: SurveyVariablesCardProps) {
  const surveyId = useSurveyStore((s) => s.selectedSurveyId);
  const resource = useSurveyStore((s) => s.variables);
  const openAssistant = useConfigureUi((s) => s.setAssistantOpen);

  const list = resource.data ?? [];
  const fillable = list.filter((v) => surveyVariableBlocked(v) === null);
  const pending = fillable.filter((v) => !addedIds.has(v.name.toLowerCase()));

  return (
    <Card>
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="font-sans text-base font-semibold tracking-normal">
              From this survey{" "}
              {resource.status === "ok" && (
                <span className="font-normal text-muted-foreground">({list.length})</span>
              )}
            </h2>
            <p className="text-sm text-muted-foreground">
              Variables already set up on this survey in SurveySparrow. Add the ones
              you want filled in, then say what values to use.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {pending.length > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={() => openAssistant(true)}>
                <Sparkles />
                Suggest values with AI
              </Button>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground"
                  disabled={surveyId === null || resource.status === "loading"}
                  onClick={() => surveyId !== null && void loadSurveyVariables(surveyId)}
                  aria-label="Reload variables from SurveySparrow"
                >
                  <RefreshCw className={cn(resource.status === "loading" && "animate-spin")} />
                  Refresh
                </Button>
              </TooltipTrigger>
              <TooltipContent>Reload from SurveySparrow</TooltipContent>
            </Tooltip>
          </div>
        </div>

        {(resource.status === "loading" || resource.status === "idle") && (
          <div className="space-y-2" role="status" aria-label="Loading the survey's variables">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        )}

        {resource.status === "error" && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            <span className="flex min-w-0 items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Couldn&apos;t load this survey&apos;s variables: {resource.error}. You can still add
                variables yourself below.
              </span>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => surveyId !== null && void loadSurveyVariables(surveyId)}
            >
              Try again
            </Button>
          </div>
        )}

        {resource.status === "ok" && list.length === 0 && (
          <p className="rounded-md border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
            This survey has no variables in SurveySparrow yet. Any you add below are
            created there when you push.
          </p>
        )}

        {resource.status === "ok" && list.length > 0 && (
          <ul className="space-y-2">
            {list.map((v) => {
              const added = addedIds.has(v.name.toLowerCase());
              const blocked = surveyVariableBlocked(v);
              return (
                <li
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-background px-3 py-2.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">
                        {(v.label ?? "").trim() || humanizeIdentifier(v.name)}
                      </span>
                      <Badge variant="outline" className="font-mono text-xs tracking-wider">
                        {v.name}
                      </Badge>
                      <TypeBadge type={v.personaBinding ? "PERSONA" : surveyVariableType(v)} />
                    </div>
                    {v.description ? (
                      <p className="text-xs text-muted-foreground">{v.description}</p>
                    ) : null}
                  </div>
                  {added ? (
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-success">
                      <Check className="h-4 w-4" />
                      Added
                    </span>
                  ) : blocked ? (
                    <span className="max-w-xs text-xs text-muted-foreground">{blocked}</span>
                  ) : (
                    <Button type="button" variant="outline" size="sm" onClick={() => onAdd(v)}>
                      <Plus />
                      Add and set values
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {resource.status === "ok" && resource.truncated && (
          <p className="text-xs text-warning">
            This survey has more variables than Plumage loads at once. Some are not shown.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
