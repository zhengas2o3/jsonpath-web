"""Static integrity checks; no third-party packages required."""
from html.parser import HTMLParser
from pathlib import Path
import re
import shutil
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []
        self.assets = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs:
            self.ids.append(attrs['id'])
        if tag == 'script' and 'src' in attrs:
            self.assets.append(attrs['src'])
        if tag == 'link' and attrs.get('rel') == 'stylesheet':
            self.assets.append(attrs['href'])


class AppTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.page = PageParser()
        cls.page.feed((ROOT / 'index.html').read_text())
        cls.js = (ROOT / 'app.js').read_text()

    def test_asset_links(self):
        self.assertIn('styles.css', self.page.assets)
        self.assertIn('app.js', self.page.assets)
        for asset in self.page.assets:
            self.assertTrue((ROOT / asset).is_file(), asset)

    def test_unique_dom_ids(self):
        self.assertTrue(self.page.ids)
        self.assertEqual(len(self.page.ids), len(set(self.page.ids)))

    def test_javascript_dom_ids_exist(self):
        references = set(re.findall(r"getElementById\(['\"]([^'\"]+)['\"]\)", self.js))
        references.update(re.findall(r"ui\[['\"]([^'\"]+)['\"]\]", self.js))
        references.update(re.findall(r"ui\.([A-Za-z_$][\w$]*)", self.js))
        # The ID registry also contains IDs used through dynamic toolbar bindings.
        registry = re.search(r'Object\.fromEntries\(\[([\s\S]*?)\]\.map', self.js)
        self.assertIsNotNone(registry)
        references.update(re.findall(r"['\"]([^'\"]+)['\"]", registry.group(1)))
        self.assertTrue(references)
        self.assertEqual(references - set(self.page.ids), set())

    @unittest.skipUnless(shutil.which('node'), 'Node.js is not installed')
    def test_javascript_syntax(self):
        result = subprocess.run(['node', '--check', str(ROOT / 'app.js')], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == '__main__':
    unittest.main()
