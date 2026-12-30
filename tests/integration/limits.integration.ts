import { describe, expect, it } from "vitest";
import { POST as tryOne } from "@/app/api/try/route";
import { POST as makeWorkspace } from "@/app/api/workspace/route";
import { policy } from "@/config/policy";
import { reserve, SpendStop } from "@/lib/db/log";
import { post, rows, settled, world } from "./world";

const sentence = { text: "Amina sells rice.", language: "fr", slotMs: 6000 };
const together = async (n: number) => (await Promise.all(Array.from({ length: n }, () => tryOne(post(sentence), undefined)))).map((r) => r.status);
const seed = (n: number, state: string, visitor: string) =>
  rows(
    `insert into run (id, workspace_id, kind, title, rights, settings, state, cap_usd, visitor)
     select 'run_' || $2::text || g, 'ws_public', 'try', 't', '{}', '{}', $2::text, 1, $3 from generate_series(1, $1::int) g`,
    [n, state, visitor],
  );

describe("limits under requests that arrive together", () => {
  it("G3 lets exactly the allowed number of visitor runs start", async () => {
    let release = () => {};
    world.hold = new Promise((resolve) => (release = resolve));
    const answers = await together(20);
    expect(answers.filter((s) => s === 201)).toHaveLength(policy.visitor.running);
    expect(answers.filter((s) => s === 429)).toHaveLength(20 - policy.visitor.running);
    const made = await rows<{ runs: string; units: string }>("select (select count(*) from run) runs, (select count(*) from unit) units");
    expect(made[0]).toEqual({ runs: String(policy.visitor.running), units: String(policy.visitor.running) });
    release();
    await settled();
  });

  it("G3 holds the hourly limit too", async () => {
    const { visitorId } = await import("@/lib/server/auth");
    await seed(policy.visitor.takesPerHour - 1, "finished", await visitorId());
    expect((await together(10)).filter((s) => s === 201)).toHaveLength(1);
    await settled();
  });

  it("G3 counts an old run that is still working, and frees the place of one that died", async () => {
    await seed(policy.visitor.running, "running", "someone");
    await rows("update run set created_at = now() - interval '20 minutes'");
    await rows("insert into tool_call (id, run_id, data) select 'c' || id, id, '{}' from run");
    expect(await together(1)).toEqual([429]);
    await rows("update tool_call set created_at = now() - interval '11 minutes' where run_id = 'run_running1'");
    expect(await together(2)).toContain(201);
    await rows("update run set state = 'finished' where id like 'run_running%'");
    await settled();
  });

  it("stops new workspaces at the day's limit", async () => {
    await rows("insert into workspace (id, key_hash) select 'ws_' || g, 'k' || g from generate_series(1, 97) g");
    const answers = await Promise.all(Array.from({ length: 12 }, () => makeWorkspace(post({}), undefined)));
    expect(answers.filter((r) => r.status === 201)).toHaveLength(2);
  });

  it("G2 never reserves more than a run's limit", async () => {
    await seed(1, "running", "someone");
    await rows("update run set cap_usd = 0.05");
    const asked = await Promise.allSettled(Array.from({ length: 25 }, () => reserve("run_running1", "run", 0.01)));
    expect(asked.filter((r) => r.status === "fulfilled")).toHaveLength(5);
    expect(asked.flatMap((r) => (r.status === "rejected" ? [r.reason instanceof SpendStop] : []))).toEqual(Array(20).fill(true));
    expect(world.calls.voice).toEqual([]);
  });
});
