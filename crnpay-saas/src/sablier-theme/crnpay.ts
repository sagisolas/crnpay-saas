const blocks = [...document.querySelectorAll<HTMLElement>("[data-locale]")];
const locales = blocks.map((block) => block.lang);
const locale =
  navigator.languages
    .map((tag) => tag.split("-")[0]?.toLowerCase())
    .find((tag) => tag !== undefined && locales.includes(tag)) ?? document.documentElement.lang;

document.documentElement.lang = locale;
for (const block of blocks) block.hidden = block.lang !== locale;
