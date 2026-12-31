// The picture on the sign-in panel: a simulated company (the Sicaya mark at the centre) with its systems around
// it, and an agent's calls running out to them. Decoration only: no text, hidden from readers of the page.
// The motion is in src/styles/look.css (.signin-art), and stops for a reader who asks for less motion.

const CX = 400;
const CY = 450;

const RINGS = [
  { r: 150, angles: [-72, 4, 82, 152, 218] },
  { r: 255, angles: [-104, -48, 14, 66, 122, 176, 236] },
  { r: 360, angles: [-84, -22, 38, 98, 158, 208] },
];

const NODES = RINGS.flatMap((ring, ringIndex) =>
  ring.angles.map((a, i) => {
    const rad = (a * Math.PI) / 180;
    return { x: CX + ring.r * Math.cos(rad), y: CY + ring.r * Math.sin(rad), ring: ringIndex, key: `${ringIndex}-${i}` };
  }),
);

// The systems an agent's call runs to, in the order the calls leave (an index into NODES).
const CALLS = [1, 7, 13, 3, 10, 16, 5, 8, 14, 0, 11, 17];

export function SignInArt() {
  return (
    <svg className="signin-art" viewBox="0 0 800 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="signin-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#E7C866" stopOpacity="0.34" />
          <stop offset="45%" stopColor="#E7C866" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#E7C866" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="signin-fade" cx="50%" cy="50%" r="50%">
          <stop offset="35%" stopColor="#fff" stopOpacity="1" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <pattern id="signin-dots" width="24" height="24" patternUnits="userSpaceOnUse">
          <circle cx="1.2" cy="1.2" r="1.2" fill="#fff" opacity="0.16" />
        </pattern>
        <mask id="signin-dots-mask">
          <rect width="800" height="900" fill="url(#signin-fade)" />
        </mask>
      </defs>
      <rect width="800" height="900" fill="url(#signin-dots)" mask="url(#signin-dots-mask)" />
      <circle className="core-glow" cx={CX} cy={CY} r="300" />
      {RINGS.map((ring, i) => (
        <circle key={ring.r} className={`orbit orbit-${i + 1}`} cx={CX} cy={CY} r={ring.r} />
      ))}
      {NODES.map((n) => (
        <line key={n.key} className="edge" x1={CX} y1={CY} x2={n.x} y2={n.y} />
      ))}
      {CALLS.map((nodeIndex, i) => {
        const n = NODES[nodeIndex];
        return <line key={i} className="call" x1={CX} y1={CY} x2={n.x} y2={n.y} style={{ animationDelay: `${(i * 0.43).toFixed(2)}s` }} />;
      })}
      {CALLS.map((nodeIndex, i) => {
        const n = NODES[nodeIndex];
        return <circle key={i} className="halo" cx={n.x} cy={n.y} r="9" style={{ animationDelay: `${(i * 0.43 + 1.6).toFixed(2)}s`, animationDuration: '5.2s' }} />;
      })}
      {NODES.map((n, i) => {
        const size = n.ring === 0 ? 15 : n.ring === 1 ? 12 : 9;
        const gold = i % 5 === 1;
        return (
          <rect
            key={n.key}
            className={gold ? 'node node-gold' : 'node'}
            x={n.x - size / 2}
            y={n.y - size / 2}
            width={size}
            height={size}
            rx={size / 4}
            style={{ animationDelay: `${((i * 0.37) % 4.8).toFixed(2)}s` }}
          />
        );
      })}
      <circle className="core-ring" cx={CX} cy={CY} r="58" />
      <g transform={`translate(${CX - 31} ${CY - 31}) scale(0.62)`} fill="#fff">
        <path d="M55.4443 5C55.4443 3.89543 56.3398 3 57.4443 3H71.8094C72.914 3 73.8094 3.89543 73.8094 5V25.6032H55.4443V5Z" />
        <path d="M8 46.7939C6.89543 46.7939 6 45.8985 6 44.7939L6 30.4289C6 29.3243 6.89543 28.4289 8 28.4289L24.3651 28.4289L24.3651 46.7939L8 46.7939Z" />
        <path d="M93 56.6826C94.1046 56.6826 95 57.578 95 58.6826L95 73.0477C95 74.1523 94.1046 75.0477 93 75.0477L76.6349 75.0477L76.6349 56.6826L93 56.6826Z" />
        <path d="M45.5557 94.2383C45.5557 95.3428 44.6602 96.2383 43.5557 96.2383L29.1906 96.2383C28.086 96.2383 27.1906 95.3429 27.1906 94.2383L27.1906 77.8732L45.5557 77.8732L45.5557 94.2383Z" />
        <path d="M85.9365 28.4287C87.0411 28.4287 87.9365 29.3241 87.9365 30.4287V44.7938C87.9365 45.8984 87.0411 46.7938 85.9365 46.7938H48.381V28.4287H85.9365Z" />
        <path d="M73.8096 82.9365C73.8096 84.0411 72.9141 84.9365 71.8096 84.9365L57.4445 84.9365C56.3399 84.9365 55.4445 84.0411 55.4445 82.9365L55.4445 49.6191L73.8096 49.6191L73.8096 82.9365Z" />
        <path d="M15.0635 75.0479C13.9589 75.0479 13.0635 74.1524 13.0635 73.0479L13.0635 58.6828C13.0635 57.5782 13.9589 56.6828 15.0635 56.6828L52.619 56.6828L52.619 75.0478L15.0635 75.0479Z" />
        <path d="M27.1904 14.8887C27.1904 13.7841 28.0859 12.8887 29.1904 12.8887L43.5555 12.8887C44.6601 12.8887 45.5555 13.7841 45.5555 14.8887V53.8569H27.1904L27.1904 14.8887Z" />
      </g>
    </svg>
  );
}
