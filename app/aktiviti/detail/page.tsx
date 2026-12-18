"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Shell } from "@/components/Shell";
import { AktivitiDetail } from "@/components/pages/Aktiviti";

function Inner() {
  const sp = useSearchParams();
  const id = Number(sp.get("id") || 0);
  return (
    <Shell>
      <AktivitiDetail id={id} />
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
