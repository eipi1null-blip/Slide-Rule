const svg = document.getElementById("slideRule");
const cursor = document.getElementById("cursor");
const slideHit = document.getElementById("slideHit");
const cScale = document.getElementById("cScale");
const dScale = document.getElementById("dScale");
const aScale = document.getElementById("aScale");
const setupReadout = document.getElementById("setupReadout");
const resultReadout = document.getElementById("resultReadout");
const decimalHelp = document.getElementById("decimalHelp");
const steps = document.getElementById("steps");
const factorA = document.getElementById("factorA");
const factorB = document.getElementById("factorB");

const L = 84;
const W = 932;
const R = L + W;
let slideOffset = 0;
let cursorX = L;
let drag = null;
let lastProblem = null;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function log10(n) {
  return Math.log(n) / Math.LN10;
}

function xFor(value, offset = 0) {
  return L + log10(value) * W + offset;
}

function valueForX(x, offset = 0) {
  return Math.pow(10, (x - L - offset) / W);
}

function svgPoint(event) {
  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  return point.matrixTransform(svg.getScreenCTM().inverse());
}

function make(tag, attrs, parent) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
  parent.appendChild(el);
  return el;
}

function labelText(value) {
  if (value === 10) return "10";
  return String(value);
}

function drawScale(group, y, orientation, offset, name, options = {}) {
  group.innerHTML = "";
  const upward = orientation === "up";
  const base = y;
  const sign = upward ? -1 : 1;
  const labelY = base + sign * 42;

  make("text", {
    x: 54,
    y: base + sign * 8,
    class: "scale-label",
    "text-anchor": "middle",
    "dominant-baseline": "middle"
  }, group).textContent = name;

  make("line", {
    x1: L,
    x2: R,
    y1: base,
    y2: base,
    stroke: "#252b29",
    "stroke-width": 1.7
  }, group);

  for (let i = 1; i <= 10; i += 1) {
    const x = xFor(i, offset);
    if (x >= L - 2 && x <= R + 2) {
      make("line", {
        x1: x,
        x2: x,
        y1: base,
        y2: base + sign * 34,
        class: "tick",
        "stroke-width": 2
      }, group);
      make("text", {
        x,
        y: labelY,
        class: "major-label",
        "text-anchor": "middle",
        "dominant-baseline": "middle"
      }, group).textContent = labelText(i);
      if (options.guides && i > 1 && i < 10) {
        make("line", {
          x1: x,
          x2: x,
          y1: 60,
          y2: 302,
          class: "guide"
        }, group);
      }
    }
  }

  for (let n = 10; n < 100; n += 1) {
    const value = n / 10;
    if (Number.isInteger(value)) continue;
    const x = xFor(value, offset);
    if (x < L || x > R) continue;
    const tenths = n % 10 === 0;
    const half = n % 5 === 0;
    const len = half ? 26 : value < 2 ? 18 : value < 5 ? 14 : 10;
    make("line", {
      x1: x,
      x2: x,
      y1: base,
      y2: base + sign * len,
      class: "tick",
      "stroke-width": half ? 1.5 : 1
    }, group);
    if ((value < 2 && n % 2 === 0) || (value >= 2 && value < 5 && half)) {
      make("text", {
        x,
        y: base + sign * (len + 10),
        class: "minor-label",
        "text-anchor": "middle",
        "dominant-baseline": "middle"
      }, group).textContent = String(n % 10);
    }
  }
}

function render() {
  drawScale(aScale, 85, "down", 0, "D", { guides: true });
  drawScale(cScale, 181, "down", slideOffset, "C");
  drawScale(dScale, 276, "up", 0, "D");
  cursor.setAttribute("transform", `translate(${cursorX},0)`);

  const cOne = valueForX(xFor(1, slideOffset));
  const cCursor = valueForX(cursorX, slideOffset);
  const dCursor = valueForX(cursorX);
  cursor.setAttribute("aria-valuenow", dCursor.toFixed(3));
  setupReadout.textContent = setupText(cOne);
  updateReadout(cOne, cCursor, dCursor);
}

function setupText(cOne) {
  if (lastProblem) {
    const index = lastProblem.setup.useRightIndex ? "right index" : "left index";
    return `C ${index} over D ${formatSig(lastProblem.setup.an.mantissa, 4)}`;
  }
  if (cOne < 1) {
    return `C right index over D ${formatSig(cOne * 10, 4)}`;
  }
  if (cOne > 10) {
    return `C left index is off scale`;
  }
  return `C left index over D ${formatSig(cOne, 4)}`;
}

function formatSig(value, digits = 4) {
  if (!Number.isFinite(value) || value <= 0) return "-";
  const fixed = Number(value.toPrecision(digits));
  return fixed.toLocaleString(undefined, { maximumSignificantDigits: digits });
}

function normalizeToScale(value) {
  const exponent = Math.floor(log10(value));
  return {
    mantissa: value / Math.pow(10, exponent),
    exponent
  };
}

function chooseSetup(a, b) {
  const an = normalizeToScale(a);
  const bn = normalizeToScale(b);
  const raw = an.mantissa * bn.mantissa;
  const useRightIndex = raw >= 10;
  const slide = useRightIndex ? (log10(an.mantissa) - 1) * W : log10(an.mantissa) * W;
  const cursor = L + slide + log10(bn.mantissa) * W;
  const ruleReading = valueForX(cursor);
  return { an, bn, raw, useRightIndex, slide, cursor, ruleReading };
}

function estimateText(a, b, product) {
  const aRounded = Math.pow(10, Math.round(log10(a)));
  const bRounded = Math.pow(10, Math.round(log10(b)));
  return `${formatSig(a, 2)} x ${formatSig(b, 2)} is near ${formatSig(aRounded, 2)} x ${formatSig(bRounded, 2)} = ${formatSig(aRounded * bRounded, 2)}, so the answer should be near ${formatSig(product, 3)}.`;
}

function updateReadout(cOne, cCursor, dCursor) {
  if (!lastProblem) {
    resultReadout.textContent = `Cursor reads D ${formatSig(dCursor, 4)} and C ${formatSig(cCursor, 4)}.`;
    decimalHelp.textContent = "Enter a multiplication to see how to place the decimal point.";
    return;
  }

  const { a, b, setup } = lastProblem;
  const exact = a * b;
  const ruleDigits = setup.ruleReading;
  const decimalFactor = exact / ruleDigits;
  resultReadout.textContent = `Rule reading: ${formatSig(ruleDigits, 4)}. Product: ${formatSig(exact, 6)}.`;
  decimalHelp.innerHTML = `
    The scales show <b>${formatSig(ruleDigits, 4)}</b>, which is only the significant-digit reading.
    Since ${estimateText(a, b, exact)}, multiply the rule reading by about
    <b>${formatSig(decimalFactor, 2)}</b>. Final answer: <b>${formatSig(exact, 7)}</b>.
  `;
}

function setSteps(a, b, setup) {
  const indexName = setup.useRightIndex ? "right index" : "left index";
  const wrapped = setup.useRightIndex
    ? "Because the mantissas multiply past 10, use the right index and read the wrapped value."
    : "The product stays on the scale, so the left-hand index works.";

  steps.innerHTML = `
    <li>Write the factors as <b>${formatSig(a, 5)} = ${formatSig(setup.an.mantissa, 4)} x 10^${setup.an.exponent}</b> and <b>${formatSig(b, 5)} = ${formatSig(setup.bn.mantissa, 4)} x 10^${setup.bn.exponent}</b>.</li>
    <li>Put the C scale <b>${indexName}</b> over <b>${formatSig(setup.an.mantissa, 4)}</b> on D. ${wrapped}</li>
    <li>Move the cursor to <b>${formatSig(setup.bn.mantissa, 4)}</b> on C.</li>
    <li>Read about <b>${formatSig(setup.ruleReading, 4)}</b> on D, then use estimation to place the decimal.</li>
  `;
}

function animateTo(targetSlide, targetCursor) {
  const startSlide = slideOffset;
  const startCursor = cursorX;
  const start = performance.now();
  const duration = 520;

  function frame(now) {
    const t = clamp((now - start) / duration, 0, 1);
    const eased = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    slideOffset = startSlide + (targetSlide - startSlide) * eased;
    cursorX = startCursor + (targetCursor - startCursor) * eased;
    render();
    if (t < 1) requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

function runProblem(a, b) {
  if (!(a > 0) || !(b > 0)) {
    resultReadout.textContent = "Both factors need to be positive.";
    return;
  }
  const setup = chooseSetup(a, b);
  lastProblem = { a, b, setup };
  setSteps(a, b, setup);
  animateTo(setup.slide, setup.cursor);
}

document.getElementById("multiplyForm").addEventListener("submit", event => {
  event.preventDefault();
  runProblem(Number(factorA.value), Number(factorB.value));
});

document.querySelectorAll("[data-example]").forEach(button => {
  button.addEventListener("click", () => {
    const [a, b] = button.dataset.example.split(",").map(Number);
    factorA.value = a;
    factorB.value = b;
    runProblem(a, b);
  });
});

document.getElementById("resetBtn").addEventListener("click", () => {
  lastProblem = null;
  slideOffset = 0;
  cursorX = L;
  steps.innerHTML = `
    <li>Enter two positive factors.</li>
    <li>Click <b>Set up multiply</b>.</li>
    <li>Read the fixed D scale under the red cursor.</li>
  `;
  render();
});

svg.addEventListener("pointerdown", event => {
  const p = svgPoint(event);
  const nearCursor = Math.abs(p.x - cursorX) < 32;
  if (nearCursor) {
    drag = { type: "cursor", x: p.x, start: cursorX };
  } else if (p.y >= 122 && p.y <= 238) {
    drag = { type: "slide", x: p.x, start: slideOffset };
  }
  if (drag) {
    svg.setPointerCapture(event.pointerId);
    event.preventDefault();
  }
});

svg.addEventListener("pointermove", event => {
  if (!drag) return;
  const p = svgPoint(event);
  const dx = p.x - drag.x;
  if (drag.type === "cursor") {
    cursorX = clamp(drag.start + dx, L, R);
  } else {
    slideOffset = clamp(drag.start + dx, -W, W);
    lastProblem = null;
  }
  render();
  event.preventDefault();
});

svg.addEventListener("pointerup", event => {
  if (!drag) return;
  drag = null;
  svg.releasePointerCapture(event.pointerId);
});

document.addEventListener("keydown", event => {
  const active = document.activeElement;
  if (active && active.tagName === "INPUT") return;
  if (event.key === "ArrowLeft") {
    cursorX = clamp(cursorX - 5, L, R);
    render();
    event.preventDefault();
  } else if (event.key === "ArrowRight") {
    cursorX = clamp(cursorX + 5, L, R);
    render();
    event.preventDefault();
  } else if (event.key.toLowerCase() === "a") {
    slideOffset = clamp(slideOffset - 5, -W, W);
    lastProblem = null;
    render();
    event.preventDefault();
  } else if (event.key.toLowerCase() === "d") {
    slideOffset = clamp(slideOffset + 5, -W, W);
    lastProblem = null;
    render();
    event.preventDefault();
  }
});

render();
runProblem(37, 59);
