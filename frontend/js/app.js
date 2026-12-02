// Module declarations kept separate for readability.
angular.module("libraryApp.services", []);
angular.module("libraryApp.controllers", []);

angular.module("libraryApp", ["ngRoute", "libraryApp.services", "libraryApp.controllers"])
    .config([
        "$routeProvider",
        "$locationProvider",
        function ($routeProvider, $locationProvider) {
            "use strict";

            $routeProvider
                .when("/books", {
                    templateUrl: "views/book-list.html",
                    controller: "BookListController"
                })
                .when("/books/new", {
                    templateUrl: "views/book-form.html",
                    controller: "BookFormController"
                })
                .when("/books/:id/edit", {
                    templateUrl: "views/book-form.html",
                    controller: "BookFormController"
                })
                .otherwise({ redirectTo: "/books" });

            // Hashbang routing works without server-side rewrite rules.
            $locationProvider.hashPrefix("!");
        }
    ]);
