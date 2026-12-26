// Metro cho app di động: cho phép import code dựng cảnh dùng chung ở ../src
// (three, sim, data) nhưng luôn lấy package từ mobile/node_modules.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const shared = path.resolve(projectRoot, '../src');

const config = getDefaultConfig(projectRoot);
config.watchFolders = [shared];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')];
// Code ở ../src import 'three' phải trỏ về đúng 1 bản trong mobile/node_modules
// (2 bản three ⇒ instanceof sai, bundle phình). Không tắt hierarchical lookup vì
// package Expo cần tìm node_modules lồng nhau (expo/node_modules/expo-asset…).
config.resolver.resolveRequest = (context, name, platform) => {
  const ctx = name === 'three' || name.startsWith('three/') ? { ...context, originModulePath: path.join(projectRoot, 'index.ts') } : context;
  return context.resolveRequest(ctx, name, platform);
};

module.exports = config;
