// Functions below are public cloud functions 
exports.checkSyllabusRequirements = require("./scoreSyllabusOfferingMatch").scoreSyllabusOfferingMatch;

// Functions below are private cloud functions 
exports.testScoreSyllabusAgainstOffering = require("./testScoreSyllabusAgainstOffering").testScoreSyllabusAgainstOffering;