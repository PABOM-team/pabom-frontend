import { defineConfig } from "vitest/config";

// 화면은 그리지 않고 순수 로직과 네이티브 설정(app.config.ts)만 본다
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["*.test.ts", "src/**/*.test.ts"],
    env: { EXPO_PUBLIC_API_BASE_URL: "http://localhost:3000" },
  },
});
