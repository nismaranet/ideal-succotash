import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import dbConnect from "@/lib/mongoose";
import { Application } from "@/models/Application";
import { redirect } from "next/navigation";
import ApplicationTable from "./ApplicationTable";
import { findPastMembersForApplications } from "@/lib/pastMembers";

export const metadata = {
  title: "Data Lowongan",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function ReviewPelamarPage() {
  const session = await getServerSession(authOptions);

  if (
    !session?.user ||
    (session.user.role !== "manager" && session.user.role !== "admin")
  ) {
    redirect("/dashboard");
  }

  await dbConnect();

  // Ambil seluruh data lamaran, urutkan dari yang terbaru (sertakan answers untuk deteksi Trucky/Steam ID eks-member)
  const applications = await Application.find()
    .select(
      "_id applicant.name applicant.discordId lowonganTitle status appliedAt claimedBy.name answers",
    )
    .sort({ appliedAt: -1 })
    .lean();

  const pastMemberMap = await findPastMembersForApplications(applications as any[]);

  // Konversi ObjectId ke string agar bisa dilempar ke Client Component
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Review Pelamar</h1>
        <p className="text-muted-foreground">
          Kelola dan tinjau seluruh lamaran yang masuk ke Nismara Group.
        </p>
      </div>

      <ApplicationTable applications={formattedApplications} />
    </div>
  );
}
