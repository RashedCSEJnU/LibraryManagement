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

    describe("BookListController.confirmBorrow", function () {
        it("borrows using the borrower name passed in by the template", function () {
            var scope = $rootScope.$new();
            $controller("BookListController", { $scope: scope });

            $httpBackend.expectGET("/api/books").respond(200, [
                { id: 3, title: "Book A", author: "A", category: "Fiction",
                  published_year: 2001, is_borrowed: false, borrower_name: null }
            ]);
            $httpBackend.flush();

            // The template calls confirmBorrow(book, borrowerInput), where
            // borrowerInput lives on the ng-repeat's child scope.
            $httpBackend.expectPOST("/api/books/3/borrow", { borrower_name: "Sam" })
                .respond(200, { id: 3, is_borrowed: true });

            scope.confirmBorrow({ id: 3 }, "  Sam  ");
            $httpBackend.flush();

            expect(scope.error).toBeNull();
        });

        it("shows an error and sends nothing when the name is blank", function () {
            var scope = $rootScope.$new();
            $controller("BookListController", { $scope: scope });

            $httpBackend.expectGET("/api/books").respond(200, []);
            $httpBackend.flush();

            scope.confirmBorrow({ id: 3 }, "   ");
            rootScope.$digest();

            expect(scope.error).toBe("Please enter the borrower's name.");
        });
    });
});
