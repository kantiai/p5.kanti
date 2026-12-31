"""The sketch from the page and the one from the README in the real p5.js 1 and 2, in two browsers. Writes the picture for the p5.js library page."""
import http.server
import pathlib
import re
import threading

from playwright.sync_api import sync_playwright

top = pathlib.Path(__file__).resolve().parent.parent
(top / "out").mkdir(exist_ok=True)
page_html = (top / "index.html").read_text()
short = re.search(r"```js\n(.*?)```", (top / "README.md").read_text(), re.S).group(1)
pages = {}
for v in ("1.11.10", "2"):
    base = page_html.replace("p5@1.11.10", "p5@" + v)
    pages[f"/{v}/face"] = base
    pages[f"/{v}/readme"] = base.replace('<script src="sketch.js"></script>', f"<script>{short}</script>")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a):
        super().__init__(*a, directory=str(top))

    def do_GET(self):
        self.path = self.path if self.path in pages else "/" + self.path.rsplit("/", 1)[-1]
        if self.path not in pages:
            return super().do_GET()
        self.send_response(200)
        self.send_header("content-type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(pages[self.path].encode())

    def log_message(self, *a):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
sentences = (top / "test/sentences.txt").read_text().splitlines()
expected = (top / "test/expected.txt").read_text().split("\n")[:50]
with sync_playwright() as p:
    for kind in ("chromium", "firefox"):
        b = getattr(p, kind).launch()
        for path in pages:
            page = b.new_page(viewport={"width": 1500, "height": 1000})
            wrong = []
            page.on("pageerror", lambda e: wrong.append(str(e)))
            page.goto(f"http://127.0.0.1:{server.server_port}{path}")
            page.wait_for_selector("canvas")
            page.wait_for_timeout(500)
            page.mouse.click(200, 200)
            levels = []
            for i in range(60):
                levels.append(page.evaluate("voice.getLevel()"))
                if path == "/1.11.10/face" and kind == "chromium" and levels[-1] > max([0.12] + levels[:-1]):
                    page.add_style_tag(content="a { display: none }")
                    page.screenshot(path=str(top / "out/p5.kanti.png"))
                page.wait_for_timeout(50)
            assert max(levels) > 0.05 and not wrong, (levels, wrong)
            page.evaluate("voice.stop()")
            assert page.evaluate("[voice.getLevel(), voice.isSpeaking()]") == [0, False]
            print(kind, page.evaluate("p5.VERSION || p5.prototype.VERSION || ''"), path, "loudest %.2f" % max(levels))
            page.close()
        page = b.new_page()
        page.goto(f"http://127.0.0.1:{server.server_port}/1.11.10/face")
        got = page.evaluate("""async (lines) => { const out = []; for (const [i, t] of lines.entries()) { const s = await voice.getSamples(t), b = new Uint8Array(s.buffer, s.byteOffset, s.byteLength); let h = 0x811c9dc5
          for (const x of b) h = Math.imul(h ^ x, 0x01000193) >>> 0; out.push(`${i + 1} ${s.length} ${h}`) } return out }""", sentences)
        assert got == expected
        print(kind, "50 of 50 sentences match, sample for sample")
        b.close()
print("p5.js: PASS")
