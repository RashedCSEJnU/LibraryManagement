/**
 * BookService is the single place where the frontend talks to the API.
 *
 * Controllers never call $http directly. They depend on this service
 * through AngularJS dependency injection, which keeps the HTTP details
 * (URLs, payloads, error handling) in one testable unit.
 */
angular.module("libraryApp").factory("BookService", [
    "$http",
    "$q",
    function ($http, $q) {
        "use strict";

        /**
         * Resolve the API base URL at call time rather than capturing it
         * when the factory is created. Reading it lazily keeps the service
         * testable and lets the config change without reloading the app.
         */
        function base() {
            return window.LIBRARY_CONFIG.API_BASE;
        }

        /**
         * Normalise an error response into a readable message.
         *
         * The API always returns {"error": "..."} for failures, so that
         * message is preferred over a generic one. A status of 0 means
         * the request never reached the server.
         */
        function handleError(error) {
            var message = "Something went wrong. Please try again.";

            if (error && error.data && error.data.error) {
                message = error.data.error;
            } else if (error && error.status === 0) {
                message = "Cannot reach the server. Check the backend is running.";
            }

            return $q.reject({ message: message, raw: error });
        }

        return {
            list: function (search, category) {
                var params = {};
                if (search) { params.search = search; }
                if (category) { params.category = category; }
                return $http.get(base() + "/books", { params: params })
                    .then(function (res) { return res.data; })
                    .catch(handleError);
            },

            get: function (id) {
                return $http.get(base() + "/books/" + id)
                    .then(function (res) { return res.data; })
                    .catch(handleError);
            },

            categories: function () {
                return $http.get(base() + "/categories")
                    .then(function (res) { return res.data; })
                    .catch(handleError);
            },

            create: function (book) {
                return $http.post(base() + "/books", book)
                    .then(function (res) { return res.data; })
                    .catch(handleError);
            },

            update: function (id, book) {
                return $http.put(base() + "/books/" + id, book)
                    .then(function (res) { return res.data; })
                    .catch(handleError);
            },

            remove: function (id) {
                return $http.delete(base() + "/books/" + id)
                    .then(function () { return true; })
                    .catch(handleError);
            },

            borrow: function (id, borrowerName) {
                return $http.post(base() + "/books/" + id + "/borrow", { borrower_name: borrowerName })
                    .then(function (res) { return res.data; })
                    .catch(handleError);
            },

            returnBook: function (id) {
                return $http.post(base() + "/books/" + id + "/return")
                    .then(function (res) { return res.data; })
                    .catch(handleError);
            }
        };
    }
]);
