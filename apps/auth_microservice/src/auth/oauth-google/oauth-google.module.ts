import { Module } from '@nestjs/common';
import { OauthGoogleService } from './oauth-google.service.js';

@Module({
    imports: [OauthGoogleService],
    providers: [OauthGoogleService],
})
export class OauthGoogleModule {}
