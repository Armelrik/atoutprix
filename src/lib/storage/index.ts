import "server-only";
import {
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { z } from "zod";
const storageEnv = z.object({
  AWS_ENDPOINT_URL_S3: z
    .url()
    .refine((value) => new URL(value).protocol === "https:", "HTTPS requis"),
  AWS_REGION: z.string().min(1),
  AWS_ACCESS_KEY_ID: z.string().min(1),
  AWS_SECRET_ACCESS_KEY: z.string().min(1),
});
export const storageConfigured = () => Boolean(process.env.AWS_ENDPOINT_URL_S3);
let client: S3Client | undefined;
function getStorage() {
  if (!client) {
    const env = storageEnv.parse(process.env);
    client = new S3Client({
      endpoint: env.AWS_ENDPOINT_URL_S3,
      region: env.AWS_REGION,
      forcePathStyle: true,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      },
      maxAttempts: 3,
    });
  }
  return client;
}
const bucket = () => process.env.OBJECT_STORAGE_BUCKET || "assets";
export function importSourceKey(sha256: string) {
  return `imports/sources/${z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .parse(sha256)}.csv`;
}
export async function putPrivateObject(
  key: string,
  body: Uint8Array,
  contentType: string,
) {
  await getStorage().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "private, no-store",
    }),
  );
}
export async function readPrivateObject(key: string) {
  try {
    const result = await getStorage().send(
      new GetObjectCommand({ Bucket: bucket(), Key: key }),
    );
    if (!result.Body) throw new Error("Objet vide sans corps");
    return await result.Body.transformToByteArray();
  } catch (error) {
    if (error instanceof Error && error.name === "NoSuchKey") return null;
    throw error;
  }
}
// Réservé aux opérations serveur et au nettoyage des sondes techniques.
export async function deletePrivateObject(key: string) {
  await getStorage().send(
    new DeleteObjectCommand({ Bucket: bucket(), Key: key }),
  );
}
