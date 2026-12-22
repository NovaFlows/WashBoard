/** L'aura : un fond doux, chaud et bleuté, derrière l'en-tête et le premier rendez-vous. Ce qui rend l'accueil « cocooning », et ce que le verre de la carte vient flouter sur téléphone. Partagée avec la silhouette de chargement. */
export default function AuraAccueil() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute -inset-x-8 -top-8 -z-10 h-[560px]"
      style={{
        background: [
          'radial-gradient(60% 46% at 12% 6%, color-mix(in srgb, var(--v2-color-accent) 26%, transparent), transparent 72%)',
          'radial-gradient(52% 40% at 92% 22%, color-mix(in srgb, var(--v2-color-ambre) 24%, transparent), transparent 72%)',
          'radial-gradient(70% 38% at 40% 58%, color-mix(in srgb, var(--v2-color-vert) 14%, transparent), transparent 74%)',
        ].join(','),
        // Fondu sur les quatre bords : l'aura ne doit jamais dessiner de rectangle.
        maskImage: 'linear-gradient(to bottom, transparent, #000 12%, #000 55%, transparent), linear-gradient(to right, transparent, #000 14%, #000 86%, transparent)',
        maskComposite: 'intersect',
        WebkitMaskImage: 'linear-gradient(to bottom, transparent, #000 12%, #000 55%, transparent), linear-gradient(to right, transparent, #000 14%, #000 86%, transparent)',
        WebkitMaskComposite: 'source-in',
      }}
    />
  )
}
