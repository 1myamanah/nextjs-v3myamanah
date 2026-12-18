"use client";

import { useParams } from "next/navigation";
import { Shell } from "@/components/Shell";
import { PertubuhanForm } from "@/components/pages/Pertubuhan";

export default function Page() {
  const params = useParams();
  const id = Number(params?.id || 0);
  return (
    <Shell>
      <PertubuhanForm id={id} />
    </Shell>
  );
}
