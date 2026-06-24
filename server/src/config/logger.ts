import pino from 'pino';

const isProduction = process.env.NODE_ENV === 'production';

const pinoInstance = (pino as any).default || pino;

const logger = pinoInstance({
  level: process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug'),
  transport: isProduction
    ? undefined
    : {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'yyyy-mm-dd HH:MM:ss',
          ignore: 'pid,hostname',
        },
      },
  serializers: {
    req: (pino as any).stdSerializers?.req,
    res: (pino as any).stdSerializers?.res,
    err: (pino as any).stdSerializers?.err,
  },
  redact: {
    paths: [
      'password',
      'token',
      'authorization',
      'req.headers.authorization',
      'req.headers.cookie',
    ],
    censor: '[REDACTED]',
  },
});

export default logger;
