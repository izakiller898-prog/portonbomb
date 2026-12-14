/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        porton: {
          dark: '#593412',       // Marrón oscuro: encabezados, textos, navegación principal
          primary: '#8C4400',    // Marrón anaranjado principal: acciones principales, botones, acentos
          accent: '#F2A761',     // Naranja cálido: detalles visuales, destacados, gráficos
          peach: '#FFCA99',      // Melocotón: superficies de apoyo, fondos seleccionados, badges
          cream: '#FFE5CC',      // Crema claro: fondos cálidos, detalles, bienvenida
          surface: '#FFFDFB',    // Fondo principal ultra claro cálido
          card: '#FFFFFF',
          border: '#EFE2D6',     // Borde suave en tono crema-cálido
        },
        industrial: {
          sidebar: '#593412',
          sidebarHover: '#44260b',
          accent: '#8C4400',
          accentLight: '#F2A761',
          normal: '#10b981',     // emerald-500
          warning: '#f59e0b',    // amber-500
          critical: '#ef4444',   // red-500
          offline: '#8C7B70',    // gris cálido
          noData: '#B8ABA0',     // neutro suave
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        'soft': '0 2px 8px -1px rgba(89, 52, 18, 0.06), 0 1px 3px -1px rgba(89, 52, 18, 0.04)',
        'medium': '0 4px 16px -2px rgba(89, 52, 18, 0.08), 0 2px 6px -2px rgba(89, 52, 18, 0.05)',
        'elevated': '0 10px 30px -4px rgba(89, 52, 18, 0.12), 0 4px 10px -3px rgba(89, 52, 18, 0.07)',
      }
    },
  },
  plugins: [],
}
