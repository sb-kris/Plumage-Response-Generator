"use client";

import { Receipt } from "lucide-react";
import { useUsageStore, type RunUsage } from "@/store/usage-store";
import { usePersonasStore } from "@/store/personas-store";
import { useResponsesStore } from "@/store/responses-store";
import { costOfUsage } from "@/lib/llm/usage";
import { getModel } from "@/lib/llm/models";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const tokens = (n: number) => n.toLocaleString();
/** Real spend is often a few cents, so show it to the hundredth of a cent. */
const formatUsd = (n: number) => (n < 1 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`);

/**
 * What the AI provider actually charged for this run so far, worked out
 * from the token counts on its own replies at the listed price. Shown only
 * for work that is still on screen (personas, then responses).
 */
export function ActualCost({ className }: { className?: string }) {
  const personasUsage = useUsageStore((s) => s.personas);
  const responsesUsage = useUsageStore((s) => s.responses);
  const hasPersonas = usePersonasStore((s) => s.personas.length > 0);
  const hasResponses = useResponsesStore((s) => s.responses.length > 0);

  const rows: Array<{
    label: string;
    usage: Omit<RunUsage, "earlier">;
    cost: number | null;
  }> = [];
  if (personasUsage && hasPersonas) {
    rows.push({ label: "Personas", usage: personasUsage, cost: costOfUsage(personasUsage.modelId, personasUsage) });
  }
  if (responsesUsage && hasResponses) {
    for (const part of responsesUsage.earlier ?? []) {
      rows.push({ label: "Responses (before resume)", usage: part, cost: costOfUsage(part.modelId, part) });
    }
    rows.push({ label: "Responses", usage: responsesUsage, cost: costOfUsage(responsesUsage.modelId, responsesUsage) });
  }
  if (rows.length === 0) return null;

  const priced = rows.every((r) => r.cost !== null);
  const total = rows.reduce((n, r) => n + (r.cost ?? 0), 0);
  const totalTokens = rows.reduce(
    (n, r) => n + r.usage.inputTokens + r.usage.cachedInputTokens + r.usage.outputTokens,
    0,
  );

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={
            "inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
            (className ?? "")
          }
        >
          <Receipt className="h-4 w-4 text-muted-foreground" aria-hidden />
          <span className="font-semibold tabular-nums">
            {priced ? formatUsd(total) : `${tokens(totalTokens)} tokens`}
          </span>
          <span className="text-muted-foreground">actual AI cost</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[22rem] space-y-3 text-sm">
        <div>
          <p className="font-semibold">Actual AI cost of this run</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Added up from the token counts your AI provider returned on each reply, at its
            listed price. Calls that timed out or were cancelled are not counted, so your
            provider&apos;s invoice is the final word.
          </p>
        </div>
        <ul className="space-y-2">
          {rows.map((r, i) => (
            <li key={`${r.label}-${i}`} className="rounded-md bg-muted/60 px-3 py-2">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{r.label}</span>
                <span className="font-semibold tabular-nums">
                  {r.cost !== null ? formatUsd(r.cost) : "No price on file"}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {getModel(r.usage.modelId)?.label ?? r.usage.modelId} · {r.usage.calls.toLocaleString()} call
                {r.usage.calls === 1 ? "" : "s"}
              </p>
              <p className="text-xs tabular-nums text-muted-foreground">
                {tokens(r.usage.inputTokens)} in
                {r.usage.cachedInputTokens > 0 ? ` · ${tokens(r.usage.cachedInputTokens)} cached` : ""} ·{" "}
                {tokens(r.usage.outputTokens)} out
              </p>
            </li>
          ))}
        </ul>
        {!priced && (
          <p className="text-xs text-muted-foreground">
            Plumage has no price for one of these models, so only its tokens are shown.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
