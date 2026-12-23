const { setGlobalOptions } = require("firebase-functions/v2");

setGlobalOptions({
    invoker: "public",
    maxInstances: 10
});

const admin = require("firebase-admin");

admin.initializeApp();

exports.emailOperations = require("./emailOperations");
exports.firestoreOperations = require("./firestoreOperations");