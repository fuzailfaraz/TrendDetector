/**
 * Trend Detector — High-Performance HTML5 Canvas Time Series Visualizer
 * Enforces SRD §17 Visualization:
 * - 60 FPS optimized with requestAnimationFrame
 * - Raw monthly values & climatological anomalies
 * - OLS fitted linear trend line
 * - Preserves legitimate zeros (rain_mm = 0 is a real value)
 * - Supports NO2 display scaling (x10^15)
 * - Styled from design tokens only (tokens.css): muted gridlines, mono axis
 *   labels, rounded dark tooltip, observed / trend / baseline series colours.
 * - Motion (presentation only): lines draw in left to right (900ms), tooltip
 *   fades and scales from 0.96 (120ms). Skipped under prefers-reduced-motion.
 * - Phase 5 (honesty + accessibility): solid zero baseline (a dashed rule reads
 *   as a projection), the trend line carries a direct "per year" label, tick
 *   labels adapt their precision, a hover crosshair, and keyboard parity: the
 *   canvas is focusable, arrow keys step through months, and each step is
 *   announced through a polite live region.
 */

import { tok as T } from './theme.js';

const MONO = () => T('--font-mono', 'monospace');
const SANS = () => T('--font-body', 'sans-serif');
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const DRAW_MS = 900, TIP_MS = 120;

export class TrendChart {
  constructor(canvasElement) {
    this.canvas = canvasElement;
    this.ctx = canvasElement.getContext('2d');
    this.dataPoints = [];
    this.olsResult = null;
    this.unit = "";
    this.displayUnit = "";
    this.displayScale = 1.0;
    this.useAnomalies = true;
    this.hoverIndex = -1;
    this.renderRequested = false;
    this.drawStart = 0;      // draw-in animation clock
    this.tipStart = 0;       // tooltip fade clock

    // Keyboard parity: focusable canvas + a visually hidden live region for the readout.
    this.canvas.tabIndex = 0;
    this.live = document.createElement('p');
    this.live.className = 'sr-only';
    this.live.setAttribute('aria-live', 'polite');
    this.canvas.insertAdjacentElement('afterend', this.live);

    this._setupEvents();
    document.fonts?.ready.then(() => this.requestRender());   // redraw once the mono font is available
  }

  setData(dataPoints, olsResult, unit, useAnomalies = true, displayScale = 1.0, displayUnit = null) {
    this.dataPoints = dataPoints || [];
    this.olsResult = olsResult;
    this.unit = unit || "";
    this.displayScale = displayScale || 1.0;
    this.displayUnit = displayUnit || unit || "";
    this.useAnomalies = useAnomalies;
    this.hoverIndex = -1;
    this.drawStart = reduced() ? 0 : performance.now();
    this._describe();
    this.requestRender();
  }

  /** Text alternative for the canvas: what is plotted, the period and the fitted slope. */
  _describe() {
    const pts = this.dataPoints;
    if (!pts.length) { this.canvas.setAttribute('aria-label', 'No series selected'); return; }
    const kind = this.useAnomalies ? 'Seasonal anomalies' : 'Observed monthly values';
    const slope = this.olsResult ? `${fmtSigned(this.olsResult.slope_per_year / this.displayScale)} ${this.displayUnit} per year` : 'no fitted trend';
    this.canvas.setAttribute('aria-label', `${kind}, ${pts[0].date.slice(0, 7)} to ${pts[pts.length - 1].date.slice(0, 7)}, ${pts.length} months. Fitted trend ${slope}. Focus the chart and use the arrow keys to read individual months; the yearly table below lists every value.`);
  }

  requestRender() {
    if (this.renderRequested) return;
    this.renderRequested = true;
    requestAnimationFrame(() => {
      this.renderRequested = false;
      this.render();
    });
  }

  render() {
    if (!this.canvas) return;

    const rect = this.canvas.getBoundingClientRect();
    const width = Math.floor(rect.width) || 600;
    const height = Math.floor(rect.height) || 360;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (this.canvas.width !== width * dpr || this.canvas.height !== height * dpr) {
      this.canvas.width = width * dpr;
      this.canvas.height = height * dpr;
    }

    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    if (!this.dataPoints || this.dataPoints.length === 0) {
      this._renderEmpty(ctx, width, height);
      return;
    }

    const padding = { top: 20, right: 20, bottom: 35, left: 60 };
    const plotWidth = width - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;

    if (plotWidth <= 10 || plotHeight <= 10) return;

    // Scale values for display
    const activeValues = [];
    const scale = this.displayScale || 1.0;

    for (let i = 0; i < this.dataPoints.length; i++) {
      const v = this.useAnomalies ? this.dataPoints[i].anomaly : this.dataPoints[i].value;
      if (v !== null && v !== undefined && !isNaN(v)) {
        activeValues.push(v / scale);
      }
    }

    if (activeValues.length === 0) {
      this._renderEmpty(ctx, width, height);
      return;
    }

    let minY = activeValues[0];
    let maxY = activeValues[0];
    for (let i = 1; i < activeValues.length; i++) {
      if (activeValues[i] < minY) minY = activeValues[i];
      if (activeValues[i] > maxY) maxY = activeValues[i];
    }

    // Breathing room to Y axis
    const ySpan = (maxY - minY) || 1.0;
    minY -= ySpan * 0.06;
    maxY += ySpan * 0.06;

    if (this.useAnomalies) {
      if (minY > 0) minY = -ySpan * 0.1;
      if (maxY < 0) maxY = ySpan * 0.1;
    }

    const totalPts = this.dataPoints.length;
    const getX = (index) => padding.left + (index / (totalPts - 1)) * plotWidth;
    const getY = (val) => padding.top + plotHeight - ((val - minY) / (maxY - minY)) * plotHeight;

    // Draw Flat Grids & Labels
    this._drawGrid(ctx, padding, plotWidth, plotHeight, minY, maxY);

    // Draw Zero reference line for anomalies in secondary tan
    if (this.useAnomalies && minY <= 0 && maxY >= 0) {
      const zeroY = getY(0);
      if (zeroY >= padding.top && zeroY <= padding.top + plotHeight) {
        ctx.save();
        ctx.strokeStyle = T('--chart-base');
        ctx.lineWidth = 1.0;   // solid hairline: a dashed rule reads as a projection or threshold
        ctx.beginPath();
        ctx.moveTo(padding.left, zeroY);
        ctx.lineTo(padding.left + plotWidth, zeroY);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw-in: series and trend line are revealed left to right through a clip rectangle.
    const drawT = this.drawStart ? Math.min(1, (performance.now() - this.drawStart) / DRAW_MS) : 1;
    const drawP = 1 - Math.pow(1 - drawT, 3);
    ctx.save();
    ctx.beginPath();
    ctx.rect(padding.left - 2, 0, (plotWidth + 4) * drawP, height);
    ctx.clip();

    // 1. Draw Primary Series Line (observed)
    ctx.save();
    ctx.strokeStyle = T('--chart-obs');
    ctx.lineWidth = 1.6;
    ctx.lineJoin = "round";
    ctx.beginPath();

    let inSegment = false;
    for (let i = 0; i < totalPts; i++) {
      const rawVal = this.useAnomalies ? this.dataPoints[i].anomaly : this.dataPoints[i].value;
      if (rawVal === null || rawVal === undefined || isNaN(rawVal)) {
        inSegment = false;
      } else {
        const val = rawVal / scale;
        const x = getX(i);
        const y = getY(val);
        if (!inSegment) {
          ctx.moveTo(x, y);
          inSegment = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
    }
    ctx.stroke();
    ctx.restore();

    // 2. Draw OLS Trend Line - crisp 2.4px
    let fitEnd = null;
    if (this.olsResult && totalPts > 1) {
      const slope = this.olsResult.slope_per_year / scale;
      // Phase 5 fix: evaluate the fitted line at the first and last month. stats.js fits against
      // calendar-year time (e.g. 2005.04), so the intercept is the value at year 0. The old code
      // drew intercept..intercept+20·slope, which put the raw-values trend line far off the plot,
      // and assumed a line centred on zero for anomalies.
      const tOf = (d) => +d.slice(0, 4) + (+d.slice(5, 7) - 0.5) / 12;
      const at = (d) => (this.olsResult.intercept + this.olsResult.slope_per_year * tOf(d)) / scale;
      const firstYVal = at(this.dataPoints[0].date);
      const lastYVal = at(this.dataPoints[totalPts - 1].date);

      const y1 = getY(firstYVal);
      const y2 = getY(lastYVal);

      ctx.save();
      ctx.strokeStyle = T('--chart-fit');
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(getX(0), y1);
      ctx.lineTo(getX(totalPts - 1), y2);
      ctx.stroke();
      ctx.restore();
      fitEnd = { x: getX(totalPts - 1), y: y2, slope };
    }
    ctx.restore();   // end draw-in clip

    // Direct label on the trend line's end, in text ink (the line colour carries identity, not the text).
    if (fitEnd && drawT >= 1) {
      const label = `${fmtSigned(fitEnd.slope)} ${this.displayUnit}/yr`;
      ctx.save();
      ctx.font = `600 11px ${MONO()}`;
      ctx.textAlign = 'right';
      const above = fitEnd.y - padding.top > 24;
      const ly = above ? fitEnd.y - 10 : fitEnd.y + 18;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = T('--bg-2');
      ctx.globalAlpha = 0.85;
      ctx.fillRect(fitEnd.x - tw - 6, ly - 11, tw + 6, 15);
      ctx.globalAlpha = 1;
      ctx.fillStyle = T('--text');
      ctx.fillText(label, fitEnd.x - 2, ly);
      ctx.restore();
    }
    if (drawT < 1) this.requestRender(); else this.drawStart = 0;

    // 3. Draw Hover Point & Flat Tooltip
    if (this.hoverIndex >= 0 && this.hoverIndex < totalPts) {
      const pt = this.dataPoints[this.hoverIndex];
      const rawVal = this.useAnomalies ? pt.anomaly : pt.value;
      if (rawVal !== null && rawVal !== undefined && !isNaN(rawVal)) {
        const val = rawVal / scale;
        const x = getX(this.hoverIndex);
        const y = getY(val);

        const tipT = reduced() ? 1 : Math.min(1, (performance.now() - this.tipStart) / TIP_MS);
        ctx.save();   // crosshair hairline
        ctx.strokeStyle = T('--border-strong');
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, padding.top);
        ctx.lineTo(x, padding.top + plotHeight);
        ctx.stroke();
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = tipT;
        ctx.fillStyle = T('--chart-fit');
        ctx.strokeStyle = T('--bg-2');
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        this._drawTooltip(ctx, x, y, pt, width, scale, tipT);
        if (tipT < 1) this.requestRender();
      }
    }
  }

  _drawGrid(ctx, pad, w, h, minY, maxY) {
    ctx.save();
    ctx.strokeStyle = T('--grid');
    ctx.lineWidth = 1;
    ctx.fillStyle = T('--text-2');
    ctx.font = `500 11px ${MONO()}`;

    // Horizontal grid lines
    // Round-number ticks (1, 2, 2.5 or 5 × 10^k) instead of five arbitrary splits of the range,
    // so tick labels read as values and zero lands on a gridline when it is in range.
    const raw = (maxY - minY) / 5, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const stepY = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw;
    const digits = Math.max(0, -Math.floor(Math.log10(stepY)) + (stepY / mag === 2.5 ? 1 : 0));
    for (let k = Math.ceil(minY / stepY); k * stepY <= maxY + stepY * 1e-9; k++) {
      const val = k * stepY;
      const y = pad.top + h - ((val - minY) / (maxY - minY)) * h;

      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + w, y);
      ctx.stroke();

      // Y-axis value label
      ctx.textAlign = "right";
      ctx.fillText(val.toFixed(digits), pad.left - 8, y + 3.5);
    }

    // Vertical Year Grid lines
    const keyYears = [2005, 2010, 2015, 2020, 2024];
    ctx.textAlign = "center";
    for (const yr of keyYears) {
      let foundIdx = -1;
      for (let i = 0; i < this.dataPoints.length; i++) {
        if (this.dataPoints[i].date.startsWith(`${yr}-`)) {
          foundIdx = i;
          break;
        }
      }
      if (foundIdx >= 0) {
        const x = pad.left + (foundIdx / (this.dataPoints.length - 1)) * w;
        ctx.beginPath();
        ctx.moveTo(x, pad.top);
        ctx.lineTo(x, pad.top + h);
        ctx.stroke();

        ctx.fillText(yr.toString(), x, pad.top + h + 16);
      }
    }

    // Y-Axis Unit label
    ctx.save();
    ctx.translate(14, pad.top + h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.font = `600 11px ${SANS()}`;
    ctx.fillStyle = T('--text-2');
    ctx.fillText(this.useAnomalies ? `Anomaly (${this.displayUnit})` : `Observed (${this.displayUnit})`, 0, 0);
    ctx.restore();

    ctx.restore();
  }

  _drawTooltip(ctx, x, y, pt, canvasWidth, scale, t = 1) {
    const rawVal = pt.value !== null ? (pt.value / scale).toFixed(3) : 'Missing';
    const anomVal = pt.anomaly !== null ? ((pt.anomaly >= 0 ? '+' : '') + (pt.anomaly / scale).toFixed(3)) : 'N/A';

    const text1 = `${pt.date}`;
    const text2 = `Value: ${rawVal} ${this.displayUnit}`;
    const text3 = `Anomaly: ${anomVal}`;

    ctx.font = `500 11px ${MONO()}`;
    const boxW = Math.max(150, Math.ceil(Math.max(ctx.measureText(text2).width, ctx.measureText(text3).width)) + 22);
    const boxH = 62;
    let boxX = x + 12;
    if (boxX + boxW > canvasWidth - 10) boxX = Math.max(4, x - boxW - 12);
    const boxY = Math.max(6, y - boxH / 2);

    // fades in and scales from 0.96 around its own centre
    const s = 0.96 + 0.04 * t, cx = boxX + boxW / 2, cy = boxY + boxH / 2;
    ctx.save();
    ctx.globalAlpha = t;
    ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy);
    ctx.fillStyle = T('--bg-1');
    ctx.strokeStyle = T('--border-strong');
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = T('--text');
    ctx.textAlign = "left";
    ctx.font = `600 11px ${SANS()}`;
    ctx.fillText(text1, boxX + 11, boxY + 18);

    ctx.font = `500 11px ${MONO()}`;
    ctx.fillStyle = T('--text');
    ctx.fillText(text2, boxX + 11, boxY + 35);
    ctx.fillStyle = T('--text-2');
    ctx.fillText(text3, boxX + 11, boxY + 51);
    ctx.restore();
  }

  _renderEmpty(ctx, w, h) {
    ctx.save();
    ctx.fillStyle = T('--text-2');
    ctx.font = `13px ${SANS()}`;
    ctx.textAlign = "center";
    ctx.fillText("Select a variable and city station to display observations", w / 2, h / 2);
    ctx.restore();
  }

  _setupEvents() {
    if (!this.canvas) return;

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const padding = { left: 60, right: 20 };
      const plotWidth = rect.width - padding.left - padding.right;

      if (mouseX < padding.left || mouseX > rect.width - padding.right || !this.dataPoints.length) {
        if (this.hoverIndex !== -1) {
          this.hoverIndex = -1;
          this.requestRender();
        }
        return;
      }

      const fraction = (mouseX - padding.left) / plotWidth;
      const index = Math.round(fraction * (this.dataPoints.length - 1));
      if (index !== this.hoverIndex && index >= 0 && index < this.dataPoints.length) {
        if (this.hoverIndex === -1) this.tipStart = performance.now();
        this.hoverIndex = index;
        this.requestRender();
      }
    });

    this.canvas.addEventListener('mouseleave', () => {
      if (this.hoverIndex !== -1) {
        this.hoverIndex = -1;
        this.requestRender();
      }
    });

    window.addEventListener('resize', () => {
      this.requestRender();
    });

    // Keyboard: arrows step one month, PageUp/PageDown a year, Home/End jump to the ends.
    this.canvas.addEventListener('keydown', (e) => {
      const n = this.dataPoints.length;
      if (!n) return;
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 1, ArrowDown: -1, PageUp: 12, PageDown: -12 }[e.key];
      let i = this.hoverIndex < 0 ? n - 1 : this.hoverIndex;
      if (step) i += step; else if (e.key === 'Home') i = 0; else if (e.key === 'End') i = n - 1; else if (e.key === 'Escape') i = -1; else return;
      e.preventDefault();
      this._setHover(i < 0 ? -1 : Math.max(0, Math.min(n - 1, i)));
    });
    this.canvas.addEventListener('focus', () => { if (this.hoverIndex < 0 && this.dataPoints.length) this._setHover(this.dataPoints.length - 1); });
    this.canvas.addEventListener('blur', () => this._setHover(-1));
  }

  _setHover(i) {
    if (i === this.hoverIndex) return;
    if (this.hoverIndex === -1) this.tipStart = performance.now();
    this.hoverIndex = i;
    const pt = this.dataPoints[i];
    if (pt) {
      const sc = this.displayScale || 1;
      const val = pt.value === null || pt.value === undefined || isNaN(pt.value) ? 'missing' : `${(pt.value / sc).toFixed(3)} ${this.displayUnit}`;
      const an = pt.anomaly === null || pt.anomaly === undefined || isNaN(pt.anomaly) ? '' : `, anomaly ${fmtSigned(pt.anomaly / sc)}`;
      this.live.textContent = `${pt.date.slice(0, 7)}: ${val}${an}`;
    }
    this.requestRender();
  }
}

/** Signed number with adaptive precision and a true minus sign. */
function fmtSigned(x) {
  if (!Number.isFinite(x)) return '—';
  const a = Math.abs(x), d = a >= 10 ? 1 : a >= 1 ? 2 : a >= 0.01 ? 3 : 4;
  return (x > 0 ? '+' : x < 0 ? '−' : '') + a.toFixed(d);
}
