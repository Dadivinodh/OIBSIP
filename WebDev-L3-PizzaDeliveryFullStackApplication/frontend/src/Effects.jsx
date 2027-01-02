import React, { useRef } from "react";
import { useRef } from "react";
import "./effects.css";

// Floating logo that tilts with a finger or mouse. Vertical swipes still scroll.
export function FloatingIdol({ src, alt }) {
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
