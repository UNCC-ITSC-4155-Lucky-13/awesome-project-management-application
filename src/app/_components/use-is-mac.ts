"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

function detectMac() {
  const nav = navigator as Navigator & {
    userAgentData?: { platform?: string };
  };
  const platform = nav.userAgentData?.platform ?? nav.platform;
  return /mac|iphone|ipad|ipod/i.test(platform || nav.userAgent);
}

/**
 * Whether the viewer is on an Apple device, for showing ⌘ instead of Ctrl.
 * The server render assumes not, then the client corrects it after hydrating.
 */
export function useIsMac() {
  return useSyncExternalStore(subscribe, detectMac, () => false);
}
