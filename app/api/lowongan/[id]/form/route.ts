import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/mongoose";
import { Lowongan } from "@/models/Lowongan";
import { getRecruitmentAccess, normalizeLowonganScope } from "@/lib/recruitmentAuth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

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
        { error: "Hanya Manager, Head of Storing, atau Owner yang dapat menyunting formulir lowongan." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const formFields = body.formFields;

    if (!Array.isArray(formFields)) {
      return NextResponse.json({ error: "Format data formulir tidak valid" }, { status: 400 });
    }

    await dbConnect();

    const targetLowongan = await Lowongan.findById(id).lean();
    if (!targetLowongan) {
      return NextResponse.json({ error: "Lowongan tidak ditemukan" }, { status: 404 });
    }

    const scope = normalizeLowonganScope((targetLowongan as any).accessScope);
    if (!access.manageableLowonganScopes.includes(scope)) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin mengubah formulir lowongan milik divisi ini." },
        { status: 403 }
      );
    }

    const updated = await Lowongan.findByIdAndUpdate(
      id,
      {
        formFields: formFields,
        "updatedBy.name": session.user.name || "Unknown",
        "updatedBy.discordId": String(session.user.discordId),
      },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return NextResponse.json({ error: "Lowongan tidak ditemukan" }, { status: 404 });
    }

    return NextResponse.json(updated);
  } catch (error: any) {
    console.error("PUT Lowongan Form Error:", error);
    return NextResponse.json(
      { error: error.message || "Gagal menyimpan formulir" },
      { status: 500 }
    );
  }
}
