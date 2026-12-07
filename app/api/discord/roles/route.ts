import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getRecruitmentAccess } from "@/lib/recruitmentAuth";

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

    if (access.manageableLowonganScopes.length === 0) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    if (!process.env.DISCORD_BOT_TOKEN || !process.env.DISCORD_GUILD_ID) {
      return NextResponse.json({ error: "Discord credentials not configured" }, { status: 500 });
    }

    const discordRes = await fetch(
      `https://discord.com/api/v10/guilds/${process.env.DISCORD_GUILD_ID}/roles`,
      {
        method: "GET",
        headers: {
          Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}`,
        },
        cache: "no-store",
      }
    );

    if (!discordRes.ok) {
      console.error("Gagal mengambil roles discord:", await discordRes.text());
      return NextResponse.json({ error: "Gagal mengambil roles discord" }, { status: 500 });
    }

    let roles = await discordRes.json();

    // Pure Head of Storing hanya boleh memilih role Divisi Storing Unit
    if (!access.canAccessGeneralAdmin) {
      const allowedIds = new Set(
        [
          access.storingRoleIds.headRoleId,
          access.storingRoleIds.staffRoleId,
          access.storingRoleIds.memberRoleId,
        ].filter(Boolean)
      );
      roles = roles.filter((r: any) => allowedIds.has(String(r.id)));
    }

    roles.sort((a: any, b: any) => b.position - a.position);

    return NextResponse.json(
      { success: true, data: roles },
      { status: 200, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error: any) {
    console.error("GET Roles Error:", error);
    return NextResponse.json(
      { error: error.message || "Terjadi kesalahan" },
      { status: 500 }
    );
  }
}
