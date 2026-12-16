import { Suspense } from "react";
import OrgProfile from "@/components/plant/OrgProfile";

export const metadata = { title: "Organisation profile" };

export default function OrganisationPage() {
  return <Suspense fallback={null}><OrgProfile /></Suspense>;
}
