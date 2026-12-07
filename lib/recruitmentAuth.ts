import clientPromise from "@/lib/mongodb";

export type RecruitmentScope = "general" | "storing";
export type StoringDivisionTier = "none" | "member" | "staff" | "head";

export interface RecruitmentAccess {
  discordId: string | null;
  isWebOwner: boolean;
  isGeneralManager: boolean;
  storingTier: StoringDivisionTier;
  canAccessRecruiterPortal: boolean;
  canAccessGeneralAdmin: boolean;
  manageableLowonganScopes: RecruitmentScope[];
  reviewableApplicationScopes: RecruitmentScope[];
  storingRoleIds: {
    headRoleId: string;
    staffRoleId: string;
    memberRoleId: string;
  };
  ownerDiscordIds: string[];
  storingTicketCategoryId: string;
}

export interface RecruitmentNavAccess {
  canAccessRecruiterPortal: boolean;
  canManageLowongan: boolean;
  canReviewApplications: boolean;
  canAccessGeneralAdmin: boolean;
  isStoringOnly: boolean;
  storingTier: StoringDivisionTier;
  isWebOwner: boolean;
}

const DEFAULT_DEV_OWNER = (process.env.OWNER_DISCORD_ID || "338418945620967434").trim();
const DEFAULT_NISMARA_OWNER = (process.env.NISMARA_OWNER_DISCORD_ID || "560419724249530369").trim();
const DISCORD_GUILD_ID = process.env.DISCORD_GUILD_ID || "863959415702028318";
const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN;

const TIER_WEIGHT: Record<StoringDivisionTier, number> = {
  none: 0,
  member: 1,
  staff: 2,
  head: 3,
};

function higherTier(a: StoringDivisionTier, b: StoringDivisionTier): StoringDivisionTier {
  return TIER_WEIGHT[a] >= TIER_WEIGHT[b] ? a : b;
}

export function normalizeLowonganScope(raw?: string | null): RecruitmentScope {
  return raw === "storing" ? "storing" : "general";
}

export function buildScopeQueryFilter(scopes: RecruitmentScope[]): Record<string, any> {
  const hasGeneral = scopes.includes("general");
  const hasStoring = scopes.includes("storing");
  if (hasGeneral && hasStoring) return {};
  if (hasStoring) return { accessScope: "storing" };
  if (hasGeneral) {
    return {
      $or: [
        { accessScope: "general" },
        { accessScope: { $exists: false } },
        { accessScope: null },
      ],
    };
  }
  return { _id: null }; // Match nothing
}

export async function getSharedWebConfigMeta() {
  const client = await clientPromise;
  const doc = await client
    .db()
    .collection("systemsettings")
    .findOne({ key: "web_config" });
  const val = doc?.value || {};

  const devOwner = String(val?.owners?.developerDiscordId || DEFAULT_DEV_OWNER).trim();
  const nismaraOwner = String(val?.owners?.nismaraOwnerDiscordId || DEFAULT_NISMARA_OWNER).trim();
  const ownerDiscordIds = Array.from(new Set([devOwner, nismaraOwner].filter(Boolean)));

  const storingRoleIds = {
    headRoleId: String(
      val?.discordRoles?.storingHeadRoleId || process.env.DISCORD_STORING_HEAD_ROLE_ID || ""
    ).trim(),
    staffRoleId: String(
      val?.discordRoles?.storingStaffRoleId || process.env.DISCORD_STORING_STAFF_ROLE_ID || ""
    ).trim(),
    memberRoleId: String(
      val?.discordRoles?.storingMemberRoleId || process.env.DISCORD_STORING_MEMBER_ROLE_ID || ""
    ).trim(),
  };

  const storingTicketCategoryId = String(
    val?.discordChannels?.storingTicketCategoryId || ""
  ).trim();

  return {
    ownerDiscordIds,
    storingRoleIds,
    storingTicketCategoryId,
  };
}

async function fetchMemberDiscordRoles(discordId: string): Promise<string[]> {
  if (!DISCORD_BOT_TOKEN || !DISCORD_GUILD_ID || !discordId) return [];
  try {
    const res = await fetch(
      `https://discord.com/api/v10/guilds/${DISCORD_GUILD_ID}/members/${discordId}`,
      {
        headers: { Authorization: `Bot ${DISCORD_BOT_TOKEN}` },
        cache: "no-store",
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.roles) ? data.roles.map(String) : [];
  } catch {
    return [];
  }
}

/**
 * Menghitung hak akses rekrutmen berbasis scope ("general" vs "storing"):
 * - 2 Web Owner (`web_config.owners`): akses penuh ke semua scope + Audit & Eks-Member.
 * - Manager VTC umum (`role === "manager"`): hanya scope "general" + Audit & Eks-Member.
 * - Head of Storing: buat/edit/hapus lowongan & form scope "storing" + review lamaran scope "storing".
 * - Staff of Storing: review/claim/interview/terima/tolak lamaran scope "storing" saja (tidak buat/edit lowongan).
 */
export async function getRecruitmentAccess(
  discordId?: string | null,
  sessionRole?: string | null,
  options?: { checkDiscordLive?: boolean }
): Promise<RecruitmentAccess> {
  const cleanId = discordId ? String(discordId).trim() : "";
  const meta = await getSharedWebConfigMeta();

  const empty: RecruitmentAccess = {
    discordId: cleanId || null,
    isWebOwner: false,
    isGeneralManager: false,
    storingTier: "none",
    canAccessRecruiterPortal: false,
    canAccessGeneralAdmin: false,
    manageableLowonganScopes: [],
    reviewableApplicationScopes: [],
    storingRoleIds: meta.storingRoleIds,
    ownerDiscordIds: meta.ownerDiscordIds,
    storingTicketCategoryId: meta.storingTicketCategoryId,
  };

  if (!cleanId) return empty;

  const isWebOwner = meta.ownerDiscordIds.includes(cleanId);
  const isGeneralManager = sessionRole === "manager" || sessionRole === "admin";

  const client = await clientPromise;
  const userDoc = await client
    .db()
    .collection("users")
    .findOne({ discordId: cleanId }, { projection: { storingDivision: 1 } });

  const rawDbTier = userDoc?.storingDivision?.role;
  const dbTier: StoringDivisionTier =
    rawDbTier === "head" || rawDbTier === "staff" || rawDbTier === "member"
      ? rawDbTier
      : "none";

  let discordTier: StoringDivisionTier = "none";
  if (
    options?.checkDiscordLive !== false &&
    (meta.storingRoleIds.headRoleId ||
      meta.storingRoleIds.staffRoleId ||
      meta.storingRoleIds.memberRoleId)
  ) {
    const memberRoles = new Set(await fetchMemberDiscordRoles(cleanId));
    if (meta.storingRoleIds.headRoleId && memberRoles.has(meta.storingRoleIds.headRoleId)) {
      discordTier = "head";
    } else if (
      meta.storingRoleIds.staffRoleId &&
      memberRoles.has(meta.storingRoleIds.staffRoleId)
    ) {
      discordTier = "staff";
    } else if (
      meta.storingRoleIds.memberRoleId &&
      memberRoles.has(meta.storingRoleIds.memberRoleId)
    ) {
      discordTier = "member";
    }
  }

  const storingTier = higherTier(dbTier, discordTier);

  const manageableSet = new Set<RecruitmentScope>();
  const reviewableSet = new Set<RecruitmentScope>();

  if (isWebOwner) {
    manageableSet.add("general");
    manageableSet.add("storing");
    reviewableSet.add("general");
    reviewableSet.add("storing");
  }

  if (isGeneralManager) {
    manageableSet.add("general");
    reviewableSet.add("general");
  }

  if (storingTier === "head") {
    manageableSet.add("storing");
    reviewableSet.add("storing");
  } else if (storingTier === "staff") {
    // Staff of Storing fokus review/claim/interview/terima/tolak lamaran saja
    reviewableSet.add("storing");
  }

  const manageableLowonganScopes = Array.from(manageableSet);
  const reviewableApplicationScopes = Array.from(reviewableSet);
  const canAccessGeneralAdmin = isWebOwner || isGeneralManager;
  const canAccessRecruiterPortal =
    canAccessGeneralAdmin ||
    manageableLowonganScopes.length > 0 ||
    reviewableApplicationScopes.length > 0;

  return {
    discordId: cleanId,
    isWebOwner,
    isGeneralManager,
    storingTier,
    canAccessRecruiterPortal,
    canAccessGeneralAdmin,
    manageableLowonganScopes,
    reviewableApplicationScopes,
    storingRoleIds: meta.storingRoleIds,
    ownerDiscordIds: meta.ownerDiscordIds,
    storingTicketCategoryId: meta.storingTicketCategoryId,
  };
}

export function toRecruitmentNavAccess(access: RecruitmentAccess): RecruitmentNavAccess {
  const isStoringOnly =
    !access.canAccessGeneralAdmin &&
    (access.storingTier === "head" || access.storingTier === "staff");
  return {
    canAccessRecruiterPortal: access.canAccessRecruiterPortal,
    canManageLowongan: access.manageableLowonganScopes.length > 0,
    canReviewApplications: access.reviewableApplicationScopes.length > 0,
    canAccessGeneralAdmin: access.canAccessGeneralAdmin,
    isStoringOnly,
    storingTier: access.storingTier,
    isWebOwner: access.isWebOwner,
  };
}
