import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/mongoose";
import { Lowongan } from "@/models/Lowongan";
import {
  buildScopeQueryFilter,
  getRecruitmentAccess,
  type RecruitmentScope,
} from "@/lib/recruitmentAuth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: Request) {
  try {
    await dbConnect();
    const { searchParams } = new URL(req.url);
    const isManageView = searchParams.get("manage") === "1";

    if (isManageView) {
      const session = await getServerSession(authOptions);
      if (!session?.user?.discordId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const access = await getRecruitmentAccess(
        String(session.user.discordId),
        session.user.role
      );
      if (access.manageableLowonganScopes.length === 0) {
        return NextResponse.json(
          { error: "Anda tidak memiliki izin untuk mengelola lowongan." },
          { status: 403 }
        );
      }

      const scopeFilter = buildScopeQueryFilter(access.manageableLowonganScopes);
      const lowongan = await Lowongan.find(scopeFilter).sort({ createdAt: -1 }).lean();
      return NextResponse.json(lowongan, {
        headers: { "Cache-Control": "no-store, max-age=0" },
      });
    }

    // Publik: tampilkan semua lowongan (halaman publik memfilter status === "Open")
    const lowongan = await Lowongan.find().sort({ createdAt: -1 }).lean();
    return NextResponse.json(lowongan, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    console.error("GET Lowongan Error:", error);
    return NextResponse.json({ error: "Gagal mengambil data lowongan" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.discordId) {
      return NextResponse.json({ error: "Tidak memiliki akses (Unauthorized)" }, { status: 401 });
    }

    const access = await getRecruitmentAccess(
      String(session.user.discordId),
      session.user.role
    );

    if (access.manageableLowonganScopes.length === 0) {
      return NextResponse.json(
        { error: "Hanya Manager, Head of Storing, atau Owner yang dapat membuat lowongan." },
        { status: 403 }
      );
    }

    const body = await req.json();

    if (!body.title || !body.division || !body.roleType || !body.description || !body.slug) {
      return NextResponse.json(
        { error: "Data wajib tidak lengkap (termasuk Slug)" },
        { status: 400 }
      );
    }

    // Tentukan scope pengelola lowongan secara aman
    let accessScope: RecruitmentScope;
    if (access.manageableLowonganScopes.length === 1) {
      accessScope = access.manageableLowonganScopes[0];
    } else {
      accessScope = body.accessScope === "storing" ? "storing" : "general";
    }

    // Jika pure Head of Storing, batasi targetRoleId hanya ke role Divisi Storing
    const rawTargetRoleId = typeof body.targetRoleId === "string" ? body.targetRoleId.trim() : "";
    let safeTargetRoleId: string | undefined = rawTargetRoleId || undefined;
    if (!access.canAccessGeneralAdmin && accessScope === "storing" && safeTargetRoleId) {
      const allowedStoringRoles = [
        access.storingRoleIds.headRoleId,
        access.storingRoleIds.staffRoleId,
        access.storingRoleIds.memberRoleId,
      ].filter(Boolean);
      if (allowedStoringRoles.length > 0 && !allowedStoringRoles.includes(safeTargetRoleId)) {
        return NextResponse.json(
          { error: "Role Discord target hanya diperbolehkan untuk role Divisi Storing Unit." },
          { status: 403 }
        );
      }
    }

    await dbConnect();

    const existing = await Lowongan.findOne({ slug: body.slug });
    if (existing) {
      return NextResponse.json(
        { error: "Slug sudah digunakan, silakan gunakan slug lain." },
        { status: 400 }
      );
    }

    let requirementsArray: string[] = [];
    if (typeof body.requirements === "string") {
      requirementsArray = body.requirements
        .split("\n")
        .map((r: string) => r.trim())
        .filter((r: string) => r.length > 0);
    } else if (Array.isArray(body.requirements)) {
      requirementsArray = body.requirements;
    }

    const lowonganBaru = await Lowongan.create({
      title: body.title,
      slug: body.slug,
      accessScope,
      division: body.division,
      roleType: body.roleType,
      description: body.description,
      requirements: requirementsArray,
      location: body.location || "Remote",
      type: body.type || "Casual",
      status: body.status || "Draft",
      deadline: body.deadline ? new Date(body.deadline) : undefined,
      targetRoleId: safeTargetRoleId,
      createdBy: {
        name: session.user.name || "Unknown",
        discordId: String(session.user.discordId),
      },
    });

    return NextResponse.json(lowonganBaru, { status: 201 });
  } catch (error: any) {
    console.error("POST Lowongan Error:", error);
    return NextResponse.json(
      { error: error.message || "Terjadi kesalahan internal peladen" },
      { status: 500 }
    );
  }
}
