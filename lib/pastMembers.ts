import clientPromise from "@/lib/mongodb";

export type PastMemberMatchField =
  | "discordId"
  | "truckyId"
  | "steamId"
  | "truckersmpId"
  | "truckyName";

export interface ExtractedApplicantIdentifiers {
  truckyId: string | null;
  truckyName: string | null;
  steamId: string | null;
  truckersmpId: string | null;
}

export interface SerializedPastMemberEvent {
  type: "HOLD" | "RESTORE" | "PURGE" | "NOTE";
  reason: string | null;
  occurredAt: string | null;
  actorDiscordId: string | null;
  actorName: string | null;
  method: string | null;
  note: string | null;
  snapshotPenaltyPoints: number;
  snapshotDistanceKm: number;
  snapshotBalanceNC: number;
}

export interface SerializedPastMember {
  _id: string;
  discordId: string;
  previousDiscordIds: string[];
  truckyId: string | null;
  steamId: string | null;
  truckersmpId: string | null;
  name: string;
  truckyName: string | null;
  email: string | null;
  truckyRole: string | null;
  truckyRank: string | null;
  discordRole: string | null;
  status: "ON_HOLD" | "PURGED" | "RESTORED";
  joinedAt: string | null;
  lastLeftAt: string | null;
  lastRestoredAt: string | null;
  purgedAt: string | null;
  lastExitReason: string;
  timesLeft: number;
  timesRestored: number;
  summary: {
    totalJobs: number;
    completedJobs: number;
    canceledJobs: number;
    totalDistanceKm: number;
    totalDeliveryNC: number;
    lastJobAt: string | null;
    lastBalanceNC: number;
    lastPenaltyPoints: number;
    totalPenaltyAdded: number;
    totalPenaltyRemoved: number;
    speedingPenaltyPoints: number;
    damagePenaltyPoints: number;
    totalLeaveCount: number;
    ownedFleetsCount: number;
    level: number;
    xp: number;
    wasNismaraPlus: boolean;
    galleryBanned: boolean;
  };
  events: SerializedPastMemberEvent[];
  hrFlag: "NONE" | "WATCH" | "BLACKLIST";
  hrNote: string | null;
  hrUpdatedByName: string | null;
  hrUpdatedAt: string | null;
}

export interface PastMemberMatch {
  record: SerializedPastMember;
  matchedBy: PastMemberMatchField[];
}

function cleanStr(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  return s.length > 0 && s !== "null" && s !== "undefined" ? s : null;
}

function toIso(d: unknown): string | null {
  if (!d) return null;
  const dt = new Date(d as any);
  return isNaN(dt.getTime()) ? null : dt.toISOString();
}

export function serializePastMember(doc: any): SerializedPastMember {
  return {
    _id: String(doc._id),
    discordId: String(doc.discordId || ""),
    previousDiscordIds: Array.isArray(doc.previousDiscordIds)
      ? doc.previousDiscordIds.map(String)
      : [],
    truckyId: cleanStr(doc.truckyId),
    steamId: cleanStr(doc.steamId),
    truckersmpId: cleanStr(doc.truckersmpId),
    name: String(doc.name || "Eks-Member"),
    truckyName: cleanStr(doc.truckyName),
    email: cleanStr(doc.email),
    truckyRole: cleanStr(doc.truckyRole),
    truckyRank: cleanStr(doc.truckyRank),
    discordRole: cleanStr(doc.discordRole),
    status: (doc.status || "PURGED") as "ON_HOLD" | "PURGED" | "RESTORED",
    joinedAt: toIso(doc.joinedAt),
    lastLeftAt: toIso(doc.lastLeftAt),
    lastRestoredAt: toIso(doc.lastRestoredAt),
    purgedAt: toIso(doc.purgedAt),
    lastExitReason: String(doc.lastExitReason || "UNKNOWN"),
    timesLeft: Number(doc.timesLeft || 1),
    timesRestored: Number(doc.timesRestored || 0),
    summary: {
      totalJobs: Number(doc.summary?.totalJobs || 0),
      completedJobs: Number(doc.summary?.completedJobs || 0),
      canceledJobs: Number(doc.summary?.canceledJobs || 0),
      totalDistanceKm: Number(doc.summary?.totalDistanceKm || 0),
      totalDeliveryNC: Number(doc.summary?.totalDeliveryNC || 0),
      lastJobAt: toIso(doc.summary?.lastJobAt),
      lastBalanceNC: Number(doc.summary?.lastBalanceNC || 0),
      lastPenaltyPoints: Number(doc.summary?.lastPenaltyPoints || 0),
      totalPenaltyAdded: Number(doc.summary?.totalPenaltyAdded || 0),
      totalPenaltyRemoved: Number(doc.summary?.totalPenaltyRemoved || 0),
      speedingPenaltyPoints: Number(doc.summary?.speedingPenaltyPoints || 0),
      damagePenaltyPoints: Number(doc.summary?.damagePenaltyPoints || 0),
      totalLeaveCount: Number(doc.summary?.totalLeaveCount || 0),
      ownedFleetsCount: Number(doc.summary?.ownedFleetsCount || 0),
      level: Number(doc.summary?.level || 1),
      xp: Number(doc.summary?.xp || 0),
      wasNismaraPlus: Boolean(doc.summary?.wasNismaraPlus),
      galleryBanned: Boolean(doc.summary?.galleryBanned),
    },
    events: Array.isArray(doc.events)
      ? doc.events.map((ev: any) => ({
          type: ev.type || "NOTE",
          reason: cleanStr(ev.reason),
          occurredAt: toIso(ev.occurredAt),
          actorDiscordId: cleanStr(ev.actorDiscordId),
          actorName: cleanStr(ev.actorName),
          method: cleanStr(ev.method),
          note: cleanStr(ev.note),
          snapshotPenaltyPoints: Number(ev.snapshotPenaltyPoints || 0),
          snapshotDistanceKm: Number(ev.snapshotDistanceKm || 0),
          snapshotBalanceNC: Number(ev.snapshotBalanceNC || 0),
        }))
      : [],
    hrFlag: (doc.hrFlag || "NONE") as "NONE" | "WATCH" | "BLACKLIST",
    hrNote: cleanStr(doc.hrNote),
    hrUpdatedByName: cleanStr(doc.hrUpdatedByName),
    hrUpdatedAt: toIso(doc.hrUpdatedAt),
  };
}

/**
 * Mengekstrak otomatis Trucky ID, Trucky Username, Steam ID64, dan TruckersMP ID
 * dari jawaban formulir lamaran pelamar agar sistem bisa mendeteksi eks-member
 * meskipun pelamar memakai akun Discord baru.
 */
export function extractApplicantIdentifiers(
  answers: Array<{ question?: string; answer?: unknown }> | undefined | null
): ExtractedApplicantIdentifiers {
  const result: ExtractedApplicantIdentifiers = {
    truckyId: null,
    truckyName: null,
    steamId: null,
    truckersmpId: null,
  };

  if (!Array.isArray(answers)) return result;

  for (const item of answers) {
    const q = String(item?.question || "").toLowerCase();
    const rawAns = Array.isArray(item?.answer)
      ? item.answer.join(" ")
      : String(item?.answer || "").trim();
    if (!rawAns || rawAns === "-" || rawAns.toLowerCase() === "tidak") continue;

    // 1. Cek Steam ID64 (17 digit diawali 7656) dari URL atau angka langsung
    const steamUrlMatch = rawAns.match(/steamcommunity\.com\/profiles\/(7656\d{13})/i);
    const steamRawMatch = rawAns.match(/\b(7656\d{13})\b/);
    if (!result.steamId && (steamUrlMatch || steamRawMatch)) {
      result.steamId = steamUrlMatch?.[1] || steamRawMatch?.[1] || null;
    }

    // 2. Cek TruckyHub URL atau ID / username
    const truckyUrlMatch = rawAns.match(/truckyapp\.com\/user\/(\d+)/i);
    if (truckyUrlMatch) {
      result.truckyId = truckyUrlMatch[1];
    } else if (q.includes("trucky") && (q.includes("url") || q.includes("id"))) {
      if (/^\d{4,10}$/.test(rawAns)) {
        result.truckyId = rawAns;
      } else if (rawAns.length >= 2 && rawAns.length <= 40 && !rawAns.includes(" ")) {
        result.truckyName = rawAns;
      }
    }

    // 3. Cek TruckersMP URL atau ID
    const tmpUrlMatch = rawAns.match(/truckersmp\.com\/user\/(\d+)/i);
    if (tmpUrlMatch) {
      result.truckersmpId = tmpUrlMatch[1];
    } else if ((q.includes("truckersmp") || q.includes("tmp")) && (q.includes("url") || q.includes("id"))) {
      if (/^\d{4,10}$/.test(rawAns)) {
        result.truckersmpId = rawAns;
      }
    }
  }

  return result;
}

function escapeRegex(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Mencari riwayat eks-member yang cocok di koleksi `pastmembers` berdasarkan
 * Discord ID, Trucky ID, Steam ID, TruckersMP ID, atau Trucky Name.
 */
export async function findPastMemberMatches(params: {
  discordId?: string | null;
  truckyId?: string | null;
  steamId?: string | null;
  truckersmpId?: string | null;
  truckyName?: string | null;
}): Promise<PastMemberMatch[]> {
  const discordId = cleanStr(params.discordId);
  const truckyId = cleanStr(params.truckyId);
  const steamId = cleanStr(params.steamId);
  const truckersmpId = cleanStr(params.truckersmpId);
  const truckyName = cleanStr(params.truckyName);

  const orClauses: Record<string, any>[] = [];
  if (discordId) {
    orClauses.push({ discordId }, { previousDiscordIds: discordId });
  }
  if (truckyId) orClauses.push({ truckyId });
  if (steamId) orClauses.push({ steamId });
  if (truckersmpId) orClauses.push({ truckersmpId });
  if (truckyName) {
    orClauses.push({
      truckyName: { $regex: new RegExp(`^${escapeRegex(truckyName)}$`, "i") },
    });
  }

  if (orClauses.length === 0) return [];

  const client = await clientPromise;
  const db = client.db();

  const docs = await db
    .collection("pastmembers")
    .find({ $or: orClauses })
    .sort({ lastLeftAt: -1 })
    .limit(10)
    .toArray();

  return docs.map((doc) => {
    const matchedBy: PastMemberMatchField[] = [];
    if (
      discordId &&
      (doc.discordId === discordId ||
        (Array.isArray(doc.previousDiscordIds) &&
          doc.previousDiscordIds.includes(discordId)))
    ) {
      matchedBy.push("discordId");
    }
    if (truckyId && doc.truckyId === truckyId) matchedBy.push("truckyId");
    if (steamId && doc.steamId === steamId) matchedBy.push("steamId");
    if (truckersmpId && doc.truckersmpId === truckersmpId) {
      matchedBy.push("truckersmpId");
    }
    if (
      truckyName &&
      doc.truckyName &&
      String(doc.truckyName).toLowerCase() === truckyName.toLowerCase()
    ) {
      matchedBy.push("truckyName");
    }

    return {
      record: serializePastMember(doc),
      matchedBy,
    };
  });
}

export interface ApplicationPastMemberBadge {
  found: boolean;
  pastMemberId: string;
  discordId: string;
  status: "ON_HOLD" | "PURGED" | "RESTORED";
  hrFlag: "NONE" | "WATCH" | "BLACKLIST";
  lastExitReason: string;
  lastPenaltyPoints: number;
  timesLeft: number;
  matchedBy: PastMemberMatchField[];
}

/**
 * Pencocokan batch (1 query MongoDB) untuk tabel daftar pelamar di /dashboard/manager/applications
 */
export async function findPastMembersForApplications(
  applications: Array<{
    _id: any;
    applicant?: { discordId?: string };
    answers?: Array<{ question?: string; answer?: unknown }>;
  }>
): Promise<Map<string, ApplicationPastMemberBadge>> {
  const resultMap = new Map<string, ApplicationPastMemberBadge>();
  if (applications.length === 0) return resultMap;

  const discordIds = new Set<string>();
  const truckyIds = new Set<string>();
  const steamIds = new Set<string>();
  const truckersmpIds = new Set<string>();

  const extractedByAppId = new Map<
    string,
    { discordId: string | null } & ExtractedApplicantIdentifiers
  >();

  for (const app of applications) {
    const appId = String(app._id);
    const dId = cleanStr(app.applicant?.discordId);
    const ext = extractApplicantIdentifiers(app.answers);
    extractedByAppId.set(appId, { discordId: dId, ...ext });
    if (dId) discordIds.add(dId);
    if (ext.truckyId) truckyIds.add(ext.truckyId);
    if (ext.steamId) steamIds.add(ext.steamId);
    if (ext.truckersmpId) truckersmpIds.add(ext.truckersmpId);
  }

  const orClauses: Record<string, any>[] = [];
  if (discordIds.size > 0) {
    const arr = Array.from(discordIds);
    orClauses.push({ discordId: { $in: arr } }, { previousDiscordIds: { $in: arr } });
  }
  if (truckyIds.size > 0) {
    orClauses.push({ truckyId: { $in: Array.from(truckyIds) } });
  }
  if (steamIds.size > 0) {
    orClauses.push({ steamId: { $in: Array.from(steamIds) } });
  }
  if (truckersmpIds.size > 0) {
    orClauses.push({ truckersmpId: { $in: Array.from(truckersmpIds) } });
  }

  if (orClauses.length === 0) return resultMap;

  const client = await clientPromise;
  const db = client.db();
  const docs = await db
    .collection("pastmembers")
    .find({ $or: orClauses })
    .sort({ lastLeftAt: -1 })
    .toArray();

  if (docs.length === 0) return resultMap;

  for (const app of applications) {
    const appId = String(app._id);
    const ids = extractedByAppId.get(appId);
    if (!ids) continue;

    for (const doc of docs) {
      const matchedBy: PastMemberMatchField[] = [];
      if (
        ids.discordId &&
        (doc.discordId === ids.discordId ||
          (Array.isArray(doc.previousDiscordIds) &&
            doc.previousDiscordIds.includes(ids.discordId)))
      ) {
        matchedBy.push("discordId");
      }
      if (ids.truckyId && doc.truckyId === ids.truckyId) matchedBy.push("truckyId");
      if (ids.steamId && doc.steamId === ids.steamId) matchedBy.push("steamId");
      if (ids.truckersmpId && doc.truckersmpId === ids.truckersmpId) {
        matchedBy.push("truckersmpId");
      }

      if (matchedBy.length > 0) {
        resultMap.set(appId, {
          found: true,
          pastMemberId: String(doc._id),
          discordId: String(doc.discordId),
          status: (doc.status || "PURGED") as "ON_HOLD" | "PURGED" | "RESTORED",
          hrFlag: (doc.hrFlag || "NONE") as "NONE" | "WATCH" | "BLACKLIST",
          lastExitReason: String(doc.lastExitReason || "UNKNOWN"),
          lastPenaltyPoints: Number(doc.summary?.lastPenaltyPoints || 0),
          timesLeft: Number(doc.timesLeft || 1),
          matchedBy,
        });
        break;
      }
    }
  }

  return resultMap;
}

export function formatExitReasonLabel(reason: string): string {
  switch (reason) {
    case "LEFT_DISCORD":
      return "Keluar Server Discord";
    case "KICKED_TRUCKY":
      return "Dikeluarkan karena Tidak Aktif";
    case "LEFT_TRUCKY":
      return "Keluar dari Nismara Transport";
    case "HOLD_EXPIRED_PURGE":
      return "Melewati Batas Hold 90 Hari";
    case "MANUAL_PURGE":
      return "Dihapus Manual oleh Manajemen";
    default:
      return "Riwayat Keluar Tercatat";
  }
}

export function formatPastMemberStatusLabel(status: string): string {
  switch (status) {
    case "ON_HOLD":
      return "Hold 90 Hari";
    case "PURGED":
      return "Eks-Member (Permanen)";
    case "RESTORED":
      return "Pernah Dipulihkan";
    default:
      return status;
  }
}

export function formatMatchedByLabel(field: PastMemberMatchField): string {
  switch (field) {
    case "discordId":
      return "Discord ID";
    case "truckyId":
      return "Trucky ID";
    case "steamId":
      return "Steam ID";
    case "truckersmpId":
      return "TruckersMP ID";
    case "truckyName":
      return "Nama Trucky";
  }
}
