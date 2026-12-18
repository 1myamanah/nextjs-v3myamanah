"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Shell } from "@/components/Shell";
import { KeahlianDetail } from "@/components/pages/KeahlianDetail";

function Inner() {
  const sp = useSearchParams();
  const id = Number(sp.get("id") || 0);
  return (
    <Shell>
      <KeahlianDetail id={id} />
    </Shell>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Inner />
    </Suspense>
  );
}
