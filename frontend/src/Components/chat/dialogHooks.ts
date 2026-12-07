import { useEffect, useMemo, useRef } from "react";
import type { RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), video[controls], audio[controls], [tabindex]:not([tabindex="-1"])';

/**
 * Keyboard for a dialog: Escape calls onEscape, Tab stays inside the dialog, and the focus goes back
 * to where it was when the dialog closes. active=false lets another dialog on top take the keyboard.
 */
export function useModalKeys(ref: RefObject<HTMLElement | null>, onEscape: () => void, active = true) {
  const onEscapeRef = useRef(onEscape);
  useEffect(() => {
    onEscapeRef.current = onEscape;
  });

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => previous?.focus();
  }, []);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const root = ref.current;
      if (!root || event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onEscapeRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const inside = root.contains(document.activeElement);
      if (event.shiftKey && (!inside || document.activeElement === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [ref, active]);
}

// Addresses waiting to be freed. In development React runs an effect's cleanup and setup again at once:
// the setup then cancels the freeing, so the address stays valid.
const pendingRevokes = new Map<string, number>();

/** A temporary address for a picked file, so the page can show it before it is sent; freed when no longer used. */
export function useObjectUrl(file: Blob | null): string | null {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => {
    if (!url) return;
    const timer = pendingRevokes.get(url);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      pendingRevokes.delete(url);
    }
    return () => {
      pendingRevokes.set(
        url,
        window.setTimeout(() => {
          URL.revokeObjectURL(url);
          pendingRevokes.delete(url);
        }, 1000),
      );
    };
  }, [url]);
  return url;
}
