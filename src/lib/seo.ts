import type { ClinicConfig } from "@/types/clinic";

export const SITE_URL = "https://huisheng-tcm-clinic.vercel.app";

export const SITE_TITLE =
  "惠生中醫診所｜新竹市北區・林胡弘醫師・余佳學醫師返台門診資訊";

export const SITE_DESCRIPTION =
  "惠生中醫診所官方網站（新竹市北區北新街125號）。查詢林胡弘院長與余佳學醫師最新返台看診檔期、早午晚診時刻、預約優先制掛號規則、即時休診公告與交通停車資訊。";

export function buildClinicJsonLd(config: ClinicConfig) {
  const sameAs = [config.contact.lineUrl, config.contact.bookingUrl].filter(
    Boolean
  );

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: config.contact.clinicName,
        alternateName: ["惠生中醫", "新竹惠生中醫診所"],
        description: SITE_DESCRIPTION,
        inLanguage: "zh-Hant-TW",
      },
      {
        "@type": "MedicalClinic",
        "@id": `${SITE_URL}/#clinic`,
        name: config.contact.clinicName,
        alternateName: "惠生中醫",
        description: SITE_DESCRIPTION,
        url: SITE_URL,
        image: `${SITE_URL}/icon-512.png`,
        logo: `${SITE_URL}/icon-512.png`,
        telephone: "+886-3-5250905",
        address: {
          "@type": "PostalAddress",
          streetAddress: "北新街125號1樓",
          addressLocality: "北區",
          addressRegion: "新竹市",
          postalCode: "300",
          addressCountry: "TW",
        },
        areaServed: {
          "@type": "City",
          name: "新竹市",
        },
        sameAs,
        employee: config.doctors.map((doctor) => ({
          "@type": "Physician",
          name: doctor.name,
          jobTitle: doctor.title,
          description: doctor.specialty,
          worksFor: {
            "@id": `${SITE_URL}/#clinic`,
          },
        })),
      },
    ],
  };
}
