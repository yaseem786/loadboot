// App entry. The background GPS task must be defined here, before the router, because
// when Android restarts the app in the background (after a swipe-kill) no screen is
// mounted — only this file runs.
import './src/lib/gps-task';
import './src/lib/trip-task';
import 'expo-router/entry';
