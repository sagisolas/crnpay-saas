import { raw } from "hono/html";
import type { Child } from "hono/jsx";

interface ShellProps {
  title: string;
  lang: string;
  page: string;
  children: Child;
}

export function Shell({ title, lang, page, children }: ShellProps) {
  return (
    <>
      {raw("<!doctype html>")}
      <html lang={lang}>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>{title}</title>
          <link rel="stylesheet" href="/assets/donate.css" />
          <link rel="stylesheet" href={`/cp/${page}.css`} />
          <script type="module" src={`/cp/${page}.js`} />
        </head>
        <body>{children}</body>
      </html>
    </>
  );
}
