import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react';

const sans =
  'var(--font-geist-sans), ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

const config = defineConfig({
  globalCss: {
    'html, body': {
      bg: 'bg.canvas',
      color: 'fg',
    },
    '::selection': { bg: 'brand.muted' },
  },
  theme: {
    tokens: {
      fonts: {
        heading: { value: sans },
        body: { value: sans },
        mono: { value: 'var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, monospace' },
      },
      colors: {
        brand: {
          50: { value: '#eefbf4' },
          100: { value: '#d5f5e3' },
          200: { value: '#aeeacb' },
          300: { value: '#78d9ab' },
          400: { value: '#41c087' },
          500: { value: '#1fa56d' },
          600: { value: '#128558' },
          700: { value: '#106a48' },
          800: { value: '#11543b' },
          900: { value: '#0f4532' },
          950: { value: '#06271c' },
        },
        streak: {
          50: { value: '#fff6ed' },
          100: { value: '#ffead4' },
          500: { value: '#f97316' },
          600: { value: '#ea580c' },
          700: { value: '#c2410c' },
        },
      },
    },
    semanticTokens: {
      colors: {
        brand: {
          solid: { value: { _light: '{colors.brand.600}', _dark: '{colors.brand.500}' } },
          contrast: { value: 'white' },
          fg: { value: { _light: '{colors.brand.700}', _dark: '{colors.brand.300}' } },
          muted: { value: { _light: '{colors.brand.100}', _dark: '{colors.brand.900}' } },
          subtle: { value: { _light: '{colors.brand.50}', _dark: '{colors.brand.950}' } },
          emphasized: { value: { _light: '{colors.brand.200}', _dark: '{colors.brand.800}' } },
          focusRing: { value: '{colors.brand.500}' },
        },
        streak: {
          fg: { value: { _light: '{colors.streak.600}', _dark: '{colors.streak.500}' } },
          subtle: { value: { _light: '{colors.streak.50}', _dark: '#2a1608' } },
        },
        bg: {
          canvas: { value: { _light: '#f7f8f7', _dark: '{colors.gray.950}' } },
        },
      },
      radii: {
        l1: { value: '0.375rem' },
        l2: { value: '0.5rem' },
        l3: { value: '0.75rem' },
      },
      shadows: {
        card: {
          value: {
            _light: '0 1px 2px rgba(16, 24, 20, 0.04), 0 1px 3px rgba(16, 24, 20, 0.06)',
            _dark: '0 1px 2px rgba(0, 0, 0, 0.4)',
          },
        },
        lifted: {
          value: {
            _light: '0 12px 32px -12px rgba(16, 60, 40, 0.18), 0 2px 6px rgba(16, 24, 20, 0.05)',
            _dark: '0 12px 32px -12px rgba(0, 0, 0, 0.6)',
          },
        },
      },
    },
  },
});

export const system = createSystem(defaultConfig, config);
