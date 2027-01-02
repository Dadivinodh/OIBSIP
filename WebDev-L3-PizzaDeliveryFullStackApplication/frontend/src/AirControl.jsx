import React, { useEffect, useRef, useState } from "react";
import "./air.css";

const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const MODELS = "https://storage.googleapis.com/mediapipe-models";
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const limit = (v, max) => Math.max(0, Math.min(max, v));
const CLICKABLE = "button, a, input, textarea, label";

// Snap to a nearby control, so pointing does not need to be exact.
function targetAt(x, y) {
  for (const r of [0, 18, 34]) {
    for (const [dx, dy] of [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const el = document.elementFromPoint(x + dx * r, y + dy * r)?.closest(CLICKABLE);
      if (el && !el.disabled) return el;
    }
  }
  return null;
}

function press(el) {
  if (!el) return;
  if (el.matches("input:not([type=radio]):not([type=checkbox]), textarea")) el.focus();
  else el.click();
}

function scrollPage(amount, x = window.innerWidth / 2, y = window.innerHeight / 2) {
  let el = document.elementFromPoint(x, y);
  const modal = document.querySelector(".modal-backdrop .modal");
  if (modal) el = modal;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el.scrollBy(0, amount);
    el = el.parentElement;
  }
  window.scrollBy({ top: amount, behavior: "instant" });
}

// Hand or face tracking with the front camera. Video never leaves the device.
function Tracker({ mode }) {
  const [status, setStatus] = useState("Starting camera...");
  const video = useRef(null);
  const dot = useRef(null);

  useEffect(() => {
    let stopped = false, frame, stream, model, hover = null, since = 0, done = false;
    let x = window.innerWidth / 2, y = window.innerHeight / 2;
    let pinched = true, lastY = null, center = null, closedAt = 0;

    const highlight = (el) => {
      if (el === hover) return;
      hover?.classList.remove("air-hover");
      el?.classList.add("air-hover");
      hover = el;
      since = performance.now();
      done = false;
    };

    // Small movements are smoothed strongly (less shake); big ones follow quickly.
    const moveTo = (tx, ty) => {
      const d = Math.hypot(tx - x, ty - y);
      if (d < 4) return;
      const k = Math.min(0.6, 0.08 + d / 500);
      x += (limit(tx, window.innerWidth - 1) - x) * k;
      y += (limit(ty, window.innerHeight - 1) - y) * k;
      dot.current.style.transform = `translate(${x}px, ${y}px)`;
    };

    const hand = (result) => {
      const p = result.landmarks[0];
      if (!p) { highlight(null); lastY = null; pinched = true; return; }
      const size = dist(p[0], p[9]);
      const up = (tip, joint) => dist(p[tip], p[0]) > dist(p[joint], p[0]) * 1.15;
      const two = up(8, 6) && up(12, 10) && !up(16, 14) && !up(20, 18);
      const ratio = dist(p[4], p[8]) / size;
      const pinch = ratio < (pinched ? 0.55 : 0.35);

      if (two) {
        highlight(null);
        if (lastY !== null) scrollPage((lastY - p[9].y) * window.innerHeight * 3, x, y);
        lastY = p[9].y;
      } else {
        lastY = null;
        // The knuckle stays still during a pinch; the cursor also freezes as fingers close.
        if (ratio > 0.6) moveTo(((1 - p[5].x - 0.25) / 0.5) * window.innerWidth, ((p[5].y - 0.25) / 0.5) * window.innerHeight);
        highlight(targetAt(x, y));
        if (pinch && !pinched) press(hover);
      }
      pinched = pinch;
      dot.current.classList.toggle("pinch", pinch);
    };

    const face = (result) => {
      const p = result.faceLandmarks[0];
      if (!p) { highlight(null); return; }
      const shape = (name) => result.faceBlendshapes[0].categories.find((c) => c.categoryName === name)?.score || 0;
      const closed = shape("eyeBlinkLeft") > 0.5 && shape("eyeBlinkRight") > 0.5;
      const now = performance.now();

      if (closed) {
        closedAt = closedAt || now;
      } else {
        const held = closedAt ? now - closedAt : 0;
        closedAt = 0;
        if (held > 350 && held < 1500) press(hover);
        // Nose position between the cheeks shows where the head is turned.
        const nose = { x: (p[1].x - p[234].x) / (p[454].x - p[234].x), y: (p[1].y - p[10].y) / (p[152].y - p[10].y) };
        center = center || nose;
        moveTo(window.innerWidth * (0.5 - (nose.x - center.x) * 4), window.innerHeight * (0.5 + (nose.y - center.y) * 7));
        highlight(targetAt(x, y));
        // Holding near the top or bottom edge scrolls.
        if (y < window.innerHeight * 0.06) scrollPage(-8, x, y);
        if (y > window.innerHeight * 0.94) scrollPage(8, x, y);
        // Looking at one control for 2 seconds also clicks it.
        if (hover && !done && now - since > 2000) { done = true; press(hover); }
      }
    };

    const track = () => {
      if (stopped) return;
      const result = model.detectForVideo(video.current, performance.now());
      (mode === "hand" ? hand : face)(result);
      frame = requestAnimationFrame(track);
    };

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 640 } });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        video.current.srcObject = stream;
        await video.current.play();
        setStatus("Loading tracking...");
        const vision = await import(/* @vite-ignore */ `${CDN}/vision_bundle.mjs`);
        const files = await vision.FilesetResolver.forVisionTasks(`${CDN}/wasm`);
        const name = mode === "hand" ? "hand_landmarker" : "face_landmarker";
        const Task = mode === "hand" ? vision.HandLandmarker : vision.FaceLandmarker;
        model = await Task.createFromOptions(files, {
          baseOptions: { modelAssetPath: `${MODELS}/${name}/${name}/float16/1/${name}.task` },
          runningMode: "VIDEO",
          ...(mode === "hand" ? { numHands: 1 } : { numFaces: 1, outputFaceBlendshapes: true })
        });
        if (stopped) return model.close();
        setStatus(mode === "hand" ? "Point · Pinch to click · Two fingers scroll" : "Move head · Close eyes briefly to click");
        track();
      } catch (error) {
        console.error("Camera control failed:", error);
        setStatus("Could not start. Allow camera access and try again.");
      }
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      model?.close();
      hover?.classList.remove("air-hover");
    };
  }, [mode]);

  return (
    <>
      <div className="air-panel">
        <video ref={video} muted playsInline />
        <p role="status">{status}</p>
      </div>
      <div ref={dot} className="air-dot" />
    </>
  );
}

const clean = (text) => text.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();

const NUMBERS = { five: "5", ten: "10", fifteen: "15", twenty: "20", "twenty five": "25", thirty: "30", fifty: "50" };

function speak(text) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}

const COUPON_WORD = /\b(coupon|coupons|cupon|kupon|koopan|promo)\b/;

// "enter coupon code 20" → types 20, presses Apply and reads the answer aloud.
function applyCoupon(words, reply) {
  let code = words
    .replace(/\b(please|enter|apply|type|use|put|add|as|is|a|an|the|my|in|coupon|coupons|cupon|kupon|koopan|promo|code|cod|court|number|percent)\b/g, " ")
    .replace(/\s+/g, " ").trim();
  code = (NUMBERS[code] || code.replace(/ /g, "")).toUpperCase();
  if (!code) return reply("Please say the code, for example, coupon code 20.");

  const fill = (triedCart) => {
    const input = document.getElementById("coupon-code");
    if (!input) {
      const cart = [...document.querySelectorAll("button")].find((b) => /cart \(/i.test(b.textContent));
      if (triedCart || !cart) return reply("Your cart is empty. Add a pizza first.");
      cart.click();
      return setTimeout(() => fill(true), 600);
    }
    // React only notices a typed value when it is set this way.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, code);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.scrollIntoView({ block: "center" });
    reply(`Applying coupon ${code}`);
    setTimeout(() => input.parentElement.querySelector("button")?.click(), 400);

    // Wait for the server (it can be slow to wake), then read its answer.
    let tries = 0;
    const timer = setInterval(() => {
      const answer = document.querySelector(".coupon-ok, .coupon-bad");
      if (answer) reply(answer.textContent.replace("₹", "rupees "));
      if (answer || ++tries > 60) clearInterval(timer);
    }, 500);
  };
  fill(false);
}

function runCommand(said) {
  const words = clean(said);
  const scope = [...document.querySelectorAll(".modal-backdrop")].pop() || document;
  const buttons = [...scope.querySelectorAll("button, a")].filter((b) => !b.closest(".air-menu, .air-toggle"));
  const find = (text) => buttons.find((b) => clean(b.textContent).includes(text));
  const click = (el) => { el?.click(); return Boolean(el); };

  if (words.includes("scroll down")) { scrollPage(window.innerHeight * 0.6); return true; }
  if (words.includes("scroll up")) { scrollPage(-window.innerHeight * 0.6); return true; }
  if (/\b(close|back)\b/.test(words)) return click(scope.querySelector(".modal-back-button"));
  if (words.includes("cart")) return click(find("cart"));
  if (words.includes("login")) return click(find("login"));
  if (words.includes("menu")) { document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" }); return true; }
  if (words.startsWith("add ")) {
    const name = words.slice(4);
    const title = [...scope.querySelectorAll("h3")].find((h) => clean(h.textContent).includes(name));
    let card = title?.parentElement;
    while (card && !card.querySelector("button")) card = card.parentElement;
    return click(card?.querySelector("button"));
  }
  const label = words.replace(/^(click|open|press) /, "");
  return label.length > 1 && click(find(label));
}

function Voice({ onStop }) {
  const [status, setStatus] = useState('Say "menu", "add Margherita", "open cart"');

  useEffect(() => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { setStatus("Voice control is not supported in this browser. Try Chrome."); return; }
    const listener = new Recognition();
    let active = true;
    listener.lang = "en-IN";
    listener.continuous = true;
    listener.interimResults = true;
    listener.onstart = () => setStatus((old) => (/^(✓|Not found)/.test(old) ? old : "Listening... speak now"));
    listener.onresult = (e) => {
      const result = e.results[e.results.length - 1];
      // Do not listen to the website's own voice.
      if (window.speechSynthesis?.speaking) return;
      const said = result[0].transcript;
      // Show the words while the person is still speaking; act when the sentence ends.
      if (!result.isFinal) return setStatus(`Hearing: ${said}`);
      if (clean(said).includes("stop listening")) return onStop();
      const words = clean(said);
      const reply = (text) => { setStatus(`✓ ${text}`); speak(text); };
      const couponOpen = document.getElementById("coupon-code");
      // With the cart open, saying just a number also works.
      if (COUPON_WORD.test(words) || /\bcode\b/.test(words) || (couponOpen && (NUMBERS[words] || /^\d+$/.test(words)))) {
        return applyCoupon(words, reply);
      }
      if (runCommand(said)) reply(`Done: ${said}`);
      else reply(`Sorry, I could not find ${said}`);
    };
    listener.onerror = (e) => {
      if (["not-allowed", "service-not-allowed", "audio-capture"].includes(e.error)) {
        active = false;
        setStatus("Please allow microphone access.");
      }
    };
    listener.onend = () => { if (active) setTimeout(() => active && listener.start(), 300); };
    listener.start();
    return () => { active = false; listener.abort(); };
  }, []);

  return <div className="air-voice" role="status">🎤 {status}</div>;
}

export default function AirControl() {
  const [open, setOpen] = useState(false);
  const [camera, setCamera] = useState(null);
  const [voice, setVoice] = useState(false);
  const option = (label, active, onClick) => (
    <button type="button" data-audio="none" aria-pressed={active} className={active ? "on" : ""} onClick={() => { onClick(); setOpen(false); }}>{label}</button>
  );

  return (
    <>
      <button type="button" className="air-toggle" data-audio="none" aria-expanded={open} onClick={() => setOpen(!open)}>🎛 Controls</button>
      {open && (
        <div className="air-menu">
          {option("✋ Hand", camera === "hand", () => setCamera(camera === "hand" ? null : "hand"))}
          {option("👁 Eye / head", camera === "face", () => setCamera(camera === "face" ? null : "face"))}
          {option("🎤 Voice", voice, () => setVoice(!voice))}
        </div>
      )}
      {camera && <Tracker key={camera} mode={camera} />}
      {voice && <Voice onStop={() => setVoice(false)} />}
    </>
  );
}
