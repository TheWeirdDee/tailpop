"use client";

import { useEffect } from "react";

/** Home page only. Without it, or with reduced motion, every section is already in its final place. */
export function Motion() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let stop = () => {};
    let gone = false;
    void Promise.all([import("gsap"), import("gsap/ScrollTrigger"), import("lenis")]).then(([{ gsap }, { ScrollTrigger }, { default: Lenis }]) => {
      if (gone) return;
      gsap.registerPlugin(ScrollTrigger);
      const lenis = new Lenis({ anchors: true, lerp: 0.14 });
      const tick = (t: number) => lenis.raf(t * 1000);
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      const scene = gsap.context(() => {
        for (const el of gsap.utils.toArray<HTMLElement>("[data-grow]"))
          gsap.from(el, { scaleX: 0, transformOrigin: "left", ease: "none", scrollTrigger: { trigger: el, start: "top 92%", end: "top 45%", scrub: 0.4 } });
        for (const el of gsap.utils.toArray<HTMLElement>("[data-rise]"))
          if (el.getBoundingClientRect().top > innerHeight)
            gsap.from(el, { y: 36, autoAlpha: 0, duration: 0.6, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 88%", once: true } });
      });
      stop = () => {
        scene.revert();
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    });
    return () => {
      gone = true;
      stop();
    };
  }, []);
  return null;
}
