// Metro cho app di động: cho phép import code dựng cảnh dùng chung ở ../src
// (three, sim, data) nhưng luôn lấy package từ mobile/node_modules.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const shared = path.resolve(projectRoot, '../src');

const config = getDefaultConfig(projectRoot);
config.watchFolders = [shared];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')];
config.resolver.disableHierarchicalLookup = true;

module.exports = config;
