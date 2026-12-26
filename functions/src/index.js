const { setGlobalOptions } = require("firebase-functions/v2");
const { defineSecret } = require("firebase-functions/params");


setGlobalOptions({
    invoker: "public",
    maxInstances: 10,
});

const admin = require("firebase-admin");

admin.initializeApp();

exports.authOperations = require("./authOperations");
exports.emailOperations = require("./emailOperations");
exports.firestoreOperations = require("./firestoreOperations");
exports.syllabus = require("./syllabus");
