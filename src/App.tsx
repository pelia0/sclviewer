import { useCallback, useEffect, useState } from "react";
import { CategoryLanding } from "./components/CategoryLanding";
import { ExplorerView } from "./components/ExplorerView";
import { FightView } from "./components/FightView";
import { RaidExplorerView } from "./components/RaidExplorerView";
import { LEGION_RAIDS, RAID_BY_ID } from "./data/legionConstants";
import type {
  CatalogFight,
  CatalogPayload,
  RaidsIndexPayload,
  RaidZonePayload,
  SpellDict,
} from "./types/wcl";

type RouteState =
  | { view: "landing" }
  | { view: "mplus" }
  | { view: "raids"; zoneId: number; bossId: number | null }
  | { view: "fightMplus"; fightUid: string }
  | { view: "fightRaid"; zoneId: number; bossId: number; fightUid: string };

const DEFAULT_RAID_ZONE_ID = LEGION_RAIDS[0].zoneId; // 17 (Antorus)

function parseHashRoute(): RouteState {
  const hash = window.location.hash;
  if (!hash || hash === "#" || hash === "#/") {
    return { view: "landing" };
  }
  const raidFight = hash.match(/^#\/fight\/raid\/(\d+)\/(\d+)\/([^/?#]+)/);
  if (raidFight) {
    return {
      view: "fightRaid",
      zoneId: Number(raidFight[1]),
      bossId: Number(raidFight[2]),
      fightUid: decodeURIComponent(raidFight[3]),
    };
  }
  const mplusFight = hash.match(/^#\/fight\/mplus\/([^/?#]+)/);
  if (mplusFight) {
    return { view: "fightMplus", fightUid: decodeURIComponent(mplusFight[1]) };
  }
  // Legacy M+ share links: #/fight/<fight_uid>
  const legacyFight = hash.match(/^#\/fight\/([^/?#]+)/);
  if (legacyFight) {
    return { view: "fightMplus", fightUid: decodeURIComponent(legacyFight[1]) };
  }
  const raidsZoneBoss = hash.match(/^#\/raids\/(\d+)\/(\d+)/);
  if (raidsZoneBoss) {
    return {
      view: "raids",
      zoneId: Number(raidsZoneBoss[1]),
      bossId: Number(raidsZoneBoss[2]),
    };
  }
  const raidsZone = hash.match(/^#\/raids\/(\d+)/);
  if (raidsZone) {
    return { view: "raids", zoneId: Number(raidsZone[1]), bossId: null };
  }
  if (hash.startsWith("#/raids")) {
    return { view: "raids", zoneId: DEFAULT_RAID_ZONE_ID, bossId: null };
  }
  if (hash.startsWith("#/mplus")) {
    return { view: "mplus" };
  }
  return { view: "landing" };
}

function defaultBossForZone(raidsIndex: RaidsIndexPayload | null, zoneId: number): number {
  const raid = RAID_BY_ID[zoneId] || LEGION_RAIDS[0];
  const zoneMeta = raidsIndex?.zones?.[String(raid.zoneId)];
  if (zoneMeta?.boss_files) {
    const firstWithData = raid.bosses.find((b) => Boolean(zoneMeta.boss_files[String(b.id)]));
    if (firstWithData) return firstWithData.id;
    const anyKey = Object.keys(zoneMeta.boss_files)[0];
    if (anyKey) return Number(anyKey);
  }
  return raid.bosses[0].id;
}

export function App() {
  const [catalog, setCatalog] = useState<CatalogPayload | null>(null);
  const [raidsIndex, setRaidsIndex] = useState<RaidsIndexPayload | null>(null);
  const [raidBossCache, setRaidBossCache] = useState<Record<string, CatalogFight[]>>({});
  const [loadingBossKey, setLoadingBossKey] = useState<string | null>(null);
  const [bossError, setBossError] = useState<string>("");
  const [spellDict, setSpellDict] = useState<SpellDict | undefined>(undefined);
  const [error, setError] = useState<string>("");
  const [route, setRoute] = useState<RouteState>(parseHashRoute);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("./data/catalog.json").then((r) => {
        if (!r.ok) throw new Error(`Failed to load catalog.json (HTTP ${r.status})`);
        return r.json() as Promise<CatalogPayload>;
      }),
      fetch("./data/raids_index.json")
        .then((r) => (r.ok ? (r.json() as Promise<RaidsIndexPayload>) : null))
        .catch(() => null),
      fetch("./data/spells_dict.json")
        .then((r) => (r.ok ? (r.json() as Promise<SpellDict>) : undefined))
        .catch(() => undefined),
    ])
      .then(([cat, rIdx, spells]) => {
        if (cancelled) return;
        setCatalog(cat);
        setRaidsIndex(rIdx);
        setSpellDict(spells);
      })
      .catch((err) => {
        if (!cancelled) setError(String(err?.message || err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const ensureRaidBossLoaded = useCallback(
    async (zoneId: number, bossId: number) => {
      const key = `${zoneId}_${bossId}`;
      if (raidBossCache[key]) return;
      const meta = raidsIndex?.zones?.[String(zoneId)];
      const file = meta?.boss_files?.[String(bossId)] || `raids_${zoneId}_${bossId}.json`;
      setLoadingBossKey(key);
      setBossError("");
      try {
        const res = await fetch(`./data/${file}`);
        if (!res.ok) {
          throw new Error(`No raid logs found for boss ${bossId} (HTTP ${res.status})`);
        }
        const payload = (await res.json()) as RaidZonePayload;
        setRaidBossCache((prev) => ({ ...prev, [key]: payload.fights || [] }));
      } catch (err) {
        setBossError(String((err as Error)?.message || err));
      } finally {
        setLoadingBossKey((prev) => (prev === key ? null : prev));
      }
    },
    [raidBossCache, raidsIndex]
  );

  // Lazy-load active raid boss whenever route targets a raid view
  useEffect(() => {
    if (!raidsIndex) return;
    if (route.view === "raids") {
      const targetBoss = route.bossId ?? defaultBossForZone(raidsIndex, route.zoneId);
      void ensureRaidBossLoaded(route.zoneId, targetBoss);
    } else if (route.view === "fightRaid") {
      void ensureRaidBossLoaded(route.zoneId, route.bossId);
    }
  }, [route, raidsIndex, ensureRaidBossLoaded]);

  const navigate = (hash: string) => {
    window.location.hash = hash;
    setRoute(parseHashRoute());
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goLanding = () => navigate("");
  const goMplus = () => navigate("#/mplus");
  const goRaids = (zoneId?: number, bossId?: number) => {
    const targetZone =
      zoneId ??
      (raidsIndex?.zones?.[String(DEFAULT_RAID_ZONE_ID)]
        ? DEFAULT_RAID_ZONE_ID
        : Number(Object.keys(raidsIndex?.zones || {})[0] || DEFAULT_RAID_ZONE_ID));
    const targetBoss = bossId ?? defaultBossForZone(raidsIndex, targetZone);
    navigate(`#/raids/${targetZone}/${targetBoss}`);
  };

  const selectMplusFight = (fight: CatalogFight) => {
    navigate(`#/fight/mplus/${encodeURIComponent(fight.fight_uid)}`);
  };

  const selectRaidFight = (fight: CatalogFight) => {
    const zId = fight.zone_id || DEFAULT_RAID_ZONE_ID;
    const bId = fight.encounter_id;
    navigate(`#/fight/raid/${zId}/${bId}/${encodeURIComponent(fight.fight_uid)}`);
  };

  const activeRaidBossId =
    route.view === "raids"
      ? route.bossId ?? defaultBossForZone(raidsIndex, route.zoneId)
      : route.view === "fightRaid"
        ? route.bossId
        : null;

  const activeBossCacheKey =
    (route.view === "raids" || route.view === "fightRaid") && activeRaidBossId !== null
      ? `${route.zoneId}_${activeRaidBossId}`
      : null;

  const selectedMplusFight =
    route.view === "fightMplus" && catalog
      ? catalog.fights.find((f) => f.fight_uid === route.fightUid) || null
      : null;

  const selectedRaidFight =
    route.view === "fightRaid" && activeBossCacheKey && raidBossCache[activeBossCacheKey]
      ? raidBossCache[activeBossCacheKey].find((f) => f.fight_uid === route.fightUid) || null
      : null;

  const isRaidsActive = route.view === "raids" || route.view === "fightRaid";
  const isMplusActive = route.view === "mplus" || route.view === "fightMplus";
  const totalIndexedLogs = (catalog?.total_fights ?? 0) + (raidsIndex?.total_fights ?? 0);

  return (
    <div>
      <header className="wcl-topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div className="wcl-brand" onClick={goLanding}>
            <div className="wcl-brand-badge">WL</div>
            <span className="wcl-brand-title">WarcraftLogs</span>
            <span className="wcl-brand-sub">Legion 7.3.5</span>
          </div>

          <nav className="wcl-topbar-nav">
            <button
              className={`wcl-topbar-nav-btn ${isRaidsActive ? "active" : ""}`}
              onClick={() => goRaids()}
            >
              Raids
            </button>
            <button
              className={`wcl-topbar-nav-btn ${isMplusActive ? "active" : ""}`}
              onClick={goMplus}
            >
              Mythic+ Keys
            </button>
          </nav>
        </div>

        <div className="wcl-topbar-meta">
          {catalog && (
            <span>
              Total Logs: <strong style={{ color: "#e2e8f0" }}>{totalIndexedLogs.toLocaleString()}</strong>
            </span>
          )}
        </div>
      </header>

      {error && (
        <div style={{ maxWidth: 800, margin: "40px auto", padding: "0 20px" }}>
          <div className="wcl-error-banner">{error}</div>
        </div>
      )}

      {!catalog && !error && (
        <div className="wcl-loading-box">
          <h3 style={{ margin: "0 0 8px", color: "var(--wcl-gold)" }}>Loading Legion 7.3.5 Database...</h3>
          <div style={{ color: "var(--wcl-muted)", fontSize: 12.5 }}>
            Fetching raids &amp; Mythic+ catalog index
          </div>
        </div>
      )}

      {catalog && route.view === "landing" && (
        <CategoryLanding
          mplusCatalog={catalog}
          raidsIndex={raidsIndex}
          onOpenMplus={goMplus}
          onOpenRaids={goRaids}
        />
      )}

      {catalog && route.view === "mplus" && (
        <ExplorerView fights={catalog.fights} onSelectFight={selectMplusFight} />
      )}

      {catalog && route.view === "raids" && raidsIndex && activeRaidBossId !== null && activeBossCacheKey && (
        <RaidExplorerView
          raidsIndex={raidsIndex}
          selectedZoneId={route.zoneId}
          selectedBossId={activeRaidBossId}
          bossFights={raidBossCache[activeBossCacheKey] || null}
          loadingBoss={loadingBossKey === activeBossCacheKey && !raidBossCache[activeBossCacheKey]}
          bossError={bossError}
          onSelectZone={(zId) => goRaids(zId)}
          onSelectBoss={(bId) => navigate(`#/raids/${route.zoneId}/${bId}`)}
          onSelectFight={selectRaidFight}
        />
      )}

      {catalog && route.view === "raids" && !raidsIndex && (
        <div style={{ maxWidth: 800, margin: "40px auto", padding: "0 20px" }}>
          <div className="wcl-error-banner">
            Raid catalog index (<code>raids_index.json</code>) is not loaded yet.
          </div>
        </div>
      )}

      {catalog && route.view === "fightMplus" && selectedMplusFight && (
        <FightView fight={selectedMplusFight} spellDict={spellDict} onBack={goMplus} />
      )}

      {catalog && route.view === "fightRaid" && selectedRaidFight && (
        <FightView
          fight={selectedRaidFight}
          spellDict={spellDict}
          onBack={() => goRaids(route.zoneId, route.bossId)}
        />
      )}

      {catalog && route.view === "fightRaid" && !selectedRaidFight && (
        <div className="wcl-loading-box">
          <h3 style={{ margin: "0 0 8px", color: "var(--wcl-gold)" }}>
            {bossError ? "Unable to locate raid log" : "Loading Raid Boss Index..."}
          </h3>
          <div style={{ color: "var(--wcl-muted)", fontSize: 12.5 }}>
            {bossError || `Fetching boss ${route.bossId} rankings`}
          </div>
        </div>
      )}
    </div>
  );
}
