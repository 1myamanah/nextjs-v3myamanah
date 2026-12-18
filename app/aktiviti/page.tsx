"use client";

import { useEffect, useState } from "react";
import { getQueryParam } from "@/lib/client";
import { Shell } from "@/components/Shell";
import { AktivitiList } from "@/components/pages/Aktiviti";
import { PublicActivityPage } from "@/components/public/PublicActivityPage";

export default function Page() {
  const [state, setState] = useState<{ ready: boolean; ref: string }>({ ready: false, ref: "" });
  useEffect(() => {
    setState({ ready: true, ref: getQueryParam("ref").trim() });
  }, []);
  if (!state.ready) return null;
  if (state.ref) return <PublicActivityPage refNo={state.ref} />;
  return (
    <Shell>
      <AktivitiList group="AKTIVITI" />
    </Shell>
  );
}
