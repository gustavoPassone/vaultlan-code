import { StudioMedia } from "@/components/studio/media-library";
import { studioSession } from "@/lib/studio-session";

export default async function StudioMediaPage() {
  await studioSession();
  return <div className="studio-page"><StudioMedia /></div>;
}
