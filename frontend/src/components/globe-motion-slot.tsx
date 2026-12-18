"use client";

import { useEffect, useState } from "react";

type MotionAsset = { src: string; type: "video" | "image" };

export function GlobeMotionSlot({
  className = "",
  slot = "transfers",
}: {
  className?: string;
  slot?: "transfers" | "routes";
}) {
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [asset, setAsset] = useState<MotionAsset | null>(null);

  useEffect(() => {
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; addEventListener?: (name: string, handler: () => void) => void; removeEventListener?: (name: string, handler: () => void) => void } }).connection;
    const updatePreference = () => setMotionAllowed(!motionPreference.matches && !connection?.saveData);
    updatePreference();
    motionPreference.addEventListener("change", updatePreference);
    connection?.addEventListener?.("change", updatePreference);
    return () => {
      motionPreference.removeEventListener("change", updatePreference);
      connection?.removeEventListener?.("change", updatePreference);
    };
  }, []);

  useEffect(() => {
    if (!motionAllowed) {
      setAsset(null);
      return;
    }

    let active = true;
    async function findAsset() {
      try {
        const response = await fetch(`/api/media/globe?slot=${slot}`, { cache: "no-store" });
        if (!active) return;
        if (!response.ok) throw new Error("Could not check the local animation.");
        const result = await response.json() as { asset: MotionAsset | null };
        if (active) {
          setAsset(result.asset);
        }
      } catch {
        if (active) setAsset(null);
      }
    }
    void findAsset();
    return () => { active = false; };
  }, [motionAllowed, slot]);

  const paused = !motionAllowed;
  return (
    <figure className={`globe-slot ${paused ? "globe-slot-paused" : "globe-slot-active"} ${className}`} aria-label="Cross-border and local contribution routes into a shared group fund">
      <div className="globe-slot-art" aria-hidden="true">
        <svg className="globe-map" viewBox="0 0 640 410" fill="none">
          <defs>
            <pattern id={`globe-dots-${slot}`} width="12" height="12" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.25" fill="currentColor" />
            </pattern>
            <mask id={`globe-shape-${slot}`}>
              <rect width="640" height="410" fill="black" />
              <path d="M75 132 102 101 145 88 164 65 212 70 236 94 269 95 285 119 269 142 246 154 236 181 214 197 209 224 183 239 168 270 140 263 125 238 105 232 95 207 72 191 67 161Z" fill="white" />
              <path d="m272 245 25-16 38 7 28 24 6 36-18 25-8 39-25 20-21-26-2-36-17-31-18-20Z" fill="white" />
              <path d="m314 97 31-23 51 3 19-17 48 10 18 24 45 4 25 30-7 30-30 7-14 26-29 5-15 35-27 4-25 24-32-14-10-30-26-4-10-28-30-12-9-33-19-9Z" fill="white" />
              <path d="m490 255 33-14 35 10 21 28-14 29-34 7-29-18-20-20Z" fill="white" />
            </mask>
          </defs>
          <rect width="640" height="410" fill={`url(#globe-dots-${slot})`} mask={`url(#globe-shape-${slot})`} />
          {/* Cross-border and local mesh paths converging into the shared pool */}
          <path className="globe-route" d="M168 158C232 108 296 122 338 205" />
          <path className="globe-route globe-route-secondary" d="M330 112C342 146 344 176 338 205" />
          <path className="globe-route" d="M510 148C456 146 392 172 338 205" />
          <path className="globe-route globe-route-secondary" d="M306 238C318 225 328 215 338 205" />
          <path className="globe-route" d="M398 232C374 222 356 214 338 205" />
          {/* Origin nodes */}
          <circle className="globe-ping globe-ping-secondary" cx="168" cy="158" r="5" />
          <circle className="globe-ping globe-ping-secondary" cx="330" cy="112" r="5" />
          <circle className="globe-ping globe-ping-secondary" cx="510" cy="148" r="5" />
          <circle className="globe-ping" cx="306" cy="238" r="4.5" />
          <circle className="globe-ping" cx="398" cy="232" r="4.5" />
          {/* Shared fund pool hub */}
          <circle cx="338" cy="205" r="14" fill="rgba(249,115,22,0.18)" />
          <circle className="globe-ping" cx="338" cy="205" r="6.5" />
        </svg>
      </div>
      {motionAllowed && asset?.type === "video" && (
        <video className="globe-slot-media" autoPlay loop muted playsInline preload="none" aria-hidden="true">
          <source src={asset.src} type={asset.src.endsWith(".webm") ? "video/webm" : "video/mp4"} />
        </video>
      )}
      {motionAllowed && asset?.type === "image" && <img className="globe-slot-media" src={asset.src} alt="" />}
      <figcaption className="globe-slot-caption">
        {paused
          ? "Group contributions, kept together."
          : asset
            ? "Contributions from across borders and at home flow into one fund."
            : "One shared fund for contributions near and far."}
      </figcaption>
    </figure>
  );
}
