const MOST_DRAWN = 50;

/**
 * Points drawn as tally marks, the way they are counted on a whiteboard.
 * Decorative: the number beside it is what screen readers get.
 */
export function Tally({ count }: { count: number }) {
  const drawn = Math.max(0, Math.min(count, MOST_DRAWN));
  const gates = Array.from({ length: Math.ceil(drawn / 5) }, (_, i) => Math.min(5, drawn - i * 5));
  return (
    <span class="tally" aria-hidden="true">
      {gates.map((strokes, index) => (
        <svg key={index} class="gate" viewBox="0 0 34 30" width="34" height="30">
          {Array.from({ length: Math.min(strokes, 4) }, (_, i) => (
            <path key={i} d={`M${6 + i * 7} 4 l${i % 2 ? -1 : 1} 22`} />
          ))}
          {strokes === 5 && <path d="M2 22 L32 7" />}
        </svg>
      ))}
      {count > MOST_DRAWN && <span class="tally-more">+</span>}
    </span>
  );
}
