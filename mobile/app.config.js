// app.json stays the source; this only adds the Firebase file when it is present, so a build without
// it (before the Firebase project exists) still works — it just has no push.
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  if (fs.existsSync(path.join(__dirname, 'google-services.json')))
    config.android = { ...config.android, googleServicesFile: './google-services.json' };
  return config;
};
