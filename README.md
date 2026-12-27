# micro-ffmpeg

A small video and audio editor that runs entirely in the browser: import, cut, split, crop, adjust colour and volume, then
export to MP4, MOV, WebM or GIF. ffmpeg runs as WebAssembly on the visitor's own machine, so files are never uploaded. The live
site also sends a header (`vercel.json`) that blocks connections to any other host.

Live: https://micro-ffmpeg.vercel.app · with a sample loaded: https://micro-ffmpeg.vercel.app/?exemplu

```sh
npm install
npm run dev      # develop
npm test         # unit tests
npm run build    # production build in dist/
```

Interface texts are Romanian and live in `src/texts.ts`. The sample clips are from Visioo's own 3D scenes; the music is synthesised.
