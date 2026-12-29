import { z } from "zod";

/** Voices are shared by everybody in the workspace: whoever one of them has named is recognized by the apps of all. */
const id = z.uuid().toLowerCase();

export const MAX_VOICES = 5_000;
const MAX_AT_ONCE = 200;

/** Somebody who is only a name stays on the device: nobody could find or delete them elsewhere. */
export const voiceOwnerSchema = z.strictObject({ kind: z.enum(["member", "contact"]), id });
export type VoiceOwner = z.infer<typeof voiceOwnerSchema>;

/** How somebody sounded in one meeting, in numbers. Nobody can make speech out of it, but it recognizes a person. */
export const voicePrintSchema = z.strictObject({
  /** Which voice of which meeting, so that a correction finds it again. */
  source: z.string().max(600),
  /** 32-bit floats in base64. */
  values: z
    .string()
    .regex(/^[A-Za-z0-9+/]+=*$/)
    .max(12_000),
  /** How long it was heard. */
  seconds: z.number().positive().max(1_000_000),
});
export type VoicePrint = z.infer<typeof voicePrintSchema>;

export const addVoicesSchema = z.strictObject({
  voices: z
    .array(z.strictObject({ id, person: voiceOwnerSchema, print: voicePrintSchema }))
    .max(MAX_AT_ONCE),
});
export const readVoicesSchema = z.strictObject({ ids: z.array(id).max(MAX_AT_ONCE) });
export const forgetVoicesSchema = z.strictObject({ ids: z.array(id).max(MAX_VOICES) });
export const refuseVoiceSchema = z.strictObject({
  person: voiceOwnerSchema,
  isRefused: z.boolean(),
});

export interface SharedVoices {
  /** Without the prints, which a device asks for only once. */
  voices: { id: string; person: VoiceOwner; namedById: string; namedAt: string }[];
  /** Who does not want to be recognized. */
  refused: VoiceOwner[];
}
export interface AddedVoices {
  /** Whoever they belong to was deleted for good, has left or does not want it. They go from the device as well. */
  rejected: string[];
}
export interface ReadVoice {
  id: string;
  print: VoicePrint;
}
