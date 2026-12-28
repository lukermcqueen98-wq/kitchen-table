# Webcam table (archived)

Kitchen Table used to have a second mode for paper cards over webcam: `index.html` here, with its tests, its
card-matching tools and its GitHub workflows. The site is now only the digital table (`play.html`), and nothing in
this folder is published, run or tested. It's kept as it was on the day it was archived.

To bring it back, move the files to where they were (`index.html` to the top folder, `tests/` and `tools/` into the
folders of the same name, `workflows/` into `.github/workflows/`), then give the digital table's lobby a link to it.
It uses `terms.js` from the top folder. The all-cards picture index it searches is still published with the site
(`index/`), because a full build takes a few hours. The short names list (`popular-names.json`) isn't; the step that
built it is in the history of `.github/workflows/pages.yml`.
