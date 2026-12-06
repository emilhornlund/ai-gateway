import sharp from "sharp";
import { GatewayError } from "../contracts.js";
export const imageModels = new Set(["gpt-image-1", "gpt-image-1.5"]);
const media = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
} as const;
/** Checks the encoded budget, canonical base64, codec, dimensions and full raster decode. */
export async function verifyImage(
  base64: unknown,
  format: keyof typeof media,
  size: string,
  budget: number,
) {
  try {
    if (
      typeof base64 !== "string" ||
      !base64.length ||
      base64.length > budget ||
      base64.length % 4 !== 0
    )
      throw Error();
    const bytes = Buffer.from(base64, "base64");
    if (bytes.toString("base64") !== base64) throw Error();
    const signatureOk =
      format === "png"
        ? bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))
        : format === "jpeg"
          ? bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))
          : bytes.toString("ascii", 0, 4) === "RIFF" &&
            bytes.toString("ascii", 8, 12) === "WEBP";
    if (!signatureOk) throw Error();
    const image = sharp(bytes, {
      limitInputPixels: 1536 * 1024,
      failOn: "warning",
    });
    const meta = await image.metadata();
    if (
      meta.format !== format ||
      (meta.pages ?? 1) !== 1 ||
      meta.width + "x" + meta.height !== size
    )
      throw Error();
    await image.raw().toBuffer();
    return { base64, mimeType: media[format] };
  } catch {
    throw new GatewayError("INVALID_OUTPUT");
  }
}
