"use client";
// Who and where the assessment is for, kept only in this browser tab (sessionStorage).
// The name titles the report. The location chooses the electricity tariff, the fuel prices and the plantation search.
// None of it is stored on the server, and the name is never sent anywhere.
import { useEffect, useState } from "react";
import { AREAS, canonicalDistrict } from "./location.js";

const KEY = "carbon-chain-profile";

export function cleanProfile(p = {}) {
  return {
    name: String(p.name ?? "").trim().slice(0, 60),
    city: String(p.city ?? "").trim().slice(0, 60),
    district: canonicalDistrict(p.district) ?? "",
    area: AREAS.includes(p.area) ? p.area : "urban",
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
