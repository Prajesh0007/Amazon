import Scene from '../three/Scene';

/** The top of each site: what it is for, and its building from the town, close up. */
export default function HubHero({ id, title, text, children }) {
  return (
    <section className="overflow-hidden" style={{ background: 'color-mix(in srgb, var(--hue) 13%, var(--haze))' }}>
      <div className="wrap grid items-center gap-x-8 md:grid-cols-[1.15fr_1fr]">
        <div className="relative z-10 pt-8 md:py-12">
          <h1 className="max-w-[14ch] text-[2.6rem] leading-none sm:text-6xl">{title}</h1>
          <p className="mt-3 max-w-[44ch] text-lg">{text}</p>
          {children && <div className="mt-5">{children}</div>}
        </div>
        <Scene id={id} className="h-60 sm:h-80 md:h-[25rem]" />
      </div>
    </section>
  );
}
