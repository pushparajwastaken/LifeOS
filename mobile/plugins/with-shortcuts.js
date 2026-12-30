// Adds the shortcuts shown when the LifeOS icon is pressed for longer. Each opens a page of the app.
const { mkdirSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const { AndroidConfig, withAndroidManifest, withDangerousMod, withStringsXml } = require('expo/config-plugins')

const xml = (packageName, scheme, shortcuts) => `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
${shortcuts.map(({ id, page }) => `  <shortcut android:shortcutId="${id}" android:enabled="true" android:icon="@mipmap/ic_launcher" android:shortcutShortLabel="@string/shortcut_${id}">
    <intent android:action="android.intent.action.VIEW" android:data="${scheme}://${page}" android:targetPackage="${packageName}" android:targetClass="${packageName}.MainActivity" />
  </shortcut>`).join('\n')}
</shortcuts>
`

module.exports = function withShortcuts(config, shortcuts) {
  config = withStringsXml(config, (strings) => {
    // Android only accepts shortcut names that are kept as resources.
    strings.modResults = AndroidConfig.Strings.setStringItem(shortcuts.map(({ id, label }) => AndroidConfig.Resources.buildResourceItem({ name: `shortcut_${id}`, value: label })), strings.modResults)
    return strings
  })
  config = withDangerousMod(config, ['android', (project) => {
    const folder = join(project.modRequest.platformProjectRoot, 'app/src/main/res/xml')
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, 'shortcuts.xml'), xml(project.android.package, project.scheme, shortcuts))
    return project
  }])
  return withAndroidManifest(config, (manifest) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(manifest.modResults)
    const name = 'android.app.shortcuts'
    activity['meta-data'] = [...(activity['meta-data'] ?? []).filter((item) => item.$['android:name'] !== name), { $: { 'android:name': name, 'android:resource': '@xml/shortcuts' } }]
    return manifest
  })
}
