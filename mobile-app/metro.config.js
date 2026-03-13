const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, ".."); // D:\paint

const config = getDefaultConfig(projectRoot);

// Watch the workspace (so imports from shared packages work)
config.watchFolders = [workspaceRoot];

// Ensure metro resolves node_modules correctly for both places
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];

module.exports = config;
