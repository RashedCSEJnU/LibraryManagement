angular.module("libraryApp").controller("BookListController", [
    "$scope",
    "$location",
    "$timeout",
    "BookService",
    function ($scope, $location, $timeout, BookService) {
        "use strict";

        $scope.books = [];
        $scope.loading = false;
        $scope.error = null;
        $scope.search = "";
        $scope.category = "";
        $scope.categories = [];
        $scope.borrowingId = null;
        $scope.borrowerInput = "";

        var searchTimer = null;

        /**
         * Reload the list from the API.
         */
        function load() {
            $scope.loading = true;
            $scope.error = null;

            BookService.list($scope.search, $scope.category)
                .then(function (books) {
                    $scope.books = books;
                })
                .catch(function (err) {
                    $scope.error = err.message;
                })
                .finally(function () {
                    $scope.loading = false;
                });
        }

        /**
         * Load the full list of categories for the filter dropdown.
         *
         * The categories come from their own endpoint rather than from the
         * books currently on screen. Deriving them from the filtered
         * results would collapse the dropdown to a single entry as soon
         * as a category was selected, leaving no way to switch to a
         * different one.
         */
        function loadCategories() {
            BookService.categories()
                .then(function (categories) {
                    $scope.categories = categories;
                })
                .catch(function (err) {
                    $scope.error = err.message;
                });
        }

        // Debounce the search so a request is not fired on every keystroke.
        $scope.onSearch = function () {
            if (searchTimer) { $timeout.cancel(searchTimer); }
            searchTimer = $timeout(load, 300);
        };

        $scope.onCategoryChange = load;

        $scope.editBook = function (id) {
            $location.path("/books/" + id + "/edit");
        };

        $scope.deleteBook = function (book) {
            if (!window.confirm("Delete \"" + book.title + "\"?")) { return; }
            BookService.remove(book.id)
                .then(function () {
                    load();
                    // The last book in a category may have been removed,
                    // so the dropdown has to be rebuilt.
                    loadCategories();
                })
                .catch(function (err) { $scope.error = err.message; });
        };

        $scope.openBorrow = function (book) {
            $scope.borrowingId = book.id;
            $scope.borrowerInput = "";
        };

        $scope.cancelBorrow = function () {
            $scope.borrowingId = null;
            $scope.borrowerInput = "";
        };

        // The borrower name is passed in by the template rather than read
        // from $scope.borrowerInput: the input lives inside the ng-repeat,
        // which has its own child scope, so what the user types is written
        // to that child scope and this scope's copy stays empty.
        $scope.confirmBorrow = function (book, borrowerInput) {
            var name = (borrowerInput || "").trim();
            if (!name) {
                $scope.error = "Please enter the borrower's name.";
                return;
            }
            $scope.error = null;
            BookService.borrow(book.id, name)
                .then(function () {
                    $scope.borrowingId = null;
                    $scope.borrowerInput = "";
                    load();
                })
                .catch(function (err) { $scope.error = err.message; });
        };

        $scope.returnBook = function (book) {
            BookService.returnBook(book.id)
                .then(function () { load(); })
                .catch(function (err) { $scope.error = err.message; });
        };

        load();
        loadCategories();
    }
]);
