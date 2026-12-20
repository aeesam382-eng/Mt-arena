import Link from "next/link";
import { notFound } from "next/navigation";

const communities: Record<string, { name: string; description: string }> = {
  "pubg-mobile": { name: "PUBG MOBILE", description: "Enter the PUBG MOBILE community on MT ARENA." },
  "free-fire": { name: "FREE FIRE", description: "Enter the FREE FIRE community on MT ARENA." },
  "call-of-duty-mobile": { name: "CALL OF DUTY MOBILE", description: "Enter the Call of Duty Mobile community on MT ARENA." },
  roblox: { name: "ROBLOX", description: "Enter the ROBLOX community on MT ARENA." },
  fortnite: { name: "FORTNITE", description: "Enter the FORTNITE community on MT ARENA." },
};

export default function CommunityPage({ params }: { params: { slug: string } }) {
  const community = communities[params.slug];
  if (!community) notFound();

  return (
    <main className="community-page">
      <Link href="/" draggable={false} className="community-back">← Back to home</Link>
      <p className="community-kicker">MT ARENA · GAME COMMUNITY</p>
      <h1>{community.name}</h1>
      <p>{community.description}</p>
      <Link href="/" draggable={false} className="community-home-link">Return to homepage</Link>
    </main>
  );
}
