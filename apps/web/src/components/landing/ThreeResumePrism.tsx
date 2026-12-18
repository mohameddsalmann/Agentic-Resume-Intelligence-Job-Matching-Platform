"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

/**
 * Interactive Three.js ATS Resume Scan Prism for the Hero Arch card.
 * Renders a floating translucent 3D resume slab with a sweeping steel-blue scan beam
 * and glowing extracted citation nodes. Automatically falls back to a crisp 60fps
 * SVG/CSS card on small viewports (<768px), reduced motion, or missing WebGL.
 */
export function ThreeResumePrism() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [useFallback, setUseFallback] = useState(true);

  useEffect(() => {
    const isDesktop = window.innerWidth >= 768;
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!isDesktop || prefersReduced) {
      return;
    }

    let canvasTest: HTMLCanvasElement | null = document.createElement("canvas");
    const hasWebGL = Boolean(
      canvasTest.getContext("webgl2") || canvasTest.getContext("webgl")
    );
    canvasTest = null;
    if (!hasWebGL) return;

    const frame = requestAnimationFrame(() => setUseFallback(false));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (useFallback) return;
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(container.clientWidth, 260);
    const height = Math.max(container.clientHeight, 340);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.05, 7.6);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    // Subtle architectural lighting
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.75);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.3);
    keyLight.position.set(4, 5, 6);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0x5ea8e0, 2.2, 16);
    rimLight.position.set(-2.5, -1.5, 3);
    scene.add(rimLight);

    const root = new THREE.Group();
    scene.add(root);

    // Back frosted slab (source PDF)
    const backSlabGeo = new THREE.BoxGeometry(2.35, 3.15, 0.06);
    const backSlabMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b608c,
      transparent: true,
      opacity: 0.28,
      roughness: 0.25,
      metalness: 0.1,
    });
    const backSlab = new THREE.Mesh(backSlabGeo, backSlabMat);
    backSlab.position.set(-0.22, -0.1, -0.35);
    backSlab.rotation.z = -0.06;
    root.add(backSlab);

    // Main A4 crisp white resume prism
    const sheetGeo = new THREE.BoxGeometry(2.3, 3.1, 0.08);
    const sheetMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f7fb,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.5,
      clearcoatRoughness: 0.2,
    });
    const sheet = new THREE.Mesh(sheetGeo, sheetMat);
    root.add(sheet);

    // Wireframe crisp edge around A4 sheet
    const edgeGeo = new THREE.EdgesGeometry(sheetGeo);
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.65 });
    sheet.add(new THREE.LineSegments(edgeGeo, edgeMat));

    // Raised header bar (steel blue brand mark color)
    const headerGeo = new THREE.BoxGeometry(1.45, 0.18, 0.04);
    const headerMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.35 });
    const headerBar = new THREE.Mesh(headerGeo, headerMat);
    headerBar.position.set(-0.25, 1.15, 0.06);
    sheet.add(headerBar);

    const subBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.04, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x466d9b })
    );
    subBar.position.set(0, 0.94, 0.055);
    sheet.add(subBar);

    // Single-column ATS text bars
    const rowY = [0.68, 0.5, 0.32, 0.05, -0.13, -0.31, -0.49, -0.78, -0.96, -1.14];
    const rowWidths = [1.82, 1.55, 1.72, 1.1, 1.78, 1.62, 1.4, 1.0, 1.75, 1.32];
    const barMatDark = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45 });
    const barMatLight = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5 });
    rowY.forEach((y, i) => {
      const isHeading = i === 3 || i === 7;
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(rowWidths[i], isHeading ? 0.09 : 0.055, 0.028),
        isHeading ? headerMat : i % 2 === 0 ? barMatDark : barMatLight
      );
      bar.position.set(-0.92 + rowWidths[i] / 2, y, 0.055);
      sheet.add(bar);
    });

    // Sweeping translucent cyan ATS scan beam
    const beamGeo = new THREE.PlaneGeometry(2.68, 0.24);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 0.8, 0.14);
    root.add(beam);

    const laserLine = new THREE.Mesh(
      new THREE.PlaneGeometry(2.74, 0.025),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.95, side: THREE.DoubleSide })
    );
    laserLine.position.set(0, 0, 0.01);
    beam.add(laserLine);

    // Floating verified evidence nodes harmonized to steel/ice/emerald (no rainbow neon)
    const nodeGeo = new THREE.SphereGeometry(0.055, 16, 16);
    const nodeColors = [0x93c5fd, 0xc6d9e1, 0x34d399, 0x7dd3fc, 0x60a5fa];
    const nodePositions: Array<[number, number, number]> = [
      [1.45, 0.95, 0.45],
      [-1.42, 0.48, 0.35],
      [1.38, -0.35, 0.55],
      [-1.36, -0.92, 0.4],
      [0.95, 1.48, 0.25],
    ];
    const nodes = nodePositions.map((p, idx) => {
      const m = new THREE.Mesh(
        nodeGeo,
        new THREE.MeshStandardMaterial({
          color: nodeColors[idx % nodeColors.length],
          emissive: nodeColors[idx % nodeColors.length],
          emissiveIntensity: 0.45,
          roughness: 0.2,
        })
      );
      m.position.set(p[0], p[1], p[2]);
      root.add(m);
      return { mesh: m, baseY: p[1], phase: idx * 1.15 };
    });

    let targetRotX = -0.08;
    let targetRotY = -0.26;
    const handleMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      targetRotY = -0.22 + nx * 0.52;
      targetRotX = -0.05 + ny * 0.32;
    };
    const handleLeave = () => {
      targetRotX = -0.08;
      targetRotY = -0.26;
    };
    container.addEventListener("pointermove", handleMove);
    container.addEventListener("pointerleave", handleLeave);

    let inView = true;
    const io = new IntersectionObserver(
      (entries) => {
        inView = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    const handleResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    let rafId = 0;
    const clock = new THREE.Clock();
    const tick = () => {
      rafId = requestAnimationFrame(tick);
      if (!inView) return;
      const t = clock.getElapsedTime();
      root.rotation.y += (targetRotY + Math.sin(t * 0.55) * 0.08 - root.rotation.y) * 0.06;
      root.rotation.x += (targetRotX + Math.cos(t * 0.45) * 0.04 - root.rotation.x) * 0.06;
      root.position.y = Math.sin(t * 0.9) * 0.07;

      // Scan beam sweeps smoothly top-to-bottom across the A4 resume
      beam.position.y = Math.sin(t * 1.15) * 1.25;
      for (const n of nodes) {
        n.mesh.position.y = n.baseY + Math.sin(t * 1.4 + n.phase) * 0.09;
      }
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      window.removeEventListener("resize", handleResize);
      container.removeEventListener("pointermove", handleMove);
      container.removeEventListener("pointerleave", handleLeave);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
          obj.geometry.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [useFallback]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[340px] flex items-center justify-center overflow-hidden bg-gradient-to-b from-[#0E1E44] via-[#0A1533] to-[#060C22]"
      aria-label="Interactive 3D ATS Resume Scanner visualization"
    >
      {/* Subtle architectural spotlight behind A4 sheet */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(148,197,236,0.20),transparent_62%)]"
        aria-hidden="true"
      />

      {useFallback && (
        <div className="relative w-44 h-60 rounded-md bg-white/95 shadow-2xl border border-slate-300/60 p-4 flex flex-col gap-2.5 overflow-hidden">
          <div className="h-3 w-2/3 rounded-sm bg-[#1E3A5F]" />
          <div className="h-1.5 w-full rounded-sm bg-[#466D9B]/70" />
          <div className="mt-2 space-y-2">
            <div className="h-1.5 w-11/12 rounded-sm bg-slate-300" />
            <div className="h-1.5 w-4/5 rounded-sm bg-slate-200" />
            <div className="h-1.5 w-full rounded-sm bg-slate-300" />
          </div>
          <div className="mt-2 h-2 w-1/3 rounded-sm bg-[#1E3A5F]" />
          <div className="space-y-2">
            <div className="h-1.5 w-full rounded-sm bg-slate-300" />
            <div className="h-1.5 w-5/6 rounded-sm bg-slate-200" />
            <div className="h-1.5 w-3/4 rounded-sm bg-slate-300" />
          </div>
          <div className="animate-scan-beam absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-sky-400/0 via-sky-400/35 to-sky-300/70 border-b-2 border-sky-200" />
        </div>
      )}

      <span className="pointer-events-none absolute bottom-3 inset-x-4 text-center text-[11px] font-mono text-slate-300/90">
        {useFallback ? "Single-column ATS reading order" : "Move cursor to inspect 3D single-column A4 scan"}
      </span>
    </div>
  );
}
