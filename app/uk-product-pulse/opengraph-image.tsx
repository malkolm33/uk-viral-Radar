import { ImageResponse } from "next/og";
import { getPulse, signed, longDate } from "../lib/pulse";

// Share image for /uk-product-pulse, redrawn from the day's figures, so a link
// posted today shows today's numbers. Aggregates only, like the page itself.
export const alt = "UK Product Pulse - daily interest signals from UK Viral Radar";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 3600;

const UP = { ink: "#1D4ED8", tint: "#DBEAFE" };
const DOWN = { ink: "#B91C1C", tint: "#FEE2E2" };
const FLAT = { ink: "#475569", tint: "#E2E8F0" };
const tone = (v: number | null) => (v === null ? FLAT : v > 5 ? UP : v < -5 ? DOWN : FLAT);

export default async function PulseImage() {
  const pulse = await getPulse();
  const counted = pulse ? pulse.tracked - pulse.mood.noData : 0;
  const parts = pulse
    ? [
        { label: "Falling", n: pulse.mood.falling, c: DOWN },
        { label: "Flat", n: pulse.mood.flat, c: FLAT },
        { label: "Rising", n: pulse.mood.rising, c: UP },
      ].filter((p) => p.n > 0)
    : [];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "48px 60px",
          background: "linear-gradient(135deg, #E0F2FE 0%, #CCFBF1 100%)",
          border: "10px solid #14B8A6",
          color: "#0F172A",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 800 }}>UK Product Pulse</div>
          <div style={{ display: "flex", fontSize: 26, color: "#0F766E", fontWeight: 600 }}>
            {pulse ? longDate(pulse.day) : "UK Viral Radar"}
          </div>
        </div>

        {pulse ? (
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", alignItems: "baseline" }}>
              <div style={{ display: "flex", fontSize: 120, fontWeight: 800, color: UP.ink, lineHeight: 1 }}>{pulse.mood.rising}</div>
              <div style={{ display: "flex", fontSize: 40, fontWeight: 600, marginLeft: 20 }}>
                {`of ${counted} tracked products rising in UK search interest`}
              </div>
            </div>
            <div style={{ display: "flex", width: "100%", height: 54, marginTop: 26, borderRadius: 14, overflow: "hidden" }}>
              {parts.map((p) => (
                <div
                  key={p.label}
                  style={{
                    display: "flex",
                    flexGrow: p.n,
                    flexBasis: 0,
                    minWidth: 150,
                    alignItems: "center",
                    justifyContent: "center",
                    background: p.c.tint,
                    color: p.c.ink,
                    fontSize: 26,
                    fontWeight: 700,
                  }}
                >
                  {`${p.label} ${p.n}`}
                </div>
              ))}
            </div>
            <div style={{ display: "flex", marginTop: 26 }}>
              {pulse.signals.map((s, i) => {
                const t = tone(s.median);
                return (
                  <div
                    key={s.key}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      flexGrow: 1,
                      flexBasis: 0,
                      marginLeft: i === 0 ? 0 : 20,
                      padding: "16px 22px",
                      background: "#FFFFFF",
                      border: "2px solid #BAE6FD",
                      borderRadius: 16,
                    }}
                  >
                    <div style={{ display: "flex", fontSize: 22, color: "#475569" }}>{s.label}</div>
                    <div style={{ display: "flex", fontSize: 44, fontWeight: 800, color: t.ink }}>{signed(s.median)}</div>
                    <div style={{ display: "flex", fontSize: 18, color: "#475569" }}>median, week on week</div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", fontSize: 40, fontWeight: 600 }}>Daily interest signals for UK sellers</div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, color: "#475569" }}>
          <div style={{ display: "flex" }}>Interest signals, not sales figures. Updated daily.</div>
          <div style={{ display: "flex", fontWeight: 700, color: "#0F766E" }}>ukviralradar.com/uk-product-pulse</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
