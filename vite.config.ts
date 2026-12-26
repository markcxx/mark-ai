import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import { workspaceApi } from "./scripts/vite-api";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => ({
  cacheDir: mode === "e2e" ? "node_modules/.vite-e2e" : "node_modules/.vite",
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    dedupe: ["react", "react-dom"],
  },
  optimizeDeps: {
    entries: ["index.html"],
    include: [
      "react-dom/client",
      "zustand/react/shallow",
      "@dnd-kit/core",
      "@dnd-kit/sortable",
      "@dnd-kit/utilities",
      "@radix-ui/react-hover-card",

      "photoswipe",
      "echarts",
      "echarts-gl",
      "markmap-view",
      "markmap-lib",
      "mermaid",
      "remark-math",
      "rehype-katex",
      "pdfjs-dist",
      "remend",
      "motion/react",
      "html-to-image",
    ],
  },
  plugins: [!process.env.VITEST && workspaceApi(), react()],
  server: {
    cors: false,
    fs: {
      deny: [
        "**/.env*",
        "**/*.{crt,pem,key}",
        "**/.git/**",
        "**/tests/**",
        "**/server/**",
        "**/scripts/**",
        "**/*.sqlite*",
        "**/dist-offline/**",
        "**/artifacts/**",
      ],
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom/client", "react/jsx-runtime"],
          markdown: ["react-markdown", "remark-gfm"],
          motion: ["motion/react"],
          popovers: [
            "@radix-ui/react-popover",
            "@radix-ui/react-tooltip",
            "@radix-ui/react-dropdown-menu",
            "@radix-ui/react-select",
            "@radix-ui/react-dialog",
            "@radix-ui/react-hover-card",
            "@radix-ui/react-switch",
          ],
        },
      },
    },
  },
}));
