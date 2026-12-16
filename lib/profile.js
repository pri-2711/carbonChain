"use client";
// Who and where the assessment is for, kept only in this browser tab (sessionStorage).
// The name titles the report. The location (state, district, place and whether it is urban or rural) chooses the
// electricity tariff, the fuel prices and the plantation search. None of it is stored on the server.
import { useEffect, useState } from "react";
import { canonicalDistrict, canonicalState } from "./geography.js";

const KEY = "carbon-chain-profile";
const BASES = ["district", "geocoder", "assumed"];

export function cleanProfile(p = {}) {
  const state = canonicalState(p.state) ?? "";
  const type = p.settlement?.type;
  return {
    name: String(p.name ?? "").trim().slice(0, 60),
    state,
    district: (state && canonicalDistrict(state, p.district)) || "",
    city: String(p.city ?? "").trim().slice(0, 60),
    // null until the place has been looked at; never defaulted, so no tariff is chosen without a reason
    settlement: type === "urban" || type === "rural" ? { type, basis: BASES.includes(p.settlement.basis) ? p.settlement.basis : "assumed" } : null,
  };
}

export const saveProfile = (p) => sessionStorage.setItem(KEY, JSON.stringify(cleanProfile(p)));

export function readProfile() {
  try {
    return cleanProfile(JSON.parse(sessionStorage.getItem(KEY)) ?? {});
  } catch {
    return cleanProfile();
  }
}

// { profile, ready }. profile is empty until the browser has been read.
export function useProfile() {
  const [state, setState] = useState({ profile: cleanProfile(), ready: false });
  useEffect(() => setState({ profile: readProfile(), ready: true }), []);
  return state;
}
