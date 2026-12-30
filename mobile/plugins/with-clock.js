const { AndroidConfig, withAndroidStyles } = require('expo/config-plugins');

/**
 * The clock for choosing a time. Every colour is set here, because some phones otherwise mix their own
 * dark colours with the light ones of the app, and the numbers can no longer be read.
 */
const CLOCK = {
  'android:headerBackground': '#7B2D4B',
  'android:headerTimeTextAppearance': '@style/ClockHeaderText',
  'android:numbersBackgroundColor': '#454B4F',
  'android:numbersTextColor': '#FFFFFF',
  'android:numbersInnerTextColor': '#FFFFFF',
  'android:numbersSelectorColor': '#A8456B',
};
const WINDOW = {
  'android:timePickerStyle': '@style/Clock',
  'android:colorBackground': '#363B3F',
  'android:colorBackgroundFloating': '#363B3F',
  'android:textColorPrimary': '#FFFFFF',
  'android:textColorSecondary': '#E3E5E6',
  'android:colorControlNormal': '#E3E5E6',
  'android:colorControlActivated': '#F2B8CC',
  'android:colorAccent': '#F2B8CC',
  'android:disabledAlpha': '0.75', // of the hour or minutes that are not being changed
  'android:forceDarkAllowed': 'false',
};
const STYLES = [
  ['ClockHeaderText', 'android:TextAppearance.Material', { 'android:textColor': '#FFFFFF', 'android:textSize': '60sp' }],
  ['Clock', 'android:Widget.Material.TimePicker', CLOCK],
  ['ClockWindow', 'android:Theme.Material.Dialog.Alert', WINDOW],
];

module.exports = (config) => withAndroidStyles(config, (c) => {
  const { assignStylesValue, getAppThemeGroup } = AndroidConfig.Styles;
  const add = (parent, items) => { for (const [name, value] of Object.entries(items)) c.modResults = assignStylesValue(c.modResults, { add: true, parent, name, value }); };
  for (const [name, parent, items] of STYLES) add({ name, parent }, items);
  add(getAppThemeGroup(), { 'android:timePickerDialogTheme': '@style/ClockWindow' });
  return c;
});
