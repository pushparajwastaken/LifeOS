// Colours the screen Android shows while the app starts. Without this it is plain white behind the logo.
const { AndroidConfig, withAndroidColors, withAndroidStyles } = require('expo/config-plugins')

const COLOUR = 'splashscreen_background'

module.exports = (config, value) => {
  // Android 11 and older draw the app's own picture, which uses this colour.
  config = withAndroidColors(config, (colors) => {
    colors.modResults = AndroidConfig.Colors.assignColorValue(colors.modResults, { name: COLOUR, value })
    return colors
  })
  // Android 12 and newer draw their own screen and only read this setting.
  return withAndroidStyles(config, (styles) => {
    styles.modResults = AndroidConfig.Styles.assignStylesValue(styles.modResults, {
      add: true, parent: { name: 'Theme.App.SplashScreen', parent: 'AppTheme' },
      name: 'android:windowSplashScreenBackground', value: `@color/${COLOUR}`, targetApi: '31',
    })
    return styles
  })
}
