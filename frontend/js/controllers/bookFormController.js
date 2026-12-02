angular.module("libraryApp").controller("BookFormController", [
    "$scope",
    "$routeParams",
    "$location",
    "BookService",
    function ($scope, $routeParams, $location, BookService) {
        "use strict";

        var bookId = $routeParams.id ? parseInt($routeParams.id, 10) : null;

        $scope.isEdit = !!bookId;
        $scope.loading = false;
        $scope.saving = false;
        $scope.error = null;
        $scope.submitted = false;

        $scope.book = {
            title: "",
            author: "",
            category: "",
            published_year: ""
        };

        var currentYear = new Date().getFullYear();
        $scope.minYear = 1900;
        $scope.maxYear = currentYear;

        $scope.categories = [
            "General", "Programming", "Software Engineering",
            "Algorithms", "Fiction", "Business", "History", "Self Help"
        ];

        // In edit mode, load the existing book to populate the form.
        if ($scope.isEdit) {
            $scope.loading = true;
            BookService.get(bookId)
                .then(function (book) {
                    // Assign to the existing object's properties rather than
                    // replacing $scope.book with a new object. The form
                    // inputs bind to this object by reference, so replacing
                    // it would leave the fields bound to the old, empty one.
                    $scope.book.title = book.title;
                    $scope.book.author = book.author;
                    $scope.book.category = book.category;
                    $scope.book.published_year = book.published_year;
                })
                .catch(function (err) { $scope.error = err.message; })
                .finally(function () { $scope.loading = false; });
        }

        // The form controller is not on this scope: the <form> sits inside
        // an ng-if, which creates a child scope, and AngularJS publishes
        // the named form controller onto that child scope. The template
        // therefore passes it in as an argument (ng-submit="save(bookForm)").
        // Reading $scope.bookForm here would be undefined and would throw.
        $scope.save = function (form) {
            $scope.submitted = true;
            $scope.error = null;

            // Stop here if the browser-side validation failed. The API
            // validates independently, so this is only a fast feedback
            // layer, not the source of truth.
            if (form && form.$invalid) {
                return;
            }

            var payload = {
                title: $scope.book.title.trim(),
                author: $scope.book.author.trim(),
                category: ($scope.book.category || "General").trim(),
                published_year: parseInt($scope.book.published_year, 10)
            };

            $scope.saving = true;
            var op = $scope.isEdit
                ? BookService.update(bookId, payload)
                : BookService.create(payload);

            op.then(function () { $location.path("/books"); })
                .catch(function (err) { $scope.error = err.message; })
                .finally(function () { $scope.saving = false; });
        };

        $scope.cancel = function () {
            $location.path("/books");
        };
    }
]);
