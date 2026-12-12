---
name: unterlumen-supercut
description: Make the Unterlumen supercut films — 16:9 and 9:16, English and German, narrated by Lyra over the owner's own music at 120 BPM, about 50 s, dark theme, showing all the features (new ones among them, people prominently). Use when the user asks for "the supercut", "a promo video", "a video for YouTube / Instagram / social media", or to "redo the video" after a release or a visible change.
---

# Supercut films

Films of Unterlumen made by script — never a screen recording by hand, never the real installation. One run makes them all:

| | 16:9 (1920×1080) | 9:16 (1080×1920, Instagram, YouTube Shorts) |
|---|---|---|
| English | `…-en-landscape-{minimal,deep}.mp4` | `…-en-portrait-{minimal,deep}.mp4` |
| German | `…-de-landscape-{minimal,deep}.mp4` | `…-de-portrait-{minimal,deep}.mp4` |

in `e2e/video/out/` (git-ignored), with a `.srt` of the spoken lines beside each language and format, and the silent films in `out/silent/`. The square format is gone (the owner, 2026-12-12: "1:1 benötigen wir nicht mehr"); `SUPERCUT_FORMATS=square` still makes one.

## The pieces

- `e2e/video/supercut.mjs` — films every format × language on **one** stage (`e2e/screenshots/stage.mjs`, port 8097): the seed (library, faces, things, galleries) takes ~8 minutes with the owner's photos, each film ~3.5. Each scene's `prepare` is not filmed, its `act` is, for `bars` bars of 4/4 at 120 BPM (one bar = 2 s = 60 frames). German films show the German interface (`locale de-DE`), German captions (`CAPTIONS_DE`) and chart titles through `ui()` from `de.js`. Writes `out/silent/unterlumen-supercut-<lang>-<format>.mp4` and a `.json` of the scenes' start times.
  - `SUPERCUT_FORMATS=landscape,portrait`, `SUPERCUT_LANGS=en,de`, or `SUPERCUT_FILMS=portrait:de,landscape:en` for single films.
  - A scene that fails leaves `out/failed-<format>-<lang>.png`: look at it before guessing.
- `e2e/video/music.mjs <minimal|deep|lofi> <bars> <out.wav>` — the music, synthesised (no samples, nothing to license), deterministic: the same style and bars give the same file. The owner chose **minimal** and **deep** (2026-12-11); a longer film takes more bars of the same music. Intro two bars, outro fades over the end card.
- `e2e/video/narration.json` — Lyra's lines, English and German, each starting at a scene (`at`: its English caption; `end` is the end card). `optional: true` lets a line drop out where it does not fit.
- `e2e/video/voice/<lang>/<id>.wav` — the lines spoken by **Lyra** (Qwen3-TTS voice designed for To Boldly Glow), loudness-normalised. Spoken on the AI PC with the `huepattl-tts-on-ai-pc` skill: lines files `[{id, text}]` per language, `~/tts/jobs/unterlumen-supercut/speak_raw.py` (imports To Boldly Glow's `synthesize.py`; the PC has no ffmpeg, so `loudnorm=I=-16:TP=-1.5:LRA=11` is done on the Mac). A changed line is spoken again; the others stay.
- `e2e/video/soundtrack.mjs [--music minimal,deep]` — for every silent film: music of its length, the lines placed at their scenes (forward, then back from the film's end, so none speaks over another or past the end), the music ducked under the voice, −16 LUFS. Writes the mixes and the `.srt`.

## The look

- **All of Unterlumen, not an update film** (owner, 2026-12-12): culling and rating first, then the viewer (histogram, rotate), duplicates, library, **people in three scenes** (overview, naming with a suggestion, a person's photos), things (search, mark wrongly recognised objects, the library learns), memories, map, timeline, statistics 2D and 3D, galleries, phone, end card. New features take their place among them.
- **No two neighbours alike**, a fixed beat, smooth motion: scroll only with `smoothScroll` (eased, per frame; the wheel's steps jumped), never `mouse.wheel`.
- **Dark theme, colourful photos.** The stage takes the owner's people-free photos from `~/Pictures/Unterlumen-Film` (nature, flowers, Billerbeck, Rheidt, Dubai; shrunk to 1600 px with their metadata; two flood videos without sound) — never in git. The histogram steps through the tulips (`Natur und Blumen/_DSF1536.jpg` on); the 9:16 film through upright photos moved on the stage into `Natur und Blumen/Favourites`. Without that folder the examples stand in.
- Scenes must not consume what a later film needs: the naming scene only hovers Yes; the things scene picks a thing the library learns from (a SigLIP find; a detector's is not learned from) and takes the first learned row.

## Make it

```bash
cd src && go build -o ../unterlumen . && cd ../e2e
npm run supercut                 # all four silent films, ~25 min
node video/soundtrack.mjs        # the eight mixes and the subtitles, ~2 min
```

## Check it — cheaply

Per film one contact sheet (the middle frame of every bar) and, for scenes that change photos, the brightness of the photo area every few frames — a black flash shows as a drop:

```bash
V=e2e/video/out/silent/unterlumen-supercut-en-landscape.mp4
ffmpeg -v error -y -i $V -vf "select='eq(mod(n-30\,60)\,0)',scale=-2:200,tile=7x4" -frames:v 1 -vsync vfr <scratchpad>/contact.jpg
```

Check every scene has its caption and real content; no temporary path (`showHomePath`); German films in German; the end card last. Listen is the owner's job: say which clips end with sound in their last 0.25 s (a word may be cut).

## YouTube

`e2e/video/youtube/youtube-{en,de}.txt` hold title, description and tags; `youtube-en-description.txt` / `youtube-de-beschreibung.txt` the description alone (copies beside the films in `out/`). Update the chapters when the scenes move. Important words first; links to the product page in that language and GitHub; the features compactly (sharing by website and unlisted link included); chapters from `0:00`, each ≥ 10 s; a note that the music is made and the voice synthetic. Tags go into Studio's "Tags" field, not the description. A 9:16 film up to three minutes becomes a Short by itself; link it to the 16:9 video.

## On huepattl.de

The product page head (EN and DE) plays a web copy, silent, while in view (`src/js/hero-video.js`). After new films, in `../huepattl.de`, make the web copy from the English 16:9 silent film and a poster frame from a colourful bar, then build and deploy as that repo says (CSP `media-src 'self'`).

## After

Tell the owner the paths, the length and what changed. The films are build products: never commit them. The scripts, `narration.json`, the voice clips and this skill are code: commit those.
