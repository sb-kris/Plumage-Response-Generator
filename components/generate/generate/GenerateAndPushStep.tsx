"use client";

import { ActualCost } from "@/components/generate/shared/ActualCost";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useResponsesStore } from "@/store/responses-store";
import { usePersonasStore } from "@/store/personas-store";
import { useWizardStore } from "@/store/wizard-store";
import { useRuns } from "@/components/shell/RunProvider";
import { ActionBar, ScreenHeading } from "@/components/shell/ActionBar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { GenerateScreenId } from "@/lib/wizard/screens";
import { PreGenerationCard } from "./PreGenerationCard";
import { GeneratingCard } from "./GeneratingCard";
import { BasicPreviewCard } from "./BasicPreviewCard";
import { PushToSurveySparrowCard } from "./PushToSurveySparrowCard";
import { RecoveryCard } from "./RecoveryCard";
import { DebugPanel } from "./DebugPanel";
import { StaleRunAlert } from "../shared/StaleRunAlert";

// Step 4, as three screens the left pane lists:
//
//   generate.run      before / during generation, and recovery of a
//                     partial run            PreGenerationCard, GeneratingCard,
//                                            RecoveryCard
//   generate.preview  the finished responses BasicPreviewCard
//   generate.push     confirm, progress, result  PushToSurveySparrowCard
//
// Which screen shows is the wizard store's `screen` (so it is in the URL,
// the pane and the Back button), not local state. Preview and Push are
// locked until a complete response set exists (lib/wizard/screens.ts).
//
// The generation and push hooks (and their AbortControllers) live in
// RunProvider, in the app layout, so runs survive screen changes and
// navigation. Never call the hooks here.

const HEADINGS: Record<GenerateScreenId, { title: string; description: string; n: number }> = {
  "generate.run": {
    n: 1,
    title: "Generate responses",
    description:
      "Plumage writes each persona's answers to the whole survey. Nothing is sent to SurveySparrow on this screen.",
  },
  "generate.preview": {
    n: 2,
    title: "Preview",
    description:
      "Check the responses before anything is sent. You can export them, regenerate, or go on to push.",
  },
  "generate.push": {
    n: 3,
    title: "Push to SurveySparrow",
    description:
      "Send the responses to your survey. You confirm first, and you can watch each batch go.",
  },
};

export function GenerateAndPushStep({ screen }: { screen: GenerateScreenId }) {
  const status = useResponsesStore((s) => s.status);
  const responseCount = useResponsesStore((s) => s.responses.length);
  const progress = useResponsesStore((s) => s.progress);
  const pushStatus = useResponsesStore((s) => s.pushStatus);
  const pushProgress = useResponsesStore((s) => s.pushProgress);
  const skipPreview = useResponsesStore((s) => s.skipPreview);
  const personaCount = usePersonasStore((s) => s.personas.length);
  const setScreen = useWizardStore((s) => s.setScreen);
  const { gen, push: pushHook } = useRuns();

  const ready = status === "complete" && responseCount > 0;
  // Partial responses from a run that stopped (interrupted, failed,
  // cancelled): the person chooses to resume, keep, or discard.
  const showRecovery = responseCount > 0 && status !== "running" && status !== "complete";

  // When generation finishes while the person is watching it, move them on
  // (to Preview, or straight to Push with "skip preview") and say so.
  // Not on mount: returning to this screen with finished responses shows
  // the "ready" card instead of bouncing the person somewhere else.
  // Skip-preview opens the push confirmation once, on the hand-off from a
  // finished run. Not on every later visit to the Push screen.
  const [autoPush, setAutoPush] = useState(false);
  useEffect(() => {
    if (screen !== "generate.push") setAutoPush(false);
  }, [screen]);

  const prevStatus = useRef(status);
  useEffect(() => {
    const was = prevStatus.current;
    prevStatus.current = status;
    if (was !== "running" || status !== "complete" || responseCount === 0) return;
    if (screen !== "generate.run") return;
    const next: GenerateScreenId = skipPreview ? "generate.push" : "generate.preview";
    if (skipPreview) setAutoPush(true);
    setScreen(next);
    toast.success(`${responseCount.toLocaleString()} responses generated`, {
      description: skipPreview
        ? "Skipped the preview. Confirm the push when you're ready."
        : "Here's the preview. Nothing has been sent yet.",
    });
  }, [status, responseCount, screen, skipPreview, setScreen]);

  const heading = HEADINGS[screen];

  return (
    <div className="space-y-5">
      <ScreenHeading
        title={heading.title}
        description={heading.description}
        eyebrow={`Generate & push · Step ${heading.n} of 3`}
      />
      {/* What the run has really cost so far, from the provider's own counts. */}
      <ActualCost />

      {/* Survey-mismatch guard. Responses for another survey block the push;
          before any responses exist, flag personas built for another survey. */}
      <StaleRunAlert scope="responses" />
      {responseCount === 0 && <StaleRunAlert scope="personas" />}

      {screen === "generate.run" && (
        <>
          {status === "running" ? (
            <GeneratingCard gen={gen} />
          ) : showRecovery ? (
            <RecoveryCard gen={gen} />
          ) : ready ? (
            <ReadyCard
              count={responseCount}
              pushed={pushStatus === "complete"}
            />
          ) : (
            <PreGenerationCard gen={gen} />
          )}
          <ActionBar
            back={{ label: "Personas", onClick: () => setScreen("personas") }}
            status={
              status === "running" ? (
                <RunStatus
                  label="Generating"
                  completed={progress.completed}
                  total={progress.total}
                />
              ) : ready ? (
                `${responseCount.toLocaleString()} responses ready.`
              ) : showRecovery ? (
                "This run stopped early. Choose what to do with the responses so far."
              ) : gen.canStart ? (
                "Nothing is sent to SurveySparrow yet."
              ) : (
                "Can't generate yet. The reason is shown above."
              )
            }
          >
            {status === "running" ? (
              <Button variant="outline" onClick={gen.cancel}>
                Cancel
              </Button>
            ) : ready ? (
              <Button onClick={() => setScreen("generate.preview")}>
                View preview
                <ArrowRight />
              </Button>
            ) : showRecovery ? null : (
              <Button onClick={() => void gen.start()} disabled={!gen.canStart}>
                <Sparkles />
                Generate {personaCount.toLocaleString()} responses
              </Button>
            )}
          </ActionBar>
        </>
      )}

      {screen === "generate.preview" && (
        <>
          <BasicPreviewCard gen={gen} />
          <ActionBar
            back={{ label: "Generate", onClick: () => setScreen("generate.run") }}
            status={
              pushStatus === "running" ? (
                <RunStatus
                  label="Pushing"
                  completed={pushProgress.pushed + pushProgress.failed}
                  total={pushProgress.total}
                />
              ) : pushStatus === "complete" ? (
                "These responses have been pushed."
              ) : (
                `${responseCount.toLocaleString()} responses. Nothing has been sent yet.`
              )
            }
          >
            <Button onClick={() => setScreen("generate.push")}>
              {pushStatus === "idle" ? "Continue to push" : "View push"}
              <ArrowRight />
            </Button>
          </ActionBar>
        </>
      )}

      {screen === "generate.push" && (
        <>
          <PushToSurveySparrowCard
            pushHook={pushHook}
            autoStart={autoPush && pushStatus === "idle"}
          />
          <ActionBar
            back={{ label: "Preview", onClick: () => setScreen("generate.preview") }}
            status={
              pushStatus === "running" ? (
                <RunStatus
                  label="Pushing"
                  completed={pushProgress.pushed + pushProgress.failed}
                  total={pushProgress.total}
                />
              ) : pushStatus === "complete" ? (
                "Push finished. The results are above."
              ) : (
                "Nothing is sent until you confirm."
              )
            }
          />
        </>
      )}

      {/* Live observability panel, collapsed at the foot of the screen. The
          Push card carries its own, so it is not repeated on that screen. */}
      {screen !== "generate.push" && <DebugPanel />}
    </div>
  );
}

/** Progress in the bottom bar while a job runs. */
function RunStatus({
  label,
  completed,
  total,
}: {
  label: string;
  completed: number;
  total: number;
}) {
  const pct = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;
  return (
    <span role="status" aria-live="off" className="flex items-center gap-3">
      <span className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-muted sm:w-40">
        <span
          className="block h-full rounded-full bg-primary transition-[width] duration-500"
          style={{ width: `${Math.max(3, pct)}%` }}
        />
      </span>
      <span className="tabular-nums text-foreground">
        {label} {completed.toLocaleString()} of {total.toLocaleString()}
      </span>
    </span>
  );
}

/** Generate screen when a finished set already exists. */
function ReadyCard({
  count,
  pushed,
}: {
  count: number;
  pushed: boolean;
}) {
  // A few written answers, so the screen shows what was made, not only a count.
  const responses = useResponsesStore((s) => s.responses);
  const samples: Array<{ id: string; name: string; text: string }> = [];
  for (const r of responses) {
    const written = Object.values(r.answers).find((a) => {
      const { type, value } = a as { type?: string; value?: unknown };
      return type === "text" && typeof value === "string" && value.trim().length >= 20;
    }) as { value: string } | undefined;
    if (written) samples.push({ id: r.id, name: r.personaName, text: written.value });
    if (samples.length === 3) break;
  }
  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
          <div className="space-y-1">
            <h2 className="font-sans text-base font-semibold tracking-normal">
              {count.toLocaleString()} responses generated
            </h2>
            <p className="max-w-xl text-sm text-muted-foreground">
              {pushed
                ? "They have been pushed to SurveySparrow. The preview still has them if you want to look again or export."
                : "Nothing has been sent yet. Next, check them in the preview: you can export them there, or regenerate with different settings."}
            </p>
          </div>
        </div>
        {samples.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">A few of the written answers</p>
            <ul className="grid gap-2 lg:grid-cols-3">
              {samples.map((s) => (
                <li key={s.id} className="rounded-md border bg-background p-3 text-sm">
                  <p className="line-clamp-4">“{s.text}”</p>
                  <p className="mt-2 text-xs text-muted-foreground">{s.name}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
