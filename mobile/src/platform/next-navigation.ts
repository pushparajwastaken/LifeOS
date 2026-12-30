/** How a website action ends: it "redirects" to a page with a notice code. `runAction` turns it into a result. */
export class RedirectSignal extends Error {
  readonly url: string
  constructor(url: string) {
    super(`redirect to ${url}`)
    this.url = url
  }
}

export function redirect(url: string): never {
  throw new RedirectSignal(url)
}
