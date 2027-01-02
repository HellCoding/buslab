"use strict";

const examMapViews = new WeakMap();

// Call after inserting the canvas in a dialog. Subsequent calls update the marker.
function examMap(canvas, layout, progressIndex = 0, selectedNumber = 0) {
  if (!canvas || !layout || !layout.points.length) return;
  let view = examMapViews.get(canvas);
  if (!view) {
    view = {width: 0};
    examMapViews.set(canvas, view);
    canvas.style.width = '100%';
    canvas.style.touchAction = 'pan-y';
    canvas.setAttribute('role', 'img');
    if (typeof ResizeObserver === 'function') {
      view.observer = new ResizeObserver(() => {
        if (!canvas.isConnected) {
          view.observer.disconnect();
          examMapViews.delete(canvas);
          return;
        }
        const width = Math.round(canvas.getBoundingClientRect().width);
        if (width > 0 && width !== view.width) examMap(canvas, view.layout, view.progress, view.selectedNumber);
      });
      view.observer.observe(canvas);
    }
  }

  const points = layout.points;
  const progress = Math.max(0, Math.min(points.length - 1, Math.floor(progressIndex)));
  const sections = layout.sections.filter(section => section.idx >= 0 && section.title &&
    points[section.from] && points[section.to]);
  const active = selectedNumber ? sections[selectedNumber-1] : sections.findLast(section => section.from <= progress && progress <= section.to);
  const width = Math.round(canvas.getBoundingClientRect().width) || 320;
  const columns = width >= 290 ? 2 : 1;
  const plotHeight = Math.max(156, Math.min(270, Math.round(width * .61)));
  const legendTop = plotHeight + 10;
  const height = selectedNumber ? plotHeight : legendTop + Math.ceil(sections.length / columns) * 22 + 8;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  Object.assign(view, {width, layout, progress, selectedNumber});
  canvas.style.height = height + 'px';
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.setAttribute('aria-label', '전체 주행 경로. ' +
    (active ? '현재 ' + active.title + '. ' : '') + sections.map(s => s.title).join(', '));

  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  }
  const spanX = Math.max(maxX - minX, 1), spanY = Math.max(maxY - minY, 1);
  const scale = Math.min((width - 34) / spanX, (plotHeight - 36) / spanY);
  const x0 = (width - spanX * scale) / 2 - minX * scale;
  const y0 = (plotHeight - spanY * scale) / 2 - minY * scale;
  const x = p => x0 + p.x * scale, y = p => y0 + p.y * scale;
  const reverse = p => p.dir < 0 || p.dir === 'R';

  g.fillStyle = '#edf4ee';
  g.beginPath(); g.roundRect(0, 0, width, plotHeight, 12); g.fill();
  g.lineCap = g.lineJoin = 'round';
  function trace(first, last, colour, lineWidth) {
    g.beginPath(); g.moveTo(x(points[first]), y(points[first]));
    for (let i = first + 1; i <= last; i++) g.lineTo(x(points[i]), y(points[i]));
    g.strokeStyle = colour; g.lineWidth = lineWidth; g.stroke();
  }
  trace(0, points.length - 1, '#c1cfc6', 8);
  trace(0, points.length - 1, '#ffffff', 5.5);
  trace(0, points.length - 1, '#42786b', 2.25);

  // Keep reverse manoeuvres visible where they overlap the forward route.
  for (let i = 1; i < points.length; i++) {
    if (!reverse(points[i])) continue;
    const first = i - 1;
    while (i + 1 < points.length && reverse(points[i + 1])) i++;
    g.setLineDash([3, 3]); trace(first, i, '#b06014', 3); g.setLineDash([]);
  }

  let sinceArrow = 0;
  for (let i = 1; i < points.length; i++) {
    const p = points[i], prev = points[i - 1];
    const dx = x(p) - x(prev), dy = y(p) - y(prev);
    sinceArrow += Math.hypot(dx, dy);
    if (sinceArrow < 56 || reverse(p) || (!dx && !dy)) continue;
    sinceArrow = 0;
    g.save(); g.translate(x(p), y(p)); g.rotate(Math.atan2(dy, dx));
    g.fillStyle = '#24604e'; g.beginPath();
    g.moveTo(4.5,0); g.lineTo(-3.5,-3.5); g.lineTo(-3.5,3.5); g.fill(); g.restore();
  }

  const placed = [], padding = 13;
  view.badges=placed;
  function badge(cx, cy, number, selected, size) {
    g.fillStyle = selected ? '#007860' : '#fff';
    g.strokeStyle = selected ? '#004e3f' : '#5e776d';
    g.beginPath(); g.arc(cx, cy, size, 0, 2 * Math.PI); g.fill();
    g.lineWidth = 1.2; g.stroke();
    g.fillStyle = selected ? '#fff' : '#244b3c';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 10px system-ui,sans-serif';
    g.fillText(String(number), cx, cy + .3);
  }
  sections.forEach((section, i) => {
    const anchor = points[Math.round((section.from + section.to) / 2)];
    const ax = x(anchor), ay = y(anchor);
    let best, bestScore = Infinity;
    // Several stages share a junction. Keep their numbers apart and attach a leader.
    for (const distance of [0, 14, 23, 31, 42]) {
      for (let n = 0; n < 8; n++) {
        const a = n * Math.PI / 4;
        const px = Math.max(padding, Math.min(width - padding, ax + distance * Math.cos(a)));
        const py = Math.max(padding, Math.min(plotHeight - padding, ay + distance * Math.sin(a)));
        const penalty = placed.reduce((sum, [bx, by]) =>
          sum + Math.max(0, (selectedNumber?24:20) - Math.hypot(px - bx, py - by)) * 20, distance);
        if (penalty < bestScore) { bestScore = penalty; best = [px, py]; }
      }
    }
    const [px, py] = best;
    if (Math.hypot(px - ax, py - ay) > 9) {
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(px, py);
      g.lineWidth = 1; g.strokeStyle = '#67877a'; g.stroke();
    }
    placed.push(best); badge(px, py, i + 1, active === section, selectedNumber?10:8);
    if(selectedNumber)return;
    const colWidth = width / columns, col = i % columns;
    const row = Math.floor(i / columns), lx = col * colWidth + 10, ly = legendTop + row * 22 + 8;
    badge(lx, ly, i + 1, active === section, 7.5);
    g.font = (active === section ? 'bold ' : '') + '12px system-ui,sans-serif';
    g.fillStyle = '#253f36'; g.textAlign = 'left';
    g.fillText(section.title, lx + 13, ly, colWidth - 27);
  });

  if(selectedNumber)return;
  const here = points[progress];
  g.save(); g.translate(x(here), y(here)); g.rotate(here.a || 0);
  g.fillStyle = '#006a56'; g.strokeStyle = 'white'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(8,0); g.lineTo(-5,-5.5); g.lineTo(-3.5,0); g.lineTo(-5,5.5);
  g.closePath(); g.stroke(); g.fill(); g.restore();
}
