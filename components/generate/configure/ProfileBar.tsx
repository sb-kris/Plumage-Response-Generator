"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useGenerationStore, isDraftDirty } from "@/store/generation-store";
import { TopBarActions } from "@/components/shell/ActionBar";
import { SaveProfileDialog } from "./SaveProfileDialog";
import { LoadProfileDialog } from "./LoadProfileDialog";
import { SetupAssistantDialog } from "./SetupAssistantDialog";
import { useConfigureUi } from "./configure-ui-store";
import {
  Save,
  MoreHorizontal,
  FolderOpen,
  CopyPlus,
  RotateCcw,
  Settings2,
  Sparkles,
  Unlink,
} from "lucide-react";
import { toast } from "sonner";

/**
 * Profile actions for the Configure screens, shown in the top bar so they
 * are in the same place on every screen: which profile is loaded, AI Setup,
 * Save, and a menu for the rest. Also hosts the three dialogs.
 */
export function ProfileBar() {
  const draft = useGenerationStore((s) => s.draft);
  const loadedProfile = useGenerationStore((s) => s.loadedProfile);
  const resetDraft = useGenerationStore((s) => s.resetDraft);
  const clearLoadedSource = useGenerationStore((s) => s.clearLoadedSource);
  const assistantOpen = useConfigureUi((s) => s.assistantOpen);
  const setAssistantOpen = useConfigureUi((s) => s.setAssistantOpen);

  const setManualStart = useConfigureUi((s) => s.setManualStart);

  // The open flag is shared, so clear it when Configure goes away (browser
  // Back with the dialog open would otherwise reopen it on return).
  useEffect(() => () => setAssistantOpen(false), [setAssistantOpen]);

  const dirty = isDraftDirty(draft, loadedProfile);

  const [saveOpen, setSaveOpen] = useState(false);
  const [saveAsNew, setSaveAsNew] = useState(false);
  const [loadOpen, setLoadOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  // Cmd/Ctrl+S → save profile (intercepts the browser's "save page" prompt).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const isMod = e.metaKey || e.ctrlKey;
      if (!isMod) return;
      if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        // Something is already open on top (the variable sheet, AI Setup):
        // don't stack the save dialog over it.
        if (document.querySelector('[role="dialog"]')) return;
        setSaveAsNew(false);
        setSaveOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function openSave(asNew: boolean) {
    setSaveAsNew(asNew);
    setSaveOpen(true);
  }

  return (
    <>
      <TopBarActions>
        <div className="hidden min-w-0 items-center gap-2 md:flex">
          <span
            className="max-w-[180px] truncate text-sm text-muted-foreground"
            title={loadedProfile?.name ?? "These settings are not saved as a profile yet"}
          >
            {loadedProfile ? loadedProfile.name : "Not saved as a profile"}
          </span>
          {loadedProfile ? (
            dirty ? (
              <Badge variant="warning" className="text-[10px]">
                Unsaved changes
              </Badge>
            ) : (
              <Badge variant="outline" className="text-[10px] font-normal">
                Saved
              </Badge>
            )
          ) : null}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setAssistantOpen(true)}
          title="Draft these settings from a company name and the selected survey"
        >
          <Sparkles />
          <span className="hidden sm:inline">AI Setup</span>
          <span className="sr-only sm:hidden">AI Setup</span>
        </Button>
        <Button size="sm" variant="dark" onClick={() => openSave(false)}>
          <Save />
          <span className="hidden sm:inline">{loadedProfile ? "Save changes" : "Save profile"}</span>
          <span className="sr-only sm:hidden">Save profile</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="More profile actions">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel className="text-xs">Profiles</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => setLoadOpen(true)}>
              <FolderOpen className="h-3.5 w-3.5" />
              Load a profile...
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => openSave(true)}>
              <CopyPlus className="h-3.5 w-3.5" />
              Save as new...
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/profiles">
                <Settings2 className="h-3.5 w-3.5" />
                Manage all profiles
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={clearLoadedSource} disabled={!loadedProfile}>
              <Unlink className="h-3.5 w-3.5" />
              Detach loaded profile
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setResetOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset to defaults...
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TopBarActions>

      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset these settings to the defaults?</AlertDialogTitle>
            <AlertDialogDescription>
              Everything on the Configure screens goes back to its default, including
              the context, themes and custom variables. Your saved profiles stay as
              they are.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my settings</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                resetDraft();
                // A reset draft is a fresh start: offer the two ways in again.
                setManualStart(false);
                toast.success("Settings reset to defaults");
              }}
            >
              Reset to defaults
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <SaveProfileDialog
        open={saveOpen}
        onOpenChange={setSaveOpen}
        mode={saveAsNew ? "as-new" : "auto"}
      />
      <LoadProfileDialog open={loadOpen} onOpenChange={setLoadOpen} />
      <SetupAssistantDialog open={assistantOpen} onOpenChange={setAssistantOpen} />
    </>
  );
}
