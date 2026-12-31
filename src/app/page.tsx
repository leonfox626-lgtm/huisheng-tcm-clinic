import ClinicHome from "@/components/ClinicHome";
import { getDefaultClinicConfig } from "@/lib/clinic-storage";
import { buildClinicJsonLd } from "@/lib/seo";

export default function HomePage() {
  const initialConfig = getDefaultClinicConfig();
  const jsonLd = buildClinicJsonLd(initialConfig);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ClinicHome initialConfig={initialConfig} />
    </>
  );
}
