// Functions below are public cloud functions 
exports.completeSyllabusMetadataReview = require("./completeSyllabusMetadataReview").completeSyllabusMetadataReview;
exports.resolveCurrentUser = require("./resolveCurrentUser").resolveCurrentUser;

// Update
exports.updateOffering = require("./updateOffering").updateOffering;

// Delete
exports.deleteOffering = require("./deleteOffering").deleteOffering;


// Functions below are private cloud functions 
exports.importSemester = require("./importSemester").importSemester;