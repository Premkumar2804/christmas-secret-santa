import type { Config } from "tailwindcss";
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { xred: "#9E1B32", xgreen: "#123D2D", gold: "#D4AF62", snow: "#F8F7F2", midnight: "#101B19" },
      fontFamily: { display: ["Georgia", "Cambria", "serif"] },
    },
  },
  plugins: [],
} satisfies Config;
