const path = require('node:path')
const { getDefaultConfig } = require('expo/metro-config')
const { STAND_INS } = require('./stand-ins')

const root = path.resolve(__dirname, '..')
const config = getDefaultConfig(__dirname)

// The app shares the website's rules, services and actions, but only this folder's packages.
config.watchFolders = ['features', 'lib', path.join('components', 'layout')].map((folder) => path.join(root, folder))
config.resolver.nodeModulesPaths = [path.join(__dirname, 'node_modules')]
config.resolver.disableHierarchicalLookup = true
config.transformer.babelTransformerPath = path.join(__dirname, 'shared-code-transformer.js')

config.resolver.resolveRequest = (context, name, platform) => {
  if (Object.hasOwn(STAND_INS, name)) return { type: 'sourceFile', filePath: path.join(__dirname, STAND_INS[name]) }
  if (name.startsWith('@/')) return context.resolveRequest(context, path.join(root, name.slice(2)), platform)
  return context.resolveRequest(context, name, platform)
}

module.exports = config
