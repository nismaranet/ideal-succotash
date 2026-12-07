import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getRecruitmentAccess } from "@/lib/recruitmentAuth";

export const metadata = {
  title: "Dashboard Rekrutmen",
  template: "%s - Nismara Recruitment",
};

export default async function ManagerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  if (!session?.user?.discordId) {
    redirect("/dashboard");
  }

  const access = await getRecruitmentAccess(
    String(session.user.discordId),
    session.user.role
  );

  if (!access.canAccessRecruiterPortal) {
    redirect("/dashboard");
  }

  return <>{children}</>;
}
