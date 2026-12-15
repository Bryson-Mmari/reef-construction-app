import type { Config } from 'tailwindcss';

export default <Partial<Config>>{
  content: [],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#FFB400',
          dark: '#E09F00',
          light: '#FFF3D1',
        },
        charcoal: {
          DEFAULT: '#2B2B2B',
          soft: '#3A3A3A',
        },
        surface: '#FFFFFF',
        canvas: '#F5F5F2',
        ink: '#1F1F1F',
        success: '#2E9E4F',
        warning: '#F57C00',
        danger: '#D32F2F',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
};
