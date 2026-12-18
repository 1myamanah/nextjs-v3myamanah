"use client";

import { useParams } from "next/navigation";
import { Shell } from "@/components/Shell";
import { AktivitiDetail } from "@/components/pages/Aktiviti";

export default function Page() {
  const params = useParams();
  const id = Number(params?.id || 0);
  return (
    <Shell>
      <AktivitiDetail id={id} />
    </Shell>
  );
}
