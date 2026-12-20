"use client";

import { useEffect } from "react";

export function Wake() {
  useEffect(() => {
    void fetch("/api/health", { cache: "no-store" }).catch(() => {});
  }, []);
  return null;
}
