import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ResultView } from "@/components/ResultView";
import crests from "@/data/crests.json";
import photos from "@/data/photos.json";
import { resultSecret } from "@/lib/env";
import { findPicks } from "@/lib/picks";
import { loadProfiles } from "@/lib/profiles";
import { verifyResult } from "@/lib/resultToken";

// The token comes from params at request time, so this page cannot be prerendered.
export const instant = false;

function verified(token: string) {
  const secret = resultSecret();
  return secret ? verifyResult(token, secret) : null;
}

export async function generateMetadata({ params }: PageProps<"/r/[token]">): Promise<Metadata> {
  const { token } = await params;
  const result = verified(token);
  const picks = result && findPicks(result, loadProfiles());
  if (!result || !picks) return {};
  const title = `My football soul: ${result.soul}`;
  const description = `${result.soul}. Player: ${picks.player.name}, legend twin: ${picks.legend.name}, team: ${picks.team.name}. Find yours in 2 minutes.`;
  return { title, description, openGraph: { title, description }, twitter: { card: "summary_large_image", title, description } };
}

export default async function Page({ params }: PageProps<"/r/[token]">) {
  const { token } = await params;
  const result = verified(token);
  if (!result) notFound();
  // /api/chat sets fs_mine to the signature of this browser's latest result.
  const mine = (await cookies()).get("fs_mine")?.value === token.split(".")[1];
  return <ResultView result={result} profiles={loadProfiles()} token={token} photos={{ ...photos, ...crests }} mine={mine} />;
}
