"use client";

import { useEffect, useState } from "react";
import { useWizardStore } from "@/store/wizard-store";
import {
  furthestUnlocked,
  isUnlocked,
  parseScreen,
  type ScreenId,
  type UnlockState,
} from "@/lib/wizard/screens";

const PARAM = "s";

function readUrlScreen(): ScreenId | null {
  return parseScreen(new URLSearchParams(window.location.search).get(PARAM));
}

function urlFor(screen: ScreenId): string {
  const params = new URLSearchParams(window.location.search);
  params.set(PARAM, screen);
  return `${window.location.pathname}?${params.toString()}`;
}

/** A locked screen resolves to the furthest one that is open. */
function resolve(target: ScreenId, unlock: UnlockState): ScreenId {
  return isUnlocked(target, unlock) ? target : furthestUnlocked(unlock);
}

/**
 * Mirrors the wizard screen into `/generate?s=<id>` so the browser Back
 * button, a refresh and a shared link all land on the same screen.
 *
 * Nothing happens until `ready` (stores rehydrated, connections settled,
 * questions loaded): deciding earlier would see every later screen as
 * locked and bounce the person back to Survey. Returns true once the first
 * screen has been decided.
 */
export function useScreenUrlSync(ready: boolean, unlock: UnlockState): boolean {
  const screen = useWizardStore((s) => s.screen);
  const setScreen = useWizardStore((s) => s.setScreen);
  const [initialised, setInitialised] = useState(false);
  // `unlock` comes memoised from useUnlockState, so it is safe as a dependency
  // and every lock rule sees all of its fields.

  // First decision: the URL wins, then the saved screen.
  useEffect(() => {
    if (!ready || initialised) return;
    const target = resolve(readUrlScreen() ?? useWizardStore.getState().screen, unlock);
    setScreen(target);
    window.history.replaceState(null, "", urlFor(target));
    setInitialised(true);
  }, [ready, initialised, unlock, setScreen]);

  // Store → URL. A new history entry per screen makes Back step through them.
  useEffect(() => {
    if (!initialised) return;
    if (readUrlScreen() !== screen) {
      window.history.pushState(null, "", urlFor(screen));
    }
  }, [initialised, screen]);

  // URL → store (Back / Forward).
  useEffect(() => {
    if (!initialised) return;
    function onPop() {
      const fromUrl = readUrlScreen();
      if (!fromUrl) return;
      const target = resolve(fromUrl, unlock);
      if (target !== fromUrl) window.history.replaceState(null, "", urlFor(target));
      setScreen(target);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [initialised, unlock, setScreen]);

  // If the open screen becomes locked (e.g. the survey's questions failed to
  // reload), fall back rather than show a screen with nothing to work on.
  useEffect(() => {
    if (!initialised || !ready) return;
    if (!isUnlocked(screen, unlock)) {
      const target = furthestUnlocked(unlock);
      window.history.replaceState(null, "", urlFor(target));
      setScreen(target);
    }
  }, [initialised, ready, screen, unlock, setScreen]);

  return initialised;
}
