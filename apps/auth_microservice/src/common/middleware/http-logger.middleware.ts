import { NestMiddleware, Injectable, Logger } from "@nestjs/common";
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class HttpLoggerMiddleware implements NestMiddleware{
    private readonly logger = new Logger("HTTP");
    
    use(req: Request, res: Response, next: NextFunction) {
        const startTime = Date.now();
        
        res.on('finish', () => {
            const duration = Date.now() - startTime;
            const message = `${req.method} ${req.originalUrl} ${res.statusCode} ${res.get('content-length') || 0}b ${duration}ms ${req.ip} "${req.get('user-agent') || ''}"`;

            if (res.statusCode >= 500) {
                this.logger.error(message);
            } else if (res.statusCode >= 400) {
                this.logger.warn(message);
            } else {
                this.logger.log(message);
            }
        })

        next();
    }
}