/** Makes the workspace whose runs are public. Prints its id, and its key once. */
import { createHash, randomBytes } from "node:crypto";
import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const id = `ws_${randomBytes(8).toString("hex")}`;
const key = randomBytes(32).toString("base64url");
await neon(url)`insert into workspace (id, key_hash) values (${id}, ${createHash("sha256").update(key).digest("hex")})`;
process.stdout.write(`TAILPOP_PUBLIC_WORKSPACE=${id}\nEdit link: /new#key=${key}\n`);
