# IPA Translate Demo

Short fabricated haiku with a language selector. Translates via [`ipa-tools`](../../packages/ipa-tools) `complete` on top of [`window.inference`](../../SPEC.md).

Chrome (title, controls, status) stays in English so the UI remains usable after translation. A haiku keeps token use and latency low — helpful for local models. The original stays visible beside the translation.

## Recommended model

Any chat model works — the user picks the provider and model in Inference Bridge. If yours offers [TranslateGemma](https://ollama.com/library/translategemma), we recommend it for this demo. Ollama users can install it with:

```bash
ollama pull translategemma
```

## Try it

**Live demo:** [https://samsamskies.github.io/inference-provider-api/translate/](https://samsamskies.github.io/inference-provider-api/translate/)

1. Install [Inference Bridge](https://github.com/SamSamskies/inference-bridge#installation) ([Chrome Web Store](https://chromewebstore.google.com/detail/inference-bridge/ekjldffogogadhfhgkibgkfdhhikfamd), [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/inference-bridge), or [App Store (iOS & macOS)](https://apps.apple.com/us/app/inference-bridge/id6836825154))
2. Open the [live demo](https://samsamskies.github.io/inference-provider-api/translate/), or serve this folder locally over a secure context:

   ```bash
   npx serve .
   ```

3. Pick a language and click **Translate**

The extension prompts for permission on first use. **Clear** removes the translation card contents. **Stop** aborts via `AbortSignal` (`aborted` error code).
