"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Shell } from "@/components/Shell";
import { PertubuhanForm } from "@/components/pages/Pertubuhan";

function Inner() {
  const sp = useSearchParams();
  const id = Number(sp.get("id") || 0);
  return (
    <Shell>
      <PertubuhanForm id={id} />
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
