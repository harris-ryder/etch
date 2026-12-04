"use client";

import { useSyncExternalStore } from "react";

/** How dreams are turned into drawings. Sent with every dream; kept in this browser. */
export interface Algorithm {
  /** Draw for a pocket-sized screen: a simpler picture, enlarged to fill the screen. */
  pocket: boolean;
  /** Go over the firm pencil lines several times so that they read darker. */
  press: boolean;
}

const DEFAULTS: Algorithm = { pocket: false, press: false };
const KEY = "etch-algorithm";
const listeners = new Set<() => void>();
let current: Algorithm | null = null;

/** The options as they stand now. Safe to call outside React, as a dream is sent. */
export function readAlgorithm(): Algorithm {
  if (current) return current;
  try {
    current = { ...DEFAULTS, ...(JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<Algorithm>) };
  } catch {
    // Private windows and blocked storage: the options still work, they just are not remembered.
    current = DEFAULTS;
  }
  return current;
}

export function setAlgorithm(change: Partial<Algorithm>): void {
  current = { ...readAlgorithm(), ...change };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Not remembered; see above.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The options, re-rendering when they change. */
export function useAlgorithm(): Algorithm {
  return useSyncExternalStore(subscribe, readAlgorithm, () => DEFAULTS);
}
