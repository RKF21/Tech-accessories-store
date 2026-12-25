"use client";

import Image from "next/image";
import { useState } from "react";

type GalleryImage = { src: string; alt: string };

export default function ProductGallery({
  images,
  name,
}: {
  images: GalleryImage[];
  name: string;
}) {
  const [active, setActive] = useState(0);
  const current = images[active] ?? images[0];

  return (
    <div className="grid gap-3">
      <div className="relative aspect-square overflow-hidden rounded-2xl border border-[var(--border)] bg-white sm:aspect-[4/3] lg:aspect-square">
        <Image
          key={current.src}
          src={current.src}
          alt={current.alt || name}
          fill
          priority
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="gallery-image object-cover"
        />
      </div>

      {images.length > 1 && (
        <ul className="grid grid-cols-5 gap-2" aria-label={`${name} photos`}>
          {images.map((image, index) => (
            <li key={image.src}>
              <button
                type="button"
                onClick={() => setActive(index)}
                aria-label={`Show photo ${index + 1} of ${images.length}`}
                aria-current={index === active}
                className={`relative block aspect-square w-full overflow-hidden rounded-lg border-2 transition ${
                  index === active
                    ? "border-[var(--blue)]"
                    : "border-transparent hover:border-[var(--border)]"
                }`}
              >
                <Image
                  src={image.src}
                  alt=""
                  fill
                  sizes="96px"
                  className="object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
