# Blueprint export

The design of the platform is kept as one page, `index.html`, and exported to Markdown under `docs/blueprint/`. Agents read the Markdown. The page is the view for a person.

## Files

- `index.html` is the blueprint page with all its data.
- `export.js` walks the rendered page and builds one Markdown file per tab and one per deep dive.
- `serve.py` serves this folder on localhost and writes the files the exporter posts to `docs/blueprint/`.

## Regenerate

1. Start the server with `python3 tools/blueprint/serve.py 8765`.
2. Open `http://localhost:8765/` in a browser.
3. In the browser console load `/export.js` as a script and run `await window.exportBlueprint()`.

The call returns the list of files it wrote. Existing files are overwritten.

## Rule

Change the page first, then regenerate. A Markdown file edited by hand is overwritten by the next export.
