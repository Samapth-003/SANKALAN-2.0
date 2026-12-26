# Sankalan 2.0

A website that extracts Indian market news and shows when each item was published and when it was extracted. It covers foreign policy and world markets, Indian government bodies, Nifty 50, Sensex 30 and Bank Nifty by company size, Indian media, a watchlist, and a chat that reads sentiment.

It gives information only. It does not predict prices or suggest trades.

## When it extracts

| When (India time) | How often |
|---|---|
| Market days, 9:30 am to 3:30 pm | Every 5 minutes |
| Market days, outside those hours | Every 6 hours |
| Saturdays, Sundays and market holidays | Every 9 hours |
| When someone presses **Extract now** | At once, on any day. If a run began in the last 2 minutes, it shows that one. |

New information is online about a minute or two after a run starts. The timetable is `every()` in `build/collect.py` and `cloud/worker.js`. Change both.

## How it works

1. The helper on Cloudflare (`cloud/`) looks at the clock every 5 minutes and starts an extraction when one is due.
2. GitHub runs `build/collect.py`, which reads 23 news feeds, NSE announcements, prices and RBI rates.
3. The result is saved on the `data` branch, with the full history in `history/`, and the site in `site/` goes online with GitHub Pages.

GitHub can also run on its own schedule, but it starts those runs late and skips many. The workflow keeps that schedule only as a safety net.

## Days on the company pages

A working day is split into pre-market (before 9:15 am), market hours and post-market (after 3:30 pm). News from closed days shares one tab, dated the last closed day before the market reopens, so the team can prepare there. For example, Friday 25 (Christmas), Saturday 26 and Sunday 27 December 2026 are all on the Sunday tab. The rule is `session()` in `build/collect.py`. Holidays come from the NSE.

## How stories are sorted

The panel on the first page counts every news story of the last 7 days. `build/judge.py` sorts them by fixed rules, without AI:

- **Published:** touches one of our topics, and comes from an official or established source or from two publishers.
- **Need a look:** touches a topic, but only one less certain source reports it.
- **Likely fake:** Alt News or Snopes disputes a similar claim, or the story has several warning signs, such as pressure to share it or clickbait wording. This is a warning, not proof.
- **Other:** touches no topic, repeats a published story, or was hidden in this browser.

Topics and the trust in each publisher are in `build/topics.json`. Edit that file to change what matters to the team.

## Companies

`site/data/members.json` has every listed company once, in order of priority: Reliance Industries and the Adani companies, index members, large cap, mid cap, the main small caps, then the rest. A company is on the Nifty page or the Sensex page, never both. Index members follow the project's workbook. Companies on one exchange go with that exchange, and those on both take turns by size. Being on a page does not make a company a member of the index: the page says which ones are.

Sizes come from the project's workbook, and where it has none, from [AMFI's half-yearly list](https://www.amfiindia.com/otherdata) (30 June 2026). Newer companies on an SME board count as small. The press release and tender pages found by web search are in `build/pages.tsv`: add a line there to add a page.

Announcements come from the NSE (main and SME boards), and from the BSE's feed for companies that trade only there. That feed holds about one day, so **Direct links** gives the official pages of every company, from `site/data/links.json`.

## Set it up

Both services are free and need no payment card.

**1. GitHub Pages.** On GitHub's free plan the repository must be public, as this one is. In [Settings, Pages](https://github.com/Samapth-003/SANKALAN-2.0/settings/pages), set **Source** to **GitHub Actions**. Then open **Actions, Extract information** and press **Run workflow**. The site opens at https://samapth-003.github.io/SANKALAN-2.0/

**2. A key for the helper.** On GitHub, open **Settings, Developer settings, Fine-grained tokens** and create a token for this repository only, with **Actions: Read and write** and nothing else. Note its end date, because the timetable stops when it ends.

**3. The helper on Cloudflare.** Make a free account at https://dash.cloudflare.com. In **Workers & Pages**, create an application by importing this repository, name it `sankalan`, and set its root directory to `cloud`. After it deploys, open its **Settings, Variables and Secrets** and add a **secret** named `GITHUB_TOKEN` with the key from step 2.

**4. Connect them.** Put the helper's address in `helper` in `site/config.js`. The site updates by itself.

Never put the key in a file here, in the site, or in a chat.

## Free limits

- GitHub does not charge for these runs in a public repository.
- The chat always answers. Without the helper it uses `site/tone.js`, a simple reader with fixed word lists and no AI, and labels those answers. With the helper it uses a free AI model within Cloudflare's daily allowance, roughly 35 questions a day at the size it sends, then goes back to the simple reader until 5:30 am India time. A smaller `MODEL` in `cloud/wrangler.toml` allows more.

## Files

- `site/`: the pages, with no build step. `config.js` has the settings.
- `build/collect.py`: one extraction. Python only, no packages.
- `build/judge.py` and `build/topics.json`: how stories are sorted.
- `build/build_data.py`: rebuilds `members.json` (companies), `links.json` (their official pages) and `sources.json` from the Excel workbooks. Needs openpyxl.
- `cloud/`: the helper for the timetable, the button and the chat.
- `.github/workflows/extract.yml`: what GitHub runs.

On your own computer: `python3 build/collect.py`, then `python3 -m http.server -d site 8000`, then open http://localhost:8000. Tests: `node --test tests/*.mjs` and `python3 tests/test_judge.py`.
