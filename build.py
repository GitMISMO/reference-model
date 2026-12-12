#!/usr/bin/env python3
"""Builds the page from its source. Run after changing anything: python3 build.py
index.src.html -> index.html (stamps the version and the ?v= on rm.js, rm.css, shell.css and rail.js)
The version is the build time (UTC) and a fingerprint of the files, shown on System Health and Help."""
import hashlib, datetime, pathlib
here = pathlib.Path(__file__).parent
files = ['rm.js', 'rm.css', 'shell.css', 'rail.js', 'index.src.html']
fp = hashlib.sha256(b''.join((here / f).read_bytes() for f in files)).hexdigest()[:8]
stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d %H:%M UTC')
idx = (here / 'index.src.html').read_text().replace('__V__', fp).replace('__BUILD__', f'{stamp} · {fp}')
(here / 'index.html').write_text(idx)
print('built', stamp, fp)
