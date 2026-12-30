import type { Metadata } from "next";
import { z } from "zod";
import { Notice, Page, Section, Table } from "@/components/ui";
import { copy } from "@/content/copy";
import { exampleRecords, findRecord } from "@/lib/db/read";
import { records } from "@/lib/records";
import { currentWorkspace, publicWorkspace } from "@/lib/server/auth";

export const metadata: Metadata = { title: copy.records.title };

interface Shape {
  type?: string | string[];
  enum?: unknown[];
  const?: unknown;
  format?: string;
  properties?: Record<string, Shape>;
  items?: Shape;
  anyOf?: Shape[];
  oneOf?: Shape[];
  minimum?: number;
  maximum?: number;
}

function typeOf(s: Shape): string {
  if (s.enum) return s.enum.join(" | ");
  if (s.const !== undefined) return String(s.const);
  const any = s.anyOf ?? s.oneOf;
  if (any) return any.map(typeOf).join(" or ");
  if (s.type === "array") return `list of ${s.items ? typeOf(s.items) : "values"}`;
  if (s.type === "object") return s.properties ? `{ ${Object.entries(s.properties).map(([k, v]) => `${k}: ${typeOf(v)}`).join(", ")} }` : "key and value pairs";
  const limits = [s.minimum !== undefined && s.minimum > -1e9 && `from ${s.minimum}`, s.maximum !== undefined && s.maximum < 1e9 && `to ${s.maximum}`].filter(Boolean).join(" ");
  return [s.format === "date-time" ? "date and time" : s.format === "uri" ? "https address" : s.type, limits].filter(Boolean).join(", ");
}

const Json = ({ value }: { value: unknown }) => <pre className="mono max-h-96 overflow-auto border border-soft bg-s1 p-4 text-[13px] whitespace-pre-wrap break-words">{JSON.stringify(value, null, 2)}</pre>;

export default async function Records({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const id = (await searchParams).id?.trim();
  const spaces = [publicWorkspace(), (await currentWorkspace()) ?? publicWorkspace()];
  const [found, examples] = await Promise.all([id ? findRecord(id, spaces) : null, exampleRecords(publicWorkspace())]);
  const say = copy.records;
  return (
    <Page title={say.title} lede={say.lede}>
      <div className="grid gap-5">
        <form className="flex flex-wrap items-end gap-3">
          <label className="field min-w-64 flex-1"><span>{say.search}</span><input className="input mono" name="id" defaultValue={id ?? ""} /></label>
          <button type="submit" className="btn btn-go">{say.find}</button>
        </form>
        {id && (found ? <div><p className="mono mb-2">{found.schema}</p><Json value={found.data} /></div> : <Notice>{say.missing}</Notice>)}
        <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label={say.title}>{Object.keys(records).map((name) => <a key={name} className="mono text-[15px]" href={`#${name}`}>{name}</a>)}</nav>
      </div>
      {Object.entries(records).map(([name, schema]) => {
        const shape = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as Shape;
        const example = schema.safeParse(examples[name]).data;
        return (
          <Section key={name} title={name} id={name}>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Table label={name} head={say.columns} rows={Object.entries(shape.properties ?? {}).map(([field, s]) => [<span key="f" className="mono text-[15px]">{field}</span>, <span key="t" className="break-words text-ink2">{typeOf(s)}</span>])} />
              <div><p className="hint mb-2">{example ? say.example : say.noExample}</p>{example ? <Json value={example} /> : null}</div>
            </div>
          </Section>
        );
      })}
    </Page>
  );
}
