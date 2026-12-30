import Link from "next/link";
import { Page } from "@/components/ui";
import { copy } from "@/content/copy";

export default function Missing() {
  return (
    <Page title={copy.errors.noPage}>
      <Link className="btn btn-go" href="/">{copy.site.name}</Link>
    </Page>
  );
}
