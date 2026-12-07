"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, User, Shield, Archive, AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { BackButton } from "@/components/BackButton";
import {
  formatExitReasonLabel,
  formatPastMemberStatusLabel,
  type SerializedPastMember,
} from "@/lib/pastMembersShared";

export default function AuditSearchPage() {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState<SerializedPastMember[] | null>(null);
  const router = useRouter();

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;

    // Jika input jelas berupa Discord ID (17-20 digit dan bukan Steam ID64 yang berawalan 7656)
    const isLikelyDiscordId = /^\d{17,20}$/.test(q) && !q.startsWith("7656");
    if (isLikelyDiscordId) {
      router.push(`/dashboard/manager/audit/${q}`);
      return;
    }

    // Selain Discord ID (Trucky ID, Steam ID64, TruckersMP ID, atau Nama), cari di arsip pastmembers
    setSearching(true);
    try {
      const res = await fetch(
        `/api/manager/past-members?q=${encodeURIComponent(q)}&limit=15`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = await res.json();
        const items: SerializedPastMember[] = json.items || [];
        if (items.length === 1 && items[0].discordId) {
          router.push(`/dashboard/manager/audit/${items[0].discordId}`);
          return;
        }
        setMatches(items);
      } else {
        setMatches([]);
      }
    } catch {
      setMatches([]);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto animate-fade-in-up mt-8">
      <div className="flex items-center justify-between mb-8">
        <BackButton
          fallbackUrl="/dashboard/manager"
          iconOnly={false}
          size="default"
        />
        <Button variant="outline" size="sm" asChild>
          <Link href="/dashboard/manager/past-members">
            <Archive className="mr-2 size-4" />
            Lihat Semua Eks-Member
          </Link>
        </Button>
      </div>

      <Card className="border-border shadow-md">
        <CardHeader className="text-center pb-8 pt-10">
          <div className="mx-auto bg-primary/10 w-20 h-20 rounded-full flex items-center justify-center mb-6 ring-8 ring-primary/5">
            <Shield className="size-10 text-primary" />
          </div>
          <CardTitle className="text-2xl md:text-3xl font-bold tracking-tight">
            Audit Member & Eks-Member
          </CardTitle>
          <CardDescription className="text-base mt-3 max-w-md mx-auto">
            Masukkan Discord ID, Trucky ID, Steam ID, atau nama untuk memeriksa
            status aktif, riwayat lamaran, serta arsip eks-member Nismara Transport.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-6 md:px-10 pb-8 space-y-5">
          <form onSubmit={handleSearch} className="flex flex-col gap-5">
            <div className="relative">
              <User className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground size-5" />
              <Input
                type="text"
                placeholder="Discord ID, Trucky ID, Steam ID64, atau Nama..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-12 h-14 text-lg border-2 focus-visible:ring-offset-2 transition-all"
                autoFocus
              />
            </div>
            <Button
              type="submit"
              className="h-14 w-full text-md font-semibold shadow-lg shadow-primary/20 hover:shadow-primary/30 transition-all"
              disabled={!query.trim() || searching}
            >
              {searching ? (
                <Loader2 className="mr-2 size-5 animate-spin" />
              ) : (
                <Search className="mr-2 size-5" />
              )}
              Cari & Audit Member
            </Button>
          </form>

          {matches !== null && (
            <div className="pt-2 space-y-3">
              <p className="text-sm font-medium text-muted-foreground">
                Hasil pencarian di Arsip Eks-Member ({matches.length}):
              </p>
              {matches.length === 0 ? (
                <div className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">
                  Tidak ditemukan kecocokan di arsip eks-member untuk{" "}
                  <strong>{query}</strong>. Jika ingin memeriksa akun aktif baru,
                  masukkan langsung <strong>Discord ID</strong> (17-19 digit).
                </div>
              ) : (
                <div className="space-y-2">
                  {matches.map((pm) => (
                    <Link
                      key={pm._id}
                      href={`/dashboard/manager/audit/${pm.discordId}`}
                      className="flex items-center justify-between gap-3 rounded-lg border p-3 hover:bg-muted/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm">{pm.name}</span>
                          {pm.truckyName && (
                            <span className="text-xs text-muted-foreground">
                              ({pm.truckyName})
                            </span>
                          )}
                          <Badge variant="outline" className="text-[11px]">
                            {formatPastMemberStatusLabel(pm.status)}
                          </Badge>
                          {pm.hrFlag === "BLACKLIST" && (
                            <Badge variant="destructive" className="text-[11px]">
                              Blacklist
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          Discord: {pm.discordId}
                          {pm.truckyId ? ` | Trucky: ${pm.truckyId}` : ""}
                          {pm.steamId ? ` | Steam: ${pm.steamId}` : ""}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {formatExitReasonLabel(pm.lastExitReason)} | Tunggakan:{" "}
                          <span
                            className={
                              pm.summary.lastPenaltyPoints > 0
                                ? "font-semibold text-red-600"
                                : "font-semibold text-emerald-600"
                            }
                          >
                            {pm.summary.lastPenaltyPoints} poin
                          </span>
                        </p>
                      </div>
                      {pm.summary.lastPenaltyPoints >= 30 && (
                        <AlertTriangle className="size-4 text-red-500 shrink-0" />
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
        <CardFooter className="flex justify-center border-t border-border/50 bg-muted/20 py-5 text-sm text-muted-foreground text-center px-6">
          <p>
            Mendukung pencarian lewat <strong>Discord ID</strong>,{" "}
            <strong>Trucky ID</strong>, <strong>Steam ID64</strong>, maupun nama
            eks-member.
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
