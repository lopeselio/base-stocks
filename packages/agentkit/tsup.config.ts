import { defineConfig } from "tsup";

// Bundle the workspace SDK so the provider works without a separately published SDK version.
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  dts: true,
  clean: true,
  noExternal: ["@base-stocks/sdk"],
});
