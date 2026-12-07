"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Shield,
  AlertTriangle,
  Archive,
  ChevronDown,
  ChevronUp,
  Save,
  Loader2,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  formatExitReasonLabel,
  formatPastMemberStatusLabel,
  type SerializedPastMember,
} from "@/lib/pastMembersShared";

interface StatsProps {
  total: number;
  onHold: number;
  purged: number;
  restored: number;
  flagged: number;
}

export default function PastMembersClient({
  initialItems,
  initialStats,
}: {
  initialItems: SerializedPastMember[];
  initialStats: StatsProps;
}) {
  const router = useRouter();
  const [items, setItems] = useState<SerializedPastMember[]>(initialItems);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // State edit catatan HR per item
  const [editingFlag, setEditingFlag] = useState<"NONE" | "WATCH" | "BLACKLIST">("NONE");
  const [editingNote, setEditingNote] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((pm) => {
      const matchesStatus =
        statusFilter === "ALL"
          ? true
          : statusFilter === "FLAGGED"
            ? pm.hrFlag === "WATCH" || pm.hrFlag === "BLACKLIST"
            : pm.status === statusFilter;

      if (!matchesStatus) return false;
      if (!q) return true;

      return (
        pm.name.toLowerCase().includes(q) ||
        (pm.truckyName || "").toLowerCase().includes(q) ||
        (pm.email || "").toLowerCase().includes(q) ||
        pm.discordId.toLowerCase().includes(q) ||
        (pm.truckyId || "").toLowerCase().includes(q) ||
        (pm.steamId || "").toLowerCase().includes(q) ||
        (pm.truckersmpId || "").toLowerCase().includes(q) ||
        pm.previousDiscordIds.some((id) => id.toLowerCase().includes(q))
      );
    });
  }, [items, search, statusFilter]);

  const toggleExpand = (pm: SerializedPastMember) => {
    if (expandedId === pm._id) {
      setExpandedId(null);
      setFeedback(null);
      return;
    }
    setExpandedId(pm._id);
    setEditingFlag(pm.hrFlag);
    setEditingNote(pm.hrNote || "");
    setFeedback(null);
  };

  const handleSaveHrNote = async (pmId: string) => {
    setSavingId(pmId);
    setFeedback(null);
    try {
      const res = await fetch(`/api/manager/past-members/${pmId}`, {
        method: "PATCH",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hrFlag: editingFlag,
          hrNote: editingNote,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback(json.error || "Gagal menyimpan catatan HR.");
        return;
      }
      setItems((prev) =>
        prev.map((it) => (it._id === pmId ? json.item : it))
      );
      setFeedback("Catatan HR berhasil disimpan.");
      router.refresh();
    } catch {
      setFeedback("Terjadi gangguan jaringan saat menyimpan.");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Ringkasan Statistik */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Hold 90 Hari
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">
              {initialStats.onHold}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Keluar Permanen (Purged)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{initialStats.purged}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Pernah Dipulihkan
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">
              {initialStats.restored}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Ditandai HR (Pantau/Blacklist)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              {initialStats.flagged}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Pencarian & Filter */}
      <div className="flex flex-col md:flex-row gap-4 items-center justify-between bg-card p-4 rounded-xl border border-border shadow-sm">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground size-4" />
          <Input
            placeholder="Cari nama, Discord ID, Trucky ID, Steam ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-2 w-full md:w-auto">
          {[
            { key: "ALL", label: "Semua" },
            { key: "ON_HOLD", label: "Hold 90 Hari" },
            { key: "PURGED", label: "Permanen" },
            { key: "RESTORED", label: "Dipulihkan" },
            { key: "FLAGGED", label: "Pantau / Blacklist" },
          ].map((tab) => (
            <Button
              key={tab.key}
              variant={statusFilter === tab.key ? "default" : "outline"}
              size="sm"
              className="rounded-full"
              onClick={() => setStatusFilter(tab.key)}
            >
              {tab.label}
            </Button>
          ))}
        </div>
      </div>

      {/* Daftar Eks-Member */}
      {filteredItems.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center text-muted-foreground">
            <Archive className="size-8 mx-auto mb-3 opacity-40" />
            <p className="font-medium">Belum ada data eks-member yang cocok.</p>
            <p className="text-xs mt-1">
              Data akan otomatis terarsip setiap kali akun masuk Hold 90 Hari atau
              dihapus permanen dari Nismara Transport.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((pm) => {
            const isExpanded = expandedId === pm._id;
            return (
              <Card
                key={pm._id}
                className={
                  pm.hrFlag === "BLACKLIST"
                    ? "border-red-300 shadow-sm"
                    : pm.hrFlag === "WATCH"
                      ? "border-amber-300 shadow-sm"
                      : "shadow-sm"
                }
              >
                <div
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer hover:bg-muted/30 transition-colors"
                  onClick={() => toggleExpand(pm)}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-base">{pm.name}</span>
                      {pm.truckyName && (
                        <span className="text-xs text-muted-foreground">
                          ({pm.truckyName})
                        </span>
                      )}
                      <Badge
                        variant="outline"
                        className={
                          pm.status === "ON_HOLD"
                            ? "bg-amber-100 text-amber-900 border-amber-300"
                            : pm.status === "RESTORED"
                              ? "bg-emerald-100 text-emerald-900 border-emerald-300"
                              : "bg-slate-100 text-slate-800 border-slate-300"
                        }
                      >
                        {formatPastMemberStatusLabel(pm.status)}
                      </Badge>
                      {pm.hrFlag === "BLACKLIST" && (
                        <Badge variant="destructive">Blacklist HR</Badge>
                      )}
                      {pm.hrFlag === "WATCH" && (
                        <Badge className="bg-amber-600 text-white hover:bg-amber-600">
                          Pantau HR
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>Discord: <strong className="text-foreground font-mono">{pm.discordId}</strong></span>
                      <span>Trucky: <strong className="text-foreground font-mono">{pm.truckyId || "-"}</strong></span>
                      <span>Steam: <strong className="text-foreground font-mono">{pm.steamId || "-"}</strong></span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatExitReasonLabel(pm.lastExitReason)} | Keluar terakhir:{" "}
                      {pm.lastLeftAt
                        ? new Date(pm.lastLeftAt).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            timeZone: "Asia/Jakarta",
                          })
                        : "-"}
                      {pm.timesLeft > 1 ? ` (${pm.timesLeft}x keluar)` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right text-xs">
                      <div className="font-semibold">
                        {pm.summary.completedJobs.toLocaleString("id-ID")} trip (
                        {Math.round(pm.summary.totalDistanceKm).toLocaleString("id-ID")} km)
                      </div>
                      <div
                        className={
                          pm.summary.lastPenaltyPoints > 0
                            ? "font-bold text-red-600 flex items-center justify-end gap-1"
                            : "text-emerald-600 font-medium"
                        }
                      >
                        {pm.summary.lastPenaltyPoints >= 30 && (
                          <AlertTriangle className="size-3.5" />
                        )}
                        Tunggakan: {pm.summary.lastPenaltyPoints} poin
                      </div>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="size-5 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="size-5 text-muted-foreground" />
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <CardContent className="border-t bg-muted/15 pt-4 space-y-5">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                      <div className="rounded-lg border bg-background p-3">
                        <span className="text-muted-foreground block">Pengiriman</span>
                        <span className="font-semibold text-sm">
                          {pm.summary.completedJobs} selesai / {pm.summary.totalJobs} total
                        </span>
                        <span className="block text-muted-foreground mt-0.5">
                          Batal: {pm.summary.canceledJobs}
                        </span>
                      </div>
                      <div className="rounded-lg border bg-background p-3">
                        <span className="text-muted-foreground block">Penalti Karier</span>
                        <span className="font-semibold text-sm text-red-600">
                          Saldo: {pm.summary.lastPenaltyPoints} poin
                        </span>
                        <span className="block text-muted-foreground mt-0.5">
                          Kecepatan: {pm.summary.speedingPenaltyPoints} | Rusak:{" "}
                          {pm.summary.damagePenaltyPoints}
                        </span>
                      </div>
                      <div className="rounded-lg border bg-background p-3">
                        <span className="text-muted-foreground block">Saldo & Level</span>
                        <span className="font-semibold text-sm">
                          {pm.summary.lastBalanceNC.toLocaleString("id-ID", {
                            maximumFractionDigits: 0,
                          })}{" "}
                          NC
                        </span>
                        <span className="block text-muted-foreground mt-0.5">
                          Level {pm.summary.level} | Cuti: {pm.summary.totalLeaveCount}x
                        </span>
                      </div>
                      <div className="rounded-lg border bg-background p-3">
                        <span className="text-muted-foreground block">Bergabung / Email</span>
                        <span className="font-semibold text-sm">
                          {pm.joinedAt
                            ? new Date(pm.joinedAt).toLocaleDateString("id-ID", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                                timeZone: "Asia/Jakarta",
                              })
                            : "-"}
                        </span>
                        <span className="block text-muted-foreground truncate mt-0.5">
                          {pm.email || "-"}
                        </span>
                      </div>
                    </div>

                    {/* Panel Penanda & Catatan HR */}
                    <div className="rounded-lg border bg-background p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label className="font-semibold">Penanda & Catatan Tim HR</Label>
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/dashboard/manager/audit/${pm.discordId}`}>
                            <Shield className="mr-1.5 size-3.5" />
                            Buka Audit Lengkap
                          </Link>
                        </Button>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            { v: "NONE", label: "Normal" },
                            { v: "WATCH", label: "Pantau HR" },
                            { v: "BLACKLIST", label: "Blacklist HR" },
                          ] as const
                        ).map((opt) => (
                          <Button
                            key={opt.v}
                            type="button"
                            size="sm"
                            variant={editingFlag === opt.v ? "default" : "outline"}
                            className={
                              editingFlag === opt.v && opt.v === "BLACKLIST"
                                ? "bg-red-600 hover:bg-red-700 text-white"
                                : editingFlag === opt.v && opt.v === "WATCH"
                                  ? "bg-amber-600 hover:bg-amber-700 text-white"
                                  : ""
                            }
                            onClick={() => setEditingFlag(opt.v)}
                          >
                            {opt.label}
                          </Button>
                        ))}
                      </div>

                      <Textarea
                        placeholder="Tulis catatan HR (misal: alasan keluar, tunggakan yang harus diselesaikan jika mendaftar lagi)..."
                        value={editingNote}
                        onChange={(e) => setEditingNote(e.target.value)}
                        rows={2}
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-muted-foreground">
                          {feedback ||
                            (pm.hrUpdatedByName
                              ? `Terakhir diperbarui oleh ${pm.hrUpdatedByName}`
                              : "Belum ada catatan HR")}
                        </span>
                        <Button
                          size="sm"
                          disabled={savingId === pm._id}
                          onClick={() => handleSaveHrNote(pm._id)}
                        >
                          {savingId === pm._id ? (
                            <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                          ) : (
                            <Save className="mr-1.5 size-3.5" />
                          )}
                          Simpan Catatan HR
                        </Button>
                      </div>
                    </div>

                    {/* Kronologi */}
                    {pm.events.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Kronologi ({pm.events.length})
                        </p>
                        {[...pm.events].reverse().slice(0, 6).map((ev, i) => (
                          <div
                            key={i}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background px-3 py-2 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="text-[10px]">
                                {ev.type}
                              </Badge>
                              <span>
                                {ev.note ||
                                  (ev.reason
                                    ? formatExitReasonLabel(ev.reason)
                                    : ev.type)}
                              </span>
                              {ev.actorName && (
                                <span className="text-muted-foreground">
                                  ({ev.actorName})
                                </span>
                              )}
                            </div>
                            <span className="text-muted-foreground">
                              {ev.occurredAt
                                ? new Date(ev.occurredAt).toLocaleString("id-ID", {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                    timeZone: "Asia/Jakarta",
                                  }) + " WIB"
                                : "-"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
