/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: "#002664",
          blue: "#005EB8",
          light: "#E8F1FA",
          sky: "#0072CE",
          slate: "#F4F7FA",
        },
      },
    },
  },
  plugins: [],
};
