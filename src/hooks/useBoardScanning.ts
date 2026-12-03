import { useEffect, useState, type RefObject } from "react";

const targetSelector = "button[data-scan-target]:enabled:not([aria-disabled=true])";

function isAvailable(button: HTMLButtonElement) {
  return button.matches(targetSelector) && !button.closest("[hidden], [inert], [aria-hidden=true]");
}

export function useBoardScanning(
  boardRef: RefObject<HTMLElement | null>, enabled: boolean, intervalMs: number, page: string,
) {
  const [running, setRunning] = useState(false);
  const [restart, setRestart] = useState(0);

  useEffect(() => {
    if (!enabled) setRunning(false);
  }, [enabled]);

  useEffect(() => {
    if (!boardRef.current || !enabled || !running) return;
    const board = boardRef.current;

    let highlighted: HTMLButtonElement | undefined;

    function clearHighlight() {
      if (highlighted) delete highlighted.dataset.scanHighlighted;
    }

    function advance() {
      const available = Array.from(board.querySelectorAll<HTMLButtonElement>(targetSelector)).filter(isAvailable);
      const targets = [
        ...available.filter((button) => button.dataset.scanTarget === "card"),
        ...available.filter((button) => button.dataset.scanTarget !== "card"),
      ];
      const previous = highlighted ? targets.indexOf(highlighted) : -1;
      clearHighlight();
      highlighted = targets.length ? targets[(previous + 1) % targets.length] : undefined;
      if (highlighted) {
        highlighted.dataset.scanHighlighted = "true";
        highlighted.focus({ preventScroll: true });
        highlighted.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      }
    }

    function pause() {
      setRunning(false);
    }

    function press(event: KeyboardEvent) {
      if (event.key === "Tab") {
        pause();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        pause();
        return;
      }
      if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
        (event.key !== "Enter" && event.key !== " ")) return;

      event.preventDefault();
      if (!event.repeat && highlighted && board.contains(highlighted) && isAvailable(highlighted)) {
        highlighted.click();
      }
    }

    function focusMoved(event: FocusEvent) {
      if (event.target instanceof HTMLElement &&
        (!board.contains(event.target) || event.target.matches("input, select, textarea, [contenteditable=true]"))) pause();
    }

    function pointerUsed(event: PointerEvent) {
      if (event.target instanceof Element && !event.target.closest("[data-scan-command]")) pause();
    }

    function visibilityChanged() {
      if (document.visibilityState === "hidden") pause();
    }

    const first = window.requestAnimationFrame(advance);
    const timer = window.setInterval(advance, intervalMs);
    board.addEventListener("keydown", press, true);
    board.addEventListener("pointerdown", pointerUsed, true);
    document.addEventListener("focusin", focusMoved);
    document.addEventListener("visibilitychange", visibilityChanged);
    window.addEventListener("blur", pause);

    return () => {
      window.cancelAnimationFrame(first);
      window.clearInterval(timer);
      board.removeEventListener("keydown", press, true);
      board.removeEventListener("pointerdown", pointerUsed, true);
      document.removeEventListener("focusin", focusMoved);
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.removeEventListener("blur", pause);
      clearHighlight();
    };
  }, [boardRef, enabled, intervalMs, page, restart, running]);

  return {
    running: enabled && running,
    pause: () => setRunning(false),
    start: () => {
      setRunning(true);
      setRestart((current) => current + 1);
    },
  };
}
