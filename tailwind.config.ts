import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        navy: "#102c46",
        aqua: "#35b6a9",
        cream: "#f6f7fb"
      }
    }
  },
  plugins: []
};

export default config;
