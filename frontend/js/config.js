/**
 * API base URL resolver.
 *
 * - When opened from localhost / 127.0.0.1 / a file:// page (typical local
 *   development without a proxy), we hit the Flask server directly on :5000.
 * - When served behind Nginx, Docker Compose, or a live-preview proxy, the
 *   browser must NOT call localhost; we use a relative /api path that the
 *   server proxies to Flask.
 */
(function (window) {
    "use strict";

    function resolveApiBase() {
        var host = window.location.hostname;
        var proto = window.location.protocol;

        if (proto === "file:" || host === "localhost" || host === "127.0.0.1") {
            var target = (host === "localhost" || host === "127.0.0.1") ? host : "localhost";
            return "http://" + target + ":5000/api";
        }
        // Served via proxy (Nginx / Docker / preview): relative path.
        return "/api";
    }

    window.LIBRARY_CONFIG = {
        API_BASE: resolveApiBase()
    };
})(window);
