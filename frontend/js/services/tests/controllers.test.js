/* global describe, beforeEach, afterEach, it, expect, inject, module */

/**
 * Regression tests for the scope bugs that broke the edit and borrow flows.
 *
 * Both bugs came from AngularJS child scopes:
 *
 *  - The book form sits inside an ng-if, which creates a child scope.
 *    AngularJS publishes a named form controller onto that child scope, so
 *    the controller could not read $scope.bookForm and save() threw a
 *    TypeError before it ever issued a request.
 *
 *  - The borrower input sits inside an ng-repeat, which also creates a
 *    child scope. What the user typed was written to that child scope, so
 *    the controller's own copy stayed empty and confirmBorrow() bailed out
 *    before issuing a request.
 *
 * These tests drive the controllers the same way the templates do.
 */
describe("Scope regression tests", function () {
    "use strict";

    var $httpBackend, $rootScope, $controller, $routeParams, $location;

    beforeEach(module("libraryApp", function ($routeProvider) {
        $routeProvider.when("/books", { template: "", controller: "BookListController" });
        $routeProvider.when("/books/new", { template: "", controller: "BookFormController" });
        $routeProvider.when("/books/:id/edit", { template: "", controller: "BookFormController" });
    }));

    beforeEach(inject(function (_$httpBackend_, _$rootScope_, _$controller_, _$routeParams_, _$location_) {
        $httpBackend = _$httpBackend_;
        $rootScope = _$rootScope_;
        $controller = _$controller_;
        $routeParams = _$routeParams_;
        $location = _$location_;
        window.LIBRARY_CONFIG = { API_BASE: "/api" };
    }));

    afterEach(function () {
        $httpBackend.verifyNoOutstandingExpectation();
        $httpBackend.verifyNoOutstandingRequest();
    });

    describe("BookFormController.save", function () {
        it("sends a PUT when the form controller is passed in", function () {
            $routeParams.id = 7;
            var scope = $rootScope.$new();
            $controller("BookFormController", { $scope: scope, $routeParams: $routeParams });

            $httpBackend.expectGET("/api/categories").respond(200, ["Fiction", "Programming"]);
            $httpBackend.expectGET("/api/books/7").respond(200, {
                id: 7, title: "Old Title", author: "Old Author",
                category: "Fiction", published_year: 1999
            });
            $httpBackend.flush();

            scope.book.title = "New Title";
            scope.book.author = "New Author";

            // The template calls save(bookForm), passing the form controller.
            $httpBackend.expectPUT("/api/books/7", {
                title: "New Title", author: "New Author",
                category: "Fiction", published_year: 1999
            }).respond(200, { id: 7, title: "New Title" });

            scope.save({ $invalid: false });
            $httpBackend.flush();

            expect(scope.error).toBeNull();
            expect($location.path()).toBe("/books");
        });

        it("does not send a request when the form is invalid", function () {
            $routeParams.id = 7;
            var scope = $rootScope.$new();
            $controller("BookFormController", { $scope: scope, $routeParams: $routeParams });

            $httpBackend.expectGET("/api/categories").respond(200, ["Fiction", "Programming"]);
            $httpBackend.expectGET("/api/books/7").respond(200, {
                id: 7, title: "Old Title", author: "Old Author",
                category: "Fiction", published_year: 1999
            });
            $httpBackend.flush();

            scope.save({ $invalid: true });

            expect(scope.submitted).toBe(true);
            // No PUT was expected, so verifyNoOutstandingRequest() in
            // afterEach would fail if one had been issued.
        });

        it("still saves when no form controller is passed", function () {
            $routeParams.id = 7;
            var scope = $rootScope.$new();
            $controller("BookFormController", { $scope: scope, $routeParams: $routeParams });

            $httpBackend.expectGET("/api/categories").respond(200, ["Fiction", "Programming"]);
            $httpBackend.expectGET("/api/books/7").respond(200, {
                id: 7, title: "Old Title", author: "Old Author",
                category: "Fiction", published_year: 1999
            });
            $httpBackend.flush();

            $httpBackend.expectPUT("/api/books/7", {
                title: "Old Title", author: "Old Author",
                category: "Fiction", published_year: 1999
            }).respond(200, { id: 7 });

            // A missing form controller must not throw.
            scope.save(undefined);
            $httpBackend.flush();

            expect(scope.error).toBeNull();
        });
    });

    describe("Category dropdown", function () {
        it("keeps every category in the filter after one is selected", function () {
            var scope = $rootScope.$new();
            $controller("BookListController", { $scope: scope });

            // The dropdown is populated from its own endpoint, not from
            // the books that survived the filter.
            $httpBackend.expectGET("/api/books").respond(200, [
                { id: 1, title: "A", author: "A", category: "Fiction", published_year: 2001 }
            ]);
            $httpBackend.expectGET("/api/categories").respond(200, [
                "Fiction", "History", "Programming"
            ]);
            $httpBackend.flush();

            expect(scope.categories).toEqual(["Fiction", "History", "Programming"]);

            // Now filter by Fiction. The list reloads with only Fiction
            // books, but the dropdown must still offer all three.
            scope.category = "Fiction";
            scope.onCategoryChange();

            $httpBackend.expectGET("/api/books?category=Fiction").respond(200, [
                { id: 1, title: "A", author: "A", category: "Fiction", published_year: 2001 }
            ]);
            $httpBackend.flush();

            expect(scope.books.length).toBe(1);
            expect(scope.categories).toEqual(["Fiction", "History", "Programming"]);
        });

        it("offers General exactly once in the form dropdown", function () {
            var scope = $rootScope.$new();
            $controller("BookFormController", { $scope: scope });

            $httpBackend.expectGET("/api/categories").respond(200, [
                "Fiction", "General", "Programming"
            ]);
            $httpBackend.flush();

            var generalCount = scope.categories.filter(function (c) {
                return c === "General";
            }).length;
            expect(generalCount).toBe(1);
            expect(scope.book.category).toBe("General");
        });

        it("adds General when the library has no General book", function () {
            var scope = $rootScope.$new();
            $controller("BookFormController", { $scope: scope });

            $httpBackend.expectGET("/api/categories").respond(200, ["Fiction", "Programming"]);
            $httpBackend.flush();

            var generalCount = scope.categories.filter(function (c) {
                return c === "General";
            }).length;
            expect(generalCount).toBe(1);
        });
    });

    describe("Category filter default selection", function () {
        it("puts All categories first and maps it to the empty string", function () {
            var scope = $rootScope.$new();
            $controller("BookListController", { $scope: scope });

            $httpBackend.expectGET("/api/books").respond(200, []);
            $httpBackend.expectGET("/api/categories").respond(200, [
                "Business", "Fiction", "General"
            ]);
            $httpBackend.flush();

            expect(scope.categoryOptions.length).toBe(4);
            expect(scope.categoryOptions[0].label).toBe("All categories");
            expect(scope.categoryOptions[0].value).toBe("");
        });

        it("keeps the empty filter value as the default selection", function () {
            var scope = $rootScope.$new();
            $controller("BookListController", { $scope: scope });

            $httpBackend.expectGET("/api/books").respond(200, []);
            $httpBackend.expectGET("/api/categories").respond(200, ["Fiction"]);
            $httpBackend.flush();

            // The default has to match the "All categories" option exactly,
            // otherwise the dropdown opens on a blank entry.
            expect(scope.category).toBe("");
            expect(scope.categoryOptions[0].value).toBe(scope.category);
        });

        it("uses the plain category string as each option value", function () {
            var scope = $rootScope.$new();
            $controller("BookListController", { $scope: scope });

            $httpBackend.expectGET("/api/books").respond(200, []);
            $httpBackend.expectGET("/api/categories").respond(200, ["Fiction"]);
            $httpBackend.flush();

            // ng-options would have produced values like "string:Fiction".
            expect(scope.categoryOptions[1].value).toBe("Fiction");
        });

        it("uses plain option values in the form dropdown too", function () {
            var scope = $rootScope.$new();
            $controller("BookFormController", { $scope: scope });

            $httpBackend.expectGET("/api/categories").respond(200, ["Fiction"]);
            $httpBackend.flush();

            var values = scope.categoryOptions.map(function (opt) {
                return opt.value;
            });
            expect(values).toContain("Fiction");
            expect(values).toContain("General");
            values.forEach(function (value) {
                expect(value.indexOf("string:")).toBe(-1);
            });
        });
    });

    describe("BookListController.confirmBorrow", function () {
        it("borrows using the borrower name passed in by the template", function () {
            var scope = $rootScope.$new();
            $controller("BookListController", { $scope: scope });

            $httpBackend.expectGET("/api/books").respond(200, [
                { id: 3, title: "Book A", author: "A", category: "Fiction",
                  published_year: 2001, is_borrowed: false, borrower_name: null }
            ]);
            $httpBackend.expectGET("/api/categories").respond(200, ["Fiction"]);
            $httpBackend.flush();

            // The template calls confirmBorrow(book, borrowerInput), where
            // borrowerInput lives on the ng-repeat's child scope.
            $httpBackend.expectPOST("/api/books/3/borrow", { borrower_name: "Sam" })
                .respond(200, { id: 3, is_borrowed: true });

            scope.confirmBorrow({ id: 3 }, "  Sam  ");

            // confirmBorrow() reloads the list afterwards.
            $httpBackend.expectGET("/api/books").respond(200, [
                { id: 3, title: "Book A", author: "A", category: "Fiction",
                  published_year: 2001, is_borrowed: true, borrower_name: "Sam" }
            ]);
            $httpBackend.flush();

            expect(scope.error).toBeNull();
        });

        it("shows an error and sends nothing when the name is blank", function () {
            var scope = $rootScope.$new();
            $controller("BookListController", { $scope: scope });

            $httpBackend.expectGET("/api/books").respond(200, []);
            $httpBackend.expectGET("/api/categories").respond(200, []);
            $httpBackend.flush();

            scope.confirmBorrow({ id: 3 }, "   ");
            $rootScope.$digest();

            expect(scope.error).toBe("Please enter the borrower's name.");
        });
    });
});
