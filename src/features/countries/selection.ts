"use client";
import { useSyncExternalStore } from "react";
import { countrySchema, type CountryCode } from "./index";
const key = "atoutprix.country";
const event = "atoutprix-country-change";
let memory: CountryCode = "ML";
function snapshot(): CountryCode {
  try {
    return countrySchema.safeParse(localStorage.getItem(key)).data ?? memory;
  } catch {
    return memory;
  }
}
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(event, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(event, callback);
  };
}
export function useCountry() {
  return useSyncExternalStore(subscribe, snapshot, () => "ML" as CountryCode);
}
export function selectCountry(value: string) {
  memory = countrySchema.parse(value);
  try {
    localStorage.setItem(key, memory);
  } catch {}
  window.dispatchEvent(new Event(event));
}
