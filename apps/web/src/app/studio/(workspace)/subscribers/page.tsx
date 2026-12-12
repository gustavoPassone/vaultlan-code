import { StudioSubscribers } from "@/components/studio/subscribers";
import { studioSession } from "@/lib/studio-session";

export default async function SubscribersPage() {
  await studioSession();
  return <div className="studio-page"><StudioSubscribers /></div>;
}
