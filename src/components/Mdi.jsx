export function Mdi({ name, size = 20, className = '', style }) {
  return (
    <i
      aria-hidden="true"
      className={`mdi mdi-${name} ${className}`}
      style={{ fontSize: `${size}px`, ...style }}
    />
  )
}
