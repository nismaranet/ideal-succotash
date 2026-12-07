import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import clientPromise from "@/lib/mongodb";
import { serializePastMember } from "@/lib/pastMembers";
import { getRecruitmentAccess } from "@/lib/recruitmentAuth";
import PastMembersClient from "./PastMembersClient";

export const metadata = {
  title: "Arsip Eks-Member",
};

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function PastMembersPage() {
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

  const client = await clientPromise;
  const db = client.db();

  const [docs, onHold, purged, restored, flagged] = await Promise.all([
    db
      .collection("pastmembers")
      .find({})
      .sort({ lastLeftAt: -1 })
      .limit(200)
      .toArray(),
    db.collection("pastmembers").countDocuments({ status: "ON_HOLD" }),
    db.collection("pastmembers").countDocuments({ status: "PURGED" }),
    db.collection("pastmembers").countDocuments({ status: "RESTORED" }),
    db
      .collection("pastmembers")
      .countDocuments({ hrFlag: { $in: ["WATCH", "BLACKLIST"] } }),
  ]);

  const initialItems = docs.map(serializePastMember);

  return (
    <div className="space-y-6">
      <div className="flex flex-col space-y-1.5">
        <h1 className="text-3xl font-bold tracking-tight">Arsip Eks-Member</h1>
        <p className="text-muted-foreground">
          Riwayat permanen anggota yang pernah masuk masa Hold 90 Hari, keluar,
          atau dihapus dari Nismara Transport untuk pengecekan pendaftaran ulang.
        </p>
      </div>

      <PastMembersClient
        initialItems={initialItems}
        initialStats={{
          total: initialItems.length,
          onHold,
          purged,
          restored,
          flagged,
        }}
      />
    </div>
  );
}
