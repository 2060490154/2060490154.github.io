import type { Site, SocialObjects } from "./types";

export const GISCUS = {
  repo: "2060490154/2060490154.github.io",
  repoId: "R_kgDOM09elQ",
  category: "Announcements",
  categoryId: "DIC_kwDOM09elc4CnqTD",
  mapping: "pathname",
  strict: "0",
  reactionsEnabled: "1",
  emitMetadata: "0",
  inputPosition: "bottom",
  lang: "zh-CN",
  loading: "lazy",
  crossorigin: "anonymous",
};

export const SITE: Site = {
  website: "https://ljx520.me/", // replace this with your deployed domain
  author: "异想天开的出题者",
  profile: "https://space.bilibili.com/629386398",
  desc: "怎样都行，别不快乐",
  title: "异想天开的出题者",
  ogImage: "og.png",
  lightAndDarkMode: true,
  postPerIndex: 4,
  postPerPage: 6,
  scheduledPostMargin: 15 * 60 * 1000, // 15 minutes
  showArchives: true,
  editPost: {
    url: "https://github.com/2060490154/2060490154.github.io/edit/main/src/content/blog",
    text: "提出修改建议",
    appendFilePath: true,
  },
};

export const LOCALE = {
  lang: "zh-CN", // html lang code. Set this empty and default will be "en"
  langTag: ["zh-CN"], // BCP 47 Language Tags. Set this empty [] to use the environment default
} as const;

export const LOGO_IMAGE = {
  enable: true,
  svg: true,
  width: 96,
  height: 96,
};

export const SOCIALS: SocialObjects = [
  {
    name: "Github",
    href: "https://github.com/2060490154",
    linkTitle: `${SITE.title} 的 GitHub`,
    active: true,
  },
  {
    name: "Bilibili",
    href: "https://space.bilibili.com/629386398",
    linkTitle: `在 Bilibili 关注 ${SITE.title}`,
    active: true,
  },
];
