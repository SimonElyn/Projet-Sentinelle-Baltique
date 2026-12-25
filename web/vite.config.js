import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";

// Cesium charge ses images et ses calculs en arrière-plan depuis ce dossier.
const CESIUM = "node_modules/cesium/Build/Cesium";

export default defineConfig({
  define: { CESIUM_BASE_URL: JSON.stringify("/cesium") },
  plugins: [
    react(),
    viteStaticCopy({
      targets: ["Assets", "ThirdParty", "Widgets", "Workers"].map((dir) => ({
        src: `${CESIUM}/${dir}/**/*`,
        dest: "cesium",
        rename: { stripBase: 4 },
      })),
    }),
  ],
});
