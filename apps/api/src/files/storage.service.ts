import type { ReadStream } from "node:fs";
import { Readable } from "node:stream";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { HttpException, Injectable, type OnApplicationShutdown } from "@nestjs/common";

function setting(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export interface StoredObject {
  stream: Readable;
  length: number | undefined;
  /** Set when only a part was asked for. */
  range: string | undefined;
}

/** Where files are kept: any S3 bucket. */
@Injectable()
export class StorageService implements OnApplicationShutdown {
  private readonly bucket = setting("S3_BUCKET");
  private readonly client = new S3Client({
    endpoint: setting("S3_ENDPOINT"),
    region: setting("S3_REGION"),
    credentials: {
      accessKeyId: setting("S3_ACCESS_KEY_ID"),
      secretAccessKey: setting("S3_SECRET_ACCESS_KEY"),
    },
    forcePathStyle: true,
    // Not every provider knows the newer checksums. The hash in the name does the same job.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    requestHandler: { connectionTimeout: 5_000, requestTimeout: 60_000 },
  });

  /** Throws if the bucket cannot be reached with these settings. */
  async check() {
    await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
  }

  async put(key: string, body: ReadStream | Buffer, length: number) {
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentLength: length }),
    );
  }

  async get(key: string, range?: string): Promise<StoredObject | undefined> {
    try {
      const found = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: range }),
      );
      if (!(found.Body instanceof Readable)) throw new Error("S3 sent no content");
      return { stream: found.Body, length: found.ContentLength, range: found.ContentRange };
    } catch (error) {
      if (error instanceof NoSuchKey) return undefined;
      if (error instanceof S3ServiceException && error.name === "InvalidRange") {
        throw new HttpException("There is no such part", 416);
      }
      throw error;
    }
  }

  /** Has no effect if there is nothing. */
  async delete(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  onApplicationShutdown() {
    this.client.destroy();
  }
}
