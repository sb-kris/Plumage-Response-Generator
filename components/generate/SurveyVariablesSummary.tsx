"use client";

import { Boxes, Loader2 } from "lucide-react";
import { useSurveyStore } from "@/store/survey-store";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

/**
 * On the Survey screen: the variables SurveySparrow has for the picked
 * survey, pulled as soon as it is selected. Read-only here; values are set
 * later on Configure › Custom variables, where these are listed again.
 */
export function SurveyVariablesSummary() {
  const selected = useSurveyStore((s) => s.selectedSurveyId !== null);
  const variables = useSurveyStore((s) => s.variables);
  if (!selected) return null;

  const list = variables.data ?? [];

  return (
    <Card>
      <CardContent className="space-y-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Boxes className="h-4 w-4 text-muted-foreground" />
          <h2 className="font-sans text-base font-semibold tracking-normal">Variables</h2>
          {variables.status === "ok" && (
            <Badge variant="secondary" className="tabular-nums">
              {list.length}
            </Badge>
          )}
        </div>

        {(variables.status === "loading" || variables.status === "idle") && (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Reading this survey&apos;s variables from SurveySparrow…
          </p>
        )}

        {variables.status === "error" && (
          <p className="text-sm text-muted-foreground">
            Couldn&apos;t read this survey&apos;s variables: {variables.error}. This doesn&apos;t block
            anything. You can retry, or add variables yourself, on Configure › Custom variables.
          </p>
        )}

        {variables.status === "ok" && list.length === 0 && (
          <p className="text-sm text-muted-foreground">
            This survey has no variables. You can still add some on Configure › Custom variables.
          </p>
        )}

        {variables.status === "ok" && list.length > 0 && (
          <>
            <p className="text-sm text-muted-foreground">
              Found on this survey. You&apos;ll choose which ones to fill in, and with what values,
              on Configure › Custom variables.
            </p>
            <ul className="flex flex-wrap gap-2">
              {list.map((v) => (
                <li
                  key={v.id}
                  className="inline-flex items-center gap-2 rounded-full bg-background px-3 py-1 text-sm"
                  title={v.description ?? undefined}
                >
                  <span className="font-medium">{(v.label ?? "").trim() || v.name}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {v.personaBinding ? "from contact" : (v.type ?? "STRING").toUpperCase()}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}
