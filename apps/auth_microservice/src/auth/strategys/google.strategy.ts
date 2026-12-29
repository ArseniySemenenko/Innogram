import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import { Profile, Strategy } from "passport-google-oauth20";
import { OauthGoogleService } from "../oauth-google/oauth-google.service.js";

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, "Google") {
    constructor(
        private readonly configService: ConfigService,
        private readonly oauthGoogle: OauthGoogleService,
    ) {
        super({
            clientID: configService.getOrThrow<string>("GOOGLE_CLIENT_ID"),
            clientSecret: configService.getOrThrow<string>("GOOGLE_CLIENT_SECRET"),
            callbackURL: configService.getOrThrow<string>("GOOGLE_CALLBACK_URL"),
            scope: ['email', 'profile'],
            state: false,
        })
    }

    async validate(
        accessToken: string,
        refreshToken: string,
        profile: Profile,
    ) {
        return this.oauthGoogle.handleOAuth(profile);
    }
}