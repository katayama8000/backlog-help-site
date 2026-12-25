// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

export default defineConfig({
  output: 'static',
  integrations: [
    starlight({
      title: 'ヘルプセンター',
      customCss: ['./src/styles/starlight.css'],
      defaultLocale: 'root',
      locales: { root: { label: '日本語', lang: 'ja' } },
      tableOfContents: false,
      sidebar: [],
      components: {
        Header: './src/components/HelpHeader.astro',
        PageFrame: './src/components/HelpArticleFrame.astro',
        TwoColumnContent: './src/components/HelpArticleContent.astro',
        Footer: './src/components/HelpArticleFooter.astro',
        ThemeProvider: './src/components/LightTheme.astro',
      },
    }),
  ],
});
