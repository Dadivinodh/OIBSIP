import React, { useEffect, useRef, useState } from "react";
import "./air.css";

const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Control the page with a hand in front of the camera. Video never leaves the device.
export default function AirControl() {
  const [on, setOn] = useState(false);
  const [status, setStatus] = useState("");
  const video = useRef(null);
  const dot = useRef(null);

  useEffect(() => {
    if (!on) return;
    let stopped = false, frame, stream, hands;
    let x = window.innerWidth / 2, y = window.innerHeight / 2, pinched = true, lastY = null;

    const scroll = (amount) => {
      let el = document.elementFromPoint(x, y);
      while (el && el !== document.body) {
        if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el.scrollBy(0, amount);
        el = el.parentElement;
      }
      window.scrollBy({ top: amount, behavior: "instant" });
    };

    const track = () => {
      if (stopped) return;
      const points = hands.detectForVideo(video.current, performance.now()).landmarks[0];
      if (points) {
        // Use the middle of the camera picture so screen edges are easy to reach.
        const reach = (v) => Math.max(0, Math.min(1, (v - 0.15) / 0.7));
        x += (reach(1 - points[8].x) * (window.innerWidth - 1) - x) * 0.35;
        y += (reach(points[8].y) * (window.innerHeight - 1) - y) * 0.35;
        dot.current.style.transform = `translate(${x}px, ${y}px)`;

        const size = dist(points[0], points[9]);
        const up = (tip, joint) => dist(points[tip], points[0]) > dist(points[joint], points[0]) * 1.15;
        const scrolling = up(8, 6) && up(12, 10) && !up(16, 14);
        const pinch = dist(points[4], points[8]) < size * (pinched ? 0.45 : 0.28);

        if (scrolling && lastY !== null) scroll((lastY - points[8].y) * window.innerHeight * 2.5);
        lastY = scrolling ? points[8].y : null;

        if (pinch && !pinched && !scrolling) {
          const target = document.elementFromPoint(x, y)?.closest("button, a, input, textarea, label");
          if (target) target.matches("input:not([type=radio]):not([type=checkbox]), textarea") ? target.focus() : target.click();
        }
        pinched = pinch;
        dot.current.classList.toggle("pinch", pinch);
      } else {
        lastY = null;
        pinched = true;
      }
      frame = requestAnimationFrame(track);
    };

    (async () => {
      try {
        setStatus("Starting camera...");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 480 } });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        video.current.srcObject = stream;
        await video.current.play();
        setStatus("Loading hand tracking...");
        const { FilesetResolver, HandLandmarker } = await import(/* @vite-ignore */ `${CDN}/vision_bundle.mjs`);
        const files = await FilesetResolver.forVisionTasks(`${CDN}/wasm`);
        hands = await HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL }, runningMode: "VIDEO", numHands: 1 });
        if (stopped) return hands.close();
        setStatus("Point to move · Pinch to click · Two fingers to scroll");
        track();
      } catch (error) {
        console.error("Air control failed:", error);
        setStatus("Could not start. Allow camera access and try again.");
      }
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      hands?.close();
    };
  }, [on]);

  return (
    <>
      <button type="button" className="air-toggle" data-audio="none" onClick={() => setOn(!on)}>
        {on ? "✋ Stop" : "✋ Air control"}
      </button>
      {on && (
        <>
          <div className="air-panel">
            <video ref={video} muted playsInline />
            <p role="status">{status}</p>
          </div>
          <div ref={dot} className="air-dot" />
        </>
      )}
    </>
  );
}
