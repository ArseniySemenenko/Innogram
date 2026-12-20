import { Injectable } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";

@Injectable()
export class GoogleAuthGuard extends AuthGuard('Google') {
    getAuthenticateOptions() {
        return { session: false };
    }
}