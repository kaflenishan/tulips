// Canvas 2D deep-space sky: near-black void, a dense star field with a faint
// galactic band, dim nebula wisps and the occasional shooting star.
export function createNightSkyRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let time = 0;
  let last = performance.now();

  const stars = [];
  const bandStars = [];
  const blobs = [];
  const rockets = [];
  const sparks = [];
  let shootingStar = null;
  let nextShootingStar = 4 + Math.random() * 6;

  function launchFireworks() {
    const hues = [338, 42, 285, 16, 198, 320, 48];
    const delays = [0, 0.26, 0.52, 0.85, 1.20, 1.58, 1.98];
    for (let i = 0; i < delays.length; i++) {
      const startX = width * (0.18 + Math.random() * 0.64);
      const targetY = height * (0.12 + Math.random() * 0.34);
      const travelY = height * 0.92 - targetY;
      rockets.push({
        delay: delays[i],
        x: startX,
        y: height * 0.92,
        vx: (Math.random() - 0.5) * 90,
        vy: -(travelY / (0.55 + Math.random() * 0.25)),
        targetY,
        hue: hues[i % hues.length],
        trail: [],
      });
    }
  }

  const glowSprite = (() => {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const c = sprite.getContext('2d');
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    return sprite;
  })();

  function makeStar(x, y) {
    const roll = Math.random();
    return {
      x,
      y,
      r: 0.2 + Math.random() * Math.random() * 1.7,
      phase: Math.random() * Math.PI * 2,
      speed: 0.25 + Math.random() * 1.6,
      hue: roll < 0.08 ? 25 : roll < 0.18 ? 205 : roll < 0.28 ? 272 : 220,
      sat: roll < 0.28 ? 70 : 8,
      alpha: 0.3 + Math.random() * 0.65,
    };
  }

  function seed() {
    stars.length = bandStars.length = blobs.length = 0;

    const count = Math.max(260, Math.min(900, Math.round((width * height) / 3600)));
    for (let i = 0; i < count; i++) stars.push(makeStar(Math.random() * width, Math.random() * height));

    const bandCount = Math.round(count * 0.45);
    const angle = -0.45;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    for (let i = 0; i < bandCount; i++) {
      const along = (Math.random() - 0.5) * Math.hypot(width, height) * 1.2;
      const spread = (Math.random() + Math.random() + Math.random() - 1.5) * height * 0.16;
      bandStars.push(
        makeStar(width / 2 + along * ca - spread * sa, height * 0.55 + along * sa + spread * ca),
      );
    }

    for (let i = 0; i < 4; i++) {
      blobs.push({
        hue: 236 + i * 18,
        phase: Math.random() * Math.PI * 2,
        speed: 0.04 + Math.random() * 0.06,
        radius: 0.4 + Math.random() * 0.3,
        ax: 0.2 + Math.random() * 0.22,
        ay: 0.12 + Math.random() * 0.18,
      });
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    seed();
  }

  function drawBase() {
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0.0, '#000004');
    g.addColorStop(0.45, '#010006');
    g.addColorStop(0.8, '#04010c');
    g.addColorStop(1.0, '#080214');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }

  function drawNebula() {
    const span = Math.max(width, height) * 1.15;
    for (const blob of blobs) {
      const x = width * (0.5 + Math.sin(time * blob.speed + blob.phase) * blob.ax);
      const y = height * (0.5 + Math.cos(time * blob.speed * 1.2 + blob.phase) * blob.ay);
      const g = ctx.createRadialGradient(x, y, 0, x, y, span * blob.radius);
      g.addColorStop(0, `hsla(${blob.hue},80%,60%,0.05)`);
      g.addColorStop(0.5, `hsla(${blob.hue + 22},80%,50%,0.022)`);
      g.addColorStop(1, 'hsla(0,0%,0%,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    }

    const pulse = 0.85 + 0.15 * Math.sin(time * 0.6);
    const glow = ctx.createRadialGradient(
      width * 0.5,
      height * 0.46,
      0,
      width * 0.5,
      height * 0.46,
      Math.min(width, height) * 0.6,
    );
    glow.addColorStop(0, `rgba(120,70,190,${0.07 * pulse})`);
    glow.addColorStop(0.45, `rgba(80,40,150,${0.03 * pulse})`);
    glow.addColorStop(1, 'rgba(40,20,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }

  function drawStar(star) {
    const twinkle = 0.55 + 0.45 * Math.sin(time * star.speed + star.phase);
    const alpha = star.alpha * twinkle;
    ctx.fillStyle = `hsla(${star.hue},${star.sat}%,92%,${alpha})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();

    if (star.r > 1.3) {
      const flare = star.r * (2.8 + twinkle * 1.4);
      ctx.strokeStyle = `hsla(${star.hue},${star.sat}%,95%,${alpha * 0.45})`;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(star.x - flare, star.y);
      ctx.lineTo(star.x + flare, star.y);
      ctx.moveTo(star.x, star.y - flare);
      ctx.lineTo(star.x, star.y + flare);
      ctx.stroke();
    }
  }

  function drawShootingStars(dt) {
    if (reduceMotion) return;

    if (!shootingStar) {
      nextShootingStar -= dt;
      if (nextShootingStar <= 0) {
        shootingStar = {
          x: width * (0.15 + Math.random() * 0.6),
          y: height * (0.05 + Math.random() * 0.3),
          len: 90 + Math.random() * 140,
          speed: 520 + Math.random() * 380,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.5,
        };
      }
      return;
    }

    const s = shootingStar;
    s.life += dt;
    const progress = s.life / s.maxLife;
    if (progress >= 1) {
      shootingStar = null;
      nextShootingStar = 5 + Math.random() * 9;
      return;
    }

    const dx = 0.86;
    const dy = 0.5;
    const headX = s.x + dx * s.speed * s.life;
    const headY = s.y + dy * s.speed * s.life;
    const tailX = headX - dx * s.len;
    const tailY = headY - dy * s.len;
    const alpha = Math.sin(progress * Math.PI) * 0.85;

    const g = ctx.createLinearGradient(tailX, tailY, headX, headY);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.75, `rgba(200,220,255,${alpha * 0.5})`);
    g.addColorStop(1, `rgba(255,255,255,${alpha})`);
    ctx.strokeStyle = g;
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(headX, headY);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.8;
    ctx.drawImage(glowSprite, headX - 9, headY - 9, 18, 18);
    ctx.globalAlpha = 1;
  }

  function drawFireworks(dt) {
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      if (r.delay > 0) {
        r.delay -= dt;
        continue;
      }
      r.trail.push({ x: r.x, y: r.y });
      if (r.trail.length > 10) r.trail.shift();

      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.vy += 120 * dt;

      for (let t = 0; t < r.trail.length; t++) {
        const pt = r.trail[t];
        const a = (t / r.trail.length) * 0.7;
        ctx.fillStyle = `hsla(${r.hue}, 95%, 78%, ${a})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.drawImage(glowSprite, r.x - 7, r.y - 7, 14, 14);

      if (r.y <= r.targetY || r.vy >= -30) {
        const count = 64 + Math.floor(Math.random() * 28);
        const baseHue = r.hue;
        for (let k = 0; k < count; k++) {
          const ang = (k / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
          const spd = 75 + Math.random() * 190;
          sparks.push({
            x: r.x,
            y: r.y,
            px: r.x,
            py: r.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            hue: (baseHue + (Math.random() - 0.5) * 32 + 360) % 360,
            life: 0,
            maxLife: 1.0 + Math.random() * 0.8,
            size: 1.1 + Math.random() * 1.4,
          });
        }
        rockets.splice(i, 1);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life += dt;
      const p = s.life / s.maxLife;
      if (p >= 1) {
        sparks.splice(i, 1);
        continue;
      }
      s.px = s.x;
      s.py = s.y;
      s.vx *= Math.pow(0.28, dt);
      s.vy = s.vy * Math.pow(0.28, dt) + 88 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;

      const twinkle = p > 0.55 ? 0.5 + 0.5 * Math.sin(s.life * 28) : 1;
      const alpha = (1 - p) * twinkle * 0.92;
      ctx.strokeStyle = `hsla(${s.hue}, 96%, 74%, ${alpha})`;
      ctx.lineWidth = s.size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.px, s.py);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();

      if (p < 0.35) {
        ctx.globalAlpha = alpha * 0.55;
        ctx.drawImage(glowSprite, s.x - 5, s.y - 5, 10, 10);
        ctx.globalAlpha = 1;
      }
    }
  }

  function render(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!reduceMotion) time += dt;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    drawBase();

    ctx.globalCompositeOperation = 'lighter';
    drawNebula();

    for (const star of stars) drawStar(star);
    for (const star of bandStars) drawStar(star);
    drawShootingStars(dt);
    drawFireworks(dt);

    ctx.globalCompositeOperation = 'source-over';
  }

  resize();

  return {
    resize,
    render,
    launchFireworks,
    dispose() {
      stars.length = bandStars.length = blobs.length = rockets.length = sparks.length = 0;
      shootingStar = null;
    },
  };
}
