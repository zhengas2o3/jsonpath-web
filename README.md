# jsonpath-web

A zero-dependency JSON formatter and explorer built with HTML, CSS, and vanilla JavaScript. All processing happens locally in your browser.

## Run

Open `index.html` directly, or serve this directory:

```sh
python3 -m http.server 8000
```

Visit http://localhost:8000. No build or installation is needed.

## Use

- Paste JSON for live validation with available line, column, and position hints.
- Format or minify input, load a sample, or clear the workspace.
- Expand individual branches or use Expand all / Collapse all.
- Search keys and primitive values; matching branches remain visible and matches are highlighted. Matching container keys show their children.
- Select a node to inspect its JSONPath. Copy Path copies that expression; Copy Value copies valid JSON, including quotes for strings.
- Switch light/dark themes. The theme and last input are saved in browser local storage when available. Clear removes the saved input.

Paths use dot notation for identifier keys and JSON-escaped bracket notation for other keys, for example `$.users[0]["special-key"]`. Copy uses the Clipboard API with a legacy fallback; browser permissions may restrict access.

## Test

```sh
python3 -m unittest discover -s tests -v
```

Tests use Python's standard library. JavaScript syntax is checked when Node.js is installed.

## License

MIT. See [LICENSE](LICENSE).
