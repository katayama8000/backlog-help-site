// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

export default defineConfig({
  output: 'static',
  integrations: [
    starlight({
      title: 'ヘルプセンター',
      defaultLocale: 'root',
      locales: { root: { label: '日本語', lang: 'ja' } },
      sidebar: [
        { label: 'はじめに', items: [{ label: 'ヘルプセンター', slug: '' }, { slug: 'guides/getting-started' }, { slug: 'guides/team-members' }] },
        { label: '課題管理', items: [{ autogenerate: { directory: 'issues' } }] },
        { label: 'よくある質問', items: [{ autogenerate: { directory: 'faq' } }] },
      ],
    }),
  ],
});
