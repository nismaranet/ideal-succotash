import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getRecruitmentAccess, toRecruitmentNavAccess } from "@/lib/recruitmentAuth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.discordId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await getRecruitmentAccess(
      String(session.user.discordId),
      session.user.role
    );

    return NextResponse.json(
      {
        success: true,
        access: {
          ...toRecruitmentNavAccess(access),
          manageableLowonganScopes: access.manageableLowonganScopes,
          reviewableApplicationScopes: access.reviewableApplicationScopes,
        },
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err: any) {
    console.error("GET /api/recruitment/access error:", err);
    return NextResponse.json(
      { error: err?.message || "Gagal memuat hak akses rekrutmen." },
      { status: 500 }
    );
  }
}
