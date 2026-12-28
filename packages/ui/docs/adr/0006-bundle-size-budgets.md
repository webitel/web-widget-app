# 6. Size budgets: 350 KB gzip on page load, 150 KB more on first open, enforced by the build

Date: 2026-11-26

## Status

Accepted. Budgets agreed with BA on 2026-11-26.

## Context

The widget's script loads on every page of a customer's site, for every
visitor, including those who never open the chat. Without a limit the bundle
grows unnoticed: the first build with ui-sdk was 3.96 MB gzip.

To pick a number, popular chat widgets were measured on their vendors' own
sites (compressed bytes from the widget's hosts, headless Chrome):

| Widget | Page load | Added on open |
|---|---|---|
| Crisp | ~130 KB | +166 KB |
| tawk.to | ~265 KB | +70 KB |
| LiveChat | ~365 KB | +124 KB |
| JivoChat | ~380 KB | +91 KB |
| Tidio | ~515 KB | 0 (all up front) |
| Chatwoot | ~810 KB | 0 (all up front) |
| Intercom | ~1,000 KB | +390 KB |
| HubSpot | ~1,600 KB | +152 KB |

The current omnichannel widget transfers ~5 MB per page load (uncompressed,
`Cache-Control: no-cache`).

## Decision

- Budgets for the site script: **350 KB** gzip downloaded with the page, **150
  KB** gzip more on the first open of the chat window.
- `build/check-size.ts` runs at the end of `npm run build`. It reads Vite's
  manifest of the script build: the entry plus its static imports count as
  "initial", files reachable only through dynamic imports as "lazy". Over budget
  fails the build with which part is over, by how much, and its largest files.

## Consequences

- CI's build job enforces the budgets on every pull request.
- The chat window must load through a dynamic import, so its code counts toward
  "lazy", not "initial".
- Font files are not in the bundle
  ([0007](0007-fonts-as-separate-files-next-to-the-script.md)) and do not count.
