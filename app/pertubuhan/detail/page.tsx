"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Shell } from "@/components/Shell";
import { PertubuhanDetail } from "@/components/pages/Pertubuhan";

function Inner() {
  const sp = useSearchParams();
  const id = Number(sp.get("id") || 0);
  return (
    <Shell>
      <PertubuhanDetail id={id} />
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
