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
            category: "General",
            published_year: ""
        };

        var currentYear = new Date().getFullYear();
        $scope.minYear = 1900;
        $scope.maxYear = currentYear;

        $scope.categories = [];
        $scope.categoryOptions = [];

        /**
         * Rebuild the dropdown options from the category list.
         *
         * The options are built by hand rather than derived by ng-options
         * so that every option carries the plain category string as its
         * value. With ng-options the values come out as "string:Fiction",
         * and a model value matching no option makes AngularJS insert a
         * synthetic blank "unknown option" at the top of the list.
         */
        function buildCategoryOptions() {
            $scope.categoryOptions = $scope.categories.map(function (category) {
                return { label: category, value: category };
            });
        }

        /**
         * Add a category to the dropdown if it is not already there.
         *
         * "General" is the value the API falls back to when no category
         * is supplied, so it is always available. The category of the book
         * being edited is added too, so that a book whose category is not
         * in the library-wide list still shows the right selection rather
         * than an empty dropdown.
         */
        function addCategory(category) {
            if (!category) { return; }
            if ($scope.categories.indexOf(category) === -1) {
                $scope.categories.push(category);
                $scope.categories.sort(function (a, b) {
                    var left = a.toLowerCase();
                    var right = b.toLowerCase();
                    if (left === right) { return 0; }
                    return left < right ? -1 : 1;
                });
            }
            buildCategoryOptions();
        }

        // Load the categories that exist in the library so the dropdown
        // offers exactly the same list as the filter on the book list.
        BookService.categories()
            .then(function (categories) {
                $scope.categories = categories.slice();
                addCategory("General");
            })
            .catch(function (err) { $scope.error = err.message; });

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

                    // The book may have a category that is no longer used by
                    // any other book, so make sure it is selectable.
                    addCategory(book.category);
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
