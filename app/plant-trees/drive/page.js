import { Suspense } from "react";
import DriveScreen from "@/components/plant/DriveScreen";

export const metadata = { title: "Plantation drive" };

export default function DrivePage() {
  return <Suspense fallback={null}><DriveScreen /></Suspense>;
}
