# IPA Nostr Feed Demo

A sample feed of real Nostr notes.

Filtering uses [`ipa-tools`](https://www.npmjs.com/package/ipa-tools) `runTools` on stable IPA `request` when `getFeatures().toolCalling` is true. The model calls a page-executed `show_notes` tool with matching note numbers.

## Try it

**Live demo:** [https://samsamskies.github.io/inference-provider-api/nostr/](https://samsamskies.github.io/inference-provider-api/nostr/)

1. Install [Inference Bridge](https://github.com/SamSamskies/inference-bridge#installation) ([Chrome Web Store](https://chromewebstore.google.com/detail/inference-bridge/ekjldffogogadhfhgkibgkfdhhikfamd), [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/inference-bridge), or [App Store (iOS & macOS)](https://apps.apple.com/us/app/inference-bridge/id6836825154))
2. Open the [live demo](https://samsamskies.github.io/inference-provider-api/nostr/), or serve this folder locally over a secure context:

   ```bash
   npx serve .
   ```

3. Type a query (or click a sample chip) and click **Filter**

The first IPA request includes the query plus a compact JSON copy of the snapshot (numbered notes with names, truncated content, tags), so that payload shows up in Inference Bridge’s request preview. The model then calls the page-executed `show_notes` tool with matching note numbers. `maxRounds: 1` applies that filter and skips a follow-up `request` for a prose reply.

The extension prompts for permission (including the `show_notes` tool name) on first use. The **X** in the search field restores the full snapshot. The **stop** icon appears in the field while a request is running and aborts via `AbortSignal` (`aborted` error code).
