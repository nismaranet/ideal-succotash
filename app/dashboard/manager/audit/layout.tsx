import { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getRecruitmentAccess } from "@/lib/recruitmentAuth";

export const metadata: Metadata = {
  title: "Audit User",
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

  if (!access.canAccessGeneralAdmin) {
    redirect("/dashboard/manager");
  }

  return <>{children}</>;
}
