import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    postgres: string;
  }
}

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const at = server.address();
      server.close(() => (at && typeof at === "object" ? resolve(at.port) : reject(new Error("No free port"))));
    });
  });

/** A throwaway Postgres with the project's own migrations. It is deleted when the tests end. */
export default async function setup(project: TestProject) {
  const databaseDir = await mkdtemp(join(tmpdir(), "tailpop-pg-"));
  const port = await freePort();
  const server = new EmbeddedPostgres({
    databaseDir, port, user: "test", password: "test", persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => undefined,
  });
  await server.initialise();
  await server.start();
  const client = server.getPgClient("postgres", "127.0.0.1");
  await client.connect();
  const journal = JSON.parse(await readFile("lib/db/migrations/meta/_journal.json", "utf8")) as { entries: { tag: string }[] };
  for (const { tag } of journal.entries) await client.query(await readFile(`lib/db/migrations/${tag}.sql`, "utf8"));
  await client.end();
  project.provide("postgres", `postgresql://test:test@127.0.0.1:${port}/postgres`);
  return async () => {
    await server.stop();
    await rm(databaseDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };
}
