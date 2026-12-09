# VinylGroove

Current product development status and future plans: [VinylGroove Product Documentation](docs/product-documentation.zh-CN.md) (2026-11-07, verified against the workspace at that time).

The Explore admin panel at `/admin` supports a single administrator, with Discogs imports, shop drafts, previews and publishing, shared Spotify track matching, and unpublishing. See the [Content Management Admin Guide](docs/admin-content-manager.md) for Supabase configuration and initial setup. Without this configuration, the public demo remains available and admin writes stay disabled.

I want to design an application with the vision being: Bringing the unique experience of vinyls to digital music. Collect records you love, discover new sounds,  and build your own  music universe, one record at a time. 

Current app features:

Your Collection: Where you put your own collections of vinyls. One box at a time, vinyls in the box. You can see the first  album's cover in each box. 

Play: Vinyl turntable. The record will be played here and there's place to place the record sheet so you can appreaciate the art design. You can also filp the cover around. Meanwhile, you can control the tonearm by yourself to switch tracks or sides of the vinyl. 

🌟Exploration: This is our most improtant feature. First, you will see a world map. Second, you pick a continent, a country, then a city,. Third, there will be a list of records stores. Every shop's collection is totally unknow. But they are sorted by genre so it will be convenient for you to scroll. We are trying to replicate the actual experience of visiting a record shop.

This project was built with [Lovable](https://lovable.dev).

## Exploration maps

Tokyo includes **DragonGroove**, a curated shop containing the 19 albums supplied for this project. Its records use real album artwork and sourced catalog metadata, with Spotify playback or simulated audio available on the Play page. Deluxe/expanded editions retain their bonus tracks; A/B sides are virtual. The catalog and source notes are in `src/lib/dragon-groove.ts` and `docs/dragon-groove-catalog.md`. Curated record IDs persist through the same collection storage as demo records.

Explore follows a clickable world → continent → country → city map flow. Available countries are highlighted, cities use geographic markers, and selecting a city reveals its record shops while keeping the selected city on the map. The destination list also supports touch and keyboard navigation.

Maps use Natural Earth boundaries and city coordinates, with detailed national coastlines and labels positioned around nearby markers. The 26 regional assets load on demand. Source hashes and regeneration instructions are in `src/lib/exploration-maps/README.md` and `scripts/generate-exploration-maps.mjs`.

## Spotify turntable

Connect Spotify on `/spotify`, search for an album, and select an edition to open it in `/play` with Spotify selected. All playback uses the Play page: drop the needle to start, drag the tonearm to choose a track and playback position, or lift it to pause. The sleeve flips to show the complete track list. Returning to Spotify restores the search input, results and pagination in the same browser tab; recommendations remain below the results.

Selecting a search result caches that exact edition locally without adding it to Collection. Use **Collect** beside **Next** on the Play page to save it to a box. The Spotify search page does not create an SDK playback device.

DragonGroove records also offer Spotify directly on `/play`: authorize, choose the matching Spotify edition once, and the link is remembered in this browser. Managed albums can also use an administrator-confirmed shared Spotify mapping from `/admin/albums`. Subsequent visits wait for a needle drop instead of auto-playing. The separately labeled simulated-audio option remains available. Setup, tester allowlisting, and validation steps are in [Spotify small-group testing](docs/spotify-testing.md).

Albums are split into virtual A/B sides in album order, balanced by duration; these are not the original vinyl release's sides. Flipping pauses playback and resets the needle for the next side. Single-track releases use side A only. Playback uses an ordered side queue with shuffle and repeat turned off, and stops at the side boundary.

Before starting playback, VinylGroove confirms that its browser device is active in Spotify, transferring playback and waiting for confirmation when needed. Temporary device-registration failures have bounded retries; an expired device offers a turntable reconnect without requiring a new login.

Spotify playback on `/play` uses actual SDK playback timing. It requires a configured Spotify app and an account eligible for Web Playback SDK playback. Automated tests use a mocked SDK and do not verify a live Spotify account.

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/0a70f49a-9bea-46c5-bc4a-468a5f5e6fda).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
