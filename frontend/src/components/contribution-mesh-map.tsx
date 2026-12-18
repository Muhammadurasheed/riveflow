"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

type CountryId = "usa" | "uk" | "ghana" | "nigeria" | "kenya" | "south-africa";
type CorridorId =
  | "uk-nigeria"
  | "ghana-nigeria"
  | "nigeria-usa"
  | "south-africa-usa"
  | "usa-ghana"
  | "kenya-ghana";

interface CountryMarker {
  id: CountryId;
  label: string;
  x: number;
  y: number;
  flag: "us" | "uk" | "gh" | "ng" | "ke" | "za";
}

interface Corridor {
  id: CorridorId;
  from: CountryId;
  to: CountryId;
  path: string;
}

interface RouteGroup {
  id: CountryId;
  label: string;
  title: string;
  description: string;
  focusCorridors: CorridorId[];
  focus: { x: number; y: number };
}

const COUNTRIES: CountryMarker[] = [
  { id: "usa", label: "United States", x: 329, y: 274, flag: "us" },
  { id: "uk", label: "United Kingdom", x: 629, y: 229, flag: "uk" },
  { id: "ghana", label: "Ghana", x: 629, y: 374, flag: "gh" },
  { id: "nigeria", label: "Nigeria", x: 663, y: 375, flag: "ng" },
  { id: "kenya", label: "Kenya", x: 752, y: 404, flag: "ke" },
  { id: "south-africa", label: "South Africa", x: 701, y: 499, flag: "za" },
];

const CORRIDORS: Corridor[] = [
  { id: "uk-nigeria", from: "uk", to: "nigeria", path: "M 629 229 C 654 256 676 328 668 357" },
  { id: "ghana-nigeria", from: "ghana", to: "nigeria", path: "M 631 362 C 634 338 655 338 659 358" },
  { id: "nigeria-usa", from: "nigeria", to: "usa", path: "M 651 365 C 552 287 437 237 344 269" },
  { id: "south-africa-usa", from: "south-africa", to: "usa", path: "M 689 490 C 588 410 434 324 343 281" },
  { id: "usa-ghana", from: "usa", to: "ghana", path: "M 343 273 C 424 264 543 312 616 365" },
  { id: "kenya-ghana", from: "kenya", to: "ghana", path: "M 738 407 C 716 413 673 405 640 382" },
];

const ROUTE_GROUPS: RouteGroup[] = [
  {
    id: "nigeria",
    label: "Nigeria",
    title: "Nigeria connects incoming and outgoing payments.",
    description: "The UK and Ghana send payments to Nigeria. Nigeria also sends payments to the USA.",
    focusCorridors: ["uk-nigeria", "ghana-nigeria", "nigeria-usa"],
    focus: { x: 0.505, y: 0.49 },
  },
  {
    id: "usa",
    label: "USA",
    title: "Payments enter and leave the USA.",
    description: "Nigeria and South Africa send payments to the USA. The USA also sends payments to Ghana.",
    focusCorridors: ["nigeria-usa", "south-africa-usa", "usa-ghana"],
    focus: { x: 0.251, y: 0.357 },
  },
  {
    id: "ghana",
    label: "Ghana",
    title: "Payments enter and leave Ghana.",
    description: "The USA and Kenya send payments to Ghana. Ghana also sends payments to Nigeria.",
    focusCorridors: ["usa-ghana", "kenya-ghana", "ghana-nigeria"],
    focus: { x: 0.48, y: 0.488 },
  },
];

const CYCLE_INTERVAL_MS = 6500;
const FOCUS_SCALE = 1.26;

function CountryFlag({ country }: { country: CountryMarker }) {
  const clipId = `corridor-flag-${country.id}`;
  return (
    <g transform={`translate(${country.x} ${country.y})`} role="img" aria-label={country.label}>
      <circle r="14" fill="var(--paper)" fillOpacity="0.96" />
      <defs>
        <clipPath id={clipId}>
          <circle r="11" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {country.flag === "us" && (
          <>
            <rect x="-13" y="-13" width="26" height="26" fill="#ffffff" />
            {[-11, -7, -3, 1, 5, 9].map((y) => (
              <rect key={y} x="-13" y={y} width="26" height="2" fill="var(--color-crimson)" />
            ))}
            <rect x="-13" y="-13" width="12" height="11" fill="var(--ink)" />
          </>
        )}
        {country.flag === "uk" && (
          <>
            <rect x="-13" y="-13" width="26" height="26" fill="var(--ink)" />
            <path d="M-13 -10 L-10 -13 L13 10 L10 13 Z M10 -13 L13 -10 L-10 13 L-13 10 Z" fill="#ffffff" />
            <path d="M-13 -8 L-10 -11 L13 8 L10 11 Z M10 -11 L13 -8 L-10 11 L-13 8 Z" fill="var(--color-crimson)" />
            <rect x="-3" y="-13" width="6" height="26" fill="#ffffff" />
            <rect x="-13" y="-3" width="26" height="6" fill="#ffffff" />
            <rect x="-1.5" y="-13" width="3" height="26" fill="var(--color-crimson)" />
            <rect x="-13" y="-1.5" width="26" height="3" fill="var(--color-crimson)" />
          </>
        )}
        {country.flag === "gh" && (
          <>
            <rect x="-13" y="-13" width="26" height="9" fill="var(--color-crimson)" />
            <rect x="-13" y="-4" width="26" height="8" fill="var(--color-gold)" />
            <rect x="-13" y="4" width="26" height="9" fill="var(--green)" />
            <path d="M0 -3 L1.5 -1 L4 -1 L2 0.5 L2.8 3 L0 1.5 L-2.8 3 L-2 -0.5 L-4 -1 L-1.5 -1 Z" fill="var(--ink)" />
          </>
        )}
        {country.flag === "ng" && (
          <>
            <rect x="-13" y="-13" width="9" height="26" fill="var(--green)" />
            <rect x="-4" y="-13" width="8" height="26" fill="#ffffff" />
            <rect x="4" y="-13" width="9" height="26" fill="var(--green)" />
          </>
        )}
        {country.flag === "ke" && (
          <>
            <rect x="-13" y="-13" width="26" height="8" fill="var(--ink)" />
            <rect x="-13" y="-4" width="26" height="2" fill="#ffffff" />
            <rect x="-13" y="-2" width="26" height="7" fill="var(--color-crimson)" />
            <rect x="-13" y="5" width="26" height="2" fill="#ffffff" />
            <rect x="-13" y="7" width="26" height="6" fill="var(--green)" />
          </>
        )}
        {country.flag === "za" && (
          <>
            <rect x="-13" y="-13" width="26" height="26" fill="var(--green)" />
            <path d="M-13 -13 H13 V-6 H-3 L-13 1 Z" fill="var(--color-crimson)" />
            <path d="M-13 13 H13 V6 H-3 L-13 -1 Z" fill="var(--ink)" />
            <path d="M-13 -4 H13 V4 H-13 L-5 0 Z" fill="var(--color-gold)" />
            <path d="M-13 -2 H13 V2 H-13 L-8 0 Z" fill="var(--ink)" />
          </>
        )}
      </g>
      <circle r="11" fill="none" stroke="var(--paper)" strokeWidth="1.5" />
    </g>
  );
}

export function ContributionMeshMap() {
  const [activeGroupIndex, setActiveGroupIndex] = useState(0);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const update = () => setReduced(motionQuery.matches || Boolean(connection?.saveData));
    update();
    motionQuery.addEventListener("change", update);
    return () => motionQuery.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (reduced) return;
    const timer = window.setInterval(() => {
      setActiveGroupIndex((current) => (current + 1) % ROUTE_GROUPS.length);
    }, CYCLE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [reduced]);

  const currentGroup = ROUTE_GROUPS[activeGroupIndex] ?? ROUTE_GROUPS[0];
  const rawX = (0.5 - currentGroup.focus.x) * FOCUS_SCALE * 100;
  const rawY = (0.5 - currentGroup.focus.y) * FOCUS_SCALE * 100;
  const maxOffset = ((FOCUS_SCALE - 1) / 2) * 100;
  const translateX = Math.max(-maxOffset, Math.min(maxOffset, rawX));
  const translateY = Math.max(-maxOffset, Math.min(maxOffset, rawY));

  return (
    <div className="mesh-card">
      <div className="mesh-viewport">
        <div
          className="mesh-canvas"
          style={{
            transform: `translate(${translateX}%, ${translateY}%) scale(${FOCUS_SCALE})`,
            transition: reduced ? "none" : "transform 1.1s cubic-bezier(0.2, 0, 0, 1)",
          }}
        >
          <Image
            src="/media/payment-corridors-map.webp"
            alt="World map showing payment corridors between the United States, United Kingdom, Ghana, Nigeria, Kenya, and South Africa"
            fill
            priority
            sizes="(max-width: 900px) 100vw, 60vw"
            style={{ objectFit: "cover" }}
          />
          <svg viewBox="0 0 1312 767" className="mesh-svg" aria-hidden="true">
            <defs>
              <marker
                id="corridor-arrow"
                markerWidth="10"
                markerHeight="10"
                refX="8"
                refY="5"
                orient="auto"
                markerUnits="userSpaceOnUse"
              >
                <path d="M1 1 L9 5 L1 9 Z" fill="var(--accent)" />
              </marker>
            </defs>
            {CORRIDORS.map((route, index) => {
              const focused = currentGroup.focusCorridors.includes(route.id);
              return (
                <g key={route.id}>
                  <path
                    d={route.path}
                    fill="none"
                    stroke="var(--accent)"
                    strokeOpacity={focused ? 0.25 : 0.08}
                    strokeWidth={focused ? 8 : 4}
                    strokeLinecap="round"
                  />
                  <path
                    id={`corridor-path-${route.id}`}
                    d={route.path}
                    fill="none"
                    stroke="var(--accent)"
                    strokeOpacity={focused ? 0.96 : 0.55}
                    strokeWidth={focused ? 2.8 : 1.8}
                    strokeLinecap="round"
                    markerEnd="url(#corridor-arrow)"
                  />
                  {!reduced && (
                    <circle
                      r="5"
                      fill="var(--paper)"
                      stroke="var(--accent)"
                      strokeWidth="3"
                    >
                      <animateMotion
                        dur={`${4.4 + index * 0.25}s`}
                        begin="0s"
                        repeatCount="indefinite"
                      >
                        <mpath href={`#corridor-path-${route.id}`} />
                      </animateMotion>
                    </circle>
                  )}
                </g>
              );
            })}
            {COUNTRIES.map((country) => (
              <CountryFlag key={country.id} country={country} />
            ))}
          </svg>
        </div>
      </div>
    </div>
  );
}
