/** The name with its cursor. The cursor carries the projects' colors and keeps the same width next to any size of type. */
export default function Logo({ still = false }: { still?: boolean }) {
  return <span className="logo-g">gerz.dev<i className={still ? 'still' : ''} aria-hidden /></span>;
}
