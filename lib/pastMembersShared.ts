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
