"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const ACTION_BAR_SLOT_ID = "action-bar-slot";
export const TOP_BAR_SLOT_ID = "top-bar-slot";

/** Renders its children into the top bar's right-hand slot. */
export function TopBarActions({ children }: { children: React.ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setSlot(document.getElementById(TOP_BAR_SLOT_ID));
  }, []);
  return slot ? createPortal(children, slot) : null;
}

interface ActionBarProps {
  back?: { label: string; onClick: () => void };
  /** Middle slot: progress, cost, what's left. */
  status?: React.ReactNode;
  /** The screen's primary button (and at most one secondary). */
  children?: React.ReactNode;
}

/**
 * The bar pinned to the foot of the content column. Every screen puts its
 * one primary action here, so "what do I click next" is always in the same
 * place. Rendered through a portal into the slot AppShell provides.
 */
export function ActionBar({ back, status, children }: ActionBarProps) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setSlot(document.getElementById(ACTION_BAR_SLOT_ID));
  }, []);
  if (!slot) return null;

  return createPortal(
    <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
      {back ? (
        <Button variant="ghost" onClick={back.onClick} className="-ml-3 text-muted-foreground hover:text-foreground">
          <ArrowLeft />
          {back.label}
        </Button>
      ) : null}
      {/* Below sm the status takes its own row above the buttons, so a
          sentence never gets squeezed into a one-word-wide column. */}
      <div className="order-first min-w-0 basis-full text-sm text-muted-foreground empty:hidden sm:order-none sm:flex-1 sm:basis-0">
        {status}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">{children}</div>
    </div>,
    slot,
  );
}

// True after the first in-app screen change, so the very first page load
// doesn't steal focus but later screen changes move it to the new heading.
let hasNavigated = false;
export function markNavigated() {
  hasNavigated = true;
}

/**
 * The one h1 of a screen. After a screen change it takes focus, so keyboard
 * and screen-reader users start at the top of the new screen.
 */
export function ScreenHeading({
  title,
  description,
  className,
  children,
  eyebrow,
}: {
  title: string;
  description?: React.ReactNode;
  className?: string;
  /** Optional trailing content on the title row (a badge, say). */
  children?: React.ReactNode;
  /** Small line above the title: where this screen sits in the flow. */
  eyebrow?: React.ReactNode;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (hasNavigated) ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <header className={cn("space-y-1.5", className)}>
      {eyebrow ? (
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {eyebrow}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2.5">
        <h1
          ref={ref}
          tabIndex={-1}
          className="text-[28px] leading-tight tracking-tight outline-none"
        >
          {title}
        </h1>
        {children}
      </div>
      {description ? (
        <p className="max-w-2xl text-[15px] text-muted-foreground">{description}</p>
      ) : null}
    </header>
  );
}
