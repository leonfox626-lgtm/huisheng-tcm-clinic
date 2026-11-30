import ClinicHome from "@/components/ClinicHome";
import { getDefaultClinicConfig } from "@/lib/clinic-storage";

export default function HomePage() {
  const initialConfig = getDefaultClinicConfig();
  return <ClinicHome initialConfig={initialConfig} />;
}
