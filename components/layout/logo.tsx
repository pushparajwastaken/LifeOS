import styles from './logo.module.css'

/**
 * The mark and the name, sized by the surrounding text. The mark is a journal whose spine and lower edge form an L.
 * Its shapes are the same as in public/icon.svg. The outline takes the text colour, so it shows on ink and in dark mode.
 */
export function Logo() {
  return (
    <span className={styles.logo}>
      <svg className={styles.mark} viewBox="4 0 56 64" fill="none" aria-hidden="true">
        <path d="M12 2h40a6 6 0 0 1 6 6v32H6V8a6 6 0 0 1 6-6z" fill="#FFD02F" />
        <path d="M12 2h8v38h38v16a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6V8a6 6 0 0 1 6-6z" fill="#111111" />
        <path d="M20 48h38v4H20z" fill="#FFFFFF" />
        <path d="M36 2h12v28l-6-5-6 5z" fill="#111111" />
        <rect x="6" y="2" width="52" height="60" rx="6" stroke="currentColor" strokeWidth="4" />
      </svg>
      <span>LifeOS</span>
    </span>
  )
}
