"use client";

import { useParams } from "next/navigation";
import { PublicActivityPage } from "@/components/public/PublicActivityPage";

export default function Page() {
  const params = useParams();
  const code = String(params?.code || "").trim();
  const ref = String(params?.ref || "").trim();
  return <PublicActivityPage refNo={code && ref ? `${code}/${ref}` : ""} />;
}
