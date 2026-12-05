import { useEffect, useRef, useState } from 'react';
import { createTulipRenderer } from '../lib/tulipRenderer.js';

// Full-screen WebGL canvas with the procedural tulip bouquet.
export default function TulipScene() {
  const canvasRef = useRef(null);
  const [notes, setNotes] = useState([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let renderer;
    try {
      renderer = createTulipRenderer(canvas);
    } catch (error) {
      console.error(error);
      return undefined;
    }

    let raf = 0;
    let time = 0;
    let last = performance.now();
    let paused = false;
    let dragging = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let moved = 0;

    const spawnNote = (x, y) => {
      const rare = Math.random() < 0.01; // 1 in 100 hidden chance for "Love!"
      if (rare) {
        window.dispatchEvent(new CustomEvent('tulips:fireworks'));
      }
      const id = `${Date.now()}-${Math.random()}`;
      setNotes((prev) => [
        ...prev,
        { id, x, y, text: rare ? 'Love!' : 'Love it!', rare },
      ]);
      setTimeout(() => {
        setNotes((prev) => prev.filter((n) => n.id !== id));
      }, 1700);
    };

    const onResize = () => renderer.resize();
    const onPointerDown = (event) => {
      dragging = true;
      downX = lastX = event.clientX;
      downY = event.clientY;
      moved = 0;
      canvas.style.cursor = 'grabbing';
    };
    const onPointerMove = (event) => {
      if (!dragging) return;
      const dx = event.clientX - lastX;
      lastX = event.clientX;
      moved = Math.max(moved, Math.hypot(event.clientX - downX, event.clientY - downY));
      renderer.addYaw((dx / Math.max(320, window.innerWidth)) * Math.PI * 2.4);
    };
    const onPointerUp = (event) => {
      if (dragging && moved < 6) {
        if (renderer.hitTestWhiteTulip(event.clientX, event.clientY)) {
          spawnNote(event.clientX, event.clientY);
        }
      }
      dragging = false;
      canvas.style.cursor = 'grab';
    };
    const onKeyDown = (event) => {
      if (event.code === 'Space') {
        paused = !paused;
        event.preventDefault();
      }
    };

    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!paused) time += dt;
      renderer.render(time);
      raf = requestAnimationFrame(loop);
    };

    canvas.style.cursor = 'grab';
    window.addEventListener('resize', onResize);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      renderer.dispose();
    };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} className="layer tulips" aria-label="Animated point-line tulips" />
      <div className="floating-notes" aria-live="polite">
        {notes.map((n) => (
          <span
            key={n.id}
            className={`floating-note${n.rare ? ' rare' : ''}`}
            style={{ left: `${n.x}px`, top: `${n.y}px` }}
          >
            {n.text}
          </span>
        ))}
      </div>
    </>
  );
}
