import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import clientPromise from "@/lib/mongodb";
import { serializePastMember } from "@/lib/pastMembers";
import { getRecruitmentAccess } from "@/lib/recruitmentAuth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function escapeRegex(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.discordId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const access = await getRecruitmentAccess(
      String(session.user.discordId),
      session.user.role
    );
    if (!access.canAccessGeneralAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const url = new URL(req.url);
    const q = (url.searchParams.get("q") || "").trim();
    const status = (url.searchParams.get("status") || "").trim().toUpperCase();
    const hrFlag = (url.searchParams.get("hrFlag") || "").trim().toUpperCase();
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") || 100)));

    const client = await clientPromise;
    const db = client.db();

    const filter: Record<string, any> = {};
    if (["ON_HOLD", "PURGED", "RESTORED"].includes(status)) {
      filter.status = status;
    }
    if (["NONE", "WATCH", "BLACKLIST"].includes(hrFlag)) {
      filter.hrFlag = hrFlag;
    }
    if (q) {
      const rx = new RegExp(escapeRegex(q), "i");
      filter.$or = [
        { name: rx },
        { truckyName: rx },
        { email: rx },
        { discordId: rx },
        { previousDiscordIds: rx },
        { truckyId: rx },
        { steamId: rx },
        { truckersmpId: rx },
      ];
    }

    const [docs, total, onHold, purged, restored, flagged] = await Promise.all([
      db
        .collection("pastmembers")
        .find(filter)
        .sort({ lastLeftAt: -1 })
        .limit(limit)
        .toArray(),
      db.collection("pastmembers").countDocuments(filter),
      db.collection("pastmembers").countDocuments({ status: "ON_HOLD" }),
      db.collection("pastmembers").countDocuments({ status: "PURGED" }),
      db.collection("pastmembers").countDocuments({ status: "RESTORED" }),
      db.collection("pastmembers").countDocuments({
        hrFlag: { $in: ["WATCH", "BLACKLIST"] },
      }),
    ]);

    return NextResponse.json(
      {
        success: true,
        total,
        stats: { onHold, purged, restored, flagged },
        items: docs.map(serializePastMember),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error: any) {
    console.error("[Karir PastMembers] GET error:", error);
    return NextResponse.json(
      { error: error?.message || "Gagal memuat arsip eks-member." },
      { status: 500 }
    );
  }
}
