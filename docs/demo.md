# Reproduce the fictional demo

Every image and GIF in `docs/media/` was captured from generated example data. The paths begin with `/demo/projects/`, the repositories use the `example` account, and the conversations are short fictional prompts.

Create the data and run an isolated server:

```sh
node scripts/create-demo-data.js /tmp/session-atlas-demo
node bin/session-atlas.js --port 4318 --no-open \
  --codex-dir /tmp/session-atlas-demo/codex \
  --claude-dir /tmp/session-atlas-demo/claude
```

Open `http://127.0.0.1:4318`, or use the optional capture tool below. Keep this demo server separate from your real session viewer.

## Record the media again

The capture tool requires Node.js 22 or newer, Google Chrome, and FFmpeg. In another terminal, start Chrome with a local DevTools port:

```sh
google-chrome --headless --no-sandbox --disable-gpu \
  --remote-debugging-port=9224 \
  --user-data-dir=/tmp/session-atlas-demo-chrome \
  --window-size=1280,800 http://127.0.0.1:4318
```

Then run:

```sh
node scripts/record-demo.js
ffmpeg -y -start_number 12 -framerate 10 -i /tmp/session-atlas-tour-frames/%03d.png \
  -filter_complex '[0:v]scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3' \
  -loop 0 docs/media/graph-tour.gif
ffmpeg -y -framerate 10 -i /tmp/session-atlas-drag-frames/%03d.png \
  -filter_complex '[0:v]scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3' \
  -loop 0 docs/media/drag-node.gif
```

`record-demo.js` refuses to capture unless it sees exactly three projects under `/demo/projects/`. This guards against accidentally recording real local sessions. Review the output before sharing it.
