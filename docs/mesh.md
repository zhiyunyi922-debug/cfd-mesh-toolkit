# Structured block planning

A rectangular index space with endpoint-inclusive node counts $n_i$ has $a_i=n_i-1$ intervals per axis. One fully populated hexahedral block has $N=\prod_i a_i$ cells. The physical shape may be curved. Excluded cells, collapsed directions and nonconformal interfaces require separate checks.

## Scaling rule

For a target $T$ and $d$ adjustable axes, an equal interval factor is $s=(T/N)^{1/d}$. A locked axis stays at its original interval count. If an adjustable axis would fall below its first legal multiple, fix it at that minimum and rescale the remaining free axes. Call the resulting ideal intervals $b_i$. The reported factor is the initial $s$ before clamping.

## Local integer search

For interval step $m_i$, try multiples near the ideal count, from $\lfloor b_i/m_i\rfloor-1$ through $\lfloor b_i/m_i\rfloor+2$ steps, discarding infeasible candidates. Treat each free axis as the last one in turn. For that last axis also try the legal multiples bracketing the residual cell budget. Score a candidate with intervals $q_i$ by

$$
\left(\frac{\prod_i q_i-T}{T}\right)^2+
\left(\frac{\log(\max_i u_i/\min_i u_i)}{4}\right)^2,
\qquad u_i=q_i/b_i .
$$

The spread term only uses adjustable directions. The divisor 4 is a heuristic weighting. The objective discourages large relative distortions made solely to hit an exact product. This is a local search with no global optimality guarantee. For a target below the minimum feasible cell count the result is the minimum and the deviation remains visible.

## Example

```js
const { plan, ratio } = require('./src/mesh.js');
console.log(ratio(370000, 1100000, 3));
console.log(plan([101, 101, 38], 1100000, [false, false, true]));
```

The locked case returns 174, 173 and 38 nodes. The product is 173 × 172 × 37 = 1,100,972 cells. Inspect layer spacing, orthogonality, growth, skewness and actual pre-mesh counts before relying on a plan. A multi-block model may use the scale as a starting point. Its total is a sum over blocks with compatible shared-edge discretizations.
