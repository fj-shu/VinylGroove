# DragonGroove catalog

The original 19 albums were checked on **2026-11-04** (Asia/Tokyo). The current 20-album catalog includes **張國榮 — 大熱**, checked on **2026-12-12**, replacing the briefly added 風繼續吹 at the user's request.

The store is a virtual shop in Tokyo, with ID `tokyo~dragongroove`. Record IDs are `dragongroove.<key>` and never depend on genre or later metadata corrections. The original generated stores and record catalog remain deterministic.

Album titles retain the requested edition names. Discogs release data supplies credits, labels, track lists and artwork; official artist/label pages and Apple catalog data resolve edition details and missing timings. This project stores catalog facts and local cover images only. All listening uses the existing seeded Web Audio synthesizer. No provider recording is downloaded or played.

A/B sides are virtual duration-balanced splits, including for CD/digital and multi-LP editions. They are not represented as original pressing sides. Missing timings remain `null` in catalog data; the demo engine uses a three-minute stand-in and marks those durations with `~` in the track list and sleeve.

## Edition decisions

- Kind Of Blue: the **2009 Legacy Edition**, 21 tracks; original album 1959. The official Miles Davis page confirms the two-disc program.
- Circles: **Deluxe**, including Right and Floating.
- Tony Bennett / Bill Evans: **2006 Expanded Edition**, 14 tracks; original album 1975.
- Love For Sale: **2021 digital Deluxe Edition**, 12 tracks. The Japanese bonus song and separate Cheek To Cheek Live disc are not part of this catalog entry.
- City Pop Rendez-Vous: **2023 digital edition**, 12 tracks. The 2025 LP on Discogs has only 10 tracks; Apple catalog data supplies the full requested digital program.
- 橙月: **2008 digital edition**, 12 tracks; the CD's hidden/padded bonus material is represented by its separate digital tracks.
- Sweet Action II: Jack Harlow's announced **2026-11-06** release; it is still a pre-release at the snapshot date. The catalog contains seven songs. Promotional music-video entries from the Apple API are excluded, as is the Monica promotional video.
- 愛愛愛: the sourced **2006 CD edition**, including its bonus tracks.
- Genres are shop browsing categories; the demo generator's original genre pool is preserved.

## Album sources

| Album | Tracks | Estimated durations | Sources | Cover SHA-256 |
| --- | ---: | ---: | --- | --- |
| Monica | 9 | 0 | [Discogs](https://www.discogs.com/release/37106889-Jack-Harlow-2-Monica); [Apple Music](https://music.apple.com/us/album/monica/1878823462) | `57afacbfb4e2b47cc5c0b9f8f8d8d38d4deed07224970533448a507f9519dbb7` |
| Kind Of Blue (Legacy Edition) | 21 | 0 | [Discogs](https://www.discogs.com/release/3335528-Miles-Davis-Kind-Of-Blue); [Apple Music](https://music.apple.com/us/album/kind-of-blue-legacy-edition/300865074); [Miles Davis — official](https://www.milesdavis.com/albums/kind-of-blue-legacy-edition/) | `5bc28cd6bb7d8bc4e42d7b78d8609a03d526c39e585a0c8663dfefe3fa040df9` |
| Sweet Action II | 7 | 0 | [Apple Music](https://music.apple.com/us/album/sweet-action-ii/6829221591) | `c24ec4f8a652a6528b6771eff4c2423e50022d3ad78bb81c79dff6de9199fb4b` |
| To Dry a Tear | 11 | 0 | [Discogs](https://www.discogs.com/release/35269300-Khamari-To-Dry-A-Tear) | `26777d3e7b4a5b602e186279569b50e2c69b339648bee803a4c2bf07519898ee` |
| Happier Than Ever | 16 | 0 | [Discogs](https://www.discogs.com/release/19676596-Billie-Eilish-Happier-Than-Ever) | `637fbbc104b0b14a55d1b08aa5b3ce70ac511e327f71d56384a5505938842dd3` |
| Circles (Deluxe) | 14 | 0 | [Discogs](https://www.discogs.com/release/14876569-Mac-Miller-Circles) | `d61794ad79ab1a6eb33ba8f41bd07d964212f217814b0018d05e7cd69ec559c8` |
| The Tony Bennett / Bill Evans Album (Expanded Edition) | 14 | 0 | [Discogs](https://www.discogs.com/release/6607164-Tony-Bennett-Bill-Evans-The-Tony-Bennett-Bill-Evans-Album); [Concord — official](https://concord.com/concord-albums/the-tony-bennett-bill-evans-album-expanded-edition/) | `897145aff3975f06e80f225eee25abb8f0ad1c8d15ec5643d1aacb1a74f20bb5` |
| Blade Runner (Music From The Original Soundtrack) | 12 | 0 | [Discogs](https://www.discogs.com/release/1306664-Vangelis-Blade-Runner) | `0a4134ed343ba600e6febfb86269486515bbc1887a516ba990e74233f63cb87f` |
| Blonde | 17 | 0 | [Discogs](https://www.discogs.com/release/8932514-Frank-Ocean-Blonde) | `d2df3f847e3e6f5387bbf84efbc79d84eb20b3814f7224bddc2406f2344445a2` |
| Love For Sale (Deluxe) | 12 | 0 | [Discogs](https://www.discogs.com/release/30636619-Tony-Bennett-Lady-Gaga-Love-For-Sale); [Discogs — timings](https://www.discogs.com/release/20543245-Tony-Bennett-トニーベネット-Lady-Gaga-レディーガガ-Love-For-Sale-ラヴフォーセー) | `d60308d01a73a21aaf309b93a3b533007214329b4ef6c7b4f817bbe5c904cc1c` |
| Modal Soul | 14 | 0 | [Discogs](https://www.discogs.com/release/2636996-Nujabes-Modal-Soul) | `4eaba9647e8e881744bc71b481af75b5edd752e58bf449a63a86f2cf88f83728` |
| Norman Fucking Rockwell! | 14 | 0 | [Discogs](https://www.discogs.com/release/14102789-Lana-Del-Rey-Norman-Fucking-Rockwell) | `cdc70ae00cac2adaa8cfc0bcb35ca5cab904337a5e8a198f9af3d58875c0565e` |
| 愛愛愛 | 13 | 0 | [Discogs](https://www.discogs.com/release/3172029-方大同-愛愛愛-This-Love) | `231a1ae7135daf9e2446260b87b2b93f37d3f74e8aadce03a05be5f225fe745e` |
| City Pop Rendez-Vous | 12 | 0 | [Discogs](https://www.discogs.com/release/33564201-Airi-City-Pop-Rendez-Vous); [Apple Music](https://music.apple.com/us/album/city-pop-rendez-vous/1692504004) | `aacf7b0b71659bc38a5fe6a03ce9e9920d43fa5ca86b9ee5cedc4840bd783a20` |
| Yesterday's Gone | 15 | 1 | [Discogs](https://www.discogs.com/release/9746766-Loyle-Carner-Yesterdays-Gone) | `bad00974a943be5139ac162e11c85cbdf42907207862fc1a4a9532257a15e573` |
| 橙月 | 12 | 0 | [Discogs](https://www.discogs.com/release/33368045-方大同-橙月-Orange-Moon); [Apple Music](https://music.apple.com/us/album/%E6%A9%99%E6%9C%88/313404785) | `d99bad8418877bd7e72aa5da680a7cd18b7513781d2923b357a1a63be9e6572c` |
| Spiritual State | 14 | 0 | [Discogs](https://www.discogs.com/release/3157115-Nujabes-Spiritual-State); [Apple Music](https://music.apple.com/us/album/spiritual-state/1078912616) | `4c50b5008e626bd3229dba1695e90f1e46ac86d50652b15382b5d4471a92f050` |
| idealism | 7 | 7 | [Discogs](https://www.discogs.com/release/22297867-Colde-idealism) | `ed2dda0eb57260454a6712373273f5cc6f6dbfbff4de71b72fe1e8f058a20254` |
| Straight Ahead | 6 | 0 | [Discogs](https://www.discogs.com/release/14354972-Takao-Uematsu-Straight-Ahead-) | `4c05277eed8b7a31f8f0e102230c5a43e75bcf3aaa1c7878443f1c49f848ad83` |
| 大熱 | 12 | 0 | [Apple Music](https://music.apple.com/hk/album/大熱/1442710983); [MusicBrainz edition reference](https://musicbrainz.org/release/39ac32a0-a6ec-4782-b846-3020477bc53e) | `2d660d7df38e28d9e325da386694a401422477b1ff391d87ce86a55d9fa0a16d` |

## 2026-12-12: 大熱 replacement

張國榮 — 大熱 replaces 風繼續吹 in the same **Rock** position, after Norman Fucking Rockwell!. The shop remains at **20 albums** and all other 19 entries, their order, the shop name and description are preserved. The new stable ID is `dragongroove.greatest-heat`; the old ID is explicitly retired rather than reused.

The standard album's 12 audio tracks, timings, cover, original year (2000) and Universal Music label are checked against Apple Music album 1442710983. This is the standard 大熱 album, not the 18-track 大熱+Untitled package or AVCD data/music-video tracks. The original cover is 873×1000 pixels and is displayed proportionally inside the existing square artwork frame. RecordDialog and RecordMetadata keep the same two-column design, colors, fonts, Edition/Label/Sources sections, collection controls and mobile layout.

The user explicitly requested deleting 風繼續吹. Its active bundled entry and cover are removed; browser collections drop only `dragongroove.feng-ji-xu-chui` on their next post-mount migration. No other personal selection is replaced. Existing historical verification reports refer to the earlier catalog and are not active album data.

### Updating an initialized Supabase catalog

```bash
npm run catalog:replace-with-greatest-heat -- --check
npm run catalog:replace-with-greatest-heat
```

The command prompts for the administrator email and hidden password, validates the Supabase Auth user against `ADMIN_USER_ID`, and uses the already restricted server-only `vg_upsert_album`/`vg_catalog` functions. The replacement uses the same checked seed snapshot model as the original curated records; other Discogs imports retain their existing cache policy. The stored album identity is checked before publishing, and unrelated unpublished drafts stop the update.

Only after the new album is publicly available does the command remove the old album's Spotify link, its own catalog references, the old album row and unreferenced cache. References from a different shop block deletion. A failed publication keeps the old album; a failed cleanup can be retried without duplicating or republishing the replacement. Credentials are not printed or stored. All service-role use remains in the maintenance process.

The owner ran the authenticated command. The real Supabase public catalog was checked: 20 entries, 大熱 in Rock, the retired album no longer resolvable, and the other 19 entries/name/description unchanged. Evidence: [live catalog verification](../.codex-previews/greatest-heat-live-catalog-verification.json).

The Japanese homepage CTA now translates **Start digging** as **レコードに出会う**. Other pages' **Go digging** wording stays unchanged. Deploy the updated app code to publish the new Japanese text, local cover asset and collection migration to an existing website.

Validation for the final replacement: **371 tests across 33 files**, TypeScript, targeted ESLint, production build and diff checks passed. **12 isolated browser checks** passed, including the Japanese homepage CTA, unchanged English, original two-column detail-card design, artwork, Rock ordering, collection, simulated audio output and mobile layout. [Browser report](../.codex-previews/greatest-heat-acceptance.json). Live Supabase publication/removal was checked separately through the public API. Real Spotify playback and shared-edition confirmation are not claimed.
