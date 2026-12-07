// app.json stays the source; this only adds the Firebase file when it is present, so a build without
// it (before the Firebase project exists) still works — it just has no push.
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  if (fs.existsSync(path.join(__dirname, 'google-services.json')))
    config.android = { ...config.android, googleServicesFile: './google-services.json' };
  // A build that talks to production (eas.json `prod-apk`) goes on a real carrier's phone: it must not be
  // called "Dev". The package id stays com.loadboot.app.dev on purpose — com.loadboot.app is the old Play
  // wrapper (signed with another key, so this APK could not install over it) and Firebase knows only these two ids.
  if (process.env.EXPO_PUBLIC_LB_ENV === 'production') config.name = 'LoadBoot Beta';
  return config;
};
