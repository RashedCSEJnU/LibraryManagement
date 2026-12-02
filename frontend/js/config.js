/**
 * API base URL resolver.
 *
 * The browser should only ever talk to the origin that served the page.
 * Every deployment this project ships (the Nginx image, Docker Compose,
 * and the local serve.py dev server) proxies /api to the Flask backend, so
 * the relative path "/api" is correct in all of them.
 *
 * The only case that needs an absolute URL is a page opened straight from
 * the filesystem with file://, where there is no server to proxy the
 * request. That case points at the Flask dev server on port 5000.
 */
(function (window) {
    "use strict";

    function resolveApiBase() {
        // Same-origin: /api is proxied to the backend by whatever is
        // serving the page (serve.py, Nginx, or the live-preview proxy).
        if (window.location.protocol !== "file:") {
            return "/api";
        }

        // Opened directly from disk: no proxy exists, so call the API
        // directly on the Flask dev server.
        var host = window.location.hostname || "localhost";
        return "http://" + host + ":5000/api";
    }

    window.LIBRARY_CONFIG = {
        API_BASE: resolveApiBase()
    };
})(window);
