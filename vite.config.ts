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
