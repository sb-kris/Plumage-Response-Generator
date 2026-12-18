"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ShieldAlert } from "lucide-react";
import { useSurveyStore } from "@/store/survey-store";
import { extractQuestionDisplay } from "@/lib/surveysparrow/types";
import { parseRejectedChoice } from "@/lib/surveysparrow/response-builder";
import { cn } from "@/lib/utils";
import type { GeneratedResponse } from "@/lib/generation/response-types";

/**
 * Why responses failed to push. Failures are grouped by SurveySparrow's own
 * message (most runs fail for one or two reasons, not sixty), each group
 * opens to list every affected person, and a rejected option is named in
 * plain words with what Retry will do about it.
 */
export function PushFailures({ failed }: { failed: GeneratedResponse[] }) {
  const questions = useSurveyStore((s) => s.questions.data);
  const [openReason, setOpenReason] = useState<string | null>(null);

  const groups = useMemo(() => {
    const byReason = new Map<string, GeneratedResponse[]>();
    for (const r of failed) {
      const reason = r.errorMessage?.trim() || "SurveySparrow gave no reason.";
      byReason.set(reason, [...(byReason.get(reason) ?? []), r]);
    }
    return [...byReason.entries()]
      .map(([reason, items]) => {
        const hit = parseRejectedChoice(reason);
        const question = hit ? questions?.find((q) => q.id === hit.questionId) : undefined;
        const display = question ? extractQuestionDisplay(question) : undefined;
        const choice = hit ? display?.choices?.find((c) => c.id === hit.choiceId) : undefined;
        return { reason, items, hit, questionText: display?.text, choiceText: choice?.text };
      })
      .sort((a, b) => b.items.length - a.items.length);
  }, [failed, questions]);

  if (failed.length === 0) return null;
  const fixable = groups.some((g) => g.hit);

  return (
    <div className="rounded-lg border border-warning/40 bg-warning/10 p-4" role="alert">
      <div className="flex items-start gap-2.5">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <p className="font-semibold text-foreground">
              {failed.length} response{failed.length === 1 ? "" : "s"} failed to push
            </p>
            {fixable && (
              <p className="mt-0.5 text-sm text-muted-foreground">
                SurveySparrow refused an answer option but did not say why. Retry failed
                sends these responses again with a different option from the same
                question, which usually clears it.
              </p>
            )}
          </div>

          <ul className="space-y-2">
            {groups.map((g) => {
              const open = openReason === g.reason;
              return (
                <li key={g.reason} className="rounded-md bg-background/60">
                  <button
                    type="button"
                    onClick={() => setOpenReason(open ? null : g.reason)}
                    aria-expanded={open}
                    className="flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="min-w-0 flex-1 space-y-1">
                      {g.hit ? (
                        <span className="block text-sm text-foreground">
                          The option{" "}
                          <strong className="font-medium">
                            {g.choiceText ? `\u201c${g.choiceText}\u201d` : `#${g.hit.choiceId}`}
                          </strong>{" "}
                          was refused on{" "}
                          <strong className="font-medium">
                            {g.questionText ? `\u201c${g.questionText}\u201d` : `question ${g.hit.questionId}`}
                          </strong>
                          .
                        </span>
                      ) : null}
                      <span className="block break-words font-mono text-xs text-muted-foreground">
                        {g.reason}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                      {g.items.length} response{g.items.length === 1 ? "" : "s"}
                      <ChevronDown
                        className={cn("h-4 w-4 transition-transform", open && "rotate-180")}
                        aria-hidden
                      />
                    </span>
                  </button>
                  {open && (
                    <ul className="max-h-56 overflow-y-auto border-t border-border/60 px-3 py-2 text-sm">
                      {g.items.map((r) => (
                        <li key={r.id} className="py-0.5 text-muted-foreground">
                          {r.personaName}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
