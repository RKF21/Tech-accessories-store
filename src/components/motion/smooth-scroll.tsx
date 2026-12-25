"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 * Smooth (inertial) scrolling for the storefront.
 *
 * It is switched OFF for visitors who ask for reduced motion and on touch
 * devices, where the browser's native momentum scrolling is better than any
 * imitation. Lenis is driven by GSAP's ticker so ScrollTrigger animations
 * stay in step with the smoothed scroll position.
 */
export default function SmoothScroll() {
  useEffect(() => {
    const skip = window.matchMedia("(prefers-reduced-motion: reduce), (pointer: coarse)");
    if (skip.matches) return;

    const lenis = new Lenis({ autoRaf: false, lerp: 0.1 });
    lenis.on("scroll", ScrollTrigger.update);

    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // Images and fonts change page height after load; recompute trigger positions.
    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener("load", refresh);

    return () => {
      window.removeEventListener("load", refresh);
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);

  return null;
}
