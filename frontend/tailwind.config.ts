import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: { colors: { void: "#09090B", emerald: "#34D399", violet: "#8B5CF6" } } },
  plugins: [],
} satisfies Config;
