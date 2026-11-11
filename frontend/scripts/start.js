"use strict";

process.env.BABEL_ENV = "development";
process.env.NODE_ENV = "development";
require("react-scripts/config/env");

const fs = require("fs");
const evalSourceMapMiddleware = require("react-dev-utils/evalSourceMapMiddleware");
const noopServiceWorkerMiddleware = require("react-dev-utils/noopServiceWorkerMiddleware");
const redirectServedPath = require("react-dev-utils/redirectServedPathMiddleware");
const paths = require("react-scripts/config/paths");

const devServerConfigPath = require.resolve(
  "react-scripts/config/webpackDevServer.config"
);
const originalCreateDevServerConfig = require(devServerConfigPath);

/**
 * Wraps CRA's dev-server config factory so deprecated onBeforeSetupMiddleware
 * and onAfterSetupMiddleware hooks are replaced with setupMiddlewares.
 */
require.cache[devServerConfigPath].exports = function createPatchedDevServerConfig(
  proxy,
  allowedHost
) {
  const config = originalCreateDevServerConfig(proxy, allowedHost);

  delete config.onBeforeSetupMiddleware;
  delete config.onAfterSetupMiddleware;

  config.setupMiddlewares = (middlewares, devServer) => {
    if (!devServer) {
      throw new Error("webpack-dev-server is not defined");
    }

    if (fs.existsSync(paths.proxySetup)) {
      require(paths.proxySetup)(devServer.app);
    }

    middlewares.unshift(evalSourceMapMiddleware(devServer));
    middlewares.push(
      redirectServedPath(paths.publicUrlOrPath),
      noopServiceWorkerMiddleware(paths.publicUrlOrPath)
    );

    return middlewares;
  };

  return config;
};

require("react-scripts/scripts/start");

