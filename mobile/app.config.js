// app.json holds the settings. ROUND_ICON=1 builds the app with a smaller logo, for phones that cut icons into circles.
module.exports = ({ config }) => {
  if (process.env.ROUND_ICON === '1') {
    const image = './assets/adaptive-icon-round.png';
    Object.assign(config.android.adaptiveIcon, { foregroundImage: image, monochromeImage: image });
  }
  return config;
};
