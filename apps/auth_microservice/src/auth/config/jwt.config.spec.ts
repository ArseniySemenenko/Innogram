import "reflect-metadata";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfigModule } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { createJwtConfig, jwtConfig, type JwtConfig } from "./jwt.config.js";

const CONFIG_ERROR = "JWT CONFIG ERROR";

const VALID_ENV = {
    JWT_ACCESS_SECRET: "a".repeat(32),
    JWT_REFRESH_SECRET: "b".repeat(32),
    JWT_ACCESS_TTL: "900",
    JWT_REFRESH_TTL: "300000",
} as const;

const stubValidEnv = () => {
    for (const [key, value] of Object.entries(VALID_ENV)) {
        vi.stubEnv(key, value);
    }
};

const getConfigError = (): string => {
    try {
        createJwtConfig();
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }

    throw new Error("Expected createJwtConfig to throw");
};

describe("JWT config", () => {
    beforeEach(() => {
        stubValidEnv();
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("parses valid environment variables", () => {
        expect(createJwtConfig()).toEqual({
            accessSecret: VALID_ENV.JWT_ACCESS_SECRET,
            refreshSecret: VALID_ENV.JWT_REFRESH_SECRET,
            accessTtl: 900,
            refreshTtl: 300000,
        });
    });

    it("is returned by jwtConfig factory", () => {
        expect(jwtConfig()).toEqual(createJwtConfig());
    });

    it("is provided through ConfigModule.forFeature", async () => {
        const moduleRef = await Test.createTestingModule({
            imports: [
                ConfigModule.forRoot({ ignoreEnvFile: true }),
                ConfigModule.forFeature(jwtConfig),
            ],
        }).compile();

        const config = moduleRef.get<JwtConfig>(jwtConfig.KEY);

        expect(config).toEqual({
            accessSecret: VALID_ENV.JWT_ACCESS_SECRET,
            refreshSecret: VALID_ENV.JWT_REFRESH_SECRET,
            accessTtl: 900,
            refreshTtl: 300000,
        });
    });

    it("rejects missing access secret with generic error", () => {
        delete process.env.JWT_ACCESS_SECRET;

        expect(getConfigError()).toBe(CONFIG_ERROR);
    });

    it("rejects missing refresh secret with generic error", () => {
        delete process.env.JWT_REFRESH_SECRET;

        expect(getConfigError()).toBe(CONFIG_ERROR);
    });

    it("rejects short secrets without revealing the reason or value", () => {
        const shortSecret = "too-short-secret";
        process.env.JWT_ACCESS_SECRET = shortSecret;

        const message = getConfigError();

        expect(message).toBe(CONFIG_ERROR);
        expect(message).not.toContain(shortSecret);
        expect(message).not.toContain("JWT_ACCESS_SECRET");
    });

    it("rejects identical secrets without revealing which secret failed", () => {
        const sharedSecret = "s".repeat(32);
        process.env.JWT_ACCESS_SECRET = sharedSecret;
        process.env.JWT_REFRESH_SECRET = sharedSecret;

        const message = getConfigError();

        expect(message).toBe(CONFIG_ERROR);
        expect(message).not.toContain(sharedSecret);
        expect(message).not.toContain("JWT_ACCESS_SECRET");
        expect(message).not.toContain("JWT_REFRESH_SECRET");
    });

    it.each([
        ["JWT_ACCESS_TTL", "not-a-number"],
        ["JWT_ACCESS_TTL", "0"],
        ["JWT_ACCESS_TTL", "-1"],
        ["JWT_REFRESH_TTL", "not-a-number"],
        ["JWT_REFRESH_TTL", "0"],
        ["JWT_REFRESH_TTL", "-1"],
    ])("rejects invalid %s=%s", (key, value) => {
        process.env[key] = value;

        expect(getConfigError()).toBe(CONFIG_ERROR);
    });

    it.each(["JWT_ACCESS_TTL", "JWT_REFRESH_TTL"])(
        "rejects missing %s",
        (key) => {
            delete process.env[key];

            expect(getConfigError()).toBe(CONFIG_ERROR);
        },
    );

    it("rejects several invalid options with the same generic error", () => {
        process.env.JWT_ACCESS_SECRET = "short";
        process.env.JWT_REFRESH_TTL = "0";

        expect(getConfigError()).toBe(CONFIG_ERROR);
    });
});