# Collection: save → refind → reuse

> Designers save taste on their phones, but create with AI on their laptops.
> This is the bridge: your saves become memory your AI tools can actually use.

I save design references on Xiaohongshu, TikTok and the web, meaning to use them later. In four weeks I saved 56 references and used **0** of them. They were scattered across platforms, hard to find without remembering a title, and never there when I was actually designing with AI.

This repo has three layers:

| Layer | What it does | Where |
|---|---|---|
| **Save** | Paste a link or drop a video or screenshot. Claude titles it, files it, tags what's worth borrowing (visual, interaction, narrative…) and writes study notes you can edit. | `index.html` (collection page) |
| **Refind** | Describe what you're working on, e.g. "a loading state for an AI feature". It returns 3 saves, not a list, each with why it fits and one concrete thing to borrow. "Used it" moves the **Used X / N** counter. Falls back to keyword matching when Claude isn't available. | `index.html` ("找回参考" panel) |
| **Reuse** | Inside Claude, type `/collection-reuse` while you're making something. It pulls up to 3 saves into the work, cites their links, applies the idea and marks them used. When it isn't sure, it doesn't guess: it hands you the collection link and 3 candidates, and asks. | `skills/collection-reuse/SKILL.md` |

## Install (about 5 minutes)

You need a [claude.ai](https://claude.ai) account that can publish artifacts.

1. **Download** this repo.
2. **Publish the page in your own Claude.** Follow [`INSTALL_PROMPT.md`](INSTALL_PROMPT.md): attach `index.html`, paste the prompt, and Claude publishes it with a private database that only you can write to. Attach `examples/seed.json` too if you want 8 sample references to try it.
3. **Add the skill.** Put your page's link and slug into `skills/collection-reuse/SKILL.md`, then add the folder as a skill in Claude. Type `/collection-reuse` while you work.

## Where it stops today

- **It runs on Claude.** The page uses Claude's artifact database, uploads and model calls, so it works only inside claude.ai. That's also why anyone can run it: it uses your Claude, not mine.
- **Capture still needs a laptop.** Xiaohongshu links can't be fetched from the page; you ask Claude in chat to "process the collection" (处理收藏夹), which uses a browser. Saving straight from a phone share sheet is the next thing I'd build.
- **The interface is in Chinese** because I built it for myself. The README, install prompt and skill are bilingual.

## Files

```
index.html                        the collection page (save + refind)
skills/collection-reuse/SKILL.md  the reuse skill (中英双语)
examples/seed.json                8 sample references (public resources)
INSTALL_PROMPT.md                 the prompt that publishes the page in your Claude
```

Built by me with Claude, as a personal tool, then extended for the Palantir Product Design Show & Tell.
