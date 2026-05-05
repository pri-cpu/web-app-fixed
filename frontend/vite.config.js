import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const backendUrl = env.VITE_BACKEND_URL || env.REACT_APP_BACKEND_URL || "";
  return {
    plugins: [react()],
    envPrefix: ["VITE_", "REACT_APP_"],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      host: "0.0.0.0",
      port: 3000,
      strictPort: true,
      allowedHosts: true,
      hmr: {
        clientPort: 443,
        protocol: "wss",
      },
    },
    preview: {
      host: "0.0.0.0",
      port: 3000,
    },
    define: {
      // Support both VITE_ and REACT_APP_ prefixes
      "process.env.REACT_APP_BACKEND_URL": JSON.stringify(backendUrl),
      "import.meta.env.REACT_APP_BACKEND_URL": JSON.stringify(backendUrl),
    },
  };
});
