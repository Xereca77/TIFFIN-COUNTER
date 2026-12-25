/**
 * Small SVG bar charts. No chart library is shipped with the static app.
 */

const SVG = "http://www.w3.org/2000/svg";

function node(name, attrs = {}, children = []) {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attrs)) {
    element.setAttribute(key, value);
  }
  for (const child of children) element.append(child);
  return element;
}

export function barChart(points, { getValue, formatValue, label }) {
  const values = points.map((point) => Number(getValue(point)) || 0);
  const max = Math.max(...values, 0);
  if (max <= 0) {
    const empty = document.createElement("p");
    empty.className = "chart-empty";
    empty.textContent = "No records in this period yet.";
    return empty;
  }

  const width = 720;
  const height = 250;
  const pad = { left: 48, right: 12, top: 16, bottom: 52 };
  const innerWidth = width - pad.left - pad.right;
  const innerHeight = height - pad.top - pad.bottom;
  const slot = innerWidth / points.length;
  const svg = node("svg", {
    viewBox: `0 0 ${width} ${height}`,
    class: "chart",
    role: "img",
    "aria-label": label,
  });

  for (let step = 0; step <= 3; step += 1) {
    const value = (max / 3) * step;
    const y = pad.top + innerHeight - (value / max) * innerHeight;
    svg.append(
      node("line", { x1: pad.left, x2: width - pad.right, y1: y, y2: y, class: "chart-grid" }),
      node("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", class: "chart-label" }, [
        document.createTextNode(formatValue(value)),
      ]),
    );
  }

  points.forEach((point, index) => {
    const value = values[index];
    const barHeight = (value / max) * innerHeight;
    const x = pad.left + index * slot + slot * 0.18;
    const barWidth = slot * 0.64;
    const y = pad.top + innerHeight - barHeight;
    const bar = node("rect", {
      x,
      y,
      width: barWidth,
      height: Math.max(barHeight, value > 0 ? 2 : 0),
      rx: 6,
      class: "chart-bar",
    });
    const title = node("title", {}, [
      document.createTextNode(`${point.label}: ${formatValue(value)}`),
    ]);
    bar.append(title);
    svg.append(bar);
    const text = node("text", {
      x: x + barWidth / 2,
      y: height - 28,
      "text-anchor": "middle",
      class: "chart-label",
      transform: points.length > 8 ? `rotate(-40 ${x + barWidth / 2} ${height - 28})` : "",
    }, [document.createTextNode(point.label)]);
    svg.append(text);
  });

  return svg;
}
