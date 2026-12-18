"use client";

import { useParams } from "next/navigation";
import { Shell } from "@/components/Shell";
import { KeahlianDetail } from "@/components/pages/KeahlianDetail";

export default function Page() {
  const params = useParams();
  const id = Number(params?.id || 0);
  return (
    <Shell>
      <KeahlianDetail id={id} />
    </Shell>
  );
}
