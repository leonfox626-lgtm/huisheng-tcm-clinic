import type { Metadata } from "next";
import AdminDashboard from "@/components/AdminDashboard";
import { getDefaultClinicConfig } from "@/lib/clinic-storage";

export const metadata: Metadata = {
  title: "醫師後台管理｜惠生中醫診所",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  const defaultConfig = getDefaultClinicConfig();
  return <AdminDashboard defaultConfig={defaultConfig} />;
}
