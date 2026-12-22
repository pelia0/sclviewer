import { useMemo, useState } from "react";
import { RotateCcw, Search, Shield, Heart, Swords } from "lucide-react";
import {
  CLASS_COLORS,
  formatDurationMs,
  formatNumberCompact,
  getWclBossIconUrl,
  getWclZoneIconUrl,
  getWowheadIconUrl,
  LEGION_RAIDS,
  LEGION_SPECS,
  RAID_BOSS_BY_ID,
  RAID_BY_ID,
  RAID_DIFFICULTIES,
  SPEC_BY_KEY,
} from "../data/legionConstants";
import type { CatalogFight, RaidsIndexPayload } from "../types/wcl";
import { Pagination } from "./Pagination";

interface RaidExplorerViewProps {
  raidsIndex: RaidsIndexPayload;
  selectedZoneId: number;
  selectedBossId: number;
  bossFights: CatalogFight[] | null;
  loadingBoss: boolean;
  bossError: string;
  onSelectZone: (zoneId: number) => void;
  onSelectBoss: (bossId: number) => void;
  onSelectFight: (fight: CatalogFight) => void;
}

type RaidSortKey = "duration_asc" | "dps_desc" | "ilvl_desc" | "deaths_asc";

export function RaidExplorerView({
  raidsIndex,
  selectedZoneId,
  selectedBossId,
  bossFights,
  loadingBoss,
  bossError,
  onSelectZone,
  onSelectBoss,
  onSelectFight,
}: RaidExplorerViewProps) {
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>("");
  const [selectedSpecKey, setSelectedSpecKey] = useState<string>("");
  const [selectedRole, setSelectedRole] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortBy, setSortBy] = useState<RaidSortKey>("duration_asc");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(50);

  const activeRaid = RAID_BY_ID[selectedZoneId] || LEGION_RAIDS[0];
  const zoneMeta = raidsIndex.zones[String(activeRaid.zoneId)];
  const activeBoss = RAID_BOSS_BY_ID[selectedBossId] || activeRaid.bosses[0];

  const fights = useMemo(() => bossFights || [], [bossFights]);

  const bossCounts = useMemo(() => {
    const counts = new Map<number, number>();
    if (zoneMeta?.by_boss) {
      for (const [bid, cnt] of Object.entries(zoneMeta.by_boss)) {
        counts.set(Number(bid), cnt);
      }
    }
    return counts;
  }, [zoneMeta]);

  const filteredFights = useMemo(() => {
    const diffNum = selectedDifficulty ? Number(selectedDifficulty) : null;
    const q = searchQuery.trim().toLowerCase();

    const list = fights.filter((f) => {
      if (diffNum !== null && (f.difficulty || 0) !== diffNum) return false;

      if (selectedSpecKey) {
        const [cls, sp] = selectedSpecKey.split(":");
        const hasSpec = f.participants.some((p) => p.class === cls && p.spec === sp);
        if (!hasSpec) return false;
      }

      if (selectedRole) {
        const hasRole = f.participants.some((p) => p.role === selectedRole);
        if (!hasRole) return false;
      }

      if (q) {
        const matchReport = f.report_code.toLowerCase().includes(q);
        const matchPlayer = f.participants.some((p) => p.name.toLowerCase().includes(q));
        if (!matchReport && !matchPlayer) return false;
      }

      return true;
    });

    list.sort((a, b) => {
      switch (sortBy) {
        case "duration_asc":
          return (b.difficulty || 0) - (a.difficulty || 0) || a.duration_ms - b.duration_ms;
        case "dps_desc":
          return (b.total_dps || 0) - (a.total_dps || 0);
        case "ilvl_desc":
          return (b.avg_ilvl || 0) - (a.avg_ilvl || 0);
        case "deaths_asc":
          return a.deaths - b.deaths || a.duration_ms - b.duration_ms;
      }
    });

    return list;
  }, [fights, selectedDifficulty, selectedSpecKey, selectedRole, searchQuery, sortBy]);

  const diffCounts = useMemo(() => {
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 1: 0 };
    for (const f of fights) {
      const d = f.difficulty || 0;
      if (d in counts) counts[d] += 1;
    }
    return counts;
  }, [fights]);

  const totalPages = Math.max(1, Math.ceil(filteredFights.length / pageSize));
  const safePage = Math.max(1, Math.min(totalPages, page));
  const pageFights = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredFights.slice(start, start + pageSize);
  }, [filteredFights, safePage, pageSize]);

  const handleZoneClick = (zoneId: number) => {
    setPage(1);
    onSelectZone(zoneId);
  };

  const handleBossClick = (bossId: number) => {
    setPage(1);
    onSelectBoss(bossId);
  };

  const resetFilters = () => {
    setSelectedDifficulty("");
    setSelectedSpecKey("");
    setSelectedRole("");
    setSearchQuery("");
    setSortBy("duration_asc");
    setPage(1);
  };

  const renderRosterPreview = (f: CatalogFight) => {
    const topPlayers = [...f.participants]
      .sort((a, b) => (b.dps || 0) - (a.dps || 0))
      .slice(0, 4);
    const remaining = Math.max(0, f.participants.length - topPlayers.length);

    return (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center" }}>
        {topPlayers.map((p, idx) => {
          const color = CLASS_COLORS[p.class] || "#cbd5e1";
          const specMeta = SPEC_BY_KEY[`${p.class}:${p.spec}`];
          const RoleIcon = p.role === "tank" ? Shield : p.role === "healer" ? Heart : Swords;
          return (
            <span
              key={`${p.name}-${idx}`}
              className="wcl-party-chip"
              title={`${p.name} (${p.class} ${p.spec})${p.ilvl ? ` — ${p.ilvl} ilvl` : ""} — ${formatNumberCompact(p.dps)} DPS`}
            >
              {specMeta ? (
                <img
                  src={getWowheadIconUrl(specMeta.icon, "small")}
                  alt=""
                  className="wcl-icon wcl-icon-sm"
                  loading="lazy"
                />
              ) : (
                <RoleIcon size={12} color={color} />
              )}
              <span style={{ color, fontWeight: 600 }}>{p.name}</span>
              <span className="wcl-dps-sub">{formatNumberCompact(p.dps)}</span>
            </span>
          );
        })}
        {remaining > 0 && (
          <span style={{ fontSize: 11, color: "var(--wcl-dim)" }}>+{remaining}</span>
        )}
      </div>
    );
  };

  return (
    <div className="wcl-explorer-shell">
      {/* Left Sidebar: Raids + Bosses */}
      <aside className="wcl-sidebar">
        <div className="wcl-sidebar-heading">Legion Raids</div>
        {LEGION_RAIDS.map((r) => {
          const total = raidsIndex.zones[String(r.zoneId)]?.total ?? 0;
          return (
            <button
              key={r.zoneId}
              className={`wcl-dungeon-btn ${activeRaid.zoneId === r.zoneId ? "active" : ""}`}
              onClick={() => handleZoneClick(r.zoneId)}
            >
              <span className="wcl-dungeon-left">
                <img
                  src={getWclZoneIconUrl(r.zoneId)}
                  alt=""
                  className="wcl-icon"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = getWowheadIconUrl("inv_misc_questionmark", "small");
                  }}
                />
                <span className="wcl-dungeon-name">{r.name}</span>
              </span>
              <span className="wcl-dungeon-count">{total.toLocaleString()}</span>
            </button>
          );
        })}

        <div className="wcl-sidebar-heading" style={{ marginTop: 14 }}>
          {activeRaid.shortName} Bosses
        </div>

        {activeRaid.bosses.map((boss) => (
          <button
            key={boss.id}
            className={`wcl-dungeon-btn ${selectedBossId === boss.id ? "active" : ""}`}
            onClick={() => handleBossClick(boss.id)}
          >
            <span className="wcl-dungeon-left">
              <img
                src={getWclBossIconUrl(boss.id)}
                alt=""
                className="wcl-icon"
                loading="lazy"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = getWowheadIconUrl("inv_misc_questionmark", "small");
                }}
              />
              <span className="wcl-dungeon-name">{boss.name}</span>
            </span>
            <span className="wcl-dungeon-count">{(bossCounts.get(boss.id) ?? 0).toLocaleString()}</span>
          </button>
        ))}
      </aside>

      {/* Main Raid Rankings */}
      <main className="wcl-main">
        <div className="wcl-zone-banner">
          <div className="wcl-zone-title-wrap">
            <img
              src={getWclBossIconUrl(activeBoss.id)}
              alt=""
              className="wcl-zone-icon"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = getWclZoneIconUrl(activeRaid.zoneId);
              }}
            />
            <div>
              <h1 className="wcl-zone-title">
                {activeBoss.name} — {activeRaid.name}
              </h1>
              <div className="wcl-zone-subtitle">
                Patch {activeRaid.patch} · Click any boss kill row to inspect full combat breakdown, gear, talents &amp; replay
              </div>
            </div>
          </div>

          <div className="wcl-zone-stats">
            <div className="wcl-stat-pill">
              <div className="wcl-stat-pill-label">Matching Logs</div>
              <div className="wcl-stat-pill-val">{filteredFights.length.toLocaleString()}</div>
            </div>
            <div className="wcl-diff-pills-row">
              {[5, 4, 3, 1].map((dId) => {
                const dm = RAID_DIFFICULTIES[dId];
                const cnt = diffCounts[dId] || 0;
                if (!cnt) return null;
                return (
                  <button
                    key={dId}
                    className={`wcl-diff-pill ${selectedDifficulty === String(dId) ? "active" : ""}`}
                    style={{ color: dm.color, borderColor: `${dm.color}66` }}
                    onClick={() => {
                      setSelectedDifficulty((prev) => (prev === String(dId) ? "" : String(dId)));
                      setPage(1);
                    }}
                    title={`Filter by ${dm.name}`}
                  >
                    {dm.shortName}: {cnt}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="wcl-filter-bar">
          <div className="wcl-field" style={{ flex: "1 1 200px", maxWidth: 280 }}>
            <Search size={14} color="var(--wcl-muted)" />
            <input
              type="text"
              className="wcl-input"
              style={{ width: "100%" }}
              placeholder="Player name or Report code..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="wcl-field">
            <label>Difficulty</label>
            <select
              className="wcl-select"
              value={selectedDifficulty}
              onChange={(e) => {
                setSelectedDifficulty(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Difficulties</option>
              <option value="5">Mythic</option>
              <option value="4">Heroic</option>
              <option value="3">Normal</option>
              <option value="1">LFR</option>
            </select>
          </div>

          <div className="wcl-field">
            <label>Spec</label>
            <select
              className="wcl-select"
              value={selectedSpecKey}
              onChange={(e) => {
                setSelectedSpecKey(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Specializations (36)</option>
              {LEGION_SPECS.map((s) => (
                <option key={s.specId} value={`${s.className}:${s.specName}`}>
                  {s.className} · {s.specName}
                </option>
              ))}
            </select>
          </div>

          <div className="wcl-field">
            <label>Role</label>
            <select
              className="wcl-select"
              value={selectedRole}
              onChange={(e) => {
                setSelectedRole(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              <option value="tank">Tank</option>
              <option value="healer">Healer</option>
              <option value="dps">DPS</option>
            </select>
          </div>

          <div className="wcl-field">
            <label>Sort</label>
            <select
              className="wcl-select"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as RaidSortKey);
                setPage(1);
              }}
            >
              <option value="duration_asc">Kill Time (Fastest)</option>
              <option value="dps_desc">Raid DPS (High → Low)</option>
              <option value="ilvl_desc">Avg ilvl (High → Low)</option>
              <option value="deaths_asc">Deaths (Fewest)</option>
            </select>
          </div>

          <button className="wcl-btn" onClick={resetFilters}>
            <RotateCcw size={13} />
            Reset
          </button>
        </div>

        {bossError && <div className="wcl-error-banner">{bossError}</div>}

        {loadingBoss && (
          <div className="wcl-loading-box">
            <h3 style={{ margin: "0 0 8px", color: "var(--wcl-gold)" }}>Loading {activeBoss.name}...</h3>
            <div style={{ color: "var(--wcl-muted)", fontSize: 12.5 }}>
              Fetching boss rankings index
            </div>
          </div>
        )}

        {!loadingBoss && !bossError && (
          <>
            <Pagination
              totalItems={filteredFights.length}
              page={safePage}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(sz) => {
                setPageSize(sz);
                setPage(1);
              }}
            />

            <div className="wcl-table-wrap">
              <table className="wcl-table">
                <thead>
                  <tr>
                    <th style={{ width: 52 }}>Rank</th>
                    <th style={{ width: 88 }}>Diff</th>
                    <th>Boss</th>
                    <th style={{ width: 72 }}>Time</th>
                    <th className="num" style={{ width: 56 }}>Size</th>
                    <th className="num" style={{ width: 64 }}>ilvl</th>
                    <th className="num" style={{ width: 88 }}>Raid DPS</th>
                    <th className="num" style={{ width: 88 }}>Raid HPS</th>
                    <th className="num" style={{ width: 62 }}>Deaths</th>
                    <th>Top DPS / Roster</th>
                    <th style={{ width: 132 }}>Report</th>
                  </tr>
                </thead>
                <tbody>
                  {pageFights.length === 0 ? (
                    <tr>
                      <td colSpan={11} style={{ textAlign: "center", padding: 36, color: "var(--wcl-muted)" }}>
                        No raid logs match your current filters.
                      </td>
                    </tr>
                  ) : (
                    pageFights.map((f, idx) => {
                      const rank = (safePage - 1) * pageSize + idx + 1;
                      const boss = RAID_BOSS_BY_ID[f.encounter_id];
                      const diffMeta = RAID_DIFFICULTIES[f.difficulty || 0];
                      const totalDps = f.total_dps ?? f.participants.reduce((s, p) => s + (p.dps || 0), 0);
                      const totalHps = f.total_hps ?? f.participants.reduce((s, p) => s + (p.hps || 0), 0);
                      const raidSize = f.raid_size ?? f.participants.length;

                      return (
                        <tr
                          key={f.fight_uid}
                          className="clickable"
                          onClick={() => onSelectFight(f)}
                        >
                          <td style={{ color: rank <= 3 ? "var(--wcl-gold)" : "var(--wcl-muted)", fontWeight: 700 }}>
                            #{rank}
                          </td>
                          <td>
                            <span
                              className="wcl-diff-badge"
                              style={{
                                color: diffMeta?.color || "#cbd5e1",
                                borderColor: `${diffMeta?.color || "#64748b"}66`,
                                background: `${diffMeta?.color || "#64748b"}18`,
                              }}
                            >
                              {diffMeta?.name || `Diff ${f.difficulty}`}
                            </span>
                          </td>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <img
                                src={getWclBossIconUrl(f.encounter_id)}
                                alt=""
                                className="wcl-icon"
                                loading="lazy"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).src = getWowheadIconUrl("inv_misc_questionmark", "small");
                                }}
                              />
                              <span style={{ fontWeight: 600 }}>
                                {boss?.name || f.encounter_slug}
                              </span>
                            </div>
                          </td>
                          <td style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>
                            {formatDurationMs(f.duration_ms)}
                          </td>
                          <td className="num" style={{ color: "var(--wcl-muted)" }}>{raidSize}p</td>
                          <td className="num" style={{ fontWeight: 600, color: "var(--wcl-gold)" }}>
                            {f.avg_ilvl ? f.avg_ilvl.toFixed(0) : "—"}
                          </td>
                          <td className="num" style={{ fontWeight: 700, color: "var(--wcl-blue)" }}>
                            {formatNumberCompact(totalDps)}
                          </td>
                          <td className="num" style={{ fontWeight: 600, color: "var(--wcl-green)" }}>
                            {formatNumberCompact(totalHps)}
                          </td>
                          <td className="num" style={{ color: f.deaths > 0 ? "var(--wcl-red)" : "var(--wcl-green)", fontWeight: 600 }}>
                            {f.deaths}
                          </td>
                          <td>{renderRosterPreview(f)}</td>
                          <td style={{ fontFamily: "monospace", fontSize: 11.5, color: "var(--wcl-muted)" }}>
                            {f.report_code}#{f.fight_id}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              totalItems={filteredFights.length}
              page={safePage}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(sz) => {
                setPageSize(sz);
                setPage(1);
              }}
            />
          </>
        )}
      </main>
    </div>
  );
}
