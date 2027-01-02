import React, { useEffect, useRef, useState } from "react";
import modelUrl from "../sheru.glb?url";
import "./effects.css";

// Floating logo that tilts with a finger or mouse. Vertical swipes still scroll.
function FlatIdol({ src, alt }) {
  const card = useRef(null);
  const tilt = (x, y) => {
    card.current.style.setProperty("--ry", `${x * 40}deg`);
    card.current.style.setProperty("--rx", `${y * -25}deg`);
  };
  const move = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    tilt((e.clientX - box.left) / box.width - 0.5, (e.clientY - box.top) / box.height - 0.5);
  };
  const reset = () => tilt(0, 0);

  return (
    <div className="idol" onPointerMove={move} onPointerLeave={reset} onPointerUp={reset} onPointerCancel={reset}>
      <div className="idol-float">
        <img ref={card} className="hero-image idol-image" src={src} alt={alt} draggable="false" />
      </div>
      <div className="idol-shadow" />
    </div>
  );
}

// A pizza that builds itself slice by slice while the password is typed.
export function PizzaMeter({ length }) {
  const slices = Math.min(length, 8);
  return (
    <div className={`pizza-meter ${slices === 8 ? "ready" : ""}`} aria-hidden="true">
      <div className="pizza-disc">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} className={i < slices ? "slice on" : "slice"} style={{ "--turn": `${i * 45}deg` }} />
        ))}
      </div>
    </div>
  );
}

const VIEWER = "https://cdn.jsdelivr.net/npm/@google/model-viewer@4.0.0/dist/model-viewer.min.js";

// Drag to rotate the 3D Sheru bhai. The flat logo shows until it can load, or if it fails.
function useViewer() {
  const [ready, setReady] = useState(Boolean(window.customElements?.get("model-viewer")));

  useEffect(() => {
    if (ready || !window.customElements) return;
    if (!document.querySelector(`script[src="${VIEWER}"]`)) {
      const script = document.createElement("script");
      script.type = "module";
      script.src = VIEWER;
      document.head.appendChild(script);
    }
    window.customElements.whenDefined("model-viewer").then(() => setReady(true));
  }, [ready]);

  return ready;
}

export function FloatingIdol({ src, alt }) {
  const ready = useViewer();

  if (!ready) return <FlatIdol src={src} alt={alt} />;

  return (
    <div className="idol">
      <div className="idol-float">
        <model-viewer class="idol-model" src={modelUrl} poster={src} alt={alt}
          camera-orbit="90deg 80deg auto" camera-controls="" auto-rotate="" disable-zoom="" disable-pan=""
          touch-action="pan-y" interaction-prompt="none" shadow-intensity="1" />
      </div>
    </div>
  );
}

// Movable Sheru that stays on screen. Drag to place him, tap to make him jump and talk.
export function SheruBuddy({ sound, volume = 0.65, image }) {
  const ready = useViewer();
  const [pos, setPos] = useState(() => {
    try { return JSON.parse(localStorage.getItem("sheru-pos")); } catch { return null; }
  });
  const [hidden, setHidden] = useState(false);
  const [jump, setJump] = useState(false);
  const drag = useRef(null);
  const [big, setBig] = useState(false);
  const audio = useRef(null);

  const clamp = (x, y) => ({
    x: Math.max(0, Math.min(window.innerWidth - 90, x)),
    y: Math.max(0, Math.min(window.innerHeight - 150, y))
  });

  const down = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    drag.current = { dx: e.clientX - box.left, dy: e.clientY - box.top, x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) d.moved = true;
    if (d.moved) setPos(clamp(e.clientX - d.dx, e.clientY - d.dy));
  };
  const up = () => {
    if (drag.current?.moved) {
      try { localStorage.setItem("sheru-pos", JSON.stringify(pos)); } catch { /* not saved */ }
    }
  };
  // Audio plays from the click event, which phone browsers allow.
  const tap = (e) => {
    if (drag.current?.moved && e.detail !== 0) return;
    setJump(true);
    if (!sound) return;
    audio.current?.pause();
    audio.current = new Audio(sound);
    audio.current.volume = Math.max(0, Math.min(1, Number(volume)));
    audio.current.play().catch(() => {});
  };

  if (hidden) {
    return <button type="button" className="buddy-show" data-audio="none" onClick={() => setHidden(false)} aria-label="Show Sheru bhai">🦁</button>;
  }

  const shown = pos && clamp(pos.x, pos.y);
  return (
    <div className="buddy" style={shown ? { left: shown.x, top: shown.y } : undefined}>
      <button type="button" className="buddy-close" data-audio="none" onClick={() => setHidden(true)} aria-label="Hide Sheru bhai">✕</button>
      <button type="button" className="buddy-turn" data-audio="none" onClick={() => setBig(true)} aria-label="Rotate Sheru bhai">🔄</button>
      {big && ready && (
        <div className="buddy-full" role="dialog" aria-label="Sheru bhai 3D">
          <model-viewer src={modelUrl} camera-orbit="90deg 80deg auto" camera-controls="" touch-action="none" shadow-intensity="1" />
          <button type="button" data-audio="none" onClick={() => setBig(false)}>Close</button>
          <p>Drag to turn · Pinch to zoom</p>
        </div>
      )}
      <button type="button" className="buddy-body" data-audio="none" aria-label="Sheru bhai" onPointerDown={down} onPointerMove={move} onPointerUp={up} onClick={tap}>
        <span className={jump ? "buddy-move jump" : "buddy-move"} onAnimationEnd={() => setJump(false)}>
          {ready
            ? <model-viewer src={modelUrl} poster={image} camera-orbit="90deg 85deg auto" interaction-prompt="none" shadow-intensity="1" />
            : "🦁"}
        </span>
      </button>
    </div>
  );
}
