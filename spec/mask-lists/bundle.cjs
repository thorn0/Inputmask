// The library from a path to a built inputmask.js, or from $MASK_BUILDS/<name>/dist/inputmask.js.
const { existsSync } = require("fs"), path = require("path");
module.exports = (name) => require(/\.c?js$/.test(name) && existsSync(name) ? path.resolve(name) : path.resolve(process.env.MASK_BUILDS ?? ".", name, "dist/inputmask.js"));
