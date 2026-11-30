# Spotify small-group testing

VinylGroove streams through the official Spotify Web Playback SDK. It does not download or host Spotify audio. Each tester uses their own Spotify account.

## App owner setup

1. Use a Spotify Premium account to create an app in the [Developer Dashboard](https://developer.spotify.com/dashboard), enabling **Web API** and **Web Playback SDK**.
2. Start VinylGroove with `npm run dev -- --host 127.0.0.1 --port 5173`.
3. Register `http://127.0.0.1:5173/spotify` as the exact Redirect URI. For a deployed test site, register `https://YOUR-DOMAIN/spotify`. Production redirects require HTTPS; `localhost` aliases are not allowed.
4. In **Users Management**, add each tester's Spotify email. New development-mode apps support up to **5 allowlisted users**. The app owner and everyone playing music need Premium.
5. Enter the app's **Client ID** in VinylGroove's connection form. Alternatively, copy `.env.example` to `.env.local`, set `VITE_SPOTIFY_CLIENT_ID`, and restart the dev server so testers do not need to enter it. The Client ID is public configuration; never put a Client Secret in browser code or a `VITE_` variable.

Testers share this single app's Client ID and authorize their own accounts. They do not need to create separate developer apps.

## Test a DragonGroove record

1. Go to Explore → Asia → Japan → Tokyo → DragonGroove, choose a record and press **Listen**. Collection links work too.
2. The Play page defaults to **Spotify** for curated records. Press **Connect Spotify**, authorize, and return to the same record automatically.
3. Press **Search** to find the album. Check artist, year, edition and track count, then press **Use this edition**. You can also paste an exact Spotify album link or URI in the search box. Results are never silently selected based on title similarity.
4. The selected Spotify album ID is remembered for this record in this browser. On a later visit, the edition loads without auto-playing; press **Drop needle** to start. Use the search area below the deck to select a different edition.
5. Test dropping/lifting the needle, dragging to a later track or position, next/previous track, flipping the record, and stopping at the side boundary. Track timing comes from Spotify, with no simulation speed-up or added crackle. The A/B division is virtual and balanced by duration, not the original vinyl pressing.
6. Switch to **Simulated audio** to test without Spotify. Leaving Spotify mode pauses and disconnects this browser's SDK player. The simulation remains clearly labeled.

The general `/spotify` page still supports searching and playing arbitrary Spotify albums. DragonGroove and managed catalog records support stable album links. Administrators can confirm a shared Spotify mapping in `/admin/albums`; it takes priority over personal browser choices. Confirmation checks the complete song multiset, including region-unplayable tracks; playback then filters availability. See the [content manager setup](admin-content-manager.md). Collection IDs remain unchanged.

## Common problems

- **`Cannot read properties of undefined (reading 'digest')`:** the page is probably open at a plain HTTP network address, such as `http://10.x.x.x:8080`. Browsers do not expose `crypto.subtle` in that context. On the computer running the app, use `http://127.0.0.1:8080/spotify` (keep your actual port) and register that exact callback in Spotify. Other devices need a properly configured HTTPS address. The connection form now detects unsupported addresses/cryptography before login and shows a local link. Switching origins uses separate browser storage, so enter the Client ID again if needed.
- **HTTP 403:** check that this exact Spotify account is allowlisted and has Premium, and that the owner still has Premium.
- **Redirect error:** the Dashboard URI must match scheme, host, port and path. Open the local app on `127.0.0.1`, not `localhost`.
- **“Your album is loaded. Waiting for the Spotify playback device.”:** Album metadata succeeded, but the SDK has not supplied a usable browser device. Click **Check connection** to check protected-media support, the account endpoint and playback-device API in this browser. **Copy connection report** exports only capability/status fields, subscription category and device counts; it excludes tokens, emails, account IDs, device IDs and names. The report treats the deprecated/missing subscription field as unknown. If Chrome reports blocked/unavailable DRM, follow the [Chrome protected-content instructions](https://support.google.com/chrome/answer/4410268?co=GENIE.Platform%3DDesktop&hl=en). If metadata and device APIs succeed but SDK readiness is absent, inspect privacy/blocking extensions and network access. Failed connections now show a failure state instead of continuing to display the waiting message. An **Open album in Spotify** link is available while the browser device is unavailable.
- **One album plays, the next stalls:** Switching records within `/play` now keeps the same Spotify device, cancels the previous album request and clears its selection/search state. It pauses the previous record with a three-second deadline and restores the next saved selection without autoplay. Missing links show an explicit album-choice state. Reconnect remains available even when a device ID exists; errors appear above the controls. SDK audio activation, pause, seek and resume commands have eight-second deadlines so an unresponsive device cannot leave playback controls busy forever.
- **Slow Collection → Play / stuck connecting:** Play reuses fresh public album data already loaded by Collection. Saved Spotify album metadata loads in parallel with SDK/device setup, and restoring an idle device does not wait for a pause acknowledgement. Token and Web API requests time out after 15 seconds; device readiness times out after 20 seconds and offers **Reconnect turntable**. Switching an already loaded album still waits for pause, with a three-second deadline. A timeout identifies a failed stage; it does not prove the browser can reach Spotify through its network, VPN or blocking extensions.
- **No sound / autoplay blocked:** click **Drop needle**. Use a browser that supports encrypted media; SDK initialization errors appear on the page. There is a **Reconnect turntable** action when the device is offline.
- **HTTP 404 / Device not found:** SDK readiness does not guarantee the browser is the active Spotify device. Playback now checks the device list, transfers playback to this browser if needed, waits for activation, and then sets shuffle/repeat and starts the side queue. A transient device 404 gets one recovery attempt; persistent failure offers **Reconnect turntable** without signing out. After reconnecting, drop the needle again. If needed, open the official Spotify app with the same account and select **VinylGroove Turntable** in its device picker.
- **Missing album/tracks:** availability depends on the tester's Spotify account region and release date. Unavailable tracks are omitted with a notice; an entirely unplayable edition is rejected. Choose another edition or switch explicitly to simulation.
- **Wrong edition:** choose another search result after checking its metadata. Local Discogs catalog timing is never used to seek Spotify tracks.
- **Lost links/collection:** personal edition choices and collections remain local; clearing site storage removes them. Administrator-confirmed shared Spotify mappings are saved in the content database and remain available across browsers.

## Validation

`npm test`, `npx tsc --noEmit`, and `npm run build` check the implementation. SDK/session tests use mocks, including callback verification, token refresh, request cancellation/timeouts, parallel album/device loading, reconnect recovery, edition selection, remembered mappings, and player cleanup. Actual audio requires a live Premium account and must be tested after Dashboard setup; automated checks do not prove live playback.

Current requirements: [Web Playback SDK](https://developer.spotify.com/documentation/web-playback-sdk), [quota modes](https://developer.spotify.com/documentation/web-api/concepts/quota-modes), [redirect URIs](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri), [PKCE](https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow), [2026 development-mode API changes](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide). Search requests use the development-mode maximum of 10 results, with pagination.
