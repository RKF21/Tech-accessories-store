"use client";

import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

/**
 * Fades and lifts its direct children into view, one after another, as the
 * group scrolls into the viewport.
 *
 * Content is fully visible without JavaScript. Anything already on screen when
 * the page loads is left untouched (hiding it after the first paint would
 * make it flicker), and visitors who prefer reduced motion get no animation.
 */
export default function RevealGroup({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const group = ref.current;
      if (!group) return;

      const motion = gsap.matchMedia();
      motion.add("(prefers-reduced-motion: no-preference)", () => {
        const offscreen = (Array.from(group.children) as HTMLElement[]).filter(
          (child) => child.getBoundingClientRect().top > window.innerHeight * 0.92,
        );
        if (offscreen.length === 0) return;

        gsap.from(offscreen, {
          opacity: 0,
          y: 36,
          duration: 0.8,
          ease: "power3.out",
          stagger: 0.09,
          scrollTrigger: { trigger: group, start: "top 88%", once: true },
        });
      });
    },
    { scope: ref },
  );

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
