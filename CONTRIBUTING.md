# Contributing to CFD Mesh Toolkit

Use an issue for unexpected results or a reproducible example. Include the version, browser, input values with units, expected value and its basis, observed value, and the smallest steps that trigger the difference. For monitor files, a few synthetic rows with the same delimiters usually suffice. Review filenames and column headers before sharing.

For changes, keep the numerical modules usable from both a plain browser script and Node.js. Include a small reference case with a stated tolerance and one invalid or boundary input. Check both English and Chinese labels for UI changes. Run `node --test` and `node build.js`, then open the built file offline and verify the affected view. Commit the source and tests, leaving local reports and solver files out of version control.

For a release, compare the published source with the tested tree, list methodological changes, and attach the portable HTML produced by the build. Archive the previous version when numerical assumptions change so previous analyses stay reproducible.
