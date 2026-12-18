import { constants } from "node:fs";
import { access } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

const slotCandidates = {
  transfers: [
    { filename: "globe-transfers.webm", type: "video" },
    { filename: "globe-transfers.mp4", type: "video" },
    { filename: "globe-transfers.gif", type: "image" },
  ],
  routes: [
    { filename: "globe-routes.webm", type: "video" },
    { filename: "globe-routes.mp4", type: "video" },
    { filename: "globe-routes.gif", type: "image" },
  ],
  backdrop: [
    { filename: "hero-backdrop.webp", type: "image" },
    { filename: "hero-backdrop.png", type: "image" },
    { filename: "hero-backdrop.jpg", type: "image" },
  ],
} as const;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slotParam = searchParams.get("slot") as keyof typeof slotCandidates | null;
  const candidates = (slotParam && slotCandidates[slotParam]) || slotCandidates.transfers;
  const mediaDirectory = path.join(process.cwd(), "public", "media");
  for (const candidate of candidates) {
    try {
      await access(path.join(mediaDirectory, candidate.filename), constants.R_OK);
      return Response.json({
        asset: { src: `/media/${candidate.filename}`, type: candidate.type },
      }, { headers: { "Cache-Control": "no-store" } });
    } catch (reason) {
      if (!(reason instanceof Error) || !("code" in reason) || reason.code !== "ENOENT") throw reason;
    }
  }
  return Response.json({ asset: null }, { headers: { "Cache-Control": "no-store" } });
}
