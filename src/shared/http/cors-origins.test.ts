import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCorsOrigins,
  isAllowedCorsOrigin,
  isLocalDevOrigin,
} from "./cors-origins.js";

describe("buildCorsOrigins", () => {
  it("includes list entries, app URL origins, and localhost twins", () => {
    const origins = buildCorsOrigins({
      corsOrigins: "http://localhost:5173, http://localhost:5175",
      appUrls: ["http://localhost:5176/signup", "https://officegiant.app"],
    });

    assert.deepEqual(
      origins.sort(),
      [
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5175",
        "http://127.0.0.1:5176",
        "http://localhost:5173",
        "http://localhost:5175",
        "http://localhost:5176",
        "https://officegiant.app",
        "https://www.officegiant.app",
      ].sort(),
    );
  });
});

describe("isLocalDevOrigin", () => {
  it("allows loopback and private LAN browsers", () => {
    assert.equal(isLocalDevOrigin("http://127.0.0.1:5173"), true);
    assert.equal(isLocalDevOrigin("http://192.168.100.3:5173"), true);
    assert.equal(isLocalDevOrigin("https://officegiant.app"), false);
  });
});

describe("isAllowedCorsOrigin", () => {
  const allowed = ["http://localhost:5173"];

  it("allows listed origins and credential-less requests", () => {
    assert.equal(isAllowedCorsOrigin(undefined, allowed), true);
    assert.equal(isAllowedCorsOrigin("http://localhost:5173", allowed), true);
    assert.equal(isAllowedCorsOrigin("http://127.0.0.1:5173", allowed), false);
  });

  it("allows LAN origins only in local development", () => {
    assert.equal(
      isAllowedCorsOrigin("http://192.168.100.3:5173", allowed, {
        allowLocalDev: true,
      }),
      true,
    );
    assert.equal(
      isAllowedCorsOrigin("http://192.168.100.3:5173", allowed, {
        allowLocalDev: false,
      }),
      false,
    );
  });
});
