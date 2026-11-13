import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ send: vi.fn(), constructor: vi.fn() }));
vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: class {
    constructor(options: unknown) {
      mocks.constructor(options);
    }
    send = mocks.send;
  },
  PutObjectCommand: class {
    constructor(public input: unknown) {}
  },
  GetObjectCommand: class {
    constructor(public input: unknown) {}
  },
  DeleteObjectCommand: class {
    constructor(public input: unknown) {}
  },
}));
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("AWS_ENDPOINT_URL_S3", "https://storage.example.test");
  vi.stubEnv("AWS_REGION", "eu-central-1");
  vi.stubEnv("AWS_ACCESS_KEY_ID", "test-key");
  vi.stubEnv("AWS_SECRET_ACCESS_KEY", "test-secret");
  vi.stubEnv("OBJECT_STORAGE_BUCKET", "assets");
});
afterEach(() => vi.unstubAllEnvs());
it("utilise uniquement les identifiants explicites Neon et un bucket privé", async () => {
  const storage = await import("@/lib/storage");
  await storage.putPrivateObject(
    storage.importSourceKey("a".repeat(64)),
    Buffer.from("source"),
    "text/csv",
  );
  expect(mocks.constructor).toHaveBeenCalledWith(
    expect.objectContaining({
      forcePathStyle: true,
      endpoint: "https://storage.example.test",
      credentials: { accessKeyId: "test-key", secretAccessKey: "test-secret" },
    }),
  );
  expect(mocks.send.mock.calls[0][0].input).toMatchObject({
    Bucket: "assets",
    CacheControl: "private, no-store",
    Key: `imports/sources/${"a".repeat(64)}.csv`,
  });
});
it("refuse une empreinte arbitraire et une configuration partielle", async () => {
  const storage = await import("@/lib/storage");
  expect(() => storage.importSourceKey("../../autre")).toThrow();
  vi.stubEnv("AWS_SECRET_ACCESS_KEY", "");
  await expect(
    storage.putPrivateObject("test", Buffer.from(""), "text/plain"),
  ).rejects.toThrow();
  expect(mocks.send).not.toHaveBeenCalled();
});
it("distingue objet absent et erreur de permission", async () => {
  const storage = await import("@/lib/storage");
  mocks.send.mockRejectedValue(
    Object.assign(new Error(), { name: "NoSuchKey" }),
  );
  await expect(storage.readPrivateObject("absent")).resolves.toBeNull();
  mocks.send.mockRejectedValue(
    Object.assign(new Error(), { name: "AccessDenied" }),
  );
  await expect(storage.readPrivateObject("private")).rejects.toThrow();
});
