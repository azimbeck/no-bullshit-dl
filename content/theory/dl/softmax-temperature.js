;(function () {
  var root = document.getElementById("temp-lab")
  if (!root) return
  if (window.__tempLabCleanup) window.__tempLabCleanup()

  var CSS = `
.temp-lab {
  position: relative;
  border: 1px solid var(--lightgray);
  border-radius: 5px;
  padding: 1rem;
  margin: 1.5rem 0;
}
.temp-lab-control {
  display: flex;
  align-items: flex-start;
  gap: 1.2rem;
}
.temp-lab-t {
  min-width: 6.5rem;
  font-size: 1.5rem;
  font-weight: 600;
  line-height: 1.2;
  color: var(--dark);
}
.temp-lab-slider {
  flex: 1;
  padding-top: 0.35rem;
}
.temp-lab-slider input {
  display: block;
  width: 100%;
  margin: 0;
  accent-color: var(--secondary);
}
.temp-lab-scale {
  display: flex;
  justify-content: space-between;
  margin-top: 0.2rem;
  font-size: 0.75rem;
  color: var(--gray);
  font-variant-numeric: tabular-nums;
}
.temp-lab-panel {
  margin: 1.25rem 0 0;
}
.temp-lab-panel figcaption {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--darkgray);
}
.temp-lab-figure {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  margin: 0.1rem 0 0.3rem;
}
.temp-lab-value {
  font-size: 1.5rem;
  font-weight: 600;
  line-height: 1.2;
  color: var(--dark);
}
.temp-lab-unit {
  font-size: 0.8rem;
  color: var(--gray);
}
.temp-lab-svg {
  display: block;
  width: 100%;
  height: 220px;
  overflow: visible;
}
.temp-lab-svg text {
  font-family: var(--bodyFont);
  font-size: 11px;
  fill: var(--gray);
  font-variant-numeric: tabular-nums;
}
.temp-lab-gridline {
  stroke: var(--lightgray);
  stroke-width: 1;
  shape-rendering: crispEdges;
}
.temp-lab-bar {
  fill: var(--secondary);
  pointer-events: none;
}
.temp-lab-hit {
  fill: transparent;
  outline: none;
}
.temp-lab-hit:hover,
.temp-lab-hit:focus-visible {
  fill: var(--highlight);
}
.temp-lab-note {
  min-height: 1.3em;
  margin: 0.3rem 0 0;
  font-size: 0.8rem;
  line-height: 1.3;
  color: var(--gray);
}
.temp-lab-tooltip {
  position: absolute;
  z-index: 2;
  padding: 0.3rem 0.55rem;
  border: 1px solid var(--lightgray);
  border-radius: 5px;
  background: var(--light);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
  font-size: 0.8rem;
  line-height: 1.35;
  white-space: nowrap;
  pointer-events: none;
  transform: translate(-50%, calc(-100% - 8px));
}
.temp-lab-tooltip strong {
  display: block;
  font-weight: 600;
  color: var(--dark);
}
.temp-lab-tooltip span {
  color: var(--gray);
}
`

  var MARKUP = `
<div class="temp-lab-control">
<label class="temp-lab-t" for="temp-lab-t">T = <span id="temp-lab-t-value">1.00</span></label>
<div class="temp-lab-slider">
<input type="range" id="temp-lab-t" min="0" max="1000" step="1" value="500">
<div class="temp-lab-scale" aria-hidden="true"><span>0.05</span><span>1</span><span>20</span></div>
</div>
</div>
<figure class="temp-lab-panel">
<figcaption>Softmax · Больцман</figcaption>
<p class="temp-lab-figure"><span class="temp-lab-value" id="temp-lab-value"></span><span class="temp-lab-unit">вероятность argmax</span></p>
<svg class="temp-lab-svg" id="temp-lab-svg" role="img" aria-label="Вероятности softmax по уровням"></svg>
<p class="temp-lab-note" id="temp-lab-note"></p>
</figure>
<div class="temp-lab-tooltip" id="temp-lab-tooltip" hidden><strong></strong><span></span></div>
`

  root.className = "temp-lab"
  root.innerHTML = "<style>" + CSS + "</style>" + MARKUP

  var Z = [1, -0.5, 2.2, 0.3, 3, 0, 1.5, -1, 0.6, 1.8]
  var E = Z.map(function (z) { return -z })
  var K = Z.length
  var Z_MAX = Math.max.apply(null, Z)
  var TOP = Z.indexOf(Z_MAX)
  var T_MIN = 0.05
  var T_MAX = 20
  var T_LOW = 0.12
  var T_HIGH = 5
  var TICKS = [0, 0.5, 1]

  var NS = "http://www.w3.org/2000/svg"
  var M = { l: 30, r: 8, t: 8, b: 20 }

  var slider = document.getElementById("temp-lab-t")
  var tValue = document.getElementById("temp-lab-t-value")
  var valueEl = document.getElementById("temp-lab-value")
  var noteEl = document.getElementById("temp-lab-note")
  var svg = document.getElementById("temp-lab-svg")
  var tip = document.getElementById("temp-lab-tooltip")
  var tipValue = tip.querySelector("strong")
  var tipLabel = tip.querySelector("span")

  var W = 0
  var PH = 0
  var BASE = 0
  var SLOT = 0
  var BAR = 0
  var bars = []
  var p = null
  var hover = -1
  var off = []

  function on(el, type, fn) {
    el.addEventListener(type, fn)
    off.push(function () { el.removeEventListener(type, fn) })
  }

  function fracToT(f) { return T_MIN * Math.pow(T_MAX / T_MIN, f) }

  function num(v) { return String(v).replace("-", "−") }
  function fmt(x, d) {
    var s = x.toFixed(d)
    if (Number(s) === 0) s = (0).toFixed(d)
    return s.replace("-", "−")
  }
  function fmtT(T) { return T < 10 ? T.toFixed(2) : T.toFixed(1) }

  function softmax(T) {
    var w = Z.map(function (z) { return Math.exp((z - Z_MAX) / T) })
    var s = 0
    for (var i = 0; i < K; i++) s += w[i]
    return w.map(function (x) { return x / s })
  }

  function note(T) {
    if (T <= T_LOW) return "T → 0: argmax / OHE"
    if (T >= T_HIGH) return "T ≫ 1: → плоское, 1/" + K + " на уровень"
    if (T < 0.9) return "T < 1: острее обычного softmax"
    if (T <= 1.1) return "T ≈ 1: обычный softmax"
    return "T > 1: равномернее обычного softmax"
  }

  function el(name, attrs) {
    var node = document.createElementNS(NS, name)
    for (var k in attrs) node.setAttribute(k, attrs[k])
    svg.appendChild(node)
    return node
  }

  function label(x, y, str, anchor) {
    el("text", { x: x, y: y, "text-anchor": anchor }).textContent = str
  }

  function slotX(i) { return M.l + i * SLOT }

  function barPath(x, w, h) {
    if (h < 0.5) return ""
    var r = Math.min(4, h, w / 2)
    var top = BASE - h
    return "M" + x + "," + BASE +
      "V" + (top + r) +
      "A" + r + "," + r + " 0 0 1 " + (x + r) + "," + top +
      "H" + (x + w - r) +
      "A" + r + "," + r + " 0 0 1 " + (x + w) + "," + (top + r) +
      "V" + BASE + "Z"
  }

  function showTip(i) {
    var s = svg.getBoundingClientRect()
    var r = root.getBoundingClientRect()
    tipValue.textContent = "p = " + fmt(p[i], 3)
    tipLabel.textContent = "z = " + num(Z[i]) + " · ε = " + num(E[i])
    tip.hidden = false
    var half = tip.offsetWidth / 2
    var left = s.left - r.left + slotX(i) + SLOT / 2
    tip.style.left = Math.max(half, Math.min(r.width - half, left)) + "px"
    tip.style.top = s.top - r.top + BASE - p[i] * PH + "px"
  }

  function draw() {
    var T = fracToT(Number(slider.value) / 1000)
    p = softmax(T)
    tValue.textContent = fmtT(T)
    slider.setAttribute("aria-valuetext", "T = " + fmtT(T))
    valueEl.textContent = fmt(p[TOP], 2)
    noteEl.textContent = note(T)
    for (var i = 0; i < bars.length; i++) {
      bars[i].setAttribute("d", barPath(slotX(i) + (SLOT - BAR) / 2, BAR, p[i] * PH))
    }
    if (hover >= 0) showTip(hover)
  }

  function layout() {
    W = svg.clientWidth
    if (W <= 0) return
    PH = svg.clientHeight - M.t - M.b
    BASE = M.t + PH
    SLOT = (W - M.l - M.r) / K
    BAR = Math.min(24, SLOT * 0.6)

    while (svg.firstChild) svg.removeChild(svg.firstChild)
    bars = []
    TICKS.forEach(function (v) {
      var y = BASE - v * PH
      el("line", { x1: M.l, x2: W - M.r, y1: y, y2: y, class: "temp-lab-gridline" })
      label(M.l - 6, y + 4, String(v), "end")
    })
    label(M.l - 6, BASE + 15, "z", "end")
    for (var i = 0; i < K; i++) {
      el("rect", {
        x: slotX(i), y: M.t, width: SLOT, height: PH,
        class: "temp-lab-hit", tabindex: 0, "data-i": i, "aria-label": "z = " + num(Z[i]),
      })
      bars.push(el("path", { class: "temp-lab-bar" }))
      label(slotX(i) + SLOT / 2, BASE + 15, num(Z[i]), "middle")
    }
    draw()
  }

  function barIndex(e) {
    var v = e.target.getAttribute ? e.target.getAttribute("data-i") : null
    return v === null ? -1 : Number(v)
  }

  function enter(e) {
    var i = barIndex(e)
    if (i < 0) return
    hover = i
    showTip(i)
  }

  function leave(e) {
    if (barIndex(e) < 0) return
    hover = -1
    tip.hidden = true
  }

  on(slider, "input", draw)
  on(svg, "pointerover", enter)
  on(svg, "pointerout", leave)
  on(svg, "focusin", enter)
  on(svg, "focusout", leave)

  var ro = new ResizeObserver(layout)
  ro.observe(svg)

  function cleanup() {
    off.forEach(function (fn) { fn() })
    ro.disconnect()
    window.__tempLabCleanup = null
  }
  window.__tempLabCleanup = cleanup
  if (typeof window.addCleanup === "function") window.addCleanup(cleanup)

  layout()
})()
