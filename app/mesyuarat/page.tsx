"use client";

import { Shell } from "@/components/Shell";
import { AktivitiList } from "@/components/pages/Aktiviti";

export default function Page() {
  return (
    <Shell>
      <AktivitiList group="MESYUARAT" />
    </Shell>
  );
}
