import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "惠生中醫診所",
    short_name: "惠生中醫",
    description:
      "惠生中醫診所官方網站。查詢林胡弘院長與余佳學醫師最新返台看診檔期、早午晚診時刻與預約資訊。",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF7F2",
    theme_color: "#244538",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
