# Phase 5: Design audit and redesign (honest and accessible charts)

CS-366 Data Visualization, Trend Detector. This note covers the dashboard charts that existed before
the project started (the Explorer time series, the city trend map and the Pollution Index seasonal
heatmap) and the new honest-visualization demo in the Lab. For each chart it lists the problem, the
principle it broke and the change made. Palettes were checked with a colour-vision validator using
OKLab ΔE (×100) under protan, deutan and tritan simulation, and WCAG contrast against the card surface `#141C30`.

## 1. Explorer time series (`src/js/chart.js`)

| Problem found | Principle | Change |
|---|---|---|
| **In "raw values" mode the trend line was missing.** The regression is fitted against calendar-year time (2005.04 … 2024.96), so the intercept is the value at year 0. The chart drew the line from `intercept` to `intercept + 20·slope`, which put it thousands of units off the plot. In anomaly mode it assumed a line centred on zero. | Integrity: show the statistic the page reports | The line is now evaluated at the first and last month, `y = intercept + slope·t`, in both modes. Raw mode shows the trend again. |
| Y-axis ticks split the padded range into four equal steps, giving labels like 71, 42, 12, −17, −46, always printed to two decimals. | Readable scales | Ticks use round numbers (1, 2, 2.5 or 5 × 10ᵏ), and the precision follows the step. Zero falls on a gridline. |
| The zero baseline was dashed. | A dashed rule reads as a forecast or threshold | Solid 1px hairline. The legend now says what zero means ("the month's 20-year normal") and is hidden in raw mode, where no baseline is drawn. |
| The slope appeared only in the text above the chart. | Direct labelling | The trend line has an end label (for example "+0.335 µg/m³/yr") in text ink. |
| The canvas could only be read with a mouse. It had a fixed aria-label and no focus state. | Keyboard parity (WCAG 2.1.1), text alternative (1.1.1) | The canvas is focusable with a visible focus ring. Arrow keys step one month, PageUp/PageDown one year, Home/End go to the ends, Esc clears. Each step is announced in a polite live region ("2024-11: 99.808 µg/m³, anomaly +6.06"). The aria-label is rebuilt per series with the period, month count and fitted slope. The yearly table stays as the full text equivalent. |
| No crosshair, so it was hard to tell which month the tooltip described. | Hover layer | Added a 1px crosshair at the hovered or focused month. |

## 2. City trend map (`src/js/map.js`, `components.css`)

| Problem found | Principle | Change |
|---|---|---|
| **The tooltip kept the first variable's verdict.** It was bound once, and changing the variable updated the pin colour but not the text, so a pin could show ↓ while its tooltip said "increasing". | Integrity | Tooltip content is refreshed in `updateTrends()`. |
| A "significant, interpret with caution" pin looked exactly like a fully significant one. | Show uncertainty; don't overstate weak evidence | Three levels: solid ring = significant, **dashed ring** = caution, grey → = no significant trend. A map key under the map explains the rings and colours. |
| Pins had only the city name as a label and no keyboard tooltip. | Text alternative, keyboard parity | Each pin has `role="button"` and a full label ("Lahore: increasing, significant, interpret with caution. Press Enter to select."), plus `aria-pressed` for the selected city. Focus opens the same tooltip as hover. |
| Red (rising) and green (falling) pins. | Colour-blind safety | Kept: the pair separates at ΔE 13.3 under deuteranopia (target 8 or more), and an arrow always gives direction, so colour is never the only cue. Rainfall still uses neutral blue. |

## 3. Pollution Index seasonal heatmap (`src/js/pollution.js`, `pollution.css`)

| Problem found | Principle | Change |
|---|---|---|
| Each cell was coloured by one of five air-quality category hues **and** faded with an opacity ramp. One value was double-encoded, and the result was neither a categorical nor a sequential scale. | Sequential data gets one hue from light to dark. No rainbow scales. | One amber ramp (`--heat-lo #3A2A12` → `--heat-hi #FFC870`) mixed in OKLab, so lightness rises steadily with PI. The category name stays in each cell's title. |
| Dark text (`--bg-0`) sat on faded, dark cells, so low-PI cells were close to unreadable. | Text contrast (WCAG 1.4.3) | White or black ink, switched at 47.5% of the scale, where both clear 4.5:1. |
| No scale legend. Opacity was capped at PI 60, so the top of the range was hidden. | Every encoding needs a key | A 0-to-max gradient legend, with one note: one scale for every city, so rows compare. |
| `role="img"` on a grid of spans, so screen readers got one sentence and none of the 96 values. | Table view | The heatmap is now a real `<table>` with a caption and row and column headers, so it doubles as its own data table. |
| (Same section) The trend chart's tooltip coloured each city's dot by air-quality category instead of by the city's line colour. | Colour follows the entity | The tooltip key uses the line colour. The category is shown as text. |

## 4. New: honest-visualization demo (Lab → "Honest charts")

`src/js/lab/charts/honest-window.js`, one file registered through the Lab registry.

- **Left panel, "What a persuasive chart shows":** only the chosen years, with the y-axis zoomed to
  their range: the two most common ways a trend chart misleads.
- **Right panel, "The full record":** all 240 months on an axis from zero. The chosen window is
  shaded, and both least-squares lines are direct-labelled with their slopes (window and full record).
- **Controls:** any 2, 3 or 5-year window, "Steepest rise" and "Steepest fall" (which search every
  window for the most dramatic one), raw values or seasonal anomalies, and a switch that turns the
  axis zoom off so the reader can separate the two tricks.
- **The text** states both slopes, their ratio, and whether the window points the opposite way. It also notes
  that a few years of autocorrelated monthly data are weak evidence. For example, Lahore PM2.5 in
  2014–2016 rises at +11.1 µg/m³/yr, 25.6 times the 20-year +0.43, and 2018–2020 *falls* at −5.0.
- **Accessibility:** the right panel is focusable with arrow-key reading (crosshair + tooltip). There
  is a "Show the numbers" table. All controls are buttons or labelled inputs. The line colours `#338CED`,
  `#E76624` and `#00A888` pass every validator check all-pairs on the dark surface (worst CVD ΔE 12.8,
  normal-vision ΔE 19.4, all ≥ 3:1 contrast), and every line also has a text label.

## 5. Known limits, left as they are

- The 8-city palette (`--chart-1…8`) fails the normal-vision floor between `--chart-7` and
  `--chart-6` (ΔE 12.4). No eight hues pass every pair, so the Compare page caps the selection at 4
  cities and adds line dashes as a second encoding. Phase 3 should keep that cap.
- The Pollution Index trend canvas has no keyboard reading yet. Its values are in the peaks/dips
  lists and the ranking.
- The map could not be rendered in the automated check (the tile/CDN host was blocked in the test
  environment), so the pin changes were checked in code, not on screen.
