"use client";

import React, { useEffect, useRef } from "react";
import { useWinterPreferences } from "@/components/providers/app-providers";

interface Flake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  speedX: number;
  opacity: number;
  driftPhase: number;
}

export function SnowfallCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { snowfallEnabled, theme } = useWinterPreferences();

  useEffect(() => {
    if (!snowfallEnabled) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const flakeCount = width < 640 ? 28 : 48;
    const flakes: Flake[] = Array.from({ length: flakeCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 1.2 + Math.random() * 2.6,
      speedY: 0.35 + Math.random() * 0.85,
      speedX: -0.25 + Math.random() * 0.5,
      opacity: 0.28 + Math.random() * 0.45,
      driftPhase: Math.random() * Math.PI * 2,
    }));

    let tick = 0;

    const render = () => {
      if (document.visibilityState === "hidden") {
        animationId = window.requestAnimationFrame(render);
        return;
      }

      tick += 0.012;
      ctx.clearRect(0, 0, width, height);

      for (const flake of flakes) {
        flake.y += flake.speedY;
        flake.x += flake.speedX + Math.sin(tick + flake.driftPhase) * 0.25;

        if (flake.y > height + 8) {
          flake.y = -8;
          flake.x = Math.random() * width;
        }
        if (flake.x > width + 8) flake.x = -8;
        if (flake.x < -8) flake.x = width + 8;

        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
        ctx.fillStyle =
          theme === "dark"
            ? `rgba(224, 242, 254, ${flake.opacity})`
            : `rgba(14, 116, 144, ${flake.opacity * 0.42})`;
        ctx.fill();
      }

      animationId = window.requestAnimationFrame(render);
    };

    const handleMotionChange = () => {
      if (motionQuery.matches) {
        window.cancelAnimationFrame(animationId);
        ctx.clearRect(0, 0, width, height);
      }
    };

    window.addEventListener("resize", resize);
    motionQuery.addEventListener("change", handleMotionChange);
    animationId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(animationId);
      window.removeEventListener("resize", resize);
      motionQuery.removeEventListener("change", handleMotionChange);
    };
  }, [snowfallEnabled, theme]);

  if (!snowfallEnabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30"
    />
  );
}
