// The main settings for the site.
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { addSlashAddresses } from './src/lib/slashes.mjs';

export default defineConfig({
  site: 'https://bayzicks.com',
  // "preserve" makes src/pages/kit.astro become kit.html, so old links to
  // bayzicks.com/kit.html and bayzicks.com/find-your-path.html keep working.
  build: { format: 'preserve' },
  devToolbar: { enabled: false },
  // Old addresses that people may still have, and the page each one now opens.
  redirects: {
    '/webinar': '/class',
    '/vote': '/class',
    '/offers': '/get-help',
    '/kit-roles': '/kit.html',
    '/learn': '/libraries',
    '/learn-sales': '/roles/appointment-setter/',
    '/learn-digital-marketing': '/libraries',
    '/learn-online-business': '/libraries',
    '/learn-ai-and-data': '/libraries',
    '/learn-design-and-video': '/libraries',
    '/learn-cybersecurity': '/libraries',
    '/learn-tech-and-coding': '/libraries',
    '/learn-freelancing': '/libraries',
  },
  integrations: [
    addSlashAddresses(),
    sitemap({
      filter: (page) => !/\/(go|search|404|kit-download|unsubscribe)/.test(new URL(page).pathname),
      // Main section pages end in "/", the same as the links on the site.
      serialize: (item) => ({ ...item, url: item.url.replace(/\/(dictionary|guides|roles|(?:roles|libraries)\/[^/]+)$/, '/$1/') }),
    }),
  ],
});
