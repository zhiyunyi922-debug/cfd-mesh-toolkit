# CFD Mesh Toolkit

**Plan a structured grid, estimate wall spacing and check grid convergence in an offline browser.** English and 简体中文 interfaces share the same numerical routines. No accounts, dependencies, network requests or telemetry.

[中文说明](README.zh-CN.md) · [Mesh planning](docs/mesh.md) · [Wall layers](docs/layers.md) · [Grid convergence](docs/gci.md) · [Monitor formats](docs/table.md)

## Run locally

Open [the portable HTML](portable/CFD-Mesh-Toolkit.html) and choose **Download raw file**, then open the saved file in a modern browser. Alternatively, download and extract **Code → Download ZIP** and open `index.html` with the `src` folder beside it. To rebuild the portable version locally, run `node build.js` with Node.js 22 or newer and open `dist/CFD-Mesh-Toolkit.html`. Inputs are kept in page memory. Export the results before closing the page.

## Try a refinement study

A structured block has 101 × 101 × 38 nodes, including both ends. That means 100 × 100 × 37 = 370,000 **cells**. Set the target to 1,100,000.

| Constraint | I, J, K nodes | Cells | Target error |
| --- | ---: | ---: | ---: |
| All axes free | 145 × 145 × 54 | 1,099,008 | −0.0902% |
| K locked | 174 × 173 × 38 | 1,100,972 | +0.0884% |

The optimizer balances cell count and relative directional refinement. If you only know the total, choose **Total cell count only**. Scaling three axes gives an interval multiplier of about 1.43791. A real multi-block topology needs a separate check of shared edges and layer growth.

![Illustration of interval counts on the planned single block](docs/block.svg)

## What each view reports

| View | Inputs | Output and interpretation |
| --- | --- | --- |
| Mesh planning | Nodes per axis, locks, integer interval multiples | Suggested node counts, cell product and signed target error. The schematic thins grid lines. |
| Wall layers | Speed, kinematic viscosity, reference distance, target y⁺ and growth | Wall-to-first-point distance and full cell height are separate. The default skin-friction model is for a smooth turbulent flat plate. |
| Convergence | Three monotonically increasing cell counts and a common scalar | Observed order, Richardson extrapolation and GCI for unequal ratios. Oscillatory sequences produce a diagnostic. |
| Monitors | One or more UTF-8 numerical tables | Plot a chosen pair of columns and compare the last N samples across files. [Try both sample files](examples/). |

Download a plot as SVG, export the active analysis as XLSX or use the browser print dialog to save a PDF. Monitor workbooks include an all-file summary and the two selected columns of the current file. Exported reports can contain local file names and values. Review them before sharing.

## Verification and limits

The default convergence example uses pressure recoveries from [NASA Glenn's spatial convergence tutorial](https://www.grc.nasa.gov/www/wind/valid/tutorial/spatconv.html). The illustrative 2D counts reproduce the reference refinement ratios. Expected order is 1.78617 and fine-grid GCI is 0.103083%. See [the derivation and assumptions](docs/gci.md).

The toolkit performs estimates and post-processing. It does not generate a solver mesh, validate mesh quality, or certify convergence. Monitor examples are synthetic. Solver-specific exports may need preprocessing.

Run the numerical, format and offline bundle checks from the project root with Node.js 22 or newer.

```sh
node --test
node build.js
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for reproducible cases, issue reports and tests. Keep proprietary geometry, logs and personal data out of public submissions. Initial implementation and documentation were developed with Codex assistance.

[MIT license](LICENSE)
