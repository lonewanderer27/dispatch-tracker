/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-charts',
              test: /node_modules[\\/](@ant-design[\\/]charts|@antv)[\\/]/,
              priority: 40,
            },
            {
              name: 'vendor-supabase',
              test: /node_modules[\\/]@supabase[\\/]/,
              priority: 30,
            },
            {
              name: 'vendor-refine',
              test: /node_modules[\\/](@refinedev|@tanstack)[\\/]/,
              priority: 25,
            },
            {
              name: 'vendor-antd',
              test: /node_modules[\\/](antd|@ant-design[\\/]icons|@ant-design[\\/]pro-|rc-)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|react-router)[\\/]/,
              priority: 15,
            },
          ],
        },
      },
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          pool: 'threads',
          isolate: false,
          globals: false,
          include: ['src/**/*.test.ts'],
          exclude: [
            'src/shared/theme/themeStore.test.ts',
            'src/shared/theme/themeMode.test.ts',
            'src/app/providers/authProvider.test.ts',
            'src/features/invoices/utils/printInvoiceHtml.test.ts',
            'src/features/cleaning-jobs/hooks/useContactChannels.test.ts',
          ],
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          pool: 'threads',
          isolate: true,
          globals: false,
          include: [
            'src/**/*.test.tsx',
            'src/shared/theme/themeStore.test.ts',
            'src/shared/theme/themeMode.test.ts',
            'src/app/providers/authProvider.test.ts',
            'src/features/invoices/utils/printInvoiceHtml.test.ts',
            'src/features/cleaning-jobs/hooks/useContactChannels.test.ts',
          ],
          setupFiles: ['./src/test/setup.ts'],
        },
      },
    ],
  },
})
