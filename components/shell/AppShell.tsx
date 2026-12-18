"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Menu } from "lucide-react";
import { useSetupStore } from "@/store/setup-store";
import { useSurveyStore } from "@/store/survey-store";
import { useWizardStore } from "@/store/wizard-store";
import { isConfigureScreen, screenDef } from "@/lib/wizard/screens";
import { PlumageMark } from "@/components/shared/Wordmark";
import { SidePane } from "./SidePane";
import { ACTION_BAR_SLOT_ID, TOP_BAR_SLOT_ID, markNavigated } from "./ActionBar";

const PAGE_NAMES: Record<string, string> = {
  "/": "Setup",
  "/generate": "Generate",
  "/profiles": "Profiles",
  "/logs": "Logs",
};

/**
 * App frame: the left pane, and a content column made of a top bar, ONE
 * scrolling region and the action-bar slot. The page body itself never
 * scrolls, so the pane and the primary action stay put.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const screen = useWizardStore((s) => s.screen);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const contentRef = useRef<HTMLElement>(null);

  // Every screen starts at the top. This is the only place the content
  // column is scrolled by code.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    markNavigated();
    contentRef.current?.scrollTo({ top: 0 });
  }, [pathname, screen]);

  // The drawer only exists below lg. If the viewport grows past it while
  // open (tablet rotated), close it so the modal doesn't leave the page inert.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => mq.matches && setDrawerOpen(false);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <aside className="hidden w-[264px] shrink-0 p-3 pr-0 lg:block">
        <SidePane />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar onOpenMenu={() => setDrawerOpen(true)} />
        <main
          ref={contentRef}
          id="content"
          className="scrollbar-thin flex-1 overflow-y-auto overscroll-contain"
        >
          <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-2 sm:px-6">{children}</div>
        </main>
        {/* ActionBar portals into this. Collapses when a page has no bar. */}
        <div
          id={ACTION_BAR_SLOT_ID}
          className="border-t bg-background/95 backdrop-blur empty:hidden"
        />
      </div>

      {/* Below lg the pane is a drawer. */}
      <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 lg:hidden" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            // Focus the drawer itself, not its first row: focusing a row
            // would pop that row's tooltip open, and Escape would then
            // close the tooltip instead of the drawer.
            tabIndex={-1}
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              (e.currentTarget as HTMLElement).focus();
            }}
            className="fixed inset-y-0 left-0 z-50 w-[288px] max-w-[85vw] p-3 outline-none duration-200 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left lg:hidden"
          >
            <DialogPrimitive.Title className="sr-only">Navigation</DialogPrimitive.Title>
            <SidePane onNavigate={() => setDrawerOpen(false)} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}

function TopBar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const pathname = usePathname();
  const screen = useWizardStore((s) => s.screen);
  const selectedSurveyId = useSurveyStore((s) => s.selectedSurveyId);
  const surveys = useSurveyStore((s) => s.surveys.data);
  const surveyName = surveys?.find((s) => s.id === selectedSurveyId)?.name ?? null;

  const connected = useSetupStore(
    (s) => s.ssConnection.status === "ok" && s.llmConnection.status === "ok",
  );

  const page = PAGE_NAMES[pathname] ?? "Plumage";
  // The screen name only means something once the wizard is showing.
  const onGenerate = pathname === "/generate" && connected;

  return (
    <div className="flex h-14 shrink-0 items-center gap-3 px-4 sm:px-6">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Open navigation"
        className="-ml-2 inline-flex h-10 w-10 items-center justify-center rounded-full text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>
      <PlumageMark className="h-7 w-7 lg:hidden" />
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
        <span className={onGenerate ? "text-muted-foreground" : "font-medium"}>{page}</span>
        {onGenerate ? (
          <>
            <span aria-hidden className="text-muted-foreground/60">
              /
            </span>
            {isConfigureScreen(screen) ? (
              <>
                <span className="hidden text-muted-foreground sm:inline">Configure</span>
                <span aria-hidden className="hidden text-muted-foreground/60 sm:inline">
                  /
                </span>
              </>
            ) : null}
            <span className="truncate font-medium">{screenDef(screen).label}</span>
          </>
        ) : null}
      </nav>
      {/* Screens portal their own top-bar actions here (Configure puts the
          profile actions in it). The survey chip shows when it is empty. */}
      <div id={TOP_BAR_SLOT_ID} className="peer ml-auto flex min-w-0 items-center gap-2 empty:hidden" />
      {onGenerate && surveyName ? (
        <span
          className="ml-auto hidden max-w-[40%] truncate rounded-full bg-card px-3 py-1 text-xs text-muted-foreground peer-empty:sm:block"
          title={surveyName}
        >
          {surveyName}
        </span>
      ) : null}
    </div>
  );
}
