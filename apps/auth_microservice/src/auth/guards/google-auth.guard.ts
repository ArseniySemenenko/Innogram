import { ExecutionContext, Injectable } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { OauthStateService } from "../oauth-google/oauth-state/oauth-state.service.js";
import { Request , Response } from "express";

@Injectable()
export class GoogleAuthGuard extends AuthGuard('Google') {
    constructor(
        private readonly oauthState: OauthStateService,
    ) {
        super();
    }


    async canActivate(context: ExecutionContext) {
        const http = context.switchToHttp();
        const req = http.getRequest<Request>();
        const res = http.getResponse<Response>();

        const isCallback = Boolean(req.query?.code || req.query?.code);
        if (isCallback) {
            await this.oauthState.validateState(req, res);
        }

        return (await super.canActivate(context)) as boolean;
    }
    
    async getAuthenticateOptions(context: ExecutionContext) {
        const http = context.switchToHttp();
        const req = http.getRequest<Request>();
        const res = http.getResponse<Response>();

        const isCallback = Boolean(req.query?.code || req.query?.error);
        if (isCallback) return {};

        const state = await this.oauthState.createAndBindState(res);
        return { state };
    }
}