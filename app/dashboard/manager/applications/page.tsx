import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/mongoose";
import { Application } from "@/models/Application";
import { Lowongan } from "@/models/Lowongan";
import { redirect } from "next/navigation";
import ApplicationTable from "./ApplicationTable";
import { findPastMembersForApplications } from "@/lib/pastMembers";
import {
  buildScopeQueryFilter,
  getRecruitmentAccess,
} from "@/lib/recruitmentAuth";

export const metadata = {
  title: "Review Pelamar",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function ReviewPelamarPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.discordId) {
    redirect("/dashboard");
  }

  const access = await getRecruitmentAccess(
    String(session.user.discordId),
    session.user.role
  );

  if (access.reviewableApplicationScopes.length === 0) {
    redirect("/dashboard");
  }

  await dbConnect();

  const scopeFilter = buildScopeQueryFilter(access.reviewableApplicationScopes);
  const allowedLowongans = await Lowongan.find(scopeFilter).select("_id").lean();
  const allowedIds = allowedLowongans.map((l: any) => l._id);

  const applications = await Application.find({ lowonganId: { $in: allowedIds } })
    .select(
      "_id applicant.name applicant.discordId lowonganTitle status appliedAt claimedBy.name answers"
    )
    .sort({ appliedAt: -1 })
    .lean();

  const pastMemberMap = access.canAccessGeneralAdmin
    ? await findPastMembersForApplications(applications as any[])
    : new Map();

  const formattedApplications = applications.map((app: any) => {
    const idStr = app._id.toString();
    return {
      _id: idStr,
      applicant: app.applicant,
      lowonganTitle: app.lowonganTitle,
      status: app.status,
      appliedAt: app.appliedAt.toISOString(),
      claimedBy: app.claimedBy,
      pastMember: pastMemberMap.get(idStr) || null,
    };
  });

  const isStoringOnly = !access.canAccessGeneralAdmin;

  return (
    <div className="space-y-6">
      <div className="flex flex-col space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">
          {isStoringOnly ? "Review Pelamar Divisi Storing" : "Review Pelamar"}
        </h1>
        <p className="text-muted-foreground">
          {isStoringOnly
            ? "Kelola, klaim, wawancara, dan putuskan lamaran yang masuk khusus Divisi Storing Unit."
            : "Kelola dan tinjau lamaran yang masuk sesuai ruang lingkup divisi Anda."}
        </p>
      </div>

      <ApplicationTable applications={formattedApplications} />
    </div>
  );
}
