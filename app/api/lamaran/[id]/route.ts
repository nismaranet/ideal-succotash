import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/mongoose";
import { Application } from "@/models/Application";
import { Lowongan } from "@/models/Lowongan";
import {
  extractApplicantIdentifiers,
  findPastMemberMatches,
} from "@/lib/pastMembers";
import {
  getRecruitmentAccess,
  normalizeLowonganScope,
} from "@/lib/recruitmentAuth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.discordId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await dbConnect();
    const lamaranId = (await params).id;

    const application = await Application.findById(lamaranId).lean();

    if (!application) {
      return NextResponse.json({ error: "Lamaran tidak ditemukan" }, { status: 404 });
    }

    const parentLowongan = await Lowongan.findById(application.lowonganId)
      .select("accessScope division title")
      .lean();
    const lowonganScope = normalizeLowonganScope((parentLowongan as any)?.accessScope);

    const access = await getRecruitmentAccess(
      String(session.user.discordId),
      session.user.role
    );
    const canReview = access.reviewableApplicationScopes.includes(lowonganScope);
    const isApplicantOwner =
      String(application.applicant.discordId) === String(session.user.discordId);

    if (!canReview && !isApplicantOwner) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    let pastMemberMatches: Awaited<ReturnType<typeof findPastMemberMatches>> = [];
    let extractedIdentifiers = null;

    if (canReview && access.canAccessGeneralAdmin) {
      extractedIdentifiers = extractApplicantIdentifiers(application.answers);
      pastMemberMatches = await findPastMemberMatches({
        discordId: application.applicant?.discordId,
        truckyId: extractedIdentifiers.truckyId,
        truckyName: extractedIdentifiers.truckyName,
        steamId: extractedIdentifiers.steamId,
        truckersmpId: extractedIdentifiers.truckersmpId,
      });
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          ...application,
          discordGuildId: process.env.DISCORD_GUILD_ID,
          lowonganScope,
          canReview,
          canViewPastMembers: canReview && access.canAccessGeneralAdmin,
          ...(canReview && access.canAccessGeneralAdmin
            ? { pastMemberMatches, extractedIdentifiers }
            : {}),
        },
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error: any) {
    console.error("GET Lamaran Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.discordId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { action, payload } = body;

    await dbConnect();
    const lamaranId = (await params).id;

    const application = await Application.findById(lamaranId);
    if (!application) {
      return NextResponse.json({ error: "Lamaran tidak ditemukan" }, { status: 404 });
    }

    const parentLowongan = await Lowongan.findById(application.lowonganId)
      .select("accessScope")
      .lean();
    const lowonganScope = normalizeLowonganScope((parentLowongan as any)?.accessScope);

    const access = await getRecruitmentAccess(
      String(session.user.discordId),
      session.user.role
    );
    if (!access.reviewableApplicationScopes.includes(lowonganScope)) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin memproses lamaran divisi ini." },
        { status: 403 }
      );
    }

    // Helper untuk mengirim pesan via Bot Discord
    const sendDiscordMessage = async (channelId: string, content: string) => {
      if (!process.env.DISCORD_BOT_TOKEN) return;
      try {
        await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
          method: "POST",
          headers: {
            Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ content }),
        });
      } catch (err) {
        console.error("Gagal mengirim pesan Discord:", err);
      }
    };

    const handlerLabel =
      lowonganScope === "storing" ? "Tim Rekrutmen Divisi Storing" : "manajer";

    if (action === "CLAIM") {
      if (application.status !== "Pending") {
        return NextResponse.json(
          { error: "Lamaran sudah diklaim atau diproses" },
          { status: 400 }
        );
      }

      application.claimedBy = {
        discordId: String(session.user.discordId),
        name: session.user.name || (lowonganScope === "storing" ? "Staff Storing" : "Manager"),
      };
      application.status = "Reviewed";
      await application.save();

      if (application.discordChannelId) {
        const msg = `Halo <@${application.applicant.discordId}>! Lamaran Anda telah diterima dan saat ini sedang ditangani oleh <@${session.user.discordId}>. Silakan tunggu instruksi selanjutnya atau gunakan channel ini untuk bertanya kepada ${handlerLabel}.`;
        await sendDiscordMessage(application.discordChannelId, msg);
      }

      return NextResponse.json({ success: true, data: application });
    }

    if (action === "TAKEOVER") {
      if (application.status !== "Reviewed") {
        return NextResponse.json(
          { error: "Hanya lamaran yang sedang direview yang bisa diambil alih" },
          { status: 400 }
        );
      }
      if (!payload || !payload.reason) {
        return NextResponse.json({ error: "Alasan takeover wajib diisi" }, { status: 400 });
      }

      application.claimedBy = {
        discordId: String(session.user.discordId),
        name: session.user.name || (lowonganScope === "storing" ? "Staff Storing" : "Manager"),
      };
      await application.save();

      if (application.discordChannelId) {
        const msg = `⚠️ **Pemberitahuan**: Penanganan lamaran ini telah diambil alih oleh <@${session.user.discordId}>.\n**Alasan**: ${payload.reason}`;
        await sendDiscordMessage(application.discordChannelId, msg);
      }

      return NextResponse.json({ success: true, data: application });
    }

    if (action === "EDIT_ANSWERS") {
      if (application.claimedBy?.discordId !== String(session.user.discordId)) {
        return NextResponse.json(
          { error: "Anda tidak berhak mengedit lamaran ini" },
          { status: 403 }
        );
      }
      if (!payload || !payload.answers) {
        return NextResponse.json({ error: "Data jawaban tidak valid" }, { status: 400 });
      }
      application.answers = payload.answers;
      await application.save();
      return NextResponse.json({ success: true, data: application });
    }

    if (action === "ACCEPT" || action === "REJECT") {
      if (application.claimedBy?.discordId !== String(session.user.discordId)) {
        return NextResponse.json(
          { error: "Anda tidak berhak memproses lamaran ini" },
          { status: 403 }
        );
      }
      if (!payload || !payload.reason) {
        return NextResponse.json({ error: "Alasan wajib diisi" }, { status: 400 });
      }
      application.status = action === "ACCEPT" ? "Accepted" : "Rejected";
      application.reason = payload.reason;
      await application.save();

      // Penerimaan tetap manual: hanya ubah status + kirim pengumuman di channel interview
      if (application.discordChannelId) {
        const title =
          action === "ACCEPT"
            ? "🎉 SELAMAT! LAMARAN DITERIMA"
            : "❌ MOHON MAAF, LAMARAN DITOLAK";
        const msg = `<@${application.applicant.discordId}>\n**${title}**\n\n**Keputusan oleh:** <@${session.user.discordId}>\n**Catatan Tambahan:** ${payload.reason}`;
        await sendDiscordMessage(application.discordChannelId, msg);
      }

      return NextResponse.json({ success: true, data: application });
    }

    return NextResponse.json({ error: "Aksi tidak dikenali" }, { status: 400 });
  } catch (error: any) {
    console.error("PUT Lamaran Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
