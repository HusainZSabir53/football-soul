import { notFound } from "next/navigation";
import { ResultView } from "@/components/ResultView";
import { resultSecret } from "@/lib/env";
import { loadProfiles } from "@/lib/profiles";
import { verifyResult } from "@/lib/resultToken";

// The token comes from params at request time, so this page cannot be prerendered.
export const instant = false;

export default async function Page({ params }: PageProps<"/r/[token]">) {
  const { token } = await params;
  const secret = resultSecret();
  const result = secret ? verifyResult(token, secret) : null;
  if (!result) notFound();
  return <ResultView result={result} profiles={loadProfiles()} token={token} />;
}
