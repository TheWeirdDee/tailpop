"use client";

import { copy } from "@/content/copy";

export default function Failed({ reset }: { reset: () => void }) {
  return (
    <div className="wrap page">
      <h1>{copy.runs.unreachable}</h1>
      <p className="lede">{copy.errors.unexpected}</p>
      <button type="button" className="btn btn-go mt-8" onClick={reset}>{copy.errors.retry}</button>
    </div>
  );
}
