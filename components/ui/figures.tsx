const NUMBER = /(\d+(?:[.,:/]\d+)*%?)/

/** Sets the numbers in a line of app text in Geist Mono and leaves the words in Archivo. */
export function Figures({ children }: { children: string }) {
  return children.split(NUMBER).map((part, index) => (index % 2 ? <span key={index} className="num">{part}</span> : part))
}
