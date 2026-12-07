import { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getRecruitmentAccess } from "@/lib/recruitmentAuth";

export const metadata: Metadata = {
  title: "Kelola Lowongan",
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.discordId) {
    redirect("/dashboard");
  }

  const access = await getRecruitmentAccess(
    String(session.user.discordId),
    session.user.role
  );

  // Staff of Storing fokus review lamaran saja — tidak bisa kelola/buat/edit lowongan
  if (access.manageableLowonganScopes.length === 0) {
    redirect("/dashboard/manager/applications");
  }

  return <>{children}</>;
}
