// Karma configuration for running BookService unit tests headlessly in Chrome.
module.exports = function (config) {
    config.set({
        basePath: "",
        frameworks: ["jasmine"],
        files: [
            "node_modules/angular/angular.js",
            "node_modules/angular-route/angular-route.js",
            "node_modules/angular-mocks/angular-mocks.js",
            "js/config.js",
            "js/app.js",
            "js/services/bookService.js",
            "js/controllers/bookListController.js",
            "js/controllers/bookFormController.js",
            "js/services/tests/bookService.test.js",
            "js/services/tests/controllers.test.js"
        ],
        exclude: [],
        preprocessors: {},
        reporters: ["progress"],
        port: 9876,
        colors: true,
        logLevel: config.LOG_INFO,
        autoWatch: false,
        browsers: ["ChromeHeadlessNoSandbox"],
        customLaunchers: {
            ChromeHeadlessNoSandbox: {
                base: "ChromeHeadless",
                flags: ["--no-sandbox", "--disable-gpu"]
            }
        },
        singleRun: true,
        concurrency: 1
    });
};
