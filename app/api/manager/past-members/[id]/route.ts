import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { ObjectId } from "mongodb";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import clientPromise from "@/lib/mongodb";
import { serializePastMember } from "@/lib/pastMembers";
import { getRecruitmentAccess } from "@/lib/recruitmentAuth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "ID arsip tidak valid." }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const hrFlag = String(body.hrFlag || "NONE").toUpperCase();
    if (!["NONE", "WATCH", "BLACKLIST"].includes(hrFlag)) {
      return NextResponse.json({ error: "Penanda HR tidak valid." }, { status: 400 });
    }

    const hrNote =
      typeof body.hrNote === "string" ? body.hrNote.trim().slice(0, 1000) : null;
    const now = new Date();
    const actorDiscordId = session.user.discordId ? String(session.user.discordId) : null;
    const actorName = session.user.name || "Manajer";

    const client = await clientPromise;
    const db = client.db();

    const updated = await db.collection("pastmembers").findOneAndUpdate(
      { _id: new ObjectId(id) },
      {
        $set: {
          hrFlag,
          hrNote: hrNote || null,
          hrUpdatedByDiscordId: actorDiscordId,
          hrUpdatedByName: actorName,
          hrUpdatedAt: now,
          updatedAt: now,
        },
        $push: {
          events: {
            type: "NOTE",
            reason: `HR_FLAG_${hrFlag}`,
            occurredAt: now,
            actorDiscordId,
            actorName,
            method: "KARIR_MANAGER",
            note: hrNote || `Penanda HR diubah menjadi ${hrFlag}`,
            snapshotPenaltyPoints: 0,
            snapshotDistanceKm: 0,
            snapshotBalanceNC: 0,
          } as any,
        },
      },
      { returnDocument: "after" }
    );

    if (!updated) {
      return NextResponse.json(
        { error: "Data eks-member tidak ditemukan." },
        { status: 404 }
      );
    }

    revalidatePath("/dashboard/manager/past-members");
    revalidatePath("/dashboard/manager/applications");

    return NextResponse.json(
      {
        success: true,
        item: serializePastMember(updated),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error: any) {
    console.error("[Karir PastMembers] PATCH error:", error);
    return NextResponse.json(
      { error: error?.message || "Gagal memperbarui catatan HR." },
      { status: 500 }
    );
  }
}
