'use strict';

const { createLogger, format, transports } = require('winston');
const config = require('../config/config');

const logger = createLogger({
  level: config.log.level,
  format: format.combine(
    format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    format.errors({ stack: true }),
    format.printf(({ timestamp, level, message, stack }) => {
      const msg = `[${timestamp}] [${level.toUpperCase()}] ${message}`;
      return stack ? `${msg}\n${stack}` : msg;
    })
  ),
  transports: [
    new transports.Console(),
    new transports.File({
      filename: 'logs/error.log',
      level: 'error',
      handleExceptions: false,
    }),
    new transports.File({
      filename: 'logs/combined.log',
      handleExceptions: false,
    }),
  ],
});

module.exports = logger;
