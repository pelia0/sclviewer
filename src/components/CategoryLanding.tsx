import { ArrowRight, KeyRound, Shield } from "lucide-react";
import {
  getWclZoneIconUrl,
  getWowheadIconUrl,
  LEGION_DUNGEONS,
  LEGION_RAIDS,
} from "../data/legionConstants";
import type { CatalogPayload, RaidsIndexPayload } from "../types/wcl";

interface CategoryLandingProps {
  mplusCatalog: CatalogPayload | null;
  raidsIndex: RaidsIndexPayload | null;
  onOpenMplus: () => void;
  onOpenRaids: (zoneId?: number) => void;
}

export function CategoryLanding({
  mplusCatalog,
  raidsIndex,
  onOpenMplus,
  onOpenRaids,
}: CategoryLandingProps) {
  const mplusCount = mplusCatalog?.total_fights ?? 0;
  const highestKey =
    mplusCatalog && mplusCatalog.fights.length > 0
      ? Math.max(...mplusCatalog.fights.map((f) => f.keystone_level))
      : 0;
  const raidsTotal = raidsIndex?.total_fights ?? 0;

  return (
    <div className="wcl-landing">
      <div className="wcl-landing-hero">
        <div className="wcl-landing-badge">World of Warcraft · Legion 7.3.5</div>
        <h1 className="wcl-landing-title">Choose Content Category</h1>
        <p className="wcl-landing-subtitle">
          Browse archived WarcraftLogs parses with full combat breakdowns, gear, stats, talents, casts, buffs, deaths &amp; 2D replay
        </p>
      </div>

      <div className="wcl-category-grid">
        {/* Raids Category Card */}
        <section className="wcl-category-card wcl-category-raids">
          <div className="wcl-category-header" onClick={() => onOpenRaids()}>
            <div className="wcl-category-icon-wrap wcl-category-icon-raid">
              <Shield size={26} />
            </div>
            <div>
              <h2 className="wcl-category-title">Legion Raids</h2>
              <div className="wcl-category-meta">
                <span>
                  <strong style={{ color: "var(--wcl-gold)" }}>{raidsTotal.toLocaleString()}</strong> boss logs
                </span>
                <span>·</span>
                <span>5 Raid Tiers</span>
                <span>·</span>
                <span>Mythic / Heroic / Normal / LFR</span>
              </div>
            </div>
          </div>

          <div className="wcl-category-list">
            {LEGION_RAIDS.map((raid) => {
              const count = raidsIndex?.zones?.[String(raid.zoneId)]?.total ?? 0;
              return (
                <button
                  key={raid.zoneId}
                  className="wcl-category-quick-row"
                  onClick={() => onOpenRaids(raid.zoneId)}
                >
                  <span className="wcl-category-quick-left">
                    <img
                      src={getWclZoneIconUrl(raid.zoneId)}
                      alt=""
                      className="wcl-icon"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = getWowheadIconUrl("inv_misc_questionmark", "small");
                      }}
                    />
                    <span>
                      <strong>{raid.name}</strong>
                      <small className="wcl-quick-patch">Patch {raid.patch} · {raid.bosses.length} bosses</small>
                    </span>
                  </span>
                  <span className="wcl-dungeon-count">{count.toLocaleString()}</span>
                </button>
              );
            })}
          </div>

          <button className="wcl-btn wcl-btn-primary wcl-category-cta" onClick={() => onOpenRaids()}>
            <span>Browse Raids</span>
            <ArrowRight size={15} />
          </button>
        </section>

        {/* Mythic+ Category Card */}
        <section className="wcl-category-card wcl-category-mplus">
          <div className="wcl-category-header" onClick={onOpenMplus}>
            <div className="wcl-category-icon-wrap wcl-category-icon-mplus">
              <KeyRound size={26} />
            </div>
            <div>
              <h2 className="wcl-category-title">Mythic+ Keys (Season 5)</h2>
              <div className="wcl-category-meta">
                <span>
                  <strong style={{ color: "var(--wcl-blue)" }}>{mplusCount.toLocaleString()}</strong> keystone runs
                </span>
                <span>·</span>
                <span>{LEGION_DUNGEONS.length} Dungeons</span>
                {highestKey > 0 && (
                  <>
                    <span>·</span>
                    <span style={{ color: "#ff8000", fontWeight: 700 }}>Top +{highestKey}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="wcl-category-dungeon-preview">
            {LEGION_DUNGEONS.slice(0, 9).map((d) => (
              <div key={d.id} className="wcl-dungeon-mini-chip">
                <img
                  src={getWowheadIconUrl(d.icon, "small")}
                  alt=""
                  className="wcl-icon wcl-icon-sm"
                  loading="lazy"
                />
                <span>{d.name}</span>
              </div>
            ))}
            <div className="wcl-dungeon-mini-chip" style={{ color: "var(--wcl-muted)" }}>
              +{LEGION_DUNGEONS.length - 9} more dungeons...
            </div>
          </div>

          <button className="wcl-btn wcl-btn-primary wcl-category-cta" onClick={onOpenMplus}>
            <span>Browse Mythic+ Keys</span>
            <ArrowRight size={15} />
          </button>
        </section>
      </div>
    </div>
  );
}
