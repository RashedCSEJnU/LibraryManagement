/* global describe, beforeEach, afterEach, it, expect, inject, module */

/**
 * Unit tests for BookService.
 *
 * $httpBackend is used to stub the API, so these tests verify the
 * service's request building and error handling without needing the
 * Flask backend to be running.
 */
describe("BookService", function () {
    "use strict";

    var BookService, $httpBackend, $q, rootScope;

    beforeEach(module("libraryApp", function ($routeProvider) {
        // The real app.js registers routes with templateUrl views. During a
        // unit test ngRoute would try to fetch those templates over HTTP on
        // the first digest, which $httpBackend treats as an unexpected
        // request. Re-registering the same routes with empty inline
        // templates keeps the real module in play while loading no views.
        $routeProvider.when("/books", { template: "", controller: "BookListController" });
        $routeProvider.when("/books/new", { template: "", controller: "BookFormController" });
        $routeProvider.when("/books/:id/edit", { template: "", controller: "BookFormController" });
    }));

    beforeEach(inject(function (_BookService_, _$httpBackend_, _$q_, _$rootScope_) {
        BookService = _BookService_;
        $httpBackend = _$httpBackend_;
        $q = _$q_;
        rootScope = _$rootScope_;

        // Provide a deterministic API base for the test environment.
        window.LIBRARY_CONFIG = { API_BASE: "/api" };
    }));

    afterEach(function () {
        $httpBackend.verifyNoOutstandingExpectation();
        $httpBackend.verifyNoOutstandingRequest();
    });

    it("lists books and maps the response", function () {
        var result = null;
        $httpBackend.expectGET("/api/books?search=foo").respond(200, [
            { id: 1, title: "Foo", author: "A", is_borrowed: false }
        ]);
        BookService.list("foo", "").then(function (books) { result = books; });
        $httpBackend.flush();
        expect(result.length).toBe(1);
        expect(result[0].title).toBe("Foo");
    });

    it("passes the category filter as a query parameter", function () {
        $httpBackend.expectGET("/api/books?category=Fiction").respond(200, []);
        BookService.list("", "Fiction");
        $httpBackend.flush();
    });

    it("omits empty filters from the query string", function () {
        $httpBackend.expectGET("/api/books").respond(200, []);
        BookService.list("", "");
        $httpBackend.flush();
    });

    it("creates a book with a POST and resolves the 201 body", function () {
        var result = null;
        $httpBackend.expectPOST("/api/books", {
            title: "New", author: "Author", category: "General", published_year: 2020
        }).respond(201, { id: 2, title: "New" });
        BookService.create({
            title: "New", author: "Author", category: "General", published_year: 2020
        }).then(function (book) { result = book; });
        $httpBackend.flush();
        expect(result.id).toBe(2);
        expect(result.title).toBe("New");
    });

    it("updates a book with a PUT", function () {
        var result = null;
        $httpBackend.expectPUT("/api/books/7", {
            title: "Updated", author: "Author", category: "General", published_year: 2021
        }).respond(200, { id: 7, title: "Updated" });
        BookService.update(7, {
            title: "Updated", author: "Author", category: "General", published_year: 2021
        }).then(function (book) { result = book; });
        $httpBackend.flush();
        expect(result.title).toBe("Updated");
    });

    it("deletes a book with a DELETE", function () {
        var result = null;
        $httpBackend.expectDELETE("/api/books/9").respond(204, "");
        BookService.remove(9).then(function (ok) { result = ok; });
        $httpBackend.flush();
        expect(result).toBe(true);
    });

    it("borrows a book by posting the borrower name", function () {
        var result = null;
        $httpBackend.expectPOST("/api/books/3/borrow", { borrower_name: "Sam" })
            .respond(200, { id: 3, is_borrowed: true });
        BookService.borrow(3, "Sam").then(function (book) { result = book; });
        $httpBackend.flush();
        expect(result.is_borrowed).toBe(true);
    });

    it("returns a borrowed book", function () {
        var result = null;
        $httpBackend.expectPOST("/api/books/3/return").respond(200, { id: 3, is_borrowed: false });
        BookService.returnBook(3).then(function (book) { result = book; });
        $httpBackend.flush();
        expect(result.is_borrowed).toBe(false);
    });

    it("rejects with a readable message on server error", function () {
        var err = null;
        $httpBackend.expectPOST("/api/books", {
            title: "", author: "Author", published_year: 2020
        }).respond(400, { error: "Title is required" });
        BookService.create({
            title: "", author: "Author", published_year: 2020
        }).catch(function (e) { err = e; });
        $httpBackend.flush();
        expect(err.message).toBe("Title is required");
    });

    it("surfaces the API error message when borrowing twice returns 409", function () {
        var err = null;
        $httpBackend.expectPOST("/api/books/3/borrow", { borrower_name: "Sam" })
            .respond(409, { error: "Book is already borrowed" });
        BookService.borrow(3, "Sam").catch(function (e) { err = e; });
        $httpBackend.flush();
        expect(err.message).toBe("Book is already borrowed");
    });

    it("reports a friendly message when the server cannot be reached", function () {
        var err = null;
        $httpBackend.expectGET("/api/books").respond(0, "");
        BookService.list("", "").catch(function (e) { err = e; });
        $httpBackend.flush();
        expect(err.message).toBe("Cannot reach the server. Check the backend is running.");
    });

    it("falls back to a generic message for an unexpected failure", function () {
        var err = null;
        $httpBackend.expectGET("/api/books").respond(500, {});
        BookService.list("", "").catch(function (e) { err = e; });
        $httpBackend.flush();
        expect(err.message).toBe("Something went wrong. Please try again.");
    });
});
