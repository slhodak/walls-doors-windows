# Architectural Color Studio

Compare exterior colors and finishes in two local studies. **Window** lets you recolor a clapboard facade and keep versions of a design. **Entrance** lets you try stucco, brick, and clapboard and set finishes for the wall, door, and steps.

![Window study with the paint palette open](assets/window-example.png)

![Entrance study with brick and mineral stain selected](assets/Screenshot%202026-12-13%20at%202.14.11%E2%80%AFPM.png)

## Run locally

From the repository root, run:

```sh
./start
```

Requires Python 3.9 or later and a modern browser. There are no packages to install. By default, the server opens the studio at `http://127.0.0.1:8765`. Use `./start --no-open` to open the URL in a browser of your choice, or `./start --port 9000` to use a different port.

### Optional Window chat

For AI design feedback, create a local `.env` with `OPENAI_API_KEY` set to your OpenAI API key. The default model is `gpt-5.4-mini`. Set `OPENAI_MODEL` to choose a different vision-capable model. These settings can also be supplied as environment variables.

The key stays on the local server. Sending a Window chat message shares the current render and paint context with OpenAI. Chat gives feedback only. Both studies work without a key.

## Project layout

- `original/` holds the baseline Window HTML. The server adds the shared mode switch and Window chat when it serves that page.
- `entrance-studies.html` and `entrance.css` define the Entrance layout. `entrance-controls.js` owns the controls and study state, and `entrance-renderer.js` handles masks, lighting, and finish rendering.
- `assets/entrance/` contains the Entrance reference image and material images. The studio loads the selected textures as needed.
- `studio_server.py` serves both studies and brokers optional OpenAI requests.

## Smoke tests

```sh
python3 -m unittest discover -s tests
```

The checks use mocked HTTP and canvas operations. They need no API key or network access. The Entrance JavaScript smoke check runs with Node.js or the system JavaScriptCore shell on macOS.
