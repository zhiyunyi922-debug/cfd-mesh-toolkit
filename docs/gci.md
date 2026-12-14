# Three-grid convergence analysis

Use the Grid Convergence Index (GCI) to estimate the contribution of spatial discretization to one scalar result. Keep the domain, physical model, boundary conditions, discretization scheme and definition of that scalar fixed. Reduce iterative, sampling and time-step errors below the changes resolved by mesh refinement.

## Reproduce a reference case

```js
const { analyze } = require("./src/gci.js");
const result = analyze([10000, 40000, 160000], [0.96178, 0.96854, 0.97050], 2);
console.log(result);
```

The pressure recovery values come from [NASA Glenn's worked example](https://www.grc.nasa.gov/www/wind/valid/tutorial/spatconv.html). The sample cell counts reproduce its spacing ratios of 4, 2 and 1 using two refined directions. The counts are illustrative.

| Quantity | Expected result |
| --- | ---: |
| Observed order | 1.78617 |
| Extrapolated pressure recovery | 0.97130033 |
| Fine-grid GCI | 0.103083% |
| Medium-grid GCI | 0.356249% |
| Asymptotic ratio | 1.00202 |

Run `node --test tests/gci.test.js` from the project root to check the reference case, unequal refinement, manufactured solutions and failure modes.

## Input conventions

`GCI.analyze(counts, values, dimension = 3)` takes two three-element arrays, both ordered **coarse, medium, fine**. Enter strictly increasing positive integer cell counts and finite scalar values with consistent units. The implementation rejects malformed input. The dimension is the number of directions systematically refined, from 1 to 3.

Use a family of geometrically comparable grids. The effective spacing $h_i \propto N_i^{-1/d}$ assumes proportional refinement in those directions. A change confined to a boundary layer, wake, shock or one subdomain can make this estimate unreliable. Compare local spacings and grid quality before interpreting a global count. NASA recommends at least 1.1 for each refinement ratio, and Celik et al. suggest ratios above 1.3.

## Equations

Index 1 denotes the fine grid, 2 the medium grid and 3 the coarse grid. Define

$$
r_{21}=(N_1/N_2)^{1/d},\qquad r_{32}=(N_2/N_3)^{1/d},\qquad
e_{21}=f_2-f_1,\qquad e_{32}=f_3-f_2.
$$

The solver fits a monotone leading-error model $f(h)=f_0+C h^p$ with $p>0$. Dividing successive differences yields

$$
D=\frac{e_{32}}{e_{21}}=\frac{r_{32}^{p}-1}{1-r_{21}^{-p}}.
$$

For equal refinement ratios this gives $p=\ln(D)/\ln(r_{21})$. For unequal ratios the right-hand side increases from $\ln(r_{32})/\ln(r_{21})$ to infinity. The code solves the log form by bisection, with upper bound $\ln(1+D)/\ln(r_{32})$. This avoids forcing a positive order when the data do not support it. A threshold of $D>1$ alone works only for equal refinement ratios.

$$
f_0=f_1-\frac{e_{21}}{r_{21}^p-1},\qquad
\mathrm{GCI}_{21}(\%)=100\cdot1.25 \frac{|e_{21}/f_1|}{r_{21}^p-1},\qquad
\mathrm{GCI}_{32}(\%)=100\cdot1.25 \frac{|e_{32}/f_2|}{r_{32}^p-1}.
$$

Both percentages use a safety factor of 1.25. The optional ratio $\mathrm{GCI}_{32}/(r_{21}^p\mathrm{GCI}_{21})$ reduces to $|f_1/f_2|$ under this fitted model. A ratio near one therefore provides limited independent evidence. Compare the observed order with the scheme's expected behavior, check another grid where feasible, and judge the estimated uncertainty against the accuracy required for the application.

## Status and numerical limits

| Status | Meaning | Recommended check |
| --- | --- | --- |
| `ok` | A finite positive-order fit exists. | Check the refinement assumptions and the size of the GCI. |
| `oscillatory` | Successive differences have opposite signs. | Inspect residuals, sampling and grid quality, then add a refinement level. |
| `nonconvergent` | A monotone sequence gives no resolvable positive order. | Review the grid family, iterative convergence and precision. |
| `degenerate` | A difference or log refinement ratio is too small, or the fit exceeds numeric limits. | Retain more significant digits and separate the grid levels. |

A missing result is `null`. Even for `ok`, a near-zero reference value suppresses the corresponding relative GCI and the asymptotic ratio. Use a physically meaningful absolute scale in this case. The code treats scalar magnitudes and differences at or below $10^{-12}\max_i|f_i|$ as numerically negligible. This tolerance also applies to log refinement ratios and the log separation from the zero-order limit. Rounded solver output can require much larger tolerances in practice.

The calculation estimates spatial discretization uncertainty under a single-term model. Verification of grid convergence does not establish physical validity or quantify turbulence-model, experimental or boundary-condition uncertainty.

## References

- NASA Glenn Research Center, [Examining Spatial (Grid) Convergence](https://www.grc.nasa.gov/www/wind/valid/tutorial/spatconv.html). Effective ratios, safety factor and worked pressure recovery case.
- I. B. Celik et al. (2008), [Procedure for Estimation and Reporting of Uncertainty Due to Discretization in CFD Applications](https://doi.org/10.1115/1.2960953), *Journal of Fluids Engineering*, 130(7), 078001. General refinement ratios and recommended reporting procedure. This implementation restricts extrapolation to monotone data with a positive fitted order.
