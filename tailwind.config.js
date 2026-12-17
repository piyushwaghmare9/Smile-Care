/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        medical: {
          50: "#eff7fb",
          100: "#d7eef7",
          200: "#b0dcef",
          500: "#1273a6",
          600: "#0d5c87",
          700: "#09476a",
          800: "#083955",
          900: "#062a40",
        },
        clinicTeal: {
          500: "#3d7b74",
          600: "#336862",
          700: "#28534e",
        },
        clinicPlum: {
          500: "#6c5b6e",
          600: "#5a495c",
        },
      },
      fontFamily: {
        sans: ["Inter", "Noto Sans Devanagari", "Segoe UI", "system-ui", "sans-serif"],
        devanagari: ["Noto Sans Devanagari", "Inter", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};
