import { defineConfig } from "vite";
import { nodePolyfills } from "vite-plugin-node-polyfills";
import { viteSingleFile } from "vite-plugin-singlefile";
import path from "path";

export default defineConfig({
  plugins: [
    // 1. Полифиллы для Node.js модулей (убирают предупреждение про stream/buffer)
    nodePolyfills({
      include: ["buffer", "stream", "util"], // Добавили stream, чтобы полностью заглушить ворнинг msgreader
      globals: {
        Buffer: true,
      },
    }),

    // 2. Плагин, который сжимает и инлайнит весь JS и CSS прямо в один index.html
    viteSingleFile(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  build: {
    target: "esnext", // Позволяет использовать top-level await и современный синтаксис

    // Принудительно заставляем Vite превращать любые файлы (включая pdf.worker.min.mjs)
    // в base64-строки, чтобы они заинлайнились внутрь итогового HTML
    assetsInlineLimit: 100000000,

    cssCodeSplit: false, // Отключаем разделение CSS на отдельные файлы

    // Дополнительная настройка для надежности сборки в один файл
    rollupOptions: {
      output: {
        inlineDynamicImports: true, // Инлайнит динамические импорты (если они есть)
      },
    },
  },
});
