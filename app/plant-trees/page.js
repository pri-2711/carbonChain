import { Suspense } from "react";
import PlantTrees from "@/components/plant/PlantTrees";

export const metadata = { title: "Plant trees with an organisation" };

export default function PlantTreesPage() {
  return <Suspense fallback={null}><PlantTrees /></Suspense>;
}
