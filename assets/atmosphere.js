(() => {
  "use strict";

  const canvas = document.querySelector("#atmosphere");
  const context = canvas.getContext("2d");
  if (!context) return;

  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const precisePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const light = document.createElement("canvas");
  light.width = light.height = 192;
  const lightContext = light.getContext("2d");
  if (lightContext) {
    const gradient = lightContext.createRadialGradient(96, 96, 0, 96, 96, 96);
    gradient.addColorStop(0, "rgba(22, 160, 102, 0.53)");
    gradient.addColorStop(.55, "rgba(22, 160, 102, 0.21)");
    gradient.addColorStop(1, "rgba(22, 160, 102, 0)");
    lightContext.fillStyle = gradient;
    lightContext.fillRect(0, 0, 192, 192);
  }

  // Limit the brightest source color to #64a080 so overlapping shapes stay
  // within the contrast budget after the canvas is composited over the page.
  const dots = ["rgba(42, 112, 82, .62)", "rgba(73, 144, 108, .82)", "rgba(100, 160, 128, .96)"];
  const lines = ["rgba(61, 118, 91, .26)", "rgba(76, 137, 105, .42)", "rgba(91, 153, 120, .53)"];
  const pointer = { x: 0, y: 0, glow: 0, targetX: 0, targetY: 0, targetGlow: 0 };
  let width = 0;
  let height = 0;
  let particles = [];
  let frame = 0;
  let elapsed = 0;
  let previousTime = 0;

  function resetGeometry() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const resolution = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(2200000 / Math.max(1, width * height)));
    canvas.width = Math.round(width * resolution);
    canvas.height = Math.round(height * resolution);
    context.setTransform(resolution, 0, 0, resolution, 0, 0);
    const count = Math.min(84, Math.max(26, Math.round(width * height / 16700)));
    particles = Array.from({ length: count }, (_, index) => {
      const depth = index % 3;
      return {
        baseX: Math.random() * width,
        baseY: Math.random() * height,
        x: 0,
        y: 0,
        phase: Math.random() * Math.PI * 2,
        speed: .14 + Math.random() * .12,
        depth,
      };
    });
    if (!pointer.targetGlow) {
      pointer.x = pointer.targetX = width * .33;
      pointer.y = pointer.targetY = height * .34;
    }
  }

  function animate(timestamp) {
    const delta = previousTime ? Math.min(.04, (timestamp - previousTime) / 1000) : .016;
    previousTime = timestamp;
    elapsed += delta;
    const ease = 1 - Math.exp(-delta * 5);
    pointer.x += (pointer.targetX - pointer.x) * ease;
    pointer.y += (pointer.targetY - pointer.y) * ease;
    pointer.glow += (pointer.targetGlow - pointer.glow) * ease;
    context.clearRect(0, 0, width, height);

    if (lightContext && pointer.glow > .003) {
      const radius = Math.min(520, Math.max(270, width * .33));
      context.globalAlpha = pointer.glow;
      context.drawImage(light, pointer.x - radius, pointer.y - radius, radius * 2, radius * 2);
      context.globalAlpha = 1;
    }

    for (const dot of particles) {
      const phase = elapsed * dot.speed + dot.phase;
      const scale = dot.depth + 1;
      const x = dot.baseX + Math.cos(phase) * 7 * scale;
      const y = dot.baseY + Math.sin(phase * .8) * 5 * scale;
      const dx = pointer.x - x;
      const dy = pointer.y - y;
      const field = Math.max(0, 1 - (dx * dx + dy * dy) / 90000) * pointer.glow * .08;
      dot.x = x + dx * field;
      dot.y = y + dy * field;
    }

    const range = width <= 540 ? 96 : 150;
    const limit = range * range;
    const paths = [new Path2D(), new Path2D(), new Path2D()];
    for (let i = 0; i < particles.length; i += 1) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j += 1) {
        const b = particles[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const distance = dx * dx + dy * dy;
        if (distance >= limit) continue;
        const level = distance < limit * .24 ? 2 : distance < limit * .65 ? 1 : 0;
        paths[level].moveTo(a.x, a.y);
        paths[level].lineTo(b.x, b.y);
      }
    }
    context.lineWidth = .65;
    paths.forEach((path, index) => {
      context.strokeStyle = lines[index];
      context.stroke(path);
    });
    for (const dot of particles) {
      context.fillStyle = dots[dot.depth];
      context.beginPath();
      context.arc(dot.x, dot.y, .7 + dot.depth * .37, 0, Math.PI * 2);
      context.fill();
    }

    frame = requestAnimationFrame(animate);
  }

  function sync() {
    const active = root.dataset.motion === "on" && !reduced.matches && !document.hidden;
    if (active && !frame) {
      if (!width) resetGeometry();
      frame = requestAnimationFrame(animate);
    } else if (!active && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
      previousTime = 0;
      context.clearRect(0, 0, width, height);
      pointer.glow = pointer.targetGlow = 0;
    }
  }

  addEventListener("resize", () => {
    if (frame) resetGeometry();
    else width = 0;
  }, { passive: true });
  addEventListener("pointermove", (event) => {
    if (!frame || !precisePointer.matches || event.pointerType === "touch") return;
    pointer.targetX = event.clientX;
    pointer.targetY = event.clientY;
    pointer.targetGlow = 1;
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { pointer.targetGlow = 0; });
  document.addEventListener("visibilitychange", sync);
  document.addEventListener("portfolio-motionchange", sync);
  reduced.addEventListener("change", sync);
  sync();
})();
