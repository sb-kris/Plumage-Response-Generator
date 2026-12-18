"use client";

import Link from "next/link";
import { ConnectionForm } from "@/components/setup/ConnectionForm";
import { LLMConfigForm } from "@/components/setup/LLMConfigForm";
import { HowItWorks } from "@/components/setup/HowItWorks";
import { useSetupStore } from "@/store/setup-store";
import { Button } from "@/components/ui/button";
import { Sparkles, ShieldCheck, ArrowRight, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ActionBar, ScreenHeading } from "@/components/shell/ActionBar";

export default function SetupPage() {
  const ssOk = useSetupStore((s) => s.ssConnection.status === "ok");
  const llmOk = useSetupStore((s) => s.llmConnection.status === "ok");
  const bothConnected = ssOk && llmOk;
  const rememberAny = useSetupStore((s) => s.rememberSS || s.rememberLLM);

  return (
    <div className="space-y-8">
      <ScreenHeading
        title="Setup"
        description="Plumage fills a SurveySparrow survey with realistic demo responses. Connect two accounts below to get started."
      >
        {bothConnected && (
          <Badge variant="success" className="gap-1">
            <Sparkles className="h-3 w-3" />
            Ready
          </Badge>
        )}
      </ScreenHeading>

      {/* Secondary: what Plumage does, with sample screens. Viewable without
          keys, collapsible, and visually quieter than the connect section. */}
      <HowItWorks />

      {/* Primary task. One heading for the section; each card's own
          Connected badge shows progress, so there's no separate checklist. */}
      <section
        id="setup-connections"
        aria-labelledby="connect-title"
        className="scroll-mt-20 space-y-4 pt-2"
      >
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div className="space-y-0.5">
            <h2 id="connect-title" className="text-lg font-semibold tracking-tight">
              Connect your accounts
            </h2>
            <p className="text-sm text-muted-foreground">
              {bothConnected
                ? "Both connected. You're ready to generate."
                : ssOk || llmOk
                  ? "One down, one to go. Both are needed before you can generate."
                  : "Both are needed before you can generate."}
            </p>
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                tabIndex={0}
                className="inline-flex cursor-help items-center gap-1.5 rounded-sm text-xs text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-success" />
                {rememberAny
                  ? "Saved keys stay in this browser only"
                  : "Keys clear when you reload, unless you save them"}
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs">
              By default your keys live in this tab&apos;s memory and are gone
              when you reload. Turn on &ldquo;Remember on this device&rdquo; under
              a key to save it in this browser (not encrypted, so only on your own
              computer). The server uses your key for each request and never
              stores it.
            </TooltipContent>
          </Tooltip>
        </div>

        {/* Side by side on desktop, stacked below lg. Cards
            stretch to equal height; their footers pin to the bottom via
            mt-auto so the Test connection rows sit at the same position. */}
        <div className="grid gap-4 lg:grid-cols-2">
          <ConnectionForm />
          <LLMConfigForm />
        </div>
      </section>

      {/* The single "Continue" on this page, in the shell's action bar.
          Shown only when BOTH connections are healthy. */}
      {bothConnected && (
        <ActionBar
          status={
            <span role="status" aria-live="polite" className="flex items-center gap-2">
              <CheckCircle2 aria-hidden className="h-5 w-5 shrink-0 text-success" />
              <span className="font-medium text-foreground">You&apos;re connected.</span>
              <span className="hidden sm:inline">Both connections passed the test.</span>
            </span>
          }
        >
          <Button asChild>
            <Link href="/generate">
              Continue to Generate
              <ArrowRight />
            </Link>
          </Button>
        </ActionBar>
      )}
    </div>
  );
}
