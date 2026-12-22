"use client";
import { useEffect, useRef } from "react";
import { countVisit } from "@/app/demande/actions";
export function Visit({ event }: { event: "home" | "demo" }) {
  const sent = useRef(false);
  useEffect(() => {
    if (!sent.current) {
      sent.current = true;
      void countVisit(event).catch(() => {});
    }
  }, [event]);
  return null;
}
