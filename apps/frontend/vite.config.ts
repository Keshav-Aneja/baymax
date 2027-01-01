import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
const apiPort = process.env.BAYMAX_API_PORT ?? "3001";
if (!/^\d{4,5}$/.test(apiPort)) throw new Error("Invalid local API port");
const proxy = { "/api": "http://127.0.0.1:" + apiPort };
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy },
  preview: { proxy },
});
