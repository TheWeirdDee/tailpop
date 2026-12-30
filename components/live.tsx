"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Redraws the page from the store whenever the run writes an event. The browser reconnects by itself. */
export function Live({ runId }: { runId: string }) {
  const router = useRouter();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const redraw = () => {
      timer ??= setTimeout(() => {
        timer = null;
        router.refresh();
      }, 600);
    };
    const source = new EventSource(`/api/runs/${runId}/events`);
    source.onmessage = redraw;
    source.addEventListener("done", () => {
      source.close();
      redraw();
    });
    return () => {
      source.close();
      if (timer) clearTimeout(timer);
    };
  }, [runId, router]);
  return null;
}

/** For a line a person sent back after the run had finished, when there is no stream to follow. */
export function Watch() {
  const router = useRouter();
  useEffect(() => {
    const again = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(again);
  }, [router]);
  return null;
}
