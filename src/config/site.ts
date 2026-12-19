const SCHOOL = '東京科学大学 環境・社会理工学院';
const ORG = 'RYVEKT';

export const SITE = {
  handle: 'teduryu',
  showRealName: false,
  title: 'teduryu',
  description: `${SCHOOL} / ${ORG}。個人開発と技術メモの記録。`,
  url: process.env.SITE_URL ?? 'https://teduryu-web.noyu.workers.dev',
  locale: 'ja_JP',
  lang: 'ja',
  affiliation: {
    school: SCHOOL,
    org: ORG,
  },
  contact: {
    email: 'teduryu@gmail.com',
  },
  links: {
    github: 'https://github.com/teduryu',
    ryvekt: 'https://ryvekt-web.pages.dev',
    rss: '/rss.xml',
  },
} as const;
