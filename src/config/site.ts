export const SITE = {
  handle: 'teduryu',
  title: 'teduryu',
  description: '個人開発と技術メモの記録。',
  url: process.env.SITE_URL ?? 'https://teduryu-web.noyu.workers.dev',
  locale: 'ja_JP',
  lang: 'ja',
  contact: {
    email: 'teduryu@gmail.com',
  },
  links: {
    github: 'https://github.com/teduryu',
    ryvekt: 'https://ryvekt-web.pages.dev',
    rss: '/rss.xml',
  },
} as const;
