import { useContext, useLayoutEffect, useRef } from "react";
import { useLocation, UNSAFE_DataRouterStateContext } from "react-router-dom";

export const FORM_PAGE_TRANSITION_MS = 400;

export function usePendingFormLocation() {
  const { pathname } = useLocation();
  const state = useContext(UNSAFE_DataRouterStateContext);
  const pending = state?.navigation.location;
  const committedPath = state?.location.pathname ?? pathname;
  return pending && pending.pathname !== committedPath ? pending : undefined;
}

/** Ease the resize of the persistent form container when a loaded page replaces the skeleton. */
export function useFormPageHeight(page: string, pending: boolean, enabled = true) {
  const ref = useRef<HTMLDivElement>(null);
  const outgoing = useRef<{ page: string; height: number } | null>(null);
  const animation = useRef<Animation | null>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    if (pending && enabled) {
      outgoing.current ??= { page, height: element.getBoundingClientRect().height };
      if (animation.current?.playState === "running") animation.current.pause();
      return;
    }

    const previous = outgoing.current;
    outgoing.current = null;
    animation.current?.cancel();
    animation.current = null;
    if (!previous || previous.page === page || !enabled || !element.animate ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const height = element.getBoundingClientRect().height;
    if (previous.height === height) return;
    const frame = (height: number) => ({ height: `${height}px`, flexBasis: "auto", flexGrow: 0, flexShrink: 0, overflow: "clip" });
    animation.current = element.animate([frame(previous.height), frame(height)], { duration: 220, easing: "ease-out", fill: "backwards" });
  }, [page, pending, enabled]);

  useLayoutEffect(() => () => animation.current?.cancel(), []);
  return ref;
}

/** Keep the shared skeleton visible on fast route changes, and release superseded loads. */
export function waitForFormPageTransition(signal: AbortSignal) {
  return new Promise<void>(resolve => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const finish = () => {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = window.setTimeout(finish, FORM_PAGE_TRANSITION_MS);
    signal.addEventListener("abort", finish, { once: true });
  });
}
