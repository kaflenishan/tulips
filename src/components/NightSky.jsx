import { useEffect, useRef } from 'react';
import { createNightSkyRenderer } from '../lib/nightSky.js';

// Full-screen animated night sky drawn behind the tulips.
export default function NightSky() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const sky = createNightSkyRenderer(canvas);
    let raf = 0;

    const onResize = () => sky.resize();
    const onFireworks = () => sky.launchFireworks();
    const loop = (now) => {
      sky.render(now);
      raf = requestAnimationFrame(loop);
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('tulips:fireworks', onFireworks);
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('tulips:fireworks', onFireworks);
      sky.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} className="layer sky" aria-hidden="true" />;
}
