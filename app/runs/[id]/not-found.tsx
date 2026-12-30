import Link from "next/link";
import { Page } from "@/components/ui";
import { copy } from "@/content/copy";

export default function Missing() {
  return (
    <Page title={copy.runs.notFound}>
      <Link className="btn btn-go" href="/runs">{copy.runs.title}</Link>
    </Page>
  );
}
