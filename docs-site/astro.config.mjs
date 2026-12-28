import { defineConfig } from 'astro/config'
import starlight from '@astrojs/starlight'

export default defineConfig({
  site: 'https://dispatch-tracker-docs.pages.dev',
  integrations: [
    starlight({
      title: 'Dispatch Tracker · User Guide',
      description:
        'How to schedule cleaning jobs, manage clients and cleaners, and send invoices in Dispatch Tracker.',
      favicon: '/favicon.svg',
      logo: {
        src: './src/assets/logo.svg',
        alt: 'The Tidy Team Sparkle',
      },
      customCss: ['./src/styles/custom.css'],
      sidebar: [
        { label: 'Welcome', slug: 'index' },
        {
          label: 'Getting Started',
          items: [{ autogenerate: { directory: 'getting-started' } }],
        },
        {
          label: 'Cleaning Jobs',
          items: [{ autogenerate: { directory: 'cleaning-jobs' } }],
        },
        {
          label: 'Invoices',
          items: [{ autogenerate: { directory: 'invoices' } }],
        },
        {
          label: 'Clients, Cleaners & Companies',
          items: [{ autogenerate: { directory: 'clients-cleaners-companies' } }],
        },
        {
          label: 'Reference Lists & Users',
          items: [{ autogenerate: { directory: 'administration' } }],
        },
      ],
    }),
  ],
})
