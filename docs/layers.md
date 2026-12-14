# Near-wall mesh sizing

Use this estimate to set an initial wall-normal spacing. After solving, inspect the local $y^+$ distribution with the intended wall treatment. Refine the mesh where the measured values miss the target.

## Inputs and units

| Field | Meaning | Unit |
| --- | --- | --- |
| `velocity` | Reference speed $U$ outside the boundary layer | m/s |
| `nu` | Kinematic viscosity $\nu$ | m²/s |
| `length` | Streamwise distance $x$ from the leading edge | m |
| `yPlus` | Target wall distance in viscous units | 1 |
| `count` | Number of layers $n$ | positive integer |
| `growth` | Thickness ratio $g$ between successive layers, moving away from the wall | at least 1 |
| `cf` | Optional local skin-friction coefficient, referenced to the same speed $U$ | 1 |

Use finite, positive numbers. The layer count must be a JavaScript safe integer. Omit `cf`, pass `null` or pass an empty string for the flat-plate estimate. A supplied coefficient should be the magnitude $C_f=2|\tau_w|/(\rho U^2)$ at the station of interest. A plate-averaged coefficient or a Darcy friction factor uses a different definition.

## Model and limitations

For constant properties, the local Reynolds number, friction velocity and distance from the wall to the first solution point are

$$
Re_x=\frac{Ux}{\nu},\qquad u_\tau=U\sqrt{\frac{C_f}{2}},\qquad
y=\frac{y^+\nu}{u_\tau}.
$$

The default $C_f=0.0592\,Re_x^{-1/5}$ approximates an attached turbulent boundary layer on a smooth flat plate with negligible pressure gradient and compressibility. The calculator warns outside a conservative working interval of $5\times10^5$ to $10^7$. Transition depends on the actual inlet and surface conditions. The warning is a screening aid. It cannot establish that the flow is turbulent.

For a curved duct, rough wall, compressible flow, separation or transition, estimate local shear with a model appropriate to the case. Strong density and viscosity variations require a separate check of wall properties. Where wall shear approaches zero, use a nearby representative high-shear region for sizing. The spacing varies as $C_f^{-1/2}$, so doubling the assumed friction coefficient reduces the predicted spacing by about 29%.

## Interpreting the results

- `re`, `cf` and `uTau` return $Re_x$, local $C_f$ and friction velocity in m/s, respectively. `warnings` contains advisory messages for the automatic estimate.
- `center` gives $y$ in metres. For Ansys CFX, use the wall-to-first-node distance when checking standard `Yplus`. The separate `Solver Yplus` output follows solver-specific conventions.
- `first` gives the full height $h_1=2y$ in metres for a cell-centred scheme with the centroid at mid-height. This factor of two only applies under that geometric assumption. For first-node spacing, use `center` directly.
- `last` and `total` use the full-height convention. With a node-based starting interval of $y$, halve these two results for the same $g$ and $n$. Check that the stack fits the local geometry and joins the outer mesh smoothly.

$$
h_n=h_1g^{n-1},\qquad
H=\begin{cases}nh_1 & g=1\\ h_1(g^n-1)/(g-1)&g>1.\end{cases}
$$

$H$ measures the mesh stack. The physical boundary-layer thickness requires an independent estimate. The implementation sums a geometric series from the outermost layer back towards the wall using `log1p` and `expm1` for numerical stability near $g=1$.

## Reproducible example

Run from the repository root in Node.js. The browser exposes the same function as `Layers.calculate`.

```js
const Layers = require('./src/layers.js');
const result = Layers.calculate({
  velocity: 10, nu: 1e-5, length: 1, yPlus: 1, count: 3, growth: 1.5, cf: 0.005
});
console.log(result);
```

Here $u_\tau=0.5$ m/s and $y=20$ µm. The cell-centred layer heights are 40, 60 and 90 µm, for a total of 190 µm. All distances in the returned object use metres.

## References

1. N. Miljkovic, University of Illinois, [ME 420 lecture 18, turbulent convection](https://etrl.mechanical.illinois.edu/pdf/ME420/Lecture%2018%20-%20Convection%20-%20Turbulent%20Flow%20Heat%20Transfer.pdf#page=4). Gives the local 0.0592 correlation and distinguishes the integrated plate average.
2. [NACA Technical Note 3627, p. 11, equation 10](https://ntrs.nasa.gov/api/citations/19930084372/downloads/19930084372.pdf#page=13). Reports the rounded 0.059 form and the narrower Reynolds-number interval used for the warning.
3. Ansys CFX Modeling Guide, [Solver Yplus and Yplus](https://ansyshelp.ansys.com/public/views/secured/corp/v252/en/cfx_mod/i1303520.html). Describes the standard wall-to-node distance and the distinct internal solver quantity.
