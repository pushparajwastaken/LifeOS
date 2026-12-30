const path = require('node:path')
const upstream = require('@expo/metro-config/babel-transformer')

const SHARED = ['features', 'lib'].map((folder) => `${path.resolve(__dirname, '..', folder)}${path.sep}`)

/**
 * On the phone the website's services and actions are ordinary functions, so two markers for the web build go: the one
 * that turns actions into server calls, and the one that keeps a file out of browsers.
 */
function withoutServerMarkers(src) {
  return src.replace(/^(\s*)(['"])use server\2/, '$1').replace(/^import (['"])server-only\1/m, '')
}

module.exports.withoutServerMarkers = withoutServerMarkers
module.exports.transform = (props) => {
  const file = path.resolve(props.options.projectRoot, props.filename)
  const src = SHARED.some((folder) => file.startsWith(folder)) ? withoutServerMarkers(props.src) : props.src
  return upstream.transform({ ...props, src })
}
