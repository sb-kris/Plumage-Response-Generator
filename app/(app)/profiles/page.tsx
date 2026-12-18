"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ScreenHeading } from "@/components/shell/ActionBar";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  listProfilesShallow,
  getProfile,
  duplicateProfile,
  deleteProfile,
  exportProfileAsJsonString,
  importProfileFromJson,
  type ProfileSummary,
} from "@/lib/storage/profiles";
import { useGenerationStore } from "@/store/generation-store";
import { formatRelativeDate } from "@/lib/utils/format-date";
import { toast } from "sonner";
import {
  Download,
  Upload,
  Copy,
  Trash2,
  MoreVertical,
  FilePlus,
  FolderOpen,
} from "lucide-react";

export default function ProfilesPage() {
  const router = useRouter();
  const loadProfile = useGenerationStore((s) => s.loadProfile);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [list, setList] = useState<ProfileSummary[] | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [busyDeleting, setBusyDeleting] = useState(false);

  async function refresh() {
    const next = await listProfilesShallow();
    setList(next);
  }

  useEffect(() => {
    void refresh();
  }, []);

  const pendingDeleteName =
    list?.find((p) => p.id === pendingDeleteId)?.name ?? "";

  // ---- Actions ----
  async function handleLoad(id: string) {
    const profile = await getProfile(id);
    if (!profile) {
      toast.error("Profile not found", {
        description: "It may have been deleted in another tab.",
      });
      return;
    }
    loadProfile(profile);
    toast.success(`Loaded "${profile.name}"`);
    router.push("/generate");
  }

  async function handleDuplicate(id: string) {
    try {
      const dup = await duplicateProfile(id);
      toast.success(`Duplicated as "${dup.name}"`);
      await refresh();
    } catch (err) {
      toast.error("Couldn't duplicate", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    }
  }

  async function handleDelete(id: string) {
    setBusyDeleting(true);
    try {
      await deleteProfile(id);
      toast.success("Profile deleted");
      await refresh();
    } catch (err) {
      toast.error("Couldn't delete", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setBusyDeleting(false);
      setPendingDeleteId(null);
    }
  }

  async function handleExport(id: string) {
    const profile = await getProfile(id);
    if (!profile) {
      toast.error("Profile not found");
      return;
    }
    const json = exportProfileAsJsonString(profile);
    const filename = `plumage-profile-${profile.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.json`;
    triggerDownload(json, filename);
    toast.success("Exported", { description: filename });
  }

  function triggerImport() {
    fileInputRef.current?.click();
  }

  async function handleImportFile(file: File) {
    try {
      const text = await file.text();
      const result = await importProfileFromJson(text);
      if (!result.ok) {
        toast.error("Couldn't import profile", {
          description: result.errors?.join(", ") ?? "Unknown error",
        });
        return;
      }
      toast.success(`Imported "${result.profile?.name}"`);
      await refresh();
    } catch (err) {
      toast.error("Couldn't read file", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-6">
        <ScreenHeading
          className="min-w-0 flex-1"
          title="Profiles"
          description="A profile is a saved demo setup: context, themes, persona and language mix, and variables. Load one to skip Configure next time. API keys are never saved."
        />
        <div className="flex shrink-0 items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportFile(file);
              if (fileInputRef.current) fileInputRef.current.value = "";
            }}
          />
          <Button variant="outline" onClick={triggerImport}>
            <Upload />
            Import JSON
          </Button>
          {/* Profiles are created with Save profile on the Configure step, so
              this button says where it goes instead of promising a new profile. */}
          <Button asChild>
            <Link href="/generate" title="Profiles are saved from the Configure step in Generate">
              <FilePlus />
              Create in Generate
            </Link>
          </Button>
        </div>
      </div>

      {list === null ? (
        <ProfilesSkeleton />
      ) : list.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="overflow-hidden rounded-lg bg-card">
          <ul className="divide-y divide-border/60">
            {list.map((p) => (
              <ProfileRow
                key={p.id}
                summary={p}
                onLoad={() => handleLoad(p.id)}
                onDuplicate={() => handleDuplicate(p.id)}
                onDelete={() => setPendingDeleteId(p.id)}
                onExport={() => handleExport(p.id)}
              />
            ))}
          </ul>
        </div>
      )}

      <AlertDialog
        open={pendingDeleteId !== null}
        onOpenChange={(o) => !busyDeleting && !o && setPendingDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this profile?</AlertDialogTitle>
            <AlertDialogDescription>
              &quot;{pendingDeleteName}&quot; will be permanently removed. Exported
              JSON copies (if any) are unaffected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busyDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (pendingDeleteId) void handleDelete(pendingDeleteId);
              }}
              disabled={busyDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busyDeleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ProfileRow({
  summary,
  onLoad,
  onDuplicate,
  onDelete,
  onExport,
}: {
  summary: ProfileSummary;
  onLoad: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onExport: () => void;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 transition-colors hover:bg-muted/30">
      <div className="min-w-0">
        <div className="truncate font-medium" title={summary.name}>
          {summary.name}
        </div>
        <div className="mt-0.5 text-[13px] text-muted-foreground">
          Updated {formatRelativeDate(summary.updatedAt)} · created{" "}
          {formatRelativeDate(summary.createdAt)}
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <Button size="sm" onClick={onLoad}>
          <FolderOpen />
          Load in Generate
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="More actions">
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onDuplicate}>
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onExport}>
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={onDelete}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg bg-card px-6 py-14 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
        <FolderOpen className="h-5 w-5" />
      </span>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold tracking-tight">No saved profiles yet</h2>
        <p className="mx-auto max-w-md text-sm text-muted-foreground">
          Set up a demo on the Configure step in Generate, then press{" "}
          <strong className="font-medium text-foreground">Save profile</strong> at the
          top right. It shows up here, ready to load next time.
        </p>
      </div>
      <Button asChild className="mt-1">
        <Link href="/generate">Go to Generate</Link>
      </Button>
    </div>
  );
}

function ProfilesSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg bg-card">
      <ul className="divide-y divide-border/60">
        {Array.from({ length: 4 }).map((_, i) => (
          <li key={i} className="flex items-center justify-between gap-3 px-6 py-4">
            <div className="space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-56" />
            </div>
            <Skeleton className="h-9 w-20 rounded-md" />
          </li>
        ))}
      </ul>
    </div>
  );
}

function triggerDownload(content: string, filename: string) {
  const blob = new Blob([content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Defer revoke until next tick so the download has a chance to start.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
