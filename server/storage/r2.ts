import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
} from "@aws-sdk/client-s3";
import { ensure, RequestError } from "../errors";

export type R2Config = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  avatars?: { bucket: string; base: string };
  maxFile: number;
  maxTotal: number;
  maxAvatar: number;
};
export type Objects = {
  get: (key: string, size: number, signal?: AbortSignal) => Promise<Buffer>;
  put: (key: string, mime: string, body: Buffer) => Promise<void>;
  remove: (key: string) => Promise<void>;
};

export function connectR2(settings: R2Config) {
  const { endpoint, region, bucket: Bucket, accessKeyId, secretAccessKey } = settings;
  const client = new S3Client({
    endpoint,
    region,
    credentials: { accessKeyId, secretAccessKey },
    maxAttempts: 2,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return {
    check: async () => {
      await client.send(new HeadBucketCommand({ Bucket }), {
        abortSignal: AbortSignal.timeout(15000),
      });
    },
    get: async (Key: string, size: number, signal?: AbortSignal) => {
      const timeout = AbortSignal.timeout(60000);
      try {
        const { Body, ContentLength } = await client.send(new GetObjectCommand({ Bucket, Key }), {
          abortSignal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        });
        if (!Body || ContentLength !== size) {
          if (Body && "destroy" in Body) Body.destroy();
          throw new RequestError(502, "存储中的附件长度不一致，请重新上传");
        }
        const bytes = Buffer.from(await Body.transformToByteArray());
        ensure(bytes.byteLength === size, "附件下载未完成，请重试", 502);
        return bytes;
      } catch (error) {
        signal?.throwIfAborted();
        if (error instanceof RequestError) throw error;
        throw new RequestError(502, "暂时无法读取云端文件，请稍后重试");
      }
    },
    put: async (Key: string, ContentType: string, Body: Buffer) => {
      try {
        await client.send(
          new PutObjectCommand({ Bucket, Key, Body, ContentType, ContentLength: Body.length }),
          { abortSignal: AbortSignal.timeout(90000) },
        );
      } catch {
        throw new RequestError(502, "云端文件未能保存，请稍后重试");
      }
    },
    remove: async (Key: string) => {
      try {
        await client.send(new DeleteObjectCommand({ Bucket, Key }), {
          abortSignal: AbortSignal.timeout(20000),
        });
      } catch {
        throw new RequestError(502, "云端文件未能删除，请稍后重试");
      }
    },
    close: () => client.destroy(),
  };
}
