# Monitor histories

Use one exported numeric table for each import. This reader works on text
and does not parse binary solver files. It preserves file order, duplicate
iterations, restarts and the original units. All examples below are synthetic.

## Examples

CFX-style CSV with a single data section

```text
[Name]
Outlet
[Data]
Iteration,"Mean, static pressure [Pa]"
1,1.01D+05
2,1.02D+05
```

Fluent-style report history with a quoted title, column names and optional
outer parentheses on each row

```text
"pressure-outlet"
("Time Step" "Pressure [Pa]" "flow-time")
(1 101320 0.001)
2 101330 0.002
3 101328 0.003
```

For column 1 (pressure, counting from zero) and a two-row window, the result
is a minimum of 101328 Pa, maximum of 101330 Pa, arithmetic mean of 101329 Pa
and last value of 101328 Pa.

## Parsing rules

- `HistoryTable.parse(text)` returns `{headers, rows, skipped}`. All values in
  `rows` are finite JavaScript numbers. `skipped` counts rejected records,
  including rows with missing fields, invalid values or a mismatched column
  count. Check that count before interpreting the plot. A missing sample can
  make a curve appear smoother than the original history.
- A line containing only `[Data]` starts the table and discards any preamble.
  Multiple such sections cause an error. Blank lines, lines beginning with
  `#` or `//`, recognized titles and the header do not add to `skipped`.
- The reader detects tabs, semicolons, commas or spaces outside double quotes,
  in that priority order. Use the same format throughout. A space-delimited
  table allows variable spaces and tabs between values. A tab-delimited table
  treats consecutive tabs as missing values. A quoted field may contain
  delimiters and doubled double quotes. Multiline fields are unsupported.
- Use one row of nonempty text labels or no header at all. Without a header
  the first complete numeric row defines the width and names default to
  `Column 1`, `Column 2` and so on. Before a header, a single double-quoted
  label outside a `[Data]` section is treated as a Fluent title. Remove other
  unmarked metadata, units rows or secondary tables before importing.
- Use decimal points, optional signs and optional E or D exponents. Remove
  digit grouping and decimal commas first. Values that overflow or underflow
  to a false zero reject the whole row. Precision follows IEEE 754 binary64.
- Limits are 8,388,608 UTF-16 code units of input, 65,536 per physical line,
  256 columns and 100,000 accepted rows. Exceeding a limit or finding no
  usable rows raises an error instead of returning a truncated history.
- Imported labels are untrusted text. Render them as text and protect them
  from interpretation as formulas before exporting to a spreadsheet.

## Statistics

`HistoryTable.describe(rows, column, lastN = 20)` takes a zero-based column
and a positive integer window. It returns `{min, max, mean, last, count}` for
the last `min(lastN, rows.length)` accepted records. The arithmetic mean
weights each record equally, even if the time step changed. The calculation
uses compensated summation and scales extreme values to avoid overflow.

Inspect the original residuals, time steps and physical quantities before
deciding if a simulation has converged. A stable window alone does not
establish steady state, adequate sampling or grid independence.
