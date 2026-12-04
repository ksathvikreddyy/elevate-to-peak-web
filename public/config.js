// Runtime settings. In the Docker image this file is rewritten at start-up from environment variables
// (docker/40-app-config.sh). Empty values fall back to the VITE_ variables used in development.
window.__APP_CONFIG__ = {}