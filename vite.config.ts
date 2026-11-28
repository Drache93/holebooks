import tailwindcss from "@tailwindcss/vite";
import { sveltekit } from "@sveltejs/kit/vite";
import { vitePlugin as bareExternals } from "sveltekit-adapter-bare";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [tailwindcss(), sveltekit(), bareExternals()],
  ssr: {
    // A linked local package is bundled like source unless named here. Kept
    // out, so bare-build resolves its android/default export condition per
    // host rather than Vite fixing it to default.
    external: ["holebooks-file-picker"],
  },
});
