import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/mongoose";
import { Lowongan } from "@/models/Lowongan";
import {
  getRecruitmentAccess,
  normalizeLowonganScope,
  type RecruitmentScope,
} from "@/lib/recruitmentAuth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await dbConnect();
    const lowongan = await Lowongan.findById(id).lean();
    if (!lowongan) {
      return NextResponse.json({ error: "Lowongan tidak ditemukan" }, { status: 404 });
    }

    const { searchParams } = new URL(req.url);
    if (searchParams.get("manage") === "1") {
      const session = await getServerSession(authOptions);
      if (!session?.user?.discordId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const access = await getRecruitmentAccess(
        String(session.user.discordId),
        session.user.role
      );
      const scope = normalizeLowonganScope((lowongan as any).accessScope);
      if (!access.manageableLowonganScopes.includes(scope)) {
        return NextResponse.json(
          { error: "Anda tidak memiliki izin mengelola lowongan ini." },
          { status: 403 }
        );
      }
    }

    return NextResponse.json(lowongan, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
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
        { error: "Anda tidak memiliki izin mengubah lowongan." },
        { status: 403 }
      );
    }

    const body = await req.json();

    if (!body.title || !body.division || !body.roleType || !body.description || !body.slug) {
      return NextResponse.json({ error: "Data wajib tidak lengkap" }, { status: 400 });
    }

    await dbConnect();

    const targetLowongan = await Lowongan.findById(id).lean();
    if (!targetLowongan) {
      return NextResponse.json({ error: "Lowongan tidak ditemukan" }, { status: 404 });
    }

    const currentScope = normalizeLowonganScope((targetLowongan as any).accessScope);
    if (!access.manageableLowonganScopes.includes(currentScope)) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin mengubah lowongan milik divisi ini." },
        { status: 403 }
      );
    }

    let nextScope: RecruitmentScope = currentScope;
    if (body.accessScope === "storing" || body.accessScope === "general") {
      if (access.manageableLowonganScopes.includes(body.accessScope)) {
        nextScope = body.accessScope;
      }
    }

    const rawTargetRoleId = typeof body.targetRoleId === "string" ? body.targetRoleId.trim() : "";
    let safeTargetRoleId: string | undefined = rawTargetRoleId || undefined;
    if (!access.canAccessGeneralAdmin && nextScope === "storing" && safeTargetRoleId) {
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

    // Cek slug conflict untuk dokumen SELAIN yang sedang diedit
    const existing = await Lowongan.findOne({ slug: body.slug, _id: { $ne: id } });
    if (existing) {
      return NextResponse.json(
        { error: "Slug sudah digunakan oleh lowongan lain, silakan ubah." },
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

    const updated = await Lowongan.findByIdAndUpdate(
      id,
      {
        title: body.title,
        slug: body.slug,
        accessScope: nextScope,
        division: body.division,
        roleType: body.roleType,
        type: body.type,
        location: body.location,
        status: body.status,
        description: body.description,
        deadline: body.deadline ? new Date(body.deadline) : undefined,
        requirements: requirementsArray,
        targetRoleId: safeTargetRoleId,
        updatedBy: {
          name: session.user.name || "Unknown",
          discordId: String(session.user.discordId),
        },
      },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return NextResponse.json({ error: "Lowongan tidak ditemukan" }, { status: 404 });
    }

    return NextResponse.json(updated);
  } catch (error: any) {
    console.error("PUT Lowongan Error:", error);
    return NextResponse.json(
      { error: error.message || "Gagal mengupdate lowongan" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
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
        { error: "Anda tidak memiliki izin menghapus lowongan." },
        { status: 403 }
      );
    }

    await dbConnect();

    const targetLowongan = await Lowongan.findById(id).lean();
    if (!targetLowongan) {
      return NextResponse.json({ error: "Lowongan tidak ditemukan" }, { status: 404 });
    }

    const currentScope = normalizeLowonganScope((targetLowongan as any).accessScope);
    if (!access.manageableLowonganScopes.includes(currentScope)) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin menghapus lowongan milik divisi ini." },
        { status: 403 }
      );
    }

    await Lowongan.findByIdAndDelete(id);

    return NextResponse.json({ success: true, message: "Lowongan berhasil dihapus" });
  } catch (error: any) {
    console.error("DELETE Lowongan Error:", error);
    return NextResponse.json(
      { error: error.message || "Gagal menghapus lowongan" },
      { status: 500 }
    );
  }
}
