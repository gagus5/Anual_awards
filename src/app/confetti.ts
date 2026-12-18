export function confetti() {
  const cv = document.getElementById('fx') as HTMLCanvasElement | null;
  if (!cv || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const x = cv.getContext('2d')!; cv.width = innerWidth; cv.height = innerHeight;
  const cols = ['#e0b85c', '#f4efe2', '#a8842f', '#8a6cff'];
  const ps = Array.from({ length: 160 }, () => ({ x: innerWidth / 2, y: innerHeight * .6, vx: (Math.random() - .5) * 16, vy: -Math.random() * 18 - 4, s: 4 + Math.random() * 6, c: cols[Math.random() * 4 | 0], r: Math.random() * 6 }));
  let t = 0;
  const f = () => {
    x.clearRect(0, 0, cv.width, cv.height);
    for (const p of ps) { p.x += p.vx; p.y += p.vy; p.vy += .45; p.r += .2; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); x.restore(); }
    if (++t < 160) requestAnimationFrame(f); else x.clearRect(0, 0, cv.width, cv.height);
  };
  f();
}
