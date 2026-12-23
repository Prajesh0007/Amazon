const mongoose = require('mongoose');

/** Things the server works out once and keeps, such as the secret that signs access tokens. */
module.exports = mongoose.model('Setting', new mongoose.Schema({ _id: String, value: { type: String, required: true } }, { versionKey: false }));
