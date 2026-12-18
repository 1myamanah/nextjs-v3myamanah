"use client";

import { useParams } from "next/navigation";
import { Shell } from "@/components/Shell";
import { PertubuhanDetail } from "@/components/pages/Pertubuhan";

export default function Page() {
  const params = useParams();
  const id = Number(params?.id || 0);
  return (
    <Shell>
      <PertubuhanDetail id={id} />
    </Shell>
  );
}
